// stock-count-mobile.js — Standalone Monthly Stock Count Phone App (v105)
// ZERO parent-path imports. System Qty is VISIBLE (NOT blinded) per outlet manager policy.
'use strict';

(function (global) {
  const PMG_SCHEDULE_API_URL =
    (typeof window !== 'undefined' && window.PMG_SCHEDULE_API_URL) ||
    'https://script.google.com/macros/s/AKfycbyYfM2i7OXo6WojdLv7KwohWD4qnPfwsq-dCH6ECoEhtPnfKJnM8jKCzOC_dB9hSljVdQ/exec';
  const PMG_MASTER_AUTH_URL =
    'https://script.google.com/macros/s/AKfycbwhxfd5OQrDJw3bYPuzCd8DQqhWfOmtkQpQUTu7ke9s2bE_egFmvWeubaEtjMvBzADS/exec';

  const LS_SESSION_KEY = 'pmg_stock_count_session_v1';
  const LS_CYCLE_KEY = 'pmg_stock_count_mob_cycle_v1';
  const LS_ITEMS_KEY = 'pmg_stock_count_mob_items_v1';
  const LS_FILTER_KEY = 'pmg_stock_count_mob_filter_v1';

  let currentSession = null;
  let activeCycle = null;
  let items = [];
  let filterState = { tab: 'ALL', search: '' }; // 'ALL' | 'PENDING' | 'COUNTED' | 'VARIANCE' | 'MINE'
  let syncInFlight = false;

  function esc(str) {
    return String(str === null || str === undefined ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function loadLocal() {
    try { currentSession = JSON.parse(localStorage.getItem(LS_SESSION_KEY) || 'null'); } catch (_) { currentSession = null; }
    try { activeCycle = JSON.parse(localStorage.getItem(LS_CYCLE_KEY) || 'null'); } catch (_) { activeCycle = null; }
    try { const arr = JSON.parse(localStorage.getItem(LS_ITEMS_KEY) || '[]'); items = Array.isArray(arr) ? arr : []; } catch (_) { items = []; }
    try { const f = JSON.parse(localStorage.getItem(LS_FILTER_KEY) || 'null'); if (f && typeof f === 'object') filterState = { tab: f.tab || 'ALL', search: f.search || '' }; } catch (_) {}
  }

  function saveLocal() {
    try { localStorage.setItem(LS_CYCLE_KEY, JSON.stringify(activeCycle)); } catch (_) {}
    try { localStorage.setItem(LS_ITEMS_KEY, JSON.stringify(items)); } catch (_) {}
    try { localStorage.setItem(LS_FILTER_KEY, JSON.stringify(filterState)); } catch (_) {}
  }

  function setBadge(state, text) {
    const el = document.getElementById('scSyncBadge');
    if (!el) return;
    el.textContent = text || (state === 'syncing' ? 'Syncing…' : state === 'synced' ? 'Live' : 'Offline');
  }

  async function handleLogin(ev) {
    if (ev && typeof ev.preventDefault === 'function') ev.preventDefault();
    const userEl = document.getElementById('scLoginUser');
    const pinEl = document.getElementById('scLoginPin');
    const errEl = document.getElementById('scLoginErr');
    const username = String(userEl?.value || '').trim();
    const pin = String(pinEl?.value || '').trim();
    if (!username) {
      if (errEl) { errEl.textContent = 'Please enter your name / staff ID.'; errEl.classList.remove('hidden'); }
      return;
    }

    let displayName = username;
    try {
      const res = await fetch(`${PMG_MASTER_AUTH_URL}?action=login&username=${encodeURIComponent(username)}&password=${encodeURIComponent(pin)}`);
      if (res && res.ok) {
        const j = await res.json().catch(() => null);
        if (j && j.success && j.user) displayName = j.user.displayName || j.user.name || username;
      }
    } catch (_) {}

    currentSession = { username, displayName, loginAt: new Date().toISOString() };
    try { localStorage.setItem(LS_SESSION_KEY, JSON.stringify(currentSession)); } catch (_) {}
    enterAppShell();
  }

  function handleLogout() {
    currentSession = null;
    try { localStorage.removeItem(LS_SESSION_KEY); } catch (_) {}
    document.getElementById('scLoginScreen')?.classList.remove('hidden');
    document.getElementById('scAppShell')?.classList.add('hidden');
  }

  async function syncWithCloud() {
    if (syncInFlight || typeof fetch !== 'function') return null;
    syncInFlight = true;
    setBadge('syncing', 'Syncing…');
    try {
      const res = await fetch(`${PMG_SCHEDULE_API_URL}?action=getStockCountActive&year=${new Date().getFullYear()}&_t=${Date.now()}`);
      if (!res || !res.ok) { setBadge('error', 'Offline'); return null; }
      const json = await res.json().catch(() => null);
      if (!json || !json.success) { setBadge('error', 'Offline'); return null; }
      activeCycle = json.cycle ? { ...json.cycle, blinded: false } : null;
      if (Array.isArray(json.items)) {
        // Monotonic merge so recent local taps are never clobbered by an older server snapshot
        const localById = new Map(items.map(x => [x.lineId, x]));
        items = json.items.map(rem => {
          const loc = localById.get(rem.lineId);
          if (!loc) return rem;
          const locTs = loc.updatedAt ? new Date(loc.updatedAt).getTime() : 0;
          const remTs = rem.updatedAt ? new Date(rem.updatedAt).getTime() : 0;
          return locTs > remTs ? loc : rem;
        });
      }
      saveLocal();
      setBadge('synced', `Live · ${new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`);
      renderApp();
      return json;
    } catch (_) {
      setBadge('error', 'Offline');
      return null;
    } finally {
      syncInFlight = false;
    }
  }

  async function pushLine(line) {
    if (!line || typeof fetch !== 'function') return false;
    try {
      const res = await fetch(PMG_SCHEDULE_API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'upsertStockCountLine',
          clientVersion: 105,
          lineId: line.lineId,
          ohQty: line.ohQty,
          locationBreakdown: line.locationBreakdown || [],
          countedBy: line.countedBy || currentSession?.displayName || 'Staff',
          remarks: line.remarks || '',
          updatedBy: currentSession?.displayName || 'Staff'
        }),
        redirect: 'follow'
      });
      const j = res && res.ok ? await res.json().catch(() => null) : null;
      return Boolean(j && j.success === true);
    } catch (_) { return false; }
  }

  function updateOhQty(lineId, rawVal) {
    const it = items.find(x => x && x.lineId === lineId);
    if (!it) return;
    const str = String(rawVal === null || rawVal === undefined ? '' : rawVal).trim();
    const num = str === '' ? '' : Math.max(0, Number(str));
    if (str !== '' && isNaN(num)) return;
    const nowIso = new Date().toISOString();
    it.ohQty = num;
    it.variance = num === '' ? '' : (num - (Number(it.systemQty) || 0));
    it.countedBy = (currentSession && currentSession.displayName) || 'Staff';
    it.countedAt = nowIso;
    it.updatedAt = nowIso;
    it.status = num === '' ? 'PENDING' : (it.variance !== 0 ? 'VARIANCE' : 'TALLIED');
    saveLocal();
    renderApp();
    pushLine(it);
  }

  function stepQty(lineId, delta) {
    const it = items.find(x => x && x.lineId === lineId);
    if (!it) return;
    const cur = it.ohQty === '' || it.ohQty === null || it.ohQty === undefined ? 0 : (Number(it.ohQty) || 0);
    updateOhQty(lineId, Math.max(0, cur + delta));
  }

  function quickAddLocations(lineId) {
    const it = items.find(x => x && x.lineId === lineId);
    if (!it || typeof prompt !== 'function') return;
    const g = prompt(`Gondola qty for ${it.itemName}:`, '0');
    if (g === null) return;
    const st = prompt(`Store reserve qty for ${it.itemName}:`, '0');
    if (st === null) return;
    const gNum = Math.max(0, parseFloat(g) || 0);
    const sNum = Math.max(0, parseFloat(st) || 0);
    it.locationBreakdown = [{ loc: 'Gondola', qty: gNum }, { loc: 'Store', qty: sNum }];
    updateOhQty(lineId, gNum + sNum);
  }

  function setFilterTab(tab) { filterState.tab = tab; saveLocal(); renderApp(); }
  function setSearch(q) { filterState.search = String(q || ''); saveLocal(); renderApp(); }

  function renderApp() {
    const listEl = document.getElementById('scItemList');
    const progEl = document.getElementById('scProgressBar');
    const progTxt = document.getElementById('scProgressText');
    const titleEl = document.getElementById('scCycleTitle');
    if (titleEl) titleEl.textContent = (activeCycle && activeCycle.title) || 'Monthly Stock Count';

    const total = items.length;
    const counted = items.filter(x => x.ohQty !== '' && x.ohQty !== null && x.ohQty !== undefined).length;
    const varCnt = items.filter(x => x.ohQty !== '' && x.ohQty !== null && x.ohQty !== undefined && (Number(x.ohQty) - Number(x.systemQty)) !== 0).length;
    const pct = total ? Math.round((counted / total) * 100) : 0;
    if (progEl) progEl.style.width = `${pct}%`;
    if (progTxt) progTxt.textContent = `${counted} / ${total} SKUs counted (${pct}%) · ${varCnt} variance(s)`;

    const me = (currentSession && currentSession.displayName || '').toLowerCase();
    const q = filterState.search.trim().toLowerCase();
    const filtered = items.filter(it => {
      const isCounted = it.ohQty !== '' && it.ohQty !== null && it.ohQty !== undefined;
      const isVar = isCounted && (Number(it.ohQty) - Number(it.systemQty)) !== 0;
      if (filterState.tab === 'PENDING' && isCounted) return false;
      if (filterState.tab === 'COUNTED' && !isCounted) return false;
      if (filterState.tab === 'VARIANCE' && !isVar) return false;
      if (filterState.tab === 'MINE' && (!me || String(it.countedBy || '').toLowerCase() !== me)) return false;
      if (!q) return true;
      return `${it.itemCode} ${it.baseCode || ''} ${it.itemName} ${it.countedBy || ''}`.toLowerCase().includes(q);
    });

    ['ALL', 'PENDING', 'COUNTED', 'VARIANCE', 'MINE'].forEach(t => {
      const b = document.getElementById(`scTab_${t}`);
      if (!b) return;
      b.className = filterState.tab === t
        ? 'px-3 py-1 rounded-full bg-white text-teal-950 font-extrabold text-xs whitespace-nowrap shadow-xs cursor-pointer'
        : 'px-3 py-1 rounded-full bg-white/15 text-teal-100 font-bold text-xs whitespace-nowrap cursor-pointer';
    });

    if (!listEl) return;
    if (!items.length) {
      listEl.innerHTML = `<div class="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-2"><div class="text-2xl">📋</div><div class="font-extrabold text-slate-800 text-sm">No Active Stock Count Cycle</div><p class="text-xs text-slate-500">Ask PIC to upload this month's 250+ SKU CSV in PMG Management Hub, then tap Sync.</p></div>`;
      return;
    }

    listEl.innerHTML = filtered.slice(0, 120).map(it => {
      const hasOh = it.ohQty !== '' && it.ohQty !== null && it.ohQty !== undefined;
      const sysQty = Number(it.systemQty) || 0;
      const variance = hasOh ? Number(it.ohQty) - sysQty : '';
      const borderCls = !hasOh ? 'border-slate-200 bg-white' : (variance === 0 ? 'border-emerald-300 bg-emerald-50/30' : 'border-rose-300 bg-rose-50/30');
      const locSum = Array.isArray(it.locationBreakdown) && it.locationBreakdown.length
        ? it.locationBreakdown.map(l => `${l.loc}: ${l.qty}`).join(' + ')
        : '';

      return `
        <div class="rounded-2xl border-2 ${borderCls} p-3.5 shadow-2xs space-y-2">
          <div class="flex items-center justify-between gap-2">
            <span class="px-2 py-0.5 rounded bg-slate-100 border border-slate-300 font-mono text-xs font-black text-slate-800">${esc(it.itemCode)}</span>
            <span class="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${!hasOh ? 'bg-slate-100 text-slate-600' : (variance === 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800')}">
              ${!hasOh ? 'Pending' : (variance === 0 ? 'Tally ✓ (0)' : `Var: ${variance > 0 ? '+' + variance : variance}`)}
            </span>
          </div>
          <div class="font-black text-sm text-slate-900 leading-snug">${esc(it.itemName)}</div>
          <div class="flex items-center justify-between gap-2 flex-wrap">
            <div class="bg-sky-50 border border-sky-200 rounded-xl px-2.5 py-1.5 text-center">
              <div class="text-[9px] font-bold text-sky-700 uppercase">System Qty</div>
              <div class="text-base font-black text-sky-950 font-mono">${esc(sysQty)} <span class="text-[10px] font-bold">${esc(it.uom)}</span></div>
            </div>
            <div class="flex items-center gap-1.5">
              <button type="button" onclick="window.pmgStockCountMobile.stepQty('${esc(it.lineId)}', -1)" class="w-9 h-9 rounded-xl bg-slate-200 hover:bg-slate-300 font-black text-lg cursor-pointer">−</button>
              <input type="number" min="0" inputmode="decimal" value="${hasOh ? esc(it.ohQty) : ''}" placeholder="OH"
                onchange="window.pmgStockCountMobile.updateOhQty('${esc(it.lineId)}', this.value)"
                class="w-16 h-9 text-center font-mono font-black text-base rounded-xl border-2 border-teal-500 bg-white text-slate-900" />
              <button type="button" onclick="window.pmgStockCountMobile.stepQty('${esc(it.lineId)}', 1)" class="w-9 h-9 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-black text-lg cursor-pointer">+</button>
              <button type="button" onclick="window.pmgStockCountMobile.quickAddLocations('${esc(it.lineId)}')" title="Sum Gondola + Store" class="px-2.5 h-9 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-800 text-[11px] font-bold cursor-pointer">G+S</button>
            </div>
          </div>
          ${locSum ? `<div class="text-[11px] text-indigo-700 font-mono font-bold">${esc(locSum)}</div>` : ''}
          ${it.countedBy ? `<div class="text-[11px] text-teal-800 font-bold">Counted by: ${esc(it.countedBy)}</div>` : ''}
          ${it.remarks ? `<div class="text-[11px] bg-amber-50 border border-amber-200 text-amber-900 rounded-lg px-2 py-1 font-semibold">Manager Note: ${esc(it.remarks)}</div>` : ''}
        </div>
      `;
    }).join('');
  }

  function enterAppShell() {
    document.getElementById('scLoginScreen')?.classList.add('hidden');
    document.getElementById('scAppShell')?.classList.remove('hidden');
    const st = document.getElementById('scStaffName');
    if (st && currentSession) st.textContent = currentSession.displayName;
    const srch = document.getElementById('scSearchInput');
    if (srch) {
      srch.value = filterState.search;
      if (global.PmgBarcodeScanner) global.PmgBarcodeScanner.attachToSearchInput(srch, (v) => setSearch(v));
    }
    if (global.PmgBarcodeCatalog) global.PmgBarcodeCatalog.syncCatalogFromCloud(false).catch(() => {});
    renderApp();
    syncWithCloud();
  }

  function boot() {
    loadLocal();
    if (currentSession) enterAppShell();
    else {
      document.getElementById('scLoginScreen')?.classList.remove('hidden');
      document.getElementById('scAppShell')?.classList.add('hidden');
    }
    if (typeof setInterval === 'function') {
      setInterval(() => { if (currentSession && typeof document !== 'undefined' && !document.hidden) syncWithCloud(); }, 30000);
    }
  }

  global.pmgStockCountMobile = {
    boot, handleLogin, handleLogout, syncWithCloud, updateOhQty, stepQty, quickAddLocations,
    setFilterTab, setSearch, renderApp,
    getState: () => ({ activeCycle, items, filterState, blinded: false })
  };

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})(typeof window !== 'undefined' ? window : globalThis);
