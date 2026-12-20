// js/inventory.js — Module 1: Inventory Replenishment Engine
'use strict';

// ─── STATE ────────────────────────────────────────────────────────────────────
let inventoryData = [];  // Raw parsed rows from Xilnex CSV
let inventoryGrid = [];  // Calculated rows
let interBranchTransfers = []; // List of near-expiry clearance items transferred from sister branches
let stockAgingMap = new Map(); // Key: uppercase itemCode / compositeKey -> { agedQty, totalOh, avgCost, agedValue, isAged }
let skuAgingSummaryMap = new Map(); // Key: uppercase baseCode -> { baseCode, hasAgedStock, totalAgedValue, agedBreakdown: [] }
let skuSalesTrendMap = new Map(); // Key: uppercase itemCode / compositeKey -> { m2Qty, m1Qty, latestQty, momentumPct, direction, unconstrainedAds }
let baseProductTrendMap = new Map(); // Key: uppercase baseCode -> { direction, momentumPct, latestUnits, prevUnits }
let stockAgingStatus = { connected: false, skuCount: 0, agedCount: 0, totalAgedValue: 0, source: 'None' };
let invActiveFilterPill = 'ALL'; // 'ALL', 'REORDER', 'MOMENTUM', 'STOCKOUT', 'AGING_LOCKED', 'SURPLUS'

// ─── GOOGLE CLOUD ECOSYSTEM SYNC CONFIG (NON-PATIENT OPERATIONS) ─────────────
const PMG_INV_CLOUD_URL = (typeof window !== 'undefined' && window.PMG_SCHEDULE_API_URL) || 'https://script.google.com/macros/s/AKfycbyYfM2i7OXo6WojdLv7KwohWD4qnPfwsq-dCH6ECoEhtPnfKJnM8jKCzOC_dB9hSljVdQ/exec';
const INV_CLOUD_VAULT_KEY = 'PMG_INVENTORY_REPLENISHMENT_VAULT_KS01';
const STORAGE_INV_SUPPLIER_OVERRIDES = 'pmg_inv_supplier_overrides';
const STORAGE_INV_PARAMS = 'pmg_inv_params_v1';
const STORAGE_INV_PO_HISTORY = 'pmg_inv_po_history_v1';
const STORAGE_INV_LOCAL_UPDATED_AT = 'pmg_inv_local_updated_at';
let invSupplierOverrides = {};
let invPoHistoryLog = [];
let invCloudPushTimer = null;

function loadInventoryCloudPrefs() {
  try {
    const supRaw = localStorage.getItem(STORAGE_INV_SUPPLIER_OVERRIDES);
    if (supRaw) invSupplierOverrides = JSON.parse(supRaw) || {};
  } catch (_) { invSupplierOverrides = {}; }
  try {
    const poRaw = localStorage.getItem(STORAGE_INV_PO_HISTORY);
    if (poRaw) invPoHistoryLog = JSON.parse(poRaw) || [];
  } catch (_) { invPoHistoryLog = []; }
  try {
    const paramRaw = localStorage.getItem(STORAGE_INV_PARAMS);
    if (paramRaw && typeof document !== 'undefined') {
      const p = JSON.parse(paramRaw);
      ['paramSalesWindow', 'paramLeadTime', 'paramSafetyDays', 'paramTargetDays'].forEach(id => {
        const el = document.getElementById(id);
        const keyMap = {
          paramSalesWindow: 'salesWindow',
          paramLeadTime: 'leadTime',
          paramSafetyDays: 'safetyDays',
          paramTargetDays: 'targetDays'
        };
        if (el && p && p[keyMap[id]] !== undefined) el.value = p[keyMap[id]];
      });
      const strictEl = document.getElementById('paramZeroSalesStrict');
      if (strictEl && p && typeof p.zeroSalesStrict === 'boolean') {
        strictEl.checked = p.zeroSalesStrict;
      }
    }
  } catch (_) {}
}

function saveInventoryParamsToLocal() {
  try {
    const p = getParams();
    const nowIso = new Date().toISOString();
    p.updatedAt = nowIso;
    localStorage.setItem(STORAGE_INV_PARAMS, JSON.stringify(p));
    localStorage.setItem(STORAGE_INV_LOCAL_UPDATED_AT, nowIso);
    localStorage.setItem(STORAGE_INV_SUPPLIER_OVERRIDES, JSON.stringify(invSupplierOverrides));
    localStorage.setItem(STORAGE_INV_PO_HISTORY, JSON.stringify(invPoHistoryLog.slice(0, 50)));
    scheduleInventoryCloudPush();
  } catch (_) {}
}

function scheduleInventoryCloudPush() {
  if (typeof window === 'undefined' || !PMG_INV_CLOUD_URL) return;
  if (invCloudPushTimer) clearTimeout(invCloudPushTimer);
  invCloudPushTimer = setTimeout(() => {
    pushInventoryConfigToGoogleCloud(true).catch(() => {});
  }, 1500);
}

