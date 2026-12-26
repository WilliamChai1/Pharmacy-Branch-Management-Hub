// background.js — MV3 Service Worker for PMG WhatsApp Promo Auto-Pilot
// Strictly zero global mutable state; all state persisted in chrome.storage.session / chrome.storage.local.
'use strict';

const SESSION_JOB_KEY = 'activeJob';
const LOCAL_STATS_KEY = 'dailyStats';
const PROMO_HUB_URL = 'https://williamchai1.github.io/Pharmacy-Branch-Management-Hub/promo/';

function getLocalDateKey() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

async function readDailyStats() {
  const today = getLocalDateKey();
  const stored = await chrome.storage.local.get(LOCAL_STATS_KEY);
  const stats = stored && stored[LOCAL_STATS_KEY];
  if (!stats || stats.date !== today) {
    return {
      date: today,
      sentCount: 0,
      skippedCount: 0,
      lastCustomer: '',
      lastStatus: 'Idle'
    };
  }
  return stats;
}

async function updateDailyStats(updater) {
  const current = await readDailyStats();
  const next = updater(current);
  await chrome.storage.local.set({ [LOCAL_STATS_KEY]: next });
  return next;
}

async function setBadge(text, color) {
  try {
    await chrome.action.setBadgeText({ text: text || '' });
    if (color) {
      await chrome.action.setBadgeBackgroundColor({ color });
    }
  } catch (_) {}
}

async function sendTabMessageSafe(tabId, message) {
  if (!tabId && tabId !== 0) return null;
  try {
    return await chrome.tabs.sendMessage(tabId, message);
  } catch (_) {
    return null;
  }
}

async function handleStartJob(payload, sender) {
  const promoTabId = sender && sender.tab ? sender.tab.id : null;
  const rawJob = payload && payload.job ? payload.job : {};
  const jobId = String(rawJob.jobId || '').trim();
  const waWebUrl = String(rawJob.waWebUrl || '').trim();

  if (!jobId || !waWebUrl.startsWith('https://web.whatsapp.com/')) {
    return { ok: false, error: 'Invalid WhatsApp Web job payload.' };
  }

  const activeJob = {
    jobId,
    promoTabId,
    waTabId: null,
    phone: String(rawJob.phone || ''),
    customerName: String(rawJob.customerName || 'Customer'),
    message: String(rawJob.message || ''),
    waWebUrl,
    attachPoster: Boolean(rawJob.attachPoster),
    posterDataUrl: rawJob.posterDataUrl ? String(rawJob.posterDataUrl) : '',
    posterFileName: String(rawJob.posterFileName || 'promo-poster.png'),
    langLabel: String(rawJob.langLabel || ''),
    startedAt: new Date().toISOString(),
    dispatched: false
  };

  await chrome.storage.session.set({ [SESSION_JOB_KEY]: activeJob });
  await setBadge('RUN', '#059669');

  try {
    const existingTabs = await chrome.tabs.query({ url: 'https://web.whatsapp.com/*' });
    let waTab = null;

    if (existingTabs && existingTabs.length > 0) {
      const targetTab = existingTabs[0];
      waTab = await chrome.tabs.update(targetTab.id, { url: waWebUrl, active: true });
      if (targetTab.windowId !== undefined) {
        try {
          await chrome.windows.update(targetTab.windowId, { focused: true });
        } catch (_) {}
      }
    } else {
      waTab = await chrome.tabs.create({ url: waWebUrl, active: true });
    }

    activeJob.waTabId = waTab ? waTab.id : null;
    await chrome.storage.session.set({ [SESSION_JOB_KEY]: activeJob });

    await updateDailyStats((s) => ({
      ...s,
      lastCustomer: activeJob.customerName,
      lastStatus: 'Opening WhatsApp Web...'
    }));

    return { ok: true, accepted: true, jobId, waTabId: activeJob.waTabId };
  } catch (err) {
    await chrome.storage.session.remove(SESSION_JOB_KEY);
    await setBadge('', '#059669');
    return { ok: false, error: (err && err.message) ? err.message : String(err) };
  }
}

