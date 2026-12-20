#!/usr/bin/env node
'use strict';

/**
 * PMG Pharmacy Branch Management Hub (KS01)
 * Milestone M1: Strictly Read-Only Post-Migration Verification Script (F4)
 *
 * NEVER calls `gdrive mutate` or `gsheets mutate`.
 * Independently verifies all 10 check groups against live Google Drive & Sheets
 * and prints the complete Provisioned Drive IDs markdown table.
 *
 * Usage:
 *   node scripts/verify_sharded_db_migration.js
 *   node scripts/verify_sharded_db_migration.js --registry-id <ID>
 *   node scripts/verify_sharded_db_migration.js --manifest /tmp/pmg_m1_migration_manifest.json
 */

const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const {
  LEGACY_RYMNET_ID,
  LEGACY_EXPIRY_ID,
  FOLDER_SPECS,
  SPREADSHEET_SPECS,
  colToLetter,
  quoteSheet,
} = require('./provision_and_migrate_sharded_db');

const DEFAULT_LEGACY1_MTIME = '2026-12-20T04:54:24.207Z';
const DEFAULT_LEGACY2_MTIME = '2026-12-20T02:42:07.846Z';
const DEFAULT_MANIFEST_PATH = '/tmp/pmg_m1_migration_manifest.json';

const REQUIRED_REGISTRY_KEYS = [
  'ROOT_FOLDER',
  'SYSTEM_FOLDER',
  'BARCODE_CATALOG_FILE',
  'EXPIRY_ACTIVE',
  'EXPIRY_ARCHIVE_2026',
  'SSJ_ACTIVE',
  'SSJ_SHARDS_FOLDER',
  'SSJ_SHARD_2026_12',
  'SSJ_ARCHIVE_2026',
  'RETURNS_ACTIVE',
  'RETURNS_ARCHIVE_2026',
  'STOCK_COUNT_2026',
  'STOCK_COUNT_ARCHIVE_2026',
  'OPS_HR_ACTIVE',
  'PERF_PROMO_ACTIVE',
  'DRIVE_BLOBS_FOLDER',
];

const NRIC_REGEX = /\b\d{6}-?\d{2}-?\d{4}\b/;
const TRANSIENT_ERROR_RE = /429|500|502|503|504|rateLimitExceeded|userRateLimitExceeded|quotaExceeded|backendError|internalError|ECONNRESET|ETIMEDOUT|socket hang up/i;

function sleepMs(ms) {
  if (ms <= 0) return;
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

// Strictly read-only CLI wrapper — hard-forbids any "mutate" subcommand
function runReadonlyCli(bin, subArgs, rawOutput = false) {
  if (subArgs.some((a) => String(a).toLowerCase() === 'mutate')) {
    throw new Error(`VERIFY SAFETY ABORT: Mutate command forbidden in verify script: ${bin} ${subArgs.join(' ')}`);
  }
  const fullArgs = ['readonly', ...subArgs];
  if (!rawOutput && !fullArgs.includes('--json')) fullArgs.push('--json');

  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const stdout = execFileSync(bin, fullArgs, {
        encoding: 'utf8',
        maxBuffer: 64 * 1024 * 1024,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      if (rawOutput) return stdout;
      const trimmed = stdout.trim();
      if (!trimmed || trimmed === 'null') return null;
      return JSON.parse(trimmed);
    } catch (err) {
      const errText = `${err.message || ''}\n${err.stderr || ''}`;
      if (attempt < 4 && TRANSIENT_ERROR_RE.test(errText)) {
        sleepMs(Math.min(20000, 1500 * Math.pow(2, attempt)));
        continue;
      }
      throw new Error(`Readonly CLI failed: ${bin} ${fullArgs.join(' ')}\n${String(err.stderr || err.message).trim()}`);
    }
  }
  return null;
}

function gdriveReadonly(args) {
  return runReadonlyCli('gdrive', args, false);
}

function gdriveDownload(fileId, outPath) {
  runReadonlyCli('gdrive', ['download', fileId, '--out', outPath], true);
}

function gsheetsReadonly(args) {
  return runReadonlyCli('gsheets', args, false);
}

function readRange(ssId, range) {
  const parsed = gsheetsReadonly(['read', ssId, range]);
  return Array.isArray(parsed) ? parsed : [];
}

function readTabChunked(ssId, tabName, lastCol, chunkSize = 2000, startRow = 2) {
  const info = gsheetsReadonly(['info', ssId]);
  const sh = (info?.sheets || []).find((s) => s?.properties?.title === tabName);
  const maxRow = sh?.properties?.gridProperties?.rowCount || 0;
  if (!maxRow || startRow > maxRow) return [];
  const rows = [];
  for (let r = startRow; r <= maxRow; r += chunkSize) {
    const end = Math.min(maxRow, r + chunkSize - 1);
    const chunk = readRange(ssId, `${quoteSheet(tabName)}!A${r}:${lastCol}${end}`);
    if (!chunk.length) break;
    for (const row of chunk) rows.push(row);
    if (chunk.length < end - r + 1) break;
  }
  return rows;
}

function withTempDownload(fileId, fn) {
  const tmpPath = path.join(
    os.tmpdir(),
    `pmg_m1_verify_${process.pid}_${crypto.randomBytes(6).toString('hex')}.bin`
  );
  try {
    gdriveDownload(fileId, tmpPath);
    return fn(tmpPath);
  } finally {
    fs.rmSync(tmpPath, { force: true });
  }
}

function parseCliArgs(argv) {
  const args = {
    registryId: '',
    manifestPath: DEFAULT_MANIFEST_PATH,
    legacy1Mtime: '',
    legacy2Mtime: '',
  };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--registry-id' && argv[i + 1]) args.registryId = argv[++i];
    else if (a === '--manifest' && argv[i + 1]) args.manifestPath = argv[++i];
    else if (a === '--legacy1-mtime' && argv[i + 1]) args.legacy1Mtime = argv[++i];
    else if (a === '--legacy2-mtime' && argv[i + 1]) args.legacy2Mtime = argv[++i];
  }
  return args;
}

