// ══════════════════════════════════════════════════════════════════════════════
// PMG Pharmacy — Sharded Stock Expiry Tracker Web API v3.0 (v105)
// Routed dynamically via PMG_DB_Registry -> PMG_DB_Stock_Expiry_Active & Archive_YYYY
// Strictly non-patient operational data. Supports Active-only bounded getRange() reads,
// offset/limit pagination, monotonic LastUpdated + ActionPlanUpdatedAt, Edits_Delta,
// and transactional Write -> Verify -> Remove archiving.
// ══════════════════════════════════════════════════════════════════════════════

const PMG_DB_REGISTRY_ID = '11-b-eXQ5aArWWkEB0PjUVuSyS5I_STAwlGEWGqOm8pw';
const REGISTRY_CACHE_KEY = 'PMG_DB_REGISTRY_EXPIRY_V1';
const REGISTRY_CACHE_TTL = 21600; // 6 hours
const SCHEMA_VERSION = 3;
const MIN_CLIENT_VERSION = 105;

const ACTIVE_EXPIRY_TAB = 'Active_Expiry';
const ARCHIVED_EXPIRY_TAB = 'Archived_Expiry';
const EDITS_META_TAB = 'Edits_Meta';
const EDITS_DELTA_TAB = 'Edits_Delta';
const LEGACY_MASTER_TAB = 'Master_Expiry';

const ACTIVE_HEADERS = [
  'Branch', 'Batch number', 'Item code', 'Item description', 'Expiry date',
  'Quantity', 'Source File', 'Status', 'LastUpdated', 'UpdatedBy',
  'Action Plan', 'Offered Price', 'ActionPlanUpdatedAt', 'ItemKey'
];
const ARCHIVED_HEADERS = ACTIVE_HEADERS.concat(['ArchivedAt', 'ArchivedBy']);
const EDITS_META_HEADERS = ['Key', 'ValueJson', 'UpdatedAt', 'UpdatedBy'];
const EDITS_DELTA_HEADERS = [
  'ItemKey', 'Branch', 'ItemCode', 'BatchNumber', 'ExpiryDate',
  'ActionPlan', 'ActionPlanUpdatedAt', 'OfferedPrice', 'Quantity',
  'Status', 'Cleared', 'LastUpdated', 'UpdatedBy'
];

const MONTH_NAMES = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('PMG Expiry Tracker v3')
    .addItem('📦 Archive Cleared / DONE SKUs', 'menuArchiveCleared')
    .addItem('🔄 Clear Registry Cache', 'clearRegistryCache_')
    .addToUi();
}

function menuArchiveCleared() {
  const res = archiveClearedExpiry_({ branch: 'all', updatedBy: 'Sheet Menu', maxRows: 200 });
  SpreadsheetApp.getUi().alert(
    res.success
      ? `Archived ${res.archivedCount} cleared row(s) safely. Remaining: ${res.remainingEligible || 0}`
      : `Archive aborted: ${res.error}`
  );
}

function doOptions(e) {
  return ContentService.createTextOutput('').setMimeType(ContentService.MimeType.TEXT);
}

// ── REGISTRY & SHARD ROUTING (CACHED 6H) ──
function clearRegistryCache_() {
  try { CacheService.getScriptCache().remove(REGISTRY_CACHE_KEY); } catch (_) {}
}

function getRegistryMap_(forceRefresh) {
  const cache = (() => { try { return CacheService.getScriptCache(); } catch (_) { return null; } })();
  if (!forceRefresh && cache) {
    try {
      const hit = cache.get(REGISTRY_CACHE_KEY);
      if (hit) {
        const parsed = JSON.parse(hit);
        if (parsed && parsed.EXPIRY_ACTIVE) return parsed;
      }
    } catch (_) {}
  }
  const map = {};
  try {
    const regSs = SpreadsheetApp.openById(PMG_DB_REGISTRY_ID);
    const sh = regSs.getSheetByName('Registry');
    if (sh && sh.getLastRow() > 1) {
      const rows = sh.getRange(2, 1, sh.getLastRow() - 1, 8).getValues();
      for (let i = 0; i < rows.length; i++) {
        const key = String(rows[i][0] || '').trim();
        const id = String(rows[i][2] || '').trim();
        if (key && id) map[key] = id;
      }
    }
    if (cache && Object.keys(map).length > 0) {
      cache.put(REGISTRY_CACHE_KEY, JSON.stringify(map), REGISTRY_CACHE_TTL);
    }
  } catch (err) {
    console.warn('Registry read fallback:', err);
  }
  return map;
}

function openExpiryActiveSs_() {
  const reg = getRegistryMap_(false);
  if (reg.EXPIRY_ACTIVE) return SpreadsheetApp.openById(reg.EXPIRY_ACTIVE);
  return SpreadsheetApp.getActiveSpreadsheet();
}

function getActiveExpirySheet_(ss) {
  let sh = ss.getSheetByName(ACTIVE_EXPIRY_TAB) || ss.getSheetByName(LEGACY_MASTER_TAB);
  if (!sh) {
    sh = ss.insertSheet(ACTIVE_EXPIRY_TAB);
    sh.getRange(1, 1, 1, ACTIVE_HEADERS.length).setValues([ACTIVE_HEADERS]).setFontWeight('bold');
  }
  return sh;
}

function getOrCreateTab_(ss, tabName, headers) {
  let sh = ss.getSheetByName(tabName);
  if (!sh) {
    sh = ss.insertSheet(tabName);
    sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
  }
  return sh;
}

