// js/expiry.js — Module 5: Stock Expiry Tracker & OCR Extraction Engine
'use strict';

// ─── CONFIGURATION ────────────────────────────────────────────────────────────
const PMG_EXPIRY_API_URL = window.PMG_EXPIRY_API_URL || 'https://script.google.com/macros/s/AKfycbyp0uv8uw2ckUJ9eoq16o10Z0v-4c-ToQpuSwLXXwHpW9dnmw1OVll9gzhCmdwFaJIBTA/exec';
const EXPIRY_STORAGE_KEY = 'pmg_stock_expiry_data';
const MONTH_NAMES = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

// ─── MULTI-TIER GEMINI AI CONFIGURATION ───────────────────────────────────────
// Primary: gemini-3.8-flash (Superior multimodal reasoning & multi-page PDF understanding)
// Secondary: gemini-3.5-flash (High accuracy multi-column invoice reasoning)
// Tertiary: gemini-3.5-flash-lite (Fast invoice OCR fallback)
// Fallback: gemini-3.1-flash-lite (High quota fallback)
const EXPIRY_OCR_PRIMARY_MODEL   = 'gemini-3.8-flash';
const EXPIRY_OCR_SECONDARY_MODEL = 'gemini-3.6-flash';
const EXPIRY_OCR_TERTIARY_MODEL  = 'gemini-3.5-flash-lite';
const EXPIRY_OCR_FALLBACK_MODEL  = 'gemini-3.1-flash-lite';
const PMG_GLOBAL_FALLBACK_KEY    = ''; // Revoked/leaked fallback key neutralized

// ─── STATE ────────────────────────────────────────────────────────────────────
const HQ_RETURN_POLICY_STORAGE_KEY = 'pmg_hq_return_policy_data';
const HQ_RETURN_SHEET_URL_STORAGE_KEY = 'pmg_hq_return_sheet_url';
let hqReturnPolicyList = [];
let hqReturnPolicyCodeMap = new Map();
let hqReturnPolicyDescMap = new Map();

let expiryItems = [];
let pendingOcrItems = [];
let activeExpiryFilter = {
  branch: 'Kota Sentosa',
  horizon: '9months', // '9months', '12months', 'critical', 'all', 'cleared'
  returnPolicy: 'all', // 'all', 'non_returnable', 'returnable', 'special', 'unlisted'
  actionPlan: 'all', // 'all', 'blank', or specific action plan
  search: '',
  sortOrder: 'asc' // 'asc' (earliest expiry first) | 'desc' (latest expiry first)
};
let expiryCurrentPage = 1;
const EXPIRY_PAGE_SIZE = 100;

function escHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function normalizeBranchCode(code) {
  if (!code) return 'Kota Sentosa';
  const str = String(code).trim();
  const clean = str.toUpperCase().replace(/[\s\-_\(\)\[\]]/g, '');
  if (clean.includes('SENTOSA') || clean.includes('KS01') || clean.includes('PQ0147') || clean === 'KS' || clean === 'ALL' || clean === 'ALLBRANCHES') {
    return 'Kota Sentosa';
  }
  return str;
}

// ─── TRANSIENT WEAKMAP CACHE & O(1) INDEX HELPERS (ZERO PERSISTENCE BLOAT) ───
const _expiryItemTransientCache = new WeakMap();
const TRANSIENT_EXPIRY_KEYS = ['_bNorm', '_horizon', '_horizonDateStr', '_parsedExpDate'];
let _expiryRowIdMapCache = null;
let _expiryRowIdMapRef = null;
let _expiryRowIdMapLen = -1;
let _lastFilteredExpiryItems = null;
let _lastFy2027ReadinessSignature = '';
let _activeExpirySyncPromise = null;
let _expiryIdbSaveInFlight = false;
let _expiryIdbSaveQueued = false;
let _expiryHydratingFromIdb = false;

function getItemTransientCache(it) {
  if (!it || typeof it !== 'object') return null;
  let c = _expiryItemTransientCache.get(it);
  if (!c) {
    c = {};
    _expiryItemTransientCache.set(it, c);
  }
  return c;
}

function getItemBranchNorm(it) {
  if (!it) return 'kota sentosa';
  const rawBranch = it.branch || '';
  const c = getItemTransientCache(it);
  if (c && c.bKey === rawBranch && c.bNorm !== undefined) {
    return c.bNorm;
  }
  const bNorm = normalizeBranchCode(rawBranch).toLowerCase();
  if (c) {
    c.bKey = rawBranch;
    c.bNorm = bNorm;
  }
  return bNorm;
}

function stripTransientExpiryFieldsFromItem(it) {
  if (!it || typeof it !== 'object') return;
  for (let i = 0; i < TRANSIENT_EXPIRY_KEYS.length; i++) {
    const k = TRANSIENT_EXPIRY_KEYS[i];
    if (k in it) delete it[k];
  }
}

function stripTransientExpiryFields(items) {
  if (!Array.isArray(items)) return;
  for (let i = 0; i < items.length; i++) {
    stripTransientExpiryFieldsFromItem(items[i]);
  }
}

function invalidateExpiryCaches() {
  _expiryRowIdMapCache = null;
  _expiryRowIdMapRef = null;
  _expiryRowIdMapLen = -1;
  _lastFilteredExpiryItems = null;
  if (Array.isArray(expiryItems)) {
    delete expiryItems._productBatchMap;
    delete expiryItems._productBatchMapLen;
    delete expiryItems._skuBatchMap;
  }
}

function getExpiryRowIdMap() {
  if (_expiryRowIdMapCache && _expiryRowIdMapRef === expiryItems && _expiryRowIdMapLen === expiryItems.length) {
    return _expiryRowIdMapCache;
  }
  const map = new Map();
  if (Array.isArray(expiryItems)) {
    for (let i = 0; i < expiryItems.length; i++) {
      const it = expiryItems[i];
      if (!it) continue;
      if (it.rowId !== undefined && it.rowId !== null) {
        const s = String(it.rowId).trim();
        if (s && s !== 'undefined' && s !== 'null' && s !== 'NaN' && !map.has(s)) {
          map.set(s, it);
        }
      }
      if (it.tempId !== undefined && it.tempId !== null) {
        const t = String(it.tempId).trim();
        if (t && t !== 'undefined' && t !== 'null' && !map.has(t)) {
          map.set(t, it);
        }
      }
    }
  }
  _expiryRowIdMapCache = map;
  _expiryRowIdMapRef = expiryItems;
  _expiryRowIdMapLen = Array.isArray(expiryItems) ? expiryItems.length : 0;
  return map;
}

// ─── PERSISTENT CLEARED / DONE EXPIRY TOMBSTONES (BATCHED, ZERO-THRASH) ──────
const EXPIRY_CLEARED_KEYS_KEY = 'pmg_cleared_expiry_keys';
const EXPIRY_REACTIVATED_KEYS_KEY = 'pmg_reactivated_expiry_keys';
const EXPIRY_EDITS_CLOUD_API_URL = (typeof window !== 'undefined' && window.PMG_SCHEDULE_API_URL)
  || 'https://script.google.com/macros/s/AKfycbyYfM2i7OXo6WojdLv7KwohWD4qnPfwsq-dCH6ECoEhtPnfKJnM8jKCzOC_dB9hSljVdQ/exec';
const EXPIRY_EDITS_CLOUD_VAULT_KEY = 'PMG_EXPIRY_EDITS_VAULT_KS01';
const EXPIRY_SEED_BACKFILL_CUTOFF_ISO = '2026-10-30T00:00:00.000Z';
const EXPIRY_MASTER_PUBLISHED_AT_KEY = 'pmg_expiry_master_published_at';
const EXPIRY_MASTER_META_KEY = 'pmg_expiry_master_meta';

let _cachedClearedExpiryKeysSet = null;
let _clearedKeysBatchDepth = 0;
let _clearedKeysDirty = false;
let _cachedReactivatedExpiryKeys = null;
let _suppressExpiryCloudVaultPush = false;
let _expiryCloudVaultPushTimer = null;
let _expiryCloudVaultPushInFlight = false;
let _expiryCloudVaultPushQueued = false;
let _publishMasterInFlight = false;

function getExpiryMasterPublishedAt() {
  try {
    return String(localStorage.getItem(EXPIRY_MASTER_PUBLISHED_AT_KEY) || '').trim();
  } catch (_) {
    return '';
  }
}

function getExpiryMasterMeta() {
  try {
    const raw = localStorage.getItem(EXPIRY_MASTER_META_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && parsed.masterPublishedAt) return parsed;
    }
  } catch (_) {}
  const ts = getExpiryMasterPublishedAt();
  return ts ? { masterPublishedAt: ts, masterPublishedBy: '', masterRowCount: 0 } : null;
}

function setExpiryMasterMeta(meta) {
  if (!meta || !meta.masterPublishedAt) return;
  const cleanMeta = {
    masterPublishedAt: String(meta.masterPublishedAt).trim(),
    masterPublishedBy: String(meta.masterPublishedBy || '').trim(),
    masterRowCount: Number(meta.masterRowCount) || 0
  };
  try {
    localStorage.setItem(EXPIRY_MASTER_PUBLISHED_AT_KEY, cleanMeta.masterPublishedAt);
    localStorage.setItem(EXPIRY_MASTER_META_KEY, JSON.stringify(cleanMeta));
  } catch (_) {}
}

function stripRowIdKeysFromEditsMap(editsObj) {
  const out = {};
  if (!editsObj || typeof editsObj !== 'object') return out;
  Object.keys(editsObj).forEach(k => {
    if (!k || /^ROW_/i.test(k)) return;
    const val = editsObj[k];
    if (val && typeof val === 'object') out[k] = val;
  });
  return out;
}

function stripRowIdKeysFromClearedSet(setOrArr) {
  const out = new Set();
  if (!setOrArr) return out;
  const iter = setOrArr instanceof Set ? Array.from(setOrArr) : (Array.isArray(setOrArr) ? setOrArr : []);
  iter.forEach(k => {
    const u = String(k || '').trim().toUpperCase();
    if (!u || /^ROW_/i.test(u)) return;
    out.add(u);
  });
  return out;
}

function isSyntheticTestExpiryItem(it) {
  if (!it) return true;
  const code = String(it.itemCode || '').trim();
  const desc = String(it.itemDescription || '').trim();
  const batch = String(it.batchNumber || '').trim();
  if (/^TEST-\d+$/i.test(code) && /^Test Product \d+$/i.test(desc)) return true;
  if (/^TEST-\d+$/i.test(code) && /^TEST-B\d+$/i.test(batch)) return true;
  return false;
}

function getReactivatedExpiryKeys(forceRefresh = false) {
  if (!forceRefresh && _cachedReactivatedExpiryKeys !== null) {
    return _cachedReactivatedExpiryKeys;
  }
  try {
    const raw = localStorage.getItem(EXPIRY_REACTIVATED_KEYS_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    _cachedReactivatedExpiryKeys = (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) ? parsed : {};
  } catch (_) {
    _cachedReactivatedExpiryKeys = {};
  }
  return _cachedReactivatedExpiryKeys;
}

function saveReactivatedExpiryKeys(mapObj) {
  _cachedReactivatedExpiryKeys = mapObj || {};
  try {
    localStorage.setItem(EXPIRY_REACTIVATED_KEYS_KEY, JSON.stringify(_cachedReactivatedExpiryKeys));
  } catch (_) {}
}

function recordReactivatedExpiryKeysForItem(item, isoTs) {
  if (!item) return;
  const ts = isoTs || new Date().toISOString();
  const map = getReactivatedExpiryKeys();
  const keys = getCanonicalKeysForExpiryItem(item);
  keys.forEach(k => { if (k) map[String(k).trim().toUpperCase()] = ts; });
  saveReactivatedExpiryKeys(map);
}

function removeReactivatedExpiryKeysForItem(item) {
  if (!item) return;
  const map = getReactivatedExpiryKeys();
  let changed = false;
  const keys = getCanonicalKeysForExpiryItem(item);
  keys.forEach(k => {
    const u = String(k || '').trim().toUpperCase();
    if (u && Object.prototype.hasOwnProperty.call(map, u)) {
      delete map[u];
      changed = true;
    }
  });
  if (changed) saveReactivatedExpiryKeys(map);
}

function getCanonicalKeysForExpiryItem(item) {
  if (!item) return [];
  const out = [];
  const rId = item.rowId !== undefined && item.rowId !== null ? String(item.rowId).trim() : '';
  if (rId && rId !== 'undefined' && rId !== 'null') {
    out.push(`ROW_${rId.toUpperCase()}`);
    out.push(rId.toUpperCase());
  }
  const itemKey = typeof getExpiryItemKey === 'function' ? getExpiryItemKey(item) : '';
  if (itemKey) out.push(itemKey.toUpperCase());
  const b = String(item.branch || 'Kota Sentosa').trim().toUpperCase();
  const c = typeof normalizeProductCode === 'function' ? normalizeProductCode(item.itemCode) : String(item.itemCode || '').trim().toUpperCase();
  const d = typeof normalizeProductDesc === 'function' ? normalizeProductDesc(item.itemDescription) : String(item.itemDescription || '').trim().toUpperCase().slice(0, 30);
  const bt = typeof normalizeBatchNumber === 'function' ? normalizeBatchNumber(item.batchNumber) : String(item.batchNumber || '').trim().toUpperCase();
  const expCanon = typeof getCanonicalExpiryDate === 'function' ? getCanonicalExpiryDate(item.expiryDate) : '';
  const editKey = `${b}|${c ? 'C_' + c : 'D_' + d.slice(0, 30)}|${bt || 'NO_BATCH'}`;
  out.push(editKey);
  if (expCanon) out.push(`${editKey}|${expCanon}`);
  if (c && c !== 'N/A') out.push(`${b}|${c}|${bt || 'NO_BATCH'}`);
  if (d) out.push(`${b}|D_${d.slice(0, 30)}|${bt || 'NO_BATCH'}`);
  const poolKey = typeof getExpiryProductPoolingKey === 'function' ? getExpiryProductPoolingKey(item) : '';
  if (poolKey && expCanon) out.push(`${poolKey}|${bt || 'NO_BATCH'}|${expCanon}`.toUpperCase());
  return Array.from(new Set(out.filter(Boolean)));
}

function extractBaseProductCode(rawCode) {
  const c = typeof normalizeProductCode === 'function' ? normalizeProductCode(rawCode) : String(rawCode || '').trim().toUpperCase();
  if (!c) return '';
  const m = c.match(/^([A-Z0-9]+)\s*[-–\/]\s*.+$/);
  return m && m[1] ? m[1].trim() : c;
}

function getClearedExpiryKeys(forceRefresh = false) {
  if (!forceRefresh && _cachedClearedExpiryKeysSet !== null) {
    return _cachedClearedExpiryKeysSet;
  }
  try {
    const raw = localStorage.getItem(EXPIRY_CLEARED_KEYS_KEY);
    _cachedClearedExpiryKeysSet = raw ? new Set(JSON.parse(raw)) : new Set();
  } catch (_) {
    _cachedClearedExpiryKeysSet = new Set();
  }
  return _cachedClearedExpiryKeysSet;
}

function flushClearedExpiryKeys() {
  if (!_clearedKeysDirty || !_cachedClearedExpiryKeysSet) return;
  _clearedKeysDirty = false;
  try {
    localStorage.setItem(EXPIRY_CLEARED_KEYS_KEY, JSON.stringify(Array.from(_cachedClearedExpiryKeysSet)));
  } catch (e) {
    console.warn('[PMG Expiry] Error flushing cleared expiry keys:', e);
  }
  if (!_suppressExpiryCloudVaultPush) {
    schedulePushExpiryEditsVaultToCloud(false);
  }
}

function beginClearedKeysBatch() {
  _clearedKeysBatchDepth++;
}

function endClearedKeysBatch() {
  if (_clearedKeysBatchDepth > 0) _clearedKeysBatchDepth--;
  if (_clearedKeysBatchDepth === 0) {
    flushClearedExpiryKeys();
  }
}

function addClearedExpiryKey(key) {
  if (!key) return;
  const norm = String(key).trim().toUpperCase();
  if (!norm) return;
  try {
    const set = getClearedExpiryKeys();
    if (set.has(norm)) return; // No-op guard prevents redundant localStorage serialization
    set.add(norm);
    _cachedClearedExpiryKeysSet = set;
    _clearedKeysDirty = true;
    if (_clearedKeysBatchDepth === 0) {
      flushClearedExpiryKeys();
    }
  } catch (e) {
    console.warn('[PMG Expiry] Error saving cleared expiry key:', e);
  }
}

function removeClearedExpiryKey(key) {
  if (!key) return;
  const norm = String(key).trim().toUpperCase();
  if (!norm) return;
  try {
    const set = getClearedExpiryKeys();
    if (!set.has(norm)) return; // No-op guard prevents redundant localStorage serialization
    set.delete(norm);
    _cachedClearedExpiryKeysSet = set;
    _clearedKeysDirty = true;
    if (_clearedKeysBatchDepth === 0) {
      flushClearedExpiryKeys();
    }
  } catch (e) {
    console.warn('[PMG Expiry] Error removing cleared expiry key:', e);
  }
}

// ─── PERSISTENT USER DELTA EDITS (Action Plans, Expiry Dates & Quantities) ──
// Keeps user adjustments safely in localStorage + IndexedDB + Google Cloud Vault
// (PMG_EXPIRY_EDITS_VAULT_KS01) so edits made on Outlet Admin PC 1 immediately
// synchronize to the Laptop and all other branch PCs.
const EXPIRY_USER_EDITS_KEY = 'pmg_expiry_user_edits';
let _cachedUserEdits = null;
let _userEditsBatchDepth = 0;
let _userEditsDirty = false;

function getUserEdits(forceRefresh = false) {
  if (!forceRefresh && _cachedUserEdits !== null) {
    return _cachedUserEdits;
  }
  try {
    const raw = localStorage.getItem(EXPIRY_USER_EDITS_KEY);
    _cachedUserEdits = raw ? JSON.parse(raw) : {};
  } catch (_) {
    _cachedUserEdits = {};
  }
  return _cachedUserEdits;
}

function flushUserEdits() {
  if (!_userEditsDirty || !_cachedUserEdits) return;
  _userEditsDirty = false;
  try {
    localStorage.setItem(EXPIRY_USER_EDITS_KEY, JSON.stringify(_cachedUserEdits));
  } catch (e) {
    console.warn('[PMG Expiry] Error saving user delta edit to localStorage:', e);
  }
  if (typeof setIdbItem === 'function') {
    setIdbItem(EXPIRY_USER_EDITS_KEY, _cachedUserEdits).catch(() => {});
  }
  if (!_suppressExpiryCloudVaultPush) {
    schedulePushExpiryEditsVaultToCloud(false);
  }
}

function beginUserEditsBatch() {
  _userEditsBatchDepth++;
}

function endUserEditsBatch() {
  if (_userEditsBatchDepth > 0) _userEditsBatchDepth--;
  if (_userEditsBatchDepth === 0) {
    flushUserEdits();
  }
}

function buildExpiryEditKeys(item) {
  const b = String(item.branch || 'Kota Sentosa').trim().toUpperCase();
  const c = typeof normalizeProductCode === 'function' ? normalizeProductCode(item.itemCode) : String(item.itemCode || '').trim().toUpperCase();
  const bt = typeof normalizeBatchNumber === 'function' ? normalizeBatchNumber(item.batchNumber) : String(item.batchNumber || '').trim().toUpperCase();
  const d = typeof normalizeProductDesc === 'function' ? normalizeProductDesc(item.itemDescription) : String(item.itemDescription || '').trim().toUpperCase().slice(0, 30);
  const rowId = (item.rowId !== undefined && item.rowId !== null && String(item.rowId) !== 'undefined') ? String(item.rowId).trim() : '';
  const baseCode = extractBaseProductCode(item.itemCode);

  const itemKey = `${b}|${c ? 'C_' + c : 'D_' + d.slice(0, 30)}|${bt || 'NO_BATCH'}`;
  const descKey = d ? `${b}|D_${d.slice(0, 30)}|${bt || 'NO_BATCH'}` : '';
  const baseCodeKey = (baseCode && baseCode !== c) ? `${b}|C_${baseCode}|${bt || 'NO_BATCH'}` : '';
  const rowKey = rowId ? 'ROW_' + rowId : '';
  return { b, c, bt, d, rowId, itemKey, descKey, baseCodeKey, rowKey };
}

function buildCanonicalServerItemKey(item) {
  if (!item) return '';
  const b = (typeof normalizeBranchCode === 'function' ? normalizeBranchCode(item.branch || 'Kota Sentosa') : String(item.branch || 'Kota Sentosa').trim()).toUpperCase();
  let c = String(item.itemCode || '').trim().toUpperCase();
  if (!c || c === 'N/A' || c === 'NONE' || c === '-') {
    c = '';
  } else {
    c = c.replace(/\s*[-–—]\s*(BOX|BOT|BT|BTL|PACK|PKT|STRIP|STR|TAB|TABS|CAP|CAPS|UNIT|PCS|PC|EA|TUBE|JAR|TIN|CAN|SET|SACHET|SAC|VIAL|AMP|SYR|BAG|PAIR|ROLL)\d*$/i, '');
    c = c.replace(/\s+/g, '');
    if (/^\d+$/.test(c)) c = c.replace(/^0+(?=\d)/, '');
  }
  const btRaw = String(item.batchNumber || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  const bt = (!btRaw || btRaw === 'NA' || btRaw === 'NONE' || btRaw === 'NOBATCH') ? 'NO_BATCH' : btRaw;
  const expParsed = typeof parseExpiryDate === 'function' ? parseExpiryDate(item.expiryDate) : null;
  const exp = expParsed
    ? formatExpiryDateDisplay(expParsed).trim().toUpperCase()
    : (typeof formatExpiryDateDisplay === 'function' ? formatExpiryDateDisplay(item.expiryDate || '').trim().toUpperCase() : String(item.expiryDate || '').trim().toUpperCase());
  return `${b}|${c || 'NO_CODE'}|${bt}|${exp}`;
}

function isFourPartDeltaKey(k) {
  if (!k || typeof k !== 'string') return false;
  if (k.includes('|C_') || k.includes('|D_') || /^ROW_/i.test(k)) return false;
  return k.split('|').length === 4;
}

function parseIsoTimestampMs(val) {
  if (!val) return 0;
  if (val instanceof Date) return isNaN(val.getTime()) ? 0 : val.getTime();
  const ms = new Date(String(val)).getTime();
  return isNaN(ms) ? 0 : ms;
}

function normalizeDeltaEditEntry(rawKey, rawEdit) {
  if (!rawEdit || typeof rawEdit !== 'object') return null;
  const parts = String(rawKey || '').split('|');
  const branch = typeof normalizeBranchCode === 'function' ? normalizeBranchCode(rawEdit.branch || parts[0] || 'Kota Sentosa') : String(rawEdit.branch || parts[0] || 'Kota Sentosa').trim();
  const itemCode = rawEdit.itemCode !== undefined ? String(rawEdit.itemCode).trim() : (parts[1] || '');
  const batchNumber = rawEdit.batchNumber !== undefined ? String(rawEdit.batchNumber).trim() : (parts[2] || '');
  const rawExp = rawEdit.expiryDate !== undefined && rawEdit.expiryDate !== null ? String(rawEdit.expiryDate).trim() : (parts[3] || '');
  const parsedExp = rawExp && typeof parseExpiryDate === 'function' ? parseExpiryDate(rawExp) : null;
  const expiryDate = parsedExp ? formatExpiryDateDisplay(parsedExp) : (rawExp && !/GMT[+-]\d{4}/i.test(rawExp) ? rawExp : '');

  const rawStatus = String(rawEdit.status || 'Active').trim();
  const stUpper = rawStatus.toUpperCase();
  const isCleared = rawEdit.cleared === true ||
    String(rawEdit.cleared || '').toUpperCase() === 'TRUE' ||
    stUpper === 'DONE' || stUpper === 'CLEARED' || stUpper === 'COMPLETED' || stUpper === 'WRITTEN-OFF';

  let qty = undefined;
  if (isCleared) {
    qty = 0;
  } else if (rawEdit.quantity !== undefined && rawEdit.quantity !== null && rawEdit.quantity !== '' && !isNaN(parseFloat(rawEdit.quantity))) {
    qty = Math.max(0, parseFloat(rawEdit.quantity));
  }

  let offeredPrice = undefined;
  if (rawEdit.offeredPrice === null || rawEdit.offeredPrice === '') {
    offeredPrice = undefined;
  } else if (rawEdit.offeredPrice !== undefined && !isNaN(parseFloat(rawEdit.offeredPrice))) {
    const p = parseFloat(rawEdit.offeredPrice);
    if (p > 0) offeredPrice = p;
  }

  const canonKey = buildCanonicalServerItemKey({ branch, itemCode, batchNumber, expiryDate });
  const entry = {
    itemKey: canonKey || String(rawKey || '').trim().toUpperCase(),
    branch: branch.toUpperCase(),
    itemCode,
    batchNumber,
    expiryDate,
    status: isCleared ? (stUpper === 'WRITTEN-OFF' ? 'Written-Off' : (stUpper === 'CLEARED' ? 'Cleared' : 'DONE')) : (rawStatus || 'Active'),
    cleared: isCleared,
    _fromDelta: true
  };
  if (qty !== undefined) entry.quantity = qty;
  if (isCleared) entry.clearedAt = rawEdit.clearedAt || rawEdit.lastUpdated || '';
  if (rawEdit.actionPlan !== undefined && rawEdit.actionPlan !== null) {
    entry.actionPlan = String(rawEdit.actionPlan).trim();
  }
  if (rawEdit.actionPlanUpdatedAt) {
    entry.actionPlanUpdatedAt = String(rawEdit.actionPlanUpdatedAt).trim();
  }
  if (offeredPrice !== undefined) {
    entry.offeredPrice = offeredPrice;
    entry.clearancePrice = offeredPrice;
  } else if (rawEdit.offeredPrice === null) {
    entry.offeredPrice = null;
    entry.clearancePrice = null;
  }
  if (rawEdit.lastUpdated) {
    entry.lastUpdated = String(rawEdit.lastUpdated).trim();
  } else if (entry.actionPlanUpdatedAt) {
    entry.lastUpdated = entry.actionPlanUpdatedAt;
  }
  return { key: entry.itemKey, entry };
}

function normalizeIncomingEditsMap(rawMap) {
  const out = {};
  if (!rawMap || typeof rawMap !== 'object') return out;
  Object.keys(rawMap).forEach(k => {
    const val = rawMap[k];
    if (!val || typeof val !== 'object') return;
    if (isFourPartDeltaKey(k)) {
      const norm = normalizeDeltaEditEntry(k, val);
      if (norm) out[norm.key] = norm.entry;
    } else {
      out[k] = val;
    }
  });
  return out;
}

function isCandidateExpiryCompatible(it, bt, cand, fromThreePartKey) {
  if (!cand || typeof cand !== 'object') return false;
  if (bt !== '' || !fromThreePartKey) return true;
  const parsedIt = typeof parseExpiryDate === 'function' ? parseExpiryDate(it.expiryDate) : null;
  const itExp = parsedIt ? formatExpiryDateDisplay(parsedIt) : '';
  if (!itExp) return true;
  const parsedCand = cand.expiryDate && typeof parseExpiryDate === 'function' ? parseExpiryDate(cand.expiryDate) : null;
  const candExp = parsedCand ? formatExpiryDateDisplay(parsedCand) : '';
  const parsedPrev = cand.prevExpiryDate && typeof parseExpiryDate === 'function' ? parseExpiryDate(cand.prevExpiryDate) : null;
  const candPrevExp = parsedPrev ? formatExpiryDateDisplay(parsedPrev) : '';
  if (candPrevExp) return candPrevExp === itExp || candExp === itExp;
  if (cand._fromDelta && candExp) return candExp === itExp;
  if (candExp && candExp !== itExp && !candPrevExp) return false;
  return true;
}

function isDefaultOrEmptyActionPlan(val) {
  const s = String(val || '').trim().toLowerCase();
  return !s || s === 'closely monitor' || s === 'returnable with condition';
}

function recordUserEdit(item, patch) {
  if (!item) return;
  const { b, itemKey, descKey, baseCodeKey, rowKey } = buildExpiryEditKeys(item);
  const serverKey = buildCanonicalServerItemKey(item);
  const nowIso = new Date().toISOString();

  // Strip undefined keys so we never clobber existing properties, while preserving explicit null (e.g. cleared offeredPrice)
  const cleanPatch = {};
  if (patch && typeof patch === 'object') {
    Object.keys(patch).forEach(k => {
      if (patch[k] !== undefined) cleanPatch[k] = patch[k];
    });
  }

  const patchTs = cleanPatch.lastUpdated || nowIso;
  if (cleanPatch.actionPlan !== undefined && !cleanPatch.actionPlanUpdatedAt) {
    cleanPatch.actionPlanUpdatedAt = patchTs;
  }

  const edits = getUserEdits();
  const expFormatted = typeof formatExpiryDateDisplay === 'function' ? formatExpiryDateDisplay(cleanPatch.expiryDate || item.expiryDate || '') : (cleanPatch.expiryDate || item.expiryDate || '');
  const editData = {
    ...cleanPatch,
    branch: b,
    itemCode: item.itemCode,
    batchNumber: item.batchNumber,
    itemDescription: item.itemDescription,
    expiryDate: expFormatted,
    lastUpdated: patchTs
  };

  const keysToWrite = [serverKey, itemKey, descKey, baseCodeKey, rowKey].filter((k, idx, arr) => k && arr.indexOf(k) === idx);
  keysToWrite.forEach(k => {
    edits[k] = {
      ...(edits[k] || {}),
      ...editData
    };
  });

  _cachedUserEdits = edits;
  _userEditsDirty = true;
  if (_userEditsBatchDepth === 0) {
    flushUserEdits();
  }
}

function findNewestUserEditForItem(it, edits) {
  if (!it || !edits) return null;
  const { bt, itemKey, descKey, baseCodeKey, rowKey } = buildExpiryEditKeys(it);
  const serverKey = buildCanonicalServerItemKey(it);
  const rawItemKey = typeof getExpiryItemKey === 'function' ? String(getExpiryItemKey(it) || '').toUpperCase() : '';
  const candidates = [];

  if (rowKey && edits[rowKey]) {
    const rowEdit = edits[rowKey];
    // Verify product compatibility for ROW_<id> matches to prevent shifted sheet rowId collisions
    const productCompatible = !rowEdit.itemDescription || !it.itemDescription ||
      (typeof areExpiryItemsSameProduct === 'function' ? areExpiryItemsSameProduct(it, rowEdit) : true);
    if (productCompatible) {
      candidates.push(rowEdit);
    }
  }
  if (serverKey && edits[serverKey]) candidates.push(edits[serverKey]);
  if (rawItemKey && rawItemKey !== serverKey && edits[rawItemKey]) candidates.push(edits[rawItemKey]);
  if (itemKey && edits[itemKey] && isCandidateExpiryCompatible(it, bt, edits[itemKey], true)) {
    candidates.push(edits[itemKey]);
  }
  if (descKey && descKey !== itemKey && edits[descKey] && isCandidateExpiryCompatible(it, bt, edits[descKey], true)) {
    candidates.push(edits[descKey]);
  }
  if (baseCodeKey && edits[baseCodeKey] && isCandidateExpiryCompatible(it, bt, edits[baseCodeKey], true)) {
    candidates.push(edits[baseCodeKey]);
  }

  if (candidates.length === 0) return null;
  if (candidates.length === 1) return candidates[0];

  // Field-by-field merge sorted oldest -> newest so a later Qty/Expiry edit on one key
  // NEVER drops an earlier custom Action Plan or Offer Price recorded on another key.
  const sorted = candidates
    .slice()
    .sort((a, b) => {
      const aTs = parseIsoTimestampMs(a && a.lastUpdated);
      const bTs = parseIsoTimestampMs(b && b.lastUpdated);
      return aTs - bTs;
    });

  const merged = {};
  let bestPlan = undefined;
  let bestPlanTs = -1;
  let bestPrice = undefined;
  let bestClearancePrice = undefined;
  let bestPriceTs = -1;

  for (let i = 0; i < sorted.length; i++) {
    const cand = sorted[i];
    if (!cand || typeof cand !== 'object') continue;

    Object.keys(cand).forEach(k => {
      if (k === 'actionPlan' || k === 'actionPlanUpdatedAt' || k === 'offeredPrice' || k === 'clearancePrice' || k === 'pricingUpdatedAt') return;
      if (cand[k] !== undefined) merged[k] = cand[k];
    });

    if (cand.offeredPrice !== undefined || cand.clearancePrice !== undefined) {
      const pTs = parseIsoTimestampMs(cand.pricingUpdatedAt || cand.actionPlanUpdatedAt || cand.lastUpdated);
      if (bestPriceTs < 0 || pTs >= bestPriceTs) {
        bestPriceTs = pTs;
        if (cand.offeredPrice !== undefined) bestPrice = cand.offeredPrice;
        if (cand.clearancePrice !== undefined) bestClearancePrice = cand.clearancePrice;
        else if (cand.offeredPrice !== undefined) bestClearancePrice = cand.offeredPrice;
        merged.pricingUpdatedAt = cand.pricingUpdatedAt || cand.actionPlanUpdatedAt || cand.lastUpdated;
      }
    }

    if (cand.actionPlan !== undefined && cand.actionPlan !== null) {
      const candPlanStr = String(cand.actionPlan).trim();
      const candPlanTs = parseIsoTimestampMs(cand.actionPlanUpdatedAt || cand.lastUpdated);
      const candIsCustom = !isDefaultOrEmptyActionPlan(candPlanStr);
      const bestIsCustom = bestPlan !== undefined && !isDefaultOrEmptyActionPlan(bestPlan);

      // Respect strictly newer timestamps even when reverting back to "Closely monitor" or ""
      if (
        bestPlan === undefined ||
        candPlanTs > bestPlanTs ||
        (candPlanTs === bestPlanTs && candIsCustom && !bestIsCustom) ||
        (!bestIsCustom && candIsCustom && !cand.actionPlanUpdatedAt && candPlanTs === 0)
      ) {
        bestPlan = candPlanStr;
        bestPlanTs = candPlanTs;
        merged.actionPlan = candPlanStr;
        if (cand.actionPlanUpdatedAt || cand.lastUpdated) {
          merged.actionPlanUpdatedAt = cand.actionPlanUpdatedAt || cand.lastUpdated;
        }
      }
    }
  }

  if (bestPrice !== undefined) merged.offeredPrice = bestPrice;
  if (bestClearancePrice !== undefined) merged.clearancePrice = bestClearancePrice;

  return merged;
}

function applyUserEdits(items) {
  if (!Array.isArray(items) || items.length === 0) return items;
  const edits = getUserEdits();
  if (!edits || Object.keys(edits).length === 0) return items;

  const clearedSet = typeof getClearedExpiryKeys === 'function' ? getClearedExpiryKeys() : null;

  items.forEach(it => {
    if (!it) return;
    const e = findNewestUserEditForItem(it, edits);
    if (!e) return;

    const editTs = parseIsoTimestampMs(e.lastUpdated);
    const itemTs = parseIsoTimestampMs(it.lastUpdated);
    const editWinsTime = !itemTs || editTs >= itemTs;
    // v102: Sheet Master mode - a DONE/Cleared sheet row (no local timestamp) must not be revived by an older ACTIVE vault edit.
    const rowStatusUpper = String(it.status || '').trim().toUpperCase();
    const sheetLockedCleared = !itemTs && (rowStatusUpper === 'DONE' || rowStatusUpper === 'CLEARED' || rowStatusUpper === 'COMPLETED' || rowStatusUpper === 'WRITTEN-OFF') && Boolean(getExpiryMasterPublishedAt());

    if (e.actionPlan !== undefined && e.actionPlan !== null) {
      const editPlan = String(e.actionPlan).trim();
      const curPlan = String(it.actionPlan || '').trim();
      const editPlanTs = parseIsoTimestampMs(e.actionPlanUpdatedAt || e.lastUpdated);
      const itemPlanTs = parseIsoTimestampMs(it.actionPlanUpdatedAt || it.lastUpdated);
      const editIsCustom = !isDefaultOrEmptyActionPlan(editPlan);
      // Apply user's action plan whenever it is strictly newer, or custom on timestamp tie, or current item has no plan/timestamp
      if (editPlanTs > itemPlanTs || (editPlanTs === itemPlanTs && editPlan !== curPlan && editIsCustom) || (!itemPlanTs && !curPlan)) {
        it.actionPlan = editPlan;
        if (e.actionPlanUpdatedAt || e.lastUpdated) {
          it.actionPlanUpdatedAt = e.actionPlanUpdatedAt || e.lastUpdated;
        }
      }
    }
    if (e.expiryDate !== undefined && String(e.expiryDate).trim() !== '' && editWinsTime) {
      const parsedExp = typeof parseExpiryDate === 'function' ? parseExpiryDate(e.expiryDate) : null;
      if (parsedExp) {
        it.expiryDate = formatExpiryDateDisplay(parsedExp);
      } else if (!/GMT[+-]\d{4}/i.test(String(e.expiryDate))) {
        it.expiryDate = e.expiryDate;
      }
    }

    const editStatusUpper = String(e.status || '').trim().toUpperCase();
    const isEditCleared = e.cleared === true || editStatusUpper === 'DONE' || editStatusUpper === 'CLEARED' || editStatusUpper === 'COMPLETED' || editStatusUpper === 'WRITTEN-OFF';
    if (isEditCleared && editWinsTime) {
      it.status = e.status || 'DONE';
      it.quantity = 0;
      it.remainingQty = 0;
      it.clearedAt = e.clearedAt || e.lastUpdated || it.clearedAt;
    } else if (editStatusUpper === 'ACTIVE' && Number(e.quantity) > 0 && editWinsTime && !sheetLockedCleared) {
      it.status = 'Active';
      it.quantity = Number(e.quantity);
      it.remainingQty = Number(e.quantity);
      delete it.clearedAt;
    } else if (typeof isItemMarkedDoneOrCleared !== 'function' || !isItemMarkedDoneOrCleared(it, clearedSet)) {
      if (e.quantity !== undefined && e.quantity !== null && !isNaN(e.quantity) && editWinsTime && !sheetLockedCleared) {
        it.quantity = Number(e.quantity);
        it.remainingQty = Number(e.quantity);
      }
    }

    const editPriceTs = parseIsoTimestampMs(e.pricingUpdatedAt || e.actionPlanUpdatedAt || e.lastUpdated);
    const itemPriceTs = parseIsoTimestampMs(it.pricingUpdatedAt || it.actionPlanUpdatedAt || it.lastUpdated);
    const editWinsPrice = !itemPriceTs || editPriceTs >= itemPriceTs;
    if (editWinsPrice) {
      if (e.offeredPrice === null) {
        delete it.offeredPrice;
        delete it.clearancePrice;
        if (e.pricingUpdatedAt || e.lastUpdated) it.pricingUpdatedAt = e.pricingUpdatedAt || e.lastUpdated;
      } else if (e.offeredPrice !== undefined) {
        it.offeredPrice = e.offeredPrice;
        if (e.clearancePrice === undefined) it.clearancePrice = e.offeredPrice;
        if (e.pricingUpdatedAt || e.lastUpdated) it.pricingUpdatedAt = e.pricingUpdatedAt || e.lastUpdated;
      }
      if (e.clearancePrice === null) {
        delete it.clearancePrice;
      } else if (e.clearancePrice !== undefined) {
        it.clearancePrice = e.clearancePrice;
      }
    }
    if (e.normalPrice === null) {
      delete it.normalPrice;
    } else if (e.normalPrice !== undefined) {
      it.normalPrice = e.normalPrice;
    }
    if (e.tagTheme) it.tagTheme = e.tagTheme;
    if (e.tagSize) it.tagSize = e.tagSize;
    if (e.promoBanner) it.promoBanner = e.promoBanner;
    if (e.promoRemark) it.promoRemark = e.promoRemark;
    if (e.lastUpdated && editTs > itemTs) {
      it.lastUpdated = e.lastUpdated;
    }
  });
  return items;
}

// ─── CROSS-PC GOOGLE CLOUD DELTA VAULT (PMG_EXPIRY_EDITS_VAULT_KS01) ─────────
// Non-patient operational module: syncs Action Plans, Offered/Clearance Prices,
// Price Tag settings, Expiry/Qty edits, Cleared tombstones, and Write-Off queue
// across Outlet Admin PC 1, Laptop, and all branch devices via PMG_SCHEDULE_API_URL.
function _encodeUtf8ToBase64(str) {
  if (typeof TextEncoder !== 'undefined' && typeof btoa === 'function') {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    }
    return btoa(bin);
  }
  return btoa(unescape(encodeURIComponent(str)));
}

function _decodeBase64ToUtf8(b64) {
  const cleanB64 = String(b64 || '').replace(/^data:[^;]+;base64,/, '');
  if (typeof TextDecoder !== 'undefined' && typeof atob === 'function') {
    const bin = atob(cleanB64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder('utf-8').decode(bytes);
  }
  return decodeURIComponent(escape(atob(cleanB64)));
}

function getExpiryEditsCloudApiUrl() {
  return (typeof window !== 'undefined' && window.PMG_SCHEDULE_API_URL) || EXPIRY_EDITS_CLOUD_API_URL;
}

async function readExpiryEditsCloudVault() {
  const apiUrl = getExpiryEditsCloudApiUrl();
  if (!apiUrl || typeof fetch !== 'function') return null;
  try {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeout = controller ? setTimeout(() => controller.abort(), 15000) : null;
    const res = await fetch(
      `${apiUrl}?branch=${encodeURIComponent(EXPIRY_EDITS_CLOUD_VAULT_KEY)}&_t=${Date.now()}`,
      controller ? { method: 'GET', signal: controller.signal } : { method: 'GET' }
    );
    if (timeout) clearTimeout(timeout);
    if (!res || !res.ok) return null;
    const data = await res.json().catch(() => null);
    const raw = (data && data.schedule && typeof data.schedule === 'object') ? data.schedule : null;
    if (!raw) return null;

    if (raw.chunkedDocId) {
      try {
        const docRes = await fetch(`${apiUrl}?action=getApplicantDoc&docId=${encodeURIComponent(raw.chunkedDocId)}&_t=${Date.now()}`);
        if (docRes && docRes.ok) {
          const docData = await docRes.json().catch(() => null);
          const rawB64 = docData && docData.success !== false && (docData.data || docData.base64Data);
          if (rawB64) {
            const decoded = _decodeBase64ToUtf8(rawB64);
            const parsed = JSON.parse(decoded);
            if (parsed && typeof parsed === 'object') return parsed;
          }
        }
      } catch (docErr) {
        console.warn('[PMG Expiry Cloud Vault] Chunked read fallback to inline:', docErr?.message || docErr);
      }
      if ((raw.edits && typeof raw.edits === 'object') || raw.masterPublishedAt) {
        return raw;
      }
      return null;
    }
    return raw;
  } catch (err) {
    console.warn('[PMG Expiry Cloud Vault] Read failed:', err?.message || err);
    return null;
  }
}

async function writeExpiryEditsCloudVault(vaultObj) {
  const apiUrl = getExpiryEditsCloudApiUrl();
  if (!apiUrl || typeof fetch !== 'function' || !vaultObj) return false;
  try {
    const session = typeof getSession === 'function' ? getSession() : null;
    const updatedBy = session?.displayName || localStorage.getItem('pmg_user_name') || 'PMG Expiry Sync';
    const jsonStr = JSON.stringify(vaultObj);

    if (jsonStr.length > 38000) {
      const b64Payload = _encodeUtf8ToBase64(jsonStr);
      const uploadRes = await fetch(apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'uploadApplicantDoc',
          appId: EXPIRY_EDITS_CLOUD_VAULT_KEY,
          doc: {
            field: 'expiryEditsVault',
            name: 'expiry_edits_vault.json',
            type: 'application/json',
            size: jsonStr.length,
            data: `data:application/json;base64,${b64Payload}`
          }
        }),
        redirect: 'follow'
      });
      const uploadJson = uploadRes && uploadRes.ok ? await uploadRes.json().catch(() => null) : null;
      if (!uploadJson || !uploadJson.success || !uploadJson.docId) return false;

      const pointer = {
        chunkedDocId: uploadJson.docId,
        version: vaultObj.version || 1,
        updatedAt: vaultObj.updatedAt || new Date().toISOString(),
        editCount: Object.keys(vaultObj.edits || {}).length
      };
      const ptrRes = await fetch(apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          branch: EXPIRY_EDITS_CLOUD_VAULT_KEY,
          schedule: pointer,
          updatedBy
        }),
        redirect: 'follow'
      });
      return Boolean(ptrRes && ptrRes.ok);
    }

    const res = await fetch(apiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        branch: EXPIRY_EDITS_CLOUD_VAULT_KEY,
        schedule: vaultObj,
        updatedBy
      }),
      redirect: 'follow'
    });
    return Boolean(res && res.ok);
  } catch (err) {
    console.warn('[PMG Expiry Cloud Vault] Write failed:', err?.message || err);
    return false;
  }
}

function buildCompactCloudEditsMap(editsObj) {
  const out = {};
  if (!editsObj || typeof editsObj !== 'object') return out;
  Object.keys(editsObj).forEach(k => {
    const val = editsObj[k];
    if (!val || typeof val !== 'object') return;
    // Skip ephemeral Quick Add ROW_qa_ keys in cloud vault — canonical itemKey/descKey carry the same edit across PCs
    if (/^ROW_(QA_|EXP_)/i.test(k)) return;
    // Skip 4-part Edits_Delta mirror keys so Cloud Vault stays compact (<38KB inline)
    if (isFourPartDeltaKey(k)) return;
    out[k] = val;
  });
  return out;
}

function buildExpiryEditsCloudPayload() {
  const masterMeta = getExpiryMasterMeta();
  const isMasterMode = Boolean(masterMeta && masterMeta.masterPublishedAt);
  const rawCompactEdits = buildCompactCloudEditsMap(getUserEdits());
  const edits = isMasterMode ? stripRowIdKeysFromEditsMap(rawCompactEdits) : rawCompactEdits;
  const clearedSet = getClearedExpiryKeys();
  const clearedKeys = Array.from(isMasterMode ? stripRowIdKeysFromClearedSet(clearedSet) : clearedSet);
  const reactivatedKeys = { ...getReactivatedExpiryKeys() };
  let writeOffIds = [];
  const writeOffKeys = [];
  try {
    writeOffIds = Array.from(selectedWriteOffRowIds || []);
    writeOffIds.forEach(id => {
      const it = findExpiryItemById(id);
      if (it) {
        const { itemKey } = buildExpiryEditKeys(it);
        if (itemKey) writeOffKeys.push(itemKey);
      }
    });
  } catch (_) {}

  const payload = {
    version: 1,
    updatedAt: new Date().toISOString(),
    edits,
    clearedKeys,
    reactivatedKeys,
    writeOffIds,
    writeOffKeys: Array.from(new Set(writeOffKeys))
  };
  if (isMasterMode) {
    payload.masterPublishedAt = masterMeta.masterPublishedAt;
    payload.masterPublishedBy = masterMeta.masterPublishedBy || '';
    payload.masterRowCount = Number(masterMeta.masterRowCount) || 0;
  }
  return payload;
}

function backfillUserEditsFromLocalItems(items) {
  if (!Array.isArray(items) || items.length === 0) return false;
  const edits = getUserEdits();
  let addedAny = false;

  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    if (!it) continue;

    const rawPlan = String(it.actionPlan || '').trim();
    const planLower = rawPlan.toLowerCase();
    const isCustomPlan = Boolean(rawPlan) && planLower !== 'closely monitor' && planLower !== 'returnable with condition';
    const hasOffer = (it.offeredPrice !== undefined && it.offeredPrice !== null && Number(it.offeredPrice) > 0) ||
      (it.clearancePrice !== undefined && it.clearancePrice !== null && Number(it.clearancePrice) > 0);
    if (!isCustomPlan && !hasOffer) continue;

    const ts = it.lastUpdated || it.pricingUpdatedAt || '';
    const isManualQuickEntry = String(it.sourceFile || '').trim().toLowerCase() === 'manual quick entry';
    // Ignore historical static seed entries from before Nov 2026 unless already in user edits
    if (!isManualQuickEntry && (!ts || ts < EXPIRY_SEED_BACKFILL_CUTOFF_ISO)) continue;

    const { b, itemKey, descKey } = buildExpiryEditKeys(it);
    const existing = edits[itemKey] || (descKey && edits[descKey]);
    const existingTs = existing && existing.lastUpdated ? new Date(existing.lastUpdated).getTime() : 0;
    const itemTs = ts ? new Date(ts).getTime() : Date.now();

    if (!existing || itemTs > existingTs) {
      const backfilled = {
        ...(existing || {}),
        branch: b,
        itemCode: it.itemCode,
        batchNumber: it.batchNumber,
        itemDescription: it.itemDescription,
        actionPlan: rawPlan,
        lastUpdated: ts || new Date().toISOString()
      };
      if (it.offeredPrice !== undefined && it.offeredPrice !== null) backfilled.offeredPrice = it.offeredPrice;
      if (it.clearancePrice !== undefined && it.clearancePrice !== null) backfilled.clearancePrice = it.clearancePrice;
      if (it.normalPrice !== undefined && it.normalPrice !== null) backfilled.normalPrice = it.normalPrice;
      if (it.tagTheme) backfilled.tagTheme = it.tagTheme;
      if (it.tagSize) backfilled.tagSize = it.tagSize;
      if (it.promoBanner) backfilled.promoBanner = it.promoBanner;
      if (it.promoRemark) backfilled.promoRemark = it.promoRemark;

      edits[itemKey] = backfilled;
      if (descKey && descKey !== itemKey) {
        edits[descKey] = { ...(edits[descKey] || {}), ...backfilled };
      }
      addedAny = true;
    }
  }

  if (addedAny) {
    _cachedUserEdits = edits;
    try { localStorage.setItem(EXPIRY_USER_EDITS_KEY, JSON.stringify(edits)); } catch (_) {}
    if (typeof setIdbItem === 'function') {
      setIdbItem(EXPIRY_USER_EDITS_KEY, edits).catch(() => {});
    }
  }
  return addedAny;
}

function mergeExpiryUserEditsMaps(localEdits, cloudEdits) {
  const locMap = (localEdits && typeof localEdits === 'object') ? localEdits : {};
  const cldMap = (cloudEdits && typeof cloudEdits === 'object') ? cloudEdits : {};
  const merged = {};
  let localHasNewer = false;
  let cloudHasNewer = false;

  const allKeys = new Set([...Object.keys(locMap), ...Object.keys(cldMap)]);
  allKeys.forEach(k => {
    const loc = locMap[k];
    const cld = cldMap[k];
    const skipLocalPush = /^ROW_(QA_|EXP_)/i.test(k) || isFourPartDeltaKey(k);
    if (loc && !cld) {
      merged[k] = loc;
      if (!skipLocalPush) {
        localHasNewer = true;
      }
    } else if (cld && !loc) {
      merged[k] = cld;
      cloudHasNewer = true;
    } else if (loc && cld) {
      const locTs = parseIsoTimestampMs(loc.lastUpdated);
      const cldTs = parseIsoTimestampMs(cld.lastUpdated);
      let combined;
      if (cldTs > locTs) {
        combined = { ...loc, ...cld };
        cloudHasNewer = true;
      } else if (locTs > cldTs) {
        combined = { ...cld, ...loc };
        if (!skipLocalPush) {
          localHasNewer = true;
        }
      } else {
        combined = { ...cld, ...loc };
      }

      const locHasPrice = loc.offeredPrice !== undefined || loc.clearancePrice !== undefined;
      const cldHasPrice = cld.offeredPrice !== undefined || cld.clearancePrice !== undefined;
      if (locHasPrice && cldHasPrice) {
        const lpPriceTs = parseIsoTimestampMs(loc.pricingUpdatedAt || loc.actionPlanUpdatedAt || loc.lastUpdated);
        const cpPriceTs = parseIsoTimestampMs(cld.pricingUpdatedAt || cld.actionPlanUpdatedAt || cld.lastUpdated);
        if (lpPriceTs > cpPriceTs) {
          combined.offeredPrice = loc.offeredPrice;
          combined.clearancePrice = loc.clearancePrice;
          combined.pricingUpdatedAt = loc.pricingUpdatedAt || loc.actionPlanUpdatedAt || loc.lastUpdated;
        } else if (cpPriceTs > lpPriceTs) {
          combined.offeredPrice = cld.offeredPrice;
          combined.clearancePrice = cld.clearancePrice;
          combined.pricingUpdatedAt = cld.pricingUpdatedAt || cld.actionPlanUpdatedAt || cld.lastUpdated;
          cloudHasNewer = true;
        }
      }

      // Field-level Action Plan reconciliation: keep whichever side has the newer actionPlanUpdatedAt,
      // and never overwrite a custom remark with an equal/older empty/default value.
      const locHasPlan = loc.actionPlan !== undefined && loc.actionPlan !== null;
      const cldHasPlan = cld.actionPlan !== undefined && cld.actionPlan !== null;
      if (locHasPlan && cldHasPlan) {
        const locPlanTs = parseIsoTimestampMs(loc.actionPlanUpdatedAt || loc.lastUpdated);
        const cldPlanTs = parseIsoTimestampMs(cld.actionPlanUpdatedAt || cld.lastUpdated);
        const locIsCustom = !isDefaultOrEmptyActionPlan(loc.actionPlan);
        const cldIsCustom = !isDefaultOrEmptyActionPlan(cld.actionPlan);
        if (locPlanTs > cldPlanTs || (locPlanTs === cldPlanTs && locIsCustom && !cldIsCustom)) {
          combined.actionPlan = loc.actionPlan;
          combined.actionPlanUpdatedAt = loc.actionPlanUpdatedAt || loc.lastUpdated;
          if (!skipLocalPush && String(loc.actionPlan || '') !== String(cld.actionPlan || '')) {
            localHasNewer = true;
          }
        } else if (cldPlanTs > locPlanTs || (cldPlanTs === locPlanTs && cldIsCustom && !locIsCustom)) {
          combined.actionPlan = cld.actionPlan;
          combined.actionPlanUpdatedAt = cld.actionPlanUpdatedAt || cld.lastUpdated;
          if (String(cld.actionPlan || '') !== String(loc.actionPlan || '')) {
            cloudHasNewer = true;
          }
        }
      } else if (locHasPlan && !cldHasPlan) {
        combined.actionPlan = loc.actionPlan;
        if (loc.actionPlanUpdatedAt) combined.actionPlanUpdatedAt = loc.actionPlanUpdatedAt;
        if (!skipLocalPush) localHasNewer = true;
      } else if (cldHasPlan && !locHasPlan) {
        combined.actionPlan = cld.actionPlan;
        if (cld.actionPlanUpdatedAt) combined.actionPlanUpdatedAt = cld.actionPlanUpdatedAt;
        cloudHasNewer = true;
      }

      merged[k] = combined;
    }
  });

  return { merged, localHasNewer, cloudHasNewer };
}

function _executeExpiryEditsVaultPush() {
  if (_expiryCloudVaultPushInFlight) {
    _expiryCloudVaultPushQueued = true;
    return Promise.resolve(true);
  }
  _expiryCloudVaultPushInFlight = true;
  _expiryCloudVaultPushQueued = false;
  const payload = buildExpiryEditsCloudPayload();
  return writeExpiryEditsCloudVault(payload)
    .catch(err => {
      console.warn('[PMG Expiry Cloud Vault] Background push notice:', err?.message || err);
      return false;
    })
    .finally(() => {
      _expiryCloudVaultPushInFlight = false;
      if (_expiryCloudVaultPushQueued) {
        _executeExpiryEditsVaultPush();
      }
    });
}

function schedulePushExpiryEditsVaultToCloud(immediate = false) {
  if (_suppressExpiryCloudVaultPush) return Promise.resolve(false);
  if (immediate) {
    if (_expiryCloudVaultPushTimer) {
      clearTimeout(_expiryCloudVaultPushTimer);
      _expiryCloudVaultPushTimer = null;
    }
    return _executeExpiryEditsVaultPush();
  }
  if (_expiryCloudVaultPushTimer) {
    clearTimeout(_expiryCloudVaultPushTimer);
  }
  _expiryCloudVaultPushTimer = setTimeout(() => {
    _expiryCloudVaultPushTimer = null;
    _executeExpiryEditsVaultPush();
  }, 600);
  return Promise.resolve(true);
}

async function reconcileExpiryEditsVaultWithCloud(prefetchedCloudVault = undefined) {
  const cloudVault = (prefetchedCloudVault !== undefined)
    ? prefetchedCloudVault
    : await readExpiryEditsCloudVault();

  const localMasterAt = getExpiryMasterPublishedAt();
  const cloudMasterAt = (cloudVault && cloudVault.masterPublishedAt) ? String(cloudVault.masterPublishedAt).trim() : '';

  // MASTER ADOPTION PATH: When Outlet PC 1 publishes a new Google Sheet Master, other devices
  // cleanly adopt the cloud canonical vault & strip all old ROW_* keys so stale local caches never echo back.
  if (cloudMasterAt && (!localMasterAt || cloudMasterAt > localMasterAt)) {
    const adoptedEdits = normalizeIncomingEditsMap(stripRowIdKeysFromEditsMap(
      (cloudVault && cloudVault.edits && typeof cloudVault.edits === 'object') ? cloudVault.edits : {}
    ));
    const adoptedCleared = stripRowIdKeysFromClearedSet(
      (cloudVault && Array.isArray(cloudVault.clearedKeys)) ? cloudVault.clearedKeys : []
    );
    const adoptedReactivated = (cloudVault && cloudVault.reactivatedKeys && typeof cloudVault.reactivatedKeys === 'object')
      ? { ...cloudVault.reactivatedKeys }
      : {};

    const prevSuppress = _suppressExpiryCloudVaultPush;
    _suppressExpiryCloudVaultPush = true;
    try {
      _cachedUserEdits = adoptedEdits;
      try { localStorage.setItem(EXPIRY_USER_EDITS_KEY, JSON.stringify(adoptedEdits)); } catch (_) {}
      if (typeof setIdbItem === 'function') {
        setIdbItem(EXPIRY_USER_EDITS_KEY, adoptedEdits).catch(() => {});
      }
      _cachedClearedExpiryKeysSet = adoptedCleared;
      try { localStorage.setItem(EXPIRY_CLEARED_KEYS_KEY, JSON.stringify(Array.from(adoptedCleared))); } catch (_) {}
      saveReactivatedExpiryKeys(adoptedReactivated);
      setExpiryMasterMeta({
        masterPublishedAt: cloudMasterAt,
        masterPublishedBy: cloudVault.masterPublishedBy || '',
        masterRowCount: Number(cloudVault.masterRowCount) || 0
      });
    } finally {
      _suppressExpiryCloudVaultPush = prevSuppress;
    }

    return {
      cloudAvailable: true,
      editsCount: Object.keys(adoptedEdits).length,
      pushedToCloud: false,
      pulledFromCloud: true,
      masterPublishedAt: cloudMasterAt,
      adoptedNewMaster: true
    };
  }

  // 1. Backfill any recent local item edits (only when not adopting a new Sheet Master)
  backfillUserEditsFromLocalItems(expiryItems);

  const isMasterMode = Boolean(localMasterAt || cloudMasterAt);
  const rawLocalEdits = getUserEdits();
  const rawCloudEdits = (cloudVault && cloudVault.edits && typeof cloudVault.edits === 'object') ? cloudVault.edits : {};
  const localEdits = isMasterMode ? stripRowIdKeysFromEditsMap(rawLocalEdits) : rawLocalEdits;
  const cloudEdits = normalizeIncomingEditsMap(isMasterMode ? stripRowIdKeysFromEditsMap(rawCloudEdits) : rawCloudEdits);
  const { merged: mergedEdits, localHasNewer: editsLocalNewer, cloudHasNewer: editsCloudNewer } =
    mergeExpiryUserEditsMaps(localEdits, cloudEdits);

  // 2. Merge reactivated keys (newer timestamp wins)
  const localReactivated = getReactivatedExpiryKeys();
  const cloudReactivated = (cloudVault && cloudVault.reactivatedKeys && typeof cloudVault.reactivatedKeys === 'object')
    ? cloudVault.reactivatedKeys : {};
  const mergedReactivated = { ...cloudReactivated };
  let reactivatedLocalNewer = false;
  Object.keys(localReactivated).forEach(k => {
    const locTs = localReactivated[k] || '';
    const cldTs = cloudReactivated[k] || '';
    if (!cldTs || locTs > cldTs) {
      mergedReactivated[k] = locTs;
      reactivatedLocalNewer = true;
    }
  });

  // 3. Merge cleared tombstones (union of local + cloud, minus keys explicitly reactivated AFTER cloudVault.updatedAt)
  const localClearedRaw = getClearedExpiryKeys();
  const localCleared = isMasterMode ? stripRowIdKeysFromClearedSet(localClearedRaw) : localClearedRaw;
  const cloudClearedArr = (cloudVault && Array.isArray(cloudVault.clearedKeys)) ? cloudVault.clearedKeys : [];
  const cloudClearedSet = isMasterMode
    ? stripRowIdKeysFromClearedSet(cloudClearedArr)
    : new Set(cloudClearedArr.map(k => String(k || '').trim().toUpperCase()).filter(Boolean));
  const cloudVaultTs = (cloudVault && cloudVault.updatedAt) ? new Date(cloudVault.updatedAt).getTime() : 0;

  let clearedLocalNewer = false;
  let clearedCloudNewer = false;
  const mergedCleared = new Set();

  localCleared.forEach(k => {
    const u = String(k || '').trim().toUpperCase();
    if (!u) return;
    mergedCleared.add(u);
    if (!cloudClearedSet.has(u)) clearedLocalNewer = true;
  });

  cloudClearedSet.forEach(u => {
    const reactTs = mergedReactivated[u] ? new Date(mergedReactivated[u]).getTime() : 0;
    // Skip stale cloud tombstone if this batch was explicitly reactivated AFTER the cloud vault update
    if (reactTs > 0 && (!cloudVaultTs || reactTs > cloudVaultTs)) return;
    if (!localCleared.has(u)) clearedCloudNewer = true;
    mergedCleared.add(u);
  });

  // 4. Persist merged state locally without triggering echo push
  const prevSuppress = _suppressExpiryCloudVaultPush;
  _suppressExpiryCloudVaultPush = true;
  try {
    _cachedUserEdits = mergedEdits;
    if (editsCloudNewer || isMasterMode || Object.keys(mergedEdits).length > 0) {
      try { localStorage.setItem(EXPIRY_USER_EDITS_KEY, JSON.stringify(mergedEdits)); } catch (_) {}
      if (typeof setIdbItem === 'function') {
        setIdbItem(EXPIRY_USER_EDITS_KEY, mergedEdits).catch(() => {});
      }
    }
    if (clearedCloudNewer || isMasterMode) {
      _cachedClearedExpiryKeysSet = mergedCleared;
      try { localStorage.setItem(EXPIRY_CLEARED_KEYS_KEY, JSON.stringify(Array.from(mergedCleared))); } catch (_) {}
    }
    saveReactivatedExpiryKeys(mergedReactivated);

    // Merge cloud write-off queue IDs / canonical keys
    if (cloudVault && (Array.isArray(cloudVault.writeOffIds) || Array.isArray(cloudVault.writeOffKeys))) {
      try {
        const curIds = new Set(JSON.parse(localStorage.getItem('pmg_accumulated_write_off_ids') || '[]'));
        let woChanged = false;
        (cloudVault.writeOffIds || []).forEach(id => {
          const s = String(id || '').trim();
          if (s && !curIds.has(s)) { curIds.add(s); woChanged = true; }
        });
        if (Array.isArray(cloudVault.writeOffKeys) && cloudVault.writeOffKeys.length > 0 && Array.isArray(expiryItems)) {
          const keySet = new Set(cloudVault.writeOffKeys);
          expiryItems.forEach(it => {
            if (!it || !it.rowId) return;
            const { itemKey } = buildExpiryEditKeys(it);
            if (keySet.has(itemKey) && !curIds.has(String(it.rowId))) {
              curIds.add(String(it.rowId));
              woChanged = true;
            }
          });
        }
        if (woChanged) {
          localStorage.setItem('pmg_accumulated_write_off_ids', JSON.stringify(Array.from(curIds)));
        }
      } catch (_) {}
    }

    if (Array.isArray(expiryItems) && expiryItems.length > 0) {
      applyUserEdits(expiryItems);
      if (clearedCloudNewer) {
        expiryItems.forEach(it => {
          if (it && isItemMarkedDoneOrCleared(it, mergedCleared)) {
            it.status = 'DONE';
            it.quantity = 0;
            it.remainingQty = 0;
          }
        });
      }
    }
  } finally {
    _suppressExpiryCloudVaultPush = prevSuppress;
  }

  // 5. Push merged vault up if cloud had no vault yet (and local has edits) OR local has strictly newer edits/tombstones
  const compactLocalEditCount = Object.keys(buildCompactCloudEditsMap(mergedEdits)).length;
  const shouldPushToCloud = (!cloudVault && compactLocalEditCount > 0) ||
    editsLocalNewer ||
    reactivatedLocalNewer ||
    (clearedLocalNewer && compactLocalEditCount > 0) ||
    Boolean(localMasterAt && !cloudMasterAt);

  if (shouldPushToCloud) {
    await writeExpiryEditsCloudVault(buildExpiryEditsCloudPayload());
  }

  return {
    cloudAvailable: Boolean(cloudVault),
    editsCount: Object.keys(mergedEdits).length,
    pushedToCloud: shouldPushToCloud,
    pulledFromCloud: editsCloudNewer || clearedCloudNewer,
    masterPublishedAt: cloudMasterAt || localMasterAt,
    adoptedNewMaster: false
  };
}

// Discontinued / fully obsolete SKUs barred from active inventory
const OBSOLETE_DISCONTINUED_SKUS = new Set(['119253', '232903', '102787']);

function isItemMarkedDoneOrCleared(item, clearedKeysSet = null) {
  if (!item) return false;
  const statusUpper = String(item.status || '').trim().toUpperCase();
  const qtyNum = Number(item.quantity);
  const remQtyNum = Number(item.remainingQty);

  // CRITICAL: Any item with positive quantity that has not been explicitly marked DONE/CLEARED/WRITTEN-OFF
  // is active stock and MUST NOT be marked cleared by a stale tombstone!
  if (!isNaN(qtyNum) && qtyNum > 0 && statusUpper !== 'DONE' && statusUpper !== 'COMPLETED' && statusUpper !== 'CLEARED' && statusUpper !== 'WRITTEN-OFF') {
    return false;
  }

  if (statusUpper === 'DONE' || statusUpper === 'COMPLETED' || statusUpper === 'CLEARED') {
    return true;
  }
  if (item.quantity === 0 || (!isNaN(qtyNum) && qtyNum === 0 && item.quantity !== '' && item.quantity !== null && item.quantity !== undefined)) {
    return true;
  }
  if (item.remainingQty !== undefined && item.remainingQty !== null && !isNaN(remQtyNum) && remQtyNum === 0 && String(item.remainingQty).trim() !== '') {
    return true;
  }
  const set = clearedKeysSet || getClearedExpiryKeys();
  if (!set || set.size === 0) return false;

  // IMPORTANT: Do NOT treat bare itemCode as cleared! Expiry tracking is strictly per BATCH.
  // Only explicitly obsolete discontinued SKUs are barred across all batches.
  const codeUpper = String(item.itemCode || '').trim().toUpperCase();
  if (OBSOLETE_DISCONTINUED_SKUS.has(codeUpper)) return true;

  const rId = item.rowId !== undefined && item.rowId !== null ? String(item.rowId).trim() : '';
  if (rId && rId !== 'undefined' && rId !== 'null') {
    const rUpper = rId.toUpperCase();
    if (set.has(`ROW_${rUpper}`)) return true;
  }
  const itemKey = typeof getExpiryItemKey === 'function' ? getExpiryItemKey(item) : '';
  if (itemKey && set.has(itemKey.toUpperCase())) return true;
  const serverKey = typeof buildCanonicalServerItemKey === 'function' ? buildCanonicalServerItemKey(item) : '';
  if (serverKey && set.has(serverKey.toUpperCase())) return true;

  // Canonical batch key check
  const b = (item.branch || 'Kota Sentosa').trim().toUpperCase();
  const c = typeof normalizeProductCode === 'function' ? normalizeProductCode(item.itemCode) : '';
  const d = typeof normalizeProductDesc === 'function' ? normalizeProductDesc(item.itemDescription) : '';
  const bt = typeof normalizeBatchNumber === 'function' ? normalizeBatchNumber(item.batchNumber) : '';
  const expCanon = typeof getCanonicalExpiryDate === 'function' ? getCanonicalExpiryDate(item.expiryDate) : '';
  const canonBatchKey = `${b}|${c ? 'C_' + c : 'D_' + d.slice(0, 30)}|${bt || 'NO_BATCH'}|${expCanon}`;
  if (set.has(canonBatchKey.toUpperCase())) return true;

  // Pooling key check
  const poolKey = typeof getExpiryProductPoolingKey === 'function' ? getExpiryProductPoolingKey(item) : '';
  if (poolKey && set.has(`${poolKey}|${bt || 'NO_BATCH'}|${expCanon}`.toUpperCase())) return true;

  // Also check legacy 3-part key (BRANCH|CODE|BATCH) only if batch is non-generic
  if (codeUpper && codeUpper !== 'N/A' && bt && bt !== 'NO_BATCH') {
    const legacyBatchKey = bt;
    if (set.has(`${b}|${codeUpper}|${legacyBatchKey}`)) return true;
  }
  return false;
}

// ─── UNIQUE ROW IDENTITY, NORMALIZATION & DATA HEALING ENGINE ──────────────
function normalizeProductCode(c) {
  if (!c) return '';
  const s = String(c).trim().toUpperCase();
  if (s === 'N/A' || s === 'NONE' || s === '-' || s === 'UNKNOWN') return '';
  return s.replace(/^0+(?=\d)/, '');
}

function normalizeProductDesc(d) {
  if (!d) return '';
  return String(d).trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function normalizeBatchNumber(b) {
  if (!b) return '';
  const s = String(b).trim().toUpperCase();
  if (s === 'N/A' || s === 'NONE' || s === '-' || s === 'NO_BATCH' || s === 'NO BATCH') return '';
  return s.replace(/[^A-Z0-9]/g, '');
}

function getCanonicalExpiryDate(dateVal) {
  if (!dateVal) return '';
  const parsed = parseExpiryDate(dateVal);
  if (!parsed) {
    const s = String(dateVal).trim();
    const m = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
    if (m) {
      return `${m[1].padStart(2, '0')}/${m[2].padStart(2, '0')}/${m[3]}`;
    }
    return s.toUpperCase();
  }
  return formatExpiryDateDisplay(parsed);
}

function areExpiryItemsSameProduct(a, b) {
  if (!a || !b) return false;
  const bA = (a.branch || 'Kota Sentosa').trim().toUpperCase();
  const bB = (b.branch || 'Kota Sentosa').trim().toUpperCase();
  if (bA !== bB) return false;

  const cA = normalizeProductCode(a.itemCode);
  const cB = normalizeProductCode(b.itemCode);
  const dA = normalizeProductDesc(a.itemDescription);
  const dB = normalizeProductDesc(b.itemDescription);

  if (cA && cB && cA !== 'N/A' && cB !== 'N/A') {
    return (cA === cB);
  }
  if (dA && dB) {
    return (dA === dB || (dA.length >= 8 && dB.length >= 8 && (dA.startsWith(dB) || dB.startsWith(dA))));
  }
  return false;
}

function areExpiryItemsSameProductAndBatch(a, b) {
  if (!areExpiryItemsSameProduct(a, b)) return false;

  const btA = normalizeBatchNumber(a.batchNumber);
  const btB = normalizeBatchNumber(b.batchNumber);
  if (btA !== btB) return false;

  const expA = getCanonicalExpiryDate(a.expiryDate);
  const expB = getCanonicalExpiryDate(b.expiryDate);
  if (expA !== expB) return false;

  return true;
}

function consolidatePendingOcrItems(items) {
  if (!Array.isArray(items) || items.length <= 1) return items || [];
  const map = new Map();
  items.forEach(it => {
    const b = (it.branch || 'Kota Sentosa').trim().toUpperCase();
    const c = normalizeProductCode(it.itemCode);
    const d = normalizeProductDesc(it.itemDescription);
    const bt = normalizeBatchNumber(it.batchNumber);
    const exp = getCanonicalExpiryDate(it.expiryDate);
    const pKey = c ? `C_${c}` : `D_${d.slice(0, 30)}`;
    const groupKey = `${b}|${pKey}|${bt || 'NO_BATCH'}|${exp}`;

    if (!map.has(groupKey)) {
      map.set(groupKey, { ...it, quantity: Number(it.quantity) || 1 });
    } else {
      const existing = map.get(groupKey);
      existing.quantity = (Number(existing.quantity) || 0) + (Number(it.quantity) || 1);
      if (it.sourceFile && !String(existing.sourceFile || '').includes(it.sourceFile)) {
        existing.sourceFile = `${existing.sourceFile || ''}, ${it.sourceFile}`.replace(/^,\s*/, '');
      }
      if (it.autoCorrected) existing.autoCorrected = true;
      if (it.isShortDated) existing.isShortDated = true;
    }
  });
  return Array.from(map.values());
}

function healAndConsolidateExpiryItems(items) {
  if (!Array.isArray(items) || items.length === 0) return items || [];

  const prevSuppress = _suppressExpiryCloudVaultPush;
  _suppressExpiryCloudVaultPush = true;
  beginClearedKeysBatch();
  try {
    const clearedSet = getClearedExpiryKeys();

    // Enforce guaranteed tombstones for known obsolete/cleared items across computers
    const guaranteedTombstones = [
      '14', 'ROW_14', 'ROW_1815', 'ROW_3675', 'ROW_3676', 'ROW_3678',
      'ROW_1818', 'ROW_3383',
      'KOTA SENTOSA|123590|NO_BATCH_12/11/2026_YUMMY BITES (APPLE)|12/11/2026',
      'KOTA SENTOSA|123590|NO_BATCH_12/10/2026_YUMMY BITES (APPLE)|12/10/2026',
      'KOTA SENTOSA|145662|612125-A|30/11/2026',
      'KOTA SENTOSA|145662|612125A|30/11/2026'
    ];
    for (let g = 0; g < guaranteedTombstones.length; g++) {
      addClearedExpiryKey(guaranteedTombstones[g]);
    }
    removeClearedExpiryKey('17');
    removeClearedExpiryKey('ROW_17');
    removeClearedExpiryKey('ROW_3526');
    removeClearedExpiryKey('ROW_4086');

    const resultMap = new Map();

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (!it) continue;
      stripTransientExpiryFieldsFromItem(it);

      if (isItemMarkedDoneOrCleared(it, clearedSet)) {
        it.status = 'DONE';
        it.quantity = 0;
        it.remainingQty = 0;
      }

      const descUpper = String(it.itemDescription || '').toUpperCase();
      const expCanon = getCanonicalExpiryDate(it.expiryDate);

      // Rule A: Yummy Bites Apple Nov 2026 or Oct 2026 is obsolete / DONE
      if (/YUMMY BITES.*APPLE/i.test(descUpper) && (expCanon === '12/11/2026' || expCanon === '12/10/2026')) {
        it.status = 'DONE';
        it.quantity = 0;
      }

      // Rule B: Athomer Mini Propolis batch 612125-A with 30/11/2026 is obsolete / DONE
      const btNorm = normalizeBatchNumber(it.batchNumber);
      if (/ATHOMER.*PROPOLIS/i.test(descUpper) && btNorm === '612125A' && expCanon === '30/11/2026') {
        it.status = 'DONE';
        it.quantity = 0;
      }

      // General consolidation:
      // When multiple records share the EXACT same branch, product, batch, and canonical expiry date:
      // Consolidate them into a single authoritative record.
      const b = (it.branch || 'Kota Sentosa').trim().toUpperCase();
      const c = normalizeProductCode(it.itemCode);
      const d = normalizeProductDesc(it.itemDescription);
      const bt = btNorm;
      const isDone = (it.status === 'DONE' || it.status === 'Cleared' || Number(it.quantity) === 0 || isItemMarkedDoneOrCleared(it, clearedSet));

      // CRITICAL: Grouping strictly by batch identity, WITHOUT DONE/ACTIVE suffix!
      // This guarantees that any duplicate copy of a cleared batch NEVER pops back out as an active item!
      const batchGroupKey = `${b}|${c ? 'C_' + c : 'D_' + d.slice(0, 30)}|${bt || 'NO_BATCH'}|${expCanon}`;

      if (!resultMap.has(batchGroupKey)) {
        resultMap.set(batchGroupKey, it);
      } else {
        const existing = resultMap.get(batchGroupKey);
        const existingDone = isItemMarkedDoneOrCleared(existing, clearedSet) || existing.status === 'DONE' || Number(existing.quantity) === 0;
        const itDone = isDone;

        if (existingDone && itDone) {
          // Both copies are done: preserve permanently DONE status
          existing.status = 'DONE';
          existing.quantity = 0;
          existing.remainingQty = 0;
          existing.clearedAt = existing.clearedAt || it.clearedAt || new Date().toISOString();
          if (it.rowId) addClearedExpiryKey(`ROW_${it.rowId}`);
          if (existing.rowId) addClearedExpiryKey(`ROW_${existing.rowId}`);
        } else if (!existingDone && !itDone) {
          const srcA = String(existing.sourceFile || '').trim().toLowerCase();
          const srcB = String(it.sourceFile || '').trim().toLowerCase();
          const bothQuickEntry = srcA === 'manual quick entry' && srcB === 'manual quick entry';
          if (bothQuickEntry) {
            // Historical duplicate Quick Add appends (same branch/code/batch/expiry & sourceFile='Manual Quick Entry'):
            // Deduplicate instead of multiplying quantities (e.g. 1 + 1 + 1 stays 1).
            existing.quantity = Math.max(Number(existing.quantity) || 0, Number(it.quantity) || 0);
            existing.remainingQty = existing.quantity;
            // Prefer the latest numeric Google Sheet rowId so future updates target the newest Sheet row
            const existNumId = /^\d+$/.test(String(existing.rowId || '').trim()) ? parseInt(existing.rowId, 10) : 0;
            const itNumId = /^\d+$/.test(String(it.rowId || '').trim()) ? parseInt(it.rowId, 10) : 0;
            if (itNumId > existNumId) {
              existing.rowId = it.rowId;
            }
          } else {
            // Both copies are active invoice lines: sum quantities!
            existing.quantity = (Number(existing.quantity) || 0) + (Number(it.quantity) || 0);
            existing.remainingQty = existing.quantity;
          }
          if (it.sourceFile && !String(existing.sourceFile || '').includes(it.sourceFile)) {
            existing.sourceFile = `${existing.sourceFile || ''}, ${it.sourceFile}`.replace(/^,\s*/, '');
          }
          if (!existing.actionPlan && it.actionPlan) existing.actionPlan = it.actionPlan;
          if (existing.offeredPrice === undefined && it.offeredPrice !== undefined) existing.offeredPrice = it.offeredPrice;
          if (existing.clearancePrice === undefined && it.clearancePrice !== undefined) existing.clearancePrice = it.clearancePrice;
          if (it.lastUpdated && (!existing.lastUpdated || it.lastUpdated > existing.lastUpdated)) {
            existing.lastUpdated = it.lastUpdated;
            if (it.updatedBy) existing.updatedBy = it.updatedBy;
            if (it.actionPlan) existing.actionPlan = it.actionPlan;
            if (it.offeredPrice !== undefined) existing.offeredPrice = it.offeredPrice;
            if (it.clearancePrice !== undefined) existing.clearancePrice = it.clearancePrice;
          }
        } else {
          // One copy is done, but the other is active (e.g. newly received invoice stock):
          // Active stock with positive quantity reactivates the batch!
          const activeItem = !existingDone ? existing : it;
          if (Number(activeItem.quantity) > 0) {
            existing.status = 'Active';
            existing.quantity = Number(activeItem.quantity);
            existing.remainingQty = existing.quantity;
            delete existing.clearedAt;
            if (activeItem.sourceFile) existing.sourceFile = activeItem.sourceFile;
            if (existing.rowId) removeClearedExpiryKey(`ROW_${existing.rowId}`);
            removeClearedExpiryKey(batchGroupKey);
          } else {
            existing.status = 'DONE';
            existing.quantity = 0;
            existing.remainingQty = 0;
          }
        }
      }
    }

    return Array.from(resultMap.values());
  } finally {
    endClearedKeysBatch();
    _suppressExpiryCloudVaultPush = prevSuppress;
  }
}

function getExpiryRowUid(it, fallbackIdx = '') {
  if (!it) return '';
  if (it.rowId !== undefined && it.rowId !== null) {
    const s = String(it.rowId).trim();
    if (s !== '' && s !== 'undefined' && s !== 'null' && s !== 'NaN') return s;
  }
  if (it.tempId !== undefined && it.tempId !== null) {
    const t = String(it.tempId).trim();
    if (t !== '' && t !== 'undefined' && t !== 'null') return t;
  }
  const b = String(it.branch || 'KS').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  const c = String(it.itemCode || 'NA').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  const bt = String(it.batchNumber || 'NB').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  const exp = String(it.expiryDate || 'NE').replace(/[^a-zA-Z0-9]/g, '');
  const desc = String(it.itemDescription || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 12);
  return `EXP_${b}_${c}_${bt}_${exp}_${desc}${fallbackIdx !== '' ? '_' + fallbackIdx : ''}`;
}

function findExpiryItemById(rowId) {
  if (rowId === undefined || rowId === null) return null;
  if (typeof rowId === 'object') return rowId;
  const target = String(rowId).trim();
  if (!target || target === 'undefined' || target === 'null' || target === 'NaN') return null;

  const fastHit = getExpiryRowIdMap().get(target);
  if (fastHit) return fastHit;

  return expiryItems.find(it => {
    if (!it) return false;
    if (it.rowId !== undefined && it.rowId !== null && String(it.rowId).trim() === target) return true;
    if (it.tempId !== undefined && it.tempId !== null && String(it.tempId).trim() === target) return true;
    return getExpiryRowUid(it) === target;
  }) || null;
}

function ensureUniqueExpiryRowIds(itemsArray) {
  if (!Array.isArray(itemsArray)) return [];

  // 1. Filter out synthetic test items (TEST-0..TEST-999 / Test Product 0..999 / TEST-B...)
  const cleaned = itemsArray.filter(it => !isSyntheticTestExpiryItem(it));

  // 2. Auto-heal misplaced Galvus Met 50/500 (expiry 03/2027) clearance promo that landed on 195 ENO BOTTLE (expiry 10/2028)
  const enoMisplaced = cleaned.find(it =>
    String(it.itemCode || '').trim() === '21022327' &&
    String(it.itemDescription || '').toUpperCase().includes('ENO BOTTLE') &&
    (Number(it.offeredPrice) === 115.5 || Number(it.normalPrice) === 128 || (String(it.expiryDate || '').includes('2028') && String(it.actionPlan || '').toLowerCase().includes('clearance')))
  );
  const galvus0327 = cleaned.find(it => {
    const codeNorm = String(it.itemCode || '').trim().replace(/^0+/, '');
    const descUp = String(it.itemDescription || '').toUpperCase();
    const expStr = String(it.expiryDate || '').trim();
    return (codeNorm === '11090' || (descUp.includes('GALVUS') && descUp.includes('50/500'))) &&
           (expStr.includes('03/2027') || expStr.includes('3/2027') || expStr.includes('2027-03'));
  });

  if (galvus0327 && enoMisplaced) {
    if (!galvus0327.offeredPrice) {
      const offPrice = Number(enoMisplaced.offeredPrice) || 115.5;
      galvus0327.offeredPrice = offPrice;
      galvus0327.clearancePrice = offPrice;
      galvus0327.normalPrice = Number(enoMisplaced.normalPrice) || 128;
      galvus0327.actionPlan = `Clearance Promo (Offer: RM ${offPrice.toFixed(2)})`;
      galvus0327.tagTheme = enoMisplaced.tagTheme || 'neon';
      galvus0327.tagSize = enoMisplaced.tagSize || 'compact';
      galvus0327.tagPrintTarget = enoMisplaced.tagPrintTarget || 'a4';
      galvus0327.promoBanner = enoMisplaced.promoBanner || '🔥 CLEARANCE SALE';
      galvus0327.promoRemark = enoMisplaced.promoRemark || '* While Stocks Last · Short Expiry Deal';
      galvus0327.showBarcode = false;
      galvus0327.pricingUpdatedAt = enoMisplaced.pricingUpdatedAt || new Date().toISOString();
      galvus0327.lastUpdated = new Date().toISOString();
    }
    delete enoMisplaced.offeredPrice;
    delete enoMisplaced.clearancePrice;
    delete enoMisplaced.normalPrice;
    delete enoMisplaced.actionPlan;
    delete enoMisplaced.tagTheme;
    delete enoMisplaced.tagSize;
    delete enoMisplaced.tagPrintTarget;
    delete enoMisplaced.promoBanner;
    delete enoMisplaced.promoRemark;
    delete enoMisplaced.pricingUpdatedAt;
  }

  // 3. Heal and consolidate duplicate items sharing the same branch, product, batch, and canonical expiry
  const healed = healAndConsolidateExpiryItems(cleaned);

  // 4. Assign guaranteed-unique deterministic rowId to every item
  const usedIds = new Set();
  healed.forEach((it, idx) => {
    const rawId = it.rowId !== undefined && it.rowId !== null ? String(it.rowId).trim() : '';
    const isValidRaw = rawId !== '' && rawId !== 'undefined' && rawId !== 'null' && rawId !== 'NaN';
    if (isValidRaw && !usedIds.has(rawId)) {
      usedIds.add(rawId);
      return;
    }

    let candidate = '';
    const rawTemp = it.tempId !== undefined && it.tempId !== null ? String(it.tempId).trim() : '';
    if (rawTemp && rawTemp !== 'undefined' && rawTemp !== 'null' && !usedIds.has(rawTemp)) {
      candidate = rawTemp;
    } else {
      const b = String(it.branch || 'KS').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
      const c = String(it.itemCode || 'NA').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
      const bt = String(it.batchNumber || 'NB').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
      const exp = String(it.expiryDate || 'NE').replace(/[^a-zA-Z0-9]/g, '');
      const desc = String(it.itemDescription || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 12);
      const base = `EXP_${isValidRaw ? rawId + '_' : ''}${b}_${c}_${bt}_${exp}_${desc}`;
      candidate = base;
      let suffix = 1;
      while (usedIds.has(candidate)) {
        candidate = `${base}_${idx}_${suffix++}`;
      }
    }
    it.rowId = candidate;
    usedIds.add(String(candidate));
  });

  return healed;
}
window.ensureUniqueExpiryRowIds = ensureUniqueExpiryRowIds;

function initDefaultClearedTombstones() {
  const prevSuppress = _suppressExpiryCloudVaultPush;
  _suppressExpiryCloudVaultPush = true;
  beginClearedKeysBatch();
  try {
    const isMasterMode = Boolean(getExpiryMasterPublishedAt());
    // Ensure default cleared SKUs and records are in persistent tombstone (canonical keys always safe; ROW_* only pre-Master)
    addClearedExpiryKey('119253');
    addClearedExpiryKey('KOTA SENTOSA|119253|NO_BATCH');
    addClearedExpiryKey('232903');
    addClearedExpiryKey('KOTA SENTOSA|232903|DLVL');
    addClearedExpiryKey('102787');
    addClearedExpiryKey('KOTA SENTOSA|102787|5F01097');
    addClearedExpiryKey('KOTA SENTOSA|102787|5H04819');
    addClearedExpiryKey('KOTA SENTOSA|123590|NO_BATCH_12/11/2026_YUMMY BITES (APPLE)|12/11/2026');
    addClearedExpiryKey('KOTA SENTOSA|123590|NO_BATCH_12/10/2026_YUMMY BITES (APPLE)|12/10/2026');
    addClearedExpiryKey('KOTA SENTOSA|145662|612125-A|30/11/2026');
    addClearedExpiryKey('KOTA SENTOSA|145662|612125A|30/11/2026');
    if (!isMasterMode) {
      addClearedExpiryKey('ROW_6951');
      addClearedExpiryKey('ROW_321');
      addClearedExpiryKey('ROW_7076');
      addClearedExpiryKey('ROW_7109');
      addClearedExpiryKey('ROW_14');
      addClearedExpiryKey('ROW_1815');
      addClearedExpiryKey('ROW_3675');
      addClearedExpiryKey('ROW_3676');
      addClearedExpiryKey('ROW_3678');
      addClearedExpiryKey('ROW_1818');
      addClearedExpiryKey('ROW_3383');
    }

    // Purge any accidental bare number or product code tombstones if any were stored in client localStorage
    removeClearedExpiryKey('112551');
    removeClearedExpiryKey('3952');
    removeClearedExpiryKey('ROW_3952');
    removeClearedExpiryKey('1076');
    removeClearedExpiryKey('ROW_1076');
    removeClearedExpiryKey('14');
    removeClearedExpiryKey('N/A');
    removeClearedExpiryKey('ROW_UNDEFINED');
    removeClearedExpiryKey('ROW_NULL');
    removeClearedExpiryKey('17');
    removeClearedExpiryKey('ROW_17');
    removeClearedExpiryKey('ROW_3526');
    removeClearedExpiryKey('ROW_4086');
  } finally {
    endClearedKeysBatch();
    _suppressExpiryCloudVaultPush = prevSuppress;
  }
}

// ─── INITIALIZATION ───────────────────────────────────────────────────────────
function initExpiryModule() {
  initHqReturnPolicy();
  setupExpiryEventListeners();
  updateAccountsShareUi(document.getElementById('expiryBranchFilter')?.value || 'Kota Sentosa');

  const expiryTabContent = document.getElementById('content-expiry');
  const hasLocalExpiry = Boolean(localStorage.getItem(EXPIRY_STORAGE_KEY));

  // Double-redundancy: Recover user edits from IndexedDB backup if localStorage was ever cleared
  const recoverUserEditsPromise = (typeof getIdbItem === 'function')
    ? getIdbItem(EXPIRY_USER_EDITS_KEY).then(idbEdits => {
        if (idbEdits && typeof idbEdits === 'object' && Object.keys(idbEdits).length > 0) {
          const localEdits = getUserEdits();
          const rawMerged = { ...idbEdits, ...localEdits };
          const mergedEdits = getExpiryMasterPublishedAt() ? stripRowIdKeysFromEditsMap(rawMerged) : rawMerged;
          _cachedUserEdits = mergedEdits;
          try { localStorage.setItem(EXPIRY_USER_EDITS_KEY, JSON.stringify(mergedEdits)); } catch (_) {}
          if (expiryItems.length > 0) {
            applyUserEdits(expiryItems);
            if (expiryTabContent && !expiryTabContent.classList.contains('hidden')) {
              renderExpiryUI();
            }
          }
        }
      }).catch(console.warn)
    : Promise.resolve();

  const finalizePostHydration = () => {
    _expiryHydratingFromIdb = false;
    // Release static 1.9MB seed array from V8 heap once authoritative dataset is hydrated
    if (expiryItems.length > 0 && window.PMG_SEED_EXPIRY_DATA && window.PMG_SEED_EXPIRY_DATA !== expiryItems) {
      window.PMG_SEED_EXPIRY_DATA = null;
    }
    loadAccumulatedWriteOffItems();
    if (expiryTabContent && !expiryTabContent.classList.contains('hidden')) {
      renderExpiryUI();
    }
    // Fetch fresh data from Google Sheet in background (after IDB hydration so they never race!)
    syncExpiryFromSheets(false);
  };

  if (hasLocalExpiry || typeof safeStorageGet !== 'function') {
    loadLocalExpiryData();
    loadAccumulatedWriteOffItems();
    if (expiryTabContent && !expiryTabContent.classList.contains('hidden')) {
      renderExpiryUI();
    }
    if (typeof safeStorageGet === 'function') {
      safeStorageGet(EXPIRY_STORAGE_KEY).then(idbItems => {
        if (Array.isArray(idbItems) && idbItems.length > 0) {
          expiryItems = ensureUniqueExpiryRowIds(idbItems);
          expiryItems.forEach(it => {
            // v105: Removed hardcoded 151766 resurrection hack
          });
          applyUserEdits(expiryItems);
          invalidateExpiryCaches();
        }
      }).catch(console.warn).finally(() => recoverUserEditsPromise.finally(finalizePostHydration));
    } else {
      recoverUserEditsPromise.finally(finalizePostHydration);
    }
  } else {
    // Fast-path: localStorage was offloaded to IndexedDB (>1.2MB). Hydrate directly from IndexedDB
    // instead of needlessly cloning & healing 7,762 seed rows only to discard them 20ms later!
    initDefaultClearedTombstones();
    _expiryHydratingFromIdb = true;
    safeStorageGet(EXPIRY_STORAGE_KEY).then(idbItems => {
      if (Array.isArray(idbItems) && idbItems.length > 0) {
        expiryItems = ensureUniqueExpiryRowIds(idbItems);
        expiryItems.forEach(it => {
          // v105: Removed hardcoded 151766 resurrection hack
        });
        applyUserEdits(expiryItems);
        invalidateExpiryCaches();
      } else if (!getExpiryMasterPublishedAt() && Array.isArray(window.PMG_SEED_EXPIRY_DATA) && window.PMG_SEED_EXPIRY_DATA.length > 0) {
        expiryItems = ensureUniqueExpiryRowIds(window.PMG_SEED_EXPIRY_DATA);
        applyUserEdits(expiryItems);
        invalidateExpiryCaches();
        saveLocalExpiryData({ skipHeal: true });
      }
    }).catch(err => {
      console.warn('[PMG Expiry] IDB hydration fallback:', err);
      loadLocalExpiryData();
    }).finally(() => recoverUserEditsPromise.finally(finalizePostHydration));
  }

  // Auto-sync when user returns to this tab & flush pending Cloud Vault edits when hiding/closing
  if (!initExpiryModule._visibilityListenerAdded) {
    initExpiryModule._visibilityListenerAdded = true;
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        if (_expiryCloudVaultPushTimer || _userEditsDirty) {
          flushUserEdits();
          schedulePushExpiryEditsVaultToCloud(true);
        }
      } else if (!window._pmgExpiryOcrInProgress) {
        if (typeof flushExpirySyncOutbox === 'function') {
          flushExpirySyncOutbox().catch(() => {});
        }
        const now = Date.now();
        if (now - (window._lastExpirySheetsSyncTime || 0) > 30000) {
          syncExpiryFromSheets(false);
        }
      }
    });
    window.addEventListener('online', () => {
      if (!window._pmgExpiryOcrInProgress) {
        if (typeof flushExpirySyncOutbox === 'function') {
          flushExpirySyncOutbox().then(() => syncExpiryFromSheets(false)).catch(() => {});
        } else {
          syncExpiryFromSheets(false);
        }
      }
    });
    if (typeof setInterval === 'function') {
      initExpiryModule._deltaPollInterval = setInterval(() => {
        if (typeof document === 'undefined' || document.hidden) return;
        const tabEl = document.getElementById('content-expiry');
        if (!tabEl || tabEl.classList.contains('hidden')) return;
        if (window._pmgExpiryOcrInProgress) return;
        if (typeof window.isPmgSyncPaused === 'function' && window.isPmgSyncPaused()) return;
        if (typeof flushExpirySyncOutbox === 'function') {
          flushExpirySyncOutbox().catch(() => {});
        }
        if (typeof syncExpiryEditsDeltaFromCloud === 'function') {
          syncExpiryEditsDeltaFromCloud().catch(() => {});
        }
      }, 30000);
    }
    window.addEventListener('pagehide', () => {
      if (_expiryCloudVaultPushTimer || _userEditsDirty) {
        flushUserEdits();
        schedulePushExpiryEditsVaultToCloud(true);
      }
    });
  }
}

function loadLocalExpiryData() {
  initDefaultClearedTombstones();
  const isMasterMode = Boolean(getExpiryMasterPublishedAt());

  try {
    const raw = localStorage.getItem(EXPIRY_STORAGE_KEY);
    if (raw) {
      expiryItems = JSON.parse(raw);
    }
    // Only preload static Kota Sentosa seed before Google Sheet Master Mode is published
    if (!isMasterMode && (!expiryItems || expiryItems.length < 500) && Array.isArray(window.PMG_SEED_EXPIRY_DATA) && window.PMG_SEED_EXPIRY_DATA.length > 0) {
      console.log(`[PMG Expiry] Preloading ${window.PMG_SEED_EXPIRY_DATA.length} master seed records for Kota Sentosa...`);
      expiryItems = window.PMG_SEED_EXPIRY_DATA;
    }

    expiryItems = ensureUniqueExpiryRowIds(expiryItems);
    // Self-healing: Reactivate 151766 from incoming stock if stale localStorage had it marked 0 or DONE
    if (Array.isArray(expiryItems)) {
      expiryItems.forEach(it => {
        // v105: Removed hardcoded 151766 resurrection hack
      });
    }
    applyUserEdits(expiryItems);

    // Strictly enforce DONE / Cleared status on any items in tombstone set
    const clearedSet = getClearedExpiryKeys();
    if (Array.isArray(expiryItems)) {
      expiryItems.forEach(it => {
        if (isItemMarkedDoneOrCleared(it, clearedSet)) {
          it.status = 'DONE';
          it.quantity = 0;
        }
      });
    }
    invalidateExpiryCaches();
    // CRITICAL: DO NOT call saveLocalExpiryData() here!
    // In db.js, safeStorageSet offloads large payloads (>1.2MB) from localStorage to IndexedDB.
    // If localStorage was empty because it was offloaded, calling saveLocalExpiryData() here with
    // seed data would OVERWRITE the user's edits in IndexedDB before safeStorageGet could even read them!
  } catch (e) {
    console.warn('[PMG Expiry] Error reading local expiry data:', e);
    if (!isMasterMode && Array.isArray(window.PMG_SEED_EXPIRY_DATA)) {
      expiryItems = ensureUniqueExpiryRowIds(window.PMG_SEED_EXPIRY_DATA);
    } else {
      expiryItems = [];
    }
    invalidateExpiryCaches();
  }
}

function _flushExpiryIdbSaveQueue() {
  if (_expiryIdbSaveInFlight || typeof safeStorageSet !== 'function') return;
  _expiryIdbSaveInFlight = true;
  _expiryIdbSaveQueued = false;
  safeStorageSet(EXPIRY_STORAGE_KEY, expiryItems)
    .catch(err => console.warn('[PMG Expiry] Async IDB save warning:', err))
    .finally(() => {
      _expiryIdbSaveInFlight = false;
      if (_expiryIdbSaveQueued) {
        _flushExpiryIdbSaveQueue();
      }
    });
}

function saveLocalExpiryData(options = {}) {
  try {
    if (!options || !options.skipHeal) {
      expiryItems = ensureUniqueExpiryRowIds(expiryItems);
    } else {
      stripTransientExpiryFields(expiryItems);
    }
    invalidateExpiryCaches();

    if (typeof safeStorageSet === 'function') {
      if (_expiryIdbSaveInFlight) {
        _expiryIdbSaveQueued = true;
      } else {
        _flushExpiryIdbSaveQueue();
      }
    } else {
      localStorage.setItem(EXPIRY_STORAGE_KEY, JSON.stringify(expiryItems));
    }
  } catch (e) {
    console.warn('[PMG Expiry] Error saving local expiry data:', e);
  }
}

// ─── HQ RETURN POLICY ENGINE (LIVE GOOGLE SHEET CROSS-REFERENCE) ───────────────
function initHqReturnPolicy() {
  // Default immediately to bundled multi-category master seed (zero localStorage duplication / quota bloat)
  if (Array.isArray(window.PMG_HQ_RETURN_POLICY_SEED) && window.PMG_HQ_RETURN_POLICY_SEED.length > 0) {
    hqReturnPolicyList = window.PMG_HQ_RETURN_POLICY_SEED;
  }

  // Proactively migrate or clear legacy 1.3MB localStorage copy to relieve Chrome quota & RAM
  try {
    const raw = localStorage.getItem(HQ_RETURN_POLICY_STORAGE_KEY);
    if (raw) {
      const hasCustomSync = Boolean(localStorage.getItem('pmg_hq_return_last_sync'));
      if (hasCustomSync) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length >= 2000) {
          hqReturnPolicyList = parsed;
          if (typeof setIdbItem === 'function') {
            setIdbItem(HQ_RETURN_POLICY_STORAGE_KEY, parsed).then(ok => {
              if (ok) {
                try { localStorage.removeItem(HQ_RETURN_POLICY_STORAGE_KEY); } catch (_) {}
              }
            }).catch(() => {});
          }
        } else {
          localStorage.removeItem(HQ_RETURN_POLICY_STORAGE_KEY);
        }
      } else {
        // Static seed copy in localStorage — already bundled in js/hq_return_policy.js
        localStorage.removeItem(HQ_RETURN_POLICY_STORAGE_KEY);
      }
    }
  } catch (e) {
    console.warn('[PMG Expiry] Error reading legacy HQ policy data:', e);
  }

  try {
    const rawVendors = localStorage.getItem('pmg_hq_direct_vendors');
    if (rawVendors) {
      window.PMG_HQ_DIRECT_VENDORS = JSON.parse(rawVendors);
    }
  } catch (e) {}

  buildHqReturnPolicyMaps();
  updateHqPolicyHeaderBadge();

  // Hydrate custom live-synced HQ Return Policy from IndexedDB if user previously synced from Google Sheets
  if (typeof getIdbItem === 'function') {
    getIdbItem(HQ_RETURN_POLICY_STORAGE_KEY).then(idbPolicy => {
      if (Array.isArray(idbPolicy) && idbPolicy.length >= 2000) {
        hqReturnPolicyList = idbPolicy;
        buildHqReturnPolicyMaps();
        updateHqPolicyHeaderBadge();
        // Release bundled static seed once replaced by live-synced IDB catalog
        if (window.PMG_HQ_RETURN_POLICY_SEED && window.PMG_HQ_RETURN_POLICY_SEED !== hqReturnPolicyList) {
          window.PMG_HQ_RETURN_POLICY_SEED = null;
        }
        const expiryTabContent = document.getElementById('content-expiry');
        if (expiryTabContent && !expiryTabContent.classList.contains('hidden')) {
          renderExpiryUI();
        }
      }
    }).catch(() => {});
  }
}

function buildHqReturnPolicyMaps() {
  hqReturnPolicyCodeMap.clear();
  hqReturnPolicyDescMap.clear();

  if (!Array.isArray(hqReturnPolicyList)) return;

  for (const item of hqReturnPolicyList) {
    if (!item) continue;
    const code = String(item.code || '').trim();
    if (code && code !== 'N/A') {
      hqReturnPolicyCodeMap.set(code, item);
      const stripped = code.replace(/^0+/, '');
      if (stripped && !hqReturnPolicyCodeMap.has(stripped)) {
        hqReturnPolicyCodeMap.set(stripped, item);
      }
    }
    const desc = String(item.desc || '').trim().toUpperCase();
    if (desc) {
      if (!hqReturnPolicyDescMap.has(desc)) {
        hqReturnPolicyDescMap.set(desc, item);
      }
    }
  }
}

function updateHqPolicyHeaderBadge() {
  const pill = document.getElementById('hqReturnStatusCountPill');
  const modalBadge = document.getElementById('modalHqPolicyCountBadge');
  const lastSyncEl = document.getElementById('hqReturnLastSyncTime');

  const count = Array.isArray(hqReturnPolicyList) ? hqReturnPolicyList.length : 0;
  if (pill) pill.textContent = `${count} Rules Active (All Categories)`;
  if (modalBadge) modalBadge.textContent = `${count} Items`;

  const lastSync = localStorage.getItem('pmg_hq_return_last_sync');
  if (lastSyncEl && lastSync) {
    try {
      const d = new Date(lastSync);
      lastSyncEl.textContent = `Synced: ${d.toLocaleDateString()} ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
    } catch (e) {
      lastSyncEl.textContent = 'Live Google Sheet (Multi-Tab)';
    }
  }
}

function getHqPolicyForItem(it) {
  if (!it) return null;
  const code = String(it.itemCode || '').trim();
  if (code && code !== 'N/A') {
    if (hqReturnPolicyCodeMap.has(code)) return hqReturnPolicyCodeMap.get(code);
    const stripped = code.replace(/^0+/, '');
    if (stripped && hqReturnPolicyCodeMap.has(stripped)) return hqReturnPolicyCodeMap.get(stripped);
  }
  const desc = String(it.itemDescription || '').trim().toUpperCase();
  if (desc && hqReturnPolicyDescMap.has(desc)) return hqReturnPolicyDescMap.get(desc);

  return null;
}

function getItemHqReturnStatus(it) {
  const pol = getHqPolicyForItem(it);
  if (!pol) return 'UNLISTED';
  return String(pol.status || 'NON-RETURNABLE').trim().toUpperCase();
}

function renderHqReturnPolicyBadge(it) {
  const pol = getHqPolicyForItem(it);
  if (!pol) {
    return `
      <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-100 text-slate-500 border border-slate-200" title="Item not explicitly listed in HQ return matrix. Standard brand terms apply.">
        <i class="fa-regular fa-circle-question text-[9px] text-slate-400"></i> Unlisted
      </span>`;
  }

  const status = (pol.status || 'NON-RETURNABLE').toUpperCase();
  const brand = escHtml(pol.brand || '');
  const cat = escHtml(pol.category || '');
  const tooltip = escHtml(pol.policy || pol.summary || 'HQ Policy Rule');
  const catBadge = cat ? `<span class="text-[8px] font-bold px-1 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 uppercase">${cat}</span>` : '';

  if (status === 'NON-RETURNABLE') {
    return `
      <div class="inline-flex flex-col items-center gap-0.5">
        <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200" title="${tooltip}">
          <i class="fa-solid fa-ban text-[9px] text-rose-600"></i> Non-Returnable
        </span>
        <div class="flex items-center gap-1">
          ${catBadge}
          ${brand ? `<span class="text-[9px] font-mono text-gray-400">${brand}</span>` : ''}
        </div>
      </div>`;
  }

  if (status === 'RETURNABLE') {
    return `
      <div class="inline-flex flex-col items-center gap-0.5">
        <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200" title="${tooltip}">
          <i class="fa-solid fa-circle-check text-[9px] text-emerald-600"></i> Returnable
        </span>
        <div class="flex items-center gap-1">
          ${catBadge}
          ${brand ? `<span class="text-[9px] font-mono text-emerald-700 font-semibold">${brand}</span>` : ''}
        </div>
      </div>`;
  }

  return `
    <div class="inline-flex flex-col items-center gap-0.5">
      <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200" title="${tooltip}">
        <i class="fa-solid fa-triangle-exclamation text-[9px] text-amber-600"></i> Special
      </span>
      <div class="flex items-center gap-1">
        ${catBadge}
        ${brand ? `<span class="text-[9px] font-mono text-amber-700 font-semibold">${brand}</span>` : ''}
      </div>
    </div>`;
}

function parseCsvLines(csvText) {
  const lines = [];
  let currentRow = [];
  let currentVal = '';
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i++) {
    const char = csvText[i];
    const nextChar = csvText[i + 1];

    if (char === '"') {
      if (inQuotes && nextChar === '"') {
        currentVal += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      currentRow.push(currentVal.trim());
      currentVal = '';
    } else if ((char === '\r' || char === '\n') && !inQuotes) {
      if (char === '\r' && nextChar === '\n') i++;
      currentRow.push(currentVal.trim());
      if (currentRow.some(col => col.length > 0)) {
        lines.push(currentRow);
      }
      currentRow = [];
      currentVal = '';
    } else {
      currentVal += char;
    }
  }
  if (currentVal || currentRow.length > 0) {
    currentRow.push(currentVal.trim());
    if (currentRow.some(col => col.length > 0)) {
      lines.push(currentRow);
    }
  }
  return lines;
}

function extractCellString(cell) {
  if (!cell || cell.value === null || cell.value === undefined) return '';
  const val = cell.value;
  if (typeof val === 'object') {
    if (val.richText) return val.richText.map(t => t.text).join('').trim();
    if (val.text) return String(val.text).trim();
    if (val.result !== undefined) return String(val.result).trim();
  }
  return String(val).trim();
}

function classifyHqPolicyText(policyText) {
  if (!policyText) return { status: 'NON-RETURNABLE', summary: 'Standard HQ policy: non-returnable for expired stock.' };
  const raw = policyText.trim();
  const up = raw.toUpperCase();

  if (
    up.includes('INFORM SALES REP') ||
    up.includes('REFER TO LOCAL REP') ||
    up.includes('REFER TO YOUR LOCAL SALES REP') ||
    up.includes('THOMAS') ||
    up.includes('UNDER WARRANTY') ||
    up.includes('CAN ASK PURCHASER') ||
    up.includes('ASK PURCHASER TO REQUEST') ||
    up.includes('ASK PURCHASER REQUEST') ||
    up.includes('PLEASE INFORM THE PURCHASER') ||
    up.includes('REPORT WFR TEST CARDS') ||
    up.includes('CONTACT SUPPLIER')
  ) {
    return {
      status: 'SPECIAL',
      summary: raw.length > 85 ? raw.substring(0, 82) + '...' : raw
    };
  }

  const isReturnableTerm = (
    up.includes('RETURNABLE WITHIN') ||
    up.includes('RETURN BEFORE EXPIRY') ||
    up.includes('RECOMMEND TO RETURN BEFORE') ||
    up.includes('ONLY ACCEPT RETURN BEFORE') ||
    up.includes('ONLY ACCEPT RETURN WITHIN') ||
    up.includes('CAN RETURN TO SCD') ||
    up.includes('PRODUCTS ARE RETURNABLE') ||
    up.includes('RETURN ARE ACCEPTED') ||
    up.includes('RETURNABLE, STOCK NO NEED RETURN') ||
    up.includes('RETURNABLE:') ||
    (up.includes('RETURNABLE') && !up.includes('NON-RETURNABLE') && !up.includes('NON RETURNABLE') && !up.includes('NOT RETURNABLE'))
  );

  const isReturnableBeforeExpiryOnly = (
    (up.includes('NON-RETURNABLE AFTER EXPIR') || up.includes('NON RETURNABLE AFTER EXPIR') || up.includes('NON-RETURABLE AFTER')) &&
    !up.includes('ALL PRODUCTS ARE NON-RETURNABLE') &&
    !up.includes('LOOSE ITEMS')
  );

  if (isReturnableTerm) {
    let summary = raw;
    if (up.includes('BEFORE EXPIRY') || up.includes('BEFORE EXPIRED')) {
      summary = 'Returnable before expiry date';
    } else if (up.includes('WITHIN 1 MONTH') || up.includes('WITHIN 1 MONTHS')) {
      summary = 'Returnable within 1 month after expiry';
    } else if (up.includes('WITHIN 2 MONTH') || up.includes('WITHIN 2 MONTHS')) {
      summary = 'Returnable within 2 months after expiry';
    } else if (up.includes('SABAH') || up.includes('SARAWAK')) {
      summary = raw.length > 85 ? raw.substring(0, 82) + '...' : raw;
    }
    return {
      status: 'RETURNABLE',
      summary: summary.length > 85 ? summary.substring(0, 82) + '...' : summary
    };
  }

  if (isReturnableBeforeExpiryOnly) {
    return {
      status: 'RETURNABLE',
      summary: 'Returnable BEFORE expiry only (strictly non-returnable after expiry)'
    };
  }

  let summary = 'Non-returnable for expiry. (Defect/recall only)';
  if (up.includes('BATCH:')) {
    summary = raw;
  } else if (up.includes('END CONSIGMENT') || up.includes('DELISTED')) {
    summary = 'Delisted / End Consignment - Non-returnable';
  } else if (raw.length > 0 && raw.length <= 80) {
    summary = raw;
  }

  return {
    status: 'NON-RETURNABLE',
    summary: summary
  };
}

async function parseHqReturnPolicyWorkbook(arrayBuffer) {
  const ExcelLib = (typeof ExcelJS !== 'undefined') ? ExcelJS : (window.ExcelJS || null);
  if (!ExcelLib) {
    throw new Error('ExcelJS library is not available in browser runtime.');
  }

  const wb = new ExcelLib.Workbook();
  await wb.xlsx.load(arrayBuffer);

  const categories = ['POISON', 'OTC', 'PC', 'M&B', 'SUP', 'FA', 'EC', 'F&B', 'H&L'];
  const results = [];

  for (const cat of categories) {
    const normCat = cat.replace(/[^A-Z0-9]/g, '');
    let ws = null;
    for (const sheet of wb.worksheets) {
      const normSheet = sheet.name.toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (normSheet === normCat) {
        ws = sheet;
        break;
      }
    }
    if (!ws) continue;

    // Detect PIC text from rows 1-8
    let picText = '';
    for (let r = 1; r <= Math.min(10, ws.rowCount); r++) {
      const row = ws.getRow(r);
      for (let c = 1; c <= 4; c++) {
        const txt = extractCellString(row.getCell(c));
        if (txt.toLowerCase().includes('person in charge') || txt.toLowerCase().includes('pic')) {
          picText = txt;
          break;
        }
      }
      if (picText) break;
    }
    if (picText && window.PMG_HQ_CATEGORY_METADATA && window.PMG_HQ_CATEGORY_METADATA[cat]) {
      window.PMG_HQ_CATEGORY_METADATA[cat].pic = picText;
    }

    // Detect Header Row
    let headerRow = 8;
    for (let r = 1; r <= Math.min(20, ws.rowCount); r++) {
      const c1 = extractCellString(ws.getRow(r).getCell(1)).toUpperCase();
      const c2 = extractCellString(ws.getRow(r).getCell(2)).toUpperCase();
      if (c1.includes('ITEM CODE') || c2.includes('DESCRIPTION')) {
        headerRow = r;
        break;
      }
    }

    let currentBrand = '';
    let currentBrandPolicy = '';

    for (let r = headerRow + 1; r <= ws.rowCount; r++) {
      const row = ws.getRow(r);
      const c1 = extractCellString(row.getCell(1));
      const c2 = extractCellString(row.getCell(2));
      const c3 = extractCellString(row.getCell(3));
      const c4 = extractCellString(row.getCell(4));

      if (!c1 && !c2 && !c3 && !c4) continue;
      if (c1.toLowerCase().includes('all product') || c1.toLowerCase().includes('loose items')) continue;

      if (c3) {
        if (c3 !== currentBrand) {
          currentBrand = c3;
          currentBrandPolicy = '';
        }
      }

      if (c4) {
        if (
          c4.toUpperCase().includes('RETURN') ||
          c4.toUpperCase().includes('DEFECT') ||
          c4.toUpperCase().includes('INFORM') ||
          c4.toUpperCase().includes('REP') ||
          c4.toUpperCase().includes('PURCHASER') ||
          c4.length > 5
        ) {
          currentBrandPolicy = c4;
        }
      }

      const digits = c1.replace(/[^0-9]/g, '');
      const isCode = digits.length >= 4 && digits.length <= 10;
      const hasDesc = c2.length >= 2 && !c2.toUpperCase().includes('DESCRIPTION');

      if (isCode && hasDesc) {
        const itemCode = digits;
        const itemDesc = c2;
        const brand = c3 || currentBrand || 'Direct';
        const rawPolicy = c4 || currentBrandPolicy || 'NON-RETURNABLE';
        const { status, summary } = classifyHqPolicyText(rawPolicy);

        results.push({
          code: itemCode,
          desc: itemDesc,
          brand: brand,
          category: cat,
          policy: rawPolicy,
          status: status,
          summary: summary
        });
      }
    }
  }

  // Parse Direct Vendors from SRWK-D
  const srwkWs = wb.worksheets.find(w => w.name.toUpperCase().includes('SRWK') || w.name.toUpperCase().includes('DIRECT'));
  if (srwkWs) {
    const directVendors = [];
    for (let r = 4; r <= srwkWs.rowCount; r++) {
      const row = srwkWs.getRow(r);
      const type = extractCellString(row.getCell(1));
      const brand = extractCellString(row.getCell(2));
      const srwk = extractCellString(row.getCell(3));
      const sbh = extractCellString(row.getCell(4));
      if (type || brand) {
        directVendors.push({ type, brand, sarawak: srwk || '-', sabah: sbh || '-' });
      }
    }
    if (directVendors.length > 0) {
      window.PMG_HQ_DIRECT_VENDORS = directVendors;
      try {
        localStorage.setItem('pmg_hq_direct_vendors', JSON.stringify(directVendors));
      } catch (e) {}
    }
  }

  return results;
}

function parseHqReturnPolicyCsvText(csvText) {
  const rows = parseCsvLines(csvText);
  const results = [];
  let currentBrand = '';
  let currentPolicy = 'NON-RETURNABLE';

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.length === 0) continue;
    const colA = (row[0] || '').trim();
    const colB = (row[1] || '').trim();
    const colC = (row[2] || '').trim();

    if (colA.includes('ALL PRODUCT THAT COME IN SET') || colA.includes('Person in Charge') || colA.includes('Manufactory Defect') || colA.includes('NO MOVING')) {
      continue;
    }

    if (colA && !colB && !/^\d{5,8}$/.test(colA)) {
      currentBrand = colA;
      if (colC) currentPolicy = colC;
      continue;
    }

    if (colC && (colC.toUpperCase().includes('RETURN') || colC.toUpperCase().includes('INFORM') || colC.length > 5)) {
      currentPolicy = colC;
    }

    const isItemCode = /^\d{5,8}$/.test(colA);
    const hasDesc = colB.length > 2 && !colB.toUpperCase().includes('DESCRIPTION');

    if (isItemCode || (hasDesc && colA && !colA.toUpperCase().includes('CODE'))) {
      const itemCode = isItemCode ? colA : (colA.length <= 10 ? colA : '');
      const itemDesc = colB;
      const policyText = colC || currentPolicy || 'NON-RETURNABLE';
      const { status, summary } = classifyHqPolicyText(policyText);

      results.push({
        code: itemCode,
        desc: itemDesc,
        brand: currentBrand || 'Direct',
        category: 'POISON',
        policy: policyText,
        status: status,
        summary: summary
      });
    }
  }

  return results;
}

async function syncHqReturnPolicy(showToast = true) {
  const customUrl = localStorage.getItem(HQ_RETURN_SHEET_URL_STORAGE_KEY);
  const rawUrl = customUrl || (window.PMG_DEFAULT_HQ_RETURN_SHEET_URL || 'https://docs.google.com/spreadsheets/d/1u2wfNbx77eiah3g3NPofbS391uESt7tA/edit?rtpof=true&gid=179261997#gid=179261997');
  
  if (showToast) {
    showExpiryToast('🔄 Fetching live HQ Multi-Category Return Policy sheet (All Tabs)...');
  }

  try {
    const idMatch = rawUrl.match(/\/d\/([a-zA-Z0-9_-]+)/);
    let parsedRules = [];

    if (idMatch && !rawUrl.includes('format=csv')) {
      const xlsxUrl = `https://docs.google.com/spreadsheets/d/${idMatch[1]}/export?format=xlsx`;
      const res = await fetch(xlsxUrl);
      if (!res.ok) throw new Error(`HTTP status ${res.status}`);
      const arrayBuffer = await res.arrayBuffer();
      parsedRules = await parseHqReturnPolicyWorkbook(arrayBuffer);
    } else {
      let csvUrl = rawUrl;
      if (!csvUrl.includes('format=csv') && idMatch) {
        csvUrl = `https://docs.google.com/spreadsheets/d/${idMatch[1]}/export?format=csv`;
      }
      const res = await fetch(csvUrl);
      if (!res.ok) throw new Error(`HTTP status ${res.status}`);
      const text = await res.text();
      parsedRules = parseHqReturnPolicyCsvText(text);
    }

    if (!parsedRules || parsedRules.length === 0) {
      throw new Error('No valid product rules parsed from sheet.');
    }

    hqReturnPolicyList = parsedRules;
    if (typeof setIdbItem === 'function') {
      await setIdbItem(HQ_RETURN_POLICY_STORAGE_KEY, hqReturnPolicyList);
      try { localStorage.removeItem(HQ_RETURN_POLICY_STORAGE_KEY); } catch (_) {}
    } else {
      try { localStorage.setItem(HQ_RETURN_POLICY_STORAGE_KEY, JSON.stringify(hqReturnPolicyList)); } catch (_) {}
    }
    try { localStorage.setItem('pmg_hq_return_last_sync', new Date().toISOString()); } catch (_) {}
    if (window.PMG_HQ_RETURN_POLICY_SEED && window.PMG_HQ_RETURN_POLICY_SEED !== hqReturnPolicyList) {
      window.PMG_HQ_RETURN_POLICY_SEED = null;
    }

    buildHqReturnPolicyMaps();
    updateHqPolicyHeaderBadge();
    renderExpiryUI();

    if (showToast) {
      showExpiryToast(`✅ HQ Return Policy synced! (${hqReturnPolicyList.length} rules active across all categories)`);
    }
  } catch (err) {
    console.warn('[PMG Expiry] Failed to fetch live HQ sheet:', err);
    if (!hqReturnPolicyList || hqReturnPolicyList.length === 0) {
      if (Array.isArray(window.PMG_HQ_RETURN_POLICY_SEED)) {
        hqReturnPolicyList = window.PMG_HQ_RETURN_POLICY_SEED;
        buildHqReturnPolicyMaps();
        updateHqPolicyHeaderBadge();
        renderExpiryUI();
      }
    }
    if (showToast) {
      showExpiryToast(`⚠️ Live sync failed (${err.message}). Using cached policy rules (${hqReturnPolicyList ? hqReturnPolicyList.length : 0} rules).`);
    }
  }
}

let hqReturnPolicyActiveCategory = 'ALL';
let hqReturnPolicyActiveStatus = 'ALL';

function openHqReturnPolicyModal() {
  const modal = document.getElementById('modalHqReturnPolicy');
  if (!modal) return;
  const input = document.getElementById('hqReturnSheetUrlInput');
  const storedUrl = localStorage.getItem(HQ_RETURN_SHEET_URL_STORAGE_KEY) || window.PMG_DEFAULT_HQ_RETURN_SHEET_URL || 'https://docs.google.com/spreadsheets/d/1u2wfNbx77eiah3g3NPofbS391uESt7tA/edit?rtpof=true&gid=179261997#gid=179261997';
  if (input) input.value = storedUrl;

  const extLink = document.getElementById('hqReturnSheetExternalLink');
  if (extLink) extLink.href = storedUrl;

  const searchInput = document.getElementById('modalHqPolicySearchInput');
  if (searchInput) searchInput.value = '';

  const statusFilter = document.getElementById('modalHqPolicyStatusFilter');
  if (statusFilter) statusFilter.value = hqReturnPolicyActiveStatus;

  renderHqPolicyCategoryTabs();
  updateHqPolicyPicBanner();
  filterHqPolicyModalRows('');
  modal.classList.remove('hidden');
}

function closeHqReturnPolicyModal() {
  const modal = document.getElementById('modalHqReturnPolicy');
  if (modal) modal.classList.add('hidden');
}

function renderHqPolicyCategoryTabs() {
  const container = document.getElementById('modalHqPolicyCategoryTabs');
  if (!container) return;

  const cats = [
    { key: 'ALL', label: 'All Categories' },
    { key: 'POISON', label: 'Poison' },
    { key: 'OTC', label: 'OTC' },
    { key: 'PC', label: 'Personal Care' },
    { key: 'M&B', label: 'Mother & Baby' },
    { key: 'SUP', label: 'Supplements' },
    { key: 'FA', label: 'First Aid' },
    { key: 'EC', label: 'Eye Care' },
    { key: 'F&B', label: 'Food & Beverage' },
    { key: 'H&L', label: 'Health & Living' },
    { key: 'DIRECT_VENDORS', label: 'Direct Reps (SRWK-D)' }
  ];

  const catCounts = {};
  if (Array.isArray(hqReturnPolicyList)) {
    for (const it of hqReturnPolicyList) {
      const c = (it.category || 'POISON').toUpperCase();
      catCounts[c] = (catCounts[c] || 0) + 1;
    }
  }

  container.innerHTML = cats.map(c => {
    const isActive = hqReturnPolicyActiveCategory === c.key;
    const count = c.key === 'ALL'
      ? (hqReturnPolicyList ? hqReturnPolicyList.length : 0)
      : c.key === 'DIRECT_VENDORS'
      ? (window.PMG_HQ_DIRECT_VENDORS ? window.PMG_HQ_DIRECT_VENDORS.length : 18)
      : (catCounts[c.key] || 0);

    const activeClasses = 'bg-indigo-600 text-white font-bold shadow-xs';
    const inactiveClasses = 'bg-white text-gray-700 hover:bg-gray-100 border border-gray-200 font-medium';

    return `
      <button type="button" onclick="setHqPolicyCategoryFilter('${c.key}')"
        class="px-2.5 py-1 rounded-lg text-xs whitespace-nowrap transition cursor-pointer flex items-center gap-1.5 ${isActive ? activeClasses : inactiveClasses}">
        <span>${escHtml(c.label)}</span>
        <span class="text-[10px] px-1.5 py-0.2 rounded-full ${isActive ? 'bg-white/25 text-white' : 'bg-gray-100 text-gray-600 font-bold'}">${count}</span>
      </button>`;
  }).join('');
}

function updateHqPolicyPicBanner() {
  const labelEl = document.getElementById('modalHqPicCategoryLabel');
  const detailEl = document.getElementById('modalHqPicDetail');
  if (!labelEl || !detailEl) return;

  if (hqReturnPolicyActiveCategory === 'ALL') {
    labelEl.textContent = 'Multi-Category Master Engine:';
    detailEl.textContent = '9 Categories Active (Poison, OTC, PC, M&B, SUP, FA, EC, F&B, H&L) · 5,200+ Rules Live';
    return;
  }

  if (hqReturnPolicyActiveCategory === 'DIRECT_VENDORS') {
    labelEl.textContent = 'Direct Vendor Sales Rep Directory (SRWK-D):';
    detailEl.textContent = 'Contact local vendor area reps for direct-send returns and warranty exchanges';
    return;
  }

  const meta = (window.PMG_HQ_CATEGORY_METADATA && window.PMG_HQ_CATEGORY_METADATA[hqReturnPolicyActiveCategory]) || {};
  labelEl.textContent = `${meta.label || hqReturnPolicyActiveCategory} Person in Charge:`;
  detailEl.textContent = meta.pic || 'Refer to PMG Merchandising Department';
}

function setHqPolicyCategoryFilter(category) {
  hqReturnPolicyActiveCategory = category;
  renderHqPolicyCategoryTabs();
  updateHqPolicyPicBanner();
  const searchInput = document.getElementById('modalHqPolicySearchInput');
  filterHqPolicyModalRows(searchInput ? searchInput.value : '');
}

function setHqPolicyStatusFilter(status) {
  hqReturnPolicyActiveStatus = status;
  const searchInput = document.getElementById('modalHqPolicySearchInput');
  filterHqPolicyModalRows(searchInput ? searchInput.value : '');
}

function saveHqReturnSheetUrlAndSync() {
  const input = document.getElementById('hqReturnSheetUrlInput');
  if (!input) return;
  const val = input.value.trim();
  if (val) {
    localStorage.setItem(HQ_RETURN_SHEET_URL_STORAGE_KEY, val);
    const extLink = document.getElementById('hqReturnSheetExternalLink');
    if (extLink) extLink.href = val;
  }
  syncHqReturnPolicy(true);
}

function filterHqPolicyModalRows(query) {
  const tbody = document.getElementById('modalHqPolicyTbody');
  const thead = document.getElementById('modalHqPolicyThead');
  if (!tbody) return;
  const q = (query || '').toLowerCase().trim();

  // If DIRECT_VENDORS tab is selected
  if (hqReturnPolicyActiveCategory === 'DIRECT_VENDORS') {
    if (thead) {
      thead.innerHTML = `
        <tr>
          <th class="p-2 w-1/4">Type / Vendor Line</th>
          <th class="p-2 w-28">Brand Code</th>
          <th class="p-2">Sarawak Sales Rep Contact</th>
          <th class="p-2">Sabah Sales Rep Contact</th>
        </tr>`;
    }
    const vendors = window.PMG_HQ_DIRECT_VENDORS || [];
    const filteredVendors = vendors.filter(v => {
      if (!q) return true;
      const t = String(v.type || '').toLowerCase();
      const b = String(v.brand || '').toLowerCase();
      const sr = String(v.sarawak || '').toLowerCase();
      const sb = String(v.sabah || '').toLowerCase();
      return t.includes(q) || b.includes(q) || sr.includes(q) || sb.includes(q);
    });

    const countEl = document.getElementById('modalHqPolicyFilteredCount');
    if (countEl) countEl.textContent = `${filteredVendors.length} direct vendor lines`;

    if (filteredVendors.length === 0) {
      tbody.innerHTML = `<tr><td colspan="4" class="p-6 text-center text-gray-400">No direct vendor contacts found matching "${escHtml(q)}"</td></tr>`;
      return;
    }

    tbody.innerHTML = filteredVendors.map(v => `
      <tr class="hover:bg-slate-50 transition border-b border-gray-100">
        <td class="p-2 font-bold text-gray-900">${escHtml(v.type || '—')}</td>
        <td class="p-2 font-mono text-indigo-700 font-bold">${escHtml(v.brand || '—')}</td>
        <td class="p-2 font-medium text-emerald-800"><i class="fa-solid fa-phone text-[10px] text-emerald-600 mr-1"></i>${escHtml(v.sarawak || '—')}</td>
        <td class="p-2 font-medium text-blue-800"><i class="fa-solid fa-phone text-[10px] text-blue-600 mr-1"></i>${escHtml(v.sabah || '—')}</td>
      </tr>
    `).join('');
    return;
  }

  // Merchandise rules view
  if (thead) {
    thead.innerHTML = `
      <tr>
        <th class="p-2 w-16 text-center">Cat</th>
        <th class="p-2 w-20">Code</th>
        <th class="p-2">Item Description</th>
        <th class="p-2 w-24">Brand / Vendor</th>
        <th class="p-2 text-center w-28">HQ Return Status</th>
        <th class="p-2">Specific Terms &amp; Conditions</th>
      </tr>`;
  }

  const filtered = (hqReturnPolicyList || []).filter(item => {
    if (hqReturnPolicyActiveCategory !== 'ALL' && item.category !== hqReturnPolicyActiveCategory) {
      return false;
    }
    if (hqReturnPolicyActiveStatus !== 'ALL' && item.status !== hqReturnPolicyActiveStatus) {
      return false;
    }
    if (!q) return true;
    const c = String(item.code || '').toLowerCase();
    const d = String(item.desc || '').toLowerCase();
    const b = String(item.brand || '').toLowerCase();
    const p = String(item.policy || '').toLowerCase();
    const cat = String(item.category || '').toLowerCase();
    return c.includes(q) || d.includes(q) || b.includes(q) || p.includes(q) || cat.includes(q);
  });

  const countEl = document.getElementById('modalHqPolicyFilteredCount');
  if (countEl) countEl.textContent = `${filtered.length} matching rules`;

  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" class="p-6 text-center text-gray-400">No policy rules found matching your filter criteria.</td></tr>`;
    return;
  }

  const displayRows = filtered.slice(0, 200);
  tbody.innerHTML = displayRows.map(it => {
    const isNonRet = it.status === 'NON-RETURNABLE';
    const isRet = it.status === 'RETURNABLE';
    const badgeHtml = isNonRet
      ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200 whitespace-nowrap"><i class="fa-solid fa-ban text-[9px] mr-1"></i>NON-RETURNABLE</span>`
      : isRet
      ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200 whitespace-nowrap"><i class="fa-solid fa-circle-check text-[9px] mr-1"></i>RETURNABLE</span>`
      : `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200 whitespace-nowrap"><i class="fa-solid fa-triangle-exclamation text-[9px] mr-1"></i>${escHtml(it.status)}</span>`;

    return `
      <tr class="hover:bg-slate-50 transition border-b border-gray-100">
        <td class="p-2 text-center whitespace-nowrap"><span class="px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 uppercase">${escHtml(it.category || '—')}</span></td>
        <td class="p-2 font-mono font-bold text-blue-900">${escHtml(it.code || '—')}</td>
        <td class="p-2 font-medium text-gray-900">${escHtml(it.desc || '—')}</td>
        <td class="p-2 font-mono text-gray-600">${escHtml(it.brand || '—')}</td>
        <td class="p-2 text-center whitespace-nowrap">${badgeHtml}</td>
        <td class="p-2 text-gray-600 text-[11px]">${escHtml(it.policy || it.summary || '—')}</td>
      </tr>`;
  }).join('');
}

// ─── UNIQUE KEY & SMART MERGE ENGINE ─────────────────────────────────────────
function getExpiryItemKey(item) {
  if (!item) return '';
  const b = (item.branch || 'Kota Sentosa').trim().toUpperCase();
  const c = (item.itemCode || '').trim().toUpperCase();
  const bt = (item.batchNumber || '').trim().toUpperCase();
  const exp = (typeof formatExpiryDateDisplay === 'function' ? formatExpiryDateDisplay(item.expiryDate || '') : String(item.expiryDate || '')).trim().toUpperCase();
  const d = (item.itemDescription || '').trim().toUpperCase().slice(0, 40);
  if (c && c !== 'N/A') {
    const normCode = c.replace(/^0+(?=\d)/, '');
    const batchKey = (bt && bt !== 'N/A') ? bt : `NO_BATCH_${exp}_${d.slice(0, 20)}`;
    return `${b}|${normCode}|${batchKey}|${exp}`;
  }
  if (d && d !== 'N/A') {
    return `${b}|DESC_${d}|${bt || 'NO_BATCH'}|${exp}`;
  }
  if (item.tempId) {
    return `${b}|TEMP_${item.tempId}`;
  }
  if (item.rowId !== undefined && item.rowId !== null && String(item.rowId) !== 'undefined') {
    return `${b}|ID_${item.rowId}`;
  }
  return '';
}

function mergeExpiryDatasets(localList, remoteList) {
  const prevSuppress = _suppressExpiryCloudVaultPush;
  _suppressExpiryCloudVaultPush = true;
  beginClearedKeysBatch();
  try {
    return _mergeExpiryDatasetsCore(localList, remoteList);
  } finally {
    endClearedKeysBatch();
    _suppressExpiryCloudVaultPush = prevSuppress;
  }
}

function _mergeExpiryDatasetsCore(localList, remoteList) {
  const cleanLocal = ensureUniqueExpiryRowIds(Array.isArray(localList) ? localList : []);
  const cleanRemote = ensureUniqueExpiryRowIds(Array.isArray(remoteList) ? remoteList : []);
  if (cleanRemote.length === 0) {
    applyUserEdits(cleanLocal);
    return cleanLocal;
  }
  if (cleanLocal.length === 0) {
    applyUserEdits(cleanRemote);
    return cleanRemote;
  }

  const clearedSet = getClearedExpiryKeys();
  const map = new Map();
  const rowIdMap = new Map();
  const batchMap = new Map();

  // Helper to extract offeredPrice from item or actionPlan if not directly present
  const resolveOfferedPrice = (item) => {
    if (!item) return undefined;
    if (item.offeredPrice !== undefined && item.offeredPrice !== null && !isNaN(item.offeredPrice) && Number(item.offeredPrice) > 0) {
      return Number(item.offeredPrice);
    }
    if (item.clearancePrice !== undefined && item.clearancePrice !== null && !isNaN(item.clearancePrice) && Number(item.clearancePrice) > 0) {
      return Number(item.clearancePrice);
    }
    if (item.actionPlan) {
      const m = String(item.actionPlan).match(/offer:\s*rm\s*([\d.]+)/i) || String(item.actionPlan).match(/rm\s*([\d.]+)/i);
      if (m && m[1]) {
        const p = parseFloat(m[1]);
        if (!isNaN(p) && p > 0) return p;
      }
    }
    return undefined;
  };

  // Index local items first
  cleanLocal.forEach((it, idx) => {
    const key = getExpiryItemKey(it) || `ROW_${it.rowId || idx}`;
    const clone = { ...it };
    if (isItemMarkedDoneOrCleared(clone, clearedSet)) {
      clone.status = 'DONE';
      clone.quantity = 0;
    }
    const resolvedOff = resolveOfferedPrice(clone);
    if (resolvedOff !== undefined) {
      clone.offeredPrice = resolvedOff;
      if (clone.clearancePrice === undefined) clone.clearancePrice = resolvedOff;
    }
    map.set(key, clone);

    const rId = String(clone.rowId || '').trim();
    if (rId && rId !== 'undefined' && rId !== 'null' && rId !== 'NaN') {
      rowIdMap.set(rId, key);
    }

    const b = (clone.branch || 'Kota Sentosa').trim().toUpperCase();
    const c = normalizeProductCode(clone.itemCode);
    const d = normalizeProductDesc(clone.itemDescription);
    const bt = normalizeBatchNumber(clone.batchNumber);
    if (bt && bt !== 'NOBATCH' && bt !== 'NONE') {
      const bKey = `${b}|${c ? 'C_' + c : 'D_' + d.slice(0, 30)}|${bt}`;
      batchMap.set(bKey, key);
    }
  });

  // Merge remote items
  cleanRemote.forEach((rem, idx) => {
    const remKey = getExpiryItemKey(rem) || `ROW_${rem.rowId || idx}`;
    const remIsCleared = isItemMarkedDoneOrCleared(rem, clearedSet);
    const remResolvedOff = resolveOfferedPrice(rem);
    if (remResolvedOff !== undefined) {
      rem.offeredPrice = remResolvedOff;
      if (rem.clearancePrice === undefined) rem.clearancePrice = remResolvedOff;
    }

    // Determine target key in local map:
    // 1. Direct key match (same branch, product, batch, expiry)
    // 2. Exact rowId match (same database row whose expiry was updated)
    // 3. Exact batch match (non-generic batch on same product and branch)
    let targetKey = null;
    if (map.has(remKey)) {
      targetKey = remKey;
    } else {
      const rId = String(rem.rowId || '').trim();
      if (rId && rowIdMap.has(rId)) {
        const potentialTargetKey = rowIdMap.get(rId);
        const locCandidate = map.get(potentialTargetKey);
        // CRITICAL: Only match by rowId if both records actually refer to the SAME product!
        // This prevents numeric rowId collisions (e.g. Google Sheet row numbers vs seed IDs)
        // from merging completely different products together.
        if (locCandidate && areExpiryItemsSameProduct(locCandidate, rem)) {
          targetKey = potentialTargetKey;
        }
      }
      if (!targetKey) {
        const b = (rem.branch || 'Kota Sentosa').trim().toUpperCase();
        const c = normalizeProductCode(rem.itemCode);
        const d = normalizeProductDesc(rem.itemDescription);
        const bt = normalizeBatchNumber(rem.batchNumber);
        if (bt && bt !== 'NOBATCH' && bt !== 'NONE') {
          const bKey = `${b}|${c ? 'C_' + c : 'D_' + d.slice(0, 30)}|${bt}`;
          if (batchMap.has(bKey)) {
            targetKey = batchMap.get(bKey);
          }
        }
      }
    }

    if (!targetKey || !map.has(targetKey)) {
      const clone = { ...rem };
      if (remIsCleared || isItemMarkedDoneOrCleared(clone, clearedSet)) {
        clone.status = 'DONE';
        clone.quantity = 0;
        clone.remainingQty = 0;
      }
      map.set(remKey, clone);
    } else {
      const loc = map.get(targetKey);
      const locIsCleared = isItemMarkedDoneOrCleared(loc, clearedSet);
      const locTs = loc.lastUpdated ? new Date(loc.lastUpdated).getTime() : 0;
      const remTs = rem.lastUpdated ? new Date(rem.lastUpdated).getTime() : 0;

      // Compare timestamps & pricing updates
      const locPricingTs = loc.pricingUpdatedAt ? new Date(loc.pricingUpdatedAt).getTime() : locTs;
      const remPricingTs = rem.pricingUpdatedAt ? new Date(rem.pricingUpdatedAt).getTime() : remTs;

      let winOfferedPrice = loc.offeredPrice;
      let winClearancePrice = loc.clearancePrice;
      let winNormalPrice = loc.normalPrice;
      let winActionPlan = loc.actionPlan;
      let winTheme = loc.tagTheme;
      let winSize = loc.tagSize;
      let winBanner = loc.promoBanner;
      let winRemark = loc.promoRemark;
      let winPricingUpdatedAt = loc.pricingUpdatedAt;

      if (remPricingTs > locPricingTs && (rem.offeredPrice !== undefined || rem.clearancePrice !== undefined)) {
        winOfferedPrice = rem.offeredPrice !== undefined ? rem.offeredPrice : rem.clearancePrice;
        winClearancePrice = rem.clearancePrice !== undefined ? rem.clearancePrice : rem.offeredPrice;
        winNormalPrice = rem.normalPrice !== undefined ? rem.normalPrice : loc.normalPrice;
        const remPlanClean = String(rem.actionPlan || '').trim();
        const locPlanClean = String(loc.actionPlan || '').trim();
        winActionPlan = (!isDefaultOrEmptyActionPlan(remPlanClean))
          ? remPlanClean
          : (locPlanClean || remPlanClean);
        winTheme = rem.tagTheme || loc.tagTheme;
        winSize = rem.tagSize || loc.tagSize;
        winBanner = rem.promoBanner || loc.promoBanner;
        winRemark = rem.promoRemark || loc.promoRemark;
        winPricingUpdatedAt = rem.pricingUpdatedAt;
      } else {
        if (winOfferedPrice === undefined && rem.offeredPrice !== undefined) winOfferedPrice = rem.offeredPrice;
        if (winClearancePrice === undefined && rem.clearancePrice !== undefined) winClearancePrice = rem.clearancePrice;
        if (winNormalPrice === undefined && rem.normalPrice !== undefined) winNormalPrice = rem.normalPrice;
        const locPlanClean = String(loc.actionPlan || '').trim();
        const remPlanClean = String(rem.actionPlan || '').trim();
        const locPlanTs = parseIsoTimestampMs(loc.actionPlanUpdatedAt || loc.lastUpdated);
        const remPlanTs = parseIsoTimestampMs(rem.actionPlanUpdatedAt || rem.lastUpdated);
        if (remPlanTs > locPlanTs) {
          winActionPlan = remPlanClean;
        } else if (locPlanTs > remPlanTs) {
          winActionPlan = locPlanClean;
        } else if (!isDefaultOrEmptyActionPlan(locPlanClean) && isDefaultOrEmptyActionPlan(remPlanClean)) {
          winActionPlan = locPlanClean;
        } else if (!isDefaultOrEmptyActionPlan(remPlanClean) && isDefaultOrEmptyActionPlan(locPlanClean)) {
          winActionPlan = remPlanClean;
        } else if (remPlanClean && (!locPlanClean || remPlanTs > locPlanTs)) {
          winActionPlan = remPlanClean;
        } else {
          winActionPlan = locPlanClean || remPlanClean;
        }
        if (!winTheme && rem.tagTheme) winTheme = rem.tagTheme;
        if (!winSize && rem.tagSize) winSize = rem.tagSize;
        if (!winBanner && rem.promoBanner) winBanner = rem.promoBanner;
        if (!winRemark && rem.promoRemark) winRemark = rem.promoRemark;
      }

      // RECONCILE CLEARANCE:
      // A clearance should only win if it was explicitly cleared AFTER the last active stock update!
      // If one copy has positive quantity and status !== 'DONE', that incoming stock MUST WIN and be preserved.
      let isClearedFinal = false;
      if (locIsCleared && remIsCleared) {
        isClearedFinal = true;
      } else if (locIsCleared && !remIsCleared) {
        // Remote has active stock with positive quantity.
        // Local clearance only wins if local was explicitly cleared AFTER remote stock was updated.
        const locClearedTs = loc.clearedAt ? new Date(loc.clearedAt).getTime() : 0;
        isClearedFinal = locClearedTs > 0 && locClearedTs > remTs;
      } else if (!locIsCleared && remIsCleared) {
        // Local has active stock with positive quantity.
        // Remote clearance only wins if remote was explicitly cleared AFTER local stock was updated.
        const remClearedTs = rem.clearedAt ? new Date(rem.clearedAt).getTime() : 0;
        isClearedFinal = remClearedTs > 0 && remClearedTs > locTs;
      }

      if (isClearedFinal) {
        const mergedDone = {
          ...rem,
          ...loc,
          rowId: /^\d+$/.test(String(rem.rowId || '')) ? rem.rowId : (loc.rowId || rem.rowId),
          status: 'DONE',
          quantity: 0,
          remainingQty: 0,
          clearedAt: loc.clearedAt || rem.clearedAt || loc.lastUpdated || rem.lastUpdated || new Date().toISOString(),
          offeredPrice: winOfferedPrice,
          clearancePrice: winClearancePrice,
          normalPrice: winNormalPrice,
          actionPlan: winActionPlan,
          tagTheme: winTheme,
          tagSize: winSize,
          promoBanner: winBanner,
          promoRemark: winRemark,
          pricingUpdatedAt: winPricingUpdatedAt
        };
        if (loc.rowId) addClearedExpiryKey(String(loc.rowId));
        if (rem.rowId) addClearedExpiryKey(String(rem.rowId));
        addClearedExpiryKey(targetKey);
        addClearedExpiryKey(remKey);
        if (targetKey !== remKey) {
          map.delete(targetKey);
        }
        map.set(remKey, mergedDone);
      } else if (remTs > locTs) {
        // Both are active: Remote is strictly newer than local! Remote updates inventory attributes
        removeClearedExpiryKey(rem.rowId);
        removeClearedExpiryKey(loc.rowId);
        removeClearedExpiryKey(targetKey);
        removeClearedExpiryKey(remKey);
        const updatedItem = {
          ...loc,
          ...rem,
          rowId: /^\d+$/.test(String(rem.rowId || '')) ? rem.rowId : (loc.rowId || rem.rowId),
          status: 'Active',
          offeredPrice: winOfferedPrice,
          clearancePrice: winClearancePrice,
          normalPrice: winNormalPrice,
          actionPlan: winActionPlan,
          tagTheme: winTheme,
          tagSize: winSize,
          promoBanner: winBanner,
          promoRemark: winRemark,
          pricingUpdatedAt: winPricingUpdatedAt
        };
        if (targetKey !== remKey) {
          map.delete(targetKey);
        }
        map.set(remKey, updatedItem);
      } else if (locTs > remTs) {
        // Both are active: Local is strictly newer than remote!
        removeClearedExpiryKey(rem.rowId);
        removeClearedExpiryKey(loc.rowId);
        removeClearedExpiryKey(targetKey);
        removeClearedExpiryKey(remKey);
        const updatedItem = {
          ...rem,
          ...loc,
          status: 'Active',
          offeredPrice: winOfferedPrice,
          clearancePrice: winClearancePrice,
          normalPrice: winNormalPrice,
          actionPlan: winActionPlan,
          tagTheme: winTheme,
          tagSize: winSize,
          promoBanner: winBanner,
          promoRemark: winRemark,
          pricingUpdatedAt: winPricingUpdatedAt
        };
        map.set(targetKey, updatedItem);
      } else {
        // Both are active: Timestamps equal or absent
        removeClearedExpiryKey(rem.rowId);
        removeClearedExpiryKey(loc.rowId);
        removeClearedExpiryKey(targetKey);
        removeClearedExpiryKey(remKey);
        if (rem.quantity !== undefined && (loc.quantity === undefined || loc.quantity === 0)) loc.quantity = rem.quantity;
        if (rem.expiryDate && !loc.expiryDate) loc.expiryDate = rem.expiryDate;
        if (rem.batchNumber && (!loc.batchNumber || loc.batchNumber === 'N/A')) loc.batchNumber = rem.batchNumber;
        loc.status = (Number(loc.quantity) > 0 || Number(rem.quantity) > 0) ? 'Active' : loc.status;
        loc.offeredPrice = winOfferedPrice;
        loc.clearancePrice = winClearancePrice;
        loc.normalPrice = winNormalPrice;
        loc.actionPlan = winActionPlan;
        loc.tagTheme = winTheme;
        loc.tagSize = winSize;
        loc.promoBanner = winBanner;
        loc.promoRemark = winRemark;
        if (winPricingUpdatedAt) loc.pricingUpdatedAt = winPricingUpdatedAt;
        map.set(targetKey, loc);
      }
    }
  });

  const mergedList = Array.from(map.values());
  applyUserEdits(mergedList);
  return ensureUniqueExpiryRowIds(mergedList);
}
window.mergeExpiryDatasets = mergeExpiryDatasets;

// ─── DATE & HORIZON UTILITIES ────────────────────────────────────────────────
/**
 * Parses dates formatted as DD/MM/YYYY, DD-MM-YYYY, or YYYY-MM-DD.
 * Auto-corrects 2-digit years and common inverted invoice OCR dates.
 */
const MONTH_NAMES_MAP = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3,
  apr: 4, april: 4, may: 5, jun: 6, june: 6, jul: 7, july: 7,
  aug: 8, august: 8, sep: 9, september: 9, sept: 9, oct: 10, october: 10,
  nov: 11, november: 11, dec: 12, december: 12
};

function parseExpiryDate(dateVal) {
  if (!dateVal || String(dateVal).trim() === '' || String(dateVal).toUpperCase() === 'N/A') return null;

  if (dateVal instanceof Date) {
    const d = new Date(dateVal.getTime());
    if (d.getFullYear() < 2000) d.setFullYear(d.getFullYear() + 100);
    return isNaN(d.getTime()) ? null : d;
  }

  if (typeof dateVal === 'string' && (dateVal.includes('GMT') || dateVal.includes('Standard Time') || dateVal.includes('UTC') || (dateVal.includes('T') && dateVal.includes('-')))) {
    const d = new Date(dateVal);
    if (!isNaN(d.getTime())) {
      if (d.getFullYear() < 2000) d.setFullYear(d.getFullYear() + 100);
      return d;
    }
  }

  let str = String(dateVal).trim();
  str = str.replace(/[\u2010\u2011\u2012\u2013\u2014\u2212]/g, '-');
  str = str.replace(/[-.\s]+/g, '/');
  const parts = str.split('/').filter(p => p.length > 0);

  if (parts.length === 3) {
    const p0 = parts[0].trim();
    const p1 = parts[1].trim();
    const p2 = parts[2].trim();

    let d, m, y;
    if (p1.toLowerCase() in MONTH_NAMES_MAP) {
      d = parseInt(p0, 10);
      m = MONTH_NAMES_MAP[p1.toLowerCase()];
      y = parseInt(p2, 10);
    } else if (p0.toLowerCase() in MONTH_NAMES_MAP) {
      m = MONTH_NAMES_MAP[p0.toLowerCase()];
      d = parseInt(p1, 10);
      y = parseInt(p2, 10);
    } else {
      d = parseInt(p0, 10);
      m = parseInt(p1, 10);
      y = parseInt(p2, 10);
    }

    if (isNaN(d) || isNaN(m) || isNaN(y)) return null;

    // Handle 4-digit year at start (YYYY/MM/DD)
    if (d > 1000) {
      const temp = d; d = y; y = temp;
    }

    // Normalize 2-digit year first (e.g. 26 -> 2026, 27 -> 2027)
    if (y < 100) {
      y += 2000;
    }

    // Auto-fix inverted dates (e.g. 28/02/2004 from invoice format 04-02-28)
    if (y >= 2000 && y <= 2024 && d >= 26 && d <= 35) {
      const correctedYear = 2000 + d;
      const correctedDay = (y >= 2001 && y <= 2024) ? (y - 2000) : 1;
      d = correctedDay;
      y = correctedYear;
    }

    if (m < 1 || m > 12 || d < 1 || d > 31) return null;

    const dateObj = new Date(y, m - 1, d);
    return isNaN(dateObj.getTime()) ? null : dateObj;
  } else if (parts.length === 2) {
    const p0 = parts[0].trim();
    const p1 = parts[1].trim();
    let m, y;
    if (p0.toLowerCase() in MONTH_NAMES_MAP) {
      m = MONTH_NAMES_MAP[p0.toLowerCase()];
      y = parseInt(p1, 10);
    } else if (p1.toLowerCase() in MONTH_NAMES_MAP) {
      m = MONTH_NAMES_MAP[p1.toLowerCase()];
      y = parseInt(p0, 10);
    } else {
      const n0 = parseInt(p0, 10);
      const n1 = parseInt(p1, 10);
      if (n0 > 1000) {
        y = n0;
        m = n1;
      } else {
        m = n0;
        y = n1;
      }
    }
    if (y < 100) y += 2000;
    if (isNaN(m) || isNaN(y) || m < 1 || m > 12) return null;
    const dateObj = new Date(y, m, 0); // Last day of month
    return isNaN(dateObj.getTime()) ? null : dateObj;
  }

  return null;
}

function formatExpiryDateDisplay(dateVal) {
  const d = parseExpiryDate(dateVal);
  if (!d) return String(dateVal || 'N/A');
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const yr = d.getFullYear();
  return `${day}/${month}/${yr}`;
}

function getExpiryMonthYearKey(dateVal) {
  const d = parseExpiryDate(dateVal);
  if (!d) return 'UNSCHEDULED';
  const m = d.getMonth();
  const y = d.getFullYear();
  if (m >= 0 && m <= 11) {
    return `${MONTH_NAMES[m]} ${y}`;
  }
  return 'UNSCHEDULED';
}

let _todayDateStr = '';
let _todayMs = 0;

function getTodayContext() {
  const now = new Date();
  const dStr = now.toDateString();
  if (dStr !== _todayDateStr) {
    _todayDateStr = dStr;
    const t = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    _todayMs = t.getTime();
  }
  return { todayMs: _todayMs, todayDateStr: _todayDateStr };
}

function getItemHorizon(it, todayMs, todayDateStr) {
  if (!it) {
    return { monthsLeft: 999, daysLeft: 9999, label: 'Unknown', color: 'gray', level: 'safe' };
  }
  if (todayMs === undefined || !todayDateStr) {
    const ctx = getTodayContext();
    if (todayMs === undefined) todayMs = ctx.todayMs;
    if (!todayDateStr) todayDateStr = ctx.todayDateStr;
  }
  const rawExp = it.expiryDate;
  const c = getItemTransientCache(it);
  if (c && c.horizon && c.horizonDateStr === todayDateStr && c.expKey === rawExp) {
    return c.horizon;
  }
  const h = calculateExpiryHorizon(rawExp, todayMs);
  if (c) {
    if (c.expKey !== rawExp) {
      c.expKey = rawExp;
      c.parsedExpDate = undefined;
    }
    c.horizon = h;
    c.horizonDateStr = todayDateStr;
  }
  return h;
}

function getItemParsedExpiryDate(it) {
  if (!it) return null;
  const rawExp = it.expiryDate;
  const c = getItemTransientCache(it);
  if (c && c.expKey === rawExp && c.parsedExpDate !== undefined) {
    return c.parsedExpDate;
  }
  const parsed = parseExpiryDate(rawExp);
  if (c) {
    if (c.expKey !== rawExp) {
      c.expKey = rawExp;
      c.horizon = null;
      c.horizonDateStr = '';
    }
    c.parsedExpDate = parsed;
  }
  return parsed;
}

function calculateExpiryHorizon(dateVal, overrideTodayMs) {
  const d = parseExpiryDate(dateVal);
  if (!d) {
    return { monthsLeft: 999, daysLeft: 9999, label: 'Unknown', color: 'gray', level: 'safe' };
  }

  const todayMs = overrideTodayMs !== undefined ? overrideTodayMs : getTodayContext().todayMs;

  const diffMs = d.getTime() - todayMs;
  const daysLeft = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
  const monthsLeft = +(daysLeft / 30.4375).toFixed(1);

  if (daysLeft < 0) {
    return { monthsLeft, daysLeft, label: 'EXPIRED', color: 'rose', level: 'expired' };
  } else if (monthsLeft < 3) {
    return { monthsLeft, daysLeft, label: `< 3 Mos (${daysLeft}d)`, color: 'red', level: 'critical' };
  } else if (monthsLeft < 6) {
    return { monthsLeft, daysLeft, label: `3-6 Mos (${Math.round(monthsLeft)}m)`, color: 'amber', level: 'urgent' };
  } else if (monthsLeft <= 9) {
    return { monthsLeft, daysLeft, label: `6-9 Mos (${Math.round(monthsLeft)}m)`, color: 'yellow', level: 'kpi' };
  } else if (monthsLeft <= 12) {
    return { monthsLeft, daysLeft, label: `9-12 Mos (${Math.round(monthsLeft)}m)`, color: 'blue', level: 'monitor' };
  } else {
    return { monthsLeft, daysLeft, label: `> 12 Mos (${Math.round(monthsLeft)}m)`, color: 'emerald', level: 'safe' };
  }
}

// ─── GOOGLE SHEETS SINGLE-SOURCE-OF-TRUTH SYNC, OUTBOX & MASTER PUBLISHER ────
const EXPIRY_SYNC_OUTBOX_KEY = 'pmg_expiry_hub_outbox_v119';
let _expiryOutboxFlushPromise = null;

function loadExpirySyncOutbox() {
  try {
    const parsed = JSON.parse(localStorage.getItem(EXPIRY_SYNC_OUTBOX_KEY) || '{}');
    return (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) ? parsed : {};
  } catch (_) {
    return {};
  }
}

function saveExpirySyncOutbox(mapObj) {
  try {
    const keys = Object.keys(mapObj || {});
    if (keys.length > 200) {
      const trimmed = {};
      keys.slice(-200).forEach(k => { trimmed[k] = mapObj[k]; });
      localStorage.setItem(EXPIRY_SYNC_OUTBOX_KEY, JSON.stringify(trimmed));
    } else {
      localStorage.setItem(EXPIRY_SYNC_OUTBOX_KEY, JSON.stringify(mapObj || {}));
    }
  } catch (_) {}
}

function getExpiryOutboxCount() {
  return Object.keys(loadExpirySyncOutbox()).length;
}

function enqueueExpiryOutbox(queueKey, entry) {
  const k = String(queueKey || '').trim().toUpperCase();
  if (!k || !entry) return;
  const map = loadExpirySyncOutbox();
  map[k] = { ...entry, queuedAt: new Date().toISOString() };
  saveExpirySyncOutbox(map);
}

function removeExpiryOutboxKey(queueKey) {
  const k = String(queueKey || '').trim().toUpperCase();
  if (!k) return;
  const map = loadExpirySyncOutbox();
  if (Object.prototype.hasOwnProperty.call(map, k)) {
    delete map[k];
    saveExpirySyncOutbox(map);
  }
}

async function postExpiryJsonWithRetry(url, payload, timeoutMs = 25000, maxAttempts = 2) {
  let lastErr = null;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeout = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload),
        redirect: 'follow',
        signal: controller ? controller.signal : undefined
      });
      if (timeout) clearTimeout(timeout);
      if (!res || !res.ok) {
        lastErr = new Error(`HTTP ${res ? res.status : 'network'}`);
      } else {
        const text = typeof res.text === 'function' ? await res.text() : '';
        let data = null;
        if (text) {
          try { data = JSON.parse(text); } catch (_) { data = null; }
        } else if (typeof res.json === 'function') {
          data = await res.json().catch(() => null);
        }
        if (data && data.success === false) {
          const msg = String(data.error || 'Server rejected update');
          lastErr = new Error(msg);
          if (/BUSY_RETRY|lock|timeout/i.test(msg) && attempt < maxAttempts) {
            await new Promise(r => { const h = setTimeout(r, 700); if (!h) r(); });
            continue;
          }
          return { ok: false, json: data, error: lastErr };
        }
        return { ok: true, json: data || { success: true } };
      }
    } catch (err) {
      if (timeout) clearTimeout(timeout);
      lastErr = err;
    }
    if (attempt < maxAttempts) {
      await new Promise(r => { const h = setTimeout(r, 700); if (!h) r(); });
    }
  }
  return { ok: false, json: null, error: lastErr || new Error('Network error') };
}

async function flushExpirySyncOutbox() {
  if (_expiryOutboxFlushPromise) return _expiryOutboxFlushPromise;
  if (typeof fetch !== 'function') return { flushed: 0, remaining: getExpiryOutboxCount() };
  const map = loadExpirySyncOutbox();
  const keys = Object.keys(map);
  if (keys.length === 0) return { flushed: 0, remaining: 0 };

  _expiryOutboxFlushPromise = (async () => {
    let flushed = 0;
    for (const k of keys) {
      const entry = map[k];
      if (!entry || !entry.payload) {
        removeExpiryOutboxKey(k);
        continue;
      }
      const res = await postExpiryJsonWithRetry(PMG_EXPIRY_API_URL, entry.payload, 25000, 2);
      if (res.ok) {
        flushed++;
        removeExpiryOutboxKey(k);
        if (entry.kind === 'batch_insert' && res.json && Number(res.json.startRowId) > 1) {
          const match = expiryItems.find(it => it && buildCanonicalServerItemKey(it) === k);
          if (match) {
            match.rowId = res.json.startRowId;
            delete match._pendingSheetInsert;
            invalidateExpiryCaches();
          }
        } else if (res.json && Number(res.json.rowId) > 1) {
          const match = expiryItems.find(it => it && buildCanonicalServerItemKey(it) === k);
          if (match) {
            match.rowId = res.json.rowId;
            invalidateExpiryCaches();
          }
        }
      }
    }
    if (flushed > 0) saveLocalExpiryData({ skipHeal: true });
    return { flushed, remaining: getExpiryOutboxCount() };
  })().finally(() => {
    _expiryOutboxFlushPromise = null;
  });
  return _expiryOutboxFlushPromise;
}

async function _fetchExpiryRowsFromSheet(branchParam = 'all', timeoutMs = 30000) {
  const allItems = [];
  let offset = 0;
  const limit = 2000;
  const maxPages = 40;
  const seenKeys = new Set();

  for (let page = 0; page < maxPages; page++) {
    const url = `${PMG_EXPIRY_API_URL}?action=getExpiry&branch=${encodeURIComponent(branchParam || 'all')}&status=Active&offset=${offset}&limit=${limit}&_t=${Date.now()}`;
    let pageData = null;

    for (let attempt = 0; attempt < 2; attempt++) {
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timeout = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
      try {
        const res = await fetch(url, controller ? { method: 'GET', signal: controller.signal } : { method: 'GET' });
        if (timeout) clearTimeout(timeout);
        if (res && res.ok) {
          const data = await res.json().catch(() => null);
          if (data && data.success && Array.isArray(data.items)) {
            pageData = data;
            break;
          }
        }
      } catch (err) {
        if (timeout) clearTimeout(timeout);
        if (attempt === 1) {
          console.warn('[PMG Expiry] Sheets fetch notice:', err);
        }
      }
      if (attempt === 0) {
        await new Promise(resolve => {
          const h = setTimeout(resolve, 400);
          if (!h) resolve();
        });
      }
    }

    if (!pageData) {
      // Fail closed on incomplete pagination so local dataset is never truncated!
      return null;
    }

    if (pageData.masterPublishedAt) {
      const localMasterAt = getExpiryMasterPublishedAt();
      if (!localMasterAt || String(pageData.masterPublishedAt).trim() > localMasterAt) {
        setExpiryMasterMeta({
          masterPublishedAt: String(pageData.masterPublishedAt).trim(),
          masterPublishedBy: '',
          masterRowCount: Number(pageData.totalActive || pageData.total || 0)
        });
      }
    }

    const batch = pageData.items;
    for (let i = 0; i < batch.length; i++) {
      const it = batch[i];
      if (!it) continue;
      const key = it.itemKey
        ? String(it.itemKey).toUpperCase()
        : (typeof getExpiryItemKey === 'function' ? String(getExpiryItemKey(it) || '').toUpperCase() : '');
      const dedupeId = key ? `${key}|${it.rowId || ''}` : '';
      if (dedupeId) {
        if (seenKeys.has(dedupeId)) continue;
        seenKeys.add(dedupeId);
      }
      allItems.push(it);
    }

    if (!pageData.hasMore || batch.length === 0) {
      break;
    }
    offset += batch.length;
  }

  return allItems;
}

/**
 * Replaces the local dataset (or active branch slice) cleanly with live Google Sheet rows
 * once Google Sheet Master Mode is active, preserving only brand-new local _pendingSheetInsert items.
 */
function replaceExpiryWithSheetMaster(remoteItems, scopeBranch = 'all') {
  const cleanRemote = (Array.isArray(remoteItems) ? remoteItems : [])
    .filter(it => {
      if (!it || isSyntheticTestExpiryItem(it)) return false;
      const baseCode = extractBaseProductCode(it.itemCode);
      if (baseCode && OBSOLETE_DISCONTINUED_SKUS.has(baseCode)) return false;
      return true;
    })
    .map(it => ({
      ...it,
      branch: normalizeBranchCode(it.branch || 'Kota Sentosa')
    }));

  const scopeNorm = (!scopeBranch || scopeBranch === 'all')
    ? 'all'
    : normalizeBranchCode(scopeBranch).toLowerCase();

  const remoteKeys = new Set();
  cleanRemote.forEach(it => {
    const k = getExpiryItemKey(it);
    if (k) remoteKeys.add(k.toUpperCase());
    const sk = buildCanonicalServerItemKey(it);
    if (sk) remoteKeys.add(sk.toUpperCase());
  });

  // Preserve items from OTHER branches (when scoped) and brand-new local unsynced inserts not yet in Sheet
  const keptLocal = [];
  if (Array.isArray(expiryItems)) {
    for (let i = 0; i < expiryItems.length; i++) {
      const loc = expiryItems[i];
      if (!loc || isSyntheticTestExpiryItem(loc)) continue;
      const locBranchNorm = normalizeBranchCode(loc.branch || 'Kota Sentosa').toLowerCase();
      if (scopeNorm !== 'all' && locBranchNorm !== scopeNorm) {
        keptLocal.push(loc);
        continue;
      }
      if (loc._pendingSheetInsert) {
        const k = getExpiryItemKey(loc).toUpperCase();
        const sk = buildCanonicalServerItemKey(loc).toUpperCase();
        if ((!k || !remoteKeys.has(k)) && (!sk || !remoteKeys.has(sk))) {
          keptLocal.push(loc);
        }
      }
    }
  }

  let nextList = ensureUniqueExpiryRowIds([...cleanRemote, ...keptLocal]);
  applyUserEdits(nextList);

  const clearedSet = getClearedExpiryKeys();
  nextList.forEach(it => {
    if (it && isItemMarkedDoneOrCleared(it, clearedSet)) {
      it.status = String(it.status || '').toUpperCase() === 'WRITTEN-OFF' ? 'Written-Off' : 'DONE';
      it.quantity = 0;
      it.remainingQty = 0;
    }
  });

  invalidateExpiryCaches();
  return nextList;
}

/**
 * Synchronizes stock expiry items live with Google Sheets & Cross-PC Cloud Vault.
 * Once Google Sheet Master Mode is active (masterPublishedAt set), Google Sheets Master_Expiry
 * is the authoritative Single Source of Truth across Outlet PC 1, Home Laptop, and Phone.
 */
async function syncExpiryFromSheets(showPrompt = true) {
  if (_activeExpirySyncPromise) {
    await _activeExpirySyncPromise;
    if (showPrompt) {
      showExpiryToast(`✅ Synced ${expiryItems.length} items live with Google Sheets & Cloud Vault!`);
    }
    return;
  }

  const btn = document.getElementById('expirySyncBtn');
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = `<i class="fa-solid fa-arrows-rotate fa-spin text-sm mr-1.5"></i>Syncing...`;
  }

  const runSync = (async () => {
    try {
      // Step 0: Flush any queued failed Sheet writes before pulling
      const outboxRes = await flushExpirySyncOutbox().catch(() => ({ flushed: 0, remaining: getExpiryOutboxCount() }));

      // Launch requests in parallel:
      // - Stage 1 (fast, ~300ms): Cross-PC Edits Cloud Vault + Edits_Delta from Active_Expiry
      // - Stage 2 (background): Active_Expiry rows from Google Sheets
      const activeBranchParam = (activeExpiryFilter && activeExpiryFilter.branch && activeExpiryFilter.branch !== 'all')
        ? activeExpiryFilter.branch
        : 'all';

      const sheetFetchPromise = _fetchExpiryRowsFromSheet(activeBranchParam, 30000);
      const cloudVaultPromise = readExpiryEditsCloudVault().catch(() => null);
      const deltaPromise = (typeof syncExpiryEditsDeltaFromCloud === 'function')
        ? syncExpiryEditsDeltaFromCloud({ skipRender: true }).catch(() => null)
        : Promise.resolve(null);

      // STAGE 1: Reconcile Cloud Vault + Edits_Delta as soon as they arrive (never blocked by slow Sheet fetch!)
      let vaultResult = {
        cloudAvailable: false,
        pulledFromCloud: false,
        pushedToCloud: false,
        masterPublishedAt: getExpiryMasterPublishedAt(),
        adoptedNewMaster: false
      };
      let deltaResult = null;
      let stage1Updated = false;
      try {
        const [prefetchedVault, fetchedDelta] = await Promise.all([cloudVaultPromise, deltaPromise]);
        deltaResult = fetchedDelta;
        vaultResult = await reconcileExpiryEditsVaultWithCloud(prefetchedVault);
        const stage1Pulled = Boolean(vaultResult.pulledFromCloud || (deltaResult && deltaResult.changed));
        if (stage1Pulled && !vaultResult.adoptedNewMaster && Array.isArray(expiryItems) && expiryItems.length > 0) {
          applyUserEdits(expiryItems);
          invalidateExpiryCaches();
          saveLocalExpiryData({ skipHeal: true });
          window._lastExpirySheetsSyncTime = Date.now();
          stage1Updated = true;
          if (!document.getElementById('content-expiry')?.classList.contains('hidden')) {
            renderExpiryUI();
          }
        }
      } catch (vaultErr) {
        console.warn('[PMG Expiry] Cloud vault reconcile notice:', vaultErr);
      }

      // STAGE 2: Apply live Google Sheets rows
      const isMasterMode = Boolean(
        vaultResult.masterPublishedAt || (deltaResult && deltaResult.masterPublishedAt) || getExpiryMasterPublishedAt()
      );
      let remoteItems = null;
      let effectiveScope = activeBranchParam;

      if (vaultResult.adoptedNewMaster && activeBranchParam !== 'all') {
        // Fresh Master adopted: fetch full 'all' snapshot so stale rows from every branch are replaced cleanly
        const fullSnapshot = await _fetchExpiryRowsFromSheet('all', 30000);
        if (Array.isArray(fullSnapshot) && fullSnapshot.length > 0) {
          remoteItems = fullSnapshot;
          effectiveScope = 'all';
        } else {
          remoteItems = await sheetFetchPromise;
        }
      } else {
        remoteItems = await sheetFetchPromise;
      }

      const anyStage1Ok = Boolean(vaultResult.cloudAvailable || (deltaResult && deltaResult.ok));
      const stage2Ok = Array.isArray(remoteItems);

      let didUpdateDataset = stage1Updated;
      if (Array.isArray(remoteItems) && remoteItems.length > 0) {
        if (isMasterMode) {
          expiryItems = replaceExpiryWithSheetMaster(remoteItems, effectiveScope);
        } else {
          expiryItems = mergeExpiryDatasets(expiryItems, remoteItems);
        }
        if (window.PMG_SEED_EXPIRY_DATA && window.PMG_SEED_EXPIRY_DATA !== expiryItems) {
          window.PMG_SEED_EXPIRY_DATA = null;
        }
        didUpdateDataset = true;
      }

      if (!anyStage1Ok && !stage2Ok) {
        if (showPrompt) {
          showExpiryToast(`⚠️ Cloud sync failed — could not reach Google Sheets. Showing local cache of ${expiryItems.length} items.`, 5000);
        }
        return;
      }

      const pendingCount = (outboxRes && outboxRes.remaining !== undefined) ? outboxRes.remaining : getExpiryOutboxCount();

      if (didUpdateDataset) {
        // Re-sync write-off queue selection without triggering a redundant cloud echo push
        const prevSuppress = _suppressExpiryCloudVaultPush;
        _suppressExpiryCloudVaultPush = true;
        try {
          if (typeof loadAccumulatedWriteOffItems === 'function') {
            loadAccumulatedWriteOffItems();
          }
        } finally {
          _suppressExpiryCloudVaultPush = prevSuppress;
        }

        saveLocalExpiryData({ skipHeal: true });
        window._lastExpirySheetsSyncTime = Date.now();
        if (window.pmgSsjReceiving && typeof window.pmgSsjReceiving.syncWithCloud === 'function') {
          try {
            const recVault = await window.pmgSsjReceiving.syncWithCloud({ push: false });
            await reconcileReceivingWithLocalExpiry(recVault);
          } catch (recSyncErr) {
            console.warn('[PMG Expiry] SSJ phone receiving reconcile notice:', recSyncErr);
          }
        }
        if (!document.getElementById('content-expiry')?.classList.contains('hidden')) {
          renderExpiryUI();
        }
        if (showPrompt) {
          const modeLabel = isMasterMode ? 'Google Sheet Master' : 'Google Sheets & Cloud Vault';
          showExpiryToast(
            pendingCount > 0
              ? `⚠️ Synced ${expiryItems.length} items (${pendingCount} edit(s) pending retry).`
              : `✅ Synced ${expiryItems.length} items live with ${modeLabel}!`
          );
        }
        return;
      }

      window._lastExpirySheetsSyncTime = Date.now();
      if (showPrompt) {
        showExpiryToast(
          pendingCount > 0
            ? `⚠️ Synced (${pendingCount} edit(s) pending retry).`
            : `✅ Stock Expiry synced (${expiryItems.length} items up to date).`
        );
      }
    } catch (err) {
      console.warn('[PMG Expiry] Sync warning:', err);
      if (showPrompt) showExpiryToast(`⚠️ Sync notice: using local database of ${expiryItems.length} items.`);
    } finally {
      _activeExpirySyncPromise = null;
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = `<i class="fa-solid fa-arrows-rotate text-sm mr-1.5"></i>Sync Google Sheet`;
      }
    }
  })();

  _activeExpirySyncPromise = runSync;
  return runSync;
}

/**
 * 1-Click Master Publisher (run once on Outlet PC 1):
 * Replaces Google Sheet Master_Expiry with this PC's exact sanitized Active + Cleared dataset,
 * purges all TEST-xxx / duplicate rows, assigns fresh numeric Sheet rowIds, strips old ROW_*
 * keys, and stamps masterPublishedAt into PMG_EXPIRY_EDITS_VAULT_KS01 so Home Laptop and Phone
 * adopt Google Sheets as the single live Source of Truth.
 */
async function publishLocalExpiryAsGoogleSheetMaster(options = {}) {
  if (_publishMasterInFlight) {
    showExpiryToast('⏳ Publishing to Google Sheet Master is already in progress...');
    return { success: false, reason: 'in_flight' };
  }

  const session = typeof getSession === 'function' ? getSession() : null;
  const updatedBy = options.updatedBy || session?.displayName || localStorage.getItem('pmg_user_name') || 'Outlet PC 1 Master';

  // 1. Prepare exact clean, deduplicated local list (Active + Cleared, zero TEST-xxx / obsolete SKUs)
  flushUserEdits();
  const workingCopy = (Array.isArray(expiryItems) ? expiryItems : [])
    .filter(it => {
      if (!it || isSyntheticTestExpiryItem(it)) return false;
      const baseCode = extractBaseProductCode(it.itemCode);
      if (baseCode && OBSOLETE_DISCONTINUED_SKUS.has(baseCode)) return false;
      return true;
    })
    .map(it => ({
      ...it,
      branch: normalizeBranchCode(it.branch || 'Kota Sentosa')
    }));

  const cleanList = ensureUniqueExpiryRowIds(workingCopy);
  applyUserEdits(cleanList);

  const clearedSetNow = getClearedExpiryKeys();
  let activeCount = 0;
  let clearedCount = 0;
  cleanList.forEach(it => {
    const done = isItemMarkedDoneOrCleared(it, clearedSetNow);
    if (done) {
      it.status = String(it.status || '').toUpperCase() === 'WRITTEN-OFF' ? 'Written-Off' : 'DONE';
      it.quantity = 0;
      it.remainingQty = 0;
      clearedCount++;
    } else {
      it.status = 'Active';
      it.quantity = Number(it.quantity) || 0;
      it.remainingQty = it.quantity;
      activeCount++;
    }
  });

  if (cleanList.length === 0) {
    showExpiryToast('⚠️ No local expiry records found to publish.');
    return { success: false, reason: 'empty' };
  }

  if (!options.skipConfirm && typeof confirm === 'function') {
    const ok = confirm(
      `☁️ PUBLISH THIS PC AS GOOGLE SHEET MASTER?\n\n` +
      `• Total Clean Records: ${cleanList.length.toLocaleString()} (${activeCount.toLocaleString()} Active, ${clearedCount.toLocaleString()} Cleared)\n` +
      `• Permanently clears old TEST-xxx & duplicate rows from Google Sheet Master_Expiry\n` +
      `• Locks Google Sheets as the live Single Source of Truth for Outlet PC 1, Home Laptop & Phone\n\n` +
      `Proceed now? (Takes ~15–30 seconds)`
    );
    if (!ok) return { success: false, reason: 'cancelled' };
  }

  _publishMasterInFlight = true;
  const pubBtn = document.getElementById('expiryPublishMasterBtn');
  const setPubBtn = (html, disabled = true) => {
    if (!pubBtn) return;
    pubBtn.disabled = disabled;
    pubBtn.innerHTML = html;
  };

  const postSheetAction = async (payload, timeoutMs = 45000) => {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
      const res = await fetch(PMG_EXPIRY_API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain' },
        body: JSON.stringify(payload),
        redirect: 'follow',
        signal: controller ? controller.signal : undefined
      });
      if (timer) clearTimeout(timer);
      if (!res || !res.ok) throw new Error(`HTTP ${res ? res.status : 'network'}`);
      const txt = await res.text();
      let data = null;
      try { data = JSON.parse(txt); } catch (_) {}
      if (data && data.success === false) {
        throw new Error(data.error || 'Google Sheet rejected request');
      }
      return data || { success: true };
    } catch (err) {
      if (timer) clearTimeout(timer);
      throw err;
    }
  };

  try {
    // 2. Wipe Google Sheet Master_Expiry cleanly (removes all 879 TEST-xxx & stale duplicate rows)
    setPubBtn(`<i class="fa-solid fa-spinner fa-spin text-sm mr-1.5"></i>Clearing Sheet…`, true);
    const clearRes = await postSheetAction({ action: 'clear_all', updatedBy }, 45000);
    if (!clearRes || clearRes.success !== true) {
      throw new Error('Failed to clear Master_Expiry tab on Google Sheets.');
    }

    // 3. Upload clean list in safe 250-row chunks with automatic retries
    const CHUNK_SIZE = Math.max(1, Number(options.chunkSize) || 250);
    const total = cleanList.length;
    let uploaded = 0;

    for (let i = 0; i < total; i += CHUNK_SIZE) {
      const slice = cleanList.slice(i, i + CHUNK_SIZE);
      const formattedChunk = slice.map(it => {
        const isDone = String(it.status || '').toUpperCase() === 'DONE' || String(it.status || '').toUpperCase() === 'WRITTEN-OFF';
        const rawPlan = String(it.actionPlan || '').trim();
        const planToSave = !isDefaultOrEmptyActionPlan(rawPlan) ? rawPlan : '';
        const offPrice = (it.offeredPrice !== undefined && it.offeredPrice !== null && it.offeredPrice !== '')
          ? it.offeredPrice
          : ((it.clearancePrice !== undefined && it.clearancePrice !== null && it.clearancePrice !== '') ? it.clearancePrice : '');
        return {
          branch: normalizeBranchCode(it.branch || 'Kota Sentosa'),
          batchNumber: it.batchNumber || 'N/A',
          itemCode: it.itemCode || 'N/A',
          itemDescription: it.itemDescription || '',
          expiryDate: formatExpiryDateDisplay(it.expiryDate || ''),
          quantity: isDone ? 0 : (Number(it.quantity) || 0),
          sourceFile: it.sourceFile || 'Outlet Master',
          status: isDone ? (String(it.status || '').toUpperCase() === 'WRITTEN-OFF' ? 'Written-Off' : 'DONE') : 'Active',
          actionPlan: planToSave,
          offeredPrice: offPrice,
          clearancePrice: offPrice
        };
      });

      let chunkOk = false;
      let lastErr = null;
      for (let attempt = 1; attempt <= 3; attempt++) {
        try {
          setPubBtn(
            `<i class="fa-solid fa-cloud-arrow-up fa-bounce text-sm mr-1.5"></i>Uploading ${Math.min(uploaded + slice.length, total).toLocaleString()} / ${total.toLocaleString()}…`,
            true
          );
          const batchRes = await postSheetAction({
            action: 'batch_insert',
            items: formattedChunk,
            skipDistribution: true,
            updatedBy
          }, 60000);
          if (batchRes && batchRes.success !== false) {
            chunkOk = true;
            break;
          }
          lastErr = new Error((batchRes && batchRes.error) || 'batch_insert failed');
        } catch (err) {
          lastErr = err;
          if (attempt < 3) {
            await new Promise(r => setTimeout(r, 800 * attempt));
          }
        }
      }
      if (!chunkOk) {
        throw new Error(`Upload stopped at row ${uploaded + 1}: ${lastErr ? lastErr.message : 'unknown error'}`);
      }
      uploaded += slice.length;
    }

    // 4. Best-effort monthly tabs rebuild (non-fatal if Apps Script takes long)
    setPubBtn(`<i class="fa-solid fa-table-list fa-spin text-sm mr-1.5"></i>Rebuilding Sheet Tabs…`, true);
    try {
      await postSheetAction({ action: 'rebuild_tabs', updatedBy }, 45000);
    } catch (tabErr) {
      console.warn('[PMG Expiry] Non-fatal rebuild_tabs notice:', tabErr?.message || tabErr);
    }

    // 5. Re-fetch Master_Expiry so Outlet PC 1 immediately adopts the fresh numeric rowIds (2, 3, 4…)
    setPubBtn(`<i class="fa-solid fa-arrows-rotate fa-spin text-sm mr-1.5"></i>Refreshing Row IDs…`, true);
    const freshRemote = await _fetchExpiryRowsFromSheet('all', 45000);
    const masterPublishedAt = new Date().toISOString();

    // 6. Rebuild strictly canonical (ROW_*-free) Cloud Vault edits & clearedKeys
    const canonicalEdits = stripRowIdKeysFromEditsMap(getUserEdits());
    const canonicalCleared = stripRowIdKeysFromClearedSet(getClearedExpiryKeys());
    OBSOLETE_DISCONTINUED_SKUS.forEach(code => canonicalCleared.add(code));

    cleanList.forEach(it => {
      const { b, itemKey, descKey, baseCodeKey } = buildExpiryEditKeys(it);
      const isDone = String(it.status || '').toUpperCase() === 'DONE' || String(it.status || '').toUpperCase() === 'WRITTEN-OFF';
      const rawPlan = String(it.actionPlan || '').trim();
      const hasCustomPlan = !isDefaultOrEmptyActionPlan(rawPlan);
      const hasOffer = (it.offeredPrice !== undefined && it.offeredPrice !== null && Number(it.offeredPrice) > 0) ||
        (it.clearancePrice !== undefined && it.clearancePrice !== null && Number(it.clearancePrice) > 0);

      if (isDone) {
        const k = getExpiryItemKey(it).toUpperCase();
        if (k) canonicalCleared.add(k);
      }

      if (hasCustomPlan || hasOffer || isDone) {
        const entry = {
          branch: b,
          itemCode: it.itemCode,
          batchNumber: it.batchNumber,
          itemDescription: it.itemDescription,
          lastUpdated: masterPublishedAt
        };
        if (hasCustomPlan) {
          entry.actionPlan = rawPlan;
          entry.actionPlanUpdatedAt = it.actionPlanUpdatedAt || masterPublishedAt;
        }
        if (hasOffer) {
          const offerVal = it.offeredPrice !== undefined ? it.offeredPrice : it.clearancePrice;
          entry.offeredPrice = offerVal;
          entry.clearancePrice = offerVal;
          if (it.normalPrice !== undefined) entry.normalPrice = it.normalPrice;
          if (it.tagTheme) entry.tagTheme = it.tagTheme;
          if (it.tagSize) entry.tagSize = it.tagSize;
          if (it.promoBanner) entry.promoBanner = it.promoBanner;
          if (it.promoRemark) entry.promoRemark = it.promoRemark;
        }
        if (isDone) {
          entry.status = it.status;
          entry.quantity = 0;
          entry.clearedAt = it.clearedAt || masterPublishedAt;
        }
        [itemKey, descKey, baseCodeKey].filter((k, idx, arr) => k && arr.indexOf(k) === idx).forEach(k => {
          canonicalEdits[k] = { ...(canonicalEdits[k] || {}), ...entry };
        });
      }
    });

    // Apply fresh numeric Sheet rows (or fallback to cleanList if immediate re-fetch timed out)
    const prevSuppress = _suppressExpiryCloudVaultPush;
    _suppressExpiryCloudVaultPush = true;
    try {
      _cachedUserEdits = canonicalEdits;
      try { localStorage.setItem(EXPIRY_USER_EDITS_KEY, JSON.stringify(canonicalEdits)); } catch (_) {}
      if (typeof setIdbItem === 'function') {
        setIdbItem(EXPIRY_USER_EDITS_KEY, canonicalEdits).catch(() => {});
      }
      _cachedClearedExpiryKeysSet = canonicalCleared;
      try { localStorage.setItem(EXPIRY_CLEARED_KEYS_KEY, JSON.stringify(Array.from(canonicalCleared))); } catch (_) {}

      const sourceRows = (Array.isArray(freshRemote) && freshRemote.length > 0) ? freshRemote : cleanList;
      expiryItems = ensureUniqueExpiryRowIds(
        sourceRows
          .filter(it => it && !isSyntheticTestExpiryItem(it))
          .map(it => ({ ...it, branch: normalizeBranchCode(it.branch || 'Kota Sentosa') }))
      );
      applyUserEdits(expiryItems);
      expiryItems.forEach(it => {
        if (it && isItemMarkedDoneOrCleared(it, canonicalCleared)) {
          it.status = String(it.status || '').toUpperCase() === 'WRITTEN-OFF' ? 'Written-Off' : 'DONE';
          it.quantity = 0;
          it.remainingQty = 0;
        }
      });

      setExpiryMasterMeta({
        masterPublishedAt,
        masterPublishedBy: updatedBy,
        masterRowCount: expiryItems.length
      });
      if (window.PMG_SEED_EXPIRY_DATA && window.PMG_SEED_EXPIRY_DATA !== expiryItems) {
        window.PMG_SEED_EXPIRY_DATA = null;
      }
      invalidateExpiryCaches();
      saveLocalExpiryData({ skipHeal: true });
      window._lastExpirySheetsSyncTime = Date.now();
    } finally {
      _suppressExpiryCloudVaultPush = prevSuppress;
    }

    // 7. Push Master Cloud Vault immediately so Home Laptop & Phone adopt Google Sheet Master on next sync
    setPubBtn(`<i class="fa-solid fa-shield-check fa-pulse text-sm mr-1.5"></i>Finalizing Cloud Vault…`, true);
    const vaultPayload = buildExpiryEditsCloudPayload();
    const vaultOk = await writeExpiryEditsCloudVault(vaultPayload);

    if (!document.getElementById('content-expiry')?.classList.contains('hidden')) {
      try { renderExpiryUI(); } catch (_) {}
    }
    showExpiryToast(
      `✅ Published ${expiryItems.length.toLocaleString()} clean items to Google Sheet Master! Home Laptop & Phone will now match 100% live.`
    );
    return {
      success: true,
      rowCount: expiryItems.length,
      activeCount,
      clearedCount,
      masterPublishedAt,
      vaultOk
    };
  } catch (err) {
    console.error('[PMG Expiry] Publish Master error:', err);
    showExpiryToast(`⚠️ Publish Sheet Master failed: ${err?.message || err}`);
    return { success: false, error: err?.message || String(err) };
  } finally {
    _publishMasterInFlight = false;
    setPubBtn(`<i class="fa-solid fa-cloud-arrow-up text-sm text-indigo-600"></i> Publish PC as Sheet Master`, false);
  }
}
window.publishLocalExpiryAsGoogleSheetMaster = publishLocalExpiryAsGoogleSheetMaster;

/**
 * Pushes updated quantity, expiry date, or clearance status to Google Sheets.
 */
async function pushExpiryUpdateToSheets(rowId, quantity, status, expiryDate = null, extraFields = {}) {
  const session = typeof getSession === 'function' ? getSession() : null;
  const item = findExpiryItemById(rowId);
  const nowIso = new Date().toISOString();
  const updatedBy = session?.displayName || localStorage.getItem('pmg_user_name') || 'Pharmacist';

  const isDoneOrCleared = status === 'DONE' || status === 'COMPLETED' || status === 'Cleared';
  const primaryAction = isDoneOrCleared ? 'mark_cleared' : 'update_qty';

  let rawIdStr = String(rowId || '').trim();
  let numRowId = /^\d+$/.test(rawIdStr) ? parseInt(rawIdStr, 10) : NaN;

  // If rowId is non-numeric (e.g. qa_... or EXP_...), check if a matching numeric Sheet row already exists
  if ((isNaN(numRowId) || numRowId <= 1 || numRowId > 100000) && item && Array.isArray(expiryItems)) {
    const numericTwin = expiryItems.find(other => {
      if (!other || other === item) return false;
      const oid = String(other.rowId || '').trim();
      if (!/^\d+$/.test(oid)) return false;
      const n = parseInt(oid, 10);
      return n > 1 && n <= 100000 && areExpiryItemsSameProductAndBatch(item, other);
    });
    if (numericTwin) {
      rawIdStr = String(numericTwin.rowId).trim();
      numRowId = parseInt(rawIdStr, 10);
      item.rowId = numericTwin.rowId;
    }
  }
  const safeRowId = (!isNaN(numRowId) && numRowId > 1 && numRowId <= 100000) ? numRowId : 0;

  const branchVal = item?.branch || extraFields.branch || 'Kota Sentosa';
  const codeVal = item?.itemCode || extraFields.itemCode || '';
  const descVal = item?.itemDescription || extraFields.itemDescription || '';
  const batchVal = item?.batchNumber || extraFields.batchNumber || '';
  const rawExpVal = expiryDate !== null && expiryDate !== undefined && expiryDate !== ''
    ? expiryDate
    : (item?.expiryDate || '');
  const formattedExpVal = (typeof formatExpiryDateDisplay === 'function' ? formatExpiryDateDisplay(rawExpVal) : '') || rawExpVal || '';

  const canonicalKey = item
    ? buildCanonicalServerItemKey(item)
    : buildCanonicalServerItemKey({
        branch: branchVal,
        itemCode: codeVal,
        batchNumber: batchVal,
        expiryDate: formattedExpVal
      });
  const outboxKey = canonicalKey || String(rowId || '');

  const hasPlanOrPriceExtra = Boolean(
    extraFields && (
      extraFields.actionPlan !== undefined ||
      extraFields.offeredPrice !== undefined ||
      extraFields.clearancePrice !== undefined
    )
  );
  const isActionOrPriceOnlyEdit = hasPlanOrPriceExtra && !isDoneOrCleared && (
    (quantity === null && expiryDate === null) ||
    (
      safeRowId === 0 &&
      extraFields.prevExpiryDate === undefined &&
      extraFields.prevItemCode === undefined &&
      (quantity === null || quantity === undefined || (item && Number(quantity) === Number(item.quantity))) &&
      (expiryDate === null || expiryDate === undefined || (item && formattedExpVal === formatExpiryDateDisplay(item.expiryDate || '')))
    )
  );
  const payload = {
    action: primaryAction,
    subAction: primaryAction,
    clientVersion: 119,
    itemKey: canonicalKey || (item && typeof getExpiryItemKey === 'function' ? getExpiryItemKey(item) : ''),
    rowId: safeRowId,
    branch: branchVal,
    itemCode: codeVal,
    itemDescription: descVal,
    batchNumber: batchVal,
    quantity: quantity,
    status: status || (isDoneOrCleared ? 'DONE' : 'Active'),
    expiryDate: formattedExpVal,
    lastUpdated: nowIso,
    updatedBy: updatedBy,
    skipDistribution: true
  };
  if (isActionOrPriceOnlyEdit) {
    Object.assign(payload, { action: 'update_action_plan' });
  }
  if (extraFields.itemDescription) payload.itemDescription = extraFields.itemDescription;
  if (extraFields.batchNumber) payload.batchNumber = extraFields.batchNumber;
  if (extraFields.itemCode) payload.itemCode = extraFields.itemCode;
  if (extraFields.prevItemKey) payload.prevItemKey = String(extraFields.prevItemKey).trim().toUpperCase();
  if (extraFields.prevItemCode) payload.prevItemCode = extraFields.prevItemCode;
  if (extraFields.prevExpiryDate) payload.prevExpiryDate = extraFields.prevExpiryDate;

  // Anti-clobber: only send actionPlan & actionPlanUpdatedAt when explicitly updated OR genuinely stored with a timestamp
  if (extraFields && extraFields.actionPlan !== undefined) {
    payload.actionPlan = extraFields.actionPlan;
    payload.actionPlanUpdatedAt = extraFields.actionPlanUpdatedAt || item?.actionPlanUpdatedAt || nowIso;
  } else if (item && item.actionPlan && String(item.actionPlan).trim() !== '' && item.actionPlanUpdatedAt) {
    payload.actionPlan = String(item.actionPlan).trim();
    payload.actionPlanUpdatedAt = item.actionPlanUpdatedAt;
  }

  // Preserve explicit null clearing for offeredPrice / clearancePrice
  if (extraFields && extraFields.offeredPrice !== undefined) {
    payload.offeredPrice = extraFields.offeredPrice;
  } else if (item && item.offeredPrice !== undefined) {
    payload.offeredPrice = item.offeredPrice;
  }
  if (extraFields && extraFields.clearancePrice !== undefined) {
    payload.clearancePrice = extraFields.clearancePrice;
  } else if (item && item.clearancePrice !== undefined) {
    payload.clearancePrice = item.clearancePrice;
  }

  const res = await postExpiryJsonWithRetry(PMG_EXPIRY_API_URL, payload, 25000, 2);
  if (res.ok) {
    if (outboxKey) removeExpiryOutboxKey(outboxKey);
    if (res.json && Number(res.json.rowId) > 1 && item && String(item.rowId) !== String(res.json.rowId)) {
      item.rowId = Number(res.json.rowId);
      delete item._pendingSheetInsert;
      invalidateExpiryCaches();
      saveLocalExpiryData({ skipHeal: true });
    }
    return true;
  }

  if (outboxKey) {
    enqueueExpiryOutbox(outboxKey, { kind: 'update', payload });
  }
  try {
    schedulePushExpiryEditsVaultToCloud(true);
  } catch (_) {}
  const errMsg = res.error?.message || 'network';
  console.warn('[PMG Expiry] Update push queued for retry:', errMsg);
  if (typeof showExpiryToast === 'function') {
    showExpiryToast(`⚠️ Saved locally — Google Sheet sync retry queued (${errMsg})`, 4500);
  }
  return false;
}

/**
 * Batch-inserts newly extracted OCR invoice items into Google Sheets.
 */
async function pushBatchExpiryToSheets(items) {
  const list = Array.isArray(items) ? items : [];
  if (list.length === 0) return false;
  const session = typeof getSession === 'function' ? getSession() : null;
  const updatedBy = session?.displayName || localStorage.getItem('pmg_user_name') || 'Pharmacist';
  const enriched = list.map(it => {
    if (!it || typeof it !== 'object') return it;
    const itemKey = it.itemKey || buildCanonicalServerItemKey(it);
    return itemKey ? { ...it, itemKey } : { ...it };
  });
  const payload = {
    action: 'batch_insert',
    items: enriched,
    skipDistribution: true,
    updatedBy
  };

  const res = await postExpiryJsonWithRetry(PMG_EXPIRY_API_URL, payload, 25000, 2);
  if (res.ok) {
    if (res.json && Number(res.json.startRowId) > 1) {
      const startRowId = Number(res.json.startRowId);
      list.forEach((it, idx) => {
        if (!it || typeof it !== 'object') return;
        it.rowId = startRowId + idx;
        delete it._pendingSheetInsert;
        const k = buildCanonicalServerItemKey(it);
        if (k) removeExpiryOutboxKey(k);
      });
      invalidateExpiryCaches();
      saveLocalExpiryData({ skipHeal: true });
    }
    return true;
  }

  enriched.forEach(it => {
    if (!it || typeof it !== 'object') return;
    const k = it.itemKey || buildCanonicalServerItemKey(it) || String(it.rowId || Date.now());
    enqueueExpiryOutbox(k, {
      kind: 'batch_insert',
      payload: {
        action: 'batch_insert',
        items: [it],
        skipDistribution: true,
        updatedBy
      }
    });
  });
  console.warn('[PMG Expiry] Batch insert queued for retry:', res.error?.message || res.error);
  if (typeof showExpiryToast === 'function') {
    showExpiryToast('⚠️ Saved locally — new item sync retry queued', 4500);
  }
  return false;
}

function cleanNumericFloatString(val) {
  if (val === null || val === undefined) return 'N/A';
  let s = String(val).trim();
  if (s.endsWith('.0') && /^\d+$/.test(s.slice(0, -2))) {
    s = s.slice(0, -2);
  }
  return s || 'N/A';
}

// ─── MONTH FOLDER LOOKUP & SOP FILENAME PARSER ─────────────────────────────
const MONTH_FOLDER_MAP = {
  'JAN': '01 - January', 'JANUARY': '01 - January',
  'FEB': '02 - February', 'FEBRUARY': '02 - February',
  'MAR': '03 - March', 'MARCH': '03 - March',
  'APR': '04 - April', 'APRIL': '04 - April',
  'MAY': '05 - May',
  'JUN': '06 - June', 'JUNE': '06 - June',
  'JUL': '07 - July', 'JULY': '07 - July',
  'AUG': '08 - August', 'AUGUST': '08 - August',
  'SEP': '09 - September', 'SEPTEMBER': '09 - September',
  'OCT': '10 - October', 'OCTOBER': '10 - October',
  'NOV': '11 - November', 'NOVEMBER': '11 - November',
  'DEC': '12 - December', 'DECEMBER': '12 - December'
};

/**
 * Parses scanned documents named according to Accounts SOP format:
 * "(vendor name) (invoices number) (total amount in RM) - (month) (INV or CN)"
 * e.g. "Sung Hoe 12345 RM 1500.50 - SEP INV.pdf"
 * e.g. "Zuellig Pharma 99234 RM 420.00 - SEP CN.pdf"
 */
function parseInvoiceOrCnFilename(filename) {
  const cleanName = filename.replace(/\.[^/.]+$/, '').trim();
  
  // Detect CN vs INV
  const isCreditNote = /\b(CN|CREDIT\s*NOTE)\b/i.test(cleanName) || /[\s\-_]CN$/i.test(cleanName);
  const docType = isCreditNote ? 'CN' : 'INV';
  
  // Extract month folder
  let detectedMonthFolder = '';
  const monthMatch = cleanName.match(/\b(JAN(?:UARY)?|FEB(?:RUARY)?|MAR(?:CH)?|APR(?:IL)?|MAY|JUN(?:E)?|JUL(?:Y)?|AUG(?:UST)?|SEP(?:TEMBER)?|OCT(?:OBER)?|NOV(?:EMBER)?|DEC(?:EMBER)?)\b/i);
  if (monthMatch) {
    const mKey = monthMatch[1].toUpperCase();
    detectedMonthFolder = MONTH_FOLDER_MAP[mKey] || '';
  }
  
  // Extract Year if present (e.g. 2025, 2026, 2027)
  let detectedYear = '';
  const yearMatch = cleanName.match(/\b(202[4-9]|203[0-9])\b/);
  if (yearMatch) {
    detectedYear = yearMatch[1];
  } else {
    detectedYear = String(new Date().getFullYear());
  }

  // Extract amount in RM if present (e.g. RM 1,234.50, RM1234.50, RM 450)
  let detectedAmount = '';
  const rmPattern = /\bRM\s*([0-9]+(?:,[0-9]{3})*(?:\.[0-9]{2})?|[0-9]+(?:\.[0-9]{2})?)/i;
  const rmMatch = cleanName.match(rmPattern);
  if (rmMatch) {
    detectedAmount = 'RM ' + rmMatch[1].replace(/,/g, '');
  }

  // Strip trailing '- (month) (INV or CN)' or '- (month) (year) (INV or CN)'
  const tailRegex = /[-–]\s*(?:(?:JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)[A-Z]*\s*)?(?:202[0-9]|203[0-9])?\s*(?:INV|CN|INVOICE|CREDIT\s*NOTE).*$/i;
  const headPart = cleanName.replace(tailRegex, '').trim();

  // Strip \bRM\s*[\d,.]*
  let beforeRm = headPart.replace(/\s*\bRM\s*[\d,.]*.*$/i, '').trim();
  if (beforeRm === headPart && /\s+[\d,.]+\s*$/.test(headPart)) {
    const possibleAmtMatch = headPart.match(/\s+([\d,.]+)\s*$/);
    if (possibleAmtMatch && !detectedAmount) {
      detectedAmount = 'RM ' + possibleAmtMatch[1];
    }
    beforeRm = headPart.replace(/\s+[\d,.]+\s*$/, '').trim();
  }

  const tokens = beforeRm.split(/\s+/).filter(Boolean);
  let vendor = '';
  let docNumber = '';
  if (tokens.length >= 2) {
    docNumber = tokens.pop();
    vendor = tokens.join(' ');
  } else if (tokens.length === 1) {
    vendor = tokens[0];
  } else {
    vendor = 'General';
  }

  vendor = vendor.replace(/[<>:"/\\|?*]/g, '').trim();

  return {
    raw: filename,
    isCreditNote,
    type: docType,
    vendor: vendor || 'General',
    docNumber: docNumber || '',
    amount: detectedAmount || '',
    monthFolder: detectedMonthFolder || '',
    year: detectedYear
  };
}

const MAX_OCR_INLINE_PDF_BYTES = 20 * 1024 * 1024; // 20MB Gemini inlineData & browser RAM guard
const MAX_OCR_IMAGE_COMPRESS_BYTES = 1.2 * 1024 * 1024; // Downscale >1.2MB camera photos for OCR only (OneDrive keeps original)

function resolveOcrMimeType(file) {
  const rawMime = String(file?.type || '').trim().toLowerCase();
  const name = String(file?.name || '').trim().toLowerCase();
  if (name.endsWith('.pdf') || rawMime === 'application/pdf' || rawMime === 'application/x-pdf') {
    return 'application/pdf';
  }
  if (name.endsWith('.png')) return 'image/png';
  if (name.endsWith('.jpg') || name.endsWith('.jpeg')) return 'image/jpeg';
  if (name.endsWith('.webp')) return 'image/webp';
  if (rawMime && rawMime !== 'application/octet-stream' && rawMime !== 'binary/octet-stream') {
    return rawMime;
  }
  return 'application/pdf';
}
window.resolveOcrMimeType = resolveOcrMimeType;

function arrayBufferToBase64(ab) {
  const bytes = ab instanceof Uint8Array ? ab : new Uint8Array(ab || 0);
  const chunkSize = 0x8000; // 32KB chunks prevent call-stack overflow on large PDFs
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    binary += String.fromCharCode.apply(null, slice);
  }
  return btoa(binary);
}

function readRawFileAsArrayBuffer(file) {
  if (!file) return Promise.reject(new Error('Invalid file'));
  if (typeof file.arrayBuffer === 'function') {
    return file.arrayBuffer().catch((err) => {
      const msg = (err && err.message) ? `${err.name ? err.name + ': ' : ''}${err.message}` : String(err || 'Unreadable file');
      throw new Error(msg);
    });
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = reader.result;
      reader.onload = null;
      reader.onerror = null;
      resolve(res);
    };
    reader.onerror = () => {
      const domErr = reader.error;
      reader.onload = null;
      reader.onerror = null;
      const reason = domErr
        ? `${domErr.name || 'FileReadError'}${domErr.message ? ': ' + domErr.message : ''}`
        : `Browser could not read "${file.name || 'file'}" from disk`;
      reject(new Error(reason));
    };
    reader.readAsArrayBuffer(file);
  });
}

/**
 * Snapshots a disk-backed File into an immutable, RAM-backed File copy BEFORE
 * OneDrive writes to disk. Prevents Chrome's NotReadableError / ProgressEvent
 * failure when re-uploading a PDF from the same OneDrive folder (where writing
 * updates NTFS lastModified and invalidates the original OS File handle).
 */
async function snapshotFileInMemory(file) {
  if (!file || file._pmgInMemorySnapshot) return file;
  if (file.size && file.size > MAX_OCR_INLINE_PDF_BYTES) {
    // Oversized (>20MB) files archive to OneDrive and skip OCR — avoid buffering in RAM
    return file;
  }
  const mime = resolveOcrMimeType(file);
  const rawBuf = await readRawFileAsArrayBuffer(file);
  const copiedBytes = new Uint8Array(rawBuf.slice(0));

  if (typeof File === 'function') {
    try {
      const memFile = new File([copiedBytes], file.name || 'invoice.pdf', {
        type: mime,
        lastModified: file.lastModified || Date.now()
      });
      memFile._pmgInMemorySnapshot = true;
      return memFile;
    } catch (_) {
      // Fall through to portable memory-backed wrapper
    }
  }

  return {
    name: file.name || 'invoice.pdf',
    type: mime,
    size: copiedBytes.byteLength,
    lastModified: file.lastModified || Date.now(),
    _pmgInMemorySnapshot: true,
    arrayBuffer: async () => copiedBytes.slice(0).buffer
  };
}
window.snapshotFileInMemory = snapshotFileInMemory;

async function prepareFileForGeminiOcr(file) {
  if (!file) throw new Error('Invalid file');
  const mime = resolveOcrMimeType(file);
  const isImage = mime.startsWith('image/');

  if (!isImage && file.size > MAX_OCR_INLINE_PDF_BYTES) {
    const mb = (file.size / (1024 * 1024)).toFixed(1);
    throw new Error(`PDF "${file.name}" is ${mb}MB (exceeds 20MB OCR limit). File was archived to OneDrive; please split or compress PDF before AI extraction.`);
  }

  // Compress large camera photos for Gemini Vision OCR (original full-res file is already saved to OneDrive)
  if (isImage && file.size > MAX_OCR_IMAGE_COMPRESS_BYTES && typeof document !== 'undefined' && typeof createImageBitmap === 'function') {
    let bitmap = null;
    let canvas = null;
    try {
      bitmap = await createImageBitmap(file);
      const maxDim = 2000;
      const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
      canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const ctx = canvas.getContext('2d');
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
      const commaIdx = dataUrl.indexOf(',');
      return {
        mimeType: 'image/jpeg',
        base64Data: commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl
      };
    } catch (imgErr) {
      console.warn('[PMG Expiry] Image OCR compression fallback to raw file:', imgErr);
    } finally {
      if (bitmap && typeof bitmap.close === 'function') bitmap.close();
      if (canvas) {
        canvas.width = 0;
        canvas.height = 0;
        canvas = null;
      }
    }
  }

  const base64Data = await readFileAsBase64(file);
  return {
    mimeType: mime,
    base64Data
  };
}

// ─── LOCAL DETERMINISTIC PDF.JS PARSER FOR DIGITAL SSJ PHARMA INVOICES ────────
let _expiryPdfJsPromise = null;
function loadExpiryPdfJsLibrary() {
  if (typeof window !== 'undefined' && window.pdfjsLib && typeof window.pdfjsLib.getDocument === 'function') {
    if (window.pdfjsLib.GlobalWorkerOptions && !window.pdfjsLib.GlobalWorkerOptions.workerSrc) {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    }
    return Promise.resolve(window.pdfjsLib);
  }
  if (_expiryPdfJsPromise) return _expiryPdfJsPromise;
  if (typeof document === 'undefined') return Promise.resolve(null);

  const CDN_PRIMARY = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
  const WORKER_PRIMARY = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  const CDN_FALLBACK = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js';
  const WORKER_FALLBACK = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js';

  const loadScript = (src, workerSrc) => new Promise((resolve) => {
    let settled = false;
    const finish = (lib) => { if (!settled) { settled = true; resolve(lib); } };
    const timer = setTimeout(() => finish(window.pdfjsLib || null), 7000);
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    s.onload = () => {
      clearTimeout(timer);
      if (window.pdfjsLib && window.pdfjsLib.GlobalWorkerOptions) {
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = workerSrc;
      }
      finish(window.pdfjsLib || null);
    };
    s.onerror = () => { clearTimeout(timer); finish(null); };
    document.head.appendChild(s);
  });

  _expiryPdfJsPromise = loadScript(CDN_PRIMARY, WORKER_PRIMARY).then(lib => lib || loadScript(CDN_FALLBACK, WORKER_FALLBACK));
  return _expiryPdfJsPromise;
}

// Lazy-load pdf-lib (client-side PDF splitting for combined SSJ email PDFs like Invoices_(Sales).pdf)
let _expiryPdfLibPromise = null;
function loadExpiryPdfLib() {
  if (typeof window !== 'undefined' && window.PDFLib && window.PDFLib.PDFDocument && typeof window.PDFLib.PDFDocument.load === 'function') {
    return Promise.resolve(window.PDFLib);
  }
  if (_expiryPdfLibPromise) return _expiryPdfLibPromise;
  if (typeof document === 'undefined' || !document.head) return Promise.resolve(null);

  const CDN_PRIMARY = 'https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js';
  const CDN_FALLBACK = 'https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js';

  const loadScript = (src) => new Promise((resolve) => {
    let settled = false;
    const finish = (lib) => { if (!settled) { settled = true; resolve(lib); } };
    const timer = setTimeout(() => finish(window.PDFLib || null), 8000);
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    s.onload = () => { clearTimeout(timer); finish(window.PDFLib || null); };
    s.onerror = () => { clearTimeout(timer); finish(null); };
    document.head.appendChild(s);
  });

  _expiryPdfLibPromise = loadScript(CDN_PRIMARY).then(lib => lib || loadScript(CDN_FALLBACK));
  return _expiryPdfLibPromise;
}

const MONTH_NAME_TO_NUM = {
  JAN: 1, JANUARY: 1, FEB: 2, FEBRUARY: 2, MAR: 3, MARCH: 3, APR: 4, APRIL: 4,
  MAY: 5, JUN: 6, JUNE: 6, JUL: 7, JULY: 7, AUG: 8, AUGUST: 8,
  SEP: 9, SEPT: 9, SEPTEMBER: 9, OCT: 10, OCTOBER: 10, NOV: 11, NOVEMBER: 11, DEC: 12, DECEMBER: 12
};
const MONTH_NUM_TO_ABBR = ['', 'JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

function normalizeInvoiceDateTextToDmy(rawDate) {
  const s = String(rawDate || '').trim();
  if (!s) return '';
  // Pattern 1: DD/MM/YYYY or DD-MM-YY
  const mFull = s.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{2,4})$/);
  if (mFull) {
    const dd = mFull[1].padStart(2, '0');
    const mm = mFull[2].padStart(2, '0');
    let yyyy = mFull[3];
    if (yyyy.length === 2) yyyy = (parseInt(yyyy, 10) >= 70 ? '19' : '20') + yyyy;
    return `${dd}/${mm}/${yyyy}`;
  }
  // Pattern 2: "07 December 2026" or "09 Dec 26"
  const mWord = s.match(/^(\d{1,2})[\s\-\/,]+([A-Za-z]{3,9})[\s\-\/,]+(\d{2,4})$/);
  if (mWord) {
    const mNum = MONTH_NAME_TO_NUM[mWord[2].toUpperCase()];
    if (mNum) {
      const dd = mWord[1].padStart(2, '0');
      const mm = String(mNum).padStart(2, '0');
      let yyyy = mWord[3];
      if (yyyy.length === 2) yyyy = (parseInt(yyyy, 10) >= 70 ? '19' : '20') + yyyy;
      return `${dd}/${mm}/${yyyy}`;
    }
  }
  // Pattern 3: MM/YYYY or MM-YY
  const mMy = s.match(/^(\d{1,2})[-\/.](\d{2,4})$/);
  if (mMy) {
    const mmNum = parseInt(mMy[1], 10);
    let yyyyNum = parseInt(mMy[2], 10);
    if (yyyyNum < 100) yyyyNum += 2000;
    if (mmNum >= 1 && mmNum <= 12) {
      const lastDay = new Date(yyyyNum, mmNum, 0).getDate();
      return `${String(lastDay).padStart(2, '0')}/${String(mmNum).padStart(2, '0')}/${yyyyNum}`;
    }
  }
  return s;
}

function extractSsjDocumentDateFromText(text) {
  const src = String(text || '');
  // Priority 1: SSJ ERP "Document Date 07 December 2026" or "Invoice Date : 07/12/2026"
  const mWord = src.match(/(?:Document|Invoice|Doc\.?)\s+Date\s*[:.]?\s*(\d{1,2}\s+[A-Za-z]{3,9}\s+\d{2,4})/i);
  if (mWord) return normalizeInvoiceDateTextToDmy(mWord[1]);
  const mNum = src.match(/(?:Document|Invoice|Doc\.?)\s+Date\s*[:.]?\s*(\d{1,2}[-\/.]\d{1,2}[-\/.]\d{2,4})/i);
  if (mNum) return normalizeInvoiceDateTextToDmy(mNum[1]);
  return '';
}

/**
 * Formats an SSJ invoice filename strictly according to HQ Accounts Department SOP:
 * "SSJ <InvoiceNo> RM<TotalAmount> - <MON> <INV|CN> <YYYY>.pdf"
 * e.g. "SSJ 453675 RM15540.50 - DEC INV 2026.pdf"
 */
function buildHqAccountsSsjFilename({ invoiceNo, totalAmount, invoiceDate, docType = 'INV' }) {
  const cleanNo = String(invoiceNo || 'UNKNOWN').replace(/[<>:"/\\|?*]/g, '').trim();
  const cleanAmt = String(totalAmount || '').replace(/,/g, '').replace(/^RM\s*/i, '').trim();
  let monthAbbr = MONTH_NUM_TO_ABBR[new Date().getMonth() + 1] || 'DEC';
  let yearStr = String(new Date().getFullYear());
  const dmy = normalizeInvoiceDateTextToDmy(invoiceDate);
  const dMatch = dmy.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (dMatch) {
    const mIdx = parseInt(dMatch[2], 10);
    if (mIdx >= 1 && mIdx <= 12) monthAbbr = MONTH_NUM_TO_ABBR[mIdx];
    yearStr = dMatch[3];
  }
  const typeTag = String(docType || 'INV').toUpperCase() === 'CN' ? 'CN' : 'INV';
  const amtPart = cleanAmt ? ` RM${cleanAmt}` : '';
  return `SSJ ${cleanNo}${amtPart} - ${monthAbbr} ${typeTag} ${yearStr}.pdf`;
}
window.buildHqAccountsSsjFilename = buildHqAccountsSsjFilename;

/**
 * Detects whether a digital SSJ Pharma PDF (such as SSJ's combined email "Invoices_(Sales).pdf")
 * contains multiple invoices (or an unlabelled single SSJ invoice), groups pages per invoice,
 * and computes each invoice's exact HQ Accounts SOP filename.
 */
function planCombinedSsjPdfSplit(pageLinesArray) {
  if (!Array.isArray(pageLinesArray) || pageLinesArray.length === 0) return [];
  const fullText = pageLinesArray.map(pl => (Array.isArray(pl) ? pl.join('\n') : '')).join('\n');
  if (!/ssj\s*pharma/i.test(fullText)) return [];

  const groups = [];
  let current = null;

  pageLinesArray.forEach((lines, pageIdx) => {
    const txt = Array.isArray(lines) ? lines.join('\n') : '';
    const invNoM = txt.match(/(?:Invoice|Tax\s*Invoice|Credit\s*(?:Memo|Note))\s*(?:No\.?|#)\s*[:.]?\s*([A-Z0-9-]{4,16})/i);
    const pageM = txt.match(/\bPage\s+(\d+)\s*(?:\/|of)\s*(\d+)\b/i);
    const pageNumInDoc = pageM ? parseInt(pageM[1], 10) : 0;
    const isStart = Boolean(invNoM) || (pageNumInDoc === 1);

    if (isStart || !current) {
      const docType = /\bCredit\s*(?:Memo|Note)\b/i.test(txt) ? 'CN' : 'INV';
      current = {
        invoiceNo: invNoM ? invNoM[1].trim() : '',
        docType,
        invoiceDate: extractSsjDocumentDateFromText(txt),
        totalAmount: '',
        pageIndices: [],
        pageLines: []
      };
      groups.push(current);
    }

    current.pageIndices.push(pageIdx);
    current.pageLines.push(Array.isArray(lines) ? lines : []);

    if (!current.invoiceNo && invNoM) current.invoiceNo = invNoM[1].trim();
    if (!current.invoiceDate) current.invoiceDate = extractSsjDocumentDateFromText(txt);

    // Extract invoice grand total (e.g. "Total MYR Incl. VAT 15,540.50" or "Subtotal 516.60")
    const totM = txt.match(/Total\s+(?:MYR|RM)?\s*(?:Incl\.?\s*(?:VAT|SST|GST))?\s*[:.]?\s*(?:RM\s*)?([\d,]+\.\d{2})/i)
      || txt.match(/Grand\s+Total\s*[:.]?\s*(?:RM\s*)?([\d,]+\.\d{2})/i)
      || txt.match(/Subtotal\s*[:.]?\s*(?:RM\s*)?([\d,]+\.\d{2})/i);
    if (totM) {
      current.totalAmount = totM[1].replace(/,/g, '').trim();
    }
  });

  // Require at least one valid numbered SSJ invoice
  const validGroups = groups.filter(g => g.invoiceNo && /\d{4,}/.test(g.invoiceNo));
  if (validGroups.length === 0) return [];

  return validGroups.map(g => ({
    ...g,
    hqFileName: buildHqAccountsSsjFilename({
      invoiceNo: g.invoiceNo,
      totalAmount: g.totalAmount,
      invoiceDate: g.invoiceDate,
      docType: g.docType
    })
  }));
}
window.planCombinedSsjPdfSplit = planCombinedSsjPdfSplit;

/**
 * Extracts ordered visual text lines from a PDF buffer using PDF.js.
 */
async function extractOrderedLinesFromPdfBuffer(pdfjsLib, buf) {
  const pdfDoc = await pdfjsLib.getDocument({ data: new Uint8Array(buf.slice(0)) }).promise;
  let scannerMetaHit = '';
  if (typeof pdfDoc.getMetadata === 'function') {
    try {
      const meta = await pdfDoc.getMetadata();
      const info = meta?.info || {};
      const metaStr = `${info.Creator || ''} ${info.Producer || ''} ${info.Subject || ''}`.trim();
      const m = metaStr.match(SCANNER_PDF_META_REGEX);
      if (m) scannerMetaHit = metaStr;
    } catch (_) {}
  }

  const pageLinesArray = [];
  for (let p = 1; p <= pdfDoc.numPages; p++) {
    const page = await pdfDoc.getPage(p);
    const tc = await page.getTextContent();
    const rawItems = (tc && Array.isArray(tc.items)) ? tc.items : [];
    const rowBuckets = [];
    for (const frag of rawItems) {
      const rawStr = String(frag?.str || '');
      const txt = rawStr.trim();
      if (!txt) continue;
      const x = Array.isArray(frag.transform) ? Number(frag.transform[4]) || 0 : 0;
      const y = Array.isArray(frag.transform) ? Number(frag.transform[5]) || 0 : 0;
      const w = Number(frag?.width) || 0;
      let bucket = rowBuckets.find(b => Math.abs(b.y - y) <= 3.2);
      if (!bucket) {
        bucket = { y, parts: [] };
        rowBuckets.push(bucket);
      }
      bucket.parts.push({
        x,
        w,
        txt,
        startsWithSpace: /^\s/.test(rawStr),
        endsWithSpace: /\s$/.test(rawStr)
      });
    }
    rowBuckets.sort((a, b) => b.y - a.y);
    const lines = rowBuckets.map(b => {
      b.parts.sort((a, b2) => a.x - b2.x);
      let line = '';
      for (let i = 0; i < b.parts.length; i++) {
        const cur = b.parts[i];
        if (i === 0) {
          line = cur.txt;
        } else {
          const prev = b.parts[i - 1];
          const gap = prev.w > 0 ? (cur.x - (prev.x + prev.w)) : 99;
          const needSpace = prev.endsWithSpace || cur.startsWithSpace || prev.w <= 0 || gap > 1.2;
          line += (needSpace ? ' ' : '') + cur.txt;
        }
      }
      return line.replace(/\s+/g, ' ').trim();
    }).filter(Boolean);
    pageLinesArray.push(lines);
  }

  return { pageLinesArray, scannerMetaHit, numPages: pdfDoc.numPages };
}

/**
 * Automatically splits a combined SSJ Pharma PDF (e.g. "Invoices_(Sales).pdf" with 13 invoices)
 * into individual HQ-Accounts-labelled PDF File objects (e.g. "SSJ 453675 RM15540.50 - DEC INV 2026.pdf"),
 * or auto-renames an unlabelled single emailed SSJ PDF into HQ Accounts SOP format!
 */
async function splitCombinedSsjPdfIfNeeded(file, onStatus) {
  if (!file || resolveOcrMimeType(file) !== 'application/pdf') return { wasSplit: false, files: [file], renamedCount: 0 };
  if (file.size && file.size > MAX_OCR_INLINE_PDF_BYTES) return { wasSplit: false, files: [file], renamedCount: 0 };

  const pdfjsLib = await loadExpiryPdfJsLibrary();
  if (!pdfjsLib || typeof pdfjsLib.getDocument !== 'function') return { wasSplit: false, files: [file], renamedCount: 0 };

  try {
    const buf = await readRawFileAsArrayBuffer(file);
    if (!buf || buf.byteLength === 0) return { wasSplit: false, files: [file], renamedCount: 0 };

    const { pageLinesArray, scannerMetaHit } = await extractOrderedLinesFromPdfBuffer(pdfjsLib, buf);
    const plan = planCombinedSsjPdfSplit(pageLinesArray);
    if (!plan || plan.length === 0) {
      return { wasSplit: false, files: [file], renamedCount: 0 };
    }

    const wrapMemPdf = (bytes, hqName, pageLines) => {
      const copied = new Uint8Array(bytes);
      let outFile = null;
      if (typeof File === 'function') {
        try {
          outFile = new File([copied], hqName, { type: 'application/pdf', lastModified: Date.now() });
        } catch (_) {}
      }
      if (!outFile) {
        outFile = {
          name: hqName,
          type: 'application/pdf',
          size: copied.byteLength,
          lastModified: Date.now(),
          arrayBuffer: async () => copied.slice(0).buffer
        };
      }
      outFile._pmgInMemorySnapshot = true;
      outFile._pmgPreExtractedPageLines = pageLines;
      outFile._pmgScannerMetaHit = scannerMetaHit || '';
      return outFile;
    };

    // Case 1: Single SSJ invoice PDF with generic filename (e.g. "Invoices_(Sales).pdf") -> auto-label to HQ Accounts SOP format!
    if (plan.length === 1) {
      const g = plan[0];
      const alreadyHqNamed = /^\s*SSJ\s+\d{4,}\s+RM/i.test(file.name || '');
      const targetName = alreadyHqNamed ? file.name : g.hqFileName;
      const outFile = wrapMemPdf(buf.slice(0), targetName, g.pageLines);
      return {
        wasSplit: false,
        renamedCount: alreadyHqNamed ? 0 : 1,
        files: [outFile],
        plan
      };
    }

    // Case 2: Combined multi-invoice SSJ PDF (e.g. 13 invoices in 29 pages) -> split into individual HQ-labelled PDFs!
    if (typeof onStatus === 'function') {
      onStatus(`Detected ${plan.length} combined SSJ invoices in ${file.name} — splitting & labelling for HQ Accounts…`);
    }
    const pdfLib = await loadExpiryPdfLib();
    if (!pdfLib || !pdfLib.PDFDocument) {
      throw new Error(`Detected ${plan.length} combined SSJ invoices in ${file.name}, but PDF splitter library (pdf-lib) failed to load. Please check internet connection and retry.`);
    }

    const srcDoc = await pdfLib.PDFDocument.load(buf.slice(0));
    const splitFiles = [];
    for (let i = 0; i < plan.length; i++) {
      const g = plan[i];
      if (typeof onStatus === 'function') {
        onStatus(`Splitting invoice ${i + 1}/${plan.length}: ${g.hqFileName}…`);
      }
      const dstDoc = await pdfLib.PDFDocument.create();
      const copiedPages = await dstDoc.copyPages(srcDoc, g.pageIndices);
      copiedPages.forEach(pg => dstDoc.addPage(pg));
      const splitBytes = await dstDoc.save();
      splitFiles.push(wrapMemPdf(splitBytes, g.hqFileName, g.pageLines));
    }

    console.info(`[PMG Expiry] Auto-split ${file.name} into ${splitFiles.length} HQ-labelled SSJ PDFs:`, splitFiles.map(f => f.name));
    return {
      wasSplit: true,
      renamedCount: splitFiles.length,
      files: splitFiles,
      plan
    };
  } catch (err) {
    console.warn(`[PMG Expiry] Combined SSJ PDF split notice on ${file.name}:`, err?.message || err);
    return { wasSplit: false, files: [file], renamedCount: 0 };
  }
}
window.splitCombinedSsjPdfIfNeeded = splitCombinedSsjPdfIfNeeded;

/**
 * Deterministic parser for digital SSJ Pharma PDFs (page-ordered visual text lines -> flat meta/item/lot rows).
 * Feeds directly into pairInvoiceRowsToItems so page-break orphan lots, non-expiry items & 0-qty KIV rows
 * are handled with 100% accuracy and zero Gemini API token cost.
 */
function parseSsjDigitalPdfPagesToRows(pageLinesArray, fileName = '') {
  if (!Array.isArray(pageLinesArray) || pageLinesArray.length === 0) return [];

  const allText = pageLinesArray.map(pl => (Array.isArray(pl) ? pl.join('\n') : '')).join('\n');
  const isSsjDoc = /ssj\s*pharma/i.test(allText) || /\bssj\b/i.test(fileName);
  if (!isSsjDoc) return [];

  const parsedFn = typeof parseInvoiceOrCnFilename === 'function' ? parseInvoiceOrCnFilename(fileName) : {};
  let invoiceNo = parsedFn.docNumber || '';
  let invoiceDate = extractSsjDocumentDateFromText(allText);

  const invNoMatch = allText.match(/(?:Invoice|Tax\s*Invoice|Credit\s*(?:Memo|Note)|Doc(?:ument)?)\s*(?:No\.?|#)\s*[:.]?\s*([A-Z0-9-]{4,16})/i);
  if (invNoMatch && /\d{4,}/.test(invNoMatch[1])) invoiceNo = invNoMatch[1].trim();

  const rows = [];
  rows.push({
    type: 'meta',
    vendor: 'SSJ Pharma Sdn Bhd',
    invoiceNo: invoiceNo || '',
    invoiceDate: invoiceDate || ''
  });

  // Skip boilerplate header/footer lines on each page
  const isBoilerplateLine = (line) => {
    const t = line.trim();
    if (!t) return true;
    if (/^(?:SSJ\s*Pharma|\(\d{8,}\)|No\.\s*52|SRW,\s*MALAYSIA|Tel\s*:|TIN\s*No|SST\s*No|Bill[-\s]to|Deliver\s*To|Ship\s*To|PMG\s*PHARMACY|G\/F,\s*NO\.7|PENRISSEN\s*ROAD|Kuching,\s*93250|Sarawak|MALAYSIA|Page\s+\d+\s*(?:of|\/)\s*\d+|Sales\s*Rep|Prepared\s*By|Received\s*By|Authorised\s*Signature|Subtotal|Total\s*MYR|Total\s*Amount|Sub\s*Total|Grand\s*Total|Net\s*Total|Comments|Notes\s*:|1\.\s*All\s*cheques|2\.\s*Goods\s*sold|BANK\s*DETAILS|Ringgit|E\.\s*&\s*O\.E|Terms\s*:|Invoice$|Invoice\s*No|Tax\s*Invoice|Credit\s*Memo|Delivery\s*Order|Order\s*No|Document\s*Date|Due\s*Date|Shipment\s*Date|Xilnex\s*GRN|POS\s*PO\s*Number|Account\s*No|Customer\s*Code)/i.test(t)) return true;
    if (/^No\.?\s+Item\s+Description/i.test(t)) return true;
    if (/^(?:Unit\s*of(?:\s+Unit\s*Price)?|Measure|Quantity|MAL\/MDA|Unit\s*Price|Line\s*Amount|Excl\.?\s*VAT|Amount|Discount|SST)/i.test(t)) return true;
    if (/^[-_=]{4,}$/.test(t)) return true;
    return false;
  };

  // SSJ Item line: "<lineNo> <itemCode> <description> <qty> <uom> [MAL/MDA / price / amount ...]"
  const UOM_REGEX = /^(UNIT|UNITS|BOX\d*|BOXES|BOT\d*|BTL\d*|BOTTLES?|PACK\d*|PACKS|PKT\d*|PKTS|TUBE\d*|TUBES|TUB\d*|TIN\d*|TINS|CAN\d*|CANS|JAR\d*|JARS|TAB\d*|TABS?|CAP\d*|CAPS?|STRIP\d*|STRIPS|SACH(?:ET)?\d*|SACHETS|PAIR\d*|PAIRS|SET\d*|SETS|ROLL\d*|ROLLS|PCS|PC|PIECES?|EA|EACH|BAG\d*|BAGS|CTN\d*|CTNS|DOZ\d*|VIAL\d*|VIALS|AMP\d*|AMPS|SYR\d*|PEN\d*|PENS|BAR\d*|BARS|CARD\d*|CARDS|KIT\d*|KITS|SHEET\d*|SHEETS|PAD\d*|PADS|TRAY\d*|TRAYS|VALUE[A-Z0-9]*|PROMO[A-Z0-9]*|TWIN\d*|TRIO\d*|BUNDLE\d*|COMBO\d*|BXS?|BTLS?)$/i;
  const REG_CODE_REGEX = /^(?:MAL|NOT|GA|GB|GC|GD|MD|NC|PB|MDA|REG|IVDA|IVDB|IVDC|IVDD|GMD)[A-Z0-9-]{3,}$/i;
  const PRICE_TOKEN_REGEX = /^-?\d[\d,]*\.\d{2}$/;

  const tryParseSsjItemLine = (line, pageNum) => {
    const clean = line.replace(/\s+/g, ' ').trim();
    const head = clean.match(/^(\d{1,4})\s+([A-Z0-9]{4,10})\s+(.+)$/i);
    if (!head) return null;
    const lineNo = parseInt(head[1], 10);
    const itemCode = head[2].trim();
    if (!/\d{4,}/.test(itemCode)) return null; // SSJ item codes are numeric (e.g. 149480, 113559)

    const restTokens = head[3].trim().split(' ').filter(Boolean);
    if (restTokens.length < 3) return null;

    // Scan from the right to find "<qty> <UOM>" (optionally followed by MAL/MDA reg code, prices, discounts, totals)
    let qtyIdx = -1;
    let uomToken = '';
    for (let i = restTokens.length - 1; i >= 1; i--) {
      const tok = restTokens[i];
      const prev = restTokens[i - 1];
      if (!/^(?:\d+(?:\.\d+)?|-)$/.test(prev)) continue;

      const tail = restTokens.slice(i + 1);
      const tailEndsWithPricePair = tail.length >= 2
        && PRICE_TOKEN_REGEX.test(tail[tail.length - 1])
        && PRICE_TOKEN_REGEX.test(tail[tail.length - 2]);
      const isKnownUom = UOM_REGEX.test(tok);
      // Fallback: if line ends with "<UnitPrice> <LineAmount>" (standard SSJ ERP row), accept any clean alphanumeric UOM token!
      const isPriceAnchoredUom = tailEndsWithPricePair
        && /^[A-Z]{2,10}[A-Z0-9]{0,5}$/i.test(tok)
        && !PRICE_TOKEN_REGEX.test(tok)
        && !REG_CODE_REGEX.test(tok);

      if (!isKnownUom && !isPriceAnchoredUom) continue;

      const tailLooksRight = tail.every((t, idx) =>
        REG_CODE_REGEX.test(t) ||
        /^-?\d[\d,.]*%?$/.test(t) ||
        /^[-/]$/.test(t) ||
        /^(?:RM|MAL|NOT|MDA|N\/A|NA|FOC|EXEMPT|ZERO)$/i.test(t) ||
        (tailEndsWithPricePair && idx === 0 && /^[A-Z]{2,6}\d[A-Z0-9-]{4,}$/i.test(t))
      );
      if (tailLooksRight) {
        qtyIdx = i - 1;
        uomToken = tok.toUpperCase();
        break;
      }
    }

    if (qtyIdx < 1) return null;
    const desc = restTokens.slice(0, qtyIdx).join(' ').trim();
    if (!desc || desc.length < 2) return null;
    const rawQty = restTokens[qtyIdx];
    const qty = rawQty === '-' ? 0 : parseFloat(rawQty);
    if (!Number.isFinite(qty)) return null;

    return {
      type: 'item',
      page: pageNum,
      lineNo,
      itemCode,
      uom: uomToken || 'UNIT',
      itemDescription: desc,
      quantity: qty
    };
  };

  const tryParseLotLine = (line, pageNum) => {
    const clean = line.replace(/\s+/g, ' ').trim();
    // Pattern 1: "Lot No. : 20260620 Expiration Date :19-06-29" (or "Lot No.: ... Expiry Date: ...")
    const mLot = clean.match(/Lot\s*No\.?\s*:?\s*([A-Z0-9._\/ -]*?)\s*(?:Expiration|Expiry|Exp\.?)\s*Date\s*:?\s*([0-9]{1,2}[-\/.][0-9]{1,2}[-\/.][0-9]{2,4}|[0-9]{1,2}[-\/.][0-9]{2,4})/i);
    if (mLot) {
      return {
        type: 'lot',
        page: pageNum,
        batchNumber: (mLot[1] || '').trim(),
        expiryDate: normalizeInvoiceDateTextToDmy(mLot[2])
      };
    }
    // Pattern 2: "BAT/LOT: XXX EXP: 31/12/2027"
    const mBat = clean.match(/(?:BAT\/LOT|BATCH(?:\s*NO\.?)?|LOT(?:\s*NO\.?)?)\s*[:.]?\s*([A-Z0-9._\/-]+)\s+(?:EXP(?:IRY)?|EP)\s*[:.]?\s*([0-9]{1,2}[-\/.][0-9]{1,2}[-\/.][0-9]{2,4}|[0-9]{1,2}[-\/.][0-9]{2,4})/i);
    if (mBat) {
      return {
        type: 'lot',
        page: pageNum,
        batchNumber: (mBat[1] || '').trim(),
        expiryDate: normalizeInvoiceDateTextToDmy(mBat[2])
      };
    }
    return null;
  };

  let lastItemRow = null;
  let lastRowWasLot = false;

  pageLinesArray.forEach((lines, pageIdx) => {
    const pageNum = pageIdx + 1;
    if (!Array.isArray(lines)) return;
    let seenTableHeaderOnPage = false;

    for (const rawLine of lines) {
      const line = String(rawLine || '').replace(/\s+/g, ' ').trim();
      if (!line) continue;

      if (/^No\.?\s+Item\s+Description/i.test(line) || /^No\.?\s+Item\b/i.test(line)) {
        seenTableHeaderOnPage = true;
        continue;
      }

      // Always check LOT lines first (crucial for orphan Lot No. right at top of Page 2!)
      const lotRow = tryParseLotLine(line, pageNum);
      if (lotRow) {
        rows.push(lotRow);
        lastRowWasLot = true;
        continue;
      }

      if (isBoilerplateLine(line)) continue;

      const itemRow = tryParseSsjItemLine(line, pageNum);
      if (itemRow) {
        rows.push(itemRow);
        lastItemRow = itemRow;
        lastRowWasLot = false;
        seenTableHeaderOnPage = true;
        continue;
      }

      // Wrapped multi-line description continuation (right after an item line on the same page, before its Lot line)
      if (lastItemRow && !lastRowWasLot && lastItemRow.page === pageNum && seenTableHeaderOnPage) {
        // Ignore lone registration numbers, numbers, or totals
        if (!REG_CODE_REGEX.test(line) && !/^[\d,.\s%RM-]+$/i.test(line) && line.length <= 75) {
          lastItemRow.itemDescription = `${lastItemRow.itemDescription} ${line}`.replace(/\s+/g, ' ').trim();
        }
      }
    }
  });

  const itemCount = rows.filter(r => r.type === 'item').length;
  return itemCount > 0 ? rows : [];
}
window.parseSsjDigitalPdfPagesToRows = parseSsjDigitalPdfPagesToRows;

/**
 * Evaluates whether locally extracted PDF.js item descriptions come from a clean digital ERP
 * invoice or from a low-quality invisible OCR layer stamped onto a scanned PDF
 * (e.g. "jHNUTRmoNGUMMYBEARs-", "JHNUTRITIONPROGUTOR3GX30SAC 40", "JHNUTRITIONOXVGRAIN IKG").
 * Garbled OCR layers are automatically routed to Gemini Vision AI for crisp visual reading.
 */
function assessPdfJsTextQuality(pairedItems) {
  if (!Array.isArray(pairedItems) || pairedItems.length === 0) {
    return { isClean: false, reason: 'empty', garbledCount: 0, unspacedCount: 0, mixedCaseNoiseCount: 0, totalCount: 0 };
  }

  const SAFE_UNIT_OR_PROPER = /^(?:\d+(?:\.\d+)?(?:mg|mL|ml|mcg|kg|gm|g|cm|mm|IU|iu|s|'s|x\d+s?)|mL|mg|mcg|pH|dB|No\.?|Dr\.?|St\.?|Co\.?|Sdn\.?|Bhd\.?|iPhone|iPad|Mc[A-Z][a-z]+|[A-Z][a-z]+(?:'s)?)$/;
  let garbledCount = 0;
  let unspacedCount = 0;
  let mixedCaseNoiseCount = 0;

  for (const it of pairedItems) {
    const desc = String(it?.itemDescription || '').trim();
    if (!desc) continue;

    const tokens = desc.split(/[\s\/\-()+,]+/).filter(Boolean);
    // 1. Crushed/unspaced words: 20+ char continuous token OR 15+ char token mixing letters & digits (e.g. PROGUTOR3GX30SAC, SOLVE4GMX28.5SAC)
    const hasLongGluedToken = tokens.some(tok =>
      (tok.length >= 20 && /[A-Za-z]{10,}/.test(tok)) ||
      (tok.length >= 15 && /[A-Za-z]{6,}/.test(tok) && /\d/.test(tok))
    );

    // 2. Abnormally low word-space density on long descriptions (e.g. "JHNUTRITIONOXVGRAIN IKG" -> 23/2 = 11.5)
    const spaceCount = (desc.match(/\s+/g) || []).length;
    const hasLowSpaceDensity = desc.length >= 18 && (desc.length / (spaceCount + 1)) >= 11.4;

    // 3. Scanner OCR case-garble inside ALL-CAPS product names (e.g. "jHNUTRmoNGUMMYBEARs")
    const hasMixedCaseNoise = tokens.some(tok => {
      if (SAFE_UNIT_OR_PROPER.test(tok)) return false;
      if (/^\d+'?s$/i.test(tok)) return false;
      return /[a-z][A-Z]/.test(tok) || /[A-Z]{2,}[a-z]+[A-Z]/.test(tok) || /[A-Z]{3,}[a-z]{1,2}$/.test(tok);
    });

    if (hasLongGluedToken || hasLowSpaceDensity) unspacedCount++;
    if (hasMixedCaseNoise) mixedCaseNoiseCount++;
    if (hasLongGluedToken || hasLowSpaceDensity || hasMixedCaseNoise) garbledCount++;
  }

  const totalCount = pairedItems.length;
  const ratio = garbledCount / totalCount;
  const isGarbled = (totalCount <= 2 && garbledCount >= 1) || garbledCount >= 2 || ratio >= 0.2;
  return {
    isClean: !isGarbled,
    reason: isGarbled
      ? `garbled-ocr-text-layer (${garbledCount}/${totalCount} items: ${unspacedCount} unspaced, ${mixedCaseNoiseCount} case-noise)`
      : 'clean-digital',
    garbledCount,
    unspacedCount,
    mixedCaseNoiseCount,
    totalCount
  };
}
window.assessPdfJsTextQuality = assessPdfJsTextQuality;

/**
 * Checks numbered invoice lines (column "No.") for any skipped/missing rows BEFORE KIV or non-expiry filtering.
 * Detects internal gaps (e.g. 1,2,3,5 -> missing #4) and missing leading lines when an invoice starts at #2-#5.
 */
function checkInvoiceLineNumberGaps(pairedItems) {
  if (!Array.isArray(pairedItems) || pairedItems.length === 0) {
    return { hasGaps: false, missingLineNos: [], minLineNo: 0, maxLineNo: 0, uniqueCount: 0 };
  }
  const seen = new Set();
  for (const it of pairedItems) {
    const n = parseInt(it?.invoiceLineNo, 10);
    if (Number.isFinite(n) && n >= 1 && n <= 500) {
      seen.add(n);
    }
  }
  if (seen.size < 2) {
    const only = seen.size === 1 ? Array.from(seen)[0] : 0;
    return { hasGaps: false, missingLineNos: [], minLineNo: only, maxLineNo: only, uniqueCount: seen.size };
  }
  const sorted = Array.from(seen).sort((a, b) => a - b);
  const minLineNo = sorted[0];
  const maxLineNo = sorted[sorted.length - 1];
  const missingLineNos = [];
  // If invoice starts at #2..#5, flag missing top rows (#1..min-1); if an excerpt starts high (e.g. #35), check internal range
  const checkStart = (minLineNo > 1 && minLineNo <= 5) ? 1 : minLineNo;
  for (let n = checkStart; n <= maxLineNo; n++) {
    if (!seen.has(n)) missingLineNos.push(n);
  }
  return {
    hasGaps: missingLineNos.length > 0,
    missingLineNos,
    minLineNo,
    maxLineNo,
    uniqueCount: seen.size
  };
}
window.checkInvoiceLineNumberGaps = checkInvoiceLineNumberGaps;

const SCANNER_PDF_META_REGEX = /epson|scansmart|epson\s*scan|abbyy|finereader|scanner|camscanner|paper\s*capture|\bocr\b|tesseract|hp\s*scan|canon|brother|fujitsu|scansnap|xerox|ricoh|konica|kofax|omnipage|iris\s*ocr/i;

/**
 * Renders scanned/Epson PDF pages to crisp visual JPEGs via PDF.js canvas so corrupted
 * invisible scanner OCR text layers are 100% stripped before sending to Gemini Vision AI.
 */
async function renderPdfPagesToCleanImages(file, onStatus, maxPages = 12) {
  if (!file || typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
  const pdfjsLib = await loadExpiryPdfJsLibrary();
  if (!pdfjsLib || typeof pdfjsLib.getDocument !== 'function') return null;
  try {
    const buf = await readRawFileAsArrayBuffer(file);
    if (!buf || buf.byteLength === 0) return null;
    const pdfDoc = await pdfjsLib.getDocument({ data: new Uint8Array(buf.slice(0)) }).promise;
    const totalPages = pdfDoc.numPages || 0;
    if (totalPages === 0 || totalPages > maxPages) return null;

    const images = [];
    for (let p = 1; p <= totalPages; p++) {
      if (typeof onStatus === 'function') {
        onStatus(`Rendering clean page image ${p}/${totalPages} of ${file.name} (stripping scanner OCR noise)…`);
      }
      const page = await pdfDoc.getPage(p);
      if (!page || typeof page.getViewport !== 'function' || typeof page.render !== 'function') return null;
      const baseVp = page.getViewport({ scale: 1.0 });
      const maxDim = Math.max(baseVp.width || 1, baseVp.height || 1);
      const scale = Math.min(2.1, Math.max(1.5, 2100 / maxDim));
      const vp = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(vp.width);
      canvas.height = Math.round(vp.height);
      const ctx = canvas.getContext && canvas.getContext('2d');
      if (!ctx) return null;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport: vp }).promise;
      const dataUrl = canvas.toDataURL('image/jpeg', 0.90);
      canvas.width = 0;
      canvas.height = 0;
      const commaIdx = dataUrl.indexOf(',');
      const b64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : '';
      if (b64) images.push(b64);
    }
    return images.length === totalPages ? images : null;
  } catch (err) {
    console.warn(`[PMG Expiry] Clean PDF page rasterization fallback notice on ${file.name}:`, err?.message || err);
    return null;
  }
}

async function extractSsjInvoiceViaPdfJs(file, onStatus) {
  if (!file || resolveOcrMimeType(file) !== 'application/pdf') return null;

  try {
    let pageLinesArray = null;
    let scannerMetaHit = file._pmgScannerMetaHit || '';

    if (Array.isArray(file._pmgPreExtractedPageLines) && file._pmgPreExtractedPageLines.length > 0) {
      pageLinesArray = file._pmgPreExtractedPageLines;
    } else {
      const pdfjsLib = await loadExpiryPdfJsLibrary();
      if (!pdfjsLib || typeof pdfjsLib.getDocument !== 'function') return null;
      if (typeof onStatus === 'function') onStatus(`Reading digital PDF text layer from ${file.name}…`);
      const buf = await readRawFileAsArrayBuffer(file);
      if (!buf || buf.byteLength === 0) return null;
      const extracted = await extractOrderedLinesFromPdfBuffer(pdfjsLib, buf);
      pageLinesArray = extracted.pageLinesArray;
      scannerMetaHit = extracted.scannerMetaHit;
    }

    const rawRows = parseSsjDigitalPdfPagesToRows(pageLinesArray, file.name);
    if (!rawRows || rawRows.length === 0) return null;
    const paired = pairInvoiceRowsToItems(rawRows);
    if (paired.length === 0) return null;

    const baseQuality = assessPdfJsTextQuality(paired);
    const lineGaps = checkInvoiceLineNumberGaps(paired);
    const reasons = [];
    if (scannerMetaHit) reasons.push(`scanner-pdf-metadata (${scannerMetaHit.slice(0, 60)})`);
    if (!baseQuality.isClean) reasons.push(baseQuality.reason);
    if (lineGaps.hasGaps) reasons.push(`missing-line-numbers (#${lineGaps.missingLineNos.join(', #')})`);

    const combinedQuality = {
      ...baseQuality,
      isClean: reasons.length === 0,
      isScannerPdf: Boolean(scannerMetaHit) || !baseQuality.isClean || lineGaps.hasGaps,
      scannerMetaHit,
      lineGaps,
      reason: reasons.length > 0 ? reasons.join(' + ') : 'clean-digital'
    };
    Object.defineProperty(paired, 'textQuality', { value: combinedQuality, enumerable: false, configurable: true });
    return paired;
  } catch (err) {
    console.warn(`[PMG Expiry] Local PDF.js SSJ parse fallback notice on ${file.name}:`, err?.message || err);
    return null;
  }
}

// ─── RESILIENT GEMINI 3.x RESPONSE PARSER (THOUGHT PARTS + WRAPPED/TRUNCATED JSON) ─
function extractGeminiNonThoughtText(resData) {
  const parts = resData?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts) || parts.length === 0) return '';
  const nonThought = parts.filter(p => p && !p.thought && typeof p.text === 'string' && p.text.trim());
  const src = nonThought.length > 0 ? nonThought : parts;
  return src.map(p => (p && typeof p.text === 'string' ? p.text : '')).join('\n').trim();
}

function parseGeminiInvoiceJsonRows(rawText) {
  if (!rawText || typeof rawText !== 'string') return null;
  const clean = rawText
    .replace(/```(?:json)?/gi, '')
    .replace(/```/g, '')
    .trim();

  const unwrapArray = (obj) => {
    if (Array.isArray(obj)) return obj;
    if (obj && typeof obj === 'object') {
      const known = obj.rows || obj.items || obj.invoiceItems || obj.data || obj.lines || obj.products || obj.records;
      if (Array.isArray(known)) return known;
      const firstArr = Object.values(obj).find(v => Array.isArray(v) && v.length > 0);
      if (Array.isArray(firstArr)) return firstArr;
    }
    return null;
  };

  try {
    const direct = JSON.parse(clean);
    const arr = unwrapArray(direct);
    if (arr && arr.length > 0) return arr;
  } catch (_) {}

  // Fallback 1: extract outermost [...] array substring
  const firstBracket = clean.indexOf('[');
  const lastBracket = clean.lastIndexOf(']');
  if (firstBracket !== -1 && lastBracket > firstBracket) {
    try {
      const sliced = JSON.parse(clean.slice(firstBracket, lastBracket + 1));
      const arr = unwrapArray(sliced);
      if (arr && arr.length > 0) return arr;
    } catch (_) {}
  }

  // Fallback 2: truncated JSON array recovery — salvage every complete {...} object in order
  if (firstBracket !== -1) {
    const body = clean.slice(firstBracket);
    const recovered = [];
    let depth = 0;
    let inStr = false;
    let esc = false;
    let objStart = -1;
    for (let i = 0; i < body.length; i++) {
      const ch = body[i];
      if (inStr) {
        if (esc) { esc = false; continue; }
        if (ch === '\\') { esc = true; continue; }
        if (ch === '"') inStr = false;
        continue;
      }
      if (ch === '"') { inStr = true; continue; }
      if (ch === '{') {
        if (depth === 0) objStart = i;
        depth++;
      } else if (ch === '}') {
        depth--;
        if (depth === 0 && objStart !== -1) {
          try {
            recovered.push(JSON.parse(body.slice(objStart, i + 1)));
          } catch (_) {}
          objStart = -1;
        }
      }
    }
    if (recovered.length > 0) return recovered;
  }
  return null;
}
window.extractGeminiNonThoughtText = extractGeminiNonThoughtText;
window.parseGeminiInvoiceJsonRows = parseGeminiInvoiceJsonRows;

// ─── GEMINI OCR INVOICE EXTRACTION ──────────────────────────────────────────
/**
 * Processes a single invoice file via deterministic local PDF.js (for digital SSJ PDFs)
 * and/or Gemini Multimodal Vision API directly in the browser.
 * Returns array of validated stock items.
 */
async function extractInvoiceItemsFromPdf(file, branch, onStatus) {
  const apiKey = (typeof window.getGlobalGeminiKey === 'function' ? window.getGlobalGeminiKey() : '')
              || (localStorage.getItem('pmg_gemini_key') || '').trim()
              || PMG_GLOBAL_FALLBACK_KEY;

  let items = null;
  let invoiceMeta = null;
  let successfulModel = '';
  let lastError = null;
  let triedLocalSsjPdf = false;
  let degradedLocalSsjItems = null;
  let recoveredLineNos = [];
  const isPdfFile = resolveOcrMimeType(file) === 'application/pdf';

  // 1. Instant, zero-token deterministic PDF.js fast-path for CLEAN digital SSJ Pharma PDFs
  if (isPdfFile && /\bssj\b/i.test(file?.name || '')) {
    triedLocalSsjPdf = true;
    const localSsjItems = await extractSsjInvoiceViaPdfJs(file, onStatus);
    if (Array.isArray(localSsjItems) && localSsjItems.length > 0) {
      const q = localSsjItems.textQuality || assessPdfJsTextQuality(localSsjItems);
      if (q.isClean) {
        items = localSsjItems;
        invoiceMeta = localSsjItems.invoiceMeta || null;
        successfulModel = 'pdfjs-ssj-local';
        console.info(`[PMG Expiry] Extracted ${items.length} SSJ line(s) instantaneously via local PDF.js text parser (${file.name}).`);
      } else {
        degradedLocalSsjItems = localSsjItems;
        console.warn(`[PMG Expiry] Rejected local PDF.js text layer in ${file.name} (${q.reason}) — routing to Gemini Vision AI for complete visual extraction.`);
        if (typeof onStatus === 'function') {
          onStatus(`Detected scanner/incomplete PDF layer in ${file.name} — switching to Gemini Vision AI for 100% completeness…`);
        }
      }
    }
  }

  // 2. Gemini Multimodal Vision OCR (for scanned PDFs, Epson OCR layers, missing-line PDFs, non-SSJ suppliers, and images)
  if (!items || items.length === 0) {
    // If Gemini API key is missing on a digital PDF (e.g. an SSJ invoice renamed without "SSJ"), try clean local SSJ text parser before failing
    if (!apiKey && isPdfFile && !triedLocalSsjPdf) {
      triedLocalSsjPdf = true;
      const localSsjItems = await extractSsjInvoiceViaPdfJs(file, onStatus);
      if (Array.isArray(localSsjItems) && localSsjItems.length > 0) {
        const q = localSsjItems.textQuality || assessPdfJsTextQuality(localSsjItems);
        if (q.isClean) {
          items = localSsjItems;
          invoiceMeta = localSsjItems.invoiceMeta || null;
          successfulModel = 'pdfjs-ssj-local';
        } else {
          degradedLocalSsjItems = localSsjItems;
        }
      }
    }
  }

  if (!items || items.length === 0) {
    if (!apiKey) {
      throw new Error(degradedLocalSsjItems
        ? 'Scanned PDF has an unreliable/incomplete embedded OCR text layer — click the "API Key" button above to enter your Gemini API key for accurate AI visual reading.'
        : 'Gemini API key is not configured — click the "API Key" button above the upload box to enter your key.');
    }

    // For scanned/Epson PDFs with a bad invisible OCR layer, rasterize pages to clean JPEGs so the corrupted
    // embedded text layer is 100% stripped before Gemini Vision reads the invoice!
    let mediaParts = null;
    if (isPdfFile && degradedLocalSsjItems) {
      const cleanImages = await renderPdfPagesToCleanImages(file, onStatus, 12);
      if (Array.isArray(cleanImages) && cleanImages.length > 0) {
        mediaParts = cleanImages.map(b64 => ({
          inlineData: { mimeType: 'image/jpeg', data: b64 }
        }));
      }
    }
    if (!mediaParts) {
      const prepared = await prepareFileForGeminiOcr(file);
      mediaParts = [{
        inlineData: {
          mimeType: prepared.mimeType,
          data: prepared.base64Data
        }
      }];
    }

    if (typeof onStatus === 'function') {
      onStatus(`Analyzing ${file.name} layout & extracting ALL line items via Gemini AI…`);
    }

    const prompt = `
You are an expert pharmaceutical invoice TRANSCRIBER for Malaysian pharmacy chains (SSJ Pharma, Zuellig Pharma, DKSH, Apex, Hovid, CCM, etc.).
Read ALL pages of this invoice VISUALLY from the printed page image and output EVERY SINGLE numbered product row IN EXACT READING ORDER (page 1 top to bottom, then page 2 top to bottom, ...) as a flat JSON array.
CRITICAL COMPLETENESS RULE: Do NOT skip ANY numbered line item — verify every number in the "No." column from 1 through the final line number on the last page (including short 1-line items, bottom-of-page rows, non-expiry items, and 0-qty KIV rows).
You must NOT decide which lot belongs to which item and you must NOT invent, copy or shift any value. Only transcribe what is visually printed.

Three kinds of row objects:
0. META row (output ONCE as the very first element if visible in the invoice header):
   {"type":"meta","vendor":"SSJ Pharma Sdn Bhd","invoiceNo":"446496","invoiceDate":"06/11/2026"}
1. ITEM row (a numbered product line):
   {"type":"item","page":1,"lineNo":55,"itemCode":"139141","uom":"UNIT","itemDescription":"VICTORIA V5001-TR (3.00) 140MM/146MM TR90 FRAME READING GLASS - ANTI BLUE LIGHT","quantity":1}
   - Join a description that wraps over several lines into one string with proper spaces between every word.
   - CRITICAL SPACING & SPELLING: Always read visually from the rendered invoice and keep normal spaces between every word (e.g. "JH NUTRITION GUMMY BEARS - STRAWBERRY", "JH NUTRITION PROGUTOR 3G X 30 SAC", "JH NUTRITION OXVGRAIN 1KG"). NEVER merge words together without spaces, NEVER copy garbled scanner OCR characters (like "jHNUTRmoN" or "IKG" instead of "1KG"), and NEVER append stray price/column numbers to the description.
   - "uom" = printed Unit of Measure next to Quantity (e.g. "UNIT", "BOX", "BOX30", "BOX500", "BOT", "BOT60", "PACK", "TUBE"). Default "UNIT" if blank.
   - "quantity" = the quantity actually DELIVERED / SENT / INVOICED to us. On Zuellig invoices (ORDERED / BACKORDER / SENT columns) use the SENT column, NOT Ordered. If it is printed as 0 (or a dash / KIV), output 0. NEVER change 0 to 1.
2. LOT row (a sub-line like "Lot No. : XG0014 Expiration Date :29-12-27", or a BAT/LOT + EXP line):
   {"type":"lot","page":1,"batchNumber":"XG0014","expiryDate":"29/12/2027"}
   - Output a LOT row at the exact position where it is printed, even if it is the very first line at the top of a page (below the table header) - it is then simply the first row of that page.
   - If an item has NO lot line printed, output NO lot row for it. Never output a lot row that is not printed.
   - Empty "BAT/LOT:" / "EP:" lines with no value are not lot rows.
   - Ignore MAL/MDA registration numbers (e.g. GA6178025-2) - they are not lot numbers.
   - Dates: DD-MM-YY means day-month-year (30-11-27 -> "30/11/2027"). Month/Year only -> last day of that month. Always output DD/MM/YYYY with a 4-digit year.

Skip page headers, footers, column titles, totals, remarks and "Sales Rep" lines.
Return ONLY a valid JSON array of these row objects. No markdown, no explanations.
`;

    const modelsToTry = [
      EXPIRY_OCR_PRIMARY_MODEL,
      EXPIRY_OCR_SECONDARY_MODEL,
      EXPIRY_OCR_TERTIARY_MODEL,
      EXPIRY_OCR_FALLBACK_MODEL
    ];

    const callGeminiWithPrompt = async (model, promptText, useThinking = true) => {
      const buildPayload = (withThink) => JSON.stringify({
        contents: [{
          parts: [{ text: promptText }, ...mediaParts]
        }],
        generationConfig: withThink
          ? {
              responseMimeType: 'application/json',
              maxOutputTokens: 65536,
              thinkingConfig: { thinkingLevel: 'LOW' }
            }
          : {
              responseMimeType: 'application/json',
              maxOutputTokens: 65536
            }
      });

      const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const controller = new AbortController();
      let timeoutId = setTimeout(() => controller.abort(), 90000);
      try {
        let res = await fetch(geminiUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: buildPayload(useThinking),
          signal: controller.signal
        });
        let resData = await res.json().catch(() => ({}));

        // Retry cleanly without thinkingConfig if a model rejects thinkingConfig parameter
        if (useThinking && resData?.error && /thinking/i.test(String(resData.error.message || ''))) {
          res = await fetch(geminiUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: buildPayload(false),
            signal: controller.signal
          });
          resData = await res.json().catch(() => ({}));
        }

        if (resData.error || !resData.candidates || resData.candidates.length === 0) {
          throw new Error(resData.error?.message || `HTTP ${res.status || ''} — Model ${model} returned empty response.`);
        }
        return extractGeminiNonThoughtText(resData);
      } finally {
        clearTimeout(timeoutId);
      }
    };

    try {
      for (const model of modelsToTry) {
        try {
          if (typeof onStatus === 'function') onStatus(`Extracting ${file.name} with ${model}…`);
          const rawText = await callGeminiWithPrompt(model, prompt, true);
          const list = parseGeminiInvoiceJsonRows(rawText);
          if (Array.isArray(list) && list.length > 0) {
            const paired = pairInvoiceRowsToItems(list);
            if (paired.length > 0) {
              items = paired;
              invoiceMeta = paired.invoiceMeta || null;
              successfulModel = model;
              break;
            }
          }
          throw new Error(`Model ${model} returned JSON with 0 recognizable product lines.`);
        } catch (err) {
          console.warn(`[PMG Expiry] ${model} attempt failed on ${file.name}:`, err);
          lastError = err;
        }
      }

      // Automatic Missing-Line Completeness Recovery Pass:
      // If Gemini skipped any numbered invoice line (e.g. Line #7 or #19), run one fast targeted recovery call!
      if (items && items.length > 0 && successfulModel) {
        const gapCheck = checkInvoiceLineNumberGaps(items);
        if (gapCheck.hasGaps && gapCheck.missingLineNos.length > 0 && gapCheck.missingLineNos.length <= 25) {
          if (typeof onStatus === 'function') {
            onStatus(`Verifying ${gapCheck.missingLineNos.length} missing line(s) (#${gapCheck.missingLineNos.join(', #')}) in ${file.name}…`);
          }
          const recoveryPrompt = `
CRITICAL INVOICE COMPLETENESS RECOVERY:
In the first pass of this invoice, the following numbered product line(s) in the "No." column were MISSED:
Missing Line No.(s): ${gapCheck.missingLineNos.join(', ')}

Carefully inspect ALL pages (including page tops, page bottoms, faint print, and short lines) and transcribe ONLY those missing numbered ITEM row(s) AND any LOT / Expiration Date row(s) printed immediately below each of them.
Use the exact JSON array schema:
- ITEM: {"type":"item","page":1,"lineNo":7,"itemCode":"123456","uom":"BOX","itemDescription":"PRODUCT NAME WITH PROPER SPACES","quantity":2}
- LOT:  {"type":"lot","page":1,"batchNumber":"B1234","expiryDate":"31/12/2027"}
If a line number truly does not exist on the invoice, omit it. Return ONLY a valid JSON array.
`;
          try {
            const recRaw = await callGeminiWithPrompt(successfulModel, recoveryPrompt, true);
            const recList = parseGeminiInvoiceJsonRows(recRaw);
            if (Array.isArray(recList) && recList.length > 0) {
              const recPaired = pairInvoiceRowsToItems(recList);
              const existingLineNos = new Set(items.map(it => parseInt(it?.invoiceLineNo, 10)).filter(n => Number.isFinite(n)));
              const missingSet = new Set(gapCheck.missingLineNos);
              const newlyRecovered = recPaired.filter(it => {
                const n = parseInt(it?.invoiceLineNo, 10);
                return Number.isFinite(n) && missingSet.has(n) && !existingLineNos.has(n);
              });
              if (newlyRecovered.length > 0) {
                newlyRecovered.forEach(it => {
                  const n = parseInt(it.invoiceLineNo, 10);
                  existingLineNos.add(n);
                  recoveredLineNos.push(n);
                });
                items = [...items, ...newlyRecovered].sort((a, b) => {
                  const na = parseInt(a?.invoiceLineNo, 10);
                  const nb = parseInt(b?.invoiceLineNo, 10);
                  if (Number.isFinite(na) && Number.isFinite(nb)) return na - nb;
                  return 0;
                });
                console.info(`[PMG Expiry] Auto-recovered ${newlyRecovered.length} missed line(s) (#${recoveredLineNos.join(', #')}) on ${file.name}!`);
              }
            }
          } catch (recErr) {
            console.warn(`[PMG Expiry] Missing-line recovery notice on ${file.name}:`, recErr?.message || recErr);
          }
        }
      }
    } finally {
      mediaParts = null;
    }
  }

  if ((!items || items.length === 0) && isPdfFile && !triedLocalSsjPdf) {
    triedLocalSsjPdf = true;
    const fallbackSsjItems = await extractSsjInvoiceViaPdfJs(file, onStatus);
    if (Array.isArray(fallbackSsjItems) && fallbackSsjItems.length > 0) {
      items = fallbackSsjItems;
      invoiceMeta = fallbackSsjItems.invoiceMeta || null;
      successfulModel = 'pdfjs-ssj-local';
    }
  } else if ((!items || items.length === 0) && degradedLocalSsjItems) {
    // Emergency fallback only if Gemini Vision is completely unreachable (offline/quota)
    items = degradedLocalSsjItems;
    invoiceMeta = degradedLocalSsjItems.invoiceMeta || null;
    successfulModel = 'pdfjs-ssj-local-fallback';
    if (typeof showExpiryToast === 'function') {
      showExpiryToast(`⚠️ Gemini Vision unavailable for ${file.name}; used PDF text layer — please double-check item names.`, 7000);
    }
  }

  if (!items || items.length === 0) {
    throw lastError || new Error(`No stock items were identified in ${file.name}.`);
  }

  // Stage ALL qty > 0 billed items (BOTH expiry-bearing AND non-expiry items) for SSJ Stock Receiving Checker (/receiving/)
  const parsedFn = parseInvoiceOrCnFilename(file.name);
  const resolvedVendor = (invoiceMeta?.vendor || parsedFn.vendor || 'General').trim();
  const resolvedInvoiceNo = (invoiceMeta?.invoiceNo || parsedFn.docNumber || file.name.replace(/\.[^/.]+$/, '')).trim();
  const resolvedInvoiceDate = (invoiceMeta?.invoiceDate || '').trim();
  const isSsjInvoice = /\bssj\b/i.test(resolvedVendor) || /\bssj\b/i.test(file.name);

  // Record final line-number completeness audit BEFORE KIV / non-expiry filtering
  const finalGapAudit = checkInvoiceLineNumberGaps(items);
  if (!Array.isArray(window._pmgLastBatchCompletenessAudit)) {
    window._pmgLastBatchCompletenessAudit = [];
  }
  window._pmgLastBatchCompletenessAudit.push({
    fileName: file.name,
    invoiceNo: resolvedInvoiceNo,
    totalExtracted: items.length,
    minLineNo: finalGapAudit.minLineNo,
    maxLineNo: finalGapAudit.maxLineNo,
    missingLineNos: finalGapAudit.missingLineNos,
    recoveredLineNos: recoveredLineNos.slice(),
    ocrModel: successfulModel
  });

  // Drop rows that must never enter shelf-expiry stock:
  //  - quantity 0 (KIV / backorder / not delivered)
  //  - items with no lot/expiry printed on the invoice (e.g. spectacles, devices)
  const droppedZeroQty = [];
  const droppedNoExpiry = [];
  const kept = [];
  const receivingBilledItems = [];

  for (const it of items) {
    if (it.quantityKnown && it.quantityNum <= 0) {
      droppedZeroQty.push(it.itemDescription || it.itemCode);
      continue;
    }
    const parsedExpForStage = parseExpiryDate(it.expiryDate || '');
    const formattedExpForStage = parsedExpForStage ? formatExpiryDateDisplay(parsedExpForStage) : '';
    const billedQty = it.quantityKnown ? it.quantityNum : 1;

    receivingBilledItems.push({
      lineNo: it.invoiceLineNo || (receivingBilledItems.length + 1),
      itemCode: cleanNumericFloatString(it.itemCode),
      uom: String(it.uom || 'UNIT').trim().toUpperCase() || 'UNIT',
      itemDescription: it.itemDescription || it.itemName || 'Item',
      invoicedQty: billedQty,
      batchNumber: formattedExpForStage ? cleanNumericFloatString(it.batchNumber) : '',
      expiryDate: formattedExpForStage,
      hasExpiry: Boolean(formattedExpForStage),
      splitBatch: Boolean(it.splitBatch)
    });

    if (!parsedExpForStage) {
      droppedNoExpiry.push(it.itemDescription || it.itemCode);
      continue;
    }
    kept.push(it);
  }

  if (!window._pmgStagedReceivingByFile || typeof window._pmgStagedReceivingByFile !== 'object') {
    window._pmgStagedReceivingByFile = {};
  }
  if (receivingBilledItems.length > 0) {
    window._pmgStagedReceivingByFile[file.name] = {
      sourceFile: file.name,
      vendor: resolvedVendor,
      invoiceNo: resolvedInvoiceNo,
      invoiceDate: resolvedInvoiceDate,
      amount: parsedFn.amount || '',
      isSsj: isSsjInvoice,
      items: receivingBilledItems
    };
  }

  if (droppedZeroQty.length || droppedNoExpiry.length) {
    console.info(`[PMG Expiry] ${file.name}: removed ${droppedZeroQty.length} zero-qty (KIV) and ${droppedNoExpiry.length} no-expiry item(s) from Expiry list`, { droppedZeroQty, droppedNoExpiry });
    window._pmgLastInvoiceDropped = { file: file.name, droppedZeroQty, droppedNoExpiry };
    if (typeof showExpiryToast === 'function') {
      showExpiryToast(`ℹ️ ${file.name}: removed ${droppedZeroQty.length} zero-qty (KIV) & ${droppedNoExpiry.length} no-expiry item(s) from Expiry list.`);
    }
  }

  // Attach metadata and run heuristic validation
  return kept.map((it, idx) => {
    const rawExp = it.expiryDate || '';
    const parsedExp = parseExpiryDate(rawExp);
    const formattedExp = formatExpiryDateDisplay(parsedExp || rawExp);

    let isAutoCorrected = false;
    let isShortDated = false;
    let isAmbiguous = !!it.quantityMissing || !!it.splitBatch;

    if (parsedExp) {
      const horizon = calculateExpiryHorizon(parsedExp);
      if (horizon.monthsLeft < 6) isShortDated = true;
      const parts = String(rawExp).replace(/[-.]/g, '/').split('/');
      if (parts.length === 3 && parseInt(parts[2], 10) < 100 && parseInt(parts[0], 10) >= 26) {
        isAutoCorrected = true;
      }
    } else {
      isAmbiguous = true;
    }

    const generatedId = `pending_${Date.now()}_${Math.random().toString(36).substr(2, 5)}_${idx}`;
    return {
      rowId: generatedId,
      tempId: generatedId,
      branch: branch || 'Kota Sentosa',
      batchNumber: cleanNumericFloatString(it.batchNumber),
      itemCode: cleanNumericFloatString(it.itemCode),
      uom: String(it.uom || 'UNIT').trim().toUpperCase() || 'UNIT',
      invoiceNo: resolvedInvoiceNo,
      invoiceLineNo: it.invoiceLineNo,
      itemDescription: it.itemDescription || it.itemName || 'Item',
      expiryDate: formattedExp,
      quantity: it.quantityKnown ? it.quantityNum : 1,
      sourceFile: file.name,
      status: 'Active',
      selected: true,
      autoCorrected: isAutoCorrected,
      isShortDated: isShortDated,
      isAmbiguous: isAmbiguous,
      ocrModel: successfulModel
    };
  });
}

/**
 * Master Batch Handler for both Invoices and Credit Notes.
 * 1. Automatically saves documents into company OneDrive following Accounts SOP:
 *    [Branch] -> [Year] -> [Month] -> [Invoices | Credit Note] -> [Vendor] -> [Filename]
 * 2. If Credit Note (CN): Completely OMITS Gemini OCR extraction to save tokens and time.
 * 3. If Invoice (INV): Saves to OneDrive AND extracts batch/expiry items via Gemini AI.
 * 4. Updates Accounts Department Submission panel in real time.
 * Memory-hardened: pauses background OneDrive/Daily Auto-Backup polling during batch upload & OCR,
 * releases File references after each item, and yields between files for Chrome GC.
 */
async function handleBatchInvoiceAndCnUpload(files, branch) {
  if (!files || files.length === 0) return;
  if (window._pmgExpiryOcrInProgress) {
    if (typeof showExpiryToast === 'function') {
      showExpiryToast('⏳ Invoice extraction is already running — please wait for the current batch to finish.', 5000);
    }
    return;
  }

  const statusEl = document.getElementById('expiryOcrStatus');
  const spinnerEl = document.getElementById('expiryOcrSpinner');
  if (spinnerEl) spinnerEl.classList.remove('hidden');

  window._pmgExpiryOcrInProgress = true;
  if (typeof window.pausePmgSyncPolling === 'function') {
    window.pausePmgSyncPolling(60000);
  }

  try {
    const rawFiles = Array.from(files).filter(Boolean);
    const totalFiles = rawFiles.length;
    if (totalFiles === 0) return;

    // 0. Snapshot every uploaded File into an immutable RAM-backed copy BEFORE OneDrive writes anything to disk.
    //    If the user dragged PDFs directly out of the OneDrive Invoices folder, writing back to the same path
    //    updates NTFS lastModified and causes Chrome to invalidate disk-backed File handles (NotReadableError / ProgressEvent).
    const fileList = [];
    const preReadErrors = [];
    for (let k = 0; k < totalFiles; k++) {
      const rawFile = rawFiles[k];
      rawFiles[k] = null;
      if (statusEl) {
        statusEl.textContent = `[${k + 1}/${totalFiles}] Reading ${rawFile.name} into memory…`;
        statusEl.className = 'text-xs text-gray-600 font-semibold';
      }
      try {
        const memFile = await snapshotFileInMemory(rawFile);
        const splitRes = await splitCombinedSsjPdfIfNeeded(memFile, (msg) => {
          if (statusEl) {
            statusEl.textContent = msg;
            statusEl.className = 'text-xs text-indigo-700 font-semibold';
          }
        });
        if (splitRes && Array.isArray(splitRes.files) && splitRes.files.length > 0) {
          fileList.push(...splitRes.files);
          if (splitRes.wasSplit && typeof showExpiryToast === 'function') {
            showExpiryToast(`✂️ Auto-split ${rawFile.name} into ${splitRes.files.length} HQ-labelled SSJ invoices!`, 6000);
          }
        } else {
          fileList.push(memFile);
        }
      } catch (readErr) {
        const reason = (readErr && readErr.message) ? String(readErr.message) : String(readErr || 'Unreadable file');
        console.error(`[PMG Expiry] Could not read ${rawFile.name} from disk:`, readErr);
        preReadErrors.push({
          file: rawFile.name,
          error: `Could not read file from disk (${reason}). If this file is inside OneDrive cloud-only mode, double-click it to download locally or copy it to Desktop before uploading.`
        });
      }
    }

    let cnCount = 0;
    let invCount = 0;
    let oneDriveSavedCount = 0;
    const invoicesToExtract = [];

    const targetBranch = branch || document.getElementById('expiryBranchFilter')?.value || 'Kota Sentosa';

    for (let i = 0; i < fileList.length; i++) {
      const file = fileList[i];
      if (!file) continue;
      const parsed = parseInvoiceOrCnFilename(file.name);

      if (statusEl) {
        statusEl.textContent = `[${i + 1}/${fileList.length}] Saving to OneDrive: ${file.name}…`;
        statusEl.className = 'text-xs text-gray-600 font-semibold';
      }

      // Auto-save original full-resolution file to OneDrive if OneDrive sync engine is active
      if (window.pmgOneDriveSync && typeof window.pmgOneDriveSync.saveInvoiceOrCnToOneDrive === 'function') {
        try {
          const res = await window.pmgOneDriveSync.saveInvoiceOrCnToOneDrive(file, targetBranch, parsed);
          if (res && res.success) {
            oneDriveSavedCount++;
          }
        } catch (err) {
          console.warn(`[PMG Expiry] OneDrive save error on ${file.name}:`, err);
        }
      }

      if (parsed.isCreditNote) {
        cnCount++;
        console.log(`[PMG Expiry] Credit Note detected: ${file.name} -> Filed to OneDrive Credit Note/${parsed.vendor}/. Expiry OCR omitted.`);
      } else {
        invCount++;
        invoicesToExtract.push({ file, parsed });
      }
      fileList[i] = null; // Release reference promptly
    }

    // Refresh Accounts Submission Bar
    updateAccountsShareUi(targetBranch);

    // If there are invoices that require OCR extraction (or pre-read errors to report)
    if (invoicesToExtract.length > 0 || preReadErrors.length > 0) {
      pendingOcrItems = [];
      window._pmgStagedReceivingByFile = {};
      window._pmgLastBatchOcrErrors = [];
      window._pmgLastBatchCompletenessAudit = [];
      const sourceNames = [];
      const skippedOversized = [];
      const ocrErrors = preReadErrors.slice();

      for (let j = 0; j < invoicesToExtract.length; j++) {
        const entry = invoicesToExtract[j];
        const file = entry?.file;
        invoicesToExtract[j] = null; // Release slot reference immediately
        if (!file) continue;

        // Extend background sync pause while each invoice runs through OCR
        if (typeof window.pausePmgSyncPolling === 'function') {
          window.pausePmgSyncPolling(60000);
        }

        try {
          const extractedItems = await extractInvoiceItemsFromPdf(
            file,
            targetBranch,
            (msg) => { if (statusEl) statusEl.textContent = `[Invoice ${j + 1}/${invoicesToExtract.length}] ${msg}`; }
          );
          if (Array.isArray(extractedItems) && extractedItems.length > 0) {
            pendingOcrItems.push(...extractedItems);
            sourceNames.push(file.name);
          }
        } catch (ocrErr) {
          const errMsg = (ocrErr && ocrErr.message)
            ? String(ocrErr.message)
            : (ocrErr && ocrErr.type === 'error'
              ? `Browser file read interrupted while reading "${file.name}"`
              : String(ocrErr || 'Unknown OCR error'));
          console.error(`[PMG Expiry] OCR extraction error on ${file.name}:`, ocrErr);
          if (/exceeds 20MB/i.test(errMsg)) {
            skippedOversized.push(file.name);
          } else {
            ocrErrors.push({ file: file.name, error: errMsg });
          }
        }

        // Yield to browser event loop between files so V8/Blink GC can reclaim PDF/base64 buffers
        await new Promise(resolve => setTimeout(resolve, 0));
      }

      window._pmgLastBatchOcrErrors = ocrErrors.slice();
      if (spinnerEl) spinnerEl.classList.add('hidden');

      if (pendingOcrItems.length > 0) {
        // Consolidate repeated items across uploaded invoices with same product, batch, and canonical expiry
        pendingOcrItems = consolidatePendingOcrItems(pendingOcrItems);
        const partialFailMsg = ocrErrors.length > 0
          ? ` · ⚠️ ${ocrErrors.length} failed (${ocrErrors[0].file}: ${ocrErrors[0].error})`
          : '';
        const msg = `✓ Extracted & consolidated ${pendingOcrItems.length} items from ${sourceNames.length} invoice(s).` +
          (cnCount > 0 ? ` (${cnCount} CN(s) saved to OneDrive with OCR omitted per SOP)` : '') +
          (skippedOversized.length > 0 ? ` · Skipped ${skippedOversized.length} >20MB PDF(s) (archived to OneDrive)` : '') +
          partialFailMsg;
        if (statusEl) {
          statusEl.textContent = msg;
          statusEl.className = ocrErrors.length > 0
            ? 'text-xs text-amber-700 font-semibold'
            : 'text-xs text-emerald-700 font-semibold';
        }
        showExpiryToast(ocrErrors.length > 0
          ? `⚠️ ${pendingOcrItems.length} items ready, but ${ocrErrors.length} invoice(s) failed: ${ocrErrors[0].error}`
          : `✅ ${pendingOcrItems.length} line items ready for review!`, ocrErrors.length > 0 ? 8000 : 4000);
        openOcrReviewModal(sourceNames.length === 1 ? sourceNames[0] : `${sourceNames.length} Invoices (${pendingOcrItems.length} Items)`);
      } else {
        // Check if an SSJ invoice consisted solely of non-expiry items (e.g. spectacles/accessories) — auto-publish to /receiving/!
        const stagedAll = Object.values(window._pmgStagedReceivingByFile || {});
        const ssjNonExpInvoices = stagedAll.filter(inv => inv && inv.isSsj && Array.isArray(inv.items) && inv.items.length > 0);
        if (ssjNonExpInvoices.length > 0 && window.pmgSsjReceiving && typeof window.pmgSsjReceiving.ingestFromExpiryUpload === 'function') {
          const ingestRes = await ingestInvoicesIntoSsjReceivingWithLifecycle(ssjNonExpInvoices, { branch: targetBranch });
          window._pmgStagedReceivingByFile = {};
          const dupMsg = ingestRes.alreadyReceived && ingestRes.alreadyReceived.length > 0
            ? ` (Skipped ${ingestRes.alreadyReceived.length} already-closed invoice: #${ingestRes.alreadyReceived.map(d => d.invoiceNo).join(', #')})`
            : '';
          const partialFailMsg = ocrErrors.length > 0
            ? ` · ⚠️ ${ocrErrors.length} other invoice(s) failed: ${ocrErrors[0].error}`
            : '';
          if (statusEl) {
            statusEl.textContent = ingestRes.ingestedLines > 0
              ? `✓ Filed to OneDrive & published ${ingestRes.ingestedLines} non-expiry SSJ SKU(s) to /receiving/ phone checker!${dupMsg}${partialFailMsg}`
              : `✓ Filed to OneDrive.${dupMsg}${partialFailMsg}`;
            statusEl.className = ocrErrors.length > 0
              ? 'text-xs text-amber-700 font-semibold'
              : 'text-xs text-emerald-700 font-semibold';
          }
          showExpiryToast(ingestRes.ingestedLines > 0
            ? `📦 Published ${ingestRes.ingestedLines} non-expiry SSJ SKU(s) to /receiving/!${dupMsg}${partialFailMsg}`
            : `⚠️ Invoice(s) already completed in a past closed shipment.${dupMsg}${partialFailMsg}`, ocrErrors.length > 0 ? 8000 : 5000);
        } else if (ocrErrors.length > 0) {
          const firstErr = ocrErrors[0];
          const filedPrefix = invCount > 0 ? `Filed ${invCount} invoice(s) to OneDrive, but ` : '';
          const errText = `⚠️ ${filedPrefix}extraction failed on ${ocrErrors.length} file(s) (${firstErr.file}: ${firstErr.error})`;
          if (statusEl) {
            statusEl.textContent = errText;
            statusEl.className = 'text-xs text-rose-700 font-semibold';
          }
          if (typeof showExpiryToast === 'function') {
            showExpiryToast(`⚠️ Extraction failed: ${firstErr.error}`, 8000);
          }
        } else if (statusEl) {
          statusEl.textContent = skippedOversized.length > 0
            ? `Archived to OneDrive. ${skippedOversized.length} PDF(s) exceeded 20MB OCR limit — please compress/split for AI extraction.`
            : `Upload complete. ${cnCount} CN(s) & ${invCount} Invoice(s) filed to OneDrive. No inventory items extracted.`;
          statusEl.className = 'text-xs text-gray-600 font-semibold';
        }
      }
    } else {
      // Only Credit Notes were uploaded
      if (spinnerEl) spinnerEl.classList.add('hidden');
      if (statusEl) {
        statusEl.textContent = `✓ ${cnCount} Credit Note(s) filed to OneDrive Credit Note folder! Expiry OCR check omitted per SOP.`;
        statusEl.className = 'text-xs text-emerald-700 font-semibold';
      }
      showExpiryToast(`✅ ${cnCount} Credit Note(s) saved to OneDrive Credit Note folder (OCR omitted per SOP).`);
    }
  } finally {
    window._pmgExpiryOcrInProgress = false;
    if (spinnerEl) spinnerEl.classList.add('hidden');
  }
}

/**
 * Backwards compatibility wrapper for single-file calls.
 */
async function handleInvoicePdfExtraction(file, branch) {
  return handleBatchInvoiceAndCnUpload([file], branch);
}

async function readFileAsBase64(file) {
  if (!file) throw new Error('Invalid file');
  // Prefer direct ArrayBuffer -> Base64 conversion (avoids FileReader ProgressEvent quirks)
  if (typeof file.arrayBuffer === 'function') {
    const ab = await readRawFileAsArrayBuffer(file);
    return arrayBufferToBase64(ab);
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      reader.onload = null;
      reader.onerror = null;
      const commaIdx = dataUrl.indexOf(',');
      resolve(commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl);
    };
    reader.onerror = () => {
      const domErr = reader.error;
      reader.onload = null;
      reader.onerror = null;
      const reason = domErr
        ? `${domErr.name || 'FileReadError'}${domErr.message ? ': ' + domErr.message : ''}`
        : `Failed to read "${file.name || 'file'}" as Base64`;
      reject(new Error(reason));
    };
    reader.readAsDataURL(file);
  });
}
window.readFileAsBase64 = readFileAsBase64;

// ─── REVIEW & COMMIT OCR ITEMS ───────────────────────────────────────────────
function openOcrReviewModal(fileName) {
  const modal = document.getElementById('expiryOcrModal');
  if (!modal) return;

  const titleEl = document.getElementById('expiryOcrFileName');
  if (titleEl) titleEl.textContent = fileName;

  const stagedList = Object.values(window._pmgStagedReceivingByFile || {});
  const hasSsj = stagedList.some(inv => inv && inv.isSsj);
  const totalReceivingSkus = stagedList.reduce((acc, inv) => acc + ((inv && inv.items) ? inv.items.length : 0), 0);
  const pubCheckbox = document.getElementById('expiryOcrPublishToReceiving');
  const pubBadge = document.getElementById('expiryOcrReceivingSummaryBadge');
  if (pubCheckbox) {
    pubCheckbox.checked = hasSsj;
    pubCheckbox._initializedByOcrModal = true;
  }
  if (pubBadge) {
    if (stagedList.length > 0) {
      const nonExpCount = Math.max(0, totalReceivingSkus - pendingOcrItems.length);
      pubBadge.textContent = `${stagedList.length} Inv · ${totalReceivingSkus} Total SKUs${nonExpCount > 0 ? ` (incl. ${nonExpCount} non-expiry)` : ''}`;
      pubBadge.classList.remove('hidden');
    } else {
      pubBadge.classList.add('hidden');
    }
  }

  const bannerContainer = document.getElementById('expiryOcrBannerContainer');
  if (bannerContainer) {
    const audits = Array.isArray(window._pmgLastBatchCompletenessAudit) ? window._pmgLastBatchCompletenessAudit : [];
    const withGaps = audits.filter(a => Array.isArray(a.missingLineNos) && a.missingLineNos.length > 0);
    const totalRecovered = audits.reduce((s, a) => s + ((a.recoveredLineNos && a.recoveredLineNos.length) || 0), 0);
    const totalLines = audits.reduce((s, a) => s + (a.totalExtracted || 0), 0);
    if (withGaps.length > 0) {
      const gapLinesHtml = withGaps.map(a =>
        `<li><b>Invoice #${escapeHtml(a.invoiceNo || a.fileName)}</b>: Missing Line #(s) <span class="font-mono font-extrabold text-rose-800">${a.missingLineNos.map(n => '#' + n).join(', ')}</span> (extracted ${a.totalExtracted} lines up to #${a.maxLineNo})</li>`
      ).join('');
      bannerContainer.innerHTML = `
        <div class="mb-3 p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-xs space-y-1">
          <div class="font-extrabold flex items-center gap-1.5">
            <i class="fa-solid fa-triangle-exclamation text-amber-600"></i>
            Completeness Check Warning — Some Invoice Line Numbers Were Not Detected on Scan:
          </div>
          <ul class="list-disc pl-5 space-y-0.5 text-[11px]">${gapLinesHtml}</ul>
          <div class="text-[11px] text-amber-800">Please verify these line numbers on the paper invoice (they may be cut off, faint, or skipped by the scanner) before committing to Stock Receiving.</div>
        </div>
      `;
    } else if (audits.length > 0 && totalLines > 0) {
      bannerContainer.innerHTML = `
        <div class="mb-3 px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold flex items-center justify-between gap-2 flex-wrap">
          <span><i class="fa-solid fa-circle-check text-emerald-600 mr-1.5"></i>Completeness Verified: All <b>${totalLines}</b> numbered invoice line(s) extracted across ${audits.length} invoice(s) (0 line-number gaps).${totalRecovered > 0 ? ` <span class="text-indigo-700">(Auto-recovered ${totalRecovered} missed line${totalRecovered > 1 ? 's' : ''}!)</span>` : ''}</span>
        </div>
      `;
    } else {
      bannerContainer.innerHTML = '';
    }
  }

  renderOcrReviewRows();
  modal.classList.remove('hidden');
}

function closeOcrReviewModal() {
  const modal = document.getElementById('expiryOcrModal');
  if (modal) modal.classList.add('hidden');
  pendingOcrItems = [];
  window._pmgStagedReceivingByFile = {};
}

// ─── PAGE-BREAK BATCH REALIGNMENT ENGINE (SSJ / MALAYSIAN INVOICES) ───────────
/**
 * Deterministically pairs transcribed LOT rows to their preceding ITEM row across page boundaries.
 * Also captures optional header META row and item UOM for SSJ Stock Receiving Checker.
 */
function pairInvoiceRowsToItems(rawRows) {
  if (!Array.isArray(rawRows)) return [];
  const parseQty = (v) => {
    if (v === null || v === undefined || String(v).trim() === '') return { known: false, num: 1 };
    const n = parseFloat(String(v).replace(/,/g, ''));
    return Number.isFinite(n) ? { known: true, num: n } : { known: false, num: 1 };
  };
  const isBlank = (v) => !v || /^(n\/?a|-+)$/i.test(String(v).trim());
  const out = [];
  let invoiceMeta = null;
  let current = null;       // last ITEM row in reading order (crosses page boundaries)
  let currentHasLot = false;

  for (const r of rawRows) {
    if (!r || typeof r !== 'object') continue;
    const rawType = String(r.type || r.rowType || r.kind || '').trim().toLowerCase();
    const isMeta = rawType === 'meta' || rawType === 'header' || rawType === 'invoice_meta';
    const isLot = rawType === 'lot' || rawType === 'batch' || rawType === 'expiry' || rawType === 'lot_row';
    const isTypedItem = rawType === 'item' || rawType === 'product' || rawType === 'line' || rawType === 'sku' || rawType === 'item_row';

    if (isMeta) {
      const vVendor = r.vendor || r.supplier || r.supplierName || '';
      const vInvNo = r.invoiceNo || r.invoiceNumber || r.docNumber || '';
      const vInvDate = r.invoiceDate || r.date || '';
      invoiceMeta = {
        vendor: vVendor ? String(vVendor).trim() : '',
        invoiceNo: vInvNo ? String(vInvNo).trim() : '',
        invoiceDate: vInvDate ? String(vInvDate).trim() : ''
      };
      continue;
    }

    const rBatch = r.batchNumber ?? r.lotNo ?? r.lot ?? r.batch ?? '';
    const rExpiry = r.expiryDate ?? r.expDate ?? r.expirationDate ?? r.expiry ?? '';

    if (isLot) {
      if (!current) continue; // lot before any item: nothing to attach to
      if (isBlank(rBatch) && isBlank(rExpiry)) continue;
      if (!currentHasLot) {
        current.batchNumber = isBlank(rBatch) ? '' : rBatch;
        current.expiryDate = rExpiry || '';
        currentHasLot = true;
      } else {
        // 2nd lot for the same item -> extra batch row (never shifts other items)
        const extra = { ...current, batchNumber: isBlank(rBatch) ? '' : rBatch, expiryDate: rExpiry || '', splitBatch: true };
        out.push(extra);
      }
      continue;
    }

    const rDesc = r.itemDescription || r.description || r.itemName || r.productDescription || r.productName || r.name || '';
    const rCode = r.itemCode ?? r.code ?? r.sku ?? '';
    const isItem = isTypedItem || (!rawType && (rDesc || rCode));
    if (!isItem) continue;

    const rQty = r.quantity ?? r.qty ?? r.billedQty ?? r.invoicedQty ?? r.sentQty;
    const q = parseQty(rQty);
    const rUom = r.uom || r.unit || r.unitOfMeasure || 'UNIT';
    current = {
      invoiceLineNo: r.lineNo || r.invoiceLineNo || r.no,
      pageNo: r.page || r.pageNo,
      itemCode: rCode,
      uom: rUom ? String(rUom).trim().toUpperCase() : 'UNIT',
      itemDescription: rDesc,
      // legacy (pre-paired) rows keep their own batch/expiry; typed rows start blank and only a LOT row can fill them
      batchNumber: isTypedItem ? '' : (isBlank(rBatch) ? '' : rBatch),
      expiryDate: isTypedItem ? '' : (rExpiry || ''),
      quantityKnown: q.known,
      quantityNum: q.num,
      quantityMissing: !q.known
    };
    currentHasLot = !!(current.batchNumber || current.expiryDate);
    out.push(current);
  }
  if (invoiceMeta) {
    Object.defineProperty(out, 'invoiceMeta', { value: invoiceMeta, enumerable: false, configurable: true });
  }
  return out;
}
window.pairInvoiceRowsToItems = pairInvoiceRowsToItems;

/**
 * Shifts batch number and expiry date UP by 1 row starting from targetIndex into targetIndex - 1.
 */
function shiftBatchesUpFromIndex(targetIndex) {
  if (targetIndex <= 0 || targetIndex >= pendingOcrItems.length) return;
  const destIndex = targetIndex - 1;
  for (let i = destIndex; i < pendingOcrItems.length - 1; i++) {
    pendingOcrItems[i].batchNumber = pendingOcrItems[i + 1].batchNumber;
    pendingOcrItems[i].expiryDate = pendingOcrItems[i + 1].expiryDate;
    pendingOcrItems[i].autoCorrected = pendingOcrItems[i + 1].autoCorrected;
    pendingOcrItems[i].isShortDated = pendingOcrItems[i + 1].isShortDated;
    pendingOcrItems[i].isAmbiguous = pendingOcrItems[i + 1].isAmbiguous;
  }
  const last = pendingOcrItems[pendingOcrItems.length - 1];
  last.batchNumber = 'N/A';
  last.expiryDate = '';
  renderOcrReviewRows();
  showExpiryToast(`Shifted batches UP into row ${destIndex + 1} (${pendingOcrItems[destIndex].itemDescription}).`);
}

/**
 * Shifts batch number and expiry date DOWN by 1 row starting from targetIndex.
 */
function shiftBatchesDownFromIndex(targetIndex) {
  if (targetIndex < 0 || targetIndex >= pendingOcrItems.length - 1) return;
  for (let i = pendingOcrItems.length - 1; i > targetIndex; i--) {
    pendingOcrItems[i].batchNumber = pendingOcrItems[i - 1].batchNumber;
    pendingOcrItems[i].expiryDate = pendingOcrItems[i - 1].expiryDate;
    pendingOcrItems[i].autoCorrected = pendingOcrItems[i - 1].autoCorrected;
    pendingOcrItems[i].isShortDated = pendingOcrItems[i - 1].isShortDated;
    pendingOcrItems[i].isAmbiguous = pendingOcrItems[i - 1].isAmbiguous;
  }
  pendingOcrItems[targetIndex].batchNumber = 'N/A';
  pendingOcrItems[targetIndex].expiryDate = '';
  renderOcrReviewRows();
  showExpiryToast(`Shifted batches DOWN from row ${targetIndex + 1} (${pendingOcrItems[targetIndex].itemDescription}).`);
}

/**
 * One-click automatic repair for page-split shifted batches in the review table.
 */
function autoRepairPageBreakShifts() {
  if (!pendingOcrItems || pendingOcrItems.length <= 1) {
    showExpiryToast('No items to align.');
    return;
  }
  const naIdx = pendingOcrItems.findIndex((it, idx) => {
    const isBlank = !it.batchNumber || it.batchNumber === 'N/A' || it.batchNumber === 'NA';
    const nextHasBatch = idx < pendingOcrItems.length - 1 && pendingOcrItems[idx + 1].batchNumber && pendingOcrItems[idx + 1].batchNumber !== 'N/A' && pendingOcrItems[idx + 1].batchNumber !== 'NA';
    return isBlank && nextHasBatch;
  });

  if (naIdx !== -1) {
    shiftBatchesUpFromIndex(naIdx + 1);
    showExpiryToast(`Auto-aligned batches! Row ${naIdx + 1} (${pendingOcrItems[naIdx].itemDescription}) received batch from row ${naIdx + 2}.`);
  } else {
    showExpiryToast('All items have batches. No unaligned N/A batch detected.');
  }
}

window.shiftBatchesUpFromIndex = shiftBatchesUpFromIndex;
window.shiftBatchesDownFromIndex = shiftBatchesDownFromIndex;
window.autoRepairPageBreakShifts = autoRepairPageBreakShifts;

function renderOcrReviewRows() {
  const tbody = document.getElementById('expiryOcrTbody');
  if (!tbody) return;

  const bannerContainer = document.getElementById('expiryOcrBannerContainer');
  const unalignedIdx = pendingOcrItems.findIndex((it, idx) => {
    const isBlank = !it.batchNumber || it.batchNumber === 'N/A' || it.batchNumber === 'NA';
    const nextHasBatch = idx < pendingOcrItems.length - 1 && pendingOcrItems[idx + 1].batchNumber && pendingOcrItems[idx + 1].batchNumber !== 'N/A' && pendingOcrItems[idx + 1].batchNumber !== 'NA';
    return isBlank && nextHasBatch;
  });

  if (bannerContainer) {
    if (unalignedIdx !== -1) {
      const itName = escHtml(pendingOcrItems[unalignedIdx].itemDescription);
      bannerContainer.innerHTML = `
        <div class="mb-3 p-3 bg-amber-50 border border-amber-300 rounded-xl flex items-center justify-between text-xs text-amber-900 shadow-xs">
          <div class="flex items-center gap-2.5">
            <i class="fa-solid fa-triangle-exclamation text-amber-600 text-base"></i>
            <div>
              <span class="font-bold">Page-Break / Missing Batch Detected on Row ${unalignedIdx + 1} (${itName}):</span>
              <div class="text-[11px] text-amber-800">If its batch was printed at the top of the next invoice page, click <b>Auto-Align Batches</b> to shift subsequent batches up by 1 row.</div>
            </div>
          </div>
          <button type="button" onclick="autoRepairPageBreakShifts()" class="px-3.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg font-bold shadow-xs transition flex items-center gap-1.5 whitespace-nowrap">
            <i class="fa-solid fa-arrows-up-down"></i> Auto-Align Batches
          </button>
        </div>
      `;
    } else {
      bannerContainer.innerHTML = '';
    }
  }

  if (pendingOcrItems.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" class="text-center py-6 text-gray-400">No items available.</td></tr>`;
    return;
  }

  tbody.innerHTML = pendingOcrItems.map((it, idx) => `
    <tr class="border-b hover:bg-blue-50/40 text-xs sm:text-sm ${(!it.batchNumber || it.batchNumber === 'N/A' || it.batchNumber === 'NA') ? 'bg-amber-50/40' : ''}">
      <td class="p-2.5 text-center">
        <input type="checkbox" ${it.selected ? 'checked' : ''} onchange="togglePendingItemSelect(${idx}, this.checked)" class="rounded text-blue-600">
      </td>
      <td class="p-2.5 font-mono text-gray-500 font-bold">
        <input type="text" value="${escHtml(it.itemCode)}" onchange="updatePendingItemField(${idx}, 'itemCode', this.value)" class="w-20 px-1.5 py-1 border rounded font-mono">
      </td>
      <td class="p-2.5">
        <input type="text" value="${escHtml(it.itemDescription)}" onchange="updatePendingItemField(${idx}, 'itemDescription', this.value)" class="w-full px-2 py-1 border rounded">
      </td>
      <td class="p-2.5 font-mono">
        <input type="text" value="${escHtml(it.batchNumber)}" onchange="updatePendingItemField(${idx}, 'batchNumber', this.value)" class="w-24 px-1.5 py-1 border rounded font-mono ${(!it.batchNumber || it.batchNumber === 'N/A' || it.batchNumber === 'NA') ? 'border-amber-400 bg-amber-50 font-bold text-amber-700' : ''}">
      </td>
      <td class="p-2.5 text-center">
        <input type="text" value="${escHtml(it.expiryDate)}" onchange="updatePendingItemField(${idx}, 'expiryDate', this.value)" class="w-28 px-1.5 py-1 border ${it.isShortDated || it.isAmbiguous ? 'border-amber-400 bg-amber-50/60' : 'border-blue-200'} rounded text-center font-bold text-blue-700 font-mono text-xs">
        <div class="flex items-center justify-center gap-1 mt-1">
          ${it.autoCorrected ? `
            <span class="text-[9px] text-amber-800 bg-amber-100 px-1.5 py-0.5 rounded font-semibold flex items-center gap-0.5" title="Inverted format auto-corrected (Year & Day resolved)">
              <i class="fa-solid fa-wand-magic-sparkles text-[8px]"></i> Auto-Fixed
            </span>
          ` : it.isShortDated ? `
            <span class="text-[9px] text-rose-800 bg-rose-100 px-1.5 py-0.5 rounded font-semibold flex items-center gap-0.5" title="Short-dated stock (< 6 months)">
              <i class="fa-solid fa-triangle-exclamation text-[8px]"></i> Short-Dated
            </span>
          ` : `
            <span class="text-[9px] text-emerald-800 bg-emerald-100 px-1.5 py-0.5 rounded font-semibold flex items-center gap-0.5">
              <i class="fa-solid fa-check text-[8px]"></i> AI Verified
            </span>
          `}
        </div>
      </td>
      <td class="p-2.5 text-center">
        <input type="number" min="0" value="${it.quantity}" onchange="updatePendingItemField(${idx}, 'quantity', this.value)" class="w-16 px-1.5 py-1 border rounded text-center font-bold">
      </td>
      <td class="p-2.5 text-center whitespace-nowrap">
        <div class="flex items-center justify-center gap-1">
          <button type="button" onclick="shiftBatchesUpFromIndex(${idx})" class="p-1 text-indigo-600 hover:text-indigo-900 hover:bg-indigo-50 rounded" title="Shift batch & expiry UP into row above">
            <i class="fa-solid fa-arrow-up text-xs"></i>
          </button>
          <button type="button" onclick="shiftBatchesDownFromIndex(${idx})" class="p-1 text-indigo-600 hover:text-indigo-900 hover:bg-indigo-50 rounded" title="Shift this batch & expiry DOWN by 1 row">
            <i class="fa-solid fa-arrow-down text-xs"></i>
          </button>
          <button type="button" onclick="removePendingOcrItem(${idx})" class="text-rose-500 hover:text-rose-700 p-1 rounded hover:bg-rose-50" title="Remove item">
            <i class="fa-solid fa-trash-can text-xs"></i>
          </button>
        </div>
      </td>
    </tr>
  `).join('');
}

function togglePendingItemSelect(idx, checked) {
  if (pendingOcrItems[idx]) pendingOcrItems[idx].selected = checked;
}

function updatePendingItemField(idx, field, value) {
  if (pendingOcrItems[idx]) {
    if (field === 'quantity') {
      pendingOcrItems[idx][field] = parseFloat(value) || 0;
    } else {
      pendingOcrItems[idx][field] = value.trim();
    }
  }
}

function removePendingOcrItem(idx) {
  pendingOcrItems.splice(idx, 1);
  renderOcrReviewRows();
}

async function confirmOcrBatchInsert(itemsToCommit = null) {
  const selectedItems = Array.isArray(itemsToCommit) ? itemsToCommit : pendingOcrItems.filter(it => it.selected);
  if (selectedItems.length === 0) {
    alert('Please select at least one item to save.');
    return;
  }

  const branchSelect = document.getElementById('expiryOcrBranchSelect');
  const targetBranch = branchSelect ? branchSelect.value : 'Kota Sentosa';

  const session = typeof getSession === 'function' ? getSession() : null;
  const nowIso = new Date().toISOString();
  const userName = session?.displayName || localStorage.getItem('pmg_user_name') || 'Pharmacist';

  // Consolidate selected items first so repeated lines within the batch are combined
  const consolidated = consolidatePendingOcrItems(selectedItems);

  // Build O(N) lookup maps by branch+product+batch+expiry so commit runs in O(N+M) instead of O(N*M)
  const existingByCodeBatchExp = new Map();
  const existingByDescBatchExp = new Map();
  const existingByBranchBatchExp = new Map();
  for (let i = 0; i < expiryItems.length; i++) {
    const ex = expiryItems[i];
    if (!ex) continue;
    const bEx = (ex.branch || 'Kota Sentosa').trim().toUpperCase();
    const cEx = normalizeProductCode(ex.itemCode);
    const dEx = normalizeProductDesc(ex.itemDescription);
    const btEx = normalizeBatchNumber(ex.batchNumber);
    const expEx = getCanonicalExpiryDate(ex.expiryDate);
    if (cEx) {
      const k = `${bEx}|${cEx}|${btEx}|${expEx}`;
      if (!existingByCodeBatchExp.has(k)) existingByCodeBatchExp.set(k, ex);
    }
    if (dEx) {
      const dk = `${bEx}|${dEx}|${btEx}|${expEx}`;
      if (!existingByDescBatchExp.has(dk)) existingByDescBatchExp.set(dk, ex);
    }
    const bucketKey = `${bEx}|${btEx}|${expEx}`;
    let bucket = existingByBranchBatchExp.get(bucketKey);
    if (!bucket) {
      bucket = [];
      existingByBranchBatchExp.set(bucketKey, bucket);
    }
    bucket.push(ex);
  }

  const itemsToInsert = [];
  const itemsToUpdateInSheets = [];

  beginClearedKeysBatch();
  try {
    consolidated.forEach((it, idx) => {
      it.branch = targetBranch;
      it.lastUpdated = nowIso;
      it.updatedBy = userName;

      // Check if an existing item in expiryItems matches:
      // SAME branch, SAME product, SAME batch, and SAME canonical expiry date!
      const bIt = (it.branch || 'Kota Sentosa').trim().toUpperCase();
      const cIt = normalizeProductCode(it.itemCode);
      const dIt = normalizeProductDesc(it.itemDescription);
      const btIt = normalizeBatchNumber(it.batchNumber);
      const expIt = getCanonicalExpiryDate(it.expiryDate);

      let existing = (cIt && existingByCodeBatchExp.get(`${bIt}|${cIt}|${btIt}|${expIt}`))
                  || (dIt && existingByDescBatchExp.get(`${bIt}|${dIt}|${btIt}|${expIt}`))
                  || null;
      if (!existing) {
        const candidates = existingByBranchBatchExp.get(`${bIt}|${btIt}|${expIt}`);
        if (candidates) {
          existing = candidates.find(ex => areExpiryItemsSameProduct(ex, it)) || null;
        }
      }

      if (existing) {
        // MATCH FOUND: Add quantities together!
        const addedQty = Number(it.quantity) || 0;
        existing.quantity = (Number(existing.quantity) || 0) + addedQty;

        // If it was previously Cleared or DONE, reactivate with the incoming stock
        if (existing.quantity > 0) {
          existing.status = 'Active';
          delete existing.clearedAt;

          // CRITICAL: Purge cleared tombstones so new incoming stock is immediately visible!
          removeClearedExpiryKey(existing.rowId);
          removeClearedExpiryKey(`ROW_${existing.rowId}`);
          const itKey = getExpiryItemKey(existing);
          if (itKey) removeClearedExpiryKey(itKey);
          const canonBatchKey = typeof getCanonicalBatchKey === 'function' ? getCanonicalBatchKey(existing) : '';
          if (canonBatchKey) removeClearedExpiryKey(canonBatchKey);
        }
        existing.lastUpdated = nowIso;
        existing.updatedBy = userName;
        if (it.sourceFile && !String(existing.sourceFile || '').includes(it.sourceFile)) {
          existing.sourceFile = `${existing.sourceFile || ''}, ${it.sourceFile}`.replace(/^,\s*/, '');
        }
        itemsToUpdateInSheets.push(existing);
      } else {
        // DIFFERENT batch or DIFFERENT expiry date: keep as a NEW, separate item!
        if (!it.rowId || String(it.rowId) === 'undefined') {
          it.rowId = it.tempId || `ocr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}_${idx}`;
        }
        it.status = 'Active';
        removeClearedExpiryKey(it.rowId);
        removeClearedExpiryKey(`ROW_${it.rowId}`);
        const itKey = getExpiryItemKey(it);
        if (itKey) removeClearedExpiryKey(itKey);
        it._pendingSheetInsert = true;
        itemsToInsert.push(it);
      }
    });
  } finally {
    endClearedKeysBatch();
  }

  const commitBtn = document.getElementById('expiryOcrCommitBtn');
  if (commitBtn) {
    commitBtn.disabled = true;
    commitBtn.innerHTML = `<i class="fa-solid fa-spinner fa-spin mr-1.5"></i>Saving to Google Sheet...`;
  }

  // 1. Insert new items and heal/re-consolidate dataset
  if (itemsToInsert.length > 0) {
    expiryItems.unshift(...itemsToInsert);
  }
  expiryItems = ensureUniqueExpiryRowIds(expiryItems);
  saveLocalExpiryData({ skipHeal: true });
  renderExpiryUI();

  if (typeof currentExplorerProductKey !== 'undefined' && currentExplorerProductKey && !document.getElementById('skuBatchExplorerModal')?.classList.contains('hidden')) {
    openSkuBatchExplorerModal(currentExplorerProductKey);
  }

  // 3. Push updates to Google Sheet
  // For merged existing items: update quantity in Sheets
  for (const upItem of itemsToUpdateInSheets) {
    pushExpiryUpdateToSheets(upItem.rowId, upItem.quantity, upItem.status, upItem.expiryDate, {
      branch: upItem.branch,
      batchNumber: upItem.batchNumber,
      itemCode: upItem.itemCode,
      itemDescription: upItem.itemDescription
    }).catch(console.warn);
  }
  // For new items: batch insert
  let ok = true;
  if (itemsToInsert.length > 0) {
    ok = await pushBatchExpiryToSheets(itemsToInsert);
    if (ok) {
      itemsToInsert.forEach(it => { delete it._pendingSheetInsert; });
    }
  }

  // 4. Bridge to SSJ Stock Receiving & Phone Tally Checker (/receiving/) with zero double-upload
  let receivingSummarySuffix = '';
  try {
    const stagedMap = window._pmgStagedReceivingByFile || {};
    const stagedInvoices = Object.values(stagedMap).filter(inv => inv && Array.isArray(inv.items) && inv.items.length > 0);
    const pubCheckbox = document.getElementById('expiryOcrPublishToReceiving');
    const hasExplicitCheckbox = Boolean(pubCheckbox && pubCheckbox._initializedByOcrModal);
    const shouldPublish = hasExplicitCheckbox ? Boolean(pubCheckbox.checked) : stagedInvoices.some(inv => inv.isSsj);

    if (shouldPublish && stagedInvoices.length > 0 && window.pmgSsjReceiving && typeof window.pmgSsjReceiving.ingestFromExpiryUpload === 'function') {
      const invoicesToSend = hasExplicitCheckbox ? stagedInvoices : stagedInvoices.filter(inv => inv.isSsj);
      // Apply any manual edits made inside the OCR review modal back onto matching staged lines
      invoicesToSend.forEach(inv => {
        inv.items.forEach(stLine => {
          if (!stLine.hasExpiry) return;
          const editedMatch = selectedItems.find(sel =>
            sel &&
            (sel.sourceFile === inv.sourceFile || !sel.sourceFile) &&
            (
              (sel.invoiceLineNo && stLine.lineNo && Number(sel.invoiceLineNo) === Number(stLine.lineNo)) ||
              (normalizeProductCode(sel.itemCode) && normalizeProductCode(sel.itemCode) === normalizeProductCode(stLine.itemCode))
            )
          );
          if (editedMatch) {
            stLine.batchNumber = cleanNumericFloatString(editedMatch.batchNumber);
            stLine.expiryDate = formatExpiryDateDisplay(parseExpiryDate(editedMatch.expiryDate) || editedMatch.expiryDate);
            stLine.invoicedQty = Number(editedMatch.quantity) || stLine.invoicedQty;
            stLine.appliedExpiryQty = Number(editedMatch.quantity) || stLine.invoicedQty;
          } else {
            // Deselected in OCR modal -> 0 was added to Stock Expiry
            stLine.appliedExpiryQty = 0;
          }
          // Link resolved expiryItems rowId if available
          const matchedExpItem = findMatchingLocalExpiryRecord(targetBranch, stLine.itemCode, stLine.itemDescription, stLine.batchNumber, stLine.expiryDate);
          if (matchedExpItem && matchedExpItem.rowId) {
            stLine.expiryRowId = String(matchedExpItem.rowId);
          }
        });
      });

      const ingRes = await ingestInvoicesIntoSsjReceivingWithLifecycle(invoicesToSend, {
        branch: targetBranch,
        uploadedBy: userName
      });
      if (ingRes && ingRes.batchId) {
        seedLocalReceivingExpiryLedgerFromBatch(window.pmgSsjReceiving.getActiveBatch(ingRes.batchId));
      }
      if (ingRes && ingRes.ingestedLines > 0) {
        receivingSummarySuffix = ` 📦 Also published ${ingRes.ingestedLines} SKU(s) to /receiving/ phone checker!`;
      }
      if (ingRes && Array.isArray(ingRes.alreadyReceived) && ingRes.alreadyReceived.length > 0) {
        receivingSummarySuffix += ` ⚠️ Skipped ${ingRes.alreadyReceived.length} already-closed invoice(s): #${ingRes.alreadyReceived.map(d => d.invoiceNo).join(', #')}.`;
      }
    }
  } catch (recBridgeErr) {
    console.warn('[PMG Expiry] SSJ Receiving bridge warning:', recBridgeErr);
  }

  if (commitBtn) {
    commitBtn.disabled = false;
    commitBtn.innerHTML = `<i class="fa-solid fa-cloud-arrow-up mr-1.5"></i>Confirm & Save to Google Sheet`;
  }

  closeOcrReviewModal();
  const summaryMsg = `✅ Saved ${consolidated.length} line(s) (${itemsToUpdateInSheets.length} merged into existing stock, ${itemsToInsert.length} new items added)!${receivingSummarySuffix}`;
  showExpiryToast(summaryMsg, 6000);

  // Trigger immediate background sync with Google Sheets to reconcile newly appended cloud row IDs
  syncExpiryFromSheets(false).catch(console.warn);
}

// ─── SSJ PHONE RECEIVING ↔ LOCAL & GOOGLE SHEETS STOCK EXPIRY RECONCILIATION ─
const SSJ_LOCAL_EXPIRY_LEDGER_KEY = 'pmg_ssj_local_expiry_ledger_v1';

async function ingestInvoicesIntoSsjReceivingWithLifecycle(invoicesToSend, options = {}) {
  const recApi = window.pmgSsjReceiving;
  if (!recApi || typeof recApi.ingestFromExpiryUpload !== 'function') {
    return { ingestedInvoices: 0, ingestedLines: 0, alreadyReceived: [] };
  }
  let res = await recApi.ingestFromExpiryUpload(invoicesToSend, options);
  if (res && res.needsDecision) {
    const decision = typeof recApi.promptUploadShipmentDecision === 'function'
      ? await recApi.promptUploadShipmentDecision(res.openBatch, invoicesToSend)
      : 'NEW';
    if (decision === 'MERGE') {
      res = await recApi.ingestFromExpiryUpload(invoicesToSend, { ...options, mergeIntoOpen: true });
    } else {
      res = await recApi.ingestFromExpiryUpload(invoicesToSend, { ...options, forceNew: true });
    }
  }
  return res;
}

function loadLocalReceivingExpiryLedger() {
  try {
    const raw = localStorage.getItem(SSJ_LOCAL_EXPIRY_LEDGER_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return (parsed && typeof parsed === 'object') ? parsed : {};
  } catch (_) {
    return {};
  }
}

function saveLocalReceivingExpiryLedger(ledger) {
  try {
    localStorage.setItem(SSJ_LOCAL_EXPIRY_LEDGER_KEY, JSON.stringify(ledger || {}));
  } catch (_) {}
}

function seedLocalReceivingExpiryLedgerFromBatch(batch) {
  if (!batch || !Array.isArray(batch.items)) return;
  const ledger = loadLocalReceivingExpiryLedger();
  batch.items.forEach(line => {
    if (!line || !line.lineId) return;
    ledger[line.lineId] = {
      qty: Number(line.appliedExpiryQty) || 0,
      batchNumber: normalizeBatchNumber(line.appliedExpiryBatch || line.batchNumber),
      expiryDate: getCanonicalExpiryDate(line.appliedExpiryDate || line.expiryDate)
    };
  });
  saveLocalReceivingExpiryLedger(ledger);
}

function findMatchingLocalExpiryRecord(branch, itemCode, itemDescription, batchNumber, expiryDate, rowIdHint = '') {
  if (!Array.isArray(expiryItems) || expiryItems.length === 0) return null;
  if (rowIdHint) {
    const byId = findExpiryItemById(rowIdHint);
    if (byId && areExpiryItemsSameProduct(byId, { itemCode, itemDescription })) {
      const expHintCanon = getCanonicalExpiryDate(expiryDate);
      if (!expHintCanon || getCanonicalExpiryDate(byId.expiryDate) === expHintCanon) {
        return byId;
      }
    }
  }
  const bTarget = normalizeBranchCode(branch || 'Kota Sentosa').toLowerCase();
  const cTarget = normalizeProductCode(itemCode);
  const dTarget = normalizeProductDesc(itemDescription);
  const btTarget = normalizeBatchNumber(batchNumber);
  const expTarget = getCanonicalExpiryDate(expiryDate);
  if (!expTarget || expTarget === 'NOEXP') return null;

  return expiryItems.find(ex => {
    if (!ex) return false;
    if (getItemBranchNorm(ex) !== bTarget) return false;
    if (getCanonicalExpiryDate(ex.expiryDate) !== expTarget) return false;
    const btEx = normalizeBatchNumber(ex.batchNumber);
    if (btTarget && btTarget !== 'NOBATCH' && btEx && btEx !== 'NOBATCH' && btTarget !== btEx) return false;
    const cEx = normalizeProductCode(ex.itemCode);
    if (cTarget && cEx) return cTarget === cEx;
    return dTarget && normalizeProductDesc(ex.itemDescription) === dTarget;
  }) || null;
}

async function applyReceivingAdjustmentToLocalAndSheets(adj, options = {}) {
  if (!adj) return { applied: false };
  const pushSheets = options.pushSheets !== false;
  const branch = adj.branch || 'Kota Sentosa';
  const nowIso = new Date().toISOString();
  const updatedBy = adj.updatedBy || 'SSJ Receiving Checker';

  const prevExpParsed = parseExpiryDate(adj.prevExpiryDate || '');
  const prevExpDisp = prevExpParsed ? formatExpiryDateDisplay(prevExpParsed) : '';
  const prevBatchClean = cleanNumericFloatString(adj.prevBatch) || 'N/A';
  const prevQty = Math.max(0, Number(adj.prevQty) || 0);

  const newExpParsed = parseExpiryDate(adj.newExpiryDate || '');
  const newExpDisp = newExpParsed ? formatExpiryDateDisplay(newExpParsed) : '';
  const newBatchClean = cleanNumericFloatString(adj.newBatch) || 'N/A';
  const newQty = Math.max(0, Number(adj.newQty) || 0);

  const sameBucket =
    getCanonicalExpiryDate(prevExpDisp) === getCanonicalExpiryDate(newExpDisp) &&
    normalizeBatchNumber(prevBatchClean) === normalizeBatchNumber(newBatchClean);

  let touchedItems = [];
  let insertedItems = [];
  let resolvedRowId = adj.rowIdHint || '';

  if (sameBucket && newExpDisp) {
    const delta = newQty - prevQty;
    if (delta === 0) return { applied: true, delta: 0, rowId: resolvedRowId };

    let target = findMatchingLocalExpiryRecord(branch, adj.itemCode, adj.itemDescription, newBatchClean, newExpDisp, adj.rowIdHint);
    if (target) {
      const updatedQty = Math.max(0, (Number(target.quantity) || 0) + delta);
      target.quantity = updatedQty;
      target.remainingQty = updatedQty;
      target.lastUpdated = nowIso;
      target.updatedBy = updatedBy;
      if (updatedQty <= 0) {
        target.status = 'DONE';
        target.clearedAt = nowIso;
        addClearedExpiryKey(String(target.rowId));
        const k = getExpiryItemKey(target);
        if (k) addClearedExpiryKey(k);
      } else {
        target.status = 'Active';
        delete target.clearedAt;
        removeClearedExpiryKey(target.rowId);
        const k = getExpiryItemKey(target);
        if (k) removeClearedExpiryKey(k);
      }
      recordUserEdit(target, { quantity: target.quantity, status: target.status, clearedAt: target.clearedAt });
      touchedItems.push(target);
      resolvedRowId = String(target.rowId);
    } else if (newQty > 0) {
      const fresh = {
        rowId: `ssj_rec_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        branch,
        batchNumber: newBatchClean,
        itemCode: cleanNumericFloatString(adj.itemCode) || 'N/A',
        itemDescription: adj.itemDescription || 'Item',
        expiryDate: newExpDisp,
        quantity: newQty,
        sourceFile: adj.sourceFile || `SSJ ${adj.invoiceNo || ''}`.trim(),
        status: 'Active',
        lastUpdated: nowIso,
        updatedBy
      };
      expiryItems.unshift(fresh);
      insertedItems.push(fresh);
      resolvedRowId = fresh.rowId;
    }
  } else {
    // Physical Batch or Expiry Date was changed / newly keyed on teammate's phone!
    if (prevExpDisp && prevQty > 0) {
      const oldRec = findMatchingLocalExpiryRecord(branch, adj.itemCode, adj.itemDescription, prevBatchClean, prevExpDisp, adj.rowIdHint);
      if (oldRec) {
        const remQty = Math.max(0, (Number(oldRec.quantity) || 0) - prevQty);
        oldRec.quantity = remQty;
        oldRec.remainingQty = remQty;
        oldRec.lastUpdated = nowIso;
        oldRec.updatedBy = updatedBy;
        if (remQty <= 0) {
          oldRec.status = 'DONE';
          oldRec.clearedAt = nowIso;
          addClearedExpiryKey(String(oldRec.rowId));
          const k = getExpiryItemKey(oldRec);
          if (k) addClearedExpiryKey(k);
        }
        recordUserEdit(oldRec, { quantity: oldRec.quantity, status: oldRec.status, clearedAt: oldRec.clearedAt });
        touchedItems.push(oldRec);
      }
    }
    if (newExpDisp && newQty > 0) {
      const existingNew = findMatchingLocalExpiryRecord(branch, adj.itemCode, adj.itemDescription, newBatchClean, newExpDisp);
      if (existingNew) {
        existingNew.quantity = Math.max(0, (Number(existingNew.quantity) || 0) + newQty);
        existingNew.remainingQty = existingNew.quantity;
        existingNew.status = 'Active';
        delete existingNew.clearedAt;
        removeClearedExpiryKey(existingNew.rowId);
        const k = getExpiryItemKey(existingNew);
        if (k) removeClearedExpiryKey(k);
        existingNew.lastUpdated = nowIso;
        existingNew.updatedBy = updatedBy;
        recordUserEdit(existingNew, { quantity: existingNew.quantity, status: 'Active' });
        touchedItems.push(existingNew);
        resolvedRowId = String(existingNew.rowId);
      } else {
        const created = {
          rowId: `ssj_rec_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          branch,
          batchNumber: newBatchClean,
          itemCode: cleanNumericFloatString(adj.itemCode) || 'N/A',
          itemDescription: adj.itemDescription || 'Item',
          expiryDate: newExpDisp,
          quantity: newQty,
          sourceFile: adj.sourceFile || `SSJ ${adj.invoiceNo || ''}`.trim(),
          status: 'Active',
          lastUpdated: nowIso,
          updatedBy
        };
        expiryItems.unshift(created);
        insertedItems.push(created);
        resolvedRowId = created.rowId;
      }
    }
  }

  if (touchedItems.length > 0 || insertedItems.length > 0) {
    expiryItems = ensureUniqueExpiryRowIds(expiryItems);
    saveLocalExpiryData({ skipHeal: true });
    if (!document.getElementById('content-expiry')?.classList.contains('hidden')) {
      renderExpiryUI();
    }
    if (pushSheets) {
      for (const up of touchedItems) {
        await pushExpiryUpdateToSheets(up.rowId, up.quantity, up.status, up.expiryDate, {
          branch: up.branch,
          batchNumber: up.batchNumber,
          itemCode: up.itemCode,
          itemDescription: up.itemDescription
        }).catch(console.warn);
      }
      if (insertedItems.length > 0) {
        await pushBatchExpiryToSheets(insertedItems).catch(console.warn);
      }
    }
  }

  return { applied: true, rowId: resolvedRowId, touchedCount: touchedItems.length, insertedCount: insertedItems.length };
}

async function reconcileReceivingWithLocalExpiry(receivingVault) {
  const recApi = window.pmgSsjReceiving;
  if (!recApi) return { reconciledCount: 0 };
  const vault = receivingVault || recApi.loadLocalVault();
  const batchesList = Object.values(vault?.batches || {})
    .filter(b => b && Array.isArray(b.items) && b.items.length > 0)
    .sort((a, b) => (new Date(a.createdAt || 0).getTime() || 0) - (new Date(b.createdAt || 0).getTime() || 0));
  if (batchesList.length === 0) return { reconciledCount: 0 };

  const ledger = loadLocalReceivingExpiryLedger();
  let ledgerChanged = false;
  let vaultChanged = false;
  let reconciledCount = 0;

  for (const batch of batchesList) {
    for (const line of batch.items) {
      if (!line || !line.lineId) continue;
      const targetExpParsed = parseExpiryDate(line.expiryDate || '');
      const targetExpDisp = targetExpParsed ? formatExpiryDateDisplay(targetExpParsed) : '';
      const targetBatchNorm = normalizeBatchNumber(line.batchNumber);
      const targetExpCanon = getCanonicalExpiryDate(targetExpDisp);
      const targetQty = recApi.getTargetExpiryQuantityForLine(line);

      const sheetAppliedQty = Number.isFinite(Number(line.appliedExpiryQty)) ? Number(line.appliedExpiryQty) : 0;
      const sheetAppliedBatchNorm = normalizeBatchNumber(line.appliedExpiryBatch);
      const sheetAppliedExpCanon = getCanonicalExpiryDate(line.appliedExpiryDate);
      const sheetNeedsPush =
        sheetAppliedQty !== targetQty ||
        (targetExpDisp ? (sheetAppliedExpCanon !== targetExpCanon || sheetAppliedBatchNorm !== targetBatchNorm) : Boolean(line.appliedExpiryDate));

      const prevLocal = ledger[line.lineId] || {
        qty: sheetAppliedQty,
        batchNumber: sheetAppliedBatchNorm,
        expiryDate: sheetAppliedExpCanon
      };

      const localNeedsUpdate =
        prevLocal.qty !== targetQty ||
        (targetExpDisp ? (prevLocal.expiryDate !== targetExpCanon || prevLocal.batchNumber !== targetBatchNorm) : (prevLocal.qty > 0));

      if (!sheetNeedsPush && !localNeedsUpdate) continue;

      // If phone ALREADY pushed the adjustment to Google Sheets (`!sheetNeedsPush`), only adjust local dataset if local still holds pre-adjustment qty!
      let shouldAdjustLocal = true;
      if (!sheetNeedsPush && targetExpDisp) {
        const locMatch = findMatchingLocalExpiryRecord('Kota Sentosa', line.itemCode, line.itemDescription, line.batchNumber, targetExpDisp, line.appliedExpiryRowId);
        if (locMatch && Number(locMatch.quantity) === targetQty) {
          shouldAdjustLocal = false;
        }
      }

      if (shouldAdjustLocal || sheetNeedsPush) {
        const adjRes = await applyReceivingAdjustmentToLocalAndSheets({
          branch: 'Kota Sentosa',
          itemCode: line.itemCode,
          itemDescription: line.itemDescription,
          invoiceNo: line.invoiceNo,
          sourceFile: line.sourceFile,
          prevBatch: sheetNeedsPush ? (line.appliedExpiryBatch || '') : (line.invoiceBatchNumber || line.batchNumber || ''),
          prevExpiryDate: sheetNeedsPush ? (line.appliedExpiryDate || '') : (line.appliedExpiryDate || line.invoiceExpiryDate || line.expiryDate || ''),
          prevQty: sheetNeedsPush ? sheetAppliedQty : prevLocal.qty,
          newBatch: targetExpDisp ? (line.batchNumber || 'N/A') : '',
          newExpiryDate: targetExpDisp,
          newQty: targetExpDisp ? targetQty : 0,
          rowIdHint: line.appliedExpiryRowId || '',
          updatedBy: line.lastCheckedBy || line.expiryUpdatedBy || 'Phone Receiving Sync'
        }, { pushSheets: sheetNeedsPush });

        if (sheetNeedsPush && adjRes && adjRes.applied) {
          line.appliedExpiryQty = targetExpDisp ? targetQty : 0;
          line.appliedExpiryBatch = targetExpDisp ? (cleanNumericFloatString(line.batchNumber) || 'N/A') : '';
          line.appliedExpiryDate = targetExpDisp;
          if (adjRes.rowId) line.appliedExpiryRowId = String(adjRes.rowId);
          line.appliedExpiryRevision = Number(line.appliedExpiryRevision || 0) + 1;
          vaultChanged = true;
        }
        reconciledCount++;
      }

      ledger[line.lineId] = {
        qty: targetExpDisp ? targetQty : 0,
        batchNumber: targetExpDisp ? targetBatchNorm : '',
        expiryDate: targetExpDisp ? targetExpCanon : ''
      };
      ledgerChanged = true;
    }
  }

  if (ledgerChanged) saveLocalReceivingExpiryLedger(ledger);
  if (vaultChanged) {
    vault.updatedAt = new Date().toISOString();
    recApi.saveLocalVault(vault);
    recApi.writeReceivingCloudVault(vault).catch(() => {});
  }

  return { reconciledCount };
}

window.ingestInvoicesIntoSsjReceivingWithLifecycle = ingestInvoicesIntoSsjReceivingWithLifecycle;
window.applyReceivingAdjustmentToLocalAndSheets = applyReceivingAdjustmentToLocalAndSheets;
window.reconcileReceivingWithLocalExpiry = reconcileReceivingWithLocalExpiry;

// ─── EXPIRY DATE & QUANTITY EDITING & CLEARANCE ─────────────────────────────
/**
 * Updates an item's expiry date inline from the table or modal.
 * Validates with parseExpiryDate, re-calculates horizons, updates KPIs, and syncs to Sheets.
 */
function updateExpiryItemDate(rowId, newDateStr, inputEl) {
  const item = findExpiryItemById(rowId);
  if (!item) return;

  const parsed = parseExpiryDate(newDateStr);
  if (!parsed) {
    alert(`⚠️ Invalid expiry date "${newDateStr}". Please enter a valid date (e.g. DD/MM/YYYY, MM/YYYY, or MM/YY).`);
    if (inputEl) {
      inputEl.value = formatExpiryDateDisplay(item.expiryDate);
    }
    return;
  }

  const formattedDate = formatExpiryDateDisplay(parsed);
  const oldDate = formatExpiryDateDisplay(item.expiryDate);
  if (formattedDate === oldDate) {
    if (inputEl) inputEl.value = formattedDate;
    return;
  }

  const session = typeof getSession === 'function' ? getSession() : null;
  const nowIso = new Date().toISOString();
  const prevItemKey = buildCanonicalServerItemKey(item);
  const prevExpiryDate = oldDate;
  item.expiryDate = formattedDate;
  item.lastUpdated = nowIso;
  item.updatedBy = session?.displayName || localStorage.getItem('pmg_user_name') || 'Pharmacist';

  recordUserEdit(item, { expiryDate: formattedDate, prevExpiryDate, lastUpdated: nowIso });
  saveLocalExpiryData({ skipHeal: true });
  schedulePushExpiryEditsVaultToCloud(true);
  renderExpiryUI();

  if (typeof currentExplorerProductKey !== 'undefined' && currentExplorerProductKey && !document.getElementById('skuBatchExplorerModal')?.classList.contains('hidden')) {
    openSkuBatchExplorerModal(currentExplorerProductKey);
  }
  pushExpiryUpdateToSheets(item.rowId, item.quantity, item.status, item.expiryDate, {
    prevItemKey,
    prevExpiryDate
  }).catch(console.warn);
  showExpiryToast(`✅ Expiry date updated to ${formattedDate} (${item.itemDescription || item.itemCode})`);
}

function updateExpiryItemQuantity(rowId, newQty) {
  const item = findExpiryItemById(rowId);
  if (!item) return;

  const val = parseFloat(newQty);
  if (isNaN(val) || val < 0) return;

  const session = typeof getSession === 'function' ? getSession() : null;
  const nowIso = new Date().toISOString();

  item.quantity = val;
  item.remainingQty = val;
  const wasCleared = item.status === 'Cleared' || item.status === 'DONE' || item.status === 'COMPLETED';
  if (val === 0) {
    item.status = 'DONE';
    item.clearedAt = nowIso;
    removeReactivatedExpiryKeysForItem(item);
    beginClearedKeysBatch();
    try {
      const k = getExpiryItemKey(item);
      if (k) addClearedExpiryKey(k);
      const sk = buildCanonicalServerItemKey(item);
      if (sk) addClearedExpiryKey(sk);
      if (item.rowId) addClearedExpiryKey(`ROW_${item.rowId}`);
    } finally {
      endClearedKeysBatch();
    }
  } else if (wasCleared && val > 0) {
    item.status = 'Active';
    delete item.clearedAt;
    recordReactivatedExpiryKeysForItem(item, nowIso);
    beginClearedKeysBatch();
    try {
      getCanonicalKeysForExpiryItem(item).forEach(k => removeClearedExpiryKey(k));
      const k = getExpiryItemKey(item);
      if (k) removeClearedExpiryKey(k);
      const sk = buildCanonicalServerItemKey(item);
      if (sk) removeClearedExpiryKey(sk);
      if (item.rowId) removeClearedExpiryKey(`ROW_${item.rowId}`);
    } finally {
      endClearedKeysBatch();
    }
  }

  item.lastUpdated = nowIso;
  item.updatedBy = session?.displayName || localStorage.getItem('pmg_user_name') || 'Pharmacist';

  recordUserEdit(item, {
    quantity: item.quantity,
    status: item.status,
    clearedAt: item.clearedAt,
    lastUpdated: nowIso
  });
  saveLocalExpiryData({ skipHeal: true });
  schedulePushExpiryEditsVaultToCloud(true);
  renderExpiryUI();

  if (typeof currentExplorerProductKey !== 'undefined' && currentExplorerProductKey && !document.getElementById('skuBatchExplorerModal')?.classList.contains('hidden')) {
    openSkuBatchExplorerModal(currentExplorerProductKey);
  }
  pushExpiryUpdateToSheets(item.rowId, item.quantity, item.status, item.expiryDate).catch(console.warn);
}

function isItemBelow9Months(it) {
  if (!it) return false;
  if (typeof getItemHorizon === 'function') {
    const h = getItemHorizon(it);
    return Boolean(h && typeof h.monthsLeft === 'number' && h.monthsLeft <= 9);
  }
  return false;
}

function getItemActionPlan(it) {
  if (!it) return '';
  const offNum = parseFloat(it.offeredPrice !== undefined ? it.offeredPrice : it.clearancePrice);
  const hasOffer = !isNaN(offNum) && offNum > 0;
  if (it.actionPlan && String(it.actionPlan).trim() !== '') {
    const planStr = String(it.actionPlan).trim();
    if (hasOffer && (planStr.toLowerCase().includes('clearance') || planStr.toLowerCase().includes('promo')) && !/rm\s*[\d.]+/i.test(planStr)) {
      return `Clearance Promo (Offer: RM ${offNum.toFixed(2)})`;
    }
    return planStr;
  }
  if (hasOffer) {
    return `Clearance Promo (Offer: RM ${offNum.toFixed(2)})`;
  }
  const retStatus = getItemHqReturnStatus(it);
  if (retStatus === 'RETURNABLE' || retStatus === 'SPECIAL') {
    return 'Returnable with Condition';
  }

  // Auto-put "Closely monitor" for all items that fall within 9 months expiry (including expired)
  // where the pharmacist hasn't yet entered a specific action plan.
  // Items with more than 9 months remain blank.
  if (isItemBelow9Months(it)) {
    return 'Closely monitor';
  }

  return '';
}

const _actionPlanDebounceTimers = new Map();

function handleExpiryActionPlanInput(rowId, val) {
  const key = String(rowId || '').trim();
  if (!key) return;
  if (_actionPlanDebounceTimers.has(key)) {
    clearTimeout(_actionPlanDebounceTimers.get(key));
  }
  _actionPlanDebounceTimers.set(key, setTimeout(() => {
    _actionPlanDebounceTimers.delete(key);
    updateExpiryActionPlan(key, val, { fromInput: true });
  }, 500));
}
window.handleExpiryActionPlanInput = handleExpiryActionPlanInput;

function updateExpiryActionPlan(rowId, val, options = {}) {
  const key = String(rowId || '').trim();
  if (key && _actionPlanDebounceTimers.has(key)) {
    clearTimeout(_actionPlanDebounceTimers.get(key));
    _actionPlanDebounceTimers.delete(key);
  }
  const item = findExpiryItemById(rowId);
  if (!item) return;

  const cleanVal = (val || '').trim();
  // Avoid redundant writes when blur fires right after debounced input already committed the exact same value
  if (options && options.fromBlur && String(item.actionPlan || '').trim() === cleanVal && item.actionPlanUpdatedAt) {
    return;
  }

  if (typeof window.pausePmgSyncPolling === 'function') {
    window.pausePmgSyncPolling(25000);
  }

  const nowIso = new Date().toISOString();
  item.actionPlan = cleanVal;
  item.actionPlanUpdatedAt = nowIso;
  item.lastUpdated = nowIso;

  // Extract offeredPrice if present in the plan text (e.g. "Clearance Promo (Offer: RM 8.00)")
  let clearedOfferPrice = false;
  const m = cleanVal.match(/offer:\s*rm\s*([\d.]+)/i) || cleanVal.match(/rm\s*([\d.]+)/i);
  if (m && m[1]) {
    const parsedPrice = parseFloat(m[1]);
    if (!isNaN(parsedPrice) && parsedPrice > 0) {
      item.offeredPrice = parsedPrice;
      item.clearancePrice = parsedPrice;
      item.pricingUpdatedAt = nowIso;
    }
  } else if (!cleanVal.toLowerCase().includes('clearance') && !cleanVal.toLowerCase().includes('promo') && item.offeredPrice) {
    delete item.offeredPrice;
    delete item.clearancePrice;
    item.pricingUpdatedAt = nowIso;
    clearedOfferPrice = true;
  }

  // --- WRITE-OFF ACCUMULATION HANDLING ---
  const isWriteOff = isWriteOffActionPlan(cleanVal);
  if (isWriteOff) {
    selectedWriteOffRowIds.add(String(item.rowId));
    saveAccumulatedWriteOffItems();
    updateWriteOffSelectedCounter();
  } else if (selectedWriteOffRowIds.has(String(item.rowId))) {
    selectedWriteOffRowIds.delete(String(item.rowId));
    saveAccumulatedWriteOffItems();
    updateWriteOffSelectedCounter();
  }

  recordUserEdit(item, {
    actionPlan: item.actionPlan,
    actionPlanUpdatedAt: nowIso,
    offeredPrice: clearedOfferPrice ? null : item.offeredPrice,
    clearancePrice: clearedOfferPrice ? null : item.clearancePrice,
    pricingUpdatedAt: item.pricingUpdatedAt,
    lastUpdated: nowIso
  });

  saveLocalExpiryData({ skipHeal: true });

  // Immediately push the Cross-PC Cloud Vault (for BOTH numeric & non-numeric rowIds!) so phones/other PCs receive it right away
  schedulePushExpiryEditsVaultToCloud(true);

  // In-place DOM update for zero-lag response (avoids expensive full-table re-rendering & never steals focus while typing)
  const safeRowId = String(rowId || '').trim();
  const rowEl = document.getElementById(`expiryRow_${safeRowId}`);
  if (rowEl && typeof rowEl.querySelector === 'function') {
    const actionPlanInput = rowEl.querySelector('input[list="actionPlanOptions"]');
    if (actionPlanInput && document.activeElement !== actionPlanInput && actionPlanInput.value !== getItemActionPlan(item)) {
      actionPlanInput.value = getItemActionPlan(item);
    }
    const savedBadge = rowEl.querySelector('.expiry-plan-saved-badge');
    if (savedBadge) {
      savedBadge.classList.remove('hidden');
      clearTimeout(savedBadge._hideTimer);
      savedBadge._hideTimer = setTimeout(() => savedBadge.classList.add('hidden'), 2200);
    }
  }

  if (typeof currentExplorerProductKey !== 'undefined' && currentExplorerProductKey && !document.getElementById('skuBatchExplorerModal')?.classList.contains('hidden')) {
    openSkuBatchExplorerModal(currentExplorerProductKey);
  }

  // Push to Google Sheets in parallel (zero-lag asynchronous background push)
  pushExpiryUpdateToSheets(item.rowId, item.quantity, item.status, item.expiryDate, {
    actionPlan: item.actionPlan,
    actionPlanUpdatedAt: nowIso,
    offeredPrice: clearedOfferPrice ? null : item.offeredPrice,
    clearancePrice: clearedOfferPrice ? null : item.clearancePrice
  }).catch(console.warn);

  // Only trigger modals on explicit commit (not mid-typing debounced oninput)
  if (!options || !options.fromInput) {
    // If user selected Clearance Promo (and didn't manually type a price inside the text), open the price tag modal for THIS exact item!
    if ((cleanVal.toLowerCase().includes('clearance') || cleanVal.toLowerCase().includes('promo')) && (!item.offeredPrice || !(m && m[1]))) {
      openClearancePriceTagModal(item);
    }

    // If user selected Write-Off / Dispose, trigger prompt banner with 1-click option to open form!
    if (isWriteOff) {
      showWriteOffActionPrompt(item);
    }
  }
}

async function markExpiryItemCleared(rowId, btnEl = null, ev = null) {
  if (ev) {
    try {
      ev.stopPropagation();
      ev.preventDefault();
    } catch (_) {}
  }

  // 1. Instant optimistic DOM removal (0ms visual feedback)
  const safeId = String(rowId || '').trim();
  const tr = btnEl?.closest('tr') ||
             (safeId ? document.getElementById(`expiryRow_${safeId}`) : null) ||
             (safeId ? document.querySelector(`[data-row-id="${safeId}"]`)?.closest('tr') : null);

  if (tr) {
    tr.style.transition = 'opacity 0.18s ease-out, transform 0.18s ease-out';
    tr.style.opacity = '0';
    tr.style.transform = 'translateX(24px)';
    setTimeout(() => {
      if (tr && tr.parentNode) tr.parentNode.removeChild(tr);
    }, 180);
  }

  const countEl = document.getElementById('expiryFilteredCount');
  if (countEl) {
    const curMatch = countEl.textContent.match(/^(\d+)/);
    if (curMatch) {
      const remaining = Math.max(0, parseInt(curMatch[1], 10) - 1);
      countEl.textContent = `${remaining} items`;
    }
  }

  const target = findExpiryItemById(rowId);
  if (!target) {
    console.warn('[markExpiryItemCleared] Item not found by ID:', rowId);
    return;
  }

  // 2. Race condition prevention: Pause background auto-polling for 15 seconds
  if (typeof window.pausePmgSyncPolling === 'function') {
    window.pausePmgSyncPolling(15000);
  }

  const session = typeof getSession === 'function' ? getSession() : null;
  const nowIso = new Date().toISOString();
  const userName = session?.displayName || localStorage.getItem('pmg_user_name') || 'Pharmacist';
  const targetKey = getExpiryItemKey(target);
  const targetServerKey = buildCanonicalServerItemKey(target);
  const targetIdStr = target.rowId !== undefined && target.rowId !== null ? String(target.rowId).trim() : '';

  const b = (target.branch || 'Kota Sentosa').trim().toUpperCase();
  const c = normalizeProductCode(target.itemCode);
  const d = normalizeProductDesc(target.itemDescription);
  const bt = normalizeBatchNumber(target.batchNumber);
  const expCanon = getCanonicalExpiryDate(target.expiryDate);
  const canonBatchKey = `${b}|${c ? 'C_' + c : 'D_' + d.slice(0, 30)}|${bt || 'NO_BATCH'}|${expCanon}`;
  const legacyBatchKey = (bt && bt !== 'N/A') ? bt : 'NO_BATCH';
  const poolingKey = getExpiryProductPoolingKey(target);

  removeReactivatedExpiryKeysForItem(target);
  beginClearedKeysBatch();
  try {
    // Add all canonical representations to persistent tombstones
    if (targetIdStr && targetIdStr !== 'undefined' && targetIdStr !== 'null') {
      addClearedExpiryKey(`ROW_${targetIdStr}`);
      addClearedExpiryKey(targetIdStr);
    }
    if (targetKey) addClearedExpiryKey(targetKey);
    if (targetServerKey) addClearedExpiryKey(targetServerKey);
    if (canonBatchKey) addClearedExpiryKey(canonBatchKey);
    if (c && c !== 'N/A') addClearedExpiryKey(`${b}|${c}|${legacyBatchKey}`);
    if (poolingKey) addClearedExpiryKey(`${poolingKey}|${bt || 'NO_BATCH'}|${expCanon}`);

    // Mark matching rows with same rowId OR same exact product batch as cleared
    expiryItems.forEach(it => {
      if (!it) return;
      const itIdStr = it.rowId !== undefined && it.rowId !== null ? String(it.rowId).trim() : '';
      const isSameId = targetIdStr && targetIdStr !== 'undefined' && itIdStr === targetIdStr;
      const isSameKey = targetKey && (getExpiryItemKey(it) === targetKey);
      const itCanonBatchKey = `${(it.branch || 'Kota Sentosa').trim().toUpperCase()}|${normalizeProductCode(it.itemCode) ? 'C_' + normalizeProductCode(it.itemCode) : 'D_' + normalizeProductDesc(it.itemDescription).slice(0, 30)}|${normalizeBatchNumber(it.batchNumber) || 'NO_BATCH'}|${getCanonicalExpiryDate(it.expiryDate)}`;
      const isSameBatch = canonBatchKey && (itCanonBatchKey === canonBatchKey);

      if (isSameId || isSameKey || isSameBatch) {
        it.status = 'DONE';
        it.quantity = 0;
        it.remainingQty = 0;
        it.clearedAt = nowIso;
        it.lastUpdated = nowIso;
        it.updatedBy = userName;
        if (itIdStr && itIdStr !== 'undefined' && itIdStr !== 'null') {
          addClearedExpiryKey(`ROW_${itIdStr}`);
          addClearedExpiryKey(itIdStr);
          selectedWriteOffRowIds.delete(itIdStr);
        }
      }
    });
  } finally {
    endClearedKeysBatch();
  }

  recordUserEdit(target, {
    status: 'DONE',
    quantity: 0,
    clearedAt: nowIso,
    lastUpdated: nowIso
  });

  if (targetIdStr) {
    selectedWriteOffRowIds.delete(targetIdStr);
  }
  saveAccumulatedWriteOffItems();
  updateWriteOffSelectedCounter();

  saveLocalExpiryData({ skipHeal: true });
  schedulePushExpiryEditsVaultToCloud(true);
  renderExpiryUI();

  if (typeof currentExplorerProductKey !== 'undefined' && currentExplorerProductKey && !document.getElementById('skuBatchExplorerModal')?.classList.contains('hidden')) {
    openSkuBatchExplorerModal(currentExplorerProductKey);
  }

  // Instant notification — never block UI with network calls
  showExpiryToast(`✅ Marked ${target.itemDescription || target.itemCode} as Done Clear!`);

  // 4. Persist to connected Google Sheet in background
  try {
    pushExpiryUpdateToSheets(target.rowId, 0, 'DONE', target.expiryDate, {
      branch: target.branch,
      itemCode: target.itemCode,
      itemDescription: target.itemDescription,
      batchNumber: target.batchNumber
    }).catch(err => {
      console.warn('[markExpiryItemCleared] Cloud sheet sync in background:', err);
    });
  } catch (err) {
    console.warn('[markExpiryItemCleared] Cloud sheet notice:', err);
  }
}
window.markExpiryItemCleared = markExpiryItemCleared;

async function reactivateExpiryItem(rowId) {
  const item = findExpiryItemById(rowId);
  if (!item) return;

  const qtyStr = prompt(`Enter restored quantity for ${item.itemDescription || item.itemCode}:`, '1');
  const qty = parseFloat(qtyStr);
  if (isNaN(qty) || qty <= 0) return;

  if (typeof window.pausePmgSyncPolling === 'function') {
    window.pausePmgSyncPolling(5000);
  }

  const session = typeof getSession === 'function' ? getSession() : null;
  const nowIso = new Date().toISOString();

  // Remove from cleared tombstone (single flush) and record reactivation timestamp so older cloud tombstones never re-clear it
  recordReactivatedExpiryKeysForItem(item, nowIso);
  beginClearedKeysBatch();
  try {
    getCanonicalKeysForExpiryItem(item).forEach(k => removeClearedExpiryKey(k));
    if (item.itemCode) removeClearedExpiryKey(item.itemCode);
    if (item.rowId) removeClearedExpiryKey(`ROW_${item.rowId}`);
    const itemKey = getExpiryItemKey(item);
    if (itemKey) removeClearedExpiryKey(itemKey);
    const serverKey = buildCanonicalServerItemKey(item);
    if (serverKey) removeClearedExpiryKey(serverKey);
  } finally {
    endClearedKeysBatch();
  }

  item.status = 'Active';
  item.quantity = qty;
  item.remainingQty = qty;
  delete item.clearedAt;
  item.lastUpdated = nowIso;
  item.updatedBy = session?.displayName || localStorage.getItem('pmg_user_name') || 'Pharmacist';

  recordUserEdit(item, {
    quantity: qty,
    status: 'Active',
    lastUpdated: nowIso
  });
  saveLocalExpiryData({ skipHeal: true });
  schedulePushExpiryEditsVaultToCloud(true);
  renderExpiryUI();

  if (typeof currentExplorerProductKey !== 'undefined' && currentExplorerProductKey && !document.getElementById('skuBatchExplorerModal')?.classList.contains('hidden')) {
    openSkuBatchExplorerModal(currentExplorerProductKey);
  }
  const syncedOk = await pushExpiryUpdateToSheets(item.rowId, item.quantity, 'Active', item.expiryDate);
  if (syncedOk) {
    showExpiryToast(`Restored item with quantity ${qty}.`);
  }
}

function openEditExpiryItemModal(rowId) {
  const item = findExpiryItemById(rowId);
  if (!item) return;

  const modal = document.getElementById('expiryEditModal');
  if (!modal) return;

  const editRowId = document.getElementById('editRowId');
  const editBranch = document.getElementById('editBranch');
  const editItemCode = document.getElementById('editItemCode');
  const editItemDesc = document.getElementById('editItemDesc');
  const editBatch = document.getElementById('editBatch');
  const editQty = document.getElementById('editQty');
  const editExpiry = document.getElementById('editExpiry');

  if (editRowId) editRowId.value = item.rowId;
  if (editBranch) editBranch.value = item.branch || 'Kota Sentosa';
  if (editItemCode) editItemCode.value = item.itemCode || '';
  if (editItemDesc) editItemDesc.value = item.itemDescription || '';
  if (editBatch) editBatch.value = item.batchNumber || '';
  if (editQty) editQty.value = item.quantity;
  if (editExpiry) editExpiry.value = formatExpiryDateDisplay(item.expiryDate);

  const editActionPlan = document.getElementById('editActionPlan');
  const editOfferedPrice = document.getElementById('editOfferedPrice');
  if (editActionPlan) editActionPlan.value = getItemActionPlan(item) || '';
  if (editOfferedPrice) editOfferedPrice.value = item.offeredPrice !== undefined ? item.offeredPrice : '';

  modal.classList.remove('hidden');
}

function closeEditExpiryItemModal() {
  const modal = document.getElementById('expiryEditModal');
  if (modal) modal.classList.add('hidden');
}

async function handleEditExpiryItemSubmit(e) {
  e.preventDefault();
  const rowId = document.getElementById('editRowId')?.value;
  const item = findExpiryItemById(rowId);
  if (!item) return;

  const branch = document.getElementById('editBranch')?.value;
  const itemCode = document.getElementById('editItemCode')?.value.trim();
  const itemDescription = document.getElementById('editItemDesc')?.value.trim();
  const batchNumber = document.getElementById('editBatch')?.value.trim();
  const qtyVal = parseFloat(document.getElementById('editQty')?.value);
  const expiryRaw = document.getElementById('editExpiry')?.value.trim();

  const actionPlanVal = document.getElementById('editActionPlan')?.value.trim();
  const offeredPriceRaw = document.getElementById('editOfferedPrice')?.value.trim();
  const offeredPriceVal = parseFloat(offeredPriceRaw);

  const parsed = parseExpiryDate(expiryRaw);
  if (!parsed) {
    alert(`⚠️ Invalid expiry date "${expiryRaw}". Please enter a valid date (e.g. DD/MM/YYYY, MM/YYYY, or MM/YY).`);
    return;
  }

  const session = typeof getSession === 'function' ? getSession() : null;
  const nowIso = new Date().toISOString();

  if (typeof window.pausePmgSyncPolling === 'function') {
    window.pausePmgSyncPolling(25000);
  }

  const prevItemKey = buildCanonicalServerItemKey(item);
  const prevItemCode = item.itemCode || '';
  const prevExpiryDate = formatExpiryDateDisplay(item.expiryDate);

  const formattedDate = formatExpiryDateDisplay(parsed);
  item.branch = branch;
  item.itemCode = itemCode;
  item.itemDescription = itemDescription;
  item.batchNumber = batchNumber;
  item.quantity = isNaN(qtyVal) ? item.quantity : qtyVal;
  item.remainingQty = item.quantity;
  item.expiryDate = formattedDate;

  if (actionPlanVal !== undefined) {
    item.actionPlan = actionPlanVal;
    item.actionPlanUpdatedAt = nowIso;
    if (isWriteOffActionPlan(actionPlanVal)) {
      selectedWriteOffRowIds.add(String(item.rowId));
      saveAccumulatedWriteOffItems();
      updateWriteOffSelectedCounter();
      showWriteOffActionPrompt(item);
    } else if (selectedWriteOffRowIds.has(String(item.rowId))) {
      selectedWriteOffRowIds.delete(String(item.rowId));
      saveAccumulatedWriteOffItems();
      updateWriteOffSelectedCounter();
    }
  }
  let clearedOfferPrice = false;
  if (!isNaN(offeredPriceVal) && offeredPriceVal >= 0) {
    item.offeredPrice = offeredPriceVal;
    item.clearancePrice = offeredPriceVal;
    item.pricingUpdatedAt = nowIso;
    item.actionPlanUpdatedAt = nowIso;
    if (!item.actionPlan || item.actionPlan.toLowerCase().includes('clearance') || item.actionPlan.toLowerCase().includes('promo')) {
      item.actionPlan = `Clearance Promo (Offer: RM ${offeredPriceVal.toFixed(2)})`;
    }
  } else if (offeredPriceRaw === '') {
    delete item.offeredPrice;
    delete item.clearancePrice;
    item.pricingUpdatedAt = nowIso;
    item.actionPlanUpdatedAt = nowIso;
    clearedOfferPrice = true;
  }

  if (item.quantity === 0) {
    item.status = 'DONE';
    item.remainingQty = 0;
    item.clearedAt = nowIso;
    removeReactivatedExpiryKeysForItem(item);
    beginClearedKeysBatch();
    try {
      const k = getExpiryItemKey(item);
      if (k) addClearedExpiryKey(k);
      const sk = buildCanonicalServerItemKey(item);
      if (sk) addClearedExpiryKey(sk);
      if (item.rowId) addClearedExpiryKey(`ROW_${item.rowId}`);
    } finally {
      endClearedKeysBatch();
    }
  } else if ((item.status === 'Cleared' || item.status === 'DONE' || item.status === 'COMPLETED') && item.quantity > 0) {
    item.status = 'Active';
    delete item.clearedAt;
    recordReactivatedExpiryKeysForItem(item, nowIso);
    beginClearedKeysBatch();
    try {
      getCanonicalKeysForExpiryItem(item).forEach(k => removeClearedExpiryKey(k));
      const k = getExpiryItemKey(item);
      if (k) removeClearedExpiryKey(k);
      const sk = buildCanonicalServerItemKey(item);
      if (sk) removeClearedExpiryKey(sk);
      if (item.rowId) removeClearedExpiryKey(`ROW_${item.rowId}`);
    } finally {
      endClearedKeysBatch();
    }
  }
  item.lastUpdated = nowIso;
  item.updatedBy = session?.displayName || localStorage.getItem('pmg_user_name') || 'Pharmacist';

  recordUserEdit(item, {
    actionPlan: item.actionPlan,
    actionPlanUpdatedAt: item.actionPlanUpdatedAt,
    expiryDate: item.expiryDate,
    prevExpiryDate,
    quantity: item.quantity,
    status: item.status,
    offeredPrice: clearedOfferPrice ? null : item.offeredPrice,
    clearancePrice: clearedOfferPrice ? null : item.clearancePrice,
    pricingUpdatedAt: item.pricingUpdatedAt,
    lastUpdated: nowIso
  });
  saveLocalExpiryData({ skipHeal: true });
  schedulePushExpiryEditsVaultToCloud(true);
  renderExpiryUI();

  if (typeof currentExplorerProductKey !== 'undefined' && currentExplorerProductKey && !document.getElementById('skuBatchExplorerModal')?.classList.contains('hidden')) {
    openSkuBatchExplorerModal(currentExplorerProductKey);
  }
  closeEditExpiryItemModal();

  pushExpiryUpdateToSheets(item.rowId, item.quantity, item.status, item.expiryDate, {
    branch: item.branch,
    itemCode: item.itemCode,
    itemDescription: item.itemDescription,
    batchNumber: item.batchNumber,
    actionPlan: item.actionPlan,
    actionPlanUpdatedAt: item.actionPlanUpdatedAt,
    offeredPrice: clearedOfferPrice ? null : item.offeredPrice,
    clearancePrice: clearedOfferPrice ? null : item.clearancePrice,
    prevItemKey,
    prevItemCode,
    prevExpiryDate
  }).catch(console.warn);

  showExpiryToast(`✅ Saved changes for ${item.itemDescription || item.itemCode}`);
}

// ─── ATTRACTIVE CLEARANCE PRICE TAG & PROMO LABEL ENGINE ──────────────────────
let activePriceTagItem = null;

function generateBarcodeSvg(code, height = 11) {
  const safeCode = String(code || '100000').replace(/[^a-zA-Z0-9]/g, '') || '100000';
  let bars = `<rect width="2" height="${height}" x="0" fill="#000" /><rect width="1" height="${height}" x="4" fill="#000" />`;
  let x = 7;
  for (let i = 0; i < safeCode.length; i++) {
    const c = safeCode.charCodeAt(i);
    const w1 = (c % 3) + 1;
    const w2 = ((c >> 1) % 2) + 1;
    bars += `<rect width="${w1}" height="${height}" x="${x}" fill="#000" />`;
    x += w1 + ((c % 2) + 1);
    bars += `<rect width="${w2}" height="${height}" x="${x}" fill="#000" />`;
    x += w2 + 2;
  }
  bars += `<rect width="2" height="${height}" x="${x}" fill="#000" /><rect width="1" height="${height}" x="${x + 4}" fill="#000" />`;
  const totalW = x + 6;
  return `<svg viewBox="0 0 ${totalW} ${height}" style="width: 100%; height: ${height}px; display: block;" preserveAspectRatio="none">${bars}</svg>`;
}

function renderSinglePriceTagMarkup(item, opts = {}) {
  const theme = opts.theme || 'flame';
  const banner = opts.banner || '🔥 CLEARANCE SALE';
  const size = opts.size || 'compact'; // 'compact', 'medium', 'shelf', 'mini'
  const offeredPrice = parseFloat(opts.offeredPrice !== undefined ? opts.offeredPrice : (item?.offeredPrice || 0));
  const normalPrice = parseFloat(opts.normalPrice !== undefined ? opts.normalPrice : (item?.normalPrice || 0));
  const footerNote = opts.footerNote !== undefined ? opts.footerNote : '* While Stocks Last · Short Expiry Deal';
  const showBarcode = opts.showBarcode !== undefined ? Boolean(opts.showBarcode) : true;
  const forPrint = Boolean(opts.forPrint);

  const branch = (item?.branch || 'Kota Sentosa').toUpperCase();
  const sku = item?.itemCode || 'N/A';
  const batch = item?.batchNumber || 'N/A';
  const expiry = formatExpiryDateDisplay(item?.expiryDate || 'N/A');
  const desc = (item?.itemDescription || `ITEM CODE: ${sku}`).trim();

  // Price formatting
  const priceFormatted = offeredPrice > 0 ? offeredPrice.toFixed(2) : '0.00';
  const priceParts = priceFormatted.split('.');
  const wholePart = priceParts[0];
  const decimalPart = priceParts[1] || '00';

  // Discount calculation
  let hasDiscount = (normalPrice > offeredPrice && offeredPrice > 0);
  let discountPct = hasDiscount ? Math.round(((normalPrice - offeredPrice) / normalPrice) * 100) : 0;

  // Sizing definitions in exact mm for print, px for screen
  let widthCss = '240px';
  let heightCss = '168px';
  let bannerFontSize = '10.5px';
  let titleFontSize = '9px';
  let priceMainFontSize = '24px';
  let barcodeHeight = 10;

  if (size === 'medium') {
    // 70mm x 45mm (Shelf Tag)
    widthCss = forPrint ? '70mm' : '290px';
    heightCss = forPrint ? '45mm' : '190px';
    bannerFontSize = forPrint ? '9.5pt' : '12px';
    titleFontSize = forPrint ? '8pt' : '10.5px';
    priceMainFontSize = forPrint ? '25pt' : '30px';
    barcodeHeight = 12;
  } else if (size === 'shelf') {
    // 90mm x 55mm (Large Display / Gondola Talker)
    widthCss = forPrint ? '90mm' : '350px';
    heightCss = forPrint ? '55mm' : '215px';
    bannerFontSize = forPrint ? '11.5pt' : '14px';
    titleFontSize = forPrint ? '9.5pt' : '12px';
    priceMainFontSize = forPrint ? '30pt' : '36px';
    barcodeHeight = 14;
  } else if (size === 'mini') {
    // 40mm x 25mm (Mini Box / Tube)
    widthCss = forPrint ? '40mm' : '190px';
    heightCss = forPrint ? '25mm' : '125px';
    bannerFontSize = forPrint ? '6.5pt' : '8.5px';
    titleFontSize = forPrint ? '6pt' : '8px';
    priceMainFontSize = forPrint ? '16pt' : '19px';
    barcodeHeight = 8;
  } else {
    // compact: 50mm x 35mm (Standard Box Sticker)
    widthCss = forPrint ? '50mm' : '240px';
    heightCss = forPrint ? '35mm' : '168px';
    bannerFontSize = forPrint ? '7.5pt' : '10.5px';
    titleFontSize = forPrint ? '6.8pt' : '9px';
    priceMainFontSize = forPrint ? '19pt' : '24px';
    barcodeHeight = 10;
  }

  // Theme palettes
  let borderColor = '#b91c1c';
  let bannerBg = 'linear-gradient(135deg, #dc2626 0%, #991b1b 100%)';
  let bannerColor = '#ffffff';
  let bannerBorder = '#f59e0b';
  let metaBg = '#fef2f2';
  let metaColor = '#991b1b';
  let cardBg = '#ffffff';
  let titleColor = '#111827';
  let expiryBg = '#fee2e2';
  let expiryColor = '#b91c1c';
  let expiryBorder = '#fca5a5';
  let priceBoxBg = '#fef3c7';
  let priceBoxBorder = '#f59e0b';
  let priceColor = '#b91c1c';
  let tagShadow = forPrint ? 'none' : '0 4px 6px -1px rgba(0,0,0,0.1), 0 2px 4px -2px rgba(0,0,0,0.1)';

  if (theme === 'pmg') {
    borderColor = '#047857';
    bannerBg = 'linear-gradient(135deg, #059669 0%, #065f46 100%)';
    bannerColor = '#ffffff';
    bannerBorder = '#10b981';
    metaBg = '#ecfdf5';
    metaColor = '#065f46';
    cardBg = '#ffffff';
    titleColor = '#0f172a';
    expiryBg = '#ecfdf5';
    expiryColor = '#047857';
    expiryBorder = '#a7f3d0';
    priceBoxBg = '#f0fdf4';
    priceBoxBorder = '#10b981';
    priceColor = '#047857';
  } else if (theme === 'neon') {
    borderColor = '#000000';
    bannerBg = '#000000';
    bannerColor = '#fef08a';
    bannerBorder = '#dc2626';
    metaBg = '#dc2626';
    metaColor = '#ffffff';
    cardBg = '#fef08a';
    titleColor = '#000000';
    expiryBg = '#000000';
    expiryColor = '#ffffff';
    expiryBorder = '#000000';
    priceBoxBg = '#ffffff';
    priceBoxBorder = '#000000';
    priceColor = '#dc2626';
  } else if (theme === 'mono') {
    borderColor = '#111827';
    bannerBg = '#111827';
    bannerColor = '#ffffff';
    bannerBorder = '#374151';
    metaBg = '#f3f4f6';
    metaColor = '#111827';
    cardBg = '#ffffff';
    titleColor = '#000000';
    expiryBg = '#111827';
    expiryColor = '#ffffff';
    expiryBorder = '#111827';
    priceBoxBg = '#f9fafb';
    priceBoxBorder = '#111827';
    priceColor = '#000000';
  }

  // Discount badge markup
  let discountMarkup = '';
  if (hasDiscount) {
    discountMarkup = `
      <div style="display: flex; flex-direction: column; align-items: flex-start; justify-content: center; gap: 0.5px;">
        <span style="font-size: ${size === 'mini' ? '5.5pt' : '7pt'}; font-weight: 700; color: #6b7280; text-decoration: line-through; line-height: 1;">WAS RM ${normalPrice.toFixed(2)}</span>
        <span style="background: ${theme === 'neon' ? '#000000' : '#dc2626'}; color: #ffffff; font-weight: 900; font-size: ${size === 'mini' ? '5.5pt' : '7pt'}; padding: 0.5px 3.5px; border-radius: 2px; letter-spacing: 0.2px; line-height: 1.1;">SAVE ${discountPct}%</span>
      </div>
    `;
  } else {
    discountMarkup = `
      <span style="font-size: ${size === 'mini' ? '6pt' : '7.5pt'}; font-weight: 900; color: ${priceColor}; text-transform: uppercase; letter-spacing: 0.3px; line-height: 1.1;">
        ★ SPECIAL OFFER
      </span>
    `;
  }

  // Barcode / Footer row
  let bottomMarkup = '';
  if (showBarcode && size !== 'mini') {
    bottomMarkup = `
      <div style="margin-top: 1px; display: flex; flex-direction: column; align-items: center; justify-content: center; flex-shrink: 0;">
        ${generateBarcodeSvg(sku, barcodeHeight)}
        <div style="font-size: 5.5pt; font-family: monospace; font-weight: 700; color: #4b5563; line-height: 1; letter-spacing: 0.5px; margin-top: 0.5px;">* ${escHtml(sku)} *</div>
      </div>
    `;
  } else if (footerNote && size !== 'mini') {
    bottomMarkup = `
      <div style="font-size: 6pt; color: #6b7280; text-align: center; font-style: italic; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; line-height: 1.1; margin-top: 1px; flex-shrink: 0;">
        ${escHtml(footerNote)}
      </div>
    `;
  }

  return `
    <div class="pmg-price-tag-card" style="width: ${widthCss}; height: ${heightCss}; box-sizing: border-box; background: ${cardBg}; border: 1.5px solid ${borderColor}; border-radius: 5px; overflow: hidden; display: flex; flex-direction: column; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; box-shadow: ${tagShadow}; position: relative; justify-content: space-between;">
      
      <!-- Top Banner Header -->
      <div style="background: ${bannerBg}; color: ${bannerColor}; padding: ${size === 'mini' ? '1.5px 3px' : '2px 4px'}; text-align: center; font-weight: 900; font-size: ${bannerFontSize}; letter-spacing: 0.5px; text-transform: uppercase; border-bottom: 1.5px solid ${bannerBorder}; line-height: 1.1; flex-shrink: 0;">
        ${escHtml(banner)}
      </div>

      <!-- Main Sticker Core -->
      <div style="padding: ${size === 'mini' ? '1.5px 3px' : '2px 4px'}; flex: 1; display: flex; flex-direction: column; justify-content: space-between; min-height: 0; box-sizing: border-box;">
        
        <!-- Store & Expiry Compact Strip -->
        <div style="display: flex; align-items: center; justify-content: space-between; font-size: ${size === 'mini' ? '5.5pt' : '6.5pt'}; font-weight: 700; background: ${metaBg}; color: ${metaColor}; padding: 1px 3px; border-radius: 3px; margin-bottom: 1px; flex-shrink: 0; line-height: 1.1;">
          <span style="white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 60%;">PMG · ${escHtml(branch)}</span>
          <span style="background: ${expiryBg}; color: ${expiryColor}; border: 0.5px solid ${expiryBorder}; padding: 0.5px 2.5px; border-radius: 2px; font-weight: 900; white-space: nowrap;">EXP: ${escHtml(expiry)}</span>
        </div>

        <!-- Product Name & SKU -->
        <div style="flex-shrink: 0; margin-bottom: 1px;">
          <div style="font-size: ${titleFontSize}; font-weight: 800; color: ${titleColor}; line-height: 1.15; text-transform: uppercase; max-height: ${size === 'mini' ? '11px' : '21px'}; overflow: hidden; display: -webkit-box; -webkit-line-clamp: ${size === 'mini' ? '1' : '2'}; -webkit-box-orient: vertical;" title="${escHtml(desc)}">
            ${escHtml(desc)}
          </div>
          <div style="font-size: ${size === 'mini' ? '5pt' : '6pt'}; font-family: monospace; font-weight: 700; color: #6b7280; line-height: 1; margin-top: 0.5px;">
            SKU: ${escHtml(sku)} ${batch && batch !== 'N/A' ? `· B: ${escHtml(batch)}` : ''}
          </div>
        </div>

        <!-- Eye-Catching HERO Promotional Price Box -->
        <div style="background: ${priceBoxBg}; border: 1.5px solid ${priceBoxBorder}; border-radius: 4px; padding: ${size === 'mini' ? '1px 3px' : '2px 5px'}; display: flex; align-items: center; justify-content: space-between; flex-shrink: 0; margin: 1px 0;">
          <div style="display: flex; align-items: center; gap: 2px;">
            ${discountMarkup}
          </div>
          <div style="display: flex; align-items: baseline; justify-content: flex-end; color: ${priceColor};">
            <span style="font-size: ${size === 'mini' ? '8pt' : '10pt'}; font-weight: 900; margin-right: 1px; line-height: 1;">RM</span>
            <span style="font-size: ${priceMainFontSize}; font-weight: 950; line-height: 0.95; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif;">${wholePart}</span>
            <span style="font-size: ${size === 'mini' ? '8pt' : '11pt'}; font-weight: 900; line-height: 1;">.${decimalPart}</span>
          </div>
        </div>

        <!-- Vector Barcode or Footer -->
        ${bottomMarkup}

      </div>
    </div>
  `;
}

function openClearancePriceTagModal(rowId) {
  const item = (rowId && typeof rowId === 'object') ? rowId : findExpiryItemById(rowId);
  if (!item) return;
  activePriceTagItem = item;

  const modal = document.getElementById('clearancePriceTagModal');
  if (!modal) return;

  // Populate item details
  const bBadge = document.getElementById('tagModalBranchBadge');
  const iDesc = document.getElementById('tagModalItemDesc');
  const iCode = document.getElementById('tagModalItemCode');
  const iBatch = document.getElementById('tagModalBatch');
  const iExp = document.getElementById('tagModalExpiryPill');
  const iQty = document.getElementById('tagModalStockQty');

  if (bBadge) bBadge.textContent = item.branch || 'Kota Sentosa';
  if (iDesc) iDesc.textContent = item.itemDescription || item.itemCode || 'Product';
  if (iCode) iCode.textContent = item.itemCode || 'N/A';
  if (iBatch) iBatch.textContent = item.batchNumber || 'N/A';
  if (iExp) iExp.textContent = 'EXP: ' + formatExpiryDateDisplay(item.expiryDate);
  if (iQty) iQty.textContent = item.quantity || '0';

  // Populate inputs
  const offInput = document.getElementById('tagOfferedPrice');
  const normInput = document.getElementById('tagNormalPrice');
  const themeSel = document.getElementById('tagThemeSelect');
  const sizeSel = document.getElementById('tagSizeSelect');
  const printTargetSel = document.getElementById('tagPrintTargetSelect');
  const copiesInput = document.getElementById('tagCopiesInput');
  const noteInput = document.getElementById('tagFooterNoteInput');
  const bannerSel = document.getElementById('tagBannerSelect');

  let initialOffered = item.offeredPrice !== undefined ? item.offeredPrice : (item.clearancePrice !== undefined ? item.clearancePrice : '');
  if (initialOffered === '' && item.actionPlan) {
    const m = String(item.actionPlan).match(/offer:\s*rm\s*([\d.]+)/i) || String(item.actionPlan).match(/rm\s*([\d.]+)/i);
    if (m && m[1]) initialOffered = m[1];
  }
  if (offInput) offInput.value = initialOffered;
  if (normInput) normInput.value = item.normalPrice !== undefined ? item.normalPrice : '';
  if (themeSel) themeSel.value = item.tagTheme || 'flame';
  if (sizeSel) sizeSel.value = item.tagSize || 'compact';
  if (printTargetSel) printTargetSel.value = item.tagPrintTarget || 'a4';
  if (copiesInput) copiesInput.value = item.quantity && item.quantity > 0 ? item.quantity : 1;
  if (noteInput) noteInput.value = item.promoRemark || '* While Stocks Last · Short Expiry Deal';
  if (bannerSel && item.promoBanner) bannerSel.value = item.promoBanner;

  updatePriceTagLivePreview();
  modal.classList.remove('hidden');

  setTimeout(() => {
    if (offInput) {
      offInput.focus();
      if (!offInput.value) offInput.select?.();
    }
  }, 100);
}

function closeClearancePriceTagModal() {
  const modal = document.getElementById('clearancePriceTagModal');
  if (modal) modal.classList.add('hidden');
}

function updatePriceTagLivePreview() {
  if (!activePriceTagItem) return;

  const container = document.getElementById('priceTagLiveContainer');
  if (!container) return;

  const offPriceVal = parseFloat(document.getElementById('tagOfferedPrice')?.value) || 0;
  const normPriceVal = parseFloat(document.getElementById('tagNormalPrice')?.value) || 0;
  const theme = document.getElementById('tagThemeSelect')?.value || 'flame';
  const size = document.getElementById('tagSizeSelect')?.value || 'compact';
  const printTarget = document.getElementById('tagPrintTargetSelect')?.value || 'a4';
  const banner = document.getElementById('tagBannerSelect')?.value || '🔥 CLEARANCE SALE';
  const footerNote = document.getElementById('tagFooterNoteInput')?.value || '* While Stocks Last · Short Expiry Deal';
  const showBarcode = false;

  // Discount preview badge on left panel
  const discPill = document.getElementById('tagDiscountPillPreview');
  const discText = document.getElementById('tagDiscountText');
  if (discPill && discText) {
    if (normPriceVal > offPriceVal && offPriceVal > 0) {
      const pct = Math.round(((normPriceVal - offPriceVal) / normPriceVal) * 100);
      const saveAmt = (normPriceVal - offPriceVal).toFixed(2);
      discText.textContent = `Save ${pct}% (RM ${saveAmt})`;
      discPill.classList.remove('hidden');
    } else {
      discPill.classList.add('hidden');
    }
  }

  // Size indicator badge
  const sizeBadge = document.getElementById('tagSizeBadge');
  if (sizeBadge) {
    let dimStr = '50mm × 35mm';
    if (size === 'medium') dimStr = '70mm × 45mm';
    else if (size === 'shelf') dimStr = '90mm × 55mm';
    else if (size === 'mini') dimStr = '40mm × 25mm';

    const targetStr = printTarget === 'thermal' ? '🏷️ Thermal Roll' : '📄 A4 Sheet Grid (✂ Cut Guides)';
    sizeBadge.textContent = `${dimStr} · ${targetStr}`;
  }

  // Render sticker preview
  container.innerHTML = renderSinglePriceTagMarkup(activePriceTagItem, {
    theme,
    banner,
    size,
    offeredPrice: offPriceVal,
    normalPrice: normPriceVal,
    footerNote,
    showBarcode,
    forPrint: false,
    printTarget
  });
}

function quickRoundOfferPrice(mode) {
  const offInput = document.getElementById('tagOfferedPrice');
  if (!offInput) return;
  let val = parseFloat(offInput.value);
  if (isNaN(val) || val <= 0) val = 10;

  if (mode === 'round') {
    val = Math.round(val);
  } else if (mode === '90') {
    val = Math.floor(val) + 0.90;
  } else if (mode === '50') {
    val = Math.floor(val) + 0.50;
  }
  offInput.value = val.toFixed(2);
  updatePriceTagLivePreview();
}

function setTagCopiesToStock() {
  const copiesInput = document.getElementById('tagCopiesInput');
  if (copiesInput && activePriceTagItem) {
    copiesInput.value = activePriceTagItem.quantity && activePriceTagItem.quantity > 0 ? activePriceTagItem.quantity : 1;
    showExpiryToast(`📦 Print copies set to match stock: ${copiesInput.value} unit(s)`);
  }
}

function fillA4SheetCopies() {
  const copiesInput = document.getElementById('tagCopiesInput');
  if (!copiesInput) return;
  const size = document.getElementById('tagSizeSelect')?.value || 'compact';
  let sheetCount = 18;
  if (size === 'medium') sheetCount = 10;
  else if (size === 'shelf') sheetCount = 8;
  else if (size === 'mini') sheetCount = 24;

  copiesInput.value = sheetCount;
  showExpiryToast(`📄 Set to ${sheetCount} copies to fill a complete A4 sheet!`);
}

function saveClearancePriceTag(silent = false) {
  if (!activePriceTagItem) return false;

  const offInput = document.getElementById('tagOfferedPrice');
  const offeredPrice = parseFloat(offInput?.value);

  if (isNaN(offeredPrice) || offeredPrice <= 0) {
    if (!silent) alert('Please enter a valid offered clearance price (RM).');
    return false;
  }

  // 1. Race condition prevention: Pause background auto-polling for 25 seconds
  if (typeof window.pausePmgSyncPolling === 'function') {
    window.pausePmgSyncPolling(25000);
  }

  const normalPrice = parseFloat(document.getElementById('tagNormalPrice')?.value) || null;
  const theme = document.getElementById('tagThemeSelect')?.value || 'flame';
  const size = document.getElementById('tagSizeSelect')?.value || 'compact';
  const printTarget = document.getElementById('tagPrintTargetSelect')?.value || 'a4';
  const banner = document.getElementById('tagBannerSelect')?.value || '🔥 CLEARANCE SALE';
  const footerNote = document.getElementById('tagFooterNoteInput')?.value || '';
  const nowIso = new Date().toISOString();
  const session = typeof getSession === 'function' ? getSession() : null;
  const updatedBy = session?.displayName || localStorage.getItem('pmg_user_name') || 'Pharmacist';
  const formattedPlan = `Clearance Promo (Offer: RM ${offeredPrice.toFixed(2)})`;

  // Ensure activePriceTagItem has a valid unique rowId
  if (!activePriceTagItem.rowId || String(activePriceTagItem.rowId).trim() === '' || String(activePriceTagItem.rowId).trim() === 'undefined') {
    activePriceTagItem.rowId = getExpiryRowUid(activePriceTagItem, Date.now());
  }
  const targetId = String(activePriceTagItem.rowId).trim();
  const targetKey = getExpiryItemKey(activePriceTagItem);

  // Update active item reference
  activePriceTagItem.offeredPrice = offeredPrice;
  activePriceTagItem.clearancePrice = offeredPrice;
  if (normalPrice) activePriceTagItem.normalPrice = normalPrice;
  else delete activePriceTagItem.normalPrice;
  activePriceTagItem.actionPlan = formattedPlan;
  activePriceTagItem.tagTheme = theme;
  activePriceTagItem.tagSize = size;
  activePriceTagItem.tagPrintTarget = printTarget;
  activePriceTagItem.promoBanner = banner;
  activePriceTagItem.promoRemark = footerNote;
  activePriceTagItem.showBarcode = false;
  activePriceTagItem.pricingUpdatedAt = nowIso;
  activePriceTagItem.actionPlanUpdatedAt = nowIso;
  activePriceTagItem.lastUpdated = nowIso;
  activePriceTagItem.updatedBy = updatedBy;

  beginUserEditsBatch();
  try {
    recordUserEdit(activePriceTagItem, {
      actionPlan: formattedPlan,
      actionPlanUpdatedAt: nowIso,
      offeredPrice: offeredPrice,
      clearancePrice: offeredPrice,
      normalPrice: normalPrice,
      pricingUpdatedAt: nowIso,
      lastUpdated: nowIso,
      tagTheme: theme,
      tagSize: size,
      promoBanner: banner,
      promoRemark: footerNote
    });

    // Also update any exact matching row (same unique rowId OR same exact branch + itemCode + batch + expiryDate)
    if (Array.isArray(expiryItems)) {
      expiryItems.forEach(it => {
        if (!it) return;
        const itId = (it.rowId !== undefined && it.rowId !== null) ? String(it.rowId).trim() : '';
        const isSameId = Boolean(targetId && targetId !== 'undefined' && itId === targetId);
        const isSameItem = Boolean(targetKey && getExpiryItemKey(it) === targetKey);
        if (it === activePriceTagItem || isSameId || isSameItem) {
          it.offeredPrice = offeredPrice;
          it.clearancePrice = offeredPrice;
          if (normalPrice) it.normalPrice = normalPrice;
          else delete it.normalPrice;
          it.actionPlan = formattedPlan;
          it.tagTheme = theme;
          it.tagSize = size;
          it.tagPrintTarget = printTarget;
          it.promoBanner = banner;
          it.promoRemark = footerNote;
          it.showBarcode = false;
          it.pricingUpdatedAt = nowIso;
          it.actionPlanUpdatedAt = nowIso;
          it.lastUpdated = nowIso;
          it.updatedBy = updatedBy;
          recordUserEdit(it, {
            actionPlan: formattedPlan,
            actionPlanUpdatedAt: nowIso,
            offeredPrice: offeredPrice,
            clearancePrice: offeredPrice,
            normalPrice: normalPrice,
            pricingUpdatedAt: nowIso,
            lastUpdated: nowIso,
            tagTheme: theme,
            tagSize: size,
            promoBanner: banner,
            promoRemark: footerNote
          });
        }
      });
    }
  } finally {
    endUserEditsBatch();
  }

  // Immediately save locally and refresh UI
  saveLocalExpiryData({ skipHeal: true });
  schedulePushExpiryEditsVaultToCloud(true);
  renderExpiryUI();

  if (typeof currentExplorerProductKey !== 'undefined' && currentExplorerProductKey && !document.getElementById('skuBatchExplorerModal')?.classList.contains('hidden')) {
    openSkuBatchExplorerModal(currentExplorerProductKey);
  }

  // Push to Google Sheets in background
  pushExpiryUpdateToSheets(activePriceTagItem.rowId, activePriceTagItem.quantity, activePriceTagItem.status, activePriceTagItem.expiryDate, {
    actionPlan: formattedPlan,
    actionPlanUpdatedAt: nowIso,
    offeredPrice: offeredPrice,
    clearancePrice: offeredPrice
  }).catch(console.warn);

  if (!silent) {
    showExpiryToast(`✅ Saved offered price RM ${offeredPrice.toFixed(2)} for ${activePriceTagItem.itemDescription || activePriceTagItem.itemCode}`);
    closeClearancePriceTagModal();
  }
  return true;
}

function printClearancePriceTags() {
  if (!activePriceTagItem) return;

  const offInput = document.getElementById('tagOfferedPrice');
  const offeredPrice = parseFloat(offInput?.value);
  if (isNaN(offeredPrice) || offeredPrice <= 0) {
    alert('Please enter a valid clearance price (RM) before printing.');
    if (offInput) offInput.focus();
    return;
  }

  // Auto-save offered price to product and close the modal directly
  saveClearancePriceTag(true);
  closeClearancePriceTagModal();
  showExpiryToast(`✅ Saved clearance price RM ${offeredPrice.toFixed(2)}! Preparing print...`);

  const copies = parseInt(document.getElementById('tagCopiesInput')?.value, 10) || 1;
  const size = document.getElementById('tagSizeSelect')?.value || 'compact';
  const theme = document.getElementById('tagThemeSelect')?.value || 'flame';
  const banner = document.getElementById('tagBannerSelect')?.value || '🔥 CLEARANCE SALE';
  const footerNote = document.getElementById('tagFooterNoteInput')?.value || '* While Stocks Last · Short Expiry Deal';
  const showBarcode = false;
  const printTarget = document.getElementById('tagPrintTargetSelect')?.value || 'a4';
  const normalPrice = parseFloat(document.getElementById('tagNormalPrice')?.value) || 0;

  let widthMm = '50mm';
  let heightMm = '35mm';
  if (size === 'medium') { widthMm = '70mm'; heightMm = '45mm'; }
  else if (size === 'shelf') { widthMm = '90mm'; heightMm = '55mm'; }
  else if (size === 'mini') { widthMm = '40mm'; heightMm = '25mm'; }

  const singleStickerHtml = renderSinglePriceTagMarkup(activePriceTagItem, {
    theme,
    banner,
    size,
    offeredPrice,
    normalPrice,
    footerNote,
    showBarcode,
    forPrint: true,
    printTarget
  });

  let stickersHtml = '';
  for (let i = 0; i < copies; i++) {
    if (printTarget === 'a4') {
      stickersHtml += `
        <div class="tag-cut-cell">
          <div class="tag-cut-guide">
            <span class="cut-icon">✂</span>
            ${singleStickerHtml}
          </div>
        </div>
      `;
    } else {
      stickersHtml += `
        <div class="tag-thermal-item">
          ${singleStickerHtml}
        </div>
      `;
    }
  }

  // Remove any previous printing iframe
  const oldIframe = document.getElementById('pmgPriceTagPrintIframe');
  if (oldIframe) oldIframe.remove();

  const iframe = document.createElement('iframe');
  iframe.id = 'pmgPriceTagPrintIframe';
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow.document;
  doc.open();

  let pageCss = '';
  if (printTarget === 'thermal') {
    pageCss = `
      @page {
        size: ${widthMm} ${heightMm};
        margin: 0;
      }
      body {
        margin: 0;
        padding: 0;
        background: #ffffff;
      }
      .tag-thermal-item {
        width: ${widthMm};
        height: ${heightMm};
        page-break-after: always;
        break-after: page;
        box-sizing: border-box;
        overflow: hidden;
      }
    `;
  } else {
    // A4 sheet mode
    pageCss = `
      @page {
        size: A4 portrait;
        margin: 8mm 6mm;
      }
      body {
        margin: 0;
        padding: 0;
        background: #ffffff;
      }
      .tag-a4-sheet-container {
        display: flex;
        flex-wrap: wrap;
        align-items: flex-start;
        align-content: flex-start;
        gap: 3mm;
        margin: 0 auto;
        box-sizing: border-box;
      }
      .tag-cut-cell {
        box-sizing: border-box;
        page-break-inside: avoid;
        break-inside: avoid;
        margin-bottom: 2mm;
      }
      .tag-cut-guide {
        position: relative;
        border: 1px dashed #94a3b8;
        border-radius: 4px;
        padding: 0.5mm;
        background: #ffffff;
        box-sizing: border-box;
      }
      .cut-icon {
        position: absolute;
        top: -7px;
        left: -3px;
        font-size: 8px;
        color: #94a3b8;
        line-height: 1;
        background: #ffffff;
        padding: 0 1px;
      }
    `;
  }

  doc.write(`
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <title>Clearance Price Tags - ${escHtml(activePriceTagItem.itemCode || 'SKU')}</title>
      <style>
        * {
          box-sizing: border-box;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
        }
        ${pageCss}
      </style>
    </head>
    <body>
      ${printTarget === 'thermal' ? stickersHtml : `<div class="tag-a4-sheet-container">${stickersHtml}</div>`}
      <script>
        window.onload = function() {
          setTimeout(function() {
            window.focus();
            window.print();
            setTimeout(function() {
              if (window.frameElement) window.frameElement.remove();
            }, 3000);
          }, 350);
        };
      <\/script>
    </body>
    </html>
  `);
  doc.close();

  showExpiryToast(`🖨️ Printing ${copies} clearance price tag(s) [${printTarget === 'thermal' ? 'Thermal Roll' : 'A4 Grid with Cut Guides'}]...`);
}

function updateExpiryOfferedPrice(rowId, val) {
  const item = findExpiryItemById(rowId);
  if (!item) return;

  if (typeof window.pausePmgSyncPolling === 'function') {
    window.pausePmgSyncPolling(25000);
  }

  const num = parseFloat(val);
  const nowIso = new Date().toISOString();
  const session = typeof getSession === 'function' ? getSession() : null;
  const updatedBy = session?.displayName || localStorage.getItem('pmg_user_name') || 'Pharmacist';

  if (!item.rowId || String(item.rowId).trim() === '' || String(item.rowId).trim() === 'undefined') {
    item.rowId = getExpiryRowUid(item, Date.now());
  }
  const targetId = String(item.rowId).trim();
  const targetKey = getExpiryItemKey(item);

  let formattedPlan = item.actionPlan;
  if (isNaN(num) || num <= 0) {
    formattedPlan = (item.actionPlan || '').toLowerCase().includes('promo') ? '' : item.actionPlan;
  } else {
    formattedPlan = `Clearance Promo (Offer: RM ${num.toFixed(2)})`;
  }

  beginUserEditsBatch();
  try {
    if (Array.isArray(expiryItems)) {
      expiryItems.forEach(it => {
        if (!it) return;
        const itId = (it.rowId !== undefined && it.rowId !== null) ? String(it.rowId).trim() : '';
        const isSameId = Boolean(targetId && targetId !== 'undefined' && itId === targetId);
        const isSameItem = Boolean(targetKey && getExpiryItemKey(it) === targetKey);
        if (it === item || isSameId || isSameItem) {
          if (isNaN(num) || num <= 0) {
            delete it.offeredPrice;
            delete it.clearancePrice;
            it.actionPlan = formattedPlan;
          } else {
            it.offeredPrice = num;
            it.clearancePrice = num;
            it.actionPlan = formattedPlan;
          }
          it.pricingUpdatedAt = nowIso;
          it.actionPlanUpdatedAt = nowIso;
          it.lastUpdated = nowIso;
          it.updatedBy = updatedBy;
          recordUserEdit(it, {
            actionPlan: formattedPlan,
            actionPlanUpdatedAt: nowIso,
            offeredPrice: !isNaN(num) && num > 0 ? num : null,
            clearancePrice: !isNaN(num) && num > 0 ? num : null,
            pricingUpdatedAt: nowIso,
            lastUpdated: nowIso
          });
        }
      });
    }
  } finally {
    endUserEditsBatch();
  }

  saveLocalExpiryData({ skipHeal: true });
  schedulePushExpiryEditsVaultToCloud(true);
  renderExpiryUI();

  if (typeof currentExplorerProductKey !== 'undefined' && currentExplorerProductKey && !document.getElementById('skuBatchExplorerModal')?.classList.contains('hidden')) {
    openSkuBatchExplorerModal(currentExplorerProductKey);
  }

  pushExpiryUpdateToSheets(item.rowId, item.quantity, item.status, item.expiryDate, {
    actionPlan: formattedPlan,
    actionPlanUpdatedAt: nowIso,
    offeredPrice: !isNaN(num) && num > 0 ? num : null,
    clearancePrice: !isNaN(num) && num > 0 ? num : null
  }).catch(console.warn);

  if (!isNaN(num) && num > 0) {
    showExpiryToast(`✅ Offered price RM ${num.toFixed(2)} set for ${item.itemDescription || item.itemCode}`);
  }
}

// ─── FILTERING & UI RENDERING ────────────────────────────────────────────────
function filterExpiryItems() {
  const targetBranch = activeExpiryFilter.branch;
  const isBranchAll = !targetBranch || targetBranch === 'ALL';
  const targetBranchNorm = isBranchAll ? '' : targetBranch.toLowerCase();

  const targetHorizon = activeExpiryFilter.horizon;
  const targetReturnPolicy = activeExpiryFilter.returnPolicy;
  const targetActionPlan = activeExpiryFilter.actionPlan;
  const searchQ = (activeExpiryFilter.search || '').toLowerCase().trim();

  const clearedSet = getClearedExpiryKeys();
  const { todayMs, todayDateStr } = getTodayContext();

  const filtered = [];
  const len = expiryItems.length;

  for (let i = 0; i < len; i++) {
    const it = expiryItems[i];
    if (!it) continue;

    // 1. Branch filter (WeakMap-cached, zero object mutation)
    if (!isBranchAll) {
      if (getItemBranchNorm(it) !== targetBranchNorm) continue;
    }

    // 2. Horizon / Status filter
    const isCleared = isItemMarkedDoneOrCleared(it, clearedSet);

    if (targetHorizon === 'cleared') {
      if (!isCleared) continue;
    } else if (targetHorizon === 'promo') {
      if (isCleared) continue;
      const isPromo = Boolean(it.offeredPrice) || Boolean(it.clearancePrice) || String(it.actionPlan || '').toLowerCase().includes('promo') || String(it.actionPlan || '').toLowerCase().includes('clearance');
      if (!isPromo) continue;
    } else {
      // Non-cleared views
      if (isCleared) continue;
      // IMPORTANT: When the user is searching by keyword (searchQ is non-empty), DO NOT restrict items by 9M / 12M KPI horizon!
      // This ensures that freshly saved supplier stock (e.g. Ralsin expiring in 2028/2029) is immediately searchable and visible.
      if (!searchQ && targetHorizon !== 'all') {
        const horizon = getItemHorizon(it, todayMs, todayDateStr);
        if (targetHorizon === '9months' && horizon.monthsLeft > 9) continue;
        if (targetHorizon === '12months' && horizon.monthsLeft > 12) continue;
        if (targetHorizon === 'critical' && horizon.monthsLeft >= 6) continue;
      }
    }

    // 3. HQ Return Policy filter
    if (targetReturnPolicy && targetReturnPolicy !== 'all') {
      const returnStatus = getItemHqReturnStatus(it);
      if (targetReturnPolicy === 'non_returnable' && returnStatus !== 'NON-RETURNABLE') continue;
      if (targetReturnPolicy === 'returnable' && returnStatus !== 'RETURNABLE') continue;
      if (targetReturnPolicy === 'special' && returnStatus !== 'SPECIAL') continue;
      if (targetReturnPolicy === 'unlisted' && returnStatus !== 'UNLISTED') continue;
    }

    // 3.5 Action Plan Filter (including Blank and In Write-Off Queue filter)
    if (targetActionPlan && targetActionPlan !== 'all') {
      const rawStoredPlan = String(it.actionPlan || '').trim();
      const planRaw = String(getItemActionPlan(it) || '').trim();
      const rIdStr = String(it.rowId || '');
      if (targetActionPlan === 'blank') {
        if (rawStoredPlan !== '') continue;
      } else if (targetActionPlan === 'in_write_off_queue') {
        if (!selectedWriteOffRowIds.has(rIdStr) && !isWriteOffActionPlan(planRaw)) continue;
      } else if (targetActionPlan === 'Write-off' || targetActionPlan === 'Write-off / Dispose') {
        if (!isWriteOffActionPlan(planRaw) && !selectedWriteOffRowIds.has(rIdStr)) continue;
      } else {
        if (!planRaw.toLowerCase().includes(targetActionPlan.toLowerCase())) continue;
      }
    }

    // 4. Search filter
    if (searchQ) {
      const code = String(it.itemCode || '').toLowerCase();
      const desc = String(it.itemDescription || '').toLowerCase();
      const batch = String(it.batchNumber || '').toLowerCase();
      const plan = String(getItemActionPlan(it) || '').toLowerCase();
      const promoRem = String(it.promoRemark || '').toLowerCase();
      if (!code.includes(searchQ) && !desc.includes(searchQ) && !batch.includes(searchQ) && !plan.includes(searchQ) && !promoRem.includes(searchQ)) continue;
    }

    filtered.push(it);
  }

  if (activeExpiryFilter.sortOrder === 'asc' || activeExpiryFilter.sortOrder === 'desc') {
    const isAsc = activeExpiryFilter.sortOrder === 'asc';
    filtered.sort((a, b) => {
      const dA = getItemParsedExpiryDate(a);
      const dB = getItemParsedExpiryDate(b);
      if (!dA && !dB) return 0;
      if (!dA) return 1;
      if (!dB) return -1;
      return isAsc ? (dA.getTime() - dB.getTime()) : (dB.getTime() - dA.getTime());
    });
  }

  _lastFilteredExpiryItems = filtered;
  return filtered;
}

function toggleExpiryDateSort() {
  if (activeExpiryFilter.sortOrder === 'asc') {
    activeExpiryFilter.sortOrder = 'desc';
  } else {
    activeExpiryFilter.sortOrder = 'asc';
  }

  const icon = document.getElementById('expiryDateSortIcon');
  if (icon) {
    if (activeExpiryFilter.sortOrder === 'asc') {
      icon.className = 'fa-solid fa-arrow-down-short-wide text-blue-400 text-xs';
    } else {
      icon.className = 'fa-solid fa-arrow-up-wide-short text-amber-400 text-xs';
    }
  }

  expiryCurrentPage = 1;
  renderExpiryTable();
}
window.toggleExpiryDateSort = toggleExpiryDateSort;

function computeExpiryOverviewStats() {
  let criticalCount = 0;
  let urgentCount = 0;
  let kpi9mCount = 0;
  let monitor12mCount = 0;
  let clearedCount = 0;
  let blank9mCount = 0;

  const targetBranch = activeExpiryFilter.branch;
  const isBranchAll = !targetBranch || targetBranch === 'ALL';
  const targetBranchNorm = isBranchAll ? '' : targetBranch.toLowerCase();
  const clearedSet = getClearedExpiryKeys();
  const { todayMs, todayDateStr } = getTodayContext();

  const len = expiryItems.length;
  for (let i = 0; i < len; i++) {
    const it = expiryItems[i];
    if (!it) continue;

    if (!isBranchAll) {
      if (getItemBranchNorm(it) !== targetBranchNorm) continue;
    }

    if (isItemMarkedDoneOrCleared(it, clearedSet)) {
      clearedCount++;
      continue;
    }

    const h = getItemHorizon(it, todayMs, todayDateStr);
    if (h.monthsLeft < 3) {
      criticalCount++;
      if (!String(it.actionPlan || '').trim()) blank9mCount++;
    } else if (h.monthsLeft < 6) {
      urgentCount++;
      if (!String(it.actionPlan || '').trim()) blank9mCount++;
    } else if (h.monthsLeft <= 9) {
      kpi9mCount++;
      if (!String(it.actionPlan || '').trim()) blank9mCount++;
    } else if (h.monthsLeft <= 12) {
      monitor12mCount++;
    }
  }

  const total9mKpi = criticalCount + urgentCount + kpi9mCount;
  return { criticalCount, urgentCount, kpi9mCount, total9mKpi, monitor12mCount, clearedCount, blank9mCount };
}

function renderExpiryUI() {
  const stats = computeExpiryOverviewStats();
  renderExpiryKpis(stats);
  if (typeof renderExpiryFy2027ReadinessBar === 'function') renderExpiryFy2027ReadinessBar(stats);
  renderExpiryTable();
}

function getExpiry9mBlankActionItems() {
  const targetBranch = activeExpiryFilter.branch;
  const isBranchAll = !targetBranch || targetBranch === 'ALL';
  const targetBranchNorm = isBranchAll ? '' : targetBranch.toLowerCase();
  const clearedSet = getClearedExpiryKeys();
  const { todayMs, todayDateStr } = getTodayContext();
  const inHorizon = [];
  const blanks = [];

  for (let i = 0; i < expiryItems.length; i++) {
    const it = expiryItems[i];
    if (!it) continue;
    if (!isBranchAll) {
      if (getItemBranchNorm(it) !== targetBranchNorm) continue;
    }
    if (isItemMarkedDoneOrCleared(it, clearedSet)) continue;
    const h = getItemHorizon(it, todayMs, todayDateStr);
    if (h.monthsLeft <= 9) {
      inHorizon.push({ it, h });
      const plan = String(it.actionPlan || '').trim();
      if (!plan) blanks.push({ it, h });
    }
  }
  return { inHorizon, blanks };
}

function autoFillBlankExpiryActionPlans() {
  const { blanks } = getExpiry9mBlankActionItems();
  if (blanks.length === 0) {
    alert('✅ All ≤9-month expiry items already have Action Plans! You are 100% ready for AIC submission before the 14th.');
    return 0;
  }
  const nowIso = new Date().toISOString();
  const updater = (typeof getSession === 'function' && getSession()?.displayName) || 'Pharmacist';
  let filled = 0;
  const updatedItems = [];

  beginUserEditsBatch();
  try {
    blanks.forEach(({ it, h }) => {
      let suggested = 'Closely monitor';
      const policy = typeof getHqPolicyForItem === 'function' ? getHqPolicyForItem(it) : null;
      const hqStatus = policy && policy.status ? String(policy.status).toUpperCase() : '';
      if (hqStatus === 'RETURNABLE' || hqStatus === 'SPECIAL') {
        suggested = hqStatus === 'SPECIAL' ? 'Returnable with Condition' : 'Return to HQ / Supplier';
      } else if (h.monthsLeft < 3) {
        suggested = 'Clearance Promo (Near-Expiry Basket)';
      } else if (h.monthsLeft < 6) {
        suggested = 'Front Display & Team Push';
      } else {
        suggested = 'Closely monitor';
      }
      it.actionPlan = suggested;
      it.lastUpdated = nowIso;
      it.updatedBy = updater;
      if (typeof recordUserEdit === 'function') {
        recordUserEdit(it, { actionPlan: suggested });
      }
      updatedItems.push(it);
      filled++;
    });
  } finally {
    endUserEditsBatch();
  }

  if (typeof saveLocalExpiryData === 'function') saveLocalExpiryData({ skipHeal: true });
  if (typeof pushBatchExpiryToSheets === 'function' && updatedItems.length > 0) {
    pushBatchExpiryToSheets(updatedItems).catch(err => console.warn('[Expiry] Auto-fill cloud push warning:', err));
  } else if (typeof pushExpiryUpdateToSheets === 'function') {
    updatedItems.slice(0, 25).forEach(it => pushExpiryUpdateToSheets(it, it.status || 'ACTIVE').catch(() => {}));
  }
  if (window.PmgFy2027Kpi) {
    window.PmgFy2027Kpi.saveFy2027VaultLocal({ expiryCompliancePct: 100, expiryBlankPlansCount: 0 });
  }
  renderExpiryUI();
  alert(`⚡ Auto-Filled ${filled} Blank Action Plans using PMG SOP & synced to cloud!\n\nAction Plan Completeness is now 100% — ready to export HQ Monthly Report before the 14th cut-off.`);
  return filled;
}

function filterExpiryBlankActionPlans() {
  const alreadyFilteringBlanks = activeExpiryFilter.horizon === '9months' && activeExpiryFilter.actionPlan === 'blank';
  activeExpiryFilter.horizon = alreadyFilteringBlanks ? 'all' : '9months';
  activeExpiryFilter.actionPlan = alreadyFilteringBlanks ? 'all' : 'blank';

  const horizonSel = document.getElementById('expiryHorizonFilter');
  const planSel = document.getElementById('expiryActionPlanFilter');
  if (horizonSel) horizonSel.value = activeExpiryFilter.horizon;
  if (planSel) planSel.value = activeExpiryFilter.actionPlan;

  expiryCurrentPage = 1;
  renderExpiryUI();
}

function renderExpiryFy2027ReadinessBar(precomputedStats = null) {
  const host = document.getElementById('expiryFy2027ReadinessBar');
  if (!host) return;
  const cutOff = window.PmgFy2027Kpi
    ? window.PmgFy2027Kpi.getDaysUntilMonthlyCutOff(14)
    : { daysRemaining: 0, isUrgent: false, nextCutOffDate: '' };
  const stats = precomputedStats || computeExpiryOverviewStats();
  const total = stats.total9mKpi;
  const blankCount = stats.blank9mCount;
  const completenessPct = total > 0 ? Math.round(((total - blankCount) / total) * 100) : 100;

  const readinessSig = `${blankCount}|${completenessPct}`;
  if (window.PmgFy2027Kpi && readinessSig !== _lastFy2027ReadinessSignature) {
    _lastFy2027ReadinessSignature = readinessSig;
    window.PmgFy2027Kpi.saveFy2027VaultLocal({
      expiryBlankPlansCount: blankCount,
      expiryCompliancePct: blankCount === 0 ? 100 : completenessPct
    });
  }

  const isReady = blankCount === 0;
  host.innerHTML = `
    <div class="rounded-xl p-3.5 border ${isReady ? 'bg-emerald-50 border-emerald-300 text-emerald-950' : 'bg-amber-50 border-amber-300 text-amber-950'} flex flex-wrap items-center justify-between gap-3 shadow-xs">
      <div class="flex flex-wrap items-center gap-2.5 text-xs">
        <span class="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${cutOff.isUrgent ? 'bg-rose-600 text-white' : 'bg-slate-900 text-white'}">
          ⏰ 14th Cut-Off: ${cutOff.daysRemaining}d Left (${cutOff.nextCutOffDate})
        </span>
        <span class="font-extrabold">
          ${isReady
            ? `✅ KPI #14 Ready: 100% Action Plans Complete (${total}/${total} SKUs ≤9M)`
            : `⚠️ ${blankCount} of ${total} SKUs (≤9M) Missing Action Plan (${completenessPct}% Complete)`}
        </span>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        ${!isReady ? `
          <button type="button" onclick="filterExpiryBlankActionPlans()" class="px-3 py-1.5 rounded-lg bg-white hover:bg-amber-100 text-amber-900 border border-amber-300 text-xs font-bold transition cursor-pointer">
            🔍 Filter ${blankCount} Blank
          </button>
          <button type="button" onclick="autoFillBlankExpiryActionPlans()" class="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shadow-xs transition cursor-pointer">
            ⚡ Auto-Fill Blank Action Plans (PMG SOP)
          </button>
        ` : `
          <span class="text-xs font-bold text-emerald-700">Ready to Export HQ Excel before 14th!</span>
        `}
      </div>
    </div>
  `;
}

window.autoFillBlankExpiryActionPlans = autoFillBlankExpiryActionPlans;
window.filterExpiryBlankActionPlans = filterExpiryBlankActionPlans;
window.renderExpiryFy2027ReadinessBar = renderExpiryFy2027ReadinessBar;

function renderExpiryKpis(precomputedStats = null) {
  const stats = precomputedStats || computeExpiryOverviewStats();
  setText('expiryKpiCritical', stats.criticalCount);
  setText('expiryKpiUrgent', stats.urgentCount);
  setText('expiryKpi9m', stats.total9mKpi);
  setText('expiryKpi12m', stats.monitor12mCount);
  setText('expiryKpiCleared', stats.clearedCount);
}

function getExpiryProductPoolingKey(item) {
  if (!item) return '';
  const branch = typeof normalizeBranchCode === 'function' ? normalizeBranchCode(item.branch || 'Kota Sentosa').toUpperCase() : 'KOTA SENTOSA';
  const desc = String(item.itemDescription || '').trim();
  const clean = desc
    .toLowerCase()
    .replace(/[^\w\s\u4e00-\u9fa5]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // If description is empty, generic placeholder, or fewer than 3 letters:
  // Do NOT pool with other items; give each row its own unique key.
  if (!clean || clean === 'n a' || clean === 'na' || clean === 'none' || clean === '-' || clean.length < 3) {
    const rawId = item.rowId !== undefined && item.rowId !== null ? String(item.rowId).trim() : '';
    return rawId ? `${branch}|ROW_${rawId}` : `${branch}|UNQ_${Math.random()}`;
  }

  return `${branch}|${clean}`;
}
window.getExpiryProductPoolingKey = getExpiryProductPoolingKey;

function getProductBatchMap() {
  if (expiryItems._productBatchMap && expiryItems._productBatchMapLen === expiryItems.length) {
    return expiryItems._productBatchMap;
  }
  const clearedSet = getClearedExpiryKeys();
  const map = {};
  const len = expiryItems.length;
  for (let i = 0; i < len; i++) {
    const it = expiryItems[i];
    if (!it) continue;
    if (isItemMarkedDoneOrCleared(it, clearedSet)) continue;
    const key = getExpiryProductPoolingKey(it);
    if (key) {
      if (!map[key]) map[key] = [];
      map[key].push(it);
    }
  }
  expiryItems._productBatchMap = map;
  expiryItems._productBatchMapLen = expiryItems.length;
  return map;
}

function getSkuBatchMap() {
  return getProductBatchMap();
}

function renderExpiryTable() {
  const tbody = document.getElementById('expiryTableTbody');
  const countEl = document.getElementById('expiryFilteredCount');
  if (!tbody) return;

  const items = filterExpiryItems();
  if (countEl) countEl.textContent = `${items.length} items`;

  const totalItems = items.length;
  const maxDisplay = expiryCurrentPage * EXPIRY_PAGE_SIZE;
  const displayedItems = items.slice(0, maxDisplay);

  const paginationCount = document.getElementById('expiryPaginationCount');
  const loadMoreBtn = document.getElementById('expiryLoadMoreBtn');
  if (paginationCount) {
    if (activeExpiryFilter.search) {
      paginationCount.textContent = `Found ${totalItems} item(s) across all expiry horizons matching "${activeExpiryFilter.search}"`;
    } else {
      paginationCount.textContent = `Showing ${totalItems === 0 ? 0 : 1}–${Math.min(totalItems, displayedItems.length)} of ${totalItems} items`;
    }
  }
  if (loadMoreBtn) {
    if (totalItems > maxDisplay) {
      loadMoreBtn.classList.remove('hidden');
      loadMoreBtn.innerHTML = `<i class="fa-solid fa-angles-down"></i> Load More (${Math.min(EXPIRY_PAGE_SIZE, totalItems - maxDisplay)} more)`;
    } else {
      loadMoreBtn.classList.add('hidden');
    }
  }

  if (items.length === 0) {
    if (_expiryHydratingFromIdb && expiryItems.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="10" class="text-center py-12 text-blue-600">
            <i class="fa-solid fa-circle-notch fa-spin text-3xl mb-3 block"></i>
            Loading stock expiry database…
          </td>
        </tr>`;
      return;
    }
    tbody.innerHTML = `
      <tr>
        <td colspan="10" class="text-center py-12 text-gray-400">
          <i class="fa-solid fa-box-open text-4xl mb-3 text-gray-300 block"></i>
          No expiry stock records found matching your filters.
          <p class="text-xs text-gray-400 mt-1">Upload a PDF invoice or click "+ Quick Add" to begin tracking.</p>
        </td>
      </tr>`;
    updateBatchDecisionBar(items);
    return;
  }

  const productBatchMap = getProductBatchMap();
  const clearedSet = getClearedExpiryKeys();
  const { todayMs, todayDateStr } = getTodayContext();

  // Preserve any inline Action Plan input currently being typed by the user so background sync never wipes it
  let activePlanEditState = null;
  try {
    const activeEl = typeof document !== 'undefined' ? document.activeElement : null;
    if (activeEl && activeEl.getAttribute && activeEl.getAttribute('data-action-plan-row')) {
      activePlanEditState = {
        rowId: activeEl.getAttribute('data-action-plan-row'),
        value: activeEl.value,
        selStart: typeof activeEl.selectionStart === 'number' ? activeEl.selectionStart : null,
        selEnd: typeof activeEl.selectionEnd === 'number' ? activeEl.selectionEnd : null
      };
    }
  } catch (_) {}

  tbody.innerHTML = displayedItems.map((it, idx) => {
    const h = getItemHorizon(it, todayMs, todayDateStr);
    const isCleared = isItemMarkedDoneOrCleared(it, clearedSet);
    if (!it.rowId || String(it.rowId).trim() === '' || String(it.rowId).trim() === 'undefined') {
      it.rowId = getExpiryRowUid(it, idx);
    }
    const safeRowId = escHtml(String(it.rowId).replace(/'/g, "\\'"));
    const offeredNum = parseFloat(it.offeredPrice !== undefined ? it.offeredPrice : it.clearancePrice);
    const hasValidOffer = !isNaN(offeredNum) && offeredNum > 0;
    const productKey = getExpiryProductPoolingKey(it);
    const itemBatches = productBatchMap[productKey] || [];

    let badgeClass = 'bg-gray-100 text-gray-600';
    if (h.level === 'expired' || h.level === 'critical') badgeClass = 'bg-rose-100 text-rose-700 font-bold border border-rose-200';
    else if (h.level === 'urgent') badgeClass = 'bg-amber-100 text-amber-800 font-bold border border-amber-200';
    else if (h.level === 'kpi') badgeClass = 'bg-yellow-100 text-yellow-800 font-bold border border-yellow-200';
    else if (h.level === 'monitor') badgeClass = 'bg-blue-100 text-blue-700 font-semibold';
    else if (h.level === 'safe') badgeClass = 'bg-emerald-100 text-emerald-700';

    return `
      <tr class="border-b hover:bg-slate-50/80 transition ${isCleared ? 'opacity-50 bg-gray-50' : ''}" id="expiryRow_${safeRowId}">
        <td class="p-3 text-center">
          <input type="checkbox" class="expiry-batch-cb w-4 h-4 text-blue-600 rounded cursor-pointer accent-blue-600"
            data-row-id="${safeRowId}"
            ${selectedBatchDecisionRowIds.has(String(it.rowId)) ? 'checked' : ''}
            onchange="toggleSelectBatchItem('${safeRowId}', this.checked)">
        </td>
        <td class="p-3 font-mono text-xs font-extrabold text-blue-900 whitespace-nowrap">
          ${escHtml(it.itemCode)}
        </td>
        <td class="p-3 text-xs font-semibold text-gray-800 ${isCleared ? 'line-through text-gray-400' : ''}">
          ${escHtml(it.itemDescription)}
          <div class="text-[10px] text-gray-400 font-mono mt-0.5">Batch: ${escHtml(it.batchNumber || 'N/A')} · File: ${escHtml(it.sourceFile || 'Direct')}</div>
          ${itemBatches.length > 1 ? `
            <button type="button" onclick="openSkuBatchExplorerModal('${escHtml(productKey.replace(/'/g, "\\'"))}')"
              class="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-md bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-[10px] font-bold transition shadow-2xs cursor-pointer" title="View all ${itemBatches.length} batches and expiry dates for this product">
              <i class="fa-solid fa-boxes-stacked text-indigo-600"></i> ${itemBatches.length} Batches (View all)
            </button>
          ` : ''}
        </td>
        <td class="p-3 text-center whitespace-nowrap text-xs">
          ${renderHqReturnPolicyBadge(it)}
        </td>
        <td class="p-3 text-center text-xs whitespace-nowrap">
          ${isCleared ? `
            <span class="text-gray-400 text-xs italic">${escHtml(getItemActionPlan(it) || '—')}</span>
          ` : `
            <div class="flex flex-col items-center gap-1">
              <input type="text"
                list="actionPlanOptions"
                data-action-plan-row="${safeRowId}"
                value="${escHtml(getItemActionPlan(it))}"
                placeholder="Action plan remark…"
                oninput="handleExpiryActionPlanInput('${safeRowId}', this.value)"
                onchange="updateExpiryActionPlan('${safeRowId}', this.value)"
                onblur="updateExpiryActionPlan('${safeRowId}', this.value, { fromBlur: true })"
                onkeydown="if(event.key==='Enter'){ event.preventDefault(); updateExpiryActionPlan('${safeRowId}', this.value); this.blur(); }"
                class="w-36 text-xs border border-gray-300 rounded px-2 py-1 focus:ring-1 focus:ring-blue-400 focus:border-blue-400 bg-white font-medium text-gray-800"
                title="Action Plan Remark (auto-saves as you type or press Enter)">
              <span class="expiry-plan-saved-badge hidden text-[10px] font-bold text-emerald-700">✓ Saved</span>
              ${hasValidOffer ? `
                <div class="flex items-center justify-center gap-1">
                  <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-gradient-to-r from-red-600 to-rose-600 text-white shadow-2xs cursor-pointer hover:opacity-90 transition"
                    onclick="openClearancePriceTagModal('${safeRowId}')" title="Clearance Offer: RM ${offeredNum.toFixed(2)} (Click to Edit / Print Tag)">
                    <i class="fa-solid fa-tag text-[8px] text-amber-200"></i> RM ${offeredNum.toFixed(2)}
                  </span>
                  <button type="button" onclick="openClearancePriceTagModal('${safeRowId}')"
                    class="p-0.5 text-rose-600 hover:text-rose-800 hover:bg-rose-50 rounded transition text-[11px] cursor-pointer" title="Print Price Tag Sticker">
                    <i class="fa-solid fa-print"></i>
                  </button>
                </div>
              ` : (String(it.actionPlan || '').toLowerCase().includes('clearance') || String(it.actionPlan || '').toLowerCase().includes('promo')) ? `
                <button type="button" onclick="openClearancePriceTagModal('${safeRowId}')"
                  class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 hover:bg-amber-200 text-amber-800 border border-amber-300 transition cursor-pointer"
                  title="Click to input offered price and print price tag">
                  <i class="fa-solid fa-tag text-amber-600 text-[9px]"></i> + Set Offer Price
                </button>
              ` : (selectedWriteOffRowIds.has(String(it.rowId)) || isWriteOffActionPlan(it.actionPlan)) ? `
                <button type="button" onclick="openStockWriteOffModal()"
                  class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-100 hover:bg-rose-200 text-rose-800 border border-rose-300 transition cursor-pointer"
                  title="Item in accumulated write-off form. Click to open form!">
                  <i class="fa-solid fa-file-invoice text-rose-600 text-[9px]"></i> In Write-Off Form
                </button>
              ` : ''}
            </div>
          `}
        </td>
        <td class="p-3 text-xs font-bold text-center whitespace-nowrap">
          ${isCleared ? `
            <span class="font-mono text-gray-400">${formatExpiryDateDisplay(it.expiryDate)}</span>
          ` : `
            <div class="inline-flex items-center gap-1.5 bg-white border border-slate-200 hover:border-blue-400 focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-100 rounded-lg px-2 py-1 shadow-2xs transition group" title="Click to edit expiry date (e.g. DD/MM/YYYY or MM/YYYY)">
              <i class="fa-regular fa-calendar-days text-[11px] text-slate-400 group-hover:text-blue-500 transition"></i>
              <input type="text"
                value="${formatExpiryDateDisplay(it.expiryDate)}"
                placeholder="DD/MM/YYYY"
                onchange="updateExpiryItemDate('${safeRowId}', this.value, this)"
                onkeydown="if(event.key==='Enter') this.blur()"
                class="w-24 text-center font-mono font-bold text-xs text-slate-800 focus:text-blue-900 focus:outline-none bg-transparent">
            </div>
          `}
        </td>
        <td class="p-3 text-center whitespace-nowrap">
          <span class="text-xs px-2.5 py-1 rounded-full ${badgeClass}">
            ${h.label}
          </span>
        </td>
        <td class="p-3 text-center whitespace-nowrap">
          ${isCleared ? `
            <span class="text-xs font-bold text-gray-400 font-mono">0</span>
          ` : `
            <input type="number" min="0" value="${it.quantity}"
              onchange="updateExpiryItemQuantity('${safeRowId}', this.value)"
              class="w-16 px-2 py-1 text-center font-bold text-sm border-2 border-blue-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-blue-900 bg-white">
          `}
        </td>
        <td class="p-3 text-center whitespace-nowrap">
          ${isCleared ? `
            <span class="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
              <i class="fa-solid fa-circle-check mr-1"></i>Cleared
            </span>
          ` : `
            <span class="text-xs font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-full">
              Active
            </span>
          `}
        </td>
        <td class="p-3 text-center whitespace-nowrap text-xs">
          ${isCleared ? `
            <button type="button" onclick="reactivateExpiryItem('${safeRowId}')" class="text-blue-600 hover:underline font-semibold text-xs cursor-pointer">
              <i class="fa-solid fa-rotate-left mr-1"></i>Restore
            </button>
          ` : `
            <div class="inline-flex items-center gap-1.5">
              <button type="button" data-action="done-clear" data-row-id="${safeRowId}" onclick="markExpiryItemCleared('${safeRowId}', this, event)"
                class="px-2.5 py-1 text-xs font-bold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 rounded-lg transition cursor-pointer"
                title="Click when stock is fully sold or cleared">
                <i class="fa-solid fa-check mr-1 text-emerald-600"></i>Done Clear
              </button>
              <button onclick="openClearancePriceTagModal('${safeRowId}')"
                class="p-1.5 ${hasValidOffer ? 'text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-300' : 'text-slate-400 hover:text-rose-600 hover:bg-rose-50'} rounded-lg transition cursor-pointer"
                title="${hasValidOffer ? 'Clearance Promo: RM ' + offeredNum.toFixed(2) + ' (Print/Edit Price Tag)' : 'Generate Clearance Price Tag Sticker'}">
                <i class="fa-solid fa-tag text-xs"></i>
              </button>
              <button onclick="openEditExpiryItemModal('${safeRowId}')"
                class="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition cursor-pointer"
                title="Edit item details (Description, Batch, Expiry, Qty)">
                <i class="fa-solid fa-pen-to-square text-xs"></i>
              </button>
              <button onclick="toggleSelectWriteOffItem('${safeRowId}', ${!selectedWriteOffRowIds.has(String(it.rowId))})"
                class="p-1.5 ${selectedWriteOffRowIds.has(String(it.rowId)) ? 'text-rose-700 bg-rose-100 border border-rose-300' : 'text-slate-400 hover:text-rose-600 hover:bg-rose-50'} rounded-lg transition cursor-pointer"
                title="${selectedWriteOffRowIds.has(String(it.rowId)) ? 'In Write-Off Form (Click to remove)' : 'Add to HQ Write-Off Form'}">
                <i class="fa-solid fa-trash-can text-xs"></i>
              </button>
            </div>
          `}
        </td>
      </tr>
    `;
  }).join('');

  if (activePlanEditState && activePlanEditState.rowId) {
    try {
      const restored = tbody.querySelector(`input[data-action-plan-row="${activePlanEditState.rowId.replace(/"/g, '\\"')}"]`);
      if (restored) {
        restored.value = activePlanEditState.value;
        restored.focus();
        if (activePlanEditState.selStart !== null && typeof restored.setSelectionRange === 'function') {
          restored.setSelectionRange(activePlanEditState.selStart, activePlanEditState.selEnd ?? activePlanEditState.selStart);
        }
      }
    } catch (_) {}
  }

  updateBatchDecisionBar(items);
}

function loadMoreExpiryRows() {
  expiryCurrentPage++;
  renderExpiryTable();
}

// ─── EXPORT TO EXCEL (MATCHING PICTURE 3 & HQ KPI 9-MONTH FORMAT) ────────────
/**
 * Generates a styled, multi-tab Excel workbook identical to Photo 3 using ExcelJS.
 * Each month has its own tab (AUG 2026, SEP 2026, etc.), ordered chronologically.
 */
async function exportHqExpiryExcel() {
  const btn = document.getElementById('expiryExportBtn');
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin mr-1.5"></i>Generating Excel...`;
  }

  try {
    if (typeof ExcelJS === 'undefined') {
      alert('ExcelJS engine not yet loaded. Please wait a moment and try again.');
      return;
    }

    const branch = activeExpiryFilter.branch || 'Kota Sentosa';
    const activeOnly = expiryItems.filter(it => !isItemMarkedDoneOrCleared(it));

    // Filter by branch if specific
    const branchItems = (branch === 'ALL') ? activeOnly : activeOnly.filter(it => normalizeBranchCode(it.branch).toLowerCase() === branch.toLowerCase());

    if (branchItems.length === 0) {
      alert(`No active stock expiry records to export for ${branch}.`);
      return;
    }

    // Group items by Month/Year tab
    const monthGroups = {};
    branchItems.forEach(it => {
      const tabName = getExpiryMonthYearKey(it.expiryDate);
      if (!monthGroups[tabName]) monthGroups[tabName] = [];
      monthGroups[tabName].push(it);
    });

    // Sort month tabs chronologically
    const sortedTabs = Object.keys(monthGroups).sort((a, b) => {
      const pA = a.split(' ');
      const pB = b.split(' ');
      if (pA.length === 2 && pB.length === 2) {
        const yA = parseInt(pA[1], 10);
        const yB = parseInt(pB[1], 10);
        const mA = MONTH_NAMES.indexOf(pA[0]);
        const mB = MONTH_NAMES.indexOf(pB[0]);
        return (yA * 100 + mA) - (yB * 100 + mB);
      }
      return a.localeCompare(b);
    });

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'PMG Pharmacy Management Hub';
    workbook.created = new Date();

    // ── Tab 1: Sheet1 (Master staging summary matching Photo 3) ──────────────
    const summarySheet = workbook.addWorksheet('Sheet1', { views: [{ showGridLines: true }] });
    summarySheet.columns = [
      { header: 'Batch number', key: 'batch', width: 16 },
      { header: 'Item code', key: 'code', width: 16 },
      { header: 'Item description', key: 'desc', width: 38 },
      { header: 'HQ Return Policy', key: 'hqPolicy', width: 18 },
      { header: 'Action Plan Remark', key: 'actionPlan', width: 26 },
      { header: 'Expiry date', key: 'expiry', width: 16 },
      { header: 'Quantity', key: 'qty', width: 14 },
      { header: 'Source File', key: 'file', width: 32 },
      { header: 'Branch', key: 'branch', width: 16 },
    ];
    styleExcelHeaderRow(summarySheet.getRow(1));

    branchItems.forEach(it => {
      const row = summarySheet.addRow({
        batch: it.batchNumber || 'N/A',
        code: it.itemCode || 'N/A',
        desc: it.itemDescription || '',
        hqPolicy: getItemHqReturnStatus(it),
        actionPlan: getItemActionPlan(it),
        expiry: formatExpiryDateDisplay(it.expiryDate),
        qty: it.quantity || 0,
        file: it.sourceFile || 'Invoice Upload',
        branch: it.branch || branch
      });
      styleExcelDataRow(row);
    });

    // ── Subsequent Tabs: Chronological Month Tabs (AUG 2026, SEP 2026...) ───
    sortedTabs.forEach(tabName => {
      const itemsInMonth = monthGroups[tabName];
      const sheet = workbook.addWorksheet(tabName, { views: [{ showGridLines: true }] });
      sheet.columns = [
        { header: 'Batch number', key: 'batch', width: 16 },
        { header: 'Item code', key: 'code', width: 16 },
        { header: 'Item description', key: 'desc', width: 38 },
        { header: 'HQ Return Policy', key: 'hqPolicy', width: 18 },
        { header: 'Action Plan Remark', key: 'actionPlan', width: 26 },
        { header: 'Expiry date', key: 'expiry', width: 16 },
        { header: 'Quantity', key: 'qty', width: 14 },
        { header: 'Source File', key: 'file', width: 32 },
        { header: 'Branch', key: 'branch', width: 16 },
      ];
      styleExcelHeaderRow(sheet.getRow(1));

      itemsInMonth.forEach(it => {
        const row = sheet.addRow({
          batch: it.batchNumber || 'N/A',
          code: it.itemCode || 'N/A',
          desc: it.itemDescription || '',
          hqPolicy: getItemHqReturnStatus(it),
          actionPlan: getItemActionPlan(it),
          expiry: formatExpiryDateDisplay(it.expiryDate),
          qty: it.quantity || 0,
          file: it.sourceFile || 'Invoice Upload',
          branch: it.branch || branch
        });
        styleExcelDataRow(row);
      });
    });

    // Export file
    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const dateStr = new Date().toISOString().split('T')[0];
    saveAs(blob, `PMG_HQ_Expiry_KPI_Report_${cleanFileName(branch)}_${dateStr}.xlsx`);

    showExpiryToast(`✅ Exported HQ Expiry Report with ${sortedTabs.length} monthly tabs!`);
  } catch (err) {
    console.error('[PMG Expiry] Excel export error:', err);
    alert('Failed to generate Excel report: ' + err.message);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = `<i class="fa-solid fa-file-excel mr-1.5 text-emerald-300"></i>Export HQ KPI Report (Excel)`;
    }
  }
}

function styleExcelHeaderRow(row) {
  row.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
  row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } }; // PMG Navy
  row.alignment = { vertical: 'middle', horizontal: 'center' };
  row.height = 24;
}

function styleExcelDataRow(row) {
  row.font = { name: 'Arial', size: 9.5 };
  row.alignment = { vertical: 'middle' };
  row.getCell(4).alignment = { horizontal: 'center' };
  row.getCell(5).alignment = { horizontal: 'right' };
}

// ─── REPLENISHMENT ENGINE CROSS-CHECK INTEGRATION ────────────────────────────
/**
 * Exposes active near-expiry stock (within maxMonths) across all branches
 * for Module 1 (Inventory Replenishment Engine) to cross-reference against ordering CSVs.
 */
function getShortDatedStockForReplenishment(maxMonths = 12) {
  const mapByCode = {};

  expiryItems.forEach(it => {
    if (isItemMarkedDoneOrCleared(it)) return;
    const h = calculateExpiryHorizon(it.expiryDate);
    if (h.monthsLeft > maxMonths) return;

    const code = String(it.itemCode || '').trim().toUpperCase();
    if (!code || code === 'N/A') return;

    if (!mapByCode[code]) mapByCode[code] = [];
    mapByCode[code].push({
      branch: it.branch,
      batchNumber: it.batchNumber,
      expiryDate: formatExpiryDateDisplay(it.expiryDate),
      quantity: it.quantity,
      monthsLeft: h.monthsLeft,
      horizonLabel: h.label,
      level: h.level
    });
  });

  return mapByCode;
}

let searchDebounceTimer = null;

function handleExpirySearchChange(val) {
  const cleanVal = (val || '').trim();
  const clearBtn = document.getElementById('expirySearchClearBtn');
  if (clearBtn) {
    if (cleanVal) clearBtn.classList.remove('hidden');
    else clearBtn.classList.add('hidden');
  }

  clearTimeout(searchDebounceTimer);

  if (!cleanVal) {
    if (activeExpiryFilter.search !== '') {
      activeExpiryFilter.search = '';
      expiryCurrentPage = 1;
      renderExpiryTable();
    }
    return;
  }

  searchDebounceTimer = setTimeout(() => {
    if (activeExpiryFilter.search === cleanVal && _lastFilteredExpiryItems) return;
    activeExpiryFilter.search = cleanVal;
    expiryCurrentPage = 1;
    renderExpiryTable();

    // If search term is 3+ characters and returned 0 matches (and not synced within last 2 minutes),
    // trigger background sync from Google Sheets so freshly uploaded invoice rows appear without spamming requests.
    const matchCount = Array.isArray(_lastFilteredExpiryItems) ? _lastFilteredExpiryItems.length : 0;
    const timeSinceLastSync = Date.now() - (window._lastExpirySheetsSyncTime || 0);
    if (cleanVal.length >= 3 && !window._pmgExpiryOcrInProgress && timeSinceLastSync > 120000 && (matchCount === 0 || timeSinceLastSync > 300000)) {
      syncExpiryFromSheets(false).catch(console.warn);
    }
  }, 180);
}
window.handleExpirySearchChange = handleExpirySearchChange;

function clearExpirySearch() {
  const searchInput = document.getElementById('expirySearchInput');
  if (searchInput) searchInput.value = '';
  handleExpirySearchChange('');
  if (searchInput) searchInput.focus();
}
window.clearExpirySearch = clearExpirySearch;

// ─── EVENT LISTENERS ─────────────────────────────────────────────────────────
function setupExpiryEventListeners() {
  if (setupExpiryEventListeners._installed) return;
  setupExpiryEventListeners._installed = true;

  const branchSelect = document.getElementById('expiryBranchFilter');
  if (branchSelect && branchSelect.tagName === 'SELECT') {
    branchSelect.addEventListener('change', e => {
      activeExpiryFilter.branch = e.target.value;
      expiryCurrentPage = 1;
      renderExpiryUI();
      updateAccountsShareUi(e.target.value || 'Kota Sentosa');
    });
  }

  const horizonSelect = document.getElementById('expiryHorizonFilter');
  if (horizonSelect) {
    horizonSelect.addEventListener('change', e => {
      activeExpiryFilter.horizon = e.target.value;
      expiryCurrentPage = 1;
      renderExpiryTable();
    });
  }

  const returnPolicySelect = document.getElementById('expiryReturnPolicyFilter');
  if (returnPolicySelect) {
    returnPolicySelect.addEventListener('change', e => {
      activeExpiryFilter.returnPolicy = e.target.value;
      expiryCurrentPage = 1;
      renderExpiryTable();
    });
  }

  const actionPlanSelect = document.getElementById('expiryActionPlanFilter');
  if (actionPlanSelect) {
    actionPlanSelect.addEventListener('change', e => {
      activeExpiryFilter.actionPlan = e.target.value;
      expiryCurrentPage = 1;
      renderExpiryTable();
    });
  }

  const searchInput = document.getElementById('expirySearchInput');
  if (searchInput) {
    searchInput.addEventListener('input', e => handleExpirySearchChange(e.target.value));
    searchInput.addEventListener('keydown', e => {
      if (e.key === 'Escape') clearExpirySearch();
    });
    searchInput.addEventListener('search', e => handleExpirySearchChange(e.target.value));
  }

  // PDF Dropzone & Multi-file Upload (Invoices + Credit Notes)
  const dropZone = document.getElementById('expiryDropZone');
  const fileInput = document.getElementById('expiryFileInput');
  if (dropZone && fileInput) {
    dropZone.addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', e => {
      if (e.target.files && e.target.files.length) {
        const pickedFiles = Array.from(e.target.files);
        e.target.value = '';
        const branch = document.getElementById('expiryBranchFilter')?.value || 'Kota Sentosa';
        handleBatchInvoiceAndCnUpload(pickedFiles, branch);
      }
    });
    dropZone.addEventListener('dragover', e => { e.preventDefault(); dropZone.classList.add('border-blue-500', 'bg-blue-50/50'); });
    dropZone.addEventListener('dragleave', () => dropZone.classList.remove('border-blue-500', 'bg-blue-50/50'));
    dropZone.addEventListener('drop', e => {
      e.preventDefault();
      dropZone.classList.remove('border-blue-500', 'bg-blue-50/50');
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) {
        const droppedFiles = Array.from(e.dataTransfer.files);
        const branch = document.getElementById('expiryBranchFilter')?.value || 'Kota Sentosa';
        handleBatchInvoiceAndCnUpload(droppedFiles, branch);
      }
    });
  }
}

// ─── TOAST NOTIFICATION ──────────────────────────────────────────────────────
let _expiryToastHideTimer = null;
let _expiryToastClearTimer = null;
function showExpiryToast(msg, durationMs = 4000) {
  const toast = document.getElementById('expiryToast');
  if (!toast) return;
  if (_expiryToastHideTimer) clearTimeout(_expiryToastHideTimer);
  if (_expiryToastClearTimer) clearTimeout(_expiryToastClearTimer);
  toast.textContent = msg;
  toast.classList.remove('hidden', 'opacity-0');
  toast.classList.add('opacity-100');
  _expiryToastHideTimer = setTimeout(() => {
    toast.classList.add('opacity-0');
    _expiryToastClearTimer = setTimeout(() => toast.classList.add('hidden'), 300);
  }, Number(durationMs) > 0 ? Number(durationMs) : 4000);
}

// ─── MANUAL QUICK ADD MODAL ──────────────────────────────────────────────────
function openQuickAddExpiryModal() {
  const modal = document.getElementById('expiryQuickAddModal');
  if (modal) modal.classList.remove('hidden');
}

function closeQuickAddExpiryModal() {
  const modal = document.getElementById('expiryQuickAddModal');
  if (modal) modal.classList.add('hidden');
}

async function handleQuickAddSubmit(e) {
  e.preventDefault();
  const branch = document.getElementById('qaBranch').value;
  const itemCode = document.getElementById('qaItemCode').value.trim();
  const itemDescription = document.getElementById('qaItemDesc').value.trim();
  const batchNumber = document.getElementById('qaBatch').value.trim() || 'N/A';
  const expiryDate = document.getElementById('qaExpiry').value.trim();
  const quantity = parseFloat(document.getElementById('qaQty').value) || 1;

  if (!itemCode || !itemDescription || !expiryDate) {
    alert('Please fill in Item Code, Description, and Expiry Date.');
    return;
  }

  const session = typeof getSession === 'function' ? getSession() : null;
  const nowIso = new Date().toISOString();
  const userName = session?.displayName || localStorage.getItem('pmg_user_name') || 'Pharmacist';

  const newItem = {
    rowId: 'qa_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
    branch: branch,
    batchNumber: batchNumber,
    itemCode: itemCode,
    itemDescription: itemDescription,
    expiryDate: formatExpiryDateDisplay(expiryDate),
    quantity: quantity,
    sourceFile: 'Manual Quick Entry',
    status: 'Active',
    lastUpdated: nowIso,
    updatedBy: userName
  };

  expiryItems.unshift(newItem);
  recordUserEdit(newItem, {
    expiryDate: newItem.expiryDate,
    quantity: newItem.quantity,
    status: 'Active',
    lastUpdated: nowIso
  });
  saveLocalExpiryData();
  schedulePushExpiryEditsVaultToCloud(true);
  delete expiryItems._productBatchMap;
  delete expiryItems._skuBatchMap;
  renderExpiryUI();

  if (typeof currentExplorerProductKey !== 'undefined' && currentExplorerProductKey && !document.getElementById('skuBatchExplorerModal')?.classList.contains('hidden')) {
    openSkuBatchExplorerModal(currentExplorerProductKey);
  }

  // Push once to Sheets and flag _pushedToSheet so immediate Action Plan / Price edits never duplicate the Sheet row
  newItem._pushedToSheet = true;
  newItem._pendingSheetInsert = true;
  const insertedOk = await pushBatchExpiryToSheets([newItem]);
  if (insertedOk) {
    delete newItem._pendingSheetInsert;
    // Reconcile the real numeric Google Sheet rowId in the background (non-blocking)
    setTimeout(() => {
      if (!_activeExpirySyncPromise) {
        syncExpiryFromSheets(false).catch(() => {});
      }
    }, 1500);
  }

  closeQuickAddExpiryModal();
  document.getElementById('expiryQuickAddForm')?.reset();
  showExpiryToast(`✅ Added ${itemDescription} to Stock Expiry Tracker!`);
}

// ─── API KEY MANAGEMENT HELPER ───────────────────────────────────────────────
function promptUpdateGeminiKey() {
  if (typeof window.openGlobalGeminiModal === 'function') {
    window.openGlobalGeminiModal();
    return;
  }
  const current = (typeof window.getGlobalGeminiKey === 'function' ? window.getGlobalGeminiKey() : '')
               || (localStorage.getItem('pmg_gemini_key') || '');
  const newKey = prompt('🔑 Google Gemini API Key:\n(Leave blank to use the built-in system key)', current);
  if (newKey !== null) {
    if (typeof window.setGlobalGeminiKey === 'function') {
      window.setGlobalGeminiKey(newKey);
    } else {
      const trimmed = newKey.trim();
      if (trimmed) localStorage.setItem('pmg_gemini_key', trimmed);
      else localStorage.removeItem('pmg_gemini_key');
    }
    showExpiryToast('✅ Global Gemini API key saved across PMG Hub!');
  }
}
window.promptUpdateGeminiKey = promptUpdateGeminiKey;

// ─── ACCOUNTS DEPARTMENT ONEDRIVE SUBMISSION HELPERS ─────────────────────────
function updateAccountsShareUi(branchName) {
  const branch = branchName || document.getElementById('expiryBranchFilter')?.value || 'Kota Sentosa';
  if (!window.pmgOneDriveSync || typeof window.pmgOneDriveSync.getAccountsSubmissionSummary !== 'function') {
    return;
  }

  const summary = window.pmgOneDriveSync.getAccountsSubmissionSummary(branch);

  const branchBadge = document.getElementById('accountsBarBranchBadge');
  if (branchBadge) branchBadge.textContent = summary.branch;

  const monthBadge = document.getElementById('accountsBarMonthBadge');
  if (monthBadge) monthBadge.textContent = `${summary.month} ${summary.year}`;

  const invCountEl = document.getElementById('accountsSummaryInvCount');
  if (invCountEl) {
    const totalStr = summary.invoicesTotal > 0 ? ` (RM ${summary.invoicesTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })})` : '';
    invCountEl.textContent = `${summary.invoicesCount} doc(s)${totalStr}`;
  }

  const cnCountEl = document.getElementById('accountsSummaryCnCount');
  if (cnCountEl) {
    const totalStr = summary.creditNotesTotal > 0 ? ` (RM ${summary.creditNotesTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })})` : '';
    cnCountEl.textContent = `${summary.creditNotesCount} doc(s)${totalStr}`;
  }

  const linkBtnText = document.getElementById('accountsShareLinkBtnText');
  if (linkBtnText) {
    linkBtnText.textContent = summary.shareLink ? 'OneDrive Link (Set)' : 'OneDrive Link';
  }
}

function copyAccountsWhatsAppSummary() {
  const branch = document.getElementById('expiryBranchFilter')?.value || 'Kota Sentosa';
  if (!window.pmgOneDriveSync || typeof window.pmgOneDriveSync.getAccountsSubmissionSummary !== 'function') {
    showExpiryToast('OneDrive Sync engine not ready.');
    return;
  }

  const summary = window.pmgOneDriveSync.getAccountsSubmissionSummary(branch);
  const invStr = `${summary.invoicesCount} doc(s)${summary.invoicesTotal > 0 ? ` (~RM ${summary.invoicesTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })})` : ''}`;
  const cnStr = `${summary.creditNotesCount} doc(s)${summary.creditNotesTotal > 0 ? ` (~RM ${summary.creditNotesTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })})` : ''}`;
  const vendorListStr = summary.vendors.length > 0 ? summary.vendors.join(', ') : 'Pending upload';

  const shareLink = summary.shareLink || '[Please click "OneDrive Link" in Hub to attach link]';

  const text = `*PMG PHARMACY (${summary.branch}) - MONTHLY ACCOUNTS SUBMISSION*\n` +
    `• *Period:* ${summary.month} ${summary.year}\n\n` +
    `• *Invoices (INV):* ${invStr}\n` +
    `• *Credit Notes (CN):* ${cnStr}\n` +
    `• *Vendors (${summary.vendors.length}):* ${vendorListStr}\n\n` +
    `• *OneDrive Folder Link:*\n${shareLink}\n\n` +
    `_Arranged per Accounts SOP:_\n` +
    `Year (${summary.year}) -> Month (${summary.month}) -> Invoices / Credit Note -> Vendor Folders`;

  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => {
      showExpiryToast('Copied WhatsApp Accounts Summary to clipboard!');
    }).catch(() => {
      prompt('Copy your WhatsApp summary:', text);
    });
  } else {
    prompt('Copy your WhatsApp summary:', text);
  }
}

function promptSetOneDriveShareLink() {
  const branch = document.getElementById('expiryBranchFilter')?.value || 'Kota Sentosa';
  const bKey = `pmg_onedrive_share_link_${branch.replace(/\s+/g, '_').toUpperCase()}`;
  const current = localStorage.getItem(bKey) || localStorage.getItem('pmg_onedrive_share_link') || '';

  if (current) {
    const choice = confirm(
      `🔗 OneDrive Folder Link is currently set:\n\n${current}\n\nClick OK to open this link in a new tab, or Cancel to edit/change the link.`
    );
    if (choice) {
      window.open(current, '_blank');
      return;
    }
  }

  const res = prompt(
    `🔗 OneDrive Folder Link for ${branch} Accounts Submission:\n(Paste the link generated from your company OneDrive to share with your accounts officer)`,
    current
  );

  if (res !== null) {
    const trimmed = res.trim();
    if (trimmed) {
      localStorage.setItem(bKey, trimmed);
      localStorage.setItem('pmg_onedrive_share_link', trimmed);
      showExpiryToast('✅ Accounts OneDrive link saved!');
    } else {
      localStorage.removeItem(bKey);
      showExpiryToast('OneDrive link cleared.');
    }
    updateAccountsShareUi(branch);
  }
}

// ─── MULTI-BATCH / PRODUCT EXPIRY EXPLORER ─────────────────────────────────────
let currentExplorerProductKey = '';

function openSkuBatchExplorerModal(productKeyOrRowId) {
  if (!productKeyOrRowId) return;
  currentExplorerProductKey = String(productKeyOrRowId).trim();
  const modal = document.getElementById('skuBatchExplorerModal');
  const codeEl = document.getElementById('batchExplorerSkuCode');
  const nameEl = document.getElementById('batchExplorerSkuName');
  const tbody = document.getElementById('batchExplorerTbody');
  const qtyBadge = document.getElementById('batchExplorerTotalQtyBadge');
  if (!modal || !tbody) return;

  const targetKey = currentExplorerProductKey;
  const clearedSet = getClearedExpiryKeys();

  // Find all matches for this product key
  const allMatches = expiryItems.filter(x => {
    if (!x) return false;
    const k = getExpiryProductPoolingKey(x);
    if (k && k === targetKey) return true;
    if (targetKey.startsWith('ROW_') && String(x.rowId) === targetKey.slice(4)) return true;
    if (String(x.rowId) === targetKey) return true;
    // Fallback if someone passed an itemCode
    if (x.itemCode && String(x.itemCode).trim() === targetKey && String(x.itemCode).toUpperCase() !== 'N/A') return true;
    return false;
  });

  // Filter for ACTIVE (non-cleared) batches only!
  const activeMatches = allMatches.filter(x => !isItemMarkedDoneOrCleared(x, clearedSet));

  // If all batches are cleared, dismiss modal immediately and notify user
  if (activeMatches.length === 0) {
    closeSkuBatchExplorerModal();
    if (allMatches.length > 0) {
      showExpiryToast('✅ All batches for this item have been cleared!');
    }
    renderExpiryUI();
    return;
  }

  activeMatches.sort((a, b) => {
    const dA = parseExpiryDate(a.expiryDate);
    const dB = parseExpiryDate(b.expiryDate);
    if (!dA && !dB) return 0;
    if (!dA) return 1;
    if (!dB) return -1;
    return dA.getTime() - dB.getTime();
  });

  const first = activeMatches[0] || {};
  const hasCode = first.itemCode && String(first.itemCode).trim() !== '' && String(first.itemCode).toUpperCase() !== 'N/A';
  if (codeEl) {
    codeEl.textContent = hasCode ? first.itemCode : (first.itemDescription || 'Product Batches');
  }
  if (nameEl) {
    nameEl.textContent = hasCode ? (first.itemDescription || '') : '';
  }

  let totalQty = 0;
  tbody.innerHTML = activeMatches.map((m, i) => {
    if (!m.rowId || String(m.rowId).trim() === '' || String(m.rowId).trim() === 'undefined') {
      m.rowId = getExpiryRowUid(m, i);
    }
    const qty = parseFloat(m.remainingQty !== undefined ? m.remainingQty : m.quantity) || 0;
    totalQty += qty;
    const h = calculateExpiryHorizon(m.expiryDate);
    const cost = parseFloat(m.unitCost || m.costPrice || 0);
    const safeRowId = escHtml(String(m.rowId).replace(/'/g, "\\'"));

    let hBadge = 'bg-blue-100 text-blue-700';
    if (h.level === 'critical' || h.level === 'expired') hBadge = 'bg-rose-100 text-rose-700 font-bold';
    else if (h.level === 'urgent') hBadge = 'bg-amber-100 text-amber-800 font-bold';
    else if (h.level === 'kpi') hBadge = 'bg-yellow-100 text-yellow-800 font-bold';

    return `
      <tr class="border-b hover:bg-slate-50 transition" id="batchExplorerRow_${safeRowId}">
        <td class="p-2.5 font-mono font-bold text-slate-800">
          ${escHtml(m.batchNumber || 'N/A')}
          ${i === 0 ? '<span class="ml-1 text-[9px] bg-emerald-100 text-emerald-800 px-1 py-0.5 rounded font-bold">Earliest Expiry</span>' : ''}
        </td>
        <td class="p-2.5 text-center font-mono font-bold text-slate-900">${formatExpiryDateDisplay(m.expiryDate)}</td>
        <td class="p-2.5 text-center">
          <span class="inline-block px-2 py-0.5 rounded text-[10px] font-bold ${hBadge}">
            ${h.daysLeft !== null ? (h.daysLeft < 0 ? 'EXPIRED' : `${h.daysLeft}d left (${h.monthsLeft}m)`) : 'Valid'}
          </span>
        </td>
        <td class="p-2.5 text-center">
          <input type="number" min="0" step="1" value="${qty}"
            class="w-16 text-center text-xs font-bold border border-gray-300 rounded px-1.5 py-1 focus:ring-1 focus:ring-blue-400 focus:border-blue-400 bg-white"
            onchange="updateBatchExplorerQty('${safeRowId}', this.value)"
            title="Edit quantity for batch ${escHtml(m.batchNumber || '')}">
        </td>
        <td class="p-2.5 text-right font-mono font-semibold text-slate-700">RM ${cost.toFixed(2)}</td>
        <td class="p-2.5 text-slate-600 text-xs">
          <div class="font-semibold text-slate-800">
            ${escHtml(getItemActionPlan(m) || '—')}
          </div>
          <div class="mt-1.5 flex items-center gap-1.5 flex-wrap">
            <button type="button" data-action="batch-done-clear" data-row-id="${safeRowId}" onclick="markBatchItemDoneClear('${safeRowId}', this, event)"
              class="px-2 py-1 rounded text-[10px] font-bold bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-300 transition cursor-pointer flex items-center gap-1 shadow-2xs"
              title="Mark this specific batch as cleared">
              <i class="fa-solid fa-check text-emerald-600"></i> Done Clear
            </button>
            <button type="button" onclick="quickAddBatchToWriteOff('${safeRowId}')"
              class="px-2 py-1 rounded text-[10px] font-bold ${selectedWriteOffRowIds.has(String(m.rowId)) ? 'bg-rose-100 text-rose-800 border border-rose-300' : 'bg-slate-100 hover:bg-rose-50 text-slate-700 hover:text-rose-700 border border-slate-200'} transition cursor-pointer flex items-center gap-1 shadow-2xs"
              title="Add this batch to HQ write-off form">
              <i class="fa-solid fa-file-invoice text-rose-600"></i> ${selectedWriteOffRowIds.has(String(m.rowId)) ? 'In Write-Off' : 'Write Off'}
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join('');

  if (qtyBadge) qtyBadge.textContent = `${totalQty} Units Total across ${activeMatches.length} Batch${activeMatches.length > 1 ? 'es' : ''}`;
  modal.classList.remove('hidden');
}

async function updateBatchExplorerQty(rowId, newQty) {
  const num = parseFloat(newQty);
  if (isNaN(num) || num < 0) {
    showExpiryToast('⚠️ Please enter a valid quantity.');
    return;
  }

  // If user sets qty to 0, mark as Done Clear automatically!
  if (num === 0) {
    markBatchItemDoneClear(rowId);
    return;
  }

  const item = findExpiryItemById(rowId);
  if (!item) return;

  item.quantity = num;
  item.remainingQty = num;
  const nowIso = new Date().toISOString();
  item.lastUpdated = nowIso;

  recordUserEdit(item, {
    quantity: num,
    status: item.status || 'Active',
    lastUpdated: nowIso
  });

  saveLocalExpiryData({ skipHeal: true });
  schedulePushExpiryEditsVaultToCloud(true);
  renderExpiryUI();

  if (typeof currentExplorerProductKey !== 'undefined' && currentExplorerProductKey && !document.getElementById('skuBatchExplorerModal')?.classList.contains('hidden')) {
    openSkuBatchExplorerModal(currentExplorerProductKey);
  }

  showExpiryToast(`✅ Batch quantity updated to ${num}`);

  pushExpiryUpdateToSheets(item.rowId, num, item.status, item.expiryDate).catch(console.warn);
}
window.updateBatchExplorerQty = updateBatchExplorerQty;

async function markBatchItemDoneClear(rowId, btnEl = null, ev = null) {
  if (ev) {
    try {
      ev.stopPropagation();
      ev.preventDefault();
    } catch (_) {}
  }

  // 1. Instant optimistic DOM removal in explorer modal (0ms latency feedback)
  const safeId = String(rowId || '').trim();
  const tr = btnEl?.closest('tr') || (safeId ? document.getElementById(`batchExplorerRow_${safeId}`) : null);
  if (tr) {
    tr.style.transition = 'opacity 0.18s ease-out, transform 0.18s ease-out';
    tr.style.opacity = '0';
    tr.style.transform = 'translateX(24px)';
    setTimeout(() => {
      if (tr && tr.parentNode) tr.parentNode.removeChild(tr);
    }, 180);
  }

  const item = findExpiryItemById(rowId);
  if (!item) {
    console.warn('[markBatchItemDoneClear] Item not found:', rowId);
    return;
  }

  // Race condition prevention: Pause background auto-polling for 15 seconds
  if (typeof window.pausePmgSyncPolling === 'function') {
    window.pausePmgSyncPolling(15000);
  }

  // 2. Instantly mark as cleared in-memory and in persistent tombstone (batched single write)
  const nowIso = new Date().toISOString();
  const session = typeof getSession === 'function' ? getSession() : null;
  const userName = session?.displayName || localStorage.getItem('pmg_user_name') || 'Pharmacist';
  const targetKey = getExpiryItemKey(item);
  const targetServerKey = buildCanonicalServerItemKey(item);
  const targetIdStr = item.rowId !== undefined && item.rowId !== null ? String(item.rowId).trim() : '';

  const b = (item.branch || 'Kota Sentosa').trim().toUpperCase();
  const c = normalizeProductCode(item.itemCode);
  const d = normalizeProductDesc(item.itemDescription);
  const bt = normalizeBatchNumber(item.batchNumber);
  const expCanon = getCanonicalExpiryDate(item.expiryDate);
  const canonBatchKey = `${b}|${c ? 'C_' + c : 'D_' + d.slice(0, 30)}|${bt || 'NO_BATCH'}|${expCanon}`;
  const legacyBatchKey = (bt && bt !== 'N/A') ? bt : 'NO_BATCH';
  const poolingKey = getExpiryProductPoolingKey(item);

  removeReactivatedExpiryKeysForItem(item);
  beginClearedKeysBatch();
  try {
    if (targetIdStr && targetIdStr !== 'undefined' && targetIdStr !== 'null') {
      addClearedExpiryKey(`ROW_${targetIdStr}`);
      addClearedExpiryKey(targetIdStr);
    }
    if (targetKey) addClearedExpiryKey(targetKey);
    if (targetServerKey) addClearedExpiryKey(targetServerKey);
    if (canonBatchKey) addClearedExpiryKey(canonBatchKey);
    if (c && c !== 'N/A') addClearedExpiryKey(`${b}|${c}|${legacyBatchKey}`);
    if (poolingKey) addClearedExpiryKey(`${poolingKey}|${bt || 'NO_BATCH'}|${expCanon}`);

    expiryItems.forEach(it => {
      if (!it) return;
      const itIdStr = it.rowId !== undefined && it.rowId !== null ? String(it.rowId).trim() : '';
      const isSameId = targetIdStr && targetIdStr !== 'undefined' && itIdStr === targetIdStr;
      const isSameKey = targetKey && (getExpiryItemKey(it) === targetKey);
      const itCanonBatchKey = `${(it.branch || 'Kota Sentosa').trim().toUpperCase()}|${normalizeProductCode(it.itemCode) ? 'C_' + normalizeProductCode(it.itemCode) : 'D_' + normalizeProductDesc(it.itemDescription).slice(0, 30)}|${normalizeBatchNumber(it.batchNumber) || 'NO_BATCH'}|${getCanonicalExpiryDate(it.expiryDate)}`;
      const isSameBatch = canonBatchKey && (itCanonBatchKey === canonBatchKey);

      if (isSameId || isSameKey || isSameBatch) {
        it.status = 'DONE';
        it.quantity = 0;
        it.remainingQty = 0;
        it.clearedAt = nowIso;
        it.lastUpdated = nowIso;
        it.updatedBy = userName;
        if (itIdStr && itIdStr !== 'undefined' && itIdStr !== 'null') {
          addClearedExpiryKey(`ROW_${itIdStr}`);
          addClearedExpiryKey(itIdStr);
          selectedWriteOffRowIds.delete(itIdStr);
        }
      }
    });
  } finally {
    endClearedKeysBatch();
  }

  recordUserEdit(item, {
    status: 'DONE',
    quantity: 0,
    clearedAt: nowIso,
    lastUpdated: nowIso
  });

  if (targetIdStr) {
    selectedWriteOffRowIds.delete(targetIdStr);
  }
  saveAccumulatedWriteOffItems();
  updateWriteOffSelectedCounter();

  // 3. Persist locally and update background main table immediately
  saveLocalExpiryData({ skipHeal: true });
  schedulePushExpiryEditsVaultToCloud(true);
  renderExpiryUI();

  // 4. Check remaining active batches for this product in explorer modal
  const clearedSet = getClearedExpiryKeys();
  const remainingActive = expiryItems.filter(x => {
    if (!x) return false;
    const k = getExpiryProductPoolingKey(x);
    const matchesProduct = (k && k === currentExplorerProductKey) || (String(x.rowId) === currentExplorerProductKey);
    return matchesProduct && !isItemMarkedDoneOrCleared(x, clearedSet);
  });

  if (remainingActive.length === 0) {
    closeSkuBatchExplorerModal();
    showExpiryToast(`✅ Batch ${item.batchNumber || ''} marked as Done Clear! (All batches completed)`);
  } else {
    if (typeof currentExplorerProductKey !== 'undefined' && currentExplorerProductKey && !document.getElementById('skuBatchExplorerModal')?.classList.contains('hidden')) {
      openSkuBatchExplorerModal(currentExplorerProductKey);
    }
    showExpiryToast(`✅ Batch ${item.batchNumber || ''} marked as Done Clear! (${remainingActive.length} remaining)`);
  }

  // 5. Background cloud sync without blocking UI
  try {
    pushExpiryUpdateToSheets(item.rowId, 0, 'DONE', item.expiryDate, {
      branch: item.branch,
      itemCode: item.itemCode,
      itemDescription: item.itemDescription,
      batchNumber: item.batchNumber
    }).catch(console.warn);
  } catch (err) {
    console.warn('[markBatchItemDoneClear] Cloud sync warning:', err);
  }
}
window.markBatchItemDoneClear = markBatchItemDoneClear;
function closeSkuBatchExplorerModal() {
  const modal = document.getElementById('skuBatchExplorerModal');
  if (modal) modal.classList.add('hidden');
}

function filterExpiryByCurrentSku() {
  if (!currentExplorerProductKey) return;
  const matches = expiryItems.filter(x => getExpiryProductPoolingKey(x) === currentExplorerProductKey);
  const first = matches[0];
  const query = first ? (first.itemDescription || '') : currentExplorerProductKey;

  const searchInput = document.getElementById('expirySearchInput');
  if (searchInput) {
    searchInput.value = query;
  }
  const clearBtn = document.getElementById('expirySearchClearBtn');
  if (clearBtn) clearBtn.classList.remove('hidden');

  activeExpiryFilter.search = query;
  closeSkuBatchExplorerModal();
  expiryCurrentPage = 1;
  renderExpiryUI();
}

// ─── WRITE-OFF SELECTION & 100% HQ COMPLIANT FORM ENGINE ───────────────────────
const selectedWriteOffRowIds = new Set();
let activeWriteOffFormType = 'poison'; // 'poison' | 'non_poison' | 'all'

function isWriteOffActionPlan(str) {
  if (!str) return false;
  const s = String(str).toLowerCase().trim();
  return s.includes('write-off') || s.includes('writeoff') || s.includes('write off') || s.includes('dispose') || s.includes('disposal');
}

function isItemPoison(item) {
  if (!item) return false;
  if (item.writeOffClassification === 'poison') return true;
  if (item.writeOffClassification === 'non_poison') return false;
  if (item.category && String(item.category).toUpperCase() === 'POISON') return true;
  if (item.category && ['OTC', 'PC', 'M&B', 'SUP', 'FA', 'EC', 'F&B', 'H&L'].includes(String(item.category).toUpperCase())) return false;

  // O(1) indexed policy lookup instead of O(5,200) linear scan
  const found = typeof getHqPolicyForItem === 'function' ? getHqPolicyForItem(item) : null;
  if (found && found.category) {
    return String(found.category).toUpperCase() === 'POISON';
  }

  const desc = String(item.itemDescription || '').toUpperCase();
  if (desc.match(/\b(SHAMPOO|SOAP|LOTION|TOOTHPASTE|DIAPER|WIPES|BANDAGE|PLASTER|TEA|COFFEE|CANDY|LOZENGES|MASK|SANITIZER|SUPPLEMENT|VITAMIN|PROBIOTIC|CREAM CHEESE|HONEY|TOILETRIES)\b/)) {
    return false;
  }
  if (desc.match(/\b(TAB|CAP|SYRUP|SUSPENSION|INJ|INJECTION|DROPS|SOLUTION|CREAM|OINTMENT|MG|MCG|ML)\b/)) {
    return true;
  }
  return false;
}

function loadAccumulatedWriteOffItems() {
  selectedWriteOffRowIds.clear();
  let saved = [];
  try {
    saved = JSON.parse(localStorage.getItem('pmg_accumulated_write_off_ids') || '[]');
    if (Array.isArray(saved)) {
      saved.forEach(id => {
        if (id !== undefined && id !== null && String(id).trim() !== '' && String(id) !== 'undefined' && String(id) !== 'null') {
          selectedWriteOffRowIds.add(String(id).trim());
        }
      });
    }
  } catch (e) {}

  const clearedSet = typeof getClearedExpiryKeys === 'function' ? getClearedExpiryKeys() : null;

  if (Array.isArray(expiryItems)) {
    expiryItems.forEach(it => {
      if (!it || !it.rowId) return;
      if (isItemMarkedDoneOrCleared(it, clearedSet) || it.status === 'DONE' || it.status === 'Cleared' || it.status === 'WRITTEN-OFF') {
        return;
      }
      if (isWriteOffActionPlan(it.actionPlan)) {
        selectedWriteOffRowIds.add(String(it.rowId).trim());
      }
    });

    // STRICT VALIDATION & PRUNING:
    // Any ID in selectedWriteOffRowIds MUST correspond to a real, ACTIVE (not cleared/done) item in expiryItems
    const validIds = new Set();
    selectedWriteOffRowIds.forEach(id => {
      const it = findExpiryItemById(id);
      if (it && !isItemMarkedDoneOrCleared(it, clearedSet) && it.status !== 'DONE' && it.status !== 'Cleared' && it.status !== 'WRITTEN-OFF') {
        const qty = Number(it.quantity !== undefined ? it.quantity : it.remainingQty);
        if (qty > 0 || isNaN(qty)) {
          if (isWriteOffActionPlan(it.actionPlan)) {
            validIds.add(String(id));
          } else if (Array.isArray(saved) && saved.includes(String(id)) && (!it.actionPlan || it.actionPlan === '')) {
            validIds.add(String(id));
          }
        }
      }
    });
    selectedWriteOffRowIds.clear();
    validIds.forEach(id => selectedWriteOffRowIds.add(id));
  }

  const prevSuppress = _suppressExpiryCloudVaultPush;
  _suppressExpiryCloudVaultPush = true;
  try {
    saveAccumulatedWriteOffItems();
  } finally {
    _suppressExpiryCloudVaultPush = prevSuppress;
  }
  updateWriteOffSelectedCounter();
}

function saveAccumulatedWriteOffItems() {
  try {
    localStorage.setItem('pmg_accumulated_write_off_ids', JSON.stringify(Array.from(selectedWriteOffRowIds)));
  } catch (e) {}
  if (!_suppressExpiryCloudVaultPush) {
    schedulePushExpiryEditsVaultToCloud(false);
  }
}

// ─── BATCH DECISION & BULK OPERATIONS ENGINE ─────────────────────────────────
const selectedBatchDecisionRowIds = new Set();

function toggleSelectBatchItem(rowId, isChecked) {
  const safeId = String(rowId);
  if (isChecked) {
    selectedBatchDecisionRowIds.add(safeId);
  } else {
    selectedBatchDecisionRowIds.delete(safeId);
  }
  updateBatchDecisionBar();
}
window.toggleSelectBatchItem = toggleSelectBatchItem;

function toggleSelectAllExpiry(isChecked) {
  const displayed = filterExpiryItems();
  displayed.forEach(it => {
    if (it && it.rowId !== undefined && it.rowId !== null) {
      const safeId = String(it.rowId);
      if (isChecked) {
        selectedBatchDecisionRowIds.add(safeId);
      } else {
        selectedBatchDecisionRowIds.delete(safeId);
      }
    }
  });
  updateBatchDecisionBar();
  document.querySelectorAll('.expiry-batch-cb').forEach(cb => {
    const id = cb.getAttribute('data-row-id');
    cb.checked = isChecked && selectedBatchDecisionRowIds.has(String(id));
  });
}
window.toggleSelectAllExpiry = toggleSelectAllExpiry;

function updateBatchDecisionBar(preFilteredItems = null) {
  const count = selectedBatchDecisionRowIds.size;
  const bar = document.getElementById('expiryBatchDecisionBar');
  const countBadge = document.getElementById('batchDecisionCountBadge');
  const allCb = document.getElementById('expirySelectAllCheckbox');

  if (allCb) {
    const displayed = Array.isArray(preFilteredItems)
      ? preFilteredItems
      : (Array.isArray(_lastFilteredExpiryItems) ? _lastFilteredExpiryItems : filterExpiryItems());
    allCb.checked = displayed.length > 0 && displayed.every(d => selectedBatchDecisionRowIds.has(String(d.rowId)));
  }

  if (!bar) return;

  if (count > 0) {
    bar.classList.remove('hidden');
    if (countBadge) countBadge.textContent = `${count} Selected`;
  } else {
    bar.classList.add('hidden');
  }
}
window.updateBatchDecisionBar = updateBatchDecisionBar;

async function bulkMarkSelectedExpiryDone() {
  const ids = Array.from(selectedBatchDecisionRowIds);
  if (ids.length === 0) return;
  if (!confirm(`Mark ${ids.length} selected item(s) as "Done Clear" (sold or cleared)?`)) {
    return;
  }

  showExpiryToast(`⏳ Marking ${ids.length} items as Done Clear…`);
  const nowIso = new Date().toISOString();
  const session = typeof getSession === 'function' ? getSession() : null;
  const userName = session?.displayName || localStorage.getItem('pmg_user_name') || 'Pharmacist';

  const targetCanonBatchKeys = new Set();
  const clearedItemsForSync = [];

  beginClearedKeysBatch();
  beginUserEditsBatch();
  try {
    ids.forEach(id => {
      const it = findExpiryItemById(id);
      if (it) {
        it.status = 'DONE';
        it.quantity = 0;
        it.remainingQty = 0;
        it.clearedAt = nowIso;
        it.lastUpdated = nowIso;
        it.updatedBy = userName;
        removeReactivatedExpiryKeysForItem(it);
        recordUserEdit(it, { status: 'DONE', quantity: 0, clearedAt: nowIso, lastUpdated: nowIso });
        clearedItemsForSync.push({ id, it });

        const targetIdStr = String(it.rowId || id).trim();
        if (targetIdStr && targetIdStr !== 'undefined' && targetIdStr !== 'null') {
          addClearedExpiryKey(`ROW_${targetIdStr}`);
          addClearedExpiryKey(targetIdStr);
        }
        const targetKey = getExpiryItemKey(it);
        if (targetKey) addClearedExpiryKey(targetKey);
        const serverKey = buildCanonicalServerItemKey(it);
        if (serverKey) addClearedExpiryKey(serverKey);

        const b = (it.branch || 'Kota Sentosa').trim().toUpperCase();
        const c = normalizeProductCode(it.itemCode);
        const d = normalizeProductDesc(it.itemDescription);
        const bt = normalizeBatchNumber(it.batchNumber);
        const expCanon = getCanonicalExpiryDate(it.expiryDate);
        const canonBatchKey = `${b}|${c ? 'C_' + c : 'D_' + d.slice(0, 30)}|${bt || 'NO_BATCH'}|${expCanon}`;
        if (canonBatchKey) {
          addClearedExpiryKey(canonBatchKey);
          targetCanonBatchKeys.add(canonBatchKey);
        }
        if (c && c !== 'N/A') addClearedExpiryKey(`${b}|${c}|${bt || 'NO_BATCH'}`);
        const poolingKey = getExpiryProductPoolingKey(it);
        if (poolingKey) addClearedExpiryKey(`${poolingKey}|${bt || 'NO_BATCH'}|${expCanon}`);
      }
    });

    // Single O(N) pass to mark any in-memory duplicates matching any of the cleared batches
    if (targetCanonBatchKeys.size > 0) {
      for (let i = 0; i < expiryItems.length; i++) {
        const dup = expiryItems[i];
        if (!dup) continue;
        const cDup = normalizeProductCode(dup.itemCode);
        const dupCanon = `${(dup.branch || 'Kota Sentosa').trim().toUpperCase()}|${cDup ? 'C_' + cDup : 'D_' + normalizeProductDesc(dup.itemDescription).slice(0, 30)}|${normalizeBatchNumber(dup.batchNumber) || 'NO_BATCH'}|${getCanonicalExpiryDate(dup.expiryDate)}`;
        if (targetCanonBatchKeys.has(dupCanon)) {
          dup.status = 'DONE';
          dup.quantity = 0;
          dup.remainingQty = 0;
          dup.clearedAt = nowIso;
          dup.lastUpdated = nowIso;
          dup.updatedBy = userName;
          if (dup.rowId) {
            addClearedExpiryKey(`ROW_${dup.rowId}`);
            addClearedExpiryKey(String(dup.rowId));
          }
        }
      }
    }
  } finally {
    endUserEditsBatch();
    endClearedKeysBatch();
  }

  selectedBatchDecisionRowIds.clear();
  saveLocalExpiryData({ skipHeal: true });
  schedulePushExpiryEditsVaultToCloud(true);
  renderExpiryUI();

  if (typeof currentExplorerProductKey !== 'undefined' && currentExplorerProductKey && !document.getElementById('skuBatchExplorerModal')?.classList.contains('hidden')) {
    openSkuBatchExplorerModal(currentExplorerProductKey);
  }

  showExpiryToast(`✅ ${ids.length} item(s) marked as Done Clear!`);

  // Sync to Sheets sequentially to prevent Apps Script LockService BUSY_RETRY storms
  (async () => {
    for (const { id, it } of clearedItemsForSync) {
      await pushExpiryUpdateToSheets(id, 0, 'DONE', it.expiryDate, {
        branch: it.branch,
        itemCode: it.itemCode,
        itemDescription: it.itemDescription,
        batchNumber: it.batchNumber
      }).catch(console.warn);
    }
  })();
}
window.bulkMarkSelectedExpiryDone = bulkMarkSelectedExpiryDone;

function bulkAddSelectedToWriteOff() {
  const ids = Array.from(selectedBatchDecisionRowIds);
  if (ids.length === 0) return;

  const nowIso = new Date().toISOString();
  const itemsToPush = [];

  beginUserEditsBatch();
  try {
    ids.forEach(id => {
      selectedWriteOffRowIds.add(String(id));
      const it = findExpiryItemById(id);
      if (it) {
        it.actionPlan = 'Write-off / Dispose';
        it.actionPlanUpdatedAt = nowIso;
        it.lastUpdated = nowIso;
        recordUserEdit(it, { actionPlan: 'Write-off / Dispose', actionPlanUpdatedAt: nowIso, lastUpdated: nowIso });
        itemsToPush.push(it);
      }
    });
  } finally {
    endUserEditsBatch();
  }

  selectedBatchDecisionRowIds.clear();
  saveLocalExpiryData({ skipHeal: true });
  saveAccumulatedWriteOffItems();
  schedulePushExpiryEditsVaultToCloud(true);
  updateWriteOffSelectedCounter();
  renderExpiryUI();

  (async () => {
    for (const it of itemsToPush) {
      await pushExpiryUpdateToSheets(it.rowId, it.quantity, it.status, it.expiryDate, {
        actionPlan: 'Write-off / Dispose',
        actionPlanUpdatedAt: nowIso,
        branch: it.branch,
        itemCode: it.itemCode,
        itemDescription: it.itemDescription,
        batchNumber: it.batchNumber
      }).catch(console.warn);
    }
  })();

  openStockWriteOffModal();
  showExpiryToast(`✅ Added ${ids.length} item(s) to HQ Write-Off Form.`);
}
window.bulkAddSelectedToWriteOff = bulkAddSelectedToWriteOff;

function bulkSetSelectedActionPlan(planValue) {
  if (!planValue) return;
  const ids = Array.from(selectedBatchDecisionRowIds);
  if (ids.length === 0) return;

  const finalPlan = planValue === '__CLEAR__' ? '' : planValue;
  const nowIso = new Date().toISOString();
  const itemsToPush = [];

  beginUserEditsBatch();
  try {
    ids.forEach(id => {
      const it = findExpiryItemById(id);
      if (it) {
        const planToSet = (finalPlan === '' && isItemBelow9Months(it)) ? 'Closely monitor' : finalPlan;
        it.actionPlan = planToSet;
        it.actionPlanUpdatedAt = nowIso;
        it.lastUpdated = nowIso;
        if (planToSet === 'Write-off / Dispose') {
          selectedWriteOffRowIds.add(String(id));
        } else {
          selectedWriteOffRowIds.delete(String(id));
        }
        recordUserEdit(it, { actionPlan: planToSet, actionPlanUpdatedAt: nowIso, lastUpdated: nowIso });
        itemsToPush.push({ it, planToSet });
      }
    });
  } finally {
    endUserEditsBatch();
  }

  selectedBatchDecisionRowIds.clear();
  saveLocalExpiryData({ skipHeal: true });
  saveAccumulatedWriteOffItems();
  schedulePushExpiryEditsVaultToCloud(true);
  updateWriteOffSelectedCounter();
  renderExpiryUI();

  (async () => {
    for (const { it, planToSet } of itemsToPush) {
      await pushExpiryUpdateToSheets(it.rowId, it.quantity, it.status, it.expiryDate, {
        actionPlan: planToSet,
        actionPlanUpdatedAt: nowIso,
        branch: it.branch,
        itemCode: it.itemCode,
        itemDescription: it.itemDescription,
        batchNumber: it.batchNumber
      }).catch(console.warn);
    }
  })();

  showExpiryToast(`✅ Updated action plan for ${ids.length} item(s).`);
}
window.bulkSetSelectedActionPlan = bulkSetSelectedActionPlan;

function clearBatchDecisionSelection() {
  selectedBatchDecisionRowIds.clear();
  updateBatchDecisionBar();
  document.querySelectorAll('.expiry-batch-cb').forEach(cb => cb.checked = false);
  const allCb = document.getElementById('expirySelectAllCheckbox');
  if (allCb) allCb.checked = false;
}
window.clearBatchDecisionSelection = clearBatchDecisionSelection;

function toggleSelectWriteOffItem(rowId, isChecked) {
  const safeId = String(rowId);
  const item = findExpiryItemById(safeId);
  const nowIso = new Date().toISOString();
  if (isChecked) {
    selectedWriteOffRowIds.add(safeId);
    if (item && (!item.actionPlan || item.actionPlan === '' || item.actionPlan === 'Closely monitor')) {
      item.actionPlan = 'Write-off / Dispose';
      item.actionPlanUpdatedAt = nowIso;
      item.lastUpdated = nowIso;
      recordUserEdit(item, { actionPlan: 'Write-off / Dispose', actionPlanUpdatedAt: nowIso, lastUpdated: nowIso });
      saveLocalExpiryData({ skipHeal: true });
      schedulePushExpiryEditsVaultToCloud(true);
      pushExpiryUpdateToSheets(item.rowId, item.quantity, item.status, item.expiryDate, {
        actionPlan: 'Write-off / Dispose',
        actionPlanUpdatedAt: nowIso,
        branch: item.branch,
        itemCode: item.itemCode,
        itemDescription: item.itemDescription,
        batchNumber: item.batchNumber
      }).catch(console.warn);
    }
    saveAccumulatedWriteOffItems();
    updateWriteOffSelectedCounter();
  } else {
    selectedWriteOffRowIds.delete(safeId);
    if (item && isWriteOffActionPlan(item.actionPlan)) {
      const resetPlan = isItemBelow9Months(item) ? 'Closely monitor' : '';
      item.actionPlan = resetPlan;
      item.actionPlanUpdatedAt = nowIso;
      item.lastUpdated = nowIso;
      recordUserEdit(item, { actionPlan: resetPlan, actionPlanUpdatedAt: nowIso, lastUpdated: nowIso });
      saveLocalExpiryData({ skipHeal: true });
      schedulePushExpiryEditsVaultToCloud(true);
      pushExpiryUpdateToSheets(item.rowId, item.quantity, item.status, item.expiryDate, {
        actionPlan: resetPlan,
        actionPlanUpdatedAt: nowIso,
        branch: item.branch,
        itemCode: item.itemCode,
        itemDescription: item.itemDescription,
        batchNumber: item.batchNumber
      }).catch(console.warn);
    }
    saveAccumulatedWriteOffItems();
    updateWriteOffSelectedCounter();
  }
  renderExpiryUI();
}

function updateWriteOffSelectedCounter(preFilteredItems = null) {
  const count = selectedWriteOffRowIds.size;
  const countEl = document.getElementById('writeOffSelectedCount');
  const btnEl = document.getElementById('btnOpenWriteOffModal');
  const dock = document.getElementById('writeOffAccumulationDock');
  const dockBadge = document.getElementById('dockWriteOffCountBadge');
  const dockSub = document.getElementById('dockWriteOffSubtext');

  if (countEl) countEl.textContent = count;
  if (btnEl) {
    if (count > 0) {
      btnEl.classList.remove('hidden');
      btnEl.innerHTML = `<i class="fa-solid fa-file-invoice"></i> HQ Write-Off (${count})`;
    } else {
      btnEl.classList.add('hidden');
    }
  }

  if (dock) {
    if (count > 0) {
      dock.classList.remove('hidden');
      if (dockBadge) dockBadge.textContent = `${count} Items`;
      if (dockSub) dockSub.textContent = `${count} item(s) accumulated for HQ Write-Off Form`;
    } else {
      dock.classList.add('hidden');
    }
  }

  const allCb = document.getElementById('expirySelectAllCheckbox');
  if (allCb) {
    const displayed = Array.isArray(preFilteredItems)
      ? preFilteredItems
      : (Array.isArray(_lastFilteredExpiryItems) ? _lastFilteredExpiryItems : null);
    if (displayed) {
      allCb.checked = displayed.length > 0 && displayed.every(d => selectedWriteOffRowIds.has(String(d.rowId)));
    }
  }
}

function clearAllWriteOffSelection(skipConfirm = false) {
  if (selectedWriteOffRowIds.size === 0) {
    try {
      localStorage.removeItem('pmg_accumulated_write_off_ids');
    } catch (e) {}
    saveAccumulatedWriteOffItems();
    updateWriteOffSelectedCounter();
    return;
  }
  const count = selectedWriteOffRowIds.size;
  if (!skipConfirm) {
    const confirmMsg = count === 1
      ? 'Remove this item from the HQ Write-Off queue? (It will remain in your expiry list)'
      : `Remove all ${count} accumulated item(s) from the Write-Off queue? (They will remain in your expiry list)`;
    if (!confirm(confirmMsg)) {
      return;
    }
  }
  let modified = false;
  beginUserEditsBatch();
  try {
    selectedWriteOffRowIds.forEach(id => {
      const item = findExpiryItemById(id);
      if (item && isWriteOffActionPlan(item.actionPlan)) {
        const resetPlan = isItemBelow9Months(item) ? 'Closely monitor' : '';
        item.actionPlan = resetPlan;
        recordUserEdit(item, { actionPlan: resetPlan });
        pushExpiryUpdateToSheets(item.rowId, item.quantity, item.status, item.expiryDate, {
          actionPlan: resetPlan,
          branch: item.branch,
          itemCode: item.itemCode,
          itemDescription: item.itemDescription,
          batchNumber: item.batchNumber
        }).catch(console.warn);
        modified = true;
      }
    });
  } finally {
    endUserEditsBatch();
  }
  if (modified) {
    saveLocalExpiryData({ skipHeal: true });
  }
  selectedWriteOffRowIds.clear();
  try {
    localStorage.removeItem('pmg_accumulated_write_off_ids');
  } catch (e) {}
  saveAccumulatedWriteOffItems();
  updateWriteOffSelectedCounter();
  renderExpiryUI();
  if (typeof renderWriteOffModalItems === 'function') {
    renderWriteOffModalItems();
  }
  closeStockWriteOffModal();
  showExpiryToast(count === 1 ? 'Removed item from Write-Off queue.' : `Removed ${count} item(s) from Write-Off queue.`);
}

function showWriteOffActionPrompt(item) {
  dismissWriteOffAlertBanner();
  if (!item) return;

  const count = selectedWriteOffRowIds.size;
  const isPoison = isItemPoison(item);

  const banner = document.createElement('div');
  banner.id = 'writeOffAlertBanner';
  banner.className = 'fixed top-16 right-4 sm:right-8 z-50 bg-slate-900/95 backdrop-blur-md border-2 border-rose-500 text-white p-4 rounded-2xl shadow-2xl max-w-md w-full animate-in slide-in-from-top-4 duration-200';
  banner.innerHTML = `
    <div class="flex items-start gap-3">
      <div class="w-10 h-10 rounded-xl bg-gradient-to-br from-rose-500 to-rose-700 flex items-center justify-center text-lg flex-shrink-0 shadow-lg text-white">
        <i class="fa-solid fa-trash-can"></i>
      </div>
      <div class="flex-1 min-w-0">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-1.5">
            <span class="font-extrabold text-sm text-white">Added to Write-Off Queue</span>
            <span class="text-[10px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider ${isPoison ? 'bg-rose-500/30 text-rose-200 border border-rose-400/50' : 'bg-blue-500/30 text-blue-200 border border-blue-400/50'}">
              ${isPoison ? '☠️ Poison' : '📦 Non-Poison'}
            </span>
          </div>
          <button type="button" onclick="dismissWriteOffAlertBanner()" class="text-gray-400 hover:text-white p-1 transition cursor-pointer">
            <i class="fa-solid fa-xmark text-sm"></i>
          </button>
        </div>
        
        <p class="text-xs text-rose-100 font-bold truncate mt-1">${escHtml(item.itemDescription || 'Unknown SKU')}</p>
        <div class="text-[11px] text-gray-300 mt-0.5 flex flex-wrap gap-x-2">
          <span>Code: <b class="font-mono text-white">${escHtml(item.itemCode || '-')}</b></span>
          <span>Qty: <b class="text-white">${item.quantity || 1}</b></span>
          <span>Exp: <b class="font-mono text-white">${formatExpiryDateDisplay(item.expiryDate)}</b></span>
        </div>

        <div class="mt-3 p-2.5 bg-rose-950/70 rounded-xl border border-rose-800/60 flex items-center justify-between text-xs">
          <div>
            <div class="text-[10px] uppercase font-bold text-rose-300 tracking-wider">Accumulated in 1 Form</div>
            <div class="text-xs font-bold text-white">${count} item(s) ready for submission</div>
          </div>
          <span class="text-xs font-extrabold font-mono text-rose-200 bg-rose-900/80 px-2.5 py-1 rounded-lg border border-rose-700">
            ${count} Items
          </span>
        </div>

        <div class="mt-3.5 flex items-center gap-2">
          <button type="button" onclick="openStockWriteOffModal(); dismissWriteOffAlertBanner();"
            class="flex-1 py-2 px-3 bg-rose-600 hover:bg-rose-500 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 shadow-md hover:shadow-rose-600/30 transition cursor-pointer">
            <i class="fa-solid fa-file-invoice"></i> Open HQ Write-Off Form (${count})
          </button>
          <button type="button" onclick="dismissWriteOffAlertBanner()"
            class="py-2 px-3 bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white rounded-xl font-semibold text-xs transition cursor-pointer">
            + Keep Adding
          </button>
        </div>
      </div>
    </div>
  `;

  document.body.appendChild(banner);
  if (window._writeOffAlertTimeout) clearTimeout(window._writeOffAlertTimeout);
  window._writeOffAlertTimeout = setTimeout(() => {
    dismissWriteOffAlertBanner();
  }, 10000);
}

function dismissWriteOffAlertBanner() {
  const el = document.getElementById('writeOffAlertBanner');
  if (el) el.remove();
}

function openStockWriteOffModal() {
  if (selectedWriteOffRowIds.size === 0) {
    alert('Please select at least 1 item or set Action Plan to "Write-off / Dispose" to generate a Write-Off form.');
    return;
  }
  const modal = document.getElementById('stockWriteOffModal');
  if (!modal) return;

  const dateInput = document.getElementById('writeOffSubmissionDate');
  if (dateInput && !dateInput.value) {
    const now = new Date();
    dateInput.value = now.toISOString().split('T')[0];
  }

  setWriteOffFormType(activeWriteOffFormType || 'poison');
  modal.classList.remove('hidden');
}

function closeStockWriteOffModal() {
  const modal = document.getElementById('stockWriteOffModal');
  if (modal) modal.classList.add('hidden');
  const searchInput = document.getElementById('writeOffModalSearchAdd');
  if (searchInput) searchInput.value = '';
  const resContainer = document.getElementById('writeOffModalSearchResults');
  if (resContainer) {
    resContainer.classList.add('hidden');
    resContainer.innerHTML = '';
  }
}

function setWriteOffFormType(type) {
  activeWriteOffFormType = type;
  const btnPoison = document.getElementById('btnWriteOffTypePoison');
  const btnNonPoison = document.getElementById('btnWriteOffTypeNonPoison');
  const btnAll = document.getElementById('btnWriteOffTypeAll');
  const titleEl = document.getElementById('writeOffModalTitle');

  const inactiveBtnClass = 'px-3 py-1 rounded-lg font-bold text-xs transition text-gray-600 hover:text-gray-900 cursor-pointer';
  if (btnPoison) btnPoison.className = inactiveBtnClass;
  if (btnNonPoison) btnNonPoison.className = inactiveBtnClass;
  if (btnAll) btnAll.className = inactiveBtnClass;

  if (type === 'poison') {
    if (btnPoison) btnPoison.className = 'px-3 py-1 rounded-lg font-bold text-xs transition bg-rose-700 text-white shadow-2xs cursor-pointer';
    if (titleEl) titleEl.textContent = 'HQ Official Poison Stock Write-Off Form';
  } else if (type === 'non_poison') {
    if (btnNonPoison) btnNonPoison.className = 'px-3 py-1 rounded-lg font-bold text-xs transition bg-slate-800 text-white shadow-2xs cursor-pointer';
    if (titleEl) titleEl.textContent = 'HQ Official Non-Poison Stock Write-Off Form';
  } else {
    if (btnAll) btnAll.className = 'px-3 py-1 rounded-lg font-bold text-xs transition bg-blue-700 text-white shadow-2xs cursor-pointer';
    if (titleEl) titleEl.textContent = 'HQ Stock Write-Off Form — All Accumulated Items';
  }
  renderWriteOffModalItems();
}

function toggleItemWriteOffClassification(rowId) {
  const safeId = String(rowId);
  const item = findExpiryItemById(safeId);
  if (!item) return;

  const currentIsP = isItemPoison(item);
  item.writeOffClassification = currentIsP ? 'non_poison' : 'poison';
  saveLocalExpiryData();
  renderWriteOffModalItems();
}

function renderWriteOffModalItems() {
  const tbody = document.getElementById('writeOffItemsTbody');
  const totalCostSumEl = document.getElementById('writeOffTotalCostSum');
  if (!tbody) return;

  const allSelectedItems = expiryItems.filter(it => selectedWriteOffRowIds.has(String(it.rowId)));

  const poisonItems = allSelectedItems.filter(it => isItemPoison(it));
  const nonPoisonItems = allSelectedItems.filter(it => !isItemPoison(it));

  const pTabEl = document.getElementById('poisonWriteOffTabCount');
  const npTabEl = document.getElementById('nonPoisonWriteOffTabCount');
  const allTabEl = document.getElementById('allWriteOffTabCount');
  if (pTabEl) pTabEl.textContent = poisonItems.length;
  if (npTabEl) npTabEl.textContent = nonPoisonItems.length;
  if (allTabEl) allTabEl.textContent = allSelectedItems.length;

  let itemsToRender = allSelectedItems;
  if (activeWriteOffFormType === 'poison') {
    itemsToRender = poisonItems;
  } else if (activeWriteOffFormType === 'non_poison') {
    itemsToRender = nonPoisonItems;
  }

  if (itemsToRender.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="13" class="p-8 text-center text-gray-400">
          <i class="fa-solid fa-box-open text-3xl text-gray-300 block mb-2"></i>
          No ${activeWriteOffFormType === 'poison' ? 'poison' : (activeWriteOffFormType === 'non_poison' ? 'non-poison' : '')} items in this form view.
          ${allSelectedItems.length > 0 ? `<div class="mt-2 text-xs text-rose-600 font-bold">You have ${allSelectedItems.length} total items accumulated in the queue. Switch tabs above to view them!</div>` : ''}
        </td>
      </tr>
    `;
    if (totalCostSumEl) totalCostSumEl.textContent = 'RM 0.00';
    return;
  }

  let totalCost = 0;
  tbody.innerHTML = itemsToRender.map((it, idx) => {
    const isP = isItemPoison(it);
    const qty = parseFloat(it.remainingQty !== undefined ? it.remainingQty : it.quantity) || 1;
    const unitCost = parseFloat(it.unitCost || it.costPrice || 0);
    const rowTotal = qty * unitCost;
    totalCost += rowTotal;

    const defaultDisposal = isP
      ? 'SENT TO WAREHOUSE FOR DISPOSAL'
      : (it.disposalMethod || 'LOCAL DISPOSAL');

    const defaultPiSupplier = it.supplier || it.sourceFile || 'N/A';

    return `
      <tr class="border-b hover:bg-slate-50 transition" data-row-id="${escHtml(it.rowId)}">
        <td class="p-2 text-center font-bold text-gray-500">${idx + 1}</td>
        <td class="p-2 text-center">
          <button type="button" onclick="toggleItemWriteOffClassification('${escHtml(it.rowId)}')"
            class="px-2 py-0.5 rounded-full text-[10px] font-bold transition cursor-pointer ${isP ? 'bg-rose-100 text-rose-800 border border-rose-300 hover:bg-rose-200' : 'bg-slate-100 text-slate-800 border border-slate-300 hover:bg-slate-200'}"
            title="Click to toggle between Poison and Non-Poison form">
            ${isP ? '☠️ Poison' : '📦 Non-Poison'}
          </button>
        </td>
        <td class="p-2 font-mono font-bold text-blue-900">${escHtml(it.itemCode)}</td>
        <td class="p-2 font-semibold text-gray-800">
          ${escHtml(it.itemDescription)}
          <div class="text-[10px] text-gray-400 font-mono mt-0.5">Batch: ${escHtml(it.batchNumber || 'N/A')}</div>
        </td>
        <td class="p-2 text-center font-mono font-semibold">${formatExpiryDateDisplay(it.expiryDate)}</td>
        <td class="p-2 text-center">
          <input type="text" class="writeoff-uom w-12 text-center bg-white border border-gray-300 rounded px-1 py-0.5 text-xs font-bold" value="${escHtml(it.uom || 'Unit')}">
        </td>
        <td class="p-2 text-center">
          <input type="number" min="1" step="1" class="writeoff-qty w-14 text-center bg-white border border-gray-300 rounded px-1 py-0.5 text-xs font-bold" value="${qty}" onchange="recalculateWriteOffRowTotal(this)">
        </td>
        <td class="p-2 text-right">
          <input type="number" min="0" step="0.01" class="writeoff-unitcost w-20 text-right bg-white border border-gray-300 rounded px-1 py-0.5 text-xs font-mono font-bold" value="${unitCost.toFixed(2)}" onchange="recalculateWriteOffRowTotal(this)">
        </td>
        <td class="p-2 text-right font-mono font-extrabold text-rose-700 writeoff-row-total">
          RM ${rowTotal.toFixed(2)}
        </td>
        <td class="p-2">
          <input type="text" class="writeoff-reason w-full bg-white border border-gray-300 rounded px-1.5 py-0.5 text-xs font-medium" value="${escHtml(it.writeOffReason || 'LACK OF MONITORING')}">
        </td>
        <td class="p-2">
          <input type="text" class="writeoff-pisupplier w-full bg-white border border-gray-300 rounded px-1.5 py-0.5 text-xs font-medium" value="${escHtml(defaultPiSupplier)}">
        </td>
        <td class="p-2">
          <input type="text" class="writeoff-disposal w-full bg-white border border-gray-300 rounded px-1.5 py-0.5 text-xs font-medium" value="${escHtml(defaultDisposal)}">
        </td>
        <td class="p-2 text-center">
          <button type="button" onclick="removeWriteOffRow('${escHtml(it.rowId)}')" class="text-gray-400 hover:text-rose-600 p-1 transition cursor-pointer" title="Remove from this write-off list">
            <i class="fa-solid fa-xmark"></i>
          </button>
        </td>
      </tr>
    `;
  }).join('');

  if (totalCostSumEl) totalCostSumEl.textContent = `RM ${totalCost.toFixed(2)}`;
}

function handleWriteOffModalSearch(query) {
  const resContainer = document.getElementById('writeOffModalSearchResults');
  if (!resContainer) return;
  const q = (query || '').toLowerCase().trim();
  if (q.length < 2) {
    resContainer.classList.add('hidden');
    resContainer.innerHTML = '';
    return;
  }

  const matches = expiryItems.filter(it => {
    if (it.status === 'Cleared' || it.status === 'DONE') return false;
    if (selectedWriteOffRowIds.has(String(it.rowId))) return false;
    const code = String(it.itemCode || '').toLowerCase();
    const desc = String(it.itemDescription || '').toLowerCase();
    const batch = String(it.batchNumber || '').toLowerCase();
    return code.includes(q) || desc.includes(q) || batch.includes(q);
  }).slice(0, 8);

  if (matches.length === 0) {
    resContainer.innerHTML = `<div class="p-3 text-center text-gray-400 text-xs">No matching stock items found.</div>`;
    resContainer.classList.remove('hidden');
    return;
  }

  resContainer.innerHTML = matches.map(it => {
    const isP = isItemPoison(it);
    return `
      <div onclick="addSingleItemToWriteOff('${escHtml(it.rowId)}')"
        class="p-2.5 hover:bg-rose-50/70 border-b last:border-0 flex items-center justify-between cursor-pointer transition">
        <div class="flex-1 min-w-0 pr-3">
          <div class="font-bold text-slate-800 truncate">${escHtml(it.itemDescription)}</div>
          <div class="text-[11px] text-gray-500 font-mono flex items-center gap-2 mt-0.5">
            <span>Code: <b class="text-blue-900">${escHtml(it.itemCode)}</b></span>
            <span>Batch: <b>${escHtml(it.batchNumber || 'N/A')}</b></span>
            <span>Exp: <b>${formatExpiryDateDisplay(it.expiryDate)}</b></span>
            <span>Qty: <b>${it.quantity}</b></span>
          </div>
        </div>
        <div class="flex items-center gap-2 flex-shrink-0">
          <span class="text-[10px] px-2 py-0.5 rounded-full font-bold ${isP ? 'bg-rose-100 text-rose-800' : 'bg-slate-100 text-slate-700'}">
            ${isP ? '☠️ Poison' : '📦 Non-Poison'}
          </span>
          <span class="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-lg shadow-2xs">
            + Add to Form
          </span>
        </div>
      </div>
    `;
  }).join('');
  resContainer.classList.remove('hidden');
}

function addSingleItemToWriteOff(rowId) {
  const safeId = String(rowId);
  const item = findExpiryItemById(safeId);
  if (!item) return;

  selectedWriteOffRowIds.add(safeId);
  item.actionPlan = 'Write-off / Dispose';
  recordUserEdit(item, { actionPlan: 'Write-off / Dispose' });
  saveLocalExpiryData();
  saveAccumulatedWriteOffItems();
  updateWriteOffSelectedCounter();
  pushExpiryUpdateToSheets(item.rowId, item.quantity, item.status, item.expiryDate, {
    actionPlan: 'Write-off / Dispose',
    branch: item.branch,
    itemCode: item.itemCode,
    itemDescription: item.itemDescription,
    batchNumber: item.batchNumber
  }).catch(console.warn);

  const searchInput = document.getElementById('writeOffModalSearchAdd');
  if (searchInput) searchInput.value = '';
  const resContainer = document.getElementById('writeOffModalSearchResults');
  if (resContainer) {
    resContainer.classList.add('hidden');
    resContainer.innerHTML = '';
  }

  renderWriteOffModalItems();
  renderExpiryUI();
  showExpiryToast(`Added "${item.itemDescription}" to Write-Off Form!`);
}

function quickAddBatchToWriteOff(rowId) {
  const safeId = String(rowId);
  const isSelected = selectedWriteOffRowIds.has(safeId);
  toggleSelectWriteOffItem(safeId, !isSelected);
  if (currentExplorerProductKey) {
    openSkuBatchExplorerModal(currentExplorerProductKey);
  }
}

function recalculateWriteOffRowTotal(inputEl) {
  const row = inputEl.closest('tr');
  if (!row) return;
  const qtyEl = row.querySelector('.writeoff-qty');
  const unitCostEl = row.querySelector('.writeoff-unitcost');
  const totalEl = row.querySelector('.writeoff-row-total');

  const q = parseFloat(qtyEl?.value) || 0;
  const c = parseFloat(unitCostEl?.value) || 0;
  const tot = q * c;
  if (totalEl) totalEl.textContent = `RM ${tot.toFixed(2)}`;

  let grandTotal = 0;
  document.querySelectorAll('.writeoff-row-total').forEach(el => {
    const val = parseFloat(el.textContent.replace(/[^\d.]/g, '')) || 0;
    grandTotal += val;
  });
  const totalCostSumEl = document.getElementById('writeOffTotalCostSum');
  if (totalCostSumEl) totalCostSumEl.textContent = `RM ${grandTotal.toFixed(2)}`;
}

function removeWriteOffRow(rowId) {
  const safeId = String(rowId);
  selectedWriteOffRowIds.delete(safeId);
  const item = findExpiryItemById(safeId);
  if (item && isWriteOffActionPlan(item.actionPlan)) {
    const resetPlan = isItemBelow9Months(item) ? 'Closely monitor' : '';
    item.actionPlan = resetPlan;
    recordUserEdit(item, { actionPlan: resetPlan });
    saveLocalExpiryData();
    pushExpiryUpdateToSheets(item.rowId, item.quantity, item.status, item.expiryDate, {
      actionPlan: resetPlan,
      branch: item.branch,
      itemCode: item.itemCode,
      itemDescription: item.itemDescription,
      batchNumber: item.batchNumber
    }).catch(console.warn);
  }
  saveAccumulatedWriteOffItems();
  updateWriteOffSelectedCounter();
  renderWriteOffModalItems();
  renderExpiryUI();
  if (selectedWriteOffRowIds.size === 0) {
    closeStockWriteOffModal();
  }
}

function printOfficialWriteOffForm() {
  const isPoison = activeWriteOffFormType === 'poison';
  const preparedBy = document.getElementById('writeOffPreparedBy')?.value || 'William Chai';
  const subDate = document.getElementById('writeOffSubmissionDate')?.value || new Date().toISOString().split('T')[0];
  const rows = Array.from(document.querySelectorAll('#writeOffItemsTbody tr'));

  if (!rows.length || rows[0].querySelectorAll('td').length <= 1) {
    alert('No items in this form to print.');
    return;
  }

  let grandTotal = 0;
  const tableRowsHtml = rows.map((r, i) => {
    const code = r.children[2]?.textContent.trim() || '';
    const desc = r.children[3]?.textContent.trim().split('\n')[0] || '';
    const exp = r.children[4]?.textContent.trim() || '';
    const uom = r.querySelector('.writeoff-uom')?.value || 'Unit';
    const qty = r.querySelector('.writeoff-qty')?.value || '1';
    const cost = parseFloat(r.querySelector('.writeoff-unitcost')?.value || 0).toFixed(2);
    const tot = parseFloat(r.querySelector('.writeoff-row-total')?.textContent.replace(/[^\d.]/g, '') || 0).toFixed(2);
    grandTotal += parseFloat(tot);
    const reason = r.querySelector('.writeoff-reason')?.value || 'LACK OF MONITORING';
    const pi = r.querySelector('.writeoff-pisupplier')?.value || 'N/A';
    const disposal = r.querySelector('.writeoff-disposal')?.value || (isPoison ? 'SENT TO WAREHOUSE FOR DISPOSAL' : 'LOCAL DISPOSAL');

    return `
      <tr>
        <td style="text-align:center; padding: 6px; border: 1px solid #333;">${i + 1}</td>
        <td style="font-family: monospace; font-weight: bold; padding: 6px; border: 1px solid #333;">${escHtml(code)}</td>
        <td style="padding: 6px; border: 1px solid #333;">${escHtml(desc)}</td>
        <td style="text-align:center; font-family: monospace; padding: 6px; border: 1px solid #333;">${escHtml(exp)}</td>
        <td style="text-align:center; padding: 6px; border: 1px solid #333;">${escHtml(uom)}</td>
        <td style="text-align:center; font-weight: bold; padding: 6px; border: 1px solid #333;">${escHtml(qty)}</td>
        <td style="text-align:right; font-family: monospace; padding: 6px; border: 1px solid #333;">${cost}</td>
        <td style="text-align:right; font-family: monospace; font-weight: bold; padding: 6px; border: 1px solid #333;">${tot}</td>
        <td style="padding: 6px; border: 1px solid #333;">${escHtml(reason)}</td>
        <td style="padding: 6px; border: 1px solid #333;">${escHtml(pi)}</td>
        <td style="padding: 6px; border: 1px solid #333;">${escHtml(disposal)}</td>
      </tr>
    `;
  }).join('');

  const printWindow = window.open('', '_blank');
  if (!printWindow) {
    alert('Please allow popups to open the official printable HQ form.');
    return;
  }

  const printHtml = `
    <!DOCTYPE html>
    <html>
    <head>
      <title>HQ ${isPoison ? 'Poison' : 'Non-Poison'} Stock Write-Off Form - PMG PHARMACY KOTA SENTOSA</title>
      <style>
        @page { size: A4 landscape; margin: 12mm; }
        body { font-family: Arial, sans-serif; font-size: 11px; color: #111; margin: 0; padding: 0; }
        .notes-box { font-size: 10px; margin-bottom: 8px; line-height: 1.35; color: #333; }
        .meta-table { width: 100%; border-collapse: collapse; margin-bottom: 12px; font-size: 11px; }
        .meta-table td { padding: 4px 6px; }
        .main-table { width: 100%; border-collapse: collapse; font-size: 10.5px; margin-top: 5px; }
        .main-table th { background: #f0f0f0; border: 1px solid #333; padding: 6px; text-transform: uppercase; font-size: 10px; }
        .total-row td { font-weight: bold; background: #fafafa; border: 1px solid #333; padding: 6px; font-size: 11px; }
        .sig-container { margin-top: 30px; display: flex; justify-content: flex-end; }
        .sig-box { width: 320px; border-top: 1px solid #333; padding-top: 6px; text-align: left; }
        @media print {
          body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        }
      </style>
    </head>
    <body>
      <div class="notes-box">
        <b>NOTE:</b> This form must be submitted to the Admin in Charge (AIC) for approval to write off expired products that are non-returnable or cannot be credited (CN).<br>
        Attach clear photos showing the item, correct quantity, and expiry/manufacturing date via email.<br>
        <b>Do not dispose of the products until AIC approval has been obtained.</b><br>
        <b>Monthly Submission Date:</b> 14th of the month | Should be attached to the Stock Expiry List upon submission.
      </div>

      <h3 style="margin: 8px 0; text-transform: uppercase; border-bottom: 2px solid #222; padding-bottom: 4px;">
        ${isPoison ? 'POISON' : 'NON-POISON'} STOCK WRITE OFF FORM
      </h3>

      <table class="meta-table">
        <tr>
          <td style="width: 15%; font-weight: bold;">Branch Code</td>
          <td style="width: 35%; font-family: monospace; font-weight: bold;">PQ0147MI</td>
          <td style="width: 15%; font-weight: bold;">Prepared By</td>
          <td style="width: 35%;">${escHtml(preparedBy)}</td>
        </tr>
        <tr>
          <td style="font-weight: bold;">Branch Name</td>
          <td style="font-weight: bold;">PMG PHARMACY KOTA SENTOSA</td>
          <td style="font-weight: bold;">Date</td>
          <td>${escHtml(subDate)}</td>
        </tr>
      </table>

      <div style="font-size: 10px; font-style: italic; margin-bottom: 4px; color: #555;">
        The Total Cost will be Automatically Calculated
      </div>

      <table class="main-table">
        <thead>
          <tr>
            <th style="width: 30px;">No.</th>
            <th style="width: 80px;">Item Code</th>
            <th>Item Description</th>
            <th style="width: 80px;">Expiry Date</th>
            <th style="width: 50px;">UOM</th>
            <th style="width: 50px;">Quantity</th>
            <th style="width: 80px;">Unit Cost (RM)</th>
            <th style="width: 90px;">Total Cost (RM)</th>
            <th style="width: 140px;">Reason for Expiry</th>
            <th style="width: 170px;">PI No. / Supplier / Date</th>
            <th style="width: 150px;">Disposal Method</th>
          </tr>
        </thead>
        <tbody>
          ${tableRowsHtml}
        </tbody>
        <tfoot>
          <tr class="total-row">
            <td colspan="7" style="text-align: right; text-transform: uppercase;">TOTAL</td>
            <td style="text-align: right; font-family: monospace; color: #b91c1c;">RM ${grandTotal.toFixed(2)}</td>
            <td colspan="3"></td>
          </tr>
        </tfoot>
      </table>

      <div class="sig-container">
        <div class="sig-box">
          <b>Verified by:</b><br>
          <span style="font-size: 10px; color: #555;">(sign & include pharmacist chop)</span>
          <div style="height: 50px;"></div>
          <b>(Pharmacist Person-in-charge)</b><br>
          ${escHtml(preparedBy)}
        </div>
      </div>

      <script>
        window.onload = function() {
          window.focus();
          window.print();
        };
      <\/script>
    </body>
    </html>
  `;

  printWindow.document.open();
  printWindow.document.write(printHtml);
  printWindow.document.close();
}

function exportWriteOffCsv() {
  const isPoison = activeWriteOffFormType === 'poison';
  const preparedBy = document.getElementById('writeOffPreparedBy')?.value || 'William Chai';
  const subDate = document.getElementById('writeOffSubmissionDate')?.value || new Date().toISOString().split('T')[0];
  const rows = Array.from(document.querySelectorAll('#writeOffItemsTbody tr'));

  if (!rows.length || rows[0].querySelectorAll('td').length <= 1) {
    alert('No items to export.');
    return;
  }

  const lines = [
    `"NOTE: This form must be submitted to the Admin in Charge (AIC) for approval to write off expired products that are non-returnable or cannot be credited (CN)."`,
    `"Attach clear photos showing the item, correct quantity, and expiry/manufacturing date via email."`,
    `"Do not dispose of the products until AIC approval has been obtained."`,
    `"Monthly Submission Date: 14th of the month"`,
    `"Should be attached to the Stock Expiry List upon submission."`,
    `""`,
    `"Branch Code","PQ0147MI","Prepared By","${preparedBy}"`,
    `"Branch Name","PMG PHARMACY KOTA SENTOSA","Date","${subDate}"`,
    `"Form Type","${isPoison ? 'POISON WRITE OFF FORM' : 'NON-POISON WRITE OFF FORM'}"`,
    `"The Total Cost will be Automatically Calculated"`,
    `"No.","Item Code","Item Description","Expiry Date","UOM","Quantity","Unit Cost (RM)","Total Cost (RM)","Reason for Expiry","PI No. / Supplier / Purchase Date","Disposal Method"`
  ];

  let grandTotal = 0;
  rows.forEach((r, i) => {
    const code = r.children[2]?.textContent.trim() || '';
    const desc = r.children[3]?.textContent.trim().split('\n')[0] || '';
    const exp = r.children[4]?.textContent.trim() || '';
    const uom = r.querySelector('.writeoff-uom')?.value || 'Unit';
    const qty = r.querySelector('.writeoff-qty')?.value || '1';
    const cost = parseFloat(r.querySelector('.writeoff-unitcost')?.value || 0).toFixed(2);
    const tot = parseFloat(r.querySelector('.writeoff-row-total')?.textContent.replace(/[^\d.]/g, '') || 0).toFixed(2);
    grandTotal += parseFloat(tot);
    const reason = r.querySelector('.writeoff-reason')?.value || 'LACK OF MONITORING';
    const pi = r.querySelector('.writeoff-pisupplier')?.value || 'N/A';
    const disposal = r.querySelector('.writeoff-disposal')?.value || (isPoison ? 'SENT TO WAREHOUSE FOR DISPOSAL' : 'LOCAL DISPOSAL');

    lines.push(`"${i + 1}","${code}","${desc.replace(/"/g, '""')}","${exp}","${uom}","${qty}","${cost}","${tot}","${reason}","${pi.replace(/"/g, '""')}","${disposal}"`);
  });

  lines.push(`"","","","","","TOTAL","","${grandTotal.toFixed(2)}","","",""`);
  lines.push(`""`);
  lines.push(`"","","","","","","","Verified by: (sign & include pharmacist chop)","","(Pharmacist Person-in-charge)"`);

  const csvContent = '\uFEFF' + lines.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', `PMG_${isPoison ? 'Poison' : 'NonPoison'}_WriteOff_PQ0147MI_${subDate}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function confirmAndExecuteWriteOff() {
  const count = selectedWriteOffRowIds.size;
  if (count === 0) return;

  const conf = confirm(
    `Are you sure you want to write off these ${count} item(s)?\n\n` +
    `Once confirmed:\n` +
    `1. They will be removed from your active stock expiry tracking list.\n` +
    `2. A local archive entry is recorded.\n\n` +
    `Ensure you have printed or exported the official HQ write-off form first.`
  );
  if (!conf) return;

  // Mark/remove from expiryItems
  const toRemove = new Set(selectedWriteOffRowIds);
  const archived = [];
  expiryItems = expiryItems.filter(it => {
    if (toRemove.has(String(it.rowId))) {
      archived.push({
        ...it,
        writtenOffAt: new Date().toISOString(),
        writeOffType: it.writeOffClassification || (isItemPoison(it) ? 'poison' : 'non_poison')
      });
      return false;
    }
    return true;
  });

  // Save archived items
  try {
    const existingArchive = JSON.parse(localStorage.getItem('pmg_written_off_stock_archive') || '[]');
    localStorage.setItem('pmg_written_off_stock_archive', JSON.stringify([...existingArchive, ...archived]));
  } catch (err) {
    console.warn('Failed to save to write-off archive:', err);
  }

  // Record written-off status in Cross-PC Cloud Vault & push to Google Sheets
  beginUserEditsBatch();
  beginClearedKeysBatch();
  try {
    archived.forEach(it => {
      getCanonicalKeysForExpiryItem(it).forEach(k => addClearedExpiryKey(k));
      recordUserEdit(it, {
        status: 'Written-Off',
        actionPlan: 'Written-Off',
        quantity: 0,
        clearedAt: it.writtenOffAt,
        lastUpdated: it.writtenOffAt
      });
    });
  } finally {
    endClearedKeysBatch();
    endUserEditsBatch();
  }

  archived.forEach(it => {
    pushExpiryUpdateToSheets(it.rowId, 0, 'Written-Off', it.expiryDate, {
      actionPlan: 'Written-Off',
      branch: it.branch
    }).catch(console.warn);
  });

  selectedWriteOffRowIds.clear();
  saveAccumulatedWriteOffItems();
  updateWriteOffSelectedCounter();
  saveLocalExpiryData({ skipHeal: true });
  closeStockWriteOffModal();
  renderExpiryUI();


  showExpiryToast(`✅ Successfully written off and removed ${count} expired item(s)!`);
}

// Window exports
window.selectedWriteOffRowIds = selectedWriteOffRowIds;
window.isWriteOffActionPlan = isWriteOffActionPlan;
window.isItemPoison = isItemPoison;
window.loadAccumulatedWriteOffItems = loadAccumulatedWriteOffItems;
window.saveAccumulatedWriteOffItems = saveAccumulatedWriteOffItems;
window.showWriteOffActionPrompt = showWriteOffActionPrompt;
window.dismissWriteOffAlertBanner = dismissWriteOffAlertBanner;
window.clearAllWriteOffSelection = clearAllWriteOffSelection;
window.handleWriteOffModalSearch = handleWriteOffModalSearch;
window.addSingleItemToWriteOff = addSingleItemToWriteOff;
window.quickAddBatchToWriteOff = quickAddBatchToWriteOff;
window.toggleItemWriteOffClassification = toggleItemWriteOffClassification;

// Window exports
window.openSkuBatchExplorerModal = openSkuBatchExplorerModal;
window.closeSkuBatchExplorerModal = closeSkuBatchExplorerModal;
window.filterExpiryByCurrentSku = filterExpiryByCurrentSku;
window.toggleSelectWriteOffItem = toggleSelectWriteOffItem;
window.toggleSelectAllExpiry = toggleSelectAllExpiry;
window.openStockWriteOffModal = openStockWriteOffModal;
window.closeStockWriteOffModal = closeStockWriteOffModal;
window.setWriteOffFormType = setWriteOffFormType;
window.recalculateWriteOffRowTotal = recalculateWriteOffRowTotal;
window.removeWriteOffRow = removeWriteOffRow;
window.printOfficialWriteOffForm = printOfficialWriteOffForm;
window.exportWriteOffCsv = exportWriteOffCsv;
window.confirmAndExecuteWriteOff = confirmAndExecuteWriteOff;
window.updateAccountsShareUi = updateAccountsShareUi;
window.copyAccountsWhatsAppSummary = copyAccountsWhatsAppSummary;
window.promptSetOneDriveShareLink = promptSetOneDriveShareLink;
window.handleBatchInvoiceAndCnUpload = handleBatchInvoiceAndCnUpload;
window.confirmOcrBatchInsert = confirmOcrBatchInsert;
window.ensureUniqueExpiryRowIds = ensureUniqueExpiryRowIds;
window.getExpiryItemKey = getExpiryItemKey;
window.setPendingOcrItems = (items) => { pendingOcrItems = items; };
window.getPendingOcrItems = () => pendingOcrItems;

// HQ Return Policy Engine exports
window.syncHqReturnPolicy = syncHqReturnPolicy;
window.openHqReturnPolicyModal = openHqReturnPolicyModal;
window.closeHqReturnPolicyModal = closeHqReturnPolicyModal;
window.saveHqReturnSheetUrlAndSync = saveHqReturnSheetUrlAndSync;
window.filterHqPolicyModalRows = filterHqPolicyModalRows;
window.setHqPolicyCategoryFilter = setHqPolicyCategoryFilter;
window.setHqPolicyStatusFilter = setHqPolicyStatusFilter;
window.parseHqReturnPolicyWorkbook = parseHqReturnPolicyWorkbook;
window.getHqPolicyForItem = getHqPolicyForItem;
window.getItemHqReturnStatus = getItemHqReturnStatus;
window.initHqReturnPolicy = initHqReturnPolicy;

// Clearance Promo Price Tag Engine exports
window.openClearancePriceTagModal = openClearancePriceTagModal;
window.closeClearancePriceTagModal = closeClearancePriceTagModal;
window.updatePriceTagLivePreview = updatePriceTagLivePreview;
window.quickRoundOfferPrice = quickRoundOfferPrice;
window.setTagCopiesToStock = setTagCopiesToStock;
window.fillA4SheetCopies = fillA4SheetCopies;
window.saveClearancePriceTag = saveClearancePriceTag;
window.printClearancePriceTags = printClearancePriceTags;
window.updateExpiryOfferedPrice = updateExpiryOfferedPrice;

window.pmgExpiry = {
  getItems: () => expiryItems,
  setItems: (items) => { expiryItems = ensureUniqueExpiryRowIds(items); saveLocalExpiryData({ skipHeal: true }); renderExpiryUI(); },
  mergeDatasets: mergeExpiryDatasets,
  ensureUniqueRowIds: ensureUniqueExpiryRowIds,
  getItemKey: getExpiryItemKey,
  buildCanonicalServerItemKey: buildCanonicalServerItemKey,
  saveLocal: saveLocalExpiryData,
  renderUI: renderExpiryUI,
  syncFromOneDrive: () => syncExpiryFromSheets(false),
  saveToOneDrive: (branch) => Promise.resolve(true),
  syncFromSheets: syncExpiryFromSheets,
  syncEditsDeltaFromCloud: syncExpiryEditsDeltaFromCloud,
  flushOutbox: flushExpirySyncOutbox,
  getOutboxCount: getExpiryOutboxCount,
  publishAsSheetMaster: publishLocalExpiryAsGoogleSheetMaster,
  getMasterMeta: getExpiryMasterMeta,
  replaceWithSheetMaster: replaceExpiryWithSheetMaster,
  syncEditsVaultWithCloud: reconcileExpiryEditsVaultWithCloud,
  pushEditsVaultToCloud: schedulePushExpiryEditsVaultToCloud,
  readEditsCloudVault: readExpiryEditsCloudVault,
  recordUserEdit: recordUserEdit,
  applyUserEdits: applyUserEdits,
  getShortDatedStock: getShortDatedStockForReplenishment,
  syncHqReturnPolicy: syncHqReturnPolicy,
  getHqPolicyForItem: getHqPolicyForItem,
  getItemHqReturnStatus: getItemHqReturnStatus,
  openPriceTag: openClearancePriceTagModal,
  printPriceTag: printClearancePriceTags,
  setOfferedPrice: updateExpiryOfferedPrice
};



// ── v105: Sharded DB Safe Archiving (Write -> Verify -> Remove) & On-Demand Archive Loader ──
async function archiveClearedExpiryToCloud() {
  if (typeof confirm === 'function' && !confirm('Move cleared / DONE SKUs from Active_Expiry into the 2026 Archive spreadsheet?\n\nStrict Write → Verify → Remove safety ensures zero data loss.')) return;
  try {
    let totalArchived = 0;
    for (let round = 0; round < 15; round++) {
      const res = await fetch(PMG_EXPIRY_API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'archiveClearedExpiry', clientVersion: 105, branch: 'all', maxRows: 200, updatedBy: (typeof getSession === 'function' ? getSession()?.displayName : '') || 'Manager' }),
        redirect: 'follow'
      });
      const json = res && res.ok ? await res.json().catch(() => null) : null;
      if (!json || !json.success) {
        if (typeof showExpiryToast === 'function') showExpiryToast(`⚠️ Archive stopped: ${json?.error || 'network error'}`);
        break;
      }
      totalArchived += Number(json.archivedCount) || 0;
      if (Array.isArray(json.archivedKeys) && json.archivedKeys.length) {
        const up = new Set(json.archivedKeys.map(k => String(k || '').toUpperCase()));
        expiryItems = expiryItems.filter(it => it && !up.has(getExpiryItemKey(it).toUpperCase()));
        if (typeof saveLocalExpiryData === 'function') saveLocalExpiryData();
      }
      if (!json.remainingEligible || json.remainingEligible <= 0) break;
    }
    if (typeof showExpiryToast === 'function') showExpiryToast(`✅ Safely archived ${totalArchived} cleared SKU(s) to Archive_2026!`);
    if (typeof renderExpiryUI === 'function') renderExpiryUI();
    return { success: true, totalArchived };
  } catch (err) {
    if (typeof showExpiryToast === 'function') showExpiryToast(`⚠️ Archive failed: ${err?.message || err}`);
    return { success: false, error: err?.message || String(err) };
  }
}
window.archiveClearedExpiryToCloud = archiveClearedExpiryToCloud;

async function loadExpiryArchiveFromCloud(year) {
  const y = String(year || new Date().getFullYear());
  try {
    const res = await fetch(`${PMG_EXPIRY_API_URL}?action=getExpiryArchive&branch=all&year=${encodeURIComponent(y)}&offset=0&limit=300&_t=${Date.now()}`);
    const json = res && res.ok ? await res.json().catch(() => null) : null;
    if (!json || !json.success) {
      if (typeof showExpiryToast === 'function') showExpiryToast('⚠️ Could not load archive.');
      return null;
    }
    const items = Array.isArray(json.items) ? json.items : [];
    const lines = items.slice(0, 25).map(it => `• ${it.itemCode} | ${it.itemDescription} | ${it.expiryDate} | ${it.status}${it.actionPlan ? ' | ' + it.actionPlan : ''}`).join('\n');
    if (typeof alert === 'function') {
      alert(`Stock Expiry Archive (${y}): ${json.total || items.length} record(s)\n\n${lines || 'No archived records found.'}`);
    }
    return json;
  } catch (_) {
    return null;
  }
}
window.loadExpiryArchiveFromCloud = loadExpiryArchiveFromCloud;

async function syncExpiryEditsDeltaFromCloud(opts = {}) {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeout = controller ? setTimeout(() => controller.abort(), 20000) : null;
  try {
    const res = await fetch(`${PMG_EXPIRY_API_URL}?action=getExpiryEditsDelta&branch=all&_t=${Date.now()}`,
      controller ? { method: 'GET', signal: controller.signal } : { method: 'GET' }
    );
    if (timeout) clearTimeout(timeout);
    const json = res && res.ok ? await res.json().catch(() => null) : null;
    if (!json || !json.success) return { ok: false, changed: false };

    const incomingEdits = normalizeIncomingEditsMap(json.edits || {});
    const localEdits = getUserEdits();
    const { merged, cloudHasNewer } = mergeExpiryUserEditsMaps(localEdits, incomingEdits);
    let changed = Boolean(cloudHasNewer);

    if (cloudHasNewer) {
      const prevSuppress = _suppressExpiryCloudVaultPush;
      _suppressExpiryCloudVaultPush = true;
      try {
        _cachedUserEdits = merged;
        _userEditsDirty = true;
        flushUserEdits();
      } finally {
        _suppressExpiryCloudVaultPush = prevSuppress;
      }
    }

    if (Array.isArray(json.clearedKeys) && json.clearedKeys.length > 0) {
      const reactivatedMap = getReactivatedExpiryKeys();
      const clearedSet = getClearedExpiryKeys();
      let addedCleared = false;
      const prevSuppress = _suppressExpiryCloudVaultPush;
      _suppressExpiryCloudVaultPush = true;
      beginClearedKeysBatch();
      try {
        json.clearedKeys.forEach(rawKey => {
          const k = String(rawKey || '').trim().toUpperCase();
          if (!k || clearedSet.has(k)) return;
          const editEntry = incomingEdits[k];
          const editTs = parseIsoTimestampMs(editEntry && (editEntry.clearedAt || editEntry.lastUpdated));
          const reactTs = parseIsoTimestampMs(reactivatedMap[k]);
          if (reactTs && (!editTs || reactTs > editTs)) return;
          addClearedExpiryKey(k);
          addedCleared = true;
        });
      } finally {
        endClearedKeysBatch();
        _suppressExpiryCloudVaultPush = prevSuppress;
      }
      if (addedCleared) changed = true;
    }

    if (Array.isArray(json.archivedKeys) && json.archivedKeys.length > 0 && Array.isArray(expiryItems)) {
      const up = new Set(json.archivedKeys.map(k => String(k || '').trim().toUpperCase()).filter(Boolean));
      if (up.size > 0) {
        const beforeLen = expiryItems.length;
        expiryItems = expiryItems.filter(it => {
          if (!it) return false;
          const k1 = String(getExpiryItemKey(it) || '').toUpperCase();
          const k2 = String(buildCanonicalServerItemKey(it) || '').toUpperCase();
          return !up.has(k1) && !up.has(k2);
        });
        if (expiryItems.length !== beforeLen) changed = true;
      }
    }

    if (json.masterPublishedAt) {
      const incomingMaster = String(json.masterPublishedAt).trim();
      const localMaster = getExpiryMasterPublishedAt();
      if (incomingMaster && (!localMaster || incomingMaster > localMaster)) {
        setExpiryMasterMeta({ masterPublishedAt: incomingMaster, masterPublishedBy: '' });
      }
    }

    if (changed) {
      if (Array.isArray(expiryItems) && expiryItems.length > 0) {
        applyUserEdits(expiryItems);
      }
      invalidateExpiryCaches();
      const prevSuppress = _suppressExpiryCloudVaultPush;
      _suppressExpiryCloudVaultPush = true;
      try {
        saveLocalExpiryData({ skipHeal: true });
      } finally {
        _suppressExpiryCloudVaultPush = prevSuppress;
      }
      if (!opts.skipRender && typeof renderExpiryUI === 'function' && !document.getElementById('content-expiry')?.classList.contains('hidden')) {
        renderExpiryUI();
      }
    }

    return { ...json, ok: true, changed, masterPublishedAt: json.masterPublishedAt || '' };
  } catch (err) {
    if (timeout) clearTimeout(timeout);
    return { ok: false, changed: false, error: err?.message || String(err) };
  }
}
window.syncExpiryEditsDeltaFromCloud = syncExpiryEditsDeltaFromCloud;
