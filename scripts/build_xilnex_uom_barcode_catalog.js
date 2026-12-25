#!/usr/bin/env node
// scripts/build_xilnex_uom_barcode_catalog.js
// Builds the authoritative PMG_DB_Barcode_Catalog.json (schema v2) by linking:
//   1. Xilnex "full item code with UOM" export (all real item codes & UOMs + Custom Cost / AVG Cost / Onhand)
//   2. Xilnex "FULL BARCODE LIST" export (Barcode Lookup -> base item code, plus brand & category metadata)
//
// CLI usage:
//   node scripts/build_xilnex_uom_barcode_catalog.js <barcodeCsv> <uomCsv> <outJson>
'use strict';

const fs = require('fs');
const path = require('path');
const bc = require(path.join(__dirname, '..', 'js', 'barcode-catalog.js'));

const SINGLE_UNIT_SET = new Set([
  'TAB', 'TABS', 'CAP', 'CAPS', 'SAC', 'SACHET', 'SACHETS',
  'LOZ', 'SUPP', 'PATCH', 'AMP', 'VIAL', 'PCS', 'PC', 'PIECE', 'UNIT', 'UNITS'
]);

const LEADING_MULT_UNITS = new Set([
  'BOX', 'PACK', 'BOT', 'CTN', 'STRIP', 'TUBE', 'SET', 'ROLL', 'JAR', 'CAN', 'TIN'
]);

function splitExactCode(raw) {
  const s = String(raw || '').trim();
  if (!s) return null;
  const m = s.match(/^([A-Za-z0-9]+)\s*[-–—]\s*(.+)$/);
  if (m) {
    const base = m[1].trim();
    const suffix = m[2].trim();
    return { base, suffix, full: `${base} - ${suffix}` };
  }
  return { base: s, suffix: '', full: s };
}

function isDontUseSuffix(suffix) {
  return /^DON.?_?T?_?USE/i.test(String(suffix || '').trim());
}

function parseExplicitPackFactor(suffix) {
  const s = String(suffix || '').trim().toUpperCase();
  if (!s) return 0;
  // Trailing digits e.g. BOX100, STRIP10, BOX 500, STRIP 20, 2BOX42 -> 42
  let m = s.match(/^(?:\d+\s*)?[A-Z]+\s*(\d+)$/);
  if (m) return parseInt(m[1], 10) || 0;
  // Leading count + single-unit word e.g. "10 PCS", "3 TAB", "5 SUPP"
  m = s.match(/^(\d+)\s*([A-Z]+)$/);
  if (m && SINGLE_UNIT_SET.has(m[2])) {
    return parseInt(m[1], 10) || 0;
  }
  // Bare single unit e.g. TAB, CAP, SACHET, PCS, UNIT
  if (SINGLE_UNIT_SET.has(s)) return 1;
  return 0;
}

