// barcode-scanner.js — Universal Camera (BarcodeDetector + fallback) & USB Handheld Barcode Scanner
// Self-contained module (zero external path imports) shared by PMG Hub, Expiry PWA, Receiving PWA & Stock Count PWA.
'use strict';

(function (global) {
  let activeStream = null;
  let activeRaf = null;
  let activeModal = null;

  function looksLikeBarcode(str) {
    const clean = String(str || '').trim().replace(/\s+/g, '');
    return /^\d{7,14}$/.test(clean) || /^[A-Za-z0-9]{8,20}$/.test(clean);
  }

  function resolveSearchValue(rawCode) {
    const clean = String(rawCode || '').trim();
    if (!clean) return { raw: '', searchValue: '', hit: null };
    const cat = global.PmgBarcodeCatalog;
    if (cat && typeof cat.lookupBarcode === 'function') {
      const hit = cat.lookupBarcode(clean);
      if (hit && hit.baseCode) {
        return { raw: clean, searchValue: hit.baseCode, hit };
      }
    }
    return { raw: clean, searchValue: clean, hit: null };
  }

  function stopCamera() {
    if (activeRaf) {
      cancelAnimationFrame(activeRaf);
      activeRaf = null;
    }
    if (activeStream) {
      try { activeStream.getTracks().forEach((t) => t.stop()); } catch (_) {}
      activeStream = null;
    }
    if (activeModal && activeModal.parentNode) {
      activeModal.parentNode.removeChild(activeModal);
    }
    activeModal = null;
  }

  function triggerToast(msg) {
    if (typeof global.showPmgToast === 'function') global.showPmgToast(msg, 'info');
    else if (typeof global.showExpiryToast === 'function') global.showExpiryToast(msg, 3000);
  }

  async function openCameraScanner(onDetected, options = {}) {
    if (typeof document === 'undefined') return;
    stopCamera();

    const modal = document.createElement('div');
    modal.id = 'pmgBarcodeScannerModal';
    modal.style.cssText = 'position:fixed;inset:0;z-index:999999;background:rgba(15,23,42,0.92);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:16px;';
    modal.innerHTML = `
      <div style="width:100%;max-width:420px;background:#0f172a;border:1px solid #334155;border-radius:16px;overflow:hidden;color:#fff;font-family:system-ui,sans-serif;">
        <div style="display:flex;align-items:center;justify-content:space-between;padding:12px 16px;background:#1e293b;">
          <strong style="font-size:14px;">Scan Product Barcode</strong>
          <button type="button" id="pmgScanCloseBtn" style="background:#ef4444;color:#fff;border:none;border-radius:8px;padding:6px 12px;font-weight:700;font-size:12px;cursor:pointer;">Close</button>
        </div>
        <div style="position:relative;width:100%;aspect-ratio:4/3;background:#000;overflow:hidden;">
          <video id="pmgScanVideo" playsinline autoplay muted style="width:100%;height:100%;object-fit:cover;"></video>
          <div style="position:absolute;inset:20% 10%;border:2px solid #22c55e;border-radius:10px;box-shadow:0 0 0 9999px rgba(0,0,0,0.35);pointer-events:none;"></div>
        </div>
        <div style="padding:12px 16px;font-size:12px;color:#cbd5e1;display:flex;flex-direction:column;gap:8px;">
          <div id="pmgScanStatus">Point camera at product barcode (EAN-13, UPC, Code-128)...</div>
          <div style="display:flex;gap:8px;">
            <input id="pmgScanManualInput" type="text" inputmode="numeric" placeholder="Or type barcode & tap Go" style="flex:1;padding:8px 10px;border-radius:8px;border:1px solid #475569;background:#1e293b;color:#fff;font-size:13px;" />
            <button type="button" id="pmgScanManualGo" style="background:#10b981;color:#fff;border:none;border-radius:8px;padding:8px 14px;font-weight:700;font-size:12px;cursor:pointer;">Go</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
    activeModal = modal;

    const statusEl = modal.querySelector('#pmgScanStatus');
    const videoEl = modal.querySelector('#pmgScanVideo');
    const finish = (code) => {
      const resolved = resolveSearchValue(code);
      stopCamera();
      if (typeof onDetected === 'function') onDetected(resolved.searchValue, resolved);
    };

    modal.querySelector('#pmgScanCloseBtn').addEventListener('click', stopCamera);
    const manualInput = modal.querySelector('#pmgScanManualInput');
    const manualSubmit = () => {
      const val = String(manualInput.value || '').trim();
      if (val) finish(val);
    };
    modal.querySelector('#pmgScanManualGo').addEventListener('click', manualSubmit);
    manualInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); manualSubmit(); } });

    if (typeof navigator === 'undefined' || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      statusEl.textContent = 'Camera unavailable on this browser. Type barcode below or use a USB scanner.';
      return;
    }

    try {
      activeStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: options.facingMode || 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false
      });
      videoEl.srcObject = activeStream;
      await videoEl.play();
    } catch (err) {
      statusEl.textContent = `Camera permission needed (${err?.message || 'denied'}). Type barcode below instead.`;
      return;
    }

    if (typeof global.BarcodeDetector === 'function') {
      let detector;
      try {
        detector = new global.BarcodeDetector({
          formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'qr_code']
        });
      } catch (_) {
        detector = new global.BarcodeDetector();
      }
      const tick = async () => {
        if (!activeStream || !videoEl) return;
        try {
          const hits = await detector.detect(videoEl);
          if (hits && hits.length > 0 && hits[0].rawValue) {
            finish(hits[0].rawValue);
            return;
          }
        } catch (_) {}
        activeRaf = requestAnimationFrame(tick);
      };
      activeRaf = requestAnimationFrame(tick);
    } else {
      statusEl.textContent = 'Live camera barcode API not built into this browser (best on Android Chrome). You can type/scan into the box below.';
    }
  }

  // Attach USB/Bluetooth keyboard-wedge Enter lookup directly to a search input
  function attachToSearchInput(inputEl, onApply) {
    if (!inputEl || inputEl._pmgBarcodeAttached) return;
    inputEl._pmgBarcodeAttached = true;
    inputEl.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      const val = String(inputEl.value || '').trim();
      if (!looksLikeBarcode(val)) return;
      const resolved = resolveSearchValue(val);
      if (resolved.hit && resolved.searchValue) {
        e.preventDefault();
        inputEl.value = resolved.searchValue;
        triggerToast(`Scanned: ${resolved.hit.name || resolved.hit.primaryCode} (${resolved.searchValue})`);
        if (typeof onApply === 'function') onApply(resolved.searchValue, resolved);
        else inputEl.dispatchEvent(new Event('input', { bubbles: true }));
      }
    });
  }

  function scanIntoInput(inputId, onApply) {
    const el = typeof inputId === 'string' ? document.getElementById(inputId) : inputId;
    openCameraScanner((searchValue, resolved) => {
      if (el) {
        el.value = searchValue;
        el.dispatchEvent(new Event('input', { bubbles: true }));
      }
      if (resolved.hit) {
        triggerToast(`Matched: ${resolved.hit.name || resolved.hit.primaryCode}`);
      }
      if (typeof onApply === 'function') onApply(searchValue, resolved);
    });
  }

  const api = {
    looksLikeBarcode,
    resolveSearchValue,
    openCameraScanner,
    stopCamera,
    attachToSearchInput,
    scanIntoInput
  };

  global.PmgBarcodeScanner = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
