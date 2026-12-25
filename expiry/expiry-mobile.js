// expiry/expiry-mobile.js — Standalone Mobile Stock Expiry PWA Engine (100% synced with Desktop PMG Hub)
'use strict';

(function (global) {
  // ─── CLOUD ENDPOINTS (IDENTICAL TO DESKTOP js/expiry.js) ───────────────────
  const PMG_EXPIRY_API_URL =
    global.PMG_EXPIRY_API_URL ||
    'https://script.google.com/macros/s/AKfycbyp0uv8uw2ckUJ9eoq16o10Z0v-4c-ToQpuSwLXXwHpW9dnmw1OVll9gzhCmdwFaJIBTA/exec';
  const PMG_SCHEDULE_API_URL =
    global.PMG_SCHEDULE_API_URL ||
    'https://script.google.com/macros/s/AKfycbyYfM2i7OXo6WojdLv7KwohWD4qnPfwsq-dCH6ECoEhtPnfKJnM8jKCzOC_dB9hSljVdQ/exec';
  const EXPIRY_EDITS_CLOUD_VAULT_KEY = 'PMG_EXPIRY_EDITS_VAULT_KS01';

  // Local storage / IDB keys (independent origin on Vercel, safe & lightweight)
  const LS_SESSION_KEY = 'pmg_expiry_mobile_session_v1';
  const LS_EDITS_KEY = 'pmg_expiry_user_edits';
  const LS_CLEARED_KEY = 'pmg_cleared_expiry_keys';
  const LS_REACTIVATED_KEY = 'pmg_reactivated_expiry_keys';
  const LS_WRITEOFF_IDS_KEY = 'pmg_accumulated_write_off_ids';
  const LS_LAST_SYNC_KEY = 'pmg_expiry_mobile_last_sync';
  const LS_MASTER_PUBLISHED_KEY = 'pmg_expiry_master_published_at';
  const LS_MASTER_META_KEY = 'pmg_expiry_master_meta';
  const IDB_NAME = 'pmg_expiry_mobile_db';
  const IDB_STORE = 'kv';
  const IDB_ITEMS_KEY = 'expiry_items_cache_v1';

  const MONTH_NAMES = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  const MONTH_NAMES_MAP = {
    jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3,
    apr: 4, april: 4, may: 5, jun: 6, june: 6, jul: 7, july: 7,
    aug: 8, august: 8, sep: 9, sept: 9, september: 9, oct: 10, october: 10,
    nov: 11, november: 11, dec: 12, december: 12
  };
  const OBSOLETE_DISCONTINUED_SKUS = new Set(['119253', '232903', '102787']);

  const QUICK_ACTION_PLANS = [
    'Closely monitor',
    'Vendor Return Pending',
    'Clearance Promo / PWP',
    'Write-off / Dispose',
    'Returnable with Condition',
    'Staff Purchase'
  ];

  // ─── RUNTIME STATE ──────────────────────────────────────────────────────────
  let expiryItems = [];
  let userEdits = {};
  let clearedKeys = new Set();
  let reactivatedKeys = {};
  let writeOffIds = new Set();
  let currentSession = null;
  let hqCodeMap = new Map();
  let hqDescMap = new Map();
  let syncInFlight = null;
  let lastSyncMs = 0;
  let vaultPushTimer = null;
  let vaultPushInFlight = false;
  let vaultPushQueued = false;
  let suppressVaultPush = false;
  let lastUndoClear = null;
  let deferredInstallPrompt = null;
  const planDebounceTimers = new Map();

  const filterState = {
    branch: 'Kota Sentosa',
    horizon: '9months', // '9months' | 'critical' | '3to6' | '6to9' | 'all' | 'cleared'
    actionPlan: 'all',  // 'all' | 'needs_plan' | 'returnable' | 'clearance' | 'writeoff'
    search: '',
    sortOrder: 'asc',
    page: 1,
    pageSize: 40
  };

  // ─── UTILITIES ──────────────────────────────────────────────────────────────
  function escHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function encodeUtf8ToBase64(str) {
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

  function decodeBase64ToUtf8(b64) {
    const cleanB64 = String(b64 || '').replace(/^data:[^;]+;base64,/, '');
    if (typeof TextDecoder !== 'undefined' && typeof atob === 'function') {
      const bin = atob(cleanB64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return new TextDecoder('utf-8').decode(bytes);
    }
    return decodeURIComponent(escape(atob(cleanB64)));
  }

  function normalizeBranchCode(code) {
    if (!code) return 'Kota Sentosa';
    const str = String(code).trim();
    const clean = str.toUpperCase().replace(/[\s\-_\(\)\[\]]/g, '');
    if (clean.includes('SENTOSA') || clean.includes('KS01') || clean.includes('PQ0147') || clean === 'KS') {
      return 'Kota Sentosa';
    }
    return str;
  }

  function normalizeProductCode(c) {
    if (!c) return '';
    const s = String(c).trim().toUpperCase();
    if (s === 'N/A' || s === 'NONE' || s === '-' || s === 'UNKNOWN') return '';
    return s.replace(/^0+(?=\d)/, '');
  }

  function extractBaseProductCode(rawCode) {
    const c = normalizeProductCode(rawCode);
    if (!c) return '';
    const m = c.match(/^([A-Z0-9]+)\s*[-–\/]\s*.+$/);
    return m && m[1] ? m[1].trim() : c;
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

  function isDefaultOrEmptyActionPlan(val) {
    const s = String(val || '').trim().toLowerCase();
    return !s || s === 'closely monitor' || s === 'returnable with condition';
  }

  function isWriteOffActionPlan(str) {
    const s = String(str || '').trim().toLowerCase();
    return s.includes('write-off') || s.includes('write off') || s.includes('dispose') || s.includes('written-off');
  }

  function areExpiryItemsSameProduct(a, b) {
    if (!a || !b) return false;
    const ca = extractBaseProductCode(a.itemCode);
    const cb = extractBaseProductCode(b.itemCode);
    if (ca && cb && ca === cb) return true;
    const da = normalizeProductDesc(a.itemDescription);
    const db = normalizeProductDesc(b.itemDescription);
    if (da && db && da.slice(0, 24) === db.slice(0, 24)) return true;
    return false;
  }

  // ─── DATE PARSING & HORIZON ENGINE ──────────────────────────────────────────
  function parseExpiryDate(dateVal) {
    if (!dateVal) return null;
    if (dateVal instanceof Date) return isNaN(dateVal.getTime()) ? null : dateVal;
    const s = String(dateVal).trim();
    if (!s || s === 'N/A' || s === '-') return null;

    // ISO YYYY-MM-DD
    let m = s.match(/^(\d{4})[\/\-](\d{1,2})(?:[\/\-](\d{1,2}))?/);
    if (m) {
      const y = parseInt(m[1], 10);
      const mo = parseInt(m[2], 10);
      const d = m[3] ? parseInt(m[3], 10) : new Date(y, mo, 0).getDate();
      if (mo >= 1 && mo <= 12) return new Date(y, mo - 1, Math.min(d, 31));
    }

    // DD/MM/YYYY or DD-MM-YYYY
    m = s.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{2,4})$/);
    if (m) {
      const a = parseInt(m[1], 10);
      const b = parseInt(m[2], 10);
      let y = parseInt(m[3], 10);
      if (y < 100) y += 2000;
      let day = a, mo = b;
      if (b > 12 && a <= 12) { day = b; mo = a; }
      if (mo >= 1 && mo <= 12) return new Date(y, mo - 1, Math.min(day, 31));
    }

    // MM/YYYY or MM-YY
    m = s.match(/^(\d{1,2})[\/\-\.](\d{2,4})$/);
    if (m) {
      const mo = parseInt(m[1], 10);
      let y = parseInt(m[2], 10);
      if (y < 100) y += 2000;
      if (mo >= 1 && mo <= 12) return new Date(y, mo, 0);
    }

    // Month name + year (e.g., FEB 2027, 15-APR-2027)
    m = s.match(/^(?:(\d{1,2})[\s\-\/]+)?([A-Za-z]+)[\s\-\/]+(\d{2,4})$/);
    if (m) {
      const mo = MONTH_NAMES_MAP[m[2].toLowerCase()];
      let y = parseInt(m[3], 10);
      if (y < 100) y += 2000;
      if (mo) {
        const d = m[1] ? parseInt(m[1], 10) : new Date(y, mo, 0).getDate();
        return new Date(y, mo - 1, d);
      }
    }

    const fallback = new Date(s);
    return isNaN(fallback.getTime()) ? null : fallback;
  }

  function formatExpiryDateDisplay(dateVal) {
    const d = parseExpiryDate(dateVal);
    if (!d) return String(dateVal || 'N/A');
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yyyy = d.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
  }

  function isSyntheticTestItem(it) {
    if (!it) return true;
    const code = String(it.itemCode || '').trim();
    const desc = String(it.itemDescription || '').trim();
    const batch = String(it.batchNumber || '').trim();
    if (/^TEST-\d+$/i.test(code) && /^Test Product \d+$/i.test(desc)) return true;
    if (/^TEST-\d+$/i.test(code) && /^TEST-B\d+$/i.test(batch)) return true;
    return false;
  }

  function getItemHorizon(it) {
    const d = parseExpiryDate(it && it.expiryDate);
    if (!d) return { monthsLeft: 999, daysLeft: 9999, label: 'Unknown', level: 'safe' };
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const daysLeft = Math.ceil((d.getTime() - todayStart) / 86400000);
    const monthsLeft = +(daysLeft / 30.4375).toFixed(1);

    if (daysLeft < 0) return { monthsLeft, daysLeft, label: 'EXPIRED', level: 'expired' };
    if (monthsLeft < 3) return { monthsLeft, daysLeft, label: `< 3M (${daysLeft}d)`, level: 'critical' };
    if (monthsLeft < 6) return { monthsLeft, daysLeft, label: `3–6M (${Math.round(monthsLeft)}m)`, level: 'urgent' };
    if (monthsLeft <= 9) return { monthsLeft, daysLeft, label: `6–9M (${Math.round(monthsLeft)}m)`, level: 'kpi' };
    if (monthsLeft <= 12) return { monthsLeft, daysLeft, label: `9–12M (${Math.round(monthsLeft)}m)`, level: 'monitor' };
    return { monthsLeft, daysLeft, label: `> 12M (${Math.round(monthsLeft)}m)`, level: 'safe' };
  }

  function isItemBelow9Months(it) {
    const h = getItemHorizon(it);
    return h.level === 'expired' || h.level === 'critical' || h.level === 'urgent' || h.level === 'kpi';
  }

  // ─── HQ RETURN POLICY LOOKUP ────────────────────────────────────────────────
  function initHqPolicyIndex() {
    hqCodeMap = new Map();
    hqDescMap = new Map();
    const list = Array.isArray(global.PMG_HQ_RETURN_POLICY_SEED) ? global.PMG_HQ_RETURN_POLICY_SEED : [];
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      if (!p) continue;
      const c = extractBaseProductCode(p.code);
      if (c && !hqCodeMap.has(c)) hqCodeMap.set(c, p);
      const d = normalizeProductDesc(p.desc);
      if (d && !hqDescMap.has(d.slice(0, 26))) hqDescMap.set(d.slice(0, 26), p);
    }
  }

  function getItemHqPolicy(it) {
    if (!it) return null;
    const c = extractBaseProductCode(it.itemCode);
    if (c && hqCodeMap.has(c)) return hqCodeMap.get(c);
    const d = normalizeProductDesc(it.itemDescription);
    if (d && hqDescMap.has(d.slice(0, 26))) return hqDescMap.get(d.slice(0, 26));
    return null;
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
    if (hasOffer) return `Clearance Promo (Offer: RM ${offNum.toFixed(2)})`;
    const pol = getItemHqPolicy(it);
    const polStatus = pol ? String(pol.status || '').toUpperCase() : '';
    if (polStatus === 'RETURNABLE' || polStatus === 'SPECIAL') return 'Returnable with Condition';
    if (isItemBelow9Months(it)) return 'Closely monitor';
    return '';
  }

  // ─── CANONICAL KEYS & EDIT MERGE (IDENTICAL TO DESKTOP js/expiry.js) ────────
  function buildCanonicalServerItemKey(item) {
    if (!item) return '';
    const b = normalizeBranchCode(item.branch || 'Kota Sentosa').toUpperCase();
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
    const expParsed = parseExpiryDate(item.expiryDate);
    const exp = expParsed ? formatExpiryDateDisplay(expParsed).trim().toUpperCase() : String(item.expiryDate || '').trim().toUpperCase();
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
    const branch = normalizeBranchCode(rawEdit.branch || parts[0] || 'Kota Sentosa');
    const itemCode = rawEdit.itemCode !== undefined ? String(rawEdit.itemCode).trim() : (parts[1] || '');
    const batchNumber = rawEdit.batchNumber !== undefined ? String(rawEdit.batchNumber).trim() : (parts[2] || '');
    const rawExp = rawEdit.expiryDate !== undefined && rawEdit.expiryDate !== null ? String(rawEdit.expiryDate).trim() : (parts[3] || '');
    const parsedExp = rawExp ? parseExpiryDate(rawExp) : null;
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

  function getExpiryItemKey(item) {
    if (!item) return '';
    const b = normalizeBranchCode(item.branch || 'Kota Sentosa').toUpperCase();
    const c = String(item.itemCode || '').trim().toUpperCase();
    const bt = String(item.batchNumber || '').trim().toUpperCase();
    const exp = formatExpiryDateDisplay(item.expiryDate || '').trim().toUpperCase();
    const d = String(item.itemDescription || '').trim().toUpperCase().slice(0, 40);
    if (c && c !== 'N/A') {
      const normCode = c.replace(/^0+(?=\d)/, '');
      const batchKey = (bt && bt !== 'N/A') ? bt : `NO_BATCH_${exp}_${d.slice(0, 20)}`;
      return `${b}|${normCode}|${batchKey}|${exp}`;
    }
    if (d && d !== 'N/A') return `${b}|DESC_${d}|${bt || 'NO_BATCH'}|${exp}`;
    if (item.rowId !== undefined && item.rowId !== null) return `${b}|ID_${item.rowId}`;
    return '';
  }

  function buildExpiryEditKeys(item) {
    const b = normalizeBranchCode(item.branch || 'Kota Sentosa').toUpperCase();
    const c = normalizeProductCode(item.itemCode);
    const bt = normalizeBatchNumber(item.batchNumber);
    const d = normalizeProductDesc(item.itemDescription);
    const rowId = (item.rowId !== undefined && item.rowId !== null && String(item.rowId) !== 'undefined') ? String(item.rowId).trim() : '';
    const baseCode = extractBaseProductCode(item.itemCode);

    const itemKey = `${b}|${c ? 'C_' + c : 'D_' + d.slice(0, 30)}|${bt || 'NO_BATCH'}`;
    const descKey = d ? `${b}|D_${d.slice(0, 30)}|${bt || 'NO_BATCH'}` : '';
    const baseCodeKey = (baseCode && baseCode !== c) ? `${b}|C_${baseCode}|${bt || 'NO_BATCH'}` : '';
    const rowKey = rowId ? 'ROW_' + rowId : '';
    return { b, c, bt, d, rowId, itemKey, descKey, baseCodeKey, rowKey };
  }

  function isItemCleared(it) {
    if (!it) return false;
    const statusUpper = String(it.status || '').trim().toUpperCase();
    const qtyNum = Number(it.quantity);
    if (statusUpper === 'DONE' || statusUpper === 'COMPLETED' || statusUpper === 'CLEARED' || statusUpper === 'WRITTEN-OFF') {
      return true;
    }
    if (!isNaN(qtyNum) && qtyNum > 0) return false;
    if (it.quantity === 0 || (!isNaN(qtyNum) && qtyNum === 0)) return true;

    const k1 = getExpiryItemKey(it).toUpperCase();
    const sk = buildCanonicalServerItemKey(it).toUpperCase();
    const rKey = it.rowId ? `ROW_${it.rowId}`.toUpperCase() : '';
    if ((k1 && clearedKeys.has(k1)) || (sk && clearedKeys.has(sk)) || (rKey && clearedKeys.has(rKey))) return true;
    return false;
  }

  function isCandidateExpiryCompatible(it, bt, cand, fromThreePartKey) {
    if (!cand || typeof cand !== 'object') return false;
    if (bt !== '' || !fromThreePartKey) return true;
    const itExp = parseExpiryDate(it.expiryDate) ? formatExpiryDateDisplay(it.expiryDate) : '';
    if (!itExp) return true;
    const candExp = cand.expiryDate && parseExpiryDate(cand.expiryDate) ? formatExpiryDateDisplay(cand.expiryDate) : '';
    const candPrevExp = cand.prevExpiryDate && parseExpiryDate(cand.prevExpiryDate) ? formatExpiryDateDisplay(cand.prevExpiryDate) : '';
    if (candPrevExp) return candPrevExp === itExp || candExp === itExp;
    if (cand._fromDelta && candExp) return candExp === itExp;
    if (candExp && candExp !== itExp && !candPrevExp) return false;
    return true;
  }

  function findNewestUserEditForItem(it, editsMap) {
    if (!it || !editsMap) return null;
    const { bt, itemKey, descKey, baseCodeKey, rowKey } = buildExpiryEditKeys(it);
    const serverKey = buildCanonicalServerItemKey(it);
    const rawItemKey = getExpiryItemKey(it).toUpperCase();
    const candidates = [];

    if (rowKey && editsMap[rowKey]) {
      const re = editsMap[rowKey];
      if (!re.itemDescription || !it.itemDescription || areExpiryItemsSameProduct(it, re)) {
        candidates.push(re);
      }
    }
    if (serverKey && editsMap[serverKey]) candidates.push(editsMap[serverKey]);
    if (rawItemKey && rawItemKey !== serverKey && editsMap[rawItemKey]) candidates.push(editsMap[rawItemKey]);
    if (itemKey && editsMap[itemKey] && isCandidateExpiryCompatible(it, bt, editsMap[itemKey], true)) {
      candidates.push(editsMap[itemKey]);
    }
    if (descKey && descKey !== itemKey && editsMap[descKey] && isCandidateExpiryCompatible(it, bt, editsMap[descKey], true)) {
      candidates.push(editsMap[descKey]);
    }
    if (baseCodeKey && editsMap[baseCodeKey] && isCandidateExpiryCompatible(it, bt, editsMap[baseCodeKey], true)) {
      candidates.push(editsMap[baseCodeKey]);
    }

    if (candidates.length === 0) return null;
    if (candidates.length === 1) return candidates[0];

    const sorted = candidates.slice().sort((a, b) => {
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
      const candTs = parseIsoTimestampMs(cand.lastUpdated);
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
        const s = String(cand.actionPlan).trim();
        const ts = parseIsoTimestampMs(cand.actionPlanUpdatedAt || cand.lastUpdated);
        const candCustom = !isDefaultOrEmptyActionPlan(s);
        const bestCustom = bestPlan !== undefined && !isDefaultOrEmptyActionPlan(bestPlan);
        // Respect strictly newer timestamps even when reverting back to "Closely monitor" or ""
        if (bestPlan === undefined || ts > bestPlanTs || (ts === bestPlanTs && candCustom && !bestCustom)) {
          bestPlan = s;
          bestPlanTs = ts || candTs;
          merged.actionPlan = s;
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
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (!it) continue;
      const e = findNewestUserEditForItem(it, userEdits);
      if (!e) continue;

      const editTs = parseIsoTimestampMs(e.lastUpdated);
      const itemTs = parseIsoTimestampMs(it.lastUpdated);
      const editWins = !itemTs || editTs >= itemTs;
      // v102: in Sheet Master mode the Google Sheet row is the truth. A sheet row already DONE/Cleared
      // (no local timestamp) must not be revived by an older ACTIVE edit left in the vault.
      const stRow = String(it.status || '').trim().toUpperCase();
      const sheetLockedCleared = !itemTs && (stRow === 'DONE' || stRow === 'CLEARED' || stRow === 'COMPLETED' || stRow === 'WRITTEN-OFF') && Boolean(getMasterPublishedAt());

      if (e.actionPlan !== undefined && e.actionPlan !== null) {
        const editPlan = String(e.actionPlan).trim();
        const curPlan = String(it.actionPlan || '').trim();
        const editPlanTs = parseIsoTimestampMs(e.actionPlanUpdatedAt || e.lastUpdated);
        const itemPlanTs = parseIsoTimestampMs(it.actionPlanUpdatedAt || it.lastUpdated);
        if (editPlanTs > itemPlanTs || (editPlanTs === itemPlanTs && editPlan !== curPlan && !isDefaultOrEmptyActionPlan(editPlan)) || (!itemPlanTs && !curPlan)) {
          it.actionPlan = editPlan;
          if (e.actionPlanUpdatedAt || e.lastUpdated) it.actionPlanUpdatedAt = e.actionPlanUpdatedAt || e.lastUpdated;
        }
      }
      if (e.expiryDate !== undefined && String(e.expiryDate).trim() !== '' && editWins) {
        const parsedExp = parseExpiryDate(e.expiryDate);
        if (parsedExp) {
          it.expiryDate = formatExpiryDateDisplay(parsedExp);
        }
      }
      const stU = String(e.status || '').trim().toUpperCase();
      const isEditCleared = e.cleared === true || stU === 'DONE' || stU === 'CLEARED' || stU === 'COMPLETED' || stU === 'WRITTEN-OFF';
      if (isEditCleared && editWins) {
        it.status = e.status || 'DONE';
        it.quantity = 0;
        it.remainingQty = 0;
        it.clearedAt = e.clearedAt || e.lastUpdated || it.clearedAt;
      } else if (stU === 'ACTIVE' && Number(e.quantity) > 0 && editWins && !sheetLockedCleared) {
        it.status = 'Active';
        it.quantity = Number(e.quantity);
        it.remainingQty = Number(e.quantity);
        delete it.clearedAt;
      } else if (e.quantity !== undefined && e.quantity !== null && !isNaN(e.quantity) && editWins && !sheetLockedCleared && !isItemCleared(it)) {
        it.quantity = Number(e.quantity);
        it.remainingQty = Number(e.quantity);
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
      if (e.lastUpdated && editTs > itemTs) {
        it.lastUpdated = e.lastUpdated;
      }
    }
    return items;
  }

  function recordUserEdit(item, patch) {
    if (!item) return;
    const { b, itemKey, descKey, baseCodeKey, rowKey } = buildExpiryEditKeys(item);
    const serverKey = buildCanonicalServerItemKey(item);
    const nowIso = new Date().toISOString();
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

    const editData = {
      ...cleanPatch,
      branch: b,
      itemCode: item.itemCode,
      batchNumber: item.batchNumber,
      itemDescription: item.itemDescription,
      expiryDate: formatExpiryDateDisplay(cleanPatch.expiryDate || item.expiryDate || ''),
      lastUpdated: patchTs
    };

    const keys = [serverKey, itemKey, descKey, baseCodeKey, rowKey].filter((k, i, arr) => k && arr.indexOf(k) === i);
    keys.forEach(k => {
      userEdits[k] = { ...(userEdits[k] || {}), ...editData };
    });

    persistLocalEdits();
    if (!suppressVaultPush) scheduleVaultPush(true);
  }

  // ─── LOCAL PERSISTENCE (IndexedDB + localStorage) ───────────────────────────
  function openMobileDb() {
    return new Promise((resolve) => {
      if (typeof indexedDB === 'undefined') return resolve(null);
      try {
        const req = indexedDB.open(IDB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE);
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch (_) {
        resolve(null);
      }
    });
  }

  async function idbGet(key) {
    const db = await openMobileDb();
    if (!db) return null;
    return new Promise(resolve => {
      try {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const req = tx.objectStore(IDB_STORE).get(key);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      } catch (_) {
        resolve(null);
      }
    });
  }

  async function idbSet(key, val) {
    const db = await openMobileDb();
    if (!db) return false;
    return new Promise(resolve => {
      try {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put(val, key);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch (_) {
        resolve(false);
      }
    });
  }

  function loadLocalEdits() {
    try {
      userEdits = JSON.parse(localStorage.getItem(LS_EDITS_KEY) || '{}') || {};
    } catch (_) {
      userEdits = {};
    }
    try {
      const cArr = JSON.parse(localStorage.getItem(LS_CLEARED_KEY) || '[]');
      clearedKeys = new Set(Array.isArray(cArr) ? cArr.map(s => String(s || '').trim().toUpperCase()).filter(Boolean) : []);
    } catch (_) {
      clearedKeys = new Set();
    }
    try {
      reactivatedKeys = JSON.parse(localStorage.getItem(LS_REACTIVATED_KEY) || '{}') || {};
    } catch (_) {
      reactivatedKeys = {};
    }
    try {
      const wArr = JSON.parse(localStorage.getItem(LS_WRITEOFF_IDS_KEY) || '[]');
      writeOffIds = new Set(Array.isArray(wArr) ? wArr.map(s => String(s || '').trim()).filter(Boolean) : []);
    } catch (_) {
      writeOffIds = new Set();
    }
    try {
      lastSyncMs = parseInt(localStorage.getItem(LS_LAST_SYNC_KEY) || '0', 10) || 0;
    } catch (_) {
      lastSyncMs = 0;
    }
  }

  function persistLocalEdits() {
    try { localStorage.setItem(LS_EDITS_KEY, JSON.stringify(userEdits)); } catch (_) {}
    try { localStorage.setItem(LS_CLEARED_KEY, JSON.stringify(Array.from(clearedKeys))); } catch (_) {}
    try { localStorage.setItem(LS_REACTIVATED_KEY, JSON.stringify(reactivatedKeys)); } catch (_) {}
    try { localStorage.setItem(LS_WRITEOFF_IDS_KEY, JSON.stringify(Array.from(writeOffIds))); } catch (_) {}
  }

  const LS_FILTER_KEY = 'pmg_expiry_mobile_filter_v101';
  function persistFilterState() {
    try {
      localStorage.setItem(LS_FILTER_KEY, JSON.stringify({
        horizon: filterState.horizon, actionPlan: filterState.actionPlan,
        sortOrder: filterState.sortOrder, search: filterState.search, pageSize: filterState.pageSize
      }));
    } catch (_) {}
  }
  function loadFilterState() {
    try {
      const f = JSON.parse(localStorage.getItem(LS_FILTER_KEY) || 'null');
      if (f && typeof f === 'object') {
        ['horizon', 'actionPlan', 'sortOrder', 'search'].forEach((k) => {
          if (typeof f[k] === 'string') filterState[k] = f[k];
        });
        if (Number(f.pageSize) > 0) filterState.pageSize = Number(f.pageSize);
      }
    } catch (_) {}
  }

  function persistCachedItems() {
    idbSet(IDB_ITEMS_KEY, expiryItems).catch(() => {});
  }

  // ─── GOOGLE CLOUD VAULT SYNC (PMG_EXPIRY_EDITS_VAULT_KS01) ──────────────────
  function getMasterPublishedAt() {
    try {
      return String(localStorage.getItem(LS_MASTER_PUBLISHED_KEY) || '').trim();
    } catch (_) {
      return '';
    }
  }

  function getMasterMeta() {
    try {
      const raw = localStorage.getItem(LS_MASTER_META_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && parsed.masterPublishedAt) return parsed;
      }
    } catch (_) {}
    const ts = getMasterPublishedAt();
    return ts ? { masterPublishedAt: ts, masterPublishedBy: '', masterRowCount: 0 } : null;
  }

  function setMasterMeta(meta) {
    if (!meta || !meta.masterPublishedAt) return;
    const clean = {
      masterPublishedAt: String(meta.masterPublishedAt).trim(),
      masterPublishedBy: String(meta.masterPublishedBy || '').trim(),
      masterRowCount: Number(meta.masterRowCount) || 0
    };
    try {
      localStorage.setItem(LS_MASTER_PUBLISHED_KEY, clean.masterPublishedAt);
      localStorage.setItem(LS_MASTER_META_KEY, JSON.stringify(clean));
    } catch (_) {}
  }

  function stripRowIdKeysFromEdits(editsObj) {
    const out = {};
    if (!editsObj || typeof editsObj !== 'object') return out;
    Object.keys(editsObj).forEach(k => {
      if (!k || /^ROW_/i.test(k)) return;
      const val = editsObj[k];
      if (val && typeof val === 'object') out[k] = val;
    });
    return out;
  }

  function stripRowIdKeysFromCleared(setOrArr) {
    const out = new Set();
    const iter = setOrArr instanceof Set ? Array.from(setOrArr) : (Array.isArray(setOrArr) ? setOrArr : []);
    iter.forEach(k => {
      const u = String(k || '').trim().toUpperCase();
      if (!u || /^ROW_/i.test(u)) return;
      out.add(u);
    });
    return out;
  }

  function buildCompactCloudEditsMap(editsObj) {
    const out = {};
    if (!editsObj || typeof editsObj !== 'object') return out;
    Object.keys(editsObj).forEach(k => {
      const val = editsObj[k];
      if (!val || typeof val !== 'object') return;
      if (/^ROW_(QA_|EXP_)/i.test(k)) return;
      // Exclude 4-part Edits_Delta mirror keys so Cloud Vault stays compact (<38KB inline)
      if (isFourPartDeltaKey(k)) return;
      out[k] = val;
    });
    return out;
  }

  function buildCloudVaultPayload() {
    const masterMeta = getMasterMeta();
    const isMasterMode = Boolean(masterMeta && masterMeta.masterPublishedAt);
    const writeOffKeys = [];
    writeOffIds.forEach(id => {
      const it = findItemById(id);
      if (it) {
        const { itemKey } = buildExpiryEditKeys(it);
        if (itemKey) writeOffKeys.push(itemKey);
      }
    });
    const compactEdits = buildCompactCloudEditsMap(userEdits);
    const payload = {
      version: 1,
      updatedAt: new Date().toISOString(),
      edits: isMasterMode ? stripRowIdKeysFromEdits(compactEdits) : compactEdits,
      clearedKeys: Array.from(isMasterMode ? stripRowIdKeysFromCleared(clearedKeys) : clearedKeys),
      reactivatedKeys: { ...reactivatedKeys },
      writeOffIds: Array.from(writeOffIds),
      writeOffKeys: Array.from(new Set(writeOffKeys))
    };
    if (isMasterMode) {
      payload.masterPublishedAt = masterMeta.masterPublishedAt;
      payload.masterPublishedBy = masterMeta.masterPublishedBy || '';
      payload.masterRowCount = Number(masterMeta.masterRowCount) || 0;
    }
    return payload;
  }

  async function readCloudVault() {
    if (typeof fetch !== 'function') return null;
    try {
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), 15000) : null;
      const res = await fetch(
        `${PMG_SCHEDULE_API_URL}?branch=${encodeURIComponent(EXPIRY_EDITS_CLOUD_VAULT_KEY)}&_t=${Date.now()}`,
        controller ? { method: 'GET', signal: controller.signal } : { method: 'GET' }
      );
      if (timer) clearTimeout(timer);
      if (!res || !res.ok) return null;
      const data = await res.json().catch(() => null);
      const raw = (data && data.schedule && typeof data.schedule === 'object') ? data.schedule : null;
      if (!raw) return null;
      if (raw.chunkedDocId) {
        try {
          const docRes = await fetch(`${PMG_SCHEDULE_API_URL}?action=getApplicantDoc&docId=${encodeURIComponent(raw.chunkedDocId)}&_t=${Date.now()}`);
          if (docRes && docRes.ok) {
            const docData = await docRes.json().catch(() => null);
            const rawB64 = docData && docData.success !== false && (docData.data || docData.base64Data);
            if (rawB64) {
              const parsed = JSON.parse(decodeBase64ToUtf8(rawB64));
              if (parsed && typeof parsed === 'object') return parsed;
            }
          }
        } catch (docErr) {
          console.warn('[Expiry Mobile] Chunked vault read fallback to inline:', docErr?.message || docErr);
        }
        if ((raw.edits && typeof raw.edits === 'object') || raw.masterPublishedAt) {
          return raw;
        }
        return null;
      }
      return raw;
    } catch (err) {
      console.warn('[Expiry Mobile] Vault read notice:', err?.message || err);
      return null;
    }
  }

  async function writeCloudVault(vaultObj) {
    if (typeof fetch !== 'function' || !vaultObj) return false;
    try {
      const updatedBy = (currentSession && currentSession.displayName) || 'PMG Mobile Expiry';
      const jsonStr = JSON.stringify(vaultObj);
      if (jsonStr.length > 38000) {
        const b64Payload = encodeUtf8ToBase64(jsonStr);
        const uploadRes = await fetch(PMG_SCHEDULE_API_URL, {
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
        const ptrRes = await fetch(PMG_SCHEDULE_API_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({
            branch: EXPIRY_EDITS_CLOUD_VAULT_KEY,
            schedule: {
              chunkedDocId: uploadJson.docId,
              version: vaultObj.version || 1,
              updatedAt: vaultObj.updatedAt || new Date().toISOString(),
              editCount: Object.keys(vaultObj.edits || {}).length
            },
            updatedBy
          }),
          redirect: 'follow'
        });
        return Boolean(ptrRes && ptrRes.ok);
      }

      const res = await fetch(PMG_SCHEDULE_API_URL, {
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
      console.warn('[Expiry Mobile] Vault write notice:', err?.message || err);
      return false;
    }
  }

  function executeVaultPush() {
    if (vaultPushInFlight) {
      vaultPushQueued = true;
      return Promise.resolve(true);
    }
    vaultPushInFlight = true;
    vaultPushQueued = false;
    return writeCloudVault(buildCloudVaultPayload())
      .catch(() => false)
      .finally(() => {
        vaultPushInFlight = false;
        if (vaultPushQueued) executeVaultPush();
      });
  }

  function scheduleVaultPush(immediate = false) {
    if (suppressVaultPush) return Promise.resolve(false);
    if (immediate) {
      if (vaultPushTimer) { clearTimeout(vaultPushTimer); vaultPushTimer = null; }
      return executeVaultPush();
    }
    if (vaultPushTimer) clearTimeout(vaultPushTimer);
    vaultPushTimer = setTimeout(() => {
      vaultPushTimer = null;
      executeVaultPush();
    }, 450);
    return Promise.resolve(true);
  }

  function mergeEditsMaps(locMap, cldMap) {
    const merged = {};
    let localNewer = false;
    let cloudNewer = false;
    const allKeys = new Set([...Object.keys(locMap || {}), ...Object.keys(cldMap || {})]);
    allKeys.forEach(k => {
      const loc = locMap[k];
      const cld = cldMap[k];
      const skipLocalPush = /^ROW_(QA_|EXP_)/i.test(k) || isFourPartDeltaKey(k);
      if (loc && !cld) {
        merged[k] = loc;
        if (!skipLocalPush) localNewer = true;
      } else if (cld && !loc) {
        merged[k] = cld;
        cloudNewer = true;
      } else if (loc && cld) {
        const locTs = parseIsoTimestampMs(loc.lastUpdated);
        const cldTs = parseIsoTimestampMs(cld.lastUpdated);
        const combined = cldTs > locTs ? { ...loc, ...cld } : { ...cld, ...loc };
        if (cldTs > locTs) cloudNewer = true;
        else if (locTs > cldTs && !skipLocalPush) localNewer = true;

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
            cloudNewer = true;
          }
        }

        const locHasPlan = loc.actionPlan !== undefined && loc.actionPlan !== null;
        const cldHasPlan = cld.actionPlan !== undefined && cld.actionPlan !== null;
        if (locHasPlan && cldHasPlan) {
          const lpTs = parseIsoTimestampMs(loc.actionPlanUpdatedAt || loc.lastUpdated);
          const cpTs = parseIsoTimestampMs(cld.actionPlanUpdatedAt || cld.lastUpdated);
          const lCust = !isDefaultOrEmptyActionPlan(loc.actionPlan);
          const cCust = !isDefaultOrEmptyActionPlan(cld.actionPlan);
          if (lpTs > cpTs || (lpTs === cpTs && lCust && !cCust)) {
            combined.actionPlan = loc.actionPlan;
            combined.actionPlanUpdatedAt = loc.actionPlanUpdatedAt || loc.lastUpdated;
            if (!skipLocalPush && String(loc.actionPlan || '') !== String(cld.actionPlan || '')) localNewer = true;
          } else if (cpTs > lpTs || (cpTs === lpTs && cCust && !lCust)) {
            combined.actionPlan = cld.actionPlan;
            combined.actionPlanUpdatedAt = cld.actionPlanUpdatedAt || cld.lastUpdated;
            if (String(cld.actionPlan || '') !== String(loc.actionPlan || '')) cloudNewer = true;
          }
        } else if (locHasPlan && !cldHasPlan) {
          combined.actionPlan = loc.actionPlan;
          if (loc.actionPlanUpdatedAt) combined.actionPlanUpdatedAt = loc.actionPlanUpdatedAt;
          if (!skipLocalPush) localNewer = true;
        } else if (cldHasPlan && !locHasPlan) {
          combined.actionPlan = cld.actionPlan;
          if (cld.actionPlanUpdatedAt) combined.actionPlanUpdatedAt = cld.actionPlanUpdatedAt;
          cloudNewer = true;
        }
        merged[k] = combined;
      }
    });
    return { merged, localNewer, cloudNewer };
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

  async function reconcileCloudVault(prefetchedVault) {
    const cloudVault = prefetchedVault !== undefined ? prefetchedVault : await readCloudVault();
    const localMasterAt = getMasterPublishedAt();
    if (!cloudVault) {
      return { cloudAvailable: false, pulled: false, pushed: false, masterPublishedAt: localMasterAt, adoptedNewMaster: false };
    }

    const cloudMasterAt = cloudVault.masterPublishedAt ? String(cloudVault.masterPublishedAt).trim() : '';

    // MASTER ADOPTION PATH: When Outlet PC 1 publishes a new Google Sheet Master, Phone cleanly
    // adopts canonical cloud edits/clearedKeys (ROW_* stripped) and never echoes stale local cache back up.
    if (cloudMasterAt && (!localMasterAt || cloudMasterAt > localMasterAt)) {
      const adoptedEdits = normalizeIncomingEditsMap(stripRowIdKeysFromEdits(
        (cloudVault.edits && typeof cloudVault.edits === 'object') ? cloudVault.edits : {}
      ));
      const adoptedCleared = stripRowIdKeysFromCleared(
        Array.isArray(cloudVault.clearedKeys) ? cloudVault.clearedKeys : []
      );
      const adoptedReact = (cloudVault.reactivatedKeys && typeof cloudVault.reactivatedKeys === 'object')
        ? { ...cloudVault.reactivatedKeys }
        : {};

      suppressVaultPush = true;
      try {
        userEdits = adoptedEdits;
        clearedKeys = adoptedCleared;
        reactivatedKeys = adoptedReact;
        setMasterMeta({
          masterPublishedAt: cloudMasterAt,
          masterPublishedBy: cloudVault.masterPublishedBy || '',
          masterRowCount: Number(cloudVault.masterRowCount) || 0
        });
        persistLocalEdits();
      } finally {
        suppressVaultPush = false;
      }

      return {
        cloudAvailable: true,
        pulled: true,
        pushed: false,
        masterPublishedAt: cloudMasterAt,
        adoptedNewMaster: true
      };
    }

    const isMasterMode = Boolean(localMasterAt || cloudMasterAt);
    const locEditsForMerge = isMasterMode ? stripRowIdKeysFromEdits(userEdits) : userEdits;
    const rawCldEdits = isMasterMode ? stripRowIdKeysFromEdits(cloudVault.edits || {}) : (cloudVault.edits || {});
    const cldEditsForMerge = normalizeIncomingEditsMap(rawCldEdits);
    const { merged, localNewer, cloudNewer } = mergeEditsMaps(locEditsForMerge, cldEditsForMerge);
    const cloudReact = (cloudVault.reactivatedKeys && typeof cloudVault.reactivatedKeys === 'object') ? cloudVault.reactivatedKeys : {};
    const mergedReact = { ...cloudReact };
    let reactLocalNewer = false;
    Object.keys(reactivatedKeys).forEach(k => {
      if (!cloudReact[k] || reactivatedKeys[k] > cloudReact[k]) {
        mergedReact[k] = reactivatedKeys[k];
        reactLocalNewer = true;
      }
    });

    const cloudVaultTs = cloudVault.updatedAt ? new Date(cloudVault.updatedAt).getTime() : 0;
    const locClearedForMerge = isMasterMode ? stripRowIdKeysFromCleared(clearedKeys) : clearedKeys;
    const cloudCleared = isMasterMode
      ? stripRowIdKeysFromCleared(Array.isArray(cloudVault.clearedKeys) ? cloudVault.clearedKeys : [])
      : new Set((Array.isArray(cloudVault.clearedKeys) ? cloudVault.clearedKeys : []).map(k => String(k || '').trim().toUpperCase()).filter(Boolean));
    const mergedCleared = new Set();
    let clearedLocalNewer = false;
    let clearedCloudNewer = false;

    locClearedForMerge.forEach(k => {
      mergedCleared.add(k);
      if (!cloudCleared.has(k)) clearedLocalNewer = true;
    });
    cloudCleared.forEach(u => {
      const rTs = mergedReact[u] ? new Date(mergedReact[u]).getTime() : 0;
      if (rTs > 0 && (!cloudVaultTs || rTs > cloudVaultTs)) return;
      if (!locClearedForMerge.has(u)) clearedCloudNewer = true;
      mergedCleared.add(u);
    });

    if (Array.isArray(cloudVault.writeOffIds)) {
      cloudVault.writeOffIds.forEach(id => {
        const s = String(id || '').trim();
        if (s) writeOffIds.add(s);
      });
    }

    suppressVaultPush = true;
    try {
      userEdits = merged;
      clearedKeys = mergedCleared;
      reactivatedKeys = mergedReact;
      persistLocalEdits();
      if (expiryItems.length > 0) {
        applyUserEdits(expiryItems);
      }
    } finally {
      suppressVaultPush = false;
    }

    const shouldPush = localNewer || reactLocalNewer || clearedLocalNewer;
    if (shouldPush) {
      await writeCloudVault(buildCloudVaultPayload());
    }
    return {
      cloudAvailable: true,
      pulled: cloudNewer || clearedCloudNewer,
      pushed: shouldPush,
      masterPublishedAt: cloudMasterAt || localMasterAt,
      adoptedNewMaster: false
    };
  }

  function initDefaultClearedTombstones() {
    const isMasterMode = Boolean(getMasterPublishedAt());
    const canonicalCleared = [
      '119253', 'KOTA SENTOSA|119253|NO_BATCH',
      '232903', 'KOTA SENTOSA|232903|DLVL',
      '102787', 'KOTA SENTOSA|102787|5F01097', 'KOTA SENTOSA|102787|5H04819',
      'KOTA SENTOSA|123590|NO_BATCH_12/11/2026_YUMMY BITES (APPLE)|12/11/2026',
      'KOTA SENTOSA|123590|NO_BATCH_12/10/2026_YUMMY BITES (APPLE)|12/10/2026',
      'KOTA SENTOSA|145662|612125-A|30/11/2026',
      'KOTA SENTOSA|145662|612125A|30/11/2026'
    ];
    const legacyRowCleared = [
      'ROW_6951', 'ROW_321', 'ROW_7076', 'ROW_7109',
      'ROW_14', 'ROW_1815', 'ROW_3675', 'ROW_3676', 'ROW_3678', 'ROW_1818', 'ROW_3383'
    ];
    const defaultUnblocked = [
      '112551', '3952', 'ROW_3952', '1076', 'ROW_1076', '14', 'N/A', 'ROW_UNDEFINED', 'ROW_NULL',
      '17', 'ROW_17', 'ROW_3526', 'ROW_4086'
    ];
    canonicalCleared.forEach(k => clearedKeys.add(k.toUpperCase()));
    if (!isMasterMode) {
      legacyRowCleared.forEach(k => clearedKeys.add(k.toUpperCase()));
    }
    defaultUnblocked.forEach(k => clearedKeys.delete(k.toUpperCase()));
  }

  function sanitizeAndConsolidateItems(list) {
    if (!Array.isArray(list) || list.length === 0) return [];
    const resultMap = new Map();

    for (let i = 0; i < list.length; i++) {
      const raw = list[i];
      if (!raw || isSyntheticTestItem(raw)) continue;
      const baseCode = extractBaseProductCode(raw.itemCode);
      if (baseCode && OBSOLETE_DISCONTINUED_SKUS.has(baseCode)) continue;

      const it = { ...raw, branch: normalizeBranchCode(raw.branch || 'Kota Sentosa') };
      if (!it.rowId || String(it.rowId).trim() === '' || String(it.rowId) === 'undefined') {
        it.rowId = `mob_${i}_${Date.now()}`;
      }
      // v105: Removed hardcoded 151766 resurrection hack — sheet status is authoritative.

      const b = it.branch.toUpperCase();
      const c = normalizeProductCode(it.itemCode);
      const d = normalizeProductDesc(it.itemDescription);
      const bt = normalizeBatchNumber(it.batchNumber);
      const expCanon = formatExpiryDateDisplay(it.expiryDate || '').toUpperCase();
      const batchGroupKey = `${b}|${c ? 'C_' + c : 'D_' + d.slice(0, 30)}|${bt || 'NO_BATCH'}|${expCanon}`;
      const itDone = isItemCleared(it);

      if (!resultMap.has(batchGroupKey)) {
        if (itDone) {
          it.status = 'DONE';
          it.quantity = 0;
          it.remainingQty = 0;
        }
        resultMap.set(batchGroupKey, it);
      } else {
        const existing = resultMap.get(batchGroupKey);
        const existingDone = isItemCleared(existing);
        if (existingDone && itDone) {
          existing.status = 'DONE';
          existing.quantity = 0;
          existing.remainingQty = 0;
        } else if (!existingDone && !itDone) {
          const srcA = String(existing.sourceFile || '').trim().toLowerCase();
          const srcB = String(it.sourceFile || '').trim().toLowerCase();
          if (srcA === 'manual quick entry' && srcB === 'manual quick entry') {
            existing.quantity = Math.max(Number(existing.quantity) || 0, Number(it.quantity) || 0);
          } else {
            existing.quantity = (Number(existing.quantity) || 0) + (Number(it.quantity) || 0);
          }
          existing.remainingQty = existing.quantity;
          const existNum = /^\d+$/.test(String(existing.rowId || '')) ? parseInt(existing.rowId, 10) : 0;
          const itNum = /^\d+$/.test(String(it.rowId || '')) ? parseInt(it.rowId, 10) : 0;
          if (itNum > existNum) existing.rowId = it.rowId;
          if (isDefaultOrEmptyActionPlan(existing.actionPlan) && !isDefaultOrEmptyActionPlan(it.actionPlan)) {
            existing.actionPlan = it.actionPlan;
          }
          if (existing.offeredPrice === undefined && it.offeredPrice !== undefined) existing.offeredPrice = it.offeredPrice;
          if (existing.clearancePrice === undefined && it.clearancePrice !== undefined) existing.clearancePrice = it.clearancePrice;
        } else {
          const activeItem = !existingDone ? existing : it;
          if (Number(activeItem.quantity) > 0) {
            existing.status = 'Active';
            existing.quantity = Number(activeItem.quantity);
            existing.remainingQty = existing.quantity;
            delete existing.clearedAt;
          } else {
            existing.status = 'DONE';
            existing.quantity = 0;
            existing.remainingQty = 0;
          }
        }
      }
    }
    return Array.from(resultMap.values());
  }

  // ─── GOOGLE SHEETS SYNC (MASTER_EXPIRY) + RETRY OUTBOX ──────────────────────
  const LS_OUTBOX_KEY = 'pmg_expiry_mobile_outbox_v119';
  let outboxFlushInFlight = null;

  function loadOutbox() {
    try {
      const parsed = JSON.parse(localStorage.getItem(LS_OUTBOX_KEY) || '{}');
      return (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) ? parsed : {};
    } catch (_) {
      return {};
    }
  }

  function saveOutbox(mapObj) {
    try {
      const keys = Object.keys(mapObj || {});
      if (keys.length > 200) {
        const trimmed = {};
        keys.slice(-200).forEach(k => { trimmed[k] = mapObj[k]; });
        localStorage.setItem(LS_OUTBOX_KEY, JSON.stringify(trimmed));
      } else {
        localStorage.setItem(LS_OUTBOX_KEY, JSON.stringify(mapObj || {}));
      }
    } catch (_) {}
  }

  function getOutboxCount() {
    return Object.keys(loadOutbox()).length;
  }

  function enqueueOutbox(queueKey, entry) {
    const k = String(queueKey || '').trim().toUpperCase();
    if (!k || !entry) return;
    const map = loadOutbox();
    map[k] = { ...entry, queuedAt: new Date().toISOString() };
    saveOutbox(map);
    setSyncBadge(typeof navigator !== 'undefined' && navigator && navigator.onLine === false ? 'offline' : 'pending');
  }

  function removeOutboxKey(queueKey) {
    const k = String(queueKey || '').trim().toUpperCase();
    if (!k) return;
    const map = loadOutbox();
    if (Object.prototype.hasOwnProperty.call(map, k)) {
      delete map[k];
      saveOutbox(map);
    }
  }

  async function postJsonWithRetry(url, payload, timeoutMs = 25000, maxAttempts = 2) {
    let lastErr = null;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain' },
          body: JSON.stringify(payload),
          redirect: 'follow',
          signal: controller ? controller.signal : undefined
        });
        if (timer) clearTimeout(timer);
        if (!res || !res.ok) {
          lastErr = new Error(`HTTP ${res ? res.status : 'network'}`);
        } else {
          const text = typeof res.text === 'function' ? await res.text() : '';
          let json = null;
          if (text) {
            try { json = JSON.parse(text); } catch (_) { json = null; }
          } else if (typeof res.json === 'function') {
            json = await res.json().catch(() => null);
          }
          if (json && json.success === false) {
            const msg = String(json.error || 'Server rejected update');
            lastErr = new Error(msg);
            if (/BUSY_RETRY|lock|timeout/i.test(msg) && attempt < maxAttempts) {
              await new Promise(r => { const h = setTimeout(r, 700); if (!h) r(); });
              continue;
            }
            return { ok: false, json, error: lastErr };
          }
          return { ok: true, json: json || { success: true } };
        }
      } catch (err) {
        if (timer) clearTimeout(timer);
        lastErr = err;
      }
      if (attempt < maxAttempts) {
        await new Promise(r => { const h = setTimeout(r, 700); if (!h) r(); });
      }
    }
    return { ok: false, json: null, error: lastErr || new Error('Network error') };
  }

  async function flushPendingOutbox() {
    if (outboxFlushInFlight) return outboxFlushInFlight;
    if (typeof fetch !== 'function') return { flushed: 0, remaining: getOutboxCount() };
    const map = loadOutbox();
    const keys = Object.keys(map);
    if (keys.length === 0) return { flushed: 0, remaining: 0 };

    outboxFlushInFlight = (async () => {
      let flushed = 0;
      for (const k of keys) {
        const entry = map[k];
        if (!entry || !entry.payload) {
          removeOutboxKey(k);
          continue;
        }
        const res = await postJsonWithRetry(PMG_EXPIRY_API_URL, entry.payload, 25000, 2);
        if (res.ok) {
          flushed++;
          removeOutboxKey(k);
          if (entry.kind === 'batch_insert' && res.json && Number(res.json.startRowId) > 1) {
            const match = expiryItems.find(it => it && buildCanonicalServerItemKey(it) === k);
            if (match) {
              match.rowId = res.json.startRowId;
              delete match._pendingSheetInsert;
            }
          } else if (res.json && Number(res.json.rowId) > 1) {
            const match = expiryItems.find(it => it && buildCanonicalServerItemKey(it) === k);
            if (match) match.rowId = res.json.rowId;
          }
        }
      }
      if (flushed > 0) persistCachedItems();
      return { flushed, remaining: getOutboxCount() };
    })().finally(() => {
      outboxFlushInFlight = null;
    });
    return outboxFlushInFlight;
  }

  function mergeSheetItems(localList, remoteList) {
    const map = new Map();
    const rowIdIndex = new Map();

    const addToMap = (it, idx, isRemote) => {
      if (!it || isSyntheticTestItem(it)) return;
      const baseCode = extractBaseProductCode(it.itemCode);
      if (baseCode && OBSOLETE_DISCONTINUED_SKUS.has(baseCode)) return;
      const key = getExpiryItemKey(it) || `ROW_${it.rowId || idx}`;
      const existingKey = (it.rowId && rowIdIndex.has(String(it.rowId))) ? rowIdIndex.get(String(it.rowId)) : (map.has(key) ? key : null);

      if (!existingKey || !map.has(existingKey)) {
        const clone = { ...it, branch: normalizeBranchCode(it.branch || 'Kota Sentosa') };
        if (!clone.rowId) clone.rowId = `mob_${idx}_${Date.now()}`;
        map.set(key, clone);
        rowIdIndex.set(String(clone.rowId), key);
      } else {
        const loc = map.get(existingKey);
        if (!areExpiryItemsSameProduct(loc, it)) {
          const clone = { ...it, branch: normalizeBranchCode(it.branch || 'Kota Sentosa') };
          map.set(key, clone);
          return;
        }
        const locTs = parseIsoTimestampMs(loc.lastUpdated);
        const remTs = parseIsoTimestampMs(it.lastUpdated);
        const locPlan = String(loc.actionPlan || '').trim();
        const remPlan = String(it.actionPlan || '').trim();
        const locPlanTs = parseIsoTimestampMs(loc.actionPlanUpdatedAt || loc.lastUpdated);
        const remPlanTs = parseIsoTimestampMs(it.actionPlanUpdatedAt || it.lastUpdated);
        let winPlan = locPlan;
        let winPlanTs = loc.actionPlanUpdatedAt || '';
        if (remPlanTs > locPlanTs) {
          winPlan = remPlan;
          winPlanTs = it.actionPlanUpdatedAt || it.lastUpdated || '';
        } else if (locPlanTs > remPlanTs) {
          winPlan = locPlan;
          winPlanTs = loc.actionPlanUpdatedAt || loc.lastUpdated || '';
        } else if (!isDefaultOrEmptyActionPlan(locPlan) && isDefaultOrEmptyActionPlan(remPlan)) {
          winPlan = locPlan;
        } else if (!isDefaultOrEmptyActionPlan(remPlan) && isDefaultOrEmptyActionPlan(locPlan)) {
          winPlan = remPlan;
          winPlanTs = it.actionPlanUpdatedAt || it.lastUpdated || '';
        } else if (remPlan && (!locPlan || remTs > locTs)) {
          winPlan = remPlan;
          winPlanTs = it.actionPlanUpdatedAt || it.lastUpdated || '';
        }

        const merged = (isRemote && remTs > locTs)
          ? { ...loc, ...it, rowId: /^\d+$/.test(String(it.rowId || '')) ? it.rowId : loc.rowId }
          : { ...it, ...loc, rowId: /^\d+$/.test(String(it.rowId || '')) ? it.rowId : loc.rowId };
        merged.branch = normalizeBranchCode(merged.branch || 'Kota Sentosa');
        merged.actionPlan = winPlan;
        if (winPlanTs) merged.actionPlanUpdatedAt = winPlanTs;
        map.set(existingKey, merged);
        if (merged.rowId) rowIdIndex.set(String(merged.rowId), existingKey);
      }
    };

    (Array.isArray(localList) ? localList : []).forEach((it, idx) => addToMap(it, idx, false));
    (Array.isArray(remoteList) ? remoteList : []).forEach((it, idx) => addToMap(it, idx, true));

    const consolidated = sanitizeAndConsolidateItems(Array.from(map.values()));
    applyUserEdits(consolidated);
    return consolidated;
  }

  async function pushUpdateToSheets(item, extraFields = {}) {
    if (!item || typeof fetch !== 'function') return false;
    const rawIdStr = String(item.rowId || '').trim();
    const numRowId = /^\d+$/.test(rawIdStr) ? parseInt(rawIdStr, 10) : NaN;
    const validRowId = (!isNaN(numRowId) && numRowId > 1 && numRowId <= 100000) ? numRowId : 0;
    const stUpper = String(item.status || '').trim().toUpperCase();
    const isDone = stUpper === 'DONE' || stUpper === 'CLEARED' || stUpper === 'COMPLETED' || stUpper === 'WRITTEN-OFF';
    const updatedBy = (currentSession && currentSession.displayName) || 'PMG Mobile Expiry';
    const nowIso = item.lastUpdated || new Date().toISOString();
    const serverKey = buildCanonicalServerItemKey(item);
    const isActionPlanOnly = Boolean(
      !isDone && (
        extraFields._actionPlanOnly === true ||
        (extraFields.actionPlan !== undefined && extraFields.quantity === undefined && extraFields.expiryDate === undefined)
      )
    );

    // Always ensure Cloud Vault has the latest edit immediately
    scheduleVaultPush(true);

    const payload = {
      action: isDone ? 'mark_cleared' : (isActionPlanOnly ? 'update_action_plan' : 'update_qty'),
      subAction: isDone ? 'mark_cleared' : 'update_qty',
      clientVersion: 105,
      itemKey: serverKey,
      rowId: validRowId,
      branch: item.branch || 'Kota Sentosa',
      itemCode: item.itemCode || '',
      itemDescription: item.itemDescription || '',
      batchNumber: item.batchNumber || '',
      quantity: item.quantity,
      status: item.status || (isDone ? 'DONE' : 'Active'),
      expiryDate: formatExpiryDateDisplay(extraFields.expiryDate || item.expiryDate || ''),
      lastUpdated: nowIso,
      updatedBy,
      skipDistribution: true
    };
    if (extraFields.prevItemKey) payload.prevItemKey = extraFields.prevItemKey;
    if (extraFields.prevExpiryDate) payload.prevExpiryDate = extraFields.prevExpiryDate;
    if (extraFields.prevItemCode) payload.prevItemCode = extraFields.prevItemCode;

    // Only include actionPlan & actionPlanUpdatedAt when explicitly changed or genuinely stored on the item
    if (extraFields.actionPlan !== undefined) {
      payload.actionPlan = String(extraFields.actionPlan === null ? '' : extraFields.actionPlan).trim();
      payload.actionPlanUpdatedAt = item.actionPlanUpdatedAt || nowIso;
    } else if (item.actionPlan && String(item.actionPlan).trim() !== '' && item.actionPlanUpdatedAt) {
      payload.actionPlan = String(item.actionPlan).trim();
      payload.actionPlanUpdatedAt = item.actionPlanUpdatedAt;
    }

    if (extraFields.offeredPrice !== undefined) {
      payload.offeredPrice = extraFields.offeredPrice;
    } else if (item.offeredPrice !== undefined) {
      payload.offeredPrice = item.offeredPrice;
    }
    if (extraFields.clearancePrice !== undefined) {
      payload.clearancePrice = extraFields.clearancePrice;
    } else if (item.clearancePrice !== undefined) {
      payload.clearancePrice = item.clearancePrice;
    }

    const res = await postJsonWithRetry(PMG_EXPIRY_API_URL, payload, 25000, 2);
    if (res.ok) {
      removeOutboxKey(serverKey);
      if (extraFields.prevItemKey) removeOutboxKey(extraFields.prevItemKey);
      if (res.json && Number(res.json.rowId) > 1 && validRowId !== Number(res.json.rowId)) {
        item.rowId = res.json.rowId;
        persistCachedItems();
      }
      return true;
    }

    console.warn('[Expiry Mobile] Sheet push queued for retry:', res.error?.message || res.error);
    enqueueOutbox(serverKey, { kind: 'update', payload });
    showToast('Saved locally — cloud sync retry queued.', 'warn');
    return false;
  }

  async function pushBatchInsertToSheets(newItem) {
    if (!newItem || typeof fetch !== 'function') return false;
    const updatedBy = (currentSession && currentSession.displayName) || 'PMG Mobile Expiry';
    const serverKey = buildCanonicalServerItemKey(newItem);
    const payload = {
      action: 'batch_insert',
      updatedBy,
      skipDistribution: true,
      items: [{ ...newItem, itemKey: serverKey }]
    };
    const res = await postJsonWithRetry(PMG_EXPIRY_API_URL, payload, 25000, 2);
    if (res.ok) {
      removeOutboxKey(serverKey);
      if (res.json && Number(res.json.startRowId) > 1) {
        newItem.rowId = res.json.startRowId;
      }
      delete newItem._pendingSheetInsert;
      persistCachedItems();
      return true;
    }
    console.warn('[Expiry Mobile] Batch insert queued for retry:', res.error?.message || res.error);
    enqueueOutbox(serverKey, { kind: 'batch_insert', payload });
    showToast('Added locally — cloud sync retry queued.', 'warn');
    return false;
  }

  const LS_ARCHIVE_WM_KEY = 'pmg_expiry_archive_wm_v105';
  const LS_ARCHIVED_KEYS = 'pmg_expiry_archived_keys_v105';

  function purgeArchivedExpiryKeys(keys, watermark) {
    if (watermark) { try { localStorage.setItem(LS_ARCHIVE_WM_KEY, String(watermark)); } catch (_) {} }
    if (!Array.isArray(keys) || !keys.length) return;
    const upper = new Set(keys.map(k => String(k || '').trim().toUpperCase()).filter(Boolean));
    try {
      const prev = new Set(JSON.parse(localStorage.getItem(LS_ARCHIVED_KEYS) || '[]'));
      upper.forEach(k => prev.add(k));
      localStorage.setItem(LS_ARCHIVED_KEYS, JSON.stringify(Array.from(prev).slice(-4000)));
    } catch (_) {}
    expiryItems = expiryItems.filter(it => {
      if (!it) return false;
      const k = getExpiryItemKey(it).toUpperCase();
      const sk = buildCanonicalServerItemKey(it).toUpperCase();
      return !upper.has(k) && !upper.has(sk);
    });
    upper.forEach(k => { delete userEdits[k]; clearedKeys.delete(k); });
    persistLocalEdits();
  }

  async function _fetchSheetRows(branchParam = 'all', timeoutMs = 25000) {
    const allItems = [];
    let offset = 0;
    const limit = 2000;
    for (let page = 0; page < 40; page++) {
      let data = null;
      for (let attempt = 0; attempt < 2; attempt++) {
        const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
        try {
          const res = await fetch(
            `${PMG_EXPIRY_API_URL}?action=getExpiry&branch=${encodeURIComponent(branchParam || 'all')}&status=Active&offset=${offset}&limit=${limit}&_t=${Date.now()}`,
            controller ? { method: 'GET', signal: controller.signal } : { method: 'GET' }
          );
          if (timer) clearTimeout(timer);
          if (res && res.ok) {
            const parsed = await res.json().catch(() => null);
            if (parsed && parsed.success && Array.isArray(parsed.items)) {
              data = parsed;
              break;
            }
          }
        } catch (err) {
          if (timer) clearTimeout(timer);
          if (attempt === 1) {
            console.warn('[Expiry Mobile] Sheet fetch notice:', err?.message || err);
          }
        }
        if (attempt === 0) {
          await new Promise(resolve => {
            const h = setTimeout(resolve, 400);
            if (!h) resolve();
          });
        }
      }
      if (!data) {
        return null;
      }
      if (data.masterPublishedAt) {
        const localMasterAt = getMasterPublishedAt();
        if (!localMasterAt || String(data.masterPublishedAt).trim() > localMasterAt) {
          setMasterMeta({
            masterPublishedAt: String(data.masterPublishedAt).trim(),
            masterPublishedBy: '',
            masterRowCount: Number(data.totalActive || data.total || 0)
          });
        }
      }
      data.items.forEach(x => allItems.push(x));
      if (Array.isArray(data.tombstones) || data.archiveWatermark) {
        const archKeys = (data.tombstones || []).filter(t => t && t.action === 'ARCHIVED').map(t => t.key);
        if (archKeys.length || data.archiveWatermark) purgeArchivedExpiryKeys(archKeys, data.archiveWatermark);
      }
      if (!data.hasMore || data.items.length === 0) break;
      offset += data.items.length;
    }
    return allItems;
  }

  async function fetchExpiryEditsDelta(branchParam = 'all') {
    try {
      const res = await fetch(`${PMG_EXPIRY_API_URL}?action=getExpiryEditsDelta&branch=${encodeURIComponent(branchParam || 'all')}&_t=${Date.now()}`);
      if (!res || !res.ok) return null;
      const json = await res.json().catch(() => null);
      if (!json || !json.success) return null;

      let changed = false;
      if (json.masterPublishedAt) {
        const localMasterAt = getMasterPublishedAt();
        if (!localMasterAt || String(json.masterPublishedAt).trim() > localMasterAt) {
          setMasterMeta({
            masterPublishedAt: String(json.masterPublishedAt).trim(),
            masterPublishedBy: '',
            masterRowCount: 0
          });
          changed = true;
        }
      }

      const normalizedDelta = {};
      if (json.edits && typeof json.edits === 'object') {
        Object.keys(json.edits).forEach(k => {
          const norm = normalizeDeltaEditEntry(k, json.edits[k]);
          if (norm) normalizedDelta[norm.key] = norm.entry;
        });
      }

      if (Object.keys(normalizedDelta).length > 0) {
        const merged = mergeEditsMaps(userEdits, normalizedDelta);
        if (merged.cloudNewer) {
          userEdits = merged.merged;
          changed = true;
        }
      }

      if (Array.isArray(json.clearedKeys) && json.clearedKeys.length > 0) {
        json.clearedKeys.forEach(rawK => {
          const u = String(rawK || '').trim().toUpperCase();
          if (!u) return;
          const deltaEntry = normalizedDelta[u];
          const deltaTs = parseIsoTimestampMs(deltaEntry && deltaEntry.lastUpdated);
          const reactTs = parseIsoTimestampMs(reactivatedKeys[u]);
          if (reactTs > 0 && reactTs > deltaTs) return;
          if (!clearedKeys.has(u)) {
            clearedKeys.add(u);
            changed = true;
          }
        });
      }

      if (Array.isArray(json.archivedKeys) && json.archivedKeys.length) {
        purgeArchivedExpiryKeys(json.archivedKeys, json.archiveWatermark);
        changed = true;
      }

      if (changed) {
        persistLocalEdits();
        if (expiryItems.length > 0) {
          applyUserEdits(expiryItems);
          persistCachedItems();
        }
      }

      return {
        ...json,
        ok: true,
        changed,
        masterPublishedAt: json.masterPublishedAt ? String(json.masterPublishedAt).trim() : ''
      };
    } catch (_) {
      return null;
    }
  }

  async function loadExpiryArchiveFromCloud(year) {
    try {
      const y = String(year || new Date().getFullYear());
      const res = await fetch(`${PMG_EXPIRY_API_URL}?action=getExpiryArchive&branch=${encodeURIComponent(filterState.branch || 'all')}&year=${encodeURIComponent(y)}&offset=0&limit=200&_t=${Date.now()}`);
      if (!res || !res.ok) return { success: false, items: [] };
      const json = await res.json().catch(() => null);
      if (json && json.success && Array.isArray(json.items)) {
        if (typeof alert === 'function') {
          const preview = json.items.slice(0, 12).map(it => `• ${it.itemCode} ${it.itemDescription} (${it.status})`).join('\n');
          alert(`Archived Cleared SKUs (${y}): ${json.total || json.items.length}\n\n${preview || 'None archived yet.'}`);
        }
        return json;
      }
    } catch (_) {}
    return { success: false, items: [] };
  }

  function replaceWithSheetMaster(remoteList, scopeBranch = 'all') {
    const cleanRemote = (Array.isArray(remoteList) ? remoteList : [])
      .filter(it => {
        if (!it || isSyntheticTestItem(it)) return false;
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

    const keptLocal = [];
    for (let i = 0; i < expiryItems.length; i++) {
      const loc = expiryItems[i];
      if (!loc || isSyntheticTestItem(loc)) continue;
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

    const consolidated = sanitizeAndConsolidateItems([...cleanRemote, ...keptLocal]);
    applyUserEdits(consolidated);
    consolidated.forEach(it => {
      if (it && isItemCleared(it)) {
        it.status = String(it.status || '').toUpperCase() === 'WRITTEN-OFF' ? 'Written-Off' : 'DONE';
        it.quantity = 0;
        it.remainingQty = 0;
      }
    });
    return consolidated;
  }

  async function syncWithCloud(showToastMsg = false) {
    if (syncInFlight) return syncInFlight;
    setSyncBadge('syncing');

    syncInFlight = (async () => {
      try {
        // Step 0: Flush any queued failed mutations before pulling so local edits are never stale
        const outboxRes = await flushPendingOutbox().catch(() => ({ flushed: 0, remaining: getOutboxCount() }));

        const branchParam = filterState.branch === 'all' ? 'all' : filterState.branch;
        const sheetPromise = _fetchSheetRows(branchParam, 25000);
        const vaultPromise = readCloudVault().catch(() => null);
        const deltaPromise = fetchExpiryEditsDelta(branchParam).catch(() => null);

        // STAGE 1 (~300ms): Reconcile Cloud Vault + Edits_Delta in parallel so edits appear right away
        const [prefetchedVault, deltaRes] = await Promise.all([vaultPromise, deltaPromise]);
        const vaultRes = await reconcileCloudVault(prefetchedVault);
        const stage1Pulled = Boolean(vaultRes.pulled || (deltaRes && deltaRes.changed));
        if (stage1Pulled && !vaultRes.adoptedNewMaster && expiryItems.length > 0) {
          applyUserEdits(expiryItems);
          persistCachedItems();
          renderApp();
        }

        // STAGE 2: Apply live Google Sheet rows
        const isMasterMode = Boolean(
          vaultRes.masterPublishedAt || (deltaRes && deltaRes.masterPublishedAt) || getMasterPublishedAt()
        );
        let remoteItems = null;
        let effectiveScope = branchParam;

        if (vaultRes.adoptedNewMaster && branchParam !== 'all') {
          const fullSnapshot = await _fetchSheetRows('all', 25000);
          if (Array.isArray(fullSnapshot) && fullSnapshot.length > 0) {
            remoteItems = fullSnapshot;
            effectiveScope = 'all';
          } else {
            remoteItems = await sheetPromise;
          }
        } else {
          remoteItems = await sheetPromise;
        }

        const anyStage1Ok = Boolean(vaultRes.cloudAvailable || (deltaRes && deltaRes.ok));
        const stage2Ok = Array.isArray(remoteItems);

        if (Array.isArray(remoteItems) && remoteItems.length > 0) {
          expiryItems = isMasterMode
            ? replaceWithSheetMaster(remoteItems, effectiveScope)
            : mergeSheetItems(expiryItems, remoteItems);
          persistCachedItems();
        } else if (expiryItems.length > 0) {
          applyUserEdits(expiryItems);
        }

        if (!anyStage1Ok && !stage2Ok) {
          setSyncBadge('offline');
          renderApp();
          if (showToastMsg) {
            showToast('Offline — could not reach Google Sheets. Showing cached records.', 'warn');
          }
          return;
        }

        lastSyncMs = Date.now();
        try { localStorage.setItem(LS_LAST_SYNC_KEY, String(lastSyncMs)); } catch (_) {}
        const pendingCount = (outboxRes && outboxRes.remaining !== undefined) ? outboxRes.remaining : getOutboxCount();
        setSyncBadge(pendingCount > 0 ? 'pending' : 'synced');
        renderApp();
        if (showToastMsg) {
          const modeLabel = isMasterMode ? 'Google Sheet Master' : 'Cloud';
          showToast(
            pendingCount > 0
              ? `Synced ${expiryItems.length} records (${pendingCount} edit(s) pending retry).`
              : `Synced ${expiryItems.length} stock expiry records live with ${modeLabel}!`,
            pendingCount > 0 ? 'warn' : 'ok'
          );
        }
      } catch (err) {
        console.warn('[Expiry Mobile] Sync error:', err);
        setSyncBadge('offline');
        if (showToastMsg) showToast('Offline — showing cached expiry records.', 'warn');
      } finally {
        syncInFlight = null;
      }
    })();
    return syncInFlight;
  }

  // ─── ITEM LOOKUP & MUTATIONS ────────────────────────────────────────────────
  function findItemById(rowId) {
    const target = String(rowId || '').trim();
    if (!target) return null;
    return expiryItems.find(it => it && String(it.rowId || '').trim() === target) || null;
  }

  function commitActionPlan(rowId, val, opts = {}) {
    const key = String(rowId || '').trim();
    if (key && planDebounceTimers.has(key)) {
      clearTimeout(planDebounceTimers.get(key));
      planDebounceTimers.delete(key);
    }
    const item = findItemById(key);
    if (!item) return;

    const cleanVal = String(val || '').trim();
    if (opts.fromBlur && String(item.actionPlan || '').trim() === cleanVal && item.actionPlanUpdatedAt) {
      return;
    }

    const nowIso = new Date().toISOString();
    item.actionPlan = cleanVal;
    item.actionPlanUpdatedAt = nowIso;
    item.lastUpdated = nowIso;
    item.updatedBy = (currentSession && currentSession.displayName) || 'Staff';

    let clearedOffer = false;
    const m = cleanVal.match(/offer:\s*rm\s*([\d.]+)/i) || cleanVal.match(/rm\s*([\d.]+)/i);
    if (m && m[1]) {
      const p = parseFloat(m[1]);
      if (!isNaN(p) && p > 0) {
        item.offeredPrice = p;
        item.clearancePrice = p;
        item.pricingUpdatedAt = nowIso;
      }
    } else if (!cleanVal.toLowerCase().includes('clearance') && !cleanVal.toLowerCase().includes('promo') && item.offeredPrice) {
      delete item.offeredPrice;
      delete item.clearancePrice;
      clearedOffer = true;
    }

    if (isWriteOffActionPlan(cleanVal)) writeOffIds.add(String(item.rowId));
    else writeOffIds.delete(String(item.rowId));

    recordUserEdit(item, {
      actionPlan: item.actionPlan,
      actionPlanUpdatedAt: nowIso,
      offeredPrice: clearedOffer ? null : item.offeredPrice,
      clearancePrice: clearedOffer ? null : item.clearancePrice,
      pricingUpdatedAt: (item.offeredPrice !== undefined || clearedOffer) ? nowIso : undefined,
      lastUpdated: nowIso
    });
    persistCachedItems();
    pushUpdateToSheets(item, {
      actionPlan: item.actionPlan,
      offeredPrice: clearedOffer ? null : item.offeredPrice,
      clearancePrice: clearedOffer ? null : item.clearancePrice,
      _actionPlanOnly: true
    });

    // Flash saved pill on card in-place without destroying focus
    const escKey = (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') ? CSS.escape(key) : key.replace(/["\\]/g, '\\$&');
    const badge = (typeof document !== 'undefined' && typeof document.querySelector === 'function')
      ? document.querySelector(`[data-mob-saved="${escKey}"]`)
      : null;
    if (badge) {
      badge.classList.remove('hidden');
      clearTimeout(badge._t);
      badge._t = setTimeout(() => badge.classList.add('hidden'), 2400);
    }
    if (opts.reRender) {
      renderApp();
    } else {
      updateKpisOnly();
    }
  }

  function onActionPlanTyping(rowId, val) {
    const key = String(rowId || '').trim();
    if (!key) return;
    if (planDebounceTimers.has(key)) clearTimeout(planDebounceTimers.get(key));
    planDebounceTimers.set(key, setTimeout(() => {
      planDebounceTimers.delete(key);
      commitActionPlan(key, val, { fromInput: true });
    }, 500));
  }

  function applyQuickActionChip(rowId, planText) {
    const key = String(rowId || '').trim();
    const escKey = (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') ? CSS.escape(key) : key.replace(/["\\]/g, '\\$&');
    const input = (typeof document !== 'undefined' && typeof document.querySelector === 'function')
      ? document.querySelector(`input[data-mob-plan="${escKey}"]`)
      : null;
    if (input) input.value = planText;
    commitActionPlan(key, planText, { reRender: true });
    showToast(`Saved: ${planText}`);
  }

  function updateQuantity(rowId, newQtyRaw) {
    const item = findItemById(rowId);
    if (!item) return;
    const qty = Math.max(0, parseInt(newQtyRaw, 10) || 0);
    const nowIso = new Date().toISOString();
    item.quantity = qty;
    item.remainingQty = qty;
    item.lastUpdated = nowIso;
    const k = getExpiryItemKey(item).toUpperCase();
    const sk = buildCanonicalServerItemKey(item).toUpperCase();
    const rk = item.rowId ? `ROW_${item.rowId}`.toUpperCase() : '';
    if (qty === 0) {
      item.status = 'DONE';
      item.clearedAt = nowIso;
      if (k) { clearedKeys.add(k); delete reactivatedKeys[k]; }
      if (sk) { clearedKeys.add(sk); delete reactivatedKeys[sk]; }
      if (rk) { clearedKeys.add(rk); delete reactivatedKeys[rk]; }
    } else {
      item.status = 'Active';
      delete item.clearedAt;
      if (k) { clearedKeys.delete(k); reactivatedKeys[k] = nowIso; }
      if (sk) { clearedKeys.delete(sk); reactivatedKeys[sk] = nowIso; }
      if (rk) { clearedKeys.delete(rk); reactivatedKeys[rk] = nowIso; }
    }
    recordUserEdit(item, { quantity: qty, status: item.status, clearedAt: item.clearedAt, lastUpdated: nowIso });
    persistCachedItems();
    pushUpdateToSheets(item, { quantity: qty });
    renderApp();
  }

  function updateExpiryDate(rowId, rawDate) {
    const item = findItemById(rowId);
    if (!item) return;
    const parsed = parseExpiryDate(rawDate);
    if (!parsed) {
      showToast('Invalid date format. Use DD/MM/YYYY or MM/YYYY.', 'warn');
      return;
    }
    const prevKey = buildCanonicalServerItemKey(item);
    const prevExp = formatExpiryDateDisplay(item.expiryDate);
    const formatted = formatExpiryDateDisplay(parsed);
    const nowIso = new Date().toISOString();
    item.expiryDate = formatted;
    item.lastUpdated = nowIso;
    recordUserEdit(item, { expiryDate: formatted, prevExpiryDate: prevExp, lastUpdated: nowIso });
    persistCachedItems();
    pushUpdateToSheets(item, { expiryDate: formatted, prevItemKey: prevKey, prevExpiryDate: prevExp });
    renderApp();
    showToast(`Expiry updated → ${formatted}`);
  }

  function updateOfferPrice(rowId, rawPrice) {
    const item = findItemById(rowId);
    if (!item) return;
    const nowIso = new Date().toISOString();
    const trimmed = String(rawPrice || '').trim();
    const clearedPrice = trimmed === '';
    if (clearedPrice) {
      delete item.offeredPrice;
      delete item.clearancePrice;
      item.pricingUpdatedAt = nowIso;
      item.lastUpdated = nowIso;
      recordUserEdit(item, { offeredPrice: null, clearancePrice: null, pricingUpdatedAt: nowIso, lastUpdated: nowIso });
    } else {
      const p = parseFloat(trimmed);
      if (isNaN(p) || p <= 0) return;
      item.offeredPrice = p;
      item.clearancePrice = p;
      item.pricingUpdatedAt = nowIso;
      item.actionPlan = `Clearance Promo (Offer: RM ${p.toFixed(2)})`;
      item.actionPlanUpdatedAt = nowIso;
      item.lastUpdated = nowIso;
      recordUserEdit(item, {
        actionPlan: item.actionPlan,
        actionPlanUpdatedAt: nowIso,
        offeredPrice: p,
        clearancePrice: p,
        pricingUpdatedAt: nowIso,
        lastUpdated: nowIso
      });
    }
    persistCachedItems();
    pushUpdateToSheets(item, {
      actionPlan: clearedPrice ? undefined : item.actionPlan,
      offeredPrice: clearedPrice ? null : item.offeredPrice,
      clearancePrice: clearedPrice ? null : item.clearancePrice,
      _actionPlanOnly: true
    });
    renderApp();
    showToast(clearedPrice ? 'Offer price cleared & syncing…' : 'Offer price synced to Cloud!');
  }

  function markCleared(rowId) {
    const item = findItemById(rowId);
    if (!item) return;
    const prevQty = Number(item.quantity) || 1;
    const nowIso = new Date().toISOString();
    lastUndoClear = { rowId: String(item.rowId), prevQty, name: item.itemDescription || item.itemCode };

    item.status = 'DONE';
    item.quantity = 0;
    item.remainingQty = 0;
    item.clearedAt = nowIso;
    item.lastUpdated = nowIso;

    const k = getExpiryItemKey(item).toUpperCase();
    const sk = buildCanonicalServerItemKey(item).toUpperCase();
    const rk = item.rowId ? `ROW_${item.rowId}`.toUpperCase() : '';
    if (k) { clearedKeys.add(k); delete reactivatedKeys[k]; }
    if (sk) { clearedKeys.add(sk); delete reactivatedKeys[sk]; }
    if (rk) { clearedKeys.add(rk); delete reactivatedKeys[rk]; }

    recordUserEdit(item, { status: 'DONE', quantity: 0, clearedAt: nowIso, lastUpdated: nowIso });
    persistCachedItems();
    pushUpdateToSheets(item);
    renderApp();
    showToast(`Cleared: ${(item.itemDescription || item.itemCode).slice(0, 28)}`, 'undo');
  }

  function restoreCleared(rowId, restoreQty = 1) {
    const item = findItemById(rowId);
    if (!item) return;
    const nowIso = new Date().toISOString();
    const qty = Math.max(1, parseInt(restoreQty, 10) || 1);
    item.status = 'Active';
    item.quantity = qty;
    item.remainingQty = qty;
    delete item.clearedAt;
    item.lastUpdated = nowIso;

    const k = getExpiryItemKey(item).toUpperCase();
    const sk = buildCanonicalServerItemKey(item).toUpperCase();
    if (k) {
      clearedKeys.delete(k);
      reactivatedKeys[k] = nowIso;
    }
    if (sk) {
      clearedKeys.delete(sk);
      reactivatedKeys[sk] = nowIso;
    }
    if (item.rowId) {
      const rk = `ROW_${item.rowId}`.toUpperCase();
      clearedKeys.delete(rk);
      reactivatedKeys[rk] = nowIso;
    }

    recordUserEdit(item, { status: 'Active', quantity: qty, lastUpdated: nowIso });
    persistCachedItems();
    pushUpdateToSheets(item, { quantity: qty });
    renderApp();
    showToast(`Restored ${(item.itemDescription || item.itemCode).slice(0, 28)} (Qty ${qty})`);
  }

  function undoLastClear() {
    if (!lastUndoClear) return;
    const u = lastUndoClear;
    lastUndoClear = null;
    restoreCleared(u.rowId, u.prevQty);
  }

  async function submitQuickAdd(ev) {
    ev.preventDefault();
    const code = (document.getElementById('mobQaCode')?.value || '').trim();
    const desc = (document.getElementById('mobQaDesc')?.value || '').trim();
    const batch = (document.getElementById('mobQaBatch')?.value || '').trim() || 'N/A';
    const expRaw = (document.getElementById('mobQaExpiry')?.value || '').trim();
    const qty = Math.max(1, parseInt(document.getElementById('mobQaQty')?.value || '1', 10) || 1);
    const plan = (document.getElementById('mobQaPlan')?.value || '').trim();

    if (!code || !desc || !expRaw) {
      showToast('Please enter Item Code, Description & Expiry Date.', 'warn');
      return;
    }
    const parsedExp = parseExpiryDate(expRaw);
    if (!parsedExp) {
      showToast('Invalid expiry date. Use DD/MM/YYYY or MM/YYYY.', 'warn');
      return;
    }

    const nowIso = new Date().toISOString();
    const newItem = {
      rowId: `qa_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      branch: filterState.branch === 'all' ? 'Kota Sentosa' : filterState.branch,
      itemCode: code,
      itemDescription: desc,
      batchNumber: batch,
      expiryDate: formatExpiryDateDisplay(parsedExp),
      quantity: qty,
      remainingQty: qty,
      sourceFile: 'Manual Quick Entry',
      status: 'Active',
      actionPlan: plan,
      actionPlanUpdatedAt: plan ? nowIso : undefined,
      lastUpdated: nowIso,
      updatedBy: (currentSession && currentSession.displayName) || 'Staff',
      _pendingSheetInsert: true
    };

    expiryItems.unshift(newItem);
    recordUserEdit(newItem, {
      expiryDate: newItem.expiryDate,
      quantity: qty,
      status: 'Active',
      actionPlan: plan || undefined,
      actionPlanUpdatedAt: plan ? nowIso : undefined,
      lastUpdated: nowIso
    });
    persistCachedItems();
    closeQuickAddModal();
    document.getElementById('mobQuickAddForm')?.reset();
    renderApp();
    showToast(`Added ${desc} & syncing to Cloud…`);

    await pushBatchInsertToSheets(newItem);
    scheduleVaultPush(true);
  }

  // ─── FILTERING (FUTURE BARCODE-READY MATCHER INCLUDED) ──────────────────────
  function matchesSearchQuery(item, q) {
    if (!q) return true;
    const ql = q.toLowerCase();
    const code = String(item.itemCode || '').toLowerCase();
    const desc = String(item.itemDescription || '').toLowerCase();
    const batch = String(item.batchNumber || '').toLowerCase();
    const plan = String(getItemActionPlan(item) || '').toLowerCase();
    // Reserved extensibility hook for future HQ barcode-to-item-code mapping (not yet active in UI)
    const barcode = String(item.barcode || item.altLookup || '').toLowerCase();
    const barcodesArr = Array.isArray(item.barcodes) ? item.barcodes.join(' ').toLowerCase() : '';
    return code.includes(ql) || desc.includes(ql) || batch.includes(ql) || plan.includes(ql) ||
      (barcode && barcode.includes(ql)) || (barcodesArr && barcodesArr.includes(ql));
  }

  function getFilteredItems() {
    const branchNorm = filterState.branch === 'all' ? 'all' : normalizeBranchCode(filterState.branch).toLowerCase();
    const q = (filterState.search || '').trim();
    const out = [];

    for (let i = 0; i < expiryItems.length; i++) {
      const it = expiryItems[i];
      if (!it) continue;
      if (branchNorm !== 'all' && normalizeBranchCode(it.branch || 'Kota Sentosa').toLowerCase() !== branchNorm) continue;

      const cleared = isItemCleared(it);
      if (filterState.horizon === 'cleared') {
        if (!cleared) continue;
      } else {
        if (cleared) continue;
      }

      if (q && !matchesSearchQuery(it, q)) continue;

      if (!q && filterState.horizon !== 'all' && filterState.horizon !== 'cleared') {
        const h = getItemHorizon(it);
        if (filterState.horizon === '9months' && !['expired', 'critical', 'urgent', 'kpi'].includes(h.level)) continue;
        if (filterState.horizon === 'critical' && !['expired', 'critical'].includes(h.level)) continue;
        if (filterState.horizon === '3to6' && h.level !== 'urgent') continue;
        if (filterState.horizon === '6to9' && h.level !== 'kpi') continue;
      }

      if (filterState.actionPlan !== 'all') {
        const plan = String(getItemActionPlan(it) || '').toLowerCase();
        const pol = getItemHqPolicy(it);
        const polStatus = pol ? String(pol.status || '').toUpperCase() : '';
        if (filterState.actionPlan === 'needs_plan' && !isDefaultOrEmptyActionPlan(it.actionPlan)) continue;
        if (filterState.actionPlan === 'returnable' && polStatus !== 'RETURNABLE' && polStatus !== 'SPECIAL' && !plan.includes('return')) continue;
        if (filterState.actionPlan === 'clearance' && !plan.includes('clearance') && !plan.includes('promo') && !(Number(it.offeredPrice) > 0)) continue;
        if (filterState.actionPlan === 'writeoff' && !isWriteOffActionPlan(plan) && !writeOffIds.has(String(it.rowId))) continue;
      }

      out.push(it);
    }

    out.sort((a, b) => {
      const da = parseExpiryDate(a.expiryDate)?.getTime() || 9e15;
      const db = parseExpiryDate(b.expiryDate)?.getTime() || 9e15;
      return filterState.sortOrder === 'desc' ? (db - da) : (da - db);
    });
    return out;
  }

  // ─── UI RENDERING (MOBILE CARD FEED) ────────────────────────────────────────
  function setSyncBadge(state) {
    const el = document.getElementById('mobSyncStatus');
    const icon = document.getElementById('mobSyncBtnIcon');
    if (icon) {
      if (state === 'syncing') icon.classList.add('fa-spin');
      else icon.classList.remove('fa-spin');
    }
    if (!el) return;
    if (state === 'syncing') {
      el.innerHTML = `<span class="w-2 h-2 rounded-full bg-amber-300 animate-ping"></span> Syncing Sheet…`;
    } else if (state === 'offline') {
      el.innerHTML = `<span class="w-2 h-2 rounded-full bg-rose-300"></span> Offline Cache`;
    } else if (state === 'pending') {
      const cnt = getOutboxCount();
      el.innerHTML = `<span class="w-2 h-2 rounded-full bg-amber-300"></span> ${cnt} Pending Sync`;
    } else {
      const timeStr = lastSyncMs ? new Date(lastSyncMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Now';
      const label = getMasterPublishedAt() ? 'Sheet Master' : 'Live';
      el.innerHTML = `<span class="w-2 h-2 rounded-full bg-emerald-400"></span> ${label} · ${timeStr}`;
    }
  }

  function computeOverviewStats(itemsOverride) {
    const src = Array.isArray(itemsOverride) ? itemsOverride : expiryItems;
    const branchNorm = filterState.branch === 'all' ? 'all' : normalizeBranchCode(filterState.branch).toLowerCase();
    let criticalCount = 0, urgentCount = 0, kpi9mCount = 0, monitor12mCount = 0, clearedCount = 0, blank9mCount = 0;
    for (let i = 0; i < src.length; i++) {
      const it = src[i];
      if (!it || isSyntheticTestItem(it)) continue;
      if (branchNorm !== 'all' && normalizeBranchCode(it.branch || 'Kota Sentosa').toLowerCase() !== branchNorm) continue;
      if (isItemCleared(it)) {
        clearedCount++;
        continue;
      }
      const h = getItemHorizon(it);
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

  function updateKpisOnly() {
    const stats = computeOverviewStats();
    const set = (id, v) => { const e = document.getElementById(id); if (e) e.textContent = String(v); };
    set('mobKpiCrit', stats.criticalCount);
    set('mobKpi36', stats.urgentCount);
    set('mobKpi69', stats.total9mKpi);
    set('mobKpiNeedsPlan', stats.blank9mCount);
  }

  function renderApp() {
    persistFilterState();
    updateKpisOnly();

    const listEl = document.getElementById('mobExpiryCardList');
    const countEl = document.getElementById('mobResultCount');
    const loadMoreBtn = document.getElementById('mobLoadMoreBtn');
    if (!listEl) return;

    // Preserve active inline input focus across background syncs
    let activeEdit = null;
    try {
      const ae = document.activeElement;
      if (ae && ae.getAttribute && ae.getAttribute('data-mob-plan')) {
        activeEdit = {
          rowId: ae.getAttribute('data-mob-plan'),
          value: ae.value,
          selStart: typeof ae.selectionStart === 'number' ? ae.selectionStart : null,
          selEnd: typeof ae.selectionEnd === 'number' ? ae.selectionEnd : null
        };
      }
    } catch (_) {}

    const items = getFilteredItems();
    const visible = items.slice(0, filterState.page * filterState.pageSize);
    if (countEl) {
      countEl.textContent = `${items.length} item${items.length === 1 ? '' : 's'}${filterState.search ? ` matching "${filterState.search}"` : ''}`;
    }
    if (loadMoreBtn) {
      if (items.length > visible.length) {
        loadMoreBtn.classList.remove('hidden');
        loadMoreBtn.textContent = `Load More (${items.length - visible.length} remaining)`;
      } else {
        loadMoreBtn.classList.add('hidden');
      }
    }

    if (visible.length === 0) {
      listEl.innerHTML = `
        <div class="bg-white rounded-2xl border border-slate-200 p-8 text-center text-slate-400">
          <i class="fa-solid fa-box-open text-3xl mb-2 block text-slate-300"></i>
          <p class="text-sm font-bold text-slate-600">${expiryItems.length === 0 ? 'Loading live stock expiry list…' : 'No matching expiry batches'}</p>
          <p class="text-xs mt-1">Try switching horizon tabs, clearing search, or tapping Sync.</p>
        </div>`;
      return;
    }

    listEl.innerHTML = visible.map(it => {
      const h = getItemHorizon(it);
      const cleared = isItemCleared(it);
      const safeId = escHtml(String(it.rowId || '').replace(/'/g, "\\'"));
      const rawIdAttr = escHtml(String(it.rowId || ''));
      const planVal = getItemActionPlan(it);
      const pol = getItemHqPolicy(it);
      const polStatus = pol ? String(pol.status || '').toUpperCase() : '';
      const offNum = parseFloat(it.offeredPrice !== undefined ? it.offeredPrice : it.clearancePrice);
      const hasOffer = !isNaN(offNum) && offNum > 0;

      let urgencyClass = 'bg-slate-100 text-slate-700 border-slate-200';
      if (h.level === 'expired' || h.level === 'critical') urgencyClass = 'bg-rose-100 text-rose-800 border-rose-300';
      else if (h.level === 'urgent') urgencyClass = 'bg-amber-100 text-amber-900 border-amber-300';
      else if (h.level === 'kpi') urgencyClass = 'bg-yellow-100 text-yellow-900 border-yellow-300';
      else if (h.level === 'monitor') urgencyClass = 'bg-blue-100 text-blue-800 border-blue-200';
      else if (h.level === 'safe') urgencyClass = 'bg-emerald-100 text-emerald-800 border-emerald-200';

      let polBadge = `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200">Unlisted</span>`;
      if (polStatus === 'RETURNABLE') polBadge = `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">✓ Returnable</span>`;
      else if (polStatus === 'NON-RETURNABLE') polBadge = `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">⊘ Non-Returnable</span>`;
      else if (polStatus === 'SPECIAL') polBadge = `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">★ Special Policy</span>`;

      const isCustomPlan = !isDefaultOrEmptyActionPlan(it.actionPlan);
      const chipBtns = QUICK_ACTION_PLANS.slice(0, 4).map(cp => {
        const active = planVal.toLowerCase() === cp.toLowerCase();
        return `<button type="button" onclick="window.pmgExpiryMobile.applyQuickActionChip('${safeId}', '${escHtml(cp)}')"
          class="px-2 py-1 rounded-lg text-[10px] font-bold border transition cursor-pointer ${active ? 'bg-rose-600 text-white border-rose-700' : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'}">${escHtml(cp)}</button>`;
      }).join('');

      return `
        <article class="bg-white rounded-2xl border ${cleared ? 'border-slate-200 opacity-70' : 'border-slate-200 shadow-xs'} p-3.5 space-y-2.5">
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0">
              <div class="flex items-center gap-1.5 flex-wrap mb-1">
                <span class="font-mono text-[11px] font-extrabold text-blue-900 bg-blue-50 border border-blue-200 px-1.5 py-0.5 rounded">${escHtml(it.itemCode || 'N/A')}</span>
                ${polBadge}
                ${hasOffer ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-600 text-white">RM ${offNum.toFixed(2)}</span>` : ''}
              </div>
              <h3 class="text-sm font-extrabold text-slate-900 leading-snug ${cleared ? 'line-through text-slate-400' : ''}">${escHtml(it.itemDescription || 'Unnamed Product')}</h3>
              <div class="text-[11px] text-slate-500 font-mono mt-0.5">Batch: ${escHtml(it.batchNumber || 'N/A')} · ${escHtml(it.sourceFile || 'Sheet')}</div>
            </div>
            <span class="shrink-0 px-2 py-1 rounded-xl text-[11px] font-extrabold border ${urgencyClass}">${escHtml(h.label)}</span>
          </div>

          ${cleared ? `
            <div class="flex items-center justify-between pt-1 border-t border-slate-100 text-xs">
              <span class="text-slate-500 italic">Plan: ${escHtml(planVal || '—')}</span>
              <button type="button" onclick="window.pmgExpiryMobile.restoreCleared('${safeId}', 1)"
                class="px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 font-bold text-xs cursor-pointer">
                <i class="fa-solid fa-rotate-left mr-1"></i>Restore
              </button>
            </div>
          ` : `
            <!-- Action Plan Remark Editor -->
            <div class="bg-slate-50 rounded-xl p-2.5 border ${isCustomPlan ? 'border-emerald-200 bg-emerald-50/40' : 'border-slate-200'} space-y-2">
              <div class="flex items-center justify-between gap-2">
                <label class="text-[10px] font-extrabold uppercase tracking-wider text-slate-600">Action Plan Remark</label>
                <span data-mob-saved="${rawIdAttr}" class="hidden text-[10px] font-extrabold text-emerald-700"><i class="fa-solid fa-cloud-arrow-up mr-0.5"></i>Saved to Cloud</span>
              </div>
              <div class="flex items-center gap-1.5">
                <input type="text"
                  data-mob-plan="${rawIdAttr}"
                  value="${escHtml(planVal)}"
                  placeholder="e.g. RETURN ON 02/2027"
                  oninput="window.pmgExpiryMobile.onActionPlanTyping('${safeId}', this.value)"
                  onblur="window.pmgExpiryMobile.commitActionPlan('${safeId}', this.value, { fromBlur: true })"
                  onkeydown="if(event.key==='Enter'){ event.preventDefault(); window.pmgExpiryMobile.commitActionPlan('${safeId}', this.value); this.blur(); }"
                  class="flex-1 min-w-0 bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 outline-none focus:ring-2 focus:ring-rose-400">
                <button type="button"
                  onclick="window.pmgExpiryMobile.commitActionPlan('${safeId}', document.querySelector('input[data-mob-plan=&quot;${rawIdAttr}&quot;]')?.value || '', { reRender: true })"
                  class="shrink-0 px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold shadow-xs cursor-pointer"
                  title="Save Action Plan to Cloud">
                  <i class="fa-solid fa-check"></i>
                </button>
              </div>
              <div class="flex items-center gap-1.5 flex-wrap">
                ${chipBtns}
              </div>
            </div>

            <!-- Expiry Date, Qty Stepper & Mark Cleared -->
            <div class="flex items-center justify-between gap-2 flex-wrap pt-1">
              <div class="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5">
                <i class="fa-regular fa-calendar text-slate-400 text-xs"></i>
                <input type="text" value="${escHtml(formatExpiryDateDisplay(it.expiryDate))}"
                  onchange="window.pmgExpiryMobile.updateExpiryDate('${safeId}', this.value)"
                  class="w-24 bg-transparent font-mono font-extrabold text-xs text-slate-800 outline-none text-center"
                  title="Tap to edit Expiry Date (DD/MM/YYYY)">
              </div>

              <div class="flex items-center gap-1 bg-blue-50 border border-blue-200 rounded-xl p-1">
                <button type="button" onclick="window.pmgExpiryMobile.updateQuantity('${safeId}', ${Math.max(0, (Number(it.quantity) || 0) - 1)})"
                  class="w-7 h-7 rounded-lg bg-white text-blue-900 font-black text-sm shadow-2xs active:scale-95 cursor-pointer">−</button>
                <input type="number" min="0" value="${Number(it.quantity) || 0}"
                  onchange="window.pmgExpiryMobile.updateQuantity('${safeId}', this.value)"
                  class="w-11 text-center bg-transparent font-black text-sm text-blue-950 outline-none">
                <button type="button" onclick="window.pmgExpiryMobile.updateQuantity('${safeId}', ${(Number(it.quantity) || 0) + 1})"
                  class="w-7 h-7 rounded-lg bg-white text-blue-900 font-black text-sm shadow-2xs active:scale-95 cursor-pointer">+</button>
              </div>

              <button type="button" onclick="window.pmgExpiryMobile.markCleared('${safeId}')"
                class="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white text-xs font-extrabold shadow-xs flex items-center gap-1 cursor-pointer">
                <i class="fa-solid fa-check"></i><span>Done</span>
              </button>
            </div>
          `}
        </article>`;
    }).join('');

    if (activeEdit && activeEdit.rowId) {
      try {
        const escActiveId = (typeof CSS !== 'undefined' && typeof CSS.escape === 'function')
          ? CSS.escape(String(activeEdit.rowId))
          : String(activeEdit.rowId).replace(/["\\]/g, '\\$&');
        const restored = listEl.querySelector(`input[data-mob-plan="${escActiveId}"]`);
        if (restored) {
          restored.value = activeEdit.value;
          restored.focus();
          if (activeEdit.selStart !== null && typeof restored.setSelectionRange === 'function') {
            restored.setSelectionRange(activeEdit.selStart, activeEdit.selEnd ?? activeEdit.selStart);
          }
        }
      } catch (_) {}
    }
  }

  function showToast(msg, mode = 'ok') {
    const el = document.getElementById('mobToast');
    if (!el) return;
    if (mode === 'undo') {
      el.innerHTML = `<span>${escHtml(msg)}</span> <button type="button" onclick="window.pmgExpiryMobile.undoLastClear()" class="ml-2 px-2 py-0.5 rounded bg-amber-400 text-slate-950 font-black text-[11px] cursor-pointer">UNDO</button>`;
    } else {
      el.textContent = msg;
    }
    el.classList.remove('hidden', 'opacity-0');
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.add('hidden'), mode === 'undo' ? 5000 : 2800);
  }

  // ─── LOGIN & PWA SHELL ──────────────────────────────────────────────────────
  function loadSession() {
    try {
      const raw = localStorage.getItem(LS_SESSION_KEY);
      if (raw) currentSession = JSON.parse(raw);
    } catch (_) {}
    return currentSession;
  }

  function handleLogin(ev) {
    ev.preventDefault();
    const u = (document.getElementById('mobLoginUser')?.value || '').trim().toLowerCase();
    const p = (document.getElementById('mobLoginPass')?.value || '').trim();
    const errEl = document.getElementById('mobLoginError');
    const usersList = (typeof USERS !== 'undefined' && Array.isArray(USERS)) ? USERS : (Array.isArray(global.USERS) ? global.USERS : []);
    const matched = usersList.find(x =>
      x && (String(x.username || '').toLowerCase() === u || String(x.displayName || '').toLowerCase() === u) &&
      String(x.password || '') === p
    );
    if (!matched) {
      if (errEl) {
        errEl.textContent = 'Invalid PMG Staff username or password.';
        errEl.classList.remove('hidden');
      }
      return;
    }
    if (errEl) errEl.classList.add('hidden');
    currentSession = {
      username: matched.username,
      displayName: matched.displayName || matched.username,
      role: matched.role || 'Staff',
      branch: matched.branch || 'Kota Sentosa',
      loginAt: new Date().toISOString()
    };
    try { localStorage.setItem(LS_SESSION_KEY, JSON.stringify(currentSession)); } catch (_) {}
    enterAppShell();
  }

  function handleLogout() {
    currentSession = null;
    try { localStorage.removeItem(LS_SESSION_KEY); } catch (_) {}
    document.getElementById('mobAppShell')?.classList.add('hidden');
    document.getElementById('mobLoginScreen')?.classList.remove('hidden');
  }

  function openQuickAddModal() {
    document.getElementById('mobQuickAddModal')?.classList.remove('hidden');
  }

  function closeQuickAddModal() {
    document.getElementById('mobQuickAddModal')?.classList.add('hidden');
  }

  function setHorizon(h) {
    filterState.horizon = h;
    filterState.page = 1;
    document.querySelectorAll('[data-mob-horizon]').forEach(btn => {
      const active = btn.getAttribute('data-mob-horizon') === h;
      btn.className = active
        ? 'shrink-0 px-3 py-1.5 rounded-full text-xs font-extrabold bg-rose-600 text-white shadow-xs cursor-pointer'
        : 'shrink-0 px-3 py-1.5 rounded-full text-xs font-bold bg-white text-slate-600 border border-slate-200 cursor-pointer';
    });
    renderApp();
  }

  function setPlanFilter(pf) {
    filterState.actionPlan = pf;
    filterState.page = 1;
    renderApp();
  }

  function setBranch(b) {
    filterState.branch = b;
    filterState.page = 1;
    syncWithCloud(false);
    renderApp();
  }

  function setSearch(q) {
    filterState.search = q || '';
    filterState.page = 1;
    renderApp();
  }

  function loadMore() {
    filterState.page++;
    renderApp();
  }

  function triggerInstall() {
    if (!deferredInstallPrompt) {
      showToast('In Chrome menu (⋮), tap "Add to Home screen" to install Stock Expiry.', 'ok');
      return;
    }
    deferredInstallPrompt.prompt();
    deferredInstallPrompt.userChoice.finally(() => {
      deferredInstallPrompt = null;
      document.getElementById('mobInstallBtn')?.classList.add('hidden');
      document.getElementById('mobLoginInstallBtn')?.classList.add('hidden');
    });
  }

  async function enterAppShell() {
    document.getElementById('mobLoginScreen')?.classList.add('hidden');
    document.getElementById('mobAppShell')?.classList.remove('hidden');
    const staffEl = document.getElementById('mobStaffName');
    if (staffEl && currentSession) staffEl.textContent = currentSession.displayName;

    loadLocalEdits();
    loadFilterState();
    initDefaultClearedTombstones();

    const isMasterMode = Boolean(getMasterPublishedAt());
    const cached = await idbGet(IDB_ITEMS_KEY);
    const cleanCached = Array.isArray(cached) ? sanitizeAndConsolidateItems(cached) : [];
    if (isMasterMode) {
      expiryItems = cleanCached;
    } else if (cleanCached.length > 0 || lastSyncMs > 0) {
      // Cache exists (or a sync already happened): never re-merge static seed, otherwise counts snap back after refresh
      expiryItems = cleanCached;
    } else if (Array.isArray(global.PMG_SEED_EXPIRY_DATA) && global.PMG_SEED_EXPIRY_DATA.length > 0) {
      // Merge master Kota Sentosa baseline seed with any valid cached rows (purging all TEST-xxx rows)
      expiryItems = mergeSheetItems(global.PMG_SEED_EXPIRY_DATA, cleanCached);
    } else {
      expiryItems = cleanCached;
    }

    if (expiryItems.length > 0) {
      applyUserEdits(expiryItems);
      persistCachedItems();
      renderApp();
    }
    syncWithCloud(false);
    if (typeof window !== 'undefined' && window.PmgBarcodeCatalog) window.PmgBarcodeCatalog.syncCatalogFromCloud(false).catch(() => {});
    if (typeof window !== 'undefined' && window.PmgBarcodeScanner && typeof document !== 'undefined') window.PmgBarcodeScanner.attachToSearchInput(document.getElementById('mobSearchInput'), (v) => setSearch(v));
  }

  function boot() {
    initHqPolicyIndex();
    loadLocalEdits();
    initDefaultClearedTombstones();
    if (typeof window !== 'undefined') {
      window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();
        deferredInstallPrompt = e;
        document.getElementById('mobInstallBtn')?.classList.remove('hidden');
        document.getElementById('mobLoginInstallBtn')?.classList.remove('hidden');
      });
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          if (vaultPushTimer) scheduleVaultPush(true);
        } else if (currentSession) {
          flushPendingOutbox().catch(() => {});
          if (Date.now() - lastSyncMs > 20000) {
            syncWithCloud(false);
          }
        }
      });
      window.addEventListener('online', () => {
        if (currentSession) {
          flushPendingOutbox().then(() => syncWithCloud(false)).catch(() => {});
        }
      });
      if (typeof setInterval === 'function') {
        setInterval(() => {
          if (currentSession && typeof document !== 'undefined' && !document.hidden) {
            flushPendingOutbox().catch(() => {});
            fetchExpiryEditsDelta(filterState.branch || 'all')
              .then((deltaRes) => { if (deltaRes && deltaRes.changed) renderApp(); })
              .catch(() => {});
          }
        }, 30000);
      }
      window.addEventListener('pagehide', () => {
        persistFilterState();
        persistCachedItems();
        if (vaultPushTimer) scheduleVaultPush(true);
      });
    }
    if (loadSession()) {
      enterAppShell();
    } else {
      document.getElementById('mobLoginScreen')?.classList.remove('hidden');
      document.getElementById('mobAppShell')?.classList.add('hidden');
    }
  }

  // Export clean API for UI bindings & automated verification tests
  global.pmgExpiryMobile = {
    boot,
    handleLogin,
    handleLogout,
    syncWithCloud,
    fetchExpiryEditsDelta,
    loadExpiryArchiveFromCloud,
    commitActionPlan,
    onActionPlanTyping,
    applyQuickActionChip,
    updateQuantity,
    updateExpiryDate,
    updateOfferPrice,
    markCleared,
    restoreCleared,
    undoLastClear,
    submitQuickAdd,
    openQuickAddModal,
    closeQuickAddModal,
    setHorizon,
    setPlanFilter,
    setBranch,
    setSearch,
    loadMore,
    triggerInstall,
    flushPendingOutbox,
    getOutboxCount,
    // Helpers exposed for automated schema-parity tests
    isSyntheticTestItem,
    sanitizeAndConsolidateItems,
    mergeSheetItems,
    replaceWithSheetMaster,
    getMasterMeta,
    computeOverviewStats,
    buildCanonicalServerItemKey,
    buildExpiryEditKeys,
    getItemActionPlan,
    matchesSearchQuery,
    buildCloudVaultPayload,
    reconcileCloudVault,
    getState: () => ({ expiryItems, userEdits, clearedKeys, filterState })
  };

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', boot);
    } else {
      boot();
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
