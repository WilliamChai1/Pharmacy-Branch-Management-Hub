// content-promo.js — Isolated-world bridge between PMG Promo Broadcaster page and MV3 extension
'use strict';

(function initPromoBridge() {
  const PAGE_SOURCE = 'PMG_PROMO_PAGE';
  const EXT_SOURCE = 'PMG_PROMO_EXT';

  function getExtVersion() {
    try {
      return chrome.runtime.getManifest().version;
    } catch (_) {
      return '1.0.0';
    }
  }

  function postToPage(payload) {
    window.postMessage(
      Object.assign({ source: EXT_SOURCE }, payload),
      window.location.origin
    );
  }

  // Announce readiness immediately so the Promo Broadcaster detects the helper without waiting
  postToPage({ type: 'PONG', version: getExtVersion() });

  window.addEventListener('message', async (ev) => {
    if (ev.source !== window) return;
    if (ev.origin !== window.location.origin) return;
    const data = ev.data;
    if (!data || data.source !== PAGE_SOURCE) return;

    if (data.type === 'PING') {
      try {
        const res = await chrome.runtime.sendMessage({ type: 'PMG_EXT_PING' });
        postToPage({
          type: 'PONG',
          version: (res && res.version) || getExtVersion()
        });
      } catch (err) {
        postToPage({
          type: 'PONG',
          version: getExtVersion()
        });
      }
      return;
    }

    if (data.type === 'SEND_WHATSAPP_JOB') {
      const job = data.job || {};
      try {
        const res = await chrome.runtime.sendMessage({
          type: 'PMG_EXT_START_JOB',
          job
        });
        if (!res || !res.ok) {
          postToPage({
            type: 'JOB_RESULT',
            jobId: job.jobId || '',
            ok: false,
            code: 'START_FAILED',
            error: (res && res.error) || 'Could not start WhatsApp Web send job.',
            posterAttached: false
          });
        }
      } catch (err) {
        postToPage({
          type: 'JOB_RESULT',
          jobId: job.jobId || '',
          ok: false,
          code: 'BRIDGE_ERROR',
          error: (err && err.message) ? err.message : 'Extension reloaded. Please refresh this page.',
          posterAttached: false
        });
      }
      return;
    }

    if (data.type === 'ABORT_JOB') {
      try {
        await chrome.runtime.sendMessage({ type: 'PMG_EXT_ABORT_JOB' });
      } catch (_) {}
    }
  });

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (!message || !message.type) return false;
    if (message.type === 'PMG_EXT_JOB_RESULT') {
      postToPage({
        type: 'JOB_RESULT',
        jobId: message.jobId || '',
        ok: Boolean(message.ok),
        code: message.code || (message.ok ? 'OK' : 'ERROR'),
        error: message.error || '',
        posterAttached: Boolean(message.posterAttached),
        sentAt: message.sentAt || ''
      });
      sendResponse({ received: true });
      return false;
    }
    if (message.type === 'PMG_EXT_ABORTED') {
      postToPage({ type: 'ABORTED', jobId: message.jobId || '' });
      sendResponse({ received: true });
      return false;
    }
    return false;
  });
})();