async function handleWaContentReady(sender) {
  const stored = await chrome.storage.session.get(SESSION_JOB_KEY);
  const activeJob = stored && stored[SESSION_JOB_KEY];
  if (!activeJob || activeJob.dispatched) {
    return { hasJob: false };
  }
  const senderTabId = sender && sender.tab ? sender.tab.id : null;
  const senderUrl = sender && sender.tab && sender.tab.url ? String(sender.tab.url) : '';
  const matchesTargetTab = (activeJob.waTabId !== null && senderTabId === activeJob.waTabId) ||
    (activeJob.waTabId === null && senderUrl.startsWith('https://web.whatsapp.com/send'));

  if (!matchesTargetTab) {
    return { hasJob: false };
  }

  activeJob.dispatched = true;
  if (activeJob.waTabId === null && senderTabId !== null) {
    activeJob.waTabId = senderTabId;
  }
  await chrome.storage.session.set({ [SESSION_JOB_KEY]: activeJob });
  return { hasJob: true, job: activeJob };
}

async function handleWaJobResult(message) {
  const stored = await chrome.storage.session.get(SESSION_JOB_KEY);
  const activeJob = stored && stored[SESSION_JOB_KEY];
  if (!activeJob) {
    return { ok: true, ignored: true };
  }
  if (message.jobId && activeJob.jobId && message.jobId !== activeJob.jobId) {
    return { ok: true, ignored: true };
  }

  await chrome.storage.session.remove(SESSION_JOB_KEY);
  await setBadge('', '#059669');

  const isSuccess = Boolean(message.ok);
  const isSkipped = message.code === 'INVALID_NUMBER';

  await updateDailyStats((s) => ({
    ...s,
    sentCount: isSuccess ? (s.sentCount + 1) : s.sentCount,
    skippedCount: isSkipped ? (s.skippedCount + 1) : s.skippedCount,
    lastCustomer: activeJob.customerName,
    lastStatus: isSuccess
      ? (message.posterAttached ? 'Sent (poster + text)' : 'Sent (text)')
      : (message.error || message.code || 'Paused')
  }));

  if (activeJob.promoTabId !== null) {
    try {
      const promoTab = await chrome.tabs.update(activeJob.promoTabId, { active: true });
      if (promoTab && promoTab.windowId !== undefined) {
        try {
          await chrome.windows.update(promoTab.windowId, { focused: true });
        } catch (_) {}
      }
    } catch (_) {}

    await sendTabMessageSafe(activeJob.promoTabId, {
      type: 'PMG_EXT_JOB_RESULT',
      jobId: activeJob.jobId,
      ok: isSuccess,
      code: message.code || (isSuccess ? 'OK' : 'ERROR'),
      error: message.error || '',
      posterAttached: Boolean(message.posterAttached),
      sentAt: message.sentAt || new Date().toISOString()
    });
  }

  return { ok: true };
}

async function handleAbortJob() {
  const stored = await chrome.storage.session.get(SESSION_JOB_KEY);
  const activeJob = stored && stored[SESSION_JOB_KEY];
  await chrome.storage.session.remove(SESSION_JOB_KEY);
  await setBadge('', '#059669');

  if (!activeJob) {
    return { ok: true, hadJob: false };
  }

  await updateDailyStats((s) => ({
    ...s,
    lastStatus: 'Stopped by user'
  }));

  if (activeJob.waTabId !== null) {
    await sendTabMessageSafe(activeJob.waTabId, {
      type: 'PMG_WA_ABORT',
      jobId: activeJob.jobId
    });
  }
  if (activeJob.promoTabId !== null) {
    await sendTabMessageSafe(activeJob.promoTabId, {
      type: 'PMG_EXT_ABORTED',
      jobId: activeJob.jobId
    });
  }

  return { ok: true, hadJob: true };
}

