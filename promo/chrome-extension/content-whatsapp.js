// content-whatsapp.js — WhatsApp Web Auto-Poster Paste & Send Worker (MV3)
'use strict';

(function initWhatsAppWorker() {
  const HUD_ID = 'pmg-wa-autopilot-hud';
  let abortedJobId = '';
  let runningJobId = '';

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function showHud(text, isError = false) {
    try {
      let el = document.getElementById(HUD_ID);
      if (!el) {
        el = document.createElement('div');
        el.id = HUD_ID;
        el.style.position = 'fixed';
        el.style.bottom = '18px';
        el.style.left = '18px';
        el.style.zIndex = '999999';
        el.style.padding = '10px 14px';
        el.style.borderRadius = '12px';
        el.style.fontFamily = 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
        el.style.fontSize = '12px';
        el.style.fontWeight = '700';
        el.style.boxShadow = '0 10px 25px rgba(0, 0, 0, 0.25)';
        el.style.maxWidth = '340px';
        el.style.lineHeight = '1.35';
        el.style.pointerEvents = 'none';
        document.body.appendChild(el);
      }
      el.style.background = isError ? '#be123c' : '#065f46';
      el.style.color = '#ffffff';
      el.style.border = isError ? '1px solid #fda4af' : '1px solid #6ee7b7';
      el.textContent = text;
    } catch (_) {}
  }

  function removeHud() {
    try {
      const el = document.getElementById(HUD_ID);
      if (el && el.parentNode) el.parentNode.removeChild(el);
    } catch (_) {}
  }

  function isJobAborted(jobId) {
    return Boolean(jobId && abortedJobId === jobId);
  }

  function isElementVisible(el) {
    if (!el || typeof el.getBoundingClientRect !== 'function') return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  function findComposer() {
    const selectors = [
      'footer div[contenteditable="true"][data-tab="10"]',
      'footer div[contenteditable="true"][role="textbox"]',
      '#main footer [contenteditable="true"]',
      'footer [contenteditable="true"]'
    ];
    for (const sel of selectors) {
      const nodes = document.querySelectorAll(sel);
      for (const node of nodes) {
        if (isElementVisible(node)) return node;
      }
    }
    return null;
  }

  function isQrLoginScreenVisible() {
    const hasSideChatList = Boolean(document.getElementById('side'));
    if (hasSideChatList) return false;
    const qrCanvas = document.querySelector('canvas[aria-label*="Scan" i]');
    if (qrCanvas && isElementVisible(qrCanvas)) return true;
    const qrRef = document.querySelector('[data-ref]');
    if (qrRef && isElementVisible(qrRef)) return true;
    const bodyText = (document.body && document.body.innerText) ? document.body.innerText : '';
    if (/link with phone number|use whatsapp on your computer/i.test(bodyText)) return true;
    return false;
  }

  function checkAndDismissInvalidNumberDialog() {
    const dialogs = document.querySelectorAll('[data-animate-modal-popup="true"], [role="dialog"]');
    for (const dlg of dialogs) {
      if (!isElementVisible(dlg)) continue;
      const txt = (dlg.innerText || dlg.textContent || '').trim();
      if (/phone number shared via url is invalid|isn't on whatsapp|not registered|invalid/i.test(txt)) {
        const buttons = dlg.querySelectorAll('button, [role="button"]');
        for (const btn of buttons) {
          const label = (btn.innerText || btn.textContent || '').trim().toLowerCase();
          if (label === 'ok' || label === 'close' || label === 'got it') {
            btn.click();
            break;
          }
        }
        return true;
      }
    }
    return false;
  }

  function findClickableButton(el) {
    if (!el) return null;
    if (el.tagName === 'BUTTON' || el.getAttribute('role') === 'button') return el;
    const closest = el.closest('button, [role="button"]');
    return closest || el;
  }

  function findMediaPreviewSendButton() {
    const selectors = [
      '[aria-label="Send"]',
      '[data-testid="send"]',
      'span[data-icon="send"]',
      'span[data-icon="wds-ic-send-filled"]'
    ];
    for (const sel of selectors) {
      const nodes = document.querySelectorAll(sel);
      for (const node of nodes) {
        if (node.closest('footer')) continue;
        const btn = findClickableButton(node);
        if (btn && isElementVisible(btn)) return btn;
      }
    }
    return null;
  }

  function findFooterSendButton() {
    const selectors = [
      'footer button[aria-label="Send"]',
      'footer [data-testid="compose-btn-send"]',
      'footer span[data-icon="send"]',
      'footer span[data-icon="wds-ic-send-filled"]',
      '#main footer button[aria-label="Send"]'
    ];
    for (const sel of selectors) {
      const nodes = document.querySelectorAll(sel);
      for (const node of nodes) {
        const btn = findClickableButton(node);
        if (btn && isElementVisible(btn)) return btn;
      }
    }
    return null;
  }

  function findAttachButton() {
    const selectors = [
      'footer button[aria-label*="Attach" i]',
      'footer div[role="button"][aria-label*="Attach" i]',
      'footer span[data-icon="plus"]',
      'footer span[data-icon="plus-rounded"]',
      'footer span[data-icon="clip"]'
    ];
    for (const sel of selectors) {
      const nodes = document.querySelectorAll(sel);
      for (const node of nodes) {
        const btn = findClickableButton(node);
        if (btn && isElementVisible(btn)) return btn;
      }
    }
    return null;
  }

  function findImageFileInput() {
    const inputs = document.querySelectorAll('input[type="file"]');
    for (const inp of inputs) {
      const accept = String(inp.getAttribute('accept') || '').toLowerCase();
      if (accept.includes('image')) return inp;
    }
    return inputs.length > 0 ? inputs[0] : null;
  }

  async function waitFor(predicateFn, timeoutMs, intervalMs, jobId) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      if (isJobAborted(jobId)) return { aborted: true, value: null };
      const val = predicateFn();
      if (val) return { aborted: false, value: val };
      await sleep(intervalMs);
    }
    return { aborted: false, value: null };
  }

  async function dataUrlToPngFile(dataUrl, fileName) {
    const resp = await fetch(dataUrl);
    const blob = await resp.blob();
    const mime = blob.type || 'image/png';
    return new File([blob], fileName || 'promo-poster.png', { type: mime });
  }

  async function attachAndSendPoster(job, composer) {
    let file = null;
    try {
      file = await dataUrlToPngFile(job.posterDataUrl, job.posterFileName);
    } catch (err) {
      return {
        ok: false,
        code: 'POSTER_ATTACH_FAILED',
        error: 'Could not decode poster image for pasting.'
      };
    }

    const dt = new DataTransfer();
    dt.items.add(file);

    // Primary method: ClipboardEvent paste directly into the WhatsApp Web composer
    showHud(`🤖 PMG Auto-Pilot: Pasting ${job.langLabel || 'promo'} poster for ${job.customerName}...`);
    try {
      composer.focus();
      await sleep(250);
      const pasteEvent = new ClipboardEvent('paste', {
        bubbles: true,
        cancelable: true,
        clipboardData: dt
      });
      composer.dispatchEvent(pasteEvent);
    } catch (_) {}

    let previewWait = await waitFor(findMediaPreviewSendButton, 4500, 300, job.jobId);
    if (previewWait.aborted) {
      return { ok: false, code: 'ABORTED', error: 'Stopped by user.' };
    }

    // Fallback method: Click Attach button and inject File into image file input
    if (!previewWait.value) {
      showHud(`🤖 PMG Auto-Pilot: Attaching poster via upload menu for ${job.customerName}...`);
      const attachBtn = findAttachButton();
      if (attachBtn) {
        attachBtn.click();
        await sleep(500);
      }
      const inputWait = await waitFor(findImageFileInput, 2000, 250, job.jobId);
      if (inputWait.aborted) {
        return { ok: false, code: 'ABORTED', error: 'Stopped by user.' };
      }
      if (inputWait.value) {
        try {
          inputWait.value.files = dt.files;
          inputWait.value.dispatchEvent(new Event('change', { bubbles: true }));
        } catch (_) {}
        previewWait = await waitFor(findMediaPreviewSendButton, 5000, 300, job.jobId);
        if (previewWait.aborted) {
          return { ok: false, code: 'ABORTED', error: 'Stopped by user.' };
        }
      }
    }

    if (!previewWait.value) {
      return {
        ok: false,
        code: 'POSTER_ATTACH_FAILED',
        error: 'Could not attach poster image in WhatsApp Web. Please ensure WhatsApp Web tab is visible and try again.'
      };
    }

    // Allow media preview thumbnail to render cleanly before clicking Send
    await sleep(800);
    if (isJobAborted(job.jobId)) {
      return { ok: false, code: 'ABORTED', error: 'Stopped by user.' };
    }

    showHud(`🤖 PMG Auto-Pilot: Sending poster to ${job.customerName}...`);
    previewWait.value.click();

    // Wait for media preview overlay to dismiss
    await waitFor(() => !findMediaPreviewSendButton(), 5000, 300, job.jobId);

    // If WhatsApp Web did NOT merge the pre-filled ?text= draft into the poster caption,
    // send the remaining personalized text right underneath the poster (no double-send!).
    const composerAfter = findComposer();
    const remainingText = composerAfter ? String(composerAfter.textContent || '').trim() : '';
    if (remainingText.length > 0 && !isJobAborted(job.jobId)) {
      showHud(`🤖 PMG Auto-Pilot: Sending message text to ${job.customerName}...`);
      await sleep(1000);
      const footerSendWait = await waitFor(findFooterSendButton, 3000, 250, job.jobId);
      if (footerSendWait.value) {
        footerSendWait.value.click();
      }
    }

    return { ok: true, posterAttached: true };
  }

  async function reportResult(payload) {
    try {
      await chrome.runtime.sendMessage(Object.assign({ type: 'PMG_WA_JOB_RESULT' }, payload));
    } catch (_) {}
  }

  async function executeWhatsAppJob(job) {
    if (!job || !job.jobId) return;
    if (runningJobId === job.jobId) return;
    runningJobId = job.jobId;
    abortedJobId = '';

    showHud(`🤖 PMG Auto-Pilot: Loading chat for ${job.customerName}...`);

    try {
      // 1. Wait for WhatsApp Web chat composer (up to 35s), detecting QR screen & invalid numbers
      const deadline = Date.now() + 35000;
      let composer = null;
      while (Date.now() < deadline) {
        if (isJobAborted(job.jobId)) {
          removeHud();
          runningJobId = '';
          return;
        }
        if (isQrLoginScreenVisible()) {
          showHud('⚠️ WhatsApp Web not logged in. Scan QR code, then resume.', true);
          await reportResult({
            jobId: job.jobId,
            ok: false,
            code: 'WA_NOT_LOGGED_IN',
            error: 'WhatsApp Web is not logged in. Scan the QR code in Chrome, then click Resume.',
            posterAttached: false
          });
          runningJobId = '';
          return;
        }
        if (checkAndDismissInvalidNumberDialog()) {
          showHud(`⚠️ Skipping invalid WhatsApp number (${job.phone}).`, true);
          await reportResult({
            jobId: job.jobId,
            ok: false,
            code: 'INVALID_NUMBER',
            error: 'Phone number is not registered on WhatsApp.',
            posterAttached: false
          });
          runningJobId = '';
          return;
        }
        composer = findComposer();
        if (composer) break;
        await sleep(400);
      }

      if (!composer) {
        showHud('⚠️ Timed out waiting for WhatsApp Web chat to load.', true);
        await reportResult({
          jobId: job.jobId,
          ok: false,
          code: 'CHAT_LOAD_TIMEOUT',
          error: 'Timed out waiting for WhatsApp Web chat composer to load.',
          posterAttached: false
        });
        runningJobId = '';
        return;
      }

      // 2. Short human settle pause so WhatsApp Web finishes hydrating the pre-filled ?text= draft
      const settleMs = 1200 + Math.floor(Math.random() * 800);
      await sleep(settleMs);
      if (isJobAborted(job.jobId)) {
        removeHud();
        runningJobId = '';
        return;
      }

      // Check once more for late invalid-number modal
      if (checkAndDismissInvalidNumberDialog()) {
        showHud(`⚠️ Skipping invalid WhatsApp number (${job.phone}).`, true);
        await reportResult({
          jobId: job.jobId,
          ok: false,
          code: 'INVALID_NUMBER',
          error: 'Phone number is not registered on WhatsApp.',
          posterAttached: false
        });
        runningJobId = '';
        return;
      }

      // 3. Attach/paste poster & send, or send text-only
      let sendOutcome = { ok: false, posterAttached: false, code: 'ERROR', error: 'Send did not complete.' };
      if (job.attachPoster && job.posterDataUrl) {
        sendOutcome = await attachAndSendPoster(job, composer);
      } else {
        showHud(`🤖 PMG Auto-Pilot: Sending message to ${job.customerName}...`);
        const footerSendWait = await waitFor(findFooterSendButton, 3000, 250, job.jobId);
        if (footerSendWait.aborted) {
          removeHud();
          runningJobId = '';
          return;
        }
        if (!footerSendWait.value) {
          sendOutcome = {
            ok: false,
            code: 'SEND_BTN_NOT_FOUND',
            error: 'Could not find Send button in WhatsApp Web chat.',
            posterAttached: false
          };
        } else {
          footerSendWait.value.click();
          sendOutcome = { ok: true, posterAttached: false };
        }
      }

      if (!sendOutcome.ok) {
        if (sendOutcome.code === 'ABORTED') {
          removeHud();
          runningJobId = '';
          return;
        }
        showHud(`⚠️ ${sendOutcome.error}`, true);
        await reportResult({
          jobId: job.jobId,
          ok: false,
          code: sendOutcome.code || 'ERROR',
          error: sendOutcome.error || 'Failed to send on WhatsApp Web.',
          posterAttached: false
        });
        runningJobId = '';
        return;
      }

      // 4. Confirm send with short settle pause, then notify background
      await sleep(1800);
      showHud(`✅ Sent to ${job.customerName}! Returning to Broadcaster...`);
      await sleep(400);
      removeHud();
      await reportResult({
        jobId: job.jobId,
        ok: true,
        code: 'OK',
        posterAttached: Boolean(sendOutcome.posterAttached),
        sentAt: new Date().toISOString()
      });
    } catch (err) {
      const msg = (err && err.message) ? err.message : String(err);
      showHud(`⚠️ Auto-Pilot error: ${msg}`, true);
      await reportResult({
        jobId: job.jobId,
        ok: false,
        code: 'WORKER_EXCEPTION',
        error: msg,
        posterAttached: false
      });
    } finally {
      runningJobId = '';
    }
  }

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (!message || !message.type) return false;
    if (message.type === 'PMG_WA_EXECUTE_JOB' && message.job) {
      executeWhatsAppJob(message.job);
      sendResponse({ accepted: true });
      return false;
    }
    if (message.type === 'PMG_WA_ABORT') {
      abortedJobId = message.jobId || runningJobId;
      removeHud();
      sendResponse({ aborted: true });
      return false;
    }
    return false;
  });

  // Handshake on page load: pull pending active job directly from background (zero race conditions)
  (async () => {
    try {
      const res = await chrome.runtime.sendMessage({ type: 'PMG_WA_CONTENT_READY' });
      if (res && res.hasJob && res.job) {
        await executeWhatsAppJob(res.job);
      }
    } catch (_) {}
  })();
})();