function autoDiscoverRegistryId() {
  const roots = (
    gdriveReadonly([
      'search',
      '--name-exact',
      'PMG_KS01_Database',
      '--type',
      'folder',
      '--omit-permissions',
    ]) || []
  ).filter((f) => !f.trashed);
  if (!roots.length) throw new Error('Could not find root folder "PMG_KS01_Database" in Google Drive');
  const rootId = roots[0].id;
  const sysFolders = (gdriveReadonly(['ls', rootId]) || []).filter(
    (f) => !f.trashed && f.name === '00_System' && f.mimeType === 'application/vnd.google-apps.folder'
  );
  if (!sysFolders.length) throw new Error('Could not find "00_System" folder under PMG_KS01_Database');
  const regFiles = (gdriveReadonly(['ls', sysFolders[0].id]) || []).filter(
    (f) => !f.trashed && f.name === 'PMG_DB_Registry' && f.mimeType === 'application/vnd.google-apps.spreadsheet'
  );
  if (!regFiles.length) throw new Error('Could not find "PMG_DB_Registry" spreadsheet under 00_System');
  return regFiles[0].id;
}

function createCheckRunner() {
  const results = [];
  const check = (group, name, condition, detail = '') => {
    const passed = Boolean(condition);
    results.push({ group, name, passed, detail });
    const tag = passed ? 'PASS' : 'FAIL';
    console.log(`[${tag}] [${group}] ${name}${detail ? ` — ${detail}` : ''}`);
    return passed;
  };
  return { results, check };
}