function getArchiveSsForYear_(year) {
  const y = String(year || new Date().getFullYear()).trim();
  const key = `EXPIRY_ARCHIVE_${y}`;
  const reg = getRegistryMap_(false);
  if (reg[key]) return SpreadsheetApp.openById(reg[key]);
  // Auto-create & register archive spreadsheet if a new year begins
  const fresh = SpreadsheetApp.create(`PMG_DB_Stock_Expiry_Archive_${y}`);
  const sh = fresh.getSheets()[0];
  sh.setName(ARCHIVED_EXPIRY_TAB);
  sh.getRange(1, 1, 1, ARCHIVED_HEADERS.length).setValues([ARCHIVED_HEADERS]).setFontWeight('bold');
  try {
    const regSs = SpreadsheetApp.openById(PMG_DB_REGISTRY_ID);
    const regSh = regSs.getSheetByName('Registry');
    if (regSh) {
      regSh.appendRow([key, 'SPREADSHEET', fresh.getId(), `PMG_DB_Stock_Expiry_Archive_${y}`, y, 'ACTIVE', new Date().toISOString(), 'Auto-provisioned on year rollover']);
      clearRegistryCache_();
    }
  } catch (_) {}
  return fresh;
}

// ── CANONICAL HELPERS ──
function normBranch_(b) {
  const raw = String(b || 'Kota Sentosa').trim();
  const u = raw.toUpperCase();
  if (!raw || u === 'KS01' || u === 'KS' || u.indexOf('SENTOSA') !== -1) return 'Kota Sentosa';
  return raw;
}

function normCode_(code) {
  let c = String(code || '').trim().toUpperCase();
  if (!c || c === 'N/A' || c === 'NONE' || c === '-') return '';
  c = c.replace(/\s*[-–—]\s*(BOX|BOT|BT|BTL|PACK|PKT|STRIP|STR|TAB|TABS|CAP|CAPS|UNIT|PCS|PC|EA|TUBE|JAR|TIN|CAN|SET|SACHET|SAC|VIAL|AMP|SYR|BAG|PAIR|ROLL)\d*$/i, '');
  c = c.replace(/\s+/g, '');
  if (/^\d+$/.test(c)) c = c.replace(/^0+(?=\d)/, '');
  return c;
}

function normBatch_(bt) {
  const s = String(bt || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!s || s === 'NA' || s === 'NONE' || s === 'NOBATCH') return 'NO_BATCH';
  return s;
}

function formatDate(val) {
  if (!val) return '';
  if (val instanceof Date && !isNaN(val.getTime())) {
    const d = ('0' + val.getDate()).slice(-2);
    const m = ('0' + (val.getMonth() + 1)).slice(-2);
    return `${d}/${m}/${val.getFullYear()}`;
  }
  const s = String(val).trim();
  const iso = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (iso) return `${('0' + iso[3]).slice(-2)}/${('0' + iso[2]).slice(-2)}/${iso[1]}`;
  const dmy = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (dmy) return `${('0' + dmy[1]).slice(-2)}/${('0' + dmy[2]).slice(-2)}/${dmy[3]}`;
  return s;
}

function buildItemKey_(branch, itemCode, batchNumber, expiryDate) {
  return `${normBranch_(branch).toUpperCase()}|${normCode_(itemCode) || 'NO_CODE'}|${normBatch_(batchNumber)}|${formatDate(expiryDate).toUpperCase()}`;
}

function isClearedStatus_(status, qty) {
  const u = String(status || '').trim().toUpperCase();
  if (u === 'DONE' || u === 'CLEARED' || u === 'COMPLETED' || u === 'WRITTEN-OFF' || u === 'ARCHIVED') return true;
  const n = Number(qty);
  return qty === 0 || (qty !== '' && qty !== null && !isNaN(n) && n <= 0);
}

function parseIsoMs_(v) {
  if (!v) return 0;
  if (v instanceof Date) return v.getTime() || 0;
  const ms = new Date(String(v)).getTime();
  return isNaN(ms) ? 0 : ms;
}

function readMetaMap_(ss) {
  const out = {};
  try {
    const sh = ss.getSheetByName(EDITS_META_TAB);
    if (!sh || sh.getLastRow() <= 1) return out;
    const rows = sh.getRange(2, 1, sh.getLastRow() - 1, 4).getValues();
    for (let i = 0; i < rows.length; i++) {
      const k = String(rows[i][0] || '').trim();
      if (!k) continue;
      let val = rows[i][1];
      try { val = JSON.parse(String(val)); } catch (_) {}
      out[k] = val;
    }
  } catch (_) {}
  return out;
}

function upsertMeta_(ss, key, valueObj, updatedBy) {
  const sh = getOrCreateTab_(ss, EDITS_META_TAB, EDITS_META_HEADERS);
  const nowIso = new Date().toISOString();
  const str = typeof valueObj === 'string' ? valueObj : JSON.stringify(valueObj);
  const lastRow = sh.getLastRow();
  if (lastRow > 1) {
    const keys = sh.getRange(2, 1, lastRow - 1, 1).getValues();
    for (let i = 0; i < keys.length; i++) {
      if (String(keys[i][0] || '').trim() === key) {
        sh.getRange(i + 2, 1, 1, 4).setValues([[key, str, nowIso, updatedBy || 'System']]);
        return;
      }
    }
  }
  sh.appendRow([key, str, nowIso, updatedBy || 'System']);
}

