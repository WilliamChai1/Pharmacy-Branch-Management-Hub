// js/promo-bookings.js — Lightweight Shared Live Customer Promo Bookings Module (Hub + /promo/)
// Strictly Non-Clinical / Malaysia PDPA Compliant · Dual-Mode Atomic Cloud Sync (Promo_Bookings + pre-redeploy PROMO_BOOKING_KS01 fallback)
'use strict';

(function initPmgPromoBookingsModule() {
  const STORAGE_BOOKINGS_KEY = 'pmg_promo_bookings_cache_v1';
  const STORAGE_TOMBSTONES_KEY = 'pmg_promo_booking_tombstones_v1';
  const STORAGE_LAST_SYNC_KEY = 'pmg_promo_bookings_last_sync_v1';
  const DEFAULT_API_URL = 'https://script.google.com/macros/s/AKfycbyYfM2i7OXo6WojdLv7KwohWD4qnPfwsq-dCH6ECoEhtPnfKJnM8jKCzOC_dB9hSljVdQ/exec';
  const BRANCH_CODE = 'KS01';
  const BRANCH_FULL_NAME = 'PMG Pharmacy Kota Sentosa';
  const LEGACY_APPT_BRANCH = 'PROMO_BOOKING_KS01';

  const PMG_PDPA_FORBIDDEN_CLOUD_FIELDS = [
    'ic', 'patientIc', 'nric', 'icReg', 'customerIc', 'renterIc', 'dob', 'dateOfBirth',
    'medicalHistory', 'encounters', 'medications', 'activeMedications', 'vitals', 'vitalSigns',
    'poctData', 'poct', 'lipidPanel', 'hba1c', 'glucose', 'uricAcid', 'renalPanel', 'liverPanel',
    'allergies', 'chronicConditions', 'conditions', 'diagnoses', 'soapNotes', 'clinicalNotes',
    'progressNotes', 'hsiScores', 'hsiScore', 'hsiTier', 'counselingNotes', 'prescriptions',
    'labResults', 'medicalPdf', 'clinicalAttachments', 'customTests', 'patients', 'patientRecords',
    'healthRecords', 'bloodPressure'
  ];
  const PMG_PDPA_FORBIDDEN_SET = new Set(PMG_PDPA_FORBIDDEN_CLOUD_FIELDS.map(k => k.toLowerCase()));

  const ALLOWED_STATUSES = ['Booked', 'Confirmed', 'Collected', 'Cancelled', 'DELETED'];

  let bookingsMap = {};       // { [bookingId]: CanonicalBooking }
  let tombstonesMap = {};     // { [bookingId]: isoTimestamp }
  let mountedContainers = new Set();
  let lastSyncIso = '';
  let lastPullMs = 0;
  let lastCloudMode = '';     // 'primary' | 'fallback_appointments'
  let isSyncing = false;
  let autoListenersBound = false;
  let pollTimerId = null;

  const uiState = {
    search: '',
    campaignId: 'all',
    status: 'all',
    showWalkInForm: false
  };

  function getApiUrl() {
    if (typeof window !== 'undefined' && window.PMG_SCHEDULE_API_URL) {
      return window.PMG_SCHEDULE_API_URL;
    }
    return DEFAULT_API_URL;
  }

  function escHtml(val) {
    return String(val ?? '').replace(/[&<>"']/g, ch => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[ch]));
  }

  function redactMalaysiaNric(val) {
    return String(val || '').replace(/\b\d{6}-?\d{2}-?\d{4}\b/g, '[REDACTED_IC]');
  }

  function normalizePhone(raw) {
    let digits = String(raw || '').replace(/\D/g, '');
    if (!digits) return '';
    if (digits.startsWith('6060')) digits = digits.slice(2);
    if (digits.startsWith('0060')) digits = digits.slice(2);
    if (digits.startsWith('01')) digits = '60' + digits.slice(1);
    else if (digits.startsWith('1') && digits.length >= 9 && digits.length <= 10) digits = '60' + digits;
    return digits;
  }

  function formatDisplayPhone(raw) {
    const p = normalizePhone(raw);
    if (!p) return String(raw || '-');
    if (p.startsWith('601') && p.length >= 11) {
      const local = '0' + p.slice(2);
      if (local.length === 10) return `${local.slice(0, 3)}-${local.slice(3, 6)} ${local.slice(6)}`;
      if (local.length === 11) return `${local.slice(0, 3)}-${local.slice(3, 7)} ${local.slice(7)}`;
      return local;
    }
    return '+' + p;
  }

  function normalizeStatus(raw) {
    const up = String(raw || '').trim().toUpperCase();
    if (up === 'DELETED') return 'DELETED';
    if (up === 'CONFIRMED') return 'Confirmed';
    if (up === 'COLLECTED' || up === 'COMPLETED') return 'Collected';
    if (up === 'CANCELLED' || up === 'CANCELED') return 'Cancelled';
    return 'Booked';
  }

  function parseIsoMs(v) {
    if (!v) return 0;
    const ms = new Date(String(v)).getTime();
    return Number.isFinite(ms) ? ms : 0;
  }

  function formatDisplayDateTime(iso) {
    if (!iso) return '-';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso).slice(0, 16);
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yyyy = d.getFullYear();
    const hh = String(d.getHours()).padStart(2, '0');
    const mi = String(d.getMinutes()).padStart(2, '0');
    return `${dd}/${mm}/${yyyy} ${hh}:${mi}`;
  }

  function getCurrentStaffName() {
    try {
      if (typeof window !== 'undefined' && typeof window.getSession === 'function') {
        const s = window.getSession();
        if (s && (s.name || s.username)) return String(s.name || s.username);
      }
    } catch (_) {}
    return 'PMG Staff';
  }

  function generateBookingId() {
    return 'PBK-' + Date.now().toString(36).toUpperCase() + '-' + Math.random().toString(36).slice(2, 6).toUpperCase();
  }

  // Strict PDPA sanitizer: strips all 42 forbidden fields + redacts Malaysian NRICs
  function sanitizePromoBookingForCloud(input) {
    const src = (input && typeof input === 'object') ? input : {};
    const stripped = {};
    Object.keys(src).forEach(k => {
      if (PMG_PDPA_FORBIDDEN_SET.has(String(k).toLowerCase())) return;
      stripped[k] = src[k];
    });
    const nowIso = new Date().toISOString();
    const qtyNum = Math.max(1, Math.min(999, parseInt(stripped.qty, 10) || 1));
    const unitPriceNum = Math.max(0, Number(stripped.unitPrice) || 0);
    const custName = redactMalaysiaNric(String(stripped.customerName || stripped.name || '').trim()).slice(0, 120);
    const itemName = redactMalaysiaNric(String(stripped.itemName || '').trim()).slice(0, 180);
    const createdAt = String(stripped.createdAt || nowIso).trim();
    const statusUpdatedAt = String(stripped.statusUpdatedAt || stripped.updatedAt || nowIso).trim();
    const updatedAt = String(stripped.updatedAt || statusUpdatedAt || nowIso).trim();
    const status = normalizeStatus(stripped.status || 'Booked');
    return {
      bookingId: String(stripped.bookingId || stripped.id || generateBookingId()).trim(),
      branch: BRANCH_CODE,
      campaignId: String(stripped.campaignId || '').trim().slice(0, 80),
      campaignName: redactMalaysiaNric(String(stripped.campaignName || '').trim()).slice(0, 160),
      itemCode: String(stripped.itemCode || '').trim().slice(0, 40),
      itemName: itemName,
      unitPrice: unitPriceNum,
      qty: qtyNum,
      customerName: custName,
      phone: normalizePhone(stripped.phone || stripped.customerPhone || ''),
      status: status,
      statusUpdatedAt: statusUpdatedAt,
      notes: redactMalaysiaNric(String(stripped.notes || '').trim()).slice(0, 400),
      source: String(stripped.source || 'customer_booking_link').trim().slice(0, 60),
      createdAt: createdAt,
      updatedAt: updatedAt,
      updatedBy: redactMalaysiaNric(String(stripped.updatedBy || ('Customer: ' + (custName || 'Guest'))).trim()).slice(0, 100)
    };
  }

  function mapBookingToLegacyAppointmentRow(booking) {
    const clean = sanitizePromoBookingForCloud(booking);
    return {
      id: clean.bookingId,
      patientId: clean.campaignId || 'PROMO',
      patientName: clean.customerName,
      patientPhone: clean.phone,
      branch: LEGACY_APPT_BRANCH,
      date: (clean.createdAt || new Date().toISOString()).slice(0, 10),
      time: 'QTY:' + clean.qty,
      purpose: clean.itemName,
      service: clean.itemCode || clean.campaignId,
      pharmacist: clean.unitPrice > 0 ? ('RM' + clean.unitPrice.toFixed(2)) : '',
      status: clean.status,
      statusUpdatedAt: clean.statusUpdatedAt,
      notes: JSON.stringify({
        _pmgPromo: 1,
        branch: clean.branch,
        campaignId: clean.campaignId,
        campaignName: clean.campaignName,
        itemCode: clean.itemCode,
        itemName: clean.itemName,
        unitPrice: clean.unitPrice,
        qty: clean.qty,
        note: clean.notes,
        source: clean.source
      }),
      bookingType: 'promo_item',
      createdAt: clean.createdAt
    };
  }

  function decodeLegacyAppointmentRow(row) {
    if (!row || typeof row !== 'object') return null;
    const bType = String(row.bookingType || '').trim().toLowerCase();
    const rBranch = String(row.branch || '').trim().toUpperCase();
    if (bType !== 'promo_item' && rBranch !== LEGACY_APPT_BRANCH) return null;

    let meta = null;
    const rawNotes = String(row.notes || '').trim();
    if (rawNotes.startsWith('{')) {
      try {
        const parsed = JSON.parse(rawNotes);
        if (parsed && parsed._pmgPromo) meta = parsed;
      } catch (_) {}
    }
    const qtyMatch = String(row.time || '').match(/QTY:(\d+)/i);
    const qty = Math.max(1, parseInt((meta && meta.qty) || (qtyMatch && qtyMatch[1]) || 1, 10) || 1);
    const priceDigits = String(row.pharmacist || '').replace(/[^0-9.]/g, '');
    const unitPrice = (meta && meta.unitPrice !== undefined) ? (Number(meta.unitPrice) || 0) : (parseFloat(priceDigits) || 0);

    return sanitizePromoBookingForCloud({
      bookingId: row.id || row.bookingId,
      branch: (meta && meta.branch) || BRANCH_CODE,
      campaignId: (meta && meta.campaignId) || row.patientId || '',
      campaignName: (meta && meta.campaignName) || '',
      itemCode: (meta && meta.itemCode) || row.service || '',
      itemName: (meta && meta.itemName) || row.purpose || '',
      unitPrice: unitPrice,
      qty: qty,
      customerName: row.patientName || '',
      phone: row.patientPhone || '',
      status: row.status || 'Booked',
      statusUpdatedAt: row.statusUpdatedAt || row.lastUpdated || row.createdAt,
      notes: (meta && meta.note !== undefined) ? meta.note : (meta ? '' : rawNotes),
      source: (meta && meta.source) || 'customer_booking_link',
      createdAt: row.createdAt || row.lastUpdated,
      updatedAt: row.lastUpdated || row.statusUpdatedAt || row.createdAt,
      updatedBy: row.updatedBy || 'Customer'
    });
  }

  function loadLocalCache() {
    try {
      if (typeof localStorage === 'undefined') return;
      const raw = localStorage.getItem(STORAGE_BOOKINGS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          bookingsMap = parsed;
        }
      }
      const rawTomb = localStorage.getItem(STORAGE_TOMBSTONES_KEY);
      if (rawTomb) {
        const parsedT = JSON.parse(rawTomb);
        if (parsedT && typeof parsedT === 'object' && !Array.isArray(parsedT)) {
          tombstonesMap = parsedT;
        }
      }
      lastSyncIso = localStorage.getItem(STORAGE_LAST_SYNC_KEY) || '';
    } catch (_) {}
  }

  function saveLocalCache() {
    try {
      if (typeof localStorage === 'undefined') return;
      localStorage.setItem(STORAGE_BOOKINGS_KEY, JSON.stringify(bookingsMap));
      localStorage.setItem(STORAGE_TOMBSTONES_KEY, JSON.stringify(tombstonesMap));
      if (lastSyncIso) localStorage.setItem(STORAGE_LAST_SYNC_KEY, lastSyncIso);
    } catch (_) {}
  }

  function mergeBookingsList(incomingList) {
    if (!Array.isArray(incomingList)) return;
    incomingList.forEach(raw => {
      if (!raw) return;
      const rec = sanitizePromoBookingForCloud(raw);
      if (!rec.bookingId) return;

      const tombMs = parseIsoMs(tombstonesMap[rec.bookingId]);
      const recMs = Math.max(parseIsoMs(rec.updatedAt), parseIsoMs(rec.statusUpdatedAt), parseIsoMs(rec.createdAt));

      if (rec.status === 'DELETED') {
        if (recMs >= tombMs) {
          tombstonesMap[rec.bookingId] = rec.statusUpdatedAt || rec.updatedAt || new Date().toISOString();
          delete bookingsMap[rec.bookingId];
        }
        return;
      }

      if (tombMs > 0 && tombMs >= recMs) {
        // Tombstone anti-resurrection guard
        delete bookingsMap[rec.bookingId];
        return;
      }

      const existing = bookingsMap[rec.bookingId];
      if (!existing) {
        bookingsMap[rec.bookingId] = rec;
        return;
      }
      const exMs = Math.max(parseIsoMs(existing.updatedAt), parseIsoMs(existing.statusUpdatedAt), parseIsoMs(existing.createdAt));
      if (recMs >= exMs) {
        bookingsMap[rec.bookingId] = Object.assign({}, existing, rec, {
          campaignName: rec.campaignName || existing.campaignName || ''
        });
      }
    });
    saveLocalCache();
  }

  function getAllBookings() {
    return Object.keys(bookingsMap)
      .map(id => bookingsMap[id])
      .filter(b => b && b.status !== 'DELETED' && !tombstonesMap[b.bookingId])
      .sort((a, b) => parseIsoMs(b.createdAt || b.updatedAt) - parseIsoMs(a.createdAt || a.updatedAt));
  }

  async function fetchWithTimeout(url, opts, timeoutMs = 15000) {
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => { try { controller.abort(); } catch (_) {} }, timeoutMs) : null;
    try {
      const finalOpts = Object.assign({}, opts || {});
      if (controller) finalOpts.signal = controller.signal;
      return await fetch(url, finalOpts);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  function computeBackoffDelay(attempt, retryDelayBaseMs) {
    const base = Number(retryDelayBaseMs);
    if (Number.isFinite(base) && base >= 0) {
      return base * Math.pow(2, attempt);
    }
    const defaults = [1200, 2400, 4200];
    return (defaults[attempt] || 4200) + Math.floor(Math.random() * 450);
  }

  // Dual-mode atomic cloud submit (submitPromoBooking -> fallback saveAppointments PROMO_BOOKING_KS01)
  async function submitPromoBooking(rawBooking, options = {}) {
    const clean = sanitizePromoBookingForCloud(rawBooking);
    if (!clean.customerName || clean.customerName.length < 2) {
      return { ok: false, cloudSynced: false, error: 'Customer name is required.', booking: clean };
    }
    if (!clean.phone || clean.phone.length < 10) {
      return { ok: false, cloudSynced: false, error: 'Valid phone number is required.', booking: clean };
    }
    if (!clean.itemName) {
      return { ok: false, cloudSynced: false, error: 'Item name is required.', booking: clean };
    }

    const apiUrl = getApiUrl();
    const maxAttempts = Number(options.maxAttempts) > 0 ? Number(options.maxAttempts) : 3;
    let lastError = 'Network error';

    if (typeof fetch !== 'function') {
      return { ok: false, cloudSynced: false, error: 'fetch unavailable', booking: clean };
    }

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      try {
        const res = await fetchWithTimeout(apiUrl, {
          method: 'POST',
          mode: 'cors',
          credentials: 'omit',
          redirect: 'follow',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({
            action: 'submitPromoBooking',
            branch: BRANCH_CODE,
            updatedBy: clean.updatedBy,
            booking: clean
          })
        }, 15000);

        if (!res || !res.ok) {
          throw new Error('HTTP ' + (res ? res.status : '0'));
        }
        const json = await res.json();
        if (json && json.success === true) {
          lastCloudMode = 'primary';
          const saved = json.booking ? sanitizePromoBookingForCloud(Object.assign({}, clean, json.booking)) : clean;
          mergeBookingsList([saved]);
          lastSyncIso = new Date().toISOString();
          saveLocalCache();
          renderAllMounted();
          updateLiveBookingBadges();
          return { ok: true, cloudSynced: true, mode: 'primary', booking: saved, response: json };
        }

        const errStr = String((json && json.error) || 'Cloud write rejected');

        // Zero-redeploy pre-redeploy fallback
        if (/No schedule or recognized action/i.test(errStr)) {
          const legacyRow = mapBookingToLegacyAppointmentRow(clean);
          const fbRes = await fetchWithTimeout(apiUrl, {
            method: 'POST',
            mode: 'cors',
            credentials: 'omit',
            redirect: 'follow',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({
              action: 'saveAppointments',
              branch: LEGACY_APPT_BRANCH,
              updatedBy: clean.updatedBy,
              appointments: [legacyRow]
            })
          }, 15000);
          if (!fbRes || !fbRes.ok) {
            throw new Error('Fallback HTTP ' + (fbRes ? fbRes.status : '0'));
          }
          const fbJson = await fbRes.json();
          if (fbJson && fbJson.success === true) {
            lastCloudMode = 'fallback_appointments';
            mergeBookingsList([clean]);
            lastSyncIso = new Date().toISOString();
            saveLocalCache();
            renderAllMounted();
            updateLiveBookingBadges();
            return { ok: true, cloudSynced: true, mode: 'fallback_appointments', booking: clean, response: fbJson };
          }
          const fbErr = String((fbJson && fbJson.error) || 'Fallback write rejected');
          if (/BUSY_RETRY/i.test(fbErr) && attempt < maxAttempts - 1) {
            lastError = fbErr;
            await new Promise(r => setTimeout(r, computeBackoffDelay(attempt, options.retryDelayBaseMs)));
            continue;
          }
          return { ok: false, cloudSynced: false, error: fbErr, booking: clean };
        }

        if (/BUSY_RETRY/i.test(errStr) && attempt < maxAttempts - 1) {
          lastError = errStr;
          await new Promise(r => setTimeout(r, computeBackoffDelay(attempt, options.retryDelayBaseMs)));
          continue;
        }
        return { ok: false, cloudSynced: false, error: errStr, booking: clean };
      } catch (err) {
        lastError = (err && err.message) ? err.message : String(err);
        if (attempt < maxAttempts - 1) {
          await new Promise(r => setTimeout(r, computeBackoffDelay(attempt, options.retryDelayBaseMs)));
          continue;
        }
      }
    }
    return { ok: false, cloudSynced: false, error: lastError, booking: clean };
  }

  // Dual-mode cloud pull (getPromoBookings -> fallback getAppointments?branch=PROMO_BOOKING_KS01)
  async function pullBookingsFromCloud(silent = true) {
    if (typeof fetch !== 'function') return { ok: false, count: getAllBookings().length };
    if (isSyncing) return { ok: true, skipped: true, count: getAllBookings().length };
    isSyncing = true;
    renderSyncSpinners(true);
    const apiUrl = getApiUrl();

    try {
      let pulledList = null;
      let mode = 'primary';

      // 1. Try primary dedicated getPromoBookings endpoint
      const primaryUrl = `${apiUrl}?action=getPromoBookings&branch=${encodeURIComponent(BRANCH_CODE)}&includeDeleted=1&_t=${Date.now()}`;
      const res = await fetchWithTimeout(primaryUrl, {
        method: 'GET',
        mode: 'cors',
        credentials: 'omit',
        redirect: 'follow'
      }, 15000);

      if (res && res.ok) {
        const json = await res.json();
        if (json && json.success === true && json.promoBookingsApi === true && Array.isArray(json.bookings)) {
          pulledList = json.bookings;
          mode = 'primary';
        }
      }

      // 2. Automatic zero-redeploy fallback to getAppointments?branch=PROMO_BOOKING_KS01
      if (pulledList === null) {
        const fbUrl = `${apiUrl}?action=getAppointments&branch=${encodeURIComponent(LEGACY_APPT_BRANCH)}&_t=${Date.now()}`;
        const fbRes = await fetchWithTimeout(fbUrl, {
          method: 'GET',
          mode: 'cors',
          credentials: 'omit',
          redirect: 'follow'
        }, 15000);
        if (!fbRes || !fbRes.ok) {
          throw new Error('HTTP ' + (fbRes ? fbRes.status : '0'));
        }
        const fbJson = await fbRes.json();
        if (fbJson && fbJson.success === true && Array.isArray(fbJson.appointments)) {
          pulledList = fbJson.appointments.map(decodeLegacyAppointmentRow).filter(Boolean);
          mode = 'fallback_appointments';
        } else {
          throw new Error((fbJson && fbJson.error) || 'Failed to read promo bookings');
        }
      }

      lastCloudMode = mode;
      mergeBookingsList(pulledList);
      lastSyncIso = new Date().toISOString();
      lastPullMs = Date.now();
      saveLocalCache();
      renderAllMounted();
      updateLiveBookingBadges();

      if (!silent && typeof window !== 'undefined' && typeof window.showPromoToast === 'function') {
        window.showPromoToast(`✅ Synced ${getAllBookings().length} live customer promo booking(s) from Google Cloud.`);
      }
      return { ok: true, mode, count: getAllBookings().length, bookings: getAllBookings() };
    } catch (err) {
      if (typeof console !== 'undefined' && console.warn) {
        console.warn('[PMG Promo Bookings] Cloud pull failed:', err && err.message ? err.message : err);
      }
      if (!silent && typeof window !== 'undefined' && typeof window.showPromoToast === 'function') {
        window.showPromoToast('⚠️ Could not refresh promo bookings from cloud right now.');
      }
      return { ok: false, error: err && err.message ? err.message : String(err), count: getAllBookings().length };
    } finally {
      isSyncing = false;
      renderSyncSpinners(false);
    }
  }

  // Dual-mode status update (updatePromoBookingStatus -> fallback saveAppointments PROMO_BOOKING_KS01)
  async function updateBookingStatus(bookingId, newStatus, extra = {}) {
    const id = String(bookingId || '').trim();
    if (!id) return { ok: false, error: 'bookingId required' };
    const status = normalizeStatus(newStatus);
    if (ALLOWED_STATUSES.indexOf(status) === -1) {
      return { ok: false, error: 'Invalid status' };
    }

    const nowIso = new Date().toISOString();
    const staffName = getCurrentStaffName();
    const existing = bookingsMap[id];

    // Update local optimistic state & tombstones immediately
    if (status === 'DELETED') {
      tombstonesMap[id] = nowIso;
      delete bookingsMap[id];
    } else if (existing) {
      bookingsMap[id] = Object.assign({}, existing, {
        status: status,
        statusUpdatedAt: nowIso,
        updatedAt: nowIso,
        updatedBy: staffName,
        qty: extra.qty !== undefined ? Math.max(1, parseInt(extra.qty, 10) || existing.qty) : existing.qty,
        notes: extra.notes !== undefined ? redactMalaysiaNric(String(extra.notes)) : existing.notes
      });
    }
    saveLocalCache();
    renderAllMounted();
    updateLiveBookingBadges();

    if (typeof fetch !== 'function') {
      return { ok: false, cloudSynced: false, error: 'fetch unavailable' };
    }

    const apiUrl = getApiUrl();
    try {
      const res = await fetchWithTimeout(apiUrl, {
        method: 'POST',
        mode: 'cors',
        credentials: 'omit',
        redirect: 'follow',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'updatePromoBookingStatus',
          branch: BRANCH_CODE,
          bookingId: id,
          status: status,
          qty: extra.qty,
          notes: extra.notes !== undefined ? redactMalaysiaNric(String(extra.notes)) : undefined,
          statusUpdatedAt: nowIso,
          updatedBy: staffName
        })
      }, 15000);

      if (res && res.ok) {
        const json = await res.json();
        if (json && json.success === true) {
          lastSyncIso = nowIso;
          saveLocalCache();
          return { ok: true, cloudSynced: true, mode: 'primary', bookingId: id, status };
        }
        const errStr = String((json && json.error) || '');
        if (/No schedule or recognized action/i.test(errStr)) {
          // Pre-redeploy fallback: upsert row into Patient_Appointments (PROMO_BOOKING_KS01)
          const rowSource = existing
            ? Object.assign({}, existing, {
                status: status,
                statusUpdatedAt: nowIso,
                updatedAt: nowIso,
                updatedBy: staffName,
                qty: extra.qty !== undefined ? Math.max(1, parseInt(extra.qty, 10) || existing.qty) : existing.qty,
                notes: extra.notes !== undefined ? redactMalaysiaNric(String(extra.notes)) : existing.notes
              })
            : { bookingId: id, status, statusUpdatedAt: nowIso, updatedAt: nowIso, updatedBy: staffName };
          const legacyRow = mapBookingToLegacyAppointmentRow(rowSource);
          const fbRes = await fetchWithTimeout(apiUrl, {
            method: 'POST',
            mode: 'cors',
            credentials: 'omit',
            redirect: 'follow',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({
              action: 'saveAppointments',
              branch: LEGACY_APPT_BRANCH,
              updatedBy: staffName,
              appointments: [legacyRow]
            })
          }, 15000);
          if (fbRes && fbRes.ok) {
            const fbJson = await fbRes.json();
            if (fbJson && fbJson.success === true) {
              lastSyncIso = nowIso;
              saveLocalCache();
              return { ok: true, cloudSynced: true, mode: 'fallback_appointments', bookingId: id, status };
            }
          }
        }
      }
      return { ok: false, cloudSynced: false, error: 'Failed to sync status to cloud' };
    } catch (err) {
      return { ok: false, cloudSynced: false, error: err && err.message ? err.message : String(err) };
    }
  }

  function buildWhatsAppConfirmationMessage(booking) {
    const total = booking.unitPrice > 0 ? (`RM ${(booking.unitPrice * booking.qty).toFixed(2)}`) : '';
    return [
      `Hello ${booking.customerName}, greetings from ${BRANCH_FULL_NAME}! 👋`,
      '',
      `✅ Your promo item reservation is confirmed:`,
      `• Ref: ${booking.bookingId}`,
      `• Item: ${booking.itemName}`,
      `• Qty: ${booking.qty}${total ? ` (Est. ${total})` : ''}`,
      `• Outlet: ${BRANCH_FULL_NAME} (${BRANCH_CODE})`,
      '',
      `Please drop by ${BRANCH_FULL_NAME} counter or reply here to arrange pickup/delivery. Thank you! 😊`
    ].join('\n');
  }

  function sendWhatsAppConfirmation(bookingId) {
    const b = bookingsMap[bookingId];
    if (!b || !b.phone) return;
    const msg = buildWhatsAppConfirmationMessage(b);
    if (typeof window !== 'undefined' && typeof window.openUniversalWhatsApp === 'function') {
      window.openUniversalWhatsApp(b.phone, msg);
    } else if (typeof window !== 'undefined') {
      const url = `https://api.whatsapp.com/send?phone=${encodeURIComponent(b.phone)}&text=${encodeURIComponent(msg)}`;
      window.open(url, '_blank');
    }
  }

  function exportBookingsCsv() {
    const list = getFilteredBookings();
    const headers = ['Booking Ref', 'Customer Name', 'Phone Number', 'Item Booking', 'Item Code', 'Campaign', 'Unit Price (RM)', 'Qty', 'Est. Subtotal (RM)', 'Status', 'Booked At', 'Notes'];
    const escCsv = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = [headers.map(escCsv).join(',')];
    list.forEach(b => {
      const subtotal = b.unitPrice > 0 ? (b.unitPrice * b.qty).toFixed(2) : '0.00';
      rows.push([
        b.bookingId, b.customerName, formatDisplayPhone(b.phone), b.itemName,
        b.itemCode, b.campaignName || b.campaignId, (Number(b.unitPrice) || 0).toFixed(2),
        b.qty, subtotal, b.status, formatDisplayDateTime(b.createdAt), b.notes
      ].map(escCsv).join(','));
    });
    const csvContent = '\uFEFF' + rows.join('\r\n');
    try {
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `PMG_KS01_Promo_Bookings_${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        if (a.parentNode) a.parentNode.removeChild(a);
        URL.revokeObjectURL(url);
      }, 300);
    } catch (_) {}
    return csvContent;
  }

  function getFilteredBookings() {
    const all = getAllBookings();
    const q = (uiState.search || '').trim().toLowerCase();
    return all.filter(b => {
      if (uiState.status !== 'all' && String(b.status || '').toLowerCase() !== uiState.status.toLowerCase()) {
        return false;
      }
      if (uiState.campaignId !== 'all' && String(b.campaignId || '') !== uiState.campaignId) {
        return false;
      }
      if (q) {
        const hay = `${b.customerName} ${b.phone} ${formatDisplayPhone(b.phone)} ${b.itemName} ${b.bookingId} ${b.campaignName || b.campaignId} ${b.notes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function getStatusBadgeClass(status) {
    switch (normalizeStatus(status)) {
      case 'Confirmed': return 'bg-sky-100 text-sky-800 border-sky-200';
      case 'Collected': return 'bg-emerald-100 text-emerald-800 border-emerald-200';
      case 'Cancelled': return 'bg-rose-100 text-rose-700 border-rose-200';
      default: return 'bg-amber-100 text-amber-800 border-amber-200';
    }
  }

  function updateLiveBookingBadges() {
    if (typeof document === 'undefined') return;
    const all = getAllBookings();
    const activeCount = all.filter(b => b.status === 'Booked' || b.status === 'Confirmed').length;
    const totalCount = all.length;

    const hubTabBadge = document.getElementById('hubPromoBookingsTabBadge');
    if (hubTabBadge) {
      hubTabBadge.textContent = String(activeCount || totalCount);
      if (totalCount > 0) hubTabBadge.classList.remove('hidden');
      else hubTabBadge.classList.add('hidden');
    }
    const hubCountBadge = document.getElementById('hubPromoBookingsCountBadge');
    if (hubCountBadge) {
      hubCountBadge.textContent = `${totalCount} Booking${totalCount === 1 ? '' : 's'}`;
    }
    const promoBadge = document.getElementById('promoLiveBookingsBadge');
    if (promoBadge) {
      promoBadge.textContent = String(activeCount || totalCount);
    }
    const lastSyncEl = document.getElementById('hubPromoBookingsLastSync');
    if (lastSyncEl) {
      lastSyncEl.textContent = lastSyncIso ? `Synced ${formatDisplayDateTime(lastSyncIso)}` : 'Ready to sync';
    }
  }

  function renderSyncSpinners(spinning) {
    if (typeof document === 'undefined') return;
    document.querySelectorAll('.pmg-promo-bookings-refresh-icon').forEach(el => {
      if (spinning) el.classList.add('fa-spin');
      else el.classList.remove('fa-spin');
    });
  }

  function renderBookingsInto(containerId) {
    if (typeof document === 'undefined') return;
    const host = document.getElementById(containerId);
    if (!host) return;
    mountedContainers.add(containerId);

    const all = getAllBookings();
    const filtered = getFilteredBookings();

    const activeNonCancelled = all.filter(b => b.status !== 'Cancelled');
    const totalBookings = all.length;
    const totalQtyReserved = activeNonCancelled.reduce((sum, b) => sum + (Number(b.qty) || 0), 0);
    const totalEstRm = activeNonCancelled.reduce((sum, b) => sum + ((Number(b.unitPrice) || 0) * (Number(b.qty) || 0)), 0);
    const pendingCount = all.filter(b => b.status === 'Booked').length;

    // Collect distinct campaigns for dropdown
    const campaignOpts = {};
    all.forEach(b => {
      if (b.campaignId) {
        campaignOpts[b.campaignId] = b.campaignName || b.campaignId;
      }
    });

    const statusPills = ['all', 'Booked', 'Confirmed', 'Collected', 'Cancelled'];
    const defaultItemName = (typeof window !== 'undefined' && window.promoActiveCampaign && window.promoActiveCampaign.productName)
      || 'JH NUTRITION® OXXYMAX (20 Sachet x 10g)';
    const defaultPrice = (typeof window !== 'undefined' && window.promoActiveCampaign && (window.promoActiveCampaign.promoPrice || window.promoActiveCampaign.defaultPrice))
      || 88.8;
    const defaultCampId = (typeof window !== 'undefined' && window.promoActiveCampaign && window.promoActiveCampaign.id)
      || 'oxxymax-seniorcare-28dec2026';

    host.innerHTML = `
      <div class="bg-white rounded-2xl shadow-sm border border-emerald-200 overflow-hidden">
        <!-- Header Bar -->
        <div class="px-5 py-4 bg-gradient-to-r from-emerald-50 via-teal-50/40 to-white border-b border-emerald-100 flex items-center justify-between gap-3 flex-wrap">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-xs shrink-0">
              <i class="fa-solid fa-bag-shopping text-base"></i>
            </div>
            <div>
              <div class="flex items-center gap-2 flex-wrap">
                <h3 class="text-base font-black text-gray-900">Live Customer Promo Item Bookings</h3>
                <span class="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                  ${totalBookings} Total · ${totalQtyReserved} Qty Reserved
                </span>
              </div>
              <p class="text-[11px] text-gray-500 mt-0.5">
                Synced live from PMG Pharmacy Kota Sentosa public booking link (${lastSyncIso ? 'Last sync: ' + escHtml(formatDisplayDateTime(lastSyncIso)) : 'Cloud connected'})
              </p>
            </div>
          </div>

          <div class="flex items-center gap-2 flex-wrap">
            <button type="button" onclick="window.pmgPromoBookings.pullBookingsFromCloud(false)"
              class="px-3 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer">
              <i class="fa-solid fa-arrows-rotate pmg-promo-bookings-refresh-icon ${isSyncing ? 'fa-spin' : ''}"></i>
              <span>Refresh Cloud</span>
            </button>
            <button type="button" onclick="window.pmgPromoBookings.toggleWalkInForm()"
              class="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-2xs transition cursor-pointer">
              <i class="fa-solid fa-plus"></i>
              <span>Add Walk-in Booking</span>
            </button>
            <button type="button" onclick="window.pmgPromoBookings.exportBookingsCsv()"
              class="px-3 py-1.5 rounded-xl bg-white hover:bg-gray-50 text-gray-700 border border-gray-300 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer">
              <i class="fa-solid fa-file-csv text-emerald-600"></i>
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        <!-- KPI Strip -->
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 bg-slate-50/70 border-b border-gray-100">
          <div class="bg-white rounded-xl p-3 border border-gray-200">
            <div class="text-[10px] font-bold uppercase tracking-wider text-gray-500">Total Bookings</div>
            <div class="text-2xl font-black text-gray-900 mt-0.5">${totalBookings}</div>
          </div>
          <div class="bg-white rounded-xl p-3 border border-emerald-200">
            <div class="text-[10px] font-bold uppercase tracking-wider text-emerald-700">Total Qty Reserved</div>
            <div class="text-2xl font-black text-emerald-600 mt-0.5">${totalQtyReserved}</div>
          </div>
          <div class="bg-white rounded-xl p-3 border border-blue-200">
            <div class="text-[10px] font-bold uppercase tracking-wider text-blue-700">Est. Value (RM)</div>
            <div class="text-2xl font-black text-blue-700 mt-0.5">RM ${totalEstRm.toFixed(2)}</div>
          </div>
          <div class="bg-white rounded-xl p-3 border border-amber-200">
            <div class="text-[10px] font-bold uppercase tracking-wider text-amber-700">Pending / Booked</div>
            <div class="text-2xl font-black text-amber-600 mt-0.5">${pendingCount}</div>
          </div>
        </div>

        <!-- Inline Walk-in / Manual Booking Form -->
        ${uiState.showWalkInForm ? `
        <div class="p-4 bg-emerald-50/60 border-b border-emerald-200">
          <div class="text-xs font-extrabold text-emerald-900 mb-2 flex items-center justify-between">
            <span>➕ Add Walk-in / WhatsApp Manual Promo Booking (Syncs to Google Cloud)</span>
            <button type="button" onclick="window.pmgPromoBookings.toggleWalkInForm()" class="text-gray-500 hover:text-gray-800 text-xs font-bold cursor-pointer">✕ Close</button>
          </div>
          <form onsubmit="window.pmgPromoBookings.handleWalkInSubmit(event, '${escHtml(containerId)}')" class="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <input type="text" name="customerName" required placeholder="Customer Name *"
              class="sm:col-span-3 text-xs bg-white border border-gray-300 rounded-lg px-2.5 py-2 focus:ring-2 focus:ring-emerald-500 outline-none">
            <input type="tel" name="phone" required placeholder="Phone (e.g. 012-8887766) *"
              class="sm:col-span-2 text-xs font-mono bg-white border border-gray-300 rounded-lg px-2.5 py-2 focus:ring-2 focus:ring-emerald-500 outline-none">
            <input type="text" name="itemName" required value="${escHtml(defaultItemName)}" placeholder="Item Booking *"
              class="sm:col-span-3 text-xs bg-white border border-gray-300 rounded-lg px-2.5 py-2 focus:ring-2 focus:ring-emerald-500 outline-none">
            <input type="number" name="unitPrice" step="0.01" min="0" value="${Number(defaultPrice).toFixed(2)}" placeholder="Price RM"
              class="sm:col-span-1 text-xs font-mono bg-white border border-gray-300 rounded-lg px-2 py-2 focus:ring-2 focus:ring-emerald-500 outline-none">
            <input type="number" name="qty" min="1" max="99" value="1" required placeholder="Qty *"
              class="sm:col-span-1 text-xs font-mono font-bold bg-white border border-gray-300 rounded-lg px-2 py-2 focus:ring-2 focus:ring-emerald-500 outline-none">
            <input type="hidden" name="campaignId" value="${escHtml(defaultCampId)}">
            <input type="text" name="notes" placeholder="Notes (optional)"
              class="sm:col-span-2 text-xs bg-white border border-gray-300 rounded-lg px-2.5 py-2 focus:ring-2 focus:ring-emerald-500 outline-none">
            <div class="sm:col-span-12 flex justify-end">
              <button type="submit" class="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shadow-xs cursor-pointer">
                💾 Save &amp; Sync Booking to Cloud
              </button>
            </div>
          </form>
        </div>` : ''}

        <!-- Filter Bar -->
        <div class="px-4 py-3 border-b border-gray-100 flex items-center justify-between gap-2.5 flex-wrap bg-white">
          <div class="flex items-center gap-2 flex-wrap flex-1 min-w-[220px]">
            <div class="relative flex-1 min-w-[180px] max-w-xs">
              <i class="fa-solid fa-magnifying-glass text-gray-400 text-xs absolute left-3 top-1/2 -translate-y-1/2"></i>
              <input type="text" value="${escHtml(uiState.search)}"
                oninput="window.pmgPromoBookings.setFilter('search', this.value)"
                placeholder="Search customer, phone, item, ref..."
                class="w-full pl-8 pr-3 py-1.5 text-xs border border-gray-300 rounded-lg bg-gray-50 focus:bg-white focus:ring-2 focus:ring-emerald-500 outline-none">
            </div>
            <select onchange="window.pmgPromoBookings.setFilter('campaignId', this.value)"
              class="text-xs font-semibold text-gray-700 bg-gray-50 border border-gray-300 rounded-lg px-2.5 py-1.5 focus:ring-2 focus:ring-emerald-500 outline-none max-w-[210px]">
              <option value="all" ${uiState.campaignId === 'all' ? 'selected' : ''}>All Campaigns</option>
              ${Object.keys(campaignOpts).map(cid => `<option value="${escHtml(cid)}" ${uiState.campaignId === cid ? 'selected' : ''}>${escHtml(campaignOpts[cid])}</option>`).join('')}
            </select>
          </div>

          <div class="flex items-center gap-1 flex-wrap">
            ${statusPills.map(st => {
              const active = uiState.status === st;
              const label = st === 'all' ? 'All' : st;
              return `<button type="button" onclick="window.pmgPromoBookings.setFilter('status', '${st}')"
                class="px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${active ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'}">
                ${escHtml(label)}
              </button>`;
            }).join('')}
          </div>
        </div>

        <!-- Responsive Bookings Table -->
        <div class="overflow-x-auto">
          ${filtered.length === 0 ? `
            <div class="p-8 text-center text-gray-500">
              <div class="text-3xl mb-2">📦</div>
              <p class="text-sm font-bold text-gray-700">No customer promo bookings yet</p>
              <p class="text-xs text-gray-500 mt-1">When customers reserve promo stock via your short WhatsApp booking link, their <strong>Customer Name</strong>, <strong>Phone Number</strong>, <strong>Item Booking</strong>, and <strong>Qty</strong> appear here automatically across all PCs.</p>
            </div>
          ` : `
            <table class="w-full text-left border-collapse text-xs">
              <thead>
                <tr class="bg-gray-50 text-gray-500 uppercase text-[10px] font-extrabold tracking-wider border-b border-gray-200">
                  <th class="py-2.5 px-3">Customer Name</th>
                  <th class="py-2.5 px-3">Phone Number</th>
                  <th class="py-2.5 px-3">Item Booking</th>
                  <th class="py-2.5 px-3 text-center">Qty</th>
                  <th class="py-2.5 px-3">Booked At</th>
                  <th class="py-2.5 px-3">Notes</th>
                  <th class="py-2.5 px-3">Status &amp; Actions</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-gray-100">
                ${filtered.map(b => {
                  const subRm = (Number(b.unitPrice) || 0) * (Number(b.qty) || 1);
                  return `
                    <tr class="hover:bg-emerald-50/30 transition">
                      <td class="py-2.5 px-3">
                        <div class="font-extrabold text-gray-900">${escHtml(b.customerName)}</div>
                        <div class="text-[10px] font-mono text-gray-400">${escHtml(b.bookingId)}</div>
                      </td>
                      <td class="py-2.5 px-3 whitespace-nowrap">
                        <div class="font-mono font-bold text-gray-800">${escHtml(formatDisplayPhone(b.phone))}</div>
                        <button type="button" onclick="window.pmgPromoBookings.sendWhatsAppConfirmation('${escHtml(b.bookingId)}')"
                          class="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-[10px] font-bold cursor-pointer">
                          <i class="fa-brands fa-whatsapp"></i> Confirm WA
                        </button>
                      </td>
                      <td class="py-2.5 px-3 max-w-[240px]">
                        <div class="font-bold text-gray-900 leading-snug">${escHtml(b.itemName)}</div>
                        <div class="text-[10px] text-gray-500 mt-0.5">
                          ${b.unitPrice > 0 ? `RM ${Number(b.unitPrice).toFixed(2)}/unit` : ''}${b.campaignId ? ` · ${escHtml(b.campaignId)}` : ''}
                        </div>
                      </td>
                      <td class="py-2.5 px-3 text-center whitespace-nowrap">
                        <span class="inline-flex items-center justify-center min-w-[28px] px-2 py-0.5 rounded-full bg-emerald-600 text-white font-black text-xs">
                          ${Number(b.qty) || 1}
                        </span>
                        ${subRm > 0 ? `<div class="text-[10px] font-bold text-emerald-700 mt-0.5">RM ${subRm.toFixed(2)}</div>` : ''}
                      </td>
                      <td class="py-2.5 px-3 whitespace-nowrap text-gray-600 font-medium">
                        ${escHtml(formatDisplayDateTime(b.createdAt))}
                      </td>
                      <td class="py-2.5 px-3 max-w-[160px] text-gray-600">
                        ${b.notes ? escHtml(b.notes) : '<span class="text-gray-300">—</span>'}
                      </td>
                      <td class="py-2.5 px-3 whitespace-nowrap">
                        <div class="flex items-center gap-1.5">
                          <select onchange="window.pmgPromoBookings.updateBookingStatus('${escHtml(b.bookingId)}', this.value)"
                            class="text-[11px] font-extrabold rounded-lg px-2 py-1 border cursor-pointer ${getStatusBadgeClass(b.status)}">
                            <option value="Booked" ${b.status === 'Booked' ? 'selected' : ''}>Booked</option>
                            <option value="Confirmed" ${b.status === 'Confirmed' ? 'selected' : ''}>Confirmed</option>
                            <option value="Collected" ${b.status === 'Collected' ? 'selected' : ''}>Collected</option>
                            <option value="Cancelled" ${b.status === 'Cancelled' ? 'selected' : ''}>Cancelled</option>
                          </select>
                          <button type="button" onclick="window.pmgPromoBookings.deleteBooking('${escHtml(b.bookingId)}')"
                            title="Delete / Archive booking"
                            class="p-1.5 rounded-lg text-gray-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer">
                            <i class="fa-solid fa-trash-can text-[11px]"></i>
                          </button>
                        </div>
                      </td>
                    </tr>`;
                }).join('')}
              </tbody>
            </table>
          `}
        </div>
      </div>
    `;

    updateLiveBookingBadges();
  }

  function renderAllMounted() {
    mountedContainers.forEach(cid => renderBookingsInto(cid));
  }

  function setFilter(key, val) {
    uiState[key] = val;
    renderAllMounted();
  }

  function toggleWalkInForm() {
    uiState.showWalkInForm = !uiState.showWalkInForm;
    renderAllMounted();
  }

  async function handleWalkInSubmit(evt, containerId) {
    if (evt && typeof evt.preventDefault === 'function') evt.preventDefault();
    const form = evt && evt.target;
    if (!form) return;
    const fd = new FormData(form);
    const res = await submitPromoBooking({
      customerName: String(fd.get('customerName') || '').trim(),
      phone: String(fd.get('phone') || '').trim(),
      itemName: String(fd.get('itemName') || '').trim(),
      unitPrice: parseFloat(String(fd.get('unitPrice') || '0')) || 0,
      qty: parseInt(String(fd.get('qty') || '1'), 10) || 1,
      campaignId: String(fd.get('campaignId') || 'walkin').trim(),
      notes: String(fd.get('notes') || '').trim(),
      source: 'staff_manual',
      updatedBy: getCurrentStaffName()
    });
    if (res && res.ok) {
      uiState.showWalkInForm = false;
      renderAllMounted();
      if (typeof window !== 'undefined' && typeof window.showPromoToast === 'function') {
        window.showPromoToast('✅ Walk-in promo booking saved & synced to Google Cloud!');
      }
    } else if (typeof window !== 'undefined' && typeof window.alert === 'function') {
      window.alert('Could not save booking to cloud: ' + ((res && res.error) || 'Unknown error'));
    }
  }

  function deleteBooking(bookingId) {
    if (typeof window !== 'undefined' && typeof window.confirm === 'function') {
      if (!window.confirm('Delete / archive this promo booking across all PCs?')) return;
    }
    return updateBookingStatus(bookingId, 'DELETED');
  }

  function bindAutoSyncListeners() {
    if (autoListenersBound || typeof window === 'undefined') return;
    autoListenersBound = true;

    const throttledPull = () => {
      if (Date.now() - lastPullMs < 15000) return;
      pullBookingsFromCloud(true).catch(() => {});
    };

    try {
      window.addEventListener('focus', throttledPull);
      if (typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') throttledPull();
        });
      }
      if (!pollTimerId && typeof setInterval === 'function') {
        pollTimerId = setInterval(() => {
          if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
          if (mountedContainers.size > 0) {
            pullBookingsFromCloud(true).catch(() => {});
          }
        }, 60000);
      }
    } catch (_) {}
  }

  function initHubBookings() {
    loadLocalCache();
    if (typeof document !== 'undefined') {
      if (document.getElementById('hubPromoBookingsContainer')) {
        renderBookingsInto('hubPromoBookingsContainer');
      }
      if (document.getElementById('promoBookingsPanelContainer')) {
        renderBookingsInto('promoBookingsPanelContainer');
      }
    }
    updateLiveBookingBadges();
    bindAutoSyncListeners();
    pullBookingsFromCloud(true).catch(() => {});
  }

  function onHubTabActivated() {
    loadLocalCache();
    if (typeof document !== 'undefined' && document.getElementById('hubPromoBookingsContainer')) {
      renderBookingsInto('hubPromoBookingsContainer');
    }
    pullBookingsFromCloud(true).catch(() => {});
  }

  function copyQuickBookingLink(slug = 'oxxymax') {
    let baseUrl = 'https://williamchai1.github.io/Pharmacy-Branch-Management-Hub/book/';
    try {
      if (typeof window !== 'undefined' && window.location && /^https?:/i.test(window.location.origin) && !/localhost|127\.0\.0\.1|pmg-hub\.local/i.test(window.location.hostname || '')) {
        const pathStr = window.location.pathname || '';
        baseUrl = window.location.origin + pathStr.replace(/\/[^/]*$/, '/book/');
      }
    } catch (_) {}
    const rawUrl = `${baseUrl}?c=${encodeURIComponent(slug)}`;
    const shortUrl = (typeof window !== 'undefined' && typeof window.pmgGetCachedShortUrl === 'function')
      ? (window.pmgGetCachedShortUrl(rawUrl) || rawUrl)
      : rawUrl;
    if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(shortUrl).catch(() => {});
    }
    return shortUrl;
  }

  const api = {
    PMG_PDPA_FORBIDDEN_CLOUD_FIELDS,
    sanitizePromoBookingForCloud,
    mapBookingToLegacyAppointmentRow,
    decodeLegacyAppointmentRow,
    submitPromoBooking,
    pullBookingsFromCloud,
    updateBookingStatus,
    deleteBooking,
    getAllBookings,
    getFilteredBookings,
    renderBookingsInto,
    renderAllMounted,
    updateLiveBookingBadges,
    initHubBookings,
    onHubTabActivated,
    setFilter,
    toggleWalkInForm,
    handleWalkInSubmit,
    sendWhatsAppConfirmation,
    buildWhatsAppConfirmationMessage,
    exportBookingsCsv,
    copyQuickBookingLink,
    formatDisplayPhone,
    getLastCloudMode: () => lastCloudMode,
    _resetForTest: () => {
      bookingsMap = {};
      tombstonesMap = {};
      lastSyncIso = '';
      lastPullMs = 0;
      lastCloudMode = '';
      isSyncing = false;
      mountedContainers.clear();
      uiState.search = '';
      uiState.campaignId = 'all';
      uiState.status = 'all';
      uiState.showWalkInForm = false;
    }
  };

  if (typeof window !== 'undefined') {
    window.pmgPromoBookings = api;
    window.syncPromoBookingsFromCloud = pullBookingsFromCloud;
    window.sanitizePromoBookingForCloud = sanitizePromoBookingForCloud;
  }
})();
