#!/usr/bin/env node
'use strict';

/**
 * PMG Pharmacy Branch Management Hub (KS01)
 * Milestone M1: Google Drive Sharded DB Provisioning & Zero-Downtime Read-Only Migration
 *
 * Strictly uses Node.js built-in modules + `gdrive` & `gsheets` CLIs on PATH.
 * HARD GUARDRAIL: Never mutates Legacy Spreadsheets (read-only backups):
 *   - Legacy 1 (Rymnet Conversion):       1HVpF66K59fbNOmyvouih5knTPMBwoCZ_lGLczD5QaB0
 *   - Legacy 2 (PMG Master Stock Expiry): 1ktb1YSj9HTWA-1nfqPu8keZ6yj_lBP4-S0Cq2dv-nes
 *
 * Usage:
 *   node scripts/provision_and_migrate_sharded_db.js
 *   node scripts/provision_and_migrate_sharded_db.js --provision-only
 *   node scripts/provision_and_migrate_sharded_db.js --barcode-csv /path/to/full_barcode_list.csv
 */

const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

// ============================================================================
// 1. CONSTANTS & HARD READ-ONLY LEGACY GUARDRAILS
// ============================================================================

const LEGACY_RYMNET_ID = '1HVpF66K59fbNOmyvouih5knTPMBwoCZ_lGLczD5QaB0';
const LEGACY_EXPIRY_ID = '1ktb1YSj9HTWA-1nfqPu8keZ6yj_lBP4-S0Cq2dv-nes';

const LEGACY_READONLY_IDS = new Set([
  LEGACY_RYMNET_ID,
  LEGACY_EXPIRY_ID,
]);

const DEFAULT_BARCODE_CSV_PATH = '/tmp/pmg_research/files/full_barcode_list.csv';
const DEFAULT_MANIFEST_PATH = '/tmp/pmg_m1_migration_manifest.json';

const NRIC_REGEX = /\b\d{6}-?\d{2}-?\d{4}\b/;
const NRIC_REGEX_GLOBAL = /\b\d{6}-?\d{2}-?\d{4}\b/g;

function assertNotLegacyId(id, context) {
  const normalized = String(id || '').trim();
  if (LEGACY_READONLY_IDS.has(normalized)) {
    throw new Error(
      `SAFETY ABORT: Attempted mutating operation (${context}) on read-only legacy spreadsheet ${normalized}`
    );
  }
}

// ============================================================================
// 2. AUTHORITATIVE SCHEMA DEFINITIONS (PROJECT.md)
// ============================================================================

const SSJ_LINES_HEADERS = [
  'LineId', 'BatchId', 'InvoiceNo', 'InvoiceDate', 'Vendor', 'SourceFile',
  'LineNo', 'ItemCode', 'UOM', 'ItemDescription', 'InvoicedQty',
  'InvoiceBatchNumber', 'InvoiceExpiryDate', 'BatchNumber', 'ExpiryDate',
  'HasExpiry', 'Status', 'CountMode', 'PhysicalQty', 'BoxCountsJson',
  'CheckedBySummary', 'LastCheckedBy', 'LastCheckedByEmpId', 'LastCheckedAt',
  'ComplainReason', 'CustomRemark', 'AppliedExpiryQty', 'AppliedExpiryBatch',
  'AppliedExpiryDate', 'AppliedExpiryRowId', 'AppliedExpiryRevision',
  'HqResolvedAt', 'HqResolvedBy', 'HqResolutionNote', 'HqResolvedUpdatedAt',
  'BarcodePrintEnabled', 'BarcodePrintUom', 'BarcodePrintQty',
  'BarcodePrintToggledBy', 'BarcodePrintUpdatedAt', 'CreatedAt', 'UpdatedAt',
];

const SSJ_SHIPMENTS_HEADERS = [
  'BatchId', 'Title', 'Branch', 'Status', 'ShardPeriod', 'CreatedAt',
  'UpdatedAt', 'CreatedBy', 'ClosedAt', 'ClosedBy', 'CloseReason',
  'ReopenedAt', 'ReopenedBy', 'HqReportExportedAt', 'HqReportExportedBy',
  'InvoicesJson', 'DeletedInvoicesJson',
];

const RETURNS_HEADERS = [
  'ReturnId', 'Branch', 'DoNumber', 'Date', 'RecordType', 'Supplier',
  'DestCompany', 'DestAttn', 'DestPhone', 'TotalCartons', 'Status',
  'VerifiedBy', 'PickupBy', 'PickupDate', 'CnNumber', 'CnAmount', 'CnDate',
  'XilnexKeyed', 'XilnexKeyedDate', 'XilnexKeyedBy', 'TransferReceivedBy',
  'TransferReceivedAt', 'SignedProofBlobId', 'Remarks', 'ItemsJson',
  'PayloadJson', 'CreatedAt', 'UpdatedAt',
];

const STOCK_COUNT_ACTIVE_CYCLE_HEADERS = [
  'CycleId', 'LineKey', 'ItemCode', 'ItemName', 'UOM', 'SystemQty',
  'OhQty', 'Variance', 'Remarks', 'CountStatus', 'CountedBy',
  'CountedByEmpId', 'CountedAt', 'RecountRequired', 'ManagerReviewedBy',
  'ManagerReviewedAt', 'UpdatedAt',
];

const EXPIRY_ACTIVE_HEADERS = [
  'Branch', 'Batch number', 'Item code', 'Item description', 'Expiry date',
  'Quantity', 'Source File', 'Status', 'LastUpdated', 'UpdatedBy',
  'Action Plan', 'Offered Price', 'ActionPlanUpdatedAt', 'ItemKey',
];

const EXPIRY_ARCHIVED_HEADERS = [
  ...EXPIRY_ACTIVE_HEADERS,
  'ArchivedAt', 'ArchivedBy',
];

const FOLDER_SPECS = [
  { key: 'ROOT', name: 'PMG_KS01_Database', parentKey: null },
  { key: 'SYSTEM', name: '00_System', parentKey: 'ROOT' },
  { key: 'EXPIRY', name: '01_Stock_Expiry', parentKey: 'ROOT' },
  { key: 'EXPIRY_ARCHIVE', name: 'Archive', parentKey: 'EXPIRY' },
  { key: 'SSJ', name: '02_SSJ_Receiving', parentKey: 'ROOT' },
  { key: 'SSJ_SHARDS', name: 'Shards', parentKey: 'SSJ' },
  { key: 'SSJ_ARCHIVE', name: 'Archive', parentKey: 'SSJ' },
  { key: 'RETURNS', name: '03_Returns_CN', parentKey: 'ROOT' },
  { key: 'RETURNS_ARCHIVE', name: 'Archive', parentKey: 'RETURNS' },
  { key: 'STOCK_COUNT', name: '04_Monthly_Stock_Count', parentKey: 'ROOT' },
  { key: 'STOCK_COUNT_ARCHIVE', name: 'Archive', parentKey: 'STOCK_COUNT' },
  { key: 'OPS_HR', name: '05_Operations_HR_Booking', parentKey: 'ROOT' },
  { key: 'PERF_PROMO', name: '06_Performance_Inventory_Promo', parentKey: 'ROOT' },
  { key: 'DRIVE_BLOBS', name: 'Drive_Blobs', parentKey: 'PERF_PROMO' },
];

const SPREADSHEET_SPECS = [
  {
    key: 'REGISTRY',
    domainKey: null,
    folderKey: 'SYSTEM',
    title: 'PMG_DB_Registry',
    period: 'ALL',
    tabs: [
      {
        title: 'Registry',
        minRows: 1000,
        headers: [
          'DomainKey', 'ResourceType', 'SpreadsheetOrFolderId', 'Title',
          'Period', 'Status', 'UpdatedAt', 'Notes',
        ],
      },
      {
        title: 'Watermarks',
        minRows: 1000,
        headers: [
          'DomainKey', 'ArchiveWatermarkIso', 'SchemaVersion',
          'LastArchivedAt', 'LastArchivedCount', 'UpdatedBy',
        ],
      },
      {
        title: 'Tombstones',
        minRows: 1000,
        headers: [
          'DomainKey', 'RecordKey', 'Action', 'DeletedAt', 'DeletedBy', 'Reason',
        ],
      },
    ],
  },
  {
    key: 'EXPIRY_ACTIVE',
    domainKey: 'EXPIRY_ACTIVE',
    folderKey: 'EXPIRY',
    title: 'PMG_DB_Stock_Expiry_Active',
    period: 'ACTIVE',
    tabs: [
      { title: 'Active_Expiry', minRows: 8500, headers: EXPIRY_ACTIVE_HEADERS },
      {
        title: 'Edits_Meta',
        minRows: 1000,
        headers: ['Key', 'ValueJson', 'UpdatedAt', 'UpdatedBy'],
      },
      {
        title: 'Edits_Delta',
        minRows: 1000,
        headers: [
          'ItemKey', 'Branch', 'ItemCode', 'BatchNumber', 'ExpiryDate',
          'ActionPlan', 'ActionPlanUpdatedAt', 'OfferedPrice', 'Quantity',
          'Status', 'Cleared', 'LastUpdated', 'UpdatedBy',
        ],
      },
    ],
  },
  {
    key: 'EXPIRY_ARCHIVE_2026',
    domainKey: 'EXPIRY_ARCHIVE_2026',
    folderKey: 'EXPIRY_ARCHIVE',
    title: 'PMG_DB_Stock_Expiry_Archive_2026',
    period: '2026',
    tabs: [
      { title: 'Archived_Expiry', minRows: 2500, headers: EXPIRY_ARCHIVED_HEADERS },
    ],
  },
  {
    key: 'SSJ_ACTIVE',
    domainKey: 'SSJ_ACTIVE',
    folderKey: 'SSJ',
    title: 'PMG_DB_SSJ_Receiving_Active',
    period: 'ACTIVE',
    tabs: [
      { title: 'Active_Shipments', minRows: 1000, headers: SSJ_SHIPMENTS_HEADERS },
      { title: 'Active_Lines', minRows: 1000, headers: SSJ_LINES_HEADERS },
      {
        title: 'Open_HQ_Issues',
        minRows: 1000,
        headers: [
          'LineId', 'BatchId', 'InvoiceNo', 'InvoiceDate', 'ItemCode',
          'ItemDescription', 'InvoicedQty', 'PhysicalQty', 'ComplainReason',
          'CustomRemark', 'Status', 'HqResolvedAt', 'HqResolvedBy',
          'HqResolutionNote', 'UpdatedAt',
        ],
      },
      {
        title: 'Barcode_Print_Queue',
        minRows: 1000,
        headers: [
          'QueueId', 'BatchId', 'InvoiceNo', 'LineId', 'ItemCodeWithUom',
          'BaseItemCode', 'Uom', 'PrintQty', 'ItemDescription', 'ToggledBy',
          'ToggledAt', 'ExportedAt', 'Status',
        ],
      },
    ],
  },
  {
    key: 'SSJ_SHARD_2026_12',
    domainKey: 'SSJ_SHARD_2026_12',
    folderKey: 'SSJ_SHARDS',
    title: 'PMG_DB_SSJ_Invoices_2026_12',
    period: '2026_12',
    tabs: [
      { title: 'Invoice_Lines', minRows: 1200, headers: SSJ_LINES_HEADERS },
    ],
  },
  {
    key: 'SSJ_ARCHIVE_2026',
    domainKey: 'SSJ_ARCHIVE_2026',
    folderKey: 'SSJ_ARCHIVE',
    title: 'PMG_DB_SSJ_Receiving_Archive_2026',
    period: '2026',
    tabs: [
      { title: 'Archived_Shipments', minRows: 1000, headers: SSJ_SHIPMENTS_HEADERS },
      { title: 'Archived_Lines', minRows: 1000, headers: SSJ_LINES_HEADERS },
    ],
  },
  {
    key: 'RETURNS_ACTIVE',
    domainKey: 'RETURNS_ACTIVE',
    folderKey: 'RETURNS',
    title: 'PMG_DB_Returns_CN_Active',
    period: 'ACTIVE',
    tabs: [
      { title: 'Active_Returns', minRows: 1000, headers: RETURNS_HEADERS },
      {
        title: 'Supplier_Contacts',
        minRows: 1000,
        headers: ['Branch', 'SupplierName', 'ContactJson', 'UpdatedAt'],
      },
    ],
  },
  {
    key: 'RETURNS_ARCHIVE_2026',
    domainKey: 'RETURNS_ARCHIVE_2026',
    folderKey: 'RETURNS_ARCHIVE',
    title: 'PMG_DB_Returns_CN_Archive_2026',
    period: '2026',
    tabs: [
      { title: 'Archived_Returns', minRows: 1000, headers: RETURNS_HEADERS },
    ],
  },
  {
    key: 'STOCK_COUNT_2026',
    domainKey: 'STOCK_COUNT_2026',
    folderKey: 'STOCK_COUNT',
    title: 'PMG_DB_Stock_Count_2026',
    period: '2026',
    tabs: [
      {
        title: 'Count_Cycles',
        minRows: 1000,
        headers: [
          'CycleId', 'Title', 'Month', 'Branch', 'Status', 'TotalSkus',
          'CountedSkus', 'DiscrepancySkus', 'CreatedAt', 'CreatedBy',
          'CompletedAt', 'CompletedBy', 'ExportedAt', 'UpdatedAt',
        ],
      },
      { title: 'Active_Cycle', minRows: 1000, headers: STOCK_COUNT_ACTIVE_CYCLE_HEADERS },
      {
        title: 'Count_Sessions',
        minRows: 1000,
        headers: [
          'SessionId', 'CycleId', 'StaffName', 'EmpId', 'StartedAt',
          'LastActiveAt', 'ItemsCounted', 'DeviceInfo',
        ],
      },
      {
        title: 'Variance_Log',
        minRows: 1000,
        headers: [
          'LogId', 'CycleId', 'LineKey', 'ItemCode', 'OldOhQty', 'NewOhQty',
          'SystemQty', 'Variance', 'ActionType', 'Actor', 'Timestamp', 'Notes',
        ],
      },
    ],
  },
  {
    key: 'STOCK_COUNT_ARCHIVE_2026',
    domainKey: 'STOCK_COUNT_ARCHIVE_2026',
    folderKey: 'STOCK_COUNT_ARCHIVE',
    title: 'PMG_DB_Stock_Count_Archive_2026',
    period: '2026',
    tabs: [
      {
        title: 'Archived_Cycle_Lines',
        minRows: 1000,
        headers: [...STOCK_COUNT_ACTIVE_CYCLE_HEADERS, 'ArchivedAt', 'ArchivedBy'],
      },
    ],
  },
  {
    key: 'OPS_HR_ACTIVE',
    domainKey: 'OPS_HR_ACTIVE',
    folderKey: 'OPS_HR',
    title: 'PMG_DB_Ops_Schedule_HR_Active',
    period: 'ACTIVE',
    tabs: [
      {
        title: 'PharmacistSchedule',
        minRows: 1000,
        headers: ['BranchCode', 'BranchName', 'ScheduleJSON', 'LastUpdated', 'UpdatedBy'],
      },
      {
        title: 'Staff_Preferences',
        minRows: 1000,
        headers: ['Branch', 'DataJson', 'LastUpdated', 'UpdatedBy'],
      },
      {
        title: 'Users',
        minRows: 1000,
        headers: ['Username', 'Password', 'AssignedBranch'],
      },
      {
        title: 'Branches',
        minRows: 1000,
        headers: ['BranchName', 'Col2_StartTime'],
      },
      {
        title: 'Staff',
        minRows: 1000,
        headers: ['BranchName', 'Nickname', 'EmpNo', 'EmpName'],
      },
      {
        title: 'Patient_Appointments',
        minRows: 1000,
        // STRICT PDPA: NO PatientIc column!
        headers: [
          'AppointmentId', 'PatientId', 'PatientName', 'PatientPhone',
          'Branch', 'Date', 'Time', 'Purpose', 'Service', 'Pharmacist',
          'Status', 'StatusUpdatedAt', 'Notes', 'BookingType', 'CreatedAt',
          'LastUpdated', 'UpdatedBy',
        ],
      },
      {
        title: 'Equipment_Rentals',
        minRows: 1000,
        headers: [
          'RentalId', 'Branch', 'CustomerName', 'CustomerPhone',
          'ItemDescription', 'StartDate', 'DueDate', 'AmountDue', 'Deposit',
          'Status', 'Notes', 'CreatedAt', 'UpdatedAt',
        ],
      },
      {
        title: 'Pricing_Matrix',
        minRows: 1000,
        headers: [
          'Item Code', 'Item Name', 'Brand', 'Category', 'Supplier',
          'Custom Cost', 'Member Price', 'Non-Member Price', 'Gross Margin (%)',
          'Supermarket Price', 'Chain Pharmacy Price', 'Strategy Tag',
          'Competitor Name', 'Notes', 'LastUpdated', 'UpdatedBy',
        ],
      },
      {
        title: 'Job_Applicants',
        minRows: 1000,
        headers: [
          'ApplicationId', 'AppliedAt', 'Name', 'Position', 'Branch', 'IC',
          'Phone', 'Email', 'DOB', 'Age', 'Gender', 'Race', 'Status',
          'AIScore', 'AIVerdict', 'SPM', 'Education', 'WorkHistory',
          'Languages', 'Smoking', 'Resume_URL', 'PayloadJSON', 'LastUpdated',
        ],
      },
      {
        title: 'Applicant_Docs_Index',
        minRows: 1000,
        headers: [
          'DocId', 'ApplicationId', 'Field', 'FileName', 'MimeType', 'Size',
          'DriveFileId', 'StorageType', 'CreatedAt',
        ],
      },
      {
        title: 'Short_Links',
        minRows: 1000,
        headers: ['OriginalUrl', 'ShortUrl', 'Provider', 'CreatedAt'],
      },
    ],
  },
  {
    key: 'PERF_PROMO_ACTIVE',
    domainKey: 'PERF_PROMO_ACTIVE',
    folderKey: 'PERF_PROMO',
    title: 'PMG_DB_Performance_Promo_Active',
    period: 'ACTIVE',
    tabs: [
      {
        title: 'Vault_Index',
        minRows: 1000,
        headers: [
          'VaultKey', 'Module', 'BlobFileId', 'Version', 'UpdatedAt',
          'UpdatedBy', 'MetaJson',
        ],
      },
    ],
  },
];