function upsertDelta_(ss, rowObj) {
  const sh = getOrCreateTab_(ss, EDITS_DELTA_TAB, EDITS_DELTA_HEADERS);
  const itemKey = String(rowObj.itemKey || '').trim().toUpperCase();
  const prevKey = String(rowObj.prevItemKey || '').trim().toUpperCase();
  if (!itemKey) return;
  const rowVals = [
    itemKey,
    normBranch_(rowObj.branch),
    String(rowObj.itemCode || ''),
    String(rowObj.batchNumber || ''),
    formatDate(rowObj.expiryDate),
    rowObj.actionPlan !== undefined && rowObj.actionPlan !== null ? String(rowObj.actionPlan) : '',
    rowObj.actionPlanUpdatedAt || '',
    rowObj.offeredPrice !== undefined && rowObj.offeredPrice !== null ? rowObj.offeredPrice : '',
    rowObj.quantity !== undefined && rowObj.quantity !== null ? rowObj.quantity : '',
    String(rowObj.status || 'Active'),
    rowObj.cleared ? 'TRUE' : 'FALSE',
    rowObj.lastUpdated || new Date().toISOString(),
    String(rowObj.updatedBy || 'Pharmacist')
  ];
  const lastRow = sh.getLastRow();
  if (lastRow > 1) {
    const keys = sh.getRange(2, 1, lastRow - 1, 1).getValues();
    let exactIdx = -1;
    let prevIdx = -1;
    for (let i = 0; i < keys.length; i++) {
      const k = String(keys[i][0] || '').trim().toUpperCase();
      if (k === itemKey && exactIdx === -1) exactIdx = i;
      if (prevKey && prevKey !== itemKey && k === prevKey && prevIdx === -1) prevIdx = i;
    }
    const matchIdx = exactIdx !== -1 ? exactIdx : prevIdx;
    if (matchIdx !== -1) {
      const cur = sh.getRange(matchIdx + 2, 1, 1, 13).getValues()[0];
      // Preserve strictly newer independent ActionPlanUpdatedAt
      const curPlanTs = parseIsoMs_(cur[6]);
      const newPlanTs = parseIsoMs_(rowVals[6]);
      if (curPlanTs > newPlanTs) {
        rowVals[5] = cur[5];
        rowVals[6] = cur[6];
      }
      const curTs = parseIsoMs_(cur[11]);
      const newTs = parseIsoMs_(rowVals[11]);
      if (curTs > newTs) {
        rowVals[8] = cur[8];
        rowVals[9] = cur[9];
        rowVals[10] = cur[10];
        rowVals[11] = cur[11];
      }
      sh.getRange(matchIdx + 2, 1, 1, 13).setValues([rowVals]);
      if (exactIdx !== -1 && prevIdx !== -1) {
        sh.deleteRow(prevIdx + 2);
      }
      return;
    }
  }
  sh.appendRow(rowVals);
}

function recordRegistryWatermark_(domainKey, archiveWatermarkIso, count, updatedBy) {
  try {
    const regSs = SpreadsheetApp.openById(PMG_DB_REGISTRY_ID);
    const sh = regSs.getSheetByName('Watermarks');
    if (!sh) return;
    const nowIso = new Date().toISOString();
    const lastRow = sh.getLastRow();
    if (lastRow > 1) {
      const keys = sh.getRange(2, 1, lastRow - 1, 1).getValues();
      for (let i = 0; i < keys.length; i++) {
        if (String(keys[i][0] || '').trim() === domainKey) {
          sh.getRange(i + 2, 1, 1, 6).setValues([[domainKey, archiveWatermarkIso, SCHEMA_VERSION, nowIso, count, updatedBy || 'System']]);
          return;
        }
      }
    }
    sh.appendRow([domainKey, archiveWatermarkIso, SCHEMA_VERSION, nowIso, count, updatedBy || 'System']);
  } catch (_) {}
}

function readTombstones_(domainKey) {
  const out = [];
  try {
    const regSs = SpreadsheetApp.openById(PMG_DB_REGISTRY_ID);
    const sh = regSs.getSheetByName('Tombstones');
    if (!sh || sh.getLastRow() <= 1) return out;
    const rows = sh.getRange(2, 1, sh.getLastRow() - 1, 6).getValues();
    for (let i = 0; i < rows.length; i++) {
      if (!domainKey || String(rows[i][0] || '').trim() === domainKey) {
        out.push({ domain: rows[i][0], key: String(rows[i][1] || ''), action: rows[i][2], deletedAt: rows[i][3], deletedBy: rows[i][4], reason: rows[i][5] });
      }
    }
  } catch (_) {}
  return out;
}

function appendTombstones_(domainKey, keys, action, updatedBy, reason) {
  if (!keys || !keys.length) return;
  try {
    const regSs = SpreadsheetApp.openById(PMG_DB_REGISTRY_ID);
    const sh = regSs.getSheetByName('Tombstones');
    if (!sh) return;
    const nowIso = new Date().toISOString();
    const rows = keys.map((k) => [domainKey, String(k), action || 'ARCHIVED', nowIso, updatedBy || 'System', reason || '']);
    sh.getRange(sh.getLastRow() + 1, 1, rows.length, 6).setValues(rows);
  } catch (_) {}
}

