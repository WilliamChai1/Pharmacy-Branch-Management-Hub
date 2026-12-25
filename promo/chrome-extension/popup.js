// popup.js — Popup controller for PMG WhatsApp Promo Auto-Pilot
'use strict';

async function refreshStatus() {
  const versionEl = document.getElementById('extVersion');
  const dotEl = document.getElementById('statusDot');
  const titleEl = document.getElementById('statusTitle');
  const detailEl = document.getElementById('statusDetail');
  const sentEl = document.getElementById('sentCount');
  const skippedEl = document.getElementById('skippedCount');
  const stopBtn = document.getElementById('stopJobBtn');

  try {
    const res = await chrome.runtime.sendMessage({ type: 'PMG_EXT_GET_STATUS' });
    if (!res || !res.ok) {
      titleEl.textContent = 'Unavailable';
      detailEl.textContent = (res && res.error) || 'Could not read extension state.';
      return;
    }

    versionEl.textContent = 'v' + (res.version || '1.0.0');
    const stats = res.dailyStats || { sentCount: 0, skippedCount: 0, lastStatus: 'Idle', lastCustomer: '' };
    sentEl.textContent = String(stats.sentCount || 0);
    skippedEl.textContent = String(stats.skippedCount || 0);

    if (res.activeJob) {
      dotEl.classList.add('active');
      titleEl.textContent = 'Sending Active';
      detailEl.textContent = `Sending to ${res.activeJob.customerName || 'customer'}...`;
      stopBtn.disabled = false;
    } else {
      dotEl.classList.remove('active');
      titleEl.textContent = 'Idle';
      detailEl.textContent = stats.lastCustomer
        ? `Last: ${stats.lastCustomer} (${stats.lastStatus || 'Done'})`
        : (stats.lastStatus || 'Ready for Promo Broadcaster jobs.');
      stopBtn.disabled = true;
    }
  } catch (err) {
    titleEl.textContent = 'Error';
    detailEl.textContent = (err && err.message) ? err.message : 'Unable to connect to background service.';
  }
}

document.addEventListener('DOMContentLoaded', async () => {
  const openBtn = document.getElementById('openPromoBtn');
  const stopBtn = document.getElementById('stopJobBtn');
  const msgEl = document.getElementById('popupMessage');

  openBtn.addEventListener('click', async () => {
    try {
      await chrome.runtime.sendMessage({ type: 'PMG_EXT_OPEN_PROMO' });
      window.close();
    } catch (err) {
      msgEl.textContent = 'Could not open Broadcaster: ' + ((err && err.message) || 'Unknown error');
    }
  });

  stopBtn.addEventListener('click', async () => {
    stopBtn.disabled = true;
    try {
      await chrome.runtime.sendMessage({ type: 'PMG_EXT_ABORT_JOB' });
      msgEl.textContent = 'Active send stopped.';
      await refreshStatus();
    } catch (err) {
      msgEl.textContent = 'Failed to stop send: ' + ((err && err.message) || 'Unknown error');
    }
  });

  await refreshStatus();
});