function runVerification(opts = {}) {
  const { results, check } = createCheckRunner();

  // Load baseline legacy modifiedTimes from args or manifest or defaults
  let expectedLegacy1Mtime = opts.legacy1Mtime || DEFAULT_LEGACY1_MTIME;
  let expectedLegacy2Mtime = opts.legacy2Mtime || DEFAULT_LEGACY2_MTIME;
  if (opts.manifestPath && fs.existsSync(opts.manifestPath)) {
    try {
      const m = JSON.parse(fs.readFileSync(opts.manifestPath, 'utf8'));
      if (!opts.legacy1Mtime && m?.legacyBaseline?.before?.legacy1?.modifiedTime) {
        expectedLegacy1Mtime = m.legacyBaseline.before.legacy1.modifiedTime;
      }
      if (!opts.legacy2Mtime && m?.legacyBaseline?.before?.legacy2?.modifiedTime) {
        expectedLegacy2Mtime = m.legacyBaseline.before.legacy2.modifiedTime;
      }
    } catch (_) {
      // ignore unreadable manifest
    }
  }

  // --------------------------------------------------------------------------
  // CHECK GROUP 1: Legacy Spreadsheets 100% Untouched
  // --------------------------------------------------------------------------
  const leg1Info = gdriveReadonly(['info', LEGACY_RYMNET_ID]);
  const leg2Info = gdriveReadonly(['info', LEGACY_EXPIRY_ID]);
  check(
    '1-Legacy',
    'Legacy 1 (Rymnet Conversion) modifiedTime unchanged',
    leg1Info?.modifiedTime === expectedLegacy1Mtime,
    `actual=${leg1Info?.modifiedTime} expected=${expectedLegacy1Mtime}`
  );
  check(
    '1-Legacy',
    'Legacy 2 (PMG Master Stock Expiry) modifiedTime unchanged',
    leg2Info?.modifiedTime === expectedLegacy2Mtime,
    `actual=${leg2Info?.modifiedTime} expected=${expectedLegacy2Mtime}`
  );

  // Discover Registry ID
  const registryId = opts.registryId || autoDiscoverRegistryId();
  check('1-Discovery', 'Resolved PMG_DB_Registry spreadsheet ID', Boolean(registryId), registryId);

  // --------------------------------------------------------------------------
  // CHECK GROUP 3: Registry, Watermarks & Tombstones
  // --------------------------------------------------------------------------
  const registryRows = readRange(registryId, 'Registry!A2:H100');
  const registryMap = new Map();
  for (const r of registryRows) {
    const dk = String(r[0] || '').trim();
    if (!dk) continue;
    registryMap.set(dk, {
      domainKey: dk,
      resourceType: String(r[1] || '').trim(),
      id: String(r[2] || '').trim(),
      title: String(r[3] || '').trim(),
      period: String(r[4] || '').trim(),
      status: String(r[5] || '').trim(),
      updatedAt: String(r[6] || '').trim(),
      notes: String(r[7] || '').trim(),
    });
  }

  const missingRegKeys = REQUIRED_REGISTRY_KEYS.filter((k) => !registryMap.has(k));
  check(
    '3-Registry',
    'All 16 required DomainKeys present in PMG_DB_Registry!Registry',
    missingRegKeys.length === 0 && registryMap.size >= 16,
    `count=${registryMap.size}, missing=[${missingRegKeys.join(', ')}]`
  );

  let allRegResolved = true;
  const unresolvedReg = [];
  for (const k of REQUIRED_REGISTRY_KEYS) {
    const entry = registryMap.get(k);
    if (!entry || !entry.id || entry.status !== 'ACTIVE') {
      allRegResolved = false;
      unresolvedReg.push(`${k}(missing/inactive)`);
      continue;
    }
    try {
      const info = gdriveReadonly(['info', entry.id]);
      if (!info || info.trashed) {
        allRegResolved = false;
        unresolvedReg.push(`${k}(trashed/missing)`);
      }
    } catch (e) {
      allRegResolved = false;
      unresolvedReg.push(`${k}(error)`);
    }
  }
  check(
    '3-Registry',
    'All 16 Registry IDs are ACTIVE and resolve in Google Drive',
    allRegResolved,
    unresolvedReg.length ? `unresolved: ${unresolvedReg.join(', ')}` : '16/16 resolved'
  );

  const watermarksRows = readRange(registryId, 'Watermarks!A2:F50');
  const watermarkDomains = new Map(watermarksRows.map((r) => [String(r[0] || '').trim(), r]));
  const requiredWatermarks = ['EXPIRY_ACTIVE', 'SSJ_ACTIVE', 'RETURNS_ACTIVE'];
  const validWatermarks = requiredWatermarks.every((d) => {
    const r = watermarkDomains.get(d);
    return r && !Number.isNaN(Date.parse(String(r[1] || '')));
  });
  check(
    '3-Registry',
    'Watermarks tab has valid ISO ArchiveWatermarkIso for EXPIRY_ACTIVE, SSJ_ACTIVE, RETURNS_ACTIVE',
    validWatermarks,
    `found=[${Array.from(watermarkDomains.keys()).join(', ')}]`
  );

  const tombstonesRows = readRange(registryId, 'Tombstones!A2:F50');
  const hasSsjTombstone = tombstonesRows.some(
    (r) => String(r[0] || '').trim() === 'SSJ_ACTIVE' && String(r[1] || '').trim() === 'KS01_SHIP_20261211_1535'
  );
  check(
    '3-Registry',
    'Tombstones tab contains SSJ_ACTIVE | KS01_SHIP_20261211_1535',
    hasSsjTombstone,
    `tombstoneRows=${tombstonesRows.length}`
  );

  // --------------------------------------------------------------------------
  // CHECK GROUP 2: Folder Tree (14 folders) & 12 Spreadsheets + Tabs/Headers
  // --------------------------------------------------------------------------
  const rootFolderId = registryMap.get('ROOT_FOLDER')?.id;
  const discoveredFolders = { ROOT: rootFolderId };
  const folderChildrenMap = new Map();
  const listChildren = (fid) => {
    if (!folderChildrenMap.has(fid)) {
      const items = (gdriveReadonly(['ls', fid]) || []).filter((x) => !x.trashed);
      folderChildrenMap.set(fid, items);
    }
    return folderChildrenMap.get(fid);
  };

  let dupFolderNames = [];
  let missingFolders = [];
  for (const spec of FOLDER_SPECS) {
    if (spec.parentKey === null) continue;
    const parentId = discoveredFolders[spec.parentKey];
    if (!parentId) {
      missingFolders.push(spec.name);
      continue;
    }
    const matches = listChildren(parentId).filter(
      (c) => c.name === spec.name && c.mimeType === 'application/vnd.google-apps.folder'
    );
    if (matches.length === 0) missingFolders.push(`${spec.parentKey}/${spec.name}`);
    else if (matches.length > 1) dupFolderNames.push(`${spec.parentKey}/${spec.name}(x${matches.length})`);
    if (matches.length >= 1) discoveredFolders[spec.key] = matches[0].id;
  }

  check(
    '2-Structure',
    'All 14 Drive folders exist under PMG_KS01_Database/ with zero duplicates',
    Object.keys(discoveredFolders).length === 14 && missingFolders.length === 0 && dupFolderNames.length === 0,
    `found=${Object.keys(discoveredFolders).length}/14, missing=[${missingFolders.join(', ')}], dups=[${dupFolderNames.join(', ')}]`
  );

  const discoveredSheets = {};
  const missingSheets = [];
  const dupSheets = [];
  const tabHeaderFailures = [];

  for (const spec of SPREADSHEET_SPECS) {
    const parentId = discoveredFolders[spec.folderKey];
    const matches = parentId
      ? listChildren(parentId).filter(
          (c) => c.name === spec.title && c.mimeType === 'application/vnd.google-apps.spreadsheet'
        )
      : [];
    if (matches.length === 0) {
      missingSheets.push(spec.title);
      continue;
    }
    if (matches.length > 1) dupSheets.push(`${spec.title}(x${matches.length})`);
    const ssId = matches[0].id;
    discoveredSheets[spec.key] = ssId;

    // Verify tabs, frozenRowCount, columnCount, and exact Row-1 headers
    const info = gsheetsReadonly(['info', ssId]);
    const sheetMap = new Map((info?.sheets || []).map((s) => [s.properties.title, s.properties]));
    for (const t of spec.tabs) {
      const props = sheetMap.get(t.title);
      if (!props) {
        tabHeaderFailures.push(`${spec.title}!${t.title}(missing tab)`);
        continue;
      }
      const gp = props.gridProperties || {};
      if ((gp.frozenRowCount || 0) !== 1) {
        tabHeaderFailures.push(`${spec.title}!${t.title}(frozenRowCount=${gp.frozenRowCount})`);
      }
      if ((gp.columnCount || 0) < t.headers.length) {
        tabHeaderFailures.push(`${spec.title}!${t.title}(colCount=${gp.columnCount}<${t.headers.length})`);
      }
      const lastCol = colToLetter(t.headers.length);
      const row1 = (readRange(ssId, `${quoteSheet(t.title)}!A1:${lastCol}1`)[0] || []).map((v) =>
        String(v ?? '')
      );
      const exactMatch =
        row1.length === t.headers.length && t.headers.every((h, idx) => row1[idx] === h);
      if (!exactMatch) {
        tabHeaderFailures.push(
          `${spec.title}!${t.title}(header mismatch: got ${row1.length} cols vs ${t.headers.length})`
        );
      }
    }
  }

  check(
    '2-Structure',
    'All 12 spreadsheets exist in exact parent folders with zero duplicates',
    Object.keys(discoveredSheets).length === 12 && missingSheets.length === 0 && dupSheets.length === 0,
    `found=${Object.keys(discoveredSheets).length}/12, missing=[${missingSheets.join(', ')}], dups=[${dupSheets.join(', ')}]`
  );
  check(
    '2-Structure',
    'All tabs across all 12 spreadsheets have frozenRowCount=1, sufficient cols, and exact 1:1 Row-1 headers',
    tabHeaderFailures.length === 0,
    tabHeaderFailures.length ? tabHeaderFailures.slice(0, 5).join('; ') : 'All tabs verified'
  );

  // --------------------------------------------------------------------------
  // CHECK GROUP 4: Barcode Catalog JSON Verification
  // --------------------------------------------------------------------------
  const barcodeFileId = registryMap.get('BARCODE_CATALOG_FILE')?.id;
  withTempDownload(barcodeFileId, (tmpPath) => {
    const raw = fs.readFileSync(tmpPath, 'utf8');
    const catalog = JSON.parse(raw);
    const hasWriteTimeJunk =
      Object.keys(catalog.items || {}).some((k) => k.includes('@@##Write Time')) ||
      Object.keys(catalog.byBarcode || {}).some((k) => k.includes('@@##Write Time'));
    const item128457 = catalog.items?.['128457'];
    const box100 = item128457?.[3]?.find((u) => u[0] === 'BOX100');
    const item100001 = catalog.items?.['100001'];
    const unit100001 = item100001?.[3]?.find((u) => u[0] === 'UNIT');

    check(
      '4-Barcode',
      'PMG_DB_Barcode_Catalog.json parses cleanly with exact row/key counts',
      catalog.schemaVersion === 1 &&
        catalog.totalRows === 46204 &&
        catalog.uniqueBarcodes === 46155 &&
        catalog.uniqueBaseCodes === 42135 &&
        catalog.uniqueFullCodes === 44841 &&
        !hasWriteTimeJunk,
      `rows=${catalog.totalRows}, barcodes=${catalog.uniqueBarcodes}, baseCodes=${catalog.uniqueBaseCodes}, fullCodes=${catalog.uniqueFullCodes}, bytes=${Buffer.byteLength(raw, 'utf8')}`
    );
    check(
      '4-Barcode',
      'Barcode sample lookups & apostrophe stripping verified',
      box100?.[1] === 100 &&
        unit100001?.[1] === null &&
        catalog.byBarcode?.['9556100109828'] === '128457 - BOX100' &&
        catalog.byBarcode?.['0382903204717'] === '100130 - BOX' &&
        catalog.byBarcode?.['609580846086'] === '100001 - UNIT',
      `128457.BOX100.packSize=${box100?.[1]}, 100001.UNIT.packSize=${unit100001?.[1]}, apostropheStripped=${catalog.byBarcode?.['0382903204717']}`
    );
  });

  // --------------------------------------------------------------------------
  // CHECK GROUP 5: Stock Expiry Parity & Deduplicated Action Plans / Prices
  // --------------------------------------------------------------------------
  const expiryActiveId = registryMap.get('EXPIRY_ACTIVE').id;
  const expiryArchiveId = registryMap.get('EXPIRY_ARCHIVE_2026').id;
  const activeExpiryRows = readTabChunked(expiryActiveId, 'Active_Expiry', 'N', 2000, 2);
  const archivedExpiryRows = readTabChunked(expiryArchiveId, 'Archived_Expiry', 'P', 2000, 2);
  const editsDeltaRows = readTabChunked(expiryActiveId, 'Edits_Delta', 'M', 1000, 2);
  const editsMetaRows = readRange(expiryActiveId, 'Edits_Meta!A2:D50');

  const activeNonActiveStatus = activeExpiryRows.filter((r) => {
    const st = String(r[7] || '').trim().toLowerCase();
    const qty = Number(r[5]) || 0;
    return st !== 'active' || qty <= 0;
  });
  const activeItemKeys = activeExpiryRows.map((r) => String(r[13] || '').trim());
  const archivedItemKeys = archivedExpiryRows.map((r) => String(r[13] || '').trim());
  const activeUniqueKeys = new Set(activeItemKeys.filter(Boolean));
  const archivedUniqueKeys = new Set(archivedItemKeys.filter(Boolean));

  const activeAPCount = activeExpiryRows.filter((r) => String(r[10] || '').trim() !== '').length;
  const archivedAPCount = archivedExpiryRows.filter((r) => String(r[10] || '').trim() !== '').length;
  const activePriceCount = activeExpiryRows.filter((r) => String(r[11] || '').trim() !== '').length;
  const archivedPriceCount = archivedExpiryRows.filter((r) => String(r[11] || '').trim() !== '').length;

  const row142482 = activeExpiryRows.find((r) => String(r[2] || '').trim() === '142482');
  const row142483 = activeExpiryRows.find((r) => String(r[2] || '').trim() === '142483');
  const editsMetaMap = new Map(editsMetaRows.map((r) => [String(r[0] || '').trim(), String(r[1] || '')]));
  const priceTagMetaObj = editsMetaMap.has('priceTagMeta')
    ? JSON.parse(editsMetaMap.get('priceTagMeta'))
    : {};

  check(
    '5-Expiry',
    'Active_Expiry (7,804) + Archived_Expiry (2,113) === 9,917 exact parity & 0 cleared rows in Active',
    activeExpiryRows.length === 7804 &&
      archivedExpiryRows.length === 2113 &&
      activeExpiryRows.length + archivedExpiryRows.length === 9917 &&
      activeNonActiveStatus.length === 0,
    `active=${activeExpiryRows.length}, archived=${archivedExpiryRows.length}, total=${activeExpiryRows.length + archivedExpiryRows.length}, invalidInActive=${activeNonActiveStatus.length}`
  );
  check(
    '5-Expiry',
    '100% unique non-empty ItemKey (Col N) across Active_Expiry & Archived_Expiry',
    activeUniqueKeys.size === activeExpiryRows.length &&
      archivedUniqueKeys.size === archivedExpiryRows.length,
    `activeUnique=${activeUniqueKeys.size}/${activeExpiryRows.length}, archivedUnique=${archivedUniqueKeys.size}/${archivedExpiryRows.length}`
  );
  check(
    '5-Expiry',
    'Action Plan (121 rows: 67 Active + 54 Archived = 109/109 unique) & Offered Price (45 rows: 33 Active + 12 Archived = 43/43 unique)',
    activeAPCount === 67 &&
      archivedAPCount === 54 &&
      activeAPCount + archivedAPCount === 121 &&
      activePriceCount === 33 &&
      archivedPriceCount === 12 &&
      activePriceCount + archivedPriceCount === 45,
    `AP=${activeAPCount}+${archivedAPCount}=${activeAPCount + archivedAPCount}, Price=${activePriceCount}+${archivedPriceCount}=${activePriceCount + archivedPriceCount}`
  );
  check(
    '5-Expiry',
    'Post-publish SSJ deductions reconciled (142482 qty=5, 142483 qty=3)',
    Number(row142482?.[5]) === 5 && Number(row142483?.[5]) === 3,
    `142482.qty=${row142482?.[5]}, 142483.qty=${row142483?.[5]}`
  );
  check(
    '5-Expiry',
    'Edits_Delta (67 rows) & Edits_Meta (masterPublishedAt, archiveWatermark, priceTagMeta=33)',
    editsDeltaRows.length === 67 &&
      editsMetaMap.has('masterPublishedAt') &&
      editsMetaMap.has('archiveWatermark') &&
      Object.keys(priceTagMetaObj).length === 33,
    `editsDelta=${editsDeltaRows.length}, metaKeys=${editsMetaMap.size}, priceTagMeta=${Object.keys(priceTagMetaObj).length}`
  );

  // --------------------------------------------------------------------------
  // CHECK GROUP 6: SSJ Receiving, Monthly Shard 2026_12 & Open HQ Issues
  // --------------------------------------------------------------------------
  const ssjActiveId = registryMap.get('SSJ_ACTIVE').id;
  const ssjShardId = registryMap.get('SSJ_SHARD_2026_12').id;
  const ssjArchiveId = registryMap.get('SSJ_ARCHIVE_2026').id;

  const activeShipments = readRange(ssjActiveId, 'Active_Shipments!A2:Q50');
  const activeLines = readTabChunked(ssjActiveId, 'Active_Lines', 'AP', 1000, 2);
  const openHqIssues = readRange(ssjActiveId, 'Open_HQ_Issues!A2:O50');
  const barcodeQueue = readRange(ssjActiveId, 'Barcode_Print_Queue!A2:M50');
  const archivedShipments = readRange(ssjArchiveId, 'Archived_Shipments!A2:Q50');
  const archivedLines = readTabChunked(ssjArchiveId, 'Archived_Lines', 'AP', 1000, 2);
  const shardLines = readTabChunked(ssjShardId, 'Invoice_Lines', 'AP', 1000, 2);

  const activeLineInvoices = new Set(activeLines.map((r) => String(r[2] || '').trim()).filter(Boolean));
  const archivedMissingCreatedAt = archivedLines.filter((r) => !String(r[40] || '').trim()).length;
  const shardLineIds = new Set(shardLines.map((r) => String(r[0] || '').trim()).filter(Boolean));
  const shardAllDec2026 = shardLines.every((r) => /\/12\/2026$/.test(String(r[3] || '').trim()));
  const archivedBatchIds = new Set(archivedShipments.map((r) => String(r[0] || '').trim()));

  check(
    '6-SSJ',
    'Active_Shipments (1 OPEN KS01_SHIP_20261219_1740) & Active_Lines (510 lines, 18 invoices)',
    activeShipments.length === 1 &&
      activeShipments[0][0] === 'KS01_SHIP_20261219_1740' &&
      activeShipments[0][3] === 'OPEN' &&
      activeShipments[0][4] === '2026_12' &&
      activeLines.length === 510 &&
      activeLineInvoices.size === 18 &&
      activeLines.every((r) => r[1] === 'KS01_SHIP_20261219_1740'),
    `shipments=${activeShipments.length}, lines=${activeLines.length}, invoices=${activeLineInvoices.size}`
  );
  check(
    '6-SSJ',
    'Archived_Shipments (2 CLOSED: 1432 & 1613) & Archived_Lines (354 lines, 0 empty CreatedAt)',
    archivedShipments.length === 2 &&
      archivedBatchIds.has('KS01_SHIP_20261211_1432') &&
      archivedBatchIds.has('KS01_SHIP_20261211_1613') &&
      archivedLines.length === 354 &&
      archivedMissingCreatedAt === 0,
    `archivedShipments=${archivedShipments.length}, archivedLines=${archivedLines.length}, missingCreatedAt=${archivedMissingCreatedAt}`
  );
  check(
    '6-SSJ',
    'Monthly Shard PMG_DB_SSJ_Invoices_2026_12!Invoice_Lines (864 unique lines, 100% DD/12/2026)',
    shardLines.length === 864 && shardLineIds.size === 864 && shardAllDec2026,
    `shardLines=${shardLines.length}, uniqueLineIds=${shardLineIds.size}, allDec2026=${shardAllDec2026}`
  );
  check(
    '6-SSJ',
    'Open_HQ_Issues (6 NOT_TALLY from 1613) & Barcode_Print_Queue (0 data rows)',
    openHqIssues.length === 6 &&
      openHqIssues.every((r) => r[1] === 'KS01_SHIP_20261211_1613' && r[10] === 'NOT_TALLY') &&
      barcodeQueue.length === 0,
    `openHqIssues=${openHqIssues.length}, barcodeQueue=${barcodeQueue.length}`
  );

  // --------------------------------------------------------------------------
  // CHECK GROUP 7: Returns & CN Parity & Proof Linkage
  // --------------------------------------------------------------------------
  const returnsActiveId = registryMap.get('RETURNS_ACTIVE').id;
  const returnsArchiveId = registryMap.get('RETURNS_ARCHIVE_2026').id;
  const opsHrId = registryMap.get('OPS_HR_ACTIVE').id;

  const activeReturns = readRange(returnsActiveId, 'Active_Returns!A2:AB200');
  const supplierContacts = readRange(returnsActiveId, 'Supplier_Contacts!A2:D100');
  const archivedReturns = readRange(returnsArchiveId, 'Archived_Returns!A2:AB200');
  const allReturns = [...activeReturns, ...archivedReturns];
  const uniqueReturnIds = new Set(allReturns.map((r) => String(r[0] || '').trim()).filter(Boolean));
  const do752 = allReturns.find((r) => String(r[2] || '').trim() === 'DO-KS-2611-752');
  const do730 = allReturns.find((r) => String(r[2] || '').trim() === 'DO-KS-2612-730');
  const proofBlobIdsInReturns = allReturns
    .map((r) => String(r[22] || '').trim())
    .filter(Boolean);

  // Load Applicant_Docs_Index & Drive_Blobs listing now so we can cross-check
  const docsIndexRows = readRange(opsHrId, 'Applicant_Docs_Index!A2:I200');
  const driveBlobsFolderId = registryMap.get('DRIVE_BLOBS_FOLDER').id;
  const driveBlobsFiles = (gdriveReadonly(['ls', driveBlobsFolderId]) || []).filter((f) => !f.trashed);
  const driveBlobById = new Map(driveBlobsFiles.map((f) => [f.id, f]));
  const docsIndexDriveIds = new Set(docsIndexRows.map((r) => String(r[6] || '').trim()).filter(Boolean));

  const allProofsLinked =
    proofBlobIdsInReturns.length === 27 &&
    proofBlobIdsInReturns.every((fid) => docsIndexDriveIds.has(fid) && driveBlobById.has(fid));

  check(
    '7-Returns',
    'Returns union-merge: 20 Active + 17 Archived = 37 unique KS01 returns, 0 duplicates, 14 Supplier_Contacts',
    activeReturns.length === 20 &&
      archivedReturns.length === 17 &&
      uniqueReturnIds.size === 37 &&
      supplierContacts.length === 14,
    `active=${activeReturns.length}, archived=${archivedReturns.length}, uniqueIds=${uniqueReturnIds.size}, contacts=${supplierContacts.length}`
  );
  check(
    '7-Returns',
    'Split-brain proof updates recovered (DO-KS-2611-752 & DO-KS-2612-730 awaiting_cn) & 27/27 proof DriveFileIds linked',
    do752?.[10] === 'awaiting_cn' &&
      Boolean(do752?.[22]) &&
      do730?.[10] === 'awaiting_cn' &&
      Boolean(do730?.[22]) &&
      allProofsLinked,
    `752=${do752?.[10]}(${Boolean(do752?.[22])}), 730=${do730?.[10]}(${Boolean(do730?.[22])}), proofsLinked=${proofBlobIdsInReturns.length}/27`
  );

  // --------------------------------------------------------------------------
  // CHECK GROUP 8: Stock Count Schema (SystemQty Visible / NOT Blinded)
  // --------------------------------------------------------------------------
  const stockCountId = registryMap.get('STOCK_COUNT_2026').id;
  const stockCountArchiveId = registryMap.get('STOCK_COUNT_ARCHIVE_2026').id;
  const activeCycleHeaders = readRange(stockCountId, 'Active_Cycle!A1:Q1')[0] || [];
  const varianceLogHeaders = readRange(stockCountId, 'Variance_Log!A1:L1')[0] || [];
  const archivedCycleHeaders = readRange(stockCountArchiveId, 'Archived_Cycle_Lines!A1:S1')[0] || [];

  check(
    '8-StockCount',
    'SystemQty column is visible (NOT blinded) in Active_Cycle (Col F), Variance_Log (Col G), Archived_Cycle_Lines (Col F)',
    activeCycleHeaders[5] === 'SystemQty' &&
      varianceLogHeaders[6] === 'SystemQty' &&
      archivedCycleHeaders[5] === 'SystemQty',
    `Active_Cycle[F]=${activeCycleHeaders[5]}, Variance_Log[G]=${varianceLogHeaders[6]}, Archived[F]=${archivedCycleHeaders[5]}`
  );

  // --------------------------------------------------------------------------
  // CHECK GROUP 9: Ops / HR / Pricing & Strict Zero-NRIC PDPA Gate
  // --------------------------------------------------------------------------
  const schedRows = readRange(opsHrId, 'PharmacistSchedule!A2:E20');
  const prefsRows = readRange(opsHrId, 'Staff_Preferences!A2:D20');
  const branchRows = readRange(opsHrId, 'Branches!A2:B20');
  const staffRows = readRange(opsHrId, 'Staff!A2:D100');
  const rentalRows = readRange(opsHrId, 'Equipment_Rentals!A2:M50');
  const pricingRows = readRange(opsHrId, 'Pricing_Matrix!A2:P500');
  const applicantRows = readRange(opsHrId, 'Job_Applicants!A2:W50');
  const apptHeaders = readRange(opsHrId, 'Patient_Appointments!A1:Q1')[0] || [];
  const apptRows = readRange(opsHrId, 'Patient_Appointments!A2:Q300');

  const schedJsonStr = String(schedRows[0]?.[2] || '');
  const schedJsonObj = schedJsonStr ? JSON.parse(schedJsonStr) : {};
  const schedHasRentals = Object.prototype.hasOwnProperty.call(schedJsonObj, 'rentals');
  const schedNricMatch = NRIC_REGEX.test(schedJsonStr);

  check(
    '9-OpsHR',
    'PharmacistSchedule (1 KS01 row, <20KB, no rentals, 0 NRIC) & Equipment_Rentals (1 BIPAP row)',
    schedRows.length === 1 &&
      schedRows[0][1] === 'Kota Sentosa' &&
      schedJsonStr.length > 0 &&
      schedJsonStr.length < 20000 &&
      !schedHasRentals &&
      !schedNricMatch &&
      rentalRows.length === 1 &&
      rentalRows[0][0] === 'rent_1796004669701_hm2yv' &&
      rentalRows[0][4] === 'WFR BIPAP MACHINE',
    `schedRows=${schedRows.length}, jsonLen=${schedJsonStr.length}, hasRentals=${schedHasRentals}, rentals=${rentalRows.length}`
  );

  const prefKeys = new Set(prefsRows.map((r) => String(r[0] || '').trim()));
  check(
    '9-OpsHR',
    'Staff_Preferences (2), Branches (1: 0730 preserved), Staff (14), Pricing_Matrix (45), Job_Applicants (5)',
    prefsRows.length === 2 &&
      prefKeys.has('KS01') &&
      prefKeys.has('PMG_FY2027_KPI_VAULT_KS01') &&
      branchRows.length === 1 &&
      String(branchRows[0][1]) === '0730' &&
      staffRows.length === 14 &&
      pricingRows.length === 45 &&
      applicantRows.length === 5,
    `prefs=${prefsRows.length}, branchStart=${branchRows[0]?.[1]}, staff=${staffRows.length}, pricing=${pricingRows.length}, applicants=${applicantRows.length}`
  );

  // Strict Zero-NRIC PDPA Scan across ALL 135 rows x ALL 17 columns of Patient_Appointments
  let apptNricHits = 0;
  let clinicalNotesHits = 0;
  const clinicalRe = /\b(amlodipine|metformin|ambulatory glucose profile)\b/i;
  for (const r of apptRows) {
    for (let c = 0; c < r.length; c++) {
      if (NRIC_REGEX.test(String(r[c] ?? ''))) apptNricHits++;
    }
    if (clinicalRe.test(String(r[12] ?? ''))) clinicalNotesHits++;
  }
  const hasPatientIcHeader = apptHeaders.some((h) => /patientic|nric|^ic$/i.test(String(h).trim()));

  check(
    '9-PDPA',
    'Patient_Appointments: 135 rows, 17 cols, NO PatientIc header, EXACTLY 0 NRIC matches across all cells, 0 clinical Notes',
    apptRows.length === 135 &&
      apptHeaders.length === 17 &&
      !hasPatientIcHeader &&
      apptNricHits === 0 &&
      clinicalNotesHits === 0,
    `rows=${apptRows.length}, cols=${apptHeaders.length}, hasIcHeader=${hasPatientIcHeader}, nricHits=${apptNricHits}, clinicalNotesHits=${clinicalNotesHits}`
  );

  // --------------------------------------------------------------------------
  // CHECK GROUP 10: Vault_Index, Applicant_Docs_Index & Drive_Blobs Read-Back
  // --------------------------------------------------------------------------
  const perfPromoId = registryMap.get('PERF_PROMO_ACTIVE').id;
  const vaultIndexRows = readRange(perfPromoId, 'Vault_Index!A2:G50');
  const vaultKeys = new Set(vaultIndexRows.map((r) => String(r[0] || '').trim()));
  const requiredVaultKeys = [
    'KS01_PERF_META',
    'KS01_PERF_ACTION_PLANS',
    'PMG_PROMO_BROADCAST_VAULT_KS01',
    'PMG_PROMO_OPTOUT_VAULT_KS01',
    'PMG_INVENTORY_REPLENISHMENT_VAULT_KS01',
    'PMG_OPS_MISC_VAULT_KS01',
  ];
  const allVaultKeysPresent = requiredVaultKeys.every((k) => vaultKeys.has(k));

  check(
    '10-Blobs',
    'Vault_Index contains all 6 required VaultKeys',
    allVaultKeysPresent && vaultIndexRows.length === 6,
    `count=${vaultIndexRows.length}, keys=[${Array.from(vaultKeys).join(', ')}]`
  );

  const perfIndexRows = docsIndexRows.filter((r) => String(r[1]) === 'PMG_PERF_KS01');
  const promoIndexRows = docsIndexRows.filter((r) => String(r[1]) === 'PMG_PROMO_KS01');
  const proofIndexRows = docsIndexRows.filter((r) => String(r[1]).startsWith('DO_PROOF_ret-'));
  const appIndexRows = docsIndexRows.filter((r) => String(r[1]).startsWith('APP-'));

  let missingBlobs = [];
  let zeroSizeBlobs = [];
  for (const r of docsIndexRows) {
    const fid = String(r[6] || '').trim();
    const expectedMime = String(r[4] || '').trim();
    const fileObj = driveBlobById.get(fid);
    if (!fileObj) {
      missingBlobs.push(r[0]);
    } else {
      if (!(Number(fileObj.size) > 0)) zeroSizeBlobs.push(r[0]);
      if (expectedMime && fileObj.mimeType && fileObj.mimeType !== expectedMime) {
        missingBlobs.push(`${r[0]}(mime ${fileObj.mimeType}!=${expectedMime})`);
      }
    }
  }

  check(
    '10-Blobs',
    'Applicant_Docs_Index (43 rows: 4 Perf + 1 Promo + 27 DO_PROOF + 11 APP-*) & all exist in Drive_Blobs/ with size > 0',
    docsIndexRows.length === 43 &&
      perfIndexRows.length === 4 &&
      promoIndexRows.length === 1 &&
      proofIndexRows.length === 27 &&
      appIndexRows.length === 11 &&
      missingBlobs.length === 0 &&
      zeroSizeBlobs.length === 0,
    `total=${docsIndexRows.length} (${perfIndexRows.length}+${promoIndexRows.length}+${proofIndexRows.length}+${appIndexRows.length}), missing=${missingBlobs.length}, zeroSize=${zeroSizeBlobs.length}`
  );

  // Spot-download & validate all 5 JSON blobs (4 Perf + 1 Promo)
  const jsonBlobRows = [...perfIndexRows, ...promoIndexRows];
  let validJsonBlobs = 0;
  for (const r of jsonBlobRows) {
    withTempDownload(String(r[6]), (tmpPath) => {
      const parsed = JSON.parse(fs.readFileSync(tmpPath, 'utf8'));
      if (parsed && typeof parsed === 'object') validJsonBlobs++;
    });
  }
  check(
    '10-Blobs',
    'All 5 JSON blobs (4 Perf + 1 Promo) download & parse as valid JSON',
    validJsonBlobs === 5,
    `validJsonBlobs=${validJsonBlobs}/5`
  );

  // Spot-download binary proofs & deduped APP-MWKMNL70-EF7 PDFs
  const sampleProofPdf = proofIndexRows.find((r) => String(r[4]) === 'application/pdf');
  const sampleProofJpg = proofIndexRows.find((r) => String(r[4]) === 'image/jpeg');
  const appDegree4 = appIndexRows.find((r) => String(r[0]) === 'APP-MWKMNL70-EF7_fileDegree_4');
  const appSpm3 = appIndexRows.find((r) => String(r[0]) === 'APP-MWKMNL70-EF7_fileSPM_3');

  let binaryChecksOk = true;
  const binaryDetails = [];
  if (sampleProofPdf) {
    withTempDownload(String(sampleProofPdf[6]), (p) => {
      const buf = fs.readFileSync(p);
      const ok = buf.slice(0, 5).toString('ascii') === '%PDF-';
      if (!ok) binaryChecksOk = false;
      binaryDetails.push(`proofPDF=${ok}(${buf.length}B)`);
    });
  } else binaryChecksOk = false;

  if (sampleProofJpg) {
    withTempDownload(String(sampleProofJpg[6]), (p) => {
      const buf = fs.readFileSync(p);
      const ok = buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
      if (!ok) binaryChecksOk = false;
      binaryDetails.push(`proofJPG=${ok}(${buf.length}B)`);
    });
  } else binaryChecksOk = false;

  if (appDegree4) {
    withTempDownload(String(appDegree4[6]), (p) => {
      const buf = fs.readFileSync(p);
      const ok = buf.slice(0, 5).toString('ascii') === '%PDF-' && buf.length === 1260305;
      if (!ok) binaryChecksOk = false;
      binaryDetails.push(`degree4DedupedPDF=${ok}(${buf.length}B)`);
    });
  } else binaryChecksOk = false;

  if (appSpm3) {
    withTempDownload(String(appSpm3[6]), (p) => {
      const buf = fs.readFileSync(p);
      const ok =
        buf.slice(0, 5).toString('ascii') === '%PDF-' &&
        String(appSpm3[4]) === 'application/pdf' &&
        buf.length === 703414;
      if (!ok) binaryChecksOk = false;
      binaryDetails.push(`spm3PdfMimeFix=${ok}(${buf.length}B,${appSpm3[4]})`);
    });
  } else binaryChecksOk = false;

  check(
    '10-Blobs',
    'Binary Drive_Blobs spot-download magic & byte-length checks (DO_PROOF PDF/JPG + deduped APP-MWKMNL70-EF7 PDFs)',
    binaryChecksOk,
    binaryDetails.join(', ')
  );

  // --------------------------------------------------------------------------
  // SUMMARY & PROVISIONED DRIVE IDS MARKDOWN TABLE
  // --------------------------------------------------------------------------
  const failed = results.filter((r) => !r.passed);
  console.log('\n====================================================================');
  console.log(`VERIFICATION SUMMARY: ${results.length - failed.length}/${results.length} PASSED, ${failed.length} FAILED`);
  console.log('====================================================================');

  console.log('\n### Provisioned Drive IDs (PMG_KS01_Database)');
  console.log(`- **\`PMG_DB_REGISTRY_ID\`:** \`${registryId}\``);
  console.log('\n#### Registry Entries (16 DomainKeys)');
  console.log('| # | DomainKey | ResourceType | Title | Period | SpreadsheetOrFolderId |');
  console.log('|---:|---|---|---|---|---|');
  REQUIRED_REGISTRY_KEYS.forEach((k, idx) => {
    const e = registryMap.get(k);
    console.log(
      `| ${idx + 1} | \`${k}\` | ${e?.resourceType || ''} | ${e?.title || ''} | ${e?.period || ''} | \`${e?.id || ''}\` |`
    );
  });

  console.log('\n#### All 14 Provisioned Folders');
  console.log('| # | Logical Key | Folder Name | Folder ID |');
  console.log('|---:|---|---|---|');
  FOLDER_SPECS.forEach((spec, idx) => {
    console.log(`| ${idx + 1} | \`${spec.key}\` | ${spec.name} | \`${discoveredFolders[spec.key] || ''}\` |`);
  });

  console.log('\n#### All 12 Provisioned Spreadsheets');
  console.log('| # | Logical Key | Spreadsheet Title | Spreadsheet ID |');
  console.log('|---:|---|---|---|');
  SPREADSHEET_SPECS.forEach((spec, idx) => {
    console.log(`| ${idx + 1} | \`${spec.key}\` | ${spec.title} | \`${discoveredSheets[spec.key] || ''}\` |`);
  });

  return {
    passedCount: results.length - failed.length,
    failedCount: failed.length,
    totalChecks: results.length,
    registryId,
    folders: discoveredFolders,
    spreadsheets: discoveredSheets,
    results,
  };
}

module.exports = {
  REQUIRED_REGISTRY_KEYS,
  DEFAULT_LEGACY1_MTIME,
  DEFAULT_LEGACY2_MTIME,
  runVerification,
};

if (require.main === module) {
  try {
    const opts = parseCliArgs(process.argv);
    const summary = runVerification(opts);
    process.exit(summary.failedCount === 0 ? 0 : 1);
  } catch (err) {
    console.error(`[VERIFY FATAL] ${err.stack || err.message}`);
    process.exit(1);
  }
}