function buildResponse(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

// ── GET ROUTER (ACTIVE-ONLY BOUNDED READS + PAGINATION) ──
function doGet(e) {
  try {
    const p = (e && e.parameter) || {};
    const action = String(p.action || 'getExpiry').trim();

    if (action === 'proxyTeda') {
      const targetUrl = String(p.url || '').trim();
      if (!targetUrl || targetUrl.indexOf('ajaolz.com') === -1) {
        return buildResponse({ success: false, error: 'Invalid URL' });
      }
      const resp = UrlFetchApp.fetch(targetUrl, { muteHttpExceptions: true });
      return ContentService.createTextOutput(resp.getContentText()).setMimeType(ContentService.MimeType.TEXT);
    }

    const ss = openExpiryActiveSs_();

    // 1. GET EXPIRY EDITS DELTA (fast lightweight sync for Action Plans & Prices)
    if (action === 'getExpiryEditsDelta') {
      const sinceMs = parseIsoMs_(p.since);
      const branch = String(p.branch || '').trim().toLowerCase();
      const meta = readMetaMap_(ss);
      const deltaSh = ss.getSheetByName(EDITS_DELTA_TAB);
      const edits = {};
      const clearedKeys = [];
      const archivedKeys = [];
      if (deltaSh && deltaSh.getLastRow() > 1) {
        const rows = deltaSh.getRange(2, 1, deltaSh.getLastRow() - 1, 13).getValues();
        for (let i = 0; i < rows.length; i++) {
          const r = rows[i];
          const key = String(r[0] || '').trim().toUpperCase();
          if (!key) continue;
          const rBranch = normBranch_(r[1]).toLowerCase();
          if (branch && branch !== 'all' && rBranch !== branch) continue;
          const rowTs = Math.max(parseIsoMs_(r[11]), parseIsoMs_(r[6]));
          if (sinceMs && rowTs && rowTs <= sinceMs) continue;
          const cleared = String(r[10]).toUpperCase() === 'TRUE' || isClearedStatus_(r[9], r[8]);
          edits[key] = {
            itemKey: key,
            branch: normBranch_(r[1]),
            itemCode: String(r[2] || ''),
            batchNumber: String(r[3] || ''),
            expiryDate: formatDate(r[4]),
            actionPlan: String(r[5] || ''),
            actionPlanUpdatedAt: r[6] ? String(r[6]) : '',
            offeredPrice: r[7] !== '' && r[7] !== null && !isNaN(parseFloat(r[7])) ? parseFloat(r[7]) : undefined,
            quantity: r[8] !== '' && r[8] !== null && !isNaN(parseFloat(r[8])) ? parseFloat(r[8]) : undefined,
            status: String(r[9] || 'Active'),
            cleared,
            lastUpdated: r[11] ? String(r[11]) : ''
          };
          if (cleared) clearedKeys.push(key);
          if (String(r[9] || '').toUpperCase() === 'ARCHIVED') archivedKeys.push(key);
        }
      }
      const tombs = readTombstones_('EXPIRY').filter((t) => t.action === 'ARCHIVED').map((t) => t.key);
      return buildResponse({
        success: true,
        schemaVersion: SCHEMA_VERSION,
        serverNow: new Date().toISOString(),
        masterPublishedAt: (meta.masterPublishedAt && String(meta.masterPublishedAt)) || '',
        archiveWatermark: (meta.archiveWatermark && String(meta.archiveWatermark)) || '',
        edits,
        clearedKeys,
        archivedKeys: Array.from(new Set(archivedKeys.concat(tombs)))
      });
    }

    // 2. GET EXPIRY ARCHIVE (on-demand only, paginated)
    if (action === 'getExpiryArchive') {
      const year = String(p.year || new Date().getFullYear()).trim();
      const branch = String(p.branch || '').trim().toLowerCase();
      const offset = Math.max(0, parseInt(p.offset, 10) || 0);
      const limit = Math.min(500, Math.max(1, parseInt(p.limit, 10) || 200));
      const archSs = getArchiveSsForYear_(year);
      const sh = archSs.getSheetByName(ARCHIVED_EXPIRY_TAB);
      if (!sh || sh.getLastRow() <= 1) {
        return buildResponse({ success: true, year, total: 0, offset, limit, hasMore: false, items: [] });
      }
      const rows = sh.getRange(2, 1, sh.getLastRow() - 1, ARCHIVED_HEADERS.length).getValues();
      const matched = [];
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        const rBranch = normBranch_(r[0]);
        if (branch && branch !== 'all' && rBranch.toLowerCase() !== branch) continue;
        matched.push({
          rowId: i + 2,
          branch: rBranch,
          batchNumber: String(r[1] || 'N/A'),
          itemCode: String(r[2] || 'N/A'),
          itemDescription: String(r[3] || ''),
          expiryDate: formatDate(r[4]),
          quantity: parseFloat(r[5]) || 0,
          sourceFile: String(r[6] || ''),
          status: String(r[7] || 'DONE'),
          lastUpdated: r[8] ? String(r[8]) : '',
          updatedBy: String(r[9] || ''),
          actionPlan: String(r[10] || '').trim(),
          offeredPrice: r[11] !== '' && r[11] !== null && !isNaN(parseFloat(r[11])) ? parseFloat(r[11]) : undefined,
          actionPlanUpdatedAt: r[12] ? String(r[12]) : '',
          itemKey: String(r[13] || buildItemKey_(rBranch, r[2], r[1], r[4])),
          archivedAt: r[14] ? String(r[14]) : '',
          archivedBy: String(r[15] || '')
        });
      }
      const page = matched.slice(offset, offset + limit);
      return buildResponse({
        success: true,
        year,
        total: matched.length,
        offset,
        limit,
        hasMore: offset + limit < matched.length,
        items: page
      });
    }

    // 3. DEFAULT: GET ACTIVE EXPIRY (server-side Active-only filter + bounded getRange + pagination)
    const branch = String(p.branch || '').trim().toLowerCase();
    const statusParam = String(p.status || 'Active').trim().toLowerCase();
    const includeCleared = String(p.includeCleared || '').toLowerCase() === 'true' || statusParam === 'all';
    const offset = Math.max(0, parseInt(p.offset, 10) || 0);
    const limit = Math.min(2000, Math.max(1, parseInt(p.limit, 10) || 500));

    const sh = getActiveExpirySheet_(ss);
    const meta = readMetaMap_(ss);
    const lastRow = sh.getLastRow();
    if (lastRow <= 1) {
      return buildResponse({
        success: true, schemaVersion: SCHEMA_VERSION, serverNow: new Date().toISOString(),
        masterPublishedAt: meta.masterPublishedAt || '', archiveWatermark: meta.archiveWatermark || '',
        total: 0, totalActive: 0, offset, limit, hasMore: false, count: 0, items: [], tombstones: []
      });
    }

    const numCols = Math.max(ACTIVE_HEADERS.length, Math.min(sh.getLastColumn(), 14));
    const rows = sh.getRange(2, 1, lastRow - 1, numCols).getValues();
    const filtered = [];
    let totalActive = 0;

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const rBranch = normBranch_(r[0]);
      if (branch && branch !== 'all' && rBranch.toLowerCase() !== branch) continue;
      const rStatus = String(r[7] || 'Active').trim();
      const rQty = parseFloat(r[5]) || 0;
      const cleared = isClearedStatus_(rStatus, rQty);
      if (!cleared) totalActive++;
      if (!includeCleared && statusParam === 'active' && cleared) continue;
      if (statusParam === 'cleared' && !cleared) continue;

      const expStr = formatDate(r[4]);
      const itemKey = String(r[13] || '').trim().toUpperCase() || buildItemKey_(rBranch, r[2], r[1], expStr);
      filtered.push({
        rowId: i + 2,
        itemKey,
        recordKey: itemKey,
        branch: rBranch,
        batchNumber: String(r[1] !== undefined ? r[1] : 'N/A'),
        itemCode: String(r[2] !== undefined ? r[2] : 'N/A'),
        itemDescription: String(r[3] || ''),
        expiryDate: expStr,
        quantity: rQty,
        sourceFile: String(r[6] || ''),
        status: rStatus || 'Active',
        lastUpdated: r[8] ? String(r[8]) : '',
        updatedBy: String(r[9] || ''),
        actionPlan: r[10] ? String(r[10]).trim() : '',
        offeredPrice: (r[11] !== undefined && r[11] !== '' && r[11] !== null && !isNaN(parseFloat(r[11]))) ? parseFloat(r[11]) : undefined,
        actionPlanUpdatedAt: r[12] ? String(r[12]) : ''
      });
    }

    const pageItems = filtered.slice(offset, offset + limit);
    return buildResponse({
      success: true,
      schemaVersion: SCHEMA_VERSION,
      serverNow: new Date().toISOString(),
      masterPublishedAt: (meta.masterPublishedAt && String(meta.masterPublishedAt)) || '',
      archiveWatermark: (meta.archiveWatermark && String(meta.archiveWatermark)) || '',
      total: filtered.length,
      totalActive,
      offset,
      limit,
      hasMore: offset + limit < filtered.length,
      count: pageItems.length,
      tombstones: readTombstones_('EXPIRY').slice(-300),
      items: pageItems
    });
  } catch (err) {
    return buildResponse({ success: false, error: err.message });
  }
}