function extractWriteTime(rows) {
  if (rows && rows[0] && String(rows[0][0] || '').trim().startsWith('@@##')) {
    return String(rows[0][0]).replace(/^@@##\s*Write\s*Time\s*:\s*/i, '').trim();
  }
  return '';
}

function findHeaderRowAndCols(rows, headerMatchers) {
  let headerIdx = 0;
  if (rows[0] && String(rows[0][0] || '').trim().startsWith('@@##')) {
    headerIdx = 1;
  }
  const hdr = (rows[headerIdx] || []).map((h) => String(h || '').trim().toLowerCase());
  const findCol = (names, fallback) => {
    for (const n of names) {
      const idx = hdr.findIndex((h) => h === n);
      if (idx !== -1) return idx;
    }
    for (const n of names) {
      const idx = hdr.findIndex((h) => h.includes(n));
      if (idx !== -1) return idx;
    }
    return fallback;
  };
  const cols = {};
  Object.keys(headerMatchers).forEach((k) => {
    const spec = headerMatchers[k];
    cols[k] = findCol(spec.names, spec.fallback);
  });
  return { headerIdx, cols };
}

function deriveSiblingPackSizes(uList) {
  if (!Array.isArray(uList) || uList.length <= 1) return 0;
  let derivedCount = 0;

  // 1. Cost-ratio inference (prefer pack === 1 as unit anchor)
  const costAnchor = uList.find((u) => u.pack === 1 && u.cost > 0) || uList.find((u) => u.pack > 0 && u.cost > 0);
  if (costAnchor) {
    const unitCost = costAnchor.cost / costAnchor.pack;
    if (unitCost > 0) {
      uList.forEach((u) => {
        if (!u.pack && u.cost > 0) {
          const ratio = u.cost / unitCost;
          const rounded = Math.round(ratio);
          if (rounded >= 1 && rounded <= 5000 && Math.abs(ratio - rounded) / rounded < 0.03) {
            u.pack = rounded;
            derivedCount++;
          }
        }
      });
    }
  }

  // 2. Onhand-quantity ratio fallback when cost is missing/0
  const ohAnchor = uList.find((u) => u.pack === 1 && u.oh > 0) || uList.find((u) => u.pack > 0 && u.oh > 0);
  if (ohAnchor) {
    const totalUnits = ohAnchor.oh * ohAnchor.pack;
    if (totalUnits > 0) {
      uList.forEach((u) => {
        if (!u.pack && u.oh > 0) {
          const ratio = totalUnits / u.oh;
          const rounded = Math.round(ratio);
          if (rounded >= 1 && rounded <= 5000 && Math.abs(ratio - rounded) / rounded < 0.03) {
            u.pack = rounded;
            derivedCount++;
          }
        }
      });
    }
  }

  // 3. Leading multiplier fallback e.g. "2 BOX" with sibling "BOX" (pack=12) or "BOX100" (pack=100)
  uList.forEach((u) => {
    if (u.pack > 0) return;
    const m = String(u.suffix || '').trim().toUpperCase().match(/^(\d+)\s+([A-Z]+)$/);
    if (!m || !LEADING_MULT_UNITS.has(m[2])) return;
    const mult = parseInt(m[1], 10) || 0;
    const baseWord = m[2];
    const sib = uList.find((s) => {
      if (s === u || !s.pack) return false;
      const ss = String(s.suffix || '').trim().toUpperCase();
      return ss === baseWord || new RegExp(`^${baseWord}\\s*\\d+$`).test(ss);
    });
    if (mult > 0 && sib && sib.pack > 0) {
      u.pack = mult * sib.pack;
      derivedCount++;
    }
  });

  return derivedCount;
}

function buildLinkedXilnexCatalog({ barcodeCsvText, uomCsvText, sourceFileName } = {}) {
  const uomRows = uomCsvText ? bc.parseCsvRows(uomCsvText) : [];
  const bcRows = barcodeCsvText ? bc.parseCsvRows(barcodeCsvText) : [];

  const uomWriteTime = extractWriteTime(uomRows);
  const bcWriteTime = extractWriteTime(bcRows);

  const baseMap = new Map();
  const byBarcode = {};
  let totalUomRows = 0;
  let skippedDontUse = 0;
  let skippedVouchers = 0;
  let barcodeOnlyUoms = 0;

  // 1. Parse authoritative Xilnex "full item code with UOM"
  if (uomRows.length > 0) {
    const { headerIdx, cols } = findHeaderRowAndCols(uomRows, {
      code: { names: ['item code', 'itemcode', 'code'], fallback: 0 },
      name: { names: ['name', 'item name', 'description'], fallback: 1 },
      oh: { names: ['onhand quantity', 'onhand', 'available quantity'], fallback: 4 },
      customCost: { names: ['custom cost'], fallback: 5 },
      avgCost: { names: ['avg cost', 'average cost'], fallback: 8 }
    });

    for (let i = headerIdx + 1; i < uomRows.length; i++) {
      const r = uomRows[i];
      if (!r || !r.length) continue;
      const sp = splitExactCode(r[cols.code]);
      if (!sp || !sp.base) continue;
      if (isDontUseSuffix(sp.suffix)) {
        skippedDontUse++;
        continue;
      }
      // Skip non-SKU voucher/discount bare codes (no " - " suffix and non-numeric base)
      if (!sp.suffix && !/^\d{5,8}$/.test(sp.base)) {
        skippedVouchers++;
        continue;
      }
      totalUomRows++;

      if (!baseMap.has(sp.base)) {
        baseMap.set(sp.base, { name: '', brand: '', cat: '', uoms: new Map() });
      }
      const entry = baseMap.get(sp.base);
      const name = String(r[cols.name] || '').trim();
      if (!entry.name && name) entry.name = name;

      const customCost = cols.customCost >= 0 ? (parseFloat(r[cols.customCost]) || 0) : 0;
      const avgCost = cols.avgCost >= 0 ? (parseFloat(r[cols.avgCost]) || 0) : 0;
      const cost = customCost > 0 ? customCost : avgCost;
      const oh = cols.oh >= 0 ? (parseFloat(r[cols.oh]) || 0) : 0;

      const uKey = sp.suffix.toUpperCase();
      if (!entry.uoms.has(uKey)) {
        entry.uoms.set(uKey, {
          suffix: sp.suffix,
          pack: parseExplicitPackFactor(sp.suffix),
          cost,
          oh
        });
      }
    }
  }

  // 2. Parse "FULL BARCODE LIST" — map Barcode -> baseCode, enrich brand/cat/name
  if (bcRows.length > 0) {
    const { headerIdx, cols } = findHeaderRowAndCols(bcRows, {
      code: { names: ['item code', 'itemcode', 'code'], fallback: 0 },
      barcode: { names: ['barcode lookup', 'barcode'], fallback: 1 },
      name: { names: ['name', 'item name'], fallback: 2 },
      brand: { names: ['brand'], fallback: 5 },
      cat: { names: ['category'], fallback: 6 }
    });

    for (let i = headerIdx + 1; i < bcRows.length; i++) {
      const r = bcRows[i];
      if (!r || !r.length) continue;
      const sp = splitExactCode(r[cols.code]);
      if (!sp || !sp.base) continue;

      const cleanBc = String(r[cols.barcode] || '').trim().replace(/\s+/g, '');
      const name = cols.name >= 0 ? String(r[cols.name] || '').trim() : '';
      const brand = cols.brand >= 0 ? String(r[cols.brand] || '').trim() : '';
      const cat = cols.cat >= 0 ? String(r[cols.cat] || '').trim() : '';

      if (cleanBc) {
        if (!byBarcode[cleanBc]) {
          byBarcode[cleanBc] = sp.base;
        } else if (Array.isArray(byBarcode[cleanBc])) {
          if (!byBarcode[cleanBc].includes(sp.base)) byBarcode[cleanBc].push(sp.base);
        } else if (byBarcode[cleanBc] !== sp.base) {
          byBarcode[cleanBc] = [byBarcode[cleanBc], sp.base];
        }
      }

      if (!baseMap.has(sp.base)) {
        if (!sp.suffix && !/^\d{5,8}$/.test(sp.base)) continue;
        baseMap.set(sp.base, { name, brand, cat, uoms: new Map() });
      }
      const entry = baseMap.get(sp.base);
      if (!entry.name && name) entry.name = name;
      if (!entry.brand && brand) entry.brand = brand;
      if (!entry.cat && cat) entry.cat = cat;

      const uKey = sp.suffix.toUpperCase();
      if (sp.suffix && !isDontUseSuffix(sp.suffix) && !entry.uoms.has(uKey)) {
        entry.uoms.set(uKey, {
          suffix: sp.suffix,
          pack: parseExplicitPackFactor(sp.suffix),
          cost: 0,
          oh: 0
        });
        barcodeOnlyUoms++;
      }
    }
  }

  // 3. Derive sibling pack factors & serialize compact schema v2 tuples
  const items = {};
  let derivedPackSizes = 0;

  for (const [base, entry] of baseMap.entries()) {
    const list = Array.from(entry.uoms.values());
    derivedPackSizes += deriveSiblingPackSizes(list);
    list.sort((a, b) => {
      const diff = (b.pack || 0) - (a.pack || 0);
      if (diff !== 0) return diff;
      return String(a.suffix || '').localeCompare(String(b.suffix || ''));
    });
    items[base] = [
      entry.name,
      entry.brand,
      entry.cat,
      list.map((u) => (u.pack > 0 ? [u.suffix, u.pack] : [u.suffix]))
    ];
  }

  // Intentionally omit top-level version/updatedAt so Apps Script getBarcodeCatalog derives
  // DRIVE_<lastUpdatedMs> from the Drive file timestamp for instant upToDate cache hits.
  return {
    schemaVersion: 2,
    generatedAt: new Date().toISOString(),
    sourceWriteTime: uomWriteTime || bcWriteTime || '',
    sourceFileName: sourceFileName || 'full item code with UOM + FULL BARCODE LIST 17.12.2026.csv',
    authoritativeXilnexUoms: true,
    totalRows: totalUomRows,
    uniqueBarcodes: Object.keys(byBarcode).length,
    uniqueBaseCodes: Object.keys(items).length,
    stats: {
      totalRows: totalUomRows,
      uniqueBarcodes: Object.keys(byBarcode).length,
      uniqueBaseCodes: Object.keys(items).length,
      skippedDontUse,
      skippedVouchers,
      barcodeOnlyUoms,
      derivedPackSizes,
      inferredStrips: 0
    },
    itemTupleFormat: '[name,brand,category,[[uomSuffix,packSize?]]]',
    byBarcode,
    items
  };
}

if (require.main === module) {
  const [, , barcodeCsvPath, uomCsvPath, outJsonPath] = process.argv;
  if (!barcodeCsvPath || !uomCsvPath || !outJsonPath) {
    console.error('Usage: node scripts/build_xilnex_uom_barcode_catalog.js <barcodeCsv> <uomCsv> <outJson>');
    process.exit(1);
  }
  const barcodeCsvText = fs.readFileSync(barcodeCsvPath, 'utf8');
  const uomCsvText = fs.readFileSync(uomCsvPath, 'utf8');
  const catalog = buildLinkedXilnexCatalog({ barcodeCsvText, uomCsvText });
  const json = JSON.stringify(catalog);
  fs.writeFileSync(outJsonPath, json, 'utf8');
  console.log(JSON.stringify({
    outJsonPath,
    bytes: json.length,
    mb: (json.length / 1048576).toFixed(2),
    schemaVersion: catalog.schemaVersion,
    authoritativeXilnexUoms: catalog.authoritativeXilnexUoms,
    sourceWriteTime: catalog.sourceWriteTime,
    stats: catalog.stats,
    sample128457: catalog.items['128457'],
    sample103325: catalog.items['103325'],
    sample118945: catalog.items['118945'],
    sample106652: catalog.items['106652']
  }, null, 2));
}

module.exports = {
  buildLinkedXilnexCatalog,
  splitExactCode,
  parseExplicitPackFactor,
  deriveSiblingPackSizes,
  isDontUseSuffix
};
