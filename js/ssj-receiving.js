// js/ssj-receiving.js — SSJ Weekly Invoice Stock Receiving, Shipment Lifecycle (OPEN/CLOSED), Personal-Phone Cloud Sync & HQ STOCK PROBLEM Excel Engine (v79)
'use strict';

(function () {
  // ─── CLOUD ENDPOINTS & STORAGE KEYS (100% NON-PATIENT OPERATIONAL INVENTORY — PDPA SAFE) ───
  const RECEIVING_CLOUD_API_URL =
    (typeof window !== 'undefined' && window.PMG_SCHEDULE_API_URL) ||
    'https://script.google.com/macros/s/AKfycbyYfM2i7OXo6WojdLv7KwohWD4qnPfwsq-dCH6ECoEhtPnfKJnM8jKCzOC_dB9hSljVdQ/exec';

  const RECEIVING_EXPIRY_SHEET_API_URL =
    (typeof window !== 'undefined' && window.PMG_EXPIRY_API_URL) ||
    'https://script.google.com/macros/s/AKfycbyp0uv8uw2ckUJ9eoq16o10Z0v-4c-ToQpuSwLXXwHpW9dnmw1OVll9gzhCmdwFaJIBTA/exec';

  const RECEIVING_MASTER_AUTH_URL =
    'https://script.google.com/macros/s/AKfycbwhxfd5OQrDJw3bYPuzCd8DQqhWfOmtkQpQUTu7ke9s2bE_egFmvWeubaEtjMvBzADS/exec';

  const RECEIVING_CLOUD_VAULT_KEY = 'PMG_SSJ_RECEIVING_VAULT_KS01';
  const RECEIVING_CLIENT_VERSION = 105;
  const RECEIVING_ARCHIVE_CACHE_KEY = 'pmg_ssj_archived_ids_v105';
  const RECEIVING_LOCAL_STORAGE_KEY = 'pmg_ssj_receiving_vault_v1';
  const RECEIVING_PENDING_OPS_KEY = 'pmg_ssj_pending_phone_ops_v1';
  const RECEIVING_SESSION_KEY = 'pmg_receiving_session';
  const RECEIVING_COMPLAINANT_PREFS_KEY = 'pmg_ssj_complainant_prefs_ks01';

  const DEFAULT_COMPLAINANT_HEADER = {
    pharmacyName: 'PMG PHARMACY KOTA SENTOSA',
    complainantName: 'HANIESHA LOUNA',
    position: 'ABM',
    telContact: '60108972639',
    address: 'G/F, NO.7, LOT 39, BLOCK 233, KNDL, 7TH MILE BAZAAR, Jalan Penrissen, ROAD, 93250 Kuching, Sarawak',
    email: 'pmgpharmacykotasentosa@pmg2u.com'
  };

  // ─── IN-MEMORY STATE ──────────────────────────────────────────────────────────
  let _vaultState = null;
  let _syncInFlight = null;
  let _pushQueued = false;
  let _pollTimer = null;
  let _lastSyncStatus = { state: 'idle', pendingOps: 0, lastSyncedAt: null, error: '' };
  let _hubViewingBatchId = '';
  let _hubModalActiveTab = 'shipment'; // 'shipment' | 'hq_issues'
  let _hubShowResolvedHqIssues = false;
  const _listeners = new Set();

  // ─── UTF-8 BASE64 HELPERS FOR >38KB CHUNKED GOOGLE CLOUD VAULT ────────────────
  function encodeUtf8Base64(str) {
    if (typeof Buffer !== 'undefined' && typeof window === 'undefined') {
      return Buffer.from(str, 'utf8').toString('base64');
    }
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

  function decodeBase64Utf8(b64) {
    const clean = String(b64 || '').replace(/^data:[^;]+;base64,/, '');
    if (typeof Buffer !== 'undefined' && typeof window === 'undefined') {
      return Buffer.from(clean, 'base64').toString('utf8');
    }
    if (typeof TextDecoder !== 'undefined' && typeof atob === 'function') {
      const bin = atob(clean);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return new TextDecoder('utf-8').decode(bytes);
    }
    return decodeURIComponent(escape(atob(clean)));
  }

  function escHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function normalizeCode(code) {
    if (!code) return '';
    const s = String(code).trim().toUpperCase().replace(/\.0+$/, '');
    return (!s || s === 'N/A' || s === 'NA' || s === '-') ? '' : s;
  }

  function normalizeBatch(batch) {
    if (!batch) return '';
    const s = String(batch).trim().toUpperCase().replace(/\.0+$/, '');
    return (!s || s === 'N/A' || s === 'NA' || s === '-') ? '' : s;
  }

  function normalizeExpiryDisplay(raw) {
    if (!raw) return '';
    const str = String(raw).trim();
    if (!str || /^(n\/?a|-+)$/i.test(str)) return '';
    if (typeof window !== 'undefined' && typeof window.parseExpiryDate === 'function' && typeof window.formatExpiryDateDisplay === 'function') {
      const parsed = window.parseExpiryDate(str);
      return parsed ? window.formatExpiryDateDisplay(parsed) : '';
    }
    // Standalone date parser (DD/MM/YYYY, DD-MM-YY, YYYY-MM-DD, MM/YYYY)
    const iso = str.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
    if (iso) {
      const y = parseInt(iso[1], 10);
      const m = parseInt(iso[2], 10);
      const d = parseInt(iso[3], 10);
      if (y >= 2024 && y <= 2040 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
        return `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`;
      }
    }
    const dmy = str.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
    if (dmy) {
      const d = parseInt(dmy[1], 10);
      const m = parseInt(dmy[2], 10);
      let y = parseInt(dmy[3], 10);
      if (y < 100) y += 2000;
      if (y >= 2024 && y <= 2040 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
        return `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`;
      }
    }
    const my = str.match(/^(\d{1,2})[-/.](\d{2,4})$/);
    if (my) {
      const m = parseInt(my[1], 10);
      let y = parseInt(my[2], 10);
      if (y < 100) y += 2000;
      if (y >= 2024 && y <= 2040 && m >= 1 && m <= 12) {
        const lastDay = new Date(y, m, 0).getDate();
        return `${String(lastDay).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`;
      }
    }
    return '';
  }

  function canonicalExpiryIso(raw) {
    const disp = normalizeExpiryDisplay(raw);
    if (!disp) return '';
    const parts = disp.split('/');
    if (parts.length !== 3) return '';
    return `${parts[2]}-${parts[1]}-${parts[0]}`;
  }

  function getWeekBatchId(dateObj) {
    const d = (dateObj && typeof dateObj.getTime === 'function' && !isNaN(dateObj.getTime())) ? new Date(dateObj.getTime()) : new Date();
    // Monday-anchored week key (retained for legacy reference)
    const day = d.getDay();
    const diffToMon = (day === 0 ? -6 : 1 - day);
    const mon = new Date(d.getFullYear(), d.getMonth(), d.getDate() + diffToMon);
    const yyyy = mon.getFullYear();
    const mm = String(mon.getMonth() + 1).padStart(2, '0');
    const dd = String(mon.getDate()).padStart(2, '0');
    return `KS01_WEEK_${yyyy}-${mm}-${dd}`;
  }

  function generateNewShipmentBatchId(dateObj, existingBatches) {
    const d = (dateObj && typeof dateObj.getTime === 'function' && !isNaN(dateObj.getTime()))
      ? new Date(dateObj.getTime())
      : new Date();
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const mi = String(d.getMinutes()).padStart(2, '0');
    const base = `KS01_SHIP_${yyyy}${mm}${dd}_${hh}${mi}`;
    if (!existingBatches || !existingBatches[base]) return base;
    let seq = 2;
    while (existingBatches[`${base}_${seq}`]) seq++;
    return `${base}_${seq}`;
  }

  function formatWeekBatchTitle(batchId) {
    const shipMatch = String(batchId || '').match(/KS01_SHIP_(\d{4})(\d{2})(\d{2})_(\d{2})(\d{2})(?:_(\d+))?$/);
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    if (shipMatch) {
      const monIdx = Math.max(0, Math.min(11, parseInt(shipMatch[2], 10) - 1));
      const seqSuffix = shipMatch[6] ? ` (#${shipMatch[6]})` : '';
      return `${shipMatch[3]} ${months[monIdx]} ${shipMatch[1]}${seqSuffix}`;
    }
    const m = String(batchId || '').match(/(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return batchId || 'Current SSJ Shipment';
    const monIdx = Math.max(0, Math.min(11, parseInt(m[2], 10) - 1));
    return `Week of ${m[3]} ${months[monIdx]} ${m[1]}`;
  }

  // ─── UOM & EXACT HQ REMARK FORMATTERS (VERIFIED AGAINST STOCK_PROBLEM_-_03.12.2026.xlsx) ───
  function normalizeUom(uom) {
    const clean = String(uom || '').trim().toUpperCase();
    return clean || 'UNIT';
  }

  function extractBaseUomWord(uom) {
    const u = normalizeUom(uom);
    // e.g. "101807 - BOX500" -> "BOX500", "BOX30" -> "BOX", "BOT60" -> "BOT"
    const tail = u.includes('-') ? u.split('-').pop().trim() : u;
    const alphaMatch = tail.match(/^([A-Z]+)/);
    const base = alphaMatch ? alphaMatch[1] : tail;
    return base || 'UNIT';
  }

  function pluralizeUomWord(baseWord, qty) {
    const w = String(baseWord || 'UNIT').toUpperCase();
    const n = Number(qty);
    if (n === 1) {
      if (w === 'BOXES') return 'BOX';
      if (w === 'UNITS') return 'UNIT';
      if (w === 'PACKS') return 'PACK';
      if (w === 'BOTS' || w === 'BOTTLES') return w === 'BOTTLES' ? 'BOTTLE' : 'BOT';
      return w;
    }
    if (w === 'BOX') return 'BOXES';
    if (w === 'UNIT') return 'UNITS';
    if (w === 'PACK') return 'PACKS';
    if (w === 'BOT') return 'BOTS';
    if (w === 'BOTTLE') return 'BOTTLES';
    if (w === 'TUBE') return 'TUBES';
    if (w === 'TIN') return 'TINS';
    if (w === 'STRIP') return 'STRIPS';
    if (w === 'SACHET') return 'SACHETS';
    if (w === 'SET') return 'SETS';
    if (w.endsWith('S')) return w;
    return `${w}S`;
  }

  function formatHqQuantityInInvoice(invoicedQty, uom) {
    const q = Number(invoicedQty) || 0;
    const rawUom = normalizeUom(uom);
    const cleanToken = rawUom.includes('-') ? rawUom.split('-').pop().trim() : rawUom;
    // If UOM carries pack count digits (e.g. BOX500, BOX30, BOT60), HQ writes "3 BOX500"
    if (/\d/.test(cleanToken)) {
      return `${q} ${cleanToken}`;
    }
    // Otherwise pluralize clean base word (e.g. "2 UNITS", "1 UNIT", "4 BOXES")
    return `${q} ${pluralizeUomWord(cleanToken, q)}`;
  }

  function formatHqDiscrepancyRemark(invoicedQty, physicalQty, uom, customRemark) {
    if (customRemark && String(customRemark).trim()) {
      return String(customRemark).trim().toUpperCase();
    }
    const inv = Number(invoicedQty) || 0;
    const rec = Math.max(0, Number(physicalQty) || 0);
    const base = extractBaseUomWord(uom);
    const invLabel = pluralizeUomWord(base, inv);
    const recLabel = pluralizeUomWord(base, rec);

    if (rec <= 0) {
      return `BILL ${inv} ${invLabel} BUT RECEIVED 0`;
    }
    if (rec < inv) {
      return `BILL ${inv} ${invLabel} BUT RECEIVED ${rec} ${recLabel} ONLY`;
    }
    if (rec > inv) {
      return `BILL ${inv} ${invLabel} BUT RECEIVED ${rec} ${recLabel} (EXTRA ${rec - inv})`;
    }
    return 'TALLIED';
  }

  function defaultComplainReason(invoicedQty, physicalQty, existingReason) {
    if (existingReason && String(existingReason).trim()) {
      return String(existingReason).trim().toUpperCase();
    }
    const inv = Number(invoicedQty) || 0;
    const rec = Number(physicalQty) || 0;
    if (rec < inv) return 'LACK OF SUPPLIED';
    if (rec > inv) return 'EXTRA SUPPLIED';
    return '';
  }

  // ─── STAFF AUTHENTICATION FOR STANDALONE /receiving/ WEBAPP ───────────────────
  // Authenticates all branch teammates (including role='Staff' assistants) against live
  // PMG_MASTER_AUTH_URL + offline USERS fallback, storing session strictly under
  // `pmg_receiving_session` so normal Staff remain blocked from main Management Hub (`pmg_session`).
  function getReceivingSession() {
    try {
      const raw = localStorage.getItem(RECEIVING_SESSION_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.username) return parsed;
      }
      // Also honor an already-authenticated Manager / Pharmacist session on the same device
      const hubRaw = localStorage.getItem('pmg_session');
      if (hubRaw) {
        const hubSession = JSON.parse(hubRaw);
        if (hubSession && hubSession.username) {
          return {
            username: hubSession.username,
            displayName: cleanStaffDisplayName(hubSession.displayName || hubSession.username),
            branch: hubSession.branch || 'Kota Sentosa',
            role: hubSession.role || 'Pharmacist',
            position: hubSession.position || hubSession.role || 'Pharmacist',
            empId: hubSession.empId || hubSession.empNo || '',
            fromHubSession: true
          };
        }
      }
    } catch (_) {}
    return null;
  }

  function cleanStaffDisplayName(name, usernameHint = '', empIdHint = '') {
    const base = String(name || '')
      .replace(/\s*\((?:Staff|Pharmacist|ABM|BM|AM|Area Manager|PIC|PRP)\)\s*/gi, '')
      .trim() || 'Staff';
    let nick = '';
    const staffMapList = (typeof STAFF_MAP !== 'undefined' && Array.isArray(STAFF_MAP))
      ? STAFF_MAP
      : (typeof window !== 'undefined' && Array.isArray(window.STAFF_MAP) ? window.STAFF_MAP : []);
    if (empIdHint && staffMapList.length > 0) {
      const sm = staffMapList.find(s => s && String(s.empNo || '').toUpperCase() === String(empIdHint).toUpperCase());
      if (sm && sm.nickname) nick = String(sm.nickname).trim();
    }
    if (!nick && usernameHint && !/^(am|ks0\d|br0\d)$/i.test(usernameHint)) {
      nick = String(usernameHint).trim();
    }
    if (nick && !base.toLowerCase().includes(nick.toLowerCase())) {
      const prettyNick = nick.charAt(0).toUpperCase() + nick.slice(1).toLowerCase();
      return `${base} (${prettyNick})`;
    }
    return base;
  }

  function isManagerReceivingRole(sessionOrRole) {
    if (!sessionOrRole) return false;
    const candidates = typeof sessionOrRole === 'string'
      ? [sessionOrRole]
      : [sessionOrRole.role, sessionOrRole.position];
    const normalized = candidates
      .map(v => String(v || '').trim().toLowerCase())
      .filter(Boolean);
    if (normalized.length === 0) return false;
    // Reject Pharmacist Assistant and Trainee, while still allowing Assistant Branch Manager (ABM)
    if (normalized.some(v => v.includes('trainee') || (v.includes('assistant') && !v.includes('manager')))) {
      return false;
    }
    return normalized.some(r =>
      r === 'am' || r === 'pic' || r === 'bm' || r === 'abm' || r === 'prp' ||
      r.includes('manager') || r.includes('pharmacist') || r.includes('in-charge') || r.includes('in charge')
    );
  }

  async function loginReceivingStaff(usernameInput, passwordInput) {
    const username = String(usernameInput || '').trim();
    const password = String(passwordInput || '').trim();
    if (!username || !password) {
      return { success: false, message: 'Please enter both username and password.' };
    }

    let matchedUser = null;
    let explicitDeny = '';

    // 1. Live authentication via PMG Master Staff Cloud Relay
    if (typeof fetch === 'function') {
      try {
        const resp = await Promise.race([
          fetch(RECEIVING_MASTER_AUTH_URL, {
            method: 'POST',
            redirect: 'follow',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({ action: 'login', username, password })
          }),
          new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 7000))
        ]);
        if (resp && resp.ok) {
          const result = await resp.json().catch(() => null);
          if (result && result.success && result.user) {
            const u = result.user;
            const rawRole = String(u.position || u.role || 'Staff').trim();
            matchedUser = {
              username: u.username || username,
              displayName: cleanStaffDisplayName(u.name || u.displayName || u.username, u.username || username, u.empId || u.empNo || ''),
              branch: u.branch || 'Kota Sentosa',
              role: rawRole,
              position: rawRole,
              empId: u.empId || u.empNo || '',
              loggedInAt: new Date().toISOString()
            };
          } else if (result && result.message) {
            const msgL = String(result.message).toLowerCase();
            if (msgL.includes('pending') || msgL.includes('inactive')) {
              explicitDeny = result.message;
            }
          }
        }
      } catch (err) {
        // Offline or timeout -> fall back to local USERS array
      }
    }

    if (explicitDeny) {
      return { success: false, message: explicitDeny };
    }

    // 2. Offline fallback against USERS in js/data.js (allows Staff, ABM, BM, Pharmacist, AM)
    if (!matchedUser) {
      const usersList = (typeof USERS !== 'undefined' && Array.isArray(USERS))
        ? USERS
        : (typeof window !== 'undefined' && Array.isArray(window.USERS) ? window.USERS : []);
      const found = usersList.find(u =>
        u &&
        String(u.username || '').toLowerCase() === username.toLowerCase() &&
        String(u.password || '').trim() === password
      );
      if (found) {
        const rawRole = String(found.position || found.role || 'Staff').trim();
        matchedUser = {
          username: found.username,
          displayName: cleanStaffDisplayName(found.displayName || found.username, found.username, found.empNo || found.empId || ''),
          branch: found.branch === 'ALL' ? 'Kota Sentosa' : (found.branch || 'Kota Sentosa'),
          role: rawRole,
          position: rawRole,
          empId: found.empNo || found.empId || '',
          loggedInAt: new Date().toISOString()
        };
      }
    }

    if (!matchedUser) {
      return {
        success: false,
        message: 'Invalid username or password. Please use your PMG Sales / Master Staff login.'
      };
    }

    try {
      localStorage.setItem(RECEIVING_SESSION_KEY, JSON.stringify(matchedUser));
    } catch (_) {}

    return { success: true, user: matchedUser };
  }

  function logoutReceivingStaff() {
    try {
      localStorage.removeItem(RECEIVING_SESSION_KEY);
    } catch (_) {}
  }

  // ─── VAULT PERSISTENCE, SHIPMENT LIFECYCLE & MULTI-PHONE CRDT MERGE ENGINE ────
  function createEmptyVault() {
    return {
      version: 2,
      branch: 'Kota Sentosa',
      activeBatchId: '',
      updatedAt: new Date(0).toISOString(),
      deletedBatches: {},
      batches: {}
    };
  }

  function sortBatchesNewestFirst(batchesMap) {
    const list = Object.values(batchesMap || {}).filter(b => b && typeof b === 'object' && b.batchId);
    list.sort((a, b) => {
      const ca = new Date(a.createdAt || a.updatedAt || 0).getTime() || 0;
      const cb = new Date(b.createdAt || b.updatedAt || 0).getTime() || 0;
      if (cb !== ca) return cb - ca;
      const ua = new Date(a.updatedAt || 0).getTime() || 0;
      const ub = new Date(b.updatedAt || 0).getTime() || 0;
      if (ub !== ua) return ub - ua;
      return String(b.batchId).localeCompare(String(a.batchId));
    });
    return list;
  }

  function computeOpenBatchIdFromMap(batchesMap) {
    const sorted = sortBatchesNewestFirst(batchesMap);
    const openBatch = sorted.find(b => b.status === 'OPEN');
    return openBatch ? openBatch.batchId : '';
  }

  function getBilledItemCodeWithUom(line) {
    if (!line) return '';
    const code = String(line.itemCode || '').trim();
    if (!code) return '';
    if (code.includes('-') || code.includes('–') || code.includes('—')) return code;
    const uom = String(line.uom || '').trim().toUpperCase();
    return uom ? `${code} - ${uom}` : code;
  }

  function formatCleanDisplayDate(val) {
    if (val === null || val === undefined) return '';
    const s = String(val).trim();
    if (!s) return '';
    if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(s)) return s;
    const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T\s].*)?$/);
    if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;
    if (/GMT|UTC|\b(Mon|Tue|Wed|Thu|Fri|Sat|Sun)\b/i.test(s)) {
      const dt = new Date(s);
      if (!isNaN(dt.getTime())) {
        const dd = String(dt.getDate()).padStart(2, '0');
        const mm = String(dt.getMonth() + 1).padStart(2, '0');
        const yyyy = dt.getFullYear();
        return `${dd}/${mm}/${yyyy}`;
      }
    }
    return s;
  }

  function migrateAndNormalizeVault(vault) {
    if (!vault || typeof vault !== 'object') return createEmptyVault();
    if (!vault.batches || typeof vault.batches !== 'object') vault.batches = {};
    if (!vault.deletedBatches || typeof vault.deletedBatches !== 'object') vault.deletedBatches = {};

    const allBatches = sortBatchesNewestFirst(vault.batches);
    const hasExplicitOpen = allBatches.some(b => b.status === 'OPEN');
    const newestOverallId = allBatches[0]?.batchId || '';

    allBatches.forEach(b => {
      if (!Array.isArray(b.items)) b.items = [];
      b.items.forEach(it => {
        if (!it || typeof it !== 'object') return;
        if (it.invoiceDate) it.invoiceDate = formatCleanDisplayDate(it.invoiceDate);
        if (it.expiryDate) it.expiryDate = formatCleanDisplayDate(it.expiryDate);
        if (it.invoiceExpiryDate) it.invoiceExpiryDate = formatCleanDisplayDate(it.invoiceExpiryDate);
        if (it.appliedExpiryDate) it.appliedExpiryDate = formatCleanDisplayDate(it.appliedExpiryDate);
      });
      if (!b.invoices || typeof b.invoices !== 'object') b.invoices = {};
      if (!b.deletedInvoices || typeof b.deletedInvoices !== 'object') b.deletedInvoices = {};
      if (b.status !== 'OPEN' && b.status !== 'CLOSED') {
        // Legacy batch without status: only the single newest batch stays OPEN (if none already OPEN); all older ones migrate to CLOSED
        if (!hasExplicitOpen && b.batchId === newestOverallId) {
          b.status = 'OPEN';
          b.closedAt = '';
          b.closedBy = '';
          b.closeReason = '';
        } else {
          b.status = 'CLOSED';
          b.closedAt = b.closedAt || b.updatedAt || b.createdAt || new Date().toISOString();
          b.closedBy = b.closedBy || 'System Migration';
          b.closeReason = b.closeReason || 'LEGACY_MIGRATED';
        }
      }
      if (b.closedAt === undefined) b.closedAt = '';
      if (b.closedBy === undefined) b.closedBy = '';
      if (b.closeReason === undefined) b.closeReason = '';
      if (b.reopenedAt === undefined) b.reopenedAt = '';
      if (b.reopenedBy === undefined) b.reopenedBy = '';
      if (b.hqReportExportedAt === undefined) b.hqReportExportedAt = '';
      if (b.hqReportExportedBy === undefined) b.hqReportExportedBy = '';
    });

    vault.version = Math.max(Number(vault.version) || 1, 2);
    vault.activeBatchId = computeOpenBatchIdFromMap(vault.batches);
    return vault;
  }

  function getOpenBatchId(vaultInput) {
    const vault = vaultInput || loadLocalVault();
    return computeOpenBatchIdFromMap(vault?.batches);
  }

  function getOpenBatch(vaultInput) {
    const vault = vaultInput || loadLocalVault();
    const openId = computeOpenBatchIdFromMap(vault?.batches);
    return openId && vault.batches[openId] ? vault.batches[openId] : null;
  }

  function isBatchFullyResolved(batch) {
    if (!batch || !Array.isArray(batch.items) || batch.items.length === 0) return false;
    return batch.items.every(it => it && (it.status === 'TALLIED' || it.status === 'NOT_TALLY'));
  }

  function resolveCurrentActorName(fallbackName) {
    const recSess = getReceivingSession();
    if (recSess && recSess.displayName) return recSess.displayName;
    if (typeof window !== 'undefined' && typeof window.getSession === 'function') {
      const hubSess = window.getSession();
      if (hubSess && (hubSess.displayName || hubSess.username)) {
        return hubSess.displayName || hubSess.username;
      }
    }
    return fallbackName || 'Manager';
  }

  function closeBatchInVault(vault, batchId, opts = {}) {
    if (!vault || !batchId || !vault.batches?.[batchId]) return null;
    const batch = vault.batches[batchId];
    const nowIso = opts.closedAt || new Date().toISOString();
    batch.status = 'CLOSED';
    batch.closedAt = batch.closedAt && opts.preserveExistingClosedAt ? batch.closedAt : nowIso;
    batch.closedBy = opts.by || resolveCurrentActorName('Manager');
    batch.closeReason = opts.reason || 'MANUAL';
    batch.updatedAt = nowIso;
    vault.activeBatchId = computeOpenBatchIdFromMap(vault.batches);
    vault.updatedAt = nowIso;
    return batch;
  }

  function loadLocalVault() {
    if (_vaultState) return _vaultState;
    try {
      const raw = localStorage.getItem(RECEIVING_LOCAL_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && parsed.batches) {
          _vaultState = migrateAndNormalizeVault(parsed);
          return _vaultState;
        }
      }
    } catch (_) {}
    _vaultState = createEmptyVault();
    return _vaultState;
  }

  function saveLocalVault(vault) {
    _vaultState = migrateAndNormalizeVault(vault || createEmptyVault());
    try {
      localStorage.setItem(RECEIVING_LOCAL_STORAGE_KEY, JSON.stringify(_vaultState));
    } catch (err) {
      console.warn('[PMG SSJ Receiving] LocalStorage save warning:', err);
    }
    notifyListeners();
  }

  function loadPendingOpsQueue() {
    try {
      const raw = localStorage.getItem(RECEIVING_PENDING_OPS_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (_) {
      return [];
    }
  }

  function savePendingOpsQueue(ops) {
    const clean = Array.isArray(ops) ? ops : [];
    try {
      if (clean.length === 0) localStorage.removeItem(RECEIVING_PENDING_OPS_KEY);
      else localStorage.setItem(RECEIVING_PENDING_OPS_KEY, JSON.stringify(clean));
    } catch (_) {}
    _lastSyncStatus.pendingOps = clean.length;
    notifyListeners();
  }

  function enqueuePendingOp(op) {
    const ops = loadPendingOpsQueue();
    ops.push({ ...op, queuedAt: new Date().toISOString() });
    savePendingOpsQueue(ops);
  }

  const LINE_ONLY_OP_TYPES = new Set([
    'tally', 'add_box', 'remove_box', 'not_tally', 'reset',
    'edit_expiry', 'barcode_toggle', 'resolve_hq_issue', 'reopen_hq_issue'
  ]);
  const HEADER_ONLY_OP_TYPES = new Set([
    'close_batch', 'reopen_batch', 'hq_report_exported'
  ]);

  function completeBoxCountsForDirectTally(line, checkerName, checkerEmpId, nowIso) {
    if (!line || !Array.isArray(line.boxCounts)) return false;
    const activeBoxes = line.boxCounts.filter(b => b && !b.deleted);
    if (activeBoxes.length === 0) return false;
    const invQty = Number(line.invoicedQty) || 0;
    const currentBoxSum = activeBoxes.reduce((acc, b) => acc + (Number(b.qty) || 0), 0);
    if (invQty > 0 && currentBoxSum < invQty) {
      const remainder = Number((invQty - currentBoxSum).toFixed(4));
      line.boxCounts.push({
        id: `bx_tally_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        qty: remainder,
        boxLabel: 'Final Tally',
        checkerName: checkerName || 'Staff',
        checkerEmpId: checkerEmpId || '',
        timestamp: nowIso || new Date().toISOString()
      });
      return true;
    }
    if (invQty >= 0 && currentBoxSum > invQty) {
      const ts = nowIso || new Date().toISOString();
      line.boxCounts.forEach(b => {
        if (b && !b.deleted) {
          b.deleted = true;
          b.timestamp = ts;
        }
      });
      return true;
    }
    return false;
  }

  async function pushSingleLineAndClearOp(line, batchId, opType) {
    if (!line || !line.lineId) return false;
    const ok = await postSingleSsjLineV3(line, batchId || line.batchId);
    if (ok) {
      const remaining = loadPendingOpsQueue().filter(
        op => !(op && op.lineId === line.lineId && (!opType || op.type === opType))
      );
      savePendingOpsQueue(remaining);
      _lastSyncStatus = {
        state: remaining.length === 0 ? 'synced' : _lastSyncStatus.state,
        pendingOps: remaining.length,
        lastSyncedAt: new Date().toISOString(),
        error: ''
      };
      notifyListeners();
      return true;
    }
    syncWithCloud({ push: true }).catch(() => {});
    return false;
  }

  function isTerminalCountMode(mode) {
    const m = String(mode || '').toUpperCase();
    return m === 'DIRECT_TALLY' || m === 'DIRECT_DISCREPANCY' || m === 'RESET';
  }

  function getTerminalDecisionTs(line) {
    if (!line) return 0;
    const explicitTs = new Date(line.directDecisionAt || 0).getTime() || 0;
    if (explicitTs > 0) return explicitTs;
    if (isTerminalCountMode(line.countMode)) {
      return new Date(line.lastCheckedAt || line.updatedAt || 0).getTime() || 0;
    }
    return 0;
  }

  function recomputeLineFromBoxCountsAndAction(line) {
    if (!line) return line;
    const boxes = Array.isArray(line.boxCounts) ? line.boxCounts.filter(b => b && !b.deleted) : [];
    boxes.sort((a, b) => String(a.timestamp || '').localeCompare(String(b.timestamp || '')));
    line.boxCounts = boxes;

    // Build human-readable checker summary
    const checkerParts = [];
    const seenCheckers = new Map();
    boxes.forEach(b => {
      const cName = b.checkerName || 'Staff';
      const prev = seenCheckers.get(cName) || 0;
      seenCheckers.set(cName, prev + (Number(b.qty) || 0));
    });
    if (seenCheckers.size > 0) {
      seenCheckers.forEach((qtySum, name) => {
        checkerParts.push(seenCheckers.size > 1 || boxes.length > 1 ? `${name} (+${qtySum})` : name);
      });
      const modeUpper = String(line.countMode || '').toUpperCase();
      if (isTerminalCountMode(modeUpper) && modeUpper !== 'RESET' && line.lastCheckedBy && !seenCheckers.has(line.lastCheckedBy)) {
        checkerParts.push(`${line.lastCheckedBy} (${modeUpper === 'DIRECT_TALLY' ? 'Tallied' : 'Verified'})`);
      }
      line.checkedBySummary = checkerParts.join(', ');
    } else if (line.lastCheckedBy) {
      line.checkedBySummary = line.lastCheckedBy;
    } else {
      line.checkedBySummary = '';
    }

    // If mode is 'BOX_ACCUM' (multi-box counting in progress), derive physicalQty & status from boxCounts sum!
    if (line.countMode === 'BOX_ACCUM') {
      const sum = boxes.reduce((acc, b) => acc + (Number(b.qty) || 0), 0);
      line.physicalQty = sum;
      if (boxes.length === 0) {
        line.status = 'PENDING';
        line.physicalQty = null;
      } else if (sum === Number(line.invoicedQty)) {
        line.status = 'TALLIED';
        line.complainReason = '';
      } else {
        line.status = 'PARTIAL';
      }
      const lastBox = boxes[boxes.length - 1];
      if (lastBox) {
        line.lastCheckedBy = lastBox.checkerName || line.lastCheckedBy || '';
        line.lastCheckedByEmpId = lastBox.checkerEmpId || line.lastCheckedByEmpId || '';
        line.lastCheckedAt = lastBox.timestamp || line.lastCheckedAt || '';
      }
    }
    return line;
  }

  function mergeHqResolutionMetadata(targetLine, lineA, lineB) {
    const resTsA = new Date(lineA?.hqResolvedUpdatedAt || lineA?.hqResolvedAt || 0).getTime() || 0;
    const resTsB = new Date(lineB?.hqResolvedUpdatedAt || lineB?.hqResolvedAt || 0).getTime() || 0;
    if (resTsA === 0 && resTsB === 0) return targetLine;
    const resSrc = resTsB >= resTsA ? lineB : lineA;
    targetLine.hqResolvedAt = resSrc.hqResolvedAt || '';
    targetLine.hqResolvedBy = resSrc.hqResolvedBy || '';
    targetLine.hqResolutionNote = resSrc.hqResolutionNote || '';
    targetLine.hqResolvedUpdatedAt = resSrc.hqResolvedUpdatedAt || resSrc.hqResolvedAt || '';
    return targetLine;
  }

  function mergeTwoReceivingLines(lineA, lineB) {
    if (!lineA) return JSON.parse(JSON.stringify(lineB));
    if (!lineB) return JSON.parse(JSON.stringify(lineA));

    const tA = new Date(lineA.updatedAt || 0).getTime();
    const tB = new Date(lineB.updatedAt || 0).getTime();
    const newer = tB >= tA ? lineB : lineA;
    const older = tB >= tA ? lineA : lineB;

    const merged = {
      ...JSON.parse(JSON.stringify(older)),
      ...JSON.parse(JSON.stringify(newer))
    };

    // Union boxCounts by box entry id so two phones adding Box 1 (+2) and Box 4 (+3) concurrently NEVER lose either box!
    const boxMap = new Map();
    [...(older.boxCounts || []), ...(newer.boxCounts || [])].forEach(b => {
      if (!b || !b.id) return;
      const existing = boxMap.get(b.id);
      if (!existing) {
        boxMap.set(b.id, { ...b });
      } else {
        const btA = new Date(existing.timestamp || 0).getTime();
        const btB = new Date(b.timestamp || 0).getTime();
        boxMap.set(b.id, btB >= btA ? { ...existing, ...b } : { ...b, ...existing });
      }
    });
    merged.boxCounts = Array.from(boxMap.values());

    // Preserve most recent physical batch/expiry override if edited on phone
    const expTimeA = new Date(lineA.expiryUpdatedAt || 0).getTime();
    const expTimeB = new Date(lineB.expiryUpdatedAt || 0).getTime();
    const newerExpSrc = expTimeB > expTimeA ? lineB : (expTimeA > expTimeB ? lineA : newer);
    merged.batchNumber = newerExpSrc.batchNumber;
    merged.expiryDate = newerExpSrc.expiryDate;
    merged.hasExpiry = Boolean(normalizeExpiryDisplay(merged.expiryDate));
    merged.expiryUpdatedAt = newerExpSrc.expiryUpdatedAt || merged.expiryUpdatedAt;
    merged.expiryUpdatedBy = newerExpSrc.expiryUpdatedBy || merged.expiryUpdatedBy;

    // Preserve latest applied expiry ledger state (revision-based so sheet adjustments stay strictly idempotent)
    const revA = Number(lineA.appliedExpiryRevision || 0);
    const revB = Number(lineB.appliedExpiryRevision || 0);
    const ledgerSrc = revB > revA ? lineB : (revA > revB ? lineA : newer);
    merged.appliedExpiryQty = ledgerSrc.appliedExpiryQty;
    merged.appliedExpiryBatch = ledgerSrc.appliedExpiryBatch;
    merged.appliedExpiryDate = ledgerSrc.appliedExpiryDate;
    merged.appliedExpiryRowId = ledgerSrc.appliedExpiryRowId || older.appliedExpiryRowId || newer.appliedExpiryRowId || '';
    merged.appliedExpiryRevision = Math.max(revA, revB);

    // Preserve HQ follow-up resolution status across manager PCs
    mergeHqResolutionMetadata(merged, lineA, lineB);

    // Resolve terminal decisions ('DIRECT_TALLY', 'DIRECT_DISCREPANCY', 'RESET') across BOTH sides,
    // falling back to lastCheckedAt || updatedAt when Sharded DB v3 omits directDecisionAt.
    const activeBoxes = merged.boxCounts.filter(b => b && !b.deleted);
    const latestActiveBoxTs = activeBoxes.reduce((mx, b) => Math.max(mx, new Date(b.timestamp || 0).getTime() || 0), 0);
    const termTsA = getTerminalDecisionTs(lineA);
    const termTsB = getTerminalDecisionTs(lineB);
    const terminalTs = Math.max(termTsA, termTsB);
    let termSrc = null;
    if (termTsB > termTsA) {
      termSrc = lineB;
    } else if (termTsA > termTsB) {
      termSrc = lineA;
    } else if (terminalTs > 0) {
      termSrc = isTerminalCountMode(newer.countMode) ? newer : (isTerminalCountMode(older.countMode) ? older : null);
    }

    if (activeBoxes.length > 0 && latestActiveBoxTs > terminalTs) {
      merged.countMode = 'BOX_ACCUM';
      if (terminalTs > 0 && !merged.directDecisionAt) {
        merged.directDecisionAt = new Date(terminalTs).toISOString();
      }
    } else if (terminalTs > 0 && termSrc) {
      merged.countMode = termSrc.countMode;
      merged.directDecisionAt = termSrc.directDecisionAt || new Date(terminalTs).toISOString();
      merged.status = termSrc.status;
      merged.physicalQty = termSrc.physicalQty;
      merged.complainReason = termSrc.complainReason || '';
      merged.customRemark = termSrc.customRemark || '';
      merged.lastCheckedBy = termSrc.lastCheckedBy || '';
      merged.lastCheckedByEmpId = termSrc.lastCheckedByEmpId || '';
      merged.lastCheckedAt = termSrc.lastCheckedAt || '';
      if (String(merged.countMode || '').toUpperCase() === 'RESET') {
        merged.boxCounts = merged.boxCounts.map(b => {
          if (!b) return b;
          const bTs = new Date(b.timestamp || 0).getTime() || 0;
          return bTs <= terminalTs ? { ...b, deleted: true } : b;
        });
        merged.checkedBySummary = '';
      }
    }

    recomputeLineFromBoxCountsAndAction(merged);
    return merged;
  }

  function mergeReceivingVaults(localVaultRaw, remoteVaultRaw) {
    if (!localVaultRaw && !remoteVaultRaw) return createEmptyVault();
    if (!localVaultRaw) return migrateAndNormalizeVault(JSON.parse(JSON.stringify(remoteVaultRaw)));
    if (!remoteVaultRaw) return migrateAndNormalizeVault(JSON.parse(JSON.stringify(localVaultRaw)));

    const localVault = migrateAndNormalizeVault(JSON.parse(JSON.stringify(localVaultRaw)));
    const remoteVault = migrateAndNormalizeVault(JSON.parse(JSON.stringify(remoteVaultRaw)));

    const out = createEmptyVault();
    const tLoc = new Date(localVault.updatedAt || 0).getTime();
    const tRem = new Date(remoteVault.updatedAt || 0).getTime();
    out.updatedAt = new Date(Math.max(tLoc, tRem, Date.now())).toISOString();

    // Merge deletedBatches tombstones (keep latest deletion timestamp per batchId)
    const mergedDeletedBatches = {};
    [localVault.deletedBatches || {}, remoteVault.deletedBatches || {}].forEach(map => {
      Object.entries(map).forEach(([k, v]) => {
        const ts = new Date(v || 0).getTime() || 0;
        const prevTs = new Date(mergedDeletedBatches[k] || 0).getTime() || 0;
        if (ts > prevTs) mergedDeletedBatches[k] = new Date(ts).toISOString();
      });
    });
    out.deletedBatches = mergedDeletedBatches;

    const batchIds = new Set([
      ...Object.keys(localVault.batches || {}),
      ...Object.keys(remoteVault.batches || {})
    ]);

    batchIds.forEach(bId => {
      const bLoc = localVault.batches?.[bId];
      const bRem = remoteVault.batches?.[bId];
      const delBatchTs = new Date(mergedDeletedBatches[bId] || 0).getTime() || 0;

      if (!bLoc) {
        const remCreatedTs = new Date(bRem.createdAt || 0).getTime() || 0;
        if (delBatchTs > 0 && delBatchTs >= remCreatedTs) return;
        out.batches[bId] = JSON.parse(JSON.stringify(bRem));
        return;
      }
      if (!bRem) {
        const locCreatedTs = new Date(bLoc.createdAt || 0).getTime() || 0;
        if (delBatchTs > 0 && delBatchTs >= locCreatedTs) return;
        out.batches[bId] = JSON.parse(JSON.stringify(bLoc));
        return;
      }

      const btL = new Date(bLoc.updatedAt || 0).getTime();
      const btR = new Date(bRem.updatedAt || 0).getTime();
      const batchCreatedTs = Math.max(
        new Date(bLoc.createdAt || 0).getTime() || 0,
        new Date(bRem.createdAt || 0).getTime() || 0
      );
      if (delBatchTs > 0 && delBatchTs >= batchCreatedTs) return;

      // Merge per-invoice deletion watermarks (keep latest deletedAt timestamp per normalized invoice number)
      const mergedDeletedInvoices = {};
      [bLoc.deletedInvoices || {}, bRem.deletedInvoices || {}].forEach(map => {
        Object.entries(map).forEach(([invK, delAt]) => {
          const cleanK = String(invK || '').trim().toUpperCase();
          if (!cleanK) return;
          const ts = new Date(delAt || 0).getTime() || 0;
          const prevTs = new Date(mergedDeletedInvoices[cleanK] || 0).getTime() || 0;
          if (ts > prevTs) mergedDeletedInvoices[cleanK] = new Date(ts).toISOString();
        });
      });

      // Merge invoice headers, dropping any header whose uploadedAt <= deletedInvoices watermark
      const rawMergedInvoices = { ...(bLoc.invoices || {}), ...(bRem.invoices || {}) };
      const mergedInvoices = {};
      Object.entries(rawMergedInvoices).forEach(([invK, meta]) => {
        const cleanK = String(invK || meta?.invoiceNo || '').trim().toUpperCase();
        if (!cleanK) return;
        const delTs = new Date(mergedDeletedInvoices[cleanK] || 0).getTime() || 0;
        const upTs = new Date(meta?.uploadedAt || batchCreatedTs || 0).getTime() || 0;
        if (delTs > 0 && upTs <= delTs) return;
        // Prefer whichever invoice header has the newer uploadedAt timestamp
        const locMeta = bLoc.invoices?.[invK];
        const remMeta = bRem.invoices?.[invK];
        const locUp = new Date(locMeta?.uploadedAt || 0).getTime() || 0;
        const remUp = new Date(remMeta?.uploadedAt || 0).getTime() || 0;
        mergedInvoices[invK] = (remMeta && remUp >= locUp) ? remMeta : (locMeta || meta);
      });

      const mergedBatch = {
        ...(btR >= btL ? bLoc : bRem),
        ...(btR >= btL ? bRem : bLoc),
        invoices: mergedInvoices,
        deletedInvoices: mergedDeletedInvoices,
        items: []
      };

      // Lifecycle merge rule:
      // CLOSED ALWAYS wins over OPEN (earliest closedAt preserved), unless superseded by a newer manager reopenedAt!
      const reopL = new Date(bLoc.reopenedAt || 0).getTime() || 0;
      const reopR = new Date(bRem.reopenedAt || 0).getTime() || 0;
      const latestReopenTs = Math.max(reopL, reopR);
      if (latestReopenTs > 0) {
        const reopSrc = reopR >= reopL ? bRem : bLoc;
        mergedBatch.reopenedAt = reopSrc.reopenedAt || '';
        mergedBatch.reopenedBy = reopSrc.reopenedBy || '';
      }

      const closeTsL = new Date(bLoc.closedAt || 0).getTime() || 0;
      const closeTsR = new Date(bRem.closedAt || 0).getTime() || 0;
      const isClosedL = bLoc.status === 'CLOSED' && (latestReopenTs === 0 || closeTsL > latestReopenTs);
      const isClosedR = bRem.status === 'CLOSED' && (latestReopenTs === 0 || closeTsR > latestReopenTs);

      let effectiveCloseCutoffTs = 0;
      if (isClosedL || isClosedR) {
        mergedBatch.status = 'CLOSED';
        let closedWinner = isClosedL && isClosedR
          ? ((closeTsL > 0 && closeTsR > 0 && closeTsL <= closeTsR) ? bLoc : (closeTsR > 0 ? bRem : bLoc))
          : (isClosedL ? bLoc : bRem);
        mergedBatch.closedAt = closedWinner.closedAt || new Date(Math.min(btL || Date.now(), btR || Date.now())).toISOString();
        mergedBatch.closedBy = closedWinner.closedBy || bRem.closedBy || bLoc.closedBy || 'Manager';
        mergedBatch.closeReason = closedWinner.closeReason || bRem.closeReason || bLoc.closeReason || 'MANUAL';
        effectiveCloseCutoffTs = new Date(mergedBatch.closedAt || 0).getTime() || 0;
      } else {
        mergedBatch.status = 'OPEN';
        mergedBatch.closedAt = '';
        mergedBatch.closedBy = '';
        mergedBatch.closeReason = '';
      }

      // Preserve HQ Report exported timestamp across devices
      const expTsL = new Date(bLoc.hqReportExportedAt || 0).getTime() || 0;
      const expTsR = new Date(bRem.hqReportExportedAt || 0).getTime() || 0;
      if (expTsL > 0 || expTsR > 0) {
        const expSrc = expTsR >= expTsL ? bRem : bLoc;
        mergedBatch.hqReportExportedAt = expSrc.hqReportExportedAt || '';
        mergedBatch.hqReportExportedBy = expSrc.hqReportExportedBy || '';
      }

      const isItemTombstoned = (it, srcBatch) => {
        const invKey = String(it?.invoiceNo || '').trim().toUpperCase();
        if (!invKey) return false;
        const delTs = new Date(mergedDeletedInvoices[invKey] || 0).getTime() || 0;
        if (delTs <= 0) return false;
        const srcInvMeta = srcBatch?.invoices?.[invKey];
        const addedTs = new Date(it.createdAt || srcInvMeta?.uploadedAt || srcBatch?.createdAt || 0).getTime() || 0;
        return addedTs <= delTs;
      };

      const itemMap = new Map();
      const orderKeys = [];
      (bLoc.items || []).forEach(it => {
        if (!it || !it.lineId || isItemTombstoned(it, bLoc)) return;
        itemMap.set(it.lineId, it);
        orderKeys.push(it.lineId);
      });
      (bRem.items || []).forEach(it => {
        if (!it || !it.lineId || isItemTombstoned(it, bRem)) return;
        if (itemMap.has(it.lineId)) {
          const locIt = itemMap.get(it.lineId);
          // Protect closed shipment items from post-close edits made on a stale unsynced phone
          if (mergedBatch.status === 'CLOSED' && effectiveCloseCutoffTs > 0 && isClosedR && !isClosedL) {
            const locItemTs = new Date(locIt.updatedAt || 0).getTime() || 0;
            if (locItemTs > effectiveCloseCutoffTs) {
              const lockedCopy = JSON.parse(JSON.stringify(it));
              mergeHqResolutionMetadata(lockedCopy, locIt, it);
              itemMap.set(it.lineId, lockedCopy);
              return;
            }
          } else if (mergedBatch.status === 'CLOSED' && effectiveCloseCutoffTs > 0 && isClosedL && !isClosedR) {
            const remItemTs = new Date(it.updatedAt || 0).getTime() || 0;
            if (remItemTs > effectiveCloseCutoffTs) {
              const lockedCopy = JSON.parse(JSON.stringify(locIt));
              mergeHqResolutionMetadata(lockedCopy, locIt, it);
              itemMap.set(it.lineId, lockedCopy);
              return;
            }
          }
          itemMap.set(it.lineId, mergeTwoReceivingLines(locIt, it));
        } else {
          itemMap.set(it.lineId, JSON.parse(JSON.stringify(it)));
          orderKeys.push(it.lineId);
        }
      });

      mergedBatch.items = orderKeys.map(k => itemMap.get(k)).filter(Boolean);
      mergedBatch.updatedAt = new Date(Math.max(btL, btR)).toISOString();
      out.batches[bId] = mergedBatch;
    });

    // activeBatchId NEVER falls back to a CLOSED batch — always tracks newest OPEN shipment (or '')
    out.activeBatchId = computeOpenBatchIdFromMap(out.batches);
    return out;
  }

  // ─── GOOGLE CLOUD VAULT READ / WRITE (CHUNKED >38KB SAFE) ────────────────────
  function recordArchivedBatchIds(ids) {
    if (!Array.isArray(ids) || !ids.length) return;
    try {
      const cur = new Set(JSON.parse(localStorage.getItem(RECEIVING_ARCHIVE_CACHE_KEY) || '[]'));
      ids.forEach(id => { if (id) cur.add(String(id)); });
      localStorage.setItem(RECEIVING_ARCHIVE_CACHE_KEY, JSON.stringify(Array.from(cur)));
    } catch (_) {}
  }

  function purgeArchivedFromLocalVault(vaultObj, archivedIds, deletedBatchesObj) {
    if (!vaultObj || !vaultObj.batches) return vaultObj;
    const archSet = new Set(Array.isArray(archivedIds) ? archivedIds.map(String) : []);
    try {
      const stored = JSON.parse(localStorage.getItem(RECEIVING_ARCHIVE_CACHE_KEY) || '[]');
      if (Array.isArray(stored)) stored.forEach(id => archSet.add(String(id)));
    } catch (_) {}
    if (deletedBatchesObj && typeof deletedBatchesObj === 'object') {
      Object.keys(deletedBatchesObj).forEach(id => archSet.add(String(id)));
    }
    Object.keys(vaultObj.batches).forEach(bId => {
      if (archSet.has(String(bId)) && String(vaultObj.batches[bId]?.status || '').toUpperCase() !== 'OPEN') {
        delete vaultObj.batches[bId];
      }
    });
    vaultObj.activeBatchId = computeOpenBatchIdFromMap(vaultObj.batches);
    return vaultObj;
  }

  async function readReceivingCloudVault() {
    if (!RECEIVING_CLOUD_API_URL || typeof fetch !== 'function') return null;
    try {
      // v105: Try sharded active-only endpoint first (fast row-level reads, zero Applicant_Documents dependency)
      try {
        const v3Res = await fetch(
          `${RECEIVING_CLOUD_API_URL}?action=getSsjReceivingActive&branch=KS01&_t=${Date.now()}`,
          { method: 'GET' }
        );
        if (v3Res && v3Res.ok) {
          const v3Json = await v3Res.json().catch(() => null);
          if (v3Json && v3Json.success === true && v3Json.batches && typeof v3Json.batches === 'object') {
            if (Array.isArray(v3Json.archivedBatchIds)) recordArchivedBatchIds(v3Json.archivedBatchIds);
            return migrateAndNormalizeVault({
              version: v3Json.version || 3,
              branch: v3Json.branch || 'Kota Sentosa',
              activeBatchId: v3Json.activeBatchId || '',
              updatedAt: v3Json.updatedAt || v3Json.serverNow || new Date().toISOString(),
              deletedBatches: v3Json.deletedBatches || {},
              archivedBatchIds: v3Json.archivedBatchIds || [],
              openHqIssues: v3Json.openHqIssues || [],
              batches: v3Json.batches
            });
          }
        }
      } catch (_) {}

      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), 15000) : null;
      const res = await fetch(
        `${RECEIVING_CLOUD_API_URL}?branch=${encodeURIComponent(RECEIVING_CLOUD_VAULT_KEY)}&_t=${Date.now()}`,
        controller ? { method: 'GET', signal: controller.signal } : { method: 'GET' }
      );
      if (timer) clearTimeout(timer);
      if (!res || !res.ok) return null;
      const data = await res.json().catch(() => null);
      const raw = (data && data.schedule && typeof data.schedule === 'object') ? data.schedule : null;
      if (!raw) return null;

      if (raw.partCount && raw.rev) {
        // v104: parts stored as plain rows in PharmacistSchedule (works even when Applicant_Documents is bloated)
        const total = Number(raw.partCount) || 0;
        const fetchPart = async (i) => {
          const r = await fetch(`${RECEIVING_CLOUD_API_URL}?branch=${encodeURIComponent(`${RECEIVING_CLOUD_VAULT_KEY}__P${i}`)}&_t=${Date.now()}`);
          if (!r || !r.ok) return null;
          const j = await r.json().catch(() => null);
          const sch = j && j.success && j.schedule;
          return (sch && sch.rev === raw.rev && sch.i === i && typeof sch.d === 'string') ? sch.d : null;
        };
        const pieces = await Promise.all(Array.from({ length: total }, (_, i) => fetchPart(i)));
        if (pieces.some(x => x === null)) return null;
        const parsedParts = JSON.parse(decodeBase64Utf8(pieces.join('')));
        return (parsedParts && typeof parsedParts === 'object' && parsedParts.batches) ? migrateAndNormalizeVault(parsedParts) : null;
      }

      if (raw.chunkedDocId) {
        const docRes = await fetch(
          `${RECEIVING_CLOUD_API_URL}?action=getApplicantDoc&docId=${encodeURIComponent(raw.chunkedDocId)}&_t=${Date.now()}`
        );
        if (!docRes || !docRes.ok) return null;
        const docJson = await docRes.json().catch(() => null);
        const rawB64 = docJson && (docJson.data || docJson.base64Data);
        if (!rawB64) return null;
        const decoded = decodeBase64Utf8(rawB64);
        const parsed = JSON.parse(decoded);
        return (parsed && typeof parsed === 'object' && parsed.batches) ? migrateAndNormalizeVault(parsed) : null;
      }
      return raw.batches ? migrateAndNormalizeVault(raw) : null;
    } catch (err) {
      console.warn('[PMG SSJ Receiving] Cloud vault read notice:', err?.message || err);
      return null;
    }
  }

  async function writeReceivingCloudVault(vaultObj) {
    if (!RECEIVING_CLOUD_API_URL || typeof fetch !== 'function' || !vaultObj) return false;
    try {
      const sess = getReceivingSession();
      const updatedBy = sess?.displayName || 'Kota Sentosa Receiving';
      const jsonStr = JSON.stringify(vaultObj);

      if (jsonStr.length > 38000) {
        const b64 = encodeUtf8Base64(jsonStr);
        // v104: store as small rows in PharmacistSchedule (no dependency on Applicant_Documents)
        const rev = `${Date.now()}`;
        const PART = 36000;
        const partCount = Math.max(1, Math.ceil(b64.length / PART));
        let allOk = true;
        for (let start = 0; start < partCount && allOk; start += 4) {
          const batch = [];
          for (let i = start; i < Math.min(partCount, start + 4); i++) {
            batch.push((async () => {
              const r = await fetch(RECEIVING_CLOUD_API_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify({
                  branch: `${RECEIVING_CLOUD_VAULT_KEY}__P${i}`,
                  schedule: { rev, i, d: b64.slice(i * PART, (i + 1) * PART) },
                  updatedBy
                }),
                redirect: 'follow'
              });
              const j = r && r.ok ? await r.json().catch(() => null) : null;
              return Boolean(j && j.success === true);
            })());
          }
          const results = await Promise.all(batch);
          if (results.some(ok => !ok)) allOk = false;
        }
        if (allOk) {
          const ptr = {
            partCount,
            rev,
            version: vaultObj.version || 1,
            activeBatchId: vaultObj.activeBatchId || '',
            updatedAt: vaultObj.updatedAt || new Date().toISOString()
          };
          const pRes = await fetch(RECEIVING_CLOUD_API_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({ branch: RECEIVING_CLOUD_VAULT_KEY, schedule: ptr, updatedBy }),
            redirect: 'follow'
          });
          const pJson = pRes && pRes.ok ? await pRes.json().catch(() => null) : null;
          return Boolean(pJson && pJson.success === true);
        }
        return false;
      }

      if (jsonStr.length > 38000000) {
        const b64 = encodeUtf8Base64(jsonStr);
        const upRes = await fetch(RECEIVING_CLOUD_API_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({
            action: 'uploadApplicantDoc',
            appId: RECEIVING_CLOUD_VAULT_KEY,
            doc: {
              field: 'ssjReceivingVault',
              name: 'ssj_receiving_vault_ks01.json',
              type: 'application/json',
              size: jsonStr.length,
              data: `data:application/json;base64,${b64}`
            }
          }),
          redirect: 'follow'
        });
        const upJson = upRes && upRes.ok ? await upRes.json().catch(() => null) : null;
        if (!upJson || !upJson.success || !upJson.docId) return false;

        const pointer = {
          chunkedDocId: upJson.docId,
          version: vaultObj.version || 1,
          activeBatchId: vaultObj.activeBatchId || '',
          updatedAt: vaultObj.updatedAt || new Date().toISOString()
        };
        const ptrRes = await fetch(RECEIVING_CLOUD_API_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({
            branch: RECEIVING_CLOUD_VAULT_KEY,
            schedule: pointer,
            updatedBy
          }),
          redirect: 'follow'
        });
        if (!ptrRes || !ptrRes.ok) return false;
        const ptrJson = await ptrRes.json().catch(() => null);
        return Boolean(ptrJson && ptrJson.success === true);
      }

      const res = await fetch(RECEIVING_CLOUD_API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          branch: RECEIVING_CLOUD_VAULT_KEY,
          schedule: vaultObj,
          updatedBy
        }),
        redirect: 'follow'
      });
      if (!res || !res.ok) return false;
      const resJson = await res.json().catch(() => null);
      return Boolean(resJson && resJson.success === true);
    } catch (err) {
      console.warn('[PMG SSJ Receiving] Cloud vault write failed:', err?.message || err);
      return false;
    }
  }

  async function syncWithCloud(options = {}) {
    const pushChanges = Boolean(options.push);
    if (_syncInFlight) {
      if (pushChanges) _pushQueued = true;
      return _syncInFlight;
    }

    _lastSyncStatus.state = 'syncing';
    notifyListeners();

    _syncInFlight = (async () => {
      try {
        const remote = await readReceivingCloudVault();
        const latestLocal = loadLocalVault();
        let merged = latestLocal;
        const healedLines = [];
        const healedHeaders = [];
        if (remote) {
          merged = mergeReceivingVaults(latestLocal, remote);
          // Auto-heal any remote batch header lifecycle mismatch (e.g. CLOSED locally while cloud Active_Shipments stayed OPEN)
          if (merged.batches && remote.batches) {
            const toMs = (v) => {
              if (!v) return 0;
              const t = new Date(v).getTime();
              return Number.isFinite(t) ? t : 0;
            };
            const sameLifecycleTs = (a, b) => {
              const ta = toMs(a);
              const tb = toMs(b);
              if (ta === 0 && tb === 0) return true;
              if (ta === 0 || tb === 0) return false;
              return Math.abs(ta - tb) <= 1000;
            };
            Object.keys(merged.batches).forEach(bId => {
              const mB = merged.batches[bId];
              const rB = remote.batches[bId];
              if (!mB || !rB) return;
              if (
                mB.status !== rB.status ||
                !sameLifecycleTs(mB.closedAt, rB.closedAt) ||
                !sameLifecycleTs(mB.reopenedAt, rB.reopenedAt) ||
                !sameLifecycleTs(mB.hqReportExportedAt, rB.hqReportExportedAt)
              ) {
                healedHeaders.push(mB);
              }
            });
          }
          // Auto-heal any remote line corrupted back to PARTIAL by an un-refreshed v112 client
          const openBId = merged.activeBatchId;
          const mOpen = openBId && merged.batches ? merged.batches[openBId] : null;
          const rOpen = openBId && remote.batches ? remote.batches[openBId] : null;
          if (mOpen && rOpen && Array.isArray(mOpen.items) && Array.isArray(rOpen.items)) {
            const rMap = new Map(rOpen.items.filter(x => x && x.lineId).map(x => [x.lineId, x]));
            const healNowIso = new Date().toISOString();
            mOpen.items.forEach(mLine => {
              if (!mLine || !mLine.lineId) return;
              const rLine = rMap.get(mLine.lineId);
              if (rLine && rLine.status === 'PARTIAL' && mLine.status !== 'PARTIAL' && isTerminalCountMode(mLine.countMode)) {
                if (String(mLine.countMode || '').toUpperCase() === 'DIRECT_TALLY') {
                  completeBoxCountsForDirectTally(mLine, mLine.lastCheckedBy || 'Staff', mLine.lastCheckedByEmpId || '', healNowIso);
                }
                mLine.directDecisionAt = healNowIso;
                mLine.updatedAt = healNowIso;
                recomputeLineFromBoxCountsAndAction(mLine);
                healedLines.push({ line: mLine, batchId: openBId });
              }
            });
          }
          saveLocalVault(merged);
        }

        if (remote) {
          if (Array.isArray(remote.archivedBatchIds)) recordArchivedBatchIds(remote.archivedBatchIds);
          purgeArchivedFromLocalVault(merged, remote.archivedBatchIds, remote.deletedBatches);
          saveLocalVault(merged);
        }
        if (healedHeaders.length > 0) {
          for (const hb of healedHeaders) {
            try { await postShipmentHeaderV3(hb); } catch (_) {}
          }
        }
        if (healedLines.length > 0) {
          for (const h of healedLines) {
            try { await postSingleSsjLineV3(h.line, h.batchId); } catch (_) {}
          }
        }
        const pendingOps = loadPendingOpsQueue();
        // v105 ANTI-CLOBBER: NEVER overwrite cloud when remote read failed (!remote)!
        const shouldWrite = pushChanges || pendingOps.length > 0;
        if (shouldWrite) {
          // Route line-only pending ops via fast atomic 1-row upsertSsjLine instead of 510-row ingestSsjShipment
          let v3Pushed = false;
          const allLineOnlyOps = pendingOps.length > 0 && pendingOps.every(op => op && LINE_ONLY_OP_TYPES.has(op.type) && op.lineId);
          const allHeaderOnlyOps = pendingOps.length > 0 && pendingOps.every(op => op && HEADER_ONLY_OP_TYPES.has(op.type) && op.batchId);
          if (allLineOnlyOps) {
            const seenIds = new Set();
            const targets = [];
            pendingOps.forEach(op => {
              if (!op || !op.lineId || seenIds.has(op.lineId)) return;
              seenIds.add(op.lineId);
              const { batch: tBatch, line: tLine } = findLineInVault(merged, op.batchId, op.lineId);
              if (tBatch && tLine) targets.push({ line: tLine, batchId: tBatch.batchId });
            });
            if (targets.length > 0) {
              let allOk = true;
              for (const t of targets) {
                const oneOk = await postSingleSsjLineV3(t.line, t.batchId);
                if (!oneOk) { allOk = false; break; }
              }
              v3Pushed = allOk;
            }
          }
          // Route header-only lifecycle ops (close_batch / reopen_batch / hq_report_exported) via lightweight header update
          if (!v3Pushed && allHeaderOnlyOps) {
            const seenBatchIds = new Set();
            const headerTargets = [];
            pendingOps.forEach(op => {
              if (!op || !op.batchId || seenBatchIds.has(op.batchId)) return;
              seenBatchIds.add(op.batchId);
              const b = merged.batches && merged.batches[op.batchId];
              if (b) headerTargets.push(b);
            });
            if (headerTargets.length > 0) {
              let allOk = true;
              for (const hb of headerTargets) {
                const hRes = await postShipmentHeaderV3(hb);
                if (hRes && hRes.outdated) {
                  _lastSyncStatus = { state: 'outdated', pendingOps: pendingOps.length, lastSyncedAt: _lastSyncStatus.lastSyncedAt, error: 'Please refresh app to v105!' };
                  return merged;
                }
                if (!hRes || !hRes.ok) { allOk = false; break; }
              }
              v3Pushed = allOk;
            }
          }
          // Structural batch ops or fallback push active shipment to Sharded DB v3
          if (!v3Pushed && !allLineOnlyOps && !allHeaderOnlyOps) {
            try {
              const openB = merged.activeBatchId && merged.batches ? merged.batches[merged.activeBatchId] : null;
              if (openB && Array.isArray(openB.items) && openB.items.length > 0) {
                const r = await fetch(RECEIVING_CLOUD_API_URL, {
                  method: 'POST',
                  headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                  body: JSON.stringify({
                    action: 'ingestSsjShipment',
                    clientVersion: RECEIVING_CLIENT_VERSION,
                    batch: openB,
                    updatedBy: getReceivingSession()?.displayName || 'Kota Sentosa Receiving'
                  }),
                  redirect: 'follow'
                });
                const j = r && r.ok ? await r.json().catch(() => null) : null;
                if (j && j.error === 'CLIENT_OUTDATED') {
                  _lastSyncStatus = { state: 'outdated', pendingOps: pendingOps.length, lastSyncedAt: _lastSyncStatus.lastSyncedAt, error: 'Please refresh app to v105!' };
                  return merged;
                }
                v3Pushed = Boolean(j && j.success === true && j.shardedV3 === true);
              }
              // Also sync header-only updates for any other/closed batch referenced in pendingOps (e.g. auto-closed on new PDF upload)
              const otherBatchIds = new Set();
              pendingOps.forEach(op => {
                if (op && op.batchId && (!openB || op.batchId !== openB.batchId)) {
                  otherBatchIds.add(op.batchId);
                }
              });
              for (const otherId of otherBatchIds) {
                const otherB = merged.batches && merged.batches[otherId];
                if (otherB) {
                  const hRes = await postShipmentHeaderV3(otherB);
                  if (hRes && hRes.outdated) {
                    _lastSyncStatus = { state: 'outdated', pendingOps: pendingOps.length, lastSyncedAt: _lastSyncStatus.lastSyncedAt, error: 'Please refresh app to v105!' };
                    return merged;
                  }
                  if (hRes && hRes.ok && !openB) v3Pushed = true;
                }
              }
            } catch (_) {}
          }
          const ok = v3Pushed || await writeReceivingCloudVault(merged);
          if (ok) {
            savePendingOpsQueue([]);
            _lastSyncStatus = {
              state: 'synced',
              pendingOps: 0,
              lastSyncedAt: new Date().toISOString(),
              error: ''
            };
          } else {
            _lastSyncStatus = {
              state: 'offline_queued',
              pendingOps: Math.max(1, loadPendingOpsQueue().length),
              lastSyncedAt: _lastSyncStatus.lastSyncedAt,
              error: 'Cloud unreachable — saved on phone & queued for auto-retry'
            };
          }
        } else {
          _lastSyncStatus = {
            state: remote ? 'synced' : 'local',
            pendingOps: pendingOps.length,
            lastSyncedAt: new Date().toISOString(),
            error: ''
          };
        }

        // If running inside PMG Management Hub where js/expiry.js is loaded, auto-reconcile Stock Expiry!
        if (typeof window !== 'undefined' && typeof window.reconcileReceivingWithLocalExpiry === 'function') {
          try {
            await window.reconcileReceivingWithLocalExpiry(merged);
          } catch (recErr) {
            console.warn('[PMG SSJ Receiving] Local expiry reconciliation notice:', recErr);
          }
        }

        return merged;
      } finally {
        _syncInFlight = null;
        notifyListeners();
        if (_pushQueued) {
          _pushQueued = false;
          syncWithCloud({ push: true }).catch(() => {});
        }
      }
    })();

    return _syncInFlight;
  }

  // ─── DIRECT PHONE → GOOGLE SHEETS STOCK EXPIRY SYNC (IDEMPOTENT DELTA & EXPIRY EDIT) ───
  // Calculates exact target quantity that SHOULD be in Stock Expiry for this invoice line:
  // • Before physical check ('PENDING' or 'PARTIAL'): holds invoicedQty (since items were added upon PDF upload per SOP).
  // • Once marked 'TALLIED': physicalQty (= invoicedQty).
  // • Once marked 'NOT_TALLY': physicalQty (e.g. billed 3, received 2 -> target = 2, delta = -1; received 0 -> target = 0, delta = -3).
  function getTargetExpiryQuantityForLine(line) {
    if (!line) return 0;
    const expDisp = normalizeExpiryDisplay(line.expiryDate);
    if (!expDisp) return 0;
    if (line.status === 'NOT_TALLY' || line.status === 'TALLIED') {
      const pQty = Number(line.physicalQty);
      return Number.isFinite(pQty) ? Math.max(0, pQty) : Math.max(0, Number(line.invoicedQty) || 0);
    }
    return Math.max(0, Number(line.invoicedQty) || 0);
  }

  async function syncLineExpiryAdjustmentToCloudAndHub(line, checkerName) {
    if (!line) return { adjusted: false };

    const targetExp = normalizeExpiryDisplay(line.expiryDate);
    const targetBatch = normalizeBatch(line.batchNumber) || 'N/A';
    const targetQty = getTargetExpiryQuantityForLine(line);

    const prevExp = normalizeExpiryDisplay(line.appliedExpiryDate);
    const prevBatch = normalizeBatch(line.appliedExpiryBatch) || 'N/A';
    const prevQty = Number.isFinite(Number(line.appliedExpiryQty)) ? Number(line.appliedExpiryQty) : 0;

    const sameBatchAndExp = (canonicalExpiryIso(targetExp) === canonicalExpiryIso(prevExp)) && (targetBatch === prevBatch);
    if (sameBatchAndExp && targetQty === prevQty) {
      return { adjusted: false, delta: 0 };
    }

    // 1. If running inside PMG Hub where js/expiry.js is active, apply directly via Hub's local + Sheets helper!
    if (typeof window !== 'undefined' && typeof window.applyReceivingAdjustmentToLocalAndSheets === 'function') {
      const res = await window.applyReceivingAdjustmentToLocalAndSheets({
        branch: 'Kota Sentosa',
        itemCode: line.itemCode,
        itemDescription: line.itemDescription,
        invoiceNo: line.invoiceNo,
        sourceFile: line.sourceFile || `SSJ ${line.invoiceNo}`,
        prevBatch: prevExp ? prevBatch : '',
        prevExpiryDate: prevExp,
        prevQty: prevExp ? prevQty : 0,
        newBatch: targetExp ? targetBatch : '',
        newExpiryDate: targetExp,
        newQty: targetExp ? targetQty : 0,
        rowIdHint: line.appliedExpiryRowId || '',
        updatedBy: checkerName || 'Receiving Checker'
      });
      if (res && res.applied) {
        line.appliedExpiryQty = targetExp ? targetQty : 0;
        line.appliedExpiryBatch = targetExp ? targetBatch : '';
        line.appliedExpiryDate = targetExp || '';
        if (res.rowId) line.appliedExpiryRowId = String(res.rowId);
        line.appliedExpiryRevision = Number(line.appliedExpiryRevision || 0) + 1;
        return { adjusted: true, via: 'hub', ...res };
      }
    }

    // 2. Running on Teammate's Personal Phone (/receiving/): update live Stock Expiry Google Sheet directly!
    if (!RECEIVING_EXPIRY_SHEET_API_URL || typeof fetch !== 'function') {
      return { adjusted: false, deferredToHub: true };
    }

    try {
      const getRes = await fetch(`${RECEIVING_EXPIRY_SHEET_API_URL}?action=getExpiry&branch=all&_t=${Date.now()}`);
      const getData = getRes && getRes.ok ? await getRes.json().catch(() => null) : null;
      const sheetItems = (getData && getData.success && Array.isArray(getData.items)) ? getData.items : null;
      if (!sheetItems) {
        return { adjusted: false, deferredToHub: true };
      }

      const matchSheetRow = (code, desc, bth, expDisp) => {
        const cNorm = normalizeCode(code);
        const bNorm = normalizeBatch(bth);
        const eIso = canonicalExpiryIso(expDisp);
        if (!eIso) return null;
        return sheetItems.find(it => {
          if (!it) return false;
          const br = String(it.branch || 'Kota Sentosa').toUpperCase();
          if (!br.includes('SENTOSA') && !br.includes('KS01')) return false;
          const itExpIso = canonicalExpiryIso(it.expiryDate);
          if (itExpIso !== eIso) return false;
          const itBatch = normalizeBatch(it.batchNumber);
          if (bNorm && itBatch && bNorm !== itBatch) return false;
          const itCode = normalizeCode(it.itemCode);
          if (cNorm && itCode) return cNorm === itCode;
          return String(it.itemDescription || '').trim().toUpperCase() === String(desc || '').trim().toUpperCase();
        }) || null;
      };

      const nowIso = new Date().toISOString();

      if (sameBatchAndExp && targetExp) {
        const delta = targetQty - prevQty;
        const row = matchSheetRow(line.itemCode, line.itemDescription, targetBatch, targetExp);
        if (row && /^\d+$/.test(String(row.rowId || '').trim())) {
          const newSheetQty = Math.max(0, (Number(row.quantity) || 0) + delta);
          const isCleared = newSheetQty <= 0;
          await fetch(RECEIVING_EXPIRY_SHEET_API_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({
              action: isCleared ? 'mark_cleared' : 'update_qty',
              subAction: isCleared ? 'mark_cleared' : 'update_qty',
              rowId: parseInt(String(row.rowId).trim(), 10),
              branch: 'Kota Sentosa',
              itemCode: line.itemCode || '',
              itemDescription: line.itemDescription || '',
              batchNumber: targetBatch,
              quantity: newSheetQty,
              status: isCleared ? 'DONE' : 'Active',
              expiryDate: targetExp,
              lastUpdated: nowIso,
              updatedBy: checkerName || 'Phone Receiving',
              skipDistribution: true
            }),
            redirect: 'follow'
          });
          line.appliedExpiryQty = targetQty;
          line.appliedExpiryBatch = targetBatch;
          line.appliedExpiryDate = targetExp;
          line.appliedExpiryRowId = String(row.rowId);
          line.appliedExpiryRevision = Number(line.appliedExpiryRevision || 0) + 1;
          return { adjusted: true, via: 'phone_sheet', delta, newSheetQty };
        }
      } else {
        // Batch or Expiry Date was changed/added on phone!
        // Step A: Subtract prevQty from old batch row if prevExp existed
        if (prevExp && prevQty > 0) {
          const oldRow = matchSheetRow(line.itemCode, line.itemDescription, prevBatch, prevExp);
          if (oldRow && /^\d+$/.test(String(oldRow.rowId || '').trim())) {
            const reducedQty = Math.max(0, (Number(oldRow.quantity) || 0) - prevQty);
            const oldCleared = reducedQty <= 0;
            await fetch(RECEIVING_EXPIRY_SHEET_API_URL, {
              method: 'POST',
              headers: { 'Content-Type': 'text/plain;charset=utf-8' },
              body: JSON.stringify({
                action: oldCleared ? 'mark_cleared' : 'update_qty',
                subAction: oldCleared ? 'mark_cleared' : 'update_qty',
                rowId: parseInt(String(oldRow.rowId).trim(), 10),
                branch: 'Kota Sentosa',
                itemCode: line.itemCode || '',
                itemDescription: line.itemDescription || '',
                batchNumber: prevBatch,
                quantity: reducedQty,
                status: oldCleared ? 'DONE' : 'Active',
                expiryDate: prevExp,
                lastUpdated: nowIso,
                updatedBy: checkerName || 'Phone Receiving',
                skipDistribution: true
              }),
              redirect: 'follow'
            });
          }
        }
        // Step B: Add targetQty to new batch/expiry row (update existing or batch_insert new!)
        if (targetExp && targetQty > 0) {
          const existingNewRow = matchSheetRow(line.itemCode, line.itemDescription, targetBatch, targetExp);
          if (existingNewRow && /^\d+$/.test(String(existingNewRow.rowId || '').trim())) {
            const combinedQty = Math.max(0, (Number(existingNewRow.quantity) || 0) + targetQty);
            await fetch(RECEIVING_EXPIRY_SHEET_API_URL, {
              method: 'POST',
              headers: { 'Content-Type': 'text/plain;charset=utf-8' },
              body: JSON.stringify({
                action: 'update_qty',
                subAction: 'update_qty',
                rowId: parseInt(String(existingNewRow.rowId).trim(), 10),
                branch: 'Kota Sentosa',
                itemCode: line.itemCode || '',
                itemDescription: line.itemDescription || '',
                batchNumber: targetBatch,
                quantity: combinedQty,
                status: 'Active',
                expiryDate: targetExp,
                lastUpdated: nowIso,
                updatedBy: checkerName || 'Phone Receiving',
                skipDistribution: true
              }),
              redirect: 'follow'
            });
            line.appliedExpiryRowId = String(existingNewRow.rowId);
          } else {
            await fetch(RECEIVING_EXPIRY_SHEET_API_URL, {
              method: 'POST',
              headers: { 'Content-Type': 'text/plain;charset=utf-8' },
              body: JSON.stringify({
                action: 'batch_insert',
                subAction: 'batch_insert',
                items: [{
                  rowId: `ssj_phone_${Date.now()}`,
                  branch: 'Kota Sentosa',
                  batchNumber: targetBatch,
                  itemCode: line.itemCode || 'N/A',
                  itemDescription: line.itemDescription || 'Item',
                  expiryDate: targetExp,
                  quantity: targetQty,
                  sourceFile: line.sourceFile || `SSJ ${line.invoiceNo}`,
                  status: 'Active',
                  lastUpdated: nowIso,
                  updatedBy: checkerName || 'Phone Receiving'
                }]
              }),
              redirect: 'follow'
            });
          }
        }
        line.appliedExpiryQty = targetExp ? targetQty : 0;
        line.appliedExpiryBatch = targetExp ? targetBatch : '';
        line.appliedExpiryDate = targetExp || '';
        line.appliedExpiryRevision = Number(line.appliedExpiryRevision || 0) + 1;
        return { adjusted: true, via: 'phone_sheet_rebatch' };
      }
    } catch (err) {
      console.warn('[PMG SSJ Receiving] Phone sheet expiry sync deferred to Hub:', err?.message || err);
    }

    return { adjusted: false, deferredToHub: true };
  }

  // ─── INGESTION FROM SINGLE-PASS INVOICE UPLOAD (js/expiry.js BRIDGE) ──────────
  function nextMonotonicIso(vault, candidateDate) {
    const baseMs = (candidateDate && typeof candidateDate.getTime === 'function' && !isNaN(candidateDate.getTime()))
      ? candidateDate.getTime()
      : Date.now();
    let maxExisting = 0;
    Object.values(vault?.batches || {}).forEach(b => {
      const t = new Date(b?.createdAt || 0).getTime() || 0;
      if (t > maxExisting) maxExisting = t;
    });
    const finalMs = baseMs <= maxExisting ? maxExisting + 1 : baseMs;
    return new Date(finalMs).toISOString();
  }

  async function ingestFromExpiryUpload(invoicePayloads, options = {}) {
    if (!Array.isArray(invoicePayloads) || invoicePayloads.length === 0) {
      return { ingestedInvoices: 0, ingestedLines: 0, alreadyReceived: [] };
    }

    const vault = loadLocalVault();
    const uploader = options.uploadedBy || resolveCurrentActorName('Pharmacist');

    // 1. Duplicate invoice guard across all CLOSED shipments (prevents old checked invoices from reappearing as new)
    const closedInvoiceMap = new Map();
    sortBatchesNewestFirst(vault.batches).forEach(b => {
      if (!b || b.status !== 'CLOSED') return;
      Object.keys(b.invoices || {}).forEach(invKey => {
        const cleanKey = String(invKey || '').trim().toUpperCase();
        if (cleanKey && !closedInvoiceMap.has(cleanKey)) {
          closedInvoiceMap.set(cleanKey, {
            invoiceNo: cleanKey,
            batchId: b.batchId,
            shipmentTitle: b.title || b.batchId,
            closedAt: b.closedAt || b.updatedAt || ''
          });
        }
      });
    });

    const alreadyReceived = [];
    const eligiblePayloads = [];
    invoicePayloads.forEach((inv, invIdx) => {
      if (!inv || !Array.isArray(inv.items) || inv.items.length === 0) return;
      const cleanInvNo = String(inv.invoiceNo || inv.docNumber || `INV-${invIdx + 1}`).trim().toUpperCase();
      if (!options.allowClosedDuplicateInvoices && closedInvoiceMap.has(cleanInvNo)) {
        alreadyReceived.push(closedInvoiceMap.get(cleanInvNo));
        return;
      }
      eligiblePayloads.push(inv);
    });

    if (eligiblePayloads.length === 0) {
      return {
        batchId: '',
        ingestedInvoices: 0,
        ingestedLines: 0,
        alreadyReceived,
        skippedAllAsDuplicates: alreadyReceived.length > 0,
        needsDecision: false
      };
    }

    // 2. Resolve target OPEN shipment (never silently mix new week's invoices into an unfinished old shipment)
    const nowIso = nextMonotonicIso(vault, options.nowDate);
    let batchId = '';
    let autoClosedBatchId = '';

    if (options.batchId) {
      const explicitTarget = vault.batches[options.batchId];
      if (explicitTarget && explicitTarget.status === 'CLOSED' && !options.allowWriteToClosed) {
        return {
          batchId: options.batchId,
          ingestedInvoices: 0,
          ingestedLines: 0,
          alreadyReceived,
          closed: true,
          message: 'Target shipment is already closed.'
        };
      }
      batchId = options.batchId;
    } else {
      let open = getOpenBatch(vault);
      if (open && Array.isArray(open.items) && open.items.length > 0) {
        const allAlreadyInCurrentOpen = eligiblePayloads.every((inv, idx) => {
          const cNo = String(inv.invoiceNo || inv.docNumber || `INV-${idx + 1}`).trim().toUpperCase();
          return Boolean(open.invoices && open.invoices[cNo]);
        });

        if (isBatchFullyResolved(open) && !options.mergeIntoOpen) {
          closeBatchInVault(vault, open.batchId, {
            reason: 'AUTO_NEW_UPLOAD',
            by: uploader,
            closedAt: nowIso
          });
          autoClosedBatchId = open.batchId;
          open = null;
        } else if (!allAlreadyInCurrentOpen) {
          if (options.forceNew === true) {
            closeBatchInVault(vault, open.batchId, {
              reason: 'AUTO_NEW_UPLOAD',
              by: uploader,
              closedAt: nowIso
            });
            autoClosedBatchId = open.batchId;
            open = null;
          } else if (options.mergeIntoOpen === true) {
            // Explicitly add into current open shipment (same delivery / split PDF upload)
          } else {
            return {
              needsDecision: true,
              ingestedInvoices: 0,
              ingestedLines: 0,
              alreadyReceived,
              openBatch: getBatchStats(open.batchId)
            };
          }
        }
      }

      batchId = open
        ? open.batchId
        : generateNewShipmentBatchId(options.nowDate || new Date(nowIso), vault.batches);
    }

    const batchCreatedIso = autoClosedBatchId ? nextMonotonicIso(vault, new Date(new Date(nowIso).getTime() + 1)) : nowIso;

    if (!vault.batches[batchId]) {
      vault.batches[batchId] = {
        batchId,
        title: options.batchTitle || `SSJ Shipment · ${formatWeekBatchTitle(batchId)}`,
        branch: options.branch || 'Kota Sentosa',
        status: 'OPEN',
        closedAt: '',
        closedBy: '',
        closeReason: '',
        reopenedAt: '',
        reopenedBy: '',
        hqReportExportedAt: '',
        hqReportExportedBy: '',
        createdAt: batchCreatedIso,
        updatedAt: batchCreatedIso,
        createdBy: uploader,
        invoices: {},
        deletedInvoices: {},
        items: []
      };
    }

    const batch = vault.batches[batchId];
    if (!batch.deletedInvoices || typeof batch.deletedInvoices !== 'object') batch.deletedInvoices = {};
    const existingById = new Map((batch.items || []).map(it => [it.lineId, it]));
    let addedLines = 0;
    let addedInvoices = 0;

    eligiblePayloads.forEach((inv, invIdx) => {
      if (!inv || !Array.isArray(inv.items) || inv.items.length === 0) return;
      const cleanInvNo = String(inv.invoiceNo || inv.docNumber || `INV-${invIdx + 1}`).trim().toUpperCase();
      const vendorName = String(inv.vendor || 'SSJ Pharma Sdn Bhd').trim();

      // Ensure freshly re-uploaded invoice timestamp is strictly newer than any prior deletion watermark
      const prevDelTs = new Date(batch.deletedInvoices?.[cleanInvNo] || 0).getTime() || 0;
      const baseIngestTs = new Date(batchCreatedIso).getTime() || Date.now();
      const invUploadIso = new Date(Math.max(baseIngestTs, Date.now(), prevDelTs + 5)).toISOString();

      if (!batch.invoices[cleanInvNo]) addedInvoices++;
      batch.invoices[cleanInvNo] = {
        invoiceNo: cleanInvNo,
        vendor: vendorName,
        invoiceDate: inv.invoiceDate || '',
        amount: inv.amount || '',
        sourceFile: inv.sourceFile || '',
        uploadedAt: invUploadIso,
        uploadedBy: uploader,
        lineCount: inv.items.length
      };

      inv.items.forEach((rawIt, idx) => {
        const qty = Number(rawIt.invoicedQty !== undefined ? rawIt.invoicedQty : rawIt.quantity);
        if (!Number.isFinite(qty) || qty <= 0) return; // Skip 0-qty KIV rows

        const code = normalizeCode(rawIt.itemCode);
        const lineNo = rawIt.lineNo || rawIt.invoiceLineNo || (idx + 1);
        const expDisp = normalizeExpiryDisplay(rawIt.expiryDate);
        const bth = normalizeBatch(rawIt.batchNumber);
        const splitSuffix = rawIt.splitBatch ? `_${bth || idx}` : '';
        const lineId = `SSJ_${cleanInvNo}_L${lineNo}_${code || idx}${splitSuffix}`.replace(/[^A-Z0-9_-]/gi, '_');

        const hasExp = Boolean(expDisp);
        const appliedQty = hasExp
          ? (rawIt.appliedExpiryQty !== undefined ? Number(rawIt.appliedExpiryQty) : qty)
          : 0;

        if (existingById.has(lineId)) {
          // Re-uploading same invoice updates metadata without wiping any teammate physical counts already done!
          const cur = existingById.get(lineId);
          cur.uom = normalizeUom(rawIt.uom || cur.uom);
          cur.itemDescription = rawIt.itemDescription || cur.itemDescription;
          cur.invoicedQty = qty;
          if (!cur.expiryUpdatedBy && expDisp) {
            cur.batchNumber = bth;
            cur.expiryDate = expDisp;
            cur.hasExpiry = true;
          }
          if (cur.appliedExpiryQty === undefined) {
            cur.appliedExpiryQty = appliedQty;
            cur.appliedExpiryBatch = hasExp ? (bth || 'N/A') : '';
            cur.appliedExpiryDate = expDisp;
          }
          if (rawIt.expiryRowId) cur.appliedExpiryRowId = String(rawIt.expiryRowId);
        } else {
          const newLine = {
            lineId,
            invoiceNo: cleanInvNo,
            vendor: vendorName,
            invoiceDate: inv.invoiceDate || '',
            sourceFile: inv.sourceFile || '',
            lineNo,
            itemCode: code || 'N/A',
            uom: normalizeUom(rawIt.uom),
            itemDescription: String(rawIt.itemDescription || 'Item').trim(),
            invoicedQty: qty,
            invoiceBatchNumber: bth,
            invoiceExpiryDate: expDisp,
            batchNumber: bth,
            expiryDate: expDisp,
            hasExpiry: hasExp,
            appliedExpiryQty: appliedQty,
            appliedExpiryBatch: hasExp ? (bth || 'N/A') : '',
            appliedExpiryDate: expDisp,
            appliedExpiryRowId: rawIt.expiryRowId ? String(rawIt.expiryRowId) : '',
            appliedExpiryRevision: hasExp ? 1 : 0,
            status: 'PENDING', // 'PENDING' | 'PARTIAL' | 'TALLIED' | 'NOT_TALLY'
            countMode: 'NONE',
            physicalQty: null,
            boxCounts: [],
            checkedBySummary: '',
            lastCheckedBy: '',
            lastCheckedByEmpId: '',
            lastCheckedAt: '',
            complainReason: '',
            customRemark: '',
            hqResolvedAt: '',
            hqResolvedBy: '',
            hqResolutionNote: '',
            hqResolvedUpdatedAt: '',
            createdAt: invUploadIso,
            updatedAt: invUploadIso
          };
          batch.items.push(newLine);
          existingById.set(lineId, newLine);
          addedLines++;
        }
      });
    });

    const finalTs = new Date(Math.max(new Date(batchCreatedIso).getTime() || 0, Date.now())).toISOString();
    batch.updatedAt = finalTs;
    vault.activeBatchId = computeOpenBatchIdFromMap(vault.batches);
    vault.updatedAt = finalTs;
    _hubViewingBatchId = batchId;
    saveLocalVault(vault);
    enqueuePendingOp({ type: 'ingest', batchId, count: addedLines });

    if (!options.skipCloudSync) {
      await syncWithCloud({ push: true });
    }

    return {
      batchId,
      ingestedInvoices: addedInvoices || eligiblePayloads.length,
      ingestedLines: addedLines,
      alreadyReceived,
      autoClosedBatchId,
      needsDecision: false
    };
  }

  /**
   * Removes an entire invoice (all its SKUs + invoice metadata) from a shipment in SSJ Stock Receiving.
   * Uses a CRDT deletion watermark (batch.deletedInvoices[invNo] + vault.deletedBatches[batchId] if empty)
   * so teammates' phones purge the removed invoice on next sync and can NEVER resurrect it — while still
   * allowing the manager to cleanly re-upload the corrected invoice PDF immediately afterward.
   */
  async function removeInvoiceFromShipment(batchId, invoiceNo, options = {}) {
    const vault = loadLocalVault();
    const batch = batchId ? vault.batches?.[batchId] : null;
    const cleanInvNo = String(invoiceNo || '').trim().toUpperCase();
    if (!batch || !cleanInvNo) {
      return { success: false, removedLines: 0, batchDeleted: false, reason: 'NOT_FOUND' };
    }

    const beforeCount = (batch.items || []).length;
    const remainingItems = (batch.items || []).filter(
      it => String(it?.invoiceNo || '').trim().toUpperCase() !== cleanInvNo
    );
    const removedLines = beforeCount - remainingItems.length;

    const prevInvUpTs = new Date(batch.invoices?.[cleanInvNo]?.uploadedAt || 0).getTime() || 0;
    const prevBatchTs = new Date(batch.updatedAt || batch.createdAt || 0).getTime() || 0;
    const maxItemTs = (batch.items || []).reduce((mx, it) => {
      if (String(it?.invoiceNo || '').trim().toUpperCase() !== cleanInvNo) return mx;
      return Math.max(mx, new Date(it.createdAt || it.updatedAt || 0).getTime() || 0);
    }, 0);
    const delIso = new Date(Math.max(Date.now(), prevInvUpTs + 5, prevBatchTs + 5, maxItemTs + 5)).toISOString();

    if (!batch.deletedInvoices || typeof batch.deletedInvoices !== 'object') batch.deletedInvoices = {};
    batch.deletedInvoices[cleanInvNo] = delIso;

    // Remove matching invoice header keys (case-insensitive safety)
    Object.keys(batch.invoices || {}).forEach(k => {
      if (String(k || '').trim().toUpperCase() === cleanInvNo) {
        delete batch.invoices[k];
      }
    });

    batch.items = remainingItems;
    batch.updatedAt = delIso;

    let batchDeleted = false;
    if (batch.items.length === 0) {
      if (!vault.deletedBatches || typeof vault.deletedBatches !== 'object') vault.deletedBatches = {};
      vault.deletedBatches[batchId] = delIso;
      delete vault.batches[batchId];
      batchDeleted = true;
      if (_hubViewingBatchId === batchId) {
        _hubViewingBatchId = '';
      }
    }

    vault.activeBatchId = computeOpenBatchIdFromMap(vault.batches);
    vault.updatedAt = delIso;
    saveLocalVault(vault);
    enqueuePendingOp({ type: 'remove_invoice', batchId, invoiceNo: cleanInvNo, removedLines, batchDeleted });

    if (!options.skipCloudSync) {
      await syncWithCloud({ push: true });
    }

    notifyListeners();
    renderHubSummaryBanner();
    return {
      success: true,
      batchId,
      invoiceNo: cleanInvNo,
      removedLines,
      remainingLinesInBatch: batchDeleted ? 0 : batch.items.length,
      batchDeleted
    };
  }

  // ─── TEAMMATE FLOOR ACTIONS (TALLY / MULTI-BOX ADD / NOT TALLY / EXPIRY EDIT) ──
  function requireCheckerIdentity(overrideChecker) {
    if (overrideChecker && overrideChecker.displayName) return overrideChecker;
    const sess = getReceivingSession();
    if (sess && sess.displayName) return sess;
    return { username: 'staff', displayName: 'Kota Sentosa Staff', empId: '', role: 'Staff' };
  }

  function findLineInVault(vault, batchId, lineId) {
    if (batchId) {
      const explicitBatch = vault.batches?.[batchId];
      if (!explicitBatch || !Array.isArray(explicitBatch.items)) return { batch: null, line: null };
      const line = explicitBatch.items.find(it => it && it.lineId === lineId) || null;
      return { batch: explicitBatch, line };
    }

    const openId = getOpenBatchId(vault);
    if (openId && vault.batches?.[openId]) {
      const openBatch = vault.batches[openId];
      const foundInOpen = (openBatch.items || []).find(it => it && it.lineId === lineId) || null;
      if (foundInOpen) return { batch: openBatch, line: foundInOpen };
    }

    // Fallback search across closed batches so stale phone requests receive an explicit 'This shipment is closed' rejection
    const allBatches = sortBatchesNewestFirst(vault.batches);
    for (const b of allBatches) {
      const found = (b.items || []).find(it => it && it.lineId === lineId);
      if (found) return { batch: b, line: found };
    }
    return { batch: null, line: null };
  }

  function closedShipmentErrorResult() {
    return {
      success: false,
      closed: true,
      message: 'This shipment is closed. Teammate phones can only check the latest open incoming shipment.'
    };
  }

  async function markItemTallied(lineId, options = {}) {
    const vault = loadLocalVault();
    const checker = requireCheckerIdentity(options.checker);
    const { batch, line } = findLineInVault(vault, options.batchId, lineId);
    if (!batch || !line) return { success: false, message: 'SKU line not found.' };
    if (batch.status === 'CLOSED') return closedShipmentErrorResult();

    const nowIso = new Date().toISOString();
    line.countMode = 'DIRECT_TALLY';
    line.directDecisionAt = nowIso;
    line.status = 'TALLIED';
    line.physicalQty = Number(line.invoicedQty) || 0;
    line.complainReason = '';
    line.customRemark = '';
    line.lastCheckedBy = checker.displayName;
    line.lastCheckedByEmpId = checker.empId || '';
    line.lastCheckedAt = nowIso;
    line.updatedAt = nowIso;
    completeBoxCountsForDirectTally(line, checker.displayName, checker.empId || '', nowIso);
    recomputeLineFromBoxCountsAndAction(line);
    if (!line.checkedBySummary) line.checkedBySummary = checker.displayName;

    batch.updatedAt = nowIso;
    vault.updatedAt = nowIso;

    await syncLineExpiryAdjustmentToCloudAndHub(line, checker.displayName);
    saveLocalVault(vault);
    enqueuePendingOp({ type: 'tally', batchId: batch.batchId, lineId, by: checker.displayName });
    if (!options.skipCloudSync) {
      pushSingleLineAndClearOp(line, batch.batchId, 'tally').catch(() => {});
    }
    return { success: true, line };
  }

  async function addBoxQuantity(lineId, addedQtyInput, options = {}) {
    const addQty = Number(addedQtyInput);
    if (!Number.isFinite(addQty) || addQty <= 0) {
      return { success: false, message: 'Please enter a box quantity greater than 0.' };
    }

    const vault = loadLocalVault();
    const checker = requireCheckerIdentity(options.checker);
    const { batch, line } = findLineInVault(vault, options.batchId, lineId);
    if (!batch || !line) return { success: false, message: 'SKU line not found.' };
    if (batch.status === 'CLOSED') return closedShipmentErrorResult();

    const nowIso = new Date().toISOString();
    if (!Array.isArray(line.boxCounts)) line.boxCounts = [];
    const boxEntry = {
      id: `bx_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      qty: addQty,
      boxLabel: String(options.boxLabel || `Box #${line.boxCounts.filter(b => !b.deleted).length + 1}`).trim(),
      checkerName: checker.displayName,
      checkerEmpId: checker.empId || '',
      timestamp: nowIso
    };
    line.boxCounts.push(boxEntry);
    line.countMode = 'BOX_ACCUM';
    line.updatedAt = nowIso;
    recomputeLineFromBoxCountsAndAction(line);

    // If multi-box accumulation exceeds invoicedQty, flag as NOT_TALLY (EXTRA SUPPLIED) so teammate/manager sees over-shipment
    if (Number(line.physicalQty) > Number(line.invoicedQty)) {
      line.status = 'NOT_TALLY';
      line.countMode = 'DIRECT_DISCREPANCY';
      line.directDecisionAt = nowIso;
      line.complainReason = 'EXTRA SUPPLIED';
    }

    batch.updatedAt = nowIso;
    vault.updatedAt = nowIso;

    if (line.status === 'TALLIED' || line.status === 'NOT_TALLY') {
      await syncLineExpiryAdjustmentToCloudAndHub(line, checker.displayName);
    }

    saveLocalVault(vault);
    enqueuePendingOp({ type: 'add_box', batchId: batch.batchId, lineId, qty: addQty, by: checker.displayName });
    if (!options.skipCloudSync) {
      pushSingleLineAndClearOp(line, batch.batchId, 'add_box').catch(() => {});
    }
    return { success: true, line, boxEntry };
  }

  async function removeBoxEntry(lineId, boxEntryId, options = {}) {
    const vault = loadLocalVault();
    const checker = requireCheckerIdentity(options.checker);
    const { batch, line } = findLineInVault(vault, options.batchId, lineId);
    if (!batch || !line) return { success: false };
    if (batch.status === 'CLOSED') return closedShipmentErrorResult();

    const nowIso = new Date().toISOString();
    if (Array.isArray(line.boxCounts)) {
      const target = line.boxCounts.find(b => b && b.id === boxEntryId);
      if (target) {
        target.deleted = true;
        target.timestamp = nowIso;
      }
    }
    line.countMode = 'BOX_ACCUM';
    line.updatedAt = nowIso;
    recomputeLineFromBoxCountsAndAction(line);

    batch.updatedAt = nowIso;
    vault.updatedAt = nowIso;
    saveLocalVault(vault);
    enqueuePendingOp({ type: 'remove_box', batchId: batch.batchId, lineId, boxEntryId, by: checker.displayName });
    if (!options.skipCloudSync) {
      pushSingleLineAndClearOp(line, batch.batchId, 'remove_box').catch(() => {});
    }
    return { success: true, line };
  }

  async function markItemNotTally(lineId, physicalQtyInput, options = {}) {
    const physQty = Number(physicalQtyInput);
    if (!Number.isFinite(physQty) || physQty < 0) {
      return { success: false, message: 'Please enter a valid physical quantity (0 or more).' };
    }

    const vault = loadLocalVault();
    const checker = requireCheckerIdentity(options.checker);
    const { batch, line } = findLineInVault(vault, options.batchId, lineId);
    if (!batch || !line) return { success: false, message: 'SKU line not found.' };
    if (batch.status === 'CLOSED') return closedShipmentErrorResult();

    // If physicalQty actually equals invoicedQty, treat as Tallied!
    if (physQty === Number(line.invoicedQty) && !options.forceDiscrepancy) {
      return markItemTallied(lineId, options);
    }

    const nowIso = new Date().toISOString();
    line.countMode = 'DIRECT_DISCREPANCY';
    line.directDecisionAt = nowIso;
    line.status = 'NOT_TALLY';
    line.physicalQty = physQty;
    line.complainReason = defaultComplainReason(line.invoicedQty, physQty, options.complainReason);
    line.customRemark = options.customRemark !== undefined ? String(options.customRemark).trim() : '';
    line.lastCheckedBy = checker.displayName;
    line.lastCheckedByEmpId = checker.empId || '';
    line.lastCheckedAt = nowIso;
    line.updatedAt = nowIso;
    recomputeLineFromBoxCountsAndAction(line);
    if (!line.checkedBySummary) line.checkedBySummary = checker.displayName;

    batch.updatedAt = nowIso;
    vault.updatedAt = nowIso;

    // Automatically adjust Stock Expiry Tracker quantity to match verified physical received stock!
    await syncLineExpiryAdjustmentToCloudAndHub(line, checker.displayName);

    saveLocalVault(vault);
    enqueuePendingOp({ type: 'not_tally', batchId: batch.batchId, lineId, physicalQty: physQty, by: checker.displayName });
    if (!options.skipCloudSync) {
      pushSingleLineAndClearOp(line, batch.batchId, 'not_tally').catch(() => {});
    }
    return { success: true, line };
  }

  async function finalizeAllRemainingPartialsAsDiscrepancy(options = {}) {
    const vault = loadLocalVault();
    const bId = options.batchId || getOpenBatchId(vault);
    const batch = vault.batches?.[bId];
    if (!batch || !Array.isArray(batch.items)) return { success: false, finalizedCount: 0 };
    if (batch.status === 'CLOSED') return { ...closedShipmentErrorResult(), finalizedCount: 0 };

    const partials = batch.items.filter(it => it && it.status === 'PARTIAL');
    let count = 0;
    for (const it of partials) {
      const pQty = Number.isFinite(Number(it.physicalQty)) ? Number(it.physicalQty) : 0;
      await markItemNotTally(it.lineId, pQty, { ...options, batchId: bId, skipCloudSync: true });
      count++;
    }
    if (count > 0 && !options.skipCloudSync) {
      await syncWithCloud({ push: true });
    }
    return { success: true, finalizedCount: count };
  }

  async function resetItemCheck(lineId, options = {}) {
    const vault = loadLocalVault();
    const checker = requireCheckerIdentity(options.checker);
    const { batch, line } = findLineInVault(vault, options.batchId, lineId);
    if (!batch || !line) return { success: false };
    if (batch.status === 'CLOSED') return closedShipmentErrorResult();

    const nowIso = new Date().toISOString();
    if (Array.isArray(line.boxCounts)) {
      line.boxCounts.forEach(b => { b.deleted = true; b.timestamp = nowIso; });
    }
    line.countMode = 'RESET';
    line.directDecisionAt = nowIso;
    line.status = 'PENDING';
    line.physicalQty = null;
    line.complainReason = '';
    line.customRemark = '';
    line.checkedBySummary = '';
    line.lastCheckedBy = '';
    line.lastCheckedAt = '';
    line.updatedAt = nowIso;

    batch.updatedAt = nowIso;
    vault.updatedAt = nowIso;

    await syncLineExpiryAdjustmentToCloudAndHub(line, checker.displayName);
    saveLocalVault(vault);
    enqueuePendingOp({ type: 'reset', batchId: batch.batchId, lineId, by: checker.displayName });
    if (!options.skipCloudSync) {
      pushSingleLineAndClearOp(line, batch.batchId, 'reset').catch(() => {});
    }
    return { success: true, line };
  }

  async function updateItemPhysicalBatchAndExpiry(lineId, newBatchInput, newExpiryInput, options = {}) {
    const vault = loadLocalVault();
    const checker = requireCheckerIdentity(options.checker);
    const { batch, line } = findLineInVault(vault, options.batchId, lineId);
    if (!batch || !line) return { success: false, message: 'SKU line not found.' };
    if (batch.status === 'CLOSED') return closedShipmentErrorResult();

    const rawExpStr = String(newExpiryInput || '').trim();
    const normExp = rawExpStr ? normalizeExpiryDisplay(rawExpStr) : '';
    if (rawExpStr && !normExp) {
      return { success: false, message: 'Invalid expiry date format. Please use DD/MM/YYYY or MM/YYYY.' };
    }

    const nowIso = new Date().toISOString();
    line.batchNumber = normalizeBatch(newBatchInput);
    line.expiryDate = normExp;
    line.hasExpiry = Boolean(normExp);
    line.expiryUpdatedAt = nowIso;
    line.expiryUpdatedBy = checker.displayName;
    line.updatedAt = nowIso;

    batch.updatedAt = nowIso;
    vault.updatedAt = nowIso;

    // Immediately push updated Batch & Expiry Date to Stock Expiry Google Sheet / PMG Hub!
    await syncLineExpiryAdjustmentToCloudAndHub(line, checker.displayName);

    saveLocalVault(vault);
    enqueuePendingOp({ type: 'edit_expiry', batchId: batch.batchId, lineId, expiryDate: normExp, batchNumber: line.batchNumber, by: checker.displayName });
    if (!options.skipCloudSync) {
      pushSingleLineAndClearOp(line, batch.batchId, 'edit_expiry').catch(() => {});
    }
    return { success: true, line };
  }

  // ─── PHONE SEARCH (STRICTLY OPEN SHIPMENT ONLY, PENDING/PARTIAL SORTED FIRST) ─
  function sortOpenShipmentItemsForFloor(items) {
    const rank = { PARTIAL: 0, PENDING: 1, NOT_TALLY: 2, TALLIED: 3 };
    return (Array.isArray(items) ? items.slice() : []).sort((a, b) => {
      const ra = rank[a?.status] !== undefined ? rank[a.status] : 1;
      const rb = rank[b?.status] !== undefined ? rank[b.status] : 1;
      if (ra !== rb) return ra - rb;
      const invCmp = String(a?.invoiceNo || '').localeCompare(String(b?.invoiceNo || ''));
      if (invCmp !== 0) return invCmp;
      return (Number(a?.lineNo) || 0) - (Number(b?.lineNo) || 0);
    });
  }

  function searchOpenShipmentItems(queryStr = '', filters = {}) {
    const openBatch = getOpenBatch();
    if (!openBatch || openBatch.status === 'CLOSED' || !Array.isArray(openBatch.items)) {
      return [];
    }
    const q = String(queryStr || '').trim().toLowerCase();
    const invFilter = filters.invoiceNo && filters.invoiceNo !== 'ALL' ? String(filters.invoiceNo) : 'ALL';
    const statusFilter = filters.status && filters.status !== 'ALL' ? String(filters.status) : 'ALL';

    const matched = openBatch.items.filter(it => {
      if (!it) return false;
      if (invFilter !== 'ALL' && it.invoiceNo !== invFilter) return false;
      if (statusFilter === 'BARCODE') {
        if (!it.barcodePrintEnabled) return false;
      } else if (statusFilter !== 'ALL' && it.status !== statusFilter) {
        return false;
      }
      if (q) {
        const hay = `${it.itemCode} ${it.itemDescription} ${it.invoiceNo} ${it.batchNumber || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return sortOpenShipmentItemsForFloor(matched);
  }

  // ─── ANALYTICS, SHIPMENT LIFECYCLE CONTROLS & OPEN HQ ISSUES TRACKER ──────────
  function getActiveBatch(batchId) {
    const vault = loadLocalVault();
    if (batchId) {
      return vault.batches?.[batchId] || null;
    }
    // Without explicit batchId, ONLY return the current OPEN shipment (never fall back to a CLOSED shipment!)
    return getOpenBatch(vault);
  }

  function getBatchStats(batchId) {
    const batch = getActiveBatch(batchId);
    if (!batch || !Array.isArray(batch.items)) {
      return {
        batchId: '',
        title: 'Waiting for Next SSJ Invoices',
        status: 'NONE',
        closedAt: '',
        closeReason: '',
        hqReportExportedAt: '',
        invoiceCount: 0,
        invoices: [],
        totalLines: 0,
        pending: 0,
        partial: 0,
        tallied: 0,
        notTally: 0,
        progressPct: 0,
        checkerLeaderboard: [],
        discrepancyItems: []
      };
    }

    let pending = 0;
    let partial = 0;
    let tallied = 0;
    let notTally = 0;
    const checkerCounts = new Map();
    const discrepancyItems = [];

    batch.items.forEach(it => {
      if (!it) return;
      if (it.status === 'TALLIED') tallied++;
      else if (it.status === 'PARTIAL') partial++;
      else if (it.status === 'NOT_TALLY') {
        notTally++;
        discrepancyItems.push(it);
      } else {
        pending++;
      }

      const attributed = new Set();
      if (Array.isArray(it.boxCounts)) {
        it.boxCounts.filter(b => b && !b.deleted && b.checkerName).forEach(b => attributed.add(b.checkerName));
      }
      if (it.lastCheckedBy) attributed.add(it.lastCheckedBy);
      attributed.forEach(name => {
        checkerCounts.set(name, (checkerCounts.get(name) || 0) + 1);
      });
    });

    const totalLines = batch.items.length;
    const completedLines = tallied + notTally;
    const progressPct = totalLines > 0 ? Math.round((completedLines / totalLines) * 100) : 0;
    const checkerLeaderboard = Array.from(checkerCounts.entries())
      .map(([name, skuCount]) => ({ name, skuCount }))
      .sort((a, b) => b.skuCount - a.skuCount);

    return {
      batchId: batch.batchId,
      title: batch.title,
      status: batch.status || 'OPEN',
      closedAt: batch.closedAt || '',
      closedBy: batch.closedBy || '',
      closeReason: batch.closeReason || '',
      hqReportExportedAt: batch.hqReportExportedAt || '',
      invoiceCount: Object.keys(batch.invoices || {}).length,
      invoices: Object.values(batch.invoices || {}),
      totalLines,
      pending,
      partial,
      tallied,
      notTally,
      progressPct,
      checkerLeaderboard,
      discrepancyItems
    };
  }

  async function closeBatchManually(batchId, options = {}) {
    const vault = loadLocalVault();
    const targetId = batchId || getOpenBatchId(vault);
    const batch = targetId ? vault.batches?.[targetId] : null;
    if (!batch) {
      return { success: false, message: 'No open SSJ shipment found to close.' };
    }
    if (batch.status === 'CLOSED') {
      return { success: true, alreadyClosed: true, batch };
    }
    const actor = options.by || resolveCurrentActorName('Manager');
    closeBatchInVault(vault, targetId, {
      reason: options.reason || 'MANUAL',
      by: actor,
      closedAt: options.closedAt || new Date().toISOString()
    });
    saveLocalVault(vault);
    enqueuePendingOp({ type: 'close_batch', batchId: targetId, by: actor });
    if (!options.skipCloudSync) {
      await syncWithCloud({ push: true });
    }
    return { success: true, batch: vault.batches[targetId] };
  }

  async function reopenBatch(batchId, options = {}) {
    const recSess = getReceivingSession();
    let hubSess = (typeof window !== 'undefined' && typeof window.getSession === 'function') ? window.getSession() : null;
    if (!hubSess) {
      try {
        const rawHub = localStorage.getItem('pmg_session');
        if (rawHub) {
          const parsedHub = JSON.parse(rawHub);
          if (parsedHub && (parsedHub.username || parsedHub.role)) hubSess = parsedHub;
        }
      } catch (_) {}
    }
    const isMgr = options.forceManager === true ||
      (recSess && isManagerReceivingRole(recSess)) ||
      (hubSess && isManagerReceivingRole(hubSess)) ||
      (!recSess && !hubSess);
    if (!isMgr) {
      return { success: false, message: 'Only Pharmacist / ABM / Manager can reopen a closed shipment.' };
    }

    const vault = loadLocalVault();
    const batch = batchId ? vault.batches?.[batchId] : null;
    if (!batch) return { success: false, message: 'Shipment not found.' };

    const nowIso = options.reopenedAt || new Date().toISOString();
    const actor = options.by || resolveCurrentActorName('Manager');
    batch.status = 'OPEN';
    batch.reopenedAt = nowIso;
    batch.reopenedBy = actor;
    batch.closedAt = '';
    batch.closedBy = '';
    batch.closeReason = '';
    batch.updatedAt = nowIso;
    vault.activeBatchId = computeOpenBatchIdFromMap(vault.batches);
    vault.updatedAt = nowIso;
    _hubViewingBatchId = batch.batchId;

    saveLocalVault(vault);
    enqueuePendingOp({ type: 'reopen_batch', batchId: batch.batchId, by: actor });
    if (!options.skipCloudSync) {
      await syncWithCloud({ push: true });
    }
    return { success: true, batch };
  }

  function getClosedBatches() {
    const vault = loadLocalVault();
    return sortBatchesNewestFirst(vault.batches)
      .filter(b => b.status === 'CLOSED')
      .map(b => getBatchStats(b.batchId));
  }

  function getOpenHqIssues(options = {}) {
    const vault = loadLocalVault();
    const includeResolved = Boolean(options.includeResolved);
    const issues = [];

    sortBatchesNewestFirst(vault.batches).forEach(batch => {
      if (!batch || batch.status !== 'CLOSED' || !Array.isArray(batch.items)) return;
      batch.items.forEach(it => {
        if (!it || (it.status !== 'NOT_TALLY' && it.status !== 'PARTIAL')) return;
        const isResolved = Boolean(it.hqResolvedAt);
        if (isResolved && !includeResolved) return;

        const phys = Number.isFinite(Number(it.physicalQty)) ? Number(it.physicalQty) : 0;
        const inv = Number(it.invoicedQty) || 0;
        issues.push({
          batchId: batch.batchId,
          shipmentTitle: batch.title || batch.batchId,
          closedAt: batch.closedAt || batch.updatedAt || '',
          hqReportExportedAt: batch.hqReportExportedAt || '',
          lineId: it.lineId,
          invoiceNo: it.invoiceNo,
          invoiceDate: it.invoiceDate || '',
          itemCode: it.itemCode,
          uom: it.uom,
          itemDescription: it.itemDescription,
          invoicedQty: inv,
          physicalQty: phys,
          variance: phys - inv,
          complainReason: defaultComplainReason(inv, phys, it.complainReason),
          remark: formatHqDiscrepancyRemark(inv, phys, it.uom, it.customRemark),
          checkedBySummary: it.checkedBySummary || it.lastCheckedBy || '',
          isResolved,
          hqResolvedAt: it.hqResolvedAt || '',
          hqResolvedBy: it.hqResolvedBy || '',
          hqResolutionNote: it.hqResolutionNote || ''
        });
      });
    });

    return issues;
  }

  function locateClosedIssueLine(vault, batchIdOrLineId, maybeLineIdOrOpts, maybeOpts) {
    let batchId = '';
    let lineId = '';
    let options = {};
    if (typeof maybeLineIdOrOpts === 'string') {
      batchId = batchIdOrLineId;
      lineId = maybeLineIdOrOpts;
      options = maybeOpts || {};
    } else {
      lineId = batchIdOrLineId;
      options = maybeLineIdOrOpts || {};
      batchId = options.batchId || '';
    }

    if (batchId && vault.batches?.[batchId]) {
      const b = vault.batches[batchId];
      const line = (b.items || []).find(it => it && it.lineId === lineId) || null;
      return { batch: b, line, options };
    }

    for (const b of sortBatchesNewestFirst(vault.batches)) {
      const line = (b.items || []).find(it => it && it.lineId === lineId);
      if (line) return { batch: b, line, options };
    }
    return { batch: null, line: null, options };
  }

  async function resolveHqIssue(batchIdOrLineId, maybeLineIdOrOpts, maybeOpts) {
    const vault = loadLocalVault();
    const { batch, line, options } = locateClosedIssueLine(vault, batchIdOrLineId, maybeLineIdOrOpts, maybeOpts);
    if (!batch || !line) return { success: false, message: 'Discrepancy line not found.' };

    const nowIso = new Date().toISOString();
    const actor = options.by || resolveCurrentActorName('Manager');
    line.hqResolvedAt = nowIso;
    line.hqResolvedBy = actor;
    line.hqResolutionNote = options.note !== undefined ? String(options.note).trim() : (line.hqResolutionNote || '');
    line.hqResolvedUpdatedAt = nowIso;

    batch.updatedAt = nowIso;
    vault.updatedAt = nowIso;
    saveLocalVault(vault);
    enqueuePendingOp({ type: 'resolve_hq_issue', batchId: batch.batchId, lineId: line.lineId, by: actor });
    if (!options.skipCloudSync) {
      await syncWithCloud({ push: true });
    }
    return { success: true, line, batchId: batch.batchId };
  }

  async function reopenHqIssue(batchIdOrLineId, maybeLineIdOrOpts, maybeOpts) {
    const vault = loadLocalVault();
    const { batch, line, options } = locateClosedIssueLine(vault, batchIdOrLineId, maybeLineIdOrOpts, maybeOpts);
    if (!batch || !line) return { success: false, message: 'Discrepancy line not found.' };

    const nowIso = new Date().toISOString();
    const actor = options.by || resolveCurrentActorName('Manager');
    line.hqResolvedAt = '';
    line.hqResolvedBy = '';
    line.hqResolvedUpdatedAt = nowIso;

    batch.updatedAt = nowIso;
    vault.updatedAt = nowIso;
    saveLocalVault(vault);
    enqueuePendingOp({ type: 'reopen_hq_issue', batchId: batch.batchId, lineId: line.lineId, by: actor });
    if (!options.skipCloudSync) {
      await syncWithCloud({ push: true });
    }
    return { success: true, line, batchId: batch.batchId };
  }

  // ─── COMPLAINANT HEADER PREFERENCES ───────────────────────────────────────────
  function getComplainantHeaderPrefs() {
    try {
      const raw = localStorage.getItem(RECEIVING_COMPLAINANT_PREFS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          return { ...DEFAULT_COMPLAINANT_HEADER, ...parsed };
        }
      }
    } catch (_) {}
    return { ...DEFAULT_COMPLAINANT_HEADER };
  }

  function saveComplainantHeaderPrefs(prefs) {
    const merged = { ...getComplainantHeaderPrefs(), ...(prefs || {}) };
    try {
      localStorage.setItem(RECEIVING_COMPLAINANT_PREFS_KEY, JSON.stringify(merged));
    } catch (_) {}
    return merged;
  }

  // ─── OFFICIAL HQ EXCEL GENERATOR: `STOCK PROBLEM - DD.MM.YYYY.xlsx` ───────────
  // Verified cell-by-cell against `/home/antigravity/STOCK_PROBLEM_-_03.12.2026.xlsx`
  async function buildHqStockProblemWorkbook(options = {}) {
    const ExcelLib = (typeof ExcelJS !== 'undefined')
      ? ExcelJS
      : (typeof window !== 'undefined' && window.ExcelJS ? window.ExcelJS : null);
    if (!ExcelLib) {
      throw new Error('ExcelJS engine is not loaded.');
    }

    const batch = options.batch || getActiveBatch(options.batchId);
    const allItems = (batch && Array.isArray(batch.items)) ? batch.items : [];
    const includePartials = options.includePartials !== false;

    const discrepancyList = Array.isArray(options.discrepancyItems)
      ? options.discrepancyItems
      : allItems.filter(it => it && (it.status === 'NOT_TALLY' || (includePartials && it.status === 'PARTIAL')));

    const headerInfo = {
      ...getComplainantHeaderPrefs(),
      ...(options.header || {})
    };

    const reportDate = (options.reportDate && typeof options.reportDate.getTime === 'function' && !isNaN(options.reportDate.getTime()))
      ? new Date(options.reportDate.getTime())
      : new Date();

    const wb = new ExcelLib.Workbook();
    const ws = wb.addWorksheet('Sheet1');

    // Exact 16-column widths A..P from STOCK_PROBLEM_-_03.12.2026.xlsx
    const colWidths = [
      9.14, 9.14, 9.57, 9.14, 9.14, 10.57, 10.57, 9.14,
      9.14, 11.14, 10.0, 9.14, 9.14, 3.57, 20.57, 39.0
    ];
    ws.columns = colWidths.map(w => ({ width: w }));

    const thinBorder = {
      top: { style: 'thin', color: { argb: 'FF000000' } },
      left: { style: 'thin', color: { argb: 'FF000000' } },
      bottom: { style: 'thin', color: { argb: 'FF000000' } },
      right: { style: 'thin', color: { argb: 'FF000000' } }
    };

    // Header Block Rows 1..6
    const topHeaderRows = [
      ['NAME OF PHARMACY :', headerInfo.pharmacyName || DEFAULT_COMPLAINANT_HEADER.pharmacyName],
      ['FULL NAME OF COMPLAINANT :', String(headerInfo.complainantName || DEFAULT_COMPLAINANT_HEADER.complainantName).toUpperCase()],
      ['POSITION :', String(headerInfo.position || DEFAULT_COMPLAINANT_HEADER.position).toUpperCase()],
      ['TEL CONTACT :', String(headerInfo.telContact || DEFAULT_COMPLAINANT_HEADER.telContact)],
      ['ADDRESS OF PHARMACY :', headerInfo.address || DEFAULT_COMPLAINANT_HEADER.address],
      ['EMAIL OF COMPLAINANT :', headerInfo.email || DEFAULT_COMPLAINANT_HEADER.email]
    ];

    topHeaderRows.forEach(([label, val], idx) => {
      const rNum = idx + 1;
      const row = ws.getRow(rNum);
      if (rNum === 5) row.height = 30;
      ws.mergeCells(`A${rNum}:C${rNum}`);
      ws.mergeCells(`D${rNum}:J${rNum}`);

      const lblCell = ws.getCell(`A${rNum}`);
      lblCell.value = label;
      lblCell.font = { name: 'Calibri', size: 11, bold: true };
      lblCell.alignment = { horizontal: 'left', vertical: 'middle' };

      const valCell = ws.getCell(`D${rNum}`);
      valCell.value = val;
      if (rNum === 6) {
        valCell.font = { name: 'Calibri', size: 11, underline: true, color: { argb: 'FF0000FF' } };
      } else {
        valCell.font = { name: 'Calibri', size: 11 };
      }
      valCell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: rNum === 5 };

      for (let c = 1; c <= 10; c++) {
        ws.getCell(rNum, c).border = thinBorder;
      }
    });

    // Helper to apply HQ's exact 9 logical column merges across A..P for table rows >= 8
    const applyHqRowMergesAndBorders = (rNum) => {
      ws.mergeCells(`B${rNum}:C${rNum}`);
      ws.mergeCells(`D${rNum}:E${rNum}`);
      ws.mergeCells(`H${rNum}:K${rNum}`);
      ws.mergeCells(`L${rNum}:N${rNum}`);
      for (let c = 1; c <= 16; c++) {
        ws.getCell(rNum, c).border = thinBorder;
      }
    };

    // Row 8: Table Header
    applyHqRowMergesAndBorders(8);
    const headerDefs = [
      ['A8', 'NO.'],
      ['B8', 'DATE OF COMPLAIN'],
      ['D8', 'INVOICE NO.'],
      ['F8', 'ITEM CODE'],
      ['G8', 'UOM'],
      ['H8', 'PRODUCT DESCRIPTION'],
      ['L8', 'REASON OF COMPLAIN'],
      ['O8', 'QUANTITY IN INVOICE'],
      ['P8', 'REMARK']
    ];
    headerDefs.forEach(([ref, text]) => {
      const cell = ws.getCell(ref);
      cell.value = text;
      cell.font = { name: 'Calibri', size: 11, bold: true };
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    });

    // Row 9: Official HQ Shaded EXAMPLE Row (Theme Accent 1 + 40% tint = #95B3D7)
    applyHqRowMergesAndBorders(9);
    const exampleFill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF95B3D7' } };
    for (let c = 1; c <= 16; c++) {
      const cell = ws.getCell(9, c);
      cell.fill = exampleFill;
      cell.font = { name: 'Calibri', size: 11 };
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
    }
    ws.getCell('A9').value = 'EXAMPLE:';
    ws.getCell('B9').value = new Date(Date.UTC(2025, 1, 25));
    ws.getCell('B9').numFmt = 'mm/dd/yyyy';
    ws.getCell('D9').value = '123456 (EXAMPLE)';
    ws.getCell('F9').value = 101684;
    ws.getCell('G9').value = 'BOX';
    ws.getCell('H9').value = 'DICLORAN TAB';
    ws.getCell('L9').value = 'kurang supply';
    ws.getCell('O9').value = 4;
    ws.getCell('P9').value = 'bill 4 box, received 2 box';

    // Rows 10+: Discrepancy Entries + Padded Blank Bordered Rows through at least Row 30
    const totalTableEndRow = Math.max(30, 9 + discrepancyList.length);
    const complainDateUtc = new Date(Date.UTC(
      reportDate.getFullYear(),
      reportDate.getMonth(),
      reportDate.getDate()
    ));

    for (let rNum = 10; rNum <= totalTableEndRow; rNum++) {
      const idx = rNum - 10;
      const row = ws.getRow(rNum);
      row.height = 29;
      applyHqRowMergesAndBorders(rNum);

      for (let c = 1; c <= 16; c++) {
        const cell = ws.getCell(rNum, c);
        cell.font = { name: 'Calibri', size: 11 };
        cell.alignment = {
          horizontal: (c >= 8 && c <= 11) ? 'left' : 'center',
          vertical: 'middle',
          wrapText: true
        };
      }

      if (idx < discrepancyList.length) {
        const it = discrepancyList[idx];
        const physQty = Number.isFinite(Number(it.physicalQty)) ? Number(it.physicalQty) : 0;
        const invQty = Number(it.invoicedQty) || 0;
        const reason = defaultComplainReason(invQty, physQty, it.complainReason);
        const qtyInInvText = formatHqQuantityInInvoice(invQty, it.uom);
        const remarkText = formatHqDiscrepancyRemark(invQty, physQty, it.uom, it.customRemark);

        ws.getCell(`A${rNum}`).value = idx + 1;
        ws.getCell(`B${rNum}`).value = complainDateUtc;
        ws.getCell(`B${rNum}`).numFmt = 'dd/mm/yyyy';

        const invNumParsed = /^\d+$/.test(String(it.invoiceNo || '').trim())
          ? parseInt(String(it.invoiceNo).trim(), 10)
          : String(it.invoiceNo || '');
        ws.getCell(`D${rNum}`).value = invNumParsed;

        const codeParsed = /^\d+$/.test(String(it.itemCode || '').trim())
          ? parseInt(String(it.itemCode).trim(), 10)
          : String(it.itemCode || '');
        ws.getCell(`F${rNum}`).value = codeParsed;
        ws.getCell(`G${rNum}`).value = normalizeUom(it.uom);
        ws.getCell(`H${rNum}`).value = String(it.itemDescription || '').toUpperCase();
        ws.getCell(`L${rNum}`).value = reason;
        ws.getCell(`O${rNum}`).value = qtyInInvText;
        ws.getCell(`P${rNum}`).value = remarkText;
      }
    }

    const dd = String(reportDate.getDate()).padStart(2, '0');
    const mm = String(reportDate.getMonth() + 1).padStart(2, '0');
    const yyyy = reportDate.getFullYear();
    const fileName = `STOCK PROBLEM - ${dd}.${mm}.${yyyy}.xlsx`;

    return { workbook: wb, fileName, discrepancyCount: discrepancyList.length, batchId: batch ? batch.batchId : '' };
  }

  function triggerBlobDownload(buffer, fileName, mimeType) {
    if (typeof Blob === 'undefined' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
      return false;
    }
    if (typeof document === 'undefined' || !document.body || typeof document.body.appendChild !== 'function') {
      return false;
    }
    const blob = new Blob([buffer], {
      type: mimeType || 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    if (typeof a.click === 'function') a.click();
    if (typeof document.body.removeChild === 'function') document.body.removeChild(a);
    setTimeout(() => {
      try { URL.revokeObjectURL(url); } catch (_) {}
    }, 1500);
    return true;
  }

  async function recordHqReportExportAndMaybeAutoClose(batchId, options = {}) {
    if (!batchId) return { autoClosed: false, status: 'NONE' };
    const vault = loadLocalVault();
    const batch = vault.batches?.[batchId];
    if (!batch) return { autoClosed: false, status: 'NONE' };

    const nowIso = new Date().toISOString();
    const actor = options.by || resolveCurrentActorName('Manager');
    batch.hqReportExportedAt = nowIso;
    batch.hqReportExportedBy = actor;
    batch.updatedAt = nowIso;

    let autoClosed = false;
    if (batch.status !== 'CLOSED' && options.autoClose !== false && isBatchFullyResolved(batch)) {
      closeBatchInVault(vault, batchId, {
        reason: 'AUTO_EXPORTED',
        by: actor,
        closedAt: nowIso
      });
      autoClosed = true;
    } else {
      vault.updatedAt = nowIso;
    }

    saveLocalVault(vault);
    enqueuePendingOp({ type: 'hq_report_exported', batchId, autoClosed, by: actor });
    if (!options.skipCloudSync) {
      await syncWithCloud({ push: true });
    }
    renderHubSummaryBanner();
    const modal = typeof document !== 'undefined' ? document.getElementById('ssjReceivingHubReportModal') : null;
    if (modal && modal.classList && !modal.classList.contains('hidden')) {
      renderHubReportModalBody();
    }
    return { autoClosed, status: batch.status };
  }

  async function exportHqStockProblemExcel(options = {}) {
    const resolvedBatchId = options.batch?.batchId || options.batchId || _hubViewingBatchId || getOpenBatchId();
    const { workbook, fileName, discrepancyCount } = await buildHqStockProblemWorkbook({
      ...options,
      batchId: resolvedBatchId
    });
    const buffer = await workbook.xlsx.writeBuffer();
    if (!options.skipDownload) {
      triggerBlobDownload(buffer, fileName);
    }
    const lifecycleRes = await recordHqReportExportAndMaybeAutoClose(resolvedBatchId, options);
    if (lifecycleRes.autoClosed && typeof window !== 'undefined' && typeof window.showExpiryToast === 'function') {
      window.showExpiryToast(`📥 Exported ${fileName} & auto-closed shipment (100% checked — teammate phones cleared for next upload)!`, 6000);
    }
    return {
      fileName,
      discrepancyCount,
      batchId: resolvedBatchId,
      autoClosed: lifecycleRes.autoClosed
    };
  }

  // ─── INTERNAL CHECKER ACCOUNTABILITY EXCEL EXPORT (WHO CHECKED EVERY SKU) ─────
  async function exportCheckerAuditExcel(options = {}) {
    const ExcelLib = (typeof ExcelJS !== 'undefined')
      ? ExcelJS
      : (typeof window !== 'undefined' && window.ExcelJS ? window.ExcelJS : null);
    if (!ExcelLib) throw new Error('ExcelJS engine is not loaded.');

    const resolvedBatchId = options.batch?.batchId || options.batchId || _hubViewingBatchId || getOpenBatchId();
    const batch = options.batch || getActiveBatch(resolvedBatchId);
    if (!batch || !Array.isArray(batch.items) || batch.items.length === 0) {
      throw new Error('No SSJ stock receiving items available to export.');
    }

    const wb = new ExcelLib.Workbook();
    const ws = wb.addWorksheet('Checker Audit Log');
    ws.columns = [
      { header: 'Invoice No.', key: 'invoiceNo', width: 14 },
      { header: 'Line #', key: 'lineNo', width: 8 },
      { header: 'Item Code', key: 'itemCode', width: 12 },
      { header: 'UOM', key: 'uom', width: 11 },
      { header: 'Product Description', key: 'desc', width: 42 },
      { header: 'Batch No.', key: 'batch', width: 14 },
      { header: 'Expiry Date', key: 'expiry', width: 14 },
      { header: 'Invoiced Qty', key: 'invQty', width: 13 },
      { header: 'Physical Qty', key: 'physQty', width: 13 },
      { header: 'Variance', key: 'variance', width: 11 },
      { header: 'Status', key: 'status', width: 14 },
      { header: 'Checked By (Teammate)', key: 'checkedBy', width: 26 },
      { header: 'Box-by-Box Breakdown', key: 'boxes', width: 32 },
      { header: 'Last Checked At', key: 'checkedAt', width: 20 },
      { header: 'HQ Remark', key: 'remark', width: 36 }
    ];

    ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } };

    batch.items.forEach(it => {
      const phys = it.physicalQty !== null && it.physicalQty !== undefined ? Number(it.physicalQty) : '';
      const inv = Number(it.invoicedQty) || 0;
      const variance = phys === '' ? '' : (phys - inv);
      const boxBreakdown = (it.boxCounts || [])
        .filter(b => b && !b.deleted)
        .map(b => `${b.boxLabel || 'Box'}: +${b.qty} (${b.checkerName})`)
        .join(' | ');

      ws.addRow({
        invoiceNo: it.invoiceNo,
        lineNo: it.lineNo,
        itemCode: it.itemCode,
        uom: it.uom,
        desc: it.itemDescription,
        batch: it.batchNumber || 'N/A',
        expiry: it.expiryDate || 'No Expiry',
        invQty: inv,
        physQty: phys,
        variance,
        status: it.status,
        checkedBy: it.checkedBySummary || it.lastCheckedBy || 'Unchecked',
        boxes: boxBreakdown || '—',
        checkedAt: it.lastCheckedAt ? new Date(it.lastCheckedAt).toLocaleString('en-MY') : '—',
        remark: it.status === 'NOT_TALLY' || it.status === 'PARTIAL'
          ? formatHqDiscrepancyRemark(inv, Number(phys) || 0, it.uom, it.customRemark)
          : ''
      });
    });

    const d = new Date();
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yyyy = d.getFullYear();
    const fileName = `SSJ_CHECKER_AUDIT_KS01_${dd}.${mm}.${yyyy}.xlsx`;
    const buffer = await wb.xlsx.writeBuffer();
    if (!options.skipDownload) {
      triggerBlobDownload(buffer, fileName);
    }
    return { fileName, rowCount: batch.items.length, batchId: batch.batchId };
  }

  // ─── PRINTABLE HQ DISCREPANCY PDF VIEW ────────────────────────────────────────
  function openPrintableHqStockProblemReport(options = {}) {
    const resolvedBatchId = options.batch?.batchId || options.batchId || _hubViewingBatchId || getOpenBatchId();
    const batch = options.batch || getActiveBatch(resolvedBatchId);
    const allItems = (batch && Array.isArray(batch.items)) ? batch.items : [];
    const discrepancyList = allItems.filter(it => it && (it.status === 'NOT_TALLY' || it.status === 'PARTIAL'));
    const hdr = { ...getComplainantHeaderPrefs(), ...(options.header || {}) };
    const d = new Date();
    const dateDisp = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;

    const rowsHtml = discrepancyList.map((it, i) => {
      const phys = Number.isFinite(Number(it.physicalQty)) ? Number(it.physicalQty) : 0;
      const inv = Number(it.invoicedQty) || 0;
      return `
        <tr>
          <td style="text-align:center">${i + 1}</td>
          <td style="text-align:center">${escHtml(dateDisp)}</td>
          <td style="text-align:center">${escHtml(it.invoiceNo)}</td>
          <td style="text-align:center">${escHtml(it.itemCode)}</td>
          <td style="text-align:center">${escHtml(normalizeUom(it.uom))}</td>
          <td>${escHtml(String(it.itemDescription || '').toUpperCase())}</td>
          <td style="text-align:center">${escHtml(defaultComplainReason(inv, phys, it.complainReason))}</td>
          <td style="text-align:center">${escHtml(formatHqQuantityInInvoice(inv, it.uom))}</td>
          <td>${escHtml(formatHqDiscrepancyRemark(inv, phys, it.uom, it.customRemark))}</td>
        </tr>
      `;
    }).join('');

    const win = (typeof window !== 'undefined' && typeof window.open === 'function') ? window.open('', '_blank') : null;
    if (win && win.document && typeof win.document.write === 'function') {
      win.document.write(`<!DOCTYPE html><html><head><title>STOCK PROBLEM - ${escHtml(dateDisp)}</title>
        <style>
          body { font-family: Calibri, Arial, sans-serif; padding: 20px; color: #000; }
          table { border-collapse: collapse; width: 100%; font-size: 12px; }
          th, td { border: 1px solid #000; padding: 6px 8px; }
          .hdr-table { width: 68%; margin-bottom: 16px; }
          .hdr-table td:first-child { font-weight: bold; width: 210px; }
          .hdr-table td:last-child { text-align: center; }
          .ex-row td { background: #95B3D7; text-align: center; }
          @media print { .no-print { display: none; } }
        </style></head><body>
        <div class="no-print" style="margin-bottom:14px;">
          <button onclick="window.print()" style="padding:8px 16px;font-weight:bold;background:#1e3a8a;color:#fff;border:none;border-radius:6px;cursor:pointer;">Print / Save as PDF</button>
        </div>
        <table class="hdr-table">
          <tr><td>NAME OF PHARMACY :</td><td>${escHtml(hdr.pharmacyName)}</td></tr>
          <tr><td>FULL NAME OF COMPLAINANT :</td><td>${escHtml(String(hdr.complainantName).toUpperCase())}</td></tr>
          <tr><td>POSITION :</td><td>${escHtml(String(hdr.position).toUpperCase())}</td></tr>
          <tr><td>TEL CONTACT :</td><td>${escHtml(hdr.telContact)}</td></tr>
          <tr><td>ADDRESS OF PHARMACY :</td><td>${escHtml(hdr.address)}</td></tr>
          <tr><td>EMAIL OF COMPLAINANT :</td><td style="color:blue;text-decoration:underline;">${escHtml(hdr.email)}</td></tr>
        </table>
        <table>
          <thead>
            <tr>
              <th>NO.</th><th>DATE OF COMPLAIN</th><th>INVOICE NO.</th><th>ITEM CODE</th>
              <th>UOM</th><th>PRODUCT DESCRIPTION</th><th>REASON OF COMPLAIN</th>
              <th>QUANTITY IN INVOICE</th><th>REMARK</th>
            </tr>
          </thead>
          <tbody>
            <tr class="ex-row">
              <td>EXAMPLE:</td><td>25/02/2025</td><td>123456 (EXAMPLE)</td><td>101684</td>
              <td>BOX</td><td>DICLORAN TAB</td><td>kurang supply</td><td>4</td><td>bill 4 box, received 2 box</td>
            </tr>
            ${rowsHtml || '<tr><td colspan="9" style="text-align:center;padding:16px;">No stock discrepancies recorded.</td></tr>'}
          </tbody>
        </table>
        </body></html>`);
      if (typeof win.document.close === 'function') win.document.close();
    }

    if (resolvedBatchId) {
      recordHqReportExportAndMaybeAutoClose(resolvedBatchId, options).catch(() => {});
    }
    return { batchId: resolvedBatchId, discrepancyCount: discrepancyList.length };
  }

  // ─── UPLOAD CONFLICT SAFETY MODAL (WHEN UNFINISHED SHIPMENT STILL OPEN) ───────
  function promptUploadShipmentDecision(openBatchSummary, incomingInvoices = []) {
    if (typeof window !== 'undefined' && typeof window._pmgSsjUploadDecisionHandler === 'function') {
      return Promise.resolve(window._pmgSsjUploadDecisionHandler(openBatchSummary, incomingInvoices));
    }
    if (typeof document === 'undefined' || !document.body || typeof document.createElement !== 'function') {
      if (typeof confirm === 'function') {
        const startNew = confirm(
          `Current SSJ Shipment "${openBatchSummary?.title || ''}" still has ${(openBatchSummary?.pending || 0) + (openBatchSummary?.partial || 0)} unchecked item(s).\n\n` +
          `Press OK to CLOSE it and start a NEW shipment for these ${incomingInvoices.length} incoming invoice(s).\n` +
          `Press Cancel to ADD these invoices into the current open shipment.`
        );
        return Promise.resolve(startNew ? 'NEW' : 'MERGE');
      }
      return Promise.resolve('NEW');
    }

    return new Promise(resolve => {
      const existing = document.getElementById('ssjShipmentUploadDecisionModal');
      if (existing && existing.parentNode) existing.parentNode.removeChild(existing);

      const uncheckedCnt = (Number(openBatchSummary?.pending) || 0) + (Number(openBatchSummary?.partial) || 0);
      const checkedCnt = (Number(openBatchSummary?.tallied) || 0) + (Number(openBatchSummary?.notTally) || 0);
      const totalCnt = Number(openBatchSummary?.totalLines) || 0;

      const wrap = document.createElement('div');
      wrap.id = 'ssjShipmentUploadDecisionModal';
      wrap.className = 'fixed inset-0 z-[70] flex items-center justify-center bg-black/70 backdrop-blur-xs p-4';
      wrap.innerHTML = `
        <div class="bg-white rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden border border-slate-200">
          <div class="bg-gradient-to-r from-indigo-950 via-blue-950 to-slate-900 text-white px-5 py-4">
            <div class="flex items-center gap-2.5">
              <i class="fa-solid fa-boxes-packing text-amber-300 text-lg"></i>
              <div>
                <h3 class="font-extrabold text-sm">Unfinished SSJ Shipment Still Open</h3>
                <p class="text-[11px] text-blue-200">Prevent mixing old &amp; new invoices on teammates' phones</p>
              </div>
            </div>
          </div>
          <div class="p-5 space-y-3.5 text-xs text-slate-700">
            <div class="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 space-y-1">
              <div class="font-extrabold">${escHtml(openBatchSummary?.title || 'Current Open Shipment')}</div>
              <div>Progress: <b>${checkedCnt}/${totalCnt} SKUs checked</b> · <b class="text-rose-700">${uncheckedCnt} SKU(s) still unchecked</b></div>
            </div>
            <p class="leading-relaxed">
              You are uploading <b>${incomingInvoices.length} new SSJ invoice(s)</b>. How should the phone receiving app (<code class="text-indigo-700 font-bold">/receiving/</code>) handle them?
            </p>
            <div class="space-y-2 pt-1">
              <button type="button" data-choice="NEW" class="w-full p-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-left shadow transition cursor-pointer">
                <div class="font-extrabold text-xs flex items-center justify-between">
                  <span><i class="fa-solid fa-circle-check mr-1.5"></i>Close Old Shipment &amp; Start Fresh Shipment (Recommended)</span>
                </div>
                <div class="text-[11px] text-indigo-100 mt-0.5">Archives the old shipment to Hub history so teammates ONLY search these new incoming invoices.</div>
              </button>
              <button type="button" data-choice="MERGE" class="w-full p-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 text-left transition cursor-pointer">
                <div class="font-extrabold text-xs"><i class="fa-solid fa-layer-group mr-1.5 text-indigo-600"></i>Add to Current Open Shipment</div>
                <div class="text-[11px] text-slate-500 mt-0.5">Use only if these PDFs belong to the exact same delivery currently being unpacked.</div>
              </button>
            </div>
          </div>
        </div>
      `;

      const finish = (choice) => {
        if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
        resolve(choice);
      };
      wrap.querySelectorAll('button[data-choice]').forEach(btn => {
        btn.addEventListener('click', () => finish(btn.getAttribute('data-choice')));
      });
      document.body.appendChild(wrap);
    });
  }

  // ─── MANAGER HUB UI WIDGET (EMBEDDED INSIDE PMG HUB STOCK EXPIRY TAB) ─────────
  const STANDALONE_RECEIVING_APP_URL =
    (typeof window !== 'undefined' && window.PMG_STANDALONE_RECEIVING_URL) ||
    'https://pmg-ssj-receiving.vercel.app/receiving/';

  function getStandaloneReceivingUrl() {
    if (typeof window === 'undefined' || !window.location) return './receiving/';
    const host = String(window.location.hostname || '').toLowerCase();
    // Use dedicated standalone origin on GitHub Pages so Android Chrome installs SSJ Stock
    // as a 100% separate app alongside PMG Hub (avoids nested-scope & Chromium #572287931 WebAPK collision)
    if (host.endsWith('.github.io')) {
      return STANDALONE_RECEIVING_APP_URL;
    }
    const base = window.location.href.split('?')[0].split('#')[0].replace(/\/index\.html$/i, '').replace(/\/receiving\/?$/i, '').replace(/\/+$/, '');
    return `${base}/receiving/`;
  }

  function formatCloseReasonLabel(reason) {
    if (reason === 'AUTO_EXPORTED') return 'Auto-closed after 100% check + HQ Report export';
    if (reason === 'AUTO_NEW_UPLOAD') return 'Auto-closed when new incoming invoices uploaded';
    if (reason === 'LEGACY_MIGRATED') return 'Archived past shipment';
    return 'Closed manually by Manager';
  }

  function renderHubSummaryBanner() {
    const bar = typeof document !== 'undefined' ? document.getElementById('ssjReceivingHubBar') : null;
    if (!bar) return;

    const stats = getBatchStats(); // Strictly OPEN shipment only!
    const closedBatches = getClosedBatches();
    const openHqIssues = getOpenHqIssues();
    const recUrl = getStandaloneReceivingUrl();

    if (!stats.batchId || stats.totalLines === 0) {
      const hasHistory = closedBatches.length > 0;
      bar.innerHTML = `
        <div class="bg-gradient-to-r from-indigo-950 via-blue-950 to-slate-900 text-white rounded-xl p-4 mb-5 border border-indigo-700/60 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div class="flex items-start gap-3">
            <div class="w-10 h-10 rounded-xl bg-indigo-500/20 border border-indigo-400/40 flex items-center justify-center text-indigo-300 shrink-0 mt-0.5">
              <i class="fa-solid fa-boxes-packing text-lg"></i>
            </div>
            <div>
              <div class="flex items-center gap-2 flex-wrap">
                <h3 class="text-sm font-extrabold text-white">SSJ Weekly Invoice Stock Receiving &amp; Phone Tally Checker</h3>
                <span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-500/20 text-teal-200 border border-teal-400/40">Current Shipment Only</span>
                ${hasHistory ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-700 text-slate-200 border border-slate-500/50"><i class="fa-solid fa-lock mr-1"></i>Phones Cleared (${closedBatches.length} Archived)</span>` : ''}
              </div>
              <p class="text-xs text-blue-200/90 mt-0.5 leading-relaxed">
                ${hasHistory
                  ? 'Previous SSJ shipment is closed — teammates cannot search old invoices on their phones. Drop your next incoming SSJ Invoice PDFs below to open a fresh shipment!'
                  : 'Drop your 8–10 pre-ready SSJ Invoice PDFs below once — they auto-file to OneDrive, add expiries here, and publish all SKUs to your teammates\' phone checker (<code class="text-amber-300">/receiving/</code>).'}
              </p>
            </div>
          </div>
          <div class="flex items-center gap-2 flex-wrap shrink-0">
            ${openHqIssues.length > 0 ? `
              <button type="button" onclick="window.pmgSsjReceiving.openHubReportModal('hq_issues')" class="px-3 py-2 bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold rounded-lg shadow transition flex items-center gap-1.5 cursor-pointer">
                <i class="fa-solid fa-triangle-exclamation"></i> Open HQ Issues (${openHqIssues.length})
              </button>
            ` : ''}
            ${hasHistory ? `
              <button type="button" onclick="window.pmgSsjReceiving.openHubReportModal('shipment')" class="px-3 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold rounded-lg shadow transition flex items-center gap-1.5 cursor-pointer">
                <i class="fa-solid fa-clock-rotate-left"></i> Shipment History (${closedBatches.length})
              </button>
            ` : ''}
            <button type="button" onclick="window.pmgSsjReceiving.syncAndRefreshHub(true)" class="px-3 py-2 bg-white/10 hover:bg-white/20 text-white text-xs font-bold rounded-lg border border-white/20 transition flex items-center gap-1.5 cursor-pointer">
              <i class="fa-solid fa-cloud-arrow-down text-sky-300"></i> Pull Phone Updates
            </button>
            <button type="button" onclick="window.pmgSsjReceiving.copyReceivingLinkForTeammates()" class="px-3 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-lg shadow transition flex items-center gap-1.5 cursor-pointer">
              <i class="fa-brands fa-whatsapp"></i> Copy Phone Link
            </button>
            <a href="${escHtml(recUrl)}" target="_blank" rel="noopener" class="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-lg shadow transition flex items-center gap-1.5">
              <i class="fa-solid fa-mobile-screen-button"></i> Open /receiving/
            </a>
          </div>
        </div>
      `;
      return;
    }

    const checkerChips = stats.checkerLeaderboard.length
      ? stats.checkerLeaderboard.map(c => `<span class="px-2 py-0.5 rounded-full bg-white/10 border border-white/15 text-[11px] font-bold text-teal-200"><i class="fa-solid fa-user-check mr-1 text-teal-300"></i>${escHtml(c.name)}: ${c.skuCount}</span>`).join('')
      : '<span class="text-[11px] text-blue-300 italic">Waiting for teammates to start checking cartons on their phones…</span>';

    bar.innerHTML = `
      <div class="bg-gradient-to-r from-indigo-950 via-blue-950 to-slate-900 text-white rounded-xl p-4 mb-5 border border-indigo-700/60 shadow-sm space-y-3">
        <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div class="space-y-1">
            <div class="flex items-center gap-2 flex-wrap">
              <span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-500/25 text-emerald-200 border border-emerald-400/50">
                <span class="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span> OPEN ON PHONES
              </span>
              <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-indigo-500/30 text-indigo-200 border border-indigo-400/40">
                <i class="fa-solid fa-boxes-packing"></i> ${escHtml(stats.title)}
              </span>
              <span class="text-xs font-bold text-teal-300 bg-teal-500/15 border border-teal-400/30 px-2.5 py-0.5 rounded-full">
                ${stats.invoiceCount} SSJ Invoice${stats.invoiceCount === 1 ? '' : 's'} · ${stats.totalLines} SKUs
              </span>
              <span class="text-xs font-mono font-extrabold ${stats.progressPct === 100 ? 'text-emerald-300' : 'text-amber-300'}">
                ${stats.progressPct}% Checked
              </span>
            </div>
            <div class="flex items-center gap-2 flex-wrap pt-0.5">
              <span class="text-[11px] text-blue-200 font-semibold">Checkers:</span>
              ${checkerChips}
            </div>
          </div>

          <div class="flex items-center gap-2 flex-wrap">
            <div class="bg-black/30 px-3 py-1.5 rounded-lg border border-white/10 flex items-center gap-3 text-xs">
              <div><span class="text-slate-400 text-[10px] block">Tallied ✓</span><span class="font-extrabold text-emerald-300">${stats.tallied}</span></div>
              <div class="h-5 w-px bg-white/15"></div>
              <div><span class="text-slate-400 text-[10px] block">Multi-Box</span><span class="font-extrabold text-amber-300">${stats.partial}</span></div>
              <div class="h-5 w-px bg-white/15"></div>
              <div><span class="text-slate-400 text-[10px] block">Not Tally</span><span class="font-extrabold ${stats.notTally > 0 ? 'text-rose-400' : 'text-slate-300'}">${stats.notTally}</span></div>
              <div class="h-5 w-px bg-white/15"></div>
              <div><span class="text-slate-400 text-[10px] block">Pending</span><span class="font-extrabold text-white">${stats.pending}</span></div>
            </div>

            <button type="button" onclick="window.pmgSsjReceiving.syncAndRefreshHub(true)" class="px-3 py-2 bg-white/10 hover:bg-white/20 text-white text-xs font-bold rounded-lg border border-white/20 transition flex items-center gap-1.5 cursor-pointer" title="Pull latest taps & expiry updates from teammates' phones">
              <i class="fa-solid fa-arrows-rotate text-sky-300"></i> Sync Phones
            </button>
            <button type="button" onclick="window.pmgSsjReceiving.openHubReportModal('shipment', '${escHtml(stats.batchId)}')" class="px-3 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold rounded-lg shadow transition flex items-center gap-1.5 cursor-pointer">
              <i class="fa-solid fa-clipboard-user"></i> Checker Report (${stats.notTally} Issue${stats.notTally === 1 ? '' : 's'})
            </button>
            ${openHqIssues.length > 0 ? `
              <button type="button" onclick="window.pmgSsjReceiving.openHubReportModal('hq_issues')" class="px-2.5 py-2 bg-rose-950/90 hover:bg-rose-900 text-rose-200 border border-rose-400/40 text-xs font-extrabold rounded-lg transition flex items-center gap-1 cursor-pointer" title="Unresolved HQ discrepancies from past closed shipments">
                <i class="fa-solid fa-clock-rotate-left"></i> HQ Follow-Up (${openHqIssues.length})
              </button>
            ` : ''}
            <button type="button" onclick="window.pmgSsjReceiving.exportHqStockProblemExcel({ batchId: '${escHtml(stats.batchId)}' })" class="px-3 py-2 bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold rounded-lg shadow transition flex items-center gap-1.5 cursor-pointer" title="Download official HQ STOCK PROBLEM - DD.MM.YYYY.xlsx (auto-closes shipment if 100% checked)">
              <i class="fa-solid fa-file-excel"></i> HQ STOCK PROBLEM (.xlsx)
            </button>
            <div class="inline-flex items-center rounded-lg overflow-hidden shadow border border-teal-400/40">
              <button type="button" onclick="window.pmgSsjReceiving.openHubReportModal('barcode_queue', '${escHtml(stats.batchId)}')" class="px-3 py-2 bg-teal-600 hover:bg-teal-500 text-white text-xs font-extrabold transition flex items-center gap-1.5 cursor-pointer" title="View, edit qty, or untoggle all SKUs queued for Xilnex Barcode Printing">
                <i class="fa-solid fa-barcode"></i> Barcode List (${getBarcodePrintQueue(stats.batchId).length})
              </button>
              <button type="button" onclick="window.pmgSsjReceiving.exportXilnexBarcodePrintCsv('${escHtml(stats.batchId)}')" class="px-2.5 py-2 bg-teal-800 hover:bg-teal-700 text-teal-100 border-l border-teal-400/30 text-xs font-extrabold transition flex items-center gap-1 cursor-pointer" title="Download accumulated teammate barcode toggles in exact Xilnex CSV format">
                <i class="fa-solid fa-download text-[10px]"></i> CSV
              </button>
            </div>
            <button type="button" onclick="window.pmgSsjReceiving.loadReceivingArchiveFromCloud()" class="px-2.5 py-2 bg-slate-700 hover:bg-slate-600 text-slate-100 border border-white/20 text-xs font-bold rounded-lg transition flex items-center gap-1 cursor-pointer" title="Load closed SSJ shipments from Archive on demand">
              <i class="fa-solid fa-box-archive text-amber-300"></i> Archive
            </button>
            <button type="button" onclick="window.pmgSsjReceiving.closeShipmentFromHubPrompt('${escHtml(stats.batchId)}')" class="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-100 border border-white/20 text-xs font-extrabold rounded-lg transition flex items-center gap-1.5 cursor-pointer" title="Close this shipment so phones clear & next upload starts a new shipment">
              <i class="fa-solid fa-lock text-amber-300"></i> Close Shipment
            </button>
            <button type="button" onclick="window.pmgSsjReceiving.copyReceivingLinkForTeammates()" class="px-2.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-lg shadow transition flex items-center gap-1 cursor-pointer" title="Copy /receiving/ phone link for WhatsApp group">
              <i class="fa-brands fa-whatsapp"></i> Link
            </button>
            <a href="${escHtml(recUrl)}" target="_blank" rel="noopener" class="px-3 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-lg shadow transition flex items-center gap-1.5">
              <i class="fa-solid fa-arrow-up-right-from-square text-[11px]"></i> /receiving/
            </a>
          </div>
        </div>
      </div>
    `;
  }

  async function syncAndRefreshHub(showToastMsg) {
    await syncWithCloud({ push: false });
    renderHubSummaryBanner();
    const modal = typeof document !== 'undefined' ? document.getElementById('ssjReceivingHubReportModal') : null;
    if (modal && modal.classList && !modal.classList.contains('hidden')) {
      renderHubReportModalBody();
    }
    if (showToastMsg && typeof window !== 'undefined' && typeof window.showExpiryToast === 'function') {
      const st = getBatchStats();
      if (st.batchId) {
        window.showExpiryToast(`✅ Synced phone checks! ${st.tallied}/${st.totalLines} tallied · ${st.notTally} discrepancy item(s).`);
      } else {
        window.showExpiryToast(`✅ Synced SSJ Receiving vault! No open shipment active on phones.`);
      }
    }
  }

  function copyReceivingLinkForTeammates() {
    const url = getStandaloneReceivingUrl();
    const st = getBatchStats();
    const msg = `📦 *PMG Kota Sentosa — SSJ Stock Receiving Checker*\n${st.batchId ? `${st.title} (${st.invoiceCount} Invoices · ${st.totalLines} SKUs)\n` : ''}Open on your phone & sign in with your PMG Staff username/password:\n${url}`;
    if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(msg).then(() => {
        if (typeof window !== 'undefined' && typeof window.showExpiryToast === 'function') {
          window.showExpiryToast('📋 Copied /receiving/ phone link & WhatsApp message!');
        } else if (typeof alert === 'function') {
          alert('Copied /receiving/ link to clipboard!');
        }
      }).catch(() => { if (typeof prompt === 'function') prompt('Copy this link for your teammates:', url); });
    } else if (typeof prompt === 'function') {
      prompt('Copy this link for your teammates:', url);
    }
  }

  function resolveHubViewingBatch(vault) {
    const v = vault || loadLocalVault();
    if (_hubViewingBatchId && v.batches?.[_hubViewingBatchId]) {
      return v.batches[_hubViewingBatchId];
    }
    const open = getOpenBatch(v);
    if (open) {
      _hubViewingBatchId = open.batchId;
      return open;
    }
    const sorted = sortBatchesNewestFirst(v.batches);
    if (sorted.length > 0) {
      _hubViewingBatchId = sorted[0].batchId;
      return sorted[0];
    }
    _hubViewingBatchId = '';
    return null;
  }

  function openHubReportModal(initialTab, batchId) {
    const modal = typeof document !== 'undefined' ? document.getElementById('ssjReceivingHubReportModal') : null;
    if (!modal) return;
    if (initialTab === 'hq_issues' || initialTab === 'shipment' || initialTab === 'barcode_queue') {
      _hubModalActiveTab = initialTab;
    }
    if (batchId) {
      _hubViewingBatchId = batchId;
    } else if (!_hubViewingBatchId) {
      resolveHubViewingBatch();
    }
    modal.classList.remove('hidden');
    syncWithCloud({ push: false }).then(() => renderHubReportModalBody()).catch(() => {});
    renderHubReportModalBody();
  }

  function closeHubReportModal() {
    const modal = typeof document !== 'undefined' ? document.getElementById('ssjReceivingHubReportModal') : null;
    if (modal) modal.classList.add('hidden');
  }

  function setHubModalTab(tabName) {
    _hubModalActiveTab = (tabName === 'hq_issues' || tabName === 'barcode_queue') ? tabName : 'shipment';
    renderHubReportModalBody();
  }

  function toggleShowResolvedHqIssues() {
    _hubShowResolvedHqIssues = !_hubShowResolvedHqIssues;
    renderHubReportModalBody();
  }

  async function closeShipmentFromHubPrompt(batchId) {
    const vault = loadLocalVault();
    const targetId = batchId || getOpenBatchId(vault);
    const batch = targetId ? vault.batches?.[targetId] : null;
    if (!batch || batch.status === 'CLOSED') return;

    const st = getBatchStats(targetId);
    const unchecked = st.pending + st.partial;
    const msg = unchecked > 0
      ? `Close "${st.title}" now?\n\n⚠️ Note: ${unchecked} SKU(s) are still Pending/Partial.\nClosing removes this shipment from teammates' phones so your next SSJ PDF upload starts a clean new shipment.`
      : `Close "${st.title}" (${st.tallied} Tallied · ${st.notTally} Not Tally)?\n\nTeammate phones will be cleared for your next incoming SSJ invoices, and this shipment remains accessible here in Hub Shipment History.`;

    if (typeof confirm === 'function' && !confirm(msg)) return;

    await closeBatchManually(targetId, { reason: 'MANUAL' });
    _hubViewingBatchId = targetId;
    renderHubSummaryBanner();
    renderHubReportModalBody();
    if (typeof window !== 'undefined' && typeof window.showExpiryToast === 'function') {
      window.showExpiryToast('🔒 Shipment closed! Teammate phones cleared for next incoming SSJ invoices.');
    }
  }

  async function reopenShipmentFromHubPrompt(batchId) {
    if (!batchId) return;
    const openNow = getOpenBatch();
    const warnExtra = openNow && openNow.batchId !== batchId
      ? `\n\nNote: "${openNow.title}" is currently OPEN. Reopening an older shipment is only for administrative correction.`
      : `\n\nNote: While reopened, its SKUs will become active on teammates' phones again until closed.`;
    if (typeof confirm === 'function' && !confirm(`Reopen this closed SSJ shipment?${warnExtra}`)) return;

    const res = await reopenBatch(batchId);
    if (!res.success && typeof alert === 'function') {
      alert(res.message || 'Unable to reopen shipment.');
      return;
    }
    renderHubSummaryBanner();
    renderHubReportModalBody();
    if (typeof window !== 'undefined' && typeof window.showExpiryToast === 'function') {
      window.showExpiryToast('🔓 Shipment reopened.');
    }
  }

  async function resolveHqIssueFromHubPrompt(batchId, lineId) {
    let note = '';
    if (typeof prompt === 'function') {
      const ans = prompt('Optional HQ Resolution Note (e.g. "CN #90122 received" or "Replaced in next SSJ delivery"):', '');
      if (ans === null) return;
      note = ans;
    }
    await resolveHqIssue(batchId, lineId, { note });
    renderHubSummaryBanner();
    renderHubReportModalBody();
    if (typeof window !== 'undefined' && typeof window.showExpiryToast === 'function') {
      window.showExpiryToast('✅ Marked HQ stock discrepancy as resolved!');
    }
  }

  async function unresolveHqIssueFromHub(batchId, lineId) {
    await reopenHqIssue(batchId, lineId);
    renderHubSummaryBanner();
    renderHubReportModalBody();
  }

  async function startNewReceivingBatchPrompt() {
    const open = getOpenBatch();
    if (open) {
      if (typeof confirm === 'function' && !confirm(`Close current open shipment "${open.title}" so your next SSJ invoice upload starts a brand-new shipment? (History & HQ reports stay archived in Hub)`)) {
        return;
      }
      await closeBatchManually(open.batchId, { reason: 'MANUAL' });
      _hubViewingBatchId = open.batchId;
      renderHubSummaryBanner();
      renderHubReportModalBody();
      if (typeof window !== 'undefined' && typeof window.showExpiryToast === 'function') {
        window.showExpiryToast('🔒 Current shipment closed! Upload your new SSJ PDFs to open the new shipment.');
      }
      return;
    }
    if (typeof window !== 'undefined' && typeof window.showExpiryToast === 'function') {
      window.showExpiryToast('✨ Ready! No open shipment on phones — upload your new SSJ Invoice PDFs to start a fresh shipment.');
    }
  }

  // Selecting a batch in Hub Report Modal only switches manager's inspection view (NEVER mutates cloud activeBatchId!)
  function switchActiveBatch(batchId) {
    const vault = loadLocalVault();
    if (batchId === '__ALL__') {
      _hubViewingBatchId = '__ALL__';
      _hubModalActiveTab = 'shipment';
      renderHubReportModalBody();
      return;
    }
    if (!batchId || !vault.batches?.[batchId]) return;
    _hubViewingBatchId = batchId;
    _hubModalActiveTab = 'shipment';
    renderHubReportModalBody();
  }

  async function removeInvoiceFromHubPrompt(batchId, invoiceNo) {
    const vault = loadLocalVault();
    const batch = batchId ? vault.batches?.[batchId] : null;
    const cleanInvNo = String(invoiceNo || '').trim().toUpperCase();
    if (!batch || !cleanInvNo) return;

    const lineCount = (batch.items || []).filter(
      it => String(it?.invoiceNo || '').trim().toUpperCase() === cleanInvNo
    ).length;
    const msg = `Remove Invoice #${cleanInvNo} (${lineCount} SKU${lineCount === 1 ? '' : 's'}) from "${batch.title || batch.batchId}"?\n\n` +
      `• This will also remove #${cleanInvNo} from teammates' /receiving/ phones on sync.\n` +
      `• You can immediately re-upload the corrected PDF afterwards.\n` +
      `• Your OneDrive archive file is NOT deleted.`;
    if (typeof confirm === 'function' && !confirm(msg)) return;

    const res = await removeInvoiceFromShipment(batchId, cleanInvNo);
    renderHubSummaryBanner();
    renderHubReportModalBody();
    if (res.success && typeof window !== 'undefined' && typeof window.showExpiryToast === 'function') {
      window.showExpiryToast(
        `🗑️ Removed Invoice #${cleanInvNo} (${res.removedLines} SKU${res.removedLines === 1 ? '' : 's'}) from SSJ Stock Receiving & synced to phones!`,
        6000
      );
    }
  }

  function clearHubReportSearch() {
    const input = typeof document !== 'undefined' ? document.getElementById('ssjHubReportSearch') : null;
    if (input) input.value = '';
    renderHubReportModalBody();
  }

  function filterHubByInvoiceNo(invoiceNo) {
    const input = typeof document !== 'undefined' ? document.getElementById('ssjHubReportSearch') : null;
    if (input) input.value = String(invoiceNo || '').trim();
    _hubModalActiveTab = 'shipment';
    renderHubReportModalBody();
  }

  /**
   * Manager-only cross-shipment search across ALL OPEN and CLOSED SSJ receiving history.
   * Normalizes invoice queries like "#452510", "INV 452510", "INV#452510", or "452510"
   * so any historical invoice can be located instantly without hunting through shipments.
   * (Teammate phone search remains strictly isolated to searchOpenShipmentItems()!)
   */
  function searchHubHistoryInvoices(query = '', options = {}) {
    const vault = options.vault || loadLocalVault();
    const sortedBatches = sortBatchesNewestFirst(vault.batches);
    const rawQ = String(query || '').trim();
    // Normalize common invoice prefixes ("INV #452510", "#452510", "Invoice 452510") -> "452510"
    const normalizedQ = rawQ.replace(/^(?:inv(?:oice)?\s*#?\s*|#\s*)/i, '').trim().toLowerCase();
    const tokens = normalizedQ ? normalizedQ.split(/\s+/).filter(Boolean) : [];
    const filterStatus = options.status || 'all';
    const filterChecker = options.checker || 'all';
    const requestedBatchId = options.batchId || '';

    // Whenever the manager enters a search query OR chooses "__ALL__", search across ALL shipments (OPEN + CLOSED history)
    const searchAll = Boolean(normalizedQ) || requestedBatchId === '__ALL__';
    let targetBatches = [];
    if (searchAll) {
      targetBatches = sortedBatches;
    } else if (requestedBatchId && vault.batches?.[requestedBatchId]) {
      targetBatches = [vault.batches[requestedBatchId]];
    } else {
      const single = resolveHubViewingBatch(vault);
      if (single) targetBatches = [single];
    }

    const rows = [];
    const matchedBatchIds = new Set();
    const invoiceMap = new Map();

    for (const b of targetBatches) {
      const bItems = Array.isArray(b?.items) ? b.items : [];
      for (const it of bItems) {
        if (!it) continue;
        if (filterStatus === 'discrepancy' && it.status !== 'NOT_TALLY' && it.status !== 'PARTIAL') continue;
        if (filterStatus !== 'all' && filterStatus !== 'discrepancy' && it.status !== filterStatus) continue;
        if (filterChecker !== 'all') {
          const summary = `${it.checkedBySummary || ''} ${it.lastCheckedBy || ''}`;
          if (!summary.includes(filterChecker)) continue;
        }
        if (tokens.length > 0) {
          const invClean = String(it.invoiceNo || '').trim().toLowerCase();
          const hay = `${invClean} #${invClean} inv${invClean} ${it.invoiceDate || ''} ${it.itemCode || ''} ${it.itemDescription || ''} ${it.batchNumber || ''} ${it.checkedBySummary || ''} ${it.lastCheckedBy || ''} ${b.title || ''} ${b.batchId || ''}`.toLowerCase();
          const allMatch = tokens.every(tok => {
            const cleanTok = tok.replace(/^#/, '');
            return hay.includes(tok) || (cleanTok && hay.includes(cleanTok));
          });
          if (!allMatch) continue;
        }
        matchedBatchIds.add(b.batchId);
        const invKey = `${b.batchId}::${it.invoiceNo || ''}`;
        if (!invoiceMap.has(invKey)) {
          invoiceMap.set(invKey, {
            batchId: b.batchId,
            shipmentTitle: b.title || b.batchId,
            shipmentStatus: b.status || 'OPEN',
            invoiceNo: it.invoiceNo || '',
            invoiceDate: it.invoiceDate || '',
            total: 0,
            tallied: 0,
            notTally: 0,
            pending: 0
          });
        }
        const invStat = invoiceMap.get(invKey);
        invStat.total++;
        if (it.status === 'TALLIED') invStat.tallied++;
        else if (it.status === 'NOT_TALLY' || it.status === 'PARTIAL') invStat.notTally++;
        else invStat.pending++;

        rows.push({
          ...it,
          _batchId: b.batchId,
          _shipmentTitle: b.title || b.batchId,
          _shipmentStatus: b.status || 'OPEN',
          _closedAt: b.closedAt || '',
          _closeReason: b.closeReason || ''
        });
      }
    }

    return {
      rows,
      query: rawQ,
      normalizedQuery: normalizedQ,
      isCrossShipmentSearch: searchAll,
      totalBatchesSearched: targetBatches.length,
      matchedBatchCount: matchedBatchIds.size,
      matchedInvoices: Array.from(invoiceMap.values())
    };
  }

  async function hubToggleBarcodeOff(lineId) {
    await toggleBarcodePrint(lineId, false);
    renderHubSummaryBanner();
    renderHubReportModalBody();
  }

  async function hubUpdateBarcodeQty(lineId, qtyVal) {
    const q = String(qtyVal === null || qtyVal === undefined ? '' : qtyVal).trim();
    await toggleBarcodePrint(lineId, true, undefined, q === '' ? '' : Number(q));
    renderHubSummaryBanner();
    renderHubReportModalBody();
  }

  function renderHubBarcodeQueueView(batch, searchQRaw = '') {
    const targetBatch = batch || getOpenBatch();
    if (!targetBatch || !Array.isArray(targetBatch.items)) {
      return `<div class="text-center py-12 text-slate-400 text-sm">No active SSJ shipment loaded yet.</div>`;
    }
    const allQueued = targetBatch.items.filter(it => it && it.barcodePrintEnabled);
    const normQ = String(searchQRaw || '').trim().toLowerCase();
    const queued = !normQ ? allQueued : allQueued.filter(it => {
      const code = String(it.barcodePrintUom || getBilledItemCodeWithUom(it) || '').toLowerCase();
      const hay = `${it.invoiceNo || ''} ${it.itemCode || ''} ${code} ${it.itemDescription || ''} ${it.barcodePrintToggledBy || ''}`.toLowerCase();
      return hay.includes(normQ);
    });

    const rowsHtml = queued.map(it => {
      const printCode = (it.barcodePrintUom && String(it.barcodePrintUom).includes('-'))
        ? String(it.barcodePrintUom).trim()
        : getBilledItemCodeWithUom(it);
      const printQty = (it.barcodePrintQty !== undefined && it.barcodePrintQty !== null) ? it.barcodePrintQty : '';
      const invDate = formatCleanDisplayDate(it.invoiceDate);
      return `
        <tr class="border-b border-slate-100 hover:bg-teal-50/40">
          <td class="py-2.5 px-3 font-mono text-[11px] font-bold text-slate-700 whitespace-nowrap">#${escHtml(it.invoiceNo)}${invDate ? `<div class="text-[10px] text-slate-400 font-normal">${escHtml(invDate)}</div>` : ''}</td>
          <td class="py-2.5 px-3 font-mono text-xs font-extrabold text-teal-900 whitespace-nowrap">${escHtml(printCode)}</td>
          <td class="py-2.5 px-3 text-xs font-semibold text-slate-800">${escHtml(it.itemDescription)}</td>
          <td class="py-2.5 px-3 text-center text-xs font-bold text-slate-600 whitespace-nowrap">${escHtml(it.invoicedQty)} ${escHtml(it.uom || '')}</td>
          <td class="py-2.5 px-3 text-center whitespace-nowrap">
            <input type="number" min="0" inputmode="numeric" value="${escHtml(printQty)}" placeholder="Qty"
              onchange="window.pmgSsjReceiving.hubUpdateBarcodeQty('${escHtml(it.lineId)}', this.value)"
              class="w-16 text-center text-xs font-black px-1.5 py-1 rounded-lg border border-teal-300 bg-white text-slate-900">
          </td>
          <td class="py-2.5 px-3 text-[11px] text-slate-600 whitespace-nowrap">${escHtml(it.barcodePrintToggledBy || '—')}</td>
          <td class="py-2.5 px-3 text-right whitespace-nowrap">
            <button type="button" onclick="window.pmgSsjReceiving.hubToggleBarcodeOff('${escHtml(it.lineId)}')"
              class="px-2 py-1 rounded-md bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-bold cursor-pointer" title="Remove from barcode print queue">
              Off
            </button>
          </td>
        </tr>
      `;
    }).join('');

    return `
      <div class="space-y-3">
        <div class="p-3.5 rounded-xl bg-teal-50 border border-teal-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div>
            <div class="font-extrabold text-teal-950 flex items-center gap-1.5">
              <i class="fa-solid fa-barcode text-teal-600"></i>
              Xilnex Barcode Print Queue (${allQueued.length} SKU${allQueued.length === 1 ? '' : 's'})${normQ ? ` · Filtered: ${queued.length} match(es)` : ''}
            </div>
            <div class="text-[11px] text-teal-800 mt-0.5">
              Accumulated live from teammates' phones in <b>${escHtml(targetBatch.title || targetBatch.batchId)}</b>. Edit quantities or tap <b>Off</b> to remove before exporting.
            </div>
          </div>
          <button type="button" onclick="window.pmgSsjReceiving.exportXilnexBarcodePrintCsv('${escHtml(targetBatch.batchId)}')"
            class="px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-extrabold shadow-xs flex items-center gap-1.5 whitespace-nowrap cursor-pointer">
            <i class="fa-solid fa-download"></i> Download Xilnex Barcode CSV (${allQueued.length})
          </button>
        </div>

        ${queued.length === 0 ? `
          <div class="text-center py-10 bg-white rounded-xl border border-slate-200 text-xs text-slate-500">
            ${allQueued.length === 0
              ? 'No SKUs are toggled ON for barcode printing in this shipment yet. Toggle <b>Print Barcode</b> on any item in the phone Receiving app!'
              : `No queued barcode item matches <b>${escHtml(searchQRaw)}</b>.`}
          </div>
        ` : `
          <div class="overflow-x-auto bg-white rounded-xl border border-slate-200 shadow-2xs">
            <table class="w-full text-left border-collapse">
              <thead>
                <tr class="bg-slate-50 border-b border-slate-200 text-[10px] font-extrabold text-slate-500 uppercase tracking-wide">
                  <th class="py-2 px-3">Invoice</th>
                  <th class="py-2 px-3">Item Code + UOM (Col C)</th>
                  <th class="py-2 px-3">Description</th>
                  <th class="py-2 px-3 text-center">Billed</th>
                  <th class="py-2 px-3 text-center">Print Qty (Col D)</th>
                  <th class="py-2 px-3">Toggled By</th>
                  <th class="py-2 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody>${rowsHtml}</tbody>
            </table>
          </div>
        `}
      </div>
    `;
  }

  function renderHubOpenHqIssuesView(searchQRaw = '') {
    const allIssues = getOpenHqIssues({ includeResolved: _hubShowResolvedHqIssues });
    const unresolvedCount = getOpenHqIssues({ includeResolved: false }).length;
    const normQ = String(searchQRaw || '').trim().replace(/^(?:inv(?:oice)?\s*#?\s*|#\s*)/i, '').trim().toLowerCase();
    const tokens = normQ ? normQ.split(/\s+/).filter(Boolean) : [];
    const issues = tokens.length === 0 ? allIssues : allIssues.filter(iss => {
      const invClean = String(iss.invoiceNo || '').trim().toLowerCase();
      const hay = `${invClean} #${invClean} ${iss.itemCode || ''} ${iss.itemDescription || ''} ${iss.shipmentTitle || ''} ${iss.checkedBySummary || ''} ${iss.remark || ''}`.toLowerCase();
      return tokens.every(tok => hay.includes(tok) || hay.includes(tok.replace(/^#/, '')));
    });

    return `
      <div class="space-y-3">
        <div class="p-3.5 rounded-xl bg-rose-50 border border-rose-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div>
            <div class="font-extrabold text-rose-950 flex items-center gap-1.5">
              <i class="fa-solid fa-clipboard-check text-rose-600"></i>
              Open HQ Stock Discrepancy Follow-Ups (${unresolvedCount} Pending HQ Reply / CN)${normQ ? ` · Filtered: ${issues.length} match(es)` : ''}
            </div>
            <p class="text-[11px] text-rose-800 mt-0.5">
              These Not-Tally items come from <b>closed past shipments</b>. They NEVER appear in teammates' phone search for new shipments, and stay here until HQ issues a Credit Note or replacement stock.
            </p>
          </div>
          <label class="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 cursor-pointer shrink-0">
            <input type="checkbox" ${_hubShowResolvedHqIssues ? 'checked' : ''} onchange="window.pmgSsjReceiving.toggleShowResolvedHqIssues()" class="rounded border-slate-300">
            <span>Show Resolved History</span>
          </label>
        </div>

        ${issues.length === 0 ? `
          <div class="text-center py-12 bg-slate-50 rounded-xl border border-slate-200 text-slate-500 text-xs font-semibold">
            <i class="fa-solid fa-circle-check text-emerald-500 text-2xl mb-2 block"></i>
            ${normQ ? `No HQ discrepancy issues matching "${escHtml(searchQRaw)}".` : 'No pending HQ discrepancy follow-ups from closed shipments!'}
          </div>
        ` : `
          <div class="overflow-x-auto border border-slate-200 rounded-xl">
            <table class="w-full text-left text-xs border-collapse">
              <thead class="bg-slate-100 text-slate-700 font-bold uppercase border-b border-slate-200">
                <tr>
                  <th class="p-2.5">Closed Shipment</th>
                  <th class="p-2.5">Invoice</th>
                  <th class="p-2.5">Code</th>
                  <th class="p-2.5">Product Description</th>
                  <th class="p-2.5 text-center">Billed</th>
                  <th class="p-2.5 text-center">Received</th>
                  <th class="p-2.5">HQ Remark</th>
                  <th class="p-2.5">Checker</th>
                  <th class="p-2.5 text-right">HQ Follow-Up</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100">
                ${issues.map(iss => `
                  <tr class="${iss.isResolved ? 'bg-emerald-50/30 opacity-75' : 'bg-white hover:bg-rose-50/30'}">
                    <td class="p-2.5">
                      <button type="button" onclick="window.pmgSsjReceiving.switchActiveBatch('${escHtml(iss.batchId)}')" class="font-bold text-indigo-700 hover:underline text-left cursor-pointer">
                        ${escHtml(iss.shipmentTitle)}
                      </button>
                      ${iss.closedAt ? `<div class="text-[10px] text-slate-400">Closed ${new Date(iss.closedAt).toLocaleDateString('en-MY')}</div>` : ''}
                    </td>
                    <td class="p-2.5 font-mono font-bold text-indigo-950">#${escHtml(iss.invoiceNo)}</td>
                    <td class="p-2.5 font-mono font-bold text-slate-700">${escHtml(iss.itemCode)}</td>
                    <td class="p-2.5 font-semibold text-slate-900">${escHtml(iss.itemDescription)}</td>
                    <td class="p-2.5 text-center font-bold">${iss.invoicedQty} ${escHtml(iss.uom)}</td>
                    <td class="p-2.5 text-center font-extrabold text-rose-700">${iss.physicalQty} ${escHtml(iss.uom)}</td>
                    <td class="p-2.5 font-mono text-[11px] text-rose-900">${escHtml(iss.remark)}</td>
                    <td class="p-2.5 text-slate-600 font-semibold">${escHtml(iss.checkedBySummary || '—')}</td>
                    <td class="p-2.5 text-right">
                      ${iss.isResolved ? `
                        <div class="space-y-0.5">
                          <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-extrabold text-[11px]">
                            <i class="fa-solid fa-check"></i> HQ Resolved
                          </span>
                          ${iss.hqResolutionNote ? `<div class="text-[10px] text-slate-600">${escHtml(iss.hqResolutionNote)}</div>` : ''}
                          <button type="button" onclick="window.pmgSsjReceiving.unresolveHqIssueFromHub('${escHtml(iss.batchId)}', '${escHtml(iss.lineId)}')" class="text-[10px] text-slate-400 hover:text-rose-600 underline cursor-pointer">Undo</button>
                        </div>
                      ` : `
                        <button type="button" onclick="window.pmgSsjReceiving.resolveHqIssueFromHubPrompt('${escHtml(iss.batchId)}', '${escHtml(iss.lineId)}')" class="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-[11px] shadow-2xs cursor-pointer">
                          <i class="fa-solid fa-check mr-1"></i>HQ Resolved
                        </button>
                      `}
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        `}
      </div>
    `;
  }

  function renderHubReportModalBody() {
    const body = typeof document !== 'undefined' ? document.getElementById('ssjReceivingHubReportBody') : null;
    if (!body) return;

    const vault = loadLocalVault();
    const sortedBatches = sortBatchesNewestFirst(vault.batches);
    const isViewingAll = _hubViewingBatchId === '__ALL__';
    const batch = isViewingAll ? null : resolveHubViewingBatch(vault);
    const stats = batch ? getBatchStats(batch.batchId) : getBatchStats();
    const openHqIssuesCount = getOpenHqIssues().length;

    const totalInvoicesAll = sortedBatches.reduce((sum, b) => {
      const invs = new Set((b.items || []).map(it => it?.invoiceNo).filter(Boolean));
      return sum + invs.size;
    }, 0);

    const batchSelectEl = document.getElementById('ssjHubBatchSelect');
    if (batchSelectEl) {
      if (sortedBatches.length === 0) {
        batchSelectEl.innerHTML = `<option value="">No Shipments Yet</option>`;
      } else {
        const allOpt = `<option value="__ALL__" ${isViewingAll ? 'selected' : ''}>🌐 All Shipments &amp; History (${sortedBatches.length} Shipments · ${totalInvoicesAll} Inv)</option>`;
        batchSelectEl.innerHTML = allOpt + sortedBatches.map(b => {
          const tag = b.status === 'CLOSED' ? '🔒 [CLOSED]' : '🟢 [OPEN — Phones]';
          return `<option value="${escHtml(b.batchId)}" ${!isViewingAll && batch && b.batchId === batch.batchId ? 'selected' : ''}>${tag} ${escHtml(b.title || b.batchId)} (${(b.items || []).length} SKUs)</option>`;
        }).join('');
      }
    }

    const searchInputEl = document.getElementById('ssjHubReportSearch');
    const searchQRaw = (searchInputEl?.value || '').trim();
    const clearSearchBtn = document.getElementById('ssjHubReportSearchClear');
    if (clearSearchBtn && clearSearchBtn.classList) {
      if (searchQRaw) clearSearchBtn.classList.remove('hidden');
      else clearSearchBtn.classList.add('hidden');
    }

    // Keep the search box visible on ALL tabs; only hide shipment-specific dropdowns on non-shipment tabs
    const filterStatusEl = document.getElementById('ssjHubReportFilterStatus');
    const filterCheckerEl = document.getElementById('ssjHubReportFilterChecker');
    const hideShipmentDropdowns = _hubModalActiveTab === 'hq_issues' || _hubModalActiveTab === 'barcode_queue';
    if (batchSelectEl) batchSelectEl.style.display = hideShipmentDropdowns ? 'none' : '';
    if (filterStatusEl) filterStatusEl.style.display = hideShipmentDropdowns ? 'none' : '';
    if (filterCheckerEl) filterCheckerEl.style.display = hideShipmentDropdowns ? 'none' : '';

    const activeQueueBatch = batch || getOpenBatch(vault);
    const barcodeQueueCount = activeQueueBatch ? getBarcodePrintQueue(activeQueueBatch.batchId).length : 0;

    const tabsHtml = `
      <div class="flex items-center justify-between gap-2 flex-wrap mb-3 pb-2.5 border-b border-slate-200">
        <div class="flex items-center gap-1.5 flex-wrap">
          <button type="button" onclick="window.pmgSsjReceiving.setHubModalTab('shipment')" class="px-3.5 py-1.5 rounded-lg text-xs font-extrabold transition cursor-pointer ${_hubModalActiveTab === 'shipment' ? 'bg-indigo-950 text-white shadow-2xs' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}">
            <i class="fa-solid fa-boxes-packing mr-1"></i> Shipment Audit &amp; History (${sortedBatches.length})
          </button>
          <button type="button" onclick="window.pmgSsjReceiving.setHubModalTab('barcode_queue')" class="px-3.5 py-1.5 rounded-lg text-xs font-extrabold transition cursor-pointer ${_hubModalActiveTab === 'barcode_queue' ? 'bg-teal-700 text-white shadow-2xs' : 'bg-teal-50 text-teal-900 border border-teal-200 hover:bg-teal-100'}">
            <i class="fa-solid fa-barcode mr-1"></i> Barcode Print Queue (${barcodeQueueCount})
          </button>
          <button type="button" onclick="window.pmgSsjReceiving.setHubModalTab('hq_issues')" class="px-3.5 py-1.5 rounded-lg text-xs font-extrabold transition cursor-pointer ${_hubModalActiveTab === 'hq_issues' ? 'bg-rose-700 text-white shadow-2xs' : 'bg-rose-50 text-rose-800 border border-rose-200 hover:bg-rose-100'}">
            <i class="fa-solid fa-triangle-exclamation mr-1"></i> Open HQ Issues (${openHqIssuesCount})
          </button>
        </div>
        ${_hubModalActiveTab === 'shipment' && batch && !searchQRaw ? (
          batch.status === 'CLOSED' ? `
            <div class="flex items-center gap-2 flex-wrap text-xs">
              <span class="px-2.5 py-1 rounded-lg bg-slate-200 text-slate-800 font-bold">
                <i class="fa-solid fa-lock mr-1"></i>CLOSED HISTORY ${batch.closedAt ? `· ${new Date(batch.closedAt).toLocaleString('en-MY')}` : ''} (${escHtml(formatCloseReasonLabel(batch.closeReason))})
              </span>
              <button type="button" onclick="window.pmgSsjReceiving.reopenShipmentFromHubPrompt('${escHtml(batch.batchId)}')" class="px-2.5 py-1 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 font-bold cursor-pointer">
                <i class="fa-solid fa-lock-open mr-1"></i>Reopen
              </button>
            </div>
          ` : `
            <div class="flex items-center gap-2 flex-wrap text-xs">
              <span class="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-900 border border-emerald-300 font-extrabold">
                <i class="fa-solid fa-mobile-screen-button mr-1"></i>OPEN — Live on Teammate Phones (${stats.progressPct}% Checked)
              </span>
              <button type="button" onclick="window.pmgSsjReceiving.closeShipmentFromHubPrompt('${escHtml(batch.batchId)}')" class="px-3 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-extrabold shadow-2xs cursor-pointer">
                <i class="fa-solid fa-lock text-amber-300 mr-1"></i>Close Shipment
              </button>
            </div>
          `
        ) : ''}
      </div>
    `;

    if (_hubModalActiveTab === 'barcode_queue') {
      body.innerHTML = tabsHtml + renderHubBarcodeQueueView(activeQueueBatch, searchQRaw);
      return;
    }

    if (_hubModalActiveTab === 'hq_issues') {
      body.innerHTML = tabsHtml + renderHubOpenHqIssuesView(searchQRaw);
      return;
    }

    if (sortedBatches.length === 0) {
      body.innerHTML = tabsHtml + `<div class="text-center py-12 text-slate-400 text-sm">No SSJ invoices loaded yet. Upload SSJ PDFs in Stock Expiry Tracker to populate.</div>`;
      return;
    }

    const filterStatus = filterStatusEl?.value || 'all';
    const filterChecker = filterCheckerEl?.value || 'all';

    // Populate checkers across ALL shipments when viewing All or searching, otherwise current shipment
    if (filterCheckerEl) {
      const curVal = filterCheckerEl.value || 'all';
      const checkerBatches = (isViewingAll || searchQRaw) ? sortedBatches : (batch ? [batch] : []);
      const checkerCounts = new Map();
      for (const b of checkerBatches) {
        for (const it of (b.items || [])) {
          const names = Array.isArray(it.checkers) && it.checkers.length > 0
            ? it.checkers.map(c => c.name).filter(Boolean)
            : (it.lastCheckedBy ? [it.lastCheckedBy] : []);
          const uniqueForRow = new Set(names);
          uniqueForRow.forEach(n => checkerCounts.set(n, (checkerCounts.get(n) || 0) + 1));
        }
      }
      const leaderboard = Array.from(checkerCounts.entries())
        .map(([name, skuCount]) => ({ name, skuCount }))
        .sort((a, b) => b.skuCount - a.skuCount || a.name.localeCompare(b.name));
      filterCheckerEl.innerHTML = `<option value="all">All Checkers (${leaderboard.length})</option>` +
        leaderboard.map(c => `<option value="${escHtml(c.name)}" ${c.name === curVal ? 'selected' : ''}>${escHtml(c.name)} (${c.skuCount} SKUs)</option>`).join('');
    }

    const searchResult = searchHubHistoryInvoices(searchQRaw, {
      vault,
      batchId: isViewingAll ? '__ALL__' : (batch ? batch.batchId : '__ALL__'),
      status: filterStatus,
      checker: filterChecker
    });
    const filtered = searchResult.rows;
    const showShipmentCol = searchResult.isCrossShipmentSearch;

    const invoiceChipsHtml = searchResult.matchedInvoices.length > 0 ? `
      <div class="flex items-center gap-1.5 flex-wrap">
        <span class="text-[10px] font-bold uppercase text-slate-600">Invoices (${searchResult.matchedInvoices.length}):</span>
        ${searchResult.matchedInvoices.slice(0, 20).map(inv => `
          <span class="inline-flex items-center rounded-full border overflow-hidden text-[11px] font-mono font-extrabold shadow-2xs ${inv.notTally > 0 ? 'bg-rose-50 border-rose-300 text-rose-900' : 'bg-white border-indigo-200 text-indigo-900'}">
            <button type="button" onclick="window.pmgSsjReceiving.filterHubByInvoiceNo('${escHtml(inv.invoiceNo)}')"
              class="px-2.5 py-0.5 hover:bg-indigo-100/70 transition cursor-pointer"
              title="Filter table to Invoice #${escHtml(inv.invoiceNo)} (${escHtml(inv.shipmentTitle)})">
              #${escHtml(inv.invoiceNo)} · ${inv.tallied}/${inv.total}✓${inv.notTally > 0 ? ` · ${inv.notTally}⚠️` : ''}
            </button>
            <button type="button" onclick="window.pmgSsjReceiving.removeInvoiceFromHubPrompt('${escHtml(inv.batchId)}', '${escHtml(inv.invoiceNo)}')"
              class="px-2 py-0.5 bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white border-l border-rose-200 transition cursor-pointer font-sans font-bold text-[10px] flex items-center gap-1"
              title="Remove Invoice #${escHtml(inv.invoiceNo)} from SSJ Stock Receiving & phones">
              <i class="fa-solid fa-trash-can"></i><span>Remove</span>
            </button>
          </span>
        `).join('')}
      </div>
    ` : '';

    const searchBannerHtml = (searchQRaw || isViewingAll) ? `
      <div class="mb-3 p-3 rounded-xl bg-indigo-50/90 border border-indigo-200 flex flex-col gap-2 text-xs">
        <div class="flex items-center justify-between gap-2 flex-wrap">
          <div class="font-extrabold text-indigo-950 flex items-center gap-1.5">
            <i class="fa-solid fa-magnifying-glass text-indigo-600"></i>
            ${searchQRaw
              ? `Searching ALL ${searchResult.totalBatchesSearched} shipment(s) for "<span class="font-mono text-indigo-700">${escHtml(searchQRaw)}</span>" — Found <b>${filtered.length}</b> SKU(s) across <b>${searchResult.matchedInvoices.length}</b> invoice(s)`
              : `Viewing ALL ${searchResult.totalBatchesSearched} shipment(s) &amp; history — <b>${filtered.length}</b> SKU(s) across <b>${searchResult.matchedInvoices.length}</b> invoice(s)`
            }
          </div>
          ${searchQRaw ? `
            <button type="button" onclick="window.pmgSsjReceiving.clearHubReportSearch()" class="px-2.5 py-1 rounded-lg bg-white border border-indigo-200 hover:bg-indigo-100 text-indigo-800 font-bold text-[11px] cursor-pointer">
              <i class="fa-solid fa-xmark mr-1"></i>Clear Search
            </button>
          ` : ''}
        </div>
        ${invoiceChipsHtml}
      </div>
    ` : (invoiceChipsHtml ? `
      <div class="mb-3 p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
        ${invoiceChipsHtml}
      </div>
    ` : '');

    body.innerHTML = tabsHtml + searchBannerHtml + `
      <div class="overflow-x-auto border border-slate-200 rounded-xl">
        <table class="w-full text-left text-xs border-collapse">
          <thead class="bg-slate-100 text-slate-700 font-bold uppercase border-b border-slate-200">
            <tr>
              ${showShipmentCol ? '<th class="p-2.5">Shipment</th>' : ''}
              <th class="p-2.5">Invoice</th>
              <th class="p-2.5">Code</th>
              <th class="p-2.5">Product Description</th>
              <th class="p-2.5">Batch / Expiry</th>
              <th class="p-2.5 text-center">Invoiced</th>
              <th class="p-2.5 text-center">Physical</th>
              <th class="p-2.5 text-center">Status</th>
              <th class="p-2.5">Checked By (Phone)</th>
              <th class="p-2.5">HQ Remark</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            ${filtered.map(it => {
              const badge = it.status === 'TALLIED'
                ? '<span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-extrabold">Tallied ✓</span>'
                : it.status === 'NOT_TALLY'
                ? `<span class="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 font-extrabold">Not Tally ⚠️</span>${it.hqResolvedAt ? '<div class="text-[10px] text-emerald-700 font-bold mt-0.5">✓ HQ Resolved</div>' : ''}`
                : it.status === 'PARTIAL'
                ? '<span class="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 font-extrabold">Partial 📦</span>'
                : '<span class="px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 font-bold">Pending</span>';
              const physDisp = it.physicalQty !== null && it.physicalQty !== undefined ? `${it.physicalQty} ${escHtml(it.uom)}` : '—';
              const remark = (it.status === 'NOT_TALLY' || it.status === 'PARTIAL')
                ? formatHqDiscrepancyRemark(it.invoicedQty, Number(it.physicalQty) || 0, it.uom, it.customRemark)
                : '—';
              const shipColHtml = showShipmentCol ? `
                <td class="p-2.5 whitespace-nowrap">
                  <button type="button" onclick="window.pmgSsjReceiving.switchActiveBatch('${escHtml(it._batchId)}')"
                    class="text-left group cursor-pointer" title="Open this shipment">
                    <div class="font-bold text-indigo-700 group-hover:underline">${escHtml(it._shipmentTitle)}</div>
                    <div class="text-[10px] font-extrabold ${it._shipmentStatus === 'CLOSED' ? 'text-slate-400' : 'text-emerald-700'}">${it._shipmentStatus === 'CLOSED' ? '🔒 Closed' : '🟢 Open'}</div>
                  </button>
                </td>
              ` : '';
              return `
                <tr class="hover:bg-slate-50 ${it.status === 'NOT_TALLY' ? 'bg-rose-50/40' : ''}">
                  ${shipColHtml}
                  <td class="p-2.5 font-mono font-bold text-indigo-900 whitespace-nowrap">#${escHtml(it.invoiceNo)}</td>
                  <td class="p-2.5 font-mono font-bold text-slate-700">${escHtml(it.itemCode)}</td>
                  <td class="p-2.5 font-semibold text-slate-900">${escHtml(it.itemDescription)}</td>
                  <td class="p-2.5 font-mono text-[11px] text-slate-600">${it.expiryDate ? `${escHtml(it.batchNumber || 'N/A')} · <b class="text-blue-700">${escHtml(it.expiryDate)}</b>` : '<span class="text-slate-400">No Expiry</span>'}</td>
                  <td class="p-2.5 text-center font-bold">${it.invoicedQty} ${escHtml(it.uom)}</td>
                  <td class="p-2.5 text-center font-extrabold ${it.status === 'NOT_TALLY' ? 'text-rose-700' : 'text-slate-900'}">${physDisp}</td>
                  <td class="p-2.5 text-center">${badge}</td>
                  <td class="p-2.5 text-slate-700 font-semibold">${escHtml(it.checkedBySummary || '—')}${it.lastCheckedAt ? `<div class="text-[10px] text-slate-400 font-normal">${new Date(it.lastCheckedAt).toLocaleString('en-MY')}</div>` : ''}</td>
                  <td class="p-2.5 font-mono text-[11px] text-rose-800">${escHtml(remark)}</td>
                </tr>
              `;
            }).join('') || `<tr><td colspan="${showShipmentCol ? 10 : 9}" class="text-center py-8 text-slate-400">No matching invoices or SKU rows found across shipment history.</td></tr>`}
          </tbody>
        </table>
      </div>
    `;
  }

  // ─── EVENT SUBSCRIPTION & AUTO-POLLING ────────────────────────────────────────
  function subscribe(fn) {
    if (typeof fn === 'function') _listeners.add(fn);
    return () => _listeners.delete(fn);
  }

  function notifyListeners() {
    renderHubSummaryBanner();
    _listeners.forEach(fn => {
      try { fn(getSyncStatus()); } catch (_) {}
    });
  }

  function getSyncStatus() {
    return { ..._lastSyncStatus, pendingOps: loadPendingOpsQueue().length };
  }

  function startAutoPolling(intervalMs = 20000) {
    stopAutoPolling();
    _pollTimer = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      if (typeof window !== 'undefined' && window._pmgExpiryOcrInProgress) return;
      syncWithCloud({ push: loadPendingOpsQueue().length > 0 }).catch(() => {});
    }, intervalMs);
  }

  function stopAutoPolling() {
    if (_pollTimer) {
      clearInterval(_pollTimer);
      _pollTimer = null;
    }
  }

  // Auto-init inside browser
  if (typeof window !== 'undefined') {
    window.addEventListener('online', () => {
      if (loadPendingOpsQueue().length > 0) {
        syncWithCloud({ push: true }).catch(() => {});
      }
    });
    if (typeof document !== 'undefined') {
      const boot = () => {
        loadLocalVault();
        renderHubSummaryBanner();
        if (document.getElementById('ssjReceivingHubBar')) {
          syncWithCloud({ push: false }).then(() => renderHubSummaryBanner()).catch(() => {});
        }
      };
      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot);
      } else {
        setTimeout(boot, 50);
      }
    }
  }


  // ─── v105: BARCODE PRINT TOGGLE (ITEM CODE + UOM), SHARED QUEUE & XILNEX CSV EXPORT ───
  function findBarcodeLineInVault(vaultObj, lineId) {
    if (!vaultObj || !vaultObj.batches || !lineId) return null;
    for (const bId of Object.keys(vaultObj.batches)) {
      const b = vaultObj.batches[bId];
      if (!b || !Array.isArray(b.items)) continue;
      const it = b.items.find(x => x && x.lineId === lineId);
      if (it) return { batch: b, line: it };
    }
    return null;
  }

  async function postSingleSsjLineV3(line, batchId) {
    if (!RECEIVING_CLOUD_API_URL || typeof fetch !== 'function' || !line) return false;
    try {
      const sess = getReceivingSession();
      const res = await fetch(RECEIVING_CLOUD_API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'upsertSsjLine',
          clientVersion: RECEIVING_CLIENT_VERSION,
          batchId: batchId || line.batchId,
          line,
          updatedBy: sess?.displayName || 'Staff'
        }),
        redirect: 'follow'
      });
      const json = res && res.ok ? await res.json().catch(() => null) : null;
      return Boolean(json && json.success === true && String(json.lineId || '') === String(line.lineId || ''));
    } catch (_) {
      return false;
    }
  }

  async function postShipmentHeaderV3(batch, updatedBy) {
    if (!RECEIVING_CLOUD_API_URL || typeof fetch !== 'function' || !batch || !batch.batchId) {
      return { ok: false, outdated: false };
    }
    try {
      const res = await fetch(RECEIVING_CLOUD_API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'ingestSsjShipment',
          clientVersion: RECEIVING_CLIENT_VERSION,
          batch: { ...batch, items: [] },
          updatedBy: updatedBy || resolveCurrentActorName('Manager') || 'Kota Sentosa Receiving'
        }),
        redirect: 'follow'
      });
      const json = res && res.ok ? await res.json().catch(() => null) : null;
      if (json && json.error === 'CLIENT_OUTDATED') {
        return { ok: false, outdated: true };
      }
      return { ok: Boolean(json && json.success === true && json.shardedV3 === true), outdated: false };
    } catch (_) {
      return { ok: false, outdated: false };
    }
  }

  async function toggleBarcodePrint(lineId, enabled, uomCode, printQty) {
    const vault = loadLocalVault();
    const hit = findBarcodeLineInVault(vault, lineId);
    if (!hit) return { success: false, error: 'Line not found' };
    const { batch, line } = hit;
    const sess = getReceivingSession();
    const nowIso = new Date().toISOString();
    const on = Boolean(enabled);

    const billedFullCode = getBilledItemCodeWithUom(line);
    const cat = typeof window !== 'undefined' ? window.PmgBarcodeCatalog : null;
    const uomOpts = (cat && typeof cat.getUomOptionsForItem === 'function')
      ? cat.getUomOptionsForItem(billedFullCode, line.itemDescription, null, line.uom)
      : [];
    const compactKey = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const findOptByCode = (codeStr) => {
      const k = compactKey(codeStr);
      if (!k) return null;
      return uomOpts.find((o) => compactKey(o.code) === k) || null;
    };
    const billedOpt = uomOpts.find((o) => o.isBilled) || findOptByCode(billedFullCode);

    let chosenUom = '';
    if (uomCode !== undefined && String(uomCode).trim()) {
      const matchedTarget = findOptByCode(uomCode);
      chosenUom = matchedTarget ? matchedTarget.code : String(uomCode).trim();
    } else if (line.barcodePrintUom && String(line.barcodePrintUom).includes('-')) {
      const matchedStored = findOptByCode(line.barcodePrintUom);
      chosenUom = matchedStored ? matchedStored.code : String(line.barcodePrintUom).trim();
    } else {
      chosenUom = (billedOpt && billedOpt.code) || billedFullCode;
    }
    if (cat && (!chosenUom || !chosenUom.includes('-'))) {
      if (uomOpts.length && uomOpts[0].code) chosenUom = uomOpts[0].code;
    }

    let computedQty = printQty;
    if (on && (computedQty === undefined || computedQty === null)) {
      const baseQty = Number(line.physicalQty) > 0 ? Number(line.physicalQty) : Number(line.invoicedQty) || 0;
      if (cat && typeof cat.parsePmgItemCode === 'function' && typeof cat.calculatePrintQty === 'function') {
        const billedParsed = cat.parsePmgItemCode((billedOpt && billedOpt.code) || billedFullCode);
        const targetOpt = findOptByCode(chosenUom);
        const targetParsed = cat.parsePmgItemCode((targetOpt && targetOpt.code) || chosenUom);
        const bp = (billedOpt && Number(billedOpt.packSize) > 0)
          ? Number(billedOpt.packSize)
          : (typeof cat.getEffectivePackSize === 'function' ? cat.getEffectivePackSize(billedParsed) : billedParsed.packSize);
        const tp = (targetOpt && Number(targetOpt.packSize) > 0)
          ? Number(targetOpt.packSize)
          : (typeof cat.getEffectivePackSize === 'function' ? cat.getEffectivePackSize(targetParsed) : targetParsed.packSize);
        if (compactKey(billedParsed.normalizedCode) === compactKey(targetParsed.normalizedCode)) {
          computedQty = baseQty > 0 ? baseQty : '';
        } else if (bp > 0 && tp > 0) {
          computedQty = cat.calculatePrintQty(baseQty, bp, tp);
        } else {
          computedQty = '';
        }
      } else {
        computedQty = '';
      }
    }

    line.barcodePrintEnabled = on;
    line.barcodePrintUom = on ? chosenUom : '';
    line.barcodePrintQty = on ? (computedQty === '' || computedQty === null || computedQty === undefined ? '' : Math.max(0, Number(computedQty) || 0)) : '';
    line.barcodePrintToggledBy = sess?.displayName || 'Staff';
    line.barcodePrintUpdatedAt = nowIso;
    line.updatedAt = nowIso;
    batch.updatedAt = nowIso;
    vault.updatedAt = nowIso;
    saveLocalVault(vault);
    notifyListeners();

    const ok = await postSingleSsjLineV3(line, batch.batchId);
    if (!ok) {
      enqueuePendingOp({ type: 'barcode_toggle', lineId, updatedAt: nowIso });
      syncWithCloud({ push: true }).catch(() => {});
    }
    return { success: true, line };
  }

  function getBarcodePrintQueue(batchId) {
    const vault = loadLocalVault();
    const targetId = batchId || vault.activeBatchId || computeOpenBatchIdFromMap(vault.batches);
    const batch = targetId && vault.batches ? vault.batches[targetId] : null;
    if (!batch || !Array.isArray(batch.items)) return [];
    return batch.items
      .filter(it => it && it.barcodePrintEnabled)
      .map(it => {
        const storedUom = String(it.barcodePrintUom || '').trim();
        const itemCodeWithUom = storedUom && storedUom.includes('-')
          ? storedUom
          : getBilledItemCodeWithUom(it);
        return {
          lineId: it.lineId,
          invoiceNo: it.invoiceNo,
          itemCodeWithUom,
          printQty: it.barcodePrintQty,
          itemDescription: it.itemDescription,
          toggledBy: it.barcodePrintToggledBy || ''
        };
      });
  }

  function exportXilnexBarcodePrintCsv(batchId) {
    const queue = getBarcodePrintQueue(batchId);
    if (!queue.length) {
      if (typeof alert === 'function') alert('No SKUs toggled for barcode printing in the current shipment yet.');
      return { exported: 0, csv: '' };
    }
    const missingQty = queue.filter(q => q.printQty === '' || q.printQty === null || q.printQty === undefined || Number(q.printQty) <= 0);
    if (missingQty.length > 0 && typeof prompt === 'function') {
      for (const q of missingQty) {
        const entered = prompt(`Enter label print quantity for:\n${q.itemCodeWithUom}\n${q.itemDescription}`, '');
        if (entered !== null && String(entered).trim() !== '' && !isNaN(Number(entered)) && Number(entered) > 0) {
          q.printQty = Math.round(Number(entered));
          toggleBarcodePrint(q.lineId, true, q.itemCodeWithUom, q.printQty);
        }
      }
    }
    const cat = typeof window !== 'undefined' ? window.PmgBarcodeCatalog : null;
    if (cat && typeof cat.downloadXilnexBarcodeCsv === 'function') {
      const res = cat.downloadXilnexBarcodeCsv(queue);
      return { exported: queue.length, ...res };
    }
    const lines = queue.map(q => `,,${q.itemCodeWithUom},${q.printQty === '' ? '' : q.printQty}`);
    const csv = '\uFEFF' + lines.join('\r\n') + '\r\n';
    return { exported: queue.length, csv };
  }

  async function loadReceivingArchiveFromCloud(year) {
    const y = String(year || new Date().getFullYear());
    const res = await fetch(`${RECEIVING_CLOUD_API_URL}?action=getSsjReceivingArchive&branch=KS01&year=${encodeURIComponent(y)}&offset=0&limit=100&_t=${Date.now()}`);
    if (!res || !res.ok) return { success: false, batches: [], lines: [] };
    const json = await res.json().catch(() => null);
    if (!json || !json.success) return { success: false, batches: [], lines: [] };
    if (typeof alert === 'function') {
      const summary = (json.batches || []).map(b => `• ${b.title || b.batchId} (${b.status}, closed ${String(b.closedAt || '').slice(0, 10)})`).join('\n');
      alert(`Archived SSJ Shipments (${y}): ${(json.batches || []).length}\n\n${summary || 'None yet.'}`);
    }
    return json;
  }

  async function closeAndArchiveShipmentV3(batchId) {
    if (!batchId) return { success: false };
    const res = await fetch(RECEIVING_CLOUD_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'closeAndArchiveSsjShipment',
        clientVersion: RECEIVING_CLIENT_VERSION,
        batchId,
        closeReason: 'MANUAL_ARCHIVE',
        updatedBy: getReceivingSession()?.displayName || 'Manager'
      }),
      redirect: 'follow'
    });
    const json = res && res.ok ? await res.json().catch(() => null) : null;
    if (json && json.success) {
      recordArchivedBatchIds([batchId]);
      const vault = loadLocalVault();
      purgeArchivedFromLocalVault(vault, [batchId]);
      saveLocalVault(vault);
      renderHubSummaryBanner();
    }
    return json || { success: false };
  }

  const api = {
    RECEIVING_CLOUD_VAULT_KEY,
    RECEIVING_SESSION_KEY,
    DEFAULT_COMPLAINANT_HEADER,
    normalizeExpiryDisplay,
    canonicalExpiryIso,
    formatHqQuantityInInvoice,
    formatHqDiscrepancyRemark,
    defaultComplainReason,
    generateNewShipmentBatchId,
    getReceivingSession,
    isManagerReceivingRole,
    loginReceivingStaff,
    logoutReceivingStaff,
    loadLocalVault,
    saveLocalVault,
    migrateAndNormalizeVault,
    getOpenBatchId,
    getOpenBatch,
    isBatchFullyResolved,
    searchOpenShipmentItems,
    closeBatchManually,
    reopenBatch,
    getClosedBatches,
    getOpenHqIssues,
    resolveHqIssue,
    reopenHqIssue,
    promptUploadShipmentDecision,
    mergeTwoReceivingLines,
    mergeReceivingVaults,
    readReceivingCloudVault,
    writeReceivingCloudVault,
    syncWithCloud,
    toggleBarcodePrint,
    getBarcodePrintQueue,
    hubToggleBarcodeOff,
    hubUpdateBarcodeQty,
    getBilledItemCodeWithUom,
    formatCleanDisplayDate,
    exportXilnexBarcodePrintCsv,
    loadReceivingArchiveFromCloud,
    closeAndArchiveShipmentV3,
    RECEIVING_CLIENT_VERSION,
    ingestFromExpiryUpload,
    markItemTallied,
    addBoxQuantity,
    removeBoxEntry,
    markItemNotTally,
    finalizeAllRemainingPartialsAsDiscrepancy,
    resetItemCheck,
    updateItemPhysicalBatchAndExpiry,
    getActiveBatch,
    getBatchStats,
    getTargetExpiryQuantityForLine,
    getComplainantHeaderPrefs,
    saveComplainantHeaderPrefs,
    buildHqStockProblemWorkbook,
    exportHqStockProblemExcel,
    exportCheckerAuditExcel,
    openPrintableHqStockProblemReport,
    STANDALONE_RECEIVING_APP_URL,
    getStandaloneReceivingUrl,
    renderHubSummaryBanner,
    syncAndRefreshHub,
    copyReceivingLinkForTeammates,
    openHubReportModal,
    closeHubReportModal,
    setHubModalTab,
    toggleShowResolvedHqIssues,
    closeShipmentFromHubPrompt,
    reopenShipmentFromHubPrompt,
    resolveHqIssueFromHubPrompt,
    unresolveHqIssueFromHub,
    renderHubReportModalBody,
    searchHubHistoryInvoices,
    clearHubReportSearch,
    filterHubByInvoiceNo,
    removeInvoiceFromShipment,
    removeInvoiceFromHubPrompt,
    startNewReceivingBatchPrompt,
    switchActiveBatch,
    subscribe,
    getSyncStatus,
    startAutoPolling,
    stopAutoPolling
  };

  if (typeof window !== 'undefined') {
    window.pmgSsjReceiving = api;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})();