// ── STRICT WRITE -> VERIFY -> REMOVE ARCHIVER ──
function archiveClearedExpiry_(opts) {
  const maxRows = Math.min(200, Math.max(1, Number(opts.maxRows) || 200));
  const branchFilter = String(opts.branch || 'all').trim().toLowerCase();
  const updatedBy = String(opts.updatedBy || 'Archiver');
  const year = String(new Date().getFullYear());
  const nowIso = new Date().toISOString();
  const batchToken = `EXP_ARCH_${Date.now()}`;

  const ss = openExpiryActiveSs_();
  const activeSh = getActiveExpirySheet_(ss);
  const lastRow = activeSh.getLastRow();
  if (lastRow <= 1) {
    return { success: true, archivedCount: 0, verifiedCount: 0, remainingEligible: 0, archiveWatermark: nowIso, archivedKeys: [] };
  }

  const rows = activeSh.getRange(2, 1, lastRow - 1, ACTIVE_HEADERS.length).getValues();
  const eligible = [];
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const rBranch = normBranch_(r[0]);
    if (branchFilter && branchFilter !== 'all' && rBranch.toLowerCase() !== branchFilter) continue;
    if (isClearedStatus_(r[7], r[5])) {
      const expStr = formatDate(r[4]);
      const itemKey = String(r[13] || '').trim().toUpperCase() || buildItemKey_(rBranch, r[2], r[1], expStr);
      eligible.push({ sheetRow: i + 2, itemKey, row: r.slice(0, ACTIVE_HEADERS.length) });
    }
  }

  const batch = eligible.slice(0, maxRows);
  if (batch.length === 0) {
    return { success: true, archivedCount: 0, verifiedCount: 0, remainingEligible: 0, archiveWatermark: nowIso, archivedKeys: [] };
  }

  const archSs = getArchiveSsForYear_(year);
  const archSh = getOrCreateTab_(archSs, ARCHIVED_EXPIRY_TAB, ARCHIVED_HEADERS);

  // STEP 1: WRITE to Archive_YYYY
  const toAppend = batch.map((b) => {
    const vals = b.row.slice();
    while (vals.length < ACTIVE_HEADERS.length) vals.push('');
    vals[13] = b.itemKey;
    vals.push(nowIso, `${updatedBy} [${batchToken}]`);
    return vals;
  });
  const archStart = archSh.getLastRow() + 1;
  archSh.getRange(archStart, 1, toAppend.length, ARCHIVED_HEADERS.length).setValues(toAppend);
  SpreadsheetApp.flush();

  // STEP 2: VERIFY 100% presence in Archive_YYYY before touching Active
  const verifyRows = archSh.getRange(archStart, 14, toAppend.length, 3).getValues(); // cols N..P (ItemKey, ArchivedAt, ArchivedBy)
  const verifiedSet = {};
  for (let i = 0; i < verifyRows.length; i++) {
    if (String(verifyRows[i][2] || '').indexOf(batchToken) !== -1) {
      verifiedSet[String(verifyRows[i][0] || '').trim().toUpperCase()] = true;
    }
  }
  const missing = batch.filter((b) => !verifiedSet[b.itemKey]);
  if (missing.length > 0) {
    return {
      success: false,
      error: `ARCHIVE_VERIFY_FAILED: ${missing.length}/${batch.length} rows not verified in archive. Active sheet untouched.`,
      archivedCount: 0,
      verifiedCount: batch.length - missing.length
    };
  }

  // STEP 3: Record watermarks & tombstones, THEN REMOVE verified rows bottom-up in contiguous blocks
  const archivedKeys = batch.map((b) => b.itemKey);
  appendTombstones_('EXPIRY', archivedKeys, 'ARCHIVED', updatedBy, batchToken);
  upsertMeta_(ss, 'archiveWatermark', nowIso, updatedBy);
  recordRegistryWatermark_('EXPIRY_ACTIVE', nowIso, batch.length, updatedBy);

  const rowNums = batch.map((b) => b.sheetRow).sort((a, b) => a - b);
  const blocks = [];
  let start = rowNums[0], len = 1;
  for (let i = 1; i < rowNums.length; i++) {
    if (rowNums[i] === start + len) len++;
    else { blocks.push([start, len]); start = rowNums[i]; len = 1; }
  }
  blocks.push([start, len]);
  for (let b = blocks.length - 1; b >= 0; b--) {
    activeSh.deleteRows(blocks[b][0], blocks[b][1]);
  }
  SpreadsheetApp.flush();

  return {
    success: true,
    archivedCount: batch.length,
    verifiedCount: batch.length,
    remainingEligible: Math.max(0, eligible.length - batch.length),
    archiveWatermark: nowIso,
    archivedKeys
  };
}

