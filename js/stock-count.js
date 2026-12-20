// js/stock-count.js — PMG Hub Monthly Stock Count Manager Console & Exact Excel Exporter (v105)
// Supports PIC 250+ SKU CSV upload, live multi-teammate count sync, Manager Remarks investigation,
// exact MONTHLY STOCK CHECK <MMM YYYY>.xlsx ExcelJS export (with live =E<r>-D<r> Variance formulas),
// Admin email draft, and Write -> Verify -> Remove cycle archiving.
'use strict';

(function (global) {
  const LS_CYCLE_KEY = 'pmg_stock_count_cycle_v1';
  const LS_ITEMS_KEY = 'pmg_stock_count_items_v1';
  const DEFAULT_API = 'https://script.google.com/macros/s/AKfycbyYfM2i7OXo6WojdLv7KwohWD4qnPfwsq-dCH6ECoEhtPnfKJnM8jKCzOC_dB9hSljVdQ/exec';
  const STANDALONE_URL = 'https://pmg-stock-count.vercel.app/';

  const REMARK_CHIPS = [
    'WRONG ADJUSTMENT',
    'PENDING CREDIT NOTE',
    'EXPIRED WRITE-OFF',
    'FOUND IN STORE',
    'CASHIER SCAN ERROR',
    'RECOUNTED OK'
  ];

  let activeCycle = null;
  let countItems = [];
  let filterMode = 'ALL'; // 'ALL' | 'PENDING' | 'COUNTED' | 'VARIANCE'
  let searchQuery = '';

  function getApiUrl() {
    return (typeof window !== 'undefined' && window.PMG_SCHEDULE_API_URL) || DEFAULT_API;
  }

  function esc(str) {
    return String(str === null || str === undefined ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function loadLocal() {
    try { activeCycle = JSON.parse(localStorage.getItem(LS_CYCLE_KEY) || 'null'); } catch (_) { activeCycle = null; }
    try { const arr = JSON.parse(localStorage.getItem(LS_ITEMS_KEY) || '[]'); countItems = Array.isArray(arr) ? arr : []; } catch (_) { countItems = []; }
  }

  function saveLocal() {
    try { localStorage.setItem(LS_CYCLE_KEY, JSON.stringify(activeCycle)); } catch (_) {}
    try { localStorage.setItem(LS_ITEMS_KEY, JSON.stringify(countItems)); } catch (_) {}
  }

  function parseStockCountCsv(csvText) {
    const parser = (global.PmgBarcodeCatalog && typeof global.PmgBarcodeCatalog.parseCsvRows === 'function')
      ? global.PmgBarcodeCatalog.parseCsvRows
      : (txt) => String(txt || '').replace(/^\uFEFF/, '').split(/\r?\n/).filter(Boolean).map(l => l.split(','));
    const rows = parser(csvText);
    if (!rows.length) return [];

    let hdrIdx = 0;
    if (rows[0] && String(rows[0][0] || '').trim().startsWith('@@##')) hdrIdx = 1;
    const hdr = (rows[hdrIdx] || []).map(h => String(h || '').trim().toLowerCase());
    const findCol = (cands, fallback) => {
      for (const c of cands) {
        const i = hdr.findIndex(h => h === c || h.includes(c));
        if (i !== -1) return i;
      }
      return fallback;
    };

    const colCode = findCol(['item code', 'code'], 0);
    const colName = findCol(['item name', 'item description', 'description', 'name'], 1);
    const colUom = hdr.findIndex(h => h.includes('uom') || h.includes('unit of measure'));
    const colSys = findCol(['system qty', 'system stock', 'qty on hand', 'xilnex', 'quantity', 'qty'], colUom !== -1 ? 3 : 2);

    const out = [];
    for (let i = hdrIdx + 1; i < rows.length; i++) {
      const r = rows[i];
      if (!r || !r.length) continue;
      const rawCode = String(r[colCode] || '').trim();
      if (!rawCode) continue;
      const parsed = (global.PmgBarcodeCatalog && typeof global.PmgBarcodeCatalog.parsePmgItemCode === 'function')
        ? global.PmgBarcodeCatalog.parsePmgItemCode(rawCode)
        : { baseCode: rawCode.split(/\s*[-–—]\s*/)[0].trim(), uom: (rawCode.split(/\s*[-–—]\s*/)[1] || '').trim(), packSize: 0 };
      const uomVal = colUom !== -1 && String(r[colUom] || '').trim()
        ? String(r[colUom]).trim().toUpperCase()
        : (parsed.uom + (parsed.packSize > 0 ? String(parsed.packSize) : '') || 'UNIT');
      const sysQty = parseFloat(String(r[colSys] || '0').replace(/,/g, '')) || 0;
      out.push({
        lineId: `SC_L${i}`,
        itemCode: rawCode,
        baseCode: parsed.baseCode || rawCode,
        itemName: String(r[colName] || '').trim(),
        uom: uomVal,
        systemQty: sysQty,
        ohQty: '',
        variance: '',
        countedBy: '',
        countedAt: '',
        remarks: '',
        status: 'PENDING',
        locationBreakdown: []
      });
    }
    return out;
  }

  async function publishNewCycleFromCsv(file, monthLabel) {
    if (!file) return null;
    const text = await file.text();
    const parsedItems = parseStockCountCsv(text);
    if (!parsedItems.length) {
      if (typeof alert === 'function') alert('No valid SKU rows found in the CSV file.');
      return null;
    }
    const label = String(monthLabel || new Date().toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }).toUpperCase()).trim();
    const cycleId = `SC_${label.replace(/[^A-Z0-9]+/gi, '_')}_${Date.now()}`;
    const items = parsedItems.map((it, idx) => ({ ...it, lineId: `${cycleId}_L${idx + 1}`, cycleId }));
    const sess = typeof global.getSession === 'function' ? global.getSession() : null;

    activeCycle = {
      cycleId,
      title: `MONTHLY STOCK CHECK ${label}`,
      branch: 'Kota Sentosa',
      monthPeriod: label,
      status: 'OPEN',
      blinded: false, // Explicitly NOT blinded per user decision
      createdAt: new Date().toISOString(),
      createdBy: sess?.displayName || 'PIC'
    };
    countItems = items;
    saveLocal();
    renderConsole();

    try {
      const res = await fetch(getApiUrl(), {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'publishStockCountCycle',
          clientVersion: 105,
          cycleId,
          title: activeCycle.title,
          branch: 'Kota Sentosa',
          monthPeriod: label,
          items,
          updatedBy: activeCycle.createdBy
        }),
        redirect: 'follow'
      });
      const json = res && res.ok ? await res.json().catch(() => null) : null;
      if (json && json.success) {
        if (typeof global.showPmgToast === 'function') global.showPmgToast(`Published ${items.length} SKUs to Monthly Stock Count app!`, 'success');
      }
      return { success: Boolean(json && json.success), cycleId, count: items.length };
    } catch (err) {
      return { success: false, cycleId, count: items.length, error: err?.message || String(err) };
    }
  }

  async function syncFromCloud() {
    try {
      const res = await fetch(`${getApiUrl()}?action=getStockCountActive&year=${new Date().getFullYear()}&_t=${Date.now()}`);
      if (!res || !res.ok) return null;
      const json = await res.json().catch(() => null);
      if (!json || !json.success) return null;
      if (json.cycle) activeCycle = { ...json.cycle, blinded: false };
      if (Array.isArray(json.items)) countItems = json.items;
      saveLocal();
      renderConsole();
      return json;
    } catch (_) {
      return null;
    }
  }

  async function saveManagerRemark(lineId, remarkText) {
    const it = countItems.find(x => x && x.lineId === lineId);
    if (!it) return false;
    const sess = typeof global.getSession === 'function' ? global.getSession() : null;
    it.remarks = String(remarkText || '').trim();
    it.managerReviewedBy = sess?.displayName || 'Manager';
    it.managerReviewedAt = new Date().toISOString();
    saveLocal();
    renderConsole();
    try {
      const res = await fetch(getApiUrl(), {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'saveStockCountRemarks',
          clientVersion: 105,
          lineId,
          remarks: it.remarks,
          managerReviewedBy: it.managerReviewedBy,
          updatedBy: it.managerReviewedBy
        }),
        redirect: 'follow'
      });
      const json = res && res.ok ? await res.json().catch(() => null) : null;
      return Boolean(json && json.success === true);
    } catch (_) { return false; }
  }

  async function buildMonthlyStockCheckWorkbook(itemsOverride, titleLabel) {
    const rows = Array.isArray(itemsOverride) ? itemsOverride : countItems;
    const label = String(titleLabel || (activeCycle && activeCycle.monthPeriod) || new Date().toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }).toUpperCase()).trim();
    const ExcelLib = (typeof ExcelJS !== 'undefined' && ExcelJS) || (global.ExcelJS);
    if (!ExcelLib) throw new Error('ExcelJS library not loaded.');
    const wb = new ExcelLib.Workbook();
    const ws = wb.addWorksheet('Sheet1');
    const headers = ['Item Code', 'Item Name', 'Item Unit Of Measure', 'System Qty', 'OH Qty', 'Variance', 'Remarks'];
    ws.addRow(headers);
    const hdrRow = ws.getRow(1);
    hdrRow.font = { bold: true };
    ws.columns = [
      { width: 20 }, { width: 48 }, { width: 20 },
      { width: 13 }, { width: 12 }, { width: 12 }, { width: 28 }
    ];

    rows.forEach((it, idx) => {
      const rNum = idx + 2;
      const sysVal = Number(it.systemQty) || 0;
      const hasOh = it.ohQty !== '' && it.ohQty !== null && it.ohQty !== undefined && !isNaN(Number(it.ohQty));
      const ohVal = hasOh ? Number(it.ohQty) : '';
      ws.addRow([
        it.itemCode || '',
        it.itemName || '',
        it.uom || '',
        sysVal,
        ohVal,
        hasOh ? { formula: `E${rNum}-D${rNum}`, result: ohVal - sysVal } : '',
        it.remarks || ''
      ]);
    });
    return { workbook: wb, filename: `MONTHLY STOCK CHECK ${label}.xlsx` };
  }

  async function exportExcelReport() {
    if (!countItems.length) {
      if (typeof alert === 'function') alert('No stock count items loaded yet.');
      return null;
    }
    const { workbook, filename } = await buildMonthlyStockCheckWorkbook(countItems);
    const buffer = await workbook.xlsx.writeBuffer();
    if (typeof Blob !== 'undefined' && typeof document !== 'undefined' && typeof URL !== 'undefined') {
      const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { if (a.parentNode) a.parentNode.removeChild(a); URL.revokeObjectURL(url); }, 400);
    }
    return { filename, count: countItems.length };
  }

  function draftAdminEmail() {
    const label = (activeCycle && activeCycle.monthPeriod) || new Date().toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }).toUpperCase();
    const counted = countItems.filter(x => x.ohQty !== '' && x.ohQty !== null && x.ohQty !== undefined);
    const variances = counted.filter(x => (Number(x.ohQty) - Number(x.systemQty)) !== 0);
    const subject = encodeURIComponent(`MONTHLY STOCK CHECK ${label} — PMG Pharmacy Kota Sentosa (KS01)`);
    const body = encodeURIComponent(
      `Dear Admin Team,\n\nPlease find attached the MONTHLY STOCK CHECK ${label} report for PMG Pharmacy Kota Sentosa (KS01).\n\n` +
      `Summary:\n` +
      `• Total SKUs: ${countItems.length}\n` +
      `• Counted SKUs: ${counted.length}\n` +
      `• Discrepancies (Variance ≠ 0): ${variances.length}\n\n` +
      `Manager investigation remarks have been completed inside Column G (Remarks).\n\nThank you,\nPharmacist-In-Charge\nPMG Pharmacy Kota Sentosa (KS01)`
    );
    if (typeof window !== 'undefined') window.open(`mailto:?subject=${subject}&body=${body}`, '_blank');
  }

  async function archiveActiveCycle() {
    if (!activeCycle || !activeCycle.cycleId) return false;
    if (typeof confirm === 'function' && !confirm(`Lock & archive "${activeCycle.title}" to 2026 Archive?`)) return false;
    try {
      const res = await fetch(getApiUrl(), {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'archiveStockCountCycle', clientVersion: 105, cycleId: activeCycle.cycleId, updatedBy: 'Manager' }),
        redirect: 'follow'
      });
      const json = res && res.ok ? await res.json().catch(() => null) : null;
      if (json && json.success) {
        activeCycle = null;
        countItems = [];
        saveLocal();
        renderConsole();
        if (typeof global.showPmgToast === 'function') global.showPmgToast('Stock count cycle archived safely!', 'success');
        return true;
      }
      return false;
    } catch (_) { return false; }
  }

  async function loadArchivedCycles() {
    try {
      const res = await fetch(`${getApiUrl()}?action=getStockCountArchive&year=${new Date().getFullYear()}&_t=${Date.now()}`);
      const json = res && res.ok ? await res.json().catch(() => null) : null;
      if (json && json.success && typeof alert === 'function') {
        alert(`Archived Stock Count Lines (${json.year}): ${json.total || 0}`);
      }
      return json;
    } catch (_) { return null; }
  }

  function renderConsole() {
    const root = typeof document !== 'undefined' ? document.getElementById('stockCountConsoleRoot') : null;
    if (!root) return;

    const total = countItems.length;
    const counted = countItems.filter(x => x.ohQty !== '' && x.ohQty !== null && x.ohQty !== undefined).length;
    const varianceItems = countItems.filter(x => x.ohQty !== '' && x.ohQty !== null && x.ohQty !== undefined && (Number(x.ohQty) - Number(x.systemQty)) !== 0);
    const pending = total - counted;

    const q = searchQuery.trim().toLowerCase();
    const filtered = countItems.filter(it => {
      const isCounted = it.ohQty !== '' && it.ohQty !== null && it.ohQty !== undefined;
      const isVar = isCounted && (Number(it.ohQty) - Number(it.systemQty)) !== 0;
      if (filterMode === 'PENDING' && isCounted) return false;
      if (filterMode === 'COUNTED' && !isCounted) return false;
      if (filterMode === 'VARIANCE' && !isVar) return false;
      if (!q) return true;
      return `${it.itemCode} ${it.baseCode} ${it.itemName} ${it.countedBy} ${it.remarks}`.toLowerCase().includes(q);
    });

    root.innerHTML = `
      <div class="bg-gradient-to-r from-teal-950 via-slate-900 to-indigo-950 text-white rounded-2xl p-5 mb-5 shadow-md space-y-3">
        <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 class="text-lg font-extrabold flex items-center gap-2"><i class="fa-solid fa-clipboard-check text-teal-300"></i> Monthly Stock Count Manager Console</h2>
            <p class="text-xs text-slate-300 mt-0.5">${activeCycle ? `${esc(activeCycle.title)} · System Qty visible on phones (non-blind count)` : 'Upload monthly 250+ SKU CSV to publish to teammates\' phones.'}</p>
          </div>
          <div class="flex flex-wrap gap-2">
            <label class="px-3 py-2 bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold rounded-lg cursor-pointer inline-flex items-center gap-1.5">
              <i class="fa-solid fa-file-csv"></i> Upload SKU CSV
              <input type="file" accept=".csv,text/csv" class="hidden" onchange="window.pmgStockCount.handleCsvUpload(this.files[0])" />
            </label>
            <button type="button" onclick="window.pmgStockCount.syncFromCloud()" class="px-3 py-2 bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-bold rounded-lg cursor-pointer"><i class="fa-solid fa-arrows-rotate mr-1"></i>Sync Phones</button>
            <button type="button" onclick="window.pmgStockCount.exportExcelReport()" class="px-3 py-2 bg-emerald-600 hover:bg-emerald-500 text-xs font-extrabold rounded-lg cursor-pointer"><i class="fa-solid fa-file-excel mr-1"></i>Export Excel (.xlsx)</button>
            <button type="button" onclick="window.pmgStockCount.draftAdminEmail()" class="px-3 py-2 bg-indigo-600 hover:bg-indigo-500 text-xs font-bold rounded-lg cursor-pointer"><i class="fa-solid fa-envelope mr-1"></i>Draft Admin Email</button>
            <button type="button" onclick="window.pmgStockCount.archiveActiveCycle()" class="px-3 py-2 bg-slate-800 hover:bg-slate-700 border border-white/20 text-xs font-bold rounded-lg cursor-pointer"><i class="fa-solid fa-box-archive text-amber-300 mr-1"></i>Archive Cycle</button>
            <a href="${STANDALONE_URL}" target="_blank" rel="noopener" class="px-3 py-2 bg-sky-600 hover:bg-sky-500 text-xs font-bold rounded-lg inline-flex items-center gap-1"><i class="fa-solid fa-mobile-screen-button"></i>Phone App</a>
          </div>
        </div>
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 text-center">
          <div class="bg-white/10 rounded-xl p-2"><div class="text-xl font-black">${total}</div><div class="text-[10px] text-slate-300 uppercase">Total SKUs</div></div>
          <div class="bg-emerald-500/20 rounded-xl p-2"><div class="text-xl font-black text-emerald-300">${counted}</div><div class="text-[10px] text-emerald-100 uppercase">Counted</div></div>
          <div class="bg-amber-500/20 rounded-xl p-2"><div class="text-xl font-black text-amber-300">${pending}</div><div class="text-[10px] text-amber-100 uppercase">Pending</div></div>
          <div class="bg-rose-500/20 rounded-xl p-2"><div class="text-xl font-black text-rose-300">${varianceItems.length}</div><div class="text-[10px] text-rose-100 uppercase">Variances</div></div>
        </div>
      </div>
      <div class="flex flex-wrap items-center gap-2 mb-3">
        <div class="relative flex-1 min-w-[220px]">
          <input id="stockCountSearchInput" type="search" value="${esc(searchQuery)}" oninput="window.pmgStockCount.setSearch(this.value)" placeholder="Scan barcode, item code, name, or checker..." class="w-full pl-3 pr-10 py-2 border border-slate-300 rounded-lg text-xs font-semibold" />
          <button type="button" onclick="window.PmgBarcodeScanner && window.PmgBarcodeScanner.scanIntoInput('stockCountSearchInput', (v) => window.pmgStockCount.setSearch(v))" class="absolute right-1.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded bg-teal-600 text-white text-[10px]"><i class="fa-solid fa-camera"></i></button>
        </div>
        ${['ALL', 'PENDING', 'COUNTED', 'VARIANCE'].map(m => `<button type="button" onclick="window.pmgStockCount.setFilter('${m}')" class="px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${filterMode === m ? 'bg-slate-900 text-white' : 'bg-white border border-slate-300 text-slate-700'}">${m}</button>`).join('')}
        <button type="button" onclick="window.pmgStockCount.loadArchivedCycles()" class="px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-100 border border-slate-300 text-slate-700 cursor-pointer">Load Archive</button>
      </div>
      <div class="bg-white rounded-xl border border-slate-200 overflow-x-auto shadow-xs">
        <table class="w-full text-xs text-left">
          <thead class="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
            <tr>
              <th class="p-2.5">Item Code</th><th class="p-2.5">Item Name</th><th class="p-2.5">UOM</th>
              <th class="p-2.5 text-right">System Qty</th><th class="p-2.5 text-right">OH Qty</th>
              <th class="p-2.5 text-right">Variance</th><th class="p-2.5">Checker</th><th class="p-2.5">Remarks (Manager Action Plan)</th>
            </tr>
          </thead>
          <tbody>
            ${filtered.slice(0, 300).map(it => {
              const hasOh = it.ohQty !== '' && it.ohQty !== null && it.ohQty !== undefined;
              const v = hasOh ? Number(it.ohQty) - Number(it.systemQty) : '';
              return `
                <tr class="border-b border-slate-100 ${v !== '' && v !== 0 ? 'bg-rose-50/40' : ''}">
                  <td class="p-2 font-mono font-bold whitespace-nowrap">${esc(it.itemCode)}</td>
                  <td class="p-2 font-semibold text-slate-800">${esc(it.itemName)}</td>
                  <td class="p-2 font-mono text-slate-600">${esc(it.uom)}</td>
                  <td class="p-2 text-right font-mono font-bold">${esc(it.systemQty)}</td>
                  <td class="p-2 text-right font-mono font-black">${hasOh ? esc(it.ohQty) : '—'}</td>
                  <td class="p-2 text-right font-mono font-black ${v === 0 ? 'text-emerald-700' : (v !== '' ? 'text-rose-700' : 'text-slate-400')}">${v === '' ? '—' : (v > 0 ? `+${v}` : v)}</td>
                  <td class="p-2 text-slate-600">${esc(it.countedBy || '—')}</td>
                  <td class="p-2 min-w-[240px]">
                    <input type="text" value="${esc(it.remarks || '')}" placeholder="Manager remark..." onchange="window.pmgStockCount.saveManagerRemark('${esc(it.lineId)}', this.value)" class="w-full px-2 py-1 border border-slate-300 rounded text-[11px] font-semibold mb-1" />
                    <div class="flex flex-wrap gap-1">
                      ${REMARK_CHIPS.slice(0, 3).map(ch => `<button type="button" onclick="window.pmgStockCount.saveManagerRemark('${esc(it.lineId)}', '${ch}')" class="px-1.5 py-0.5 bg-slate-100 hover:bg-indigo-100 text-[9px] font-bold rounded text-slate-600 cursor-pointer">${ch}</button>`).join('')}
                    </div>
                  </td>
                </tr>
              `;
            }).join('') || `<tr><td colspan="8" class="p-8 text-center text-slate-400 font-semibold">No SKUs match the current filter. Upload a monthly CSV to get started.</td></tr>`}
          </tbody>
        </table>
      </div>
    `;
    if (global.PmgBarcodeScanner) {
      global.PmgBarcodeScanner.attachToSearchInput(document.getElementById('stockCountSearchInput'), (v) => setSearch(v));
    }
  }

  function handleCsvUpload(file) {
    if (!file) return;
    const defaultLabel = new Date().toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }).toUpperCase();
    const label = (typeof prompt === 'function') ? (prompt('Enter Stock Count Month label (e.g. JAN 2027):', defaultLabel) || defaultLabel) : defaultLabel;
    publishNewCycleFromCsv(file, label);
  }
  function setFilter(m) { filterMode = m; renderConsole(); }
  function setSearch(q) { searchQuery = String(q || ''); renderConsole(); }
  function init() { loadLocal(); renderConsole(); syncFromCloud().catch(() => {}); }

  const api = {
    init, renderConsole, parseStockCountCsv, publishNewCycleFromCsv, handleCsvUpload,
    syncFromCloud, saveManagerRemark, buildMonthlyStockCheckWorkbook, exportExcelReport,
    draftAdminEmail, archiveActiveCycle, loadArchivedCycles, setFilter, setSearch,
    REMARK_CHIPS, STANDALONE_URL,
    getState: () => ({ activeCycle, countItems, blinded: false })
  };

  global.pmgStockCount = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