// ============================================================================
// 3. CLI WRAPPERS, RETRY, TEMP FILES & GRID HELPERS
// ============================================================================

const TRANSIENT_ERROR_RE = /429|500|502|503|504|rateLimitExceeded|userRateLimitExceeded|quotaExceeded|backendError|internalError|ECONNRESET|ETIMEDOUT|socket hang up|temporarily unavailable/i;

function sleepMs(ms) {
  if (ms <= 0) return;
  const buf = new SharedArrayBuffer(4);
  Atomics.wait(new Int32Array(buf), 0, 0, ms);
}

function log(msg) {
  const ts = new Date().toISOString();
  console.log(`[M1 ${ts}] ${msg}`);
}

function colToLetter(colNum1Based) {
  let n = colNum1Based;
  let s = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    s = String.fromCharCode(65 + rem) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function quoteSheet(tabName) {
  const name = String(tabName || '');
  if (/^[A-Za-z0-9_]+$/.test(name)) return name;
  return `'${name.replace(/'/g, "''")}'`;
}

function runCliWithRetry(bin, args, opts = {}) {
  const maxAttempts = opts.maxAttempts || 5;
  let lastErr = null;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      const stdout = execFileSync(bin, args, {
        encoding: 'utf8',
        maxBuffer: 64 * 1024 * 1024,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      return stdout;
    } catch (err) {
      lastErr = err;
      const errText = `${err.message || ''}\n${err.stderr || ''}\n${err.stdout || ''}`;
      if (attempt < maxAttempts - 1 && TRANSIENT_ERROR_RE.test(errText)) {
        const delay = Math.min(30000, 1500 * Math.pow(2, attempt)) + Math.floor(Math.random() * 500);
        log(`Transient error on ${bin} ${args.slice(0, 3).join(' ')} (attempt ${attempt + 1}/${maxAttempts}); retrying in ${delay}ms...`);
        sleepMs(delay);
        continue;
      }
      throw new Error(
        `CLI failed: ${bin} ${args.join(' ')}\nExit: ${err.status}\nStderr: ${String(err.stderr || '').trim()}\nStdout: ${String(err.stdout || '').slice(0, 500)}`
      );
    }
  }
  throw lastErr;
}

function runCliJson(bin, args, opts = {}) {
  const raw = runCliWithRetry(bin, args, opts).trim();
  if (!raw || raw === 'null') return null;
  try {
    return JSON.parse(raw);
  } catch (err) {
    if (opts.allowPlainText) {
      const idMatch = raw.match(/\(ID:\s*([A-Za-z0-9_-]{10,})\)/i)
        || raw.match(/\bID:\s*([A-Za-z0-9_-]{10,})/i)
        || raw.match(/spreadsheetId["']?\s*[:=]\s*["']?([A-Za-z0-9_-]{10,})/i)
        || raw.match(/id["']?\s*[:=]\s*["']?([A-Za-z0-9_-]{10,})/i);
      return { ok: true, id: idMatch ? idMatch[1] : null, raw };
    }
    throw new Error(`Failed to parse JSON from ${bin} ${args.slice(0, 4).join(' ')}: ${err.message}\nRaw: ${raw.slice(0, 400)}`);
  }
}

function gdriveReadonly(subArgs) {
  return runCliJson('gdrive', ['readonly', ...subArgs, '--json']);
}

function gdriveMutate(subArgs, targetIdForGuard, context) {
  if (targetIdForGuard) {
    assertNotLegacyId(targetIdForGuard, `gdrive mutate:${context}`);
  }
  for (const a of subArgs) {
    if (LEGACY_READONLY_IDS.has(String(a || '').trim())) {
      assertNotLegacyId(a, `gdrive mutate arg:${context}`);
    }
  }
  return runCliJson('gdrive', ['mutate', ...subArgs, '--json'], { allowPlainText: true });
}

function gsheetsReadonly(subArgs) {
  return runCliJson('gsheets', ['readonly', ...subArgs, '--json']);
}

function gsheetsMutate(ssId, subArgs, context) {
  if (ssId) assertNotLegacyId(ssId, `gsheets mutate:${context}`);
  for (const a of subArgs) {
    if (LEGACY_READONLY_IDS.has(String(a || '').trim())) {
      assertNotLegacyId(a, `gsheets mutate arg:${context}`);
    }
  }
  return runCliJson('gsheets', ['mutate', ...subArgs, '--json'], { allowPlainText: true });
}

function withTempJsonFile(obj, fn) {
  const tmpPath = path.join(
    os.tmpdir(),
    `pmg_m1_${process.pid}_${crypto.randomBytes(6).toString('hex')}.json`
  );
  fs.writeFileSync(tmpPath, JSON.stringify(obj), 'utf8');
  try {
    return fn(tmpPath);
  } finally {
    fs.rmSync(tmpPath, { force: true });
  }
}

function withNamedTempFile(fileName, contentBufferOrString, fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pmg_m1_upload_'));
  const filePath = path.join(dir, fileName);
  fs.writeFileSync(filePath, contentBufferOrString);
  try {
    return fn(filePath);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function extractDriveId(res) {
  return res?.id || res?.fileId || res?.file?.id || res?.spreadsheetId || null;
}

function readRange(ssId, range) {
  const parsed = gsheetsReadonly(['read', ssId, range]);
  return Array.isArray(parsed) ? parsed : [];
}

function getSpreadsheetInfo(ssId) {
  return gsheetsReadonly(['info', ssId]);
}

function getTabGridRowCount(ssInfo, tabName) {
  const sh = (ssInfo?.sheets || []).find((s) => s?.properties?.title === tabName);
  return sh?.properties?.gridProperties?.rowCount || 0;
}

function readTabRowsChunked(ssId, tabName, lastCol, chunkSize = 2000, startRow = 1, ssInfo = null) {
  const info = ssInfo || getSpreadsheetInfo(ssId);
  const maxGridRow = getTabGridRowCount(info, tabName);
  if (!maxGridRow || startRow > maxGridRow) return [];
  const allRows = [];
  for (let r = startRow; r <= maxGridRow; r += chunkSize) {
    const end = Math.min(maxGridRow, r + chunkSize - 1);
    const range = `${quoteSheet(tabName)}!A${r}:${lastCol}${end}`;
    const chunk = readRange(ssId, range);
    if (!chunk.length) break;
    for (const row of chunk) allRows.push(row);
    if (chunk.length < end - r + 1) break;
  }
  return allRows;
}

function runGsheetsRawBatch(ssId, requests, context) {
  assertNotLegacyId(ssId, `raw-batch:${context}`);
  if (!requests || requests.length === 0) return null;
  return withTempJsonFile({ requests }, (tmpPath) =>
    gsheetsMutate(ssId, ['raw-batch', ssId, '-f', tmpPath], context)
  );
}

function runGsheetsBatch(ssId, ops, valueInput = 'RAW', context = 'batch') {
  assertNotLegacyId(ssId, `batch:${context}`);
  if (!ops || ops.length === 0) return null;
  return withTempJsonFile(ops, (tmpPath) =>
    gsheetsMutate(ssId, ['batch', ssId, '-f', tmpPath, '--value-input', valueInput], context)
  );
}

function normalizeRowLength(row, colCount, tabName) {
  const out = new Array(colCount);
  for (let i = 0; i < colCount; i++) {
    let v = i < row.length ? row[i] : '';
    if (v === null || v === undefined) v = '';
    if (typeof v === 'boolean') v = v ? 'TRUE' : 'FALSE';
    if (typeof v === 'string' && v.length > 49900) {
      throw new Error(
        `Cell overflow (>49900 chars) in tab ${tabName} col ${i + 1}: length=${v.length}`
      );
    }
    out[i] = v;
  }
  return out;
}

function ensureTabGridCapacity(ssId, tabName, neededRows, neededCols) {
  assertNotLegacyId(ssId, `ensureTabGridCapacity:${tabName}`);
  const info = getSpreadsheetInfo(ssId);
  const sh = (info?.sheets || []).find((s) => s?.properties?.title === tabName);
  if (!sh) throw new Error(`Tab "${tabName}" not found in spreadsheet ${ssId}`);
  const gp = sh.properties.gridProperties || {};
  const curRows = gp.rowCount || 0;
  const curCols = gp.columnCount || 0;
  const curFrozen = gp.frozenRowCount || 0;
  if (curRows >= neededRows && curCols >= neededCols && curFrozen === 1) return;
  runGsheetsRawBatch(
    ssId,
    [
      {
        updateSheetProperties: {
          properties: {
            sheetId: sh.properties.sheetId,
            gridProperties: {
              rowCount: Math.max(curRows, neededRows),
              columnCount: Math.max(curCols, neededCols),
              frozenRowCount: 1,
            },
          },
          fields: 'gridProperties.rowCount,gridProperties.columnCount,gridProperties.frozenRowCount',
        },
      },
    ],
    `resize:${tabName}`
  );
}

function replaceTabData(ssId, tabName, headers, dataRows, opts = {}) {
  assertNotLegacyId(ssId, `replaceTabData:${tabName}`);
  const colCount = headers.length;
  const lastCol = colToLetter(colCount);
  const totalRows = 1 + dataRows.length;
  const chunkSize = opts.chunkSize || (colCount >= 28 ? 250 : 500);

  ensureTabGridCapacity(ssId, tabName, Math.max(totalRows + 50, 1000), Math.max(colCount, 26));

  gsheetsMutate(ssId, ['clear', ssId, `${quoteSheet(tabName)}!A1:${lastCol}`], `clear:${tabName}`);

  const allRows = [headers, ...dataRows.map((r) => normalizeRowLength(r, colCount, tabName))];

  for (let start = 0; start < allRows.length; start += chunkSize) {
    const slice = allRows.slice(start, start + chunkSize);
    const startRow1 = start + 1;
    const endRow1 = start + slice.length;
    const ops = [
      {
        op: 'write',
        range: `${quoteSheet(tabName)}!A${startRow1}:${lastCol}${endRow1}`,
        data: slice,
      },
    ];
    runGsheetsBatch(ssId, ops, 'RAW', `write:${tabName}:${startRow1}-${endRow1}`);
    if (start + chunkSize < allRows.length) sleepMs(200);
  }
}

function ensureTabHeaderRowOnly(ssId, tabName, headers) {
  assertNotLegacyId(ssId, `ensureTabHeaderRowOnly:${tabName}`);
  const lastCol = colToLetter(headers.length);
  ensureTabGridCapacity(ssId, tabName, 1000, Math.max(headers.length, 26));
  const existingHeader = readRange(ssId, `${quoteSheet(tabName)}!A1:${lastCol}1`);
  const row0 = existingHeader[0] || [];
  const matches =
    row0.length === headers.length &&
    headers.every((h, idx) => String(row0[idx] || '') === String(h));
  if (matches) return false;
  runGsheetsBatch(
    ssId,
    [
      {
        op: 'write',
        range: `${quoteSheet(tabName)}!A1:${lastCol}1`,
        data: [headers],
      },
    ],
    'RAW',
    `headerOnly:${tabName}`
  );
  return true;
}

// ============================================================================
// 4. IDEMPOTENT DRIVE PROVISIONING ENGINE (14 FOLDERS, 12 SHEETS, TABS)
// ============================================================================

const folderChildrenCache = new Map();

function listFolderChildrenCached(folderId) {
  if (folderChildrenCache.has(folderId)) return folderChildrenCache.get(folderId);
  const list = gdriveReadonly(['ls', folderId]) || [];
  const normalized = Array.isArray(list) ? list : [];
  folderChildrenCache.set(folderId, normalized);
  return normalized;
}

function ensureRootFolder(name) {
  const matches =
    gdriveReadonly([
      'search',
      '--name-exact',
      name,
      '--type',
      'folder',
      '--omit-permissions',
    ]) || [];
  const active = (Array.isArray(matches) ? matches : []).filter((m) => !m.trashed);
  if (active.length >= 1) {
    if (active.length > 1) {
      log(`WARN: Found ${active.length} folders named "${name}"; reusing first ID ${active[0].id}`);
    }
    return { id: active[0].id, created: false };
  }
  const res = gdriveMutate(['mkdir', name], null, `mkdir:${name}`);
  const id = extractDriveId(res);
  if (!id) throw new Error(`Failed to create root folder "${name}"`);
  return { id, created: true };
}

function ensureFolder(parentId, name) {
  const children = listFolderChildrenCached(parentId);
  const found = children.find(
    (c) =>
      c &&
      !c.trashed &&
      c.name === name &&
      c.mimeType === 'application/vnd.google-apps.folder'
  );
  if (found) return { id: found.id, created: false };
  const res = gdriveMutate(['mkdir', name, '--parent', parentId], null, `mkdir:${name}`);
  const id = extractDriveId(res);
  if (!id) throw new Error(`Failed to create folder "${name}" under ${parentId}`);
  children.push({
    id,
    name,
    mimeType: 'application/vnd.google-apps.folder',
  });
  return { id, created: true };
}

function ensureSpreadsheet(parentId, title) {
  const children = listFolderChildrenCached(parentId);
  const found = children.find(
    (c) =>
      c &&
      !c.trashed &&
      c.name === title &&
      c.mimeType === 'application/vnd.google-apps.spreadsheet'
  );
  if (found) return { id: found.id, created: false };
  const createdRes = gsheetsMutate(null, ['create', '--title', title], `create:${title}`);
  const ssId = extractDriveId(createdRes);
  if (!ssId) throw new Error(`Failed to create spreadsheet "${title}"`);
  gdriveMutate(['mv', ssId, parentId], ssId, `mv:${title}`);
  children.push({
    id: ssId,
    name: title,
    mimeType: 'application/vnd.google-apps.spreadsheet',
  });
  return { id: ssId, created: true };
}

function upsertDriveFile(parentId, fileName, contentBufferOrString, mimeType) {
  const children = listFolderChildrenCached(parentId);
  const existing = children.find(
    (c) =>
      c &&
      !c.trashed &&
      c.name === fileName &&
      c.mimeType !== 'application/vnd.google-apps.folder'
  );
  return withNamedTempFile(fileName, contentBufferOrString, (localPath) => {
    if (existing) {
      assertNotLegacyId(existing.id, `upsertDriveFile:update:${fileName}`);
      gdriveMutate(
        ['update', existing.id, localPath, '--mime-type', mimeType],
        existing.id,
        `update:${fileName}`
      );
      existing.mimeType = mimeType;
      return { id: existing.id, created: false };
    }
    const res = gdriveMutate(
      ['upload', localPath, '--parent', parentId, '--mime-type', mimeType],
      null,
      `upload:${fileName}`
    );
    const id = extractDriveId(res);
    if (!id) throw new Error(`Failed to upload "${fileName}" to ${parentId}`);
    children.push({ id, name: fileName, mimeType });
    return { id, created: true };
  });
}

function provisionSpreadsheetTabs(ssId, tabSpecs, writeHeaderIfMissing = true) {
  assertNotLegacyId(ssId, 'provisionSpreadsheetTabs');
  const info = getSpreadsheetInfo(ssId);
  const sheets = info?.sheets || [];
  const byTitle = new Map(sheets.map((s) => [s.properties.title, s.properties]));
  const requests = [];

  const defaultSheet = sheets.find(
    (s) => s.properties.title === 'Sheet1' || s.properties.title === 'Sheet 1'
  );
  let renamedDefault = false;

  for (let idx = 0; idx < tabSpecs.length; idx++) {
    const spec = tabSpecs[idx];
    const reqRows = Math.max(1000, spec.minRows || 1000);
    const reqCols = Math.max(26, spec.headers.length);
    const existing = byTitle.get(spec.title);

    if (!existing) {
      if (idx === 0 && defaultSheet && !renamedDefault) {
        renamedDefault = true;
        requests.push({
          updateSheetProperties: {
            properties: {
              sheetId: defaultSheet.properties.sheetId,
              title: spec.title,
              gridProperties: {
                rowCount: Math.max(defaultSheet.properties.gridProperties?.rowCount || 1000, reqRows),
                columnCount: Math.max(defaultSheet.properties.gridProperties?.columnCount || 26, reqCols),
                frozenRowCount: 1,
              },
            },
            fields: 'title,gridProperties.rowCount,gridProperties.columnCount,gridProperties.frozenRowCount',
          },
        });
      } else {
        requests.push({
          addSheet: {
            properties: {
              title: spec.title,
              gridProperties: {
                rowCount: reqRows,
                columnCount: reqCols,
                frozenRowCount: 1,
              },
            },
          },
        });
      }
    } else {
      const gp = existing.gridProperties || {};
      if (
        (gp.rowCount || 0) < reqRows ||
        (gp.columnCount || 0) < reqCols ||
        (gp.frozenRowCount || 0) !== 1
      ) {
        requests.push({
          updateSheetProperties: {
            properties: {
              sheetId: existing.sheetId,
              gridProperties: {
                rowCount: Math.max(gp.rowCount || 0, reqRows),
                columnCount: Math.max(gp.columnCount || 0, reqCols),
                frozenRowCount: 1,
              },
            },
            fields: 'gridProperties.rowCount,gridProperties.columnCount,gridProperties.frozenRowCount',
          },
        });
      }
    }
  }

  if (requests.length > 0) {
    runGsheetsRawBatch(ssId, requests, `tabs:${ssId}`);
  }

  // Format Row 1 headers (bold + light blue-gray fill) atomically in 1 raw-batch
  const listSheets = gsheetsReadonly(['list-sheets', ssId]) || [];
  const sheetIdByTitle = new Map(listSheets.map((s) => [s.title, s.id]));
  const formatRequests = [];
  for (const spec of tabSpecs) {
    const sheetId = sheetIdByTitle.get(spec.title);
    if (sheetId === undefined) continue;
    formatRequests.push({
      repeatCell: {
        range: {
          sheetId,
          startRowIndex: 0,
          endRowIndex: 1,
          startColumnIndex: 0,
          endColumnIndex: spec.headers.length,
        },
        cell: {
          userEnteredFormat: {
            backgroundColor: { red: 0.91, green: 0.94, blue: 0.97 },
            textFormat: { bold: true },
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat.bold)',
      },
    });
  }
  if (formatRequests.length > 0) {
    runGsheetsRawBatch(ssId, formatRequests, `formatHeaders:${ssId}`);
  }

  if (writeHeaderIfMissing) {
    for (const spec of tabSpecs) {
      ensureTabHeaderRowOnly(ssId, spec.title, spec.headers);
    }
  }
}

function provisionAllFoldersAndSpreadsheets(writeHeaderIfMissing = true) {
  log('Provisioning 14 Google Drive folders under PMG_KS01_Database/...');
  const folders = {};
  let foldersCreated = 0;
  let foldersReused = 0;

  for (const spec of FOLDER_SPECS) {
    const res =
      spec.parentKey === null
        ? ensureRootFolder(spec.name)
        : ensureFolder(folders[spec.parentKey], spec.name);
    folders[spec.key] = res.id;
    if (res.created) foldersCreated++;
    else foldersReused++;
  }
  log(`Folders ready: ${Object.keys(folders).length} total (${foldersCreated} created, ${foldersReused} reused).`);

  log('Provisioning 12 Google Spreadsheets & tabs...');
  const spreadsheets = {};
  let sheetsCreated = 0;
  let sheetsReused = 0;

  for (const spec of SPREADSHEET_SPECS) {
    const parentId = folders[spec.folderKey];
    const res = ensureSpreadsheet(parentId, spec.title);
    spreadsheets[spec.key] = res.id;
    if (res.created) sheetsCreated++;
    else sheetsReused++;
    provisionSpreadsheetTabs(res.id, spec.tabs, writeHeaderIfMissing);
    sleepMs(150);
  }
  log(`Spreadsheets ready: ${Object.keys(spreadsheets).length} total (${sheetsCreated} created, ${sheetsReused} reused).`);

  return {
    folders,
    spreadsheets,
    stats: { foldersCreated, foldersReused, sheetsCreated, sheetsReused },
  };
}

// ============================================================================
// 5. BARCODE CATALOG PARSER & COMPACT JSON BUILDER (F2)
// ============================================================================

function parseCsvRfc4180(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  let i = 0;
  const len = text.length;

  while (i < len) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < len && text[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        i++;
        continue;
      }
      field += ch;
      i++;
      continue;
    }

    if (ch === '"' && field.length === 0) {
      inQuotes = true;
      i++;
      continue;
    }
    if (ch === ',') {
      row.push(field);
      field = '';
      i++;
      continue;
    }
    if (ch === '\r') {
      if (i + 1 < len && text[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      i++;
      continue;
    }
    if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      i++;
      continue;
    }
    field += ch;
    i++;
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

function parseUomPackSize(uom) {
  const u = String(uom || '').trim().toUpperCase();
  if (!u) return { unitType: '', packSize: null };
  // Volume/weight/length units are whole containers, NOT countable tablet/strip packs
  if (/\d+(?:\.\d+)?\s*(?:ML|L|G|KG|MG|MCG|CM|MM|M)\b/.test(u)) {
    return { unitType: u, packSize: null };
  }
  // Standard suffix count: BOX100, STRIP10, BOT60, CTN24, "BOT 100", "BOX OF 2", "BOX12'S"
  let m = u.match(/^([A-Z]+?)(?:\s+OF)?\s*(\d+)(?:['`]?S)?$/);
  if (m) return { unitType: m[1], packSize: Number(m[2]) };
  // Leading count: "2 STRIP", "24 TSAC", "3 BOT"
  m = u.match(/^(\d+)\s*([A-Z]+)$/);
  if (m) return { unitType: m[2], packSize: Number(m[1]) };
  // Compound pack count: SET2BOT, BOX16BOT, BOX12APP, VALUE2P, VAL2P
  m = u.match(/^([A-Z]+?)(\d+)(?:P|BOT|APP|PK|PCS|TAB|CAP|SAC)$/);
  if (m) return { unitType: m[1], packSize: Number(m[2]) };
  return { unitType: u, packSize: null };
}

function buildBarcodeCatalogFromCsv(csvPath) {
  const raw = fs.readFileSync(csvPath, 'utf8').replace(/^\uFEFF/, '');
  const parsedRows = parseCsvRfc4180(raw);
  if (parsedRows.length < 3) {
    throw new Error(`Barcode CSV ${csvPath} has too few rows (${parsedRows.length})`);
  }

  let headerIdx = 0;
  let sourceWriteTime = '';
  const firstCell = String(parsedRows[0][0] || '').trim();
  if (firstCell.startsWith('@@##Write Time:')) {
    sourceWriteTime = firstCell.replace(/^@@##Write Time:/i, '').trim();
    headerIdx = 1;
  }

  const headers = parsedRows[headerIdx].map((h) => String(h || '').trim());
  const colIdx = {
    itemCode: headers.findIndex((h) => /^item code$/i.test(h)),
    barcode: headers.findIndex((h) => /^barcode lookup$/i.test(h)),
    name: headers.findIndex((h) => /^name$/i.test(h)),
    type: headers.findIndex((h) => /^type$/i.test(h)),
    description: headers.findIndex((h) => /^description$/i.test(h)),
    brand: headers.findIndex((h) => /^brand$/i.test(h)),
    category: headers.findIndex((h) => /^category$/i.test(h)),
  };
  if (colIdx.itemCode < 0 || colIdx.barcode < 0) {
    throw new Error(`Unexpected barcode CSV headers: ${JSON.stringify(headers)}`);
  }

  const byBarcodeMap = new Map(); // barcode -> Set<fullCode>
  const itemsMap = new Map(); // baseCode -> { name, brand, category, uoms: Map<uom, { packSize, barcodes: Set, rawFullCode? }> }
  const uniqueFullCodes = new Set();
  let totalRows = 0;

  for (let i = headerIdx + 1; i < parsedRows.length; i++) {
    const r = parsedRows[i];
    if (!r || r.every((c) => !String(c || '').trim())) continue;

    const fullCode = String(r[colIdx.itemCode] || '').trim();
    const rawBarcode = String(r[colIdx.barcode] || '').trim();
    const barcode = rawBarcode.replace(/^'+/, '').trim();
    if (!fullCode || !barcode) continue;

    totalRows++;
    uniqueFullCodes.add(fullCode);

    const name = colIdx.name >= 0 ? String(r[colIdx.name] || '').trim() : '';
    const brand = colIdx.brand >= 0 ? String(r[colIdx.brand] || '').trim() : '';
    const category = colIdx.category >= 0 ? String(r[colIdx.category] || '').trim() : '';

    const sepIdx = fullCode.indexOf(' - ');
    let baseCode = fullCode;
    let uom = '';
    let nonStandardFull = false;
    if (sepIdx !== -1) {
      baseCode = fullCode.slice(0, sepIdx).trim();
      uom = fullCode.slice(sepIdx + 3).trim();
    } else {
      nonStandardFull = true;
    }

    if (!byBarcodeMap.has(barcode)) byBarcodeMap.set(barcode, new Set());
    byBarcodeMap.get(barcode).add(fullCode);

    if (!itemsMap.has(baseCode)) {
      itemsMap.set(baseCode, {
        name,
        brand,
        category,
        uoms: new Map(),
      });
    }
    const itemEntry = itemsMap.get(baseCode);
    if (!itemEntry.name && name) itemEntry.name = name;
    if (!itemEntry.brand && brand) itemEntry.brand = brand;
    if (!itemEntry.category && category) itemEntry.category = category;

    if (!itemEntry.uoms.has(uom)) {
      const { packSize } = parseUomPackSize(uom);
      itemEntry.uoms.set(uom, {
        packSize,
        barcodes: new Set(),
        rawFullCode: nonStandardFull ? fullCode : undefined,
      });
    }
    itemEntry.uoms.get(uom).barcodes.add(barcode);
  }

  const byBarcode = {};
  for (const [bc, set] of byBarcodeMap.entries()) {
    const arr = Array.from(set);
    byBarcode[bc] = arr.length === 1 ? arr[0] : arr;
  }

  const items = {};
  for (const [baseCode, entry] of itemsMap.entries()) {
    const uomTuples = [];
    for (const [uom, u] of entry.uoms.entries()) {
      const tuple = [uom, u.packSize, Array.from(u.barcodes)];
      if (u.rawFullCode) tuple.push(u.rawFullCode);
      uomTuples.push(tuple);
    }
    items[baseCode] = [entry.name, entry.brand, entry.category, uomTuples];
  }

  return {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    sourceWriteTime,
    sourceFileName: 'FULL BARCODE LIST 17.12.2026.csv',
    totalRows,
    uniqueBarcodes: byBarcodeMap.size,
    uniqueBaseCodes: itemsMap.size,
    uniqueFullCodes: uniqueFullCodes.size,
    itemTupleFormat: ['name', 'brand', 'category', 'uoms:[uom,packSize,barcodes,rawFullCode?]'],
    byBarcode,
    items,
  };
}

// ============================================================================
// 6. LEGACY APPLICANT_DOCUMENTS INDEXER & CHUNK REASSEMBLER
// ============================================================================

function scanLegacyApplicantDocumentsIndex(legacyRymnetInfo) {
  log('Scanning Legacy Applicant_Documents metadata (Cols A:H, chunked 5,000 rows)...');
  const maxGridRow = getTabGridRowCount(legacyRymnetInfo, 'Applicant_Documents');
  const byDocId = new Map();

  for (let start = 2; start <= maxGridRow; start += 5000) {
    const end = Math.min(maxGridRow, start + 4999);
    const chunk = readRange(LEGACY_RYMNET_ID, `Applicant_Documents!A${start}:H${end}`);
    if (!chunk.length) break;
    for (let i = 0; i < chunk.length; i++) {
      const r = chunk[i];
      const docId = String(r[0] || '').trim();
      if (!docId) continue;
      const sheetRow = start + i;
      if (!byDocId.has(docId)) {
        byDocId.set(docId, {
          docId,
          appId: String(r[1] || '').trim(),
          field: String(r[2] || '').trim(),
          fileName: String(r[3] || '').trim(),
          mimeType: String(r[4] || '').trim(),
          size: Number(r[5]) || 0,
          totalChunks: Number(r[7]) || 1,
          rows: [],
        });
      }
      const entry = byDocId.get(docId);
      entry.rows.push(sheetRow);
      const tc = Number(r[7]) || 0;
      if (tc > entry.totalChunks) entry.totalChunks = tc;
    }
    if (chunk.length < end - start + 1) break;
  }
  log(`Scanned Applicant_Documents: ${byDocId.size} distinct DocIds indexed.`);
  return byDocId;
}

function fetchDocFromApplicantDocuments(docIndex, docId) {
  const meta = docIndex.get(docId);
  if (!meta || !meta.rows.length) {
    throw new Error(`DocId "${docId}" not found in Legacy Applicant_Documents`);
  }

  const sortedRows = [...meta.rows].sort((a, b) => a - b);
  // Group into spans of max 40 rows each to stay well within payload limits
  const spans = [];
  let curStart = sortedRows[0];
  let curEnd = sortedRows[0];
  for (let i = 1; i < sortedRows.length; i++) {
    const r = sortedRows[i];
    if (r - curStart < 40) {
      curEnd = r;
    } else {
      spans.push([curStart, curEnd]);
      curStart = r;
      curEnd = r;
    }
  }
  spans.push([curStart, curEnd]);

  // Deduplicate chunks by numeric ChunkIndex (critical for APP-MWKMNL70-EF7 2x duplicate chunks!)
  const chunkMap = new Map();
  let createdAt = '';
  let totalChunks = meta.totalChunks || 1;
  let mimeType = meta.mimeType;
  let fileName = meta.fileName;
  let size = meta.size;

  for (const [s, e] of spans) {
    const rows = readRange(LEGACY_RYMNET_ID, `Applicant_Documents!A${s}:J${e}`);
    for (const r of rows) {
      if (String(r[0] || '').trim() !== docId) continue;
      const chunkIdx = Number(r[6]);
      const tc = Number(r[7]) || totalChunks;
      if (tc > totalChunks) totalChunks = tc;
      if (!mimeType && r[4]) mimeType = String(r[4]).trim();
      if (!fileName && r[3]) fileName = String(r[3]).trim();
      if (!size && r[5]) size = Number(r[5]) || 0;
      if (!createdAt && r[9]) createdAt = String(r[9]).trim();
      const dataChunk = String(r[8] || '');
      if (!chunkMap.has(chunkIdx)) {
        chunkMap.set(chunkIdx, dataChunk);
      }
    }
  }

  const parts = [];
  for (let idx = 0; idx < totalChunks; idx++) {
    if (!chunkMap.has(idx)) {
      throw new Error(
        `Incomplete chunks for ${docId}: missing ChunkIndex ${idx} (have ${chunkMap.size}/${totalChunks})`
      );
    }
    parts.push(chunkMap.get(idx));
  }

  return {
    docId,
    appId: meta.appId,
    field: meta.field,
    fileName,
    mimeType,
    size,
    totalChunks,
    createdAt,
    rawJoined: parts.join(''),
  };
}

function decodeJsonPayload(rawJoined, context) {
  const trimmed = String(rawJoined || '').trim();
  if (!trimmed) throw new Error(`Empty JSON payload for ${context}`);
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    return JSON.parse(trimmed);
  }
  const dataUriMatch = trimmed.match(/^data:[^;]+;base64,([\s\S]+)$/);
  const b64 = dataUriMatch ? dataUriMatch[1] : trimmed;
  const decoded = Buffer.from(b64, 'base64').toString('utf8');
  return JSON.parse(decoded);
}

function decodeBinaryDataUri(rawJoined, fallbackMime, context) {
  const trimmed = String(rawJoined || '').trim();
  const m = trimmed.match(/^data:([^;]+);base64,([\s\S]+)$/);
  let mime = m ? m[1].trim() : fallbackMime || 'application/octet-stream';
  const b64 = m ? m[2] : trimmed;
  const buf = Buffer.from(b64, 'base64');
  if (buf.length === 0) throw new Error(`Decoded empty binary for ${context}`);

  // Magic-byte sniffing for PDF / JPEG / PNG (fixes APP-MWKMNL70-EF7_fileSPM_3 application/octet-stream!)
  const headAscii = buf.slice(0, 5).toString('ascii');
  if (headAscii === '%PDF-') {
    mime = 'application/pdf';
  } else if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    mime = 'image/jpeg';
  } else if (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47
  ) {
    mime = 'image/png';
  }
  return { buffer: buf, mimeType: mime };
}

function extForMime(mimeType, fallbackFileName = '') {
  const m = String(mimeType || '').toLowerCase();
  if (m === 'application/pdf') return '.pdf';
  if (m === 'image/jpeg' || m === 'image/jpg') return '.jpg';
  if (m === 'image/png') return '.png';
  if (m === 'application/json') return '.json';
  const ext = path.extname(String(fallbackFileName || ''));
  return ext || '.bin';
}

// ============================================================================
// 7. STOCK EXPIRY NORMALIZATION & RECONCILIATION (m1_exp_2)
// ============================================================================

function normalizeBranchCode(code) {
  if (!code) return 'Kota Sentosa';
  const str = String(code).trim();
  const clean = str.toUpperCase().replace(/[\s\-_()[\]]/g, '');
  if (
    clean.includes('SENTOSA') ||
    clean.includes('KS01') ||
    clean.includes('PQ0147') ||
    clean === 'KS'
  ) {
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
  const m = c.match(/^([A-Z0-9]+)\s*[-–/]\s*.+$/);
  return m && m[1] ? m[1].trim() : c;
}

function normalizeProductDesc(d) {
  if (!d) return '';
  return String(d).trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function normalizeBatchNumber(b) {
  if (!b) return '';
  const s = String(b).trim().toUpperCase();
  if (s === 'N/A' || s === 'NONE' || s === '-' || s === 'NO_BATCH' || s === 'NO BATCH') {
    return '';
  }
  return s.replace(/[^A-Z0-9]/g, '');
}

function stripLeadingZerosNumeric(s) {
  return /^\d+$/.test(s) ? s.replace(/^0+(?=\d)/, '') : s;
}

function canonicalExpiryDDMMYYYY(raw) {
  const s = String(raw || '').trim();
  if (!s || /^(n\/?a|-)$/i.test(s)) return 'N/A';
  let m = s.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})$/);
  if (m) {
    let d = parseInt(m[1], 10);
    let mo = parseInt(m[2], 10);
    let y = parseInt(m[3], 10);
    if (y < 100) y += 2000;
    if (mo > 12 && d <= 12) {
      const t = d;
      d = mo;
      mo = t;
    }
    return `${String(d).padStart(2, '0')}/${String(mo).padStart(2, '0')}/${y}`;
  }
  m = s.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})/);
  if (m) {
    return `${String(parseInt(m[3], 10)).padStart(2, '0')}/${String(parseInt(m[2], 10)).padStart(2, '0')}/${m[1]}`;
  }
  return s.toUpperCase();
}

function buildCanonicalItemKey(item) {
  const b = normalizeBranchCode(item.branch || 'Kota Sentosa').toUpperCase();
  const c = normalizeProductCode(item.itemCode);
  const bt = normalizeBatchNumber(item.batchNumber);
  const exp = canonicalExpiryDDMMYYYY(item.expiryDate);
  const d = normalizeProductDesc(item.itemDescription).slice(0, 30);
  const codePart = c || (d ? `DESC_${d}` : `ROW_${item.rowId}`);
  const batchPart = bt || 'NO_BATCH';
  return `${b}|${codePart}|${batchPart}|${exp}`;
}

function isCustomActionPlan(ap) {
  const s = String(ap || '').trim();
  return s.length > 0 && s.toLowerCase() !== 'closely monitor';
}

function mergeExpiryCandidates(candidates) {
  if (!candidates.length) return null;
  const sorted = [...candidates].sort(
    (a, b) => (Date.parse(a.lastUpdated || '') || 0) - (Date.parse(b.lastUpdated || '') || 0)
  );
  const merged = {};
  let bestActionPlan = '';
  let bestActionPlanTs = -1;
  let bestActionPlanIso = '';

  for (const cand of sorted) {
    Object.assign(merged, cand);
    if (cand.actionPlan !== undefined && String(cand.actionPlan).trim() !== '') {
      const apIso = cand.actionPlanUpdatedAt || cand.lastUpdated || '';
      const apTs = Date.parse(apIso) || 0;
      const incomingPlan = String(cand.actionPlan).trim();
      if (
        apTs > bestActionPlanTs ||
        (apTs === bestActionPlanTs && isCustomActionPlan(incomingPlan) && !isCustomActionPlan(bestActionPlan))
      ) {
        bestActionPlan = incomingPlan;
        bestActionPlanTs = apTs;
        bestActionPlanIso = apIso;
      }
    }
  }

  if (bestActionPlan) {
    merged.actionPlan = bestActionPlan;
    merged.actionPlanUpdatedAt = bestActionPlanIso || merged.lastUpdated || '';
  }
  return merged;
}

function reconcileStockExpiry(masterRows, vault, migrationIso) {
  const edits = vault?.edits || {};
  const masterPublishedAt = vault?.masterPublishedAt || '';
  const masterPublishedTs = Date.parse(masterPublishedAt) || 0;

  // Build edit lookup index with leading-zero-stripped numeric batch fallback
  const editIndex = new Map();
  const addEditKey = (k, entry) => {
    if (!editIndex.has(k)) editIndex.set(k, []);
    editIndex.get(k).push(entry);
  };

  for (const [k, entry] of Object.entries(edits)) {
    if (!entry || typeof entry !== 'object') continue;
    addEditKey(k, entry);
    const parts = k.split('|');
    if (parts.length === 3) {
      const strippedBatch = stripLeadingZerosNumeric(parts[2]);
      if (strippedBatch !== parts[2]) {
        addEditKey(`${parts[0]}|${parts[1]}|${strippedBatch}`, entry);
      }
    }
  }

  // Parse all Master_Expiry rows (skip row 0 header)
  const parsedMaster = [];
  const maxSiblingSheetTs = new Map();

  for (let idx = 1; idx < masterRows.length; idx++) {
    const r = masterRows[idx];
    if (!r || r.every((c) => !String(c || '').trim())) continue;
    const item = {
      rowId: idx + 1,
      branch: normalizeBranchCode(r[0] || 'Kota Sentosa'),
      batchNumber: String(r[1] ?? '').trim(),
      itemCode: String(r[2] ?? '').trim(),
      itemDescription: String(r[3] ?? '').trim(),
      expiryDate: canonicalExpiryDDMMYYYY(r[4]),
      quantity: Number(r[5]) || 0,
      sourceFile: String(r[6] ?? '').trim(),
      status: String(r[7] ?? 'Active').trim() || 'Active',
      lastUpdated: String(r[8] ?? '').trim(),
      updatedBy: String(r[9] ?? '').trim(),
      actionPlan: '',
      offeredPrice: '',
      actionPlanUpdatedAt: '',
      priceTagMeta: null,
    };
    const baseKey = buildCanonicalItemKey(item);
    item.canonicalKey = baseKey;
    const ts = Date.parse(item.lastUpdated) || 0;
    if (ts > (maxSiblingSheetTs.get(baseKey) || 0)) {
      maxSiblingSheetTs.set(baseKey, ts);
    }
    parsedMaster.push(item);
  }

  let matchedRows = 0;
  let postPublishQtyStatusOverrides = 0;

  for (const item of parsedMaster) {
    const b = item.branch.toUpperCase();
    const c = normalizeProductCode(item.itemCode);
    const baseCode = extractBaseProductCode(item.itemCode);
    const d30 = normalizeProductDesc(item.itemDescription).slice(0, 30);
    const bt = normalizeBatchNumber(item.batchNumber);
    const batchVariants = new Set([
      bt || 'NO_BATCH',
      stripLeadingZerosNumeric(bt) || 'NO_BATCH',
    ]);

    const candidateKeys = new Set();
    for (const bv of batchVariants) {
      candidateKeys.add(`${b}|${c ? 'C_' + c : 'D_' + d30}|${bv}`);
      if (d30) candidateKeys.add(`${b}|D_${d30}|${bv}`);
      if (baseCode && baseCode !== c) candidateKeys.add(`${b}|C_${baseCode}|${bv}`);
    }

    const candidates = [];
    const seenObjs = new Set();
    for (const ck of candidateKeys) {
      const list = editIndex.get(ck);
      if (!list) continue;
      for (const e of list) {
        if (!seenObjs.has(e)) {
          seenObjs.add(e);
          candidates.push(e);
        }
      }
    }

    if (!candidates.length) continue;
    matchedRows++;
    const merged = mergeExpiryCandidates(candidates);

    // 1. ALWAYS overlay Action Plan, ActionPlanUpdatedAt, Offered Price (cols missing from Master_Expiry)
    if (merged.actionPlan !== undefined && String(merged.actionPlan).trim() !== '') {
      item.actionPlan = String(merged.actionPlan).trim();
      item.actionPlanUpdatedAt = merged.actionPlanUpdatedAt || merged.lastUpdated || '';
    }
    const rawPrice = merged.offeredPrice ?? merged.clearancePrice;
    if (rawPrice !== undefined && rawPrice !== null && String(rawPrice).trim() !== '' && Number(rawPrice) > 0) {
      item.offeredPrice = Number(rawPrice);
    }
    if (
      merged.normalPrice !== undefined ||
      merged.tagTheme ||
      merged.tagSize ||
      merged.promoBanner ||
      merged.promoRemark
    ) {
      item.priceTagMeta = {
        normalPrice: merged.normalPrice ?? null,
        tagTheme: merged.tagTheme || '',
        tagSize: merged.tagSize || '',
        promoBanner: merged.promoBanner || '',
        promoRemark: merged.promoRemark || '',
      };
    }

    // 2. Anti-corruption timestamp guard for Status / Quantity / ExpiryDate overrides
    const editTs = Date.parse(merged.lastUpdated || '') || 0;
    const rowSheetTs = Date.parse(item.lastUpdated || '') || 0;
    const siblingMaxTs = maxSiblingSheetTs.get(item.canonicalKey) || 0;

    if (editTs > masterPublishedTs && editTs > rowSheetTs && !(siblingMaxTs > editTs)) {
      let overridden = false;
      if (merged.quantity !== undefined && merged.quantity !== null && !Number.isNaN(Number(merged.quantity))) {
        item.quantity = Number(merged.quantity);
        overridden = true;
      }
      if (merged.status && String(merged.status).trim()) {
        item.status = String(merged.status).trim();
        overridden = true;
      }
      if (merged.expiryDate && String(merged.expiryDate).trim()) {
        item.expiryDate = canonicalExpiryDDMMYYYY(merged.expiryDate);
        item.canonicalKey = buildCanonicalItemKey(item);
        overridden = true;
      }
      if (overridden) {
        item.lastUpdated = merged.lastUpdated;
        if (merged.updatedBy) item.updatedBy = String(merged.updatedBy).trim();
        postPublishQtyStatusOverrides++;
      }
    }
  }

  // Split Active vs Archived
  const activeItems = [];
  const archivedItems = [];

  for (const item of parsedMaster) {
    const stLower = item.status.toLowerCase();
    const isActive = stLower === 'active' && item.quantity > 0;
    if (isActive) {
      activeItems.push(item);
    } else {
      item.archivedAt = item.lastUpdated || migrationIso;
      item.archivedBy = item.updatedBy || 'M1 Initial Migration';
      archivedItems.push(item);
    }
  }

  // Deterministic duplicate ItemKey disambiguation (newest keeps bare ItemKey, older siblings get #DUP2..)
  const disambiguateKeys = (list) => {
    const groups = new Map();
    for (const item of list) {
      const k = item.canonicalKey;
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(item);
    }
    let dupGroups = 0;
    for (const [k, grp] of groups.entries()) {
      if (grp.length === 1) {
        grp[0].itemKey = k;
        continue;
      }
      dupGroups++;
      grp.sort((a, b) => {
        const tsDiff = (Date.parse(b.lastUpdated || '') || 0) - (Date.parse(a.lastUpdated || '') || 0);
        if (tsDiff !== 0) return tsDiff;
        return b.rowId - a.rowId;
      });
      grp[0].itemKey = k;
      for (let i = 1; i < grp.length; i++) {
        grp[i].itemKey = `${k}#DUP${i + 1}`;
      }
    }
    return dupGroups;
  };

  const activeDupGroups = disambiguateKeys(activeItems);
  const archivedDupGroups = disambiguateKeys(archivedItems);

  const toActiveRow = (it) => [
    it.branch,
    it.batchNumber,
    it.itemCode,
    it.itemDescription,
    it.expiryDate,
    it.quantity,
    it.sourceFile,
    it.status,
    it.lastUpdated,
    it.updatedBy,
    it.actionPlan,
    it.offeredPrice,
    it.actionPlanUpdatedAt,
    it.itemKey,
  ];

  const activeRows = activeItems.map(toActiveRow);
  const archivedRows = archivedItems.map((it) => [
    ...toActiveRow(it),
    it.archivedAt,
    it.archivedBy,
  ]);

  // Edits_Delta (13 cols A-M): active rows with Action Plan or Offered Price
  const editsDeltaRows = [];
  const priceTagMetaMap = {};
  for (const it of activeItems) {
    if (it.actionPlan || it.offeredPrice !== '') {
      editsDeltaRows.push([
        it.itemKey,
        it.branch,
        it.itemCode,
        it.batchNumber,
        it.expiryDate,
        it.actionPlan,
        it.actionPlanUpdatedAt,
        it.offeredPrice,
        it.quantity,
        it.status,
        'FALSE',
        it.lastUpdated,
        it.updatedBy,
      ]);
    }
    if (it.priceTagMeta && it.offeredPrice !== '') {
      priceTagMetaMap[it.itemKey] = it.priceTagMeta;
    }
  }

  const activeActionPlans = activeItems.filter((i) => i.actionPlan).length;
  const archivedActionPlans = archivedItems.filter((i) => i.actionPlan).length;
  const activeOfferedPrices = activeItems.filter((i) => i.offeredPrice !== '').length;
  const archivedOfferedPrices = archivedItems.filter((i) => i.offeredPrice !== '').length;

  const stats = {
    totalMasterRows: parsedMaster.length,
    activeCount: activeItems.length,
    archivedCount: archivedItems.length,
    matchedRows,
    postPublishQtyStatusOverrides,
    activeDupGroups,
    archivedDupGroups,
    activeActionPlans,
    archivedActionPlans,
    totalActionPlans: activeActionPlans + archivedActionPlans,
    activeOfferedPrices,
    archivedOfferedPrices,
    totalOfferedPrices: activeOfferedPrices + archivedOfferedPrices,
    editsDeltaCount: editsDeltaRows.length,
    priceTagMetaCount: Object.keys(priceTagMetaMap).length,
    item142482Qty: activeItems.find((i) => i.itemCode === '142482')?.quantity ?? null,
    item142483Qty: activeItems.find((i) => i.itemCode === '142483')?.quantity ?? null,
  };

  const editsMetaRows = [
    ['masterPublishedAt', JSON.stringify(masterPublishedAt), migrationIso, 'M1 Migration'],
    ['masterPublishedBy', JSON.stringify(vault?.masterPublishedBy || ''), migrationIso, 'M1 Migration'],
    ['masterRowCount', JSON.stringify(parsedMaster.length), migrationIso, 'M1 Migration'],
    ['archiveWatermark', JSON.stringify(migrationIso), migrationIso, 'M1 Migration'],
    ['writeOffKeys', JSON.stringify(vault?.writeOffKeys || []), migrationIso, 'M1 Migration'],
    ['priceTagMeta', JSON.stringify(priceTagMetaMap), migrationIso, 'M1 Migration'],
    ['legacyMigrationStats', JSON.stringify(stats), migrationIso, 'M1 Migration'],
  ];

  return { activeRows, archivedRows, editsDeltaRows, editsMetaRows, stats };
}

// ============================================================================
// 8. SSJ RECEIVING RECONCILIATION (m1_exp_2)
// ============================================================================

function deriveShardPeriodFromDate(invoiceDate, fallbackIso) {
  const s = String(invoiceDate || '').trim();
  const m = s.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})$/);
  if (m) {
    let y = parseInt(m[3], 10);
    if (y < 100) y += 2000;
    const mo = String(parseInt(m[2], 10)).padStart(2, '0');
    return `${y}_${mo}`;
  }
  const iso = String(fallbackIso || '');
  if (/^\d{4}-\d{2}/.test(iso)) {
    return `${iso.slice(0, 4)}_${iso.slice(5, 7)}`;
  }
  return '2026_12';
}

function buildSsjTables(ssjVault) {
  const batches = ssjVault?.batches || {};
  const activeShipments = [];
  const activeLines = [];
  const archivedShipments = [];
  const archivedLines = [];
  const shardLinesByPeriod = new Map();
  const openHqIssues = [];
  const barcodePrintQueue = [];

  for (const [batchIdKey, batch] of Object.entries(batches)) {
    if (!batch || typeof batch !== 'object') continue;
    const batchId = batch.batchId || batchIdKey;
    const status = String(batch.status || 'OPEN').toUpperCase();
    const itemsObj = batch.items || {};
    const itemsArr = Array.isArray(itemsObj) ? itemsObj : Object.values(itemsObj);

    const periodCounts = new Map();
    for (const it of itemsArr) {
      const p = deriveShardPeriodFromDate(it.invoiceDate, batch.createdAt);
      periodCounts.set(p, (periodCounts.get(p) || 0) + 1);
    }
    let shardPeriod = '2026_12';
    let maxCnt = -1;
    for (const [p, c] of periodCounts.entries()) {
      if (c > maxCnt) {
        maxCnt = c;
        shardPeriod = p;
      }
    }

    const shipmentRow = [
      batchId,
      batch.title || '',
      batch.branch || 'Kota Sentosa',
      status,
      shardPeriod,
      batch.createdAt || '',
      batch.updatedAt || batch.createdAt || '',
      batch.createdBy || '',
      batch.closedAt || '',
      batch.closedBy || '',
      batch.closeReason || '',
      batch.reopenedAt || '',
      batch.reopenedBy || '',
      batch.hqReportExportedAt || '',
      batch.hqReportExportedBy || '',
      JSON.stringify(batch.invoices || {}),
      JSON.stringify(batch.deletedInvoices || {}),
    ];

    if (status === 'OPEN') activeShipments.push(shipmentRow);
    else archivedShipments.push(shipmentRow);

    for (const it of itemsArr) {
      if (!it || typeof it !== 'object') continue;
      const lineRow = [
        it.lineId || '',
        batchId,
        String(it.invoiceNo ?? ''),
        String(it.invoiceDate ?? ''),
        it.vendor || 'SSJ Pharma Sdn Bhd',
        it.sourceFile || '',
        it.lineNo ?? '',
        String(it.itemCode ?? ''),
        it.uom || '',
        it.itemDescription || '',
        Number(it.invoicedQty) || 0,
        String(it.invoiceBatchNumber ?? ''),
        String(it.invoiceExpiryDate ?? ''),
        String(it.batchNumber ?? ''),
        String(it.expiryDate ?? ''),
        it.hasExpiry ? 'TRUE' : 'FALSE',
        it.status || 'PENDING',
        it.countMode || 'NONE',
        it.physicalQty === null || it.physicalQty === undefined || it.physicalQty === ''
          ? ''
          : Number(it.physicalQty),
        JSON.stringify(it.boxCounts || []),
        it.checkedBySummary || '',
        it.lastCheckedBy || '',
        String(it.lastCheckedByEmpId ?? ''),
        it.lastCheckedAt || '',
        it.complainReason || '',
        it.customRemark || '',
        Number(it.appliedExpiryQty) || 0,
        String(it.appliedExpiryBatch ?? ''),
        String(it.appliedExpiryDate ?? ''),
        String(it.appliedExpiryRowId ?? ''),
        Number(it.appliedExpiryRevision) || 0,
        it.hqResolvedAt || '',
        it.hqResolvedBy || '',
        it.hqResolutionNote || '',
        it.hqResolvedUpdatedAt || '',
        it.barcodePrintEnabled ? 'TRUE' : 'FALSE',
        it.barcodePrintUom || '',
        it.barcodePrintQty === null || it.barcodePrintQty === undefined ? '' : it.barcodePrintQty,
        it.barcodePrintToggledBy || '',
        it.barcodePrintUpdatedAt || '',
        it.createdAt || batch.createdAt || '',
        it.updatedAt || batch.updatedAt || '',
      ];

      if (status === 'OPEN') activeLines.push(lineRow);
      else archivedLines.push(lineRow);

      const linePeriod = deriveShardPeriodFromDate(it.invoiceDate, batch.createdAt);
      if (!shardLinesByPeriod.has(linePeriod)) shardLinesByPeriod.set(linePeriod, []);
      shardLinesByPeriod.get(linePeriod).push(lineRow);

      if (String(it.status || '').toUpperCase() === 'NOT_TALLY' && !it.hqResolvedAt) {
        openHqIssues.push([
          it.lineId || '',
          batchId,
          String(it.invoiceNo ?? ''),
          String(it.invoiceDate ?? ''),
          String(it.itemCode ?? ''),
          it.itemDescription || '',
          Number(it.invoicedQty) || 0,
          it.physicalQty === null || it.physicalQty === undefined || it.physicalQty === ''
            ? ''
            : Number(it.physicalQty),
          it.complainReason || '',
          it.customRemark || '',
          it.status || 'NOT_TALLY',
          it.hqResolvedAt || '',
          it.hqResolvedBy || '',
          it.hqResolutionNote || '',
          it.updatedAt || batch.updatedAt || '',
        ]);
      }
    }
  }

  const tombstones = [];
  for (const [deletedBatchId, deletedAt] of Object.entries(ssjVault?.deletedBatches || {})) {
    tombstones.push([
      'SSJ_ACTIVE',
      deletedBatchId,
      'DELETE_BATCH',
      String(deletedAt || ''),
      'Legacy Vault',
      'Migrated deletedBatches tombstone',
    ]);
  }

  return {
    activeShipments,
    activeLines,
    archivedShipments,
    archivedLines,
    shardLines2026_12: shardLinesByPeriod.get('2026_12') || [],
    openHqIssues,
    barcodePrintQueue,
    tombstones,
  };
}

// ============================================================================
// 9. RETURNS & CN UNION-MERGE (m1_exp_3)
// ============================================================================

function mergeReturnsFromSources(docIndex, scheduleRows) {
  const returnsMap = new Map();
  const contactsMap = new Map();

  const ingestVaultObj = (obj) => {
    if (!obj || typeof obj !== 'object') return;
    const list = Array.isArray(obj.branchReturns)
      ? obj.branchReturns
      : Array.isArray(obj.returns)
        ? obj.returns
        : [];
    for (const rec of list) {
      if (!rec || !rec.id) continue;
      const incomingTs = Date.parse(rec.updatedAt || rec.createdAt || '') || 0;
      const existing = returnsMap.get(rec.id);
      if (!existing) {
        returnsMap.set(rec.id, rec);
        continue;
      }
      const existingTs = Date.parse(existing.updatedAt || existing.createdAt || '') || 0;
      if (incomingTs > existingTs) {
        returnsMap.set(rec.id, rec);
      } else if (incomingTs === existingTs) {
        const incProof = Boolean(rec.signedProof?.cloudDocId);
        const exProof = Boolean(existing.signedProof?.cloudDocId);
        if (incProof && !exProof) {
          returnsMap.set(rec.id, rec);
        } else if (incProof === exProof && JSON.stringify(rec).length > JSON.stringify(existing).length) {
          returnsMap.set(rec.id, rec);
        }
      }
    }

    const contacts = obj.supplierWaContacts || obj.supplierContacts || {};
    if (contacts && typeof contacts === 'object') {
      for (const [supplierName, cObj] of Object.entries(contacts)) {
        if (!supplierName || !cObj) continue;
        const incTs = Date.parse(cObj.updatedAt || '') || 0;
        const ex = contactsMap.get(supplierName);
        if (!ex || incTs > (Date.parse(ex.updatedAt || '') || 0)) {
          contactsMap.set(supplierName, cObj);
        }
      }
    }
  };

  // 1. Collect all PMG_RETURNS_VAULT_* snapshots from Applicant_Documents
  const returnDocMetas = [];
  for (const meta of docIndex.values()) {
    if (meta.appId.startsWith('PMG_RETURNS_VAULT_')) {
      returnDocMetas.push(meta);
    }
  }
  log(`Decoding ${returnDocMetas.length} PMG_RETURNS_VAULT_* snapshots from Applicant_Documents...`);
  for (const meta of returnDocMetas) {
    try {
      const doc = fetchDocFromApplicantDocuments(docIndex, meta.docId);
      const parsed = decodeJsonPayload(doc.rawJoined, meta.docId);
      ingestVaultObj(parsed);
    } catch (err) {
      log(`WARN: Skipping corrupted returns snapshot ${meta.docId}: ${err.message}`);
    }
  }

  // 2. Also union-merge all PMG_RETURNS_VAULT_* rows from Legacy PharmacistSchedule (Col C)
  for (const row of scheduleRows) {
    const key = String(row[0] || '').trim();
    if (!key.startsWith('PMG_RETURNS_VAULT_')) continue;
    const rawJson = String(row[2] || '').trim();
    if (!rawJson) continue;
    try {
      ingestVaultObj(JSON.parse(rawJson));
    } catch (err) {
      log(`WARN: Skipping unparseable PharmacistSchedule row ${key}: ${err.message}`);
    }
  }

  return {
    mergedReturns: Array.from(returnsMap.values()),
    mergedContacts: contactsMap,
  };
}

// ============================================================================
// 10. PDPA SANITIZATION & PHONE FORMATTING (m1_exp_3)
// ============================================================================

function formatMalaysian011Phone(val) {
  const s = String(val ?? '').trim();
  if (!s) return '';
  // Format any 12-digit 6011XXXXXXXX (with optional leading +) -> +?6011-XXXX-XXXX
  return s.replace(/(\+?)(6011)(\d{4})(\d{4})\b/g, '$1$2-$3-$4');
}

function scrubNricFromText(val) {
  const s = String(val ?? '');
  if (!s) return '';
  return s.replace(NRIC_REGEX_GLOBAL, '[REDACTED_ID]');
}

function scrubClinicalAppointmentNote(note) {
  const s = String(note ?? '').trim();
  if (!s) return '';
  if (/\b(amlodipine|metformin)\b/i.test(s)) {
    return 'Scheduled medication refill preparation';
  }
  if (/\b(cgm|ambulatory glucose profile|time-in-range)\b/i.test(s)) {
    return 'Scheduled pharmacist follow-up review';
  }
  return scrubNricFromText(s);
}

function sanitizePatientAppointments(legacyApptRows) {
  // Legacy columns (18 cols A-R):
  // 0:AppointmentId, 1:PatientId, 2:PatientName, 3:PatientPhone, 4:PatientIc (DROP!),
  // 5:Branch, 6:Date, 7:Time, 8:Purpose, 9:Service, 10:Pharmacist, 11:Status,
  // 12:StatusUpdatedAt, 13:Notes, 14:BookingType, 15:CreatedAt, 16:LastUpdated, 17:UpdatedBy
  const out = [];
  for (let idx = 1; idx < legacyApptRows.length; idx++) {
    const r = legacyApptRows[idx];
    if (!r || r.every((c) => !String(c || '').trim())) continue;

    const row17 = [
      scrubNricFromText(r[0] ?? ''),
      scrubNricFromText(r[1] ?? ''),
      scrubNricFromText(r[2] ?? ''),
      formatMalaysian011Phone(r[3] ?? ''),
      // Col E (index 4, PatientIc) DROPPED COMPLETELY!
      scrubNricFromText(r[5] ?? ''),
      scrubNricFromText(r[6] ?? ''),
      scrubNricFromText(r[7] ?? ''),
      scrubNricFromText(r[8] ?? ''),
      scrubNricFromText(r[9] ?? ''),
      scrubNricFromText(r[10] ?? ''),
      scrubNricFromText(r[11] ?? ''),
      scrubNricFromText(r[12] ?? ''),
      scrubClinicalAppointmentNote(r[13] ?? ''),
      scrubNricFromText(r[14] ?? ''),
      scrubNricFromText(r[15] ?? ''),
      scrubNricFromText(r[16] ?? ''),
      scrubNricFromText(r[17] ?? ''),
    ];

    // Strict PDPA gate: assert 0 NRIC regex matches across ALL 17 columns!
    for (let c = 0; c < row17.length; c++) {
      if (NRIC_REGEX.test(String(row17[c]))) {
        throw new Error(
          `PDPA ABORT: NRIC pattern survived sanitization at Patient_Appointments row ${idx + 1} col ${c + 1}: "${row17[c]}"`
        );
      }
    }
    out.push(row17);
  }
  return out;
}

function sanitizePharmacistScheduleRow(scheduleRows) {
  // Find newest Kota Sentosa row (Row 2 in legacy; skip obsolete Row 1 2026-09-24 & vault rows)
  const ksCandidates = [];
  for (let i = 0; i < scheduleRows.length; i++) {
    const r = scheduleRows[i];
    const colA = String(r[0] || '').trim();
    const colB = String(r[1] || '').trim();
    if (colA.startsWith('PMG_')) continue;
    if (colA.toLowerCase() === 'kota sentosa' || colB.toLowerCase() === 'kota sentosa') {
      ksCandidates.push({ row: r, ts: Date.parse(r[3] || '') || 0, idx: i });
    }
  }
  if (!ksCandidates.length) {
    throw new Error('Could not find Kota Sentosa row in Legacy PharmacistSchedule');
  }
  ksCandidates.sort((a, b) => b.ts - a.ts || b.idx - a.idx);
  const chosen = ksCandidates[0].row;
  const parsed = JSON.parse(String(chosen[2] || '{}'));

  const rentals = Array.isArray(parsed.rentals) ? parsed.rentals : [];
  delete parsed.rentals;
  delete parsed.branchReturns;

  // Prune past/completed/cancelled onlineBookings; keep only upcoming Scheduled holds, PDPA-clean
  const cutoffDate = '2026-12-20';
  if (Array.isArray(parsed.onlineBookings)) {
    parsed.onlineBookings = parsed.onlineBookings
      .filter((b) => {
        if (!b || typeof b !== 'object') return false;
        const st = String(b.status || '').toLowerCase();
        if (st === 'completed' || st === 'cancelled' || st === 'canceled') return false;
        const d = String(b.date || '');
        return !d || d >= cutoffDate;
      })
      .map((b) => {
        const clean = { ...b };
        delete clean.ic;
        delete clean.patientIc;
        delete clean.nric;
        delete clean.medications;
        delete clean.allergies;
        delete clean.conditions;
        delete clean.vitals;
        if (clean.patientPhone) clean.patientPhone = formatMalaysian011Phone(clean.patientPhone);
        if (clean.phone) clean.phone = formatMalaysian011Phone(clean.phone);
        if (clean.notes) clean.notes = scrubClinicalAppointmentNote(clean.notes);
        return clean;
      });
  }

  const sanitizedJson = JSON.stringify(parsed);
  if (NRIC_REGEX.test(sanitizedJson)) {
    throw new Error('PDPA ABORT: NRIC pattern found inside sanitized PharmacistSchedule JSON');
  }
  if (sanitizedJson.length >= 20000) {
    throw new Error(`PharmacistSchedule JSON unexpectedly large (${sanitizedJson.length} chars)`);
  }

  const scheduleTableRow = [
    'KS01',
    'Kota Sentosa',
    sanitizedJson,
    String(chosen[3] || ''),
    String(chosen[4] || ''),
  ];

  const rentalRows = rentals.map((r) => [
    String(r.id || ''),
    r.branch || 'Kota Sentosa',
    String(r.patientName || r.customerName || ''),
    formatMalaysian011Phone(r.patientPhone || r.customerPhone || ''),
    String(r.itemDescription || ''),
    String(r.startDate || ''),
    String(r.dueDate || ''),
    Number(r.amountDue) || 0,
    Number(r.deposit) || 0,
    String(r.status || 'Active'),
    scrubNricFromText(r.notes || ''),
    String(r.createdAt || ''),
    String(r.updatedAt || r.createdAt || ''),
  ]);

  return { scheduleTableRow, rentalRows, sanitizedJsonLength: sanitizedJson.length };
}

// ============================================================================
// 11. MAIN ORCHESTRATION
// ============================================================================

function parseCliArgs(argv) {
  const args = {
    provisionOnly: false,
    barcodeCsv: DEFAULT_BARCODE_CSV_PATH,
    manifestOut: DEFAULT_MANIFEST_PATH,
  };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--provision-only') args.provisionOnly = true;
    else if (a === '--barcode-csv' && argv[i + 1]) args.barcodeCsv = argv[++i];
    else if (a === '--manifest' && argv[i + 1]) args.manifestOut = argv[++i];
  }
  return args;
}

function captureLegacyBaseline() {
  const legacy1 = gdriveReadonly(['info', LEGACY_RYMNET_ID]);
  const legacy2 = gdriveReadonly(['info', LEGACY_EXPIRY_ID]);
  return {
    legacy1: {
      id: LEGACY_RYMNET_ID,
      name: legacy1?.name || 'Rymnet Conversion',
      modifiedTime: legacy1?.modifiedTime || '',
    },
    legacy2: {
      id: LEGACY_EXPIRY_ID,
      name: legacy2?.name || 'PMG Master Stock Expiry',
      modifiedTime: legacy2?.modifiedTime || '',
    },
  };
}

function main() {
  const opts = parseCliArgs(process.argv);
  const migrationIso = new Date().toISOString();

  log('====================================================================');
  log(`PMG KS01 Sharded DB Provisioning & Migration (mode: ${opts.provisionOnly ? 'PROVISION-ONLY' : 'FULL MIGRATION'})`);
  log('====================================================================');

  // Step 0: Capture legacy read-only baselines BEFORE any mutation
  const beforeLegacy = captureLegacyBaseline();
  log(`Legacy 1 (${beforeLegacy.legacy1.id}) before modifiedTime: ${beforeLegacy.legacy1.modifiedTime}`);
  log(`Legacy 2 (${beforeLegacy.legacy2.id}) before modifiedTime: ${beforeLegacy.legacy2.modifiedTime}`);

  // Step 1: Idempotent Folder & 12-Spreadsheet Provisioning (F1 & F2 Stock Count schema)
  const provisioned = provisionAllFoldersAndSpreadsheets(true);
  const { folders, spreadsheets } = provisioned;

  if (opts.provisionOnly) {
    const afterLegacy = captureLegacyBaseline();
    if (
      afterLegacy.legacy1.modifiedTime !== beforeLegacy.legacy1.modifiedTime ||
      afterLegacy.legacy2.modifiedTime !== beforeLegacy.legacy2.modifiedTime
    ) {
      throw new Error('CRITICAL FAILURE: Legacy spreadsheet modifiedTime changed during --provision-only!');
    }
    log('PROVISION-ONLY IDEMPOTENCY SUMMARY:');
    log(
      `  Folders: ${provisioned.stats.foldersCreated} created, ${provisioned.stats.foldersReused} reused (total 14)`
    );
    log(
      `  Spreadsheets: ${provisioned.stats.sheetsCreated} created, ${provisioned.stats.sheetsReused} reused (total 12)`
    );
    log(`  PMG_DB_REGISTRY_ID: ${spreadsheets.REGISTRY}`);
    log(`  Legacy 1 modifiedTime unchanged: ${afterLegacy.legacy1.modifiedTime}`);
    log(`  Legacy 2 modifiedTime unchanged: ${afterLegacy.legacy2.modifiedTime}`);
    return;
  }

  // Step 2: Build & Upload 00_System/PMG_DB_Barcode_Catalog.json (F2)
  log(`Building compact Barcode Catalog JSON from ${opts.barcodeCsv}...`);
  const barcodeCatalog = buildBarcodeCatalogFromCsv(opts.barcodeCsv);
  const barcodeJsonStr = JSON.stringify(barcodeCatalog);
  log(
    `Barcode Catalog built: totalRows=${barcodeCatalog.totalRows}, uniqueBarcodes=${barcodeCatalog.uniqueBarcodes}, uniqueBaseCodes=${barcodeCatalog.uniqueBaseCodes}, uniqueFullCodes=${barcodeCatalog.uniqueFullCodes}, bytes=${Buffer.byteLength(barcodeJsonStr, 'utf8')}`
  );
  const barcodeFileRes = upsertDriveFile(
    folders.SYSTEM,
    'PMG_DB_Barcode_Catalog.json',
    barcodeJsonStr,
    'application/json'
  );
  const barcodeCatalogFileId = barcodeFileRes.id;
  log(`Uploaded PMG_DB_Barcode_Catalog.json -> ${barcodeCatalogFileId} (${barcodeFileRes.created ? 'created' : 'updated'})`);

  // Step 3: Read Legacy Metadata & Scan Legacy Applicant_Documents Once (Read-Only)
  const legacyRymnetInfo = getSpreadsheetInfo(LEGACY_RYMNET_ID);
  const legacyExpiryInfo = getSpreadsheetInfo(LEGACY_EXPIRY_ID);
  const docIndex = scanLegacyApplicantDocumentsIndex(legacyRymnetInfo);

  // Read Legacy PharmacistSchedule (all populated rows, A1:E50)
  const legacyScheduleRows = readRange(LEGACY_RYMNET_ID, 'PharmacistSchedule!A1:E50');
  const findLegacyScheduleRow = (key) =>
    legacyScheduleRows.find((r) => String(r[0] || '').trim() === key);

  // Read Legacy Staff_Preferences (A1:D20)
  const legacyStaffPrefRows = readRange(LEGACY_RYMNET_ID, 'Staff_Preferences!A1:D20');
  const findLegacyStaffPrefRow = (key) =>
    legacyStaffPrefRows.find((r) => String(r[0] || '').trim() === key);

  // Step 4: Migrate Stock Expiry (01_Stock_Expiry)
  log('--- Migrating Domain 01: Stock Expiry ---');
  const expiryVaultRow = findLegacyScheduleRow('PMG_EXPIRY_EDITS_VAULT_KS01');
  if (!expiryVaultRow) throw new Error('PMG_EXPIRY_EDITS_VAULT_KS01 not found in Legacy PharmacistSchedule');
  const expiryPointer = JSON.parse(String(expiryVaultRow[2] || '{}'));
  const expiryVaultDoc = expiryPointer.chunkedDocId
    ? decodeJsonPayload(
        fetchDocFromApplicantDocuments(docIndex, expiryPointer.chunkedDocId).rawJoined,
        expiryPointer.chunkedDocId
      )
    : expiryPointer;

  log('Reading Legacy Master_Expiry (chunked 2,000 rows)...');
  const masterExpiryRows = readTabRowsChunked(
    LEGACY_EXPIRY_ID,
    'Master_Expiry',
    'J',
    2000,
    1,
    legacyExpiryInfo
  );
  log(`Read Master_Expiry: ${masterExpiryRows.length - 1} data rows.`);

  const expiryRec = reconcileStockExpiry(masterExpiryRows, expiryVaultDoc, migrationIso);
  log(`Expiry reconciled: ${JSON.stringify(expiryRec.stats)}`);

  replaceTabData(
    spreadsheets.EXPIRY_ACTIVE,
    'Active_Expiry',
    EXPIRY_ACTIVE_HEADERS,
    expiryRec.activeRows,
    { chunkSize: 500 }
  );
  replaceTabData(
    spreadsheets.EXPIRY_ACTIVE,
    'Edits_Delta',
    SPREADSHEET_SPECS.find((s) => s.key === 'EXPIRY_ACTIVE').tabs[2].headers,
    expiryRec.editsDeltaRows,
    { chunkSize: 500 }
  );
  replaceTabData(
    spreadsheets.EXPIRY_ACTIVE,
    'Edits_Meta',
    SPREADSHEET_SPECS.find((s) => s.key === 'EXPIRY_ACTIVE').tabs[1].headers,
    expiryRec.editsMetaRows,
    { chunkSize: 500 }
  );
  replaceTabData(
    spreadsheets.EXPIRY_ARCHIVE_2026,
    'Archived_Expiry',
    EXPIRY_ARCHIVED_HEADERS,
    expiryRec.archivedRows,
    { chunkSize: 500 }
  );

  // Step 5: Migrate SSJ Receiving (02_SSJ_Receiving + Shards + Archive)
  log('--- Migrating Domain 02: SSJ Receiving ---');
  const ssjVaultRow = findLegacyScheduleRow('PMG_SSJ_RECEIVING_VAULT_KS01');
  if (!ssjVaultRow) throw new Error('PMG_SSJ_RECEIVING_VAULT_KS01 not found in Legacy PharmacistSchedule');
  const ssjPointer = JSON.parse(String(ssjVaultRow[2] || '{}'));
  const ssjVaultDoc = ssjPointer.chunkedDocId
    ? decodeJsonPayload(
        fetchDocFromApplicantDocuments(docIndex, ssjPointer.chunkedDocId).rawJoined,
        ssjPointer.chunkedDocId
      )
    : ssjPointer;

  const ssjTables = buildSsjTables(ssjVaultDoc);
  log(
    `SSJ built: activeShipments=${ssjTables.activeShipments.length}, activeLines=${ssjTables.activeLines.length}, archivedShipments=${ssjTables.archivedShipments.length}, archivedLines=${ssjTables.archivedLines.length}, shard2026_12=${ssjTables.shardLines2026_12.length}, openHqIssues=${ssjTables.openHqIssues.length}, tombstones=${ssjTables.tombstones.length}`
  );

  replaceTabData(spreadsheets.SSJ_ACTIVE, 'Active_Shipments', SSJ_SHIPMENTS_HEADERS, ssjTables.activeShipments);
  replaceTabData(spreadsheets.SSJ_ACTIVE, 'Active_Lines', SSJ_LINES_HEADERS, ssjTables.activeLines, { chunkSize: 250 });
  replaceTabData(
    spreadsheets.SSJ_ACTIVE,
    'Open_HQ_Issues',
    SPREADSHEET_SPECS.find((s) => s.key === 'SSJ_ACTIVE').tabs[2].headers,
    ssjTables.openHqIssues
  );
  replaceTabData(
    spreadsheets.SSJ_ACTIVE,
    'Barcode_Print_Queue',
    SPREADSHEET_SPECS.find((s) => s.key === 'SSJ_ACTIVE').tabs[3].headers,
    ssjTables.barcodePrintQueue
  );
  replaceTabData(
    spreadsheets.SSJ_SHARD_2026_12,
    'Invoice_Lines',
    SSJ_LINES_HEADERS,
    ssjTables.shardLines2026_12,
    { chunkSize: 250 }
  );
  replaceTabData(
    spreadsheets.SSJ_ARCHIVE_2026,
    'Archived_Shipments',
    SSJ_SHIPMENTS_HEADERS,
    ssjTables.archivedShipments
  );
  replaceTabData(
    spreadsheets.SSJ_ARCHIVE_2026,
    'Archived_Lines',
    SSJ_LINES_HEADERS,
    ssjTables.archivedLines,
    { chunkSize: 250 }
  );

  // Step 6: Migrate Drive_Blobs/ (4 Perf + 1 Promo + 27 DO_PROOF + 11 APP-*)
  log('--- Migrating Domain 06 Blobs & Domain 03 Returns ---');
  const { mergedReturns, mergedContacts } = mergeReturnsFromSources(docIndex, legacyScheduleRows);
  log(`Returns union-merged: ${mergedReturns.length} returns, ${mergedContacts.size} supplier contacts.`);

  const applicantDocsIndexRows = [];
  const driveFileIdByDocId = new Map();

  // 6A. Perf Blobs (4 native UTF-8 JSON files)
  const perfMetaRow = findLegacyStaffPrefRow('KS01_PERF_META');
  const perfMetaParsed = perfMetaRow ? JSON.parse(String(perfMetaRow[1] || '[]')) : [];
  const perfMetaObj = Array.isArray(perfMetaParsed) ? perfMetaParsed[0] || {} : perfMetaParsed;
  const perfDocRefs = [
    { key: 'core', docId: perfMetaObj.coreDocId },
    { key: 'aging', docId: perfMetaObj.agingDocId },
    { key: 'itemSales', docId: perfMetaObj.itemSalesDocId },
    { key: 'archives', docId: perfMetaObj.archivesDocId },
  ].filter((x) => x.docId);

  const perfBlobFileIds = {};
  for (const ref of perfDocRefs) {
    const doc = fetchDocFromApplicantDocuments(docIndex, ref.docId);
    JSON.parse(doc.rawJoined); // validate UTF-8 JSON
    const uploadName = `${doc.docId}.json`;
    const up = upsertDriveFile(folders.DRIVE_BLOBS, uploadName, doc.rawJoined, 'application/json');
    perfBlobFileIds[ref.key] = up.id;
    driveFileIdByDocId.set(doc.docId, up.id);
    applicantDocsIndexRows.push([
      doc.docId,
      doc.appId,
      doc.field,
      doc.fileName || uploadName,
      'application/json',
      Buffer.byteLength(doc.rawJoined, 'utf8'),
      up.id,
      'DRIVE_JSON',
      doc.createdAt || migrationIso,
    ]);
  }
  log(`Uploaded ${perfDocRefs.length} Perf JSON blobs to Drive_Blobs/.`);

  // 6B. Promo Blob (1 native UTF-8 JSON file)
  const promoRow = findLegacyScheduleRow('PMG_PROMO_BROADCAST_VAULT_KS01');
  const promoPointer = promoRow ? JSON.parse(String(promoRow[2] || '{}')) : {};
  let promoBlobFileId = '';
  if (promoPointer.docId) {
    const doc = fetchDocFromApplicantDocuments(docIndex, promoPointer.docId);
    JSON.parse(doc.rawJoined); // validate UTF-8 JSON
    const uploadName = `${doc.docId}.json`;
    const up = upsertDriveFile(folders.DRIVE_BLOBS, uploadName, doc.rawJoined, 'application/json');
    promoBlobFileId = up.id;
    driveFileIdByDocId.set(doc.docId, up.id);
    applicantDocsIndexRows.push([
      doc.docId,
      doc.appId,
      doc.field,
      doc.fileName || uploadName,
      'application/json',
      Buffer.byteLength(doc.rawJoined, 'utf8'),
      up.id,
      'DRIVE_JSON',
      doc.createdAt || migrationIso,
    ]);
  }
  log(`Uploaded Promo JSON blob -> ${promoBlobFileId}`);

  // 6C. Referenced DO Proofs (27 native binary PDF/JPEG files)
  const referencedProofDocIds = [];
  const seenProofDocIds = new Set();
  for (const ret of mergedReturns) {
    const docId = ret?.signedProof?.cloudDocId;
    if (docId && !seenProofDocIds.has(docId)) {
      seenProofDocIds.add(docId);
      referencedProofDocIds.push(docId);
    }
    if (Array.isArray(ret?.signedProof?.additionalDocs)) {
      for (const add of ret.signedProof.additionalDocs) {
        if (add?.cloudDocId && !seenProofDocIds.has(add.cloudDocId)) {
          seenProofDocIds.add(add.cloudDocId);
          referencedProofDocIds.push(add.cloudDocId);
        }
      }
    }
  }
  log(`Uploading ${referencedProofDocIds.length} referenced DO_PROOF binary files to Drive_Blobs/...`);
  for (const docId of referencedProofDocIds) {
    const doc = fetchDocFromApplicantDocuments(docIndex, docId);
    const { buffer, mimeType } = decodeBinaryDataUri(doc.rawJoined, doc.mimeType, docId);
    const ext = extForMime(mimeType, doc.fileName);
    const uploadName = `${doc.docId}${ext}`;
    const up = upsertDriveFile(folders.DRIVE_BLOBS, uploadName, buffer, mimeType);
    driveFileIdByDocId.set(doc.docId, up.id);
    applicantDocsIndexRows.push([
      doc.docId,
      doc.appId,
      doc.field,
      doc.fileName || uploadName,
      mimeType,
      buffer.length,
      up.id,
      'DRIVE_BINARY',
      doc.createdAt || migrationIso,
    ]);
    sleepMs(100);
  }

  // 6D. Applicant Docs (11 APP-* native binary PDF/JPEG files across 3 applicants; deduped chunks!)
  const appDocMetas = Array.from(docIndex.values())
    .filter((m) => m.appId.startsWith('APP-'))
    .sort((a, b) => a.rows[0] - b.rows[0]);
  log(`Uploading ${appDocMetas.length} APP-* binary applicant documents to Drive_Blobs/...`);
  for (const meta of appDocMetas) {
    const doc = fetchDocFromApplicantDocuments(docIndex, meta.docId);
    const { buffer, mimeType } = decodeBinaryDataUri(doc.rawJoined, doc.mimeType, meta.docId);
    const ext = extForMime(mimeType, doc.fileName);
    const uploadName = `${doc.docId}${ext}`;
    const up = upsertDriveFile(folders.DRIVE_BLOBS, uploadName, buffer, mimeType);
    driveFileIdByDocId.set(doc.docId, up.id);
    applicantDocsIndexRows.push([
      doc.docId,
      doc.appId,
      doc.field,
      doc.fileName || uploadName,
      mimeType,
      buffer.length,
      up.id,
      'DRIVE_BINARY',
      doc.createdAt || migrationIso,
    ]);
    sleepMs(100);
  }
  log(`Total Drive_Blobs/ uploaded & indexed: ${applicantDocsIndexRows.length} files.`);

  // Step 7: Write Returns & CN Tables (03_Returns_CN)
  const activeReturnsRows = [];
  const archivedReturnsRows = [];

  for (const r of mergedReturns) {
    const xilnexKeyed = r.xilnexKeyed === true || String(r.xilnexKeyed).toLowerCase() === 'true';
    const cnNotRequired = r.cnNotRequired === true || String(r.cnNotRequired).toLowerCase() === 'true';
    const status = String(r.status || 'pending_pickup');
    const isArchived = status === 'completed' && (xilnexKeyed || cnNotRequired);
    const recordType =
      r.recordType ||
      (r.supplier === 'INTERBRANCH TRANSFER' || cnNotRequired
        ? 'interbranch_transfer'
        : 'supplier_return');

    const proofDocId = r.signedProof?.cloudDocId || '';
    const proofDriveId = proofDocId ? driveFileIdByDocId.get(proofDocId) || '' : '';

    const enrichedPayload = { ...r };
    if (enrichedPayload.signedProof && proofDriveId) {
      enrichedPayload.signedProof = {
        ...enrichedPayload.signedProof,
        driveFileId: proofDriveId,
      };
    }

    const row = [
      String(r.id),
      r.branch || 'Kota Sentosa',
      String(r.doNumber || ''),
      String(r.date || ''),
      recordType,
      String(r.supplier || ''),
      String(r.destCompany || ''),
      String(r.destAttn || ''),
      String(r.destPhone || ''),
      Number(r.totalCartons) || 0,
      status,
      String(r.verifiedBy || ''),
      String(r.pickupBy || ''),
      String(r.pickupDate || ''),
      String(r.cnNumber || ''),
      Number(r.cnAmount) || 0,
      String(r.cnDate || ''),
      xilnexKeyed ? 'TRUE' : 'FALSE',
      String(r.xilnexKeyedDate || ''),
      String(r.xilnexKeyedBy || ''),
      String(r.transferReceivedBy || ''),
      String(r.transferReceivedAt || ''),
      proofDriveId,
      String(r.remarks || ''),
      JSON.stringify(r.items || []),
      JSON.stringify(enrichedPayload),
      String(r.createdAt || ''),
      String(r.updatedAt || r.createdAt || ''),
    ];

    if (isArchived) archivedReturnsRows.push(row);
    else activeReturnsRows.push(row);
  }

  const supplierContactRows = Array.from(mergedContacts.entries()).map(([supplierName, cObj]) => [
    'Kota Sentosa',
    supplierName,
    JSON.stringify(cObj),
    String(cObj.updatedAt || ''),
  ]);

  log(
    `Writing Returns: Active=${activeReturnsRows.length}, Archived=${archivedReturnsRows.length}, Supplier_Contacts=${supplierContactRows.length}`
  );
  replaceTabData(spreadsheets.RETURNS_ACTIVE, 'Active_Returns', RETURNS_HEADERS, activeReturnsRows, { chunkSize: 250 });
  replaceTabData(
    spreadsheets.RETURNS_ACTIVE,
    'Supplier_Contacts',
    SPREADSHEET_SPECS.find((s) => s.key === 'RETURNS_ACTIVE').tabs[1].headers,
    supplierContactRows
  );
  replaceTabData(
    spreadsheets.RETURNS_ARCHIVE_2026,
    'Archived_Returns',
    RETURNS_HEADERS,
    archivedReturnsRows,
    { chunkSize: 250 }
  );

  // Step 8: Migrate Operations / HR / Booking (05_Operations_HR_Booking) with STRICT PDPA
  log('--- Migrating Domain 05: Operations, HR & Booking (Strict Zero-NRIC PDPA) ---');
  const { scheduleTableRow, rentalRows, sanitizedJsonLength } = sanitizePharmacistScheduleRow(legacyScheduleRows);
  log(`Sanitized PharmacistSchedule Kota Sentosa JSON: ${sanitizedJsonLength} chars; Equipment_Rentals: ${rentalRows.length} rows.`);

  const opsStaffPrefsRows = legacyStaffPrefRows
    .slice(1)
    .filter((r) => {
      const k = String(r[0] || '').trim();
      return k === 'KS01' || k === 'PMG_FY2027_KPI_VAULT_KS01';
    })
    .map((r) => [String(r[0] || ''), String(r[1] || ''), String(r[2] || ''), String(r[3] || '')]);

  const legacyBranches = readRange(LEGACY_RYMNET_ID, 'Branches!A2:B20').filter(
    (r) => r && r.some((c) => String(c || '').trim())
  );
  const legacyStaff = readRange(LEGACY_RYMNET_ID, 'Staff!A2:D100').filter(
    (r) => r && r.some((c) => String(c || '').trim())
  );
  const legacyAppointments = readTabRowsChunked(
    LEGACY_RYMNET_ID,
    'Patient_Appointments',
    'R',
    1000,
    1,
    legacyRymnetInfo
  );
  const sanitizedAppointments = sanitizePatientAppointments(legacyAppointments);
  log(`Sanitized Patient_Appointments: ${sanitizedAppointments.length} rows (17 cols, 0 NRIC matches verified).`);

  // Pricing_Matrix: read bounded non-empty rows only (drops 60,025 blank bloat rows!)
  const rawPricingRows = readRange(LEGACY_RYMNET_ID, 'Pricing_Matrix!A2:P500');
  const pricingRows = rawPricingRows.filter((r) => r && r.some((c) => String(c || '').trim() !== ''));
  log(`Pricing_Matrix populated rows extracted: ${pricingRows.length}`);

  const legacyApplicants = readRange(LEGACY_RYMNET_ID, 'Job_Applicants!A2:W100').filter(
    (r) => r && r.some((c) => String(c || '').trim() !== '')
  );

  const opsSpec = SPREADSHEET_SPECS.find((s) => s.key === 'OPS_HR_ACTIVE');
  const tabHeaders = (name) => opsSpec.tabs.find((t) => t.title === name).headers;

  replaceTabData(spreadsheets.OPS_HR_ACTIVE, 'PharmacistSchedule', tabHeaders('PharmacistSchedule'), [scheduleTableRow]);
  replaceTabData(spreadsheets.OPS_HR_ACTIVE, 'Staff_Preferences', tabHeaders('Staff_Preferences'), opsStaffPrefsRows);
  replaceTabData(spreadsheets.OPS_HR_ACTIVE, 'Users', tabHeaders('Users'), []);
  replaceTabData(spreadsheets.OPS_HR_ACTIVE, 'Branches', tabHeaders('Branches'), legacyBranches);
  replaceTabData(spreadsheets.OPS_HR_ACTIVE, 'Staff', tabHeaders('Staff'), legacyStaff);
  replaceTabData(spreadsheets.OPS_HR_ACTIVE, 'Patient_Appointments', tabHeaders('Patient_Appointments'), sanitizedAppointments);
  replaceTabData(spreadsheets.OPS_HR_ACTIVE, 'Equipment_Rentals', tabHeaders('Equipment_Rentals'), rentalRows);
  replaceTabData(spreadsheets.OPS_HR_ACTIVE, 'Pricing_Matrix', tabHeaders('Pricing_Matrix'), pricingRows);
  replaceTabData(spreadsheets.OPS_HR_ACTIVE, 'Job_Applicants', tabHeaders('Job_Applicants'), legacyApplicants);
  replaceTabData(spreadsheets.OPS_HR_ACTIVE, 'Applicant_Docs_Index', tabHeaders('Applicant_Docs_Index'), applicantDocsIndexRows);
  replaceTabData(spreadsheets.OPS_HR_ACTIVE, 'Short_Links', tabHeaders('Short_Links'), []);

  // Step 9: Write Performance / Promo / Inventory / Ops Misc Vault_Index (06_Performance_Inventory_Promo)
  log('--- Migrating Domain 06: Performance, Inventory & Promo Vault_Index ---');
  const enrichedPerfMeta = Array.isArray(perfMetaParsed)
    ? [{ ...perfMetaObj, blobFileIds: perfBlobFileIds }]
    : { ...perfMetaObj, blobFileIds: perfBlobFileIds };

  const perfActionPlansRow = findLegacyStaffPrefRow('KS01_PERF_ACTION_PLANS');
  const promoOptoutRow = findLegacyScheduleRow('PMG_PROMO_OPTOUT_VAULT_KS01');
  const invRow = findLegacyScheduleRow('PMG_INVENTORY_REPLENISHMENT_VAULT_KS01');
  const opsMiscRow = findLegacyScheduleRow('PMG_OPS_MISC_VAULT_KS01');

  const enrichedPromoMeta = { ...promoPointer, driveFileId: promoBlobFileId };

  const vaultIndexRows = [
    [
      'KS01_PERF_META',
      'performance',
      perfBlobFileIds.core || '',
      '2.0',
      String(perfMetaRow?.[2] || migrationIso),
      String(perfMetaRow?.[3] || 'Pharmacist'),
      JSON.stringify(enrichedPerfMeta),
    ],
    [
      'KS01_PERF_ACTION_PLANS',
      'performance',
      '',
      '2.0',
      String(perfActionPlansRow?.[2] || migrationIso),
      String(perfActionPlansRow?.[3] || 'Pharmacist'),
      String(perfActionPlansRow?.[1] || '[]'),
    ],
    [
      'PMG_PROMO_BROADCAST_VAULT_KS01',
      'promo',
      promoBlobFileId,
      String(promoPointer.version || '2.1'),
      String(promoRow?.[3] || migrationIso),
      String(promoRow?.[4] || 'William'),
      JSON.stringify(enrichedPromoMeta),
    ],
    [
      'PMG_PROMO_OPTOUT_VAULT_KS01',
      'promo',
      '',
      '1.0',
      String(promoOptoutRow?.[3] || migrationIso),
      String(promoOptoutRow?.[4] || 'William'),
      String(promoOptoutRow?.[2] || '{}'),
    ],
    [
      'PMG_INVENTORY_REPLENISHMENT_VAULT_KS01',
      'inventory',
      '',
      '1.0',
      String(invRow?.[3] || migrationIso),
      String(invRow?.[4] || 'William Chai Yee Sian (Area Manager)'),
      String(invRow?.[2] || '{}'),
    ],
    [
      'PMG_OPS_MISC_VAULT_KS01',
      'ops_misc',
      '',
      '1.0',
      String(opsMiscRow?.[3] || migrationIso),
      String(opsMiscRow?.[4] || 'PMG Antigravity Cloud'),
      String(opsMiscRow?.[2] || '{}'),
    ],
  ];

  replaceTabData(
    spreadsheets.PERF_PROMO_ACTIVE,
    'Vault_Index',
    SPREADSHEET_SPECS.find((s) => s.key === 'PERF_PROMO_ACTIVE').tabs[0].headers,
    vaultIndexRows
  );

  // Step 10: Write PMG_DB_Registry (Registry 16 rows, Watermarks 3 rows, Tombstones 1 row)
  log('--- Populating PMG_DB_Registry (Registry, Watermarks, Tombstones) ---');
  const registryRows = [
    ['ROOT_FOLDER', 'FOLDER', folders.ROOT, 'PMG_KS01_Database', 'ALL', 'ACTIVE', migrationIso, 'Root database folder'],
    ['SYSTEM_FOLDER', 'FOLDER', folders.SYSTEM, '00_System', 'ALL', 'ACTIVE', migrationIso, 'System registry and barcode catalog'],
    ['BARCODE_CATALOG_FILE', 'DRIVE_FILE', barcodeCatalogFileId, 'PMG_DB_Barcode_Catalog.json', '2026_12', 'ACTIVE', migrationIso, 'Compact barcode lookup JSON (46,204 rows)'],
    ['EXPIRY_ACTIVE', 'SPREADSHEET', spreadsheets.EXPIRY_ACTIVE, 'PMG_DB_Stock_Expiry_Active', 'ACTIVE', 'ACTIVE', migrationIso, 'Active Stock Expiry (14 cols A-N) + Edits_Meta + Edits_Delta'],
    ['EXPIRY_ARCHIVE_2026', 'SPREADSHEET', spreadsheets.EXPIRY_ARCHIVE_2026, 'PMG_DB_Stock_Expiry_Archive_2026', '2026', 'ACTIVE', migrationIso, 'Archived Stock Expiry 2026 (16 cols A-P)'],
    ['SSJ_ACTIVE', 'SPREADSHEET', spreadsheets.SSJ_ACTIVE, 'PMG_DB_SSJ_Receiving_Active', 'ACTIVE', 'ACTIVE', migrationIso, 'Active SSJ Shipments, Lines (42 cols), Open HQ Issues, Barcode Queue'],
    ['SSJ_SHARDS_FOLDER', 'FOLDER', folders.SSJ_SHARDS, 'Shards', 'ALL', 'ACTIVE', migrationIso, 'Monthly SSJ Invoice Shards folder (12/year)'],
    ['SSJ_SHARD_2026_12', 'SPREADSHEET', spreadsheets.SSJ_SHARD_2026_12, 'PMG_DB_SSJ_Invoices_2026_12', '2026_12', 'ACTIVE', migrationIso, 'Monthly SSJ Invoice Shard for Dec 2026'],
    ['SSJ_ARCHIVE_2026', 'SPREADSHEET', spreadsheets.SSJ_ARCHIVE_2026, 'PMG_DB_SSJ_Receiving_Archive_2026', '2026', 'ACTIVE', migrationIso, 'Archived SSJ Receiving 2026'],
    ['RETURNS_ACTIVE', 'SPREADSHEET', spreadsheets.RETURNS_ACTIVE, 'PMG_DB_Returns_CN_Active', 'ACTIVE', 'ACTIVE', migrationIso, 'Active Returns/CN + Supplier_Contacts'],
    ['RETURNS_ARCHIVE_2026', 'SPREADSHEET', spreadsheets.RETURNS_ARCHIVE_2026, 'PMG_DB_Returns_CN_Archive_2026', '2026', 'ACTIVE', migrationIso, 'Archived Returns/CN 2026'],
    ['STOCK_COUNT_2026', 'SPREADSHEET', spreadsheets.STOCK_COUNT_2026, 'PMG_DB_Stock_Count_2026', '2026', 'ACTIVE', migrationIso, 'Monthly Stock Count 2026 (SystemQty visible / NOT blinded)'],
    ['STOCK_COUNT_ARCHIVE_2026', 'SPREADSHEET', spreadsheets.STOCK_COUNT_ARCHIVE_2026, 'PMG_DB_Stock_Count_Archive_2026', '2026', 'ACTIVE', migrationIso, 'Archived Stock Count 2026'],
    ['OPS_HR_ACTIVE', 'SPREADSHEET', spreadsheets.OPS_HR_ACTIVE, 'PMG_DB_Ops_Schedule_HR_Active', 'ACTIVE', 'ACTIVE', migrationIso, 'Schedule, Prefs, Staff, PDPA-clean Appointments, Rentals, Pricing, HR'],
    ['PERF_PROMO_ACTIVE', 'SPREADSHEET', spreadsheets.PERF_PROMO_ACTIVE, 'PMG_DB_Performance_Promo_Active', 'ACTIVE', 'ACTIVE', migrationIso, 'Vault_Index for Perf, Promo, Inventory, Ops Misc'],
    ['DRIVE_BLOBS_FOLDER', 'FOLDER', folders.DRIVE_BLOBS, 'Drive_Blobs', 'ALL', 'ACTIVE', migrationIso, 'Native Drive JSON & binary proof/applicant files'],
  ];

  const watermarkRows = [
    ['EXPIRY_ACTIVE', migrationIso, 3, migrationIso, expiryRec.archivedRows.length, 'M1 Migration'],
    ['SSJ_ACTIVE', migrationIso, 3, migrationIso, ssjTables.archivedLines.length, 'M1 Migration'],
    ['RETURNS_ACTIVE', migrationIso, 3, migrationIso, archivedReturnsRows.length, 'M1 Migration'],
  ];

  const regSpec = SPREADSHEET_SPECS.find((s) => s.key === 'REGISTRY');
  replaceTabData(spreadsheets.REGISTRY, 'Registry', regSpec.tabs[0].headers, registryRows);
  replaceTabData(spreadsheets.REGISTRY, 'Watermarks', regSpec.tabs[1].headers, watermarkRows);
  replaceTabData(spreadsheets.REGISTRY, 'Tombstones', regSpec.tabs[2].headers, ssjTables.tombstones);

  // Step 11: Final Hard Check — Legacy Spreadsheets MUST Be 100% Untouched!
  const afterLegacy = captureLegacyBaseline();
  if (afterLegacy.legacy1.modifiedTime !== beforeLegacy.legacy1.modifiedTime) {
    throw new Error(
      `CRITICAL FAILURE: Legacy 1 modifiedTime changed! Before=${beforeLegacy.legacy1.modifiedTime}, After=${afterLegacy.legacy1.modifiedTime}`
    );
  }
  if (afterLegacy.legacy2.modifiedTime !== beforeLegacy.legacy2.modifiedTime) {
    throw new Error(
      `CRITICAL FAILURE: Legacy 2 modifiedTime changed! Before=${beforeLegacy.legacy2.modifiedTime}, After=${afterLegacy.legacy2.modifiedTime}`
    );
  }

  // Write migration manifest to /tmp for verification script & reporting
  const manifest = {
    migrationIso,
    registrySpreadsheetId: spreadsheets.REGISTRY,
    barcodeCatalogFileId,
    folders,
    spreadsheets,
    legacyBaseline: {
      before: beforeLegacy,
      after: afterLegacy,
      untouchedVerified: true,
    },
    metrics: {
      barcodeCatalog: {
        totalRows: barcodeCatalog.totalRows,
        uniqueBarcodes: barcodeCatalog.uniqueBarcodes,
        uniqueBaseCodes: barcodeCatalog.uniqueBaseCodes,
        uniqueFullCodes: barcodeCatalog.uniqueFullCodes,
      },
      expiry: expiryRec.stats,
      ssj: {
        activeShipments: ssjTables.activeShipments.length,
        activeLines: ssjTables.activeLines.length,
        archivedShipments: ssjTables.archivedShipments.length,
        archivedLines: ssjTables.archivedLines.length,
        shard2026_12Lines: ssjTables.shardLines2026_12.length,
        openHqIssues: ssjTables.openHqIssues.length,
        tombstones: ssjTables.tombstones.length,
      },
      returns: {
        totalMerged: mergedReturns.length,
        activeCount: activeReturnsRows.length,
        archivedCount: archivedReturnsRows.length,
        supplierContacts: supplierContactRows.length,
        proofsUploaded: referencedProofDocIds.length,
      },
      opsHr: {
        pharmacistScheduleRows: 1,
        pharmacistScheduleJsonLength: sanitizedJsonLength,
        staffPreferencesRows: opsStaffPrefsRows.length,
        branchesRows: legacyBranches.length,
        staffRows: legacyStaff.length,
        patientAppointmentsRows: sanitizedAppointments.length,
        patientAppointmentsNricMatches: 0,
        equipmentRentalsRows: rentalRows.length,
        pricingMatrixRows: pricingRows.length,
        jobApplicantsRows: legacyApplicants.length,
        applicantDocsIndexRows: applicantDocsIndexRows.length,
      },
      perfPromo: {
        vaultIndexRows: vaultIndexRows.length,
        perfBlobs: perfDocRefs.length,
        promoBlobs: promoBlobFileId ? 1 : 0,
        doProofBlobs: referencedProofDocIds.length,
        applicantBlobs: appDocMetas.length,
        totalDriveBlobs: applicantDocsIndexRows.length,
      },
    },
  };

  fs.writeFileSync(opts.manifestOut, JSON.stringify(manifest, null, 2), 'utf8');
  log('====================================================================');
  log('M1 PROVISIONING & ZERO-DOWNTIME MIGRATION COMPLETE!');
  log(`PMG_DB_REGISTRY_ID: ${spreadsheets.REGISTRY}`);
  log(`Legacy 1 (${LEGACY_RYMNET_ID}) modifiedTime UNTOUCHED: ${afterLegacy.legacy1.modifiedTime}`);
  log(`Legacy 2 (${LEGACY_EXPIRY_ID}) modifiedTime UNTOUCHED: ${afterLegacy.legacy2.modifiedTime}`);
  log(`Manifest written to: ${opts.manifestOut}`);
  log('====================================================================');
}

module.exports = {
  LEGACY_RYMNET_ID,
  LEGACY_EXPIRY_ID,
  LEGACY_READONLY_IDS,
  FOLDER_SPECS,
  SPREADSHEET_SPECS,
  assertNotLegacyId,
  colToLetter,
  quoteSheet,
  parseCsvRfc4180,
  parseUomPackSize,
  buildBarcodeCatalogFromCsv,
  normalizeBranchCode,
  normalizeProductCode,
  extractBaseProductCode,
  normalizeProductDesc,
  normalizeBatchNumber,
  stripLeadingZerosNumeric,
  canonicalExpiryDDMMYYYY,
  buildCanonicalItemKey,
  formatMalaysian011Phone,
  scrubNricFromText,
  scrubClinicalAppointmentNote,
  reconcileStockExpiry,
};

if (require.main === module) {
  try {
    main();
  } catch (err) {
    console.error(`[M1 FATAL] ${err.stack || err.message}`);
    process.exit(1);
  }
}
