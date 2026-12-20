// barcode-catalog.js — PMG Master Barcode Catalog & UOM/Xilnex Printing Engine
// Self-contained module (zero external path imports) shared by PMG Hub, Expiry PWA, Receiving PWA & Stock Count PWA.
'use strict';

(function (global) {
  const IDB_NAME = 'PMG_BARCODE_CATALOG_DB';
  const IDB_VERSION = 1;
  const IDB_STORE = 'catalog';
  const IDB_KEY = 'master_barcode_catalog_v1';
  const LS_META_KEY = 'pmg_barcode_catalog_meta_v1';
  const LS_USER_UOM_KEY = 'pmg_barcode_user_uoms_v1';

  const DEFAULT_SCHEDULE_API =
    'https://script.google.com/macros/s/AKfycbyYfM2i7OXo6WojdLv7KwohWD4qnPfwsq-dCH6ECoEhtPnfKJnM8jKCzOC_dB9hSljVdQ/exec';

  // In-memory catalog cache
  let memCatalog = null;
  let memMeta = null;
  let memLoadPromise = null;

  // ── RFC 4180 CSV parser (handles quoted commas, CRLF/LF, BOM) ──
  function parseCsvRows(csvText) {
    const clean = String(csvText || '').replace(/^\uFEFF/, '');
    const rows = [];
    let row = [];
    let field = '';
    let inQuotes = false;
    for (let i = 0; i < clean.length; i++) {
      const ch = clean[i];
      if (inQuotes) {
        if (ch === '"') {
          if (clean[i + 1] === '"') {
            field += '"';
            i++;
          } else {
            inQuotes = false;
          }
        } else {
          field += ch;
        }
      } else {
        if (ch === '"') {
          inQuotes = true;
        } else if (ch === ',') {
          row.push(field);
          field = '';
        } else if (ch === '\r') {
          if (clean[i + 1] === '\n') i++;
          row.push(field);
          rows.push(row);
          row = [];
          field = '';
        } else if (ch === '\n') {
          row.push(field);
          rows.push(row);
          row = [];
          field = '';
        } else {
          field += ch;
        }
      }
    }
    if (field.length > 0 || row.length > 0) {
      row.push(field);
      rows.push(row);
    }
    return rows;
  }

  // ── PMG Item Code Rules: "<6-digit> - <UOM><PackSize>" ──
  function parsePmgItemCode(rawCode) {
    const raw = String(rawCode || '').trim();
    if (!raw) return { raw: '', baseCode: '', uom: '', packSize: 0, isWholeUnit: true, normalizedCode: '' };
    const m = raw.match(/^(\d{5,8})\s*[-–—]\s*([A-Za-z][A-Za-z0-9_]*?)(\d+)?$/);
    if (m) {
      const baseCode = m[1];
      const uomRaw = m[2].toUpperCase();
      const packSize = m[3] ? parseInt(m[3], 10) : 0;
      const suffix = packSize > 0 ? `${uomRaw}${packSize}` : uomRaw;
      return {
        raw,
        baseCode,
        uom: uomRaw,
        packSize: Number.isFinite(packSize) ? packSize : 0,
        isWholeUnit: packSize <= 0,
        normalizedCode: `${baseCode} - ${suffix}`
      };
    }
    // Space-separated fallback e.g. "100099 - BOT 100"
    const m2 = raw.match(/^(\d{5,8})\s*[-–—]\s*([A-Za-z]+)\s+(\d+)$/);
    if (m2) {
      const baseCode = m2[1];
      const uomRaw = m2[2].toUpperCase();
      const packSize = parseInt(m2[3], 10) || 0;
      return {
        raw,
        baseCode,
        uom: uomRaw,
        packSize,
        isWholeUnit: packSize <= 0,
        normalizedCode: packSize > 0 ? `${baseCode} - ${uomRaw}${packSize}` : `${baseCode} - ${uomRaw}`
      };
    }
    const baseOnly = raw.match(/^(\d{5,8})$/);
    if (baseOnly) {
      return { raw, baseCode: baseOnly[1], uom: '', packSize: 0, isWholeUnit: true, normalizedCode: baseOnly[1] };
    }
    // General "<code > - <uomText>" fallback
    const parts = raw.split(/\s*[-–—]\s*/);
    const baseCode = (parts[0] || '').trim().replace(/\s+/g, '');
    const uomPart = (parts.slice(1).join('-') || '').trim().toUpperCase();
    const numTail = uomPart.match(/^([A-Z]+?)(\d+)$/);
    return {
      raw,
      baseCode,
      uom: numTail ? numTail[1] : uomPart,
      packSize: numTail ? (parseInt(numTail[2], 10) || 0) : 0,
      isWholeUnit: !numTail,
      normalizedCode: uomPart ? `${baseCode} - ${uomPart}` : baseCode
    };
  }

  // Infer missing STRIP<K> pack size from product name/description (e.g. "10'SX10", "14'SX2", "15X10'S")
  function inferStripPackSize(name, boxPackSize) {
    const n = Number(boxPackSize) || 0;
    if (n <= 1) return [];
    const text = String(name || '');
    const suggestions = [];
    const addUnique = (k, source) => {
      const ki = parseInt(k, 10);
      if (ki > 0 && ki < n && n % ki === 0 && !suggestions.some((x) => x.packSize === ki)) {
        suggestions.push({ packSize: ki, source });
      }
    };

    // Match explicit NxM patterns in product name (e.g. "10'SX10", "8'SX10", "14'S X 2", "15X10'S", "10X10")
    const reA = /(\d{1,3})\s*['’`]?[sS]\s*[xX×]\s*(\d{1,3})/g;
    let m;
    while ((m = reA.exec(text)) !== null) {
      const a = parseInt(m[1], 10);
      const b = parseInt(m[2], 10);
      if (a * b === n) addUnique(a, 'name_nxm');
    }
    const reB = /(\d{1,3})\s*[xX×]\s*(\d{1,3})\s*['’`]?[sS]?/g;
    while ((m = reB.exec(text)) !== null) {
      const a = parseInt(m[1], 10);
      const b = parseInt(m[2], 10);
      if (a * b === n) {
        // Smaller count between 4 and 20 is typically tabs per strip (e.g. 15x10 -> 10)
        if (b >= 4 && b <= 20) addUnique(b, 'name_nxm');
        else if (a >= 4 && a <= 20) addUnique(a, 'name_nxm');
      }
    }

    // Standard pharmacy strip heuristics when product name lacks explicit NxM
    if (suggestions.length === 0) {
      if ([100, 50, 30, 60, 20, 40, 120, 200, 500].includes(n)) addUnique(10, 'standard_rule');
      else if (n === 28 || n === 56 || n === 84) addUnique(14, 'standard_rule');
      else if (n === 48 || n === 24) addUnique(12, 'standard_rule');
    }
    return suggestions;
  }

  const SINGLE_UNIT_UOMS = new Set([
    'TAB', 'TABS', 'CAP', 'CAPS', 'SAC', 'SACHET', 'LOZ', 'SUPP',
    'PATCH', 'AMP', 'VIAL', 'PCS', 'PC', 'PIECE', 'UNIT'
  ]);

  function getEffectivePackSize(parsed) {
    if (!parsed) return 0;
    const p = Number(parsed.packSize) || 0;
    if (p > 0) return p;
    const u = String(parsed.uom || '').trim().toUpperCase();
    if (u && SINGLE_UNIT_UOMS.has(u)) return 1;
    return 0;
  }

  function inferSingleUnitUom(text, billedUom) {
    const s = String(text || '').toUpperCase();
    const billed = String(billedUom || '').trim().toUpperCase();
    if (!s) return '';
    let match = '';
    if (/\b(TAB|TABS|TABLET|TABLETS|CAPLET|CAPLETS|CHEWABLE)\b/.test(s)) match = 'TAB';
    else if (/\b(CAP|CAPS|CAPSULE|CAPSULES|SOFTGEL|SOFTGELS)\b/.test(s)) match = 'CAP';
    else if (/\b(SACHET|SACHETS|SAC)\b/.test(s)) match = 'SAC';
    else if (/\b(LOZENGE|LOZENGES|LOZ)\b/.test(s)) match = 'LOZ';
    else if (/\b(SUPP|SUPPOSITORY|SUPPOSITORIES)\b/.test(s)) match = 'SUPP';
    else if (/\b(PATCH|PATCHES)\b/.test(s)) match = 'PATCH';
    else if (/\b(AMP|AMPOULE|AMPOULES)\b/.test(s)) match = 'AMP';
    else if (/\b(VIAL|VIALS)\b/.test(s)) match = 'VIAL';
    else if (/\b(PC|PCS|PIECE|PIECES|LANCET|LANCETS|NEEDLE|NEEDLES|SWAB|SWABS|MASK|MASKS|PLASTER|PLASTERS)\b/.test(s)) match = 'PCS';
    if (!match || match === billed) return '';
    return match;
  }

  function calculatePrintQty(receivedQty, billedPackSize, targetPackSize) {
    const qty = Number(receivedQty);
    if (!Number.isFinite(qty) || qty <= 0) return '';
    const bp = Number(billedPackSize) || 0;
    const tp = Number(targetPackSize) || 0;
    if (bp > 0 && tp > 0) {
      if (bp === tp) return Math.round(qty);
      if (bp % tp === 0) return Math.round(qty * (bp / tp));
      return ''; // Not evenly divisible -> leave blank for manual key-in
    }
    // Same whole unit or no pack-size info
    return '';
  }

  function parseFullBarcodeListCsv(csvText, options = {}) {
    const rows = parseCsvRows(csvText);
    if (!rows.length) {
      throw new Error('CSV file is empty.');
    }
    // Skip Xilnex row 1 banner ("@@##Write Time:...")
    let headerIdx = 0;
    if (rows[0] && String(rows[0][0] || '').trim().startsWith('@@##')) {
      headerIdx = 1;
    }
    const rawHeader = (rows[headerIdx] || []).map((h) => String(h || '').trim().toLowerCase());
    const findCol = (names, fallback) => {
      for (const n of names) {
        const idx = rawHeader.findIndex((h) => h === n || h.includes(n));
        if (idx !== -1) return idx;
      }
      return fallback;
    };
    const colCode = findCol(['item code', 'itemcode', 'code'], 0);
    const colBc = findCol(['barcode lookup', 'barcode'], 1);
    const colName = findCol(['name', 'description', 'item name'], 2);
    const colType = findCol(['type'], 3);
    const colDesc = findCol(['description'], 4);
    const colBrand = findCol(['brand'], 5);
    const colCat = findCol(['category'], 6);

    const byBarcode = {};
    const byBase = {};
    let totalRows = 0;
    let uniqueBarcodes = 0;
    let inferredStrips = 0;

    for (let i = headerIdx + 1; i < rows.length; i++) {
      const r = rows[i];
      if (!r || !r.length) continue;
      const itemCodeRaw = String(r[colCode] || '').trim();
      const barcodeRaw = String(r[colBc] || '').trim();
      if (!itemCodeRaw) continue;
      totalRows++;

      const parsed = parsePmgItemCode(itemCodeRaw);
      const name = String(r[colName] || '').trim();
      const brand = colBrand !== colName ? String(r[colBrand] || '').trim() : '';
      const cat = colCat !== colName ? String(r[colCat] || '').trim() : '';
      const desc = colDesc !== colName ? String(r[colDesc] || '').trim() : '';
      const type = colType !== colName ? String(r[colType] || '').trim() : '';

      if (barcodeRaw) {
        const cleanBc = barcodeRaw.replace(/\s+/g, '');
        if (!byBarcode[cleanBc]) uniqueBarcodes++;
        if (!byBarcode[cleanBc]) {
          byBarcode[cleanBc] = parsed.normalizedCode || itemCodeRaw;
        } else if (Array.isArray(byBarcode[cleanBc])) {
          if (!byBarcode[cleanBc].includes(parsed.normalizedCode || itemCodeRaw)) {
            byBarcode[cleanBc].push(parsed.normalizedCode || itemCodeRaw);
          }
        } else if (byBarcode[cleanBc] !== (parsed.normalizedCode || itemCodeRaw)) {
          byBarcode[cleanBc] = [byBarcode[cleanBc], parsed.normalizedCode || itemCodeRaw];
        }
      }

      if (parsed.baseCode) {
        if (!byBase[parsed.baseCode]) {
          byBase[parsed.baseCode] = {
            name,
            brand,
            cat,
            type,
            desc,
            uoms: []
          };
        }
        const entry = byBase[parsed.baseCode];
        if (!entry.name && name) entry.name = name;
        if (!entry.brand && brand) entry.brand = brand;
        if (!entry.cat && cat) entry.cat = cat;
        const normCode = parsed.normalizedCode || itemCodeRaw;
        if (!entry.uoms.some((u) => u.code === normCode)) {
          entry.uoms.push({
            code: normCode,
            uom: parsed.uom,
            packSize: parsed.packSize,
            barcode: barcodeRaw ? barcodeRaw.replace(/\s+/g, '') : '',
            inferred: false
          });
        }
      }
    }

    // Rule-based missing STRIP<K> auto-inference for BOX<N> products without STRIP entries
    Object.keys(byBase).forEach((base) => {
      const entry = byBase[base];
      const hasStrip = entry.uoms.some((u) => /^STRIP/i.test(u.uom));
      if (hasStrip) return;
      const boxWithSize = entry.uoms.find((u) => u.uom === 'BOX' && u.packSize > 1);
      if (!boxWithSize) return;
      const suggs = inferStripPackSize(`${entry.name} ${entry.desc || ''}`, boxWithSize.packSize);
      if (suggs.length > 0 && suggs[0].source === 'name_nxm') {
        const k = suggs[0].packSize;
        entry.uoms.push({
          code: `${base} - STRIP${k}`,
          uom: 'STRIP',
          packSize: k,
          barcode: '',
          inferred: true,
          inferredSource: 'name_nxm'
        });
        inferredStrips++;
      }
    });

    const catalog = {
      schemaVersion: 1,
      version: options.version || `BC_${Date.now()}`,
      sourceFile: options.sourceFile || 'FULL BARCODE LIST.csv',
      updatedAt: new Date().toISOString(),
      stats: {
        totalRows,
        uniqueBarcodes,
        uniqueBaseCodes: Object.keys(byBase).length,
        inferredStrips
      },
      byBarcode,
      byBase
    };
    return catalog;
  }

  // Exact Xilnex_Barcode_Printing_Template.csv format:
  // UTF-8 with BOM (\uFEFF), NO header row, Col C = Item Code with UOM, Col D = Print Qty
  function exportXilnexBarcodeCsv(items) {
    const agg = new Map();
    const order = [];
    (Array.isArray(items) ? items : []).forEach((it) => {
      if (!it) return;
      const code = String(it.itemCodeWithUom || it.itemCode || '').trim();
      if (!code) return;
      const rawQty = it.printQty !== undefined ? it.printQty : it.qty;
      const qtyNum = Number(rawQty);
      const hasValidQty = rawQty !== '' && rawQty !== null && rawQty !== undefined && Number.isFinite(qtyNum) && qtyNum > 0;
      if (!agg.has(code)) {
        agg.set(code, hasValidQty ? qtyNum : '');
        order.push(code);
      } else if (hasValidQty) {
        const prev = agg.get(code);
        agg.set(code, (typeof prev === 'number' ? prev : 0) + qtyNum);
      }
    });

    const escapeCsvField = (v) => {
      const s = String(v === null || v === undefined ? '' : v);
      if (s.includes(',') || s.includes('"') || s.includes('\n') || s.includes('\r')) {
        return `"${s.replace(/"/g, '""')}"`;
      }
      return s;
    };

    const lines = order.map((code) => {
      const q = agg.get(code);
      const qtyStr = typeof q === 'number' ? String(Math.round(q)) : '';
      return `,,${escapeCsvField(code)},${escapeCsvField(qtyStr)}`;
    });

    return '\uFEFF' + lines.join('\r\n') + (lines.length ? '\r\n' : '');
  }

  function downloadXilnexBarcodeCsv(items, filename) {
    const csv = exportXilnexBarcodeCsv(items);
    const fname = filename || `Xilnex_Barcode_Print_${new Date().toISOString().slice(0, 10).replace(/-/g, '')}.csv`;
    if (typeof Blob !== 'undefined' && typeof document !== 'undefined' && typeof URL !== 'undefined') {
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fname;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        if (a.parentNode) a.parentNode.removeChild(a);
        URL.revokeObjectURL(url);
      }, 300);
    }
    return { filename: fname, csv, count: (Array.isArray(items) ? items : []).length };
  }

  // ── User-added custom UOMs persisted locally ──
  function getUserCustomUoms(baseCode) {
    try {
      const map = JSON.parse(localStorage.getItem(LS_USER_UOM_KEY) || '{}') || {};
      return Array.isArray(map[baseCode]) ? map[baseCode] : [];
    } catch (_) {
      return [];
    }
  }

  function addUserCustomUom(baseCode, uomCode) {
    const parsed = parsePmgItemCode(uomCode);
    const base = String(baseCode || parsed.baseCode || '').trim();
    if (!base || !parsed.normalizedCode) return null;
    try {
      const map = JSON.parse(localStorage.getItem(LS_USER_UOM_KEY) || '{}') || {};
      const list = Array.isArray(map[base]) ? map[base] : [];
      if (!list.some((u) => u.code === parsed.normalizedCode)) {
        list.push({ code: parsed.normalizedCode, uom: parsed.uom, packSize: parsed.packSize, barcode: '', inferred: false, custom: true });
        map[base] = list;
        localStorage.setItem(LS_USER_UOM_KEY, JSON.stringify(map));
      }
      return parsed;
    } catch (_) {
      return parsed;
    }
  }

  function getBaseEntry(baseCode, catalogOverride) {
    const cat = catalogOverride || memCatalog;
    const base = String(baseCode || '').trim();
    if (!cat || !base) return null;
    if (cat.byBase && cat.byBase[base]) {
      return cat.byBase[base];
    }
    if (cat.items && Array.isArray(cat.items[base])) {
      const tuple = cat.items[base];
      const name = String(tuple[0] || '').trim();
      const brand = String(tuple[1] || '').trim();
      const catName = String(tuple[2] || '').trim();
      const rawUoms = Array.isArray(tuple[3]) ? tuple[3] : [];
      const uoms = rawUoms.map((u) => {
        if (!Array.isArray(u)) return null;
        const uomLabel = String(u[0] || '').trim();
        const rawFull = u[3] ? String(u[3]).trim() : (uomLabel ? `${base} - ${uomLabel}` : base);
        const p = parsePmgItemCode(rawFull);
        const explicitPack = Number(u[1]) || 0;
        const barcodes = Array.isArray(u[2]) ? u[2] : (u[2] ? [String(u[2])] : []);
        return {
          code: p.normalizedCode || rawFull,
          uom: p.uom || uomLabel.replace(/\d+$/, '').toUpperCase(),
          packSize: explicitPack > 0 ? explicitPack : getEffectivePackSize(p),
          barcode: barcodes[0] ? String(barcodes[0]).trim() : '',
          inferred: false
        };
      }).filter(Boolean);
      return { name, brand, cat: catName, type: '', desc: '', uoms };
    }
    return null;
  }

  // ── Lookup helpers ──
  function lookupBarcode(rawBarcode, catalogOverride) {
    const cat = catalogOverride || memCatalog;
    const clean = String(rawBarcode || '').trim().replace(/\s+/g, '');
    if (!clean) return null;
    if (cat && cat.byBarcode) {
      let match = cat.byBarcode[clean];
      // Try EAN-13 leading-zero normalization (UPC-A 12-digit <-> EAN-13 13-digit)
      if (!match && clean.length === 12) match = cat.byBarcode['0' + clean];
      if (!match && clean.length === 13 && clean.startsWith('0')) match = cat.byBarcode[clean.slice(1)];
      if (match) {
        const codes = Array.isArray(match) ? match : [match];
        const firstParsed = parsePmgItemCode(codes[0]);
        const baseInfo = firstParsed.baseCode ? getBaseEntry(firstParsed.baseCode, cat) : null;
        return {
          barcode: clean,
          itemCodes: codes,
          primaryCode: codes[0],
          baseCode: firstParsed.baseCode,
          name: baseInfo?.name || '',
          brand: baseInfo?.brand || '',
          category: baseInfo?.cat || '',
          uoms: baseInfo?.uoms || []
        };
      }
    }
    // Check compact M1 format { b: { bc: code }, c: { base: ... } }
    if (cat && cat.b && cat.b[clean]) {
      const val = cat.b[clean];
      const codeStr = Array.isArray(val) ? val[0] : (typeof val === 'object' ? val.c : val);
      const parsed = parsePmgItemCode(codeStr);
      const info = (cat.c && parsed.baseCode) ? cat.c[parsed.baseCode] : null;
      return {
        barcode: clean,
        itemCodes: Array.isArray(val) ? val : [codeStr],
        primaryCode: codeStr,
        baseCode: parsed.baseCode,
        name: (info && (info.n || info.name)) || '',
        brand: (info && (info.b || info.brand)) || '',
        category: (info && (info.cat || info.category)) || '',
        uoms: []
      };
    }
    return null;
  }

  function getUomOptionsForItem(itemCodeOrBase, description, catalogOverride, billedUomHint) {
    const cat = catalogOverride || memCatalog;
    const rawStr = String(itemCodeOrBase || '').trim();
    const hintStr = String(billedUomHint || '').trim().toUpperCase();
    const effectiveInput = (!rawStr.includes('-') && !rawStr.includes('–') && !rawStr.includes('—') && hintStr)
      ? `${rawStr} - ${hintStr}`
      : rawStr;
    const parsed = parsePmgItemCode(effectiveInput);
    const base = parsed.baseCode || rawStr;
    const opts = [];
    const seen = new Set();
    const pushOpt = (o) => {
      if (!o || !o.code) return;
      const key = String(o.code).trim().toUpperCase();
      if (seen.has(key)) return;
      seen.add(key);
      const op = parsePmgItemCode(o.code);
      opts.push({
        ...o,
        code: op.normalizedCode || o.code,
        uom: o.uom || op.uom,
        packSize: (Number(o.packSize) > 0) ? Number(o.packSize) : getEffectivePackSize(op)
      });
    };

    // Only push billed code first if it includes a UOM suffix ("128457 - BOX100"), never pollute with bare "128457"
    if (parsed.normalizedCode && parsed.normalizedCode.includes('-')) {
      pushOpt({
        code: parsed.normalizedCode,
        uom: parsed.uom,
        packSize: getEffectivePackSize(parsed),
        barcode: '',
        inferred: false,
        isBilled: true
      });
    }

    // Known CSV / Drive JSON UOMs
    const baseEntry = base ? getBaseEntry(base, cat) : null;
    if (baseEntry && Array.isArray(baseEntry.uoms)) {
      baseEntry.uoms.forEach((u) => pushOpt({ ...u }));
    }

    // Custom user-added UOMs
    if (base) {
      getUserCustomUoms(base).forEach((u) => pushOpt({ ...u }));
    }

    const fullText = `${description || ''} ${baseEntry?.name || ''} ${baseEntry?.desc || ''}`;

    // Suggest missing STRIP<K> options for BOX/PACK<N> items without any STRIP option yet
    const hasStrip = opts.some((o) => /^STRIP/i.test(o.uom));
    const boxOpt = opts.find((o) => /^(BOX|PACK)$/i.test(o.uom) && (o.packSize || 0) > 1) || (parsed.packSize > 1 ? parsed : null);
    if (!hasStrip && boxOpt && boxOpt.packSize > 1) {
      const suggs = inferStripPackSize(fullText, boxOpt.packSize);
      suggs.forEach((sg) => {
        pushOpt({
          code: `${base} - STRIP${sg.packSize}`,
          uom: 'STRIP',
          packSize: sg.packSize,
          barcode: '',
          inferred: true,
          inferredSource: sg.source
        });
      });
    }

    // Suggest loose single-unit UOM (TAB, CAP, SAC, PCS, etc.) for multi-unit packs (packSize > 1)
    const multiOpt = opts.find((o) => /^(BOX|PACK|BOT|CTN)$/i.test(o.uom) && (o.packSize || 0) > 1) || (parsed.packSize > 1 ? parsed : null);
    if (multiOpt && multiOpt.packSize > 1) {
      const singleUom = inferSingleUnitUom(fullText, multiOpt.uom);
      if (singleUom && !opts.some((o) => String(o.uom || '').toUpperCase() === singleUom && (o.packSize || 0) <= 1)) {
        pushOpt({
          code: `${base} - ${singleUom}`,
          uom: singleUom,
          packSize: 1,
          barcode: '',
          inferred: true,
          inferredSource: 'single_unit_rule'
        });
      }
    }

    // Final fallback if zero UOM-suffixed options exist
    if (opts.length === 0 && parsed.normalizedCode) {
      pushOpt({
        code: parsed.normalizedCode,
        uom: parsed.uom,
        packSize: getEffectivePackSize(parsed),
        barcode: '',
        inferred: false,
        isBilled: true
      });
    }

    return opts;
  }

  // ── IndexedDB Persistence ──
  function openIdb() {
    return new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') return reject(new Error('IndexedDB unavailable'));
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function saveCatalogToIdb(catalog) {
    memCatalog = catalog;
    memMeta = {
      version: catalog.version || '',
      updatedAt: catalog.updatedAt || new Date().toISOString(),
      sourceFile: catalog.sourceFile || '',
      stats: catalog.stats || {}
    };
    try { localStorage.setItem(LS_META_KEY, JSON.stringify(memMeta)); } catch (_) {}
    try {
      const db = await openIdb();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put(catalog, IDB_KEY);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
      });
      return true;
    } catch (_) {
      return false;
    }
  }

  async function loadCatalogFromIdb() {
    if (memCatalog) return memCatalog;
    if (memLoadPromise) return memLoadPromise;
    memLoadPromise = (async () => {
      try {
        const rawMeta = localStorage.getItem(LS_META_KEY);
        if (rawMeta) memMeta = JSON.parse(rawMeta);
      } catch (_) {}
      try {
        const db = await openIdb();
        const cat = await new Promise((resolve, reject) => {
          const tx = db.transaction(IDB_STORE, 'readonly');
          const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
          req.onsuccess = () => resolve(req.result || null);
          req.onerror = () => reject(req.error);
        });
        if (cat && typeof cat === 'object') memCatalog = cat;
      } catch (_) {}
      return memCatalog;
    })().finally(() => { memLoadPromise = null; });
    return memLoadPromise;
  }

  function getApiUrl() {
    return (typeof window !== 'undefined' && window.PMG_SCHEDULE_API_URL) || DEFAULT_SCHEDULE_API;
  }

  async function syncCatalogFromCloud(force = false) {
    if (typeof fetch !== 'function') return null;
    try {
      await loadCatalogFromIdb();
      const apiUrl = getApiUrl();
      const currentVer = force ? '' : (memMeta?.version || '');
      const url = `${apiUrl}?action=getBarcodeCatalog&knownVersion=${encodeURIComponent(currentVer)}&_t=${Date.now()}`;
      const res = await fetch(url, { method: 'GET' });
      if (!res || !res.ok) return memCatalog;
      const json = await res.json().catch(() => null);
      if (!json || !json.success) return memCatalog;
      if (json.upToDate) return memCatalog;
      const cat = json.catalog || (json.data ? JSON.parse(json.data) : null);
      if (cat && (cat.byBarcode || cat.b)) {
        await saveCatalogToIdb(cat);
        return cat;
      }
      return memCatalog;
    } catch (_) {
      return memCatalog;
    }
  }

  async function uploadCatalogToCloud(catalog) {
    if (typeof fetch !== 'function' || !catalog) return false;
    try {
      const apiUrl = getApiUrl();
      const res = await fetch(apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'saveBarcodeCatalog',
          version: catalog.version,
          updatedAt: catalog.updatedAt,
          catalog
        }),
        redirect: 'follow'
      });
      const json = res && res.ok ? await res.json().catch(() => null) : null;
      return Boolean(json && json.success === true);
    } catch (_) {
      return false;
    }
  }

  async function importCsvFile(file, opts = {}) {
    const text = await file.text();
    const catalog = parseFullBarcodeListCsv(text, { sourceFile: file.name || 'FULL BARCODE LIST.csv' });
    await saveCatalogToIdb(catalog);
    let cloudOk = false;
    if (opts.syncCloud !== false) {
      cloudOk = await uploadCatalogToCloud(catalog);
    }
    return { catalog, cloudOk };
  }

  const api = {
    parseCsvRows,
    parsePmgItemCode,
    inferStripPackSize,
    getEffectivePackSize,
    inferSingleUnitUom,
    getBaseEntry,
    calculatePrintQty,
    parseFullBarcodeListCsv,
    exportXilnexBarcodeCsv,
    downloadXilnexBarcodeCsv,
    lookupBarcode,
    getUomOptionsForItem,
    getUserCustomUoms,
    addUserCustomUom,
    saveCatalogToIdb,
    loadCatalogFromIdb,
    syncCatalogFromCloud,
    uploadCatalogToCloud,
    importCsvFile,
    getCatalog: () => memCatalog,
    getMeta: () => memMeta
  };

  global.PmgBarcodeCatalog = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