async function handleOpenPromoBroadcaster() {
  const existing = await chrome.tabs.query({
    url: [
      'https://williamchai1.github.io/Pharmacy-Branch-Management-Hub/promo/*',
      'http://localhost/*/promo/*',
      'http://127.0.0.1/*/promo/*'
    ]
  });
  if (existing && existing.length > 0) {
    const tab = await chrome.tabs.update(existing[0].id, { active: true });
    if (tab && tab.windowId !== undefined) {
      try {
        await chrome.windows.update(tab.windowId, { focused: true });
      } catch (_) {}
    }
    return { ok: true, reused: true };
  }
  await chrome.tabs.create({ url: PROMO_HUB_URL, active: true });
  return { ok: true, reused: false };
}

// Top-level synchronous listener registrations (required for MV3 service worker restarts)
chrome.runtime.onInstalled.addListener(async () => {
  const stats = await readDailyStats();
  await chrome.storage.local.set({ [LOCAL_STATS_KEY]: stats });
  await setBadge('', '#059669');
});

chrome.tabs.onUpdated.addListener(async (tabId, changeInfo) => {
  if (!changeInfo || changeInfo.status !== 'complete') return;
  const stored = await chrome.storage.session.get(SESSION_JOB_KEY);
  const activeJob = stored && stored[SESSION_JOB_KEY];
  if (!activeJob || activeJob.dispatched || activeJob.waTabId !== tabId) return;

  activeJob.dispatched = true;
  await chrome.storage.session.set({ [SESSION_JOB_KEY]: activeJob });
  await sendTabMessageSafe(tabId, {
    type: 'PMG_WA_EXECUTE_JOB',
    job: activeJob
  });
});

chrome.tabs.onRemoved.addListener(async (tabId) => {
  const stored = await chrome.storage.session.get(SESSION_JOB_KEY);
  const activeJob = stored && stored[SESSION_JOB_KEY];
  if (!activeJob || activeJob.waTabId !== tabId) return;

  await chrome.storage.session.remove(SESSION_JOB_KEY);
  await setBadge('', '#059669');

  await updateDailyStats((s) => ({
    ...s,
    lastStatus: 'WhatsApp Web tab closed'
  }));

  if (activeJob.promoTabId !== null) {
    await sendTabMessageSafe(activeJob.promoTabId, {
      type: 'PMG_EXT_JOB_RESULT',
      jobId: activeJob.jobId,
      ok: false,
      code: 'TAB_CLOSED',
      error: 'WhatsApp Web tab was closed before send completed.',
      posterAttached: false
    });
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  const msgType = message && message.type;
  if (!msgType) return false;

  (async () => {
    try {
      if (msgType === 'PMG_EXT_PING') {
        sendResponse({ ok: true, version: chrome.runtime.getManifest().version });
        return;
      }
      if (msgType === 'PMG_EXT_GET_STATUS') {
        const stored = await chrome.storage.session.get(SESSION_JOB_KEY);
        const dailyStats = await readDailyStats();
        sendResponse({
          ok: true,
          version: chrome.runtime.getManifest().version,
          activeJob: (stored && stored[SESSION_JOB_KEY]) || null,
          dailyStats
        });
        return;
      }
      if (msgType === 'PMG_EXT_START_JOB') {
        sendResponse(await handleStartJob(message, sender));
        return;
      }
      if (msgType === 'PMG_WA_CONTENT_READY') {
        sendResponse(await handleWaContentReady(sender));
        return;
      }
      if (msgType === 'PMG_WA_JOB_RESULT') {
        sendResponse(await handleWaJobResult(message));
        return;
      }
      if (msgType === 'PMG_EXT_ABORT_JOB') {
        sendResponse(await handleAbortJob());
        return;
      }
      if (msgType === 'PMG_EXT_OPEN_PROMO') {
        sendResponse(await handleOpenPromoBroadcaster());
        return;
      }
      sendResponse({ ok: false, error: 'Unknown message type: ' + msgType });
    } catch (err) {
      sendResponse({ ok: false, error: (err && err.message) ? err.message : String(err) });
    }
  })();

  return true;
});