// ── POST ROUTER (LOCKSERVICE + MONOTONIC TIMESTAMPS + KEY-VERIFIED UPDATES) ──
function doPost(e) {
  const lock = LockService.getScriptLock();
  const hasLock = lock.tryLock(15000);
  if (!hasLock) {
    return buildResponse({ success: false, error: 'BUSY_RETRY: Another update is in progress. Please retry in a moment.' });
  }
  try {
    const payload = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const action = String(payload.action || 'batch_insert').trim();
    const nowIso = new Date().toISOString();
    const updatedBy = String(payload.updatedBy || 'Pharmacist');
    const ss = openExpiryActiveSs_();
    const sh = getActiveExpirySheet_(ss);

    // 1. ARCHIVE CLEARED EXPIRY
    if (action === 'archiveClearedExpiry' || (action === 'archiveDomain' && String(payload.domain || '').toLowerCase() === 'expiry')) {
      return buildResponse(archiveClearedExpiry_({
        branch: payload.branch || 'all',
        updatedBy,
        maxRows: payload.maxRows || 200
      }));
    }

    // 2. CLEAR ALL (Publish PC as Sheet Master)
    if (action === 'clear_all') {
      const last = sh.getLastRow();
      if (last > 1) sh.deleteRows(2, last - 1);
      sh.getRange(1, 1, 1, ACTIVE_HEADERS.length).setValues([ACTIVE_HEADERS]).setFontWeight('bold');
      upsertMeta_(ss, 'masterPublishedAt', nowIso, updatedBy);
      SpreadsheetApp.flush();
      return buildResponse({ success: true, message: 'Active_Expiry cleared', masterPublishedAt: nowIso });
    }

    // 3. NO-OP REBUILD TABS (50+ monthly tabs retired for performance)
    if (action === 'rebuild_tabs') {
      return buildResponse({ success: true, message: 'Monthly tabs retired under Sharded DB v3 — Active_Expiry is single source of truth.' });
    }

    // 4. BATCH INSERT
    if (action === 'batch_insert') {
      const items = Array.isArray(payload.items) ? payload.items : [];
      if (items.length === 0) return buildResponse({ success: true, count: 0 });
      const rowsToInsert = items.map((it) => {
        const br = normBranch_(it.branch || payload.branch || 'Kota Sentosa');
        const exp = formatDate(it.expiryDate);
        const key = String(it.itemKey || '').trim().toUpperCase() || buildItemKey_(br, it.itemCode, it.batchNumber, exp);
        return [
          br,
          String(it.batchNumber || 'N/A'),
          String(it.itemCode || 'N/A'),
          String(it.itemDescription || ''),
          exp,
          parseFloat(it.quantity) || 0,
          String(it.sourceFile || 'Batch Upload'),
          String(it.status || 'Active'),
          String(it.lastUpdated || nowIso),
          String(it.updatedBy || updatedBy),
          String(it.actionPlan || ''),
          (it.offeredPrice !== undefined && it.offeredPrice !== null && it.offeredPrice !== '') ? parseFloat(it.offeredPrice) : '',
          String(it.actionPlanUpdatedAt || (it.actionPlan ? nowIso : '')),
          key
        ];
      });
      const startRow = sh.getLastRow() + 1;
      sh.getRange(startRow, 1, rowsToInsert.length, ACTIVE_HEADERS.length).setValues(rowsToInsert);
      if (payload.masterPublishedAt) upsertMeta_(ss, 'masterPublishedAt', payload.masterPublishedAt, updatedBy);
      SpreadsheetApp.flush();
      return buildResponse({ success: true, count: rowsToInsert.length, startRowId: startRow, serverNow: nowIso });
    }

    // 5. UPDATE QTY / ACTION PLAN / EXPIRY / MARK CLEARED / ADJUST BY KEY (Monotonic Timestamp Safe!)
    if (
      action === 'update_qty' ||
      action === 'mark_cleared' ||
      action === 'update_expiry' ||
      action === 'update_item' ||
      action === 'updateExpiryItem' ||
      action === 'update_action_plan' ||
      action === 'adjustExpiryByKey'
    ) {
      const isMarkCleared = action === 'mark_cleared' ||
        payload.subAction === 'mark_cleared' ||
        ['DONE', 'CLEARED', 'COMPLETED', 'WRITTEN-OFF'].indexOf(String(payload.status || '').toUpperCase()) !== -1;

      const branch = normBranch_(payload.branch || 'Kota Sentosa');
      const expStr = payload.expiryDate ? formatDate(payload.expiryDate) : '';
      const prevKey = String(payload.prevItemKey || '').trim().toUpperCase();
      const prevCodeNorm = normCode_(payload.prevItemCode);
      const prevExpStr = payload.prevExpiryDate ? formatDate(payload.prevExpiryDate) : '';
      const targetKey = String(payload.itemKey || '').trim().toUpperCase() ||
        buildItemKey_(branch, payload.itemCode, payload.batchNumber, expStr);
      const targetCodeNorm = normCode_(payload.itemCode);
      const targetBatchNorm = normBatch_(payload.batchNumber);

      let targetRow = 0;
      const lastRow = sh.getLastRow();
      if (lastRow > 1) {
        const keyRows = sh.getRange(2, 1, lastRow - 1, ACTIVE_HEADERS.length).getValues();
        // Priority 1: Exact ItemKey or prevItemKey match (col N)
        if (targetKey || prevKey) {
          for (let i = 0; i < keyRows.length; i++) {
            const rKey = String(keyRows[i][13] || '').trim().toUpperCase() ||
              buildItemKey_(keyRows[i][0], keyRows[i][2], keyRows[i][1], keyRows[i][4]);
            if ((targetKey && rKey === targetKey) || (prevKey && rKey === prevKey)) {
              targetRow = i + 2;
              break;
            }
          }
        }
        // Priority 2: Verified Branch + ItemCode (or prevItemCode) + Batch + Expiry (or prevExpiryDate)
        if (!targetRow && (targetCodeNorm || prevCodeNorm)) {
          for (let i = 0; i < keyRows.length; i++) {
            if (normBranch_(keyRows[i][0]).toLowerCase() !== branch.toLowerCase()) continue;
            const rowCode = normCode_(keyRows[i][2]);
            if (rowCode !== targetCodeNorm && (!prevCodeNorm || rowCode !== prevCodeNorm)) continue;
            if (targetBatchNorm !== 'NO_BATCH' && normBatch_(keyRows[i][1]) !== targetBatchNorm) continue;
            const rowExp = formatDate(keyRows[i][4]);
            if (expStr && rowExp !== expStr && (!prevExpStr || rowExp !== prevExpStr)) continue;
            targetRow = i + 2;
            break;
          }
        }
        // Priority 3: rowId fallback ONLY if code/prevCode verifies
        const hintId = parseInt(payload.rowId, 10);
        if (!targetRow && hintId > 1 && hintId <= lastRow) {
          const cand = keyRows[hintId - 2];
          const candCode = normCode_(cand[2]);
          if (!targetCodeNorm || candCode === targetCodeNorm || (prevCodeNorm && candCode === prevCodeNorm)) {
            targetRow = hintId;
          }
        }

        if (targetRow > 1) {
          const cur = keyRows[targetRow - 2].slice();
          while (cur.length < ACTIVE_HEADERS.length) cur.push('');
          const oldKeyOnSheet = String(cur[13] || '').trim().toUpperCase() ||
            buildItemKey_(cur[0], cur[2], cur[1], cur[4]);
          const curLastTs = parseIsoMs_(cur[8]);
          const inLastTs = parseIsoMs_(payload.lastUpdated) || parseIsoMs_(nowIso);
          const curPlanTs = parseIsoMs_(cur[12]);
          const inPlanTs = parseIsoMs_(payload.actionPlanUpdatedAt) || (payload.actionPlan !== undefined ? inLastTs : 0);

          let staleIgnored = false;
          let updatedAny = false;

          // Independent Action Plan monotonic update (allows reverting back to "Closely monitor" when newer!)
          if (payload.actionPlan !== undefined) {
            if (!curPlanTs || inPlanTs >= curPlanTs) {
              cur[10] = String(payload.actionPlan === null ? '' : payload.actionPlan).trim();
              cur[12] = payload.actionPlanUpdatedAt || payload.lastUpdated || nowIso;
              updatedAny = true;
            } else {
              staleIgnored = true;
            }
          }

          if (payload.offeredPrice !== undefined || payload.clearancePrice !== undefined) {
            const offP = payload.offeredPrice !== undefined ? payload.offeredPrice : payload.clearancePrice;
            if (!curPlanTs || inPlanTs >= curPlanTs || !curLastTs || inLastTs >= curLastTs) {
              cur[11] = (offP === null || offP === '') ? '' : parseFloat(offP);
              updatedAny = true;
            }
          }

          // Quantity / Status / Expiry monotonic update
          if (action !== 'update_action_plan') {
            if (!curLastTs || inLastTs >= curLastTs) {
              if (payload.itemCode) cur[2] = String(payload.itemCode).trim();
              if (payload.itemDescription) cur[3] = String(payload.itemDescription).trim();
              if (payload.batchNumber) cur[1] = String(payload.batchNumber).trim();
              if (expStr) cur[4] = expStr;
              if (action === 'adjustExpiryByKey' && payload.deltaQty !== undefined) {
                const nextQty = Math.max(0, (parseFloat(cur[5]) || 0) + (parseFloat(payload.deltaQty) || 0));
                cur[5] = nextQty;
                cur[7] = nextQty <= 0 ? 'DONE' : 'Active';
              } else if (isMarkCleared) {
                cur[5] = 0;
                cur[7] = payload.status || 'DONE';
              } else if (payload.quantity !== undefined && payload.quantity !== null && !isNaN(parseFloat(payload.quantity))) {
                const nextQty = Math.max(0, parseFloat(payload.quantity));
                cur[5] = nextQty;
                cur[7] = nextQty <= 0 ? 'DONE' : (payload.status || 'Active');
              } else if (payload.status) {
                cur[7] = String(payload.status);
              }
              cur[8] = payload.lastUpdated || nowIso;
              cur[9] = updatedBy;
              updatedAny = true;
            } else {
              staleIgnored = true;
            }
          } else if (updatedAny) {
            cur[9] = updatedBy;
          }

          cur[13] = buildItemKey_(cur[0], cur[2], cur[1], cur[4]);
          if (updatedAny) {
            sh.getRange(targetRow, 1, 1, ACTIVE_HEADERS.length).setValues([cur]);
            upsertDelta_(ss, {
              itemKey: cur[13],
              prevItemKey: (oldKeyOnSheet && oldKeyOnSheet !== cur[13]) ? oldKeyOnSheet : (prevKey || ''),
              branch: cur[0],
              itemCode: cur[2],
              batchNumber: cur[1],
              expiryDate: cur[4],
              actionPlan: cur[10],
              actionPlanUpdatedAt: cur[12],
              offeredPrice: cur[11],
              quantity: cur[5],
              status: cur[7],
              cleared: isClearedStatus_(cur[7], cur[5]),
              lastUpdated: cur[8] || nowIso,
              updatedBy: cur[9] || updatedBy
            });
            SpreadsheetApp.flush();
          }

          return buildResponse({
            success: true,
            rowId: targetRow,
            itemKey: cur[13],
            staleIgnored,
            serverNow: nowIso,
            item: {
              rowId: targetRow,
              itemKey: cur[13],
              branch: normBranch_(cur[0]),
              batchNumber: String(cur[1] || ''),
              itemCode: String(cur[2] || ''),
              itemDescription: String(cur[3] || ''),
              expiryDate: formatDate(cur[4]),
              quantity: parseFloat(cur[5]) || 0,
              sourceFile: String(cur[6] || ''),
              status: String(cur[7] || 'Active'),
              lastUpdated: String(cur[8] || ''),
              updatedBy: String(cur[9] || ''),
              actionPlan: String(cur[10] || ''),
              offeredPrice: cur[11] !== '' && cur[11] !== null && !isNaN(parseFloat(cur[11])) ? parseFloat(cur[11]) : undefined,
              actionPlanUpdatedAt: String(cur[12] || '')
            }
          });
        }
      }

      // Not found in Active_Expiry — always canonicalize key for Edits_Delta (and append row if creating/clearing)
      const upsertKey = payload.itemCode
        ? buildItemKey_(branch, payload.itemCode, payload.batchNumber, expStr)
        : (targetKey || buildItemKey_(branch, payload.itemCode, payload.batchNumber, expStr));
      const newStatus = isMarkCleared ? (payload.status || 'DONE') : (payload.status || 'Active');
      const newQty = isMarkCleared ? 0 : (payload.quantity !== undefined && payload.quantity !== null ? parseFloat(payload.quantity) || 0 : 0);
      if (action === 'update_action_plan') {
        upsertDelta_(ss, {
          itemKey: upsertKey, prevItemKey: prevKey || '', branch, itemCode: payload.itemCode, batchNumber: payload.batchNumber, expiryDate: expStr,
          actionPlan: payload.actionPlan || '', actionPlanUpdatedAt: payload.actionPlanUpdatedAt || nowIso,
          offeredPrice: payload.offeredPrice !== undefined ? payload.offeredPrice : payload.clearancePrice,
          status: 'Active', cleared: false, lastUpdated: payload.lastUpdated || nowIso, updatedBy
        });
        SpreadsheetApp.flush();
        return buildResponse({ success: true, rowId: 0, itemKey: upsertKey, deltaOnly: true, serverNow: nowIso });
      }
      if (payload.itemCode || payload.itemDescription) {
        const newRow = [
          branch, String(payload.batchNumber || 'N/A'), String(payload.itemCode || 'N/A'),
          String(payload.itemDescription || ''), expStr, newQty, String(payload.sourceFile || 'Direct Update'),
          newStatus, payload.lastUpdated || nowIso, updatedBy, String(payload.actionPlan || ''),
          (payload.offeredPrice !== undefined && payload.offeredPrice !== null && payload.offeredPrice !== '') ? parseFloat(payload.offeredPrice) : '',
          payload.actionPlanUpdatedAt || (payload.actionPlan ? nowIso : ''), upsertKey
        ];
        const insertedRow = sh.getLastRow() + 1;
        sh.getRange(insertedRow, 1, 1, ACTIVE_HEADERS.length).setValues([newRow]);
        upsertDelta_(ss, {
          itemKey: upsertKey, branch, itemCode: newRow[2], batchNumber: newRow[1], expiryDate: expStr,
          actionPlan: newRow[10], actionPlanUpdatedAt: newRow[12], offeredPrice: newRow[11],
          quantity: newQty, status: newStatus, cleared: isClearedStatus_(newStatus, newQty),
          lastUpdated: newRow[8], updatedBy
        });
        SpreadsheetApp.flush();
        return buildResponse({ success: true, rowId: insertedRow, itemKey: upsertKey, serverNow: nowIso });
      }
      return buildResponse({ success: false, error: 'Item not found and insufficient data to create.' });
    }

    return buildResponse({ success: false, error: 'Unrecognized expiry action: ' + action });
  } catch (err) {
    return buildResponse({ success: false, error: err.message });
  } finally {
    try { lock.releaseLock(); } catch (_) {}
  }
}
