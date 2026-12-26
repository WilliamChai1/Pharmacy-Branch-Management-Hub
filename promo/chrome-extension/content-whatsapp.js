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

  function isTopMostAtCenter(el) {
    if (!el || typeof el.getBoundingClientRect !== 'function') return false;
    if (typeof document.elementFromPoint !== 'function') return true;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const vw = (typeof window !== 'undefined' && window.innerWidth) ? window.innerWidth : 1280;
    const vh = (typeof window !== 'undefined' && window.innerHeight) ? window.innerHeight : 720;
    if (cx < 0 || cy < 0 || cx > vw || cy > vh) return false;
    const topEl = document.elementFromPoint(cx, cy);
    return Boolean(topEl && (el === topEl || el.contains(topEl) || topEl.contains(el)));
  }

  function findComposer() {
    const selectors = [
      '#main footer div[contenteditable="true"][data-tab="10"]',
      '#main footer div[contenteditable="true"][role="textbox"]',
      '#main footer [contenteditable="true"]',
      'footer [contenteditable="true"]'
    ];
    for (const sel of selectors) {
      const nodes = document.querySelectorAll(sel);
      for (const node of nodes) {
        if (node.closest('#side')) continue;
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

  function isExcludedControl(el) {
    if (!el) return true;
    const parts = [
      el.getAttribute('aria-label') || '',
      el.getAttribute('title') || '',
      el.getAttribute('data-testid') || '',
      el.getAttribute('data-icon') || ''
    ];
    if (typeof el.querySelectorAll === 'function') {
      const icons = el.querySelectorAll('[data-icon]');
      for (const ic of icons) {
        parts.push(ic.getAttribute('data-icon') || '');
      }
    }
    const hay = parts.join(' ');
    return /schedule|clock|timer|cancel|close|delete|remove|emoji|sticker|attach|plus|add|view.?once|hd|crop|undo|redo|rotate|mic|voice|ptt|audio/i.test(hay);
  }

  function countOutgoingMessages() {
    const root = document.getElementById('main') || document;
    const rows = root.querySelectorAll('[data-id^="true_"]');
    if (rows.length > 0) return rows.length;
    return root.querySelectorAll('.message-out').length;
  }

  function isMainComposerOrSearch(node, initialComposer = null) {
    if (!node) return true;
    if (initialComposer && (node === initialComposer || initialComposer.contains(node))) return true;
    if (node.closest('#side') || node.closest('footer') || node.closest('header')) return true;
    const meta = [
      node.getAttribute('aria-placeholder') || '',
      node.getAttribute('aria-label') || '',
      node.getAttribute('title') || ''
    ].join(' ');
    return /type a message|taip mesej|输入消息|輸入訊息|search|cari|搜索/i.test(meta);
  }

  function isMediaPreviewOpen(initialComposer = null) {
    // 1. Unambiguous Media Preview toolbar controls ONLY (outside #side & footer, top-most)
    //    NOTE: Never match img[src^="blob:"] or broad substrings like draw/hd!
    const toolbarSelectors = [
      '[aria-label="Crop and rotate" i]',
      '[aria-label*="Crop" i]',
      '[aria-label="Photo quality" i]',
      '[aria-label="HD quality" i]',
      '[aria-label*="View once" i]',
      '[aria-label*="Add file" i]',
      '[aria-label*="Add more" i]',
      '[data-icon*="crop" i]',
      '[data-icon*="view-once" i]',
      '[data-icon*="media-editor" i]',
      '[data-icon="x-viewer"]'
    ];
    for (const sel of toolbarSelectors) {
      const nodes = document.querySelectorAll(sel);
      for (const node of nodes) {
        if (node.closest('#side') || node.closest('footer')) continue;
        if (isElementVisible(node) && isTopMostAtCenter(node)) return true;
      }
    }
    // 2. Visible Media Preview caption box (strictly excluding main chat composer, footer, header & search)
    return findMediaPreviewCaptionBox(initialComposer) !== null;
  }

  function findMediaPreviewCaptionBox(initialComposer = null) {
    const captionSelectors = [
      'div[contenteditable="true"][aria-placeholder*="caption" i]',
      'div[contenteditable="true"][aria-label*="caption" i]',
      'div[contenteditable="true"][aria-placeholder*="kapsyen" i]',
      'div[contenteditable="true"][aria-label*="kapsyen" i]',
      'div[contenteditable="true"][aria-placeholder*="说明"]',
      'div[contenteditable="true"][aria-label*="说明"]',
      'div[contenteditable="true"][aria-placeholder*="說明"]',
      'div[contenteditable="true"][aria-label*="說明"]'
    ];
    for (const sel of captionSelectors) {
      const nodes = document.querySelectorAll(sel);
      for (const node of nodes) {
        if (isMainComposerOrSearch(node, initialComposer)) continue;
        if (isElementVisible(node)) return node;
      }
    }
    const allEditable = document.querySelectorAll('div[contenteditable="true"]');
    const minLeft = (typeof window !== 'undefined' && window.innerWidth) ? window.innerWidth * 0.25 : 200;
    for (const node of allEditable) {
      if (isMainComposerOrSearch(node, initialComposer)) continue;
      if (!isElementVisible(node)) continue;
      const rect = node.getBoundingClientRect();
      if (rect.left > minLeft && isTopMostAtCenter(node)) return node;
    }
    return null;
  }

  function isSendConfirmed(beforeOutCount, initialComposer) {
    if (countOutgoingMessages() > beforeOutCount) return true;
    return !isMediaPreviewOpen(initialComposer);
  }

  function findMediaPreviewSendButton(previewConfirmed = false) {
    const allowGeoFallback = Boolean(previewConfirmed || isMediaPreviewOpen());
    const semanticSelectors = [
      '[aria-label="Send" i]',
      '[aria-label="Send message" i]',
      '[aria-label="Hantar" i]',
      '[aria-label="发送"]',
      '[title="Send" i]',
      '[data-testid="send"]',
      '[data-testid="media-send-btn"]',
      '[data-testid*="send" i]',
      '[data-icon*="send" i]'
    ];
    const semanticMatches = [];
    const seen = new Set();

    // Pass 1: Resilient semantic selectors (ALWAYS exclude #main footer & obscured elements!)
    for (const sel of semanticSelectors) {
      const nodes = document.querySelectorAll(sel);
      for (const node of nodes) {
        if (node.closest('#side') || node.closest('#main footer')) continue;
        const btn = findClickableButton(node);
        if (!btn || seen.has(btn)) continue;
        seen.add(btn);
        if (btn.closest('#side') || btn.closest('#main footer')) continue;
        if (!isElementVisible(btn)) continue;
        if (isExcludedControl(btn)) continue;
        if (!isTopMostAtCenter(btn)) continue;
        const rect = btn.getBoundingClientRect();
        semanticMatches.push({ btn, rect });
      }
    }
    if (semanticMatches.length > 0) {
      semanticMatches.sort((a, b) => (b.rect.right + b.rect.bottom) - (a.rect.right + a.rect.bottom));
      return semanticMatches[0].btn;
    }

    // Pass 2: Geometric bottom-right circular SVG button fallback (ONLY when Media Preview is confirmed open)
    if (allowGeoFallback) {
      const vw = (typeof window !== 'undefined' && window.innerWidth) ? window.innerWidth : 1280;
      const vh = (typeof window !== 'undefined' && window.innerHeight) ? window.innerHeight : 720;
      const geoMatches = [];
      const buttons = document.querySelectorAll('button, [role="button"]');
      for (const el of buttons) {
        if (el.closest('#side') || el.closest('#main footer')) continue;
        if (!isElementVisible(el)) continue;
        if (isExcludedControl(el)) continue;
        if (!isTopMostAtCenter(el)) continue;
        if (!el.querySelector('svg')) continue;
        const rect = el.getBoundingClientRect();
        const goodSize = rect.width >= 36 && rect.width <= 96 && rect.height >= 36 && rect.height <= 96;
        const inBottomRight = rect.left >= vw * 0.65 && rect.top >= vh * 0.65;
        if (goodSize && inBottomRight) {
          geoMatches.push({ btn: el, rect });
        }
      }
      if (geoMatches.length > 0) {
        // Rightmost circular button is always Send (Schedule clock icon sits to its left)
        geoMatches.sort((a, b) => b.rect.right - a.rect.right);
        return geoMatches[0].btn;
      }
    }

    return null;
  }

  function findFooterSendButton() {
    const selectors = [
      'footer button[aria-label="Send" i]',
      'footer button[aria-label="Send message" i]',
      'footer button[aria-label="Hantar" i]',
      'footer button[aria-label="发送"]',
      'footer [data-testid="compose-btn-send"]',
      'footer [data-testid*="send" i]',
      'footer [data-icon*="send" i]',
      '#main footer [aria-label="Send" i]'
    ];
    for (const sel of selectors) {
      const nodes = document.querySelectorAll(sel);
      for (const node of nodes) {
        if (node.closest('#side')) continue;
        const btn = findClickableButton(node);
        if (!btn || !isElementVisible(btn)) continue;
        if (isExcludedControl(btn)) continue;
        return btn;
      }
    }
    return null;
  }

  function dispatchReliableClick(btn) {
    if (!btn) return;
    const opts = { bubbles: true, cancelable: true, view: typeof window !== 'undefined' ? window : null };
    try {
      btn.dispatchEvent(new PointerEvent('pointerdown', opts));
    } catch (_) {}
    try {
      btn.dispatchEvent(new MouseEvent('mousedown', opts));
    } catch (_) {}
    try {
      btn.dispatchEvent(new PointerEvent('pointerup', opts));
    } catch (_) {}
    try {
      btn.dispatchEvent(new MouseEvent('mouseup', opts));
    } catch (_) {}
    try {
      btn.click();
    } catch (_) {}
  }

  function pressEnterOnElement(el) {
    if (!el) return;
    try {
      if (typeof el.focus === 'function') el.focus();
    } catch (_) {}
    const eventOpts = { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true };
    try { el.dispatchEvent(new KeyboardEvent('keydown', eventOpts)); } catch (_) {}
    try { el.dispatchEvent(new KeyboardEvent('keypress', eventOpts)); } catch (_) {}
    try { el.dispatchEvent(new KeyboardEvent('keyup', eventOpts)); } catch (_) {}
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

    let previewWait = await waitFor(
      () => isMediaPreviewOpen(composer) || Boolean(findMediaPreviewSendButton(false)),
      4500,
      300,
      job.jobId
    );
    if (previewWait.aborted) {
      return { ok: false, code: 'ABORTED', error: 'Stopped by user.' };
    }

    // Fallback method: ONLY open Attach (+) menu if Media Preview did NOT open from paste
    if (!isMediaPreviewOpen(composer) && !findMediaPreviewSendButton(false)) {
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
        previewWait = await waitFor(
          () => isMediaPreviewOpen(composer) || Boolean(findMediaPreviewSendButton(false)),
          5000,
          300,
          job.jobId
        );
        if (previewWait.aborted) {
          return { ok: false, code: 'ABORTED', error: 'Stopped by user.' };
        }
      }
    }

    if (!isMediaPreviewOpen(composer) && !findMediaPreviewSendButton(false)) {
      return {
        ok: false,
        code: 'POSTER_ATTACH_FAILED',
        error: 'Could not attach poster image in WhatsApp Web. Please ensure WhatsApp Web tab is visible and try again.'
      };
    }

    // Allow media preview thumbnail & caption hydration before sending
    await sleep(900);
    if (isJobAborted(job.jobId)) {
      return { ok: false, code: 'ABORTED', error: 'Stopped by user.' };
    }

    const beforeOutCount = countOutgoingMessages();
    const captionBoxBefore = findMediaPreviewCaptionBox(composer);
    const captionHadText = Boolean(captionBoxBefore && String(captionBoxBefore.textContent || '').trim().length > 0);

    showHud(`🤖 PMG Auto-Pilot: Sending poster to ${job.customerName}...`);

    // Attempt 1: Standard click on detected top-most Media Preview Send button
    let sendBtn = findMediaPreviewSendButton(true);
    if (sendBtn) {
      sendBtn.click();
      await waitFor(() => isSendConfirmed(beforeOutCount, composer), 2500, 250, job.jobId);
    }

    // Attempt 2: Full pointer/mouse click sequence if send is not yet confirmed
    if (!isSendConfirmed(beforeOutCount, composer) && !isJobAborted(job.jobId)) {
      sendBtn = findMediaPreviewSendButton(true);
      if (sendBtn) {
        dispatchReliableClick(sendBtn);
        await waitFor(() => isSendConfirmed(beforeOutCount, composer), 2500, 250, job.jobId);
      }
    }

    // Attempt 3: Press Enter on caption box (or active element) if send is not yet confirmed
    if (!isSendConfirmed(beforeOutCount, composer) && !isJobAborted(job.jobId)) {
      const captionBox = findMediaPreviewCaptionBox(composer) || document.activeElement;
      if (captionBox) {
        pressEnterOnElement(captionBox);
        await waitFor(() => isSendConfirmed(beforeOutCount, composer), 3000, 250, job.jobId);
      }
    }

    if (isJobAborted(job.jobId)) {
      return { ok: false, code: 'ABORTED', error: 'Stopped by user.' };
    }

    if (!isSendConfirmed(beforeOutCount, composer)) {
      try {
        const vw = window.innerWidth || 1280;
        const vh = window.innerHeight || 720;
        const debugBtns = Array.from(document.querySelectorAll('button, [role="button"]'))
          .filter(el => {
            if (!isElementVisible(el)) return false;
            const r = el.getBoundingClientRect();
            return r.left >= vw * 0.6 && r.top >= vh * 0.6;
          })
          .map(el => ({
            tag: el.tagName,
            aria: el.getAttribute('aria-label'),
            title: el.getAttribute('title'),
            testId: el.getAttribute('data-testid'),
            icon: el.querySelector('[data-icon]')?.getAttribute('data-icon') || null,
            w: Math.round(el.getBoundingClientRect().width),
            h: Math.round(el.getBoundingClientRect().height)
          }));
        console.warn('[PMG Auto-Pilot] Media preview still open after 3 send attempts. Bottom-right buttons:', debugBtns);
      } catch (_) {}
      return {
        ok: false,
        code: 'MEDIA_SEND_FAILED',
        error: 'Poster pasted in WhatsApp Web, but Send button could not be clicked automatically.'
      };
    }

    // Only check #main footer for unmerged draft text if the Media Preview caption was EMPTY
    // (Prevents duplicate text-only messages when WhatsApp Web already sent caption with poster)
    if (!captionHadText) {
      await sleep(600);
      const composerAfter = findComposer();
      const remainingText = composerAfter ? String(composerAfter.textContent || '').trim() : '';
      if (remainingText.length > 0 && !isJobAborted(job.jobId)) {
        showHud(`🤖 PMG Auto-Pilot: Sending message text to ${job.customerName}...`);
        const footerSendWait = await waitFor(findFooterSendButton, 3000, 250, job.jobId);
        if (footerSendWait.value) {
          footerSendWait.value.click();
        } else {
          pressEnterOnElement(composerAfter);
        }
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
          pressEnterOnElement(composer);
          await sleep(500);
          const remaining = String(composer.textContent || '').trim();
          if (remaining.length > 0) {
            sendOutcome = {
              ok: false,
              code: 'SEND_BTN_NOT_FOUND',
              error: 'Could not find Send button in WhatsApp Web chat.',
              posterAttached: false
            };
          } else {
            sendOutcome = { ok: true, posterAttached: false };
          }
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
