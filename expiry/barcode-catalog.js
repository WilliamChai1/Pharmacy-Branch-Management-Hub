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

  const SINGLE_UNIT_UOMS = new Set([
    'TAB', 'TABS', 'CAP', 'CAPS', 'SAC', 'SACHET', 'SACHETS', 'LOZ', 'SUPP',
    'PATCH', 'AMP', 'VIAL', 'PCS', 'PC', 'PIECE', 'UNIT', 'UNITS'
  ]);

  const LEADING_MULT_UNITS = new Set([
    'BOX', 'PACK', 'BOT', 'CTN', 'STRIP', 'TUBE', 'SET', 'ROLL', 'JAR', 'CAN', 'TIN'
  ]);

  function compactUomKey(raw) {
    return String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  }

  // ── PMG Item Code Rules: "<baseCode> - <XilnexUomSuffix>" (preserves exact Xilnex spacing!) ──
  function parsePmgItemCode(rawCode) {
    const raw = String(rawCode || '').trim();
    if (!raw) return { raw: '', baseCode: '', uom: '', rawUom: '', packSize: 0, isWholeUnit: true, normalizedCode: '' };
    const splitMatch = raw.match(/^([A-Za-z0-9]+)\s*[-–—]\s*(.+)$/);
    if (splitMatch) {
      const baseCode = splitMatch[1].trim();
      const rawUom = splitMatch[2].trim();
      const upperSuffix = rawUom.toUpperCase();
      // Trailing digits: BOX100, STRIP10, BOX 500, STRIP 20, 2BOX42 -> packSize 100/10/500/20/42
      const mTrail = upperSuffix.match(/^((?:\d+\s*)?[A-Z][A-Z0-9_]*?)\s*(\d+)$/);
      if (mTrail) {
        const uomRaw = mTrail[1].trim();
        const packSize = parseInt(mTrail[2], 10) || 0;
        return {
          raw,
          baseCode,
          uom: uomRaw,
          rawUom,
          packSize: Number.isFinite(packSize) ? packSize : 0,
          isWholeUnit: packSize <= 0,
          normalizedCode: `${baseCode} - ${rawUom}`
        };
      }
      // Leading count + single-unit word: "10 PCS", "3 TAB", "5 SUPP" -> packSize 10/3/5
      const mLead = upperSuffix.match(/^(\d+)\s*([A-Z]+)$/);
      if (mLead && SINGLE_UNIT_UOMS.has(mLead[2])) {
        const packSize = parseInt(mLead[1], 10) || 0;
        return {
          raw,
          baseCode,
          uom: mLead[2],
          rawUom,
          packSize,
          isWholeUnit: packSize <= 0,
          normalizedCode: `${baseCode} - ${rawUom}`
        };
      }
      // Whole / named / multiplier UOM (e.g. "TAB", "SACHET", "UNIT", "2 BOX", "BOX")
      return {
        raw,
        baseCode,
        uom: upperSuffix,
        rawUom,
        packSize: 0,
        isWholeUnit: true,
        normalizedCode: `${baseCode} - ${rawUom}`
      };
    }
    const baseOnly = raw.match(/^([A-Za-z0-9]+)$/);
    if (baseOnly) {
      return { raw, baseCode: baseOnly[1], uom: '', rawUom: '', packSize: 0, isWholeUnit: true, normalizedCode: baseOnly[1] };
    }
    // General fallback
    const parts = raw.split(/\s*[-–—]\s*/);
    const baseCode = (parts[0] || '').trim().replace(/\s+/g, '');
    const rawUom = (parts.slice(1).join('-') || '').trim();
    const uomPart = rawUom.toUpperCase();
    const numTail = uomPart.match(/^([A-Z]+?)\s*(\d+)$/);
    return {
      raw,
      baseCode,
      uom: numTail ? numTail[1] : uomPart,
      rawUom,
      packSize: numTail ? (parseInt(numTail[2], 10) || 0) : 0,
      isWholeUnit: !numTail,
      normalizedCode: rawUom ? `${baseCode} - ${rawUom}` : baseCode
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

  // Parse Xilnex "full item code with UOM" CSV and preserve existing byBarcode map & brand/category metadata
  function parseFullItemCodeUomCsv(csvText, existingCatalog, options = {}) {
    const rows = parseCsvRows(csvText);
    if (!rows.length) throw new Error('CSV file is empty.');
    let headerIdx = 0;
    let sourceWriteTime = '';
    if (rows[0] && String(rows[0][0] || '').trim().startsWith('@@##')) {
      sourceWriteTime = String(rows[0][0]).replace(/^@@##\s*Write\s*Time\s*:\s*/i, '').trim();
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
    const colCode = findCol(['item code', 'itemcode', 'code'], 0);
    const colName = findCol(['name', 'item name', 'description'], 1);
    const colOh = findCol(['onhand quantity', 'onhand', 'available quantity'], 4);
    const colCustomCost = findCol(['custom cost'], 5);
    const colAvgCost = findCol(['avg cost', 'average cost'], 8);

    const baseMap = new Map();
    let totalRows = 0;
    let skippedDontUse = 0;
    for (let i = headerIdx + 1; i < rows.length; i++) {
      const r = rows[i];
      if (!r || !r.length) continue;
      const rawCode = String(r[colCode] || '').trim();
      if (!rawCode) continue;
      const parsed = parsePmgItemCode(rawCode);
      if (!parsed.baseCode) continue;
      if (/^DON.?_?T?_?USE/i.test(String(parsed.rawUom || '').trim())) {
        skippedDontUse++;
        continue;
      }
      if (!parsed.rawUom && !/^\d{5,8}$/.test(parsed.baseCode)) continue;
      totalRows++;

      if (!baseMap.has(parsed.baseCode)) {
        const prev = existingCatalog ? getBaseEntry(parsed.baseCode, existingCatalog) : null;
        baseMap.set(parsed.baseCode, {
          name: (prev && prev.name) || '',
          brand: (prev && prev.brand) || '',
          cat: (prev && prev.cat) || '',
          uoms: new Map()
        });
      }
      const entry = baseMap.get(parsed.baseCode);
      const name = String(r[colName] || '').trim();
      if (name) entry.name = name;
      const customCost = colCustomCost >= 0 ? (parseFloat(r[colCustomCost]) || 0) : 0;
      const avgCost = colAvgCost >= 0 ? (parseFloat(r[colAvgCost]) || 0) : 0;
      const cost = customCost > 0 ? customCost : avgCost;
      const oh = colOh >= 0 ? (parseFloat(r[colOh]) || 0) : 0;
      const uKey = String(parsed.rawUom || '').toUpperCase();
      if (!entry.uoms.has(uKey)) {
        entry.uoms.set(uKey, {
          suffix: parsed.rawUom || '',
          pack: getEffectivePackSize(parsed),
          cost,
          oh
        });
      }
    }

    const items = {};
    for (const [base, entry] of baseMap.entries()) {
      const list = Array.from(entry.uoms.values());
      if (list.length > 1) {
        const costAnchor = list.find((u) => u.pack === 1 && u.cost > 0) || list.find((u) => u.pack > 0 && u.cost > 0);
        if (costAnchor) {
          const uc = costAnchor.cost / costAnchor.pack;
          if (uc > 0) {
            list.forEach((u) => {
              if (!u.pack && u.cost > 0) {
                const ratio = u.cost / uc;
                const rounded = Math.round(ratio);
                if (rounded >= 1 && rounded <= 5000 && Math.abs(ratio - rounded) / rounded < 0.03) u.pack = rounded;
              }
            });
          }
        }
        const ohAnchor = list.find((u) => u.pack === 1 && u.oh > 0) || list.find((u) => u.pack > 0 && u.oh > 0);
        if (ohAnchor) {
          const totalU = ohAnchor.oh * ohAnchor.pack;
          if (totalU > 0) {
            list.forEach((u) => {
              if (!u.pack && u.oh > 0) {
                const ratio = totalU / u.oh;
                const rounded = Math.round(ratio);
                if (rounded >= 1 && rounded <= 5000 && Math.abs(ratio - rounded) / rounded < 0.03) u.pack = rounded;
              }
            });
          }
        }
        list.forEach((u) => {
          if (u.pack > 0) return;
          const m = String(u.suffix || '').trim().toUpperCase().match(/^(\d+)\s+([A-Z]+)$/);
          if (!m || !LEADING_MULT_UNITS.has(m[2])) return;
          const mult = parseInt(m[1], 10) || 0;
          const sib = list.find((s) => {
            if (s === u || !s.pack) return false;
            const ss = String(s.suffix || '').trim().toUpperCase();
            return ss === m[2] || new RegExp(`^${m[2]}\\s*\\d+$`).test(ss);
          });
          if (mult > 0 && sib && sib.pack > 0) u.pack = mult * sib.pack;
        });
      }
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

    // Normalize existing byBarcode values to bare baseCode so barcode scans search by Item Code
    const byBarcode = {};
    if (existingCatalog && existingCatalog.byBarcode) {
      Object.keys(existingCatalog.byBarcode).forEach((bcKey) => {
        const val = existingCatalog.byBarcode[bcKey];
        const rawArr = Array.isArray(val) ? val : [val];
        const bases = Array.from(new Set(rawArr.map((c) => parsePmgItemCode(c).baseCode).filter(Boolean)));
        if (bases.length === 1) byBarcode[bcKey] = bases[0];
        else if (bases.length > 1) byBarcode[bcKey] = bases;
      });
    }

    return {
      schemaVersion: 2,
      generatedAt: new Date().toISOString(),
      sourceWriteTime,
      sourceFileName: options.sourceFile || 'full item code with UOM.csv',
      authoritativeXilnexUoms: true,
      totalRows,
      uniqueBarcodes: Object.keys(byBarcode).length,
      uniqueBaseCodes: Object.keys(items).length,
      stats: {
        totalRows,
        uniqueBarcodes: Object.keys(byBarcode).length,
        uniqueBaseCodes: Object.keys(items).length,
        skippedDontUse,
        inferredStrips: 0
      },
      itemTupleFormat: '[name,brand,category,[[uomSuffix,packSize?]]]',
      byBarcode,
      items
    };
  }

  function mergeBarcodeCsvIntoAuthoritativeCatalog(bcCatalog, existingCatalog) {
    const byBarcode = {};
    if (bcCatalog && bcCatalog.byBarcode) {
      Object.keys(bcCatalog.byBarcode).forEach((bcKey) => {
        const val = bcCatalog.byBarcode[bcKey];
        const rawArr = Array.isArray(val) ? val : [val];
        const bases = Array.from(new Set(rawArr.map((c) => parsePmgItemCode(c).baseCode).filter(Boolean)));
        if (bases.length === 1) byBarcode[bcKey] = bases[0];
        else if (bases.length > 1) byBarcode[bcKey] = bases;
      });
    }
    const items = { ...(existingCatalog.items || {}) };
    if (bcCatalog && bcCatalog.byBase) {
      Object.keys(bcCatalog.byBase).forEach((base) => {
        const bEntry = bcCatalog.byBase[base];
        if (!items[base]) {
          items[base] = [
            bEntry.name || '',
            bEntry.brand || '',
            bEntry.cat || '',
            (bEntry.uoms || []).filter((u) => !u.inferred).map((u) => {
              const p = parsePmgItemCode(u.code);
              const suf = p.rawUom || u.uom || '';
              const pk = Number(u.packSize) || getEffectivePackSize(p);
              return pk > 0 ? [suf, pk] : [suf];
            })
          ];
        } else {
          const cur = items[base].slice();
          if (!cur[0] && bEntry.name) cur[0] = bEntry.name;
          if (!cur[1] && bEntry.brand) cur[1] = bEntry.brand;
          if (!cur[2] && bEntry.cat) cur[2] = bEntry.cat;
          items[base] = cur;
        }
      });
    }
    return {
      ...existingCatalog,
      schemaVersion: 2,
      generatedAt: new Date().toISOString(),
      authoritativeXilnexUoms: true,
      uniqueBarcodes: Object.keys(byBarcode).length,
      uniqueBaseCodes: Object.keys(items).length,
      stats: {
        totalRows: existingCatalog.totalRows || Object.keys(items).length,
        uniqueBarcodes: Object.keys(byBarcode).length,
        uniqueBaseCodes: Object.keys(items).length,
        inferredStrips: 0
      },
      byBarcode,
      items
    };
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
      const isXilnexAuth = Boolean(cat.authoritativeXilnexUoms);
      const uoms = rawUoms.map((u) => {
        if (!Array.isArray(u)) return null;
        const uomLabel = String(u[0] || '').trim();
        const rawFull = u[3] ? String(u[3]).trim() : (uomLabel ? `${base} - ${uomLabel}` : base);
        const p = parsePmgItemCode(rawFull);
        const explicitPack = Number(u[1]) || 0;
        const barcodes = Array.isArray(u[2]) ? u[2] : (u[2] ? [String(u[2])] : []);
        return {
          code: uomLabel ? `${base} - ${uomLabel}` : (p.normalizedCode || rawFull),
          uom: p.uom || uomLabel.replace(/\d+$/, '').toUpperCase(),
          rawUom: uomLabel || p.rawUom || '',
          packSize: explicitPack > 0 ? explicitPack : getEffectivePackSize(p),
          barcode: barcodes[0] ? String(barcodes[0]).trim() : '',
          inferred: false,
          xilnex: isXilnexAuth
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
    const hintStr = String(billedUomHint || '').trim();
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
        rawUom: o.rawUom || op.rawUom || o.uom || '',
        packSize: (Number(o.packSize) > 0) ? Number(o.packSize) : getEffectivePackSize(op)
      });
    };

    // Look up authoritative Xilnex / CSV UOMs FIRST so exact Xilnex spacing & packSize take priority
    const baseEntry = base ? getBaseEntry(base, cat) : null;
    const hasBaseUoms = Boolean(baseEntry && Array.isArray(baseEntry.uoms) && baseEntry.uoms.length > 0);
    const hasAuthoritativeXilnex = Boolean(cat && cat.authoritativeXilnexUoms && hasBaseUoms);

    const billedCompact = (parsed.normalizedCode && parsed.normalizedCode.includes('-'))
      ? compactUomKey(parsed.rawUom || parsed.uom)
      : compactUomKey(hintStr);

    let matchedBilledXilnex = null;
    if (hasBaseUoms && billedCompact) {
      matchedBilledXilnex = baseEntry.uoms.find((u) => {
        const uKey = compactUomKey(u.rawUom || u.code.split(/\s*[-–—]\s*/).slice(1).join('-'));
        return uKey && uKey === billedCompact;
      }) || null;
    }

    if (matchedBilledXilnex) {
      pushOpt({ ...matchedBilledXilnex, isBilled: true });
    } else if (parsed.normalizedCode && parsed.normalizedCode.includes('-')) {
      // Push billed code first if it includes a UOM suffix ("128457 - BOX100"), never pollute with bare "128457"
      pushOpt({
        code: parsed.normalizedCode,
        uom: parsed.uom,
        rawUom: parsed.rawUom || parsed.uom,
        packSize: getEffectivePackSize(parsed),
        barcode: '',
        inferred: false,
        isBilled: true
      });
    }

    // Known CSV / Drive JSON UOMs (exact Xilnex list when authoritativeXilnexUoms is true)
    if (hasBaseUoms) {
      baseEntry.uoms.forEach((u) => pushOpt({ ...u }));
    }

    // Custom user-added UOMs
    if (base) {
      getUserCustomUoms(base).forEach((u) => pushOpt({ ...u }));
    }

    // Only run AI-inferred STRIP<K> / single-unit rules when we do NOT have authoritative Xilnex UOMs for this item
    if (!hasAuthoritativeXilnex) {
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
            rawUom: `STRIP${sg.packSize}`,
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
            rawUom: singleUom,
            packSize: 1,
            barcode: '',
            inferred: true,
            inferredSource: 'single_unit_rule'
          });
        }
      }
    }

    // Final fallback if zero UOM-suffixed options exist
    if (opts.length === 0 && parsed.normalizedCode) {
      pushOpt({
        code: parsed.normalizedCode,
        uom: parsed.uom,
        rawUom: parsed.rawUom || parsed.uom,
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
      // Force one-time refresh if cached IndexedDB catalog is legacy schema v1 (without authoritative Xilnex UOMs)
      const needsSchemaUpgrade = Boolean(memCatalog && !memCatalog.authoritativeXilnexUoms);
      const currentVer = (force || needsSchemaUpgrade) ? '' : (memMeta?.version || '');
      const url = `${apiUrl}?action=getBarcodeCatalog&knownVersion=${encodeURIComponent(currentVer)}&_t=${Date.now()}`;
      const res = await fetch(url, { method: 'GET' });
      if (!res || !res.ok) return memCatalog;
      const json = await res.json().catch(() => null);
      if (!json || !json.success) return memCatalog;
      if (json.upToDate) return memCatalog;
      const cat = json.catalog || (json.data ? JSON.parse(json.data) : null);
      if (cat && (cat.byBarcode || cat.b)) {
        if (json.version) cat.version = json.version;
        if (json.updatedAt) cat.updatedAt = json.updatedAt;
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
    const rows = parseCsvRows(text);
    const hdrIdx = (rows[0] && String(rows[0][0] || '').trim().startsWith('@@##')) ? 1 : 0;
    const hdrLower = (rows[hdrIdx] || []).map((h) => String(h || '').trim().toLowerCase());
    const hasBarcodeCol = hdrLower.some((h) => h.includes('barcode'));

    const existing = await loadCatalogFromIdb();
    let catalog;
    let mode;
    if (hasBarcodeCol) {
      mode = 'barcode';
      const bcCat = parseFullBarcodeListCsv(text, { sourceFile: file.name || 'FULL BARCODE LIST.csv' });
      catalog = (existing && existing.authoritativeXilnexUoms)
        ? mergeBarcodeCsvIntoAuthoritativeCatalog(bcCat, existing)
        : bcCat;
    } else {
      mode = 'uom';
      catalog = parseFullItemCodeUomCsv(text, existing, { sourceFile: file.name || 'full item code with UOM.csv' });
    }

    await saveCatalogToIdb(catalog);
    let cloudOk = false;
    if (opts.syncCloud !== false) {
      cloudOk = await uploadCatalogToCloud(catalog);
    }
    return { catalog, cloudOk, mode };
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
    parseFullItemCodeUomCsv,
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
