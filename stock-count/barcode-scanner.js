// barcode-scanner.js — Universal Camera (Android Native + iPhone/iOS ZXing-C++ WASM + Offline Pure-JS EAN-13/EAN-8) & USB Handheld Barcode Scanner
// Self-contained module (zero external path imports) shared by PMG Hub, Expiry PWA, Receiving PWA & Stock Count PWA.
'use strict';

(function (global) {
  const IOS_PONYFILL_URLS = [
    'https://cdn.jsdelivr.net/npm/barcode-detector@3/dist/iife/ponyfill.min.js',
    'https://unpkg.com/barcode-detector@3/dist/iife/ponyfill.min.js'
  ];
  const ZXING_UMD_URL = 'https://cdn.jsdelivr.net/npm/@zxing/library@0.21.3/umd/index.min.js';
  const BARCODE_FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'itf', 'qr_code'];

  // GS1 run-length module width patterns (each digit = 4 alternating bars summing to 7 modules)
  const L_PATTERNS = [
    [3, 2, 1, 1], // 0
    [2, 2, 2, 1], // 1
    [2, 1, 2, 2], // 2
    [1, 4, 1, 1], // 3
    [1, 1, 3, 2], // 4
    [1, 2, 3, 1], // 5
    [1, 1, 1, 4], // 6
    [1, 3, 1, 2], // 7
    [1, 2, 1, 3], // 8
    [3, 1, 1, 2]  // 9
  ];
  const G_PATTERNS = L_PATTERNS.map((p) => [p[3], p[2], p[1], p[0]]);
  const EAN13_PARITY_MAP = {
    'LLLLLL': '0',
    'LLGLGG': '1',
    'LLGGLG': '2',
    'LLGGGL': '3',
    'LGLLGG': '4',
    'LGGLLG': '5',
    'LGGGLL': '6',
    'LGLGLG': '7',
    'LGLGGL': '8',
    'LGGLGL': '9'
  };

  let activeStream = null;
  let activeLoopTimer = null;
  let activeRaf = null;
  let activeModal = null;
  let activeScanSessionId = 0;
  let ponyfillPromise = null;
  let zxingPromise = null;
  let torchEnabled = false;
  let currentZoom = 1;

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

  // ── PURE-JS OFFLINE GS1 EAN-13 / UPC-A / EAN-8 DECODER (ZERO DEPENDENCIES) ──
  function isValidEanCheckDigit(code) {
    const digits = String(code || '').replace(/\D/g, '');
    if (digits.length !== 13 && digits.length !== 12 && digits.length !== 8) return false;
    const bodyLen = digits.length - 1;
    let sum = 0;
    for (let i = 0; i < bodyLen; i++) {
      const d = digits.charCodeAt(bodyLen - 1 - i) - 48;
      sum += (i % 2 === 0) ? d * 3 : d;
    }
    const check = (10 - (sum % 10)) % 10;
    return check === (digits.charCodeAt(bodyLen) - 48);
  }

  function matchDigitPattern(r0, r1, r2, r3, table, maxTotalErr, maxSingleErr) {
    const sum = r0 + r1 + r2 + r3;
    if (sum <= 0) return null;
    const scale = 7 / sum;
    const n0 = r0 * scale;
    const n1 = r1 * scale;
    const n2 = r2 * scale;
    const n3 = r3 * scale;
    let bestDigit = -1;
    let bestErr = Infinity;
    for (let d = 0; d < 10; d++) {
      const p = table[d];
      const e0 = Math.abs(n0 - p[0]);
      const e1 = Math.abs(n1 - p[1]);
      const e2 = Math.abs(n2 - p[2]);
      const e3 = Math.abs(n3 - p[3]);
      if (e0 > maxSingleErr || e1 > maxSingleErr || e2 > maxSingleErr || e3 > maxSingleErr) continue;
      const err = e0 + e1 + e2 + e3;
      if (err < bestErr) {
        bestErr = err;
        bestDigit = d;
      }
    }
    if (bestDigit === -1 || bestErr > maxTotalErr) return null;
    return { digit: bestDigit, err: bestErr };
  }

  function isGuardPattern(runs, idx, count, expectedTotal) {
    if (idx < 0 || idx + count > runs.length) return false;
    let sum = 0;
    for (let i = 0; i < count; i++) sum += runs[idx + i];
    if (sum <= 0) return false;
    const mod = sum / expectedTotal;
    if (mod < 0.5) return false;
    for (let i = 0; i < count; i++) {
      if (Math.abs(runs[idx + i] / mod - 1) > 0.65) return false;
    }
    return true;
  }

  // Decode EAN-13 (or UPC-A as leading '0') from alternating run lengths starting with a BLACK bar at index 0
  function decodeEan13FromRuns(runs) {
    if (!runs || runs.length < 59) return null;
    const maxStart = runs.length - 59;
    for (let i = 0; i <= maxStart; i += 2) {
      // Quiet zone check before start guard (if previous white run exists)
      if (!isGuardPattern(runs, i, 3, 3)) continue;
      const startSum = runs[i] + runs[i + 1] + runs[i + 2];
      const mod = startSum / 3;
      if (i > 0 && runs[i - 1] < mod * 3.5) continue;
      // Middle guard at i + 27 (5 bars: W B W B W)
      if (!isGuardPattern(runs, i + 27, 5, 5)) continue;
      // End guard at i + 56 (3 bars: B W B)
      if (!isGuardPattern(runs, i + 56, 3, 3)) continue;
      // Quiet zone check after end guard (if trailing white run exists)
      if (i + 59 < runs.length && runs[i + 59] < mod * 3.5) continue;

      let leftDigits = '';
      let parity = '';
      let ok = true;
      for (let d = 0; d < 6; d++) {
        const idx = i + 3 + d * 4;
        const mL = matchDigitPattern(runs[idx], runs[idx + 1], runs[idx + 2], runs[idx + 3], L_PATTERNS, 1.45, 0.72);
        const mG = matchDigitPattern(runs[idx], runs[idx + 1], runs[idx + 2], runs[idx + 3], G_PATTERNS, 1.45, 0.72);
        if (!mL && !mG) { ok = false; break; }
        if (mL && (!mG || mL.err <= mG.err)) {
          leftDigits += mL.digit;
          parity += 'L';
        } else {
          leftDigits += mG.digit;
          parity += 'G';
        }
      }
      if (!ok) continue;

      const firstDigit = EAN13_PARITY_MAP[parity];
      if (firstDigit === undefined) continue;

      let rightDigits = '';
      for (let d = 0; d < 6; d++) {
        const idx = i + 32 + d * 4;
        const mR = matchDigitPattern(runs[idx], runs[idx + 1], runs[idx + 2], runs[idx + 3], L_PATTERNS, 1.45, 0.72);
        if (!mR) { ok = false; break; }
        rightDigits += mR.digit;
      }
      if (!ok) continue;

      const code = firstDigit + leftDigits + rightDigits;
      if (isValidEanCheckDigit(code)) {
        return code;
      }
    }
    return null;
  }

  function decodeEan8FromRuns(runs) {
    if (!runs || runs.length < 43) return null;
    const maxStart = runs.length - 43;
    for (let i = 0; i <= maxStart; i += 2) {
      if (!isGuardPattern(runs, i, 3, 3)) continue;
      const mod = (runs[i] + runs[i + 1] + runs[i + 2]) / 3;
      if (i > 0 && runs[i - 1] < mod * 3.5) continue;
      if (!isGuardPattern(runs, i + 19, 5, 5)) continue;
      if (!isGuardPattern(runs, i + 40, 3, 3)) continue;
      if (i + 43 < runs.length && runs[i + 43] < mod * 3.5) continue;

      let digits = '';
      let ok = true;
      for (let d = 0; d < 4; d++) {
        const idx = i + 3 + d * 4;
        const mL = matchDigitPattern(runs[idx], runs[idx + 1], runs[idx + 2], runs[idx + 3], L_PATTERNS, 1.4, 0.7);
        if (!mL) { ok = false; break; }
        digits += mL.digit;
      }
      if (!ok) continue;
      for (let d = 0; d < 4; d++) {
        const idx = i + 24 + d * 4;
        const mR = matchDigitPattern(runs[idx], runs[idx + 1], runs[idx + 2], runs[idx + 3], L_PATTERNS, 1.4, 0.7);
        if (!mR) { ok = false; break; }
        digits += mR.digit;
      }
      if (ok && isValidEanCheckDigit(digits)) {
        return digits;
      }
    }
    return null;
  }

  function extractBinaryRuns(row, threshold) {
    const len = row.length;
    if (len < 60) return [];
    const runs = [];
    // Find first black pixel after optional white margin
    let firstDark = -1;
    for (let x = 0; x < len; x++) {
      if (row[x] < threshold) { firstDark = x; break; }
    }
    if (firstDark === -1) return [];
    // Preserve leading white quiet zone length if present so guard checks work cleanly
    let curVal = 1; // 1 = black, 0 = white
    let curLen = 0;
    for (let x = firstDark; x < len; x++) {
      const bit = row[x] < threshold ? 1 : 0;
      if (bit === curVal) {
        curLen++;
      } else {
        runs.push(curLen);
        curVal = bit;
        curLen = 1;
      }
    }
    if (curLen > 0) runs.push(curLen);
    return runs;
  }

  function decodeEanFromGrayscaleRow(row) {
    const len = row.length;
    if (len < 60) return null;
    let minV = 255;
    let maxV = 0;
    let sumV = 0;
    for (let x = 0; x < len; x++) {
      const v = row[x];
      if (v < minV) minV = v;
      if (v > maxV) maxV = v;
      sumV += v;
    }
    if (maxV - minV < 38) return null; // Too flat / low contrast

    const mid = (minV + maxV) * 0.5;
    const mean = sumV / len;
    const thresholds = [mid, (mid + mean) * 0.5, minV + (maxV - minV) * 0.42, minV + (maxV - minV) * 0.58];
    const reversed = new Float32Array(len);
    for (let x = 0; x < len; x++) reversed[x] = row[len - 1 - x];

    for (let t = 0; t < thresholds.length; t++) {
      const th = thresholds[t];
      const runs = extractBinaryRuns(row, th);
      const hit13 = decodeEan13FromRuns(runs);
      if (hit13) return hit13;
      const hit8 = decodeEan8FromRuns(runs);
      if (hit8) return hit8;

      // Also scan right-to-left so upside-down product boxes decode cleanly
      const revRuns = extractBinaryRuns(reversed, th);
      const rev13 = decodeEan13FromRuns(revRuns);
      if (rev13) return rev13;
      const rev8 = decodeEan8FromRuns(revRuns);
      if (rev8) return rev8;
    }
    return null;
  }

  function decodeEanFromImageData(imgData) {
    if (!imgData || !imgData.data || !imgData.width || !imgData.height) return null;
    const { data, width, height } = imgData;
    const rowBuf = new Float32Array(width);
    const votes = {};
    // Scan 9 evenly spaced horizontal lines across the middle 64% of the ROI
    const lineCount = 9;
    for (let l = 0; l < lineCount; l++) {
      const frac = 0.18 + (0.64 * l) / (lineCount - 1);
      const y = Math.min(height - 1, Math.max(0, Math.floor(height * frac)));
      const rowOffset = y * width * 4;
      for (let x = 0; x < width; x++) {
        const idx = rowOffset + x * 4;
        rowBuf[x] = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
      }
      const code = decodeEanFromGrayscaleRow(rowBuf);
      if (code) {
        votes[code] = (votes[code] || 0) + 1;
        if (votes[code] >= 2) return code; // 2-scanline consensus prevents false reads
      }
    }
    return null;
  }

  // ── DYNAMIC LOADER FOR iOS / SAFARI / FIREFOX BARCODE ENGINE ───────────────
  function loadExternalScript(src, timeoutMs = 8000) {
    return new Promise((resolve, reject) => {
      if (typeof document === 'undefined' || !document.head) {
        reject(new Error('No document.head'));
        return;
      }
      const script = document.createElement('script');
      script.src = src;
      script.async = true;
      script.crossOrigin = 'anonymous';
      let done = false;
      const timer = setTimeout(() => {
        if (done) return;
        done = true;
        script.remove();
        reject(new Error('Script load timeout'));
      }, timeoutMs);
      script.onload = () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        resolve();
      };
      script.onerror = () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        script.remove();
        reject(new Error('Script load error'));
      };
      document.head.appendChild(script);
    });
  }

  async function loadIosBarcodeDetectorPonyfill() {
    if (global.BarcodeDetectionAPI && typeof global.BarcodeDetectionAPI.BarcodeDetector === 'function') {
      return global.BarcodeDetectionAPI.BarcodeDetector;
    }
    if (ponyfillPromise) return ponyfillPromise;
    ponyfillPromise = (async () => {
      for (const url of IOS_PONYFILL_URLS) {
        try {
          await loadExternalScript(url, 8000);
          if (global.BarcodeDetectionAPI && typeof global.BarcodeDetectionAPI.BarcodeDetector === 'function') {
            return global.BarcodeDetectionAPI.BarcodeDetector;
          }
        } catch (_) {}
      }
      return null;
    })();
    const result = await ponyfillPromise;
    if (!result) ponyfillPromise = null; // Allow retry later when back online
    return result;
  }

  async function loadZxingFallbackReader() {
    if (global.ZXing && typeof global.ZXing.BrowserMultiFormatReader === 'function') {
      return new global.ZXing.BrowserMultiFormatReader();
    }
    if (zxingPromise) return zxingPromise;
    zxingPromise = (async () => {
      try {
        await loadExternalScript(ZXING_UMD_URL, 9000);
        if (global.ZXing && typeof global.ZXing.BrowserMultiFormatReader === 'function') {
          return new global.ZXing.BrowserMultiFormatReader();
        }
      } catch (_) {}
      return null;
    })();
    const result = await zxingPromise;
    if (!result) zxingPromise = null;
    return result;
  }

  function playScanFeedback() {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(60);
      }
    } catch (_) {}
    try {
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = 1046; // crisp C6 beep
      gain.gain.value = 0.08;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      setTimeout(() => {
        try { osc.stop(); ctx.close(); } catch (_) {}
      }, 85);
    } catch (_) {}
  }

  function stopCamera() {
    activeScanSessionId++;
    torchEnabled = false;
    currentZoom = 1;
    if (activeLoopTimer) {
      clearTimeout(activeLoopTimer);
      activeLoopTimer = null;
    }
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
    const sessionId = activeScanSessionId;

    const modal = document.createElement('div');
    modal.id = 'pmgBarcodeScannerModal';
    modal.style.cssText = 'position:fixed;inset:0;z-index:999999;background:rgba(15,23,42,0.92);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:16px;';
    modal.innerHTML = `
      <style>
        @keyframes pmgScanBeam {
          0%, 100% { top: 8%; }
          50% { top: 88%; }
        }
      </style>
      <div style="width:100%;max-width:420px;background:#0f172a;border:1px solid #334155;border-radius:16px;overflow:hidden;color:#fff;font-family:system-ui,-apple-system,sans-serif;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:12px 14px;background:#1e293b;">
          <strong style="font-size:14px;white-space:nowrap;">Scan Product Barcode</strong>
          <div style="display:flex;align-items:center;gap:6px;">
            <button type="button" id="pmgScanZoomBtn" style="display:none;background:#334155;color:#f8fafc;border:1px solid #475569;border-radius:8px;padding:6px 9px;font-weight:700;font-size:11px;cursor:pointer;">1×</button>
            <button type="button" id="pmgScanTorchBtn" style="display:none;background:#334155;color:#fef08a;border:1px solid #475569;border-radius:8px;padding:6px 9px;font-weight:700;font-size:11px;cursor:pointer;">Flash</button>
            <button type="button" id="pmgScanCloseBtn" style="background:#ef4444;color:#fff;border:none;border-radius:8px;padding:6px 12px;font-weight:700;font-size:12px;cursor:pointer;">Close</button>
          </div>
        </div>
        <div style="position:relative;width:100%;aspect-ratio:4/3;background:#000;overflow:hidden;">
          <video id="pmgScanVideo" playsinline webkit-playsinline autoplay muted style="width:100%;height:100%;object-fit:cover;"></video>
          <div style="position:absolute;inset:20% 8%;border:2px solid #22c55e;border-radius:10px;box-shadow:0 0 0 9999px rgba(0,0,0,0.38);pointer-events:none;overflow:hidden;">
            <div style="position:absolute;left:4%;right:4%;height:2px;background:rgba(34,197,94,0.9);box-shadow:0 0 8px #22c55e;animation:pmgScanBeam 2s ease-in-out infinite;"></div>
          </div>
        </div>
        <div style="padding:12px 16px;font-size:12px;color:#cbd5e1;display:flex;flex-direction:column;gap:8px;">
          <div id="pmgScanStatus">Starting camera barcode scanner...</div>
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
    const torchBtn = modal.querySelector('#pmgScanTorchBtn');
    const zoomBtn = modal.querySelector('#pmgScanZoomBtn');

    // Reinforce iOS WebKit inline autoplay properties directly
    videoEl.setAttribute('playsinline', '');
    videoEl.setAttribute('webkit-playsinline', '');
    videoEl.setAttribute('autoplay', '');
    videoEl.setAttribute('muted', '');
    videoEl.playsInline = true;
    videoEl.muted = true;

    let finished = false;
    const finish = (code) => {
      if (finished || sessionId !== activeScanSessionId) return;
      finished = true;
      playScanFeedback();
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

    const preferredFacing = options.facingMode || 'environment';
    try {
      activeStream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: preferredFacing },
          width: { ideal: 1920, min: 640 },
          height: { ideal: 1080, min: 480 }
        },
        audio: false
      });
    } catch (_) {
      try {
        activeStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: preferredFacing },
          audio: false
        });
      } catch (err2) {
        statusEl.textContent = `Camera permission needed (${err2?.message || 'denied'}). Allow camera in Safari/Settings or type barcode below.`;
        return;
      }
    }

    if (sessionId !== activeScanSessionId) {
      try { activeStream.getTracks().forEach((t) => t.stop()); } catch (_) {}
      return;
    }

    videoEl.srcObject = activeStream;
    try {
      await videoEl.play();
    } catch (_) {
      statusEl.textContent = 'Tap video screen once to start camera preview.';
      videoEl.addEventListener('click', () => { videoEl.play().catch(() => {}); }, { once: true });
    }

    // Wire optional iPhone / Android Torch & Zoom controls when supported by camera track
    const videoTrack = activeStream.getVideoTracks && activeStream.getVideoTracks()[0];
    if (videoTrack && typeof videoTrack.getCapabilities === 'function') {
      try {
        const caps = videoTrack.getCapabilities() || {};
        if (caps.torch) {
          torchBtn.style.display = 'inline-block';
          torchBtn.addEventListener('click', async () => {
            torchEnabled = !torchEnabled;
            try {
              await videoTrack.applyConstraints({ advanced: [{ torch: torchEnabled }] });
              torchBtn.style.background = torchEnabled ? '#eab308' : '#334155';
              torchBtn.style.color = torchEnabled ? '#0f172a' : '#fef08a';
            } catch (_) {
              torchEnabled = false;
            }
          });
        }
        if (caps.zoom && caps.zoom.max >= 2) {
          zoomBtn.style.display = 'inline-block';
          zoomBtn.addEventListener('click', async () => {
            currentZoom = currentZoom >= 2 ? 1 : Math.min(2, caps.zoom.max);
            try {
              await videoTrack.applyConstraints({ advanced: [{ zoom: currentZoom }] });
              zoomBtn.textContent = `${currentZoom}×`;
            } catch (_) {
              currentZoom = 1;
            }
          });
        }
      } catch (_) {}
    }

    // Tier 1: Native BarcodeDetector (Android Chrome / Desktop Chromium)
    let activeDetector = null;
    let zxingReader = null;
    let usingNative = false;
    if (typeof global.BarcodeDetector === 'function') {
      try {
        activeDetector = new global.BarcodeDetector({ formats: BARCODE_FORMATS });
        usingNative = true;
      } catch (_) {
        try { activeDetector = new global.BarcodeDetector(); usingNative = true; } catch (__) {}
      }
    }

    if (usingNative) {
      statusEl.textContent = 'Scanner ready — hold barcode steady inside green box.';
    } else {
      // Immediately enable built-in offline pure-JS 1D decoder while loading ZXing-C++ WASM for iPhone/iOS
      statusEl.textContent = 'Starting iPhone/Universal barcode scanner...';
      loadIosBarcodeDetectorPonyfill().then(async (PonyfillDetector) => {
        if (sessionId !== activeScanSessionId || finished) return;
        if (PonyfillDetector) {
          try {
            activeDetector = new PonyfillDetector({ formats: BARCODE_FORMATS });
            statusEl.textContent = 'Scanner ready — hold barcode steady inside green box.';
            return;
          } catch (_) {
            try {
              activeDetector = new PonyfillDetector();
              statusEl.textContent = 'Scanner ready — hold barcode steady inside green box.';
              return;
            } catch (__) {}
          }
        }
        // Secondary CDN fallback: @zxing/library UMD
        const reader = await loadZxingFallbackReader();
        if (sessionId !== activeScanSessionId || finished) return;
        if (reader) {
          zxingReader = reader;
          statusEl.textContent = 'Scanner ready — hold barcode steady inside green box.';
        } else {
          statusEl.textContent = 'Offline 1D scanner active — hold EAN/UPC barcode straight inside green box.';
        }
      }).catch(() => {
        if (sessionId === activeScanSessionId && !finished) {
          statusEl.textContent = 'Offline 1D scanner active — hold EAN/UPC barcode straight inside green box.';
        }
      });
    }

    // Offscreen canvas for iOS-reliable cropped ROI & full-frame decoding
    const canvas = document.createElement('canvas');
    const ctx2d = canvas.getContext('2d', { willReadFrequently: true });
    let frameCount = 0;
    let lastOfflineCode = '';
    let offlineHits = 0;
    let busy = false;

    const scheduleNext = () => {
      if (sessionId !== activeScanSessionId || finished || !activeStream) return;
      activeLoopTimer = setTimeout(() => {
        activeRaf = requestAnimationFrame(scanStep);
      }, 120);
    };

    const scanStep = async () => {
      if (sessionId !== activeScanSessionId || finished || !activeStream || !videoEl) return;
      if (busy || videoEl.readyState < 2 || !videoEl.videoWidth || !videoEl.videoHeight) {
        scheduleNext();
        return;
      }
      busy = true;
      frameCount++;

      try {
        // Compute cropped viewfinder ROI (sharpest for 1D retail barcodes) or full frame every 3rd pass
        const vw = videoEl.videoWidth;
        const vh = videoEl.videoHeight;
        const useFullFrame = (frameCount % 3 === 0);
        const sx = useFullFrame ? 0 : Math.floor(vw * 0.08);
        const sy = useFullFrame ? 0 : Math.floor(vh * 0.22);
        const sw = useFullFrame ? vw : Math.floor(vw * 0.84);
        const sh = useFullFrame ? vh : Math.floor(vh * 0.56);
        const scale = Math.min(1, 960 / Math.max(1, sw));
        const cw = Math.max(160, Math.floor(sw * scale));
        const ch = Math.max(90, Math.floor(sh * scale));

        if (canvas.width !== cw || canvas.height !== ch) {
          canvas.width = cw;
          canvas.height = ch;
        }
        ctx2d.drawImage(videoEl, sx, sy, sw, sh, 0, 0, cw, ch);

        // 1. Native BarcodeDetector or iOS ZXing-C++ WASM Ponyfill
        if (activeDetector) {
          try {
            const target = usingNative ? videoEl : canvas;
            const hits = await activeDetector.detect(target);
            if (hits && hits.length > 0 && hits[0].rawValue) {
              finish(hits[0].rawValue);
              return;
            }
          } catch (_) {
            if (usingNative) {
              try {
                const hits2 = await activeDetector.detect(canvas);
                if (hits2 && hits2.length > 0 && hits2[0].rawValue) {
                  finish(hits2[0].rawValue);
                  return;
                }
              } catch (__) {}
            }
          }
        }

        // 2. @zxing/library UMD fallback if WASM ponyfill couldn't run
        if (!activeDetector && zxingReader && typeof zxingReader.decodeFromCanvas === 'function') {
          try {
            const res = zxingReader.decodeFromCanvas(canvas);
            if (res && typeof res.getText === 'function' && res.getText()) {
              finish(res.getText());
              return;
            }
          } catch (_) {}
        }

        // 3. Built-in zero-dependency pure-JS EAN-13 / UPC-A / EAN-8 decoder (instant & offline)
        if (ctx2d && !useFullFrame) {
          const imgData = ctx2d.getImageData(0, 0, cw, ch);
          const hit = decodeEanFromImageData(imgData);
          if (hit) {
            if (hit === lastOfflineCode) {
              offlineHits++;
            } else {
              lastOfflineCode = hit;
              offlineHits = 1;
            }
            // Instant confirm on 2-scanline consensus from decodeEanFromImageData (already 2-hit verified inside frame)
            if (offlineHits >= 1) {
              finish(hit);
              return;
            }
          }
        }
      } catch (_) {} finally {
        busy = false;
      }
      scheduleNext();
    };

    scheduleNext();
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
    isValidEanCheckDigit,
    decodeEan13FromRuns,
    decodeEan8FromRuns,
    decodeEanFromGrayscaleRow,
    decodeEanFromImageData,
    loadIosBarcodeDetectorPonyfill,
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