async function pushInventoryConfigToGoogleCloud(silent = true) {
  if (!PMG_INV_CLOUD_URL) return false;
  try {
    const session = typeof getSession === 'function' ? getSession() : null;
    const updatedBy = (session && session.displayName) || 'Pharmacist';
    const nowIso = new Date().toISOString();
    try { localStorage.setItem(STORAGE_INV_LOCAL_UPDATED_AT, nowIso); } catch (_) {}
    const payload = {
      version: '1.0',
      lastUpdated: nowIso,
      updatedBy,
      params: typeof getParams === 'function' ? getParams() : {},
      supplierOverrides: invSupplierOverrides || {},
      poHistory: (invPoHistoryLog || []).slice(0, 50)
    };
    const res = await fetch(PMG_INV_CLOUD_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({
        branch: INV_CLOUD_VAULT_KEY,
        schedule: payload,
        updatedBy
      }),
      redirect: 'follow'
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return true;
  } catch (err) {
    if (!silent) console.warn('[PMG Inventory Cloud Push]', err.message);
    return false;
  }
}

async function syncInventoryConfigWithGoogleCloud(silent = true) {
  if (!PMG_INV_CLOUD_URL) return false;
  try {
    const res = await fetch(`${PMG_INV_CLOUD_URL}?branch=${encodeURIComponent(INV_CLOUD_VAULT_KEY)}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const cloudCfg = (data && data.success && data.schedule) ? data.schedule : null;
    if (cloudCfg && typeof cloudCfg === 'object') {
      if (cloudCfg.supplierOverrides && typeof cloudCfg.supplierOverrides === 'object') {
        invSupplierOverrides = { ...cloudCfg.supplierOverrides, ...invSupplierOverrides };
        localStorage.setItem(STORAGE_INV_SUPPLIER_OVERRIDES, JSON.stringify(invSupplierOverrides));
      }
      if (Array.isArray(cloudCfg.poHistory) && cloudCfg.poHistory.length > 0) {
        const seen = new Set(invPoHistoryLog.map(x => x.id));
        cloudCfg.poHistory.forEach(item => {
          if (item && item.id && !seen.has(item.id)) {
            invPoHistoryLog.push(item);
            seen.add(item.id);
          }
        });
        invPoHistoryLog.sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''));
        invPoHistoryLog = invPoHistoryLog.slice(0, 50);
        localStorage.setItem(STORAGE_INV_PO_HISTORY, JSON.stringify(invPoHistoryLog));
      }
      if (cloudCfg.params && typeof cloudCfg.params === 'object') {
        const localTs = (() => { try { return localStorage.getItem(STORAGE_INV_LOCAL_UPDATED_AT) || ''; } catch (_) { return ''; } })();
        const shouldApplyCloudParams = !localTs || !cloudCfg.lastUpdated || String(cloudCfg.lastUpdated) >= String(localTs);
        if (shouldApplyCloudParams) {
          localStorage.setItem(STORAGE_INV_PARAMS, JSON.stringify(cloudCfg.params));
          if (cloudCfg.lastUpdated) {
            try { localStorage.setItem(STORAGE_INV_LOCAL_UPDATED_AT, String(cloudCfg.lastUpdated)); } catch (_) {}
          }
          if (typeof document !== 'undefined') {
            ['paramSalesWindow', 'paramLeadTime', 'paramSafetyDays', 'paramTargetDays'].forEach(id => {
              const el = document.getElementById(id);
              const k = id === 'paramSalesWindow' ? 'salesWindow' : id === 'paramLeadTime' ? 'leadTime' : id === 'paramSafetyDays' ? 'safetyDays' : 'targetDays';
              if (el && cloudCfg.params[k] !== undefined) el.value = cloudCfg.params[k];
            });
            if (typeof cloudCfg.params.zeroSalesStrict === 'boolean') {
              const strictEl = document.getElementById('paramZeroSalesStrict');
              if (strictEl) strictEl.checked = cloudCfg.params.zeroSalesStrict;
            }
          }
        }
      }
    }
    return true;
  } catch (err) {
    if (!silent) console.warn('[PMG Inventory Cloud Sync]', err.message);
    return false;
  }
}

// ─── UNIVERSAL PACKAGING SPECIFICATION & UOM MULTIPLIER PARSER ────────────────
/**
 * Normalizes UOM strings to standard catalog formats
 */
function normalizeUom(val) {
  if (!val) return 'PCS';
  const s = String(val).trim().toUpperCase();
  if (s === 'PC' || s === 'PCS' || s === 'PIECE' || s === 'PIECES' || s === 'UNIT' || s === 'UNITS' || s === 'EA' || s === 'EACH') return 'PCS';
  if (s === 'BOX' || s === 'BOXES' || s === 'BX') return 'BOX';
  if (s === 'STRIP' || s === 'STRIPS' || s === 'STP') return 'STRIP';
  if (s === 'SAC' || s === 'SACHET' || s === 'SACHETS') return 'SAC';
  if (s === 'BOT' || s === 'BOTTLE' || s === 'BOTTLES' || s === 'BTL') return 'BOT';
  if (s === 'TAB' || s === 'TABLET' || s === 'TABLETS') return 'TAB';
  if (s === 'CAP' || s === 'CAPSULE' || s === 'CAPSULES') return 'CAP';
  if (s === 'PACK' || s === 'PACKS' || s === 'PK' || s === 'PKT') return 'PACK';
  if (s === 'TUBE' || s === 'TUBES') return 'TUBE';
  if (s === 'CAN' || s === 'CANS' || s === 'TIN' || s === 'TINS') return 'CAN';
  if (s === 'TWINPACK' || s === 'TWIN') return 'TWINPACK';
  if (s === 'CTN' || s === 'CARTON' || s === 'CARTONS') return 'CTN';
  if (s === 'VIAL' || s === 'VIALS') return 'VIAL';
  if (s === 'AMP' || s === 'AMPOULE' || s === 'AMPOULES') return 'AMP';
  if (s === 'BLIST' || s === 'BLISTER' || s === 'BLISTERS') return 'BLIST';
  if (s === 'JAR' || s === 'JARS') return 'JAR';
  if (s === 'ROLL' || s === 'ROLLS') return 'ROLL';
  if (s === 'SHEET' || s === 'SHEETS') return 'SHEET';
  return s;
}

// Dynamic knowledge base of packaging multipliers discovered from Item Code suffixes
const knownBaseCodeBoxMultipliers = new Map([
  ['114682', 30], // JH P2: box30 = 30 sachets
]);

/**
 * Universal Multi-UOM & Packaging Specification Parser
 * Supports any packaging descriptor:
 * - <UOM><NUMBER>: BOX70, BOX200, CTN12, VIAL10, TUBE5, CAN6, BOT25, PACK10, SAC30, etc.
 * - Compound packs: TWINPACK (2 boxes / 2x box size), TRIPLEPACK (3 boxes / 3x box size)
 * - Single units: UNIT, PIECE, PCS, SAC, STRIP, BOTTLE, CAN, VIAL, TUBE, JAR, ROLL, SHEET, etc.
 */
function parseUniversalPackaging(rawItemCode, rawUom) {
  const codeStr = String(rawItemCode || '').trim();
  const uomCol = String(rawUom || '').trim();
  
  let baseCode = codeStr;
  let suffixStr = '';
  const dashIdx = codeStr.indexOf('-');
  if (dashIdx !== -1) {
    baseCode = codeStr.substring(0, dashIdx).trim().toUpperCase();
    suffixStr = codeStr.substring(dashIdx + 1).trim();
  } else {
    baseCode = codeStr.toUpperCase();
  }

  // Determine packaging descriptor: prioritize embedded suffix, then UOM column
  const candidate = (suffixStr || uomCol || 'UNIT').toUpperCase();
  const clean = candidate.replace(/[^A-Z0-9]/g, '');

  let baseUom = 'UNIT';
  let packMultiplier = 1;
  let label = candidate;

  if (clean.includes('TWINPACK') || clean.includes('TWIN')) {
    baseUom = 'TWINPACK';
    const boxMul = knownBaseCodeBoxMultipliers.get(baseCode) || 1;
    packMultiplier = 2 * boxMul;
    label = boxMul > 1 ? `Twinpack (2 Boxes of ${boxMul} = ${packMultiplier} Units)` : 'Twinpack (2 Units)';
  } else if (clean.includes('TRIPLEPACK') || clean.includes('TRIPACK')) {
    baseUom = 'TRIPLEPACK';
    const boxMul = knownBaseCodeBoxMultipliers.get(baseCode) || 1;
    packMultiplier = 3 * boxMul;
    label = boxMul > 1 ? `Triplepack (3 Boxes of ${boxMul} = ${packMultiplier} Units)` : 'Triplepack (3 Units)';
  } else {
    // Universal regex for <UOM_LETTERS><NUMBER> e.g. BOX70, BOX200, CTN12, VIAL10, TUBE5, BOT25, PACK10
    const match = clean.match(/^([A-Z]+)(\d+)$/);
    if (match) {
      baseUom = match[1];
      packMultiplier = parseInt(match[2], 10) || 1;
      label = `${baseUom} of ${packMultiplier}`;
      // Register discovered box/container size for compound pack calculations (e.g. twinpack)
      if (['BOX', 'BOT', 'CAN', 'PACK', 'CTN', 'TUBE', 'VIAL'].includes(baseUom)) {
        knownBaseCodeBoxMultipliers.set(baseCode, packMultiplier);
      }
    } else {
      baseUom = clean || 'UNIT';
      packMultiplier = 1;
      label = `1 ${baseUom}`;
    }
  }

  // Order UOM strictly reflects the specific unit from row (e.g. BOX70, UNIT, PIECE, BOX200, CTN12, SAC)
  const orderUom = (suffixStr || uomCol || 'PCS').toUpperCase();

  return {
    baseCode,
    baseUom,
    packMultiplier,
    label,
    orderUom,
    compositeKey: `${baseCode}::${orderUom}`,
    exactCode: codeStr.toUpperCase()
  };
}

// Backwards-compatible aliases
const extractItemCodeAndUom = (code, uom) => {
  const p = parseUniversalPackaging(code, uom);
  return { exactCode: p.exactCode, baseCode: p.baseCode, orderUom: p.orderUom, compositeKey: p.compositeKey };
};
const parsePackagingSpecification = (code) => {
  const p = parseUniversalPackaging(code, '');
  return {
    smallestUomUnits: p.packMultiplier,
    baseCode: p.baseCode,
    suffix: p.orderUom,
    label: p.label,
    displayTag: p.label,
    unitType: p.orderUom
  };
};

// ─── STOCK AGING & SALES TREND STORAGE INTEGRATION ───────────────────────────
function syncStockAgingFromStorage() {
  try {
    let syncedAging = false;
    let syncedTrends = false;

    // 1. Try Performance Suite active state
    const rawPerf = localStorage.getItem('pmg_perf_active_state_v1');
    if (rawPerf) {
      const parsed = JSON.parse(rawPerf);
      if (parsed?.stockAgingLatest?.items && Array.isArray(parsed.stockAgingLatest.items) && parsed.stockAgingLatest.items.length > 0) {
        ingestStockAgingItems(parsed.stockAgingLatest.items, 'Performance Suite State');
        syncedAging = true;
      }
      if (parsed?.itemSalesLatest?.items && Array.isArray(parsed.itemSalesLatest.items) && parsed.itemSalesLatest.items.length > 0) {
        ingestSalesTrendItems(parsed.itemSalesLatest.items, parsed.itemSalesPrevYear?.items || []);
        syncedTrends = true;
      }
      if (syncedAging && syncedTrends) return true;
    }

    // 2. Try window.PMG_PERFORMANCE_SAMPLE_DATA fallback if in demo/preloaded state
    if (typeof window !== 'undefined' && window.PMG_PERFORMANCE_SAMPLE_DATA) {
      const sample = window.PMG_PERFORMANCE_SAMPLE_DATA;
      if (!syncedAging && sample.stockAgingLatest?.items && Array.isArray(sample.stockAgingLatest.items)) {
        ingestStockAgingItems(sample.stockAgingLatest.items, 'Preloaded October 2026 Sample');
        syncedAging = true;
      }
      if (!syncedTrends && sample.itemSalesLatest?.items && Array.isArray(sample.itemSalesLatest.items)) {
        ingestSalesTrendItems(sample.itemSalesLatest.items, sample.itemSalesPrevYear?.items || []);
        syncedTrends = true;
      }
      if (syncedAging && syncedTrends) return true;
    }

    // 3. Try dedicated Stock Aging cache
    const rawAging = localStorage.getItem('pmg_stock_aging_cache_v1');
    if (rawAging && !syncedAging) {
      const parsed = JSON.parse(rawAging);
      if (Array.isArray(parsed) && parsed.length > 0) {
        ingestStockAgingItems(parsed, 'Stock Aging Cache');
        syncedAging = true;
      }
    }

    if (syncedAging || syncedTrends) return true;
  } catch (err) {
    console.warn('[Replenishment] Error syncing stock aging and trends from storage:', err);
  }
  updateAgingStatusUI();
  return false;
}

function ingestStockAgingItems(items, sourceName) {
  stockAgingMap.clear();
  skuAgingSummaryMap.clear();
  let agedCount = 0;
  let totalAgedVal = 0;

  (items || []).forEach(it => {
    const pack = parseUniversalPackaging(it.itemCode, it.uom);
    if (!pack.baseCode) return;
    const agedQty = (it.d150_180 || 0) + (it.d180_210 || 0) + (it.d210_240 || 0) +
                    (it.d240_270 || 0) + (it.d270_300 || 0) + (it.d300_330 || 0) +
                    (it.d330_360 || 0) + (it.above1Yr || 0);
    const cost = it.avgCost || it.averageCost || it.unitCost || 0;
    const agedValue = +(agedQty * cost).toFixed(2);
    const isAged = agedQty > 0;

    const record = {
      itemCode: pack.exactCode,
      baseCode: pack.baseCode,
      uom: pack.orderUom,
      packMultiplier: pack.packMultiplier,
      compositeKey: pack.compositeKey,
      itemName: it.itemName || '',
      category: it.category || '',
      ohQty: it.ohQty || 0,
      avgCost: cost,
      agedQty,
      agedValue,
      isAged
    };

    // Specific UOM mapping
    stockAgingMap.set(pack.compositeKey, record);
    stockAgingMap.set(pack.exactCode, record);

    // Aggregate to Item/SKU level across all UOM variants
    if (!skuAgingSummaryMap.has(pack.baseCode)) {
      skuAgingSummaryMap.set(pack.baseCode, {
        baseCode: pack.baseCode,
        hasAgedStock: false,
        totalAgedValue: 0,
        agedBreakdown: []
      });
    }

    if (isAged) {
      const summary = skuAgingSummaryMap.get(pack.baseCode);
      summary.hasAgedStock = true;
      summary.totalAgedValue += agedValue;
      summary.agedBreakdown.push(`${agedQty} ${pack.orderUom} (RM ${agedValue.toFixed(2)})`);
      agedCount++;
      totalAgedVal += agedValue;
    }
  });

  stockAgingStatus = {
    connected: true,
    skuCount: stockAgingMap.size,
    agedCount,
    totalAgedValue: +totalAgedVal.toFixed(2),
    source: sourceName || 'Live Ingestion'
  };

  updateAgingStatusUI();
  if (inventoryData.length > 0) recalcInventory();

  // Cross-module sync with Pricing Intelligence & Strategic SWOT Matrix
  if (typeof window !== 'undefined' && window.pmgPricing && typeof window.pmgPricing.ingestAgingData === 'function') {
    try {
      window.pmgPricing.ingestAgingData(items, sourceName || 'Live Ingestion');
      if (typeof window.pmgPricing.autoAnalyzeAllSkus === 'function') {
        window.pmgPricing.autoAnalyzeAllSkus(false);
      } else {
        window.pmgPricing.render();
      }
    } catch (e) {
      console.warn('[Replenishment] Error propagating aging data to Pricing Intelligence:', e);
    }
  }
}

/**
 * Ingests multi-month sales comparisons by exact Item Code and UOM,
 * AND aggregates total consumer demand across all packaging variants of the same item code.
 */
function ingestSalesTrendItems(latestItems, prevItems) {
  skuSalesTrendMap.clear();
  baseProductTrendMap.clear();
  const prevMap = new Map();
  const baseCodePrevUnits = new Map();
  const baseCodeLatestUnits = new Map();

  (prevItems || []).forEach(it => {
    const pack = parseUniversalPackaging(it.itemCode, it.uom);
    prevMap.set(pack.compositeKey, it);
    prevMap.set(pack.exactCode, it);

    const qty = parseFloat(it.qty !== undefined ? it.qty : it.salesQty) || 0;
    const smallestUnits = qty * pack.packMultiplier;
    baseCodePrevUnits.set(pack.baseCode, (baseCodePrevUnits.get(pack.baseCode) || 0) + smallestUnits);
  });

  (latestItems || []).forEach(it => {
    const pack = parseUniversalPackaging(it.itemCode, it.uom);
    const prev = prevMap.get(pack.compositeKey) || prevMap.get(pack.exactCode);
    const latestQty = parseFloat(it.qty !== undefined ? it.qty : it.salesQty) || 0;
    const prevQty = prev ? (parseFloat(prev.qty !== undefined ? prev.qty : prev.salesQty) || 0) : 0;

    const diffQty = latestQty - prevQty;
    const diffPct = prevQty > 0 ? ((latestQty - prevQty) / prevQty) * 100 : (latestQty > 0 ? 100 : 0);
    const direction = diffPct >= 10 ? 'UP' : (diffPct <= -10 ? 'DOWN' : 'FLAT');

    const record = {
      direction,
      momentumPct: +diffPct.toFixed(1),
      diffQty,
      latestQty,
      prevQty,
      uom: pack.orderUom,
      packMultiplier: pack.packMultiplier,
      unconstrainedAds: prevQty > 0 ? +(prevQty / 30).toFixed(3) : 0,
      isZeroRecent: latestQty === 0
    };

    skuSalesTrendMap.set(pack.compositeKey, record);
    skuSalesTrendMap.set(pack.exactCode, record);

    const smallestUnits = latestQty * pack.packMultiplier;
    baseCodeLatestUnits.set(pack.baseCode, (baseCodeLatestUnits.get(pack.baseCode) || 0) + smallestUnits);
  });

  // Calculate aggregated cross-UOM momentum for each base product across both prior and latest periods
  const allBaseCodes = new Set([...baseCodePrevUnits.keys(), ...baseCodeLatestUnits.keys()]);
  allBaseCodes.forEach(baseCode => {
    const latestUnits = baseCodeLatestUnits.get(baseCode) || 0;
    const prevUnits = baseCodePrevUnits.get(baseCode) || 0;
    const diffPct = prevUnits > 0 ? ((latestUnits - prevUnits) / prevUnits) * 100 : (latestUnits > 0 ? 100 : 0);
    const direction = diffPct >= 10 ? 'UP' : (diffPct <= -10 ? 'DOWN' : 'FLAT');
    baseProductTrendMap.set(baseCode, {
      direction,
      momentumPct: +diffPct.toFixed(1),
      latestUnits,
      prevUnits
    });
  });
}

function updateAgingStatusUI() {
  const pill = document.getElementById('invAgingStatusPill');
  const desc = document.getElementById('invAgingStatusDesc');
  if (!pill) return;

  if (stockAgingStatus.connected) {
    pill.className = 'px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30';
    pill.textContent = `✓ Active (${stockAgingStatus.agedCount} Aged SKUs Monitored)`;
    if (desc) {
      desc.innerHTML = `Stock Aging interlock active (source: <b>${stockAgingStatus.source}</b>): <b>${stockAgingStatus.skuCount}</b> SKUs monitored (${stockAgingStatus.agedCount} aged &ge; 150d, RM ${stockAgingStatus.totalAgedValue.toLocaleString()}). Direct lock active until SOH &lt; 2 mo.`;
    }
  } else {
    pill.className = 'px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-500/20 text-amber-300 border border-amber-400/30';
    pill.textContent = '⚠ Standalone Mode (Upload Aging CSV to Interlock)';
    if (desc) {
      desc.textContent = 'Upload [Admin] Aging CSV or sync from Performance Suite to enforce Rule 1 (direct lock on aging stock until < 2 mo cover).';
    }
  }
}

async function handleAgingFileUpload(file) {
  try {
    const text = await file.text();
    const lines = text.split(/\r?\n/).filter(l => l.trim().length > 0);
    let headerIdx = -1;
    for (let i = 0; i < Math.min(lines.length, 30); i++) {
      const lower = lines[i].toLowerCase();
      if (lower.includes('item code') && lower.includes('category') && (lower.includes('150-180') || lower.includes('oh qty'))) {
        headerIdx = i;
        break;
      }
    }
    if (headerIdx === -1) {
      alert('Could not locate Aging header in uploaded file. Please ensure it is a Xilnex [Admin] Aging export.');
      return;
    }

    const items = [];
    for (let i = headerIdx + 1; i < lines.length; i++) {
      const parseResult = Papa.parse(lines[i]);
      const cols = (parseResult && parseResult.data && parseResult.data[0]) || [];
      const code = (cols[0] || '').trim();
      if (!code || code.toLowerCase() === 'grand total') continue;
      const itemName = (cols[1] || '').trim();
      const category = (cols[2] || '').trim();
      const parseNum = v => parseFloat(String(v || '').replace(/[^0-9.-]/g, '')) || 0;
      const ohQty = parseNum(cols[3]);
      const avgCost = parseNum(cols[4]);
      const d150_180 = parseNum(cols[5]);
      const d180_210 = parseNum(cols[6]);
      const d210_240 = parseNum(cols[7]);
      const d240_270 = parseNum(cols[8]);
      const d270_300 = parseNum(cols[9]);
      const d300_330 = parseNum(cols[10]);
      const d330_360 = parseNum(cols[11]);
      const above1Yr = parseNum(cols[12]);

      items.push({
        itemCode: code, itemName, category, ohQty, avgCost,
        d150_180, d180_210, d210_240, d240_270, d270_300, d300_330, d330_360, above1Yr
      });
    }

    try {
      localStorage.setItem('pmg_stock_aging_cache_v1', JSON.stringify(items));
    } catch(e) {}

    ingestStockAgingItems(items, file.name);
    alert(`✓ Successfully loaded Stock Aging report (${items.length} SKUs). Replenishment engine now locked to aging guidelines.`);
  } catch(err) {
    alert('Failed to parse Aging file: ' + err.message);
  }
}

/**
 * Universal Item-Level Stock Aging Interlock
 * If ANY UOM variant of this SKU has aging stock (>= 150d), returns aging info
 * so the replenishment engine can strictly enforce the direct lock until stock < 2 mo.
 */
function getStockAgingForItem(itemCode, orderUom) {
  const pack = parseUniversalPackaging(itemCode, orderUom);
  const skuSummary = skuAgingSummaryMap.get(pack.baseCode);
  const specific = stockAgingMap.get(pack.compositeKey) || stockAgingMap.get(pack.exactCode);

  const hasAged = (specific && specific.isAged && specific.agedQty > 0) || 
                  (skuSummary && skuSummary.hasAgedStock);

  if (!hasAged) return null;

  const breakdownText = (skuSummary && skuSummary.agedBreakdown.length > 0)
    ? skuSummary.agedBreakdown.join(', ')
    : `${specific?.agedQty || 0} ${pack.orderUom}`;

  return {
    isAged: true,
    hasAgedStock: true,
    specificAgedQty: specific ? specific.agedQty : 0,
    specificUom: pack.orderUom,
    totalAgedValue: skuSummary ? +skuSummary.totalAgedValue.toFixed(2) : (specific ? specific.agedValue : 0),
    breakdownText
  };
}

// ─── MULTI-MONTH SALES TREND & CROSS-UOM MOMENTUM DETECTOR ──────────────────
function detectItemSalesTrend(row, baselineAds, rowUom) {
  const code = String(resolveCol(row, ['Item Code', 'Item_Code', 'ItemCode', 'SKU', 'Code'])).trim().toUpperCase();
  const pack = parseUniversalPackaging(code, rowUom);

  // 1. Check if row itself has month columns (e.g. Month 1, Month 2, Latest, M-1, M-2)
  const m2 = parseFloat(resolveCol(row, ['Sales_M2', 'Month 2 Qty', 'Qty_M2', 'M-2 Qty', 'Month2'])) || 0;
  const m1 = parseFloat(resolveCol(row, ['Sales_M1', 'Month 1 Qty', 'Qty_M1', 'M-1 Qty', 'Month1'])) || 0;
  const mLatest = parseFloat(resolveCol(row, ['Sales_Latest', 'Latest Qty', 'Qty_Latest', 'Current Month Qty'])) || 0;

  if (m1 > 0 || mLatest > 0) {
    const prior = m1 || m2 || 0;
    const diffPct = prior > 0 ? ((mLatest - prior) / prior) * 100 : (mLatest > 0 ? 100 : 0);
    return {
      direction: diffPct >= 10 ? 'UP' : (diffPct <= -10 ? 'DOWN' : 'FLAT'),
      momentumPct: diffPct,
      unconstrainedAds: prior > 0 ? (prior / 30) : baselineAds,
      prevQty: prior,
      latestQty: mLatest,
      isZeroRecent: mLatest === 0,
      uom: pack.orderUom
    };
  }

  // 2. Cross-UOM trend resolution:
  // Check specific UOM trend AND overall base product trend
  const specificTrend = skuSalesTrendMap.get(pack.compositeKey) || skuSalesTrendMap.get(pack.exactCode);
  const baseProductTrend = baseProductTrendMap.get(pack.baseCode);

  // If specific UOM has an explicit UP trend, use it
  if (specificTrend && specificTrend.direction === 'UP') {
    return specificTrend;
  }
  // If overall product consumption surged (e.g. loose sachet/strip sales surging), inherit the surge for Order UOM!
  if (baseProductTrend && baseProductTrend.direction === 'UP') {
    return {
      direction: 'UP',
      momentumPct: baseProductTrend.momentumPct,
      unconstrainedAds: baselineAds,
      isZeroRecent: false,
      isProductWideSurge: true,
      uom: pack.orderUom
    };
  }

  // If specific UOM dropped, or overall product consumption collapsed
  if (specificTrend && specificTrend.direction === 'DOWN') {
    return specificTrend;
  }
  if (baseProductTrend && baseProductTrend.direction === 'DOWN') {
    return {
      direction: 'DOWN',
      momentumPct: baseProductTrend.momentumPct,
      unconstrainedAds: baselineAds,
      isZeroRecent: false,
      isProductWideDecay: true,
      uom: pack.orderUom
    };
  }

  if (specificTrend) return specificTrend;

  // 3. Fallback: evaluate single salesQty & Quantity On Hand
  const salesQty = parseFloat(resolveCol(row, ['Sales Qty', 'Sales_Qty', 'Sales Quantity', 'SalesQty', 'Qty Sold', 'Sales', 'Qty_Sold'])) || 0;
  const qoh = parseFloat(resolveCol(row, ['Quantity On Hand', 'QuantityOnHand', 'Quantity_On_Hand', 'SOH', 'Stock on Hand', 'StockOnHand'])) || 0;

  if (salesQty === 0) {
    return {
      direction: 'ZERO',
      momentumPct: -100,
      unconstrainedAds: 0,
      prevQty: 0,
      latestQty: 0,
      isZeroRecent: true,
      uom: pack.orderUom
    };
  }

  return {
    direction: 'FLAT',
    momentumPct: 0,
    unconstrainedAds: baselineAds,
    prevQty: salesQty,
    latestQty: salesQty,
    isZeroRecent: false,
    uom: pack.orderUom
  };
}

// ─── PARAMETERS (user-editable) ──────────────────────────────────────────────
function getParams() {
  const strictEl = document.getElementById('paramZeroSalesStrict');
  return {
    salesWindow:     parseInt(document.getElementById('paramSalesWindow')?.value, 10) || 180, // Default 180 days (6 months) as configured in UI
    leadTime:        parseInt(document.getElementById('paramLeadTime')?.value,    10) || 7,
    safetyDays:      parseInt(document.getElementById('paramSafetyDays')?.value,  10) || 30,
    targetDays:      parseInt(document.getElementById('paramTargetDays')?.value,  10) || 60, // HQ Standard: 2.0 months (60 days buffer)
    zeroSalesStrict: strictEl ? strictEl.checked : true, // Strict guard active by default
  };
}

// ─── INIT DROP ZONE ───────────────────────────────────────────────────────────
function initInventory() {
  const dropZone  = document.getElementById('invDropZone');
  const fileInput = document.getElementById('invFileInput');
  if (!dropZone || !fileInput) return;

  dropZone.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', e => {
    if (e.target.files.length) handleInventoryFile(e.target.files[0]);
  });
  dropZone.addEventListener('dragover',  e => { e.preventDefault(); dropZone.classList.add('drag-over'); });
  dropZone.addEventListener('dragleave', () => dropZone.classList.remove('drag-over'));
  dropZone.addEventListener('drop', e => {
    e.preventDefault();
    dropZone.classList.remove('drag-over');
    if (e.dataTransfer.files.length) handleInventoryFile(e.dataTransfer.files[0]);
  });

  const agingInput = document.getElementById('invAgingFileInput');
  if (agingInput) {
    agingInput.addEventListener('change', e => {
      if (e.target.files.length) handleAgingFileUpload(e.target.files[0]);
    });
  }

  // Load local overrides & sync non-patient inventory config from Google Cloud
  loadInventoryCloudPrefs();
  syncStockAgingFromStorage();
  if (typeof renderInvFy2027AutopilotBar === 'function') renderInvFy2027AutopilotBar();
  syncInventoryConfigWithGoogleCloud(true).catch(() => {});

  ['paramSalesWindow','paramLeadTime','paramSafetyDays','paramTargetDays'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('change', () => {
      saveInventoryParamsToLocal();
      if (inventoryData.length) recalcInventory();
    });
  });

  const strictCheck = document.getElementById('paramZeroSalesStrict');
  if (strictCheck) {
    strictCheck.addEventListener('change', () => {
      saveInventoryParamsToLocal();
      if (inventoryData.length) recalcInventory();
    });
  }

  let invSearchDebounceTimer = null;
  const searchEl = document.getElementById('invSearch');
  if (searchEl) {
    searchEl.addEventListener('input', () => {
      clearTimeout(invSearchDebounceTimer);
      invSearchDebounceTimer = setTimeout(() => renderInventoryGrid(false), 180);
    });
  }

  const vendorFilterEl = document.getElementById('invVendorFilter');
  if (vendorFilterEl) vendorFilterEl.addEventListener('change', () => renderInventoryGrid(false));

  const filterToggle = document.getElementById('invFilterReorder');
  if (filterToggle) filterToggle.addEventListener('change', () => renderInventoryGrid(false));

  const tryOutBtn = document.getElementById('invDownloadTryOutBtn');
  if (tryOutBtn) tryOutBtn.addEventListener('click', downloadTryOutCsv);

  const dlBtn = document.getElementById('invDownloadBtn');
  if (dlBtn) dlBtn.addEventListener('click', generatePOZip);
}

// ─── FILE PARSING ─────────────────────────────────────────────────────────────
async function handleInventoryFile(file) {
  const statusEl = document.getElementById('invStatus');
  if (statusEl) { statusEl.textContent = `Reading & scanning ${file.name}…`; statusEl.className = 'text-blue-600 text-sm mt-2'; }

  try {
    let text = await file.text();
    // Strip UTF-8 BOM if present
    if (text.charCodeAt(0) === 0xFEFF) {
      text = text.slice(1);
    }

    // Split lines and locate the actual header row (skipping @@##Write Time or comment headers)
    const rawLines = text.split(/\r?\n/);
    let headerIdx = 0;
    for (let i = 0; i < Math.min(rawLines.length, 30); i++) {
      const lineTrim = rawLines[i].trim();
      const lineLower = lineTrim.toLowerCase();
      // Skip metadata or comment lines starting with @@, ##, or //
      if (lineTrim.startsWith('@@') || lineTrim.startsWith('##') || lineTrim.startsWith('//')) {
        continue;
      }
      // Check if line contains essential Xilnex / standard inventory headers
      if ((lineLower.includes('item code') || lineLower.includes('item name') || lineLower.includes('stocktype') || lineLower.includes('preferred vendor') || lineLower.includes('quantity on hand')) && rawLines[i].includes(',')) {
        headerIdx = i;
        break;
      }
    }

    const cleanCsvText = headerIdx > 0 ? rawLines.slice(headerIdx).join('\r\n') : text;

    Papa.parse(cleanCsvText, {
      header: true,
      skipEmptyLines: true,
      dynamicTyping: false,
      complete(results) {
        if (!results.data || results.data.length === 0) {
          if (statusEl) statusEl.textContent = 'Error: CSV appears empty.';
          return;
        }

        // Keep rows that have an Item Code or Item Name, skipping any accidental repeated headers
        inventoryData = results.data.filter(r => {
          const code = resolveCol(r, ['Item Code', 'Item_Code', 'ItemCode', 'SKU', 'itemcode', 'Code']).trim();
          const name = resolveCol(r, ['Item Name', 'Item Description', 'Description', 'Desc', 'Name']).trim();
          if (!code && !name) return false;
          if (code.toLowerCase() === 'item code' || name.toLowerCase() === 'item name') return false;
          return true;
        });

        recalcInventory();
        populateVendorDropdown();
        if (statusEl) {
          statusEl.textContent = `✓ Successfully processed ${inventoryGrid.length} inventory items from ${file.name}`;
          statusEl.className = 'text-green-600 font-semibold text-sm mt-2';
        }
      },
      error(err) {
        if (statusEl) {
          statusEl.textContent = `Parse error: ${err.message}`;
          statusEl.className = 'text-red-600 text-sm mt-2';
        }
      }
    });
  } catch (err) {
    if (statusEl) {
      statusEl.textContent = `File read error: ${err.message}`;
      statusEl.className = 'text-red-600 text-sm mt-2';
    }
  }
}

// ─── COLUMN RESOLVER ─────────────────────────────────────────────────────────
function resolveCol(row, candidates) {
  for (const key of Object.keys(row)) {
    if (candidates.some(c => key.trim().toLowerCase() === c.toLowerCase())) return row[key];
  }
  return '';
}

// ─── CSV ESCAPE (RFC 4180) ──────────────────────────────────────────────────
function csvEscape(val) {
  if (val === null || val === undefined) return '';
  const str = String(val).trim();
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return '"' + str.replace(/"/g, '""') + '"';
  }
  return str;
}

// ─── SSJ PHARMA & VENDOR HELPERS ──────────────────────────────────────────
function isSSJPharmaVendor(vendorCode) {
  if (!vendorCode) return false;
  return vendorCode.trim().toUpperCase().includes('SSJ PHARMA');
}

function getOrderGroup(vendorCode, nonFunctionalField1) {
  if (isSSJPharmaVendor(vendorCode)) {
    const nff = (nonFunctionalField1 || '').trim();
    if (nff && nff !== '-') {
      return `${vendorCode} - ${nff}`;
    }
    return `${vendorCode} - OTHER`;
  }
  return vendorCode;
}

function cleanFileName(name) {
  return String(name || '')
    .replace(/[\\/:*?"<>|]/g, '_')
    .replace(/\s+/g, ' ')
    .trim();
}

function chunkRows(rows, maxSkus) {
  if (!maxSkus || maxSkus <= 0 || rows.length <= maxSkus) {
    return [rows];
  }
  const chunks = [];
  for (let i = 0; i < rows.length; i += maxSkus) {
    chunks.push(rows.slice(i, i + maxSkus));
  }
  return chunks;
}

function showDownloadSuccess(btnId, msg) {
  const btn = document.getElementById(btnId);
  if (btn) {
    const orig = btn.innerHTML;
    btn.innerHTML = `<i class="fa-solid fa-circle-check mr-2"></i>${msg}`;
    btn.disabled = true;
    setTimeout(() => { btn.innerHTML = orig; btn.disabled = false; }, 3500);
  }
}

// ─── CALCULATION ENGINE (SMART REPLENISHMENT RULES 1, 2, 3) ───────────────────
function recalcInventory() {
  const p = getParams();

  // Try to sync aging data if not yet loaded
  if (stockAgingMap.size === 0) {
    syncStockAgingFromStorage();
  }

  // Cross-reference with near-expiry stock from all branches (< 12 months)
  const shortDatedMap = (typeof getShortDatedStockForReplenishment === 'function')
    ? getShortDatedStockForReplenishment(12)
    : {};
  let totalClearanceOffersCount = 0;

  inventoryGrid = inventoryData
    .filter(row => Object.values(row).some(v => v && String(v).trim()))
    .map((row, idx) => {
      const itemCode   = resolveCol(row, ['Item Code','Item_Code','ItemCode','item code','SKU','Code','Item']) || `ITEM${idx+1}`;
      const desc       = resolveCol(row, ['Item Name','Item Description','Description','Desc','Name','Product Name']) || '';
      let vendorCode   = resolveCol(row, ['Preferred Vendor','Vendor_Code','VendorCode','Vendor','Supplier','Supp Code','Supplier Code']).trim();
      if (!vendorCode || vendorCode === '-') vendorCode = 'UNASSIGNED';
      const nonFunctionalField1 = (resolveCol(row, ['Non Functional Field 1', 'NonFunctionalField1', 'Non_Functional_Field_1', 'Non Functional 1', 'Field 1', 'NFF1']) || '').trim();
      const orderGroup = getOrderGroup(vendorCode, nonFunctionalField1);

      const rawUom     = resolveCol(row, ['UOM','Unit','Unit of Measure','Uom']);
      const itemUomMeta = extractItemCodeAndUom(itemCode, rawUom);
      const uom        = itemUomMeta.orderUom;
      const salesQty   = parseFloat(resolveCol(row, ['Sales Qty','Sales_Qty_90d','SalesQty','Qty Sold','Sales','Qty_Sold'])) || 0;
      const soh        = parseFloat(resolveCol(row, ['Quantity On Hand','SOH','Stock on Hand','StockOnHand','Closing Stock','Balance','Qty Balance'])) || 0;
      const onOrder    = parseFloat(resolveCol(row, ['In Order Quantity','On_Order','OnOrder','Pending PO','In Transit','Order Qty','Pending_PO'])) || 0;
      const activeVal  = resolveCol(row, ['Active','Status','IsActive']).trim().toLowerCase();
      const isActive   = activeVal !== 'no' && activeVal !== 'false';
      const category   = resolveCol(row, ['Category', 'Cat', 'Item Category', 'Division']).trim().toUpperCase();

      // Packaging Specification & UOM parsed from Item Code suffix (e.g. - box30, - pack10, - twinpack, - sac)
      const packSpec = parsePackagingSpecification(itemCode);

      // Baseline ADS
      const baselineAds = salesQty > 0 ? (salesQty / p.salesWindow) : 0;
      let effectiveAds = baselineAds;
      const ip = soh + onOrder;
      const targetDaysHQ = Math.min(p.targetDays, 60); // HQ standard 2.0 months buffer maximum

      // Margin Tier Buffer Adjustment
      let targetDays = targetDaysHQ;
      const descUpper = desc.toUpperCase();
      if (category === 'SUPPLEME' || descUpper.includes('NUTRI') || descUpper.includes('LIVEMORE') || descUpper.includes('JH NUTRITION')) {
        targetDays = Math.min(65, p.targetDays + 5); // +5 days buffer on high-margin anchors
      } else if (descUpper.includes('ENSURE GOLD') || descUpper.includes('ENERCAL') || descUpper.includes('NUTREN GLUCO')) {
        targetDays = 30; // Strict JIT 30 days max on low/negative margin commercial milk tins
      }

      // Detect Sales Trend & Momentum specifically by Order UOM
      const trend = detectItemSalesTrend(row, baselineAds, uom);

      // Smart replenishment diagnostic variables
      let suggestedOrder = 0;
      let ruleApplied = 'STANDARD_ROP';
      let badge = '✓ NORMAL ROP';
      let badgeColor = 'bg-slate-100 text-slate-700 border-slate-200';
      let reason = `Steady historical replenishment rate (${uom}).`;
      let isAgingLocked = false;
      let isOverridden = false;

      // ─── RULE 1: STOCK AGING DIRECT LOCK ──────────────────────────────────
      // Any SKU appearing in stock aging is directly locked away until quantity drops under 2 months from selling (< 60 days)
      const agingInfo = getStockAgingForItem(itemCode, uom);
      if (agingInfo && agingInfo.hasAgedStock) {
        const daysCover = baselineAds > 0 ? (soh / baselineAds) : 9999;
        const monthsCover = daysCover / 30;

        if (monthsCover >= 2.0 || baselineAds === 0) {
          // DIRECT LOCK AWAY: Do not order until stock is depleted under 2 months
          suggestedOrder = 0;
          ruleApplied = 'RULE_1_AGING_LOCKED';
          badge = '🛑 AGING LOCKED';
          badgeColor = 'bg-rose-100 text-rose-800 border-rose-300';
          reason = `Aging stock detected across SKU [${packSpec.baseCode || itemCode}] (${agingInfo.breakdownText}, Total RM ${agingInfo.totalAgedValue.toFixed(2)}). Current Quantity On Hand covers ${monthsCover >= 999 ? '∞' : monthsCover.toFixed(1) + ' mo'} (≥ 2.0 mo target). Strictly locked across all UOMs until depleted under 2.0 months.`;
          isAgingLocked = true;
        } else {
          // Stock has depleted to LESS than 2 months! Allow conservative replenishment up to 2.0 months target
          const rop = baselineAds * (p.leadTime + p.safetyDays);
          const targetMax = baselineAds * targetDays;
          suggestedOrder = (ip <= rop && baselineAds > 0 && isActive) ? Math.ceil(targetMax - ip) : 0;
          ruleApplied = 'RULE_1_AGING_DEPLETED';
          badge = '🟡 AGING DEPLETED (< 2 Mo)';
          badgeColor = 'bg-amber-100 text-amber-900 border-amber-300';
          reason = `Aged stock across SKU [${packSpec.baseCode || itemCode}] depleted to ${monthsCover.toFixed(1)} mo (< 2.0 mo target). Replenishing conservatively up to 2.0 mo limit (${uom}).`;
        }
      }

      // If not aging-locked, evaluate Rule 2 and Rule 3
      if (!isAgingLocked) {
        // ─── RULE 2: SALES MOMENTUM UPWARD ACCELERATION ─────────────────────
        if (trend.direction === 'UP' && (trend.momentumPct >= 10 || trend.isProductWideSurge)) {
          // Cap momentum multiplier between +5% and +35% to prevent runaway over-ordering
          const momPct = Math.max(10, trend.momentumPct || 10);
          const momentumMultiplier = Math.min(1.35, 1 + (momPct / 100) * 0.5);
          effectiveAds = baselineAds > 0 ? (baselineAds * momentumMultiplier) : 0.5;
          const rop = effectiveAds * (p.leadTime + p.safetyDays);
          const targetMax = effectiveAds * targetDays;
          suggestedOrder = (ip <= rop && effectiveAds > 0 && isActive) ? Math.ceil(targetMax - ip) : 0;
          ruleApplied = 'RULE_2_MOMENTUM_BOOST';
          badge = trend.isProductWideSurge ? `🚀 SKU SURGE (+${Math.round(momPct)}%)` : `🚀 MOMENTUM UP (+${Math.round(momPct)}%)`;
          badgeColor = 'bg-emerald-100 text-emerald-800 border-emerald-300';
          reason = trend.isProductWideSurge
            ? `Product consumption surging across variants (+${Math.round(momPct)}% overall). Order UOM (${uom}) replenishment accelerated.`
            : `Sales accelerating (+${Math.round(momPct)}% on ${uom}). ADS adjusted from ${baselineAds.toFixed(2)} to ${effectiveAds.toFixed(2)} ${uom}/day to prevent fast-mover stockouts.`;
        }
        // ─── RULE 3: SMART STOCKOUT (PHANTOM DROP) VS TRUE CONTRACTION ───────
        else if (trend.direction === 'DOWN' || baselineAds === 0 || trend.isZeroRecent || trend.direction === 'ZERO') {
          if (soh <= 0) {
            // Check whether item has verified prior demand
            const hasVerifiedPriorDemand = (trend && typeof trend.prevQty === 'number' && trend.prevQty > 0) ||
                                           (baselineAds > 0) ||
                                           (salesQty > 0);

            if (!hasVerifiedPriorDemand) {
              if (p.zeroSalesStrict !== false) {
                // Strict Zero-Demand Guard: No past sales & No current stock -> Suppress reorders to prevent aged dead stock
                suggestedOrder = 0;
                effectiveAds = 0;
                ruleApplied = 'RULE_3_ZERO_DEMAND';
                badge = '⏸️ ZERO DEMAND (No Order)';
                badgeColor = 'bg-slate-100 text-slate-600 border-slate-200';
                reason = 'Sales quantity is 0 with 0 Quantity On Hand and no verified prior demand. Automated reorder suppressed to prevent dead stock accumulation.';
              } else {
                // Pharmacist manually unticked Strict Guard -> Allow 1 starter trial unit
                effectiveAds = 0.05;
                suggestedOrder = isActive ? 1 : 0;
                ruleApplied = 'RULE_3A_SAMPLE_STARTER';
                badge = `⚠️ ZERO DEMAND TRIAL (Min 1 ${uom})`;
                badgeColor = 'bg-amber-100 text-amber-900 border-amber-300';
                reason = `Sales quantity is 0 and SOH is 0. Strict zero-demand guard disabled; ordering 1 ${uom} starter unit for trial display.`;
              }
            } else {
              // RULE 3A: VERIFIED OOS RECOVERY (Shelf was empty, but prior demand is proven)
              const priorDemandAds = (trend && trend.unconstrainedAds > 0)
                ? trend.unconstrainedAds
                : (trend && typeof trend.prevQty === 'number' && trend.prevQty > 0)
                  ? (trend.prevQty / 30)
                  : baselineAds;

              // Damped recovery run-rate (50% buffer recovery test)
              effectiveAds = Math.max(0.05, priorDemandAds * 0.5);
              const recoveryTargetDays = Math.min(targetDays, 30); // Cap at 30 days buffer max (1-month recovery test)
              const rop = effectiveAds * (p.leadTime + p.safetyDays);
              const targetMax = effectiveAds * recoveryTargetDays;
              suggestedOrder = (ip <= rop && isActive) ? Math.max(1, Math.ceil(targetMax - ip)) : 0;
              ruleApplied = 'RULE_3A_VERIFIED_OOS';
              const priorSoldText = (trend && typeof trend.prevQty === 'number' && trend.prevQty > 0)
                ? `${Math.round(trend.prevQty)} Prior Sold`
                : `${salesQty} Window Sold`;
              badge = `⚠️ VERIFIED OOS RECOVERY (${priorSoldText})`;
              badgeColor = 'bg-amber-100 text-amber-900 border-amber-300';
              reason = `Quantity On Hand is 0, but verified prior sales were documented (${priorSoldText}). Restocking conservatively at 1-month recovery rate (${effectiveAds.toFixed(2)} ${uom}/day) to restore shelf availability without risk of overstocking.`;
            }
          } else {
            // RULE 3B: TRUE CONTRACTION (Stock was available, but demand fell)
            const decayedAds = Math.max(0.01, baselineAds * Math.max(0.4, 1 - Math.abs(trend.momentumPct || 25) / 100));
            const daysCoverWithSoh = decayedAds > 0 ? Math.round(soh / decayedAds) : 9999;

            if (daysCoverWithSoh >= targetDaysHQ) {
              // SOH covers >= 60 days HQ standard
              suggestedOrder = 0;
              ruleApplied = 'RULE_3B_SURPLUS_HALT';
              badge = '⏸️ SURPLUS (SOH ≥ 2 Mo)';
              badgeColor = 'bg-blue-100 text-blue-800 border-blue-300';
              reason = `Demand softened. Existing Quantity On Hand (${soh} ${uom}) covers ${daysCoverWithSoh} days (≥ 60d target). Reorder halted to clear existing stock.`;
              effectiveAds = decayedAds;
            } else {
              effectiveAds = decayedAds;
              const rop = effectiveAds * (p.leadTime + p.safetyDays);
              const targetMax = effectiveAds * targetDays;
              suggestedOrder = (ip <= rop && effectiveAds > 0 && isActive) ? Math.ceil(targetMax - ip) : 0;
              ruleApplied = 'RULE_3B_DECAYING_ORDER';
              badge = trend.isProductWideDecay ? `📉 SKU CONTRACTION (-${Math.round(Math.abs(trend.momentumPct || 25))}%)` : `📉 DECAYING DEMAND (-${Math.round(Math.abs(trend.momentumPct || 25))}%)`;
              badgeColor = 'bg-purple-100 text-purple-800 border-purple-300';
              reason = `Sales contracted with available shelf stock. Reordering conservatively at decayed run-rate (${decayedAds.toFixed(2)} ${uom}/day).`;
            }
          }
        }
        // ─── STANDARD ROP ────────────────────────────────────────────────────
        else {
          const rop = effectiveAds * (p.leadTime + p.safetyDays);
          const targetMax = effectiveAds * targetDays;
          suggestedOrder = (ip <= rop && effectiveAds > 0 && isActive) ? Math.ceil(targetMax - ip) : 0;
        }
      }

      // In Xilnex, the row quantity is already measured in the SKU's specific unit (e.g. boxes, twinpacks, packs, sachets).
      // We do NOT artificially multiply suggestedOrder by packSize (e.g. 7 boxes remains 7 boxes).
      suggestedOrder = Math.max(0, Math.ceil(suggestedOrder));

      const ropFinal = effectiveAds * (p.leadTime + p.safetyDays);
      const daysCover = effectiveAds > 0 ? Math.round(soh / effectiveAds) : 9999;

      // Match clearance offers from sister branches
      const cleanCode = String(itemCode || '').trim().toUpperCase();
      const clearanceOffers = shortDatedMap[cleanCode] || [];
      if (clearanceOffers.length > 0 && suggestedOrder > 0) {
        totalClearanceOffersCount++;
      }

      return {
        itemCode, desc, vendorCode, nonFunctionalField1, orderGroup, uom, isActive, category,
        salesQty, soh, onOrder,
        packSize: packSpec.smallestUomUnits,
        smallestUomUnits: packSpec.smallestUomUnits,
        packLabel: packSpec.label,
        packDisplayTag: packSpec.displayTag,
        unitType: packSpec.unitType,
        ads: +effectiveAds.toFixed(3),
        effectiveAds: +effectiveAds.toFixed(3),
        baselineAds: +baselineAds.toFixed(3),
        ip,
        rop: +ropFinal.toFixed(1),
        targetDays,
        targetMax: +(effectiveAds * targetDays).toFixed(1),
        suggestedOrder: Math.max(0, suggestedOrder),
        daysCover: Math.min(daysCover, 9999),
        approvedQty: Math.max(0, suggestedOrder),
        ruleApplied,
        badge,
        badgeColor,
        reason,
        isAgingLocked,
        isOverridden: false,
        clearanceOffers,
        transferredQty: 0,
        transferredFrom: ''
      };
    });

  // Update clearance alert banner
  const alertBanner = document.getElementById('invClearanceAlertBanner');
  const countBadge  = document.getElementById('invClearanceCountBadge');
  if (alertBanner) {
    if (totalClearanceOffersCount > 0) {
      alertBanner.classList.remove('hidden');
      if (countBadge) countBadge.textContent = `${totalClearanceOffersCount} SKUs to Clear`;
    } else {
      alertBanner.classList.add('hidden');
    }
  }

  populateVendorDropdown();
  renderInventoryGrid();
  updateInventoryKPIs();

  const panelEl = document.getElementById('invResultPanel');
  if (panelEl) panelEl.classList.remove('hidden');
}

// ─── POPULATE VENDOR DROPDOWN ────────────────────────────────────────────────
function populateVendorDropdown() {
  const select = document.getElementById('invVendorFilter');
  if (!select) return;
  const currentVal = select.value;

  const vendorMap = {};
  const ssjSubGroups = {};

  inventoryGrid.forEach(r => {
    const vc = r.vendorCode || 'UNASSIGNED';
    if (!vendorMap[vc]) vendorMap[vc] = { total: 0, toOrder: 0 };
    vendorMap[vc].total++;
    if (r.approvedQty > 0) vendorMap[vc].toOrder++;

    if (isSSJPharmaVendor(vc)) {
      const gk = r.orderGroup;
      if (!ssjSubGroups[gk]) ssjSubGroups[gk] = { total: 0, toOrder: 0 };
      ssjSubGroups[gk].total++;
      if (r.approvedQty > 0) ssjSubGroups[gk].toOrder++;
    }
  });

  const sortedVendors = Object.keys(vendorMap).sort((a, b) => {
    if (vendorMap[b].toOrder !== vendorMap[a].toOrder) {
      return vendorMap[b].toOrder - vendorMap[a].toOrder;
    }
    return a.localeCompare(b);
  });

  let optionsHtml = `<option value="">All Preferred Vendors (${sortedVendors.length} vendors)</option>`;

  sortedVendors.forEach(v => {
    const count = vendorMap[v].toOrder;
    if (isSSJPharmaVendor(v)) {
      optionsHtml += `<option value="${escHtml(v)}">${escHtml(v)} (ALL - ${count} to order)</option>`;
      const sortedSubs = Object.keys(ssjSubGroups).sort((a, b) => a.localeCompare(b));
      sortedSubs.forEach(sg => {
        const subCount = ssjSubGroups[sg].toOrder;
        optionsHtml += `<option value="${escHtml(sg)}">&nbsp;&nbsp;&nbsp;&nbsp;↳ ${escHtml(sg)} (${subCount} to order)</option>`;
      });
    } else {
      optionsHtml += `<option value="${escHtml(v)}">${escHtml(v)} (${count} to order)</option>`;
    }
  });

  select.innerHTML = optionsHtml;

  if (currentVal && (sortedVendors.includes(currentVal) || ssjSubGroups[currentVal])) {
    select.value = currentVal;
  }
}

// ─── KPI COUNTERS ────────────────────────────────────────────────────────────
function updateInventoryKPIs() {
  const totalSKUs   = inventoryGrid.length;
  const toReorder   = inventoryGrid.filter(r => r.suggestedOrder > 0).length;
  const totalUnits  = inventoryGrid.reduce((s, r) => s + (r.approvedQty || 0), 0);
  const agingLocked = inventoryGrid.filter(r => r.ruleApplied === 'RULE_1_AGING_LOCKED').length;
  const momentum    = inventoryGrid.filter(r => r.ruleApplied === 'RULE_2_MOMENTUM_BOOST').length;
  const stockout    = inventoryGrid.filter(r => r.ruleApplied === 'RULE_3A_PHANTOM_DROP' || r.ruleApplied === 'RULE_3A_VERIFIED_OOS' || r.ruleApplied === 'RULE_3A_SAMPLE_STARTER').length;

  setText('kpiTotalSKUs',   totalSKUs);
  setText('kpiToReorder',   toReorder);
  setText('kpiTotalUnits',  totalUnits);
  setText('kpiAgingLocked', agingLocked);
  setText('kpiMomentum',    momentum);
  setText('kpiStockout',    stockout);

  // Update filter pill counts if present
  setText('pillCountAll', totalSKUs);
  setText('pillCountReorder', toReorder);
  setText('pillCountAging', agingLocked);
  setText('pillCountMomentum', momentum);
  setText('pillCountStockout', stockout);
}

function setText(id, val) {
  const el = document.getElementById(id);
  if (el) el.textContent = val;
}

function setInvFilterPill(pillType) {
  invActiveFilterPill = pillType;
  document.querySelectorAll('.inv-filter-pill').forEach(btn => {
    if (btn.dataset.pill === pillType) {
      btn.classList.add('bg-blue-600', 'text-white', 'shadow-xs');
      btn.classList.remove('bg-white', 'text-slate-700', 'hover:bg-slate-100');
    } else {
      btn.classList.remove('bg-blue-600', 'text-white', 'shadow-xs');
      btn.classList.add('bg-white', 'text-slate-700', 'hover:bg-slate-100');
    }
  });
  renderInventoryGrid();
}

function overrideAgingLock(rowIdx) {
  const row = inventoryGrid[rowIdx];
  if (!row) return;

  const inputVal = prompt(
    `[PHARMACIST OVERRIDE - STOCK AGING LOCK]\n\nSKU: ${row.itemCode} - ${row.desc}\nOrder UOM: ${row.uom}\nCurrent Quantity On Hand: ${row.soh} ${row.uom}\nAged Qty: ${row.isAgingLocked ? 'Locked' : 'Depleted'}\n\nEnter approved order quantity in ${row.uom} to override lock:`,
    row.packSize > 1 ? String(row.packSize) : '10'
  );

  if (inputVal !== null) {
    const qty = parseInt(inputVal, 10);
    if (!isNaN(qty) && qty >= 0) {
      row.approvedQty = qty;
      row.isOverridden = true;
      row.badge = `⚠️ OVERRIDE (${qty} ${row.uom})`;
      row.badgeColor = 'bg-amber-200 text-amber-950 border-amber-400';
      row.reason = `Pharmacist manual override applied. Approved: ${qty} ${row.uom}.`;
      updateInventoryKPIs();
      renderInventoryGrid();
    }
  }
}

// ─── GRID RENDER (PAGINATED O(N) FOR 5,000+ SKUs) ────────────────────────────
const INV_PAGE_SIZE = 100;
let invVisibleLimit = INV_PAGE_SIZE;

function loadMoreInventoryRows(step = 100) {
  invVisibleLimit += step;
  renderInventoryGrid(true);
}
function loadAllInventoryRows() {
  invVisibleLimit = Math.max(inventoryGrid.length, INV_PAGE_SIZE);
  renderInventoryGrid(true);
}
if (typeof window !== 'undefined') {
  window.loadMoreInventoryRows = loadMoreInventoryRows;
  window.loadAllInventoryRows = loadAllInventoryRows;
}

function renderInventoryGrid(keepLimit = false) {
  const tbody = document.getElementById('invTableBody');
  if (!tbody) return;

  if (keepLimit !== true) {
    invVisibleLimit = INV_PAGE_SIZE;
  }

  const searchQ        = (document.getElementById('invSearch')?.value || '').trim().toLowerCase();
  const selectedVendor = document.getElementById('invVendorFilter')?.value || '';
  const onlyReorder    = document.getElementById('invFilterReorder')?.checked || false;

  const filtered = [];
  for (let i = 0; i < inventoryGrid.length; i++) {
    const row = inventoryGrid[i];
    if (selectedVendor && row.vendorCode !== selectedVendor && row.orderGroup !== selectedVendor) {
      continue;
    }
    if (onlyReorder && row.approvedQty === 0 && row.suggestedOrder === 0) continue;
    if (searchQ && !row.itemCode.toLowerCase().includes(searchQ) && !row.desc.toLowerCase().includes(searchQ)) continue;

    // Filter pill logic
    if (invActiveFilterPill === 'REORDER' && row.approvedQty === 0 && row.suggestedOrder === 0) continue;
    if (invActiveFilterPill === 'MOMENTUM' && row.ruleApplied !== 'RULE_2_MOMENTUM_BOOST') continue;
    if (invActiveFilterPill === 'STOCKOUT' && row.ruleApplied !== 'RULE_3A_PHANTOM_DROP' && row.ruleApplied !== 'RULE_3A_VERIFIED_OOS' && row.ruleApplied !== 'RULE_3A_SAMPLE_STARTER') continue;
    if (invActiveFilterPill === 'AGING_LOCKED' && row.ruleApplied !== 'RULE_1_AGING_LOCKED') continue;
    if (invActiveFilterPill === 'SURPLUS' && row.ruleApplied !== 'RULE_3B_SURPLUS_HALT') continue;

    filtered.push({ row, origIdx: i });
  }

  const visibleSlice = filtered.slice(0, invVisibleLimit);
  const rowsHtml = visibleSlice.map(({ row, origIdx }) => {
    const coverClass   = row.daysCover < 14 ? 'text-red-600 font-bold'
                       : row.daysCover < 30 ? 'text-amber-600 font-semibold'
                       : 'text-green-700';
    const coverDisplay = row.daysCover >= 9999 ? '∞' : row.daysCover + 'd';
    const needReorder  = row.suggestedOrder > 0;
    const isSSJ        = isSSJPharmaVendor(row.vendorCode);

    return `<tr class="${origIdx % 2 === 0 ? 'bg-white' : 'bg-gray-50'} hover:bg-blue-50/60 border-b border-gray-100 transition">
      <!-- Col 1: Item Code & Pack -->
      <td class="px-3 py-2 text-xs font-mono text-gray-700">
        <div class="font-bold text-gray-900">${escHtml(row.itemCode)}</div>
        <div class="mt-0.5 inline-flex items-center gap-1">
          <span class="px-1.5 py-0.5 rounded text-[10px] font-extrabold ${row.packSize > 1 ? 'bg-indigo-100 text-indigo-800 border border-indigo-200' : 'bg-slate-100 text-slate-600'}" title="Outer Pack Size: ${row.packSize} pcs">
            📦 ${escHtml(row.packLabel)}
          </span>
          ${row.category ? `<span class="px-1.5 py-0.5 rounded text-[9px] font-bold bg-slate-100 text-slate-500">${escHtml(row.category)}</span>` : ''}
        </div>
      </td>

      <!-- Col 2: Order UOM -->
      <td class="px-3 py-2 text-xs text-center">
        <span class="px-2 py-0.5 rounded font-black text-xs bg-blue-100 text-blue-900 border border-blue-300 shadow-xs" title="Official Ordering UOM: ${escHtml(row.uom)}">
          ${escHtml(row.uom)}
        </span>
      </td>

      <!-- Col 3: Description & Diagnostics -->
      <td class="px-3 py-2 text-xs text-gray-800 max-w-sm" title="${escHtml(row.desc)}">
        <div class="font-medium text-slate-900 leading-snug">${escHtml(row.desc)}</div>
        <div class="mt-1 flex items-center gap-1.5 flex-wrap">
          <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border ${row.badgeColor}" title="${escHtml(row.reason)}">
            ${row.badge}
          </span>
          ${row.isAgingLocked ? `
            <button type="button" onclick="overrideAgingLock(${origIdx})" class="text-[10px] text-blue-600 hover:text-blue-800 font-bold underline cursor-pointer" title="Unlock for exceptional customer orders">
              Override Lock
            </button>
          ` : ''}
        </div>
        ${row.clearanceOffers && row.clearanceOffers.length > 0 ? `
          <div class="mt-1.5 flex flex-col gap-1">
            ${row.clearanceOffers.map(off => `
              <div class="flex items-center justify-between gap-2 p-1 rounded bg-amber-50 border border-amber-200 text-[10px] text-amber-900">
                <span>
                  ⚡ <b class="text-amber-950 font-bold">${escHtml(off.branch)}</b> has <b>${off.quantity} ${escHtml(row.uom)}</b> (Exp: ${off.expiryDate}, ${off.horizonLabel})
                </span>
                ${row.transferredQty > 0 && row.transferredFrom === off.branch ? `
                  <div class="flex items-center gap-1">
                    <span class="bg-emerald-100 text-emerald-800 font-bold px-1.5 py-0.5 rounded">✓ Transferring ${row.transferredQty} ${escHtml(row.uom)}</span>
                    <button type="button" onclick="cancelClearanceTransfer(${origIdx})" class="text-rose-600 hover:underline font-semibold ml-1">Cancel</button>
                  </div>
                ` : `
                  <button type="button" onclick="applyClearanceTransfer(${origIdx}, '${escHtml(off.branch)}', ${off.quantity}, '${off.expiryDate}', '${escHtml(off.batchNumber || 'N/A')}')"
                    class="bg-amber-600 hover:bg-amber-700 text-white font-bold px-2 py-0.5 rounded text-[10px] transition shadow-xs shrink-0"
                    title="Transfer short-dated stock from sister branch instead of ordering new stock">
                    🤝 Help Clear (${Math.min(row.approvedQty || row.suggestedOrder, off.quantity)})
                  </button>
                `}
              </div>
            `).join('')}
          </div>
        ` : ''}
      </td>

      <!-- Col 4: Vendor -->
      <td class="px-3 py-2 text-xs text-center text-gray-600">
        <div class="truncate max-w-[140px] mx-auto font-medium" title="${escHtml(row.vendorCode)}">${escHtml(row.vendorCode)}</div>
        ${row.nonFunctionalField1 ? `<span class="inline-block mt-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold ${isSSJ ? 'bg-purple-100 text-purple-700 border border-purple-200' : 'bg-gray-100 text-gray-600'}">${escHtml(row.nonFunctionalField1)}</span>` : ''}
      </td>

      <!-- Col 5: SOH -->
      <td class="px-3 py-2 text-xs text-right font-medium text-slate-800">
        <div>${row.soh}</div>
        <div class="text-[9px] text-gray-400 font-medium">${escHtml(row.uom)}</div>
      </td>

      <!-- Col 6: On Order -->
      <td class="px-3 py-2 text-xs text-right text-gray-500">
        <div>${row.onOrder}</div>
        <div class="text-[9px] text-gray-400">${escHtml(row.uom)}</div>
      </td>

      <!-- Col 7: ADS -->
      <td class="px-3 py-2 text-xs text-right text-gray-700" title="Baseline ADS: ${row.baselineAds}">
        <div class="font-bold">${row.ads}</div>
        <div class="text-[9px] text-gray-400 font-normal">${escHtml(row.uom)}/d</div>
        ${row.ruleApplied === 'RULE_2_MOMENTUM_BOOST' ? '<span class="text-[9px] text-emerald-600 font-bold">▲ Boosted</span>' : ''}
      </td>

      <!-- Col 8: Days Cover -->
      <td class="px-3 py-2 text-xs text-right ${coverClass}">${coverDisplay}</td>

      <!-- Col 9: ROP -->
      <td class="px-3 py-2 text-xs text-right text-gray-500">
        <div>${Math.round(row.rop)}</div>
        <div class="text-[9px] text-gray-400">${escHtml(row.uom)}</div>
      </td>

      <!-- Col 10: Suggested Qty -->
      <td class="px-3 py-2 text-xs text-right font-extrabold ${needReorder ? 'text-blue-700' : 'text-gray-300'}">
        <div class="text-sm font-black">${row.suggestedOrder || '–'}</div>
        <div class="text-[10px] text-blue-700 font-bold">${row.suggestedOrder ? escHtml(row.uom) : ''}</div>
        ${row.packRoundingNote ? `<div class="text-[9px] text-indigo-600 font-normal truncate max-w-[90px]" title="${escHtml(row.packRoundingNote)}">📦 MOQ Pack</div>` : ''}
      </td>

      <!-- Col 11: Approved Qty ✏️ -->
      <td class="px-3 py-2 text-xs text-center">
        <div class="inline-flex items-center justify-center gap-1">
          <input type="number" min="0" value="${row.approvedQty}"
            class="w-20 border ${row.isAgingLocked ? 'border-rose-300 bg-rose-50/50 text-rose-900' : 'border-gray-300 bg-white text-gray-900'} rounded px-1 py-0.5 text-center text-xs focus:ring-1 focus:ring-blue-400 focus:border-blue-400 font-bold"
            onchange="updateApprovedQtyByRowIndex(${origIdx}, this.value)">
          <span class="text-[10px] text-gray-600 font-bold">${escHtml(row.uom)}</span>
        </div>
      </td>
    </tr>`;
  }).join('');

  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="11" class="text-center py-10 text-gray-400 text-sm">No SKUs match the current filter (${invActiveFilterPill}).</td></tr>`;
    return;
  }

  let paginationRow = '';
  if (filtered.length > visibleSlice.length) {
    const remaining = filtered.length - visibleSlice.length;
    paginationRow = `
      <tr class="bg-slate-50 border-t-2 border-slate-200">
        <td colspan="11" class="px-4 py-3 text-center">
          <div class="flex flex-wrap items-center justify-center gap-2 text-xs">
            <span class="text-slate-600 font-semibold">Showing <strong>${visibleSlice.length.toLocaleString()}</strong> of <strong>${filtered.length.toLocaleString()}</strong> SKUs (${remaining.toLocaleString()} more)</span>
            <button type="button" onclick="loadMoreInventoryRows(100)" class="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold shadow-xs transition cursor-pointer">Load +100 More</button>
            ${remaining > 100 ? `<button type="button" onclick="loadMoreInventoryRows(500)" class="px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 font-bold transition cursor-pointer">Load +500</button>` : ''}
            <button type="button" onclick="loadAllInventoryRows()" class="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 font-semibold transition cursor-pointer">Show All (${filtered.length.toLocaleString()})</button>
          </div>
        </td>
      </tr>`;
  }

  tbody.innerHTML = rowsHtml + paginationRow;
}

function updateApprovedQtyByRowIndex(origIdx, val) {
  if (inventoryGrid[origIdx]) {
    inventoryGrid[origIdx].approvedQty = Math.max(0, parseInt(val, 10) || 0);
    updateInventoryKPIs();
    populateVendorDropdown();
  }
}

// Global exposure for UI buttons & cross-module integration
if (typeof window !== 'undefined') {
  window.initInventoryModule = initInventory;
  window.syncInventoryConfigWithGoogleCloud = syncInventoryConfigWithGoogleCloud;
  window.pushInventoryConfigToGoogleCloud = pushInventoryConfigToGoogleCloud;
  window.getInventoryCloudConfig = () => ({
    params: typeof getParams === 'function' ? getParams() : {},
    supplierOverrides: invSupplierOverrides,
    poHistory: invPoHistoryLog
  });
  window.syncStockAgingFromStorage = syncStockAgingFromStorage;
  window.handleAgingFileUpload = handleAgingFileUpload;
  window.ingestStockAgingItems = ingestStockAgingItems;
  window.setInvFilterPill = setInvFilterPill;
  window.overrideAgingLock = overrideAgingLock;
  window.updateApprovedQtyByRowIndex = updateApprovedQtyByRowIndex;
  window.extractItemCodeAndUom = extractItemCodeAndUom;
  window.parseUniversalPackaging = parseUniversalPackaging;
  window.normalizeUom = normalizeUom;
  window.ingestSalesTrendItems = ingestSalesTrendItems;
  window.stockAgingMap = stockAgingMap;
  window.skuAgingSummaryMap = skuAgingSummaryMap;
  window.skuSalesTrendMap = skuSalesTrendMap;
  window.baseProductTrendMap = baseProductTrendMap;
  window.getStockAgingForItem = getStockAgingForItem;
  window.detectItemSalesTrend = detectItemSalesTrend;
  window.setInventoryData = (d) => { inventoryData = d; };
  window.getInventoryGrid = () => inventoryGrid;
  window.recalcInventory = recalcInventory;
  window.buildOrderCsvContent = buildOrderCsvContent;
}

// ─── INTER-BRANCH CLEARANCE TRANSFER LOGIC ──────────────────────────────────
function getRowByFilteredIdx(filteredIdx) {
  const searchQ        = (document.getElementById('invSearch')?.value || '').toLowerCase();
  const selectedVendor = document.getElementById('invVendorFilter')?.value || '';
  const onlyReorder    = document.getElementById('invFilterReorder')?.checked || false;
  let count = 0;
  for (let i = 0; i < inventoryGrid.length; i++) {
    const row = inventoryGrid[i];
    if (selectedVendor && row.vendorCode !== selectedVendor && row.orderGroup !== selectedVendor) continue;
    if (onlyReorder && row.approvedQty === 0 && row.suggestedOrder === 0) continue;
    if (searchQ && !row.itemCode.toLowerCase().includes(searchQ) && !row.desc.toLowerCase().includes(searchQ)) continue;
    if (count === filteredIdx) return row;
    count++;
  }
  return null;
}

function applyClearanceTransfer(origIdx, fromBranch, availableQty, expiryDate, batchNumber) {
  const row = inventoryGrid[origIdx] || getRowByFilteredIdx(origIdx);
  if (!row) return;

  const currentOrder = row.approvedQty;
  if (currentOrder <= 0) {
    alert('This SKU currently has 0 order quantity.');
    return;
  }

  const transferQty = Math.min(currentOrder, availableQty);
  row.approvedQty = currentOrder - transferQty;
  row.transferredQty = transferQty;
  row.transferredFrom = fromBranch;

  const existingIdx = interBranchTransfers.findIndex(t => t.itemCode === row.itemCode && t.fromBranch === fromBranch);
  const transferRecord = {
    itemCode: row.itemCode,
    desc: row.desc,
    fromBranch: fromBranch,
    toBranch: (typeof getSession === 'function' && getSession()?.branch) || 'This Branch',
    quantity: transferQty,
    expiryDate: expiryDate,
    batchNumber: batchNumber,
    timestamp: new Date().toISOString()
  };

  if (existingIdx >= 0) {
    interBranchTransfers[existingIdx] = transferRecord;
  } else {
    interBranchTransfers.push(transferRecord);
  }

  updateInventoryKPIs();
  populateVendorDropdown();
  renderInventoryGrid(true);

  const exportBtn = document.getElementById('btnExportTransfers');
  if (exportBtn) exportBtn.classList.remove('hidden');

  alert(`🤝 Clearance Applied!\n\n${transferQty} units of ${row.desc} will be transferred from ${fromBranch} instead of ordered from supplier.\n\nSupplier order reduced from ${currentOrder} to ${row.approvedQty}.`);
}

function cancelClearanceTransfer(origIdx) {
  const row = inventoryGrid[origIdx] || getRowByFilteredIdx(origIdx);
  if (!row) return;

  row.approvedQty += row.transferredQty;
  const removedFrom = row.transferredFrom;
  row.transferredQty = 0;
  row.transferredFrom = '';

  interBranchTransfers = interBranchTransfers.filter(t => !(t.itemCode === row.itemCode && t.fromBranch === removedFrom));

  const exportBtn = document.getElementById('btnExportTransfers');
  if (exportBtn && interBranchTransfers.length === 0) {
    exportBtn.classList.add('hidden');
  }

  updateInventoryKPIs();
  populateVendorDropdown();
  renderInventoryGrid(true);
}

async function exportInterBranchTransferSheet() {
  if (interBranchTransfers.length === 0) {
    alert('No inter-branch clearance transfers have been applied.');
    return;
  }

  if (typeof ExcelJS === 'undefined') {
    alert('ExcelJS engine not ready.');
    return;
  }

  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Clearance_Transfers');
  sheet.columns = [
    { header: 'Item Code', key: 'code', width: 16 },
    { header: 'Item Description', key: 'desc', width: 36 },
    { header: 'Transfer From (Clearing Branch)', key: 'from', width: 28 },
    { header: 'Transfer To (Requesting Branch)', key: 'to', width: 28 },
    { header: 'Transfer Qty', key: 'qty', width: 14 },
    { header: 'Expiry Date', key: 'expiry', width: 16 },
    { header: 'Batch Number', key: 'batch', width: 18 }
  ];

  sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD97706' } }; // Amber

  interBranchTransfers.forEach(t => {
    sheet.addRow({
      code: t.itemCode,
      desc: t.desc,
      from: t.fromBranch,
      to: t.toBranch,
      qty: t.quantity,
      expiry: t.expiryDate,
      batch: t.batchNumber
    });
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const dateStr = new Date().toISOString().split('T')[0];
  saveAs(blob, `PMG_InterBranch_Clearance_Transfers_${dateStr}.xlsx`);
}


function updateApprovedQtyByFilter(filteredIdx, val) {
  const searchQ        = (document.getElementById('invSearch')?.value || '').toLowerCase();
  const selectedVendor = document.getElementById('invVendorFilter')?.value || '';
  const onlyReorder    = document.getElementById('invFilterReorder')?.checked || false;
  let count = 0;
  for (let i = 0; i < inventoryGrid.length; i++) {
    const row = inventoryGrid[i];
    if (selectedVendor && row.vendorCode !== selectedVendor && row.orderGroup !== selectedVendor) continue;
    if (onlyReorder && row.approvedQty === 0 && row.suggestedOrder === 0) continue;
    if (searchQ && !row.itemCode.toLowerCase().includes(searchQ) && !row.desc.toLowerCase().includes(searchQ)) continue;
    if (count === filteredIdx) {
      inventoryGrid[i].approvedQty = Math.max(0, parseInt(val, 10) || 0);
      updateInventoryKPIs();
      populateVendorDropdown();
      return;
    }
    count++;
  }
}

function escHtml(str) {
  return String(str || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

// ─── BUILD XILNEX PURCHASE ORDER CSV CONTENT ─────────────────────────────────
// Format: No,Serial No@Alt Serial No,Item Code,Quantity,Cost,Shelf No,EPC,Item Name,Remark 1,Remark 2,Po Transfer No,Alt Lookup,UOM,Reference PO No,Discount Rate
function buildOrderCsvContent(rows) {
  const header = 'No,Serial No@Alt Serial No,Item Code,Quantity,Cost,Shelf No,EPC,Item Name,Remark 1,Remark 2,Po Transfer No,Alt Lookup,UOM,Reference PO No,Discount Rate';
  const dataRows = rows.map((r, idx) => {
    const lineNo   = idx + 1;
    const itemCode = csvEscape(r.itemCode);
    const qty      = r.approvedQty || 0;
    const itemName = csvEscape(r.desc);
    const uom      = csvEscape(r.uom || 'PCS');
    return `${lineNo},,${itemCode},${qty},,,,${itemName},,,,,${uom},,`;
  });
  return header + '\r\n' + dataRows.join('\r\n') + '\r\n';
}
// Alias for backwards compatibility
const buildTryOutCsvContent = buildOrderCsvContent;

// ─── DOWNLOAD INDIVIDUAL / FILTERED PO CSV ───────────────────────────────────
async function downloadOrderCsv() {
  const selectedVendor = document.getElementById('invVendorFilter')?.value || '';
  let items = inventoryGrid.filter(r => r.approvedQty > 0);

  if (selectedVendor) {
    items = items.filter(r => r.vendorCode === selectedVendor || r.orderGroup === selectedVendor);
  }

  if (items.length === 0) {
    alert(selectedVendor 
      ? `No approved order items for "${selectedVendor}". Please check order quantities.`
      : 'No approved order items to export. Please set Approved Qty > 0.');
    return;
  }

  const dateStr = new Date().toISOString().slice(0, 10);

  // If a specific vendor or sub-group was selected
  if (selectedVendor) {
    // If user selected the parent SSJ vendor (contains multiple NFF1 sub-groups rather than a single sub-group)
    const distinctSsjGroups = isSSJPharmaVendor(selectedVendor)
      ? new Set(items.map(r => r.orderGroup || getOrderGroup(r.vendorCode, r.nonFunctionalField1)))
      : new Set();
    if (isSSJPharmaVendor(selectedVendor) && distinctSsjGroups.size > 1) {
      const subGroups = {};
      items.forEach(r => {
        const gk = r.orderGroup || getOrderGroup(r.vendorCode, r.nonFunctionalField1);
        if (!subGroups[gk]) subGroups[gk] = [];
        subGroups[gk].push(r);
      });

      const zip = new JSZip();
      let fileCount = 0;
      Object.entries(subGroups).forEach(([gKey, gRows]) => {
        const chunks = chunkRows(gRows, 200);
        chunks.forEach((chunkRows, cIdx) => {
          const partSuffix = chunks.length > 1 ? ` - Part ${cIdx + 1}` : '';
          const fileName = `${cleanFileName(gKey + partSuffix)}.csv`;
          zip.file(fileName, buildOrderCsvContent(chunkRows));
          fileCount++;
        });
      });

      const blob = await zip.generateAsync({ type: 'blob' });
      saveAs(blob, `SSJ_PHARMA_POs_${dateStr}.zip`);
      showDownloadSuccess('invDownloadTryOutBtn', `Downloaded (${fileCount} POs)!`);
      return;
    }

    // A specific sub-group (e.g. SSJ PHARMA ... - SRWK-NP) or regular vendor was selected
    const isSSJ = isSSJPharmaVendor(selectedVendor);
    const maxSkus = isSSJ ? 200 : Infinity;
    const chunks = chunkRows(items, maxSkus);

    if (chunks.length === 1) {
      const fileName = `${cleanFileName(selectedVendor)}.csv`;
      const csvContent = buildOrderCsvContent(chunks[0]);
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      saveAs(blob, fileName);
      showDownloadSuccess('invDownloadTryOutBtn', 'Downloaded!');
    } else {
      // Split into parts if > 200 SKUs for SSJ Pharma
      const zip = new JSZip();
      chunks.forEach((chunkRows, cIdx) => {
        const fileName = `${cleanFileName(selectedVendor)} - Part ${cIdx + 1}.csv`;
        zip.file(fileName, buildOrderCsvContent(chunkRows));
      });
      const blob = await zip.generateAsync({ type: 'blob' });
      saveAs(blob, `${cleanFileName(selectedVendor)}_Parts_${dateStr}.zip`);
      showDownloadSuccess('invDownloadTryOutBtn', `Downloaded (${chunks.length} Parts)!`);
    }
    return;
  }

  // No specific vendor selected -> "All Preferred Vendors"
  const fileName = `All_Vendors_Order_${dateStr}.csv`;
  const csvContent = buildOrderCsvContent(items);
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  saveAs(blob, fileName);
  showDownloadSuccess('invDownloadTryOutBtn', 'Downloaded!');
}
// Alias for backwards compatibility
const downloadTryOutCsv = downloadOrderCsv;

// ─── PO ZIP EXPORT (SEPARATED BY PREFERRED VENDOR & CATEGORY) ────────────────
async function generatePOZip() {
  const approved = inventoryGrid.filter(r => r.approvedQty > 0);
  if (approved.length === 0) {
    alert('No approved quantities to export. Please set Approved Qty > 0 for at least one SKU.');
    return;
  }

  // Group items by orderGroup
  // For SSJ Pharma, orderGroup = 'SSJ PHARMA SDN BHD (CPD) - TRADE - [NFF1]'
  // For other vendors, orderGroup = row.vendorCode
  const groups = {};
  approved.forEach(row => {
    const groupKey = row.orderGroup || getOrderGroup(row.vendorCode, row.nonFunctionalField1);
    if (!groups[groupKey]) {
      groups[groupKey] = {
        groupKey,
        vendorCode: row.vendorCode,
        isSSJ: isSSJPharmaVendor(row.vendorCode),
        rows: []
      };
    }
    groups[groupKey].rows.push(row);
  });

  const zip = new JSZip();
  const dateStr = new Date().toISOString().slice(0, 10);
  const manifestLines = [
    'Order Document,Preferred Vendor,Non Functional Field 1,Part,SKU Count,Total Order Units,File Name,Generated Date'
  ];

  let totalFilesGenerated = 0;

  // Sort groups alphabetically so the zip files are nicely ordered
  const sortedGroupKeys = Object.keys(groups).sort((a, b) => a.localeCompare(b));

  sortedGroupKeys.forEach(groupKey => {
    const groupData = groups[groupKey];
    const isSSJ = groupData.isSSJ;
    const maxSkus = isSSJ ? 200 : Infinity;
    const chunks = chunkRows(groupData.rows, maxSkus);

    chunks.forEach((chunkRows, cIdx) => {
      const partSuffix = chunks.length > 1 ? ` - Part ${cIdx + 1}` : '';
      const docName = `${groupKey}${partSuffix}`;
      const fileName = `${cleanFileName(docName)}.csv`;
      const csvContent = buildOrderCsvContent(chunkRows);

      zip.file(fileName, csvContent);
      totalFilesGenerated++;

      const totalUnits = chunkRows.reduce((s, r) => s + r.approvedQty, 0);
      const nffVal = isSSJ ? (chunkRows[0]?.nonFunctionalField1 || 'OTHER') : 'N/A';
      manifestLines.push(
        `"${docName}","${groupData.vendorCode}","${nffVal}",${chunks.length > 1 ? cIdx + 1 : '1 of 1'},${chunkRows.length},${totalUnits},"${fileName}",${dateStr}`
      );
    });
  });

  // Master combined order file (without 'TRY OUT' in name)
  const masterContent = buildOrderCsvContent(approved);
  zip.file(`_Master_All_Vendors_Order.csv`, masterContent);

  // Summary manifest
  zip.file(`_Order_Summary_${dateStr}.csv`, manifestLines.join('\r\n'));

  const blob = await zip.generateAsync({ type: 'blob' });
  saveAs(blob, `Purchase_Orders_By_Vendor_${dateStr}.zip`);

  // Record PO generation in cloud-synced history log
  try {
    invPoHistoryLog.unshift({
      id: 'PO_' + Date.now(),
      timestamp: new Date().toISOString(),
      fileCount: totalFilesGenerated,
      skuCount: approved.length
    });
    saveInventoryParamsToLocal();
  } catch (_) {}

  const dlBtn = document.getElementById('invDownloadBtn');
  if (dlBtn) {
    const orig = dlBtn.innerHTML;
    dlBtn.innerHTML = `<i class="fa-solid fa-circle-check mr-2"></i>Downloaded (${totalFilesGenerated} POs)!`;
    dlBtn.disabled = true;
    setTimeout(() => { dlBtn.innerHTML = orig; dlBtn.disabled = false; }, 3500);
  }
}

// ─── FY2027 KPI AUTOPILOT: 14TH CUT-OFF 250-SKU CYCLE COUNT & 2.0-MO PO CAP ──
const INV_CYCLE_COUNT_STORAGE_KEY = 'pmg_ks01_cycle_count_state';

function loadInvCycleCountState() {
  try {
    const raw = localStorage.getItem(INV_CYCLE_COUNT_STORAGE_KEY);
    return raw ? JSON.parse(raw) : { monthKey: '', items: [], updatedAt: null };
  } catch (_) {
    return { monthKey: '', items: [], updatedAt: null };
  }
}

function saveInvCycleCountState(state) {
  try {
    localStorage.setItem(INV_CYCLE_COUNT_STORAGE_KEY, JSON.stringify(state));
  } catch (_) {}
  const counted = (state.items || []).filter(it => it.physicalQty !== null && it.physicalQty !== '' && !Number.isNaN(Number(it.physicalQty)));
  const matched = counted.filter(it => Number(it.physicalQty) === Number(it.systemSoh));
  const accuracyPct = counted.length > 0 ? +((matched.length / counted.length) * 100).toFixed(1) : null;
  if (window.PmgFy2027Kpi) {
    window.PmgFy2027Kpi.saveFy2027VaultLocal({
      cycleCountCounted: counted.length,
      cycleCountTarget: (state.items || []).length || 250,
      cycleCountAccuracyPct: accuracyPct,
      inventoryAccuracyPct: counted.length >= 200 ? 100 : (counted.length > 0 ? Math.min(90, Math.round((counted.length / 200) * 100)) : null)
    });
  }
}

function generateMonthly250SkuCycleList(sourceRows, targetCount = 250) {
  const rows = Array.isArray(sourceRows) && sourceRows.length > 0 ? sourceRows : inventoryGrid;
  if (!rows || rows.length === 0) return [];
  const cap = Math.min(targetCount, rows.length);
  const pickedCodes = new Set();
  const selected = [];

  const addBatch = (list, limit, reason) => {
    for (const r of list) {
      if (selected.length >= cap || limit <= 0) break;
      const code = String(r.itemCode || '').trim();
      if (!code || pickedCodes.has(code)) continue;
      pickedCodes.add(code);
      selected.push({
        itemCode: code,
        desc: r.desc || '',
        category: r.category || '',
        systemSoh: Number(r.soh) || 0,
        physicalQty: null,
        priority: reason
      });
      limit--;
    }
  };

  // 1. Top 100 fast-movers (highest ADS — biggest audit & revenue impact)
  const byFast = [...rows].sort((a, b) => (Number(b.ads) || 0) - (Number(a.ads) || 0));
  addBatch(byFast, Math.round(cap * 0.40), 'Fast-Mover');

  // 2. Up to 75 aging-locked or high-SOH items
  const byAgingHighSoh = [...rows]
    .filter(r => r.isAgingLocked || (Number(r.soh) || 0) >= 20)
    .sort((a, b) => (b.isAgingLocked ? 1 : 0) - (a.isAgingLocked ? 1 : 0) || (Number(b.soh) || 0) - (Number(a.soh) || 0));
  addBatch(byAgingHighSoh, Math.round(cap * 0.30), 'High-SOH / Aged');

  // 3. Remaining rotation sample up to 250 SKUs
  const remaining = rows.filter(r => !pickedCodes.has(String(r.itemCode || '').trim()));
  addBatch(remaining, cap - selected.length, 'Monthly Rotation');

  return selected;
}

function triggerGenerate250SkuCycleCount() {
  if (!inventoryGrid || inventoryGrid.length === 0) {
    alert('Upload your Xilnex Inventory CSV below first, then click Auto-Generate 250-SKU Cycle Count Sheet.');
    return;
  }
  const items = generateMonthly250SkuCycleList(inventoryGrid, 250);
  const monthKey = window.PmgFy2027Kpi ? window.PmgFy2027Kpi.getCurrentMonthKey() : new Date().toISOString().slice(0, 7);
  const state = { monthKey, items, updatedAt: new Date().toISOString(), expanded: true };
  saveInvCycleCountState(state);
  renderInvFy2027AutopilotBar(true);
}

function updateCycleCountPhysicalQty(idx, val) {
  const state = loadInvCycleCountState();
  if (!state.items || !state.items[idx]) return;
  state.items[idx].physicalQty = val === '' ? null : Math.max(0, Number(val));
  state.updatedAt = new Date().toISOString();
  saveInvCycleCountState(state);
  renderInvFy2027AutopilotBar(true);
}

function exportCycleCountAicCsv() {
  const state = loadInvCycleCountState();
  if (!state.items || state.items.length === 0) {
    alert('Generate the 250-SKU Cycle Count list first.');
    return;
  }
  const dateStr = new Date().toISOString().slice(0, 10);
  const lines = ['No,Item Code,Description,Category,Priority,System SOH,Physical Count,Variance,Status'];
  state.items.forEach((it, idx) => {
    const hasPhys = it.physicalQty !== null && it.physicalQty !== '' && !Number.isNaN(Number(it.physicalQty));
    const phys = hasPhys ? Number(it.physicalQty) : '';
    const variance = hasPhys ? (Number(it.physicalQty) - Number(it.systemSoh)) : '';
    const status = !hasPhys ? 'Pending' : (variance === 0 ? 'Matched' : 'Variance');
    const esc = (s) => `"${String(s || '').replace(/"/g, '""')}"`;
    lines.push([idx + 1, esc(it.itemCode), esc(it.desc), esc(it.category), esc(it.priority), it.systemSoh, phys, variance, status].join(','));
  });
  const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  if (typeof saveAs === 'function') {
    saveAs(blob, `KS01_AIC_CycleCount_${state.items.length}SKUs_${dateStr}.csv`);
  }
}

/**
 * 1-Click FY2027 Stock Cycle Guardrail: trims approved PO qty so projected cover
 * does not exceed 60 days (2.00 months Excellent band) on fast/medium SKUs.
 */
function applyTwoMonthStockCyclePoCap(rowsOverride) {
  const rows = Array.isArray(rowsOverride) ? rowsOverride : inventoryGrid;
  if (!rows || rows.length === 0) {
    if (!rowsOverride) alert('Upload your Xilnex Inventory CSV first.');
    return { trimmedSkus: 0, unitsSaved: 0 };
  }
  let trimmedSkus = 0;
  let unitsSaved = 0;
  rows.forEach(r => {
    const ads = Number(r.ads) || 0;
    const soh = Number(r.soh) || 0;
    const onOrder = Number(r.onOrder) || 0;
    const curApproved = Number(r.approvedQty) || 0;
    if (curApproved <= 0 || ads <= 0) return;
    const maxUnitsFor2Months = Math.floor(ads * 60); // 2.00 months cap
    const maxAllowedOrder = Math.max(0, maxUnitsFor2Months - (soh + onOrder));
    if (curApproved > maxAllowedOrder) {
      unitsSaved += (curApproved - maxAllowedOrder);
      r.approvedQty = maxAllowedOrder;
      r.isOverridden = true;
      trimmedSkus++;
    }
  });
  if (!rowsOverride && typeof renderInventoryGrid === 'function') {
    if (typeof updateInventoryKPIs === 'function') updateInventoryKPIs();
    if (typeof populateVendorDropdown === 'function') populateVendorDropdown();
    renderInventoryGrid(true);
    alert(`🛡️ 2.0-Month Stock Cycle Cap Applied!\n\nTrimmed ${trimmedSkus} over-buffered SKUs (saved ${unitsSaved} excess order units, factoring SOH + On Order) to stay inside the FY2027 1.50–2.00 months Excellent band.`);
  }
  return { trimmedSkus, unitsSaved };
}

function renderInvFy2027AutopilotBar(forceExpand = false) {
  const host = document.getElementById('invFy2027AutopilotBar');
  if (!host) return;
  const cutOff = window.PmgFy2027Kpi
    ? window.PmgFy2027Kpi.getDaysUntilMonthlyCutOff(14)
    : { cutOffDay: 14, daysRemaining: 0, isUrgent: false, nextCutOffDate: '' };
  const state = loadInvCycleCountState();
  const total = (state.items || []).length;
  const counted = (state.items || []).filter(it => it.physicalQty !== null && it.physicalQty !== '' && !Number.isNaN(Number(it.physicalQty))).length;
  const matched = (state.items || []).filter(it => it.physicalQty !== null && it.physicalQty !== '' && Number(it.physicalQty) === Number(it.systemSoh)).length;
  const accPct = counted > 0 ? ((matched / counted) * 100).toFixed(1) : '—';
  const showTable = forceExpand || (state.expanded && total > 0);

  const previewRows = (state.items || []).slice(0, 30).map((it, idx) => {
    const hasPhys = it.physicalQty !== null && it.physicalQty !== '' && !Number.isNaN(Number(it.physicalQty));
    const diff = hasPhys ? Number(it.physicalQty) - Number(it.systemSoh) : null;
    const badge = !hasPhys
      ? `<span class="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-bold">Pending</span>`
      : (diff === 0
        ? `<span class="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 text-[10px] font-bold">✓ Match</span>`
        : `<span class="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[10px] font-bold">${diff > 0 ? '+' : ''}${diff} Var</span>`);
    return `
      <tr class="border-b border-slate-100 text-xs">
        <td class="px-2.5 py-1.5 font-mono text-[11px] text-slate-600">${escHtml(it.itemCode)}</td>
        <td class="px-2.5 py-1.5 font-semibold text-slate-800 max-w-[260px] truncate">${escHtml(it.desc)}</td>
        <td class="px-2.5 py-1.5 text-center font-bold text-slate-700">${it.systemSoh}</td>
        <td class="px-2.5 py-1.5 text-center">
          <input type="number" min="0" value="${hasPhys ? it.physicalQty : ''}" onchange="updateCycleCountPhysicalQty(${idx}, this.value)"
            placeholder="Count" class="w-16 px-2 py-1 text-center border border-slate-300 rounded-lg text-xs font-bold">
        </td>
        <td class="px-2.5 py-1.5 text-center">${badge}</td>
      </tr>
    `;
  }).join('');

  host.innerHTML = `
    <div class="rounded-xl p-4 bg-gradient-to-r from-slate-900 via-blue-950 to-slate-900 text-white shadow-sm border border-blue-800/50">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div class="flex flex-wrap items-center gap-2">
            <span class="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">FY2027 Inventory Autopilot</span>
            <span class="px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${cutOff.isUrgent ? 'bg-rose-500/30 text-rose-200 border-rose-400/50' : 'bg-amber-500/20 text-amber-200 border-amber-400/30'} border">
              ⏰ 14th Cut-Off: ${cutOff.daysRemaining}d Left (${cutOff.nextCutOffDate})
            </span>
            ${total > 0 ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/10 text-blue-200">Counted: ${counted}/${total} • Accuracy: ${accPct}%</span>` : ''}
          </div>
          <p class="text-xs text-slate-300 mt-1">KPI #12 Inventory Accuracy (5% + 60/200 Audit pts) &amp; KPI #13 Stock Cycle (1.50–2.00 mo band).</p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <button type="button" onclick="triggerGenerate250SkuCycleCount()" class="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black transition cursor-pointer">
            ⚡ Auto-Generate 250-SKU Cycle Sheet
          </button>
          ${total > 0 && !showTable ? `<button type="button" onclick="const s=loadInvCycleCountState();s.expanded=true;saveInvCycleCountState(s);renderInvFy2027AutopilotBar(true);" class="px-3 py-1.5 rounded-lg bg-blue-500/25 hover:bg-blue-500/35 text-blue-100 border border-blue-400/40 text-xs font-bold transition cursor-pointer">📋 Show Sheet (${counted}/${total}) ▼</button>` : ''}
          ${total > 0 ? `<button type="button" onclick="exportCycleCountAicCsv()" class="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white border border-white/20 text-xs font-bold transition cursor-pointer">📥 Export AIC CSV (${total} SKUs)</button>` : ''}
          <button type="button" onclick="applyTwoMonthStockCyclePoCap()" class="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black transition cursor-pointer" title="Trim recommended PO units so projected stock stays within 2.00 months">
            🛡️ Apply 2.0-Mo Stock Cycle PO Cap
          </button>
        </div>
      </div>
      ${showTable ? `
        <div class="mt-3 bg-white text-slate-900 rounded-xl overflow-hidden border border-slate-200">
          <div class="px-3 py-2 bg-slate-100 border-b border-slate-200 flex items-center justify-between text-xs">
            <span class="font-extrabold text-slate-800">Active 250-SKU Cycle Count Sheet (Showing top 30 of ${total} — Export AIC CSV for full 250-SKU print sheet)</span>
            <button type="button" onclick="const s=loadInvCycleCountState();s.expanded=false;saveInvCycleCountState(s);renderInvFy2027AutopilotBar(false);" class="text-slate-500 hover:text-slate-800 font-bold cursor-pointer">Hide ▲</button>
          </div>
          <div class="max-h-60 overflow-y-auto">
            <table class="w-full text-left border-collapse">
              <thead class="bg-slate-50 text-[10px] uppercase text-slate-500 sticky top-0">
                <tr><th class="px-2.5 py-1.5">Code</th><th class="px-2.5 py-1.5">Description</th><th class="px-2.5 py-1.5 text-center">Sys SOH</th><th class="px-2.5 py-1.5 text-center">Physical</th><th class="px-2.5 py-1.5 text-center">Status</th></tr>
              </thead>
              <tbody>${previewRows}</tbody>
            </table>
          </div>
        </div>
      ` : ''}
    </div>
  `;
}

window.generateMonthly250SkuCycleList = generateMonthly250SkuCycleList;
window.triggerGenerate250SkuCycleCount = triggerGenerate250SkuCycleCount;
window.updateCycleCountPhysicalQty = updateCycleCountPhysicalQty;
window.exportCycleCountAicCsv = exportCycleCountAicCsv;
window.applyTwoMonthStockCyclePoCap = applyTwoMonthStockCyclePoCap;
window.renderInvFy2027AutopilotBar = renderInvFy2027AutopilotBar;


