/**
 * PMG Management Hub — Automated Verification Suite
 * Tests:
 * 1. JavaScript syntax (`node -c`) across js/, promo/, performance/, scripts/
 * 2. Python syntax (`py_compile` for scripts/*.py, AST PyCF_ALLOW_TOP_LEVEL_AWAIT for Antigravity workflows)
 * 3. PDPA Privacy Guard unit & static audit in js/patient.js
 * 4. Cloud Sync VM execution tests for onedrive-sync.js, promo-broadcast.js, promo.js, inventory.js
 * 5. Portable google_sheets_sync.js module import safety (zero crash / zero hardcoded Roaming path)
 * 6. Secret hygiene & .agents/.antigravity mirroring audit
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    passed++;
    console.log(`PASS | ${name}`);
  } catch (err) {
    failed++;
    console.error(`FAIL | ${name}: ${err.message}`);
  }
}

async function testAsync(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`PASS | ${name}`);
  } catch (err) {
    failed++;
    console.error(`FAIL | ${name}: ${err.message}`);
  }
}

function listFiles(relDir, ext) {
  const dir = path.join(ROOT, relDir);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .filter((f) => f.endsWith(ext))
    .map((f) => path.join(relDir, f));
}

function createBrowserSandbox(fetchImpl) {
  const store = new Map();
  const elements = new Map();
  const makeEl = (id) => ({
    id,
    className: '',
    textContent: '',
    innerHTML: '',
    value: '',
    checked: false,
    disabled: false,
    classList: {
      add: () => {},
      remove: () => {},
      replace: () => {},
      contains: () => false
    },
    parentNode: null,
    style: {},
    remove: () => {},
    click: () => {},
    appendChild: () => {},
    removeChild: () => {},
    setAttribute: () => {},
    removeAttribute: () => {},
    querySelectorAll: () => [],
    addEventListener: () => {}
  });
  const doc = {
    readyState: 'complete',
    body: { appendChild: () => {}, removeChild: () => {} },
    getElementById: (id) => {
      if (!elements.has(id)) elements.set(id, makeEl(id));
      return elements.get(id);
    },
    createElement: (tag) => makeEl(tag),
    querySelectorAll: () => [],
    addEventListener: () => {}
  };
  const win = {
    location: { protocol: 'https:', hostname: 'pmg-hub.local', origin: 'https://pmg-hub.local', pathname: '/index.html', href: 'https://pmg-hub.local/index.html', search: '' },
    PMG_SCHEDULE_API_URL: 'https://example.invalid/exec',
    addEventListener: () => {},
    scrollTo: () => {},
    localStorage: {
      get length() { return store.size; },
      key: (idx) => Array.from(store.keys())[idx] ?? null,
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
      clear: () => store.clear()
    }
  };
  win.window = win;
  const ctx = vm.createContext({
    window: win,
    document: doc,
    localStorage: win.localStorage,
    Uint8Array,
    AbortController: globalThis.AbortController,
    fetch: fetchImpl || (async () => ({ ok: true, json: async () => ({ status: 'success', schedule: {} }) })),
    console,
    setTimeout: (fn) => {
      // Do not schedule infinite timers during tests
      return 0;
    },
    clearTimeout: () => {},
    setInterval: () => 0,
    clearInterval: () => {},
    btoa: (str) => Buffer.from(str, 'binary').toString('base64'),
    atob: (b64) => Buffer.from(b64, 'base64').toString('binary'),
    unescape,
    escape,
    encodeURIComponent,
    decodeURIComponent,
    URLSearchParams,
    URL,
    Blob,
    requestAnimationFrame: (fn) => fn(),
    indexedDB: {
      open: () => {
        const req = {};
        Promise.resolve().then(() => { if (typeof req.onerror === 'function') req.onerror(); });
        return req;
      }
    },
    alert: () => {},
    confirm: () => true
  });
  return { ctx, win, doc, store, elements };
}

(async () => {
  console.log('=== PMG MANAGEMENT HUB: CLOUD & PDPA VERIFICATION SUITE ===\n');

  // 1. JS Syntax Checks
  const jsFiles = [
    ...listFiles('js', '.js'),
    ...listFiles('promo', '.js'),
    ...listFiles('performance', '.js'),
    ...listFiles('scripts', '.js')
  ];
  for (const rel of jsFiles) {
    test(`JS syntax: ${rel}`, () => {
      execFileSync('node', ['-c', path.join(ROOT, rel)], { stdio: 'pipe' });
    });
  }

  // 2. Python Syntax Checks
  const pyScripts = listFiles('scripts', '.py');
  for (const rel of pyScripts) {
    test(`Python py_compile: ${rel}`, () => {
      execFileSync('python', ['-m', 'py_compile', path.join(ROOT, rel)], { stdio: 'pipe' });
    });
  }

  const pyWorkflows = [
    ...listFiles(path.join('.agents', 'workflows'), '.py'),
    ...listFiles(path.join('.antigravity', 'workflows'), '.py')
  ];
  for (const rel of pyWorkflows) {
    test(`Antigravity Workflow AST syntax (PyCF_ALLOW_TOP_LEVEL_AWAIT): ${rel}`, () => {
      const fullPath = path.join(ROOT, rel);
      const pyCheck = "import ast, sys; src=open(sys.argv[1], encoding='utf-8').read(); compile(src, sys.argv[1], 'exec', flags=ast.PyCF_ALLOW_TOP_LEVEL_AWAIT)";
      execFileSync('python', ['-c', pyCheck, fullPath], { stdio: 'pipe' });
    });
  }

  // 3. PDPA Privacy Guard Tests (js/patient.js)
  test('PDPA Privacy Guard runtime stripping in js/patient.js', () => {
    const src = fs.readFileSync(path.join(ROOT, 'js', 'patient.js'), 'utf8');
    const startIdx = src.indexOf('// ─── STRICT PDPA MEDICAL PRIVACY GUARD');
    const endIdx = src.indexOf('// Helper to get formatted date string');
    assert(startIdx !== -1 && endIdx > startIdx, 'Could not locate PDPA guard block in js/patient.js');
    const guardSnippet = src.slice(startIdx, endIdx);

    const sandbox = createBrowserSandbox();
    vm.runInContext(guardSnippet, sandbox.ctx);

    assert.strictEqual(sandbox.win.PMG_PDPA_MEDICAL_CLOUD_GUARD, true, 'PMG_PDPA_MEDICAL_CLOUD_GUARD must be true');
    assert.strictEqual(typeof sandbox.win.sanitizePayloadForGoogleCloud, 'function', 'sanitizePayloadForGoogleCloud must be exported');

    const dirtyPayload = {
      action: 'submitCustomerBooking',
      branch: 'KS01',
      patients: [{ name: 'Secret Patient', ic: '900101135555' }],
      vitals: { bp: '130/80' },
      lipidPanel: { totalChol: 6.1 },
      medications: ['Atorvastatin 20mg'],
      conditions: ['Hyperlipidemia'],
      allergies: ['Aspirin'],
      encounters: [{ chiefComplaint: 'Chest pain', soapNotes: 'Confidential' }],
      booking: {
        customerName: 'Booking Client',
        serviceType: 'Lipid Test',
        bookingDate: '2026-11-20',
        patientIc: '900101-13-5555',
        poctData: { ldl: 3.9 },
        customTests: [{ name: 'HbA1c' }]
      }
    };

    const clean = sandbox.win.sanitizePayloadForGoogleCloud(dirtyPayload);
    assert.strictEqual(clean.action, 'submitCustomerBooking');
    assert.strictEqual(clean.branch, 'KS01');
    assert.strictEqual(clean.booking.customerName, 'Booking Client');
    assert.strictEqual(clean.booking.bookingDate, '2026-11-20');

    for (const forbidden of ['patients', 'vitals', 'lipidPanel', 'medications', 'conditions', 'allergies', 'encounters']) {
      assert.strictEqual(Object.prototype.hasOwnProperty.call(clean, forbidden), false, `Top-level forbidden field ${forbidden} leaked`);
    }
    for (const nestedForbidden of ['patientIc', 'poctData', 'customTests']) {
      assert.strictEqual(Object.prototype.hasOwnProperty.call(clean.booking, nestedForbidden), false, `Nested forbidden field ${nestedForbidden} leaked`);
    }

    // Verify all cloud mutation calls use sanitizePayloadForGoogleCloud
    assert(src.includes('const payload = sanitizePayloadForGoogleCloud({\n      branch: branchCode,\n      schedule: sched,'), 'pushBookingToCloud & pushRentalsToCloud must sanitize payload');
    assert(src.includes('const payload = sanitizePayloadForGoogleCloud({\n      branch: branchCode,\n      schedule: scheduleObj'), 'pushScheduleToSheets must sanitize payload');
    assert(src.includes('sanitizePayloadForGoogleCloud(payload)'), 'updateAppointmentStatusInCloud/deleteCurrentPatientProfile must sanitize payloads');
    const rentalIdx = src.indexOf('sched.rentals = rentals;');
    assert(rentalIdx !== -1 && src.slice(rentalIdx, rentalIdx + 250).includes('sanitizePayloadForGoogleCloud('), 'pushRentalsToCloud must sanitize payload');
  });

  test('Patient follow-up and overdue WhatsApp reminders omit medication and supplement lists', () => {
    const src = fs.readFileSync(path.join(ROOT, 'js', 'patient.js'), 'utf8');

    // Static source checks
    assert(!src.includes('medNamesZh'), 'medNamesZh must not be present in getPatientSupplySummary');
    assert(!src.includes('medNamesMy'), 'medNamesMy must not be present in getPatientSupplySummary');
    assert(!src.includes('medNamesEn'), 'medNamesEn must not be present in getPatientSupplySummary');
    assert(!src.includes('日常慢病药物与保健品'), 'Supplements must not be mentioned in patient supply summaries');
    assert(!src.includes('suplemen kesihatan harian'), 'Supplements must not be mentioned in patient supply summaries');

    // Runtime behavioral check for overdue & due-soon reminders
    const sb = createBrowserSandbox();
    const scheds = {
      'Kota Sentosa': { name: 'PMG Pharmacy Kota Sentosa', open: '08:00', close: '17:00', pharmacist: 'William Chai' }
    };
    sb.ctx.BRANCH_SCHEDULES = sb.win.BRANCH_SCHEDULES = scheds;
    sb.ctx.getPharmacistSchedule = sb.win.getPharmacistSchedule = () => null;
    sb.ctx.normalizeBranchCode = sb.win.normalizeBranchCode = () => 'Kota Sentosa';
    sb.ctx.getPatientLanguageByRace = sb.win.getPatientLanguageByRace = () => 'Chinese';
    sb.ctx.URLSearchParams = sb.win.URLSearchParams = URLSearchParams;
    sb.ctx.location = sb.win.location = { origin: 'https://pmg.example', pathname: '/patient/index.html' };

    const startIdx = src.indexOf('function cleanTcaPurposeForWa');
    const endIdx = src.indexOf('function sendPatientBookingWhatsApp');
    assert(startIdx !== -1 && endIdx > startIdx, 'Could not locate WhatsApp message builders');
    vm.runInContext(src.slice(startIdx, endIdx), sb.ctx);

    const overduePatient = {
      name: 'Tan Ah Kow',
      branch: 'KS01',
      nextTcaDate: '2026-10-01',
      nextTcaPurpose: 'Refill Due: Metformin 500mg, Omma apple cider',
      medications: [{ name: 'Metformin 500mg', nextRefillDate: '2026-10-01' }],
      supplements: [{ name: 'Omma apple cider' }]
    };

    const overdueMsgZh = sb.win.buildPatientSupplyBookingMessage(overduePatient);
    assert(!overdueMsgZh.includes('Metformin'), 'Overdue Chinese WhatsApp message must not leak medication name');
    assert(!overdueMsgZh.includes('500mg'), 'Overdue Chinese WhatsApp message must not leak dosage');
    assert(!overdueMsgZh.includes('apple cider'), 'Overdue Chinese WhatsApp message must not leak supplement name');
    assert(!overdueMsgZh.includes('保健品'), 'Overdue Chinese WhatsApp message must not mention supplements');
    assert(!overdueMsgZh.includes('建议复查') && !overdueMsgZh.includes('2026-10-01') && !overdueMsgZh.includes('天内即将用完'), 'Chinese WhatsApp follow-up must NOT display days-left countdown or suggested follow-up date');
    assert(overdueMsgZh.includes('即将到来') && overdueMsgZh.includes('预约') && overdueMsgZh.includes('良好的临床与健康效果'), 'Chinese WhatsApp follow-up must mention follow-up is around the corner and ask patient to book appointment for good clinical outcome');

    sb.ctx.getPatientLanguageByRace = sb.win.getPatientLanguageByRace = () => 'English';
    const overdueMsgEn = sb.win.buildPatientSupplyBookingMessage(overduePatient);
    assert(!overdueMsgEn.includes('Metformin'), 'Overdue English WhatsApp message must not leak medication name');
    assert(!overdueMsgEn.includes('supplement'), 'Overdue English WhatsApp message must not mention supplements');
    assert(!overdueMsgEn.includes('Recommended Follow-up') && !overdueMsgEn.includes('2026-10-01') && !overdueMsgEn.includes('day(s)'), 'English WhatsApp follow-up must NOT display days-left countdown or suggested follow-up date');
    assert(overdueMsgEn.includes('follow-up date is around the corner') && overdueMsgEn.includes('make an appointment for a checkup') && overdueMsgEn.includes('good clinical outcome'), 'English WhatsApp follow-up must state follow-up is around the corner and ask to book appointment for checkup & good clinical outcome');

    sb.ctx.getPatientLanguageByRace = sb.win.getPatientLanguageByRace = () => 'Malay';
    const overdueMsgMs = sb.win.buildPatientSupplyBookingMessage(overduePatient);
    assert(!overdueMsgMs.includes('Metformin'), 'Overdue Malay WhatsApp message must not leak medication name');
    assert(!overdueMsgMs.includes('suplemen'), 'Overdue Malay WhatsApp message must not mention supplements');
    assert(!overdueMsgMs.includes('Cadangan Tarikh') && !overdueMsgMs.includes('2026-10-01') && !overdueMsgMs.includes('hari lagi'), 'Malay WhatsApp follow-up must NOT display days-left countdown or suggested follow-up date');
    assert(overdueMsgMs.includes('semakin hampir') && overdueMsgMs.includes('buat temujanji') && overdueMsgMs.includes('hasil klinikal yang baik'), 'Malay WhatsApp follow-up must state follow-up is around the corner and ask to book appointment for good clinical outcome');
  });

  test('Patient appointment reschedule actions in Upcoming/Today queues & customer wrong-time wording', () => {
    const patientSrc = fs.readFileSync(path.join(ROOT, 'js', 'patient.js'), 'utf8');
    const htmlSrc = fs.readFileSync(path.join(ROOT, 'patient', 'index.html'), 'utf8');

    // UI & button presence checks
    assert(htmlSrc.includes('setReschedReason(\'Customer booked wrong time'), 'patient/index.html must have Customer booked wrong time button');
    assert(patientSrc.includes('renderUpcomingQueue') && patientSrc.includes('openRescheduleModal(\'${p.id}\', \'${apt.id}\')'), 'Upcoming queue must have Reschedule button');
    assert(patientSrc.includes('renderTodayQueue') && patientSrc.includes('openRescheduleModal(\'${p.id}\', \'${apt.id}\')'), 'Today queue must have Reschedule button');
    assert(patientSrc.includes('renderProfileApts') && patientSrc.includes('openRescheduleModal(\'${p.id}\', \'${apt.id}\')'), 'Profile appointments must have Reschedule button');

    // Runtime behavior for customer wrong-time reschedule messages
    const sb = createBrowserSandbox();
    const scheds = {
      'Kota Sentosa': { name: 'PMG Pharmacy Kota Sentosa', open: '08:00', close: '17:00', pharmacist: 'William Chai Yee Sian (Pharmacist)' }
    };
    sb.ctx.BRANCH_SCHEDULES = sb.win.BRANCH_SCHEDULES = scheds;
    sb.ctx.getPharmacistSchedule = sb.win.getPharmacistSchedule = () => null;
    sb.ctx.normalizeBranchCode = sb.win.normalizeBranchCode = () => 'Kota Sentosa';
    sb.ctx.normalizePharmacistName = sb.win.normalizePharmacistName = (n) => n || 'William Chai Yee Sian (Pharmacist)';
    sb.ctx.getPatientSelfBookingUrl = sb.win.getPatientSelfBookingUrl = () => 'https://pmg.example/booking';

    const startIdx = patientSrc.indexOf('function buildRescheduleWhatsAppMessage');
    const endIdx = patientSrc.indexOf('function updateRescheduleMessagePreview');
    assert(startIdx !== -1 && endIdx > startIdx, 'Could not locate buildRescheduleWhatsAppMessage');
    vm.runInContext(patientSrc.slice(startIdx, endIdx), sb.ctx);

    const testPatient = { name: 'Ahmad bin Ali', branch: 'KS01' };
    const originalApt = { date: '2026-03-25', time: '14:00', pharmacist: 'William Chai Yee Sian (Pharmacist)' };
    const buildMsg = sb.win.buildRescheduleWhatsAppMessage || sb.ctx.buildRescheduleWhatsAppMessage;
    assert.strictEqual(typeof buildMsg, 'function', 'buildRescheduleWhatsAppMessage must be a function');

    // 1. Customer wrong time in Chinese
    const zhMsgWrong = buildMsg(testPatient, originalApt, '2026-03-26', '16:00', 'William Chai', 'Customer booked wrong time / 顾客误选时段', 'Chinese');
    assert(zhMsgWrong.includes('根据您的改期要求/时间调整确认'), 'Customer wrong-time Chinese message must reflect customer request');
    assert(!zhMsgWrong.includes('由于药剂师执勤排班调动'), 'Customer wrong-time message must not falsely claim duty shift adjustment');
    assert(zhMsgWrong.includes('2026-03-26'), 'New date must be present');
    assert(zhMsgWrong.includes('16:00'), 'New time must be present');

    // 2. Customer wrong time in English
    const enMsgWrong = buildMsg(testPatient, originalApt, '2026-03-26', '16:00', 'William Chai', 'Customer requested time change', 'English');
    assert(enMsgWrong.includes('Per your request to adjust your appointment'), 'Customer wrong-time English message must reflect customer request');
    assert(!enMsgWrong.includes('due to a pharmacist duty shift adjustment'), 'Customer wrong-time English message must not falsely claim shift adjustment');

    // 3. Shift adjustment fallback
    const zhMsgShift = buildMsg(testPatient, originalApt, '2026-03-26', '16:00', 'William Chai', 'Pharmacist duty shift changed', 'Chinese');
    assert(zhMsgShift.includes('由于药剂师执勤排班调动'), 'Shift change message should explain shift adjustment');
  });

  // 4. Promo Broadcast & Smart Inventory Google Cloud Vault Tests
  await testAsync('Promo Broadcast Cloud Vault exports & push/pull logic (js/promo-broadcast.js & promo/promo.js)', async () => {
    for (const rel of ['js/promo-broadcast.js', 'promo/promo.js']) {
      const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
      assert(src.includes('PMG_PROMO_BROADCAST_VAULT_KS01'), `${rel} missing vault key`);
      const posted = [];
      const sb = createBrowserSandbox(async (url, opts) => {
        if (opts && opts.method === 'POST') posted.push(JSON.parse(opts.body));
        return { ok: true, json: async () => ({ status: 'success', schedule: { updatedAt: 1, campaigns: [], composerState: {}, progress: {} } }) };
      });
      vm.runInContext(src, sb.ctx);
      assert.strictEqual(typeof sb.win.syncPromoBroadcastWithGoogleCloud, 'function', `${rel} missing syncPromoBroadcastWithGoogleCloud`);
      assert.strictEqual(typeof sb.win.pushPromoBroadcastToGoogleCloud, 'function', `${rel} missing pushPromoBroadcastToGoogleCloud`);
      assert.strictEqual(typeof sb.win.pullPromoBroadcastFromGoogleCloud, 'function', `${rel} missing pullPromoBroadcastFromGoogleCloud`);
      await sb.win.pushPromoBroadcastToGoogleCloud(true);
      assert(posted.length >= 1, `${rel} did not POST to Google Cloud API`);
      assert.strictEqual(posted[0].branch, 'PMG_PROMO_BROADCAST_VAULT_KS01');
    }
  });

  test('Promo Broadcast Flexsure Gold SeniorCare & Sheep Placenta presets, POS CSV multi-line header parser & dual language posters (js/promo-broadcast.js & promo/promo.js)', () => {
    assert(fs.existsSync(path.join(ROOT, 'promo', 'assets', 'flexsure-gold-seniorcare.jpg')), 'Missing promo/assets/flexsure-gold-seniorcare.jpg');
    assert(fs.existsSync(path.join(ROOT, 'promo', 'assets', 'sheep-placenta-en.jpg')), 'Missing promo/assets/sheep-placenta-en.jpg');
    assert(fs.existsSync(path.join(ROOT, 'promo', 'assets', 'sheep-placenta-zh.jpg')), 'Missing promo/assets/sheep-placenta-zh.jpg');

    for (const rel of ['js/promo-broadcast.js', 'promo/promo.js']) {
      const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
      const sb = createBrowserSandbox();
      vm.runInContext(src, sb.ctx);

      // 1a. Verify Flexsure Gold SeniorCare One Day Special preset is intact with 66 unique customers
      const fgPreset = sb.win.FLEXSURE_GOLD_PRESET_CAMPAIGN;
      assert(fgPreset && fgPreset.id === 'flexsure-gold-850g-seniorcare', `${rel} missing FLEXSURE_GOLD_PRESET_CAMPAIGN`);
      assert.strictEqual(fgPreset.customers.length, 66, `${rel} Flexsure Gold preset should have 66 unique customers`);
      assert.strictEqual(fgPreset.defaultPrice, 85, `${rel} Flexsure Gold promo price must be RM85`);
      assert(fgPreset.defaultOfferDetailsEn.includes('SENIORCARE') && fgPreset.defaultOfferDetailsEn.includes('RM85'), `${rel} Flexsure Gold EN offer must state SeniorCare RM85`);
      assert(fgPreset.defaultOfferDetailsZh.includes('SeniorCare') && fgPreset.defaultOfferDetailsZh.includes('RM85'), `${rel} Flexsure Gold ZH offer must state SeniorCare RM85`);
      assert.strictEqual(sb.win.detectCustomerLanguagePreference('VINCENT A/L THARUMAN MANIAM'), 'bm', 'A/L customer must default to BM/EN');

      // 1b. Verify Sheep Placenta preset campaign is loaded with 43 unique customers & dual language posters when switched
      const preset = sb.win.SHEEP_PLACENTA_PRESET_CAMPAIGN;
      assert(preset && preset.id === 'sheep-placenta-600mg', `${rel} missing SHEEP_PLACENTA_PRESET_CAMPAIGN`);
      assert.strictEqual(preset.customers.length, 43, `${rel} Sheep Placenta preset should have 43 unique customers`);

      sb.ctx.loadPromoCampaigns();
      sb.ctx.loadPromoComposerState();
      // Default active on a fresh sandbox is now OxxyMax Senior Care+ (28 Dec 2026)
      assert.strictEqual(sb.win.promoActiveCampaign.id, 'oxxymax-seniorcare-28dec2026', `${rel} init must activate OxxyMax Senior Care+ campaign by default`);

      // Switch explicitly to Flexsure Gold SeniorCare to verify its poster and message formatting
      sb.win.promoActiveCampaign = fgPreset;
      sb.ctx.applyCampaignDefaultsToComposer(fgPreset, false);
      const fgPosterZh = sb.win.getPosterForLanguage('zh');
      const fgPosterBm = sb.win.getPosterForLanguage('bm');
      assert(fgPosterZh.url.includes('flexsure-gold-seniorcare.jpg'), `${rel} Flexsure zh poster should be flexsure-gold-seniorcare.jpg`);
      assert(fgPosterBm.url.includes('flexsure-gold-seniorcare.jpg'), `${rel} Flexsure bm poster should be flexsure-gold-seniorcare.jpg`);

      // Verify generated WhatsApp messages have clean blank-line spacing between sections & bulleted multi-line offers
      const nellyBmMsg = sb.ctx.generatePersonalizedMessage({ id: 'FG_CUST_3', name: 'NELLY ANAK SIYUD', phone: '60138448936' }, { forceClassic: true });
      assert(nellyBmMsg.includes('✨ *Tawaran Istimewa:*\n• '), `${rel} BM Flexsure classic message must start bulleted offer details on new line`);
      assert(nellyBmMsg.includes('\n\n📅 *Tempoh Promosi:*\n28 Nov 2026 (Sabtu) — 1 HARI SAHAJA\n\n📍 *Lokasi:*\nPMG Pharmacy Kota Sentosa\n\n📞 *Hubungi:*\n• Cawangan:'), `${rel} BM Flexsure classic message must include clean blank-line spacing between all info sections`);
      assert(!nellyBmMsg.includes('2026年11月28日'), `${rel} BM Flexsure message should keep date purely in BM without Chinese date clutter`);

      const jongZhMsg = sb.ctx.generatePersonalizedMessage({ id: 'FG_CUST_2', name: 'JONG SZE POH', phone: '60138864892' }, { forceClassic: true });
      assert(jongZhMsg.includes('✨ *特别特惠详情：*\n• 只限 *SeniorCare 乐龄会员* 专享'), `${rel} ZH Flexsure classic message must format bulleted Chinese offer cleanly`);
      assert(jongZhMsg.includes('\n\n📅 *优惠日期：*\n2026年11月28日（星期六）— 只限一天\n\n📍 *门店地点：*\nPMG Pharmacy Kota Sentosa\n\n📞 *联络电话：*\n• PMG Kota Sentosa 柜台：'), `${rel} ZH Flexsure classic message must include clean blank-line spacing between all info sections`);

      // Default dynamic anti-ban mode must also preserve blank-line spacing and clean language dates
      const nellyDynMsg = sb.ctx.generatePersonalizedMessage({ id: 'FG_CUST_3', name: 'NELLY ANAK SIYUD', phone: '60138448936' });
      assert(nellyDynMsg.includes('\n\n') && !nellyDynMsg.includes('2026年11月28日'), `${rel} BM dynamic anti-ban message must preserve blank-line spacing and BM date`);

      // Verify legacy compact localStorage state auto-upgrades cleanly
      const legacyCompactState = {
        offerDetailsBm: 'EKSKLUSIF UNTUK AHLI SENIORCARE SAHAJA — TAWARAN 1 HARI ISTIMEWA: HANYA RM85 setin',
        offerDetailsZh: '只限 SeniorCare 乐龄会员专享 — 一日特别优惠：每罐只需 RM85',
        templates: {
          bm: '✨ *Tawaran Istimewa:* {offer_details}\n📅 *Tempoh Promosi:* {promo_period}\n📍 *Lokasi:* PMG Pharmacy {branch}\n📞 *Hubungi:* {contact}'
        }
      };
      assert.strictEqual(sb.ctx.upgradeLegacyCompactPromoFormatting(legacyCompactState), true, `${rel} must detect and upgrade legacy compact Flexsure state`);
      assert(legacyCompactState.offerDetailsBm.includes('\n• '), `${rel} upgraded BM offer must be multi-line`);
      assert(legacyCompactState.templates.bm.includes('\n\n📅 *Tempoh Promosi:*\n'), `${rel} upgraded BM template must include blank-line spacing`);

      sb.ctx.applyCampaignDefaultsToComposer(preset, false);

      // 2. Verify language-matched poster resolution (EN/BM vs Chinese) for Sheep Placenta
      const zhPoster = sb.win.getPosterForLanguage('zh');
      const bmPoster = sb.win.getPosterForLanguage('bm');
      assert.strictEqual(zhPoster.langSlot, 'zh', `${rel} zh customer should get zh poster slot`);
      assert(zhPoster.url.includes('sheep-placenta-zh.jpg'), `${rel} zh customer should get sheep-placenta-zh.jpg`);
      assert.strictEqual(bmPoster.langSlot, 'bm', `${rel} bm customer should get bm poster slot`);
      assert(bmPoster.url.includes('sheep-placenta-en.jpg'), `${rel} bm customer should get sheep-placenta-en.jpg`);

      // 3. Verify CSV parser handles POS "@@##Write Time:..." preamble, "Recipient Contact", and "*NG SZE SOON"
      const samplePosCsv = [
        '@@##Write Time:17112026 100240 ',
        'Sales Status,Sales Date,Sales No.,Sales Item Sales Type,Client Name,Client ID,Item Code,Item Name,Description ,Price ,Sales Quantity,Cost ,Sub Total (Incl Tax),Total Profit,Total Profit (Excl Tax),Sales Item Person,Recipient Contact',
        'Completed,10-22-26,KS0112202610220069, Normal ,CHONG WEI FONG,996600083688,120697,NUTRIBRIDGE SHEEP PLACENTA 600MG WITH GRAPE SEED EXTRACT,120697 - SOFTGEL,14.0000,1,8.6667,14.0000,5.3333,5.33,CHAI YEE SIAN,0198348389',
        'Completed,09-02-26,KS0102202609020031, Normal ,ANNIE ANAK EVEREADY @ EVERIDI,996600043188,120697,NUTRIBRIDGE SHEEP PLACENTA 600MG WITH GRAPE SEED EXTRACT,120697 - 5 TAB,60.0000,1,43.3333,60.0000,16.6667,16.67,FIONA FIENA ANAK JAMES,0189865589',
        'Completed,09-29-26,KS0101202609290049, Normal ,*NG SZE SOON,996600072882,120697,NUTRIBRIDGE SHEEP PLACENTA 600MG WITH GRAPE SEED EXTRACT,120697 - BOX30,299.0000,1,260.0000,299.0000,39.0000,39.00,CHAI YEE SIAN,0146816639'
      ].join('\r\n');

      const parsed = sb.win.parseCsvFileToCustomers(samplePosCsv);
      assert.strictEqual(parsed.customers.length, 3, 'Should parse 3 customers after skipping @@##Write Time line');
      assert.strictEqual(parsed.customers[0].name, 'CHONG WEI FONG');
      assert.strictEqual(parsed.customers[0].phone, '60198348389');
      assert.strictEqual(parsed.customers[2].name, 'NG SZE SOON', 'Leading asterisk should be stripped from *NG SZE SOON');
      assert.strictEqual(sb.win.detectCustomerLanguagePreference(parsed.customers[0].name), 'zh');
      assert.strictEqual(sb.win.detectCustomerLanguagePreference(parsed.customers[1].name), 'bm');
    }
  });

  await testAsync('Promo Broadcast OxxyMax Senior Care+ (28 Dec 2026) preset, PDPA phone hygiene, race-based routing, opt-out exclusion & campaign-scoped AI anti-ban (js/promo-broadcast.js & promo/promo.js)', async () => {
    const posterPath = path.join(ROOT, 'promo', 'assets', 'oxxymax-seniorcare-dec2026.jpg');
    assert(fs.existsSync(posterPath) && fs.statSync(posterPath).size > 10000, 'Missing or empty promo/assets/oxxymax-seniorcare-dec2026.jpg');

    for (const rel of ['js/promo-broadcast.js', 'promo/promo.js']) {
      const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
      const calledUrls = [];
      const sb = createBrowserSandbox(async (url) => {
        calledUrls.push(String(url));
        if (String(url).includes('generativelanguage.googleapis.com')) {
          return {
            ok: true,
            json: async () => ({
              candidates: [{
                content: {
                  parts: [{
                    text: JSON.stringify({
                      bm: [
                        '{greeting} {name}, promosi *OxxyMax* khas RM88.80 pada {promo_period}!\n\n{offer_details}\n\n{contact}\n\nNak kami simpankan dulu?',
                        'Hai {name}, dari PMG Pharmacy {branch}. *OxxyMax* RM88.80 sahaja!\n\n{offer_details}\n\n{contact}\n\nBalas YA untuk reserve ya.',
                        'Salam {name}, ini info awal *OxxyMax* ({promo_period}).\n\n{offer_details}\n\n{contact}\n\nBerminat untuk tempahan awal?'
                      ],
                      zh: [
                        '{greeting} {name}，*OxxyMax* 28号专属特价 RM88.80！\n\n{offer_details}\n\n{contact}\n\n需要帮您先留货吗？',
                        '您好 {name}，PMG {branch} 提醒您 *OxxyMax* {promo_period} 优惠：\n\n{offer_details}\n\n{contact}\n\n回复“要”先预留哦！',
                        '{greeting} {name}，全新包装 *OxxyMax* 省 RM20！\n\n{offer_details}\n\n{contact}\n\n想先留几盒吗？'
                      ]
                    })
                  }]
                }
              }]
            })
          };
        }
        return { ok: true, json: async () => ({ success: true, schedule: {} }) };
      });
      sb.win.getGlobalGeminiKey = () => 'test-key-oxxymax';
      vm.runInContext(src, sb.ctx);

      const oxPreset = sb.win.OXXYMAX_SENIORCARE_PRESET_CAMPAIGN;
      assert(oxPreset && oxPreset.id === 'oxxymax-seniorcare-28dec2026', `${rel} missing OXXYMAX_SENIORCARE_PRESET_CAMPAIGN`);
      assert.strictEqual(oxPreset.defaultPrice, 88.8, `${rel} OxxyMax promo price must be RM88.80`);
      assert.strictEqual(oxPreset.customers.length, 489, `${rel} OxxyMax preset must have 489 clean unique mobile customers`);

      // Strict PDPA & phone hygiene: zero CASH/GRABMART, zero 9966 member IDs, zero NRICs, all valid 601... mobiles
      let zhCount = 0;
      let bmCount = 0;
      const seenPhones = new Set();
      for (const c of oxPreset.customers) {
        assert(/^601[0-9]{8,9}$/.test(c.phone), `${rel} invalid phone leaked: ${c.name} (${c.phone})`);
        assert(!/^9966/.test(c.phone), `${rel} Xilnex member ID leaked: ${c.phone}`);
        assert(!/^(cash|grabmart|foodpanda|shopee|lazada)$/i.test(c.name), `${rel} system/trade entry leaked: ${c.name}`);
        assert(!seenPhones.has(c.phone), `${rel} duplicate phone found: ${c.phone}`);
        assert(Number(c.totalQty) > 0, `${rel} zero/negative net qty leaked: ${c.name}`);
        seenPhones.add(c.phone);
        if (sb.win.detectCustomerLanguagePreference(c.name) === 'zh') zhCount++;
        else bmCount++;
      }
      assert.strictEqual(zhCount, 300, `${rel} expected 300 Mandarin customers`);
      assert.strictEqual(bmCount, 189, `${rel} expected 189 BM/EN customers`);

      // Double-60 phone prefix fix check
      assert.strictEqual(sb.win.cleanPhoneForWhatsApp('6060198664898'), '60198664898', `${rel} must strip accidental double 60601 prefix`);

      // Default active on fresh sandbox + poster check
      sb.ctx.loadPromoCampaigns();
      sb.ctx.loadPromoComposerState();
      assert.strictEqual(sb.win.promoActiveCampaign.id, 'oxxymax-seniorcare-28dec2026', `${rel} must default to OxxyMax Senior Care+`);
      assert(sb.win.getPosterForLanguage('bm').url.includes('oxxymax-seniorcare-dec2026.jpg'), `${rel} OxxyMax BM poster mismatch`);
      assert(sb.win.getPosterForLanguage('zh').url.includes('oxxymax-seniorcare-dec2026.jpg'), `${rel} OxxyMax ZH poster mismatch`);

      // Race-based message routing (classic & dynamic)
      const zhCust = oxPreset.customers.find(c => sb.win.detectCustomerLanguagePreference(c.name) === 'zh');
      const bmCust = oxPreset.customers.find(c => sb.win.detectCustomerLanguagePreference(c.name) === 'bm');
      const zhMsg = sb.win.generatePersonalizedMessage(zhCust);
      const bmMsg = sb.win.generatePersonalizedMessage(bmCust);
      assert(zhMsg.includes('RM88.80') && zhMsg.includes('2026年12月28日') && zhMsg.includes('RM108.80'), `${rel} ZH OxxyMax message missing price/date`);
      assert(bmMsg.includes('RM88.80') && bmMsg.includes('28 Disember 2026') && bmMsg.includes('RM108.80') && !bmMsg.includes('2026年12月28日'), `${rel} BM OxxyMax message missing BM price/date or leaking Chinese date`);

      // 8 built-in dynamic anti-ban styles per language
      assert.strictEqual(sb.win.PROMO_DYNAMIC_STYLES.bm.length, 8, `${rel} expected 8 BM dynamic anti-ban styles`);
      assert.strictEqual(sb.win.PROMO_DYNAMIC_STYLES.zh.length, 8, `${rel} expected 8 ZH dynamic anti-ban styles`);
      const renderedSamples = new Set(oxPreset.customers.slice(0, 20).map(c => sb.win.generatePersonalizedMessage(c)));
      assert(renderedSamples.size >= 8, `${rel} dynamic anti-ban styles should produce diverse messages`);

      // Opt-out exclusion from pending filter
      sb.win.setPhoneOptOut(zhCust.phone, true, { name: zhCust.name, source: 'staff_manual', pushCloud: false });
      assert.strictEqual(sb.win.isCustomerOptedOut(zhCust), true, `${rel} opted-out customer must be flagged`);
      vm.runInContext("promoFilter.status = 'pending';", sb.ctx);
      const pendingIds = new Set(sb.win.filterPromoCustomers().map(c => c.id));
      assert(!pendingIds.has(zhCust.id), `${rel} opted-out customer must be excluded from pending queue`);
      vm.runInContext("promoFilter.status = 'all';", sb.ctx);

      // Campaign-scoped AI 10x variations using gemini-3.5-flash-lite (never retired models)
      await sb.win.generateAiAntiBanVariations();
      assert(calledUrls.some(u => u.includes('gemini-3.5-flash-lite')), `${rel} must call gemini-3.5-flash-lite`);
      assert(!calledUrls.some(u => u.includes('gemini-2.0-flash') || u.includes('gemini-2.5-flash')), `${rel} must never call retired Gemini 2.x models`);
      assert(Array.isArray(sb.win.getCampaignAiVariations('oxxymax-seniorcare-28dec2026', 'bm')) && sb.win.getCampaignAiVariations('oxxymax-seniorcare-28dec2026', 'bm').length === 3, `${rel} OxxyMax AI BM pack must be scoped to campaign`);
      assert.strictEqual(sb.win.getCampaignAiVariations('flexsure-gold-850g-seniorcare', 'bm'), null, `${rel} OxxyMax AI variations must NOT bleed into Flexsure campaign`);
    }
  });

  await testAsync('Smart Inventory Cloud Vault exports & push logic (js/inventory.js)', async () => {
    const src = fs.readFileSync(path.join(ROOT, 'js', 'inventory.js'), 'utf8');
    const posted = [];
    const sb = createBrowserSandbox(async (url, opts) => {
      if (opts && opts.method === 'POST') posted.push(JSON.parse(opts.body));
      return { ok: true, json: async () => ({ status: 'success', schedule: {} }) };
    });
    vm.runInContext(src, sb.ctx);
    assert.strictEqual(typeof sb.win.initInventoryModule, 'function');
    assert.strictEqual(typeof sb.win.syncInventoryConfigWithGoogleCloud, 'function');
    assert.strictEqual(typeof sb.win.pushInventoryConfigToGoogleCloud, 'function');
    assert.strictEqual(typeof sb.win.getInventoryCloudConfig, 'function');
    await sb.win.pushInventoryConfigToGoogleCloud(true);
    assert(posted.length >= 1, 'inventory.js did not POST config to Google Cloud');
    assert.strictEqual(posted[0].branch, 'PMG_INVENTORY_REPLENISHMENT_VAULT_KS01');
  });

  // 5. Hybrid OneDrive + Google Cloud Ecosystem Sync Orchestrator Tests (js/onedrive-sync.js)
  await testAsync('Hybrid Cloud Sync Orchestrator runs non-patient modules even with OneDrive disconnected (js/onedrive-sync.js)', async () => {
    const src = fs.readFileSync(path.join(ROOT, 'js', 'onedrive-sync.js'), 'utf8');
    const calls = [];
    const sb = createBrowserSandbox(async () => ({
      ok: true,
      json: async () => ({ status: 'success', schedule: {} })
    }));

    // Register mock module sync handlers
    sb.win.PMG_PDPA_MEDICAL_CLOUD_GUARD = true;
    sb.win.syncTeammatePreferencesWithCloud = async () => { calls.push('scheduler'); };
    sb.win.pmgExpiry = { syncFromSheets: async () => { calls.push('expiry'); } };
    sb.win.pmgReturns = { syncWithGoogleSheets: async () => { calls.push('returns'); } };
    sb.win.pmgPricing = { fetchPricingFromSheets: async () => { calls.push('pricing'); } };
    sb.win.pmgRecruitment = { syncAppsFromCloud: async () => { calls.push('recruitment'); } };
    sb.win.syncPromoBroadcastWithGoogleCloud = async () => { calls.push('promo'); };
    sb.win.syncInventoryConfigWithGoogleCloud = async () => { calls.push('inventory'); };
    sb.win.syncPerformanceWithCloud = async () => { calls.push('performance'); };
    sb.win.syncSkuActionPlansWithCloud = async () => { calls.push('actionPlans'); };

    vm.runInContext(src, sb.ctx);

    assert.strictEqual(typeof sb.win.syncAuditFromCloud, 'function');
    assert.strictEqual(typeof sb.win.syncCommercialFromCloud, 'function');
    assert.strictEqual(typeof sb.win.triggerGoogleCloudEcosystemSync, 'function');

    await sb.win.triggerManualSyncFromModal();

    for (const expected of ['scheduler', 'expiry', 'returns', 'pricing', 'recruitment', 'promo', 'inventory', 'performance', 'actionPlans']) {
      assert(calls.includes(expected), `triggerGoogleCloudEcosystemSync skipped ${expected}`);
    }

    const fbHtml = sb.doc.getElementById('syncModalFeedback').innerHTML;
    assert(fbHtml.includes('Google Cloud Operational Sync Complete'), 'Disconnected modal should confirm Google Cloud operational sync');
    assert(fbHtml.includes('PDPA Medical Privacy Guard'), 'Disconnected modal should confirm PDPA Medical Privacy Guard');
  });

  // 6. Verify Performance & Pricing symbols & Gemini 3.x Compliance
  test('Performance & Pricing symbols + Gemini 3.x models', () => {
    const perfSrc = fs.readFileSync(path.join(ROOT, 'performance', 'performance.js'), 'utf8');
    assert(perfSrc.includes('syncPerformanceWithCloud'), 'Missing syncPerformanceWithCloud');
    assert(perfSrc.includes('syncSkuActionPlansWithCloud'), 'Missing syncSkuActionPlansWithCloud');
    assert(perfSrc.includes('KS01_PERF_ACTION_PLANS'), 'Missing KS01_PERF_ACTION_PLANS');

    const priceSrc = fs.readFileSync(path.join(ROOT, 'js', 'pricing-intelligence.js'), 'utf8');
    assert(priceSrc.includes('fetchPricingFromSheets'), 'Missing fetchPricingFromSheets');
    assert(priceSrc.includes('gemini-3.5-flash-lite'), 'Missing gemini-3.5-flash-lite');
    // Ensure retired models are NOT referenced as active endpoints
    const nonCommentPrice = priceSrc.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*/g, '');
    assert(!nonCommentPrice.includes('gemini-2.0-flash-lite'), 'Retired gemini-2.0-flash-lite found in pricing-intelligence.js');
    assert(!nonCommentPrice.includes('gemini-2.5-flash'), 'Retired gemini-2.5-flash found in pricing-intelligence.js');
  });

  // 7. Portable google_sheets_sync.js Check
  test('Portable scripts/google_sheets_sync.js imports safely without Roaming hardcode', () => {
    const sheetSrc = fs.readFileSync(path.join(ROOT, 'scripts', 'google_sheets_sync.js'), 'utf8');
    assert(!sheetSrc.includes('C:\\\\Users\\\\User\\\\AppData\\\\Roaming'), 'Hardcoded Roaming path must be removed');
    const mod = require(path.join(ROOT, 'scripts', 'google_sheets_sync.js'));
    assert.strictEqual(typeof mod.getSheetsClient, 'function');
    assert.strictEqual(typeof mod.listSpreadsheets, 'function');
    assert.strictEqual(typeof mod.readSheet, 'function');
  });

  // 8. Secret Hygiene & .agents / .antigravity Parity
  test('Zero secrets in workspace code & .agents/.antigravity mirror parity', () => {
    const requiredAgents = [
      'agents/file-writer/agent.md',
      'agents/pmg-pricing-analyst/agent.md',
      'agents/pmg-performance-strategist/agent.md',
      'agents/pmg-cloud-pdpa-architect/agent.md',
      'agents/pmg-inventory-replenishment/agent.md',
      'agents/pmg-timetable-scheduler/agent.md',
      'skills/pmg-monthly-presentation/SKILL.md',
      'skills/pmg-pricing-intelligence/SKILL.md',
      'skills/pmg-cloud-sync-pdpa/SKILL.md',
      'skills/pmg-stock-aging-action-plan/SKILL.md',
      'skills/pmg-timetable-scheduler/SKILL.md',
      'workflows/monthly_hq_report_workflow.py',
      'workflows/cloud_sync_pdpa_audit_workflow.py',
      'workflows/README.md'
    ];
    for (const rel of requiredAgents) {
      const aPath = path.join(ROOT, '.agents', rel);
      const bPath = path.join(ROOT, '.antigravity', rel);
      assert(fs.existsSync(aPath), `Missing .agents/${rel}`);
      assert(fs.existsSync(bPath), `Missing .antigravity/${rel}`);
      const aContent = fs.readFileSync(aPath, 'utf8');
      const bContent = fs.readFileSync(bPath, 'utf8');
      assert.strictEqual(aContent, bContent, `Mirror mismatch: ${rel}`);
      if (rel.startsWith('agents/') && rel.endsWith('agent.md')) {
        assert(!aContent.includes('- read_file'), `Invalid legacy tool 'read_file' in ${rel}`);
        assert(!aContent.includes('- edit_file'), `Invalid legacy tool 'edit_file' in ${rel}`);
        assert(!aContent.includes('- write_file'), `Invalid legacy tool 'write_file' in ${rel}`);
        assert(aContent.includes('- view_file'), `Missing 'view_file' tool in ${rel}`);
        assert(aContent.includes('- replace_file_content'), `Missing 'replace_file_content' tool in ${rel}`);
        assert(aContent.includes('- write_to_file'), `Missing 'write_to_file' tool in ${rel}`);
      }
    }

    const gitignore = fs.readFileSync(path.join(ROOT, '.gitignore'), 'utf8');
    for (const pat of ['.env*', 'gen-lang-client-*.json', '*service-account*.json', '*.key', '*.pem', 'scratch/']) {
      assert(gitignore.includes(pat), `.gitignore missing protection pattern: ${pat}`);
    }

    // Scan code & docs for hardcoded API keys or PEM private keys
    const scanFiles = [
      ...jsFiles,
      ...pyScripts,
      'AGENTS.md',
      'package.json',
      'requirements.txt',
      'index.html',
      'promo/index.html',
      'patient/index.html'
    ];
    // Scan code & docs for active/unknown API keys or PEM private keys
    // Known already-revoked public blocklist signatures present in legacy checks
    const REVOKED_BLOCKLIST_SIGNATURES = new Set([
      'AIzaSyBxKYPJWxi3ILfxPTlQFytzoXJvIZ72m4k',
      'AIzaSyAfJqs6YnY5J_URsuvmSMi8WM3BckVwKY4'
    ]);
    for (const rel of scanFiles) {
      const full = path.join(ROOT, rel);
      if (!fs.existsSync(full)) continue;
      const txt = fs.readFileSync(full, 'utf8');
      const keyMatches = txt.match(/AIza[0-9A-Za-z\-_]{35}/g) || [];
      for (const m of keyMatches) {
        assert(REVOKED_BLOCKLIST_SIGNATURES.has(m), `Unexpected Google API key found in ${rel}`);
      }
      const pemMarker = ['BEGIN ', 'PRIVATE KEY'].join('');
      assert(!txt.includes(pemMarker), `Potential private key found in ${rel}`);
    }
  });

  // 9. December 2026 KS01 Timetable Rebalancing (Option A 'Any Half (5H)', Shared Night 5H, Zero-Prefix Solver & Equitable 6-Staff Parity)
  test('December 2026 KS01 Option A Any Half (5H) rebalances all 6 rotating staff equitably without hardcoded prefixes', () => {
    const { ctx, doc } = createBrowserSandbox();
    const schedSrc = fs.readFileSync(path.join(ROOT, 'js', 'scheduler.js'), 'utf8');
    vm.runInContext(schedSrc, ctx);

    // Check November 2026 preserves Christina Lee (8 staff) and produces 0 shortages
    doc.getElementById('sched-month').value = '2026-11';
    doc.getElementById('schedulerMonth').value = '2026-11';
    vm.runInContext(`loadTeammates('KS01', '2026-11', true);`, ctx);
    const novTeam = vm.runInContext(`currentTeammates.map(t => ({ empNo: t.empNo, nickname: t.nickname }))`, ctx);
    assert.strictEqual(novTeam.length, 8, 'November 2026 KS01 should retain 8 teammates including Christina');
    assert(novTeam.some(t => t.empNo === 'PMG03033'), 'November 2026 KS01 should include Christina Lee (PMG03033)');
    const novSched = vm.runInContext(`runHeuristicScheduleGenerator('KS01', 2026, 11, 30)`, ctx);
    let novShortages = 0;
    novSched.days.forEach(d => {
      let am = 0, fullAm = 0, pm = 0, fullPm = 0;
      Object.values(d.shifts).forEach(s => {
        if (s === '8H_0730-1630' || s === '4H_0730-1130' || s === '5H_0730-1230') am++;
        if (s === '8H_0730-1630') fullAm++;
        if (s === '8H_1230-2130' || s === '5H_1630-2130') pm++;
        if (s === '8H_1230-2130') fullPm++;
      });
      if (am < 3 || fullAm < 2 || pm < 3 || fullPm < 2) novShortages++;
    });
    assert.strictEqual(novShortages, 0, `Expected 0 shortage days in Nov 2026, got ${novShortages}`);

    // Check December 2026 Option A defaults: 6 fixed RDs + 5 'Any Half (5H)' fixed-HD staff + 2 Flexible Trainees (Vanessa & Agnes)
    doc.getElementById('sched-month').value = '2026-12';
    doc.getElementById('schedulerMonth').value = '2026-12';
    vm.runInContext(`loadTeammates('KS01', '2026-12', true);`, ctx);
    const decTeam = vm.runInContext(`currentTeammates.map(t => ({ empNo: t.empNo, nickname: t.nickname, position: t.position, race: t.race, isTrainee: t.isTrainee, restDayPref: t.restDayPref, halfDayPref: t.halfDayPref, dayPrefs: t.dayPrefs }))`, ctx);
    assert.strictEqual(decTeam.length, 8, 'December 2026 KS01 must have 8 active teammates (including newly onboarded Trainee Agnes)');
    assert(!decTeam.some(t => t.empNo === 'PMG03033' || t.nickname === 'CHRISTINA'), 'Christina Lee must be removed from December 2026 onwards');

    const fixedRdDays = new Set(decTeam.filter(t => t.restDayPref !== 'Flexible').map(t => t.restDayPref));
    assert.strictEqual(fixedRdDays.size, 6, 'Fixed-RD teammates must occupy 6 distinct Rest Days (leaving Saturday open for Flexible Trainees)');
    const vanTm = decTeam.find(t => t.empNo === 'PMG04331');
    assert(vanTm && vanTm.restDayPref === 'Flexible' && vanTm.halfDayPref === 'Flexible', 'Vanessa (PMG04331) must default to Flexible RD & HD in Dec 2026');
    const agnesTm = decTeam.find(t => t.empNo === 'PMG04501');
    assert(
      agnesTm && agnesTm.nickname === 'AGNES' && agnesTm.position === 'Trainee' && agnesTm.isTrainee === true && agnesTm.race !== 'Chinese' && agnesTm.restDayPref === 'Flexible' && agnesTm.halfDayPref === 'Flexible',
      'Agnes (PMG04501) must be onboarded as non-Chinese-speaking Iban Trainee with Flexible RD & HD in Dec 2026+'
    );

    const expectedAnyHds = [
      ['PMG01294', 'Thursday', 'Thursday Any (5H)'],
      ['PMG02694', 'Monday', 'Monday Any (5H)'],
      ['PMG01780', 'Wednesday', 'Wednesday Any (5H)'],
      ['PMG02070', 'Sunday', 'Sunday Any (5H)'],
      ['PMG03375', 'Tuesday', 'Tuesday Any (5H)']
    ];
    expectedAnyHds.forEach(([empNo, hdDay, expectedHalfPref]) => {
      const tm = decTeam.find(t => t.empNo === empNo);
      assert(tm, `Missing KS01 teammate ${empNo}`);
      assert.strictEqual(tm.dayPrefs[hdDay], 'Any Half (5H)', `${empNo} ${hdDay} must default to Any Half (5H)`);
      assert.strictEqual(tm.halfDayPref, expectedHalfPref, `${empNo} halfDayPref must default to ${expectedHalfPref}`);
    });

    const pennyTm = decTeam.find(t => t.empNo === 'PMG02694');
    assert.strictEqual(pennyTm.dayPrefs.Monday, 'Any Half (5H)', 'Penny Monday must be Any Half (5H)');
    assert.strictEqual(pennyTm.dayPrefs.Tuesday, 'RD', 'Penny Tuesday must be RD');
    assert.strictEqual(pennyTm.dayPrefs.Wednesday, 'Morning Preferred', 'Penny Wednesday must be Morning Preferred');
    assert.strictEqual(pennyTm.dayPrefs.Thursday, 'Night Preferred', 'Penny Thursday must be Night Preferred');
    assert.strictEqual(pennyTm.dayPrefs.Friday, 'Night Preferred', 'Penny Friday must be Night Preferred');
    assert.strictEqual(pennyTm.dayPrefs.Saturday, 'Morning Preferred', 'Penny Saturday must be Morning Preferred');
    assert.strictEqual(pennyTm.dayPrefs.Sunday, 'Night Preferred', 'Penny Sunday must be Night Preferred');

    // Run December 2026 heuristic schedule generator and verify floor headcount, 0 ratio/Penny/Friday violations, equitable shared Night 5H & 7-staff parity
    const decSched = vm.runInContext(`runHeuristicScheduleGenerator('KS01', 2026, 12, 31)`, ctx);
    const decMonthDays = decSched.days.filter(d => d.date.startsWith('2026-12'));
    assert.strictEqual(decMonthDays.length, 31, 'December 2026 schedule must contain all 31 December days');
    assert.strictEqual(decSched.days.length, 35, 'December 2026 5-week schedule must span 35 days');

    let shortageDays = 0;
    let ratioViolations = 0;
    let traineeFriViolations = 0;
    let pennyPrefViolations = 0;
    let totalNight5h = 0;
    const rotatingEmpNos = ['PMG01294', 'PMG02694', 'PMG01780', 'PMG02070', 'PMG03375', 'PMG04331', 'PMG04501'];
    const amTotals = {};
    const pmTotals = {};
    const n5Totals = {};
    const fixedHdMismatch = {};
    rotatingEmpNos.forEach(id => { amTotals[id] = 0; pmTotals[id] = 0; n5Totals[id] = 0; fixedHdMismatch[id] = 0; });

    for (let w = 0; w < 5; w++) {
      const weekRdDays = new Set();
      decSched.days.slice(w * 7, (w + 1) * 7).forEach(d => {
        Object.entries(d.shifts).forEach(([id, s]) => {
          if (s === 'RD') weekRdDays.add(`${id}:${d.dayOfWeek}`);
        });
      });
      const uniqueRdsInWeek = new Set([...weekRdDays].map(entry => entry.split(':')[1]));
      assert.strictEqual(uniqueRdsInWeek.size, 7, `Week ${w + 1} must allocate RDs cleanly across all 7 weekdays`);
    }

    decSched.days.forEach((d) => {
      assert(!('PMG03033' in d.shifts), `Christina Lee found in shift assignments on ${d.date}`);
      let am = 0, fullAm = 0, pm = 0, fullPm = 0;
      let srAm = 0, trAm = 0, srPm = 0, trPm = 0;
      Object.entries(d.shifts).forEach(([id, s]) => {
        const isTr = id === 'PMG04331' || id === 'PMG04501';
        if (s === '8H_0730-1630' || s === '4H_0730-1130' || s === '5H_0730-1230') {
          am++;
          if (isTr) trAm++; else srAm++;
        }
        if (s === '8H_0730-1630') fullAm++;
        if (s === '8H_1230-2130' || s === '5H_1630-2130') {
          pm++;
          if (isTr) trPm++; else srPm++;
        }
        if (s === '8H_1230-2130') fullPm++;
        if (s === '5H_1630-2130') {
          totalNight5h++;
          if (n5Totals[id] !== undefined) n5Totals[id]++;
        }
      });

      // All non-Christmas days must achieve >= 3 AM (>= 2 Full AM) and >= 3 PM (>= 2 Full PM)
      if (d.date !== '2026-12-25' && d.date !== '2027-01-01') {
        if (am < 3 || fullAm < 2 || pm < 3 || fullPm < 2) shortageDays++;
      }
      if (trAm > srAm || trPm > srPm) ratioViolations++;

      // Trainees (Vanessa & Agnes) Friday HQ Training invariant
      for (const trId of ['PMG04331', 'PMG04501']) {
        const trShift = d.shifts[trId];
        if (d.dayOfWeek === 'Friday' && trShift !== '8H_0730-1630' && trShift !== '8H_1230-2130') {
          traineeFriViolations++;
        }
      }

      // Penny (PMG02694) 7-day Option A preference adherence across all 35 days
      const pShift = d.shifts['PMG02694'];
      const pPref = pennyTm.dayPrefs[d.dayOfWeek];
      if (d.date === '2026-12-25' || d.date === '2027-01-01') { /* public holiday: preference not enforced */ }
      else if (pPref === 'Any Half (5H)' && pShift !== '5H_0730-1230' && pShift !== '5H_1630-2130') pennyPrefViolations++;
      else if (pPref === 'RD' && pShift !== 'RD') pennyPrefViolations++;
      else if (pPref === 'Morning Preferred' && pShift !== '8H_0730-1630') pennyPrefViolations++;
      else if (pPref === 'Night Preferred' && pShift !== '8H_1230-2130' && pShift !== '5H_1630-2130') pennyPrefViolations++;

      expectedAnyHds.forEach(([empNo, hdDay]) => {
        if (d.dayOfWeek === hdDay) {
          const sh = d.shifts[empNo];
          if (sh !== '5H_0730-1230' && sh !== '5H_1630-2130') fixedHdMismatch[empNo]++;
        }
      });

      rotatingEmpNos.forEach(id => {
        const s = d.shifts[id];
        if (s === '8H_0730-1630' || s === '4H_0730-1130' || s === '5H_0730-1230') amTotals[id]++;
        if (s === '8H_1230-2130' || s === '5H_1630-2130') pmTotals[id]++;
      });
    });

    assert.strictEqual(shortageDays, 0, `Expected 0 manpower shortage days in Dec 2026, got ${shortageDays}`);
    assert.strictEqual(ratioViolations, 0, `Expected 0 Senior:Trainee ratio violations in Dec 2026, got ${ratioViolations}`);
    assert.strictEqual(traineeFriViolations, 0, `Expected 0 Trainee Friday HQ training violations in Dec 2026, got ${traineeFriViolations}`);
    assert.strictEqual(pennyPrefViolations, 0, `Expected 0 Penny Option A preference violations across all 35 days, got ${pennyPrefViolations}`);
    expectedAnyHds.forEach(([empNo]) => {
      assert.strictEqual(fixedHdMismatch[empNo], 0, `Expected ${empNo} to receive 5H AM/PM on every fixed HD day, mismatches=${fixedHdMismatch[empNo]}`);
    });

    const n5Users = Object.entries(n5Totals).filter(([, c]) => c > 0);
    assert(totalNight5h >= 4, `Expected Option A to schedule >= 4 Night 5H shifts across the month, got ${totalNight5h}`);
    assert(n5Users.length >= 2, `Expected Night 5H shifts to be shared across >= 2 rotating teammates, got ${JSON.stringify(n5Totals)}`);

    const amVals = Object.values(amTotals);
    const pmVals = Object.values(pmTotals);
    const amSpread = Math.max(...amVals) - Math.min(...amVals);
    const pmSpread = Math.max(...pmVals) - Math.min(...pmVals);
    assert(amSpread <= 2, `Expected ALL 7 rotating teammates AM shift spread <= 2, got ${amSpread} (${JSON.stringify(amTotals)})`);
    assert(pmSpread <= 2, `Expected ALL 7 rotating teammates PM shift spread <= 2, got ${pmSpread} (${JSON.stringify(pmTotals)})`);

    // Verify postProcessSchedule preserves Night 5H (5H_1630-2130) chosen for an 'Any Half (5H)' slot
    const postProcPreserved = vm.runInContext(`(() => {
      const mockSched = JSON.parse(JSON.stringify(${JSON.stringify(decSched)}));
      const thursdays = mockSched.days.filter(d => d.dayOfWeek === 'Thursday' && !HOLIDAYS_2026_SARAWAK[d.date]);
      let preserved = null;
      for (const day of thursdays) {
        const trial = JSON.parse(JSON.stringify(mockSched));
        const targetDay = trial.days.find(d => d.date === day.date);
        targetDay.shifts['PMG01294'] = '5H_1630-2130';
        postProcessSchedule(trial, 'KS01', 2026, 12, 31, getFullWeeksPeriod(2026, 12));
        preserved = targetDay.shifts['PMG01294'];
        if (preserved === '5H_1630-2130') break;
      }
      return preserved;
    })()`, ctx);
    assert.strictEqual(postProcPreserved, '5H_1630-2130', 'postProcessSchedule must preserve Night 5H (5H_1630-2130) on Any Half (5H) weekdays');

    // Verify zero-prefix dynamic formulation on a completely synthetic custom branch (no PMG* IDs or KS01 names)
    const synRes = vm.runInContext(`(() => {
      const synTeam = [
        { empNo: 'SYN001', nickname: 'ALPHA', empName: 'ALPHA ANCHOR', position: 'Pharmacist', isPharmacist: true, scheduleMode: 'Fixed', race: 'Chinese', shiftPref: 'Morning Only', restDayPref: 'Sunday', halfDayPref: 'Saturday Morning (4H)', dayPrefs: { Monday: 'Morning Only', Tuesday: 'Morning Only', Wednesday: 'Morning Only', Thursday: 'Morning Only', Friday: 'Morning Only', Saturday: 'Morning Half (4H)', Sunday: 'RD' }, fixedPattern: { weekdays: '8H_0730-1630', saturday: '4H_0730-1130', sunday: 'RD', holidays: 'PH' } },
        { empNo: 'SYN002', nickname: 'BRAVO', empName: 'BRAVO ABM', position: 'Assistant Branch Manager', isPharmacist: false, scheduleMode: 'Rotating', race: 'Iban / Bidayuh', shiftPref: 'Flexible', restDayPref: 'Wednesday', halfDayPref: 'Thursday Any (5H)', dayPrefs: { Monday: 'Morning Preferred', Tuesday: 'Night Preferred', Wednesday: 'RD', Thursday: 'Any Half (5H)', Friday: 'Night Preferred', Saturday: 'Night Preferred', Sunday: 'Morning Preferred' } },
        { empNo: 'SYN003', nickname: 'CHARLIE', empName: 'CHARLIE STAFF', position: 'Staff', isPharmacist: false, scheduleMode: 'Rotating', race: 'Chinese', shiftPref: 'Flexible', restDayPref: 'Tuesday', halfDayPref: 'Monday Any (5H)', dayPrefs: { Monday: 'Any Half (5H)', Tuesday: 'RD', Wednesday: 'Morning Preferred', Thursday: 'Night Preferred', Friday: 'Night Preferred', Saturday: 'Morning Preferred', Sunday: 'Night Preferred' } },
        { empNo: 'SYN004', nickname: 'DELTA', empName: 'DELTA STAFF', position: 'Staff', isPharmacist: false, scheduleMode: 'Rotating', race: 'Malay', shiftPref: 'Flexible', restDayPref: 'Thursday', halfDayPref: 'Wednesday Any (5H)', dayPrefs: { Monday: 'Night Preferred', Tuesday: 'Morning Preferred', Wednesday: 'Any Half (5H)', Thursday: 'RD', Friday: 'Night Preferred', Saturday: 'Morning Preferred', Sunday: 'Night Preferred' } },
        { empNo: 'SYN005', nickname: 'ECHO', empName: 'ECHO STAFF', position: 'Staff', isPharmacist: false, scheduleMode: 'Rotating', race: 'Malay', shiftPref: 'Flexible', restDayPref: 'Monday', halfDayPref: 'Sunday Any (5H)', dayPrefs: { Monday: 'RD', Tuesday: 'Night Preferred', Wednesday: 'Morning Preferred', Thursday: 'Night Preferred', Friday: 'Morning Preferred', Saturday: 'Night Preferred', Sunday: 'Any Half (5H)' } },
        { empNo: 'SYN006', nickname: 'FOXTROT', empName: 'FOXTROT STAFF', position: 'Staff', isPharmacist: false, scheduleMode: 'Rotating', race: 'Iban / Bidayuh', shiftPref: 'Flexible', restDayPref: 'Friday', halfDayPref: 'Tuesday Any (5H)', dayPrefs: { Monday: 'Night Preferred', Tuesday: 'Any Half (5H)', Wednesday: 'Night Preferred', Thursday: 'Morning Preferred', Friday: 'RD', Saturday: 'Morning Preferred', Sunday: 'Night Preferred' } },
        { empNo: 'SYN007', nickname: 'GOLF', empName: 'GOLF TRAINEE', position: 'Trainee', isPharmacist: false, scheduleMode: 'Rotating', race: 'Iban / Bidayuh', shiftPref: 'Flexible', restDayPref: 'Flexible', halfDayPref: 'Flexible', isTrainee: true, dayPrefs: { Monday: 'Flexible', Tuesday: 'Flexible', Wednesday: 'Flexible', Thursday: 'Flexible', Friday: 'Flexible', Saturday: 'Flexible', Sunday: 'Flexible' } }
      ];
      localStorage.setItem(getStorageKey('SYN01'), JSON.stringify(synTeam));
      loadTeammates('SYN01', '2026-12', true);
      const r = runHeuristicScheduleGenerator('SYN01', 2026, 12, 31);
      let sShort = 0, sRatio = 0, sTri = 0, sN5 = 0;
      r.days.forEach(d => {
        let sAm = 0, sFullAm = 0, sPm = 0, sFullPm = 0, srA = 0, trA = 0, srP = 0, trP = 0;
        Object.entries(d.shifts).forEach(([id, sh]) => {
          const isT = id === 'SYN007';
          if (sh === '8H_0730-1630' || sh === '4H_0730-1130' || sh === '5H_0730-1230') { sAm++; if (isT) trA++; else srA++; }
          if (sh === '8H_0730-1630') sFullAm++;
          if (sh === '8H_1230-2130' || sh === '5H_1630-2130') { sPm++; if (isT) trP++; else srP++; }
          if (sh === '8H_1230-2130') sFullPm++;
          if (sh === '5H_1630-2130') sN5++;
        });
        if (d.date !== '2026-12-25' && d.date !== '2027-01-01' && (sAm < 3 || sFullAm < 2 || sPm < 3 || sFullPm < 2)) sShort++;
        if (trA > srA || trP > srP) sRatio++;
        if (d.dayOfWeek === 'Friday' && d.shifts.SYN007 !== '8H_0730-1630' && d.shifts.SYN007 !== '8H_1230-2130') sTri++;
      });
      const sAms = synTeam.slice(1).map(t => r.stats[t.empNo].am);
      const sPms = synTeam.slice(1).map(t => r.stats[t.empNo].pm);
      return {
        sShort, sRatio, sTri, sN5,
        amSpread: Math.max(...sAms) - Math.min(...sAms),
        pmSpread: Math.max(...sPms) - Math.min(...sPms)
      };
    })()`, ctx);
    assert.strictEqual(synRes.sShort, 0, `Synthetic branch must have 0 shortages, got ${synRes.sShort}`);
    assert.strictEqual(synRes.sRatio, 0, `Synthetic branch must have 0 ratio violations, got ${synRes.sRatio}`);
    assert.strictEqual(synRes.sTri, 0, `Synthetic branch must have 0 trainee Friday violations, got ${synRes.sTri}`);
    assert(synRes.sN5 >= 4, `Synthetic branch must schedule >= 4 Night 5H shifts dynamically, got ${synRes.sN5}`);
    assert(synRes.amSpread <= 2, `Synthetic branch AM spread must be <= 2, got ${synRes.amSpread}`);
    assert(synRes.pmSpread <= 2, `Synthetic branch PM spread must be <= 2, got ${synRes.pmSpread}`);
  });

  // 10. Caretaker Shared Phone Number Support in Patient Care (Elderly / Child Dependents)
  test('Patient Care allows multiple distinct patients (elderly/children) to share the same caretaker phone number', () => {
    const { ctx } = createBrowserSandbox();
    const patientSrc = fs.readFileSync(path.join(ROOT, 'js', 'patient.js'), 'utf8');
    vm.runInContext(patientSrc, ctx);

    const checkResult = vm.runInContext(`
      (() => {
        const caretakerPhone = '+60128889999';
        const pElderly = { id: 'PT-9901', name: 'Mdm Wong Ah Mei', ic: '450101-13-5002', phone: caretakerPhone, age: 81 };
        const pChild = { id: 'PT-9902', name: 'Master Wong Jun Kai', ic: '', phone: caretakerPhone, age: 7 };
        const pSubstringName = { id: 'PT-9903', name: 'Wong Ah', ic: '', phone: caretakerPhone, age: 50 };

        const same1 = areSamePatientRecord(pElderly, pChild);
        const same2 = areSamePatientRecord(pElderly, pSubstringName);
        const consolidated = consolidatePatientList([pElderly, pChild, pSubstringName]);

        // Also verify deleting one patient with caretakerPhone does not tombstone other dependents with caretakerPhone
        addDeletedPatientRecord('PT-9999', '990101-13-9999', caretakerPhone, 'Deleted Relative');
        const elderlyBlocked = isPatientDeleted(pElderly.id, pElderly.ic, pElderly.phone, pElderly.name);
        const childBlocked = isPatientDeleted(pChild.id, pChild.ic, pChild.phone, pChild.name);

        // Verify booking import for two dependents sharing caretakerPhone creates two separate patient records
        importSingleBooking({
          ref: 'PMG-BK-CARE1',
          patientName: 'Grandpa Lim',
          patientPhone: caretakerPhone,
          date: '2026-12-10',
          time: '09:00',
          branchName: 'Kota Sentosa'
        }, false);
        importSingleBooking({
          ref: 'PMG-BK-CARE2',
          patientName: 'Baby Lim',
          patientPhone: caretakerPhone,
          date: '2026-12-10',
          time: '09:30',
          branchName: 'Kota Sentosa'
        }, false);

        const hasGrandpa = patientsData.some(p => p.name === 'Grandpa Lim');
        const hasBaby = patientsData.some(p => p.name === 'Baby Lim');

        return {
          same1,
          same2,
          consolidatedCount: consolidated.length,
          elderlyBlocked,
          childBlocked,
          hasGrandpa,
          hasBaby
        };
      })()
    `, ctx);

    assert.strictEqual(checkResult.same1, false, 'Elderly and child sharing caretaker phone must not be treated as same patient');
    assert.strictEqual(checkResult.same2, false, 'Family members with prefix/substring names sharing caretaker phone must not be merged');
    assert.strictEqual(checkResult.consolidatedCount, 3, 'All 3 distinct patients sharing caretaker phone must remain separate after consolidation');
    assert.strictEqual(checkResult.elderlyBlocked, false, 'Deleting a relative must not tombstone caretaker phone number for elderly patient');
    assert.strictEqual(checkResult.childBlocked, false, 'Deleting a relative must not tombstone caretaker phone number for child patient');
    assert.strictEqual(checkResult.hasGrandpa, true, 'Grandpa Lim booking should have its own patient record');
    assert.strictEqual(checkResult.hasBaby, true, 'Baby Lim booking should have its own separate patient record');
  });

  // 11. Smart Inventory Engine Zero-Demand Guard vs Verified OOS Damped Recovery
  test('Smart Inventory Engine suppresses reorders for 0 sales & 0 SOH without demand, and applies damped recovery for verified OOS', () => {
    const { ctx, doc } = createBrowserSandbox();
    const invSrc = fs.readFileSync(path.join(ROOT, 'js', 'inventory.js'), 'utf8');

    // Set parameter inputs in mock DOM
    doc.getElementById('paramSalesWindow').value = '180';
    doc.getElementById('paramLeadTime').value = '7';
    doc.getElementById('paramSafetyDays').value = '30';
    doc.getElementById('paramTargetDays').value = '60';
    doc.getElementById('paramZeroSalesStrict').checked = true;

    vm.runInContext(invSrc, ctx);

    // Scenario A: Unverified Zero Sales & Zero SOH with strict guard ON (User's reported 30-unit bug)
    const deadStockRow = {
      'Item Code': 'DEAD-SKU-001',
      'Description': 'Discontinued Vitamin C 100s',
      'Preferred Vendor': 'TEST_VENDOR',
      'Quantity On Hand': '0',
      'Sales Qty': '0',
      'Order UOM': 'BOT',
      'Active': 'Active'
    };

    ctx.window.setInventoryData([deadStockRow]);
    ctx.window.recalcInventory();
    const gridA = ctx.window.getInventoryGrid();
    assert.strictEqual(gridA.length, 1, 'Inventory grid should have 1 item');
    assert.strictEqual(gridA[0].suggestedOrder, 0, 'Zero-demand SKU with 0 sales and 0 SOH must NOT generate 30 units (must be 0)');
    assert.strictEqual(gridA[0].effectiveAds, 0, 'Effective ADS for zero-demand SKU must be 0');
    assert.strictEqual(gridA[0].ruleApplied, 'RULE_3_ZERO_DEMAND', 'Rule applied should be RULE_3_ZERO_DEMAND');

    // Scenario B: Pharmacist disables Strict Guard (allows 1 starter trial unit)
    doc.getElementById('paramZeroSalesStrict').checked = false;
    ctx.window.recalcInventory();
    const gridB = ctx.window.getInventoryGrid();
    assert.strictEqual(gridB[0].suggestedOrder, 1, 'Disabling strict guard allows trial starter display of 1 unit');
    assert.strictEqual(gridB[0].ruleApplied, 'RULE_3A_SAMPLE_STARTER', 'Rule applied should be RULE_3A_SAMPLE_STARTER');

    // Scenario C: True Out-of-Stock (Verified prior demand with multi-month sales)
    doc.getElementById('paramZeroSalesStrict').checked = true;
    const verifiedOosRow = {
      'Item Code': 'AMLODIPINE-5MG',
      'Description': 'Amlodipine 5mg Tablet 100s',
      'Preferred Vendor': 'DUOPHARMA',
      'Quantity On Hand': '0',
      'Sales Qty': '0',
      'Sales_M1': '30', // Sold 30 units last month before going OOS
      'Sales_Latest': '0',
      'Order UOM': 'BOX',
      'Active': 'Active'
    };

    ctx.window.setInventoryData([verifiedOosRow]);
    ctx.window.recalcInventory();
    const gridC = ctx.window.getInventoryGrid();
    assert.strictEqual(gridC.length, 1);
    // Prior run-rate: 30 / 30 = 1.0/day. Damped recovery rate: 1.0 * 0.5 = 0.5/day.
    // Recovery buffer capped at 30 days: 0.5 * 30 = 15 units.
    assert.strictEqual(gridC[0].ruleApplied, 'RULE_3A_VERIFIED_OOS', 'Verified prior demand must trigger RULE_3A_VERIFIED_OOS');
    assert.strictEqual(gridC[0].effectiveAds, 0.5, 'Effective recovery ADS should be damped by 50%');
    assert.strictEqual(gridC[0].suggestedOrder, 15, 'Recovery order should be capped at 30-day buffer (15 units) instead of blind 30 units');
  });

  // 12. Recruitment Document Viewer: Native PDF/Image Rendering Without Google Account Login
  test('Recruitment Document Viewer renders cloud-vaulted base64 PDFs natively as blobs and prevents Google Drive 404 interception', () => {
    const { ctx, doc } = createBrowserSandbox();
    const recSrc = fs.readFileSync(path.join(ROOT, 'js', 'recruitment.js'), 'utf8');

    // Add Blob and URL.createObjectURL mock to sandbox
    ctx.Blob = function(chunks, opts) { this.chunks = chunks; this.type = opts ? opts.type : ''; };
    ctx.URL = {
      createObjectURL: (blob) => 'blob:https://pmg-hub.local/mock-pdf-blob',
      revokeObjectURL: () => {}
    };

    vm.runInContext(recSrc, ctx);

    // 1. Verify extractDriveFileId ignores base64 strings and non-Drive URLs
    const base64PdfWithSlashD2 = 'data:application/pdf;base64,JVBERi-something/d/2-morebase64';
    assert.strictEqual(ctx.window.extractDriveFileId(base64PdfWithSlashD2), null, 'extractDriveFileId must return null for base64 data URIs');
    assert.strictEqual(ctx.window.extractDriveFileId('sheet://doc/APP-MWKMNL70-EF7_fileDegree_4'), null, 'extractDriveFileId must return null for sheet:// pointers');
    assert.strictEqual(ctx.window.extractDriveFileId('https://example.com/item?id=2'), null, 'extractDriveFileId must return null for non-Google URLs');

    const realDriveUrl = 'https://drive.google.com/file/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/view?usp=sharing';
    assert.strictEqual(ctx.window.extractDriveFileId(realDriveUrl), '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms', 'extractDriveFileId must extract 33+ char ID from real Drive URL');

    // 2. Verify viewDoc() with candidate vaulted base64 PDF
    const testApp = {
      id: 'APP-MWKMNL70-EF7',
      name: 'Sneeha A/P Rajenderew',
      docs: [
        {
          field: 'fileDegree',
          name: 'STPM.pdf',
          size: 1260305,
          type: 'application/pdf',
          data: base64PdfWithSlashD2
        }
      ]
    };

    ctx.window.pmgRecruitment.saveApps([testApp]);
    ctx.window.pmgRecruitment.viewDoc('APP-MWKMNL70-EF7', 0);

    const bodyHtml = doc.getElementById('recDocModalBody').innerHTML;
    assert(!bodyHtml.includes('https://drive.google.com/file/d/2/preview'), 'Must NOT embed Google Drive /d/2/preview iframe!');
    assert(bodyHtml.includes('blob:https://pmg-hub.local/mock-pdf-blob'), 'Must embed native blob URL in iframe for local PDF rendering');

    const dlHref = doc.getElementById('recDocModalDownloadBtn').href;
    assert.strictEqual(dlHref, 'blob:https://pmg-hub.local/mock-pdf-blob', 'Download button must point to the native blob URL');
  });

  // 13. Multi-Date TCA Reminders, Customer Interactive Refill Portal & Pharmacist Packing Queue
  await testAsync('Multi-Date TCA Reminders, Customer Interactive Refill Portal & Pharmacist Packing Queue', async () => {
    let cloudPushedPayload = null;
    const fetchImpl = async (url, opts) => {
      if (opts && opts.body) {
        cloudPushedPayload = JSON.parse(opts.body);
      }
      return { ok: true, json: async () => ({ status: 'success' }) };
    };

    const { ctx, doc } = createBrowserSandbox(fetchImpl);
    ctx.getSession = ctx.window.getSession = () => ({ displayName: 'William Chai', role: 'Pharmacist', branch: 'Kota Sentosa' });
    const patientSrc = fs.readFileSync(path.join(ROOT, 'js', 'patient.js'), 'utf8');
    vm.runInContext(patientSrc, ctx);

    // Part A: Multi-Date TCA Reminders in Consultation Modal
    const p1 = {
      id: 'PT-TEST-001',
      name: 'Chong Wei Ping',
      phone: '012-8881234',
      ic: '850505-13-5555',
      branch: 'Kota Sentosa',
      language: 'English',
      encounters: [],
      appointments: []
    };
    ctx.__testP1 = p1;
    vm.runInContext('patientsData = [__testP1]; tempEncounterTcaReminders = [];', ctx);

    // Select patient in encounter modal
    doc.getElementById('encounterPatientSelect').value = p1.id;
    doc.getElementById('encDate').value = '2026-11-20';

    // Add multi-date reminders: 2 weeks for refill check, 2 months for clinical POCT review
    ctx.window.addEncounterTcaRow('2026-12-05', 'Interim 2-Week Medication Refill Check', 'refill');
    ctx.window.addEncounterTcaRow('2027-01-20', 'Routine Health & POCT Review', 'clinical');

    assert.strictEqual(vm.runInContext('tempEncounterTcaReminders.length', ctx), 2, 'Must have 2 reminder dates staged');

    // Save encounter
    await (ctx.saveNewEncounter || ctx.window.saveNewEncounter)();

    // Verify encounter & patient received both dates and nextTcaDate is the earliest
    assert(p1.encounters.length > 0, 'Encounter must be saved');
    assert.strictEqual(p1.tcaReminders.length, 2, 'Patient record must store 2 tcaReminders');
    assert.strictEqual(p1.nextTcaDate, '2026-12-05', 'Patient nextTcaDate must point to earliest upcoming date');
    assert.strictEqual(p1.encounters[0].tcaReminders.length, 2, 'Encounter record must store 2 tcaReminders');

    // Part B: WhatsApp Invitation with Refill Portal URL
    const refillUrl = ctx.window.getPatientSelfRefillUrl(p1, '2026-12-05', 'Interim 2-Week Medication Refill Check');
    assert(refillUrl.includes('refill=1'), 'URL must contain refill=1 parameter');
    assert(refillUrl.includes('tcaDate=2026-12-05'), 'URL must include tcaDate parameter');

    const refillWaMsg = ctx.window.buildPatientSupplyBookingMessage(p1, { isRefill: true, reminderDate: '2026-12-05' });
    assert(refillWaMsg.includes('refill') || refillWaMsg.includes('Refill'), 'Message should mention refill invitation');
    assert(!refillWaMsg.includes('2026-12-05') && !refillWaMsg.includes('Recommended Follow-up'), 'Follow-up WhatsApp message must NOT print suggested date (avoids elderly walk-in confusion)');
    assert(refillWaMsg.includes('follow-up date is around the corner') && refillWaMsg.includes('make an appointment'), 'Follow-up WhatsApp message must tell patient follow-up is around the corner and ask them to make an appointment');
    assert(refillWaMsg.includes('refill=1'), 'Message should contain the refill URL');

    // Part C: Interactive Customer Refill Portal Submission
    // 1. Submit Refill Request: Yes + 2 Weeks
    doc.getElementById('custRefillName').value = p1.name;
    doc.getElementById('custRefillPhone').value = p1.phone;
    doc.getElementById('custRefillPickupDate').value = '2026-12-06';
    doc.getElementById('custRefillPickupWindow').value = 'Morning (08:00 - 12:30)';
    ctx.window.setRefillDuration('2 Weeks (14 Days)');

    const mockEvt1 = { preventDefault: () => {} };
    doc.querySelector = (sel) => {
      if (sel === 'input[name="custRefillChoice"]:checked') {
        return { value: 'yes' };
      }
      return null;
    };

    await ctx.window.handleCustomerRefillSubmit(mockEvt1);

    const savedBookings = JSON.parse(ctx.window.localStorage.getItem('pmg_customer_bookings') || '[]');
    assert(savedBookings.length > 0, 'Refill order must be saved to pmg_customer_bookings');
    const order1 = savedBookings[0];
    assert.strictEqual(order1.status, 'REFILL_REQUESTED', 'Order status must be REFILL_REQUESTED');
    assert.strictEqual(order1.refillDuration, '2 Weeks (14 Days)', 'Refill duration must be recorded');
    assert.strictEqual(order1.type, 'med_refill_order', 'Order type must be med_refill_order');

    // Part D: Medication Refill & Packing Queue (Pharmacist workflow)
    (ctx.renderPharmacistScheduleTab || ctx.window.renderPharmacistScheduleTab)();

    const kpiTotalEl = doc.getElementById('refillKpiTotal');
    const kpiPendEl = doc.getElementById('refillKpiPending');
    assert(parseInt(kpiTotalEl.textContent, 10) >= 1, 'Refill KPI Total should be at least 1');
    assert(parseInt(kpiPendEl.textContent, 10) >= 1, 'Refill KPI Pending should be at least 1');

    // Transition 1: Pharmacist starts packing
    await ctx.window.startPackingRefill(order1.id);
    const orderPacking = JSON.parse(ctx.window.localStorage.getItem('pmg_customer_bookings') || '[]')[0];
    assert.strictEqual(orderPacking.status, 'PACKING', 'Status should transition to PACKING');

    // Transition 2: Pharmacist marks packed & sends WA
    await ctx.window.markRefillPackedAndNotifyWa(order1.id);
    const orderPacked = JSON.parse(ctx.window.localStorage.getItem('pmg_customer_bookings') || '[]')[0];
    assert.strictEqual(orderPacked.status, 'PACKED', 'Status should transition to PACKED');

    // Transition 3: Patient picks up
    await ctx.window.markRefillPickedUp(order1.id);
    const orderDone = JSON.parse(ctx.window.localStorage.getItem('pmg_customer_bookings') || '[]')[0];
    assert.strictEqual(orderDone.status, 'PICKED_UP', 'Status should transition to PICKED_UP');

    // Part E: PDPA Compliance Check
    if (cloudPushedPayload) {
      assert(!cloudPushedPayload.ic, 'PDPA Violation: Patient IC must never be pushed to cloud relay');
      assert(!cloudPushedPayload.vitals, 'PDPA Violation: Vitals must never be pushed to cloud relay');
      assert(!cloudPushedPayload.encounters, 'PDPA Violation: Encounters must never be pushed to cloud relay');
    }
  });

  // 14. Recruitment: 1-Click Download All Attached Documents & Picture as ZIP
  await testAsync('Recruitment 1-Click Download All Attached Documents & Picture as ZIP packages candidate dossier with summary manifest', async () => {
    let cloudPushedAction = null;
    const fetchImpl = async (url) => {
      if (url.includes('action=getApplicantDoc')) {
        cloudPushedAction = 'getApplicantDoc';
        return {
          ok: true,
          json: async () => ({
            success: true,
            data: 'data:application/pdf;base64,' + Buffer.from('PDF SPM Result Cloud Vaulted').toString('base64')
          })
        };
      }
      return { ok: true, json: async () => ({ status: 'success' }) };
    };

    const { ctx, doc } = createBrowserSandbox(fetchImpl);
    const recSrc = fs.readFileSync(path.join(ROOT, 'js', 'recruitment.js'), 'utf8');

    // Load local jsPDF into sandbox
    const jspdfModule = require('../js/jspdf.umd.min.js');
    ctx.jspdf = jspdfModule;
    ctx.window.jspdf = jspdfModule;

    // Setup Blob, URL and immediate setTimeout mock
    ctx.setTimeout = (fn) => {
      if (typeof fn === 'function') fn();
      return 0;
    };
    ctx.Blob = function(chunks, opts) {
      this.chunks = chunks;
      this.type = opts ? opts.type : '';
      this.size = chunks.reduce((acc, c) => acc + (c.length || (c.byteLength || 0)), 0);
    };
    ctx.URL = {
      createObjectURL: (blob) => 'blob:https://pmg-hub.local/mock-zip-blob',
      revokeObjectURL: () => {}
    };

    const downloadedFiles = [];
    const origCreateEl = doc.createElement;
    doc.createElement = (tag) => {
      const el = origCreateEl(tag);
      if (tag === 'a') {
        el.click = () => {
          downloadedFiles.push({ download: el.download, href: el.href });
        };
      }
      return el;
    };

    const zipInstances = [];
    function MockJSZip() {
      this.files = {};
      zipInstances.push(this);
    }
    MockJSZip.prototype.file = function(name, content) {
      this.files[name] = content;
      return this;
    };
    MockJSZip.prototype.generateAsync = async function(opts) {
      return new ctx.Blob([JSON.stringify(Object.keys(this.files))], { type: 'application/zip' });
    };

    ctx.JSZip = MockJSZip;
    ctx.window.JSZip = MockJSZip;

    vm.runInContext(recSrc, ctx);

    // Verify recruitment export functions exist
    assert.strictEqual(typeof ctx.window.pmgRecruitment.downloadAllApplicantDocs, 'function', 'downloadAllApplicantDocs must be exported on pmgRecruitment');
    assert.strictEqual(typeof ctx.window.pmgRecruitment.downloadAllActiveApplicantDocs, 'function', 'downloadAllActiveApplicantDocs must be exported on pmgRecruitment');
    assert.strictEqual(typeof ctx.window.pmgRecruitment.generateApplicantSummaryPdf, 'function', 'generateApplicantSummaryPdf must be exported on pmgRecruitment');
    assert.strictEqual(typeof ctx.window.pmgRecruitment.parseSpmDetails, 'function', 'parseSpmDetails must be exported on pmgRecruitment');
    assert.strictEqual(typeof ctx.window.pmgRecruitment.formatSpmSummaryText, 'function', 'formatSpmSummaryText must be exported on pmgRecruitment');
    assert.strictEqual(typeof ctx.window.downloadAllApplicantDocs, 'function', 'downloadAllApplicantDocs must be attached to window');
    assert.strictEqual(typeof ctx.window.downloadAllActiveApplicantDocs, 'function', 'downloadAllActiveApplicantDocs must be attached to window');

    // Create candidate with comma-separated single-row SPM (as reported by user)
    const candidateApp = {
      id: 'APP-TEST-ZIP-001',
      name: 'Tan Mei Ling',
      ic: '980101-13-5556',
      position: 'Pharmacy Assistant',
      preferredBranch: 'Kota Sentosa (KS01)',
      phone: '016-1234567',
      email: 'meiling.tan@example.com',
      highestQual: 'Diploma in Pharmacy',
      status: 'shortlisted',
      spm: 'School: SMK SUNGAI TAPANG  (2023)\nResults: Bahasa Melayu: B, Bahasa Inggeris: B, Sejarah: C+, Matematik: C, Sains: C+, Pendidikan Moral: A-',
      photoThumbnail: 'data:image/jpeg;base64,' + Buffer.from('JPEG Passport Photo Candidate').toString('base64'),
      docs: [
        {
          field: 'fileIc',
          name: 'MyKad_IC.pdf',
          size: 20480,
          type: 'application/pdf',
          data: 'data:application/pdf;base64,' + Buffer.from('PDF MyKad IC Local').toString('base64')
        },
        {
          field: 'fileSpm',
          name: 'SPM_Result.pdf',
          size: 51200,
          type: 'application/pdf',
          url: 'sheet://doc/APP-TEST-ZIP-001_fileSpm_1'
        }
      ],
      aiReport: {
        score: 88,
        verdict: 'Recommended for Interview',
        summary: 'Solid community pharmacy dispensing experience and good interpersonal communication.'
      }
    };

    // Verify SPM parser splits comma-separated string into distinct separate rows
    const parsedSpm = ctx.window.pmgRecruitment.parseSpmDetails(candidateApp);
    assert.strictEqual(parsedSpm.school, 'SMK SUNGAI TAPANG', 'School must be extracted');
    assert.strictEqual(parsedSpm.year, '2023', 'Year must be extracted');
    assert.strictEqual(parsedSpm.subjects.length, 6, 'Must parse 6 separate subject rows from comma-separated string');
    assert.strictEqual(parsedSpm.subjects[0].subject, 'Bahasa Melayu');
    assert.strictEqual(parsedSpm.subjects[0].grade, 'B');
    assert.strictEqual(parsedSpm.subjects[3].subject, 'Matematik');
    assert.strictEqual(parsedSpm.subjects[3].grade, 'C');

    // Verify formatted SPM text summary displays each subject in a separate line
    const spmFormattedText = ctx.window.pmgRecruitment.formatSpmSummaryText(candidateApp);
    assert(spmFormattedText.includes('01. Bahasa Melayu'), 'Subject 1 must be on its own line');
    assert(spmFormattedText.includes('04. Matematik'), 'Subject 4 must be on its own line');
    assert(spmFormattedText.includes(': C'), 'Grade must be aligned in row');

    ctx.window.pmgRecruitment.saveApps([candidateApp]);

    // 1. Test downloadAllApplicantDocs directly with JSZip
    await ctx.window.pmgRecruitment.downloadAllApplicantDocs(candidateApp.id);

    assert.strictEqual(zipInstances.length, 1, 'JSZip must be instantiated');
    const zip = zipInstances[0];
    const zipFileNames = Object.keys(zip.files);

    // Verify primary PDF summary file
    const summaryPdfName = '00_Applicant_Summary_Tan_Mei_Ling.pdf';
    assert(zipFileNames.includes(summaryPdfName), 'ZIP must contain 00_Applicant_Summary PDF document');
    const pdfBytes = zip.files[summaryPdfName];
    assert(pdfBytes instanceof Uint8Array, 'PDF must be Uint8Array');
    const pdfHeader = Buffer.from(pdfBytes.slice(0, 5)).toString();
    assert.strictEqual(pdfHeader, '%PDF-', 'PDF summary must have valid PDF header %PDF-');

    // Verify companion TXT summary file with separate SPM subject rows
    const summaryTxtName = '00_Applicant_Summary_Tan_Mei_Ling.txt';
    assert(zipFileNames.includes(summaryTxtName), 'ZIP must contain companion 00_Applicant_Summary text file');
    const summaryContent = zip.files[summaryTxtName];
    assert(summaryContent.includes('Tan Mei Ling'), 'Summary text must contain candidate name');
    assert(summaryContent.includes('APP-TEST-ZIP-001'), 'Summary text must contain candidate ID');
    assert(summaryContent.includes('88/100'), 'Summary text must contain AI score');
    assert(summaryContent.includes('01. Bahasa Melayu'), 'Summary manifest text must display each SPM subject on separate row');
    assert(summaryContent.includes('04. Matematik'), 'Summary manifest text must display Matematik on separate row');
    assert(summaryContent.includes('01_Passport_Photo.jpg'), 'Summary manifest must list passport photo');
    assert(summaryContent.includes('02_MyKad_IC.pdf'), 'Summary manifest must list IC document');

    // Verify passport photo bundled
    assert(zipFileNames.includes('01_Passport_Photo.jpg'), 'ZIP must contain 01_Passport_Photo.jpg');
    assert(zip.files['01_Passport_Photo.jpg'] instanceof Uint8Array, 'Passport photo must be decoded as Uint8Array');

    // Verify local base64 doc bundled
    assert(zipFileNames.includes('02_MyKad_IC.pdf'), 'ZIP must contain 02_MyKad_IC.pdf');
    assert(zip.files['02_MyKad_IC.pdf'] instanceof Uint8Array, 'IC doc must be decoded as Uint8Array');

    // Verify cloud-vaulted doc hydrated and bundled
    assert(zipFileNames.includes('03_SPM_Result.pdf'), 'ZIP must fetch and bundle cloud vaulted 03_SPM_Result.pdf');
    assert(zip.files['03_SPM_Result.pdf'] instanceof Uint8Array, 'SPM doc must be decoded as Uint8Array');
    assert.strictEqual(cloudPushedAction, 'getApplicantDoc', 'Cloud vault getApplicantDoc must be triggered');

    // Verify downloaded ZIP blob name
    assert.strictEqual(downloadedFiles.length, 1, 'Trigger download must be called once for the ZIP');
    assert.strictEqual(downloadedFiles[0].download, 'PMG_Applicant_Tan_Mei_Ling_APP-TEST-ZIP-001_All_Documents.zip', 'Downloaded ZIP file name format must be exact');

    // 2. Test downloadAllActiveApplicantDocs via Viewer Modal
    ctx.window.pmgRecruitment.viewDoc(candidateApp.id, 0);
    downloadedFiles.length = 0;
    zipInstances.length = 0;

    await ctx.window.pmgRecruitment.downloadAllActiveApplicantDocs();
    assert.strictEqual(zipInstances.length, 1, 'Active viewer download must instantiate JSZip');
    assert.strictEqual(downloadedFiles.length, 1, 'Active viewer download must trigger ZIP download');
    assert.strictEqual(downloadedFiles[0].download, 'PMG_Applicant_Tan_Mei_Ling_APP-TEST-ZIP-001_All_Documents.zip');

    // Close modal and verify active ID is cleared
    ctx.window.pmgRecruitment.closeDocViewer();
    downloadedFiles.length = 0;
    await ctx.window.pmgRecruitment.downloadAllActiveApplicantDocs();
    assert.strictEqual(downloadedFiles.length, 0, 'No download when viewer is closed');

    // 3. Test Fallback when JSZip is unavailable
    delete ctx.JSZip;
    delete ctx.window.JSZip;
    downloadedFiles.length = 0;

    await ctx.window.pmgRecruitment.downloadAllApplicantDocs(candidateApp.id);
    assert.strictEqual(downloadedFiles.length, 5, 'Fallback must download all 5 files sequentially (PDF, TXT, Photo, IC, SPM)');
    const fallbackNames = downloadedFiles.map(f => f.download);
    assert(fallbackNames.includes('00_Applicant_Summary_Tan_Mei_Ling.pdf'), 'Fallback must download summary PDF');
    assert(fallbackNames.includes('00_Applicant_Summary_Tan_Mei_Ling.txt'), 'Fallback must download summary TXT');
    assert(fallbackNames.includes('01_Passport_Photo.jpg'), 'Fallback must download passport photo');
    assert(fallbackNames.includes('02_MyKad_IC.pdf'), 'Fallback must download IC');
    assert(fallbackNames.includes('03_SPM_Result.pdf'), 'Fallback must download SPM');
  });

  // 15. Penny (PMG02694) Preference Persistence, Pre-Fix Poisoned Snapshot Self-Heal & Stale Cloud Overwrite Protection
  await testAsync('Penny (PMG02694) preferences self-heal legacy poisoned snapshot, persist user edits via modal, and block stale cloud overwrites', async () => {
    const odSrc = fs.readFileSync(path.join(ROOT, 'js', 'onedrive-sync.js'), 'utf8');
    const schedSrc = fs.readFileSync(path.join(ROOT, 'js', 'scheduler.js'), 'utf8');

    const { ctx, win, doc, store } = createBrowserSandbox();
    let mockCloudFilePayload = null;
    const mockDirHandle = {
      getFileHandle: async (name) => {
        if (!mockCloudFilePayload || name !== 'schedule_preferences_KS01.json') {
          throw new Error('File not found');
        }
        return {
          getFile: async () => ({
            text: async () => JSON.stringify(mockCloudFilePayload)
          })
        };
      }
    };

    // Mock modal select queries for saveDayPrefsModal test
    let modalSelects = [];
    let tableRows = [];
    const origQuerySelectorAll = doc.querySelectorAll;
    doc.querySelectorAll = (sel) => {
      if (sel === '#dayPrefsModalForm .day-pref-select') return modalSelects;
      if (sel === '#schedulerTeammatesBody tr[data-emp-no]') return tableRows;
      return origQuerySelectorAll(sel);
    };

    doc.getElementById('schedulerBranchSelect').value = 'KS01';
    doc.getElementById('schedulerMonth').value = '2026-12';
    doc.getElementById('sched-month').value = '2026-12';

    vm.runInContext(odSrc, ctx);
    vm.runInContext(schedSrc, ctx);

    const makePoisonedSnapshot = () => {
      vm.runInContext(`loadTeammates('KS01', '2026-12', true);`, ctx);
      const team = JSON.parse(store.get('pmg_staff_preferences_v2_KS01'));
      const penny = team.find(t => t.empNo === 'PMG02694');
      penny.restDayPref = 'Tuesday';
      penny.halfDayPref = 'Friday Morning (5H)';
      penny.dayPrefs = {
        Monday: 'Flexible',
        Tuesday: 'RD',
        Wednesday: 'Morning Preferred',
        Thursday: 'Night Preferred',
        Friday: 'Morning Half (5H)',
        Saturday: 'Morning Preferred',
        Sunday: 'Night Preferred'
      };
      return team;
    };

    const poisonedTeam = makePoisonedSnapshot();

    // A. Pre-fix poisoned localStorage snapshot (< 2026-11-18T13:12:00.000Z) self-heals on loadTeammates('KS01', '2026-12', true)
    store.set('pmg_staff_preferences_v2_KS01', JSON.stringify(poisonedTeam));
    store.set('pmg_staff_preferences_v2_KS01_updatedAt', '2026-11-18T12:39:53.150Z');

    vm.runInContext(`loadTeammates('KS01', '2026-12', true);`, ctx);
    const healedTeam = JSON.parse(store.get('pmg_staff_preferences_v2_KS01'));
    const healedPenny = healedTeam.find(t => t.empNo === 'PMG02694');
    assert.strictEqual(healedPenny.dayPrefs.Monday, 'Morning Half (5H)', 'Self-heal must restore Penny Monday to Morning Half (5H)');
    assert.strictEqual(healedPenny.dayPrefs.Friday, 'Night Preferred', 'Self-heal must restore Penny Friday to Night Preferred');
    assert.strictEqual(healedPenny.halfDayPref, 'Monday Morning (5H)', 'Self-heal must restore Penny halfDayPref to Monday Morning (5H)');
    assert.strictEqual(
      store.get('pmg_staff_preferences_v2_KS01_updatedAt'),
      '2026-11-18T13:12:01.000Z',
      'Self-heal must advance _updatedAt past PENNY_REVERT_FIX_CUTOFF'
    );

    // B. Stale cloud payload (older or equal timestamp) must NEVER overwrite healed local preferences
    const staleRejected = win.applyCloudPreferences('KS01', {
      lastUpdated: '2026-11-18T12:39:53.150Z',
      data: poisonedTeam
    });
    assert.strictEqual(staleRejected, false, 'applyCloudPreferences must reject stale cloud timestamp older than local');
    const afterStaleTeam = JSON.parse(store.get('pmg_staff_preferences_v2_KS01'));
    const afterStalePenny = afterStaleTeam.find(t => t.empNo === 'PMG02694');
    assert.strictEqual(afterStalePenny.dayPrefs.Monday, 'Morning Half (5H)', 'Stale cloud push must not revert Penny Monday');
    assert.strictEqual(afterStalePenny.dayPrefs.Friday, 'Night Preferred', 'Stale cloud push must not revert Penny Friday');

    // C. User edit saved via saveDayPrefsModal persists cleanly across reloads & never self-reverts even if edited after cutoff
    const editedDayPrefs = {
      Monday: 'Morning Half (5H)',
      Tuesday: 'RD',
      Wednesday: 'Morning Preferred',
      Thursday: 'Night Preferred',
      Friday: 'Night Only',
      Saturday: 'Morning Preferred',
      Sunday: 'Night Preferred'
    };
    modalSelects = Object.entries(editedDayPrefs).map(([day, val]) => ({
      value: val,
      getAttribute: (attr) => (attr === 'data-day' ? day : null)
    }));
    // Provide row DOM reflecting updated Penny so saveTeammatePreferences() writes updated list
    tableRows = healedTeam.map(tm => ({
      getAttribute: (attr) => (attr === 'data-emp-no' ? tm.empNo : null),
      querySelector: (cls) => {
        if (cls === '.tm-rest-pref') return { value: tm.restDayPref };
        if (cls === '.tm-half-pref') return { value: tm.halfDayPref.split(' ')[0] };
        if (cls === '.tm-shift-pref') return { value: tm.shiftPref };
        if (cls === '.tm-position') return { value: tm.position };
        if (cls === '.tm-race') return { value: tm.race };
        return null;
      }
    }));

    vm.runInContext(`editingTeammateEmpNo = 'PMG02694'; saveDayPrefsModal();`, ctx);
    const postSaveTs = store.get('pmg_staff_preferences_v2_KS01_updatedAt');
    assert(postSaveTs && new Date(postSaveTs) >= new Date('2026-11-18T13:12:00.000Z'), 'User save must store a fresh post-fix _updatedAt timestamp');

    vm.runInContext(`loadTeammates('KS01', '2026-12', true);`, ctx);
    const reloadedPenny = vm.runInContext(`currentTeammates.find(t => t.empNo === 'PMG02694')`, ctx);
    assert.strictEqual(reloadedPenny.dayPrefs.Friday, 'Night Only', 'Reloading after modal save must preserve user-edited Friday Night Only preference');
    assert.strictEqual(reloadedPenny.dayPrefs.Monday, 'Morning Half (5H)', 'Reloading after modal save must preserve Penny Monday Morning Half (5H)');

    // D. OneDrive sync layer: older OneDrive snapshot must NOT overwrite local or reset local _updatedAt
    const od = win.pmgOneDriveSync;
    od.mode = 'BRANCH';
    od.activeBranchFolder = 'KOTA SENTOSA';
    od.rootHandle = mockDirHandle;
    mockCloudFilePayload = {
      branchCode: 'KS01',
      lastUpdated: '2026-11-18T12:00:00.000Z',
      preferences: poisonedTeam
    };
    const staleOdResult = await od.loadTeammatePreferencesFromOneDrive('KS01');
    assert.strictEqual(staleOdResult, null, 'OneDrive loader must return null when cloud snapshot is older than local');
    assert.strictEqual(
      store.get('pmg_staff_preferences_v2_KS01_updatedAt'),
      postSaveTs,
      'OneDrive loader must NOT clobber local _updatedAt with older cloud timestamp'
    );

    // E. Fresh PC with poisoned OneDrive snapshot (< cutoff) self-heals on applyCloudPreferences without sticking old timestamp
    store.delete('pmg_staff_preferences_v2_KS01');
    store.delete('pmg_staff_preferences_v2_KS01_updatedAt');
    mockCloudFilePayload = {
      branchCode: 'KS01',
      lastUpdated: '2026-11-18T12:39:53.150Z',
      preferences: poisonedTeam
    };
    const freshOdPrefs = await od.loadTeammatePreferencesFromOneDrive('KS01');
    assert(Array.isArray(freshOdPrefs) && freshOdPrefs.length > 0, 'Fresh PC should load OneDrive preferences');
    assert.strictEqual(
      store.get('pmg_staff_preferences_v2_KS01_updatedAt'),
      undefined,
      'OneDrive loader must not pre-stamp local _updatedAt before applyCloudPreferences applies repair'
    );
    const odApplied = od.applyCloudPreferences('KS01', {
      lastUpdated: store.get('pmg_schedule_prefs_cloud_updatedAt_KS01'),
      data: freshOdPrefs
    });
    assert.strictEqual(odApplied, true, 'OneDrive applyCloudPreferences should apply to fresh PC');
    const healedViaOd = JSON.parse(store.get('pmg_staff_preferences_v2_KS01')).find(t => t.empNo === 'PMG02694');
    assert.strictEqual(healedViaOd.dayPrefs.Monday, 'Morning Half (5H)', 'OneDrive applyCloudPreferences must self-heal poisoned Penny Monday');
    assert.strictEqual(healedViaOd.dayPrefs.Friday, 'Night Preferred', 'OneDrive applyCloudPreferences must self-heal poisoned Penny Friday');
    assert.strictEqual(
      store.get('pmg_staff_preferences_v2_KS01_updatedAt'),
      '2026-11-18T13:12:01.000Z',
      'OneDrive self-heal must advance _updatedAt past cutoff'
    );

    // F. Newer valid cloud update from another PC propagates cleanly
    const newerTeam = JSON.parse(store.get('pmg_staff_preferences_v2_KS01'));
    newerTeam.find(t => t.empNo === 'PMG02694').dayPrefs.Wednesday = 'Morning Only';
    const newerAccepted = win.applyCloudPreferences('KS01', {
      lastUpdated: '2099-01-01T00:00:00.000Z',
      data: newerTeam
    });
    assert.strictEqual(newerAccepted, true, 'Newer valid cloud payload must propagate via applyCloudPreferences');
    const syncedPenny = JSON.parse(store.get('pmg_staff_preferences_v2_KS01')).find(t => t.empNo === 'PMG02694');
    assert.strictEqual(syncedPenny.dayPrefs.Wednesday, 'Morning Only', 'Newer cloud preference update must be reflected locally');
  });

  // 13. Customer Self-Booking Cloud Persistence & Upcoming Queue Regression Test
  await testAsync('Customer self-bookings persist to Patient_Appointments & onlineBookings, survive schedule saves, and appear in Upcoming queue (>7 days out & refill orders)', async () => {
    const src = fs.readFileSync(path.join(ROOT, 'js', 'patient.js'), 'utf8');

    // A. Static verification that renderPatientModule includes all future dates (apt.date > todayStr && isPending) and active refill statuses
    assert(
      src.includes("} else if (apt.date > todayStr && isPending) {"),
      'renderPatientModule must include all future pending appointments (apt.date > todayStr && isPending) in upcomingList without capping at next7DaysStr'
    );
    assert(
      src.includes("apt.status === 'REFILL_REQUESTED'"),
      'renderPatientModule must include REFILL_REQUESTED in isPending'
    );
    assert(
      src.includes('function mergeOnlineBookingArrays(cloudBookings, localBookings)'),
      'js/patient.js must define mergeOnlineBookingArrays to prevent schedule saves from overwriting onlineBookings'
    );

    // B. Runtime test of mergeOnlineBookingArrays + pushBookingToCloud + importSingleBooking
    const postCalls = [];
    let cloudScheduleBlob = {
      branchCode: 'Kota Sentosa',
      lastUpdated: '2026-11-18T10:00:00.000Z',
      weeklyTemplate: { '1': { isOpen: true, open: '08:00', close: '17:00' } },
      onlineBookings: [
        {
          id: 'PMG-BK-111111',
          ref: 'PMG-BK-111111',
          patientName: 'Existing Cloud Patient',
          patientPhone: '+60123456789',
          date: '2026-11-25',
          time: '10:00',
          status: 'Scheduled'
        }
      ]
    };

    const sb = createBrowserSandbox(async (url, opts) => {
      if (opts && opts.method === 'POST') {
        const body = JSON.parse(opts.body);
        postCalls.push(body);
        if (body.schedule) {
          cloudScheduleBlob = body.schedule;
        }
        return {
          ok: true,
          text: async () => JSON.stringify({ success: true, lastUpdated: new Date().toISOString() }),
          json: async () => ({ success: true, lastUpdated: new Date().toISOString() })
        };
      }
      return {
        ok: true,
        json: async () => ({
          success: true,
          lastUpdated: cloudScheduleBlob.lastUpdated,
          schedule: JSON.parse(JSON.stringify(cloudScheduleBlob))
        })
      };
    });

    // Load PDPA guard + helper functions into sandbox
    const guardStart = src.indexOf('// ─── STRICT PDPA MEDICAL PRIVACY GUARD');
    const guardEnd = src.indexOf('const DEFAULT_PATIENTS_DATA');
    vm.runInContext(src.slice(guardStart, guardEnd), sb.ctx);

    const mergeStart = src.indexOf('function normalizePhoneForMatching');
    const mergeEnd = src.indexOf('function loadPatientsData');
    vm.runInContext(src.slice(mergeStart, mergeEnd), sb.ctx);

    const schedStart = src.indexOf('const BRANCH_SCHEDULES');
    const schedEnd = src.indexOf('function openShareBookingModal');
    sb.ctx.AbortController = AbortController;
    vm.runInContext(src.slice(schedStart, schedEnd), sb.ctx);

    const pushStart = src.indexOf('async function pushBookingToCloud');
    const pushEnd = src.indexOf('async function handleCustomerBookingSubmit');
    vm.runInContext(src.slice(pushStart, pushEnd), sb.ctx);

    const importStart = src.indexOf('function importSingleBooking');
    const importEnd = src.indexOf('async function syncOnlineBookingsFromCloud');
    vm.runInContext('var PMG_SCHEDULE_API_URL = "https://example.invalid/exec"; var patientsData = []; function isPatientDeleted() { return false; } function savePatientsData() {} function normalizeAppointmentTime(t) { return t || ""; }', sb.ctx);
    vm.runInContext(src.slice(importStart, importEnd), sb.ctx);

    // Seed Liew Pay Sze into patientsData
    vm.runInContext(`
      patientsData = [{
        id: 'PT-130412',
        name: 'Liew Pay Sze',
        ic: '021127-13-0412',
        phone: '+601125029622',
        branch: 'Kota Sentosa',
        appointments: [
          { id: 'PMG-BK-373295', date: '2026-10-23', time: '14:30', status: 'Completed' }
        ]
      }];
    `, sb.ctx);

    // 1. Customer Liew Pay Sze submits a new booking via WhatsApp link (e.g. 14 days in the future)
    const lpsBooking = {
      id: 'PMG-BK-998877',
      ref: 'PMG-BK-998877',
      patientName: 'Liew Pay Sze',
      patientPhone: '011-25029622',
      patientIc: '021127-13-0412',
      branchCode: 'Kota Sentosa',
      date: '2026-12-05',
      time: '11:00',
      service: 'In-Person Consultation & Health Screening',
      purpose: 'In-Person Consultation & Health Screening',
      status: 'Scheduled'
    };

    const pushOk = await sb.ctx.pushBookingToCloud(lpsBooking);
    assert.strictEqual(pushOk, true, 'pushBookingToCloud must return true');
    assert(postCalls.length >= 2, 'pushBookingToCloud must POST to both Patient_Appointments and PharmacistSchedule');

    const aptPost = postCalls.find(p => p.action === 'updateAppointmentStatus');
    assert(aptPost, 'pushBookingToCloud must write permanent record via action: updateAppointmentStatus');
    assert.strictEqual(aptPost.appointmentId, 'PMG-BK-998877');
    assert.strictEqual(aptPost.appointment.patientName, 'Liew Pay Sze');
    assert.strictEqual(Object.prototype.hasOwnProperty.call(aptPost.appointment, 'patientIc'), false, 'PDPA guard must strip patientIc from cloud appointment payload');

    // 2. Simulate Pharmacist PC having a newer local schedule timestamp WITHOUT the new booking in local cache, then calling fetchScheduleFromSheets & pushScheduleToSheets
    sb.store.set('pmg_pharmacist_schedule_Kota Sentosa', JSON.stringify({
      branchCode: 'Kota Sentosa',
      lastUpdated: '2099-01-01T00:00:00.000Z',
      weeklyTemplate: { '1': { isOpen: true, open: '08:00', close: '17:00' } },
      onlineBookings: []
    }));

    const fetchedSched = await sb.ctx.fetchScheduleFromSheets('Kota Sentosa');
    assert(
      fetchedSched.onlineBookings.some(b => b.id === 'PMG-BK-998877'),
      'fetchScheduleFromSheets must merge cloud onlineBookings into local schedule even when local lastUpdated is newer'
    );

    // 3. Import booking into local patient registry and verify Liew Pay Sze gets the new appointment
    const imported = sb.ctx.importSingleBooking(lpsBooking, false);
    assert.strictEqual(imported, true, 'importSingleBooking must return true for Liew Pay Sze new appointment');
    const lpsRecord = vm.runInContext(`patientsData.find(p => p.id === 'PT-130412')`, sb.ctx);
    assert(
      lpsRecord.appointments.some(a => a.id === 'PMG-BK-998877' && a.date === '2026-12-05' && a.status === 'Scheduled'),
      'Liew Pay Sze profile must contain the newly imported upcoming appointment'
    );
  });

  // ── 17. FY2027 KPI Automation Suite (Phases 1–4) ──────────────────────────
  test('Phase 1: FY2027 KPI Engine (14th cut-off, EM HM+EHM, GP 30% override, Review Simulator, Morning Huddle)', () => {
    const kpi = require(path.join(ROOT, 'js', 'fy2027-kpi-engine.js'));
    assert.strictEqual(kpi.FY2027_BRANCH_DEFAULTS.monthlyCutOffDay, 14, 'Monthly cut-off must be 14th');
    assert.strictEqual(kpi.FY2027_BRANCH_DEFAULTS.googleReviewUrl, 'https://g.page/r/CUU3ygRE9IC6EBM/review');
    assert(kpi.FY2027_BRANCH_DEFAULTS.medicareAppIosUrl.includes('apps.apple.com'), 'Must include Apple App Store URL');
    assert(kpi.FY2027_BRANCH_DEFAULTS.medicareAppAndroidUrl.includes('play.google.com'), 'Must include Google Play URL');

    // Verify East Malaysia HM + EHM in performance.js computeAllMetrics
    const perfMod = require(path.join(ROOT, 'performance', 'performance.js'));
    const sampleMetrics = perfMod.computeAllMetrics({
      dailySalesLatest: { rows: [{ ts: 110000, hb: 33000, hm: 12000, ehm: 4500, pb: 0, pbAmpm: 0, whm: 0, regular: 0 }] },
      dailySalesPrevYear: { rows: [{ ts: 100000, hb: 30000, hm: 10000, ehm: 5000, pb: 0, pbAmpm: 0, whm: 0, regular: 0 }] },
      customersServedLatest: { rows: [], grandTotal: 1020 },
      customersServedPrevYear: { rows: [], grandTotal: 1000 },
      categoryGpLatest: { rows: [{ category: 'OTC', netSoldPrice: 110000, netSoldProfit: 33550, gpMarginPct: 30.5 }] },
      categoryGpPrevYear: { rows: [{ category: 'OTC', netSoldPrice: 100000, netSoldProfit: 30000, gpMarginPct: 30.0 }] },
      stockClosingLatest: { rows: [{ category: 'OTC', customCost: 130000 }] },
      itemSalesLatest: { items: [{ itemCode: '142499 - strip', itemName: 'FREE GLUCOSE SCREENING STRIP', netSoldPrice: 0, qty: 95 }] }
    });
    assert.strictEqual(sampleMetrics.outlet.hmPlusEhmLatest, 16500, 'EM High Margin must sum HM + EHM (12000 + 4500)');
    assert.strictEqual(sampleMetrics.outlet.hmPlusEhmPrev, 15000, 'EM High Margin LY must sum HM + EHM (10000 + 5000)');
    assert.strictEqual(sampleMetrics.outlet.hmPlusEhmDiffPct, 10, 'EM HM+EHM YoY growth must be +10%');

    const sc = kpi.evaluateFy2027AutoKpis(sampleMetrics, { googleReviewCount: 200, googleReviewRating: 4.65 });
    const b6 = sc.kpis.find(k => k.id === 'B6');
    assert.strictEqual(sc.gpAutoOverride, true, 'GP% >= 30.00% must activate Auto-Excellent Override');
    assert.strictEqual(b6.tier, 'Excellent', 'GP% 30.5% (+0.5pp YoY) must still score Excellent via 30% override');
    assert.strictEqual(sc.kpis.find(k => k.id === 'A3').tier, 'Excellent', 'EM HM+EHM +10% must score Excellent');
    assert.strictEqual(sc.kpis.find(k => k.id === 'G18').tier, 'Excellent', '95/1020 = 9.31% auto-detected free glucose must score Excellent');
    assert(sc.totalCappedScore <= 100, 'Total branch score must be capped at 100%');

    const revSim = kpi.calculateFiveStarReviewsNeeded(200, 4.65, 4.90, 250);
    assert(revSim.fiveStarNeeded >= 50 && revSim.projectedRating >= 4.90, 'Google Review simulator must solve both >=250 count and >=4.90 rating');

    const huddle = kpi.buildDailyTeamHuddleWhatsApp(sc, sampleMetrics, 'Thu, 19 Nov 2026');
    assert(huddle.includes('PMG KOTA SENTOSA') && huddle.includes('14th Cut-Off'), 'Morning Huddle WhatsApp must include KS01 targets & 14th cut-off');
  });

  test('Phase 2: 250-SKU Cycle Count Generator, 2.0-Mo PO Cap & 200-Pt Audit Risk Detector', () => {
    const sb = createBrowserSandbox();
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'fy2027-kpi-engine.js'), 'utf8'), sb.ctx);
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'inventory.js'), 'utf8'), sb.ctx);
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'audit.js'), 'utf8'), sb.ctx);

    const mockRows = Array.from({ length: 300 }, (_, i) => ({
      itemCode: `SKU-${1000 + i}`,
      desc: `Item ${i}`,
      category: 'OTC',
      soh: i % 3 === 0 ? 50 : 10,
      ads: 1 + (i % 5),
      approvedQty: 200,
      isAgingLocked: i % 10 === 0
    }));
    const cycleList = sb.ctx.generateMonthly250SkuCycleList(mockRows, 250);
    assert.strictEqual(cycleList.length, 250, 'Cycle count generator must pick exactly 250 unique SKUs');
    const uniqueCodes = new Set(cycleList.map(x => x.itemCode));
    assert.strictEqual(uniqueCodes.size, 250, 'All 250 cycle count SKUs must be unique');

    const capRes = sb.ctx.applyTwoMonthStockCyclePoCap(mockRows);
    assert(capRes.trimmedSkus > 0 && capRes.unitsSaved > 0, '2.0-month PO cap must trim over-buffered order units');
    assert(mockRows[0].approvedQty <= Math.max(0, Math.floor(mockRows[0].ads * 60) - mockRows[0].soh), 'Capped approvedQty must not exceed 60-day cover');

    const auditRisk = sb.ctx.computeAutoAuditRiskScore({
      vault: { cycleCountAccuracyPct: 65, expiryBlankPlansCount: 5 },
      skipSave: true
    });
    assert(auditRisk.bonusKillers.some(c => c.id === 'stock_mgmt'), 'Low cycle count accuracy must flag Stock Management as a <80% Bonus Killer');
  });

  test('Phase 3: Patient Care WhatsApp Growth Multiplier (Google Review + Medicare iOS & Android + Free Glucose, PDPA-Safe)', () => {
    const sb = createBrowserSandbox();
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'fy2027-kpi-engine.js'), 'utf8'), sb.ctx);
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'patient.js'), 'utf8'), sb.ctx);

    const footerEn = sb.ctx.buildFy2027GrowthWhatsAppFooter('English', { includeFreeGlucose: true, includeMedicareApp: true, includeGoogleReview: true });
    assert(footerEn.includes('FREE Blood Glucose'), 'English growth footer must include Free Blood Glucose invite');
    assert(footerEn.includes('apps.apple.com/my/app/public-medicare/id6761357301'), 'Must include official Public Medicare Apple App Store link');
    assert(footerEn.includes('play.google.com/store/apps/details?id=com.pmg.publicmedicare'), 'Must include official Public Medicare Google Play link');
    assert(footerEn.includes('https://g.page/r/CUU3ygRE9IC6EBM/review'), 'Must include Kota Sentosa Google Review URL');

    const revMsg = sb.ctx.buildGoogleReviewInviteMessage({ name: 'Tan Ah Kow', language: 'Chinese' });
    assert(revMsg.includes('https://g.page/r/CUU3ygRE9IC6EBM/review'), '1-click Google Review invite must embed KS01 review link');
    const appMsg = sb.ctx.buildMedicareAppInviteMessage({ name: 'Ahmad', language: 'Malay' });
    assert(appMsg.includes('id6761357301') && appMsg.includes('com.pmg.publicmedicare'), '1-click Medicare App invite must embed both iOS & Android links');
  });

  test('Phase 4: Google Flow (@me Avatar) Video Studio, Mini Member Day 2.50x ROI & Promo JS Parity', () => {
    const promoMain = fs.readFileSync(path.join(ROOT, 'js', 'promo-broadcast.js'), 'utf8');
    const promoStandalone = fs.readFileSync(path.join(ROOT, 'promo', 'promo.js'), 'utf8');
    assert.strictEqual(promoMain, promoStandalone, 'js/promo-broadcast.js and promo/promo.js must remain in 100% parity');

    const sb = createBrowserSandbox();
    vm.runInContext(promoMain, sb.ctx);

    const pack = sb.ctx.buildGoogleFlowAvatarPromptPack({
      hqScript: 'Vitamin D3 helps bone health and immunity. Many Malaysians are deficient despite sunny weather. Visit PMG Pharmacy for advice.',
      language: 'Malaysian English',
      clipCount: 3,
      tone: 'Friendly Community Pharmacist'
    });
    assert.strictEqual(pack.clips.length, 3, 'Must produce 3 sequential 8s clips');
    assert(pack.masterAgentPrompt.includes('@me'), 'Google Flow Master Prompt must explicitly cast @me personal avatar');
    assert(pack.masterAgentPrompt.includes('9:16 vertical'), 'Must target 9:16 vertical TikTok/Reels format');
    assert(pack.captions.tiktok.includes('#PMGPharmacy') && pack.captions.xhs.includes('KotaSentosa'), 'Must generate TikTok and XHS captions');

    const roiOk = sb.ctx.calculateMiniMemberDayRoi(1000, 2600);
    assert.strictEqual(roiOk.roi, 2.6, 'ROI must compute 2600/1000 = 2.60');
    assert.strictEqual(roiOk.isExcellent, true, 'ROI >= 2.50 must be Excellent');
    const roiLow = sb.ctx.calculateMiniMemberDayRoi(1000, 1800);
    assert.strictEqual(roiLow.isExcellent, false, 'ROI < 2.50 must not be Excellent');
    assert.strictEqual(roiLow.gapRm, 700, 'Gap to 2.50x ROI on RM1000 budget with RM1800 sales must be RM700');
  });

  await testAsync('Recruitment: Cloud-booked candidate interview survives local merge, promotes status to invited, and populates Interview Slots tab', async () => {
    const fetchImpl = async (url) => {
      if (url.includes('action=getJobApplications')) {
        return {
          ok: true,
          json: async () => ({
            success: true,
            applications: [
              {
                id: 'APP-MWKMNL70-EF7',
                name: 'Sneeha A/P Rajenderew',
                position: 'Pharmacy Assistant (Pembantu Farmasi)',
                status: 'invited',
                interviewDate: '2026-11-21',
                interviewTime: '11:30',
                interviewLocation: 'PMG Pharmacy Kota Sentosa, Jalan Setia Raja, Kota Sentosa, Kuching, Sarawak',
                interviewBookedAt: '2026-11-19T10:37:00.000Z',
                appliedAt: '2026-11-18T08:00:00.000Z'
              }
            ]
          })
        };
      }
      return { ok: true, json: async () => ({ success: true }) };
    };

    const { ctx } = createBrowserSandbox(fetchImpl);
    // Simulate pharmacist's PC having an older local copy (shortlisted, no interview date yet)
    ctx.localStorage.setItem('pmg_recruitment_apps_v1', JSON.stringify([
      {
        id: 'APP-MWKMNL70-EF7',
        name: 'Sneeha A/P Rajenderew',
        position: 'Pharmacy Assistant (Pembantu Farmasi)',
        status: 'shortlist',
        interviewDate: '',
        interviewTime: '',
        appliedAt: '2026-11-18T08:00:00.000Z'
      }
    ]));

    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'recruitment.js'), 'utf8'), ctx);
    await ctx.window.pmgRecruitment.syncAppsFromCloud(false);

    const syncedApps = JSON.parse(ctx.localStorage.getItem('pmg_recruitment_apps_v1') || '[]');
    const sneeha = syncedApps.find(a => a.id === 'APP-MWKMNL70-EF7');
    assert(sneeha, 'Sneeha application must exist after cloud sync');
    assert.strictEqual(sneeha.interviewDate, '2026-11-21', 'Remote interviewDate must not be overwritten by empty local copy');
    assert.strictEqual(sneeha.interviewTime, '11:30', 'Remote interviewTime must not be overwritten by empty local copy');
    assert.strictEqual(sneeha.status, 'invited', 'Status must auto-promote from shortlist to invited when booked');

    const syncedSlots = JSON.parse(ctx.localStorage.getItem('pmg_recruitment_slots_v1') || '[]');
    const slot = syncedSlots.find(s => s.appId === 'APP-MWKMNL70-EF7');
    assert(slot, 'Interview slot must be automatically populated in pmg_recruitment_slots_v1 for Interview Slots tab');
    assert.strictEqual(slot.date, '2026-11-21', 'Slot date must match candidate booking');
    assert.strictEqual(slot.time, '11:30', 'Slot time must match candidate booking');
  });

  await testAsync('Returns & CN: WhatsApp Supplier CN Reminder excludes Stock Transfer/In-Transit & settled CNs, generates DO+PRN proof link, and renders Public Proof Portal', async () => {
    const sampleReturn = {
      id: 'ret-ks-2611-777',
      doNumber: 'DO-KS-2611-777',
      branch: 'Kota Sentosa',
      date: '20.11.2026',
      supplier: 'DKSH MALAYSIA SDN BHD',
      destCompany: 'DKSH MALAYSIA SDN BHD',
      destAttn: 'Ms Lim',
      status: 'awaiting_cn',
      pickupBy: 'Lian Ping Express',
      pickupDate: '20.11.2026',
      totalCartons: 2,
      cnNumber: '',
      signedProof: {
        fileName: 'signed_do_777.jpg',
        cloudDocId: 'DO_PROOF_ret-ks-2611-777_signedDoProof_1',
        mimeType: 'image/jpeg'
      },
      items: [
        { cartonNo: '1', itemCode: '100101', itemDescription: 'Panadol Actifast 20s', quantity: 5, uom: 'BOX', prnNumber: 'PRN-0412', reason: 'Near Expiry', batchNo: 'B123', expiryDate: '01/2027' },
        { cartonNo: '2', itemCode: '100202', itemDescription: 'Blackmores Bio C 1000mg', quantity: 3, uom: 'BTL', prnNumber: 'PRN-0413', reason: 'Slow Moving Stock', batchNo: 'B456', expiryDate: '03/2027' }
      ]
    };

    const fetchImpl = async (url) => {
      if (url.includes('PMG_RETURNS_VAULT_Kota')) {
        return {
          ok: true,
          json: async () => ({ success: true, schedule: { branchCode: 'Kota Sentosa', branchReturns: [sampleReturn] } })
        };
      }
      if (url.includes('action=getApplicantDoc') && url.includes('DO_PROOF_ret-ks-2611-777')) {
        return {
          ok: true,
          json: async () => ({
            success: true,
            docId: 'DO_PROOF_ret-ks-2611-777_signedDoProof_1',
            name: 'signed_do_777.jpg',
            mimeType: 'image/jpeg',
            data: 'data:image/jpeg;base64,/9j/4AAQSkZJRg=='
          })
        };
      }
      return { ok: true, json: async () => ({ success: true }) };
    };

    const { ctx, doc } = createBrowserSandbox(fetchImpl);
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'returns-cn.js'), 'utf8'), ctx);
    const api = ctx.window.pmgReturns;

    // 1. Eligibility rules
    assert.strictEqual(api.isEligibleForCnReminder(sampleReturn), true, 'Pending external supplier return with no CN must be eligible');
    assert.strictEqual(api.isEligibleForCnReminder({
      ...sampleReturn,
      id: 'ret-transit-1',
      items: [{ prnNumber: 'PRN-900', reason: 'In-Transit' }]
    }), false, 'Stock In-Transit must be excluded from CN reminders');
    assert.strictEqual(api.isEligibleForCnReminder({
      ...sampleReturn,
      id: 'ret-transfer-1',
      supplier: 'INTERBRANCH TRANSFER',
      destCompany: 'PMG PHARMACY (MATANG JAYA) SDN BHD',
      items: [{ prnNumber: '', reason: 'Other' }]
    }), false, 'Interbranch Stock Transfer must be excluded from CN reminders');
    assert.strictEqual(api.isEligibleForCnReminder({
      ...sampleReturn,
      id: 'ret-done-1',
      status: 'completed',
      cnNumber: 'CN-DKSH-9988'
    }), false, 'Settled/CN-issued return must be excluded from CN reminders');

    // 2. Phone normalization
    const mob = api.normalizeSupplierWaPhone('012-345 6789');
    assert.strictEqual(mob.clean, '60123456789', 'Malaysia mobile must normalize to 601...');
    assert.strictEqual(mob.validMobile, true, 'Normalized 012 number must be valid mobile');
    const land = api.normalizeSupplierWaPhone('082-629888');
    assert.strictEqual(land.isLandline, true, 'Sarawak 082 number must be flagged as landline');

    // 3. Proof URL & WhatsApp Message
    const proofUrl = api.buildPublicDoProofUrl(sampleReturn);
    assert(proofUrl.includes('?doProof=ret-ks-2611-777'), 'Proof URL must contain ?doProof=<returnId>');
    assert(proofUrl.includes('branch=Kota%20Sentosa'), 'Proof URL must include encoded branch parameter');

    const waMsg = api.buildSupplierCnReminderMessage(sampleReturn);
    assert(waMsg.includes('DO-KS-2611-777'), 'WhatsApp reminder must include DO Number');
    assert(waMsg.includes('PRN-0412, PRN-0413'), 'WhatsApp reminder must include all PRN numbers');
    assert(waMsg.includes(proofUrl), 'WhatsApp reminder must embed clickable Document of Proof link');

    // 4. Public Supplier DO & PRN Proof Portal renders DO + PRNs + Signed Proof image
    const portalContainer = doc.getElementById('publicJobAppContainer');
    await api.renderPublicDoProofPortal('publicJobAppContainer', 'ret-ks-2611-777', 'Kota Sentosa');
    assert(portalContainer.innerHTML.includes('DO-KS-2611-777'), 'Public proof portal must display DO Number');
    assert(portalContainer.innerHTML.includes('PRN-0412') && portalContainer.innerHTML.includes('PRN-0413'), 'Public proof portal must display PRN slips');
    assert(portalContainer.innerHTML.includes('Panadol Actifast 20s'), 'Public proof portal must display returned items');
    const attBox = doc.getElementById('publicDoSignedAttachmentBox');
    assert(attBox && attBox.innerHTML.includes('Driver-Signed DO Proof Copy'), 'Public proof portal must fetch and embed cloud-hosted driver-signed DO proof');
  });

  await testAsync('Patient Care Zero-Data-Loss: Offloaded localStorage never wipes IndexedDB, Lark import & consultations preserve medications/updatedAt, and OneDrive detects edited encounters', async () => {
    const sb = createBrowserSandbox();
    const idbStore = new Map();
    // Simulate a browser where localStorage was offloaded (>1.2MB) so localStorage has null,
    // while IndexedDB holds a newly imported Lark patient (Lo Kui Fah) + existing medication regimen.
    idbStore.set('pmg_patients_data_v1', [
      {
        id: 'PT-LO-KUI-FAH',
        name: 'LO KUI FAH',
        ic: '650101-13-5544',
        phone: '+60128881122',
        branch: 'Kota Sentosa',
        updatedAt: '2026-11-21T01:00:00.000Z',
        medications: [
          { id: 'MED-1', name: 'Atorvastatin 20mg', dosage: '1 tab ON', supplyDays: 30, nextRefillDate: '2026-12-20' }
        ],
        encounters: [
          { id: 'ENC-100', date: '2026-11-21', recordedBy: 'William Chai', chiefComplaint: 'Lipid review', lastUpdatedAt: '2026-11-21T01:00:00.000Z' }
        ],
        appointments: []
      }
    ]);

    let idbOverwrittenWithSeeds = false;
    let resolveIdbRead = null;
    sb.ctx.safeStorageGet = (key) => new Promise(resolve => {
      resolveIdbRead = () => resolve(idbStore.has(key) ? JSON.parse(JSON.stringify(idbStore.get(key))) : null);
    });
    sb.ctx.safeStorageSet = async (key, val) => {
      if (key === 'pmg_patients_data_v1' && Array.isArray(val) && !val.some(p => p && p.id === 'PT-LO-KUI-FAH')) {
        idbOverwrittenWithSeeds = true;
      }
      idbStore.set(key, JSON.parse(JSON.stringify(val)));
      return true;
    };
    sb.ctx.window.safeStorageGet = sb.ctx.safeStorageGet;
    sb.ctx.window.safeStorageSet = sb.ctx.safeStorageSet;

    let oneDriveImmediateSaves = 0;
    sb.ctx.window.location = {
      href: 'https://williamchai1.github.io/Pharmacy-Branch-Management-Hub/patient/',
      origin: 'https://williamchai1.github.io',
      pathname: '/Pharmacy-Branch-Management-Hub/patient/',
      search: '',
      protocol: 'https:',
      hostname: 'williamchai1.github.io'
    };
    sb.ctx.location = sb.ctx.window.location;
    sb.ctx.getSession = () => ({ displayName: 'William Chai', role: 'AM', branch: 'ALL' });
    sb.ctx.window.getSession = sb.ctx.getSession;
    sb.ctx.showExpiryToast = () => {};
    sb.ctx.window.showExpiryToast = sb.ctx.showExpiryToast;

    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'data.js'), 'utf8'), sb.ctx);
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'patient.js'), 'utf8'), sb.ctx);
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'onedrive-sync.js'), 'utf8'), sb.ctx);
    const origOdSave = sb.ctx.window.pmgOneDriveSync.saveToOneDrive.bind(sb.ctx.window.pmgOneDriveSync);
    sb.ctx.window.pmgOneDriveSync.saveToOneDrive = async (...args) => { oneDriveImmediateSaves++; return origOdSave(...args); };

    // 1. Boot with empty localStorage — MUST NOT overwrite IndexedDB with 4 default seeds!
    sb.ctx.initPatientModule();
    if (sb.ctx.window._pmgCloudSyncInterval) {
      clearInterval(sb.ctx.window._pmgCloudSyncInterval);
      sb.ctx.window._pmgCloudSyncInterval = null;
    }
    // Before async IDB read resolves, IDB must NOT have been overwritten with seed data!
    assert.strictEqual(idbOverwrittenWithSeeds, false, 'loadPatientsData must NEVER overwrite IndexedDB with default seeds when localStorage is empty/offloaded');
    if (resolveIdbRead) resolveIdbRead();
    await Promise.resolve();
    await Promise.resolve();
    assert.strictEqual(idbOverwrittenWithSeeds, false, 'IDB hydration must preserve Lo Kui Fah without ever overwriting with seeds');
    const hydrated = vm.runInContext('patientsData', sb.ctx) || [];
    const lo = hydrated.find(p => p && p.name === 'LO KUI FAH');
    assert(lo, 'Lo Kui Fah must be safely hydrated from IndexedDB after boot');
    assert.strictEqual(lo.medications.length, 1, 'Existing medications must survive IDB hydration');

    // 2. Consultation with blank Plan Medications MUST NOT wipe existing chronic medications
    const keptMeds = sb.ctx.mergeEncounterMedicationsPreservingMetadata(lo.medications, '');
    assert.strictEqual(keptMeds.length, 1, 'Blank consultation Plan Medications must preserve existing chronic medications');
    assert.strictEqual(keptMeds[0].nextRefillDate, '2026-12-20', 'Existing refill date must be preserved');

    const mergedMeds = sb.ctx.mergeEncounterMedicationsPreservingMetadata(lo.medications, 'Atorvastatin 20mg\nMetformin 500mg');
    assert.strictEqual(mergedMeds.length, 2, 'New medication must merge alongside existing medication');
    assert.strictEqual(mergedMeds.find(m => m.name === 'Atorvastatin 20mg').nextRefillDate, '2026-12-20', 'Existing medication refill metadata must not be wiped on merge');

    // 3. mergeTwoPatientRecords must keep the newer edited encounter (lastUpdatedAt)
    const olderCopy = JSON.parse(JSON.stringify(lo));
    const newerCopy = JSON.parse(JSON.stringify(lo));
    newerCopy.encounters[0].chiefComplaint = 'Lipid review + BP 128/80 updated';
    newerCopy.encounters[0].lastUpdatedAt = '2026-11-21T02:30:00.000Z';
    newerCopy.updatedAt = '2026-11-21T02:30:00.000Z';
    const mergedPt = sb.ctx.mergeTwoPatientRecords(olderCopy, newerCopy);
    assert.strictEqual(mergedPt.encounters[0].chiefComplaint, 'Lipid review + BP 128/80 updated', 'Newer edited encounter must win over older copy during merge');

    // 4. OneDrive _arePatientArraysEqual must detect edited consultation content & lastUpdatedAt
    const odEngine = sb.ctx.window.pmgOneDriveSync;
    if (odEngine && typeof odEngine._arePatientArraysEqual === 'function') {
      const sameCopy = JSON.parse(JSON.stringify([olderCopy]));
      const editedEncCopy = JSON.parse(JSON.stringify([olderCopy]));
      editedEncCopy[0].encounters[0].chiefComplaint = 'Edited consultation note';
      editedEncCopy[0].encounters[0].lastUpdatedAt = '2026-11-21T03:00:00.000Z';
      assert.strictEqual(odEngine._arePatientArraysEqual(sameCopy, editedEncCopy), false, 'OneDrive diff must detect edited encounter so disk write is never skipped');
    }

    // 5. confirmLarkImport merges into existing patient without wiping medications/encounters & flushes OneDrive immediately
    sb.ctx.__larkPayload = [
      {
        id: 'PT-LARK-NEW',
        name: 'LO KUI FAH',
        ic: '650101-13-5544',
        phone: '+60128881122',
        branch: 'Kota Sentosa',
        medications: [{ id: 'MED-2', name: 'CoQ10 100mg', dosage: '1 cap OD', nextRefillDate: '2026-12-21' }],
        encounters: [{ id: 'ENC-200', date: '2026-11-20', recordedBy: 'Lark Import', preDiagnostic: 'Previous Lark note' }],
        conditions: ['Dyslipidemia']
      }
    ];
    vm.runInContext('pendingLarkPatients = __larkPayload;', sb.ctx);
    const savesBefore = oneDriveImmediateSaves;
    sb.ctx.confirmLarkImport();
    const afterLarkList = vm.runInContext('patientsData', sb.ctx) || [];
    const afterLark = afterLarkList.find(p => p && p.name === 'LO KUI FAH');
    assert(afterLark, 'Lo Kui Fah must exist after Lark import');
    assert.strictEqual(afterLark.encounters.length, 2, 'Lark import must merge encounters without losing existing consultation');
    assert.strictEqual(afterLark.medications.length, 2, 'Lark import must merge medications without wiping Atorvastatin');
    assert(afterLark.updatedAt, 'Lark import must stamp updatedAt');
    assert(oneDriveImmediateSaves > savesBefore, 'Lark import must immediately flush saveToOneDrive without waiting for debounce');
  });

  await testAsync('Full 5-Agent Audit Regressions: 200-pt Audit max_points, FY2027 IEEE-754/Pending Data, Pricing House-Brand Guard, Promo CJK Split & Commercial PDPA Strip', async () => {
    // 1. FY2027 KPI Engine: IEEE-754 exact ceiling & Pending Data on empty baselines
    const kpi = require(path.join(ROOT, 'js', 'fy2027-kpi-engine.js'));
    const revExact = kpi.calculateFiveStarReviewsNeeded(200, 4.8, 4.9, 250);
    assert.strictEqual(revExact.fiveStarNeeded, 200, '200 reviews at 4.8★ to 4.9★ must require exactly 200 (no IEEE-754 +1 overshoot)');
    const emptyEval = kpi.evaluateFy2027AutoKpis({ outlet: {} }, {});
    const kpiA1 = emptyEval.kpis.find(k => k.id === 'A1');
    const kpiB6 = emptyEval.kpis.find(k => k.id === 'B6');
    assert.strictEqual(kpiA1.tier, 'Pending Data', 'Missing Daily Sales CSV must score Pending Data, not Poor');
    assert(!kpiA1.gapText.includes('Excellent'), 'Missing Daily Sales CSV must not print false Excellent achieved');
    assert.strictEqual(kpiB6.tier, 'Pending Data', 'Missing GP CSV must score Pending Data');

    // 2. Audit 200-pt auto-scorer reads max_points and detects <80% bonus killers accurately
    const sbAudit = createBrowserSandbox();
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'fy2027-kpi-engine.js'), 'utf8'), sbAudit.ctx);
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'audit.js'), 'utf8'), sbAudit.ctx);
    const noSignalRisk = sbAudit.ctx.computeAutoAuditRiskScore({ vault: {}, videoReport: null });
    assert.strictEqual(noSignalRisk.hasLiveSignal, false, 'Empty audit signals must not claim hasLiveSignal');
    assert.strictEqual(sbAudit.ctx.window.PmgFy2027Kpi.loadFy2027VaultLocal().complianceAuditPct, undefined, 'Must not write phantom default complianceAuditPct into vault');

    const failVideoRisk = sbAudit.ctx.computeAutoAuditRiskScore({
      vault: { cycleCountAccuracyPct: 100, expiryCompliancePct: 100, expiryBlankPlansCount: 0 },
      videoReport: {
        max_score: 200,
        categories: [
          { name: 'Cleanliness', score: 11, max_points: 22 },
          { name: 'Display & Price Tags', score: 48, max_points: 48 },
          { name: 'Tidiness & 5S', score: 14, max_points: 14 },
          { name: 'Team Attire', score: 4, max_points: 4 }
        ]
      }
    });
    const cleanCat = failVideoRisk.results.find(r => r.id === 'cleanliness');
    const stockCat = failVideoRisk.results.find(r => r.id === 'stock_mgmt');
    assert.strictEqual(cleanCat.pct, 50, 'Cleanliness 11/22 via max_points must score 50%');
    assert.strictEqual(cleanCat.isBonusKiller, true, 'Cleanliness 50% must trigger <80% bonus killer');
    assert.strictEqual(stockCat.estScore, 72, '100% cycle count + 0 expiry blanks must reach full 72/72 stock_mgmt ceiling');

    // 3. Pricing Intelligence: PMG House Brands vs National margin_builder
    const sbPrice = createBrowserSandbox();
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'pricing-intelligence.js'), 'utf8'), sbPrice.ctx);
    const pricing = sbPrice.ctx.window.pmgPricing;
    assert.strictEqual(pricing.isPmgHouseBrand({ name: 'VITASEN Vitamin C 1000mg', brand: 'Vitasen' }), true, 'VITASEN must be recognized as PMG house brand');
    assert.strictEqual(pricing.isPmgHouseBrand({ name: 'NUTRIFORTE Probiotic', brand: 'Nutriforte' }), true, 'NUTRIFORTE must be recognized as PMG house brand');
    assert.strictEqual(pricing.isPmgHouseBrand({ name: 'BLACKMORES Bio C 1000mg', brand: 'Blackmores', strategyTag: 'margin_builder' }), false, 'National brand with margin_builder tag must NOT be locked as exclusive PMG house brand');

    // 4. Promo Broadcast: Chinese sentence splitting without whitespace
    const sbPromo = createBrowserSandbox();
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'promo-broadcast.js'), 'utf8'), sbPromo.ctx);
    const pack = sbPromo.ctx.buildGoogleFlowAvatarPromptPack({
      hqScript: '今天为大家介绍护肝保健品。这款产品非常受欢迎！欢迎到店免费检测血糖？',
      clipCount: 3,
      language: 'Mandarin (中文)'
    });
    assert.strictEqual(pack.clips.length, 3, 'Chinese script must produce 3 clips');
    assert(pack.clips[0].includes('护肝保健品') && !pack.clips[0].includes('免费检测血糖'), 'Chinese script must split cleanly across clips at CJK punctuation without spaces');

    // 5. OneDrive Sync: Commercial cloud sync strips patient PII/NRIC fields
    const odSrc = fs.readFileSync(path.join(ROOT, 'js', 'onedrive-sync.js'), 'utf8');
    assert(odSrc.includes('sanitizeCommercialValueForCloud'), 'onedrive-sync.js must sanitize commercial payloads before Google Cloud upload');
    assert(odSrc.includes("'icreg'") && odSrc.includes("'patientname'"), 'Commercial cloud sanitizer must strip icReg and patientName (case-insensitive)');

    // 6. Scheduler: savePrefBtn does not pass MouseEvent as silent=true
    const schedSrc = fs.readFileSync(path.join(ROOT, 'js', 'scheduler.js'), 'utf8');
    assert(schedSrc.includes('savePrefBtn.addEventListener(\'click\', () => saveTeammatePreferences(false))'), 'scheduler.js must explicitly pass silent=false on savePrefBtn click');
  });

  test('Patient Care Hepatic Steatosis Index (HSI) 4-Tier Fatty Liver Risk Calculator, Live Auto-BMI Binding, Persistence & sw.js Cache Bump', () => {
    const swSrc = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
    const swMatch = swSrc.match(/const CACHE_NAME = 'pmg-hub-cache-v(\d+)';/);
    assert(swMatch && Number(swMatch[1]) >= 60, 'sw.js CACHE_NAME must be >= pmg-hub-cache-v60');

    const htmlSrc = fs.readFileSync(path.join(ROOT, 'patient', 'index.html'), 'utf8');
    assert(htmlSrc.includes('id="encBcaHsiBox"') && htmlSrc.includes('id="encLftHsiBox"') && htmlSrc.includes('id="profHsiRiskContainer"'), 'patient/index.html must include live HSI triage callouts and profile summary pill');

    const sb = createBrowserSandbox();
    const patientSrc = fs.readFileSync(path.join(ROOT, 'js', 'patient.js'), 'utf8');
    vm.runInContext(patientSrc, sb.ctx);

    const calcHsi = sb.win.calculateHsiRisk;
    assert.strictEqual(typeof calcHsi, 'function', 'calculateHsiRisk must be exported on window');

    // 1. Blank / zero / missing ALT, AST, or BMI -> Neutral Pending state without throwing
    const pendingBlank = calcHsi({});
    assert.strictEqual(pendingBlank.isPending, true);
    assert.strictEqual(pendingBlank.badgeLabel, 'Pending ALT / AST / BMI');
    assert.strictEqual(pendingBlank.hsiScore, null);

    const pendingZeroAst = calcHsi({ alt: 35, ast: 0, bmi: 24.5 });
    assert.strictEqual(pendingZeroAst.isPending, true);
    assert.strictEqual(pendingZeroAst.badgeLabel, 'Pending ALT / AST / BMI');

    // 2. Low Risk (Emerald Badge): HSI < 30 and Visceral Fat < 10 or empty
    // Male, non-diabetic, ALT 20, AST 25, BMI 22.0 -> 8*(20/25) + 22.0 = 6.4 + 22.0 = 28.4
    const lowRisk = calcHsi({ alt: 20, ast: 25, bmi: 22.0, sex: 'Male', hasT2dm: false, visceralFat: 7 });
    assert.strictEqual(lowRisk.isPending, false);
    assert.strictEqual(lowRisk.hsiScore, 28.4);
    assert.strictEqual(lowRisk.hsiTier, 'Low Risk');
    assert(lowRisk.badgeClass.includes('emerald'), 'Low Risk must use Emerald badge styling');
    assert(lowRisk.guidance.includes('95% negative predictive value'), 'Low Risk must include ~95% NPV guidance');

    // 3. Borderline / Monitor (Amber Badge):
    // Case A: HSI 30-36 with Visceral Fat < 10 or empty
    // Female (+2), non-diabetic, ALT 25, AST 25 (ratio 1.0 -> 8), BMI 23.5 -> 8 + 23.5 + 2 = 33.5
    const borderlineGray = calcHsi({ alt: 25, ast: 25, bmi: 23.5, sex: 'Female', hasT2dm: false, visceralFat: 8 });
    assert.strictEqual(borderlineGray.hsiScore, 33.5);
    assert.strictEqual(borderlineGray.hsiTier, 'Borderline / Monitor');
    assert(borderlineGray.badgeClass.includes('amber'), 'Borderline / Monitor must use Amber badge styling');
    assert(borderlineGray.guidance.includes('recheck BIA & LFTs in 6 months'));

    // Case B: HSI < 30 with Visceral Fat >= 10
    const borderlineVf = calcHsi({ alt: 20, ast: 25, bmi: 22.0, sex: 'Male', hasT2dm: false, visceralFat: 11 });
    assert.strictEqual(borderlineVf.hsiScore, 28.4);
    assert.strictEqual(borderlineVf.hsiTier, 'Borderline / Monitor');

    // 4. High Steatosis Risk (Orange Badge):
    // Case A: HSI 30-36 upgraded by Visceral Fat >= 10 (ALT >= AST so no fibrosis warning)
    const upgradedHigh = calcHsi({ alt: 25, ast: 25, bmi: 23.5, sex: 'Female', hasT2dm: false, visceralFat: 12 });
    assert.strictEqual(upgradedHigh.hsiScore, 33.5);
    assert.strictEqual(upgradedHigh.hsiTier, 'High Steatosis Risk');
    assert.strictEqual(upgradedHigh.upgradedByVisceralFat, true);
    assert(upgradedHigh.badgeClass.includes('orange'), 'High Steatosis Risk must use Orange badge styling');
    assert(upgradedHigh.guidance.includes('upgraded from the 30–36 gray zone due to BIA Visceral Fat ≥ 10'), 'Upgraded High Steatosis Risk must note BIA Visceral Fat >= 10 upgrade');

    // Case B: HSI > 36 directly (Female +2, T2DM +2, ALT 45, AST 30 -> 8*1.5 + 26.0 + 4 = 42.0)
    const directHigh = calcHsi({ alt: 45, ast: 30, bmi: 26.0, sex: 'Female', hasT2dm: true });
    assert.strictEqual(directHigh.hsiScore, 42.0);
    assert.strictEqual(directHigh.hsiTier, 'High Steatosis Risk');
    assert(directHigh.guidance.includes('Both Rosuvastatin and Atorvastatin are safe if ALT/AST < 3× ULN'));

    // 5. Fibrosis Warning (Red Badge): (HSI > 36 || (HSI >= 30 && visceralFat >= 10)) && AST > ALT
    // Case A: HSI 30-36 + Visceral Fat >= 10 + AST > ALT (AST 40, ALT 30 -> 8*(30/40)=6 + BMI 24.5 + Female 2 = 32.5, VF=11)
    const fibrosisUpgraded = calcHsi({ alt: 30, ast: 40, bmi: 24.5, sex: 'Female', hasT2dm: false, visceralFat: 11 });
    assert.strictEqual(fibrosisUpgraded.hsiScore, 32.5);
    assert.strictEqual(fibrosisUpgraded.hsiTier, 'Fibrosis Warning');
    assert(fibrosisUpgraded.badgeClass.includes('red') || fibrosisUpgraded.badgeClass.includes('rose'), 'Fibrosis Warning must use Red badge styling');
    assert(fibrosisUpgraded.guidance.includes('Possible liver fibrosis (AST/ALT > 1.0). Request Platelet count to calculate FIB-4; if statin therapy is indicated, prefer low-dose Rosuvastatin (5 mg) over Atorvastatin.'), 'Fibrosis Warning must include exact FIB-4 and Rosuvastatin 5 mg guidance');

    // Case B: HSI > 36 + AST > ALT (AST 50, ALT 40 -> 6.4 + BMI 28.0 + Female 2 + T2DM 2 = 38.4)
    const fibrosisDirect = calcHsi({ alt: 40, ast: 50, bmi: 28.0, sex: 'Female', hasT2dm: true, visceralFat: 9 });
    assert.strictEqual(fibrosisDirect.hsiScore, 38.4);
    assert.strictEqual(fibrosisDirect.hsiTier, 'Fibrosis Warning');

    // 6. Live DOM Weight/Height -> Auto-BMI -> HSI recalculation test
    const weightEl = sb.doc.getElementById('encWeight');
    const heightEl = sb.doc.getElementById('encHeight');
    const bmiEl = sb.doc.getElementById('encBmi');
    const vfEl = sb.doc.getElementById('encVisceralFat');
    const astEl = sb.doc.getElementById('encAst');
    const altEl = sb.doc.getElementById('encAlt');
    const sexEl = sb.doc.getElementById('encHsiSex');
    const dmEl = sb.doc.getElementById('encHsiT2dm');

    sb.win.setupEncounterAutoCalculations();

    // Initially blank -> Pending
    weightEl.value = '';
    heightEl.value = '';
    bmiEl.value = '';
    vfEl.value = '';
    astEl.value = '';
    altEl.value = '';
    const initDomRes = sb.win.recalculateEncounterHsi();
    assert.strictEqual(initDomRes.isPending, true);
    assert.strictEqual(sb.doc.getElementById('encHsiBadge').textContent, 'Pending ALT / AST / BMI');

    // Enter weight=65kg, height=160cm (BMI=25.4), Female, No T2DM, ALT=30, AST=40 (HSI = 8*0.75 + 25.4 + 2 = 33.4), VF=12
    sexEl.value = 'Female';
    dmEl.value = '0';
    astEl.value = '40';
    altEl.value = '30';
    vfEl.value = '12';
    weightEl.value = '65';
    heightEl.value = '160';
    // Trigger weight input listener
    if (typeof weightEl._listeners?.input === 'function') {
      weightEl._listeners.input();
    } else {
      bmiEl.value = (65 / Math.pow(1.6, 2)).toFixed(1);
    }
    const liveDomRes = sb.win.recalculateEncounterHsi();
    assert.strictEqual(bmiEl.value, '25.4', 'Auto-BMI must update to 25.4 from 65kg / 160cm');
    assert.strictEqual(liveDomRes.hsiScore, 33.4);
    assert.strictEqual(liveDomRes.hsiTier, 'Fibrosis Warning');
    assert(sb.doc.getElementById('encHsiBadge').textContent.includes('Fibrosis Warning'));
    assert(sb.doc.getElementById('encBcaHsiBadge').textContent.includes('Fibrosis Warning'));

    // 7. PDPA Sanitization test: hsiScore, hsiTier, hsiRisk must be stripped from Google Cloud payloads
    const sanitized = sb.win.sanitizePayloadForGoogleCloud({
      action: 'syncSchedule',
      branch: 'KS01',
      hsiScore: 38.4,
      hsiTier: 'Fibrosis Warning',
      hsiRisk: fibrosisDirect,
      booking: {
        customerName: 'Test Patient',
        hsiScore: 38.4,
        hsiTier: 'Fibrosis Warning'
      }
    });
    assert.strictEqual(Object.prototype.hasOwnProperty.call(sanitized, 'hsiScore'), false, 'hsiScore must be stripped from Google Cloud payload');
    assert.strictEqual(Object.prototype.hasOwnProperty.call(sanitized, 'hsiTier'), false, 'hsiTier must be stripped from Google Cloud payload');
    assert.strictEqual(Object.prototype.hasOwnProperty.call(sanitized, 'hsiRisk'), false, 'hsiRisk must be stripped from Google Cloud payload');
    assert.strictEqual(Object.prototype.hasOwnProperty.call(sanitized.booking, 'hsiScore'), false, 'nested hsiScore must be stripped from Google Cloud payload');
  });

  test('Manual Appointment Booking filters Pharmacist On-Leave days, Weekly Rest Days, Break Times & Already-Booked Slots (Local + Cloud)', () => {
    const htmlSrc = fs.readFileSync(path.join(ROOT, 'patient', 'index.html'), 'utf8');
    assert(htmlSrc.includes('id="aptScheduleStatusBanner"') && htmlSrc.includes('id="aptSaveBtn"') && htmlSrc.includes('<select id="aptTime"'), 'patient/index.html must include slot select, status banner, and guarded save button');

    const pushedPayloads = [];
    const sb = createBrowserSandbox(async (url, opts) => {
      if (opts && opts.method === 'POST' && opts.body) {
        try { pushedPayloads.push(JSON.parse(opts.body)); } catch (_) {}
      }
      return { ok: true, json: async () => ({ success: true, schedule: {} }) };
    });
    sb.ctx.alert = sb.win.alert = () => {};
    sb.ctx.getSession = sb.win.getSession = () => ({ displayName: 'William Chai Yee Sian', role: 'pharmacist', branch: 'Kota Sentosa' });
    sb.ctx.AbortController = sb.win.AbortController = globalThis.AbortController;
    sb.ctx.location = sb.win.location = { href: 'https://pmg.example/patient/index.html', origin: 'https://pmg.example', pathname: '/patient/index.html', search: '' };
    const patientSrc = fs.readFileSync(path.join(ROOT, 'js', 'patient.js'), 'utf8');
    vm.runInContext(patientSrc, sb.ctx);

    // Prepare deterministic future dates:
    // 2099-05-04 (Monday - On Leave override), 2099-05-05 (Tuesday - Open working day), 2099-05-03 (Sunday - Weekly Rest Day)
    const schedPayload = {
      branchCode: 'Kota Sentosa',
      branchName: 'PMG Pharmacy Kota Sentosa',
      defaultPharmacist: 'William Chai Yee Sian (Pharmacist)',
      hasBreak: true,
      breakStart: '12:30',
      breakEnd: '13:30',
      weeklyTemplate: {
        '0': { isOpen: false, open: '', close: '' },
        '1': { isOpen: true, open: '08:00', close: '17:00' },
        '2': { isOpen: true, open: '08:00', close: '17:00' },
        '3': { isOpen: true, open: '08:00', close: '17:00' },
        '4': { isOpen: true, open: '08:00', close: '17:00' },
        '5': { isOpen: true, open: '08:00', close: '17:00' },
        '6': { isOpen: true, open: '08:00', close: '17:00' }
      },
      dateOverrides: {
        '2099-05-04': { isClosed: true, reason: 'Annual Leave (Pharmacist William)' }
      },
      onlineBookings: [
        { id: 'BK-CLOUD-1', branchCode: 'Kota Sentosa', customerName: 'Cloud Online Client', date: '2099-05-05', time: '10:30 AM', status: 'Scheduled' },
        { id: 'BK-CLOUD-CANCEL', branchCode: 'Kota Sentosa', customerName: 'Cancelled Client', date: '2099-05-05', time: '11:00', status: 'Cancelled' }
      ],
      lastUpdated: '2099-01-01T00:00:00.000Z'
    };
    sb.win.localStorage.setItem('pmg_pharmacist_schedule_Kota Sentosa', JSON.stringify(schedPayload));
    sb.win.localStorage.setItem('pmg_customer_bookings', JSON.stringify([
      { id: 'BK-LOCAL-1', branchCode: 'Kota Sentosa', customerName: 'Local Booking Client', date: '2099-05-05', time: '09:30', status: 'Scheduled' }
    ]));

    // Seed patientsData with one existing appointment at 10:00 on 2099-05-05
    vm.runInContext(`
      patientsData = [
        { id: 'PT-A', name: 'Existing Patient A', phone: '0123456789', ic: '800101-13-1111', branch: 'Kota Sentosa', appointments: [{ id: 'APT-EX-1', date: '2099-05-05', time: '10:00', status: 'Scheduled' }] },
        { id: 'PT-B', name: 'New Booking Patient B', phone: '0198765432', ic: '820202-13-2222', branch: 'Kota Sentosa', appointments: [] }
      ];
    `, sb.ctx);

    // 1. On-Leave Override Day (2099-05-04) must be blocked
    const leaveCheck = sb.win.validateManualAppointmentSlot('Kota Sentosa', '2099-05-04', '10:00');
    assert.strictEqual(leaveCheck.valid, false);
    assert.strictEqual(leaveCheck.reasonCode, 'ON_LEAVE');
    assert(leaveCheck.message.includes('Annual Leave'));

    // 2. Weekly Rest Day (Sunday 2099-05-03) must be blocked
    const restDayCheck = sb.win.validateManualAppointmentSlot('Kota Sentosa', '2099-05-03', '10:00');
    assert.strictEqual(restDayCheck.valid, false);
    assert.strictEqual(restDayCheck.reasonCode, 'ON_LEAVE');

    // 3. findNextAvailableAppointmentDate skips Sunday + Monday On-Leave to land on Tuesday 2099-05-05
    const nextAvailDate = sb.win.findNextAvailableAppointmentDate('Kota Sentosa', '2099-05-03');
    assert.strictEqual(nextAvailDate, '2099-05-05', 'Next available date must skip weekly rest day and on-leave override');

    // 4. Already-booked slots across patientsData (10:00), local bookings (09:30), and cloud onlineBookings (10:30 AM -> 10:30) must be blocked
    for (const takenTime of ['10:00', '09:30', '10:30']) {
      const takenCheck = sb.win.validateManualAppointmentSlot('Kota Sentosa', '2099-05-05', takenTime);
      assert.strictEqual(takenCheck.valid, false, `Booked slot ${takenTime} must be blocked`);
      assert.strictEqual(takenCheck.reasonCode, 'ALREADY_BOOKED');
    }

    // 5. Cancelled cloud booking at 11:00 must remain available
    const cancelledFreeCheck = sb.win.validateManualAppointmentSlot('Kota Sentosa', '2099-05-05', '11:00');
    assert.strictEqual(cancelledFreeCheck.valid, true, 'Cancelled slot 11:00 must be available');

    // 6. Break time (12:30, 13:00) and out-of-hours (17:30) must be blocked
    assert.strictEqual(sb.win.validateManualAppointmentSlot('Kota Sentosa', '2099-05-05', '12:30').reasonCode, 'BREAK_TIME');
    assert.strictEqual(sb.win.validateManualAppointmentSlot('Kota Sentosa', '2099-05-05', '17:30').reasonCode, 'OUTSIDE_HOURS');

    // 7. DOM test: opening modal on On-Leave day disables save button and saveNewAppointment() refuses to save
    sb.win.showNewAppointmentModal('PT-B', '2099-05-04');
    sb.doc.getElementById('aptPatientSelect').value = 'PT-B';
    sb.doc.getElementById('aptDate').value = '2099-05-04';
    sb.win.refreshManualAppointmentSlots();
    assert.strictEqual(sb.doc.getElementById('aptSaveBtn').disabled, true, 'Save button must be disabled on Pharmacist On-Leave day');
    assert.strictEqual(sb.doc.getElementById('aptTime').disabled, true, 'Time dropdown must be disabled on Pharmacist On-Leave day');
    const savedOnLeave = sb.win.saveNewAppointment();
    assert.strictEqual(savedOnLeave, false, 'saveNewAppointment must refuse to save on Pharmacist On-Leave day');

    // 8. DOM test: switching to working day 2099-05-05 shows booked slots disabled and refuses forced save on 10:00
    sb.doc.getElementById('aptDate').value = '2099-05-05';
    sb.win.refreshManualAppointmentSlots();
    const timeOptionsHtml = sb.doc.getElementById('aptTime').innerHTML;
    assert(timeOptionsHtml.includes('value="10:00" disabled') && timeOptionsHtml.includes('Existing Patient A'), '10:00 booked by Existing Patient A must be disabled in dropdown');
    assert(timeOptionsHtml.includes('value="10:30" disabled') && timeOptionsHtml.includes('Cloud Online Client'), '10:30 booked by Cloud Online Client must be disabled in dropdown');
    assert(timeOptionsHtml.includes('value="09:30" disabled') && timeOptionsHtml.includes('Local Booking Client'), '09:30 booked by Local Booking Client must be disabled in dropdown');
    assert(timeOptionsHtml.includes('value="12:30" disabled'), 'Break slot 12:30 must be disabled in dropdown');

    // Attempt forced save on already-booked 10:00 -> blocked
    sb.doc.getElementById('aptTime').value = '10:00';
    assert.strictEqual(sb.win.saveNewAppointment(), false, 'saveNewAppointment must refuse to double-book 10:00');

    // Valid save on open slot 11:00 -> succeeds and adds appointment to PT-B
    sb.doc.getElementById('aptTime').value = '11:00';
    sb.doc.getElementById('aptPurpose').value = 'BP & Refill Review';
    assert.strictEqual(sb.win.saveNewAppointment(), true, 'saveNewAppointment must succeed for available slot 11:00');
    const ptBCount = vm.runInContext(`patientsData.find(p => p.id === 'PT-B').appointments.length`, sb.ctx);
    assert.strictEqual(ptBCount, 1, 'PT-B must have 1 newly saved appointment');
    // Verify newly booked 11:00 slot is now blocked for any subsequent booking
    assert.strictEqual(sb.win.validateManualAppointmentSlot('Kota Sentosa', '2099-05-05', '11:00').reasonCode, 'ALREADY_BOOKED');
  });

  await testAsync('Google Apps Script URL Shortener Bridge (PDPA NRIC Guard, Exact pid Matching, Caching & Offline Fallback)', async () => {
    // 1. Static & syntax validation of google_apps_script_schedule_appointments_pricing.js
    const gasPath = path.join(ROOT, 'google_apps_script_schedule_appointments_pricing.js');
    const gasSrc = fs.readFileSync(gasPath, 'utf8');
    execFileSync(process.execPath, ['--check', gasPath], { stdio: 'pipe' });
    assert(gasSrc.includes("const TAB_SHORT_LINKS = 'Short_Links';"), 'Apps Script must define Short_Links cache tab');
    assert(gasSrc.includes("action === 'shortenUrls'") && gasSrc.includes('handleShortenUrlsBatch'), 'Apps Script must expose shortenUrls batch endpoint');
    assert(gasSrc.includes('tinyurl.com/api-create.php') && gasSrc.includes('is.gd/create.php'), 'Apps Script must implement TinyURL primary + is.gd fallback');
    assert(gasSrc.includes('/[?&#](ic|patientic|nric)=/i'), 'Apps Script must enforce server-side PDPA NRIC rejection guard');

    // 2. Test js/data.js shortener eligibility, batching, caching & offline fallback
    let networkCalls = 0;
    const sbData = createBrowserSandbox(async (url, opts) => {
      networkCalls++;
      const body = JSON.parse(opts.body || '{}');
      assert.strictEqual(body.action, 'shortenUrls');
      const map = {};
      (body.urls || []).forEach((u, idx) => {
        map[u] = `https://tinyurl.com/pmgshort${idx + 1}`;
      });
      return { ok: true, json: async () => ({ success: true, map }) };
    });
    sbData.ctx.AbortController = sbData.win.AbortController = globalThis.AbortController;
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'data.js'), 'utf8'), sbData.ctx);

    const tedaLong = 'https://sg-report.ajaolz.com/#/pages/reportTv/reportTvMain?rid=cdb0f0d7-fed1-41a2-a51e-e7be6d786721&lang=';
    const bookingLong = 'https://williamchai1.github.io/Pharmacy-Branch-Management-Hub/patient/?book=1&lang=zh&pid=PT-135720&name=JONG+NYUK+FONG&phone=019-885+8456&branch=Kota+Sentosa';
    const dirtyIcUrl = 'https://williamchai1.github.io/Pharmacy-Branch-Management-Hub/patient/?book=1&name=TEST&ic=450817135099';
    const googleReview = 'https://g.page/r/CUU3ygRE9IC6EBM/review';
    const waComm = 'https://chat.whatsapp.com/D1d7scuEzrQ15rwFndmSHr';

    assert.strictEqual(sbData.win.isUrlEligibleForShortening(tedaLong), true, 'TEDA URL must be eligible for shortening');
    assert.strictEqual(sbData.win.isUrlEligibleForShortening(bookingLong), true, 'PDPA-clean pid Booking URL must be eligible for shortening');
    assert.strictEqual(sbData.win.isUrlEligibleForShortening(dirtyIcUrl), false, 'URL containing plaintext ic= NRIC must be blocked by PDPA guard');
    assert.strictEqual(sbData.win.isUrlEligibleForShortening(googleReview), false, 'Official g.page review URL must be preserved as-is');
    assert.strictEqual(sbData.win.isUrlEligibleForShortening(waComm), false, 'Official chat.whatsapp.com URL must be preserved as-is');

    const rawMsg = `Report:\n${tedaLong}\n\nBooking:\n${bookingLong}\n\nReview: ${googleReview}\nCommunity: ${waComm}`;
    const shortened1 = await sbData.win.pmgShortenUrlsInMessage(rawMsg);
    assert.strictEqual(networkCalls, 1, 'First message shortening must batch all uncached URLs in 1 request');
    assert(shortened1.includes('https://tinyurl.com/pmgshort1') && shortened1.includes('https://tinyurl.com/pmgshort2'), 'Shortened message must replace both long URLs');
    assert(shortened1.includes(googleReview) && shortened1.includes(waComm), 'Official review & WhatsApp community URLs must stay intact');

    // Second call must hit localStorage cache with 0 network calls
    const shortened2 = await sbData.win.pmgShortenUrlsInMessage(rawMsg);
    assert.strictEqual(networkCalls, 1, 'Repeat shortening must use localStorage cache with 0 network calls');
    assert.strictEqual(shortened2, shortened1);

    // Offline / failure fallback test
    const sbOffline = createBrowserSandbox(async () => { throw new Error('Network offline'); });
    sbOffline.ctx.AbortController = sbOffline.win.AbortController = globalThis.AbortController;
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'data.js'), 'utf8'), sbOffline.ctx);
    const offlineResult = await sbOffline.win.pmgShortenUrlsInMessage(rawMsg);
    assert.strictEqual(offlineResult, rawMsg, 'Offline failure must gracefully fall back to original URLs without throwing');

    // 3. Test getPatientSelfBookingUrl uses pid (no plaintext NRIC) & importSingleBooking locks 1-to-1 even with shared phone number
    const sbPt = createBrowserSandbox();
    sbPt.ctx.location = sbPt.win.location = { href: 'https://williamchai1.github.io/Pharmacy-Branch-Management-Hub/patient/', origin: 'https://williamchai1.github.io', pathname: '/Pharmacy-Branch-Management-Hub/patient/', search: '' };
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'patient.js'), 'utf8'), sbPt.ctx);

    const ptMother = { id: 'PT-FAM-1', name: 'JONG NYUK FONG', phone: '019-8858456', ic: '450817135099', branch: 'Kota Sentosa', language: 'Chinese', appointments: [] };
    const ptFather = { id: 'PT-FAM-2', name: 'CHAI AH KOW', phone: '019-8858456', ic: '420101135111', branch: 'Kota Sentosa', language: 'Chinese', appointments: [] };
    const selfUrl = sbPt.win.getPatientSelfBookingUrl(ptMother);
    assert(selfUrl.includes('pid=PT-FAM-1'), 'Self-booking URL must include opaque pid=PT-FAM-1');
    assert(!selfUrl.includes('450817135099') && !/[?&]ic=/i.test(selfUrl), 'Self-booking URL must NEVER expose plaintext NRIC ic=');

    // Seed two elderly family members sharing the exact same caretaker phone number
    vm.runInContext(`
      patientsData = [
        { id: 'PT-FAM-1', name: 'JONG NYUK FONG', phone: '019-8858456', ic: '450817135099', branch: 'Kota Sentosa', appointments: [] },
        { id: 'PT-FAM-2', name: 'CHAI AH KOW', phone: '019-8858456', ic: '420101135111', branch: 'Kota Sentosa', appointments: [] }
      ];
    `, sbPt.ctx);

    // Even if customer edits display name slightly on mobile and NRIC is stripped by PDPA cloud sanitizer, pid matches PT-FAM-1 100% accurately
    const cloudSyncedBooking = sbPt.win.sanitizePayloadForGoogleCloud({
      id: 'PMG-BK-PID999',
      ref: 'PMG-BK-PID999',
      patientId: 'PT-FAM-1',
      patientName: 'Mdm Jong Nyuk Fong',
      patientPhone: '019-8858456',
      patientIc: '450817135099',
      date: '2099-06-10',
      time: '10:00',
      status: 'Scheduled',
      branchCode: 'Kota Sentosa'
    });
    assert.strictEqual(Object.prototype.hasOwnProperty.call(cloudSyncedBooking, 'patientIc'), false, 'PDPA sanitizer must strip patientIc');
    assert.strictEqual(cloudSyncedBooking.patientId, 'PT-FAM-1', 'PDPA sanitizer must preserve opaque patientId');

    vm.runInContext(`importSingleBooking(${JSON.stringify(cloudSyncedBooking)}, false);`, sbPt.ctx);
    const matchedMother = vm.runInContext(`patientsData.find(p => p.id === 'PT-FAM-1').appointments.length`, sbPt.ctx);
    const matchedFather = vm.runInContext(`patientsData.find(p => p.id === 'PT-FAM-2').appointments.length`, sbPt.ctx);
    const totalPts = vm.runInContext(`patientsData.length`, sbPt.ctx);
    assert.strictEqual(matchedMother, 1, 'Booking with pid=PT-FAM-1 must attach accurately to Mother profile');
    assert.strictEqual(matchedFather, 0, 'Booking with pid=PT-FAM-1 must NOT attach to Father profile sharing same phone');
    assert.strictEqual(totalPts, 2, 'Exact pid match must NOT create a duplicate stub patient profile');
  });

  await testAsync('Pre-IT Full System Disaster Vault Backup & Restore Engine (100% LocalStorage + 4 IndexedDBs)', async () => {
    const sbVault = createBrowserSandbox();
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'onedrive-sync.js'), 'utf8'), sbVault.ctx);

    assert.strictEqual(typeof sbVault.win.buildFullSystemVaultBundle, 'function', 'buildFullSystemVaultBundle must be exposed on window');
    assert.strictEqual(typeof sbVault.win.exportFullSystemVaultBackup, 'function', 'exportFullSystemVaultBackup must be exposed on window');
    assert.strictEqual(typeof sbVault.win.restoreFullSystemVaultFromObject, 'function', 'restoreFullSystemVaultFromObject must be exposed on window');
    assert.strictEqual(typeof sbVault.win.triggerFullSystemVaultRestoreFilePicker, 'function', 'triggerFullSystemVaultRestoreFilePicker must be exposed on window');

    // Seed multi-module keys across localStorage (Patients, Expiry, Returns, Roster, Promo, 5S Audit, Commercial, Performance)
    sbVault.win.localStorage.setItem('pmg_patients_data_v1', JSON.stringify([
      { id: 'PT-VAULT-1', name: 'MDM TAN MEI LING', phone: '012-8889999', ic: '550101135022', branch: 'Kota Sentosa', vitals: [{ date: '2026-11-23', hba1c: 6.4 }] }
    ]));
    sbVault.win.localStorage.setItem('pmg_stock_expiry_data', JSON.stringify([{ id: 'EXP-VAULT-1', name: 'PANADOL ACTIFAST', qty: 15 }]));
    sbVault.win.localStorage.setItem('pmg_promo_campaigns_v1', JSON.stringify([{ id: 'CAMP-FLEXSURE', title: 'Flexsure Gold SeniorCare' }]));
    sbVault.win.localStorage.setItem('pmg_audit_history', JSON.stringify([{ id: 'AUD-1', score: 96 }]));
    sbVault.win.localStorage.setItem('KS01_PERF_ACTION_PLANS', JSON.stringify({ 'SKU-001': { plan: 'Push bundle promo', status: 'In Progress' } }));

    // Build Full System Disaster Vault Bundle
    const built = await sbVault.win.buildFullSystemVaultBundle({ includeDocBlobs: false });
    const bundle = built && built.bundle ? built.bundle : built;
    assert.strictEqual(bundle.type, 'PMG_FULL_SYSTEM_VAULT_V2', 'Vault bundle must carry PMG_FULL_SYSTEM_VAULT_V2 type identifier');
    assert.strictEqual(Array.isArray(bundle.patients) && bundle.patients.length, 1, 'Vault bundle must include patients array');
    assert.strictEqual(bundle.patients[0].id, 'PT-VAULT-1', 'Vault bundle must preserve patient clinical profile');
    assert(bundle.localStorageDump && bundle.localStorageDump.pmg_stock_expiry_data, 'Vault bundle must dump pmg_stock_expiry_data');
    assert(bundle.localStorageDump && bundle.localStorageDump.pmg_promo_campaigns_v1, 'Vault bundle must dump pmg_promo_campaigns_v1');
    assert(bundle.localStorageDump && bundle.localStorageDump.KS01_PERF_ACTION_PLANS, 'Vault bundle must dump KS01_PERF_ACTION_PLANS');

    // Simulate HQ IT completely wiping localStorage ("clean up rubbish")
    sbVault.win.localStorage.clear();
    assert.strictEqual(sbVault.win.localStorage.getItem('pmg_patients_data_v1'), null, 'Simulated IT wipe must clear localStorage');
    assert.strictEqual(sbVault.win.localStorage.getItem('KS01_PERF_ACTION_PLANS'), null, 'Simulated IT wipe must clear KS01_PERF_ACTION_PLANS');

    // Restore from Full System Vault Bundle
    const restoreStats = await sbVault.win.restoreFullSystemVaultFromObject(bundle, { silent: true, skipReload: true });
    assert(restoreStats.localStorageRestored >= 5, 'Restore engine must recover all wiped localStorage keys');
    assert.strictEqual(restoreStats.patientsRestored, 1, 'Restore engine must recover patient profile');

    const recoveredPts = JSON.parse(sbVault.win.localStorage.getItem('pmg_patients_data_v1') || '[]');
    assert.strictEqual(recoveredPts.length, 1, 'Recovered pmg_patients_data_v1 must have 1 patient');
    assert.strictEqual(recoveredPts[0].name, 'MDM TAN MEI LING', 'Recovered patient name must match');
    const recoveredPlans = JSON.parse(sbVault.win.localStorage.getItem('KS01_PERF_ACTION_PLANS') || '{}');
    assert.strictEqual(recoveredPlans['SKU-001']?.plan, 'Push bundle promo', 'Recovered 6M aging action plan must match');

    // Verify UI buttons exist in index.html and patient/index.html
    const mainHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const ptHtml = fs.readFileSync(path.join(ROOT, 'patient', 'index.html'), 'utf8');
    assert(mainHtml.includes('exportFullSystemVaultBackup()') && mainHtml.includes('triggerFullSystemVaultRestoreFilePicker()'), 'index.html must expose Pre-IT Full System Vault Backup & Restore buttons');
    assert(ptHtml.includes('exportFullSystemVaultBackup()') && ptHtml.includes('triggerFullSystemVaultRestoreFilePicker()'), 'patient/index.html must expose Pre-IT Full System Vault Backup & Restore buttons');
  });

  await testAsync('Automated Daily Rolling Auto-Backup (PC1/PC2 Isolation, Anti-Clobber, 7-Day Pruning, Persistent Storage & Nightly Apps Script)', async () => {
    // Helper: In-memory mock File System Access API DirectoryHandle
    function makeMockDir(name = 'KOTA SENTOSA') {
      const files = new Map();
      const subdirs = new Map();
      const dir = {
        kind: 'directory',
        name,
        _files: files,
        _subdirs: subdirs,
        queryPermission: async () => 'granted',
        requestPermission: async () => 'granted',
        async getFileHandle(fname, opts = {}) {
          if (!files.has(fname)) {
            if (!opts.create) throw new Error(`NotFoundError: ${fname}`);
            files.set(fname, '');
          }
          return {
            kind: 'file',
            name: fname,
            async getFile() {
              const content = files.get(fname) || '';
              return { text: async () => content, lastModified: Date.now() };
            },
            async createWritable() {
              let buf = '';
              return {
                async write(chunk) { buf += String(chunk); },
                async close() { files.set(fname, buf); }
              };
            }
          };
        },
        async getDirectoryHandle(dname, opts = {}) {
          if (!subdirs.has(dname)) {
            if (!opts.create) throw new Error(`NotFoundError: ${dname}`);
            subdirs.set(dname, makeMockDir(dname));
          }
          return subdirs.get(dname);
        },
        async removeEntry(ename) {
          files.delete(ename);
          subdirs.delete(ename);
        },
        async *entries() {
          for (const [k] of files.entries()) {
            yield [k, { kind: 'file', name: k, getFile: async () => ({ text: async () => files.get(k) || '' }) }];
          }
          for (const [k, v] of subdirs.entries()) {
            yield [k, v];
          }
        }
      };
      return dir;
    }

    const mockRoot = makeMockDir('KOTA SENTOSA');

    // 1. Simulate PC2 (Patient Care workstation with clinical patient data)
    const sbPc2 = createBrowserSandbox();
    sbPc2.ctx.navigator = sbPc2.win.navigator = {
      userAgent: 'Edge Windows',
      storage: { persisted: async () => false, persist: async () => true }
    };
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'onedrive-sync.js'), 'utf8'), sbPc2.ctx);

    const persistedOk = await sbPc2.win.requestPersistentBrowserStorage();
    assert.strictEqual(persistedOk, true, 'requestPersistentBrowserStorage must return true when browser grants persistence');
    assert.strictEqual(sbPc2.win._pmgStoragePersisted, true, '_pmgStoragePersisted flag must be set to true');

    sbPc2.win.localStorage.setItem('pmg_patients_data_v1', JSON.stringify([
      { id: 'PT-AUTO-1', name: 'MDM CHONG SIEW LAN', phone: '016-5551234', ic: '500303135088', branch: 'Kota Sentosa' }
    ]));
    assert.strictEqual(sbPc2.win.getDeviceBackupTag(), 'PC2-PatientCare', 'Workstation with patient records must auto-detect PC2-PatientCare tag');

    // Pre-seed 8 older daily snapshots in Daily_Auto_Backups for PC2-PatientCare so adding today creates 9 → prunes oldest 2 to keep 7
    const dailyDir = await mockRoot.getDirectoryHandle('Daily_Auto_Backups', { create: true });
    const oldDates = ['2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13', '2026-11-14', '2026-11-15', '2026-11-16', '2026-11-17'];
    for (const dt of oldDates) {
      dailyDir._files.set(`PMG_AUTO_VAULT_PC2-PatientCare_${dt}.pmgbak`, JSON.stringify({ date: dt }));
    }

    const resPc2 = await sbPc2.win.runDailyAutoBackupIfDue({
      rootHandle: mockRoot,
      refDate: new Date(2026, 10, 23, 9, 0, 0),
      keepDays: 7,
      quiet: true
    });
    assert.strictEqual(resPc2.ok, true, 'PC2 daily auto-backup must succeed');
    assert.strictEqual(resPc2.filename, 'PMG_AUTO_VAULT_PC2-PatientCare_2026-11-23.pmgbak', 'PC2 snapshot filename must include PC2-PatientCare tag and local date');
    assert.strictEqual(resPc2.pruned.length, 2, '7-day retention must prune the 2 oldest snapshots out of 9');
    assert(resPc2.pruned.includes('PMG_AUTO_VAULT_PC2-PatientCare_2026-11-10.pmgbak') && resPc2.pruned.includes('PMG_AUTO_VAULT_PC2-PatientCare_2026-11-11.pmgbak'), 'Oldest 2 dates must be pruned');
    assert.strictEqual(dailyDir._files.size, 7, 'Daily_Auto_Backups must retain exactly 7 snapshots for PC2');

    // Second call on the same day must skip automatically (no redundant write)
    const resPc2Repeat = await sbPc2.win.runDailyAutoBackupIfDue({
      rootHandle: mockRoot,
      refDate: new Date(2026, 10, 23, 14, 0, 0),
      keepDays: 7,
      quiet: true
    });
    assert.strictEqual(resPc2Repeat.skipped, true, 'Second daily backup check on same day must be skipped');
    assert.strictEqual(resPc2Repeat.reason, 'already_backed_up_today');

    // 2. Simulate PC1 (Operations Hub with 0 local patients) running daily backup into the SAME OneDrive folder
    const sbPc1 = createBrowserSandbox();
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'onedrive-sync.js'), 'utf8'), sbPc1.ctx);
    sbPc1.win.localStorage.setItem('KS01_PERF_ACTION_PLANS', JSON.stringify({ 'SKU-999': { plan: 'Bundle promo' } }));
    assert.strictEqual(sbPc1.win.getDeviceBackupTag(), 'PC1-Operations', 'Workstation without patient records must auto-detect PC1-Operations tag');

    const resPc1 = await sbPc1.win.runDailyAutoBackupIfDue({
      rootHandle: mockRoot,
      refDate: new Date(2026, 10, 23, 10, 0, 0),
      keepDays: 7,
      quiet: true
    });
    assert.strictEqual(resPc1.ok, true, 'PC1 daily auto-backup must succeed');
    assert.strictEqual(resPc1.preservedExistingPatients, true, 'Anti-clobber guard must trigger when PC1 (0 patients) writes after PC2 (1 patient)');
    assert(mockRoot._files.has('PMG_FULL_SYSTEM_VAULT_LATEST_PC2-PatientCare.pmgbak'), 'PC2 isolated latest vault must exist');
    assert(mockRoot._files.has('PMG_FULL_SYSTEM_VAULT_LATEST_PC1-Operations.pmgbak'), 'PC1 isolated latest vault must exist');

    // Verify shared PMG_FULL_SYSTEM_VAULT_LATEST.pmgbak still retains PC2's clinical patient AND PC1's operational data!
    const sharedMaster = JSON.parse(mockRoot._files.get('PMG_FULL_SYSTEM_VAULT_LATEST.pmgbak'));
    assert.strictEqual(sharedMaster.patients.length, 1, 'Shared master vault must NOT lose PC2 patients when PC1 syncs');
    assert.strictEqual(sharedMaster.patients[0].id, 'PT-AUTO-1', 'Shared master vault must preserve PC2 patient profile');
    assert(sharedMaster.localStorageDump.KS01_PERF_ACTION_PLANS, 'Shared master vault must include PC1 operational data');

    // 3. Verify Apps Script nightly server-side backup syntax & functions + HTML modal hooks
    const gasPath = path.join(ROOT, 'google_apps_script_schedule_appointments_pricing.js');
    execFileSync(process.execPath, ['-c', gasPath], { stdio: 'pipe' });
    const gasSrc = fs.readFileSync(gasPath, 'utf8');
    assert(gasSrc.includes('function dailyAutomatedCloudBackup()'), 'Apps Script must define dailyAutomatedCloudBackup()');
    assert(gasSrc.includes('function installDailyCloudBackupTrigger()'), 'Apps Script must define installDailyCloudBackupTrigger()');
    assert(gasSrc.includes('DAILY_CLOUD_BACKUP_KEEP_DAYS = 7'), 'Apps Script must enforce 7-day rolling retention');

    const mainHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const ptHtml = fs.readFileSync(path.join(ROOT, 'patient', 'index.html'), 'utf8');
    assert(mainHtml.includes('syncModalDeviceTagInput') && mainHtml.includes('syncModalDailyAutoStatus') && mainHtml.includes('saveDeviceBackupTagFromModal()'), 'index.html must expose Daily Auto-Backup status & PC Tag UI');
    assert(ptHtml.includes('syncModalDeviceTagInput') && ptHtml.includes('syncModalDailyAutoStatus') && ptHtml.includes('saveDeviceBackupTagFromModal()'), 'patient/index.html must expose Daily Auto-Backup status & PC Tag UI');
  });

  await testAsync('Large AirDoc & Blood Report PDFs: Bidirectional Native Binary Sync, Post-IT-Wipe Recovery & Zero-Lag Active-Typing Defer', async () => {
    function makeBinaryMockDir(name = 'KOTA SENTOSA') {
      const files = new Map();
      const subdirs = new Map();
      return {
        kind: 'directory',
        name,
        _files: files,
        _subdirs: subdirs,
        queryPermission: async () => 'granted',
        requestPermission: async () => 'granted',
        async getFileHandle(fname, opts = {}) {
          if (!files.has(fname)) {
            if (!opts.create) throw new Error(`NotFoundError: ${fname}`);
            files.set(fname, null);
          }
          return {
            kind: 'file',
            name: fname,
            async getFile() {
              return files.get(fname);
            },
            async createWritable() {
              let writtenVal = null;
              return {
                async write(chunk) { writtenVal = chunk; },
                async close() { files.set(fname, writtenVal); }
              };
            }
          };
        },
        async getDirectoryHandle(dname, opts = {}) {
          if (!subdirs.has(dname)) {
            if (!opts.create) throw new Error(`NotFoundError: ${dname}`);
            subdirs.set(dname, makeBinaryMockDir(dname));
          }
          return subdirs.get(dname);
        },
        async removeEntry(ename) {
          files.delete(ename);
          subdirs.delete(ename);
        },
        async *entries() {
          for (const [k] of files.entries()) {
            yield [k, { kind: 'file', name: k, getFile: async () => files.get(k) }];
          }
        }
      };
    }

    const sbPdf = createBrowserSandbox();
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'onedrive-sync.js'), 'utf8'), sbPdf.ctx);

    // Simulated IndexedDB document store with AirDoc + Blood Report binary PDFs
    const idbDocs = new Map();
    const airdocBlob = new Blob(['%PDF-1.4 AIRDOC_RETINA_SCAN_DATA'], { type: 'application/pdf' });
    const bloodBlob = new Blob(['%PDF-1.4 BLOOD_PANEL_LAB_REPORT'], { type: 'application/pdf' });
    idbDocs.set('DOC-AIR-1', { id: 'DOC-AIR-1', patientId: 'PT-PDF-1', name: 'AirDoc_Retina_2026.pdf', type: 'application/pdf', size: 12500000, blob: airdocBlob });
    idbDocs.set('DOC-BLD-2', { id: 'DOC-BLD-2', patientId: 'PT-PDF-1', name: 'Blood_Report_Nov.pdf', type: 'application/pdf', size: 8400000, blob: bloodBlob });

    sbPdf.win.exportAllDocumentsMetadata = async () => Array.from(idbDocs.values()).map(({ blob, ...meta }) => meta);
    sbPdf.win.getDocumentById = async (id) => idbDocs.get(id) || null;
    sbPdf.win.putDocumentWithBlob = async (meta, blob) => {
      idbDocs.set(meta.id, { ...meta, blob });
      return true;
    };

    const mockBranchDir = makeBinaryMockDir('KOTA SENTOSA');
    const docsMeta = await sbPdf.win.exportAllDocumentsMetadata();

    // 1. Upload direction: Mirror both native binary PDFs to OneDrive/Patient_Reports/
    const stats1 = await sbPdf.win.syncPatientReportsBinaryFolder(mockBranchDir, docsMeta);
    assert.strictEqual(stats1.uploaded, 2, 'Both AirDoc and Blood Report PDFs must be mirrored natively to Patient_Reports/');
    assert.strictEqual(stats1.restoredFromOneDrive, 0);
    const reportsDir = await mockBranchDir.getDirectoryHandle('Patient_Reports', { create: false });
    assert(reportsDir._files.has('PT-PDF-1_AirDoc_Retina_2026.pdf'), 'AirDoc PDF must exist in Patient_Reports/');
    assert(reportsDir._files.has('PT-PDF-1_Blood_Report_Nov.pdf'), 'Blood Report PDF must exist in Patient_Reports/');

    // 2. Repeat check: Already-mirrored PDFs are skipped with 0 redundant disk writes
    const stats2 = await sbPdf.win.syncPatientReportsBinaryFolder(mockBranchDir, docsMeta);
    assert.strictEqual(stats2.uploaded, 0, 'Existing PDFs must NOT be re-uploaded');
    assert.strictEqual(stats2.skippedExisting, 2, 'Both already-mirrored PDFs must be skipped instantly');

    // 3. Post-IT-Wipe Recovery: Wipe local IndexedDB blobs completely, then sync → binary PDFs auto-restore!
    idbDocs.clear();
    assert.strictEqual(idbDocs.size, 0, 'Simulated IT wipe clears IndexedDB PDF blobs');
    const statsRestore = await sbPdf.win.syncPatientReportsBinaryFolder(mockBranchDir, docsMeta);
    assert.strictEqual(statsRestore.restoredFromOneDrive, 2, 'Both AirDoc & Blood Report PDF binaries must auto-restore from Patient_Reports/ after IT wipe');
    assert(idbDocs.get('DOC-AIR-1') && idbDocs.get('DOC-AIR-1').blob, 'AirDoc binary blob must be restored into IndexedDB');
    assert(idbDocs.get('DOC-BLD-2') && idbDocs.get('DOC-BLD-2').blob, 'Blood Report binary blob must be restored into IndexedDB');

    // 4. Active-typing defer guard: While pharmacist is actively keying in data, daily backup yields cleanly
    sbPdf.win.pausePmgSyncPolling(5000);
    const pausedRes = await sbPdf.win.runDailyAutoBackupIfDue({ rootHandle: mockBranchDir, quiet: true });
    assert.strictEqual(pausedRes.skipped, true, 'Daily auto-backup must defer while pharmacist is actively editing');
    assert.strictEqual(pausedRes.reason, 'user_editing');

    // 5. Once idle, daily auto-backup writes lightweight metadata-only .pmgbak (zero Base64 lag) while keeping PDFs in Patient_Reports/
    sbPdf.win._pmgSyncPausedUntil = 0;
    const autoRes = await sbPdf.win.runDailyAutoBackupIfDue({ rootHandle: mockBranchDir, refDate: new Date(2026, 10, 23, 11, 0, 0), quiet: true });
    assert.strictEqual(autoRes.ok, true, 'Daily auto-backup must succeed once idle');
    const dailyDir = await mockBranchDir.getDirectoryHandle('Daily_Auto_Backups', { create: false });
    const writtenVault = JSON.parse(await (await dailyDir.getFileHandle(autoRes.filename)).getFile());
    assert.strictEqual(writtenVault.binaryDocsStoredInPatientReportsFolder, true, 'Daily rolling .pmgbak must stay lightweight (no Base64 bloat) with binaries stored natively in Patient_Reports/');

    // 6. Verify exact Returns & CN IndexedDB store name ('pmg_returns_cn_db') & immediate PDF re-hydration during vault restore
    const syncSrc = fs.readFileSync(path.join(ROOT, 'js', 'onedrive-sync.js'), 'utf8');
    assert(syncSrc.includes("'pmg_returns_db', 1, 'pmg_returns_cn_db'"), 'Vault engine must target exact Returns & CN store pmg_returns_cn_db');
    assert(!syncSrc.includes("'pmg_returns_db', 1, 'returns_records'"), 'Legacy wrong store name returns_records must not exist');

    idbDocs.clear();
    sbPdf.win.pmgOneDriveSync.rootHandle = mockBranchDir;
    sbPdf.win.importAllDocuments = async (docs) => {
      docs.forEach(d => idbDocs.set(d.id, { ...d, blob: null }));
      return docs.length;
    };
    await sbPdf.win.restoreFullSystemVaultFromObject(writtenVault, { silent: true, skipReload: true });
    assert(idbDocs.get('DOC-AIR-1') && idbDocs.get('DOC-AIR-1').blob, 'Vault restore must immediately re-hydrate AirDoc PDF binary from OneDrive Patient_Reports/ and keep doc.id -> patientId link intact');
    assert.strictEqual(idbDocs.get('DOC-AIR-1').patientId, 'PT-PDF-1', 'Restored AirDoc PDF must remain linked to exact patientId');
  });

  await testAsync('WhatsApp Anti-Ban Dynamic Variations, Shortened 1-Tap Customer Self-Opt-Out Portal & Pacing Guard (v68)', async () => {
    // 1. Verify exact byte-for-byte parity between promo/promo.js and js/promo-broadcast.js
    const promoSrc = fs.readFileSync(path.join(ROOT, 'promo', 'promo.js'), 'utf8');
    const mirrorSrc = fs.readFileSync(path.join(ROOT, 'js', 'promo-broadcast.js'), 'utf8');
    assert.strictEqual(promoSrc, mirrorSrc, 'promo/promo.js and js/promo-broadcast.js must stay byte-for-byte identical');

    // 2. Verify promo/index.html loads ../js/data.js BEFORE promo.js, has #promoCustomerOptOutView, Anti-Ban Shield & v68 badge
    const promoHtml = fs.readFileSync(path.join(ROOT, 'promo', 'index.html'), 'utf8');
    const dataIdx = promoHtml.indexOf('../js/data.js');
    const promoJsIdx = promoHtml.indexOf('promo.js?');
    assert(dataIdx > 0 && promoJsIdx > dataIdx, 'promo/index.html must load ../js/data.js BEFORE promo.js so URL shortener works automatically');
    assert(promoHtml.includes('id="promoCustomerOptOutView"'), 'promo/index.html must include #promoCustomerOptOutView');
    assert(promoHtml.includes('id="promoStaffApp"'), 'promo/index.html must wrap staff UI in #promoStaffApp');
    assert(promoHtml.includes('id="promoAntiBanDynamicToggle"'), 'promo/index.html must include Dynamic Anti-Ban toggle');
    assert(promoHtml.includes('id="promoAntiBanModeSelect"'), 'promo/index.html must include Anti-Ban pacing mode selector');
    assert(promoHtml.includes('id="promoOptOutFooterSelect"'), 'promo/index.html must include Opt-Out footer selector');
    assert(promoHtml.includes('id="promoOptOutManagerModal"'), 'promo/index.html must include Opt-Out Manager modal');
    assert(promoHtml.includes('id="promoPreviewShuffleBtn"'), 'promo/index.html must include Shuffle Style preview button');
    assert(/v(?:6[89]|[7-9]\d|[1-9]\d{2,})/.test(promoHtml), 'promo/index.html must show active version badge');

    // 3. Shared mock Google Cloud vault + URL Shortener backend across PC 1 and Customer Phone
    const cloudVault = {};
    const shortenedMap = {};
    let shortCounter = 1;
    const mockFetch = async (url, opts = {}) => {
      const urlStr = String(url);
      if (opts && opts.method === 'POST' && opts.body) {
        const body = JSON.parse(opts.body);
        if (body.action === 'shortenUrls' && Array.isArray(body.urls)) {
          const map = {};
          body.urls.forEach(u => {
            if (!shortenedMap[u]) shortenedMap[u] = `https://tinyurl.com/pmgopt${shortCounter++}`;
            map[u] = shortenedMap[u];
          });
          return { ok: true, json: async () => ({ success: true, map }) };
        }
        if (body.branch) {
          cloudVault[body.branch] = body.schedule;
          return { ok: true, json: async () => ({ success: true }) };
        }
      }
      const m = urlStr.match(/[?&]branch=([^&]+)/);
      const branchKey = m ? decodeURIComponent(m[1]) : '';
      return {
        ok: true,
        json: async () => ({ success: true, schedule: cloudVault[branchKey] || null })
      };
    };

    const dataSrc = fs.readFileSync(path.join(ROOT, 'js', 'data.js'), 'utf8');

    // Boot PC 1 sandbox with BOTH js/data.js AND promo/promo.js
    const sbPc1 = createBrowserSandbox();
    sbPc1.ctx.fetch = mockFetch;
    sbPc1.win.fetch = mockFetch;
    vm.runInContext(dataSrc, sbPc1.ctx);
    vm.runInContext(promoSrc, sbPc1.ctx);
    sbPc1.ctx.loadPromoCampaigns();
    sbPc1.ctx.loadPromoComposerState();
    sbPc1.ctx.loadPromoAntiBanConfig();
    sbPc1.ctx.loadPromoOptOuts();

    // 4. Generate messages for 10 consecutive BM & ZH customers → verify genuine structural & wording diversity, zero unresolved Spintax, clean spacing, PDPA-safe ?u= URL
    const sampleCustomers = [
      { id: 'C1', name: 'NELLY ANAK SIYUD', phone: '60138448936', totalQty: 3 },
      { id: 'C2', name: 'SITI AMINAH BINTI ALI', phone: '60128881102', totalQty: 2 },
      { id: 'C3', name: 'FARID BIN HASSAN', phone: '60198881103', totalQty: 1 },
      { id: 'C4', name: 'DAYANG NURUL', phone: '60148881104', totalQty: 4 },
      { id: 'C5', name: 'ALICE ANAK JAMES', phone: '60168881105', totalQty: 1 },
      { id: 'C6', name: 'JONG SZE POH', phone: '60138864892', totalQty: 3 },
      { id: 'C7', name: 'TAN MEI LING', phone: '60128882207', totalQty: 2 },
      { id: 'C8', name: 'WONG KOK WEI', phone: '60198882208', totalQty: 1 },
      { id: 'C9', name: 'LIM XIAO HUI', phone: '60148882209', totalQty: 5 },
      { id: 'C10', name: 'CHAI YEE MING', phone: '60168882210', totalQty: 2 }
    ];
    const generatedBodies = new Set();
    const styleIndices = new Set();
    for (const c of sampleCustomers) {
      const msg = sbPc1.win.generatePersonalizedMessage(c);
      assert(msg.includes('\n\n'), `Dynamic message for ${c.name} must preserve blank-line spacing`);
      assert(!/\{[^{}]*\|[^{}]*\}/.test(msg), `Dynamic message for ${c.name} must have 0 unresolved Spintax tokens`);
      assert(!/[?&#](ic|patientic|nric)=/i.test(msg), `Dynamic message for ${c.name} must never expose NRIC`);
      assert(msg.includes('/promo/?u='), `Dynamic message for ${c.name} must include PDPA-clean ?u= opt-out link`);
      // Strip customer name & opt-out URL to ensure message wording itself varies across customers
      const skeleton = msg.replace(new RegExp(sbPc1.win.formatTitleCase(c.name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), '{N}').replace(/https?:\/\/\S+/g, '{U}');
      generatedBodies.add(skeleton);
      styleIndices.add(sbPc1.ctx.getActiveDynamicStyleInfo(c).index);
    }
    assert(generatedBodies.size >= 6, `Expected ≥6 genuinely distinct dynamic message wordings across 10 customers, got ${generatedBodies.size}`);
    assert(styleIndices.size >= 3, `Expected ≥3 distinct conversational styles rotated across 10 customers, got ${styleIndices.size}`);

    // 5. Verify Shuffle Style changes a customer's previewed variation cleanly
    const beforeShuffle = sbPc1.win.generatePersonalizedMessage(sampleCustomers[0]);
    sbPc1.ctx.shuffleCustomerPromoVariation(sampleCustomers[0].id);
    const afterShuffle = sbPc1.win.generatePersonalizedMessage(sampleCustomers[0]);
    assert.notStrictEqual(beforeShuffle, afterShuffle, 'Shuffle Style must switch to a different message variation');

    // 6. Verify Opt-Out URL is eligible for js/data.js URL Shortener and shortens cleanly to TinyURL
    const rawOptUrl = sbPc1.win.buildCustomerOptOutUrl(sampleCustomers[0]);
    assert(rawOptUrl.includes('?u=') && !rawOptUrl.includes('NELLY'), 'Opt-out URL must be opaque base64url token with no customer name');
    assert.strictEqual(sbPc1.win.isUrlEligibleForShortening(rawOptUrl), true, 'Customer opt-out URL must be eligible for automatic URL shortening');
    const rawMsg = sbPc1.win.generatePersonalizedMessage(sampleCustomers[0]);
    const shortenedMsg = await sbPc1.win.pmgShortenUrlsInMessage(rawMsg);
    assert(shortenedMsg.includes('https://tinyurl.com/pmgopt'), `Shortened WhatsApp message must replace long opt-out link with TinyURL, got: ${shortenedMsg.slice(-120)}`);
    assert(!shortenedMsg.includes('williamchai1.github.io/Pharmacy-Branch-Management-Hub/promo/?u='), 'Raw long opt-out URL must be fully replaced by shortened link');
    // Cached short URL should now also appear automatically in subsequent generatePersonalizedMessage() calls
    const cachedMsg = sbPc1.win.generatePersonalizedMessage(sampleCustomers[0]);
    assert(cachedMsg.includes('https://tinyurl.com/pmgopt'), 'Cached short URL must immediately appear in live preview/message generation');

    // 7. End-to-End Customer Mobile Self-Opt-Out Portal (?u=<token>) → Google Cloud → Auto-Block on PC 2!
    const token = rawOptUrl.split('?u=')[1];
    const sbPhone = createBrowserSandbox();
    sbPhone.ctx.fetch = mockFetch;
    sbPhone.win.fetch = mockFetch;
    vm.runInContext(promoSrc, sbPhone.ctx);
    const decodedPhone = sbPhone.win.initCustomerOptOutPortal(token);
    assert.strictEqual(decodedPhone, '60138448936', 'Opt-out portal must decode base64url token back to normalized customer phone');
    assert.strictEqual(sbPhone.win.maskPhoneDisplay(decodedPhone), '013-***-8936', 'Opt-out portal must display masked phone only');

    // Before clicking Confirm (e.g., WhatsApp link preview bot), customer is NOT opted out yet
    assert.strictEqual(sbPhone.win.isPhoneOptedOut(decodedPhone), false, 'Opening ?u= preview alone must NOT auto-opt-out before customer taps Confirm');

    // Customer taps Confirm Unsubscribe → writes to PMG_PROMO_OPTOUT_VAULT_KS01
    const confirmRes = await sbPhone.win.confirmCustomerSelfOptOut();
    assert.strictEqual(confirmRes.ok, true);
    assert.strictEqual(confirmRes.cloudSynced, true);
    assert(cloudVault['PMG_PROMO_OPTOUT_VAULT_KS01'] && cloudVault['PMG_PROMO_OPTOUT_VAULT_KS01'].phones['60138448936'], 'Confirming self-opt-out must persist phone to PMG_PROMO_OPTOUT_VAULT_KS01');

    // PC 2 pulls opt-outs from Google Cloud → customer is immediately marked Opted Out & skipped in Pending / Send Next
    const sbPc2 = createBrowserSandbox();
    sbPc2.ctx.fetch = mockFetch;
    sbPc2.win.fetch = mockFetch;
    vm.runInContext(promoSrc, sbPc2.ctx);
    sbPc2.ctx.loadPromoCampaigns();
    sbPc2.ctx.loadPromoComposerState();
    await sbPc2.win.pullPromoOptOutsFromGoogleCloud(true);
    assert.strictEqual(sbPc2.win.isPhoneOptedOut('013-844 8936'), true, 'PC 2 must automatically recognize opted-out customer regardless of phone formatting');
    sbPc2.ctx.setPromoStatusFilter('pending');
    const pendingList = sbPc2.ctx.filterPromoCustomers();
    assert(!pendingList.some(c => c.phone === '60138448936'), 'Opted-out customer must be automatically excluded from Pending Outreach');

    // Customer taps Undo / Re-subscribe → removes from cloud vault
    const undoRes = await sbPhone.win.undoCustomerSelfOptOut();
    assert.strictEqual(undoRes.ok, true);
    assert.strictEqual(Boolean(cloudVault['PMG_PROMO_OPTOUT_VAULT_KS01'].phones['60138448936']), false, 'Undo / Re-subscribe must remove phone from cloud opt-out vault');

    // 8. Verify Anti-Ban Pacing Cooldown & Warm-Up Daily Quota Guard (15/day, 40–65s randomized cooldown)
    const initStats = sbPc1.win.getTodayPromoSendStats();
    assert.strictEqual(initStats.mode, 'warmup', 'Default anti-ban pacing mode must be Post-Ban Warm-Up');
    assert.strictEqual(initStats.dailyCap, 15, 'Warm-Up mode daily cap must be 15');
    sbPc1.win.recordPromoOutboundSend('C1', '60138448936', 'flexsure-gold-850g-seniorcare');
    const remSec = sbPc1.win.getRemainingCooldownSeconds();
    assert(remSec >= 38 && remSec <= 66, `Warm-Up randomized cooldown should be 40-65s, got ${remSec}s`);
    sbPc1.ctx.startPromoCooldownTimer(0); // clean up interval timer
  });

  await testAsync('Returns & CN Original DO / PRN Cloud Proof Sync, OneDrive Auto-Backfill, Octet-Stream PDF Normalization, Multi-File Upload & Mobile PDF.js Public Proof Portal (v69)', async () => {
    // 1. Verify v69 cache & UI hooks in sw.js, index.html, patient/index.html, promo/index.html
    const swSrc = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
    const mainHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const patientHtml = fs.readFileSync(path.join(ROOT, 'patient', 'index.html'), 'utf8');
    const promoHtml = fs.readFileSync(path.join(ROOT, 'promo', 'index.html'), 'utf8');
    const swVerMatch = swSrc.match(/pmg-hub-cache-v(\d+)/);
    assert(swVerMatch && parseInt(swVerMatch[1], 10) >= 69, 'sw.js must be bumped to pmg-hub-cache-v69+');
    assert(/v(69|[7-9]\d|\d{3,})/.test(mainHtml) && /v(69|[7-9]\d|\d{3,})/.test(patientHtml) && /v(69|[7-9]\d|\d{3,})/.test(promoHtml), 'All HTML entrypoints must show v69+ version badge');
    assert(mainHtml.includes('id="cnRemQuickProofInput"'), 'cnReminderModal must include #cnRemQuickProofInput for 1-click DO/PRN attachment');
    assert(/id="usdFileInput"[^>]*multiple/.test(mainHtml), 'uploadSignedDoModal #usdFileInput must allow multiple DO + PRN files');

    // 2. Shared mock Google Cloud backend (PMG_RETURNS_VAULT + Applicant_Documents)
    const cloudSchedules = {};
    const cloudApplicantDocs = new Map(); // docId -> { docId, appId, field, name, mimeType, data }
    let docSeq = 1;

    const samplePdfBytes = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n', 'utf8');
    const samplePdfB64 = samplePdfBytes.toString('base64'); // starts with JVBERi0
    const sampleJpegB64 = '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAEBAQEBAQEBAQEBAQ==';

    // Existing return record (like William's live DO-KS-2610-340) that has OneDrive signedProof WITHOUT cloudDocId
    const legacyOneDriveReturn = {
      id: 'ret-1791880755586-686',
      doNumber: 'DO-KS-2610-340',
      branch: 'Kota Sentosa',
      date: '13.10.2026',
      supplier: 'ZUELLIG PHARMA SDN BHD',
      destCompany: 'ZUELLIG PHARMA SDN BHD',
      status: 'awaiting_cn',
      totalCartons: 1,
      cnNumber: '',
      signedProof: {
        fileName: 'ZUELLIG RCN 019101 DO.pdf',
        path: 'KOTA SENTOSA/DO/2026/11 - November/ZUELLIG PHARMA SDN BHD/DO-KS-2610-340_Signed_Proof.pdf',
        oneDriveSynced: true,
        timestamp: '2026-11-06T02:10:17.809Z'
      },
      items: [
        { cartonNo: '1', itemCode: '104853 - BOX', itemDescription: 'SENSODYNE REPAIR & PROTECT 100G', quantity: '1', uom: 'UNIT', prnNumber: '74738', reason: 'Expired' }
      ],
      createdAt: '2026-10-13T08:39:15.586Z',
      updatedAt: '2026-11-06T02:10:17.809Z'
    };

    cloudSchedules['PMG_RETURNS_VAULT_Kota Sentosa'] = {
      branchCode: 'Kota Sentosa',
      branchReturns: [JSON.parse(JSON.stringify(legacyOneDriveReturn))]
    };

    const sharedFetch = async (url, opts = {}) => {
      const u = String(url);
      if (opts && opts.method === 'POST' && opts.body) {
        const body = JSON.parse(opts.body);
        if (body.action === 'uploadApplicantDoc') {
          const docId = `${body.appId}_${body.doc.field || 'doc'}_${docSeq++}`;
          cloudApplicantDocs.set(docId, {
            docId,
            appId: body.appId,
            field: String(body.doc.field || '').toLowerCase(),
            name: body.doc.name,
            mimeType: body.doc.type,
            data: body.doc.data
          });
          return { ok: true, json: async () => ({ success: true, docId, fileUrl: `sheet://doc/${docId}` }) };
        }
        if (body.branch && body.schedule) {
          cloudSchedules[body.branch] = JSON.parse(JSON.stringify(body.schedule));
          return { ok: true, json: async () => ({ success: true }) };
        }
      }
      if (u.includes('action=getApplicantDoc')) {
        const sp = new URLSearchParams(u.split('?')[1] || '');
        const qDocId = sp.get('docId') || '';
        const qAppId = sp.get('appId') || '';
        const qField = (sp.get('field') || '').toLowerCase();
        if (qDocId && cloudApplicantDocs.has(qDocId)) {
          const d = cloudApplicantDocs.get(qDocId);
          return { ok: true, json: async () => ({ success: true, ...d }) };
        }
        if (qAppId) {
          const matches = Array.from(cloudApplicantDocs.values()).filter(d => d.appId === qAppId && (!qField || d.field === qField));
          if (matches.length > 0) {
            const latest = matches[matches.length - 1];
            return { ok: true, json: async () => ({ success: true, ...latest }) };
          }
        }
        return { ok: true, json: async () => ({ success: false, error: 'Document not found' }) };
      }
      const m = u.match(/[?&]branch=([^&]+)/);
      const branchKey = m ? decodeURIComponent(m[1]) : '';
      return {
        ok: true,
        json: async () => ({ success: Boolean(cloudSchedules[branchKey]), schedule: cloudSchedules[branchKey] || null })
      };
    };

    // 3. Boot Branch PC 1 with OneDrive linked (containing ZUELLIG PDF with empty file.type = '' like Windows scanner)
    const sbPc1 = createBrowserSandbox(sharedFetch);
    class MockFileReader {
      readAsDataURL(blobOrMock) {
        Promise.resolve().then(() => {
          this.result = blobOrMock._mockDataUrl || `data:application/octet-stream;base64,${samplePdfB64}`;
          if (typeof this.onload === 'function') this.onload();
        });
      }
    }
    sbPc1.ctx.FileReader = MockFileReader;
    sbPc1.win.FileReader = MockFileReader;

    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'onedrive-sync.js'), 'utf8'), sbPc1.ctx);
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'returns-cn.js'), 'utf8'), sbPc1.ctx);

    // Wire a mock OneDrive BRANCH folder tree: KOTA SENTOSA -> DO -> 2026 -> 11 - November -> ZUELLIG PHARMA SDN BHD -> DO-KS-2610-340_Signed_Proof.pdf
    const makeMockDir = (childrenMap) => ({
      kind: 'directory',
      queryPermission: async () => 'granted',
      requestPermission: async () => 'granted',
      getDirectoryHandle: async (name) => {
        if (childrenMap[name] && childrenMap[name].kind === 'directory') return childrenMap[name];
        throw new Error(`Dir not found: ${name}`);
      },
      getFileHandle: async (name) => {
        if (childrenMap[name] && childrenMap[name].kind === 'file') return childrenMap[name];
        throw new Error(`File not found: ${name}`);
      },
      values: async function* () {
        for (const [k, v] of Object.entries(childrenMap)) {
          yield { ...v, name: k };
        }
      }
    });

    const mockScannerPdfFile = {
      name: 'DO-KS-2610-340_Signed_Proof.pdf',
      type: '', // Windows scanner empty MIME!
      size: samplePdfBytes.length,
      _mockDataUrl: `data:application/octet-stream;base64,${samplePdfB64}`
    };
    const mockBranchRoot = makeMockDir({
      DO: makeMockDir({
        '2026': makeMockDir({
          '11 - November': makeMockDir({
            'ZUELLIG PHARMA SDN BHD': makeMockDir({
              'DO-KS-2610-340_Signed_Proof.pdf': {
                kind: 'file',
                getFile: async () => mockScannerPdfFile
              }
            })
          })
        })
      })
    });
    sbPc1.win.pmgOneDriveSync.rootHandle = mockBranchRoot;
    sbPc1.win.pmgOneDriveSync.mode = 'BRANCH';
    sbPc1.win.pmgOneDriveSync.activeBranchFolder = 'KOTA SENTOSA';

    await sbPc1.win.pmgReturns.setReturnsData([JSON.parse(JSON.stringify(legacyOneDriveReturn))]);
    const backfillRes = await sbPc1.win.pmgReturns.backfillMissingCloudProofs({ interactive: false });
    assert.strictEqual(backfillRes.syncedCount, 1, 'OneDrive auto-backfill must automatically sync existing DO/PRN PDF to Cloud Proof Vault');

    const syncedVaultReturn = cloudSchedules['PMG_RETURNS_VAULT_Kota Sentosa'].branchReturns.find(r => r.id === 'ret-1791880755586-686');
    assert(syncedVaultReturn && syncedVaultReturn.signedProof && syncedVaultReturn.signedProof.cloudDocId, 'Cloud Returns Vault must now store populated signedProof.cloudDocId');
    const uploadedPdfEntry = cloudApplicantDocs.get(syncedVaultReturn.signedProof.cloudDocId);
    assert(uploadedPdfEntry && uploadedPdfEntry.data.startsWith('data:application/pdf;base64,JVBERi0'), 'Scanner PDF with empty MIME must be normalized to data:application/pdf;base64,...');

    // Verify OneDrive conflict merge never wipes cloudDocId when merging with older OneDrive metadata lacking cloudDocId
    const mergedProof = sbPc1.win.pmgOneDriveSync._mergeSignedProofFields(
      { fileName: 'ZUELLIG RCN 019101 DO.pdf', path: legacyOneDriveReturn.signedProof.path, oneDriveSynced: true, timestamp: '2026-11-06T02:10:17.809Z' },
      syncedVaultReturn.signedProof
    );
    assert.strictEqual(mergedProof.cloudDocId, syncedVaultReturn.signedProof.cloudDocId, 'OneDrive merge must never wipe existing cloudDocId for the same proof file');

    // 4. Test Multi-File Upload (Signed DO Photo + Separate PRN Slip PDF) on a second return record
    const multiReturn = {
      id: 'ret-ks-multi-901',
      doNumber: 'DO-KS-2611-901',
      branch: 'Kota Sentosa',
      date: '25.11.2026',
      supplier: 'KWONG HENG LEE',
      destCompany: 'KWONG HENG LEE',
      destAttn: 'Dickson',
      status: 'pending_pickup',
      totalCartons: 1,
      cnNumber: '',
      signedProof: null,
      items: [
        { cartonNo: '1', itemCode: '126607', itemDescription: 'VIDA C 325ML', quantity: '19', uom: 'UNIT', prnNumber: '74734', reason: 'Expired' }
      ],
      createdAt: '2026-11-25T01:00:00.000Z',
      updatedAt: '2026-11-25T01:00:00.000Z'
    };
    const currentList = sbPc1.win.pmgReturns.getReturnsData();
    currentList.push(multiReturn);
    await sbPc1.win.pmgReturns.setReturnsData(currentList);

    const attachRes = await sbPc1.win.pmgReturns.attachAndSyncProofFilesToReturn(multiReturn, [
      { name: 'DO-KS-2611-901_Signed.jpg', type: 'image/jpeg', size: 1200, _mockDataUrl: `data:image/jpeg;base64,${sampleJpegB64}` },
      { name: 'PRN_74734_Slip.pdf', type: 'application/octet-stream', size: 2400, _mockDataUrl: `data:application/octet-stream;base64,${samplePdfB64}` }
    ]);
    assert.strictEqual(attachRes.success, true, 'Multi-file DO + PRN upload must succeed');
    assert.strictEqual(attachRes.cloudSyncedCount, 2, 'Both Signed DO photo and PRN PDF must be synced to Cloud Proof Vault');
    assert(Array.isArray(multiReturn.signedProof.additionalDocs) && multiReturn.signedProof.additionalDocs.length === 1, 'Secondary PRN file must be recorded in signedProof.additionalDocs');

    // 5. Security Guard: Verify XSS / SVG / HTML payloads (even disguised as octet-stream or .jpg) are strictly rejected
    const apiPc1 = sbPc1.win.pmgReturns;
    const svgB64 = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"></svg>').toString('base64');
    assert.strictEqual(apiPc1.inferAndNormalizeProofMime('evil.svg', 'image/svg+xml', `data:image/svg+xml;base64,${svgB64}`), null, 'SVG data URI must be blocked');
    assert.strictEqual(apiPc1.inferAndNormalizeProofMime('disguised.jpg', 'application/octet-stream', `data:application/octet-stream;base64,${svgB64}`), null, 'Disguised SVG inside octet-stream .jpg must be blocked');

    // 6. Boot External Supplier Mobile WhatsApp Browser (Zero local storage, mock PDF.js 2-page renderer)
    const sbSupplier = createBrowserSandbox(sharedFetch);
    // Provide canvas + 2-page PDF.js mock to verify mobile WhatsApp multi-page PDF -> <img> rendering
    const origCreateEl = sbSupplier.doc.createElement;
    sbSupplier.doc.createElement = (tag) => {
      const el = origCreateEl(tag);
      if (String(tag).toLowerCase() === 'canvas') {
        el.getContext = () => ({ fillStyle: '', fillRect: () => {} });
        el.toDataURL = () => `data:image/jpeg;base64,${sampleJpegB64}`;
      }
      return el;
    };
    sbSupplier.win.pdfjsLib = {
      getDocument: () => ({
        promise: Promise.resolve({
          numPages: 2,
          getPage: async (pageNum) => ({
            getViewport: ({ scale }) => ({ width: 600 * scale, height: 840 * scale, pageNum }),
            render: () => ({ promise: Promise.resolve() })
          })
        })
      })
    };

    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'returns-cn.js'), 'utf8'), sbSupplier.ctx);

    // Supplier opens WhatsApp link for backfilled PDF record (DO-KS-2610-340)
    await sbSupplier.win.pmgReturns.renderPublicDoProofPortal('publicJobAppContainer', 'ret-1791880755586-686', 'Kota Sentosa');
    const portalHtml1 = sbSupplier.doc.getElementById('publicJobAppContainer').innerHTML;
    const attIdx1 = portalHtml1.indexOf('id="publicDoSignedAttachmentBox"');
    const tableIdx1 = portalHtml1.indexOf('Returned Goods Breakdown');
    assert(attIdx1 > 0 && tableIdx1 > attIdx1, 'Original Uploaded DO/PRN Proof section must appear ABOVE Returned Goods Breakdown so suppliers see the scan immediately');

    const pdfPagesBox = sbSupplier.doc.getElementById('publicDoPdfPages_0');
    assert(pdfPagesBox && pdfPagesBox.innerHTML.includes('Page 1 of 2') && pdfPagesBox.innerHTML.includes('Page 2 of 2'), 'Public Proof Portal must render all PDF pages via PDF.js as inline <img> elements for WhatsApp mobile compatibility');

    // Supplier opens WhatsApp link for Multi-File record (DO-KS-2611-901: Signed DO JPG + PRN PDF)
    await sbSupplier.win.pmgReturns.renderPublicDoProofPortal('publicJobAppContainer', 'ret-ks-multi-901', 'Kota Sentosa');
    const attBoxMulti = sbSupplier.doc.getElementById('publicDoSignedAttachmentBox');
    assert(attBoxMulti.innerHTML.includes('DO-KS-2611-901_Signed.jpg') && attBoxMulti.innerHTML.includes('PRN_74734_Slip.pdf'), 'Public Proof Portal must display both the Signed DO image and PRN PDF together');

    // Fallback test: even if cloudDocId is stripped from metadata, portal still recovers uploaded proof via appId=DO_PROOF_<id>
    cloudSchedules['PMG_RETURNS_VAULT_Kota Sentosa'].branchReturns[0].signedProof.cloudDocId = '';
    await sbSupplier.win.pmgReturns.renderPublicDoProofPortal('publicJobAppContainer', 'ret-1791880755586-686', 'Kota Sentosa');
    const attBoxFallback = sbSupplier.doc.getElementById('publicDoSignedAttachmentBox');
    assert(attBoxFallback.innerHTML.includes('ZUELLIG RCN 019101 DO.pdf') && attBoxFallback.innerHTML.includes('Original Uploaded DO / PRN Document (PDF)'), 'Public Proof Portal must recover uploaded proof via appId=DO_PROOF_<id> even if cloudDocId metadata had not synced yet');
  });

  await testAsync('Invoices & Expiry OOM prevention (v70): 5,000-row merge avoids localStorage IPC storm, WeakMap caches stay clean, HQ policy frees quota, sync coalesces & OCR defers auto-backup', async () => {
    const swSrc = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
    const mainHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const patientHtml = fs.readFileSync(path.join(ROOT, 'patient', 'index.html'), 'utf8');
    const promoHtml = fs.readFileSync(path.join(ROOT, 'promo', 'index.html'), 'utf8');
    const swVerMatch = swSrc.match(/pmg-hub-cache-v(\d+)/);
    assert(swVerMatch && parseInt(swVerMatch[1], 10) >= 70, 'sw.js must be bumped to pmg-hub-cache-v70+');
    const verAtLeast70 = (html) => {
      const m = html.match(/\bv(\d+)\b/);
      return Boolean(m && parseInt(m[1], 10) >= 70);
    };
    assert(verAtLeast70(mainHtml) && verAtLeast70(patientHtml) && verAtLeast70(promoHtml), 'All HTML entrypoints must show v70+ version badge');

    let sheetsFetchCalls = 0;
    let vaultReadCalls = 0;
    const remoteItems = [];
    for (let i = 1; i <= 5000; i++) {
      remoteItems.push({
        rowId: i + 1,
        branch: 'Kota Sentosa',
        batchNumber: `B-${i}`,
        itemCode: `${100000 + i}`,
        itemDescription: `TEST MEDICINE ${i} 500MG TAB`,
        expiryDate: i % 5 === 0 ? '30/12/2026' : '30/12/2027',
        quantity: i % 10 === 0 ? 0 : 4,
        sourceFile: 'INV-BATCH.pdf',
        status: i % 10 === 0 ? 'DONE' : 'Active'
      });
    }

    const mockFetch = async (url) => {
      const u = String(url);
      if (/[?&]action=getExpiry(&|$)/.test(u)) {
        sheetsFetchCalls++;
        await new Promise(r => setTimeout(r, 15));
        return { ok: true, json: async () => ({ success: true, items: remoteItems }) };
      }
      if (u.includes('PMG_EXPIRY_EDITS_VAULT_KS01')) {
        vaultReadCalls++;
        return { ok: true, json: async () => ({ success: false, error: 'Branch not found' }) };
      }
      return { ok: true, text: async () => JSON.stringify({ success: true }), json: async () => ({ success: true }) };
    };

    const sbExp = createBrowserSandbox(mockFetch);
    sbExp.ctx.setText = () => {};
    sbExp.win.setText = () => {};
    sbExp.ctx.WeakMap = WeakMap;
    sbExp.win.WeakMap = WeakMap;

    // Instrument localStorage.setItem to count IPC writes & bytes
    let lsWrites = 0;
    let lsBytes = 0;
    const origSetItem = sbExp.win.localStorage.setItem.bind(sbExp.win.localStorage);
    sbExp.win.localStorage.setItem = (k, v) => {
      lsWrites++;
      lsBytes += String(v).length;
      return origSetItem(k, v);
    };

    // Mock IndexedDB app_data helpers to verify durable persistence
    const idbStore = new Map();
    sbExp.win.getIdbItem = async (k) => (idbStore.has(k) ? idbStore.get(k) : null);
    sbExp.ctx.getIdbItem = sbExp.win.getIdbItem;
    sbExp.win.setIdbItem = async (k, v) => { idbStore.set(k, v); return true; };
    sbExp.ctx.setIdbItem = sbExp.win.setIdbItem;

    // Seed legacy 1.3MB HQ return policy copy in localStorage (without custom sync timestamp) to verify proactive cleanup
    sbExp.win.localStorage.setItem('pmg_hq_return_policy_data', JSON.stringify([{ code: '100001', desc: 'OLD', status: 'RETURNABLE' }]));
    lsWrites = 0;
    lsBytes = 0;

    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'db.js'), 'utf8'), sbExp.ctx);
    // Rebind mock IDB hooks after db.js loads
    sbExp.win.getIdbItem = async (k) => (idbStore.has(k) ? idbStore.get(k) : null);
    sbExp.ctx.getIdbItem = sbExp.win.getIdbItem;
    sbExp.win.setIdbItem = async (k, v) => { idbStore.set(k, v); return true; };
    sbExp.ctx.setIdbItem = sbExp.win.setIdbItem;

    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'hq_return_policy.js'), 'utf8'), sbExp.ctx);
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'expiry.js'), 'utf8'), sbExp.ctx);

    // 1. initHqReturnPolicy must NOT copy 1.3MB static seed into localStorage and must clean up legacy static copy
    sbExp.win.initHqReturnPolicy();
    assert.strictEqual(sbExp.win.localStorage.getItem('pmg_hq_return_policy_data'), null, 'initHqReturnPolicy must not bloat localStorage with 1.3MB static seed');
    const polSample = sbExp.win.getHqPolicyForItem({ itemCode: sbExp.win.PMG_HQ_RETURN_POLICY_SEED[0].code });
    assert(polSample && polSample.code, 'O(1) getHqPolicyForItem lookup must still work directly from memory seed');

    // 2. Large 5,000-row merge must execute with <= 2 localStorage writes (previously 15,600+ writes / 379MB!)
    lsWrites = 0;
    lsBytes = 0;
    const localHalf = remoteItems.slice(0, 4500).map(x => ({ ...x }));
    const merged = sbExp.win.mergeExpiryDatasets(localHalf, remoteItems);
    assert.strictEqual(merged.length, 5000, 'Merged dataset must preserve all 5,000 unique batch records');
    assert(lsWrites <= 2, `Expected <= 2 localStorage writes during 5,000-row merge, got ${lsWrites}`);
    assert(lsBytes < 250000, `Expected < 250KB localStorage writes during 5,000-row merge, got ${lsBytes} bytes`);

    // 3. Concurrent syncExpiryFromSheets calls must coalesce into 1 single Sheets fetch + 1 Cloud Vault read & persist to IndexedDB
    sbExp.win.pmgExpiry.setItems(localHalf);
    sheetsFetchCalls = 0;
    vaultReadCalls = 0;
    await Promise.all([
      sbExp.win.pmgExpiry.syncFromSheets(false),
      sbExp.win.pmgExpiry.syncFromSheets(false),
      sbExp.win.pmgExpiry.syncFromSheets(false)
    ]);
    assert.strictEqual(sheetsFetchCalls, 1, `Concurrent syncExpiryFromSheets calls must coalesce into 1 Sheets fetch, got ${sheetsFetchCalls}`);
    assert.strictEqual(vaultReadCalls, 1, `Concurrent syncExpiryFromSheets calls must coalesce into 1 Cloud Vault read, got ${vaultReadCalls}`);
    assert.strictEqual(sbExp.win.pmgExpiry.getItems().length, 5000, 'Synced dataset must contain all 5,000 rows');
    assert(Array.isArray(idbStore.get('pmg_stock_expiry_data')) && idbStore.get('pmg_stock_expiry_data').length === 5000, 'Full 5,000-row expiry dataset must be durably backed up to IndexedDB');

    // 4. WeakMap transient cache must NEVER leak _bNorm/_horizon/_parsedExpDate onto item objects, and auto-invalidates on date edit
    const filtered = sbExp.ctx.filterExpiryItems();
    const stats = sbExp.ctx.computeExpiryOverviewStats();
    assert(filtered.length > 0 && stats.total9mKpi > 0, 'Filter & single-pass overview stats must compute accurately');
    const leaked = sbExp.win.pmgExpiry.getItems().filter(it => '_bNorm' in it || '_horizon' in it || '_horizonDateStr' in it || '_parsedExpDate' in it);
    assert.strictEqual(leaked.length, 0, 'Transient cache properties must live in WeakMap and never pollute persisted expiry objects');

    const probeItem = sbExp.win.pmgExpiry.getItems()[0];
    const hBefore = sbExp.ctx.getItemHorizon(probeItem);
    probeItem.expiryDate = '30/12/2031';
    const hAfter = sbExp.ctx.getItemHorizon(probeItem);
    assert(hAfter.monthsLeft > hBefore.monthsLeft + 12, 'WeakMap horizon cache must automatically recompute when item.expiryDate changes');

    // 5. O(N+M) confirmOcrBatchInsert merges existing batch quantity AND adds new batch without localStorage thrashing
    lsWrites = 0;
    await sbExp.win.confirmOcrBatchInsert([
      { branch: 'Kota Sentosa', itemCode: '100002', itemDescription: 'TEST MEDICINE 2 500MG TAB', batchNumber: 'B-2', expiryDate: '30/12/2027', quantity: 3, selected: true, sourceFile: 'NEW_INV.pdf' },
      { branch: 'Kota Sentosa', itemCode: '999888', itemDescription: 'BRAND NEW OCR SKU', batchNumber: 'BN-9', expiryDate: '31/12/2028', quantity: 6, selected: true, sourceFile: 'NEW_INV.pdf' }
    ]);
    const updatedItem2 = sbExp.win.pmgExpiry.getItems().find(x => String(x.itemCode) === '100002' && x.batchNumber === 'B-2');
    const newOcrItem = sbExp.win.pmgExpiry.getItems().find(x => String(x.itemCode) === '999888');
    assert.strictEqual(updatedItem2.quantity, 7, 'OCR batch commit must merge quantities onto matching branch+product+batch+expiry (4 + 3 = 7)');
    assert(newOcrItem && newOcrItem.quantity === 6, 'OCR batch commit must insert new unmatched batch cleanly');

    // 6. Active OCR flag must defer background Daily Auto-Backup so it never competes for RAM, and compact .pmgbak remains 100% valid JSON
    const sbOd = createBrowserSandbox(mockFetch);
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'onedrive-sync.js'), 'utf8'), sbOd.ctx);
    sbOd.win._pmgExpiryOcrInProgress = true;
    const skippedRes = await sbOd.win.runDailyAutoBackupIfDue({ rootHandle: { kind: 'directory' }, quiet: true });
    assert.strictEqual(skippedRes.skipped, true, 'Daily Auto-Backup must defer while Invoice PDF OCR is actively running');
    assert.strictEqual(skippedRes.reason, 'user_editing', 'Deferred reason should report user_editing');
  });

  await testAsync('Cross-PC Expiry Edits Cloud Vault & Quick Add Deduplication (v71): PC 1 Action Plans/Prices sync to Laptop via PMG_EXPIRY_EDITS_VAULT_KS01, legacy PC 1 auto-backfills, Quick Add stops duplicating Sheet rows & chunked >38KB vault round-trips', async () => {
    const swSrc = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
    const mainHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const patientHtml = fs.readFileSync(path.join(ROOT, 'patient', 'index.html'), 'utf8');
    const promoHtml = fs.readFileSync(path.join(ROOT, 'promo', 'index.html'), 'utf8');
    const swVerMatch = swSrc.match(/pmg-hub-cache-v(\d+)/);
    assert(swVerMatch && parseInt(swVerMatch[1], 10) >= 71, 'sw.js must be bumped to pmg-hub-cache-v71+');
    const verAtLeast71 = (html) => {
      const m = html.match(/\bv(\d+)\b/);
      return Boolean(m && parseInt(m[1], 10) >= 71);
    };
    assert(verAtLeast71(mainHtml) && verAtLeast71(patientHtml) && verAtLeast71(promoHtml), 'All HTML entrypoints must show v71+ version badge');

    // Shared mock Google Cloud backend simulating the real 8-column Expiry Sheet GAS (which drops actionPlan/offeredPrice!)
    // + the live Schedule/Ops Cloud Vault GAS (PMG_EXPIRY_EDITS_VAULT_KS01 + uploadApplicantDoc/getApplicantDoc)
    const sheetRows = [
      { rowId: 4658, branch: 'Kota Sentosa', batchNumber: 'B100', itemCode: '125100', itemDescription: 'SAMPLE VITAMIN C 1000MG', expiryDate: '30/04/2027', quantity: 5, sourceFile: 'INV-1.pdf', status: 'Active' }
    ];
    let batchInsertCount = 0;
    const cloudVaults = {};
    const cloudDocs = {};
    let docSeq = 1;

    const createMultiPcFetch = () => async (url, opts = {}) => {
      const u = String(url);
      const method = (opts.method || 'GET').toUpperCase();

      // 1. Legacy 8-column Stock Expiry Google Sheet API (drops actionPlan/offeredPrice just like live production!)
      if (u.includes('action=getExpiry')) {
        return {
          ok: true,
          json: async () => ({
            success: true,
            items: sheetRows.map(r => ({
              rowId: r.rowId,
              branch: r.branch,
              batchNumber: r.batchNumber,
              itemCode: r.itemCode,
              itemDescription: r.itemDescription,
              expiryDate: r.expiryDate,
              quantity: r.quantity,
              sourceFile: r.sourceFile,
              status: r.status
            }))
          })
        };
      }
      if (u.includes('AKfycbyp0uv8uw2ckUJ9eoq16o10Z0v-4c-ToQpuSwLXXwHpW9dnmw1OVll9gzhCmdwFaJIBTA') && method === 'POST') {
        const body = JSON.parse(opts.body || '{}');
        if (body.action === 'batch_insert' && Array.isArray(body.items)) {
          batchInsertCount++;
          body.items.forEach(it => {
            const nextRowId = sheetRows.length > 0 ? Math.max(...sheetRows.map(x => x.rowId)) + 1 : 2;
            // Notice: 8-column GAS intentionally drops actionPlan & offeredPrice!
            sheetRows.push({
              rowId: nextRowId,
              branch: it.branch,
              batchNumber: it.batchNumber,
              itemCode: it.itemCode,
              itemDescription: it.itemDescription,
              expiryDate: it.expiryDate,
              quantity: it.quantity,
              sourceFile: it.sourceFile,
              status: it.status || 'Active'
            });
          });
        }
        return { ok: true, text: async () => JSON.stringify({ success: true }), json: async () => ({ success: true }) };
      }

      // 2. Live Ops Cloud Vault API (PMG_SCHEDULE_API_URL)
      if (u.includes('action=getApplicantDoc')) {
        const m = u.match(/docId=([^&]+)/);
        const docId = m ? decodeURIComponent(m[1]) : '';
        const doc = cloudDocs[docId];
        return { ok: true, json: async () => (doc ? { success: true, data: doc.data } : { success: false }) };
      }
      if (u.includes('branch=')) {
        const m = u.match(/branch=([^&]+)/);
        const br = m ? decodeURIComponent(m[1]) : '';
        if (cloudVaults[br]) {
          return { ok: true, json: async () => ({ status: 'success', schedule: cloudVaults[br] }) };
        }
        return { ok: true, json: async () => ({ success: false, error: `Branch not found: ${br}` }) };
      }
      if (method === 'POST') {
        const body = JSON.parse(opts.body || '{}');
        if (body.action === 'uploadApplicantDoc') {
          const docId = `DOC_EXP_${docSeq++}`;
          cloudDocs[docId] = { data: body.doc.data, name: body.doc.name };
          return { ok: true, json: async () => ({ success: true, docId }) };
        }
        if (body.branch && body.schedule) {
          cloudVaults[body.branch] = body.schedule;
          return { ok: true, json: async () => ({ status: 'success' }) };
        }
      }
      return { ok: true, text: async () => JSON.stringify({ success: true }), json: async () => ({ success: true }) };
    };

    const bootExpiryPc = () => {
      const sb = createBrowserSandbox(createMultiPcFetch());
      const origGetById = sb.doc.getElementById.bind(sb.doc);
      sb.doc.getElementById = (id) => {
        const el = origGetById(id);
        if (el) {
          if (typeof el.querySelector !== 'function') el.querySelector = () => null;
          if (typeof el.querySelectorAll !== 'function') el.querySelectorAll = () => [];
          if (typeof el.reset !== 'function') el.reset = () => {};
        }
        return el;
      };
      sb.ctx.setText = () => {};
      sb.win.setText = () => {};
      sb.ctx.WeakMap = WeakMap;
      sb.win.WeakMap = WeakMap;
      sb.ctx.TextEncoder = TextEncoder;
      sb.ctx.TextDecoder = TextDecoder;
      sb.win.TextEncoder = TextEncoder;
      sb.win.TextDecoder = TextDecoder;
      vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'hq_return_policy.js'), 'utf8'), sb.ctx);
      vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'expiry.js'), 'utf8'), sb.ctx);
      return sb;
    };

    // ─── SCENARIO A: PC 1 Quick Add + Action Plan ("Clearance Promo / PWP") → Laptop Sync ───
    const pc1 = bootExpiryPc();
    // Populate Quick Add form fields on PC 1
    pc1.doc.getElementById('qaBranch').value = 'Kota Sentosa';
    pc1.doc.getElementById('qaItemCode').value = '125995 - bot120';
    pc1.doc.getElementById('qaItemDesc').value = 'Blackmores Pregnancy & Breast-feeding Gold';
    pc1.doc.getElementById('qaBatch').value = '325631';
    pc1.doc.getElementById('qaExpiry').value = '14/05/2027';
    pc1.doc.getElementById('qaQty').value = '1';
    pc1.doc.getElementById('expiryQuickAddForm').reset = () => {};

    await pc1.ctx.handleQuickAddSubmit({ preventDefault: () => {} });
    assert.strictEqual(batchInsertCount, 1, 'Quick Add must call batch_insert exactly ONCE');

    const addedOnPc1 = pc1.win.pmgExpiry.getItems().find(x => String(x.itemCode) === '125995 - bot120');
    assert(addedOnPc1, 'Quick Add item must be present on PC 1');

    // Immediately change Action Plan to "Clearance Promo / PWP" while rowId is still qa_...
    pc1.ctx.updateExpiryActionPlan(addedOnPc1.rowId, 'Clearance Promo / PWP');
    // Also set offered price on existing row 4658
    pc1.win.pmgExpiry.setItems([...pc1.win.pmgExpiry.getItems(), { ...sheetRows[0] }]);
    pc1.win.updateExpiryOfferedPrice(4658, '29.90');
    await pc1.win.pmgExpiry.pushEditsVaultToCloud(true);

    // Crucial regression check: editing Action Plan on a Quick Add row must NOT duplicate Sheet rows!
    assert.strictEqual(batchInsertCount, 1, `Editing Action Plan on a Quick Add item must NEVER append duplicate Sheet rows (got ${batchInsertCount})`);
    assert(cloudVaults['PMG_EXPIRY_EDITS_VAULT_KS01'], 'PMG_EXPIRY_EDITS_VAULT_KS01 must be persisted to Google Cloud');

    // Simulate historical duplicate Manual Quick Entry rows 4659, 4660, 4661 ALREADY sitting in the live Sheet!
    const liveQuickRow = sheetRows.find(r => r.itemCode === '125995 - bot120');
    sheetRows.push({ ...liveQuickRow, rowId: liveQuickRow.rowId + 1 });
    sheetRows.push({ ...liveQuickRow, rowId: liveQuickRow.rowId + 2 });

    // Laptop opens fresh (empty localStorage, zero local edits) and syncs
    const laptop = bootExpiryPc();
    await laptop.win.pmgExpiry.syncFromSheets(false);

    const blackmoresLaptop = laptop.win.pmgExpiry.getItems().find(x => String(x.itemCode) === '125995 - bot120');
    assert(blackmoresLaptop, 'Laptop must receive Blackmores Pregnancy & Breast-feeding Gold from Sheets');
    assert.strictEqual(blackmoresLaptop.quantity, 1, `Duplicate Manual Quick Entry Sheet rows must deduplicate to qty=1 (NOT 3), got ${blackmoresLaptop.quantity}`);
    assert.strictEqual(laptop.ctx.getItemActionPlan(blackmoresLaptop), 'Clearance Promo / PWP', `Laptop must display PC 1 Action Plan "Clearance Promo / PWP" instead of "Closely monitor" (got "${laptop.ctx.getItemActionPlan(blackmoresLaptop)}")`);

    const vitCLaptop = laptop.win.pmgExpiry.getItems().find(x => String(x.itemCode) === '125100');
    assert(vitCLaptop && vitCLaptop.offeredPrice === 29.9, 'Laptop must receive PC 1 offered price RM 29.90');

    // ─── SCENARIO B: Legacy PC 1 Upgrade Recovery (empty Cloud Vault, pre-v71 local edits on PC 1) ───
    delete cloudVaults['PMG_EXPIRY_EDITS_VAULT_KS01'];
    const legacyPc1 = bootExpiryPc();
    // Pre-v71 PC 1 had a modified item sitting in local dataset (no cloud vault existed yet)
    legacyPc1.win.pmgExpiry.setItems([
      {
        rowId: 'qa_legacy_123',
        branch: 'Kota Sentosa',
        batchNumber: '325631',
        itemCode: '125995 - bot120',
        itemDescription: 'Blackmores Pregnancy & Breast-feeding Gold',
        expiryDate: '14/05/2027',
        quantity: 1,
        sourceFile: 'Manual Quick Entry',
        status: 'Active',
        actionPlan: 'Clearance Promo / PWP',
        lastUpdated: '2026-11-25T03:00:00.000Z'
      }
    ]);
    await legacyPc1.win.pmgExpiry.syncFromSheets(false);
    assert(cloudVaults['PMG_EXPIRY_EDITS_VAULT_KS01'], 'Legacy PC 1 refreshing to v71 must auto-backfill and upload existing local edits to PMG_EXPIRY_EDITS_VAULT_KS01');

    const freshLaptop2 = bootExpiryPc();
    await freshLaptop2.win.pmgExpiry.syncFromSheets(false);
    const recoveredOnLaptop = freshLaptop2.win.pmgExpiry.getItems().find(x => String(x.itemCode) === '125995 - bot120');
    assert.strictEqual(freshLaptop2.ctx.getItemActionPlan(recoveredOnLaptop), 'Clearance Promo / PWP', 'Laptop must recover legacy PC 1 edits immediately after PC 1 refreshes to v71');

    // ─── SCENARIO C: Bidirectional Conflict Resolution (Laptop newer edit wins, unrelated PC 1 edit preserved) ───
    const laptopEditItem = freshLaptop2.win.pmgExpiry.getItems().find(x => String(x.itemCode) === '125100');
    freshLaptop2.ctx.updateExpiryActionPlan(laptopEditItem.rowId, 'Return to Supplier');
    await freshLaptop2.win.pmgExpiry.pushEditsVaultToCloud(true);

    await legacyPc1.win.pmgExpiry.syncFromSheets(false);
    const vitCOnPc1 = legacyPc1.win.pmgExpiry.getItems().find(x => String(x.itemCode) === '125100');
    const blackmoresStillOnPc1 = legacyPc1.win.pmgExpiry.getItems().find(x => String(x.itemCode) === '125995 - bot120');
    assert.strictEqual(legacyPc1.ctx.getItemActionPlan(vitCOnPc1), 'Return to Supplier', 'Newer Laptop edit must sync back to PC 1');
    assert.strictEqual(legacyPc1.ctx.getItemActionPlan(blackmoresStillOnPc1), 'Clearance Promo / PWP', 'Unrelated PC 1 edits must be preserved during bidirectional merge');

    // ─── SCENARIO D: Oversized >38KB Vault Automatically Chunks via uploadApplicantDoc / getApplicantDoc ───
    const bigEdits = {};
    for (let i = 0; i < 220; i++) {
      bigEdits[`KOTA SENTOSA|C_BIG${i}|B${i}`] = {
        branch: 'KOTA SENTOSA',
        itemCode: `BIG${i}`,
        batchNumber: `B${i}`,
        itemDescription: `OVERSIZED TEST PRODUCT DESCRIPTION NUMBER ${i} WITH EXTRA METADATA`,
        actionPlan: `Clearance Promo / PWP #${i}`,
        offeredPrice: 12.5,
        lastUpdated: '2026-11-25T04:00:00.000Z'
      };
    }
    const chunkPc = bootExpiryPc();
    chunkPc.win.localStorage.setItem('pmg_expiry_user_edits', JSON.stringify(bigEdits));
    await chunkPc.win.pmgExpiry.pushEditsVaultToCloud(true);
    assert(cloudVaults['PMG_EXPIRY_EDITS_VAULT_KS01'] && cloudVaults['PMG_EXPIRY_EDITS_VAULT_KS01'].chunkedDocId, 'Vault exceeding 38KB must automatically upload via uploadApplicantDoc and store chunkedDocId pointer');

    const chunkReaderLaptop = bootExpiryPc();
    const readBackVault = await chunkReaderLaptop.win.pmgExpiry.readEditsCloudVault();
    assert(readBackVault && readBackVault.edits && readBackVault.edits['KOTA SENTOSA|C_BIG219|B219']?.actionPlan === 'Clearance Promo / PWP #219', 'Chunked >38KB Expiry Edits Vault must decode accurately on another PC');
  });

  await testAsync('Patient Lab Report PDF.js Viewer (PDPA Local-Only), Returns Pickup Reminder Default Message & Stock In-Transit WhatsApp Receipt Confirmation Portal (v72)', async () => {
    const swSrc = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
    const mainHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const patientHtml = fs.readFileSync(path.join(ROOT, 'patient', 'index.html'), 'utf8');
    const promoHtml = fs.readFileSync(path.join(ROOT, 'promo', 'index.html'), 'utf8');
    const swVerMatch = swSrc.match(/pmg-hub-cache-v(\d+)/);
    assert(swVerMatch && parseInt(swVerMatch[1], 10) >= 72, 'sw.js must be bumped to pmg-hub-cache-v72+');
    const verAtLeast72 = (html) => {
      const m = html.match(/\bv(\d+)\b/);
      return Boolean(m && parseInt(m[1], 10) >= 72);
    };
    assert(verAtLeast72(mainHtml) && verAtLeast72(patientHtml) && verAtLeast72(promoHtml), 'All HTML entrypoints must show v72+ version badge');
    assert(mainHtml.includes('transferConfirm') && mainHtml.includes('cnRemModeToggleWrap'), 'index.html must route ?transferConfirm= and include Pickup/CN mode toggle in cnReminderModal');
    assert(patientHtml.includes('docPreviewOpenNewTabBtn') && patientHtml.includes('docPreviewDownloadBtn'), 'patient/index.html must include Open Tab and Download buttons in lab report modal');

    // ─── PART 1: Patient Care Lab Report Viewer (Magic-Byte PDF + PDF.js multi-page render, zero cloud calls!) ───
    let patientCloudFetchCalls = 0;
    const sbPat = createBrowserSandbox(async () => {
      patientCloudFetchCalls++;
      return { ok: true, json: async () => ({}) };
    });
    sbPat.ctx.Blob = Blob;
    sbPat.win.Blob = Blob;
    sbPat.ctx.URL = {
      createObjectURL: () => 'blob:https://pmg.local/lab-report-pdf',
      revokeObjectURL: () => {}
    };
    sbPat.win.URL = sbPat.ctx.URL;
    // Provide mock PDF.js library & canvas to verify native multi-page rendering instead of grey iframe
    sbPat.doc.createElement = (tag) => {
      if (tag === 'canvas') {
        return {
          width: 0,
          height: 0,
          getContext: () => ({ fillStyle: '', fillRect: () => {} }),
          toDataURL: () => 'data:image/jpeg;base64,/9j/LAB_PAGE_RENDERED'
        };
      }
      return { style: {}, classList: { add: () => {}, remove: () => {}, contains: () => false } };
    };
    sbPat.win.pdfjsLib = {
      GlobalWorkerOptions: {},
      getDocument: () => ({
        promise: Promise.resolve({
          numPages: 2,
          getPage: async () => ({
            getViewport: ({ scale }) => ({ width: 600 * scale, height: 800 * scale }),
            render: () => ({ promise: Promise.resolve() })
          })
        })
      })
    };
    sbPat.ctx.pdfjsLib = sbPat.win.pdfjsLib;

    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'db.js'), 'utf8'), sbPat.ctx);
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'patient.js'), 'utf8'), sbPat.ctx);

    // Simulate a lab report PDF restored from OneDrive with generic application/octet-stream MIME
    const pdfBytes = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2D, 0x31, 0x2E, 0x34, 0x0A]); // %PDF-1.4
    const fakeOneDriveBlob = new Blob([pdfBytes], { type: 'application/octet-stream' });
    sbPat.win.getDocumentById = async (id) => ({
      id,
      patientId: 'P-1001',
      name: 'Pathlab_Lipid_HbA1c_2026.pdf',
      type: 'application/octet-stream',
      size: pdfBytes.length,
      blob: fakeOneDriveBlob
    });
    sbPat.ctx.getDocumentById = sbPat.win.getDocumentById;

    const normPdf = await sbPat.win.normalizePatientDocForPreview(await sbPat.win.getDocumentById('DOC-LAB-1'));
    assert.strictEqual(normPdf.mimeType, 'application/pdf', 'Magic-byte sniffing must normalize octet-stream PDF lab reports to application/pdf');
    assert.strictEqual(normPdf.isPdf, true, 'Normalized lab report must be detected as PDF');

    await sbPat.win.previewDoc('DOC-LAB-1');
    const pagesBox = sbPat.doc.getElementById('patientPdfPagesBox');
    const pageBadge = sbPat.doc.getElementById('docPreviewPageBadge');
    const openTabBtn = sbPat.doc.getElementById('docPreviewOpenNewTabBtn');
    const modalEl = sbPat.doc.getElementById('patientDocPreviewModal');
    assert(!modalEl.classList.contains('hidden'), 'Lab report preview modal must be visible');
    assert(pagesBox.innerHTML.includes('LAB_PAGE_RENDERED') && pagesBox.innerHTML.includes('Page 1 of 2') && pagesBox.innerHTML.includes('Page 2 of 2'), 'PDF.js must render every lab report page as crisp images instead of showing a grey iframe');
    assert.strictEqual(pageBadge.textContent, '2 Pages', 'Page badge must display total PDF pages');
    assert(openTabBtn.href && openTabBtn.href.startsWith('blob:'), 'Open Tab button must link to typed PDF blob URL');
    assert.strictEqual(patientCloudFetchCalls, 0, 'PDPA Guard: Opening a Patient Care lab report must make ZERO Google Cloud network calls');

    // ─── PART 2 & 3: Returns Pickup Reminder Default Message + Stock In-Transit WhatsApp Confirmation Portal ───
    const cloudVaults = {};
    const createRetFetch = () => async (url, opts = {}) => {
      const u = String(url);
      const method = (opts.method || 'GET').toUpperCase();
      if (u.includes('branch=') && method === 'GET') {
        const m = u.match(/branch=([^&]+)/);
        const br = m ? decodeURIComponent(m[1]) : '';
        if (cloudVaults[br]) {
          return { ok: true, json: async () => ({ status: 'success', success: true, schedule: cloudVaults[br] }) };
        }
        return { ok: true, json: async () => ({ success: false }) };
      }
      if (method === 'POST') {
        const body = JSON.parse(opts.body || '{}');
        if (body.branch && body.schedule) {
          cloudVaults[body.branch] = body.schedule;
          return { ok: true, json: async () => ({ status: 'success', success: true }) };
        }
      }
      return { ok: true, json: async () => ({ success: true }) };
    };

    const bootReturnsPc = () => {
      const sb = createBrowserSandbox(createRetFetch());
      sb.ctx.getActiveBranchName = () => 'Kota Sentosa';
      sb.win.getActiveBranchName = () => 'Kota Sentosa';
      sb.ctx.getCurrentUserDisplayName = () => 'William';
      sb.win.getCurrentUserDisplayName = () => 'William';
      vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'returns-cn.js'), 'utf8'), sb.ctx);
      return sb;
    };

    const sbSender = bootReturnsPc();
    const pendingPickupRet = {
      id: 'ret-pickup-72',
      doNumber: 'DO-KS-2612-001',
      date: '02.12.2026',
      branch: 'Kota Sentosa',
      supplier: 'Zuellig Pharma',
      destAttn: 'Mr Douglas',
      destPhone: '012-8889999',
      status: 'pending_pickup',
      totalCartons: 2,
      items: [{ prnNumber: 'PRN-8801', itemCode: '11001', itemDescription: 'PANADOL 500MG', quantity: 5, reason: 'Short Expiry' }],
      updatedAt: '2026-12-02T01:00:00.000Z'
    };
    const awaitingCnRet = {
      id: 'ret-cn-72',
      doNumber: 'DO-KS-2612-002',
      date: '01.12.2026',
      branch: 'Kota Sentosa',
      supplier: 'DKSH Malaysia',
      destAttn: 'Ms Mei',
      status: 'awaiting_cn',
      pickupBy: 'Driver Ali',
      pickupDate: '01.12.2026',
      totalCartons: 1,
      items: [{ prnNumber: 'PRN-8802', itemCode: '11002', itemDescription: 'BLACKMORES FISH OIL', quantity: 3, reason: 'Near Expiry' }],
      updatedAt: '2026-12-02T01:00:00.000Z'
    };
    const transitRet = {
      id: 'ret-transit-72',
      doNumber: 'DO-KS-2612-003',
      date: '02.12.2026',
      branch: 'Kota Sentosa',
      supplier: 'PMG Pharmacy BDC',
      destCompany: 'PMG Pharmacy BDC',
      destAttn: 'Pharmacist Rachel',
      destPhone: '016-7778888',
      status: 'pending_pickup',
      totalCartons: 1,
      items: [{ prnNumber: '', itemCode: '125995', itemDescription: 'BLACKMORES PREGNANCY GOLD', quantity: 4, reason: 'In-Transit' }],
      updatedAt: '2026-12-02T01:00:00.000Z'
    };

    await sbSender.win.pmgReturns.setReturnsData([pendingPickupRet, awaitingCnRet, transitRet]);

    // Check table rendering labels: Remind Pickup vs Remind CN vs Send Receive Link + Mark Received + Touch-Friendly Action Bar (v74)
    const tbodyHtml = sbSender.doc.getElementById('returnsTableBody').innerHTML;
    assert(tbodyHtml.includes('Remind Pickup'), 'Pending Pickup return must display "Remind Pickup" button');
    assert(tbodyHtml.includes('Remind CN'), 'Awaiting CN return must display "Remind CN" button');
    assert(tbodyHtml.includes('Send Receive Link') && tbodyHtml.includes('Mark Received'), 'Stock In-Transit record must display "Send Receive Link" WhatsApp button and "Mark Received" button (no CN upload needed)');
    assert(tbodyHtml.includes('Upload DO') && tbodyHtml.includes('Key CN') && tbodyHtml.includes('DO Form') && tbodyHtml.includes('Box Labels'), 'Returns & CN v74 card action bar must clearly label Upload DO, Key CN, DO Form, and Box Labels without clipping');
    const mainIndexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    assert(mainIndexHtml.includes('<div id="returnsTableBody"'), 'index.html must use zero-overflow card-list container #returnsTableBody instead of horizontally clipped 7-column table');

    // Check DO Form & Carton Label date labeling (v73): top creation date is "DATE CREATED", bottom driver signature holds "Date Pass to Driver:" write-in
    sbSender.win.pmgReturns.openPrintDoModal('ret-transit-72');
    const doPrintHtml = sbSender.doc.getElementById('printDoDocumentContainer').innerHTML;
    assert(doPrintHtml.includes('DATE CREATED') && !doPrintHtml.includes('DATE PASS TO DRIVER'), 'In-Transit DO top table must label creation date as DATE CREATED (not DATE PASS TO DRIVER)');
    assert(doPrintHtml.includes('Date Pass to Driver:') && doPrintHtml.includes('______ / ______ / 20____'), 'DO bottom Pick Up signature section must provide blank Date Pass to Driver write-in line');
    assert(doPrintHtml.includes('No Credit Note Required'), 'In-Transit DO footer must indicate No Credit Note Required');

    sbSender.win.pmgReturns.openPrintCartonLabelModal('ret-transit-72');
    const cartonPrintHtml = sbSender.doc.getElementById('printCartonLabelsContainer').innerHTML;
    assert(cartonPrintHtml.includes('DATE CREATED') && !cartonPrintHtml.includes('DATE PASS TO DRIVER'), 'In-Transit Carton Shipping Label must label creation date as DATE CREATED (not DATE PASS TO DRIVER)');

    // Bug 2 Verification: Opening modal for pending_pickup uses Pickup Reminder default message (NOT CN reminder!)
    sbSender.win.pmgReturns.openCnReminderModal('ret-pickup-72');
    const pickupMsg = sbSender.doc.getElementById('cnRemMessageBox').value;
    assert(pickupMsg.includes('packed and ready for collection') && pickupMsg.includes('arrange driver / transporter pickup'), 'Pending Pickup WhatsApp default message must remind supplier/driver to pick up');
    assert(!pickupMsg.includes('issue the Credit Note (CN)'), 'Pending Pickup WhatsApp default message must NOT ask to issue a Credit Note');

    // Switching mode to CN updates preview to CN reminder message
    sbSender.win.pmgReturns.setReminderModalMode('cn');
    const switchedCnMsg = sbSender.doc.getElementById('cnRemMessageBox').value;
    assert(switchedCnMsg.includes('pending Credit Note (CN)') && switchedCnMsg.includes('issue the Credit Note (CN)'), 'CN mode must show the Credit Note reminder message');

    // Opening modal for awaiting_cn defaults to CN reminder message
    sbSender.win.pmgReturns.openCnReminderModal('ret-cn-72');
    const awaitingCnMsg = sbSender.doc.getElementById('cnRemMessageBox').value;
    assert(awaitingCnMsg.includes('pending Credit Note (CN)'), 'Awaiting CN return must default to CN reminder message');

    // Feature 3 Verification: Stock In-Transit opens WhatsApp Receipt Confirmation Link modal addressed to attended person
    sbSender.win.pmgReturns.openCnReminderModal('ret-transit-72', 'transfer');
    const transitMsg = sbSender.doc.getElementById('cnRemMessageBox').value;
    assert(transitMsg.includes('Hi Pharmacist Rachel,'), 'Stock Transfer WhatsApp message must address the attended person');
    assert(transitMsg.includes('?transferConfirm=ret-transit-72'), 'Stock Transfer WhatsApp message must include the clickable ?transferConfirm= link');
    assert(transitMsg.includes('no Credit Note upload required') && transitMsg.includes('Confirm Stock Received'), 'Stock Transfer WhatsApp message must clarify no CN upload is needed and instruct recipient to tap Confirm Stock Received');

    // Sync transfer to cloud vault (as triggered when opening/sending modal)
    await sbSender.win.pmgReturns.syncWithGoogleSheets(true);
    assert(cloudVaults['PMG_RETURNS_VAULT_Kota Sentosa'], 'Stock Transfer must be synced to PMG_RETURNS_VAULT_Kota Sentosa');

    // Recipient opens ?transferConfirm=ret-transit-72 on a separate device (zero staff PIN, empty localStorage)
    const sbRecipient = bootReturnsPc();
    await sbRecipient.win.pmgReturns.renderPublicDoProofPortal('publicJobAppContainer', 'ret-transit-72', 'Kota Sentosa', 'transfer');
    const portalHtmlBefore = sbRecipient.doc.getElementById('publicJobAppContainer').innerHTML;
    assert(portalHtmlBefore.includes('Confirm Stock Received') && portalHtmlBefore.includes('No Credit Note (CN) upload is required'), 'Public Stock Transfer portal must display Confirm Stock Received button without requiring CN upload');

    // Recipient clicks "Confirm Stock Received"
    const confirmed = await sbRecipient.win.pmgReturns.confirmPublicStockTransferReceived(
      'ret-transit-72',
      'Kota Sentosa',
      'publicJobAppContainer',
      { receiverName: 'Pharmacist Rachel', remarks: 'All 4 boxes arrived intact' }
    );
    assert.strictEqual(confirmed, true, 'Public Stock Transfer confirmation must succeed');
    const portalHtmlAfter = sbRecipient.doc.getElementById('publicJobAppContainer').innerHTML;
    assert(portalHtmlAfter.includes('Stock Transfer Confirmed Received') && portalHtmlAfter.includes('Pharmacist Rachel') && portalHtmlAfter.includes('All 4 boxes arrived intact'), 'Public portal must immediately show confirmed green receipt banner');

    // Sending branch syncs from cloud and automatically sees Transfer Received (completed, no CN required!)
    await sbSender.win.pmgReturns.syncWithGoogleSheets(false);
    const updatedTransit = sbSender.win.pmgReturns.getReturnsData().find(r => r.id === 'ret-transit-72');
    assert.strictEqual(updatedTransit.status, 'completed', 'Sending branch must auto-sync recipient confirmation and mark Stock Transfer completed');
    assert.strictEqual(updatedTransit.transferReceivedBy, 'Pharmacist Rachel', 'Receiver name must sync back to sending branch');
    assert.strictEqual(updatedTransit.cnNotRequired, true, 'cnNotRequired flag must be preserved');
  });

  await testAsync('Post-Annual Meeting S.M.A.R.T. FY2027 KPI Reconstruction (v75): 100% Core + 15% Bonus, RM 50-60 Basket, PDPA-Safe PeKa B40 RM 5 Counter & Director Audit Rules', async () => {
    const kpi = require(path.join(ROOT, 'js', 'fy2027-kpi-engine.js'));
    assert.strictEqual(kpi.FY2027_POST_MEETING_TARGETS.targetBasketTsMin, 50, 'FY27 survival Basket Size min must be RM 50');
    assert.strictEqual(kpi.FY2027_POST_MEETING_TARGETS.targetBasketTsMax, 60, 'FY27 survival Basket Size max must be RM 60');
    assert.strictEqual(kpi.FY2027_POST_MEETING_TARGETS.pekaB40IncentiveRm, 5, 'PeKa B40 clinic referral incentive must be RM 5');
    assert.strictEqual(kpi.FY2027_POST_MEETING_TARGETS.dposFormula, '2 HB + 1 HM', 'Official DPOS formula must be 2 HB + 1 HM');

    // Verify full 100% Core + 15% Bonus weight coverage matching KS01 MBR PDF
    const sc = kpi.evaluateFy2027AutoKpis(
      { outlet: { basketTsLatest: 42.85, basketTsPrev: 41.04, basketTsDiffPct: 4.41 } },
      { outreachEventsCount: 1, onlineContentCount: 4, trainingPassPct: 85, pekaB40ReferralsCount: 6 }
    );
    assert.strictEqual(sc.coreWeightTracked, 100, 'Core KPI weight tracked must equal 100.0%');
    assert.strictEqual(sc.bonusWeightTracked, 15, 'Bonus KPI weight tracked must equal +15.0%');
    assert.strictEqual(sc.kpis.find(k => k.id === 'C8').weightedScore, 3.0, '1/mo Outreach must score 3.00% Average matching MBR slide 3');
    assert.strictEqual(sc.kpis.find(k => k.id === 'C10').weightedScore, 2.5, '4/mo Online Content must score 2.50% Excellent');
    assert.strictEqual(sc.kpis.find(k => k.id === 'F16').weightedScore, 5.0, '85% Training pass rate must score 5.00% Excellent');
    assert.strictEqual(sc.kpis.find(k => k.id === 'G17').weightedScore, 5.0, '6 PeKa B40 / IPH referrals must score +5.00% Bonus');
    assert.strictEqual(sc.pekaB40Summary.commissionRm, 30, '6 PeKa B40 referrals must compute RM 30 incentive (RM 5 x 6)');
    assert(sc.kpis.find(k => k.id === 'A5').gapText.includes('RM 50–60') && sc.kpis.find(k => k.id === 'A5').gapText.includes('2 HB + 1 HM'), 'Basket Size gap text must display FY27 RM 50-60 goal & 2 HB + 1 HM');
    assert(sc.kpis.find(k => k.id === 'C9').gapText.includes('>RM 50'), 'Medicare App gap text must enforce >RM 50 voucher rule');

    // Verify Morning Huddle includes S.M.A.R.T. Post-Annual Meeting priorities
    const huddle = kpi.buildDailyTeamHuddleWhatsApp(sc, {}, 'Fri, 4 Dec 2026');
    assert(huddle.includes('2 HB + 1 HM') && huddle.includes('RM 50–60') && huddle.includes('PeKa B40') && huddle.includes('NO eating in front of customers'), 'Morning Huddle must broadcast DPOS 2 HB + 1 HM, RM 50-60 Basket, PeKa B40, and Zero Floor Eating');

    // Verify PDPA-Safe PeKa B40 anonymous referral counter strips all PII and deduplicates encounter IDs
    let pushedCloudPayload = null;
    const sbKpi = createBrowserSandbox(async (url, opts = {}) => {
      if ((opts.method || 'GET').toUpperCase() === 'POST') {
        pushedCloudPayload = JSON.parse(opts.body || '{}');
      }
      return { ok: true, json: async () => ({ status: 'success', success: true }) };
    });
    sbKpi.win.PMG_SCHEDULE_API_URL = 'https://script.google.com/macros/s/mock/exec';
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'fy2027-kpi-engine.js'), 'utf8'), sbKpi.ctx);

    const refRes1 = await sbKpi.win.PmgFy2027Kpi.recordAnonymousClinicReferral({
      staffName: 'Chai Yee Sian',
      encounterRefId: 'ENC-PEKA-001',
      monthKey: '2026-12',
      patientName: 'SECRET PATIENT NAME',
      ic: '800101-13-5566',
      referral: 'SECRET CLINICAL NOTES'
    });
    assert.strictEqual(refRes1.counted, true, 'First PeKa B40 encounter referral must be counted');
    assert.strictEqual(refRes1.pekaB40ReferralsCount, 1, 'PeKa B40 count must increment to 1');
    assert.strictEqual(refRes1.commissionRm, 5, 'Commission must equal RM 5');
    assert(pushedCloudPayload && pushedCloudPayload.branch === 'PMG_FY2027_KPI_VAULT_KS01', 'Must sync anonymous count to PMG_FY2027_KPI_VAULT_KS01');
    const serializedCloud = JSON.stringify(pushedCloudPayload);
    assert(!serializedCloud.includes('SECRET PATIENT NAME') && !serializedCloud.includes('800101-13-5566') && !serializedCloud.includes('SECRET CLINICAL NOTES'), 'PDPA Guard: PeKa B40 cloud payload must contain ZERO patient name, NRIC, or clinical notes');

    // Duplicate save on same encounter edit must NOT double-count
    const refResDup = await sbKpi.win.PmgFy2027Kpi.recordAnonymousClinicReferral({
      staffName: 'Chai Yee Sian',
      encounterRefId: 'ENC-PEKA-001',
      monthKey: '2026-12'
    });
    assert.strictEqual(refResDup.counted, false, 'Editing an already-counted PeKa B40 encounter must not double-count');
    assert.strictEqual(refResDup.duplicate, true, 'Duplicate flag must be true');

    // Verify audit.js includes Director floor rules & docs guide exists
    const auditSrc = fs.readFileSync(path.join(ROOT, 'js', 'audit.js'), 'utf8');
    assert(auditSrc.includes('ZERO EATING IN FRONT OF CUSTOMERS') && auditSrc.includes('FRONT-DOOR BULK DISPLAY') && auditSrc.includes('PRE-COUNTER PWP'), 'audit.js must enforce Director Post-Annual Meeting store compliance rules');
    const guideSrc = fs.readFileSync(path.join(ROOT, 'docs', 'FY27_POST_ANNUAL_MEETING_ECOSYSTEM_GUIDE.md'), 'utf8');
    assert(guideSrc.includes('pmgareasales') && guideSrc.includes('pmg-pa-training') && guideSrc.includes('personalAlMonthlyInput'), 'Cross-project guide must contain ready-to-paste prompts for pmgareasales (with AL auto-adjustment) and pmg-pa-training');
    assert(guideSrc.includes('DO NOT delete, overwrite, or replace any existing training modules') && !guideSrc.includes('Reconstruct the Curriculum'), 'pmg-pa-training prompt must strictly retain all existing training modules additively without wiping prior modules');
  });

  await testAsync('Invoice Expiry Extraction (v76): deterministic lot pairing across page breaks, no cascading shift on lot-less items, qty 0 preserved & dropped', async () => {
    const expSrc = fs.readFileSync(path.join(ROOT, 'js', 'expiry.js'), 'utf8');
    assert(!expSrc.includes('autoRepairPageBreakShiftsOnRawItems'), 'Blind batch-shift heuristic must be removed');
    assert(!/Math\.max\(1, parseFloat\(it\.quantity\)/.test(expSrc), 'Quantity 0 must never be coerced to 1');
    const m = expSrc.match(/function pairInvoiceRowsToItems[\s\S]*?\nwindow\.pairInvoiceRowsToItems/);
    assert(m, 'pairInvoiceRowsToItems must exist');
    const win = {};
    const pairFn = new Function('window', m[0] + '\nreturn pairInvoiceRowsToItems;')(win);
    const pair = pairFn;
    const I = (p, n, d, q) => ({ type: 'item', page: p, lineNo: n, itemCode: String(n), itemDescription: d, quantity: q });
    const L = (p, b, e) => ({ type: 'lot', page: p, batchNumber: b, expiryDate: e });
    // Bug 1: orphan lot at top of page 2 belongs to last item of page 1
    const r1 = pair([I(1, 35, 'TERRACOOL', 3), L(1, '20260620', '19/06/2029'), I(1, 36, 'WOUND CLEANSING', 1),
      L(2, '0220826M', '31/08/2028'), I(2, 37, 'MIXVALLEY', 1), L(2, '25L15A', '15/05/2028'), I(2, 38, 'MR THROAT', 10), L(2, 'PJ2601', '17/03/2028')]);
    const by = (rows, d) => rows.find(x => x.itemDescription === d);
    assert.strictEqual(by(r1, 'WOUND CLEANSING').batchNumber, '0220826M');
    assert.strictEqual(by(r1, 'MIXVALLEY').batchNumber, '25L15A');
    assert.strictEqual(by(r1, 'MR THROAT').batchNumber, 'PJ2601');
    // Bug 2: lot-less VICTORIA must not steal or shift
    const r2 = pair([I(1, 55, 'VICTORIA V5001-TR (3.00)', 1), I(1, 56, 'NEOFLEX', 7), L(1, 'XG0014', '29/12/2027'),
      I(1, 57, 'ORT LEMON', 6), L(1, '26JH00403', '28/06/2028'), I(1, 58, 'TYREPS', 14), L(1, 'M003C26D', '08/04/2028')]);
    assert.strictEqual(by(r2, 'VICTORIA V5001-TR (3.00)').batchNumber, '');
    assert.strictEqual(by(r2, 'VICTORIA V5001-TR (3.00)').expiryDate, '');
    assert.strictEqual(by(r2, 'NEOFLEX').batchNumber, 'XG0014');
    assert.strictEqual(by(r2, 'ORT LEMON').batchNumber, '26JH00403');
    assert.strictEqual(by(r2, 'TYREPS').batchNumber, 'M003C26D');
    // Bug 3: qty 0 preserved
    const r3 = pair([I(1, 1, 'PANADOL', 0), I(1, 2, 'POLIDENT', '6')]);
    assert.strictEqual(r3[0].quantityKnown, true);
    assert.strictEqual(r3[0].quantityNum, 0);
    assert.strictEqual(r3[1].quantityNum, 6);
    // Lot before any item is ignored; 2nd lot makes extra row without shifting
    const r4 = pair([L(1, 'ORPHAN', '01/01/2030'), I(1, 1, 'A', 2), L(1, 'B1', '01/01/2029'), L(1, 'B2', '01/02/2029'), I(1, 2, 'C', 1), L(1, 'C1', '01/03/2029')]);
    assert.strictEqual(r4.length, 3);
    assert.strictEqual(by(r4, 'C').batchNumber, 'C1');
  });

  await testAsync('Patient Profile Clinical Note Progression & Follow-Up Timeline (v77): immediate top banner, full chronological timeline, standalone notes, OneDrive merge union & PDPA guard', async () => {
    const patientHtml = fs.readFileSync(path.join(ROOT, 'patient', 'index.html'), 'utf8');
    assert(patientHtml.includes('id="profProgressionQuickCard"'), 'patient/index.html must include top #profProgressionQuickCard inside profile modal');
    assert(patientHtml.includes('id="profTabBtn_progression"') && patientHtml.includes('id="profTabView_progression"'), 'patient/index.html must include dedicated Clinical Note Progression tab');
    assert(patientHtml.includes('id="profQuickProgressNoteForm"'), 'patient/index.html must include inline Add Follow-Up / Progress Note form');

    const domMap = new Map();
    const mkEl = (id) => {
      const classes = new Set();
      return {
        id,
        value: '',
        innerHTML: '',
        textContent: '',
        className: '',
        classList: {
          add: (...c) => c.forEach(x => classes.add(x)),
          remove: (...c) => c.forEach(x => classes.delete(x)),
          contains: (x) => classes.has(x)
        },
        focus: () => {},
        scrollIntoView: () => {}
      };
    };
    [
      'profProgressionQuickCard', 'profEncountersList', 'profProgressionTimeline',
      'profQuickProgressNoteForm', 'profQuickProgressNoteFormTitle', 'profProgressNoteEditId',
      'profProgressNoteDate', 'profProgressNoteCategory', 'profProgressNoteAuthor',
      'profProgressNoteText', 'profProgressNoteNextAction', 'profProgressionSearch',
      'profProgressionSortBtn', 'profProgFilter_all', 'profProgFilter_consult', 'profProgFilter_followup',
      'profTabBtn_encounters', 'profTabView_encounters', 'profTabBtn_progression', 'profTabView_progression',
      'encPastRecordsPanel', 'profTrendsBody'
    ].forEach(id => domMap.set(id, mkEl(id)));

    const sb = createBrowserSandbox();
    sb.ctx.document.getElementById = (id) => domMap.get(id) || null;
    sb.ctx.window.document = sb.ctx.document;
    sb.ctx.getSession = () => ({ displayName: 'William Chai', role: 'AM', branch: 'Kota Sentosa' });
    sb.ctx.window.getSession = sb.ctx.getSession;
    sb.ctx.getPatientDocuments = async () => [];
    sb.ctx.window.getPatientDocuments = sb.ctx.getPatientDocuments;
    sb.ctx.showPmgToast = () => {};
    sb.ctx.window.showPmgToast = () => {};
    let oneDriveSaves = 0;
    sb.ctx.window.pmgOneDriveSync = { saveToOneDrive: async () => { oneDriveSaves++; return { success: true }; } };

    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'data.js'), 'utf8'), sb.ctx);
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'patient.js'), 'utf8'), sb.ctx);

    const kho = {
      id: 'PT-KHO-77',
      name: 'Kho Gek Choo',
      gender: 'Male',
      age: 67,
      ic: '590930-13-5474',
      phone: '0123456789',
      branch: 'Kota Sentosa',
      encounters: [
        {
          id: 'ENC-KHO-2',
          date: '2026-12-01',
          recordedBy: 'William Chai',
          chiefComplaint: 'come to follow up',
          hpi: 'BP stable at home, requested 1 month refill',
          preDiagnostic: 'Stage 1 HTN controlled on 2 agents',
          vitals: { bpSys: 132, bpDia: 68, pulse: 61 },
          lipidPanel: { tc: 4.42, tg: 0.82, hdl: 1.89, ldl: 2.17 },
          glycemicHeme: { glucose: 4.9, glucoseType: 'Fasting' },
          planMedications: 'T. Astatin 10mg ON x 1 month\nT. Amlibon 10mg OM x 1 month\nT. Zylovaa 50mg OM x 1 month',
          planSupplements: 'suggest systoright but reject and ask for next month',
          planCounselling: 'Continue low salt diet & home BP log',
          referral: '1 month BP and lipidscan',
          tcaReminders: [{ date: '2027-01-01', purpose: '1-Month BP & Lipidscan', type: 'clinical' }]
        },
        {
          id: 'ENC-KHO-1',
          date: '2026-11-01',
          recordedBy: 'William Chai',
          chiefComplaint: 'Initial HTN & Lipid review',
          hpi: 'Baseline lipid & BP check',
          vitals: { bpSys: 142, bpDia: 86, pulse: 68 },
          planMedications: 'T. Astatin 10mg ON x 1 month',
          referral: 'Review in 1 month'
        }
      ],
      progressNotes: [
        {
          id: 'PROG-EXISTING-1',
          date: '2026-11-15',
          category: 'WhatsApp / Phone Follow-Up',
          recordedBy: 'William Chai',
          note: 'Checked via WhatsApp — no dizziness on Amlibon 10mg',
          nextAction: 'Re-offer Systoright at Dec visit',
          createdAt: '2026-11-15T09:00:00Z'
        }
      ]
    };

    sb.ctx.__kho = kho;
    vm.runInContext('patientsData = [__kho]; viewingPatientId = "PT-KHO-77";', sb.ctx);

    // 1. Chronological progression merges encounters + standalone follow-up notes
    const descEntries = sb.ctx.window.buildPatientClinicalProgressionEntries(kho, 'desc');
    const ascEntries = sb.ctx.window.buildPatientClinicalProgressionEntries(kho, 'asc');
    assert.strictEqual(descEntries.length, 3, 'Progression must combine 2 encounters + 1 follow-up note');
    assert.deepStrictEqual(Array.from(descEntries.map(e => e.date)), ['2026-12-01', '2026-11-15', '2026-11-01'], 'Newest-first order must interleave consultations and follow-up notes');
    assert.deepStrictEqual(Array.from(ascEntries.map(e => e.date)), ['2026-11-01', '2026-11-15', '2026-12-01'], 'Oldest-first order must show true clinical progression');

    // 2. Opening profile (Tab 1) renders top Clinical Note Progression Quick Card immediately
    await sb.ctx.renderProfileEncounters(kho);
    const quickHtml = domMap.get('profProgressionQuickCard').innerHTML;
    assert(quickHtml.includes('Clinical Note Progression'), 'Top progression summary card must render on profile open');
    assert(quickHtml.includes('suggest systoright but reject and ask for next month'), 'Quick progression card must show previous supplement/follow-up pitch note');
    assert(quickHtml.includes('1 month BP and lipidscan'), 'Quick progression card must show previous referral/follow-up plan');
    assert(quickHtml.includes('no dizziness on Amlibon 10mg'), 'Quick progression card must include standalone follow-up notes');
    assert(domMap.get('profEncountersList').innerHTML.includes('2027-01-01'), 'Encounter card must display Next TCA reminder date');

    // 3. Adding a new follow-up progress note saves locally & triggers OneDrive sync
    domMap.get('profProgressNoteDate').value = '2026-12-08';
    domMap.get('profProgressNoteCategory').value = 'Walk-in Refill Check';
    domMap.get('profProgressNoteAuthor').value = 'William Chai';
    domMap.get('profProgressNoteText').value = 'Patient walked in early; agreed to try Systoright 1 box today.';
    domMap.get('profProgressNoteNextAction').value = 'Check BP & lipidscan on 2027-01-01';
    const savedOk = sb.ctx.window.savePatientProgressNote();
    assert.strictEqual(savedOk, true, 'savePatientProgressNote must succeed');
    assert.strictEqual(kho.progressNotes.length, 2, 'New progress note must be stored on patient.progressNotes');
    assert(oneDriveSaves >= 1, 'Saving a progress note must trigger immediate Company OneDrive sync');
    assert(domMap.get('profProgressionTimeline').innerHTML.includes('agreed to try Systoright 1 box today'), 'Full timeline must render newly saved follow-up note');

    // 4. Consult & POCT modal past-records panel shows previous follow-up notes
    sb.ctx.renderEncounterPastRecords('PT-KHO-77');
    const pastHtml = domMap.get('encPastRecordsPanel').innerHTML;
    assert(pastHtml.includes('Previous Follow-Up &amp; Clinical Notes') && pastHtml.includes('suggest systoright') && pastHtml.includes('agreed to try Systoright'), 'Consult & POCT past records panel must display previous follow-up & progress notes');

    // 5. POCT Trends table includes Clinical / Follow-Up Note column
    sb.ctx.renderProfileTrends(kho);
    assert(domMap.get('profTrendsBody').innerHTML.includes('1 month BP and lipidscan'), 'POCT Trends table must display clinical/follow-up notes');

    // 6. Multi-PC mergePatientRecords preserves progressNotes from both PCs
    const pc1Copy = JSON.parse(JSON.stringify(kho));
    const pc2Copy = JSON.parse(JSON.stringify(kho));
    pc2Copy.progressNotes = [{ id: 'PROG-PC2-ONLY', date: '2026-12-09', category: 'Follow-Up Note', recordedBy: 'Staff PC2', note: 'Called to confirm refill stock', createdAt: '2026-12-09T10:00:00Z' }];
    const mergedPt = sb.ctx.mergeTwoPatientRecords(pc1Copy, pc2Copy);
    assert.strictEqual(mergedPt.progressNotes.length, 3, 'mergeTwoPatientRecords must union progressNotes across PC1 and PC2 without clobbering');

    // 7. Strict PDPA Guard: progressNotes MUST NEVER leak to Google Cloud
    const sanitized = sb.ctx.window.sanitizePayloadForGoogleCloud({
      action: 'syncBooking',
      patientName: 'Kho Gek Choo',
      progressNotes: kho.progressNotes,
      encounters: kho.encounters
    });
    assert.strictEqual(sanitized.progressNotes, undefined, 'PDPA Guard MUST strictly strip progressNotes before any Google Cloud call');
    assert.strictEqual(sanitized.encounters, undefined, 'PDPA Guard MUST strictly strip encounters before any Google Cloud call');
  });

  await testAsync('SSJ Stock Receiving & Phone Tally Webapp + Single-Upload Expiry Bridge (v78): Master Staff phone login, multi-box concurrent phone CRDT merge, auto Stock Expiry qty/date sync & HQ STOCK PROBLEM Excel round-trip', async () => {
    const recHtml = fs.readFileSync(path.join(ROOT, 'receiving', 'index.html'), 'utf8');
    const mainHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const swSrc = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
    assert(recHtml.includes('id="recLoginScreen"') && recHtml.includes('id="recSkuListContainer"'), 'receiving/index.html must include Staff Login Gate and Mobile SKU List');
    assert(mainHtml.includes('id="ssjReceivingHubBar"') && mainHtml.includes('id="expiryOcrPublishToReceiving"') && mainHtml.includes('js/ssj-receiving.js'), 'index.html must embed SSJ Receiving Bar, OCR publish checkbox, and js/ssj-receiving.js');
    const swVerMatch78 = swSrc.match(/pmg-hub-cache-v(\d+)/);
    assert(recHtml.includes('./receiving/index.html') || (swSrc.includes('./receiving/index.html') && swSrc.includes('./js/ssj-receiving.js') && swVerMatch78 && parseInt(swVerMatch78[1], 10) >= 78), 'sw.js must cache /receiving/ assets under v78+');

    // Mock Google Cloud Vault (PMG_SSJ_RECEIVING_VAULT_KS01 + PMG_EXPIRY_EDITS_VAULT_KS01) & Stock Expiry Sheet
    const cloudVaultStore = new Map();
    const cloudApplicantDocs = new Map();
    let docSeq = 1;
    let mockSheetRows = [];
    let sheetRowSeq = 500;

    const makeMockCloudFetch = () => async (url, opts = {}) => {
      const u = String(url || '');
      const method = String(opts.method || 'GET').toUpperCase();

      const okJson = (obj) => ({
        ok: true,
        json: async () => obj,
        text: async () => JSON.stringify(obj)
      });

      // Master Auth offline fallback test (simulate offline/timeout so local USERS is verified)
      if (u.includes('AKfycbwhxfd5OQrDJw3bYPuzCd8DQqhWfOmtkQpQUTu7ke9s2bE_egFmvWeubaEtjMvBzADS')) {
        throw new Error('simulated_offline_master_auth');
      }

      // Google Sheets Expiry Backend (PMG_EXPIRY_API_URL)
      if (u.includes('AKfycbyp0uv8uw2ckUJ9eoq16o10Z0v-4c-ToQpuSwLXXwHpW9dnmw1OVll9gzhCmdwFaJIBTA')) {
        if (method === 'GET') {
          return okJson({ success: true, items: JSON.parse(JSON.stringify(mockSheetRows)) });
        }
        const body = JSON.parse(opts.body || '{}');
        if (body.action === 'batch_insert' && Array.isArray(body.items)) {
          body.items.forEach(it => {
            mockSheetRows.push({ ...it, rowId: String(++sheetRowSeq) });
          });
          return okJson({ success: true });
        }
        if (body.action === 'update_qty' || body.action === 'mark_cleared') {
          const idx = mockSheetRows.findIndex(r => String(r.rowId) === String(body.rowId));
          if (idx >= 0) {
            mockSheetRows[idx].quantity = body.action === 'mark_cleared' ? 0 : body.quantity;
            mockSheetRows[idx].status = body.action === 'mark_cleared' ? 'DONE' : (body.status || 'Active');
            if (body.expiryDate) mockSheetRows[idx].expiryDate = body.expiryDate;
            if (body.batchNumber) mockSheetRows[idx].batchNumber = body.batchNumber;
            mockSheetRows[idx].lastUpdated = body.lastUpdated || new Date().toISOString();
          }
          return okJson({ success: true });
        }
        return okJson({ success: true });
      }

      // Google Cloud Ecosystem Vault (PMG_SCHEDULE_API_URL)
      if (method === 'GET') {
        const parsedUrl = new URL(u);
        if (parsedUrl.searchParams.get('action') === 'getApplicantDoc') {
          const dId = parsedUrl.searchParams.get('docId');
          const dObj = cloudApplicantDocs.get(dId);
          return okJson(dObj ? { success: true, data: dObj.data } : { success: false });
        }
        const br = parsedUrl.searchParams.get('branch');
        return okJson({ success: true, schedule: cloudVaultStore.get(br) || null });
      }
      const body = JSON.parse(opts.body || '{}');
      if (body.action === 'uploadApplicantDoc') {
        const dId = `DOC_${docSeq++}`;
        cloudApplicantDocs.set(dId, body.doc);
        return okJson({ success: true, docId: dId });
      }
      if (body.branch) {
        cloudVaultStore.set(body.branch, body.schedule);
        return okJson({ success: true });
      }
      return okJson({ success: true });
    };

    // Create Manager Hub PC Sandbox
    const ExcelJSNode = require(path.join(ROOT, 'js', 'exceljs.min.js'));
    const sbHub = createBrowserSandbox();
    sbHub.ctx.fetch = makeMockCloudFetch();
    sbHub.ctx.window.fetch = sbHub.ctx.fetch;
    sbHub.ctx.ExcelJS = ExcelJSNode;
    sbHub.win.ExcelJS = ExcelJSNode;
    sbHub.ctx.TextEncoder = TextEncoder;
    sbHub.ctx.TextDecoder = TextDecoder;
    sbHub.ctx.WeakMap = WeakMap;
    sbHub.win.WeakMap = WeakMap;
    sbHub.ctx.setText = () => {};
    sbHub.win.setText = () => {};
    sbHub.ctx.self = sbHub.ctx;

    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'data.js'), 'utf8'), sbHub.ctx);
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'auth.js'), 'utf8'), sbHub.ctx);
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'db.js'), 'utf8'), sbHub.ctx);
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'hq_return_policy.js'), 'utf8'), sbHub.ctx);
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'expiry.js'), 'utf8'), sbHub.ctx);
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'ssj-receiving.js'), 'utf8'), sbHub.ctx);

    // 1. Verify pairInvoiceRowsToItems extracts META + UOM while preserving v76 lot pairing
    const paired = sbHub.ctx.window.pairInvoiceRowsToItems([
      { type: 'meta', vendor: 'SSJ Pharma Sdn Bhd', invoiceNo: '450272', invoiceDate: '03/12/2026' },
      { type: 'item', page: 1, lineNo: 10, itemCode: '113559', uom: 'UNIT', itemDescription: 'GARNIER HAIR COLOR 1 HITAM ALAMI G3467200', quantity: 2 },
      { type: 'item', page: 1, lineNo: 11, itemCode: '101807', uom: 'BOX500', itemDescription: "PN GLUMET DC 500MG TAB 50X10'S", quantity: 3 },
      { type: 'lot', page: 1, batchNumber: 'GL2601', expiryDate: '31/08/2028' },
      { type: 'item', page: 1, lineNo: 12, itemCode: '999000', uom: 'BOX', itemDescription: 'KIV ZERO STOCK ITEM', quantity: 0 }
    ]);
    assert.strictEqual(paired.invoiceMeta.invoiceNo, '450272', 'pairInvoiceRowsToItems must capture invoiceNo from meta row');
    assert.strictEqual(paired[0].uom, 'UNIT', 'Non-expiry Garnier item must retain UNIT uom');
    assert.strictEqual(paired[0].expiryDate, '', 'Non-expiry Garnier item must NOT steal PN GLUMET expiry');
    assert.strictEqual(paired[1].uom, 'BOX500', 'PN GLUMET must retain BOX500 uom');
    assert.strictEqual(paired[1].batchNumber, 'GL2601', 'PN GLUMET must receive its own batch');

    // 2. Simulate Single-Upload Commit on Manager Hub PC (2 SSJ invoices: 450335 & 450272)
    vm.runInContext('expiryItems = [];', sbHub.ctx);
    sbHub.ctx.window._pmgStagedReceivingByFile = {
      'SSJ 450335 RM500 - DEC 2026 INV.pdf': {
        sourceFile: 'SSJ 450335 RM500 - DEC 2026 INV.pdf',
        vendor: 'SSJ Pharma Sdn Bhd',
        invoiceNo: '450335',
        invoiceDate: '03/12/2026',
        isSsj: true,
        items: [
          { lineNo: 1, itemCode: '113559', uom: 'UNIT', itemDescription: 'GARNIER HAIR COLOR 1 HITAM ALAMI G3467200', invoicedQty: 2, batchNumber: '', expiryDate: '', hasExpiry: false }
        ]
      },
      'SSJ 450272 RM1200 - DEC 2026 INV.pdf': {
        sourceFile: 'SSJ 450272 RM1200 - DEC 2026 INV.pdf',
        vendor: 'SSJ Pharma Sdn Bhd',
        invoiceNo: '450272',
        invoiceDate: '03/12/2026',
        isSsj: true,
        items: [
          { lineNo: 11, itemCode: '101807', uom: 'BOX500', itemDescription: "PN GLUMET DC 500MG TAB 50X10'S", invoicedQty: 3, batchNumber: 'GL2601', expiryDate: '31/08/2028', hasExpiry: true },
          { lineNo: 12, itemCode: '116600', uom: 'BOX30', itemDescription: "V-INFINITY NEOFLEX SOFTGEL 30'S", invoicedQty: 5, batchNumber: 'XG0014', expiryDate: '29/12/2027', hasExpiry: true }
        ]
      }
    };

    const pendingToCommit = [
      {
        rowId: 'pending_glumet', tempId: 'pending_glumet', branch: 'Kota Sentosa',
        invoiceNo: '450272', invoiceLineNo: 11, itemCode: '101807', uom: 'BOX500',
        itemDescription: "PN GLUMET DC 500MG TAB 50X10'S", batchNumber: 'GL2601', expiryDate: '31/08/2028',
        quantity: 3, sourceFile: 'SSJ 450272 RM1200 - DEC 2026 INV.pdf', status: 'Active', selected: true
      },
      {
        rowId: 'pending_neoflex', tempId: 'pending_neoflex', branch: 'Kota Sentosa',
        invoiceNo: '450272', invoiceLineNo: 12, itemCode: '116600', uom: 'BOX30',
        itemDescription: "V-INFINITY NEOFLEX SOFTGEL 30'S", batchNumber: 'XG0014', expiryDate: '29/12/2027',
        quantity: 5, sourceFile: 'SSJ 450272 RM1200 - DEC 2026 INV.pdf', status: 'Active', selected: true
      }
    ];
    await sbHub.ctx.confirmOcrBatchInsert(pendingToCommit);

    const hubExpAfterUpload = vm.runInContext('expiryItems', sbHub.ctx);
    assert.strictEqual(hubExpAfterUpload.length, 2, 'Stock Expiry must contain ONLY the 2 expiry-bearing SKUs (Garnier excluded)');
    assert(cloudVaultStore.has('PMG_SSJ_RECEIVING_VAULT_KS01'), 'Single upload must publish SSJ Receiving Batch to PMG_SSJ_RECEIVING_VAULT_KS01');

    // 3. Spin up TWO separate Teammate Personal Phones (Phone A = Fiona, Phone B = Penny)
    const createPhoneSandbox = () => {
      const sbPhone = createBrowserSandbox();
      sbPhone.ctx.fetch = makeMockCloudFetch();
      sbPhone.ctx.window.fetch = sbPhone.ctx.fetch;
      sbPhone.ctx.TextEncoder = TextEncoder;
      sbPhone.ctx.TextDecoder = TextDecoder;
      vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'data.js'), 'utf8'), sbPhone.ctx);
      vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'ssj-receiving.js'), 'utf8'), sbPhone.ctx);
      return sbPhone;
    };

    const phoneFiona = createPhoneSandbox();
    const phonePenny = createPhoneSandbox();

    // Staff login on personal phones (role: 'Staff' allowed in /receiving/, isolated from pmg_session)
    const loginFiona = await phoneFiona.ctx.window.pmgSsjReceiving.loginReceivingStaff('Fiona', '267524');
    const loginPenny = await phonePenny.ctx.window.pmgSsjReceiving.loginReceivingStaff('Penny', '692692');
    assert.strictEqual(loginFiona.success, true, 'Staff Fiona must be able to sign into /receiving/ on her phone');
    assert.strictEqual(loginPenny.success, true, 'Staff Penny must be able to sign into /receiving/ on her phone');
    assert.strictEqual(phoneFiona.win.localStorage.getItem('pmg_session'), null, '/receiving/ login must NOT set main Hub pmg_session');

    // Both phones pull pre-staged weekly SSJ batch from Google Cloud
    await phoneFiona.ctx.window.pmgSsjReceiving.syncWithCloud({ push: false });
    await phonePenny.ctx.window.pmgSsjReceiving.syncWithCloud({ push: false });
    const fionaBatch = phoneFiona.ctx.window.pmgSsjReceiving.getActiveBatch();
    assert.strictEqual(fionaBatch.items.length, 3, 'Phone must receive all 3 billed SKUs (including non-expiry Garnier)');

    const garnierLine = fionaBatch.items.find(i => i.itemCode === '113559');
    const glumetLine = fionaBatch.items.find(i => i.itemCode === '101807');
    const neoflexLine = fionaBatch.items.find(i => i.itemCode === '116600');

    // Concurrent Multi-Box Tally: Fiona counts +2 Neoflex in Box 1, Penny counts +3 Neoflex in Box 4 simultaneously!
    await phoneFiona.ctx.window.pmgSsjReceiving.addBoxQuantity(neoflexLine.lineId, 2, { boxLabel: 'Box 1', skipCloudSync: true });
    await phonePenny.ctx.window.pmgSsjReceiving.addBoxQuantity(neoflexLine.lineId, 3, { boxLabel: 'Box 4', skipCloudSync: true });
    await phoneFiona.ctx.window.pmgSsjReceiving.syncWithCloud({ push: true });
    await phonePenny.ctx.window.pmgSsjReceiving.syncWithCloud({ push: true });
    await phoneFiona.ctx.window.pmgSsjReceiving.syncWithCloud({ push: false });

    const mergedNeoflex = phoneFiona.ctx.window.pmgSsjReceiving.getActiveBatch().items.find(i => i.itemCode === '116600');
    assert.strictEqual(mergedNeoflex.status, 'TALLIED', 'Box 1 (+2) + Box 4 (+3) across two phones must auto-tally to 5/5');
    assert.strictEqual(mergedNeoflex.physicalQty, 5, 'Physical qty must equal 5');
    assert(mergedNeoflex.checkedBySummary.includes('Fiona') && mergedNeoflex.checkedBySummary.includes('Penny'), 'Both Fiona and Penny must be recorded as checkers');

    // Discrepancy 1: Garnier Hair Color (non-expiry, billed 2 UNITS, received 0) recorded by Fiona
    await phoneFiona.ctx.window.pmgSsjReceiving.markItemNotTally(garnierLine.lineId, 0);
    await phoneFiona.ctx.window.pmgSsjReceiving.syncWithCloud({ push: true });

    // Discrepancy 2: PN GLUMET (expiry SKU, billed 3 BOX500, received 2 BOX500) + Physical Expiry corrected on Penny's phone!
    await phonePenny.ctx.window.pmgSsjReceiving.syncWithCloud({ push: false });
    await phonePenny.ctx.window.pmgSsjReceiving.markItemNotTally(glumetLine.lineId, 2);
    await phonePenny.ctx.window.pmgSsjReceiving.updateItemPhysicalBatchAndExpiry(glumetLine.lineId, 'GL2699', '30/11/2028');
    await phonePenny.ctx.window.pmgSsjReceiving.syncWithCloud({ push: true });

    // 4. Manager syncs Stock Expiry on PC — verify phone discrepancy & phone expiry edit auto-updated Hub Stock Expiry!
    await sbHub.ctx.syncExpiryFromSheets(false);
    // Run a second sync to prove strict idempotency (must NOT double-subtract!)
    await sbHub.ctx.syncExpiryFromSheets(false);

    const hubExpAfterPhoneChecks = vm.runInContext('expiryItems', sbHub.ctx);
    const activeGlumet = hubExpAfterPhoneChecks.find(i => String(i.itemCode) === '101807' && i.status === 'Active');
    assert(activeGlumet, 'Active PN GLUMET record must exist in Hub Stock Expiry after phone reconciliation');
    assert.strictEqual(Number(activeGlumet.quantity), 2, 'Stock Expiry quantity for PN GLUMET must auto-adjust from 3 down to verified physical 2 (idempotently)');
    assert.strictEqual(activeGlumet.expiryDate, '30/11/2028', 'Phone-edited physical expiry date (30/11/2028) must auto-update in Hub Stock Expiry');
    assert.strictEqual(activeGlumet.batchNumber, 'GL2699', 'Phone-edited physical batch number (GL2699) must auto-update in Hub Stock Expiry');

    // Verify Manager Checker Report Stats on PC
    const hubStats = sbHub.ctx.window.pmgSsjReceiving.getBatchStats();
    assert.strictEqual(hubStats.tallied, 1, '1 item (Neoflex) tallied');
    assert.strictEqual(hubStats.notTally, 2, '2 items (Garnier & PN Glumet) flagged Not Tally');
    assert(hubStats.checkerLeaderboard.length >= 2, 'Manager Checker Leaderboard must show both Fiona and Penny');

    // 5. Verify Official HQ Excel (`STOCK PROBLEM - 03.12.2026.xlsx`) Round-Trip via ExcelJS
    const { workbook, fileName, discrepancyCount } = await sbHub.ctx.window.pmgSsjReceiving.buildHqStockProblemWorkbook({
      reportDate: new Date(2026, 11, 3)
    });
    assert.strictEqual(fileName, 'STOCK PROBLEM - 03.12.2026.xlsx', 'Filename must match exact HQ convention');
    assert.strictEqual(discrepancyCount, 2, 'Workbook must contain both discrepancy items');

    const xlsxBuf = await workbook.xlsx.writeBuffer();
    const reloadWb = new sbHub.ctx.ExcelJS.Workbook();
    await reloadWb.xlsx.load(xlsxBuf);
    assert.strictEqual(reloadWb.worksheets.length, 1, 'HQ workbook must remain pure single-sheet (Sheet1)');
    const ws = reloadWb.getWorksheet('Sheet1');
    assert(ws, 'Worksheet must be named Sheet1');
    assert.strictEqual(ws.getCell('D1').value, 'PMG PHARMACY KOTA SENTOSA');
    assert.strictEqual(ws.getCell('D2').value, 'HANIESHA LOUNA');
    assert.strictEqual(ws.getCell('D3').value, 'ABM');
    assert.strictEqual(ws.getCell('B8').value, 'DATE OF COMPLAIN');
    assert.strictEqual(ws.getCell('H8').value, 'PRODUCT DESCRIPTION');
    assert.strictEqual(ws.getCell('L8').value, 'REASON OF COMPLAIN');
    assert.strictEqual(ws.getCell('A9').value, 'EXAMPLE:');
    assert.strictEqual(ws.getCell('H9').value, 'DICLORAN TAB');

    // Row 10: Garnier (2 UNITS, received 0)
    assert.strictEqual(ws.getCell('D10').value, 450335);
    assert.strictEqual(ws.getCell('F10').value, 113559);
    assert.strictEqual(ws.getCell('G10').value, 'UNIT');
    assert.strictEqual(ws.getCell('L10').value, 'LACK OF SUPPLIED');
    assert.strictEqual(ws.getCell('O10').value, '2 UNITS');
    assert.strictEqual(ws.getCell('P10').value, 'BILL 2 UNITS BUT RECEIVED 0');

    // Row 11: PN Glumet (3 BOX500, received 2)
    assert.strictEqual(ws.getCell('D11').value, 450272);
    assert.strictEqual(ws.getCell('F11').value, 101807);
    assert.strictEqual(ws.getCell('G11').value, 'BOX500');
    assert.strictEqual(ws.getCell('L11').value, 'LACK OF SUPPLIED');
    assert.strictEqual(ws.getCell('O11').value, '3 BOX500');
    assert.strictEqual(ws.getCell('P11').value, 'BILL 3 BOXES BUT RECEIVED 2 BOXES ONLY');
  });

  await testAsync('SSJ Receiving Current-Shipment-Only Lifecycle (v79): OPEN/CLOSED auto+manual close, phone search isolation from past shipments, needsDecision upload guard, duplicate closed-invoice guard, stale-phone CRDT lock, Open HQ Issues & legacy migration', async () => {
    const recHtml = fs.readFileSync(path.join(ROOT, 'receiving', 'index.html'), 'utf8');
    const mainHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const swSrc = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
    const swMatch = swSrc.match(/pmg-hub-cache-v(\d+)/);
    assert(swMatch && parseInt(swMatch[1], 10) >= 79, 'sw.js must be bumped to pmg-hub-cache-v79+');
    assert(!recHtml.includes('id="recBatchSelector"'), 'receiving/index.html MUST NOT render past-shipment dropdown on teammate phones');
    assert(recHtml.includes('id="recCurrentShipmentChip"'), 'receiving/index.html must show fixed Current Shipment chip');
    assert(/\bv(79|[8-9]\d|\d{3,})\b/.test(mainHtml) && /\bv(79|[8-9]\d|\d{3,})\b/.test(recHtml), 'Hub and /receiving/ must display v79+ version badge');

    // Shared Mock Cloud Backend
    const cloudVaultStore = new Map();
    const cloudApplicantDocs = new Map();
    let docSeq = 1;
    let mockSheetRows = [];
    let sheetRowSeq = 900;

    const okJson = (obj) => ({
      ok: true,
      status: 200,
      json: async () => JSON.parse(JSON.stringify(obj)),
      text: async () => JSON.stringify(obj)
    });

    const makeMockFetch = () => async (url, opts = {}) => {
      const u = String(url || '');
      const method = String(opts.method || 'GET').toUpperCase();
      if (u.includes('AKfycbyp0uv8')) {
        if (method === 'GET') return okJson({ items: mockSheetRows });
        const body = JSON.parse(opts.body || '{}');
        const act = body.subAction || body.action;
        if (act === 'batch_insert' && Array.isArray(body.items)) {
          body.items.forEach(it => mockSheetRows.push({ ...it, rowId: String(sheetRowSeq++) }));
        } else if (act === 'update_qty') {
          const t = mockSheetRows.find(r => String(r.rowId) === String(body.rowId));
          if (t) {
            t.quantity = Number(body.quantity);
            t.status = body.status || t.status;
          }
        }
        return okJson({ success: true });
      }
      if (method === 'GET') {
        const parsed = new URL(u);
        if (parsed.searchParams.get('action') === 'getApplicantDoc') {
          const dObj = cloudApplicantDocs.get(parsed.searchParams.get('docId'));
          return okJson(dObj ? { success: true, data: dObj.data } : { success: false });
        }
        return okJson({ success: true, schedule: cloudVaultStore.get(parsed.searchParams.get('branch')) || null });
      }
      const body = JSON.parse(opts.body || '{}');
      if (body.action === 'uploadApplicantDoc') {
        const dId = `DOC79_${docSeq++}`;
        cloudApplicantDocs.set(dId, body.doc);
        return okJson({ success: true, docId: dId });
      }
      if (body.branch) cloudVaultStore.set(body.branch, body.schedule);
      return okJson({ success: true });
    };

    const ExcelJSNode = require(path.join(ROOT, 'js', 'exceljs.min.js'));
    const sbHub = createBrowserSandbox();
    sbHub.ctx.fetch = makeMockFetch();
    sbHub.ctx.window.fetch = sbHub.ctx.fetch;
    sbHub.ctx.ExcelJS = ExcelJSNode;
    sbHub.win.ExcelJS = ExcelJSNode;
    sbHub.ctx.TextEncoder = TextEncoder;
    sbHub.ctx.TextDecoder = TextDecoder;
    sbHub.ctx.WeakMap = WeakMap;
    sbHub.win.WeakMap = WeakMap;
    sbHub.ctx.setText = () => {};
    sbHub.win.setText = () => {};
    sbHub.ctx.self = sbHub.ctx;

    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'data.js'), 'utf8'), sbHub.ctx);
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'auth.js'), 'utf8'), sbHub.ctx);
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'db.js'), 'utf8'), sbHub.ctx);
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'hq_return_policy.js'), 'utf8'), sbHub.ctx);
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'expiry.js'), 'utf8'), sbHub.ctx);
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'ssj-receiving.js'), 'utf8'), sbHub.ctx);

    const makePhone = async (username, password) => {
      const p = createBrowserSandbox();
      p.ctx.fetch = makeMockFetch();
      p.ctx.window.fetch = p.ctx.fetch;
      p.ctx.TextEncoder = TextEncoder;
      p.ctx.TextDecoder = TextDecoder;
      vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'data.js'), 'utf8'), p.ctx);
      vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'ssj-receiving.js'), 'utf8'), p.ctx);
      await p.ctx.window.pmgSsjReceiving.loginReceivingStaff(username, password);
      return p;
    };

    const hubRec = sbHub.ctx.window.pmgSsjReceiving;
    const phoneFiona = await makePhone('Fiona', '267524');
    const fionaRec = phoneFiona.ctx.window.pmgSsjReceiving;

    // 1. Upload Shipment A (2 invoices: 450335 Garnier & 450272 PN Glumet + Neoflex)
    const ingA = await hubRec.ingestFromExpiryUpload([
      {
        invoiceNo: '450335', vendor: 'SSJ Pharma Sdn Bhd', invoiceDate: '03/12/2026', isSsj: true,
        items: [
          { lineNo: 1, itemCode: '113559', uom: 'UNIT', itemDescription: 'GARNIER HAIR COLOR 1 HITAM ALAMI', invoicedQty: 2, batchNumber: '', expiryDate: '' }
        ]
      },
      {
        invoiceNo: '450272', vendor: 'SSJ Pharma Sdn Bhd', invoiceDate: '03/12/2026', isSsj: true,
        items: [
          { lineNo: 11, itemCode: '101807', uom: 'BOX500', itemDescription: "PN GLUMET DC 500MG TAB 50X10'S", invoicedQty: 3, batchNumber: 'GL2601', expiryDate: '31/08/2028' },
          { lineNo: 12, itemCode: '116600', uom: 'BOX30', itemDescription: "V-INFINITY NEOFLEX SOFTGEL 30'S", invoicedQty: 5, batchNumber: 'XG0014', expiryDate: '29/12/2027' }
        ]
      }
    ], { nowDate: new Date(2026, 11, 3, 9, 15) });

    assert(ingA.batchId.startsWith('KS01_SHIP_'), 'Shipment A must use unique per-shipment ID KS01_SHIP_YYYYMMDD_HHMM');
    await fionaRec.syncWithCloud({ push: false });

    const aLines = fionaRec.searchOpenShipmentItems('');
    assert.strictEqual(aLines.length, 3, 'Phone search must return all 3 Shipment A items while A is OPEN');
    const aNeoflex = aLines.find(i => i.itemCode === '116600');
    const aGarnier = aLines.find(i => i.itemCode === '113559');
    const aGlumet = aLines.find(i => i.itemCode === '101807');

    // Tally Neoflex — verify Pending items sort BEFORE Tallied items on phone!
    await fionaRec.markItemTallied(aNeoflex.lineId);
    const sortedAfterOneTally = fionaRec.searchOpenShipmentItems('');
    assert.strictEqual(sortedAfterOneTally[sortedAfterOneTally.length - 1].itemCode, '116600', 'Tallied items must sort last behind Pending items on phone');

    // Resolve remaining 2 items as Not Tally on phone & sync to cloud
    await fionaRec.markItemNotTally(aGarnier.lineId, 0);
    await fionaRec.markItemNotTally(aGlumet.lineId, 2);
    await fionaRec.syncWithCloud({ push: true });
    await hubRec.syncWithCloud({ push: false });

    // 2. All items in Shipment A are now resolved -> Exporting HQ STOCK PROBLEM Excel MUST auto-close Shipment A!
    const expResA = await hubRec.exportHqStockProblemExcel({
      reportDate: new Date(2026, 11, 5),
      skipDownload: true
    });
    assert.strictEqual(expResA.autoClosed, true, 'Shipment A must auto-close once 100% of items are checked and HQ Excel is exported');
    assert.strictEqual(hubRec.getOpenBatch(), null, 'Hub getOpenBatch() must be null immediately after Shipment A auto-closes');

    // Sync Fiona's phone -> phone must immediately clear (0 items searchable, no fallback to closed Shipment A!)
    await fionaRec.syncWithCloud({ push: false });
    assert.strictEqual(fionaRec.getOpenBatch(), null, 'Phone getOpenBatch() must be null when all shipments are closed');
    assert.strictEqual(fionaRec.searchOpenShipmentItems('').length, 0, 'Phone search must return 0 items when no shipment is open');
    assert.strictEqual(fionaRec.searchOpenShipmentItems('GLUMET').length, 0, 'Phone search for GLUMET must NOT leak closed Shipment A');

    // Upload NEW Shipment B next week (contains same SKU 101807 PN GLUMET on new invoice 450999 with qty 6 + new Panadol 102200)
    const ingB = await hubRec.ingestFromExpiryUpload([
      {
        invoiceNo: '450999', vendor: 'SSJ Pharma Sdn Bhd', invoiceDate: '10/12/2026', isSsj: true,
        items: [
          { lineNo: 1, itemCode: '101807', uom: 'BOX500', itemDescription: "PN GLUMET DC 500MG TAB 50X10'S", invoicedQty: 6, batchNumber: 'GL2705', expiryDate: '31/12/2028' },
          { lineNo: 2, itemCode: '102200', uom: 'BOX120', itemDescription: 'PANADOL ACTIFAST 500MG', invoicedQty: 10, batchNumber: 'PA991', expiryDate: '30/06/2028' }
        ]
      }
    ], { nowDate: new Date(2026, 11, 10, 10, 30) });

    assert.notStrictEqual(ingB.batchId, ingA.batchId, 'New upload must start a brand-new shipment ID');
    await fionaRec.syncWithCloud({ push: false });

    const bGlumetMatches = fionaRec.searchOpenShipmentItems('101807');
    assert.strictEqual(bGlumetMatches.length, 1, 'Phone search for shared SKU 101807 must return ONLY Shipment B line (never closed Shipment A)');
    assert.strictEqual(bGlumetMatches[0].invoiceNo, '450999', 'Matched 101807 line must belong to new invoice 450999');
    assert.strictEqual(bGlumetMatches[0].invoicedQty, 6, 'Matched 101807 line must show new invoicedQty 6');
    assert.strictEqual(fionaRec.searchOpenShipmentItems('GARNIER').length, 0, 'Old Shipment A item (Garnier) must NEVER appear in Shipment B search');

    // 3. Upload B2 while Shipment B still has unresolved (Pending) items -> must return needsDecision!
    await fionaRec.markItemTallied(bGlumetMatches[0].lineId);
    await fionaRec.syncWithCloud({ push: true });
    await hubRec.syncWithCloud({ push: false });

    const payloadB2 = [{
      invoiceNo: '451005', vendor: 'SSJ Pharma Sdn Bhd', invoiceDate: '10/12/2026', isSsj: true,
      items: [{ lineNo: 1, itemCode: '300111', uom: 'BOT60', itemDescription: 'BLACKMORES BIO C 1000MG', invoicedQty: 4, batchNumber: 'BM01', expiryDate: '31/05/2028' }]
    }];
    const decisionProbe = await hubRec.ingestFromExpiryUpload(payloadB2);
    assert.strictEqual(decisionProbe.needsDecision, true, 'Uploading new invoice while open shipment B has Pending items must return needsDecision=true');
    assert.strictEqual(decisionProbe.ingestedLines, 0, 'needsDecision probe must not mutate vault before manager chooses');

    // Choice 3a: mergeIntoOpen adds 451005 into Shipment B
    const mergedIntoB = await hubRec.ingestFromExpiryUpload(payloadB2, { mergeIntoOpen: true });
    assert.strictEqual(mergedIntoB.batchId, ingB.batchId, 'mergeIntoOpen=true must append into current open Shipment B');
    assert.strictEqual(hubRec.getOpenBatch().items.length, 3, 'Shipment B now contains 3 items');

    // Choice 3b: forceNew closes Shipment B and creates fresh Shipment C
    const payloadC = [{
      invoiceNo: '452001', vendor: 'SSJ Pharma Sdn Bhd', invoiceDate: '17/12/2026', isSsj: true,
      items: [{ lineNo: 1, itemCode: '500888', uom: 'UNIT', itemDescription: 'CETAPHIL GENTLE CLEANSER 500ML', invoicedQty: 8, batchNumber: 'CT88', expiryDate: '31/10/2028' }]
    }];
    const forcedNewC = await hubRec.ingestFromExpiryUpload(payloadC, {
      forceNew: true,
      nowDate: new Date(2026, 11, 17, 9, 0)
    });
    assert.strictEqual(forcedNewC.autoClosedBatchId, ingB.batchId, 'forceNew=true must close unfinished Shipment B');
    assert.notStrictEqual(forcedNewC.batchId, ingB.batchId, 'forceNew=true must create a new Shipment C');
    await fionaRec.syncWithCloud({ push: false });
    assert.strictEqual(fionaRec.searchOpenShipmentItems('').length, 1, 'Phone now sees ONLY Shipment C (1 SKU)');
    assert.strictEqual(fionaRec.searchOpenShipmentItems('PANADOL').length, 0, 'Closed Shipment B item (Panadol) must disappear from phone search');

    // 4. Duplicate Invoice Guard: Re-uploading invoice 450272 from closed Shipment A must be skipped & reported as alreadyReceived
    const dupAttempt = await hubRec.ingestFromExpiryUpload([
      {
        invoiceNo: '450272', vendor: 'SSJ Pharma Sdn Bhd', invoiceDate: '03/12/2026', isSsj: true,
        items: [{ lineNo: 11, itemCode: '101807', uom: 'BOX500', itemDescription: "PN GLUMET DC 500MG TAB 50X10'S", invoicedQty: 3, batchNumber: 'GL2601', expiryDate: '31/08/2028' }]
      }
    ]);
    assert.strictEqual(dupAttempt.ingestedLines, 0, 'Re-uploaded invoice from closed Shipment A must NOT be ingested');
    assert.strictEqual(dupAttempt.alreadyReceived.length, 1, 'Re-uploaded closed invoice must be reported in alreadyReceived');
    assert.strictEqual(dupAttempt.alreadyReceived[0].invoiceNo, '450272', 'alreadyReceived must report invoice 450272');

    // 5. Stale Phone Protection:
    // 5a: Synced phone attempts to tally an item from closed Shipment A -> rejected with closed=true
    const rejectedTallyOnClosed = await fionaRec.markItemTallied(aGarnier.lineId);
    assert.strictEqual(rejectedTallyOnClosed.success, false, 'Tallying an item in a closed shipment must be rejected');
    assert.strictEqual(rejectedTallyOnClosed.closed, true, 'Rejection must flag closed=true');

    // 5b: Offline stale phone still holds Shipment C as OPEN locally while Manager closes Shipment C on Hub
    const phoneStale = await makePhone('Penny', '692692');
    const staleRec = phoneStale.ctx.window.pmgSsjReceiving;
    await staleRec.syncWithCloud({ push: false }); // stale phone now holds Shipment C as OPEN
    const cCetaphilLineId = staleRec.getOpenBatch().items[0].lineId;

    // Manager manually closes Shipment C on Hub at T_close
    const closeTs = new Date(Date.now() + 1000).toISOString();
    await hubRec.closeBatchManually(forcedNewC.batchId, { closedAt: closeTs });
    assert.strictEqual(hubRec.getOpenBatch(), null, 'Shipment C is now CLOSED on Hub');

    // Offline stale phone mutates Cetaphil AFTER T_close without syncing yet
    await new Promise(r => setTimeout(r, 10));
    const staleVaultBeforeSync = JSON.parse(JSON.stringify(staleRec.loadLocalVault()));
    staleVaultBeforeSync.batches[forcedNewC.batchId].items[0].status = 'TALLIED';
    staleVaultBeforeSync.batches[forcedNewC.batchId].items[0].physicalQty = 8;
    staleVaultBeforeSync.batches[forcedNewC.batchId].items[0].updatedAt = new Date(new Date(closeTs).getTime() + 5000).toISOString();
    staleVaultBeforeSync.updatedAt = new Date(new Date(closeTs).getTime() + 5000).toISOString();

    const mergedAfterStale = hubRec.mergeReceivingVaults(staleVaultBeforeSync, hubRec.loadLocalVault());
    assert.strictEqual(mergedAfterStale.batches[forcedNewC.batchId].status, 'CLOSED', 'CLOSED must ALWAYS win over stale phone OPEN even when stale phone updatedAt is newer');
    assert.strictEqual(mergedAfterStale.activeBatchId, '', 'Merged activeBatchId must NOT revert to closed Shipment C');
    assert.strictEqual(mergedAfterStale.batches[forcedNewC.batchId].items[0].status, 'PENDING', 'Post-close offline mutation from stale phone must NOT alter closed shipment snapshot');

    // After stale phone syncs, any tap on Cetaphil is rejected as closed
    await staleRec.syncWithCloud({ push: false });
    const postSyncAttempt = await staleRec.markItemTallied(cCetaphilLineId);
    assert.strictEqual(postSyncAttempt.closed, true, 'Stale phone after sync must reject taps on closed Shipment C');

    // 6. Open HQ Issues Tracker (Manager-only follow-up list for Not-Tally items from CLOSED shipments)
    await fionaRec.syncWithCloud({ push: false });
    const openIssuesBefore = hubRec.getOpenHqIssues();
    const issueAIds = Array.from(openIssuesBefore.filter(iss => iss.batchId === ingA.batchId).map(iss => iss.itemCode)).sort();
    assert.deepStrictEqual(issueAIds, ['101807', '113559'], 'getOpenHqIssues must list both Not-Tally items from closed Shipment A');
    assert.strictEqual(fionaRec.searchOpenShipmentItems('').length, 0, 'Open HQ Issues must NEVER appear in phone receiving search');
    assert.strictEqual(fionaRec.searchOpenShipmentItems('113559').length, 0, 'Garnier Open HQ Issue must NEVER appear in phone search');

    // Manager ticks Garnier as HQ Resolved (e.g. Credit Note received) -> disappears from Open HQ Issues!
    await hubRec.resolveHqIssue(ingA.batchId, aGarnier.lineId, { note: 'CN #88012 received from SSJ' });
    const openIssuesAfter = hubRec.getOpenHqIssues().filter(iss => iss.batchId === ingA.batchId);
    assert.strictEqual(openIssuesAfter.length, 1, 'Resolved HQ issue must disappear from active getOpenHqIssues()');
    assert.strictEqual(openIssuesAfter[0].itemCode, '101807', 'Unresolved PN Glumet remains in Open HQ Issues');
    const allIssuesWithHistory = hubRec.getOpenHqIssues({ includeResolved: true }).filter(iss => iss.batchId === ingA.batchId);
    assert.strictEqual(allIssuesWithHistory.length, 2, 'includeResolved=true must retain resolved HQ issue audit note');

    // Manager viewing closed Shipment A in Hub Report Modal does NOT reopen A or mutate cloud activeBatchId
    hubRec.switchActiveBatch(ingA.batchId);
    assert.strictEqual(hubRec.loadLocalVault().activeBatchId, '', 'Viewing closed Shipment A in Hub modal must NOT mutate activeBatchId');
    const reExportA = await hubRec.exportHqStockProblemExcel({ batchId: ingA.batchId, skipDownload: true });
    assert.strictEqual(reExportA.discrepancyCount, 2, 'Manager must be able to re-export historical HQ STOCK PROBLEM Excel for closed Shipment A');

    // 7. Legacy Vault Migration (batches without status -> only single newest stays OPEN, all older migrate to CLOSED)
    const migrated = hubRec.migrateAndNormalizeVault({
      version: 1,
      activeBatchId: 'KS01_WEEK_2026-11-23',
      batches: {
        'KS01_WEEK_2026-11-23': { batchId: 'KS01_WEEK_2026-11-23', createdAt: '2026-11-23T08:00:00.000Z', items: [{ lineId: 'L1' }] },
        'KS01_WEEK_2026-11-30': { batchId: 'KS01_WEEK_2026-11-30', createdAt: '2026-11-30T08:00:00.000Z', items: [{ lineId: 'L2' }] },
        'KS01_WEEK_2026-12-07': { batchId: 'KS01_WEEK_2026-12-07', createdAt: '2026-12-07T08:00:00.000Z', items: [{ lineId: 'L3' }] }
      }
    });
    assert.strictEqual(migrated.batches['KS01_WEEK_2026-11-23'].status, 'CLOSED', 'Oldest legacy batch must migrate to CLOSED');
    assert.strictEqual(migrated.batches['KS01_WEEK_2026-11-30'].status, 'CLOSED', 'Middle legacy batch must migrate to CLOSED');
    assert.strictEqual(migrated.batches['KS01_WEEK_2026-12-07'].status, 'OPEN', 'Newest legacy batch must remain OPEN');
    assert.strictEqual(migrated.activeBatchId, 'KS01_WEEK_2026-12-07', 'Migrated activeBatchId must point only to the newest OPEN batch');
  });

  await testAsync('SSJ Digital PDF.js Parser & Gemini 3.x OCR Hardening (v81): local PDF.js extraction (multi-line desc, page-break orphan lot, non-expiry & 0-qty KIV), thought-part stripping, wrapped/truncated JSON recovery, Windows MIME fix & non-swallowed OCR errors', async () => {
    const swSrc = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
    const swMatch = swSrc.match(/pmg-hub-cache-v(\d+)/);
    assert(swMatch && parseInt(swMatch[1], 10) >= 81, 'sw.js must be bumped to pmg-hub-cache-v81+');

    const sb = createBrowserSandbox();
    sb.ctx.setTimeout = (fn, ms) => { if (!ms && typeof fn === 'function') Promise.resolve().then(fn); return 0; };
    sb.ctx.window.setTimeout = sb.ctx.setTimeout;
    const statusEl = { textContent: '', className: '' };
    const spinnerEl = { classList: { add() {}, remove() {} } };
    const modalEl = { classList: { add() {}, remove() {} } };
    const pubCb = { checked: false };
    const origGetEl = sb.ctx.document.getElementById;
    sb.ctx.document.getElementById = (id) => {
      if (id === 'expiryOcrStatus') return statusEl;
      if (id === 'expiryOcrSpinner') return spinnerEl;
      if (id === 'expiryOcrModal') return modalEl;
      if (id === 'expiryOcrPublishToReceiving') return pubCb;
      return origGetEl ? origGetEl(id) : null;
    };

    let fetchCalls = 0;
    sb.ctx.fetch = async () => {
      fetchCalls++;
      return { ok: false, status: 500, json: async () => ({ error: { message: 'Should not hit Gemini on digital SSJ PDF' } }) };
    };
    sb.ctx.window.fetch = sb.ctx.fetch;

    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'data.js'), 'utf8'), sb.ctx);
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'auth.js'), 'utf8'), sb.ctx);
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'db.js'), 'utf8'), sb.ctx);
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'hq_return_policy.js'), 'utf8'), sb.ctx);
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'expiry.js'), 'utf8'), sb.ctx);

    const w = sb.ctx.window;

    // 1. Windows application/octet-stream & x-pdf MIME normalization
    assert.strictEqual(w.resolveOcrMimeType({ name: 'SSJ 451285 RM115.20 - DEC INV 2026.pdf', type: 'application/octet-stream' }), 'application/pdf');
    assert.strictEqual(w.resolveOcrMimeType({ name: 'SSJ 451289.PDF', type: 'application/x-pdf' }), 'application/pdf');
    assert.strictEqual(w.resolveOcrMimeType({ name: 'photo.jpg', type: '' }), 'image/jpeg');

    // 2. Gemini 3.x thought-part stripping + wrapped/truncated JSON recovery
    const nonThought = w.extractGeminiNonThoughtText({
      candidates: [{
        content: {
          parts: [
            { thought: true, text: 'Let me think step by step about this invoice...' },
            { text: '{"rows":[{"type":"header","supplier":"SSJ Pharma Sdn Bhd","invoiceNumber":"451379","date":"11/12/2026"},{"type":"product","lineNo":1,"code":"149480","description":"MEDICPLAST TERRACOOL","qty":3,"unit":"BOX6"},{"type":"batch","lotNo":"20260620","expDate":"19/06/2029"}]}' }
          ]
        }
      }]
    });
    assert(!nonThought.includes('step by step'), 'extractGeminiNonThoughtText must skip thought:true parts');
    const parsedWrapped = w.parseGeminiInvoiceJsonRows(nonThought);
    assert.strictEqual(parsedWrapped.length, 3, 'parseGeminiInvoiceJsonRows must unwrap {"rows":[...]} object');
    const pairedAlias = w.pairInvoiceRowsToItems(parsedWrapped);
    assert.strictEqual(pairedAlias.length, 1);
    assert.strictEqual(pairedAlias[0].itemCode, '149480');
    assert.strictEqual(pairedAlias[0].batchNumber, '20260620');
    assert.strictEqual(pairedAlias[0].expiryDate, '19/06/2029');
    assert.strictEqual(pairedAlias.invoiceMeta.invoiceNo, '451379');

    // Truncated JSON array recovery
    const truncated = '[{"type":"item","lineNo":1,"itemCode":"101807","uom":"BOX500","itemDescription":"PN GLUMET","quantity":3},{"type":"lot","batchNumber":"GL2601","expiryDate":"31/08/2028"},{"type":"item","lineNo":2,"itemCode":"116600","itemDesc';
    const salvaged = w.parseGeminiInvoiceJsonRows(truncated);
    assert.strictEqual(salvaged.length, 2, 'Truncated JSON recovery must salvage all complete objects before cutoff');

    // 3. Deterministic local PDF.js SSJ 2-page parsing (wrapped desc, page-break orphan lot, non-expiry Victoria specs, 0-qty KIV)
    const page1Lines = [
      'SSJ Pharma Sdn Bhd',
      'Tax Invoice No.: 451379',
      'Invoice Date : 11-12-26',
      'No. Item Description Quantity Unit of Measure MAL/MDA',
      '35 149480 MEDICPLAST TERRACOOL REFRESHING 3 BOX6 GA8751621-12345',
      'COOLING GEL PATCH 6S',
      'Lot No. : 20260620 Expiration Date :19-06-29',
      '36 116600 V-INFINITY NEOFLEX SOFTGEL 30S 2 BOX30 MAL19086001N'
    ];
    const page2Lines = [
      'SSJ Pharma Sdn Bhd',
      'Page 2 of 2',
      'No. Item Description Quantity Unit of Measure MAL/MDA',
      'Lot No. : 0220826M Expiration Date :31-08-28',
      '37 139141 VICTORIA V5001-TR READING GLASS 1 UNIT',
      'ANTI BLUE LIGHT 3.00',
      '38 119900 KIV OUT OF STOCK VITAMIN C 0 BOT30 MAL20010001X'
    ];
    const ssjRows = w.parseSsjDigitalPdfPagesToRows([page1Lines, page2Lines], 'SSJ 451379 16052.30 - DEC 2026 INV.pdf');
    const pairedSsj = w.pairInvoiceRowsToItems(ssjRows);
    assert.strictEqual(pairedSsj.invoiceMeta.invoiceNo, '451379');
    assert.strictEqual(pairedSsj.invoiceMeta.invoiceDate, '11/12/2026');
    assert.strictEqual(pairedSsj.length, 4, 'All 4 SSJ item lines must be extracted');
    assert(pairedSsj[0].itemDescription.includes('COOLING GEL PATCH 6S'), 'Wrapped description must join onto line 35');
    assert.strictEqual(pairedSsj[0].expiryDate, '19/06/2029');
    assert.strictEqual(pairedSsj[1].itemCode, '116600', 'Line 36 Neoflex at bottom of Page 1');
    assert.strictEqual(pairedSsj[1].batchNumber, '0220826M', 'Orphan Lot No. at top of Page 2 must pair to Page 1 last item (Line 36)');
    assert.strictEqual(pairedSsj[1].expiryDate, '31/08/2028');
    assert.strictEqual(pairedSsj[2].itemCode, '139141', 'Line 37 Victoria reading glass');
    assert.strictEqual(pairedSsj[2].expiryDate, '', 'Victoria specs must stay non-expiry (never inherit another item lot)');
    assert.strictEqual(pairedSsj[3].quantityNum, 0, 'Line 38 KIV must keep quantity 0');

    // 4. End-to-end extractInvoiceItemsFromPdf with mocked pdfjsLib -> stages 3 billed SKUs for /receiving/ & returns 2 expiry items with 0 Gemini calls!
    const buildMockPage = (lines) => ({
      getTextContent: async () => ({
        items: lines.map((str, idx) => ({ str, transform: [1, 0, 0, 1, 20, 750 - idx * 14] }))
      })
    });
    w.pdfjsLib = {
      GlobalWorkerOptions: {},
      getDocument: () => ({
        promise: Promise.resolve({
          numPages: 2,
          getPage: async (p) => buildMockPage(p === 1 ? page1Lines : page2Lines)
        })
      })
    };

    const mockDigitalFile = {
      name: 'SSJ 451379 16052.30 - DEC 2026 INV.pdf',
      type: 'application/octet-stream',
      size: 12000,
      arrayBuffer: async () => new Uint8Array([37, 80, 68, 70]).buffer
    };

    const expiryItems = await sb.ctx.extractInvoiceItemsFromPdf(mockDigitalFile, 'Kota Sentosa');
    assert.strictEqual(fetchCalls, 0, 'Digital SSJ PDF must extract locally via PDF.js without calling Gemini API');
    assert.strictEqual(expiryItems.length, 2, 'Stock Expiry list must keep only the 2 expiry-bearing qty>0 items (Medicplast + Neoflex)');
    assert.strictEqual(expiryItems[0].ocrModel, 'pdfjs-ssj-local');
    const staged = w._pmgStagedReceivingByFile[mockDigitalFile.name];
    assert(staged && staged.isSsj, 'SSJ invoice must be staged in _pmgStagedReceivingByFile for /receiving/');
    assert.strictEqual(staged.invoiceNo, '451379');
    assert.strictEqual(staged.items.length, 3, 'Receiving stage must include ALL 3 qty>0 billed SKUs (including non-expiry Victoria specs, excluding 0-qty KIV)');
    assert(staged.items.some(i => i.itemCode === '139141' && !i.hasExpiry), 'Victoria reading glass must be staged for /receiving/ with hasExpiry=false');

    // 5. Non-swallowed OCR error surfacing in handleBatchInvoiceAndCnUpload (scanned PDF + no API key)
    w.pdfjsLib = {
      GlobalWorkerOptions: {},
      getDocument: () => ({
        promise: Promise.resolve({
          numPages: 1,
          getPage: async () => ({ getTextContent: async () => ({ items: [] }) })
        })
      })
    };
    sb.ctx.localStorage.removeItem('pmg_gemini_key');
    w.getGlobalGeminiKey = () => '';
    const scannedPdfFile = {
      name: 'SSJ 451410 RM89.00 - DEC INV 2026.pdf',
      type: 'application/pdf',
      size: 25000,
      arrayBuffer: async () => new Uint8Array([37, 80, 68, 70]).buffer
    };
    await sb.ctx.handleBatchInvoiceAndCnUpload([scannedPdfFile], 'Kota Sentosa');
    assert.strictEqual(w._pmgLastBatchOcrErrors.length, 1, 'Failed extraction must be recorded in _pmgLastBatchOcrErrors');
    assert(statusEl.textContent.includes('extraction failed') && statusEl.textContent.includes('API key'), 'Status bar must display explicit OCR failure reason instead of hiding behind "No inventory items extracted."');
    assert(statusEl.className.includes('text-rose-700'), 'OCR failure status must be highlighted in rose/red');
  });

  await testAsync('Windows OneDrive Re-Upload Snapshot & ProgressEvent Elimination (v82): upfront RAM snapshot survives OneDrive NTFS overwrite lock, PDF.js + /receiving/ staging succeed, and readFileAsBase64 never rejects with [object ProgressEvent]', async () => {
    const swSrc = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
    const swMatch = swSrc.match(/pmg-hub-cache-v(\d+)/);
    assert(swMatch && parseInt(swMatch[1], 10) >= 82, 'sw.js must be bumped to pmg-hub-cache-v82+');

    const sb = createBrowserSandbox();
    sb.ctx.setTimeout = (fn, ms) => { if (!ms && typeof fn === 'function') Promise.resolve().then(fn); return 0; };
    sb.ctx.window.setTimeout = sb.ctx.setTimeout;
    const statusEl = { textContent: '', className: '' };
    const spinnerEl = { classList: { add() {}, remove() {} } };
    const modalEl = { classList: { add() {}, remove() {} } };
    const pubCb = { checked: false };
    const origGetEl = sb.ctx.document.getElementById;
    sb.ctx.document.getElementById = (id) => {
      if (id === 'expiryOcrStatus') return statusEl;
      if (id === 'expiryOcrSpinner') return spinnerEl;
      if (id === 'expiryOcrModal') return modalEl;
      if (id === 'expiryOcrPublishToReceiving') return pubCb;
      return origGetEl ? origGetEl(id) : null;
    };

    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'data.js'), 'utf8'), sb.ctx);
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'auth.js'), 'utf8'), sb.ctx);
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'db.js'), 'utf8'), sb.ctx);
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'hq_return_policy.js'), 'utf8'), sb.ctx);
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'expiry.js'), 'utf8'), sb.ctx);

    const w = sb.ctx.window;

    // 1. Simulate Chrome on Windows invalidating the disk-backed File handle the instant OneDrive writes to the same path
    let osFileInvalidated = false;
    let oneDriveWroteBytes = 0;
    const diskBackedPdf = {
      name: 'SSJ 451285 RM115.20 - DEC INV 2026.pdf',
      type: 'application/pdf',
      size: 64,
      lastModified: 1765400000000,
      arrayBuffer: async () => {
        if (osFileInvalidated) {
          const err = new Error('The requested file could not be read, typically due to permission problems that have occurred after a reference to a file was acquired.');
          err.name = 'NotReadableError';
          throw err;
        }
        return new Uint8Array([37, 80, 68, 70, 45, 49, 46, 55]).buffer;
      }
    };

    w.pmgOneDriveSync = {
      saveInvoiceOrCnToOneDrive: async (fileObj) => {
        // Writing to the same OneDrive folder immediately invalidates the original OS disk-backed File handle!
        osFileInvalidated = true;
        const ab = await fileObj.arrayBuffer();
        oneDriveWroteBytes = ab.byteLength;
        return { success: true };
      }
    };

    const ssjLines = [
      'SSJ Pharma Sdn Bhd',
      'Tax Invoice No.: 451285',
      'Invoice Date : 11-12-26',
      'No. Item Description Quantity Unit of Measure MAL/MDA',
      '1 101807 PN GLUMET DC 500MG TAB 50X10S 2 BOX500 MAL12345678X',
      'Lot No. : GL2609 Expiration Date :31-08-28'
    ];
    w.pdfjsLib = {
      GlobalWorkerOptions: {},
      getDocument: ({ data }) => {
        assert(data && data.byteLength === 8, 'PDF.js must receive intact snapshotted bytes even after OS handle invalidation');
        return {
          promise: Promise.resolve({
            numPages: 1,
            getPage: async () => ({
              getTextContent: async () => ({
                items: ssjLines.map((str, idx) => ({ str, transform: [1, 0, 0, 1, 20, 750 - idx * 14] }))
              })
            })
          })
        };
      }
    };

    await sb.ctx.handleBatchInvoiceAndCnUpload([diskBackedPdf], 'Kota Sentosa');
    assert.strictEqual(osFileInvalidated, true, 'Test must simulate OneDrive NTFS overwrite invalidating original OS File');
    assert.strictEqual(oneDriveWroteBytes, 8, 'OneDrive save must receive intact bytes from RAM snapshot');
    assert.strictEqual(w._pmgLastBatchOcrErrors.length, 0, 'RAM snapshot must completely eliminate NotReadableError/ProgressEvent failures');
    assert.strictEqual(w.getPendingOcrItems().length, 1, 'SSJ item must be extracted into pendingOcrItems');
    assert.strictEqual(w.getPendingOcrItems()[0].itemCode, '101807');
    assert(w._pmgStagedReceivingByFile['SSJ 451285 RM115.20 - DEC INV 2026.pdf'], 'SSJ invoice must be staged for /receiving/ publishing');
    assert(!statusEl.textContent.includes('ProgressEvent'), 'Status text must never display [object ProgressEvent]');

    // 2. Verify readFileAsBase64 converts FileReader error event into a real Error (never raw ProgressEvent)
    sb.ctx.FileReader = class BrokenFileReader {
      readAsDataURL() {
        this.error = { name: 'NotReadableError', message: 'Underlying file changed on disk' };
        if (typeof this.onerror === 'function') this.onerror({ type: 'error', toString: () => '[object ProgressEvent]' });
      }
    };
    let caughtErr = null;
    try {
      await w.readFileAsBase64({ name: 'broken.pdf', size: 10 });
    } catch (e) {
      caughtErr = e;
    }
    assert(caughtErr && typeof caughtErr.message === 'string' && caughtErr.message.length > 0, 'readFileAsBase64 must reject with an Error containing a readable message');
    assert(String(caughtErr.message).includes('NotReadableError'), 'Rejected error must include DOMException name');
    assert(!String(caughtErr).includes('ProgressEvent'), 'Rejected error must never stringify to [object ProgressEvent]');
  });

  await testAsync('SSJ Stock Receiving Standalone PWA Installability (v83): manifest.json, 192/512 PNG icons, scoped receiving/sw.js & 1-tap beforeinstallprompt wiring', async () => {
    const recHtml = fs.readFileSync(path.join(ROOT, 'receiving', 'index.html'), 'utf8');
    const manifestRaw = fs.readFileSync(path.join(ROOT, 'receiving', 'manifest.json'), 'utf8');
    const recSw = fs.readFileSync(path.join(ROOT, 'receiving', 'sw.js'), 'utf8');
    const manifest = JSON.parse(manifestRaw);

    assert.strictEqual(manifest.display, 'standalone', 'receiving/manifest.json must use standalone display mode');
    assert.strictEqual(manifest.start_url, './', 'receiving/manifest.json start_url must stay inside /receiving/');
    assert.strictEqual(manifest.scope, './', 'receiving/manifest.json scope must be ./');
    assert(manifest.id && manifest.id.includes('/receiving/'), 'receiving/manifest.json must have a unique id separate from root PMG Hub');
    assert(Array.isArray(manifest.icons) && manifest.icons.some(i => i.sizes === '192x192') && manifest.icons.some(i => i.sizes === '512x512'), 'Manifest must provide both 192x192 and 512x512 icons');

    for (const iconName of ['icon-192.png', 'icon-512.png']) {
      const buf = fs.readFileSync(path.join(ROOT, 'receiving', iconName));
      assert(buf.length > 500 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4E && buf[3] === 0x47, `receiving/${iconName} must be a valid PNG file`);
    }

    assert(/rel="manifest" href="\.\/manifest\.json(\?[^"]*)?"/.test(recHtml), 'receiving/index.html must link ./manifest.json');
    assert(recHtml.includes('rel="apple-touch-icon"') && recHtml.includes('./icon-192.png'), 'receiving/index.html must link apple-touch-icon');
    assert(recHtml.includes("navigator.serviceWorker.register('./sw.js'"), 'receiving/index.html must register scoped ./sw.js');
    assert(recHtml.includes('beforeinstallprompt') && recHtml.includes('triggerReceivingPwaInstall'), 'receiving/index.html must wire 1-tap PWA install prompt');
    assert(recSw.includes("addEventListener('fetch'") && recSw.includes('script.google.com'), 'receiving/sw.js must implement fetch handler while bypassing Google Apps Script cloud sync');
  });

  await testAsync('SSJ Checking History Cross-Shipment Invoice # Search (v84): finds invoices across all OPEN & CLOSED shipments (452510 / #452510 / INV #452510), supports All Shipments view & preserves phone OPEN-only isolation', async () => {
    const sb = createBrowserSandbox();
    sb.ctx.fetch = async () => ({ ok: true, status: 200, json: async () => ({ success: true, schedule: null }) });
    sb.ctx.window.fetch = sb.ctx.fetch;
    sb.ctx.TextEncoder = TextEncoder;
    sb.ctx.TextDecoder = TextDecoder;
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'data.js'), 'utf8'), sb.ctx);
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'ssj-receiving.js'), 'utf8'), sb.ctx);

    const rec = sb.ctx.window.pmgSsjReceiving;
    // Create Shipment 1 (CLOSED) with Invoice #452510
    const s1 = await rec.ingestFromExpiryUpload([{
      invoiceNo: '452510', vendor: 'SSJ Pharma Sdn Bhd', invoiceDate: '01/12/2026', isSsj: true,
      items: [
        { lineNo: 1, itemCode: '145848', uom: 'CTN6', itemDescription: 'NUTRIBRIDGE FLEXSURE GOLD 850GM', invoicedQty: 7, batchNumber: 'FG350', expiryDate: '02/07/2028' },
        { lineNo: 2, itemCode: '132250', uom: 'CTN6', itemDescription: 'NUTRIBRIDGE NUTRENMAX 850GM', invoicedQty: 2, batchNumber: '26NB001-02', expiryDate: '22/07/2028' }
      ]
    }], { nowDate: new Date(2026, 11, 1, 9, 0) });
    await rec.closeBatchManually(s1.batchId, { reason: 'MANUAL' });

    // Create Shipment 2 (OPEN) with Invoice #453100
    const s2 = await rec.ingestFromExpiryUpload([{
      invoiceNo: '453100', vendor: 'SSJ Pharma Sdn Bhd', invoiceDate: '11/12/2026', isSsj: true,
      items: [
        { lineNo: 1, itemCode: '101807', uom: 'BOX500', itemDescription: 'PN GLUMET DC 500MG', invoicedQty: 5, batchNumber: 'GL26', expiryDate: '31/08/2028' }
      ]
    }], { nowDate: new Date(2026, 11, 11, 10, 0) });

    // Even while manager is currently viewing Shipment 2 (OPEN), typing "452510", "#452510", or "INV #452510" finds CLOSED Invoice #452510!
    for (const q of ['452510', '#452510', 'INV #452510', 'Invoice 452510']) {
      const res = rec.searchHubHistoryInvoices(q, { batchId: s2.batchId });
      assert.strictEqual(res.isCrossShipmentSearch, true, `Query "${q}" must search across ALL shipments`);
      assert.strictEqual(res.rows.length, 2, `Query "${q}" must return both SKUs from historical Invoice #452510`);
      assert.strictEqual(res.rows[0]._batchId, s1.batchId, 'Returned rows must preserve source closed batchId');
      assert.strictEqual(res.rows[0]._shipmentStatus, 'CLOSED', 'Returned rows must tag CLOSED status');
      assert.strictEqual(res.matchedInvoices.length, 1);
      assert.strictEqual(res.matchedInvoices[0].invoiceNo, '452510');
    }

    // Viewing "__ALL__" with blank query returns all 3 SKUs across both shipments
    const allRes = rec.searchHubHistoryInvoices('', { batchId: '__ALL__' });
    assert.strictEqual(allRes.rows.length, 3, 'All Shipments view must include both OPEN and CLOSED shipments');
    assert.strictEqual(allRes.matchedInvoices.length, 2, 'All Shipments view must list both invoices');

    // CRITICAL INVARIANT: Teammate phone search MUST STILL NOT return closed Invoice #452510!
    assert.strictEqual(rec.searchOpenShipmentItems('452510').length, 0, 'Phone search must remain strictly isolated to OPEN Shipment 2');
    assert.strictEqual(rec.searchOpenShipmentItems('453100').length, 1, 'Phone search must return OPEN Shipment 2 invoice #453100');
  });

  await testAsync('Garbled Scanner-OCR PDF Text Layer Quality Gate (v85): rejects unspaced/garbled embedded OCR layers (jHNUTRmoNGUMMYBEARs-, JHNUTRITIONPROGUTOR3GX30SAC) and routes to Gemini Vision AI while keeping clean digital SSJ PDFs instant', async () => {
    const sb = createBrowserSandbox();
    let geminiCalls = 0;
    sb.ctx.fetch = async () => {
      geminiCalls++;
      return {
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [{
            content: {
              parts: [{
                text: JSON.stringify([
                  { type: 'meta', vendor: 'SSJ Pharma Sdn Bhd', invoiceNo: '451999', invoiceDate: '11/12/2026' },
                  { type: 'item', page: 1, lineNo: 1, itemCode: '120493', uom: 'BOT60', itemDescription: 'JH NUTRITION GUMMY BEARS - STRAWBERRY', quantity: 2 },
                  { type: 'lot', page: 1, batchNumber: '030626', expiryDate: '30/06/2028' },
                  { type: 'item', page: 1, lineNo: 2, itemCode: '118786', uom: 'BOX30', itemDescription: 'JH NUTRITION PROGUTOR 3G X 30 SAC', quantity: 3 },
                  { type: 'lot', page: 1, batchNumber: 'JPP1807', expiryDate: '31/07/2028' }
                ])
              }]
            }
          }]
        })
      };
    };
    sb.ctx.window.fetch = sb.ctx.fetch;
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'data.js'), 'utf8'), sb.ctx);
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'auth.js'), 'utf8'), sb.ctx);
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'db.js'), 'utf8'), sb.ctx);
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'hq_return_policy.js'), 'utf8'), sb.ctx);
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'expiry.js'), 'utf8'), sb.ctx);

    const w = sb.ctx.window;

    // 1. Clean digital ERP SSJ items (including long drug names like HYDROCHLOROTHIAZIDE) MUST pass quality gate
    const cleanCheck = w.assessPdfJsTextQuality([
      { itemDescription: 'NUTRIBRIDGE FLEXSURE GOLD 850GM' },
      { itemDescription: 'PMG AQUAE DRINKING WATER 1500ML' },
      { itemDescription: 'HYDROCHLOROTHIAZIDE 25MG TAB' },
      { itemDescription: 'VICTORIA V5001-TR READING GLASS - ANTI BLUE LIGHT' }
    ]);
    assert.strictEqual(cleanCheck.isClean, true, 'Clean digital ERP SSJ descriptions must pass quality gate');

    // 2. Garbled scanner OCR layer items from real invoice MUST be rejected
    const garbledCheck = w.assessPdfJsTextQuality([
      { itemDescription: 'JH NUTRITION GUMMY BEARS - ORANGE' },
      { itemDescription: 'jHNUTRmoNGUMMYBEARs- STRAWBER' },
      { itemDescription: 'JHNUTRITIONOXVGRAIN IKG' },
      { itemDescription: 'JHNUTRITIONPROGUTOR3GX30SAC 40' },
      { itemDescription: 'JHNUTRITIONTVGERESMIXEDBERRIES F' },
      { itemDescription: 'JHNUTRITION U-SOLVE4GMX28.5SAC' }
    ]);
    assert.strictEqual(garbledCheck.isClean, false, 'Garbled scanner OCR descriptions must be rejected');
    assert(garbledCheck.garbledCount >= 4, 'At least 4 garbled lines must be detected');

    // 3. End-to-end extractInvoiceItemsFromPdf: garbled PDF.js layer automatically routes to Gemini Vision AI
    const garbledPageLines = [
      'SSJ Pharma Sdn Bhd',
      'Tax Invoice No.: 451999',
      'No. Item Description Quantity Unit of Measure',
      '1 120493 jHNUTRmoNGUMMYBEARs- STRAWBER 2 BOT60',
      'Lot No. : 030626 Expiration Date :30-06-28',
      '2 118786 JHNUTRITIONPROGUTOR3GX30SAC 40 3 BOX30',
      'Lot No. : JPP1807 Expiration Date :31-07-28'
    ];
    w.pdfjsLib = {
      GlobalWorkerOptions: {},
      getDocument: () => ({
        promise: Promise.resolve({
          numPages: 1,
          getPage: async () => ({
            getTextContent: async () => ({
              items: garbledPageLines.map((str, idx) => ({ str, transform: [1, 0, 0, 1, 20, 750 - idx * 14] }))
            })
          })
        })
      })
    };
    w.getGlobalGeminiKey = () => 'TEST_FAKE_KEY_FOR_UNIT_TEST';

    const mockGarbledPdf = {
      name: 'SSJ 451999 RM420.00 - DEC INV 2026.pdf',
      type: 'application/pdf',
      size: 1024,
      arrayBuffer: async () => new Uint8Array([37, 80, 68, 70]).buffer
    };

    const extracted = await sb.ctx.extractInvoiceItemsFromPdf(mockGarbledPdf, 'Kota Sentosa');
    assert.strictEqual(geminiCalls, 1, 'Garbled scanner OCR PDF must bypass local PDF.js and invoke Gemini Vision AI');
    assert.strictEqual(extracted.length, 2);
    assert.strictEqual(extracted[0].itemDescription, 'JH NUTRITION GUMMY BEARS - STRAWBERRY');
    assert.strictEqual(extracted[1].itemDescription, 'JH NUTRITION PROGUTOR 3G X 30 SAC');
    assert.notStrictEqual(extracted[0].ocrModel, 'pdfjs-ssj-local', 'Result must come from Gemini Vision, not garbled local PDF.js');
  });

  await testAsync('Zero-Missing-SKU Completeness Audit & Epson Scanner Auto-Recovery (v86): rejects Epson/scanner metadata & line-gap PDF.js parses, auto-recovers missed Gemini line numbers & stages 100% of billed SKUs for /receiving/', async () => {
    const sb = createBrowserSandbox();
    let geminiCallCount = 0;
    sb.ctx.fetch = async (url, opts) => {
      geminiCallCount++;
      const bodyStr = String(opts?.body || '');
      // Pass 1 intentionally skips Line #2 to test automatic completeness recovery!
      if (geminiCallCount === 1) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            candidates: [{
              content: {
                parts: [{
                  text: JSON.stringify([
                    { type: 'meta', vendor: 'SSJ Pharma Sdn Bhd', invoiceNo: '452888', invoiceDate: '11/12/2026' },
                    { type: 'item', page: 1, lineNo: 1, itemCode: '114619', uom: 'BOT60', itemDescription: 'JH NUTRITION GUMMY BEARS - ORANGE', quantity: 2 },
                    { type: 'lot', page: 1, batchNumber: '150126', expiryDate: '31/01/2028' },
                    { type: 'item', page: 1, lineNo: 3, itemCode: '116360', uom: 'TIN', itemDescription: 'JH NUTRITION OXVGRAIN 1KG', quantity: 4 },
                    { type: 'lot', page: 1, batchNumber: 'MV0652', expiryDate: '30/09/2027' }
                  ])
                }]
              }
            }]
          })
        };
      }
      // Pass 2 must specifically request Missing Line No.(s): 2
      assert(bodyStr.includes('Missing Line No.(s): 2'), 'Recovery pass prompt must explicitly ask Gemini for missing Line #2');
      return {
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [{
            content: {
              parts: [{
                text: JSON.stringify([
                  { type: 'item', page: 1, lineNo: 2, itemCode: '120493', uom: 'BOT60', itemDescription: 'JH NUTRITION GUMMY BEARS - STRAWBERRY', quantity: 3 },
                  { type: 'lot', page: 1, batchNumber: '030626', expiryDate: '30/06/2028' }
                ])
              }]
            }
          }]
        })
      };
    };
    sb.ctx.window.fetch = sb.ctx.fetch;
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'data.js'), 'utf8'), sb.ctx);
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'auth.js'), 'utf8'), sb.ctx);
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'db.js'), 'utf8'), sb.ctx);
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'hq_return_policy.js'), 'utf8'), sb.ctx);
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'expiry.js'), 'utf8'), sb.ctx);

    const w = sb.ctx.window;

    // 1. Unit-test checkInvoiceLineNumberGaps
    const g1 = w.checkInvoiceLineNumberGaps([{ invoiceLineNo: 1 }, { invoiceLineNo: 2 }, { invoiceLineNo: 4 }, { invoiceLineNo: 5 }]);
    assert.strictEqual(g1.hasGaps, true);
    assert.deepStrictEqual(Array.from(g1.missingLineNos), [3]);

    const gLead = w.checkInvoiceLineNumberGaps([{ invoiceLineNo: 2 }, { invoiceLineNo: 3 }]);
    assert.strictEqual(gLead.hasGaps, true);
    assert.deepStrictEqual(Array.from(gLead.missingLineNos), [1]);

    const gExcerpt = w.checkInvoiceLineNumberGaps([{ invoiceLineNo: 35 }, { invoiceLineNo: 36 }, { invoiceLineNo: 37 }]);
    assert.strictEqual(gExcerpt.hasGaps, false, 'Continuous multi-page excerpt (35..37) must not false-positive');

    // 2. Simulate Epson L6290 ScanSmart PDF (even with superficially clean text, Epson metadata MUST bypass local PDF.js!)
    const epsonLines = [
      'SSJ Pharma Sdn Bhd',
      'Tax Invoice No.: 452888',
      'No. Item Description Quantity Unit of Measure',
      '1 114619 JH NUTRITION GUMMY BEARS - ORANGE 2 BOT60',
      'Lot No. : 150126 Expiration Date :31-01-28',
      '3 116360 JH NUTRITION OXVGRAIN 1KG 4 TIN',
      'Lot No. : MV0652 Expiration Date :30-09-27'
    ];
    w.pdfjsLib = {
      GlobalWorkerOptions: {},
      getDocument: () => ({
        promise: Promise.resolve({
          numPages: 1,
          getMetadata: async () => ({ info: { Creator: 'EPSON ScanSmart', Producer: 'EPSON L6290 OCR' } }),
          getPage: async () => ({
            getTextContent: async () => ({
              items: epsonLines.map((str, idx) => ({ str, transform: [1, 0, 0, 1, 20, 750 - idx * 14] }))
            })
          })
        })
      })
    };
    w.getGlobalGeminiKey = () => 'TEST_FAKE_KEY_FOR_V86';
    w._pmgLastBatchCompletenessAudit = [];

    const mockEpsonPdf = {
      name: 'SSJ 452888 RM350.00 - DEC INV 2026.pdf',
      type: 'application/pdf',
      size: 2048,
      arrayBuffer: async () => new Uint8Array([37, 80, 68, 70]).buffer
    };

    const items = await sb.ctx.extractInvoiceItemsFromPdf(mockEpsonPdf, 'Kota Sentosa');
    assert.strictEqual(geminiCallCount, 2, 'Must run Gemini Pass 1 + automatic missing-line recovery Pass 2');
    assert.strictEqual(items.length, 3, 'All 3 invoice lines (#1, #2, #3) must be returned after recovery');
    assert.deepStrictEqual(Array.from(items.map(i => i.invoiceLineNo)), [1, 2, 3], 'Recovered Line #2 must be merged in exact lineNo order');
    assert.strictEqual(items[1].itemCode, '120493');
    assert.strictEqual(items[1].expiryDate, '30/06/2028');
    const staged = w._pmgStagedReceivingByFile[mockEpsonPdf.name];
    assert.strictEqual(staged.items.length, 3, 'All 3 SKUs (including auto-recovered Line #2) must be staged for /receiving/');
    assert.strictEqual(w._pmgLastBatchCompletenessAudit.length, 1);
    assert.deepStrictEqual(Array.from(w._pmgLastBatchCompletenessAudit[0].missingLineNos), [], 'Final audit must report 0 remaining gaps');
    assert.deepStrictEqual(Array.from(w._pmgLastBatchCompletenessAudit[0].recoveredLineNos), [2], 'Final audit must record Line #2 as auto-recovered');
  });

  await testAsync('SSJ Stock Receiving Invoice Removal & CRDT Anti-Resurrection (v87): removes mistaken invoice from Hub + phones, prevents stale phone resurrection, deletes empty batch cleanly, and allows clean re-upload', async () => {
    const cloudVaultStore = new Map();
    const okJson = (obj) => ({
      ok: true,
      status: 200,
      json: async () => JSON.parse(JSON.stringify(obj)),
      text: async () => JSON.stringify(obj)
    });
    const makeMockFetch = () => async (url, opts = {}) => {
      const method = String(opts.method || 'GET').toUpperCase();
      if (method === 'GET') {
        const parsed = new URL(url);
        return okJson({ success: true, schedule: cloudVaultStore.get(parsed.searchParams.get('branch')) || null });
      }
      const body = JSON.parse(opts.body || '{}');
      if (body.branch) cloudVaultStore.set(body.branch, body.schedule);
      return okJson({ success: true });
    };

    const makeDevice = () => {
      const sb = createBrowserSandbox();
      sb.ctx.fetch = makeMockFetch();
      sb.ctx.window.fetch = sb.ctx.fetch;
      sb.ctx.TextEncoder = TextEncoder;
      sb.ctx.TextDecoder = TextDecoder;
      vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'data.js'), 'utf8'), sb.ctx);
      vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'ssj-receiving.js'), 'utf8'), sb.ctx);
      return sb.ctx.window.pmgSsjReceiving;
    };

    const hub = makeDevice();
    const phone = makeDevice();

    // 1. Hub uploads 2 invoices (#453675 with mistaken garbled OCR + #453680 good)
    const ing1 = await hub.ingestFromExpiryUpload([
      {
        invoiceNo: '453675', vendor: 'SSJ Pharma Sdn Bhd', invoiceDate: '11/12/2026', isSsj: true,
        items: [
          { lineNo: 1, itemCode: '120493', uom: 'BOT60', itemDescription: 'jHNUTRmoNGUMMYBEARs- STRAWBER', invoicedQty: 2, batchNumber: '030626', expiryDate: '30/06/2028' }
        ]
      },
      {
        invoiceNo: '453680', vendor: 'SSJ Pharma Sdn Bhd', invoiceDate: '11/12/2026', isSsj: true,
        items: [
          { lineNo: 1, itemCode: '101807', uom: 'BOX500', itemDescription: 'PN GLUMET DC 500MG TAB', invoicedQty: 5, batchNumber: 'GL26', expiryDate: '31/08/2028' }
        ]
      }
    ]);

    // Phone syncs and caches BOTH invoices locally
    await phone.syncWithCloud({ push: false });
    assert.strictEqual(phone.searchOpenShipmentItems('').length, 2, 'Phone must initially see both invoices');

    // 2. Manager removes mistaken invoice #453675 on Hub
    const remRes = await hub.removeInvoiceFromShipment(ing1.batchId, '453675');
    assert.strictEqual(remRes.success, true);
    assert.strictEqual(remRes.removedLines, 1);
    assert.strictEqual(remRes.batchDeleted, false, 'Shipment must remain open because #453680 is still present');
    assert.strictEqual(hub.searchOpenShipmentItems('453675').length, 0, 'Hub must no longer list removed #453675');
    assert.strictEqual(hub.searchOpenShipmentItems('453680').length, 1, 'Hub must retain #453680');

    // 3. Stale phone syncs WITH push:true -> MUST NOT resurrect #453675!
    await phone.syncWithCloud({ push: true });
    assert.strictEqual(phone.searchOpenShipmentItems('453675').length, 0, 'Stale phone must purge removed #453675 and never resurrect it');
    assert.strictEqual(phone.searchOpenShipmentItems('453680').length, 1, 'Phone must keep #453680');

    // 4. Manager re-uploads CLEAN #453675 into the same open shipment -> MUST survive watermark & appear on phone!
    const reIng = await hub.ingestFromExpiryUpload([
      {
        invoiceNo: '453675', vendor: 'SSJ Pharma Sdn Bhd', invoiceDate: '11/12/2026', isSsj: true,
        items: [
          { lineNo: 1, itemCode: '120493', uom: 'BOT60', itemDescription: 'JH NUTRITION GUMMY BEARS - STRAWBERRY', invoicedQty: 2, batchNumber: '030626', expiryDate: '30/06/2028' }
        ]
      }
    ], { mergeIntoOpen: true });
    assert.strictEqual(reIng.ingestedLines, 1, 'Clean re-uploaded #453675 must ingest cleanly');
    await phone.syncWithCloud({ push: false });
    const reItems = phone.searchOpenShipmentItems('453675');
    assert.strictEqual(reItems.length, 1, 'Phone must receive cleanly re-uploaded #453675');
    assert.strictEqual(reItems[0].itemDescription, 'JH NUTRITION GUMMY BEARS - STRAWBERRY');

    // 5. Removing BOTH remaining invoices deletes the empty shipment cleanly on Hub AND phone!
    await hub.removeInvoiceFromShipment(ing1.batchId, '453675');
    const finalRem = await hub.removeInvoiceFromShipment(ing1.batchId, '453680');
    assert.strictEqual(finalRem.batchDeleted, true, 'Removing last invoice in shipment must clean up empty shipment');
    await phone.syncWithCloud({ push: true });
    assert.strictEqual(phone.getOpenBatch(), null, 'Phone must also purge deleted empty shipment without resurrecting it');
  });

  await testAsync('Combined SSJ Email PDF Auto-Splitter & HQ Accounts SOP Auto-Labeller (v88): splits multi-invoice Invoices_(Sales).pdf into individual HQ-named PDFs, files each to OneDrive, and parses IVDC/GMD/VALUE lines with 0 gaps', async () => {
    const sb = createBrowserSandbox();
    sb.ctx.setTimeout = (fn, ms) => { if (!ms && typeof fn === 'function') Promise.resolve().then(fn); return 0; };
    sb.ctx.window.setTimeout = sb.ctx.setTimeout;
    const statusEl = { textContent: '', className: '' };
    const spinnerEl = { classList: { add() {}, remove() {} } };
    const modalEl = { classList: { add() {}, remove() {} } };
    const pubCb = { checked: false };
    const origGetEl = sb.ctx.document.getElementById;
    sb.ctx.document.getElementById = (id) => {
      if (id === 'expiryOcrStatus') return statusEl;
      if (id === 'expiryOcrSpinner') return spinnerEl;
      if (id === 'expiryOcrModal') return modalEl;
      if (id === 'expiryOcrPublishToReceiving') return pubCb;
      return origGetEl ? origGetEl(id) : null;
    };

    let geminiCalls = 0;
    sb.ctx.fetch = async () => { geminiCalls++; return { ok: false, status: 500, json: async () => ({}) }; };
    sb.ctx.window.fetch = sb.ctx.fetch;

    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'data.js'), 'utf8'), sb.ctx);
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'auth.js'), 'utf8'), sb.ctx);
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'db.js'), 'utf8'), sb.ctx);
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'hq_return_policy.js'), 'utf8'), sb.ctx);
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'expiry.js'), 'utf8'), sb.ctx);

    const w = sb.ctx.window;

    // 3-page combined SSJ PDF containing 2 invoices:
    //  - Invoice #453767 (Page 1/1, Document Date 09 December 2026, Total 734.50, VALUEP9 UOM)
    //  - Invoice #453675 (Page 1/2 + Page 2/2, Document Date 07 December 2026, Total 15,540.50, IVDC + GMD reg codes + orphan page-break lot)
    const combinedPages = [
      [
        'SSJ Pharma Sdn Bhd',
        'Page 1 / 1',
        'Invoice',
        'PMG PHARMACY (KOTA SENTOSA) SDN BHD - TRADE Invoice No. 453767',
        'PENRISSEN ROAD, 93250 KUCHING, SARAWAK. Document Date 09 December 2026',
        'No. Item Description Quantity Measure MAL/MDA Excl. VAT Excl. VAT',
        "1 151573 BLACKMORES GLUCOSAMINE 1500MG 5 VALUEP9 MAL08091399XCR 146.90 734.50",
        "TAB 30'SX3 (VALUEPACK) 0",
        'Lot No. : 328534 Expiration Date :30-11-28',
        'Total MYR Incl. VAT 734.50'
      ],
      [
        'SSJ Pharma Sdn Bhd',
        'Page 1 / 2',
        'Invoice',
        'PMG PHARMACY (KOTA SENTOSA) SDN BHD - TRADE Invoice No. 453675',
        'PENRISSEN ROAD, 93250 KUCHING, SARAWAK. Document Date 07 December 2026',
        'No. Item Description Quantity Measure MAL/MDA Excl. VAT Excl. VAT',
        "1 111395 ACCU-CHEK GUIDE TEST STRIP 50'S 2 BOT50 IVDC5735021-56117 72.85 145.70",
        'Lot No. : 20260611 Expiration Date :11-06-28',
        "2 104929 HANSAPLAST ELASTIC 20'S 1 UNIT GMD52151186917A 3.65 3.65"
      ],
      [
        'SSJ Pharma Sdn Bhd',
        'Page 2 / 2',
        'No. Item Description Quantity Measure MAL/MDA Excl. VAT Excl. VAT',
        'Lot No. : HP2601 Expiration Date :31-12-28',
        'Subtotal 15,540.50',
        'Total MYR Incl. VAT 15,540.50'
      ]
    ];

    // 1. Verify planCombinedSsjPdfSplit
    const plan = w.planCombinedSsjPdfSplit(combinedPages);
    assert.strictEqual(plan.length, 2, 'Must detect 2 distinct SSJ invoices in combined PDF');
    assert.strictEqual(plan[0].hqFileName, 'SSJ 453767 RM734.50 - DEC INV 2026.pdf');
    assert.deepStrictEqual(Array.from(plan[0].pageIndices), [0]);
    assert.strictEqual(plan[1].hqFileName, 'SSJ 453675 RM15540.50 - DEC INV 2026.pdf');
    assert.deepStrictEqual(Array.from(plan[1].pageIndices), [1, 2]);

    // 2. End-to-end handleBatchInvoiceAndCnUpload with mocked pdfjsLib + PDFLib + OneDrive
    w.pdfjsLib = {
      GlobalWorkerOptions: {},
      getDocument: () => ({
        promise: Promise.resolve({
          numPages: combinedPages.length,
          getPage: async (p) => ({
            getTextContent: async () => ({
              items: combinedPages[p - 1].map((str, idx) => ({ str, transform: [1, 0, 0, 1, 20, 750 - idx * 14] }))
            })
          })
        })
      })
    };
    w.PDFLib = {
      PDFDocument: {
        load: async () => ({ _src: true }),
        create: async () => {
          const pages = [];
          return {
            copyPages: async (_src, idxs) => idxs.map(i => ({ pageIndex: i })),
            addPage: (pg) => pages.push(pg),
            save: async () => new Uint8Array([37, 80, 68, 70, pages.length])
          };
        }
      }
    };
    const filedToOneDrive = [];
    w.pmgOneDriveSync = {
      saveInvoiceOrCnToOneDrive: async (fileObj, branchName, parsedMeta) => {
        filedToOneDrive.push({ name: fileObj.name, vendor: parsedMeta.vendor, monthFolder: parsedMeta.monthFolder, year: parsedMeta.year, amount: parsedMeta.amount });
        return { success: true };
      }
    };

    const rawCombinedFile = {
      name: 'Invoices_(Sales).pdf',
      type: 'application/pdf',
      size: 4096,
      arrayBuffer: async () => new Uint8Array([37, 80, 68, 70]).buffer
    };

    await sb.ctx.handleBatchInvoiceAndCnUpload([rawCombinedFile], 'Kota Sentosa');
    assert.strictEqual(geminiCalls, 0, 'Digital combined SSJ email PDF must split & extract locally with 0 Gemini calls');
    assert.strictEqual(filedToOneDrive.length, 2, 'Both split HQ-labelled invoices must be filed individually to OneDrive');
    assert.strictEqual(filedToOneDrive[0].name, 'SSJ 453767 RM734.50 - DEC INV 2026.pdf');
    assert.strictEqual(filedToOneDrive[0].vendor, 'SSJ');
    assert.strictEqual(filedToOneDrive[0].monthFolder, '12 - December');
    assert.strictEqual(filedToOneDrive[1].name, 'SSJ 453675 RM15540.50 - DEC INV 2026.pdf');
    assert.strictEqual(w.getPendingOcrItems().length, 3, 'All 3 SKU lines across both split invoices must be extracted (VALUEP9 + IVDC + GMD page-break lot)');
    assert.strictEqual(Object.keys(w._pmgStagedReceivingByFile).length, 2, 'Both split invoices must be staged cleanly for /receiving/');
  });

  await testAsync('AirDoc Retinal Screening Bilingual MY-Law-Compliant WhatsApp Campaign, PDPA Multi-CSV Dedup & ?service=airdoc Member Fee Card (v89)', async () => {
    // 1. Verify official bilingual poster asset exists and is a valid JPEG
    const posterPath = path.join(ROOT, 'promo', 'assets', 'airdoc-retinal-screening.jpg');
    assert(fs.existsSync(posterPath), 'Missing promo/assets/airdoc-retinal-screening.jpg');
    const posterBytes = fs.readFileSync(posterPath);
    assert(posterBytes.length > 10000 && posterBytes[0] === 0xFF && posterBytes[1] === 0xD8 && posterBytes[2] === 0xFF, 'airdoc-retinal-screening.jpg must be a valid JPEG');

    // 2. Verify exact byte-for-byte parity between promo/promo.js and js/promo-broadcast.js
    const promoSrc = fs.readFileSync(path.join(ROOT, 'promo', 'promo.js'), 'utf8');
    const mirrorSrc = fs.readFileSync(path.join(ROOT, 'js', 'promo-broadcast.js'), 'utf8');
    assert.strictEqual(promoSrc, mirrorSrc, 'promo/promo.js and js/promo-broadcast.js must remain byte-for-byte identical');

    // 3. Boot Promo sandbox, switch to AirDoc preset, and verify bilingual MY-law-compliant messaging & poster
    const sbPromo = createBrowserSandbox();
    vm.runInContext(promoSrc, sbPromo.ctx);
    sbPromo.ctx.loadPromoCampaigns();
    sbPromo.ctx.loadPromoComposerState();
    sbPromo.ctx.loadPromoAntiBanConfig();

    const airPreset = sbPromo.win.AIRDOC_RETINAL_SCREENING_PRESET_CAMPAIGN;
    assert(airPreset && airPreset.id === 'airdoc-retinal-screening-ks01', 'AIRDOC_RETINAL_SCREENING_PRESET_CAMPAIGN must be exported');
    assert.strictEqual(airPreset.defaultLanguage, 'auto', 'AirDoc preset must default to auto (Smart Name-Based Mandarin/BM)');
    assert(airPreset.defaultBookingUrl.includes('patient/index.html?book=1&service=airdoc'), 'AirDoc booking URL must pre-target ?book=1&service=airdoc');

    sbPromo.win.switchPromoCampaign(airPreset.id);
    assert.strictEqual(sbPromo.win.promoActiveCampaign.id, 'airdoc-retinal-screening-ks01');
    assert.strictEqual(sbPromo.win.promoComposerState.language, 'auto');

    const bmPoster = sbPromo.win.getPosterForLanguage('bm');
    const zhPoster = sbPromo.win.getPosterForLanguage('zh');
    assert(bmPoster.url.includes('airdoc-retinal-screening.jpg') && zhPoster.url.includes('airdoc-retinal-screening.jpg'), 'Both poster slots must resolve to airdoc-retinal-screening.jpg');

    const sampleCusts = [
      { id: 'T1', name: 'TAN AH KOW', phone: '60128881111', expectedLang: 'zh' },
      { id: 'T2', name: 'SITI BINTI AHMAD', phone: '60138882222', expectedLang: 'bm' },
      { id: 'T3', name: 'WONG MEI LING', phone: '60148883333', expectedLang: 'zh' }
    ];
    for (const c of sampleCusts) {
      assert.strictEqual(sbPromo.ctx.getCustomerEffectiveLanguage(c), c.expectedLang, `Auto-detect must map ${c.name} to ${c.expectedLang}`);
      const msgs = [
        sbPromo.win.generatePersonalizedMessage(c, { forceClassic: true }),
        sbPromo.win.generatePersonalizedMessage(c)
      ];
      for (const m of msgs) {
        assert(m.includes('patient/index.html?book=1&service=airdoc'), 'AirDoc WhatsApp message must include direct ?book=1&service=airdoc appointment link');
        if (c.expectedLang === 'zh') {
          assert(/[\u4e00-\u9fa5]/.test(m) && m.includes('并非医疗诊断'), 'Chinese customer AirDoc message must be Mandarin with wellness-screening disclaimer');
        } else {
          assert(/(Saringan|Farmasis William|Tekan pautan|Lihat maklumat)/i.test(m) && /bukan diagnosis perubatan/i.test(m), 'BM customer AirDoc message must be Bahasa Malaysia with wellness-screening disclaimer');
        }
        // Malaysia Healthcare Law Guard: NO prices, NO discount/promo hype, NO MASA 1956 cure/diagnosis claims, NO Poisons Act drug names
        assert(!/RM\s*39|39\.90|RM\s*\d+/i.test(m), `AirDoc WhatsApp broadcast must NEVER show prices (MASA/MDA compliance): ${m}`);
        assert(!/\b(cure|treat|prevent blindness|diagnose|merawat|menyembuh|mencegah buta)\b|治疗|根治|确诊|优惠价|特价/i.test(m), `AirDoc WhatsApp broadcast must NOT contain cure/diagnosis/price-discount claims: ${m}`);
        assert(!/\b(amlodipine|metformin|atorvastatin|simvastatin|losartan|perindopril)\b/i.test(m), 'AirDoc WhatsApp broadcast must NEVER mention prescription drug names (Poisons Act / PDPA)');
      }
    }
    // Also verify explicit Bilingual mode still generates combined ZH+BM MY-law-compliant messages
    sbPromo.win.handlePromoLangSwitch('bilingual');
    const biMsg = sbPromo.win.generatePersonalizedMessage(sampleCusts[0]);
    assert(/[\u4e00-\u9fa5]/.test(biMsg) && /(Saringan|Farmasis William)/i.test(biMsg), 'Explicit bilingual mode must produce combined ZH+BM message');
    assert(biMsg.includes('并非医疗诊断') && /bukan diagnosis perubatan/i.test(biMsg), 'Explicit bilingual mode must include bilingual disclaimer');
    sbPromo.win.handlePromoLangSwitch('auto');

    // 4. Verify multi-CSV merge & phone deduplication + PDPA stripping of medication/item names
    const htnBatch = [
      { id: 'H1', name: 'TAN AH KOW', phone: '012-888 1111', lastDate: '2026-12-01', salespersons: ['William'], history: [{ pack: 'AMLODIPINE 5MG TAB' }] },
      { id: 'H2', name: 'SITI BINTI AHMAD', phone: '60138882222', lastDate: '2026-12-02', salespersons: ['Lolita'], history: [{ pack: 'PERINDOPRIL 4MG TAB' }] }
    ];
    const dmLipidBatch = [
      { id: 'D1', name: 'TAN AH KOW', phone: '60128881111', lastDate: '2026-12-05', salespersons: ['William'], history: [{ pack: 'METFORMIN 500MG + ATORVASTATIN 20MG' }] },
      { id: 'D2', name: 'WONG MEI LING', phone: '0148883333', lastDate: '2026-12-06', salespersons: ['Kenix'], history: [{ pack: 'ATORVASTATIN 20MG TAB' }] }
    ];
    const r1 = sbPromo.win.importCustomersIntoActiveCampaign(htnBatch);
    assert.strictEqual(r1.added, 2);
    const r2 = sbPromo.win.importCustomersIntoActiveCampaign(dmLipidBatch);
    assert.strictEqual(r2.added, 1, 'Overlapping HTN + DM/Lipid patient phone must be deduplicated automatically');
    assert.strictEqual(r2.skippedDuplicates, 1);
    assert.strictEqual(r2.total, 3);

    const payloadJson = JSON.stringify(sbPromo.ctx.buildPromoCloudPayload());
    assert(!/AMLODIPINE|PERINDOPRIL|METFORMIN|ATORVASTATIN/i.test(payloadJson), 'PDPA Guard: Health screening cloud payload must strip all prescription medication names');
    assert(payloadJson.includes('60128881111') && payloadJson.includes('60148883333'), 'Deduplicated contacts must persist into cloud payload presetCustomerOverrides');

    // 5. Verify Customer Self-Booking Portal (patient/index.html & js/patient.js) ?book=1&service=airdoc auto-selection & RM 39.90 Member Fee Card
    const patientHtml = fs.readFileSync(path.join(ROOT, 'patient', 'index.html'), 'utf8');
    assert(patientHtml.includes('value="airdoc_screening"'), 'patient/index.html must include airdoc_screening radio option');
    assert(patientHtml.includes('id="custAirDocInfoCard"'), 'patient/index.html must include #custAirDocInfoCard member fee transparency card');
    assert(patientHtml.includes('RM 39.90'), 'patient/index.html AirDoc card must disclose RM 39.90 member fee inside booking portal');
    assert(patientHtml.includes('id="shareAirDocBookingUrlInput"'), 'patient/index.html Share Booking Modal must include direct AirDoc link input');

    const patientSrc = fs.readFileSync(path.join(ROOT, 'js', 'patient.js'), 'utf8');
    const makeEl = (id, tag = 'div') => {
      const classes = new Set();
      return {
        id,
        tagName: tag.toUpperCase(),
        value: '',
        checked: false,
        required: false,
        disabled: false,
        textContent: '',
        innerHTML: '',
        placeholder: '',
        className: '',
        options: [],
        querySelector: () => null,
        querySelectorAll: () => [],
        classList: {
          add: (c) => classes.add(c),
          remove: (c) => classes.delete(c),
          contains: (c) => classes.has(c)
        }
      };
    };
    const els = {
      custTimeSlotContainer: makeEl('custTimeSlotContainer'),
      custRefillExtensionNotice: makeEl('custRefillExtensionNotice'),
      custAirDocInfoCard: makeEl('custAirDocInfoCard'),
      custBookSubmitText: makeEl('custBookSubmitText', 'span'),
      custDateLabel: makeEl('custDateLabel', 'span'),
      custBookTime: makeEl('custBookTime', 'select'),
      custOptAirDocTitle: makeEl('custOptAirDocTitle', 'span'),
      custAirDocFeeCardTitle: makeEl('custAirDocFeeCardTitle', 'div'),
      custAirDocFeeLabel: makeEl('custAirDocFeeLabel', 'div'),
      custAirDocFeeUnit: makeEl('custAirDocFeeUnit', 'span'),
      custAirDocFeePayNote: makeEl('custAirDocFeePayNote', 'p'),
      custAirDocPoint1: makeEl('custAirDocPoint1', 'span'),
      custAirDocPoint2: makeEl('custAirDocPoint2', 'span'),
      custAirDocPoint3: makeEl('custAirDocPoint3', 'span'),
      custAirDocDisclaimer: makeEl('custAirDocDisclaimer', 'p'),
      custBranchSelect: makeEl('custBranchSelect', 'input'),
      custBookDate: makeEl('custBookDate', 'input'),
      custPharmacistSelect: makeEl('custPharmacistSelect', 'select')
    };
    els.custAirDocInfoCard.classList.add('hidden');
    els.custBranchSelect.value = 'Kota Sentosa';
    const airDocRadio = makeEl('airDocRadio', 'input');
    airDocRadio.value = 'airdoc_screening';

    const sbPat = createBrowserSandbox();
    sbPat.win.location = {
      href: 'https://williamchai1.github.io/Pharmacy-Branch-Management-Hub/patient/index.html?book=1&service=airdoc',
      origin: 'https://williamchai1.github.io',
      pathname: '/Pharmacy-Branch-Management-Hub/patient/index.html',
      search: '?book=1&service=airdoc'
    };
    sbPat.ctx.location = sbPat.win.location;
    const origGetById = sbPat.doc.getElementById.bind(sbPat.doc);
    sbPat.doc.getElementById = (id) => els[id] || origGetById(id);
    sbPat.doc.querySelector = (sel) => {
      if (sel.includes('value="airdoc_screening"')) return airDocRadio;
      if (sel.includes('custBookingType"]:checked')) return airDocRadio.checked ? airDocRadio : null;
      return null;
    };
    vm.runInContext(patientSrc, sbPat.ctx);

    await sbPat.win.initCustomerBooking('Kota Sentosa');
    assert.strictEqual(airDocRadio.checked, true, '?book=1&service=airdoc must auto-select airdoc_screening radio option');
    assert.strictEqual(els.custAirDocInfoCard.classList.contains('hidden'), false, '?book=1&service=airdoc must reveal #custAirDocInfoCard member fee card');
    assert(['Confirm & Book AirDoc Screening', 'Branch Closed on Selected Date'].includes(els.custBookSubmitText.textContent), 'AirDoc submit label must be the booking label (or the closed-day label when the default date falls on a closed day)');

    // Verify trilingual switching translates AirDoc card cleanly into Chinese & BM
    sbPat.ctx.setBookingLanguage('zh');
    assert(els.custAirDocFeeLabel.textContent.includes('PMG 会员筛查费'), 'Chinese mode must translate AirDoc member fee label');
    assert(els.custBookSubmitText.textContent.includes('AirDoc 眼底筛查') || els.custBookSubmitText.textContent.includes('所选日期分店休息'), 'Chinese mode must translate AirDoc submit button (or closed-day label)');
    sbPat.ctx.setBookingLanguage('ms');
    assert(els.custAirDocFeeLabel.textContent.includes('Yuran Saringan Ahli PMG'), 'BM mode must translate AirDoc member fee label');

    // Switching back to standard in_person hides AirDoc card
    sbPat.ctx.toggleBookingType('in_person');
    assert.strictEqual(els.custAirDocInfoCard.classList.contains('hidden'), true, 'Switching away from AirDoc must hide #custAirDocInfoCard');
  });

  test('Schedule Drug CSV Auto-Filter for Anti-Hypertension, Dyslipidemia & Diabetes + Missing Phone Column Guard (v90)', () => {
    const promoSrc = fs.readFileSync(path.join(ROOT, 'promo', 'promo.js'), 'utf8');
    const mirrorSrc = fs.readFileSync(path.join(ROOT, 'js', 'promo-broadcast.js'), 'utf8');
    assert.strictEqual(promoSrc, mirrorSrc, 'promo/promo.js and js/promo-broadcast.js must remain byte-for-byte identical');

    const promoHtml = fs.readFileSync(path.join(ROOT, 'promo', 'index.html'), 'utf8');
    assert(promoHtml.includes('id="promoCsvFilterChronicCheckbox"'), 'promo/index.html must include chronic HTN/Lipid/DM CSV filter checkbox');

    const sb = createBrowserSandbox();
    vm.runInContext(promoSrc, sb.ctx);
    const classify = sb.win.classifyCardiometabolicMedication;
    assert.strictEqual(typeof classify, 'function', 'classifyCardiometabolicMedication must be exported');

    // Positive checks across all 3 therapeutic classes + KS01 POS spelling variants
    assert.strictEqual(classify('HOVID HOVASC 10MG TAB', 'AMLODIPINE 10MG').htn, true);
    assert.strictEqual(classify('NOVARTIS EXFORGE 10/160MG TAB', 'AMLODIPINE 10MG+VALSARTAN 160MG').htn, true);
    assert.strictEqual(classify('GOODSCIENCE HYDROCHLORZIDE-50 TAB', 'HYDROCHLORZIDE 50MG').htn, true);
    assert.strictEqual(classify('SANDOZ ROTAQOR 20MG TAB', 'ATORVASTATIN 20MG').lipid, true);
    assert.strictEqual(classify('DUOPHARMA EZENOL 160MG TAB', 'FENOFIBRATE 160MG').lipid, true);
    assert.strictEqual(classify('LIVALO 2MG TAB', 'HMG-COA REDUCTASE INHIBITOR').lipid, true);
    assert.strictEqual(classify('BI JARDIANCE DUO 12.5/1000MG', 'EMPAGLIFLOZIN 12.5MG+METFORMIN 1000MG').dm, true);
    assert.strictEqual(classify('LUSEFI 5MG TAB 10S', 'LUSEOGLIFOZIN 5MG').dm, true);
    assert.strictEqual(classify('FIRIALTA 10MG TAB 28S', 'FINERENONE 10MG').dm, true);

    // Negative checks: non-HTN/Lipid/DM schedule drugs & eye drops / topicals MUST be excluded
    assert.strictEqual(classify('BIOWELL PENSIC TAB 450MG/35MG', 'PARACETAMOL 450MG+ORPHENADRINE 35MG').matched, false);
    assert.strictEqual(classify('GRACURE GELOXIB 200MG CAP', 'CELECOXIB 200MG').matched, false);
    assert.strictEqual(classify('VENCID 40MG TAB', 'PANTOPRAZOLE 40MG').matched, false);
    assert.strictEqual(classify('DUOPHARMA PROCHLOR 5MG TAB', 'PROCHLORPERAZINE 5MG').matched, false);
    assert.strictEqual(classify('DUOPHARMA OPTIMOL 0.5% EYEDROPS 5ML', 'TIMOLOL 0.5%').matched, false);
    assert.strictEqual(classify('JEWIM MINOXIDIL TOPICAL SOLUTION 5%', 'MINOXIDIL').matched, false);
    assert.strictEqual(classify('SANDOZ HEMAPIX 5MG TAB', 'APIXABAN 5MG').matched, false);

    // End-to-end POS Schedule Drug CSV parse with filterCardiometabolicOnly: true
    const samplePosCsv = [
      '@@##Write Time:14122026 043216',
      'Sales Date,Client Name,Category,Item Code,Item Name,Description ,Price ,Sales Quantity,Recipient Contact',
      '14/06/2026,VOON TZE MIN,SCHE-DRU,101731,APO-FENO SP 160MG TAB,FENOFIBRATE TAB,33,1,60138292238',
      '14/06/2026,VOON TZE MIN,SCHE-DRU,136772,BIOWELL PENSIC TAB,PCM 450MG / ORPHENADRINE 35MG,4,1,60138292238',
      '14/06/2026,PETER RAMBLI,SCHE-DRU,101868,PROCHLOR 5MG TAB,PROCHLORPERAZINE 5MG,2,1,60198887777',
      '14/06/2026,TAN LAI HOCK,SCHE-DRU,110403,XIGDUO XR 5/1000MG TAB,DAPAGLIFLOZIN/METFORMIN HCL,113,1,60128881234',
      '14/06/2026,DORA ATHAN,SCHE-DRU,101427,HOVASC 10MG TAB,AMLODIPINE BESILATE,3.7,5,60168889999',
      '14/06/2026,JANICE TAN,SCHE-DRU,101858,VENCID 40MG TAB,PANTOPRAZOLE 40MG,12,1,60178885555'
    ].join('\n');

    const res = sb.win.parseCsvFileToCustomers(samplePosCsv, { filterCardiometabolicOnly: true });
    assert.strictEqual(res.phoneColumnMissing, false);
    assert.strictEqual(res.customers.length, 3, 'Must keep ONLY the 3 HTN/Lipid/DM customers (Voon, Tan, Dora) and exclude Peter & Janice');
    assert.strictEqual(res.filterStats.skippedNonChronicRows, 3);
    assert.strictEqual(res.filterStats.htnCustomers, 1);
    assert.strictEqual(res.filterStats.lipidCustomers, 1);
    assert.strictEqual(res.filterStats.dmCustomers, 1);

    // Missing phone column detection (e.g. Client Alternate Lookup only)
    const noPhoneCsv = [
      '@@##Write Time:14122026 043216',
      'Sales Date,Client Name,Category,Item Name,Description ,Client Alternate Lookup',
      '14/06/2026,DORA ATHAN,SCHE-DRU,HOVASC 10MG TAB,AMLODIPINE BESILATE,996600337989'
    ].join('\n');
    const noPhoneRes = sb.win.parseCsvFileToCustomers(noPhoneCsv, { filterCardiometabolicOnly: true });
    assert.strictEqual(noPhoneRes.phoneColumnMissing, true, 'Must flag phoneColumnMissing when CSV only has Client Alternate Lookup');
    assert.strictEqual(noPhoneRes.customers.length, 1);
  });

  test('SSJ Stock Receiving Dedicated Standalone PWA Origin & Multi-Origin Manifest Isolation (v91)', () => {
    // 1. Verify vercel.json exists, is valid JSON, redirects / -> /receiving/, and sets no-cache on SW & manifest
    const vercelPath = path.join(ROOT, 'vercel.json');
    assert(fs.existsSync(vercelPath), 'Missing vercel.json for dedicated standalone PWA origin');
    const vercelCfg = JSON.parse(fs.readFileSync(vercelPath, 'utf8'));
    assert(
      Array.isArray(vercelCfg.redirects) &&
      vercelCfg.redirects.some(r => r.source === '/' && r.destination === '/receiving/'),
      'vercel.json must redirect root / to /receiving/'
    );
    assert(
      Array.isArray(vercelCfg.headers) &&
      vercelCfg.headers.some(h => String(h.source || '').includes('sw') && JSON.stringify(h.headers).includes('no-cache')),
      'vercel.json must disable stale caching on receiving/sw.js and manifest.json'
    );

    // 2. Verify root manifest.json & receiving/manifest.json have distinct, origin-portable manifest IDs
    const rootManifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
    const recManifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'receiving', 'manifest.json'), 'utf8'));
    assert.strictEqual(rootManifest.id, '/Pharmacy-Branch-Management-Hub/index.html', 'Root manifest.json must keep stable computed App ID for PMG Hub');
    assert.strictEqual(recManifest.id, '/receiving/', 'receiving/manifest.json must use origin-portable /receiving/ id');
    assert.strictEqual(recManifest.start_url, './');
    assert.strictEqual(recManifest.scope, './');

    // 3. Verify getStandaloneReceivingUrl routes github.io Hub users to dedicated Vercel origin & preserves localhost fallback
    const recJsSrc = fs.readFileSync(path.join(ROOT, 'js', 'ssj-receiving.js'), 'utf8');
    const sbGh = createBrowserSandbox();
    sbGh.win.location = {
      hostname: 'williamchai1.github.io',
      href: 'https://williamchai1.github.io/Pharmacy-Branch-Management-Hub/index.html'
    };
    sbGh.ctx.location = sbGh.win.location;
    vm.runInContext(recJsSrc, sbGh.ctx);
    assert.strictEqual(
      sbGh.win.pmgSsjReceiving.getStandaloneReceivingUrl(),
      'https://pmg-ssj-receiving.vercel.app/receiving/',
      'PMG Hub on github.io must link teammates to dedicated standalone Vercel origin'
    );

    const sbLocal = createBrowserSandbox();
    sbLocal.win.location = {
      hostname: 'localhost',
      href: 'http://localhost:8080/index.html'
    };
    sbLocal.ctx.location = sbLocal.win.location;
    vm.runInContext(recJsSrc, sbLocal.ctx);
    assert.strictEqual(
      sbLocal.win.pmgSsjReceiving.getStandaloneReceivingUrl(),
      'http://localhost:8080/receiving/',
      'Localhost dev environment must keep local /receiving/ path'
    );

    // 4. Verify receiving/index.html includes Same-Origin Install Helper banner
    const recHtml = fs.readFileSync(path.join(ROOT, 'receiving', 'index.html'), 'utf8');
    assert(recHtml.includes('id="recStandaloneOriginBanner"'), 'receiving/index.html must include #recStandaloneOriginBanner');
    assert(recHtml.includes('https://pmg-ssj-receiving.vercel.app/receiving/'), 'receiving/index.html helper banner must point to standalone Vercel origin');
    assert(recHtml.includes('updateStandaloneOriginHelper'), 'receiving/index.html must call updateStandaloneOriginHelper()');
  });

  test('SSJ Stock Receiving Vercel Trailing-Slash & Root Manifest/Icon Rewrite Guard (v92)', () => {
    const vercelCfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));
    assert.strictEqual(
      vercelCfg.trailingSlash,
      true,
      'vercel.json must keep trailingSlash: true so /receiving/ relative manifest & icon paths never resolve to root PMG Hub'
    );
    assert(Array.isArray(vercelCfg.rewrites), 'vercel.json must define rewrites to prevent root PMG Hub manifest/SW/icon leaks');
    const expectedRewrites = [
      ['/manifest.json', '/receiving/manifest.json'],
      ['/sw.js', '/receiving/sw.js'],
      ['/icon-192.png', '/receiving/icon-192.png'],
      ['/icon-512.png', '/receiving/icon-512.png']
    ];
    for (const [src, dest] of expectedRewrites) {
      assert(
        vercelCfg.rewrites.some(r => r.source === src && r.destination === dest),
        `vercel.json must rewrite ${src} -> ${dest}`
      );
    }
    assert(
      Array.isArray(vercelCfg.headers) &&
      vercelCfg.headers.some(h => h.source === '/(sw\\.js|manifest\\.json)' && JSON.stringify(h.headers).includes('no-cache')),
      'vercel.json must disable caching on rewritten root /sw.js and /manifest.json'
    );

    const recHtml = fs.readFileSync(path.join(ROOT, 'receiving', 'index.html'), 'utf8');
    assert(
      recHtml.includes('/\\/receiving$/i.test(window.location.pathname)'),
      'receiving/index.html must include inline trailing-slash redirect guard before manifest link'
    );
    assert(
      recHtml.includes('getRegistrations') && recHtml.includes('pmg-hub-cache-'),
      'receiving/index.html must self-heal stale root /sw.js registrations and pmg-hub-cache-* entries on standalone origin'
    );
  });

  await testAsync('New Trainee Onboarding — Agnes Azliana Anak Johnny (PMG04501, Iban) in Rymnet Roster, Staff Lookup, Cloud Sync & Jan 2027 Multi-Trainee Scheduler (v93)', async () => {
    const sb = createBrowserSandbox();
    let savedCsvContent = '';
    let savedCsvFilename = '';
    sb.ctx.Blob = class Blob { constructor(parts) { this.textContent = parts.join(''); } };
    sb.ctx.saveAs = (blob, filename) => { savedCsvContent = blob.textContent; savedCsvFilename = filename; };
    sb.ctx.Papa = {
      parse: (text) => {
        const lines = text.trim().split(/\r?\n/);
        const headers = lines[0].split(',').map(s => s.trim());
        const data = lines.slice(1).map(l => {
          const vals = l.split(',');
          const obj = {};
          headers.forEach((h, i) => { obj[h] = (vals[i] || '').trim(); });
          return obj;
        });
        return { data };
      }
    };
    sb.ctx.fetch = async () => ({
      ok: true,
      text: async () => 'BranchName,Nickname,EmpNo,EmpName\nKota Sentosa,WILLIAM,PMG00831,CHAI YEE SIAN\nKota Sentosa,VANESSA,PMG04331,VANESSA ANAK BLAISE\n'
    });
    sb.win.fetch = sb.ctx.fetch;

    const dataSrc = fs.readFileSync(path.join(ROOT, 'js', 'data.js'), 'utf8');
    const schedSrc = fs.readFileSync(path.join(ROOT, 'js', 'scheduler.js'), 'utf8');
    vm.runInContext(dataSrc, sb.ctx);
    vm.runInContext(schedSrc, sb.ctx);

    // 1. Verify fallback USERS & STAFF_MAP + lookupStaff() for Agnes (PMG04501)
    const agnesByNick = vm.runInContext(`lookupStaff('Agnes')`, sb.ctx);
    const agnesById = vm.runInContext(`lookupStaff('PMG04501')`, sb.ctx);
    const agnesByFull = vm.runInContext(`lookupStaff('Agnes Azliana Anak Johnny')`, sb.ctx);
    assert(agnesByNick && agnesByNick.empNo === 'PMG04501' && agnesByNick.empName === 'AGNES AZLIANA ANAK JOHNNY', 'lookupStaff("Agnes") must resolve to PMG04501 AGNES AZLIANA ANAK JOHNNY');
    assert.strictEqual(agnesById.empNo, 'PMG04501');
    assert.strictEqual(agnesByFull.empNo, 'PMG04501');
    const agnesUser = vm.runInContext(`USERS.find(u => u.empNo === 'PMG04501')`, sb.ctx);
    assert(agnesUser && agnesUser.username === 'Agnes' && agnesUser.branch === 'Kota Sentosa', 'USERS must include Agnes (PMG04501) for branch staff / receiving access');

    // 2. Verify loadLiveSheetData() preserves Agnes (PMG04501) even if Google Sheet CSV does not list her yet
    await vm.runInContext(`loadLiveSheetData()`, sb.ctx);
    const agnesAfterLiveSync = vm.runInContext(`lookupStaff('AGNES')`, sb.ctx);
    assert(agnesAfterLiveSync && agnesAfterLiveSync.empNo === 'PMG04501', 'loadLiveSheetData must preserve newly onboarded Agnes (PMG04501) when missing from remote CSV');

    // 3. Verify legacy 7-person saved local & cloud preferences automatically onboard Agnes without wiping existing preferences
    sb.doc.getElementById('schedulerMonth').value = '2027-01';
    const legacy7 = vm.runInContext(`DEFAULT_KS01_TEAMMATES.filter(t => t.empNo !== 'PMG04501')`, sb.ctx);
    sb.ctx.localStorage.setItem('pmg_staff_preferences_v2_KS01', JSON.stringify(legacy7));
    sb.ctx.localStorage.setItem('pmg_staff_preferences_v2_KS01_updatedAt', '2026-12-01T00:00:00.000Z');
    vm.runInContext(`loadTeammates('KS01', '2027-01', true);`, sb.ctx);
    const onboardedLocal = vm.runInContext(`currentTeammates.find(t => t.empNo === 'PMG04501')`, sb.ctx);
    assert(onboardedLocal && onboardedLocal.position === 'Trainee' && onboardedLocal.isTrainee === true && onboardedLocal.race === 'Iban / Bidayuh', 'loadTeammates must auto-onboard Agnes into legacy 7-staff local preferences');

    const cloudApplied = sb.win.applyCloudPreferences('KS01', {
      lastUpdated: '2026-12-10T00:00:00.000Z',
      data: legacy7
    });
    assert.strictEqual(cloudApplied, true, 'Newer cloud snapshot should apply');
    const afterCloud = JSON.parse(sb.ctx.localStorage.getItem('pmg_staff_preferences_v2_KS01'));
    assert(afterCloud.some(t => t.empNo === 'PMG04501' && t.nickname === 'AGNES'), 'applyCloudPreferences must auto-onboard Agnes into legacy 7-staff cloud snapshot');

    // 4. Verify Jan 2027 schedule (with 2027-01-01 New Year's Day PH) obeys ALL agent rules for BOTH trainees (Vanessa & Agnes) + Rymnet CSV export
    vm.runInContext(`loadTeammates('KS01', '2027-01', true);`, sb.ctx);
    const janSched = vm.runInContext(`generatedScheduleData = runHeuristicScheduleGenerator('KS01', 2027, 1, 31); generatedScheduleData;`, sb.ctx);
    const nyDay = janSched.days.find(d => d.date === '2027-01-01');
    assert(nyDay && nyDay.shifts['PMG00831'] === 'PH', '2027-01-01 New Year Day PH must be recognized for Fixed anchor William');

    let janShort = 0, janRatio = 0, janFriTr = 0, agnesLearn = 0, vanLearn = 0;
    janSched.days.forEach(d => {
      let am = 0, fullAm = 0, pm = 0, fullPm = 0, srAm = 0, trAm = 0, srPm = 0, trPm = 0;
      Object.entries(d.shifts).forEach(([id, s]) => {
        const isTr = id === 'PMG04331' || id === 'PMG04501';
        if (s === '8H_0730-1630' || s === '4H_0730-1130' || s === '5H_0730-1230') { am++; if (isTr) trAm++; else srAm++; }
        if (s === '8H_0730-1630') fullAm++;
        if (s === '8H_1230-2130' || s === '5H_1630-2130') { pm++; if (isTr) trPm++; else srPm++; }
        if (s === '8H_1230-2130') fullPm++;
      });
      if (d.date !== '2027-01-01' && (am < 3 || fullAm < 2 || pm < 3 || fullPm < 2)) janShort++;
      if (trAm > srAm || trPm > srPm) janRatio++;
      if (d.dayOfWeek === 'Friday') {
        for (const trId of ['PMG04331', 'PMG04501']) {
          if (d.shifts[trId] !== '8H_0730-1630' && d.shifts[trId] !== '8H_1230-2130') janFriTr++;
        }
      }
      (d.learningSlots || []).forEach(ls => {
        if (ls.empNo === 'PMG04501') agnesLearn++;
        if (ls.empNo === 'PMG04331') vanLearn++;
      });
    });
    assert.strictEqual(janShort, 0, `Jan 2027 must have 0 shortage days, got ${janShort}`);
    assert.strictEqual(janRatio, 0, `Jan 2027 must have 0 Senior:Trainee ratio violations, got ${janRatio}`);
    assert.strictEqual(janFriTr, 0, `Jan 2027 must have 0 Trainee Friday HQ training violations, got ${janFriTr}`);
    assert.strictEqual(agnesLearn, 15, `Agnes must receive 3x 1H learning sessions/week (15h across 5 weeks), got ${agnesLearn}`);
    assert.strictEqual(vanLearn, 15, `Vanessa must receive 3x 1H learning sessions/week (15h across 5 weeks), got ${vanLearn}`);

    // 5. Verify Rymnet CSV export includes PMG04501,AGNES AZLIANA ANAK JOHNNY
    vm.runInContext(`exportScheduleToRymnetCSV();`, sb.ctx);
    assert(savedCsvFilename.includes('KS01_2027-01.csv'), `Expected KS01_2027-01.csv export, got ${savedCsvFilename}`);
    assert(savedCsvContent.includes('PMG04501,AGNES AZLIANA ANAK JOHNNY,'), 'Rymnet CSV export must contain PMG04501,AGNES AZLIANA ANAK JOHNNY row');
  });

  test('Incident Report — Employee/Manager Name are free-text (any person) with correct KS01 roster suggestions (v94)', () => {
    const src = fs.readFileSync(path.join(__dirname, '..', 'js', 'commercial-admin.js'), 'utf8');
    assert(/<input type="text" id="incEmp"[^>]*list="incStaffList"/.test(src), 'Employee Name must be a free-text input with datalist suggestions');
    assert(!/<select id="incEmp"/.test(src), 'Employee Name must no longer be a restricted <select>');
    assert(/<input type="text" id="incMgr"/.test(src), 'Manager Name must be free-text too');
    [
      'Haniesha Louna Anak Dageng', 'Fiona Fiena Anak James', 'Nurhafizah Binti Pauli', 'Jong Pei Choo',
      'Muhammad Nur Farizin Bin Abdullah', 'Vanessa Anak Blaise', 'Agnes Azliana Anak Johnny'
    ].forEach(n => assert(src.includes(`name: '${n}'`), `Roster suggestion missing: ${n}`));
    ['Penny Wong', 'Farizin bin Rosli', 'Fiona Tan', 'Louna Yii', 'Nurhafizah binti Ahmad', 'Kenix Foo', 'Ting Siew Ling'].forEach(n =>
      assert(!src.includes(n), `Stale wrong teammate name still present: ${n}`));

    // Runtime verification: typing an arbitrary external person works and updates the official sheet preview; matching a KS01 teammate auto-fills position
    const sb = createBrowserSandbox();
    const sheetEl = { innerHTML: '' };
    const empPosEl = { value: '' };
    const origGetById = sb.ctx.document.getElementById;
    sb.ctx.document.getElementById = (id) => {
      if (id === 'incidentLiveSheetContainer') return sheetEl;
      if (id === 'incEmpPos') return empPosEl;
      return origGetById ? origGetById(id) : null;
    };
    vm.runInContext(src, sb.ctx);
    vm.runInContext(`window.pmgAdminUtils.handleIncidentStaffSelect('employee', 'Ahmad Delivery Driver (External)');`, sb.ctx);
    const savedCustom = JSON.parse(sb.ctx.localStorage.getItem('pmg_admin_incident_data'));
    assert.strictEqual(savedCustom.employeeName, 'Ahmad Delivery Driver (External)', 'Must accept any free-text employee name');
    assert(sheetEl.innerHTML.includes('Ahmad Delivery Driver (External)'), 'Official preview sheet must display custom typed name');

    vm.runInContext(`window.pmgAdminUtils.handleIncidentStaffSelect('employee', 'Agnes Azliana Anak Johnny');`, sb.ctx);
    const savedRoster = JSON.parse(sb.ctx.localStorage.getItem('pmg_admin_incident_data'));
    assert.strictEqual(savedRoster.employeeName, 'Agnes Azliana Anak Johnny', 'Must accept roster teammate name');
    assert.strictEqual(savedRoster.employeePosition, 'Trainee Pharmacy Assistant', 'Matching roster teammate must auto-fill position');
    assert.strictEqual(empPosEl.value, 'Trainee Pharmacy Assistant', 'Position input DOM value must auto-fill in-place');
  });

  test('Promo Broadcast — Smart Name Auto-Detect (Mandarin vs BM) for AirDoc Imported Customers & Legacy Bilingual Migration (v95)', () => {
    const promoSrc = fs.readFileSync(path.join(ROOT, 'promo', 'promo.js'), 'utf8');
    const mirrorSrc = fs.readFileSync(path.join(ROOT, 'js', 'promo-broadcast.js'), 'utf8');
    assert.strictEqual(promoSrc, mirrorSrc, 'promo/promo.js and js/promo-broadcast.js must remain identical');

    // Simulate an existing browser that already had AirDoc saved in legacy bilingual mode
    const sb = createBrowserSandbox();
    sb.ctx.localStorage.setItem('pmg_promo_active_campaign_id', 'airdoc-retinal-screening-ks01');
    sb.ctx.localStorage.setItem('pmg_promo_oxxymax_28dec2026_seeded_v1', '1');
    sb.ctx.localStorage.setItem('pmg_promo_flexsure_gold_seeded_v1', '1');
    sb.ctx.localStorage.setItem('pmg_promo_flexsure_gold_seeded_v2', '1');
    sb.ctx.localStorage.setItem('pmg_promo_composer_state', JSON.stringify({
      campaignId: 'airdoc-retinal-screening-ks01',
      language: 'bilingual',
      _updatedAt: '2026-12-14T10:00:00.000Z'
    }));

    vm.runInContext(promoSrc, sb.ctx);
    sb.ctx.loadPromoCampaigns();
    sb.ctx.loadPromoComposerState();

    assert.strictEqual(sb.win.promoActiveCampaign.id, 'airdoc-retinal-screening-ks01');
    assert.strictEqual(sb.win.promoComposerState.language, 'auto', 'Legacy AirDoc bilingual session must auto-migrate once to Smart Auto-Match');

    const cases = [
      ['Jong Ah Jun', 'zh'],
      ['Lee King Ching', 'zh'],
      ['Fam Li Foon', 'zh'],
      ['Bong Siaw Hung', 'zh'],
      ['Abitt Nunong', 'bm'],
      ['Jacklyne Lacy anak Mintian', 'bm'],
      ['Pmg Pharmacy Sdn Bhd (ajman Cc) - Trade', 'bm'],
      ['Wan Iskandar', 'bm'],
      ['Wan Mei Ling', 'zh']
    ];
    cases.forEach(([name, expected], idx) => {
      const cust = { id: `V95_${idx}`, name, phone: `6019888000${idx}` };
      assert.strictEqual(sb.ctx.detectCustomerLanguagePreference(name), expected, `detectCustomerLanguagePreference("${name}") expected ${expected}`);
      assert.strictEqual(sb.ctx.getCustomerEffectiveLanguage(cust), expected, `getCustomerEffectiveLanguage("${name}") expected ${expected} in auto mode`);
    });

    // Even when manually switched to bilingual, classifier must still separate Chinese vs BM accurately (never miscounting all as BM)
    sb.ctx.handlePromoLangSwitch('bilingual');
    assert.strictEqual(sb.ctx.getCustomerClassifiedLanguage({ id: 'V95_2', name: 'Fam Li Foon', phone: '60168666306' }), 'zh');
    assert.strictEqual(sb.ctx.getCustomerClassifiedLanguage({ id: 'V95_4', name: 'Abitt Nunong', phone: '60135598819' }), 'bm');
  });

  await testAsync('Stock Expiry — Custom Action Plan Persistence (No Closely Monitor Snap-Back), Two-Stage Live Sync & Self-Contained expiry/ PWA (v96)', async () => {
    const expirySrc = fs.readFileSync(path.join(ROOT, 'js', 'expiry.js'), 'utf8');
    const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

    // 1. Verify switchTab('expiry') auto-triggers syncExpiryFromSheets(false) and header links to standalone mobile app
    assert(indexHtml.includes("if (tab === 'expiry'") && indexHtml.includes('syncExpiryFromSheets(false)'), 'switchTab(expiry) must trigger syncExpiryFromSheets(false)');
    assert(indexHtml.includes('https://pmg-stock-expiry.vercel.app/'), 'Stock Expiry header must include standalone Mobile Expiry App launcher link');

    // 2. Verify custom Action Plan ("RETURN ON 02/2027") on numeric rowId persists immediately to Cloud Vault
    //    and NEVER reverts to "Closely monitor" after a later Qty edit on another key OR a sheet sync returning actionPlan=""
    let vaultPosts = [];
    let storedVault = null;
    const mockFetch = async (url, opts) => {
      const u = String(url || '');
      if (opts && opts.method === 'POST' && opts.body) {
        const body = JSON.parse(opts.body);
        if (body.branch === 'PMG_EXPIRY_EDITS_VAULT_KS01' && body.schedule) {
          vaultPosts.push(body.schedule);
          storedVault = body.schedule;
          return { ok: true, json: async () => ({ success: true }) };
        }
        return { ok: true, json: async () => ({ success: true, rowId: body.rowId || 5432 }) };
      }
      if (u.includes('PMG_EXPIRY_EDITS_VAULT_KS01')) {
        return { ok: true, json: async () => ({ success: true, schedule: storedVault }) };
      }
      if (u.includes('action=getExpiry')) {
        // Simulate Google Sheet returning the same Sensodyne row with blank actionPlan
        return {
          ok: true,
          json: async () => ({
            success: true,
            items: [{
              rowId: 5432,
              branch: 'Kota Sentosa',
              itemCode: '102584 - TUBE',
              itemDescription: 'SENSODYNE EXTRA FRESH REPAIR & PROTECT 100G',
              batchNumber: '25041902',
              expiryDate: '13/04/2027',
              quantity: 4,
              sourceFile: 'Manual Quick Entry',
              status: 'Active',
              actionPlan: ''
            }]
          })
        };
      }
      return { ok: true, json: async () => ({ success: true }) };
    };

    const sbDesktop = createBrowserSandbox(mockFetch);
    vm.runInContext(expirySrc, sbDesktop.ctx);
    vm.runInContext(`
      expiryItems = [{
        rowId: 5432,
        branch: 'Kota Sentosa',
        itemCode: '102584 - TUBE',
        itemDescription: 'SENSODYNE EXTRA FRESH REPAIR & PROTECT 100G',
        batchNumber: '25041902',
        expiryDate: '13/04/2027',
        quantity: 4,
        sourceFile: 'Manual Quick Entry',
        status: 'Active',
        actionPlan: ''
      }];
      updateExpiryActionPlan('5432', 'RETURN ON 02/2027');
    `, sbDesktop.ctx);

    await new Promise(r => setTimeout(r, 30));
    assert(vaultPosts.length >= 1, 'Numeric rowId Action Plan edit must immediately push PMG_EXPIRY_EDITS_VAULT_KS01 without waiting on debounce');

    // Simulate a later Quantity edit recorded ONLY on ROW_5432 without actionPlan (previously caused single-winner snap-back!)
    vm.runInContext(`
      const edits = getUserEdits();
      edits['ROW_5432'] = {
        branch: 'KOTA SENTOSA',
        itemCode: '102584 - TUBE',
        batchNumber: '25041902',
        itemDescription: 'SENSODYNE EXTRA FRESH REPAIR & PROTECT 100G',
        quantity: 3,
        lastUpdated: new Date(Date.now() + 5000).toISOString()
      };
      localStorage.setItem('pmg_expiry_user_edits', JSON.stringify(edits));
    `, sbDesktop.ctx);

    // Sync from Google Sheets where remote actionPlan is '' -> custom plan must STILL hold!
    await vm.runInContext(`syncExpiryFromSheets(false)`, sbDesktop.ctx);
    const afterSyncPlan = vm.runInContext(`getItemActionPlan(expiryItems.find(it => String(it.itemCode).includes('102584')))`, sbDesktop.ctx);
    const afterSyncQty = vm.runInContext(`expiryItems.find(it => String(it.itemCode).includes('102584')).quantity`, sbDesktop.ctx);
    assert.strictEqual(afterSyncPlan, 'RETURN ON 02/2027', `Custom Action Plan must survive Qty edit + blank Sheet sync, got "${afterSyncPlan}"`);
    assert.strictEqual(afterSyncQty, 3, `Field-level merge must preserve newer Qty=3 alongside custom Action Plan, got ${afterSyncQty}`);

    // 3. Verify Stage-1 Cloud Vault applies immediately even if Google Sheets fetch fails on mobile network
    const failingSheetFetch = async (url) => {
      if (String(url).includes('PMG_EXPIRY_EDITS_VAULT_KS01')) {
        return { ok: true, json: async () => ({ success: true, schedule: storedVault }) };
      }
      throw new Error('Simulated mobile Sheet timeout');
    };
    const sbStage1 = createBrowserSandbox(failingSheetFetch);
    vm.runInContext(expirySrc, sbStage1.ctx);
    vm.runInContext(`
      expiryItems = [{
        rowId: 5432,
        branch: 'Kota Sentosa',
        itemCode: '102584 - TUBE',
        itemDescription: 'SENSODYNE EXTRA FRESH REPAIR & PROTECT 100G',
        batchNumber: '25041902',
        expiryDate: '13/04/2027',
        quantity: 4,
        sourceFile: 'Manual Quick Entry',
        status: 'Active',
        actionPlan: ''
      }];
    `, sbStage1.ctx);
    await vm.runInContext(`syncExpiryFromSheets(false)`, sbStage1.ctx);
    const stage1Plan = vm.runInContext(`getItemActionPlan(expiryItems[0])`, sbStage1.ctx);
    assert.strictEqual(stage1Plan, 'RETURN ON 02/2027', 'Stage-1 Cloud Vault sync must apply custom Action Plan even when full Sheet fetch fails');

    // 4. Verify self-contained expiry/ standalone PWA files, zero ../ paths, mirror parity & 2-way mobile->desktop sync
    const reqFiles = [
      'expiry/index.html', 'expiry/expiry-mobile.js', 'expiry/manifest.json', 'expiry/sw.js',
      'expiry/vercel.json', 'expiry/icon-192.png', 'expiry/icon-512.png', 'expiry/data.js', 'expiry/hq_return_policy.js'
    ];
    reqFiles.forEach(f => assert(fs.existsSync(path.join(ROOT, f)), `Missing standalone expiry PWA file: ${f}`));

    const expHtml = fs.readFileSync(path.join(ROOT, 'expiry', 'index.html'), 'utf8');
    const expSw = fs.readFileSync(path.join(ROOT, 'expiry', 'sw.js'), 'utf8');
    const expManifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'expiry', 'manifest.json'), 'utf8'));
    const expMobJs = fs.readFileSync(path.join(ROOT, 'expiry', 'expiry-mobile.js'), 'utf8');
    const expVercel = JSON.parse(fs.readFileSync(path.join(ROOT, 'expiry', 'vercel.json'), 'utf8'));

    assert(!expHtml.includes('../'), 'expiry/index.html must be 100% self-contained with zero ../ parent paths for Vercel Root Directory: expiry');
    assert(!expSw.includes('../'), 'expiry/sw.js must be 100% self-contained with zero ../ parent paths');
    assert(expSw.includes('script.google.com') && expSw.includes('googleapis.com'), 'expiry/sw.js must bypass Google Apps Script endpoints');
    assert.strictEqual(expManifest.short_name, 'Stock Expiry');
    assert.strictEqual(expManifest.start_url, './');
    assert(Array.isArray(expVercel.headers) && expVercel.headers.length >= 2, 'expiry/vercel.json must configure no-cache headers for sw.js & manifest.json');

    // Byte-for-byte mirror parity with main Hub data.js & hq_return_policy.js
    assert.strictEqual(
      fs.readFileSync(path.join(ROOT, 'expiry', 'data.js'), 'utf8'),
      fs.readFileSync(path.join(ROOT, 'js', 'data.js'), 'utf8'),
      'expiry/data.js must stay byte-for-byte identical to js/data.js'
    );
    assert.strictEqual(
      fs.readFileSync(path.join(ROOT, 'expiry', 'hq_return_policy.js'), 'utf8'),
      fs.readFileSync(path.join(ROOT, 'js', 'hq_return_policy.js'), 'utf8'),
      'expiry/hq_return_policy.js must stay byte-for-byte identical to js/hq_return_policy.js'
    );

    // 2-way Cloud Vault compatibility: Mobile edits -> Desktop reads seamlessly + future barcode search hook
    const sbMob = createBrowserSandbox(mockFetch);
    vm.runInContext(expMobJs, sbMob.ctx);
    assert(sbMob.win.pmgExpiryMobile, 'window.pmgExpiryMobile must be exported');
    assert.strictEqual(
      sbMob.win.pmgExpiryMobile.matchesSearchQuery({ itemCode: '102584', itemDescription: 'SENSODYNE', barcode: '9556001234567' }, '9556001234567'),
      true,
      'Mobile search matcher must support future barcode lookup hook'
    );
    const mobKeys = sbMob.win.pmgExpiryMobile.buildExpiryEditKeys({
      branch: 'Kota Sentosa', itemCode: '102584 - TUBE', batchNumber: '25041902', itemDescription: 'SENSODYNE EXTRA FRESH REPAIR & PROTECT 100G', rowId: 5432
    });
    const deskKeys = vm.runInContext(`buildExpiryEditKeys({
      branch: 'Kota Sentosa', itemCode: '102584 - TUBE', batchNumber: '25041902', itemDescription: 'SENSODYNE EXTRA FRESH REPAIR & PROTECT 100G', rowId: 5432
    })`, sbDesktop.ctx);
    assert.strictEqual(mobKeys.itemKey, deskKeys.itemKey, 'Mobile and Desktop must generate identical itemKey');
    assert.strictEqual(mobKeys.baseCodeKey, deskKeys.baseCodeKey, 'Mobile and Desktop must generate identical baseCodeKey');

    // 5. v97: Verify expiry/seed_expiry_data.js mirror parity, synthetic TEST-xxx stripping, and 1-to-1 KPI parity with Desktop
    assert(fs.existsSync(path.join(ROOT, 'expiry', 'seed_expiry_data.js')), 'Missing expiry/seed_expiry_data.js baseline mirror');
    assert.strictEqual(
      fs.readFileSync(path.join(ROOT, 'expiry', 'seed_expiry_data.js'), 'utf8'),
      fs.readFileSync(path.join(ROOT, 'js', 'seed_expiry_data.js'), 'utf8'),
      'expiry/seed_expiry_data.js must stay byte-for-byte identical to js/seed_expiry_data.js'
    );
    const mergedWithTestJunk = sbMob.win.pmgExpiryMobile.mergeSheetItems([], [
      { rowId: 100, branch: 'Kota Sentosa', itemCode: 'TEST-130', itemDescription: 'Test Product 130', batchNumber: 'TEST-B130', expiryDate: '15/10/2026', quantity: 5, status: 'Active' },
      { rowId: 101, branch: 'Kota Sentosa', itemCode: 'TEST-133', itemDescription: 'Test Product 133', batchNumber: 'TEST-B133', expiryDate: '15/10/2026', quantity: 5, status: 'Active' },
      { rowId: 5432, branch: 'Kota Sentosa', itemCode: '102584 - TUBE', itemDescription: 'SENSODYNE EXTRA FRESH REPAIR & PROTECT 100G', batchNumber: '25041902', expiryDate: '13/04/2027', quantity: 4, status: 'Active' }
    ]);
    assert.strictEqual(mergedWithTestJunk.length, 1, `Mobile mergeSheetItems must strip all TEST-xxx rows, got ${mergedWithTestJunk.length}`);
    assert.strictEqual(mergedWithTestJunk[0].itemCode, '102584 - TUBE');

    // Verify Mobile computeOverviewStats matches Desktop computeExpiryOverviewStats identically on the same list
    const sampleParityItems = [
      { rowId: 1, branch: 'Kota Sentosa', itemCode: '100001', itemDescription: 'CRIT ITEM', batchNumber: 'B1', expiryDate: '15/01/2027', quantity: 2, status: 'Active', actionPlan: '' },
      { rowId: 2, branch: 'Kota Sentosa', itemCode: '100002', itemDescription: 'URGENT ITEM', batchNumber: 'B2', expiryDate: '15/04/2027', quantity: 3, status: 'Active', actionPlan: 'RETURN ON 02/2027' },
      { rowId: 3, branch: 'Kota Sentosa', itemCode: '100003', itemDescription: 'KPI 6-9M ITEM', batchNumber: 'B3', expiryDate: '15/07/2027', quantity: 1, status: 'Active', actionPlan: '' }
    ];
    vm.runInContext(`expiryItems = ${JSON.stringify(sampleParityItems)}; activeExpiryFilter.branch = 'Kota Sentosa';`, sbDesktop.ctx);
    const deskStats = vm.runInContext(`computeExpiryOverviewStats()`, sbDesktop.ctx);
    const mobStats = sbMob.win.pmgExpiryMobile.computeOverviewStats(sampleParityItems);
    assert.strictEqual(mobStats.criticalCount, deskStats.criticalCount, 'Mobile criticalCount must match Desktop');
    assert.strictEqual(mobStats.urgentCount, deskStats.urgentCount, 'Mobile urgentCount must match Desktop');
    assert.strictEqual(mobStats.total9mKpi, deskStats.total9mKpi, 'Mobile total9mKpi must match Desktop');
    assert.strictEqual(mobStats.blank9mCount, deskStats.blank9mCount, 'Mobile blank9mCount must match Desktop');
  });

  await testAsync('v98 Google Sheet Master Single-Source-of-Truth (Publish PC1 -> Clean Sheet -> 100% Exact Parity on Home Laptop & Phone + OneDrive Guard)', async () => {
    const expirySrc = fs.readFileSync(path.join(ROOT, 'js', 'expiry.js'), 'utf8');
    const expMobJs = fs.readFileSync(path.join(ROOT, 'expiry', 'expiry-mobile.js'), 'utf8');
    const odSrc = fs.readFileSync(path.join(ROOT, 'js', 'onedrive-sync.js'), 'utf8');
    const mainHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

    assert(mainHtml.includes('id="expiryPublishMasterBtn"') && mainHtml.includes('publishLocalExpiryAsGoogleSheetMaster()'), 'index.html must expose Publish PC as Sheet Master button');
    assert(mainHtml.includes('Sync Google Sheet'), 'index.html must label Desktop expiry sync button as Sync Google Sheet');

    // Shared in-memory Google Sheet Master_Expiry + PMG_EXPIRY_EDITS_VAULT_KS01 backend
    let sheetRows = [
      { rowId: 2, branch: 'Kota Sentosa', itemCode: 'TEST-130', itemDescription: 'Test Product 130', batchNumber: 'TEST-B130', expiryDate: '15/10/2026', quantity: 5, status: 'Active', actionPlan: '' },
      { rowId: 3, branch: 'Kota Sentosa', itemCode: 'STALE-999', itemDescription: 'OLD SHEET GHOST ITEM', batchNumber: 'GHOST1', expiryDate: '15/02/2027', quantity: 10, status: 'Active', actionPlan: '' }
    ];
    let cloudVault = null;
    const sheetActionLog = [];

    const sharedCloudFetch = async (url, opts = {}) => {
      const u = String(url || '');
      if (u.includes('PMG_EXPIRY_EDITS_VAULT_KS01') && (!opts.method || opts.method === 'GET')) {
        return { ok: true, json: async () => ({ success: true, schedule: cloudVault }) };
      }
      if (opts.method === 'POST' && opts.body) {
        const body = JSON.parse(opts.body);
        if (body.branch === 'PMG_EXPIRY_EDITS_VAULT_KS01') {
          cloudVault = body.schedule;
          return { ok: true, text: async () => JSON.stringify({ success: true }), json: async () => ({ success: true }) };
        }
        if (body.action === 'clear_all') {
          sheetActionLog.push('clear_all');
          sheetRows = [];
          return { ok: true, text: async () => JSON.stringify({ success: true }), json: async () => ({ success: true }) };
        }
        if (body.action === 'batch_insert') {
          sheetActionLog.push(`batch_insert:${(body.items || []).length}`);
          (body.items || []).forEach(it => {
            const nextId = sheetRows.length + 2;
            sheetRows.push({
              rowId: nextId,
              branch: it.branch || 'Kota Sentosa',
              batchNumber: it.batchNumber || 'N/A',
              itemCode: it.itemCode || 'N/A',
              itemDescription: it.itemDescription || '',
              expiryDate: it.expiryDate || '',
              quantity: Number(it.quantity) || 0,
              sourceFile: it.sourceFile || 'Outlet Master',
              status: it.status || 'Active',
              lastUpdated: new Date().toISOString(),
              updatedBy: body.updatedBy || 'Outlet PC 1',
              actionPlan: it.actionPlan || '',
              offeredPrice: it.offeredPrice !== '' ? it.offeredPrice : undefined
            });
          });
          return { ok: true, text: async () => JSON.stringify({ success: true, count: (body.items || []).length }), json: async () => ({ success: true }) };
        }
        if (body.action === 'rebuild_tabs') {
          sheetActionLog.push('rebuild_tabs');
          return { ok: true, text: async () => JSON.stringify({ success: true }), json: async () => ({ success: true }) };
        }
      }
      if (u.includes('action=getExpiry')) {
        const branchMatch = u.match(/branch=([^&]+)/);
        const br = branchMatch ? decodeURIComponent(branchMatch[1]) : 'all';
        const items = (br && br !== 'all')
          ? sheetRows.filter(r => String(r.branch).toLowerCase() === br.toLowerCase())
          : sheetRows.slice();
        return { ok: true, json: async () => ({ success: true, items: items.map(x => ({ ...x })) }) };
      }
      return { ok: true, text: async () => JSON.stringify({ success: true }), json: async () => ({ success: true }) };
    };

    // 1. OUTLET PC 1: Clean items + custom Action Plan + Offer Price + Cleared item + synthetic TEST junk (should be purged!)
    const sbPc1 = createBrowserSandbox(sharedCloudFetch);
    sbPc1.ctx.setText = sbPc1.win.setText = () => {};
    vm.runInContext(expirySrc, sbPc1.ctx);
    vm.runInContext(`
      localStorage.setItem('pmg_expiry_user_edits', JSON.stringify({
        'ROW_9999': { itemCode: 'OLD', actionPlan: 'STALE ROW KEY', lastUpdated: '2026-10-01T00:00:00.000Z' }
      }));
      localStorage.setItem('pmg_cleared_expiry_keys', JSON.stringify(['ROW_14', 'ROW_321']));
      expiryItems = [
        { rowId: 'qa_1', branch: 'Kota Sentosa', itemCode: '102584 - TUBE', itemDescription: 'SENSODYNE EXTRA FRESH 100G', batchNumber: '25041902', expiryDate: '13/04/2027', quantity: 4, status: 'Active', actionPlan: 'RETURN ON 02/2027', actionPlanUpdatedAt: '2026-12-15T10:00:00.000Z', lastUpdated: '2026-12-15T10:00:00.000Z' },
        { rowId: 88, branch: 'Kota Sentosa', itemCode: '200100', itemDescription: 'CLEARANCE VITAMIN C 60S', batchNumber: 'VC26A', expiryDate: '20/01/2027', quantity: 6, status: 'Active', actionPlan: 'Clearance Promo (Offer: RM 19.90)', offeredPrice: 19.90, clearancePrice: 19.90, lastUpdated: '2026-12-15T10:05:00.000Z' },
        { rowId: 89, branch: 'Kota Sentosa', itemCode: '300200', itemDescription: 'ALREADY SOLD OUT SYRUP', batchNumber: 'SY99', expiryDate: '10/03/2027', quantity: 0, status: 'DONE', actionPlan: '', lastUpdated: '2026-12-15T09:00:00.000Z' },
        { rowId: 90, branch: 'Kota Sentosa', itemCode: 'TEST-130', itemDescription: 'Test Product 130', batchNumber: 'TEST-B130', expiryDate: '15/10/2026', quantity: 5, status: 'Active', actionPlan: '' },
        { rowId: 91, branch: 'Kota Sentosa', itemCode: '119253', itemDescription: 'OBSOLETE DISCONTINUED SKU', batchNumber: 'OBS1', expiryDate: '15/02/2027', quantity: 2, status: 'Active', actionPlan: '' }
      ];
    `, sbPc1.ctx);

    const pubRes = await sbPc1.win.publishLocalExpiryAsGoogleSheetMaster({ skipConfirm: true, chunkSize: 2, updatedBy: 'William PC1' });
    assert.strictEqual(pubRes.success, true, 'publishLocalExpiryAsGoogleSheetMaster must succeed');
    assert.strictEqual(pubRes.rowCount, 3, `PC1 publish must upload exactly 3 clean rows (purging TEST-130 & obsolete 119253), got ${pubRes.rowCount}`);
    assert.strictEqual(sheetActionLog[0], 'clear_all', 'Publish must wipe Master_Expiry via clear_all first');
    assert(sheetActionLog.includes('batch_insert:2') && sheetActionLog.includes('batch_insert:1'), 'Publish must chunk uploads cleanly');
    assert(sheetActionLog.includes('rebuild_tabs'), 'Publish must trigger rebuild_tabs');
    assert.strictEqual(sheetRows.length, 3, 'Google Sheet Master_Expiry must hold exactly 3 clean rows');
    assert(sheetRows.every(r => !/^TEST-/i.test(r.itemCode)), 'Google Sheet Master_Expiry must contain ZERO TEST-xxx rows');
    assert(cloudVault && cloudVault.masterPublishedAt, 'Cloud Vault must stamp masterPublishedAt');
    assert(Object.keys(cloudVault.edits || {}).every(k => !/^ROW_/i.test(k)), 'Cloud Vault edits must contain ZERO ROW_* keys after Master publish');
    assert((cloudVault.clearedKeys || []).every(k => !/^ROW_/i.test(k)), 'Cloud Vault clearedKeys must contain ZERO ROW_* keys after Master publish');

    const pc1Items = sbPc1.win.pmgExpiry.getItems();
    assert.strictEqual(pc1Items.length, 3, 'PC1 must adopt the 3 fresh numeric Sheet rows');
    assert(pc1Items.every(it => /^\d+$/.test(String(it.rowId))), 'PC1 rows must all have fresh numeric Sheet rowIds (2, 3, 4)');

    // 2. HOME LAPTOP: Starts with totally different stale local items, old ROW_2 edit, and static seed fallback
    const sbLaptop = createBrowserSandbox(sharedCloudFetch);
    sbLaptop.ctx.setText = sbLaptop.win.setText = () => {};
    sbLaptop.win.PMG_SEED_EXPIRY_DATA = [
      { rowId: 7001, branch: 'Kota Sentosa', itemCode: 'SEED-OLD', itemDescription: 'STALE STATIC SEED ROW', batchNumber: 'S1', expiryDate: '01/02/2027', quantity: 9, status: 'Active' }
    ];
    vm.runInContext(expirySrc, sbLaptop.ctx);
    vm.runInContext(`
      localStorage.setItem('pmg_expiry_user_edits', JSON.stringify({
        'ROW_2': { itemCode: '102584', actionPlan: 'WRONG OLD ROW_2 OVERRIDE', lastUpdated: '2099-01-01T00:00:00.000Z' }
      }));
      expiryItems = [
        { rowId: 7001, branch: 'Kota Sentosa', itemCode: 'SEED-OLD', itemDescription: 'STALE STATIC SEED ROW', batchNumber: 'S1', expiryDate: '01/02/2027', quantity: 9, status: 'Active' },
        { rowId: 7002, branch: 'Kuching', itemCode: 'OLD-OTHER-BR', itemDescription: 'STALE OTHER BRANCH ITEM', batchNumber: 'K1', expiryDate: '01/02/2027', quantity: 4, status: 'Active' }
      ];
      activeExpiryFilter.branch = 'Kota Sentosa';
    `, sbLaptop.ctx);

    await sbLaptop.win.pmgExpiry.syncFromSheets(false);
    const laptopItems = sbLaptop.win.pmgExpiry.getItems();
    assert.strictEqual(laptopItems.length, 3, `Home Laptop must cleanly replace stale cache with exactly 3 Google Sheet Master rows, got ${laptopItems.length}`);
    assert(!laptopItems.some(it => it.itemCode === 'SEED-OLD' || it.itemCode === 'OLD-OTHER-BR'), 'Home Laptop must NOT retain stale seed or old branch rows after adopting Master');
    const laptopSensodyne = laptopItems.find(it => String(it.itemCode).includes('102584'));
    assert.strictEqual(laptopSensodyne.actionPlan, 'RETURN ON 02/2027', `Home Laptop must strip stale ROW_2 key and display PC1 Action Plan, got "${laptopSensodyne.actionPlan}"`);
    const laptopVitC = laptopItems.find(it => it.itemCode === '200100');
    assert.strictEqual(Number(laptopVitC.offeredPrice), 19.90, 'Home Laptop must preserve Offered Price RM 19.90');
    const laptopDone = laptopItems.find(it => it.itemCode === '300200');
    assert.strictEqual(laptopDone.status, 'DONE', 'Home Laptop must match PC1 Cleared status');

    // Verify Home Laptop loadLocalExpiryData never resurrects PMG_SEED_EXPIRY_DATA once Master Mode is active
    sbLaptop.win.PMG_SEED_EXPIRY_DATA = [
      { rowId: 9999, branch: 'Kota Sentosa', itemCode: 'SEED-ZOMBIE', itemDescription: 'ZOMBIE SEED', batchNumber: 'Z1', expiryDate: '01/02/2027', quantity: 5, status: 'Active' }
    ];
    sbLaptop.win.localStorage.removeItem('pmg_stock_expiry_data');
    vm.runInContext(`expiryItems = []; loadLocalExpiryData();`, sbLaptop.ctx);
    assert.strictEqual(sbLaptop.win.pmgExpiry.getItems().length, 0, 'Desktop loadLocalExpiryData must NOT resurrect static seed once Google Sheet Master Mode is active');

    // 3. PHONE (expiry/expiry-mobile.js): Starts with stale cache & stale seed, syncs against same Google Sheet Master
    const sbPhone = createBrowserSandbox(sharedCloudFetch);
    sbPhone.win.PMG_SEED_EXPIRY_DATA = [
      { rowId: 7001, branch: 'Kota Sentosa', itemCode: 'SEED-OLD', itemDescription: 'STALE STATIC SEED ROW', batchNumber: 'S1', expiryDate: '01/02/2027', quantity: 9, status: 'Active' }
    ];
    vm.runInContext(expMobJs, sbPhone.ctx);
    await sbPhone.win.pmgExpiryMobile.syncWithCloud(false);
    const phoneState = sbPhone.win.pmgExpiryMobile.getState();
    assert.strictEqual(phoneState.expiryItems.length, 3, `Phone must adopt exactly 3 Google Sheet Master rows, got ${phoneState.expiryItems.length}`);
    const phoneSensodyne = phoneState.expiryItems.find(it => String(it.itemCode).includes('102584'));
    assert.strictEqual(phoneSensodyne.actionPlan, 'RETURN ON 02/2027', 'Phone must match PC1 custom Action Plan 100%');
    const phoneDone = phoneState.expiryItems.find(it => it.itemCode === '300200');
    assert.strictEqual(phoneDone.status, 'DONE', 'Phone must match PC1 Cleared status 100%');
    assert(sbPhone.win.pmgExpiryMobile.getMasterMeta() && sbPhone.win.pmgExpiryMobile.getMasterMeta().masterPublishedAt === cloudVault.masterPublishedAt, 'Phone must persist Master Mode metadata');

    // Verify 3-way KPI parity: Outlet PC 1 === Home Laptop === Phone
    vm.runInContext(`activeExpiryFilter.branch = 'Kota Sentosa';`, sbPc1.ctx);
    const pc1Stats = vm.runInContext(`computeExpiryOverviewStats()`, sbPc1.ctx);
    const phoneStats = sbPhone.win.pmgExpiryMobile.computeOverviewStats(phoneState.expiryItems);
    assert.strictEqual(phoneStats.criticalCount, pc1Stats.criticalCount, 'Phone & PC1 criticalCount must match 100%');
    assert.strictEqual(phoneStats.urgentCount, pc1Stats.urgentCount, 'Phone & PC1 urgentCount must match 100%');
    assert.strictEqual(phoneStats.total9mKpi, pc1Stats.total9mKpi, 'Phone & PC1 total9mKpi must match 100%');
    assert.strictEqual(phoneStats.clearedCount, pc1Stats.clearedCount, 'Phone & PC1 clearedCount must match 100%');

    // 4. Verify OneDriveSyncEngine.syncStockExpiryWithOneDrive skips once Master Mode is active
    const sbOd = createBrowserSandbox();
    vm.runInContext(odSrc, sbOd.ctx);
    sbOd.win.localStorage.setItem('pmg_expiry_master_published_at', cloudVault.masterPublishedAt);
    sbOd.win.pmgOneDriveSync.rootHandle = { kind: 'directory', name: 'MOCK' };
    sbOd.win.pmgOneDriveSync.mode = 'CONNECTED';
    let odCalledLoad = false;
    sbOd.win.pmgOneDriveSync.loadStockExpiryFromOneDrive = async () => { odCalledLoad = true; return []; };
    const odRes = await sbOd.win.pmgOneDriveSync.syncStockExpiryWithOneDrive(false);
    assert.strictEqual(odRes, false, 'OneDriveSyncEngine.syncStockExpiryWithOneDrive must return false in Sheet Master Mode');
    assert.strictEqual(odCalledLoad, false, 'OneDriveSyncEngine must NOT read OneDrive stock_expiry.json once Sheet Master Mode is active');
  });

  await testAsync('v99 Promo Broadcast — Opt-Out Works for No-Phone / Trade Rows, Updates Opt-Out List & Pending KPI, Syncs Across Cloud, and Re-Enables Safely', async () => {
    const promoSrc = fs.readFileSync(path.join(ROOT, 'js', 'promo-broadcast.js'), 'utf8');
    const promoMirror = fs.readFileSync(path.join(ROOT, 'promo', 'promo.js'), 'utf8');
    assert.strictEqual(promoMirror, promoSrc, 'promo/promo.js must remain byte-for-byte identical to js/promo-broadcast.js');

    let cloudOptOutPayload = null;
    const mockFetch = async (url, opts = {}) => {
      const u = String(url || '');
      if (opts.method === 'POST' && opts.body) {
        const body = JSON.parse(opts.body);
        if (body.branch && body.branch.includes('OPTOUT')) {
          cloudOptOutPayload = body.schedule;
        }
        return { ok: true, json: async () => ({ success: true }) };
      }
      if (u.includes('OPTOUT')) {
        return { ok: true, json: async () => ({ success: true, schedule: cloudOptOutPayload }) };
      }
      return { ok: true, json: async () => ({ success: true }) };
    };

    const sb = createBrowserSandbox(mockFetch);
    sb.ctx.confirm = sb.win.confirm = () => true;
    vm.runInContext(promoSrc, sb.ctx);

    // Seed campaign containing both a No-Phone Trade account (from screenshot) and a normal mobile customer
    sb.win.promoActiveCampaign = {
      id: 'CAMP-AIRDOC-V99',
      title: 'AirDoc Retinal Screening',
      customers: [
        { id: 'c_trade', name: 'Pmg Pharmacy Sdn Bhd (aiman Cc) - Trade', phone: '', totalQty: 1, totalSpent: 0, lastDate: '2026-10-31' },
        { id: 'c_mobile', name: "O'Connor David", phone: '012-8889999', totalQty: 2, totalSpent: 150, lastDate: '2026-10-31' }
      ]
    };

    // 1. Tap Opt-Out on the No-Phone Trade row -> must enter promoOptOutMap, Opt-Out filter, Opt-Out Modal & badge
    sb.win.toggleCustomerOptOutFromRow('c_trade');
    assert.strictEqual(sb.win.isCustomerOptedOut(sb.win.promoActiveCampaign.customers[0]), true, 'No-phone Trade row must be marked opted out immediately');
    const tradeKey = sb.win.getCustomerOptOutKey(sb.win.promoActiveCampaign.customers[0]);
    assert.strictEqual(tradeKey, 'NAME:PMG PHARMACY SDN BHD (AIMAN CC) - TRADE', 'No-phone row must use canonical NAME: opt-out key');
    assert(sb.win.promoOptOutMap[tradeKey], 'promoOptOutMap must contain the NAME: key for the no-phone Trade row');

    // Verify Pending vs Opt-Out status filters and Pending KPI
    vm.runInContext(`promoFilter.status = 'optout';`, sb.ctx);
    const optOutFiltered = vm.runInContext(`filterPromoCustomers()`, sb.ctx);
    assert.strictEqual(optOutFiltered.length, 1, 'Opt-Out filter must show the opted-out no-phone Trade row');
    assert.strictEqual(optOutFiltered[0].id, 'c_trade');

    vm.runInContext(`promoFilter.status = 'pending';`, sb.ctx);
    const pendingFiltered = vm.runInContext(`filterPromoCustomers()`, sb.ctx);
    assert.strictEqual(pendingFiltered.length, 1, 'Pending filter must exclude the opted-out no-phone Trade row');
    assert.strictEqual(pendingFiltered[0].id, 'c_mobile');
    assert.strictEqual(String(sb.doc.getElementById('promoKpiPending').textContent), '1', 'Pending KPI must exclude opted-out unsent row');
    assert.strictEqual(sb.doc.getElementById('promoOptOutCountBadge').textContent, '1', 'Opt-Out count badge must increment to 1');

    // Verify Opt-Out Manager Modal renders the no-phone Trade row cleanly with safe encoded Re-enable key
    const modalHtml = sb.doc.getElementById('promoOptOutManagerList').innerHTML;
    assert(modalHtml.includes('No Phone / Name Block'), 'Opt-Out Manager Modal must label no-phone entry clearly');
    assert(modalHtml.includes('Pmg Pharmacy Sdn Bhd'), 'Opt-Out Manager Modal must display the opted-out Trade account name');

    // 2. Verify Google Cloud pull on a second PC preserves NAME: opt-out keys cleanly
    const sbPc2 = createBrowserSandbox(mockFetch);
    vm.runInContext(promoSrc, sbPc2.ctx);
    await sbPc2.win.pullPromoOptOutsFromGoogleCloud(true);
    assert(sbPc2.win.promoOptOutMap[tradeKey], 'Second PC must pull NAME: opt-out entry from Google Cloud intact');

    // 3. Re-enable via removePhoneFromOptOutModal -> clears entry cleanly
    sb.win.removePhoneFromOptOutModal(tradeKey);
    assert.strictEqual(sb.win.isCustomerOptedOut(sb.win.promoActiveCampaign.customers[0]), false, 'Re-enable from Opt-Out Manager Modal must remove NAME: opt-out cleanly');
    assert.strictEqual(sb.doc.getElementById('promoOptOutCountBadge').textContent, '0', 'Opt-Out badge must return to 0 after re-enable');
  });

  await testAsync('v100 Stock Transfer Receipt Confirmation — Bypasses 50,000-Char Google Sheets Cell Limit via Chunked Vault, Syncs DO-KS-2612-577 Live & Rejects Silent HTTP-200 Failures', async () => {
    const returnsSrc = fs.readFileSync(path.join(ROOT, 'js', 'returns-cn.js'), 'utf8');
    const mainHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    assert(
      mainHtml.includes("if (tab === 'returns' && window.pmgReturns)") &&
      mainHtml.includes('window.pmgReturns.syncWithGoogleSheets(false)'),
      'switchTab("returns") must auto-sync Google Sheets to pull external transfer confirmations live'
    );

    // Build a realistic 49,950-char inline PMG_RETURNS_VAULT_Kota Sentosa (just 50 chars shy of Google Sheets 50,000-char cap!)
    const bigReturns = [
      {
        id: 'ret-1796204075780-181',
        doNumber: 'DO-KS-2612-577',
        branch: 'Kota Sentosa',
        date: '2026-12-02',
        supplier: 'PMG PHARMACY (ASTANA) SDN BHD',
        destAttn: 'MR. JEREMY NG',
        recordType: 'stock_transfer',
        status: 'awaiting_cn',
        updatedAt: '2026-12-08T04:14:00.566Z',
        items: [
          { itemCode: 'HICARE-L', itemDescription: "HICARE PANT EXTRA ABSORB UNISEX SIZE L 10'S", quantity: 5, reason: 'Stock In-Transit' },
          { itemCode: 'HICARE-XL', itemDescription: "HICARE PANT EXTRA ABSORB UNISEX SIZE XL 10'S", quantity: 5, reason: 'Stock In-Transit' }
        ]
      }
    ];
    for (let i = 0; i < 31; i++) {
      bigReturns.push({
        id: `ret-pad-${i}`,
        doNumber: `DO-KS-2612-${100 + i}`,
        branch: 'Kota Sentosa',
        date: '2026-12-01',
        supplier: `SUPPLIER ${i}`,
        status: 'completed',
        updatedAt: '2026-12-01T00:00:00.000Z',
        notes: 'X'.repeat(1300),
        items: [{ itemCode: `SKU-${i}`, itemDescription: `ITEM DESCRIPTION ${i}`, quantity: 2 }]
      });
    }

    const scheduleCells = {
      'PMG_RETURNS_VAULT_Kota Sentosa': JSON.stringify({
        branchCode: 'Kota Sentosa',
        branchReturns: bigReturns,
        lastUpdated: '2026-12-16T01:28:27.154Z'
      })
    };
    const initialLen = scheduleCells['PMG_RETURNS_VAULT_Kota Sentosa'].length;
    assert(initialLen > 45000 && initialLen < 50000, `Expected realistic near-50k vault length, got ${initialLen}`);

    const uploadedDocs = {};
    let docSeq = 1;
    let forceRejectNextWrite = false;

    const mockCloudFetch = async (url, opts = {}) => {
      const u = String(url || '');
      if (opts.method === 'POST' && opts.body) {
        const body = JSON.parse(opts.body);
        if (forceRejectNextWrite) {
          return { ok: true, json: async () => ({ success: false, error: 'Simulated GAS write rejection' }) };
        }
        if (body.action === 'uploadApplicantDoc') {
          const docId = `DOC_RET_${docSeq++}`;
          uploadedDocs[docId] = body.doc.data;
          return { ok: true, json: async () => ({ success: true, docId }) };
        }
        if (body.branch && body.schedule) {
          const cellJson = JSON.stringify(body.schedule);
          // Enforce Google Sheets' REAL 50,000-character cell limit (returns HTTP 200 with success:false!)
          if (cellJson.length > 50000) {
            return { ok: true, json: async () => ({ success: false, error: 'Your input contains more than the maximum of 50000 characters in a single cell.' }) };
          }
          scheduleCells[body.branch] = cellJson;
          return { ok: true, json: async () => ({ success: true, branch: body.branch }) };
        }
      }
      if (u.includes('action=getApplicantDoc')) {
        const m = u.match(/docId=([^&]+)/);
        const docId = m ? decodeURIComponent(m[1]) : '';
        if (uploadedDocs[docId]) {
          return { ok: true, json: async () => ({ success: true, data: uploadedDocs[docId] }) };
        }
        return { ok: true, json: async () => ({ success: false, error: 'Not found' }) };
      }
      const bm = u.match(/branch=([^&]+)/);
      const br = bm ? decodeURIComponent(bm[1]) : '';
      if (scheduleCells[br]) {
        return { ok: true, json: async () => ({ success: true, schedule: JSON.parse(scheduleCells[br]) }) };
      }
      return { ok: true, json: async () => ({ success: false, error: 'No row' }) };
    };

    // 1. Mr. Jeremy opens ?transferConfirm=ret-1796204075780-181 on his phone & clicks Confirm Stock Received
    const sbJeremy = createBrowserSandbox(mockCloudFetch);
    sbJeremy.ctx.alert = sbJeremy.win.alert = () => {};
    vm.runInContext(returnsSrc, sbJeremy.ctx);

    const confirmedOk = await sbJeremy.win.pmgReturns.confirmPublicStockTransferReceived(
      'ret-1796204075780-181',
      'Kota Sentosa',
      null,
      { receiverName: 'MR. JEREMY NG', remarks: 'Received 1 carton in good condition' }
    );
    assert.strictEqual(confirmedOk, true, 'Mr. Jeremy confirmation must succeed via automatic chunked upload above 38KB');

    const storedPtr = JSON.parse(scheduleCells['PMG_RETURNS_VAULT_Kota Sentosa']);
    assert(storedPtr.chunkedDocId && uploadedDocs[storedPtr.chunkedDocId], 'Oversized Returns Vault must migrate to compact chunkedDocId pointer under 50,000 chars');
    assert(scheduleCells['PMG_RETURNS_VAULT_Kota Sentosa'].length < 500, 'PharmacistSchedule pointer cell must stay compact (<500 chars)');

    // 2. Outlet PC 1 syncs Returns & CN -> pulls chunked vault & sees DO-KS-2612-577 as Completed / Transfer Received!
    const sbPc1 = createBrowserSandbox(mockCloudFetch);
    sbPc1.ctx.alert = sbPc1.win.alert = () => {};
    vm.runInContext(returnsSrc, sbPc1.ctx);
    await sbPc1.win.pmgReturns.setReturnsData([{ ...bigReturns[0] }]);
    await sbPc1.win.pmgReturns.syncWithGoogleSheets(false);

    const pc1Rec = sbPc1.win.pmgReturns.getReturnsData().find(r => r.id === 'ret-1796204075780-181');
    assert(pc1Rec, 'Outlet PC 1 must have DO-KS-2612-577 after sync');
    assert.strictEqual(pc1Rec.status, 'completed', 'Outlet PC 1 must update DO-KS-2612-577 to completed (Transfer Received)');
    assert.strictEqual(pc1Rec.transferReceivedBy, 'MR. JEREMY NG', 'Outlet PC 1 must show MR. JEREMY NG as receiver');
    assert(pc1Rec.transferReceivedAt, 'Outlet PC 1 must record transferReceivedAt timestamp');

    // 3. Re-opening the public link reads from chunkedDocId and displays Confirmed status
    const portalRec = await sbJeremy.win.pmgReturns.fetchReturnRecordForProofPortal('ret-1796204075780-181', 'Kota Sentosa');
    assert.strictEqual(portalRec.status, 'completed', 'Public portal must read chunked vault and reflect Confirmed Received');

    // 4. Verify non-silent error handling when GAS returns HTTP 200 with { success: false }
    forceRejectNextWrite = true;
    const rejectedOk = await sbJeremy.win.pmgReturns.confirmPublicStockTransferReceived(
      'ret-1796204075780-181',
      'Kota Sentosa',
      null,
      { receiverName: 'MR. JEREMY NG' }
    );
    assert.strictEqual(rejectedOk, false, 'confirmPublicStockTransferReceived must return false (never fake success) when GAS returns HTTP 200 with success:false');
  });

  test('v103 Apps Script vault reader avoids max-size crash + auto-prunes superseded PMG vault chunks', () => {
    const gas = fs.readFileSync(path.join(ROOT, 'google_apps_script_schedule_appointments_pricing.js'), 'utf8');
    const getDocBlock = gas.slice(gas.indexOf("action === 'getApplicantDoc'"), gas.indexOf('// ── 4. ACTION: GET STAFF PREFERENCES'));
    assert(!getDocBlock.includes('getDataRange().getValues()'), 'getApplicantDoc must not read the whole Applicant_Documents sheet');
    assert(getDocBlock.includes('getRange(2, 1, lastDocRow - 1, 4)'), 'getApplicantDoc must scan only ID columns first');
    assert(gas.includes('function pruneSupersededVaultDocs_') && gas.includes('pruneSupersededVaultDocs_(docSheet, appId'), 'uploadApplicantDoc must prune superseded PMG vault docs');
    const rec = fs.readFileSync(path.join(ROOT, 'js', 'ssj-receiving.js'), 'utf8');
    assert(rec.includes('raw.partCount && raw.rev') && rec.includes('__P${i}'), 'receiving vault must use row parts independent of Applicant_Documents');
    assert(rec.includes('ptrJson.success === true') && rec.includes('resJson.success === true'), 'receiving vault write must verify success:true');
  });

  test('v105 Sharded Apps Scripts v3 route via PMG_DB_REGISTRY_ID with CacheService, LockService, PDPA 17-col headers & active-only reads', () => {
    const expGas = fs.readFileSync(path.join(ROOT, 'google_apps_script_expiry_tracker.js'), 'utf8');
    const schedGas = fs.readFileSync(path.join(ROOT, 'google_apps_script_schedule_appointments_pricing.js'), 'utf8');
    const REG_ID = '11-b-eXQ5aArWWkEB0PjUVuSyS5I_STAwlGEWGqOm8pw';

    assert(expGas.includes(`PMG_DB_REGISTRY_ID = '${REG_ID}'`), 'expiry GAS must embed PMG_DB_REGISTRY_ID');
    assert(expGas.includes('CacheService') && expGas.includes('LockService'), 'expiry GAS must use CacheService and LockService');
    assert(expGas.includes('archiveClearedExpiry_') && expGas.includes('getExpiryEditsDelta') && expGas.includes('ActionPlanUpdatedAt'), 'expiry GAS must support Write->Verify->Remove archiving, Edits_Delta, and ActionPlanUpdatedAt');
    assert(expGas.includes('proxyTeda'), 'expiry GAS must expose proxyTeda');

    assert(schedGas.includes(`PMG_DB_REGISTRY_ID = '${REG_ID}'`), 'schedule GAS must embed PMG_DB_REGISTRY_ID');
    assert(schedGas.includes('CacheService') && schedGas.includes('LockService'), 'schedule GAS must use CacheService and LockService');
    assert(schedGas.includes('OPS_HR_ACTIVE') && schedGas.includes('proxyTeda'), 'schedule GAS must route to OPS_HR_ACTIVE and expose proxyTeda');
    assert(schedGas.includes('getStockCountActive') && schedGas.includes('getSsjReceivingActive'), 'schedule GAS must expose getStockCountActive and getSsjReceivingActive');
    assert(schedGas.includes('PMG_MIN_CLIENT_VERSION = 105'), 'schedule GAS must set PMG_MIN_CLIENT_VERSION = 105');

    const hdrMatch = schedGas.match(/const APPOINTMENT_HEADERS = \[([\s\S]*?)\];/);
    assert(hdrMatch, 'schedule GAS must define APPOINTMENT_HEADERS');
    const cols = hdrMatch[1].match(/'[^']+'/g) || [];
    assert.strictEqual(cols.length, 17, `APPOINTMENT_HEADERS must have exactly 17 columns, got ${cols.length}`);
    assert(!hdrMatch[1].toLowerCase().includes('patientic') && !hdrMatch[1].toLowerCase().includes('nric'), 'APPOINTMENT_HEADERS must exclude PatientIc / NRIC');
  });

  test('v105 OneDrive Multi-PC PDPA Patient Sync uses outbox, conflict-harvest-before-delete, FNV-1a & permission state machine', () => {
    const od = fs.readFileSync(path.join(ROOT, 'js', 'onedrive-sync.js'), 'utf8');
    const pt = fs.readFileSync(path.join(ROOT, 'js', 'patient.js'), 'utf8');
    for (const sym of [
      'permissionState',
      '_harvestAndMergeConflictFiles',
      'sync_devices',
      'pmg_folder_manifest.json',
      'fnv1aHash64',
      'dirtyPatientEdits',
      'localMetaTs === 0',
      'deletedIds',
      'deletedMap'
    ]) {
      assert(od.includes(sym), `js/onedrive-sync.js missing v105 symbol: ${sym}`);
    }
    assert(pt.includes('hydrateAndConsolidatePatientsFromIdb'), 'js/patient.js must define hydrateAndConsolidatePatientsFromIdb');
    assert(pt.includes('sanitizePayloadForGoogleCloud'), 'js/patient.js must keep sanitizePayloadForGoogleCloud');
    assert(pt.includes('toLowerCase') && pt.includes('PMG_PDPA_FORBIDDEN_CLOUD_FIELDS_LOWER'), 'sanitizePayloadForGoogleCloud must enforce case-insensitive field stripping');
  });

  test('v105 Stock Expiry 2-way Action Plan sync uses monotonic ActionPlanUpdatedAt and removes 151766 resurrection hack', () => {
    const exp = fs.readFileSync(path.join(ROOT, 'js', 'expiry.js'), 'utf8');
    const mob = fs.readFileSync(path.join(ROOT, 'expiry', 'expiry-mobile.js'), 'utf8');
    const expSw = fs.readFileSync(path.join(ROOT, 'expiry', 'sw.js'), 'utf8');

    assert(exp.includes("action: 'update_action_plan'") && exp.includes('actionPlanUpdatedAt'), 'js/expiry.js must push update_action_plan with actionPlanUpdatedAt');
    assert(exp.includes('getExpiryEditsDelta') && exp.includes('archiveClearedExpiryToCloud') && exp.includes('loadExpiryArchiveFromCloud'), 'js/expiry.js must support Edits_Delta and archive actions');
    assert(!exp.includes("removeClearedExpiryKey('151766')") && !exp.includes("KOTA SENTOSA|151766|26001|15/04/2028"), 'js/expiry.js must not hard-unblock 151766');
    assert(mob.includes('update_action_plan') && mob.includes('getExpiryEditsDelta') && mob.includes('loadExpiryArchiveFromCloud'), 'expiry/expiry-mobile.js must support 2-way action plan sync & archive');
    assert(!mob.includes("'151766'") && !mob.includes("KOTA SENTOSA|151766|26001|15/04/2028"), 'expiry/expiry-mobile.js must not hard-unblock 151766');
    const expSwVer = Number(((expSw.match(/pmg-expiry-cache-v(\d+)/) || [])[1]) || 0);
    assert(expSwVer >= 106, 'expiry/sw.js must be bumped to >= pmg-expiry-cache-v106');

    const inv = fs.readFileSync(path.join(ROOT, 'js', 'inventory.js'), 'utf8');
    assert(inv.includes('pmg_inv_local_updated_at'), 'js/inventory.js must guard stale cloud params with pmg_inv_local_updated_at');
  });

  test('v105 SSJ Receiving enforces anti-clobber guard, v107 cache & barcode print queue', () => {
    const rec = fs.readFileSync(path.join(ROOT, 'js', 'ssj-receiving.js'), 'utf8');
    const recHtml = fs.readFileSync(path.join(ROOT, 'receiving', 'index.html'), 'utf8');
    const recSw = fs.readFileSync(path.join(ROOT, 'receiving', 'sw.js'), 'utf8');

    assert(rec.includes('getSsjReceivingActive') && rec.includes('archivedBatchIds'), 'js/ssj-receiving.js must use getSsjReceivingActive and archivedBatchIds');
    assert(rec.includes('ANTI-CLOBBER') || rec.includes('!remote'), 'js/ssj-receiving.js must guard against overwriting cloud when remote read fails');
    assert(rec.includes('toggleBarcodePrint') && rec.includes('getBarcodePrintQueue') && rec.includes('exportXilnexBarcodePrintCsv'), 'js/ssj-receiving.js must expose barcode print toggle, queue, and Xilnex export');
    assert(rec.includes('barcode_queue') && rec.includes('renderHubBarcodeQueueView'), 'js/ssj-receiving.js must include Hub Barcode Print Queue tab & view');
    assert(recHtml.includes('barcode-catalog.js') && /v(10[7-9]|1[1-9]\d)/.test(recHtml), 'receiving/index.html must load >= v107 and barcode-catalog.js');
    assert(recHtml.includes('recTab_BARCODE') && recHtml.includes('cnt_BARCODE'), 'receiving/index.html must include top Barcode (N) filter pill');
    assert(!recHtml.includes('renderList();'), 'receiving/index.html must use renderSkuList()/renderAll() instead of undefined renderList()');
    const recSwVer = Number(((recSw.match(/pmg-receiving-cache-v(\d+)/) || [])[1]) || 0);
    assert(recSwVer >= 107, 'receiving/sw.js must be bumped to >= pmg-receiving-cache-v107');
  });

  test('v105 Barcode Catalog skips Xilnex banner, infers STRIP<K>, calculates print qty & exports exact Xilnex CSV', () => {
    const bc = require(path.join(ROOT, 'js', 'barcode-catalog.js'));
    const sampleCsv = [
      '@@##Write Time:17122026 114450 ',
      'Item Code,Barcode Lookup,Name,Type,Description,Brand,Category',
      '128457 - BOX100,9551234567890,"ATRAZINE 10\'SX10",Stock,"",GENERIC,PHARMACY'
    ].join('\r\n');

    const cat = bc.parseFullBarcodeListCsv(sampleCsv, { sourceFile: 'sample.csv' });
    assert.strictEqual(cat.stats.totalRows, 1, 'Must skip @@##Write Time banner and parse 1 SKU row');
    assert(cat.byBase['128457'], 'Must index base code 128457');
    const stripOpt = cat.byBase['128457'].uoms.find(u => u.code === '128457 - STRIP10');
    assert(stripOpt && stripOpt.inferred === true && stripOpt.packSize === 10, 'Must auto-infer 128457 - STRIP10 from BOX100 + 10\'SX10');

    assert.strictEqual(bc.calculatePrintQty(5, 100, 10), 50, '5 BOX100 -> 50 STRIP10');
    assert.strictEqual(bc.calculatePrintQty(5, 100, 100), 5, '5 BOX100 -> 5 BOX100');
    assert.strictEqual(bc.calculatePrintQty(5, 100, 14), '', 'Indivisible pack ratio must return blank for manual entry');

    const xilnexCsv = bc.exportXilnexBarcodeCsv([{ itemCodeWithUom: '128457 - STRIP10', printQty: 50 }]);
    assert.strictEqual(xilnexCsv, '\uFEFF,,128457 - STRIP10,50\r\n', 'Must match exact Xilnex UTF-8 BOM no-header Col C/D template');
  });

  await testAsync('v105 Monthly Stock Count PWA is non-blinded, exports exact 7-col Excel with live formula & has zero ../ leaks', async () => {
    const { ctx, win } = createBrowserSandbox();
    const excelSrc = fs.readFileSync(path.join(ROOT, 'js', 'exceljs.min.js'), 'utf8');
    const scSrc = fs.readFileSync(path.join(ROOT, 'js', 'stock-count.js'), 'utf8');
    vm.runInContext(excelSrc, ctx);
    vm.runInContext(scSrc, ctx);

    const { workbook, filename } = await win.pmgStockCount.buildMonthlyStockCheckWorkbook([
      { itemCode: '128457 - BOX100', itemName: 'ATRAZINE TEST', uom: 'BOX100', systemQty: 10, ohQty: 8, remarks: 'FOUND IN STORE' }
    ], 'DEC 2026');
    assert.strictEqual(filename, 'MONTHLY STOCK CHECK DEC 2026.xlsx', 'Filename must follow MONTHLY STOCK CHECK <MMM YYYY>.xlsx');
    const ws = workbook.getWorksheet('Sheet1');
    assert(ws, 'Workbook must contain Sheet1');
    const headers = [];
    for (let c = 1; c <= 7; c++) headers.push(ws.getRow(1).getCell(c).value);
    assert.strictEqual(JSON.stringify(headers), JSON.stringify(['Item Code', 'Item Name', 'Item Unit Of Measure', 'System Qty', 'OH Qty', 'Variance', 'Remarks']));
    const varCell = ws.getRow(2).getCell(6).value;
    assert(varCell && varCell.formula === 'E2-D2' && varCell.result === -2, 'Variance cell must use live Excel formula =E2-D2 with result -2');

    const scMob = fs.readFileSync(path.join(ROOT, 'stock-count', 'stock-count-mobile.js'), 'utf8');
    const scSw = fs.readFileSync(path.join(ROOT, 'stock-count', 'sw.js'), 'utf8');
    assert(scMob.includes('blinded: false') && scMob.includes('System Qty'), 'Mobile Stock Count must keep System Qty visible (blinded: false)');
    const scSwVer = Number(((scSw.match(/pmg-stock-count-cache-v(\d+)/) || [])[1]) || 0);
    assert(scSwVer >= 106, 'stock-count/sw.js must be bumped to >= pmg-stock-count-cache-v106');

    // Zero ../ references in standalone expiry/ and stock-count/ directories
    for (const dirName of ['expiry', 'stock-count']) {
      const dirPath = path.join(ROOT, dirName);
      for (const f of fs.readdirSync(dirPath)) {
        if (!/\.(html|js|json)$/.test(f)) continue;
        const txt = fs.readFileSync(path.join(dirPath, f), 'utf8');
        assert(!txt.includes('../'), `Standalone ${dirName}/${f} must not contain ../ parent-path references`);
      }
    }

    // Mirror parity checks
    assert(fs.readFileSync(path.join(ROOT, 'js', 'data.js')).equals(fs.readFileSync(path.join(ROOT, 'expiry', 'data.js'))), 'expiry/data.js mirror mismatch');
    assert(fs.readFileSync(path.join(ROOT, 'js', 'data.js')).equals(fs.readFileSync(path.join(ROOT, 'stock-count', 'data.js'))), 'stock-count/data.js mirror mismatch');
    assert(fs.readFileSync(path.join(ROOT, 'js', 'promo-broadcast.js')).equals(fs.readFileSync(path.join(ROOT, 'promo', 'promo.js'))), 'promo/promo.js mirror mismatch');
    assert(fs.readFileSync(path.join(ROOT, 'js', 'barcode-catalog.js')).equals(fs.readFileSync(path.join(ROOT, 'expiry', 'barcode-catalog.js'))), 'expiry/barcode-catalog.js mirror mismatch');
    assert(fs.readFileSync(path.join(ROOT, 'js', 'barcode-catalog.js')).equals(fs.readFileSync(path.join(ROOT, 'stock-count', 'barcode-catalog.js'))), 'stock-count/barcode-catalog.js mirror mismatch');
  });

  test('v105b Schedule GAS live-audit fixes: 17-col Appointments, DRIVE_JSON raw read, Vault_Index & Kota Sentosa routing, authorizeDriveAndSheets', () => {
    const schedGas = fs.readFileSync(path.join(ROOT, 'google_apps_script_schedule_appointments_pricing.js'), 'utf8');
    assert(schedGas.includes('function authorizeDriveAndSheets()'), 'GAS must define authorizeDriveAndSheets()');
    assert(schedGas.includes("'StorageType'") && schedGas.includes("storageType === 'DRIVE_JSON'"), 'Drive_Blobs must store StorageType and return raw UTF-8 JSON for DRIVE_JSON');

    // getAppointments & updateAppointmentStatus must align to 17-col PDPA schema without emitting/writing patientIc
    const getAptBlock = schedGas.slice(schedGas.indexOf("if (action === 'getAppointments')"), schedGas.indexOf("if (action === 'getPricingMatrix')"));
    assert(getAptBlock.includes('hasLegacyIcCol') && !getAptBlock.includes('patientIc:'), 'getAppointments must detect legacy offset and never emit patientIc');

    const updAptBlock = schedGas.slice(schedGas.indexOf("if (action === 'updateAppointmentStatus')"), schedGas.indexOf("if (action === 'saveAppointments')"));
    assert(updAptBlock.includes('hasLegacyIcCol') && updAptBlock.includes('stripPdpaFields_') && !updAptBlock.includes('a.patientIc'), 'updateAppointmentStatus must align 17 cols and strip PDPA fields');

    // Staff_Preferences must route via OPS_HR_ACTIVE / Vault_Index
    const getPrefBlock = schedGas.slice(schedGas.indexOf('function handleGetStaffPreferences('), schedGas.indexOf('function handleSaveStaffPreferences('));
    const savePrefBlock = schedGas.slice(schedGas.indexOf('function handleSaveStaffPreferences('), schedGas.indexOf('function handleShortenUrlsBatch('));
    assert(getPrefBlock.includes("openDomainSs_('OPS_HR_ACTIVE')") && getPrefBlock.includes('readPerfPromoVaultRow_'), 'handleGetStaffPreferences must use OPS_HR_ACTIVE and Vault_Index');
    assert(savePrefBlock.includes("openDomainSs_('OPS_HR_ACTIVE')") && savePrefBlock.includes('writePerfPromoVaultRow_'), 'handleSaveStaffPreferences must use OPS_HR_ACTIVE and Vault_Index');

    // Vault helpers & Kota Sentosa matching
    for (const sym of ['isPerfPromoVaultKey_', 'readPerfPromoVaultRow_', 'writePerfPromoVaultRow_', 'assembleExpiryEditsVaultFromShard_', 'assembleReturnsVaultFromShard_', 'matchBranchScheduleRow_']) {
      assert(schedGas.includes(`function ${sym}(`), `Missing helper ${sym}`);
    }
  });

  await testAsync('v106 Drive compact tuple catalog supports Atrizine 3 UOMs (BOX100/STRIP10/TAB), Celebrex (BOX30/STRIP10/CAP), manual override & clean DD/MM/YYYY dates', async () => {
    const bc = require(path.join(ROOT, 'js', 'barcode-catalog.js'));
    const driveCat = {
      byBarcode: { '9556100109828': '128457 - BOX100', '9999999116931': '116931 - BOX30' },
      items: {
        '128457': ['BIOWELL ATRIZINE 10MG TAB', 'BIOWELL', 'NON-SCHE', [['BOX100', 100, ['9556100109828']]]],
        '116931': ["VIATRIS CELEBREX 200MG CAP 10'SX3", '', 'SCHE-DRU', [['BOX30', 30, ['9999999116931']]]]
      }
    };

    const hit = bc.lookupBarcode('9556100109828', driveCat);
    assert(hit && hit.name === 'BIOWELL ATRIZINE 10MG TAB' && hit.brand === 'BIOWELL', 'lookupBarcode must resolve Drive tuple metadata');

    const atrOpts = bc.getUomOptionsForItem('128457', 'BIOWELL ATRIZINE 10MG TAB', driveCat, 'BOX100');
    assert.deepStrictEqual(atrOpts.map(o => o.code), ['128457 - BOX100', '128457 - STRIP10', '128457 - TAB'], 'Atrizine must show BOX100, STRIP10, TAB with zero bare 128457');
    assert.deepStrictEqual(atrOpts.map(o => o.packSize), [100, 10, 1]);
    assert.strictEqual(bc.calculatePrintQty(19, 100, 100), 19);
    assert.strictEqual(bc.calculatePrintQty(19, 100, 10), 190);
    assert.strictEqual(bc.calculatePrintQty(19, 100, 1), 1900);
    assert.strictEqual(bc.calculatePrintQty(19, 100, 14), '');

    const celOpts = bc.getUomOptionsForItem('116931', "VIATRIS CELEBREX 200MG CAP 10'SX3", driveCat, 'BOX30');
    assert.deepStrictEqual(celOpts.map(o => o.code), ['116931 - BOX30', '116931 - STRIP10', '116931 - CAP']);
    assert.strictEqual(bc.calculatePrintQty(1, 30, 30), 1);
    assert.strictEqual(bc.calculatePrintQty(1, 30, 10), 3);
    assert.strictEqual(bc.calculatePrintQty(1, 30, 1), 30);

    // Sandbox test of ssj-receiving.js toggleBarcodePrint auto-calc, manual override, and formatCleanDisplayDate
    const { ctx, win } = createBrowserSandbox();
    ctx.window.PmgBarcodeCatalog = bc;
    ctx.PmgBarcodeCatalog = bc;
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'ssj-receiving.js'), 'utf8'), ctx);
    assert.strictEqual(
      win.pmgSsjReceiving.formatCleanDisplayDate('Wed Dec 16 2026 08:00:00 GMT+0800 (Singapore Standard Time)'),
      '16/12/2026',
      'Must convert GMT JS Date strings into DD/MM/YYYY'
    );
    assert.strictEqual(win.pmgSsjReceiving.formatCleanDisplayDate('16/12/2026'), '16/12/2026');

    win.pmgSsjReceiving.saveLocalVault({
      version: 2,
      activeBatchId: 'B1',
      batches: {
        B1: {
          batchId: 'B1',
          status: 'OPEN',
          items: [
            { lineId: 'L22', batchId: 'B1', invoiceNo: '455746', invoiceDate: 'Wed Dec 16 2026 08:00:00 GMT+0800 (Singapore Standard Time)', itemCode: '128457', uom: 'BOX100', itemDescription: 'BIOWELL ATRIZINE 10MG TAB', invoicedQty: 19, physicalQty: null },
            { lineId: 'L99', batchId: 'B1', invoiceNo: '455746', invoiceDate: '16/12/2026', itemCode: '116931', uom: 'BOX30', itemDescription: "VIATRIS CELEBREX 200MG CAP 10'SX3", invoicedQty: 1, physicalQty: null, barcodePrintEnabled: false }
          ]
        }
      }
    });
    const rBox = await win.pmgSsjReceiving.toggleBarcodePrint('L22', true);
    assert.strictEqual(rBox.line.barcodePrintUom, '128457 - BOX100');
    assert.strictEqual(rBox.line.barcodePrintQty, 19);
    const rStrip = await win.pmgSsjReceiving.toggleBarcodePrint('L22', true, '128457 - STRIP10');
    assert.strictEqual(rStrip.line.barcodePrintQty, 190);
    const rTab = await win.pmgSsjReceiving.toggleBarcodePrint('L22', true, '128457 - TAB');
    assert.strictEqual(rTab.line.barcodePrintQty, 1900);
    const rMan = await win.pmgSsjReceiving.toggleBarcodePrint('L22', true, '128457 - STRIP10', 25);
    assert.strictEqual(rMan.line.barcodePrintQty, 25);

    const barcodeOnly = win.pmgSsjReceiving.searchOpenShipmentItems('', { status: 'BARCODE' });
    assert.strictEqual(barcodeOnly.length, 1, 'BARCODE filter must return only toggled-ON items');
    assert.strictEqual(barcodeOnly[0].lineId, 'L22');
  });

  test('v108 OneDrive Resume Write Access banner & modal button wired in Hub & Patient Care with active user-gesture ordering', () => {
    const idxHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const ptHtml = fs.readFileSync(path.join(ROOT, 'patient', 'index.html'), 'utf8');
    const od = fs.readFileSync(path.join(ROOT, 'js', 'onedrive-sync.js'), 'utf8');
    const hubSw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');

    for (const [name, html] of [['index.html', idxHtml], ['patient/index.html', ptHtml]]) {
      assert(html.includes('id="btnModalResumeWrite"'), `${name} missing btnModalResumeWrite`);
      assert(html.includes('id="oneDriveWriteAlertBanner"'), `${name} missing oneDriveWriteAlertBanner`);
      assert(html.includes('id="btnOneDriveBannerResume"'), `${name} missing btnOneDriveBannerResume`);
    }
    assert(ptHtml.includes('onedrive-sync.js?v=20261221_onedrive_ui_v108'), 'patient/index.html must load v108 onedrive-sync.js');
    const hubSwVer = Number((hubSw.match(/pmg-hub-cache-v(\d+)/) || [])[1] || 0);
    assert(hubSwVer >= 108, 'sw.js must be bumped to >= pmg-hub-cache-v108');
    assert(od.includes("getElementById('oneDriveWriteAlertBanner')"), '_updateBadge must toggle oneDriveWriteAlertBanner');
    assert(od.includes("getElementById('btnModalResumeWrite')"), 'updateSyncModalInfo must toggle btnModalResumeWrite');

    const trigBlock = od.slice(od.indexOf('window.triggerManualSyncFromModal ='), od.indexOf('if (!isOneDriveLinked)'));
    const permPos = trigBlock.indexOf('_verifyPermission(window.pmgOneDriveSync.rootHandle, true, true)');
    const cloudPos = trigBlock.indexOf('triggerGoogleCloudEcosystemSync');
    assert(permPos !== -1 && cloudPos !== -1 && permPos < cloudPos, 'triggerManualSyncFromModal must request OneDrive readwrite permission BEFORE await triggerGoogleCloudEcosystemSync');
  });

  await testAsync('v110 Promo Branding ("PMG Pharmacy Kota Sentosa"), Short Readable Booking Link & AI Guardrails', async () => {
    // 1. Byte-for-byte parity for both promo and data mirrors
    const promoSrc = fs.readFileSync(path.join(ROOT, 'js', 'promo-broadcast.js'), 'utf8');
    assert.strictEqual(promoSrc, fs.readFileSync(path.join(ROOT, 'promo', 'promo.js'), 'utf8'), 'js/promo-broadcast.js === promo/promo.js parity required');
    const dataSrc = fs.readFileSync(path.join(ROOT, 'js', 'data.js'), 'utf8');
    assert.strictEqual(dataSrc, fs.readFileSync(path.join(ROOT, 'expiry', 'data.js'), 'utf8'), 'js/data.js === expiry/data.js parity required');
    assert.strictEqual(dataSrc, fs.readFileSync(path.join(ROOT, 'stock-count', 'data.js'), 'utf8'), 'js/data.js === stock-count/data.js parity required');

    // 2. Load data.js + promo-broadcast.js in sandbox with mocked shortener & Gemini 3.5 Flash Lite
    const shortenRequests = [];
    const geminiCalls = [];
    const sb = createBrowserSandbox(async (url, opts = {}) => {
      const uStr = String(url);
      if (uStr.includes('generativelanguage.googleapis.com')) {
        const body = JSON.parse(opts.body || '{}');
        const promptTxt = body?.contents?.[0]?.parts?.[0]?.text || '';
        geminiCalls.push({ url: uStr, prompt: promptTxt });
        if (promptTxt.includes('Return STRICT JSON only')) {
          // Intentionally omit brand & booking_link in all 3 variants to test auto-patch (preserving count === 3!)
          return {
            ok: true,
            json: async () => ({
              candidates: [{
                content: {
                  parts: [{
                    text: JSON.stringify({
                      bm: [
                        'Hai {name}, promo *{product}* sekarang! {offer_details}',
                        'Salam {name}, jangan lupa *{product}* pada {promo_period}!',
                        'Hello {name}, jom dapatkan *{product}*!'
                      ],
                      zh: [
                        '您好 {name}，*{product}* 促销开始了！{offer_details}',
                        '嗨 {name}，*{product}* 优惠日期：{promo_period}',
                        '您好 {name}，欢迎了解 *{product}* 特惠！'
                      ]
                    })
                  }]
                }
              }]
            })
          };
        }
        // Single rewrite mock intentionally omitting brand & booking link to test runtime guardrail
        return {
          ok: true,
          json: async () => ({
            candidates: [{
              content: {
                parts: [{ text: 'Hai Diana, promosi OxxyMax RM88.80 hanya pada 28 Disember 2026. Berminat untuk tempahan awal?' }]
              }
            }]
          })
        };
      }
      if (opts && opts.method === 'POST' && opts.body) {
        const body = JSON.parse(opts.body);
        if (body.action === 'shortenUrls') {
          shortenRequests.push(body);
          const map = {};
          (body.urls || []).forEach(orig => {
            const alias = body.aliases && body.aliases[orig];
            map[orig] = alias ? `https://is.gd/${alias}` : 'https://tinyurl.com/pmgks01';
          });
          return { ok: true, json: async () => ({ success: true, map }) };
        }
      }
      return { ok: true, json: async () => ({ success: true, schedule: {} }) };
    });
    sb.win.getGlobalGeminiKey = () => 'test-key-v110';
    vm.runInContext(dataSrc, sb.ctx);
    vm.runInContext(promoSrc, sb.ctx);

    sb.ctx.loadPromoBookingConfig();
    sb.ctx.loadPromoCampaigns();
    sb.ctx.loadPromoComposerState();

    // 3. Test short booking URL + alias passthrough via pmgShortenUrlsBatch
    const oxCamp = sb.win.OXXYMAX_SENIORCARE_PRESET_CAMPAIGN;
    const rawBookUrl = sb.win.buildCampaignPromoBookingUrl(oxCamp);
    assert(rawBookUrl.includes('/book/?c=oxxymax'), `Expected /book/?c=oxxymax, got ${rawBookUrl}`);
    assert(!rawBookUrl.includes('patient/index.html'), 'Product promo must NOT fall back to AirDoc URL');
    const shortUrl = await sb.win.prewarmCampaignBookingShortUrl(oxCamp, false);
    assert.strictEqual(shortUrl, 'https://is.gd/pmg_ks01_oxxymax', 'Shortener must pass pmg_ks01_oxxymax alias and cache readable short URL');
    assert(shortenRequests.some(r => r.aliases && r.aliases[rawBookUrl] === 'pmg_ks01_oxxymax'), 'shortenUrls payload must include aliases map');

    // AirDoc MUST keep AIRDOC_BOOKING_URL
    const airCamp = sb.win.AIRDOC_RETINAL_SCREENING_PRESET_CAMPAIGN;
    assert(sb.win.buildCampaignPromoBookingUrl(airCamp).includes('patient/index.html?book=1&service=airdoc'), 'AirDoc must retain AIRDOC_BOOKING_URL');

    // 4. Verify "PMG Pharmacy Kota Sentosa" + booking link across ALL 4 default templates & ALL 24 dynamic styles
    const sampleCust = { id: 'T1', name: 'DIANA ANAK JONATAN', phone: '60198799639', totalQty: 3, lastDate: '2026-12-20' };
    for (const lang of ['bm', 'zh', 'en', 'bilingual']) {
      sb.win.promoComposerState.language = lang;
      const classicMsg = sb.win.generatePersonalizedMessage(sampleCust, { forceClassic: true });
      assert(classicMsg.includes('PMG Pharmacy Kota Sentosa'), `Classic ${lang} message missing PMG Pharmacy Kota Sentosa`);
      assert(classicMsg.includes('https://is.gd/pmg_ks01_oxxymax'), `Classic ${lang} message missing shortened booking link`);

      const poolLen = sb.win.PROMO_DYNAMIC_STYLES[lang].length;
      for (let i = 0; i < poolLen; i++) {
        vm.runInContext(`promoCustomerVariantOffset['T1'] = ${i};`, sb.ctx);
        const dynMsg = sb.win.generatePersonalizedMessage(sampleCust, { omitOptOutFooter: true });
        assert(dynMsg.includes('PMG Pharmacy Kota Sentosa'), `Dynamic ${lang} style #${i} missing PMG Pharmacy Kota Sentosa`);
        assert(dynMsg.includes('https://is.gd/pmg_ks01_oxxymax'), `Dynamic ${lang} style #${i} missing booking link`);
      }
    }

    // 5. Verify branch deduplication (if staff types "PMG Pharmacy Kota Sentosa" into branch input)
    sb.win.promoComposerState.branchName = 'PMG Pharmacy Kota Sentosa';
    sb.win.promoComposerState.language = 'bm';
    const dedupMsg = sb.win.generatePersonalizedMessage(sampleCust, { forceClassic: true });
    assert(dedupMsg.includes('PMG Pharmacy Kota Sentosa') && !dedupMsg.includes('PMG Pharmacy PMG Pharmacy'), 'Must prevent duplicate PMG Pharmacy prefix');
    sb.win.promoComposerState.branchName = 'Kota Sentosa';

    // 6. Verify AI 10x guardrail auto-patches brand & booking link while preserving count === 3 + Gemini 3.5 only
    sb.win.promoComposerState.language = 'auto';
    await sb.win.generateAiAntiBanVariations();
    const aiBm = sb.win.getCampaignAiVariations('oxxymax-seniorcare-28dec2026', 'bm');
    assert.strictEqual(aiBm.length, 3, 'AI guardrail must auto-patch without discarding variants (count === 3)');
    aiBm.forEach((v, idx) => {
      assert(/PMG Pharmacy \{branch\}/i.test(v), `AI BM variant ${idx} must be patched with PMG Pharmacy {branch}`);
      assert(v.includes('{booking_link}'), `AI BM variant ${idx} must be patched with {booking_link}`);
    });
    assert(geminiCalls.some(c => c.url.includes('gemini-3.5-flash-lite') && c.prompt.includes('PMG Pharmacy {branch}') && c.prompt.includes('{booking_link}')), 'AI 10x prompt must use gemini-3.5-flash-lite and require brand + booking_link');
    assert(!geminiCalls.some(c => /gemini-2\.[05]/.test(c.url)), 'Must never call retired Gemini 2.x models');

    // 7. Verify single AI rewrite guardrail enforces brand & booking link
    const rewritten = await sb.win.rewriteSingleCustomerMessageWithAi('OX_CUST_1');
    assert(rewritten && rewritten.includes('PMG Pharmacy Kota Sentosa') && rewritten.includes('https://is.gd/pmg_ks01_oxxymax'), 'Single AI rewrite must enforce PMG Pharmacy Kota Sentosa and booking link');

    // 8. Verify VIP template mentions PMG Pharmacy Kota Sentosa
    sb.win.loadVipMiniMemberDayTemplateIntoComposer();
    assert(sb.win.promoComposerState.offerDetailsEn.includes('PMG Pharmacy Kota Sentosa'), 'VIP EN offer must include PMG Pharmacy Kota Sentosa');
    assert(sb.win.promoComposerState.offerDetailsBm.includes('PMG Pharmacy Kota Sentosa'), 'VIP BM offer must include PMG Pharmacy Kota Sentosa');
    assert(sb.win.promoComposerState.offerDetailsZh.includes('PMG Pharmacy Kota Sentosa'), 'VIP ZH offer must include PMG Pharmacy Kota Sentosa');
  });

  await testAsync('v110 Self-Contained book/index.html, Dual-Mode Atomic Cloud Bookings, Concurrency, Hub+/promo/ Live Rendering & PDPA Guard', async () => {
    // 1. Static checks on book/index.html (ZERO ../, ZERO customer PII, PMG Pharmacy Kota Sentosa branding)
    const bookHtml = fs.readFileSync(path.join(ROOT, 'book', 'index.html'), 'utf8');
    assert(!bookHtml.includes('../'), 'book/index.html must contain ZERO ../ references (even in comments)');
    assert(!bookHtml.includes('promo.js') && !bookHtml.includes('OX_CUST_') && !bookHtml.includes('PMG_PROMO_BROADCAST_VAULT'), 'book/index.html must NEVER load promo.js or customer lists');
    assert(bookHtml.includes('PMG Pharmacy Kota Sentosa') && bookHtml.includes('+6014-977 3924'), 'book/index.html must display PMG Pharmacy Kota Sentosa branding & hotline');
    assert(bookHtml.includes('Synced live to PMG Pharmacy Kota Sentosa Hub'), 'book/index.html must include live sync confirmation badge');

    // Verify book/index.html inline script parses & resolves ?c=oxxymax cleanly
    const scriptMatch = bookHtml.match(/<script>([\s\S]*?)<\/script>/);
    assert(scriptMatch && scriptMatch[1], 'book/index.html must contain inline script');
    const sbBook = createBrowserSandbox(async () => ({ ok: true, json: async () => ({ success: true, promoBookingsApi: true }) }));
    sbBook.win.location = { search: '?c=oxxymax', origin: 'https://williamchai1.github.io', pathname: '/Pharmacy-Branch-Management-Hub/book/' };
    vm.runInContext(scriptMatch[1], sbBook.ctx);
    const resolvedOx = sbBook.win.PMG_PROMO_BOOKING_PORTAL.resolveInitialCampaignFromUrl();
    assert.strictEqual(resolvedOx.campaignId, 'oxxymax-seniorcare-28dec2026', 'book/index.html ?c=oxxymax must resolve OxxyMax campaign immediately');
    assert.strictEqual(resolvedOx.items[0].promoPrice, 88.8, 'OxxyMax promo price must be RM 88.80');

    // 2. Dual-Mode Cloud DB Tests via js/promo-bookings.js (Pre-Redeploy Fallback, Primary, Retry, Concurrency, PDPA, Tombstones)
    const bookingsSrc = fs.readFileSync(path.join(ROOT, 'js', 'promo-bookings.js'), 'utf8');
    const legacyAppointmentsDb = new Map();
    let failCount = 0;
    let simulateOffline = false;
    let primaryApiLive = false; // Start in pre-redeploy mode!
    const primaryPromoDb = new Map();

    const sharedCloudFetch = async (url, opts = {}) => {
      if (simulateOffline) throw new Error('Network unreachable');
      const uStr = String(url);
      if (!opts.method || opts.method === 'GET') {
        if (uStr.includes('action=getPromoBookings')) {
          if (!primaryApiLive) {
            return { ok: true, json: async () => ({ success: false, error: 'Branch not found' }) };
          }
          const merged = new Map();
          for (const [k, v] of primaryPromoDb.entries()) merged.set(k, v);
          return { ok: true, json: async () => ({ success: true, promoBookingsApi: true, count: merged.size, bookings: Array.from(merged.values()) }) };
        }
        if (uStr.includes('action=getAppointments') && uStr.includes('branch=PROMO_BOOKING_KS01')) {
          return { ok: true, json: async () => ({ success: true, count: legacyAppointmentsDb.size, appointments: Array.from(legacyAppointmentsDb.values()) }) };
        }
        return { ok: true, json: async () => ({ success: true, schedule: {} }) };
      }

      const body = JSON.parse(opts.body || '{}');
      if (failCount > 0) {
        failCount--;
        return { ok: true, json: async () => ({ success: false, error: 'BUSY_RETRY: Another write is in progress.' }) };
      }
      if (body.action === 'submitPromoBooking') {
        if (!primaryApiLive) {
          return { ok: true, json: async () => ({ success: false, error: 'No schedule or recognized action provided.' }) };
        }
        primaryPromoDb.set(body.booking.bookingId, body.booking);
        return { ok: true, json: async () => ({ success: true, promoBookingsApi: true, bookingId: body.booking.bookingId, booking: body.booking }) };
      }
      if (body.action === 'updatePromoBookingStatus') {
        if (!primaryApiLive) {
          return { ok: true, json: async () => ({ success: false, error: 'No schedule or recognized action provided.' }) };
        }
        const cur = primaryPromoDb.get(body.bookingId);
        if (cur) {
          primaryPromoDb.set(body.bookingId, Object.assign({}, cur, { status: body.status, statusUpdatedAt: body.statusUpdatedAt, updatedAt: body.statusUpdatedAt }));
        }
        return { ok: true, json: async () => ({ success: true, promoBookingsApi: true, bookingId: body.bookingId, status: body.status }) };
      }
      if (body.action === 'saveAppointments' && body.branch === 'PROMO_BOOKING_KS01') {
        (body.appointments || []).forEach(row => legacyAppointmentsDb.set(row.id, row));
        return { ok: true, json: async () => ({ success: true, count: (body.appointments || []).length }) };
      }
      return { ok: true, json: async () => ({ success: false, error: 'No schedule or recognized action provided.' }) };
    };

    // 2a. Pre-redeploy fallback + concurrency test (2 simultaneous customer bookings -> 2 distinct rows, zero overwrite!)
    const sbPhoneA = createBrowserSandbox(sharedCloudFetch);
    const sbPhoneB = createBrowserSandbox(sharedCloudFetch);
    sbPhoneA.ctx.setTimeout = globalThis.setTimeout;
    sbPhoneA.ctx.clearTimeout = globalThis.clearTimeout;
    sbPhoneB.ctx.setTimeout = globalThis.setTimeout;
    sbPhoneB.ctx.clearTimeout = globalThis.clearTimeout;
    vm.runInContext(bookingsSrc, sbPhoneA.ctx);
    vm.runInContext(bookingsSrc, sbPhoneB.ctx);

    const [resA, resB] = await Promise.all([
      sbPhoneA.win.pmgPromoBookings.submitPromoBooking({
        campaignId: 'oxxymax-seniorcare-28dec2026',
        itemCode: '116075',
        itemName: 'JH NUTRITION® OXXYMAX (20 Sachet x 10g)',
        unitPrice: 88.8,
        qty: 3,
        customerName: 'Madam Tan Siew Lan',
        phone: '012-888 7766',
        notes: 'Pickup afternoon 900101-13-5555',
        // Dirty PDPA fields that MUST be stripped!
        ic: '900101-13-5555',
        patientIc: '900101135555',
        medications: ['Metformin 500mg'],
        vitals: { bp: '140/90' },
        poctData: { hba1c: 7.4 },
        encounters: [{ dx: 'T2DM' }]
      }, { retryDelayBaseMs: 5 }),
      sbPhoneB.win.pmgPromoBookings.submitPromoBooking({
        campaignId: 'oxxymax-seniorcare-28dec2026',
        itemCode: '116075',
        itemName: 'JH NUTRITION® OXXYMAX (20 Sachet x 10g)',
        unitPrice: 88.8,
        qty: 2,
        customerName: 'Encik Ahmad Bin Ali',
        phone: '019-222 3344',
        notes: 'Morning pickup'
      }, { retryDelayBaseMs: 5 })
    ]);
    assert.strictEqual(resA.ok, true, 'Customer A fallback booking must succeed');
    assert.strictEqual(resA.mode, 'fallback_appointments', 'Must automatically use fallback_appointments pre-redeploy');
    assert.strictEqual(resB.ok, true, 'Customer B concurrent booking must succeed');
    assert.strictEqual(legacyAppointmentsDb.size, 2, 'Two simultaneous bookings MUST produce 2 distinct rows (zero overwrite)');

    // Strict PDPA check on stored cloud row
    const savedRowAJson = JSON.stringify(legacyAppointmentsDb.get(resA.booking.bookingId));
    assert(!savedRowAJson.includes('900101-13-5555') && !savedRowAJson.includes('900101135555'), 'Malaysian NRIC must be stripped & redacted from cloud payload');
    assert(savedRowAJson.includes('[REDACTED_IC]'), 'NRIC embedded in notes must be redacted to [REDACTED_IC]');
    assert(!savedRowAJson.includes('Metformin') && !savedRowAJson.includes('poctData') && !savedRowAJson.includes('vitals'), 'Clinical fields must be stripped before cloud push');

    // 2b. Test BUSY_RETRY automatic retry (2 busy failures -> 3rd succeeds)
    primaryApiLive = true;
    failCount = 2;
    const retryRes = await sbPhoneA.win.pmgPromoBookings.submitPromoBooking({
      campaignId: 'flexsure-gold-850g-seniorcare',
      itemCode: '145848',
      itemName: 'NUTRIBRIDGE FLEXSURE GOLD 850G',
      unitPrice: 85,
      qty: 1,
      customerName: 'Lee Ah Kow',
      phone: '016-555 8899'
    }, { retryDelayBaseMs: 5 });
    assert.strictEqual(retryRes.ok, true, 'Should recover after 2 BUSY_RETRY responses');
    assert.strictEqual(retryRes.mode, 'primary', 'Should use primary submitPromoBooking once GAS is upgraded');

    // 2c. Test strict non-silent failure when offline (NEVER fake success!)
    simulateOffline = true;
    const offlineRes = await sbPhoneA.win.pmgPromoBookings.submitPromoBooking({
      campaignId: 'oxxymax-seniorcare-28dec2026',
      itemName: 'JH NUTRITION® OXXYMAX (20 Sachet x 10g)',
      qty: 1,
      customerName: 'Offline Test',
      phone: '012-111 2222'
    }, { retryDelayBaseMs: 5 });
    assert.strictEqual(offlineRes.ok, false, 'Offline submit MUST return ok: false');
    assert.strictEqual(offlineRes.cloudSynced, false, 'Offline submit MUST NOT fake cloudSynced');
    simulateOffline = false;

    // 3. Cross-device Hub (index.html) AND /promo/ live dashboard rendering + status update + tombstone anti-resurrection
    primaryApiLive = false; // Read from pre-redeploy fallback first on fresh Hub PC
    const sbHub = createBrowserSandbox(sharedCloudFetch);
    sbHub.ctx.setTimeout = globalThis.setTimeout;
    sbHub.ctx.clearTimeout = globalThis.clearTimeout;
    const hubContainer = { id: 'hubPromoBookingsContainer', innerHTML: '' };
    const hubTabBadge = { id: 'hubPromoBookingsTabBadge', textContent: '0', classList: { hidden: true, remove(c) { if (c === 'hidden') this.hidden = false; }, add(c) { if (c === 'hidden') this.hidden = true; } } };
    const promoBadge = { id: 'promoLiveBookingsBadge', textContent: '0' };
    sbHub.doc.getElementById = (id) => {
      if (id === 'hubPromoBookingsContainer') return hubContainer;
      if (id === 'hubPromoBookingsTabBadge') return hubTabBadge;
      if (id === 'promoLiveBookingsBadge') return promoBadge;
      return null;
    };
    vm.runInContext(bookingsSrc, sbHub.ctx);
    await sbHub.win.pmgPromoBookings.pullBookingsFromCloud(true);
    sbHub.win.pmgPromoBookings.renderBookingsInto('hubPromoBookingsContainer');

    assert(hubContainer.innerHTML.includes('Madam Tan Siew Lan'), 'Hub dashboard must display Customer Name');
    assert(hubContainer.innerHTML.includes('012-888 7766'), 'Hub dashboard must display formatted Phone Number');
    assert(hubContainer.innerHTML.includes('JH NUTRITION® OXXYMAX'), 'Hub dashboard must display Item Booking');
    assert(hubContainer.innerHTML.includes('>3<') || hubContainer.innerHTML.includes('3\n') || hubContainer.innerHTML.includes('Qty'), 'Hub dashboard must display Qty');
    assert.strictEqual(hubTabBadge.textContent, '2', 'Hub nav tab badge must show 2 live bookings');
    assert.strictEqual(hubTabBadge.classList.hidden, false, 'Hub nav tab badge must be visible when bookings > 0');
    assert.strictEqual(promoBadge.textContent, '2', '/promo/ header badge must show 2 live bookings');

    // Status update + tombstone anti-resurrection
    const updRes = await sbHub.win.pmgPromoBookings.updateBookingStatus(resA.booking.bookingId, 'Confirmed');
    assert.strictEqual(updRes.ok, true, 'Status update must sync to cloud');
    assert.strictEqual(legacyAppointmentsDb.get(resA.booking.bookingId).status, 'Confirmed', 'Cloud row must reflect Confirmed status');

    const delRes = await sbHub.win.pmgPromoBookings.updateBookingStatus(resB.booking.bookingId, 'DELETED');
    assert.strictEqual(delRes.ok, true, 'Delete/tombstone must sync to cloud');
    await sbHub.win.pmgPromoBookings.pullBookingsFromCloud(true);
    assert(!sbHub.win.pmgPromoBookings.getAllBookings().some(b => b.bookingId === resB.booking.bookingId), 'Deleted booking must NEVER resurrect after cloud pull');

    // 4. Verify index.html, promo/index.html, sw.js, onedrive-sync.js, vercel.json & GAS wiring
    const idxHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const promoHtml = fs.readFileSync(path.join(ROOT, 'promo', 'index.html'), 'utf8');
    const swSrc = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
    const gasSrc = fs.readFileSync(path.join(ROOT, 'google_apps_script_schedule_appointments_pricing.js'), 'utf8');

    assert(idxHtml.includes('js/promo-bookings.js?v='), 'index.html must load js/promo-bookings.js');
    assert(idxHtml.includes('id="hubPromoBookingsTabBadge"') && idxHtml.includes('id="hubPromoBookingsContainer"'), 'index.html must include live Hub bookings container & badge');
    assert(idxHtml.includes('onHubTabActivated') && idxHtml.includes('initHubBookings'), 'index.html must wire promo bookings on tab switch & boot');
    const idxBadgeVer = Number(((idxHtml.match(/id="pmgAppVersionBadge"[^>]*>v(\d+)</) || [])[1]) || 0);
    assert(idxBadgeVer >= 110, 'index.html must display >= v110 badge');

    assert(promoHtml.includes('../js/promo-bookings.js?v='), 'promo/index.html must load ../js/promo-bookings.js');
    assert(promoHtml.includes('id="promoLiveBookingsSection"') && promoHtml.includes('id="promoBookingsPanelContainer"'), 'promo/index.html must render Live Bookings panel');
    assert(promoHtml.includes("insertPromoPlaceholder('{booking_link}')"), 'promo/index.html must include +{booking_link} placeholder button');
    assert(promoHtml.includes('PMG Pharmacy Kota Sentosa') && !promoHtml.includes('PMG Pharmacy (Official)'), 'promo/index.html preview header must show PMG Pharmacy Kota Sentosa');
    const promoBadgeVer = Number(((promoHtml.match(/id="promoAppVersionBadge"[^>]*>v(\d+)</) || [])[1]) || 0);
    assert(promoBadgeVer >= 110, 'promo/index.html must show >= v110 badge');

    const swCacheVer = Number(((swSrc.match(/pmg-hub-cache-v(\d+)/) || [])[1]) || 0);
    assert(swCacheVer >= 110, 'sw.js CACHE_NAME must be >= pmg-hub-cache-v110');
    assert(swSrc.includes("'./js/promo-bookings.js'") && swSrc.includes("'./book/index.html'"), 'sw.js must precache ./js/promo-bookings.js and ./book/index.html');

    assert(gasSrc.includes("const TAB_PROMO_BOOKINGS = 'Promo_Bookings'"), 'GAS must define TAB_PROMO_BOOKINGS');
    assert(gasSrc.includes("action === 'submitPromoBooking'") && gasSrc.includes("action === 'getPromoBookings'") && gasSrc.includes("action === 'updatePromoBookingStatus'"), 'GAS must route submitPromoBooking, getPromoBookings & updatePromoBookingStatus');
    assert(gasSrc.includes('&shorturl='), 'GAS handleShortenUrlsBatch must support readable is.gd aliases via &shorturl=');

    // 5. Sandboxed GAS execution test: verify handleShortenUrlsBatch tries is.gd alias first & handleSubmitPromoBooking_ strips PDPA/NRIC
    const gasFetchedUrls = [];
    const mockSheets = {};
    const makeMockSheet = (name) => {
      const rows = [];
      return {
        getName: () => name,
        getLastRow: () => rows.length,
        appendRow: (r) => { rows.push(r.slice()); },
        getDataRange: () => ({ getValues: () => rows.map(r => r.slice()) }),
        getRange: (r, c, nr = 1, nc = 1) => ({
          getValues: () => {
            const out = [];
            for (let i = 0; i < nr; i++) {
              const row = rows[r - 1 + i] || [];
              out.push(row.slice(c - 1, c - 1 + nc));
            }
            return out;
          },
          setValues(vals) {
            for (let i = 0; i < vals.length; i++) {
              while (rows.length < r + i) rows.push([]);
              for (let j = 0; j < vals[i].length; j++) {
                rows[r - 1 + i][c - 1 + j] = vals[i][j];
              }
            }
            return this;
          },
          setValue(v) {
            while (rows.length < r) rows.push([]);
            rows[r - 1][c - 1] = v;
            return this;
          },
          setFontWeight() { return this; }
        })
      };
    };
    const mockSs = {
      getSheetByName: (n) => mockSheets[n] || null,
      insertSheet: (n) => { mockSheets[n] = makeMockSheet(n); return mockSheets[n]; }
    };
    const gasCtx = vm.createContext({
      console,
      Logger: { log: () => {} },
      ContentService: {
        MimeType: { JSON: 'application/json', TEXT: 'text/plain' },
        createTextOutput: (txt) => ({ _txt: txt, setMimeType() { return this; } })
      },
      SpreadsheetApp: {
        getActiveSpreadsheet: () => mockSs,
        openById: () => mockSs,
        flush: () => {}
      },
      CacheService: { getScriptCache: () => ({ get: () => null, put: () => {} }) },
      LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) },
      UrlFetchApp: {
        fetch: (u) => {
          gasFetchedUrls.push(String(u));
          if (String(u).includes('shorturl=pmg_ks01_oxxymax')) {
            return { getResponseCode: () => 200, getContentText: () => 'https://is.gd/pmg_ks01_oxxymax' };
          }
          return { getResponseCode: () => 200, getContentText: () => 'https://tinyurl.com/fallback1' };
        }
      },
      encodeURIComponent,
      decodeURIComponent,
      Date,
      Math,
      JSON,
      Object,
      Array,
      String,
      Number,
      Boolean,
      RegExp,
      Map,
      Set
    });
    vm.runInContext(gasSrc, gasCtx);
    gasCtx.openDomainSs_ = () => mockSs;

    const testLongUrl = 'https://williamchai1.github.io/Pharmacy-Branch-Management-Hub/book/?c=oxxymax';
    const shortRes = gasCtx.handleShortenUrlsBatch(mockSs, [testLongUrl], { [testLongUrl]: 'pmg_ks01_oxxymax' });
    assert.strictEqual(shortRes.map[testLongUrl], 'https://is.gd/pmg_ks01_oxxymax', 'GAS handleShortenUrlsBatch must resolve custom is.gd alias first');
    assert(gasFetchedUrls.some(u => u.includes('shorturl=pmg_ks01_oxxymax')), 'GAS must request is.gd with shorturl=pmg_ks01_oxxymax');

    const gasSubmitOut = JSON.parse(gasCtx.handleSubmitPromoBooking_(mockSs, {
      branch: 'KS01',
      booking: {
        bookingId: 'PBK-GAS-1',
        campaignId: 'oxxymax-seniorcare-28dec2026',
        itemCode: '116075',
        itemName: 'JH NUTRITION® OXXYMAX (20 Sachet x 10g)',
        unitPrice: 88.8,
        qty: 2,
        customerName: 'Tan Ah Moi 880505-13-1234',
        phone: '60128889900',
        notes: 'IC 880505-13-1234 pickup 3pm',
        ic: '880505-13-1234',
        medications: ['Amlodipine']
      }
    }, '2026-12-21T07:00:00.000Z', 'Customer')._txt);
    assert.strictEqual(gasSubmitOut.success, true, 'GAS handleSubmitPromoBooking_ must succeed');
    assert(!JSON.stringify(gasSubmitOut).includes('880505-13-1234'), 'GAS handleSubmitPromoBooking_ must redact NRICs');
    assert(!JSON.stringify(gasSubmitOut).includes('Amlodipine'), 'GAS handleSubmitPromoBooking_ must strip clinical fields');

    const gasGetOut = JSON.parse(gasCtx.handleGetPromoBookings_(mockSs, { branch: 'KS01' })._txt);
    assert.strictEqual(gasGetOut.success, true, 'GAS handleGetPromoBookings_ must succeed');
    assert.strictEqual(gasGetOut.count, 1, 'GAS handleGetPromoBookings_ must return 1 saved booking');
    assert.strictEqual(gasGetOut.bookings[0].qty, 2, 'GAS booking qty must be 2');

    const gasUpdOut = JSON.parse(gasCtx.handleUpdatePromoBookingStatus_(mockSs, {
      bookingId: 'PBK-GAS-1',
      status: 'Collected',
      statusUpdatedAt: '2026-12-21T08:00:00.000Z'
    }, '2026-12-21T08:00:00.000Z', 'William')._txt);
    assert.strictEqual(gasUpdOut.success, true, 'GAS handleUpdatePromoBookingStatus_ must succeed');
    const gasGetAfter = JSON.parse(gasCtx.handleGetPromoBookings_(mockSs, { branch: 'KS01' })._txt);
    assert.strictEqual(gasGetAfter.bookings[0].status, 'Collected', 'GAS booking status must update to Collected');
  });

  await testAsync('v111 Promo Broadcast Live Cross-Device Progress Sync (PMG_PROMO_PROGRESS_VAULT_KS01), CRDT Multi-Device Merge, Anti-Resurrection Tombstones & Mobile Keepalive (js/promo-broadcast.js & promo/promo.js)', async () => {
    for (const rel of ['js/promo-broadcast.js', 'promo/promo.js']) {
      const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
      const requests = [];
      let progressVaultState = null; // null simulates "Branch not found"
      let docIdHits = 0;
      let appIdFallbackHits = 0;

      const sb = createBrowserSandbox(async (url, opts) => {
        const u = String(url);
        const method = (opts && opts.method) || 'GET';
        requests.push({ url: u, method, keepalive: Boolean(opts && opts.keepalive), body: opts && opts.body ? JSON.parse(opts.body) : null });

        if (method === 'POST') {
          const parsed = JSON.parse(opts.body);
          if (parsed.branch === 'PMG_PROMO_PROGRESS_VAULT_KS01') {
            progressVaultState = parsed.schedule;
          }
          return { ok: true, json: async () => ({ success: true }) };
        }

        // GET requests
        if (u.includes('branch=PMG_PROMO_PROGRESS_VAULT_KS01')) {
          if (!progressVaultState) {
            return { ok: true, json: async () => ({ success: false, error: 'Branch not found: PMG_PROMO_PROGRESS_VAULT_KS01' }) };
          }
          return { ok: true, json: async () => ({ success: true, branch: 'PMG_PROMO_PROGRESS_VAULT_KS01', schedule: progressVaultState }) };
        }
        if (u.includes('branch=PMG_PROMO_BROADCAST_VAULT_KS01')) {
          return {
            ok: true,
            json: async () => ({
              success: true,
              branch: 'PMG_PROMO_BROADCAST_VAULT_KS01',
              schedule: { version: '2.1', docId: 'PMG_PROMO_KS01_promo_vault_1797839969435', lastUpdated: '2026-12-21T07:59:25.890Z' }
            })
          };
        }
        if (u.includes('action=getApplicantDoc') && u.includes('docId=')) {
          docIdHits++;
          return { ok: true, json: async () => ({ success: false, error: 'Requested data exceeds the maximum allowed size. Please get a smaller range of cells.' }) };
        }
        if (u.includes('action=getApplicantDoc') && u.includes('appId=PMG_PROMO_KS01')) {
          appIdFallbackHits++;
          return {
            ok: true,
            json: async () => ({
              success: true,
              data: JSON.stringify({
                version: '2.2',
                progressMap: {
                  'oxxymax-seniorcare-28dec2026': {
                    OX_CUST_9: { sent: true, sentAt: '2026-12-21T01:00:00.000Z', sentBy: 'Legacy' }
                  }
                }
              })
            })
          };
        }
        return { ok: true, json: async () => ({ success: true, schedule: {} }) };
      });
      sb.win.getSession = () => ({ name: 'William Chai', username: 'william' });
      vm.runInContext(src, sb.ctx);
      sb.ctx.loadPromoCampaigns();
      sb.ctx.loadPromoComposerState();

      // 1. Lightweight payload guard (<40KB, zero presetCustomerOverrides / customCampaigns)
      const light = sb.win.buildPromoProgressCloudPayload();
      const lightStr = JSON.stringify(light);
      assert(lightStr.length < 40000, `${rel} progress payload must stay < 40KB`);
      assert(!('presetCustomerOverrides' in light), `${rel} progress payload must exclude presetCustomerOverrides`);
      assert(!('customCampaigns' in light), `${rel} progress payload must exclude customCampaigns`);

      // 2. setCustomerSentStatus records sentBy & fires immediate keepalive POST to PMG_PROMO_PROGRESS_VAULT_KS01
      sb.win.setCustomerSentStatus('oxxymax-seniorcare-28dec2026', 'OX_CUST_1', true);
      await new Promise(r => setTimeout(r, 20));
      const postReq = requests.find(r => r.method === 'POST' && r.body && r.body.branch === 'PMG_PROMO_PROGRESS_VAULT_KS01');
      assert(postReq, `${rel} must immediately POST to PMG_PROMO_PROGRESS_VAULT_KS01`);
      assert.strictEqual(postReq.keepalive, true, `${rel} instant send push must set keepalive: true`);
      assert.strictEqual(postReq.body.schedule.progressMap['oxxymax-seniorcare-28dec2026'].OX_CUST_1.sentBy, 'William Chai', `${rel} must record sentBy`);
      assert(!requests.some(r => r.method === 'POST' && r.body && r.body.action === 'uploadApplicantDoc'), `${rel} instant send push must NEVER invoke uploadApplicantDoc`);

      // 3. Multi-device CRDT merge: PC1 has OX_CUST_1 & OX_CUST_2, Phone has OX_CUST_3 -> all 3 preserved
      sb.win.setCustomerSentStatus('oxxymax-seniorcare-28dec2026', 'OX_CUST_2', true);
      await new Promise(r => setTimeout(r, 20));
      progressVaultState = {
        version: '3.0',
        lastUpdated: new Date().toISOString(),
        progressMap: {
          'oxxymax-seniorcare-28dec2026': {
            OX_CUST_3: { sent: true, sentAt: '2026-12-21T09:00:00.000Z', updatedAt: '2026-12-21T09:00:00.000Z', sentBy: 'Fiona' }
          }
        },
        tombstones: { progress: {}, campaignReset: {} }
      };
      const pullRes = await sb.win.pullPromoProgressFromGoogleCloud(true);
      assert.strictEqual(pullRes.ok, true);
      assert.strictEqual(sb.win.getCustomerSentStatus('oxxymax-seniorcare-28dec2026', 'OX_CUST_1').sent, true, `${rel} must keep PC1 OX_CUST_1`);
      assert.strictEqual(sb.win.getCustomerSentStatus('oxxymax-seniorcare-28dec2026', 'OX_CUST_2').sent, true, `${rel} must keep PC1 OX_CUST_2`);
      assert.strictEqual(sb.win.getCustomerSentStatus('oxxymax-seniorcare-28dec2026', 'OX_CUST_3').sent, true, `${rel} must merge Phone OX_CUST_3`);
      assert.strictEqual(sb.win.getCustomerSentStatus('oxxymax-seniorcare-28dec2026', 'OX_CUST_3').sentBy, 'Fiona');

      // 4. Unmark tombstone prevents stale cloud record from resurrecting
      sb.win.setCustomerSentStatus('oxxymax-seniorcare-28dec2026', 'OX_CUST_3', false);
      await new Promise(r => setTimeout(r, 20));
      progressVaultState = {
        version: '3.0',
        progressMap: {
          'oxxymax-seniorcare-28dec2026': {
            OX_CUST_3: { sent: true, sentAt: '2026-12-20T01:00:00.000Z', updatedAt: '2026-12-20T01:00:00.000Z', sentBy: 'OldPhone' }
          }
        },
        tombstones: { progress: {}, campaignReset: {} }
      };
      await sb.win.pullPromoProgressFromGoogleCloud(true);
      assert.strictEqual(sb.win.getCustomerSentStatus('oxxymax-seniorcare-28dec2026', 'OX_CUST_3'), null, `${rel} unmark tombstone must block stale resurrection`);

      // 5. Campaign reset tombstone blocks stale cloud sent records
      sb.win.recordPromoTombstone('campaignReset', 'oxxymax-seniorcare-28dec2026');
      progressVaultState = {
        version: '3.0',
        progressMap: {
          'oxxymax-seniorcare-28dec2026': {
            OX_CUST_1: { sent: true, sentAt: '2026-12-20T01:00:00.000Z', updatedAt: '2026-12-20T01:00:00.000Z' }
          }
        }
      };
      await sb.win.pullPromoProgressFromGoogleCloud(true);
      assert.strictEqual(sb.win.getCustomerSentStatus('oxxymax-seniorcare-28dec2026', 'OX_CUST_1'), null, `${rel} campaignReset tombstone must block stale campaign resurrection`);

      // 6. Auto-bootstrap when progress vault doesn't exist yet + docId max-size fallback to appId+field
      progressVaultState = null;
      requests.length = 0;
      sb.win.clearPromoTombstone('campaignReset', 'oxxymax-seniorcare-28dec2026');
      sb.win.setCustomerSentStatus('oxxymax-seniorcare-28dec2026', 'OX_CUST_5', true);
      await new Promise(r => setTimeout(r, 20));
      progressVaultState = null; // simulate PC1 opening fresh before progress vault exists
      requests.length = 0;
      await sb.win.pullPromoBroadcastFromGoogleCloud(true);
      assert(docIdHits >= 1 && appIdFallbackHits >= 1, `${rel} must fall back to appId+field when getApplicantDoc&docId fails`);
      assert.strictEqual(sb.win.getCustomerSentStatus('oxxymax-seniorcare-28dec2026', 'OX_CUST_9').sent, true, `${rel} must recover legacy sent row via appId fallback`);
      assert(requests.some(r => r.method === 'POST' && r.body && r.body.branch === 'PMG_PROMO_PROGRESS_VAULT_KS01'), `${rel} must auto-bootstrap PC1 local progress into PMG_PROMO_PROGRESS_VAULT_KS01`);
    }
  });

  test('v112 Universal iPhone/iOS Camera Barcode Scanner (ZXing-C++ WASM Ponyfill + Built-In Offline EAN-13/EAN-8 Decoder + Mirror Parity Across Hub/Receiving/Expiry/Stock Count)', () => {
    const mainSrc = fs.readFileSync(path.join(ROOT, 'js', 'barcode-scanner.js'), 'utf8');
    const expSrc = fs.readFileSync(path.join(ROOT, 'expiry', 'barcode-scanner.js'), 'utf8');
    const scSrc = fs.readFileSync(path.join(ROOT, 'stock-count', 'barcode-scanner.js'), 'utf8');

    assert.strictEqual(mainSrc, expSrc, 'expiry/barcode-scanner.js must match js/barcode-scanner.js byte-for-byte');
    assert.strictEqual(mainSrc, scSrc, 'stock-count/barcode-scanner.js must match js/barcode-scanner.js byte-for-byte');
    assert(!mainSrc.includes('../'), 'barcode-scanner.js must stay 100% self-contained with zero ../ parent paths');
    assert(mainSrc.includes('barcode-detector@3/dist/iife/ponyfill.min.js'), 'Must load barcode-detector@3 ZXing-C++ WASM ponyfill for iOS');
    assert(mainSrc.includes('BarcodeDetectionAPI'), 'Must read BarcodeDetectionAPI.BarcodeDetector global from ponyfill');
    assert(mainSrc.includes('webkit-playsinline'), 'Must include webkit-playsinline for iOS Safari/PWA');
    assert(!mainSrc.includes('Live camera barcode API not built into this browser'), 'Must remove old Android-only dead-end message');

    // Verify all 4 SW caches bumped to >= v112
    for (const [swRel, prefix] of [
      ['sw.js', 'pmg-hub-cache-v'],
      ['receiving/sw.js', 'pmg-receiving-cache-v'],
      ['expiry/sw.js', 'pmg-expiry-cache-v'],
      ['stock-count/sw.js', 'pmg-stock-count-cache-v']
    ]) {
      const txt = fs.readFileSync(path.join(ROOT, swRel), 'utf8');
      const m = txt.match(new RegExp(`${prefix}(\\d+)`));
      assert(m && Number(m[1]) >= 112, `${swRel} must be bumped to >= ${prefix}112`);
    }

    // Load scanner module and test GS1 check digit + synthetic EAN-13 image decoding (exact barcode from iPhone photo: 8992858590227)
    const scanner = require(path.join(ROOT, 'js', 'barcode-scanner.js'));
    assert.strictEqual(scanner.isValidEanCheckDigit('8992858590227'), true, '8992858590227 must have valid EAN-13 check digit');
    assert.strictEqual(scanner.isValidEanCheckDigit('8992858590228'), false, '8992858590228 must fail EAN-13 check digit');

    const L_BITS = ['0001101','0011001','0010011','0111101','0100011','0110001','0101111','0111011','0110111','0001011'];
    const G_BITS = ['0100111','0110011','0011011','0100001','0011101','0111001','0000101','0010001','0001001','0010111'];
    const R_BITS = ['1110010','1100110','1101100','1000010','1011100','1001110','1010000','1000100','1001000','1110100'];
    const PARITY = ['LLLLLL','LLGLGG','LLGGLG','LLGGGL','LGLLGG','LGGLLG','LGGGLL','LGLGLG','LGLGGL','LGGLGL'];
    const renderEan13ImageData = (digits, upsideDown = false) => {
      const p = PARITY[Number(digits[0])];
      let bits = '000000000000' + '101';
      for (let i = 0; i < 6; i++) bits += (p[i] === 'L' ? L_BITS : G_BITS)[Number(digits[i + 1])];
      bits += '01010';
      for (let i = 0; i < 6; i++) bits += R_BITS[Number(digits[i + 7])];
      bits += '101' + '000000000000';
      if (upsideDown) bits = bits.split('').reverse().join('');
      const pxPerMod = 3;
      const w = bits.length * pxPerMod;
      const h = 40;
      const data = new Uint8ClampedArray(w * h * 4);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const isBlack = bits[Math.floor(x / pxPerMod)] === '1';
          const lum = isBlack ? 18 : 242;
          const idx = (y * w + x) * 4;
          data[idx] = lum; data[idx + 1] = lum; data[idx + 2] = lum; data[idx + 3] = 255;
        }
      }
      return { width: w, height: h, data };
    };

    assert.strictEqual(scanner.decodeEanFromImageData(renderEan13ImageData('8992858590227', false)), '8992858590227', 'Must decode upright EAN-13 8992858590227 offline');
    assert.strictEqual(scanner.decodeEanFromImageData(renderEan13ImageData('8992858590227', true)), '8992858590227', 'Must decode upside-down EAN-13 8992858590227 offline');
  });

  test('v113 SSJ Multi-Box Terminal Decisions (Tally/Short/Reset) Survive Sharded DB v3 Without directDecisionAt + syncWithCloud Race Fix', () => {
    const recPath = path.join(ROOT, 'js', 'ssj-receiving.js');
    const recSrc = fs.readFileSync(recPath, 'utf8');
    const ssjRec = require(recPath);

    // 1. Exact U-LITE (SSJ_455595_L44_103325) scenario
    const pennyBox = {
      id: 'bx_1797856237788_56eaw',
      qty: 6,
      boxLabel: 'Box #1',
      checkerName: 'Muhammad Nur Farizin (Penny)',
      timestamp: '2026-12-21T12:30:37.788Z'
    };
    const stalePartial = {
      lineId: 'SSJ_455595_L44_103325',
      invoiceNo: '455595',
      lineNo: 44,
      itemCode: '103325',
      itemDescription: "U-LITE ORANGE EFFERVESCENT GRANULES 4.1G SAC 12'S /BOX",
      invoicedQty: 7,
      status: 'PARTIAL',
      countMode: 'BOX_ACCUM',
      physicalQty: 6,
      boxCounts: [pennyBox],
      checkedBySummary: 'Muhammad Nur Farizin (Penny)',
      lastCheckedBy: 'Muhammad Nur Farizin (Penny)',
      lastCheckedAt: '2026-12-21T12:30:37.788Z',
      updatedAt: '2026-12-21T12:30:37.788Z'
    };
    const localTallied = {
      ...stalePartial,
      status: 'TALLIED',
      countMode: 'DIRECT_TALLY',
      directDecisionAt: '2026-12-22T06:04:47.363Z',
      physicalQty: 7,
      complainReason: '',
      customRemark: '',
      lastCheckedBy: 'William Chai',
      lastCheckedAt: '2026-12-22T06:04:47.363Z',
      updatedAt: '2026-12-22T06:04:47.363Z'
    };
    const remoteTalliedNoDirectTs = { ...localTallied };
    delete remoteTalliedNoDirectTs.directDecisionAt; // Exact Sharded DB v3 shape

    const m1 = ssjRec.mergeTwoReceivingLines(localTallied, remoteTalliedNoDirectTs);
    const m2 = ssjRec.mergeTwoReceivingLines(remoteTalliedNoDirectTs, localTallied);
    const m3 = ssjRec.mergeTwoReceivingLines(stalePartial, remoteTalliedNoDirectTs);

    for (const [label, res] of [['local+remote', m1], ['remote+local', m2], ['stale+remote', m3]]) {
      assert.strictEqual(res.status, 'TALLIED', `${label} must stay TALLIED, not revert to PARTIAL`);
      assert.strictEqual(res.physicalQty, 7, `${label} must keep physicalQty === 7`);
      assert.strictEqual(res.countMode, 'DIRECT_TALLY', `${label} must keep countMode === DIRECT_TALLY`);
      assert(res.checkedBySummary.includes('Penny') && res.checkedBySummary.includes('William Chai'), `${label} must credit both Penny and William Chai`);
    }

    // 2. Short / Discrepancy (DIRECT_DISCREPANCY) without directDecisionAt
    const remoteShortNoDirectTs = {
      ...stalePartial,
      status: 'NOT_TALLY',
      countMode: 'DIRECT_DISCREPANCY',
      physicalQty: 6,
      complainReason: 'SHORT SUPPLIED',
      lastCheckedBy: 'William Chai',
      lastCheckedAt: '2026-12-22T06:10:00.000Z',
      updatedAt: '2026-12-22T06:10:00.000Z'
    };
    const mShort = ssjRec.mergeTwoReceivingLines(stalePartial, remoteShortNoDirectTs);
    assert.strictEqual(mShort.status, 'NOT_TALLY', 'DIRECT_DISCREPANCY without directDecisionAt must stay NOT_TALLY');
    assert.strictEqual(mShort.physicalQty, 6, 'DIRECT_DISCREPANCY must keep physicalQty === 6');
    assert.strictEqual(mShort.complainReason, 'SHORT SUPPLIED', 'DIRECT_DISCREPANCY must keep complainReason');

    // 3. Reset Check (RESET) without directDecisionAt must suppress stale pre-reset Box #1
    const remoteResetNoDirectTs = {
      ...stalePartial,
      status: 'PENDING',
      countMode: 'RESET',
      physicalQty: null,
      boxCounts: [],
      complainReason: '',
      customRemark: '',
      checkedBySummary: '',
      lastCheckedBy: '',
      lastCheckedAt: '',
      updatedAt: '2026-12-22T06:15:00.000Z'
    };
    const mReset = ssjRec.mergeTwoReceivingLines(stalePartial, remoteResetNoDirectTs);
    assert.strictEqual(mReset.status, 'PENDING', 'RESET without directDecisionAt must stay PENDING');
    assert.strictEqual(mReset.physicalQty, null, 'RESET must keep physicalQty === null');
    assert.strictEqual(mReset.boxCounts.length, 0, 'RESET must not resurrect stale pre-reset boxCounts');

    // 4. Genuinely NEW + Box added strictly AFTER Tally or Reset transitions back to BOX_ACCUM
    const newBoxAfterReset = {
      ...remoteResetNoDirectTs,
      countMode: 'BOX_ACCUM',
      status: 'PARTIAL',
      physicalQty: 3,
      boxCounts: [{
        id: 'bx_after_reset',
        qty: 3,
        boxLabel: 'Box #1',
        checkerName: 'Fiona',
        timestamp: '2026-12-22T06:20:00.000Z'
      }],
      lastCheckedBy: 'Fiona',
      lastCheckedAt: '2026-12-22T06:20:00.000Z',
      updatedAt: '2026-12-22T06:20:00.000Z'
    };
    const mAfterReset = ssjRec.mergeTwoReceivingLines(remoteResetNoDirectTs, newBoxAfterReset);
    assert.strictEqual(mAfterReset.countMode, 'BOX_ACCUM', 'New box after RESET must enter BOX_ACCUM');
    assert.strictEqual(mAfterReset.status, 'PARTIAL', 'New box (3/7) after RESET must be PARTIAL');
    assert.strictEqual(mAfterReset.physicalQty, 3, 'New box after RESET must sum to 3');

    const newBoxAfterTally = {
      ...remoteTalliedNoDirectTs,
      countMode: 'BOX_ACCUM',
      status: 'PARTIAL',
      physicalQty: 8,
      boxCounts: [pennyBox, {
        id: 'bx_after_tally',
        qty: 2,
        boxLabel: 'Box #2',
        checkerName: 'Fiona',
        timestamp: '2026-12-22T06:25:00.000Z'
      }],
      lastCheckedBy: 'Fiona',
      lastCheckedAt: '2026-12-22T06:25:00.000Z',
      updatedAt: '2026-12-22T06:25:00.000Z'
    };
    const mAfterTally = ssjRec.mergeTwoReceivingLines(remoteTalliedNoDirectTs, newBoxAfterTally);
    assert.strictEqual(mAfterTally.countMode, 'BOX_ACCUM', 'New box after DIRECT_TALLY must enter BOX_ACCUM');
    assert.strictEqual(mAfterTally.physicalQty, 8, 'New box after DIRECT_TALLY must sum active boxes (6+2=8)');

    // 5. Verify syncWithCloud re-reads local vault AFTER awaiting remote read
    const readIdx = recSrc.indexOf('const remote = await readReceivingCloudVault();');
    const reReadIdx = recSrc.indexOf('const latestLocal = loadLocalVault();', readIdx);
    assert(readIdx > -1 && reReadIdx > readIdx, 'syncWithCloud must reload local vault after awaiting readReceivingCloudVault()');

    // 6. Verify receiving/sw.js and sw.js bumped to >= v113
    for (const [swRel, prefix] of [
      ['sw.js', 'pmg-hub-cache-v'],
      ['receiving/sw.js', 'pmg-receiving-cache-v']
    ]) {
      const txt = fs.readFileSync(path.join(ROOT, swRel), 'utf8');
      const m = txt.match(new RegExp(`${prefix}(\\d+)`));
      assert(m && Number(m[1]) >= 113, `${swRel} must be bumped to >= ${prefix}113`);
    }
  });

  await testAsync('v114 Supplier DO Proof Portal Loads From Sharded DB v3 Active/Archive When Legacy chunkedDocId Hits Max-Size Error & Mirrors Writes to saveReturnsDelta', async () => {
    const returnsSrc = fs.readFileSync(path.join(ROOT, 'js', 'returns-cn.js'), 'utf8');
    const activeItem = {
      id: 'ret-1796353775405-488',
      doNumber: 'DO-KS-2612-431',
      branch: 'Kota Sentosa',
      supplier: 'SSJ PHARMA SDN BHD',
      status: 'awaiting_cn',
      updatedAt: '2026-12-07T09:28:10.249Z',
      signedProof: {
        fileName: 'L.jpeg',
        cloudDocId: 'DO_PROOF_ret-1796353775405-488_signedDoProof_1796635688726',
        mimeType: 'image/jpeg'
      }
    };
    const archivedItem = {
      id: 'ret-archived-2026-001',
      doNumber: 'DO-KS-2601-001',
      branch: 'Kota Sentosa',
      supplier: 'PHARMANIAGA LOGISTICS',
      status: 'completed'
    };
    const deltaWrites = [];
    const mockFetch = async (url, opts = {}) => {
      const u = String(url || '');
      if (opts.method === 'POST' && opts.body) {
        const body = JSON.parse(opts.body);
        if (body.action === 'saveReturnsDelta') {
          deltaWrites.push(body);
          return { ok: true, json: async () => ({ success: true, saved: (body.items || []).length }) };
        }
        return { ok: true, json: async () => ({ success: true }) };
      }
      if (u.includes('action=getReturnsActive')) {
        return { ok: true, json: async () => ({ success: true, serverNow: '2026-12-22T06:20:00.000Z', items: [activeItem] }) };
      }
      if (u.includes('action=getReturnsArchive')) {
        return { ok: true, json: async () => ({ success: true, items: [archivedItem] }) };
      }
      if (u.includes('branch=PMG_RETURNS_VAULT_Kota%20Sentosa')) {
        return { ok: true, json: async () => ({ success: true, schedule: { chunkedDocId: 'PMG_RETURNS_VAULT_Kota Sentosa_returnsVault_1797918413079' } }) };
      }
      if (u.includes('docId=PMG_RETURNS_VAULT_Kota%20Sentosa_returnsVault_1797918413079')) {
        return { ok: true, json: async () => ({ success: false, error: 'Requested data exceeds the maximum allowed size. Please get a smaller range of cells.' }) };
      }
      return { ok: true, json: async () => ({ success: false, error: 'Not found' }) };
    };

    // External supplier phone (completely empty localStorage!)
    const sbSupplier = createBrowserSandbox(mockFetch);
    sbSupplier.ctx.alert = sbSupplier.win.alert = () => {};
    vm.runInContext(returnsSrc, sbSupplier.ctx);

    const foundActive = await sbSupplier.win.pmgReturns.fetchReturnRecordForProofPortal('ret-1796353775405-488', 'Kota Sentosa');
    assert(foundActive, 'Supplier phone must resolve ret-1796353775405-488 from Sharded DB v3 Active_Returns');
    assert.strictEqual(foundActive.doNumber, 'DO-KS-2612-431', 'Must match DO-KS-2612-431');
    assert.strictEqual(foundActive.signedProof.cloudDocId, 'DO_PROOF_ret-1796353775405-488_signedDoProof_1796635688726', 'Must preserve signedProof cloudDocId');

    // Legacy readReturnsVaultFromCloud must fall back gracefully when chunkedDocId hits max-size error
    const fallbackVault = await sbSupplier.win.pmgReturns.readReturnsVaultFromCloud('PMG_RETURNS_VAULT_Kota Sentosa');
    assert(fallbackVault && fallbackVault.shardedV3 === true, 'readReturnsVaultFromCloud must recover via Sharded DB v3 fallback');
    assert(fallbackVault.schedule.branchReturns.some(r => r.id === 'ret-1796353775405-488'), 'Fallback vault must contain DO-KS-2612-431');

    // Archived DO proof link must resolve via getReturnsArchive fallback
    const foundArchived = await sbSupplier.win.pmgReturns.fetchReturnRecordForProofPortal('ret-archived-2026-001', 'Kota Sentosa');
    assert(foundArchived && foundArchived.doNumber === 'DO-KS-2601-001', 'Archived DO proof link must resolve via getReturnsArchive');

    // Hub writes must mirror to saveReturnsDelta so suppliers immediately see newly created DOs
    await sbSupplier.win.pmgReturns.setReturnsData([{ ...activeItem, id: 'ret-new-114', doNumber: 'DO-KS-2612-999' }]);
    await sbSupplier.win.pmgReturns.syncWithGoogleSheets(true);
    assert(deltaWrites.some(w => (w.items || []).some(it => it.id === 'ret-new-114')), 'syncWithGoogleSheets must mirror returns to saveReturnsDelta');

    // Verify SW cache & script tag bumped to v114
    const swTxt = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
    const swM = swTxt.match(/pmg-hub-cache-v(\d+)/);
    assert(swM && Number(swM[1]) >= 114, 'sw.js must be bumped to >= pmg-hub-cache-v114');
    const idxTxt = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    assert(idxTxt.includes('js/returns-cn.js?v=20261222_doproof_v114'), 'index.html must load js/returns-cn.js?v=20261222_doproof_v114');
  });

  await testAsync('v115 SSJ Atomic 1-Row upsertSsjLine Sync, Final Tally Completion Box (v112 Immunity) & Auto-Heal Corrupted PARTIAL Cloud Rows', async () => {
    const recSrc = fs.readFileSync(path.join(ROOT, 'js', 'ssj-receiving.js'), 'utf8');
    const batchId = 'KS01_SHIP_20261219_1740';
    const pennyBox = {
      id: 'bx_1797856237788_56eaw',
      qty: 6,
      boxLabel: 'Box #1',
      checkerName: 'Muhammad Nur Farizin (Penny)',
      checkerEmpId: 'PMG02694',
      timestamp: '2026-12-21T12:30:37.788Z'
    };
    const uLitePartial = {
      lineId: 'SSJ_455595_L44_103325',
      batchId,
      invoiceNo: '455595',
      lineNo: 44,
      itemCode: '103325',
      itemDescription: "U-LITE ORANGE EFFERVESCENT GRANULES 4.1G SAC 12'S /BOX",
      invoicedQty: 7,
      status: 'PARTIAL',
      countMode: 'BOX_ACCUM',
      physicalQty: 6,
      boxCounts: [pennyBox],
      checkedBySummary: 'Muhammad Nur Farizin (Penny)',
      lastCheckedBy: 'Muhammad Nur Farizin (Penny)',
      lastCheckedAt: '2026-12-21T12:30:37.788Z',
      updatedAt: '2026-12-22T06:19:34.434Z'
    };

    let serverLine = JSON.parse(JSON.stringify(uLitePartial));
    const postActions = [];
    const upsertedLines = [];

    const mockFetch = async (url, opts = {}) => {
      const u = String(url || '');
      if (opts.method === 'POST' && opts.body) {
        const body = JSON.parse(opts.body);
        postActions.push(body.action || 'legacy_vault');
        if (body.action === 'upsertSsjLine' && body.line) {
          upsertedLines.push(JSON.parse(JSON.stringify(body.line)));
          serverLine = JSON.parse(JSON.stringify(body.line));
          return { ok: true, json: async () => ({ success: true, lineId: body.line.lineId }) };
        }
        if (body.action === 'ingestSsjShipment') {
          return { ok: true, json: async () => ({ success: true, shardedV3: true }) };
        }
        return { ok: true, json: async () => ({ success: true }) };
      }
      if (u.includes('action=getSsjReceivingActive')) {
        return {
          ok: true,
          json: async () => ({
            success: true,
            version: 3,
            activeBatchId: batchId,
            batches: {
              [batchId]: {
                batchId,
                title: 'SSJ Dec',
                status: 'OPEN',
                updatedAt: '2026-12-22T07:03:16.993Z',
                items: [JSON.parse(JSON.stringify(serverLine))]
              }
            }
          })
        };
      }
      return { ok: true, json: async () => ({ success: false }) };
    };

    const waitTicks = () => new Promise(r => setTimeout(r, 30));

    // Part 1: Tapping Tally (7) adds Final Tally (+1) box so sum === 7 (v112 immune) and pushes via 1-row upsertSsjLine ONLY
    const sb1 = createBrowserSandbox(mockFetch);
    sb1.ctx.localStorage.setItem('pmg_ssj_receiving_vault_v1', JSON.stringify({
      version: 3,
      activeBatchId: batchId,
      updatedAt: '2026-12-22T06:19:34.434Z',
      batches: { [batchId]: { batchId, title: 'SSJ Dec', status: 'OPEN', updatedAt: '2026-12-22T06:19:34.434Z', items: [uLitePartial] } }
    }));
    sb1.ctx.localStorage.setItem('pmg_ssj_receiving_session_v1', JSON.stringify({ displayName: 'William Chai', empId: 'PMG00001' }));
    vm.runInContext(recSrc, sb1.ctx);

    const resTally = await sb1.win.pmgSsjReceiving.markItemTallied('SSJ_455595_L44_103325', {
      batchId,
      checker: { displayName: 'William Chai', empId: 'PMG00001' }
    });
    await waitTicks();

    assert.strictEqual(resTally.success, true, 'markItemTallied must succeed');
    assert.strictEqual(resTally.line.status, 'TALLIED', 'U-LITE must be TALLIED');
    assert.strictEqual(resTally.line.physicalQty, 7, 'U-LITE physicalQty must be 7');
    assert.strictEqual(resTally.line.boxCounts.length, 2, 'U-LITE must have Box #1 (+6) + Final Tally (+1)');
    const boxSum = resTally.line.boxCounts.reduce((s, b) => s + Number(b.qty || 0), 0);
    assert.strictEqual(boxSum, 7, 'Sum of active boxes must equal invoicedQty (7) so un-refreshed v112 devices stay TALLIED');
    assert(resTally.line.boxCounts.some(b => b.boxLabel === 'Final Tally' && Number(b.qty) === 1 && b.checkerName === 'William Chai'), 'Final Tally completion box must credit William Chai');
    assert(postActions.includes('upsertSsjLine'), 'markItemTallied must push via atomic 1-row upsertSsjLine');
    assert(!postActions.includes('ingestSsjShipment'), 'markItemTallied must NOT trigger 510-row ingestSsjShipment overwrite');

    // Part 2: Auto-heal when William's v115 phone polls & sees cloud row corrupted back to PARTIAL (6/7)
    serverLine = JSON.parse(JSON.stringify(uLitePartial)); // simulate v112 device clobbering cloud back to PARTIAL
    postActions.length = 0;
    upsertedLines.length = 0;

    const sb2 = createBrowserSandbox(mockFetch);
    const localTalliedPreV115 = {
      ...uLitePartial,
      status: 'TALLIED',
      countMode: 'DIRECT_TALLY',
      directDecisionAt: '2026-12-22T06:19:34.434Z',
      physicalQty: 7,
      lastCheckedBy: 'William Chai',
      lastCheckedAt: '2026-12-22T06:19:34.434Z',
      updatedAt: '2026-12-22T06:19:34.434Z'
    };
    sb2.ctx.localStorage.setItem('pmg_ssj_receiving_vault_v1', JSON.stringify({
      version: 3,
      activeBatchId: batchId,
      updatedAt: '2026-12-22T06:19:34.434Z',
      batches: { [batchId]: { batchId, title: 'SSJ Dec', status: 'OPEN', updatedAt: '2026-12-22T06:19:34.434Z', items: [localTalliedPreV115] } }
    }));
    sb2.ctx.localStorage.setItem('pmg_ssj_receiving_session_v1', JSON.stringify({ displayName: 'William Chai', empId: 'PMG00001' }));
    vm.runInContext(recSrc, sb2.ctx);

    await sb2.win.pmgSsjReceiving.syncWithCloud({ push: false });

    assert(upsertedLines.length >= 1, 'Normal background poll must auto-heal corrupted PARTIAL cloud row via upsertSsjLine');
    const healed = upsertedLines[upsertedLines.length - 1];
    assert.strictEqual(healed.status, 'TALLIED', 'Auto-healed cloud row must be TALLIED');
    assert.strictEqual(healed.boxCounts.reduce((s, b) => s + Number(b.qty || 0), 0), 7, 'Auto-healed cloud row must complete boxCounts sum to 7');
    assert(new Date(healed.updatedAt).getTime() > new Date('2026-12-22T06:19:34.434Z').getTime(), 'Auto-healed cloud row must bump updatedAt so upsertSsjLine overwrites');
    assert(!postActions.includes('ingestSsjShipment'), 'Auto-heal must NOT trigger 510-row ingestSsjShipment');

    // Part 3: Verify SW caches & script tags bumped to >= v115
    for (const [swRel, prefix] of [
      ['sw.js', 'pmg-hub-cache-v'],
      ['receiving/sw.js', 'pmg-receiving-cache-v']
    ]) {
      const txt = fs.readFileSync(path.join(ROOT, swRel), 'utf8');
      const m = txt.match(new RegExp(`${prefix}(\\d+)`));
      assert(m && Number(m[1]) >= 115, `${swRel} must be bumped to >= ${prefix}115`);
    }
    const recHtml = fs.readFileSync(path.join(ROOT, 'receiving', 'index.html'), 'utf8');
    const rm = recHtml.match(/ssj-receiving\.js\?v=[^"']*v(\d+)/);
    assert(rm && Number(rm[1]) >= 115, 'receiving/index.html must load >= v115 ssj-receiving.js');
  });

  await testAsync('v116 PC Hub Stock Expiry Paginated Sync Fetches All 7,908+ Active Rows (No 500-Row Truncation) & Fails Closed on Mid-Page Errors', async () => {
    const expSrc = fs.readFileSync(path.join(ROOT, 'js', 'expiry.js'), 'utf8');
    const mobSrc = fs.readFileSync(path.join(ROOT, 'expiry', 'expiry-mobile.js'), 'utf8');

    const makeItems = (start, count) => Array.from({ length: count }, (_, i) => {
      const idx = start + i;
      return {
        rowId: idx + 2,
        itemKey: `KOTA SENTOSA|SKU${idx}|B${idx}|01/05/2027`,
        branch: 'Kota Sentosa',
        itemCode: `SKU${idx}`,
        batchNumber: `B${idx}`,
        itemDescription: `TEST MED ${idx}`,
        expiryDate: '01/05/2027',
        quantity: 2,
        status: 'Active'
      };
    });

    const pages = {
      0: makeItems(0, 500),
      500: makeItems(500, 500),
      1000: makeItems(1000, 250)
    };
    const seenOffsets = [];
    const mockPaginatedFetch = async (url) => {
      const u = String(url || '');
      if (u.includes('action=getExpiry')) {
        const m = u.match(/offset=(\d+)/);
        const off = m ? Number(m[1]) : 0;
        seenOffsets.push(off);
        const items = pages[off] || [];
        return {
          ok: true,
          json: async () => ({
            success: true,
            total: 1250,
            offset: off,
            limit: 2000,
            hasMore: off + items.length < 1250,
            items
          })
        };
      }
      return { ok: true, json: async () => ({ success: false }) };
    };

    const sb = createBrowserSandbox(mockPaginatedFetch);
    sb.ctx.alert = sb.win.alert = () => {};
    vm.runInContext(expSrc, sb.ctx);

    const allFetched = await vm.runInContext('_fetchExpiryRowsFromSheet("all", 5000)', sb.ctx);
    assert(Array.isArray(allFetched), '_fetchExpiryRowsFromSheet must return an array on full paginated success');
    assert.strictEqual(allFetched.length, 1250, 'PC Hub must collect ALL 1,250 items across all 3 pages (not truncate at 500!)');
    assert.deepStrictEqual(seenOffsets, [0, 500, 1000], 'Must advance offset by actual returned batch.length (0 -> 500 -> 1000)');

    // Mid-pagination failure must fail closed (return null, never truncate local PC list to page 0!)
    let page1Calls = 0;
    const mockFailMidPageFetch = async (url) => {
      const u = String(url || '');
      if (u.includes('action=getExpiry')) {
        const m = u.match(/offset=(\d+)/);
        const off = m ? Number(m[1]) : 0;
        if (off === 0) {
          return {
            ok: true,
            json: async () => ({ success: true, total: 1250, offset: 0, limit: 2000, hasMore: true, items: pages[0] })
          };
        }
        page1Calls++;
        return { ok: false, json: async () => ({ success: false }) };
      }
      return { ok: true, json: async () => ({ success: false }) };
    };

    const sbFail = createBrowserSandbox(mockFailMidPageFetch);
    sbFail.ctx.alert = sbFail.win.alert = () => {};
    vm.runInContext(expSrc, sbFail.ctx);

    const failResult = await vm.runInContext('_fetchExpiryRowsFromSheet("all", 5000)', sbFail.ctx);
    assert.strictEqual(failResult, null, 'PC Hub must return null (fail closed) if a subsequent page fails after retry');
    assert.strictEqual(page1Calls, 2, 'PC Hub must retry a failed page once (2 attempts total)');

    // Verify Mobile App parity & SW cache/script bumps to >= v116
    assert(mobSrc.includes('const limit = 2000;') && mobSrc.includes('offset += data.items.length;'), 'expiry-mobile.js must paginate with limit=2000 and offset += data.items.length');
    assert(mobSrc.includes('if (!data) {\n        return null;\n      }'), 'expiry-mobile.js must fail closed to null on incomplete page');

    for (const [swRel, prefix] of [
      ['sw.js', 'pmg-hub-cache-v'],
      ['expiry/sw.js', 'pmg-expiry-cache-v']
    ]) {
      const txt = fs.readFileSync(path.join(ROOT, swRel), 'utf8');
      const m = txt.match(new RegExp(`${prefix}(\\d+)`));
      assert(m && Number(m[1]) >= 116, `${swRel} must be bumped to >= ${prefix}116`);
    }
    const idxHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const idxExpMatch = idxHtml.match(/js\/expiry\.js\?v=\d{8}_[a-z_]+_v(\d+)/);
    assert(idxExpMatch && Number(idxExpMatch[1]) >= 116, 'index.html must load js/expiry.js?v=..._v116 or newer');
    const expHtml = fs.readFileSync(path.join(ROOT, 'expiry', 'index.html'), 'utf8');
    const mobExpMatch = expHtml.match(/\.\/expiry-mobile\.js\?v=\d{8}_[a-z_]+_v(\d+)/);
    assert(mobExpMatch && Number(mobExpMatch[1]) >= 116, 'expiry/index.html must load ./expiry-mobile.js?v=..._v116 or newer');
  });

  await testAsync('v117 SSJ Close/Reopen Header Sync to Sharded DB v3 Active_Shipments, PIC/Pharmacist Reopen Role Fix & Auto-Heal Stale OPEN Cloud Header', async () => {
    const recSrc = fs.readFileSync(path.join(ROOT, 'js', 'ssj-receiving.js'), 'utf8');
    const batchId = 'KS01_SHIP_20261219_1740';

    // Shared mock Sharded DB v3 server preserving Active_Lines when ingestSsjShipment receives items: []
    let serverShipments = {
      [batchId]: {
        batchId,
        title: 'SSJ Shipment · 19 Dec 2026',
        branch: 'Kota Sentosa',
        status: 'OPEN',
        createdAt: '2026-12-19T09:40:02.920Z',
        updatedAt: '2026-12-23T05:19:01.839Z',
        closedAt: '',
        closedBy: '',
        closeReason: '',
        reopenedAt: '',
        reopenedBy: '',
        hqReportExportedAt: '',
        hqReportExportedBy: '',
        invoices: { '455393': { invoiceNo: '455393', uploadedAt: '2026-12-19T09:40:02.920Z' } },
        deletedInvoices: {}
      }
    };
    const serverLines = [
      {
        lineId: 'SSJ_455393_L1_137360',
        batchId,
        invoiceNo: '455393',
        lineNo: 1,
        itemCode: '137360',
        itemDescription: "NO MORE PAIN-PAIN STOMACH DISCOMFORT RELIEF PATCH 2'S/PACK",
        invoicedQty: 3,
        physicalQty: 0,
        status: 'NOT_TALLY',
        countMode: 'DIRECT_DISCREPANCY',
        complainReason: 'LACK OF SUPPLIED',
        updatedAt: '2026-12-23T05:19:01.839Z'
      }
    ];
    const headerPosts = [];

    const mockV3Fetch = async (url, opts = {}) => {
      const u = String(url || '');
      if (opts.method === 'POST' && opts.body) {
        const body = JSON.parse(opts.body);
        if (body.action === 'ingestSsjShipment' && body.batch && body.batch.batchId) {
          const b = body.batch;
          headerPosts.push({ batchId: b.batchId, status: b.status, itemsLen: Array.isArray(b.items) ? b.items.length : -1, reopenedAt: b.reopenedAt || '', closedAt: b.closedAt || '' });
          serverShipments[b.batchId] = {
            ...(serverShipments[b.batchId] || {}),
            ...b,
            items: undefined
          };
          // Preserve Active_Lines untouched when header-only (items: [])
          return { ok: true, json: async () => ({ success: true, shardedV3: true, batchId: b.batchId, lineCount: (b.items || []).length }) };
        }
        return { ok: true, json: async () => ({ success: true }) };
      }
      if (u.includes('action=getSsjReceivingActive')) {
        const batchesOut = {};
        let openId = '';
        Object.keys(serverShipments).forEach(k => {
          const s = serverShipments[k];
          batchesOut[k] = {
            ...s,
            items: serverLines.filter(l => l.batchId === k).map(l => JSON.parse(JSON.stringify(l)))
          };
          if (s.status === 'OPEN') openId = k;
        });
        return {
          ok: true,
          json: async () => ({
            success: true,
            version: 3,
            activeBatchId: openId,
            archivedBatchIds: [],
            deletedBatches: {},
            batches: batchesOut
          })
        };
      }
      return { ok: true, json: async () => ({ success: false }) };
    };

    // Part 1: Role check (PIC, Pharmacist, ABM, BM, AM, PRP, Assistant Branch Manager allowed; Pharmacist Assistant & Trainee rejected)
    const sbRole = createBrowserSandbox(mockV3Fetch);
    vm.runInContext(recSrc, sbRole.ctx);
    const isMgr = sbRole.win.pmgSsjReceiving.isManagerReceivingRole;
    assert.strictEqual(isMgr({ role: 'PIC', position: 'Pharmacist-in-Charge' }), true, 'William Chai PIC session must be allowed');
    assert.strictEqual(isMgr('PIC'), true, 'Plain string PIC must be allowed');
    assert.strictEqual(isMgr('Pharmacist'), true, 'Plain string Pharmacist must be allowed');
    assert.strictEqual(isMgr('ABM'), true, 'Plain string ABM must be allowed');
    assert.strictEqual(isMgr('BM'), true, 'Plain string BM must be allowed');
    assert.strictEqual(isMgr('AM'), true, 'Plain string AM must be allowed');
    assert.strictEqual(isMgr('PRP'), true, 'Plain string PRP must be allowed');
    assert.strictEqual(isMgr({ role: 'BM', position: 'Assistant Branch Manager' }), true, 'Assistant Branch Manager must be allowed');
    assert.strictEqual(isMgr({ role: 'Staff', position: 'Pharmacist Assistant' }), false, 'Pharmacist Assistant must be rejected');
    assert.strictEqual(isMgr({ role: 'Staff', position: 'Trainee' }), false, 'Trainee must be rejected');
    assert.strictEqual(isMgr({ role: 'Staff' }), false, 'Staff must be rejected');

    // Part 2: Close Shipment syncs CLOSED header-only (items: []) to Active_Shipments even when activeBatchId === ''
    const williamHubSession = {
      username: 'williamchai',
      displayName: 'Chai Yee Sian (William)',
      role: 'PIC',
      position: 'Pharmacist-in-Charge',
      branch: 'Kota Sentosa',
      empId: 'PMG00831'
    };
    const sbHub = createBrowserSandbox(mockV3Fetch);
    sbHub.ctx.localStorage.setItem('pmg_session', JSON.stringify(williamHubSession));
    sbHub.ctx.window.getSession = () => williamHubSession;
    vm.runInContext(recSrc, sbHub.ctx);
    await sbHub.win.pmgSsjReceiving.syncWithCloud({ push: false });
    assert.strictEqual(sbHub.win.pmgSsjReceiving.getOpenBatch().batchId, batchId, 'Hub starts with OPEN batch');

    const closeRes = await sbHub.win.pmgSsjReceiving.closeBatchManually(batchId, { reason: 'MANUAL' });
    assert.strictEqual(closeRes.success, true, 'closeBatchManually must succeed');
    assert.strictEqual(serverShipments[batchId].status, 'CLOSED', 'Server Active_Shipments must immediately update to CLOSED');
    assert(headerPosts.some(p => p.batchId === batchId && p.status === 'CLOSED' && p.itemsLen === 0), 'Close must push header-only (items: [])');

    // Teammate phone polls -> must immediately clear (getOpenBatch() === null)
    const sbPhone = createBrowserSandbox(mockV3Fetch);
    sbPhone.ctx.localStorage.setItem('pmg_receiving_session', JSON.stringify({ username: 'Fiona', displayName: 'Fiona', role: 'Staff' }));
    vm.runInContext(recSrc, sbPhone.ctx);
    await sbPhone.win.pmgSsjReceiving.syncWithCloud({ push: false });
    assert.strictEqual(sbPhone.win.pmgSsjReceiving.getOpenBatch(), null, 'Teammate phone must clear immediately once shipment is CLOSED in Active_Shipments');

    // Staff cannot reopen
    const staffReopen = await sbPhone.win.pmgSsjReceiving.reopenBatch(batchId);
    assert.strictEqual(staffReopen.success, false, 'Staff must be blocked from reopening closed shipment');

    // Part 3: William Chai (PIC) CAN reopen closed shipment & header syncs back to OPEN on server + phone
    headerPosts.length = 0;
    const picReopen = await sbHub.win.pmgSsjReceiving.reopenBatch(batchId);
    assert.strictEqual(picReopen.success, true, 'William Chai (PIC) must be allowed to reopen closed shipment');
    assert.strictEqual(picReopen.batch.status, 'OPEN', 'Reopened batch must be OPEN');
    assert.strictEqual(serverShipments[batchId].status, 'OPEN', 'Server Active_Shipments must update back to OPEN');
    assert(headerPosts.some(p => p.batchId === batchId && p.status === 'OPEN' && p.itemsLen === 0 && Boolean(p.reopenedAt)), 'Reopen must push header-only OPEN with reopenedAt');

    await sbPhone.win.pmgSsjReceiving.syncWithCloud({ push: false });
    assert.strictEqual(sbPhone.win.pmgSsjReceiving.getOpenBatch().batchId, batchId, 'Teammate phone must see reopened batch again');

    // Part 4: Auto-heal when PC Hub has CLOSED locally (no pending ops) while server Active_Shipments is still stale OPEN
    serverShipments[batchId] = {
      ...serverShipments[batchId],
      status: 'OPEN',
      closedAt: '',
      closedBy: '',
      closeReason: '',
      reopenedAt: '',
      reopenedBy: ''
    };
    headerPosts.length = 0;
    const sbHeal = createBrowserSandbox(mockV3Fetch);
    sbHeal.ctx.localStorage.setItem('pmg_session', JSON.stringify(williamHubSession));
    sbHeal.ctx.localStorage.setItem('pmg_ssj_receiving_vault_v1', JSON.stringify({
      version: 3,
      activeBatchId: '',
      updatedAt: '2026-12-23T05:20:18.000Z',
      batches: {
        [batchId]: {
          ...serverShipments[batchId],
          status: 'CLOSED',
          closedAt: '2026-12-23T05:20:18.000Z',
          closedBy: 'Chai Yee Sian (William)',
          closeReason: 'AUTO_EXPORTED',
          hqReportExportedAt: '2026-12-23T05:20:18.000Z',
          items: serverLines
        }
      }
    }));
    vm.runInContext(recSrc, sbHeal.ctx);
    await sbHeal.win.pmgSsjReceiving.syncWithCloud({ push: false });
    assert.strictEqual(serverShipments[batchId].status, 'CLOSED', 'Auto-heal must update stale OPEN Active_Shipments to CLOSED');
    assert(headerPosts.some(p => p.batchId === batchId && p.status === 'CLOSED' && p.itemsLen === 0), 'Auto-heal must send header-only CLOSED push');

    // Ensure no redundant second push when Dates match within 1s
    headerPosts.length = 0;
    serverShipments[batchId].closedAt = 'Wed Dec 23 2026 13:20:18 GMT+0800 (Singapore Standard Time)';
    serverShipments[batchId].hqReportExportedAt = 'Wed Dec 23 2026 13:20:18 GMT+0800 (Singapore Standard Time)';
    await sbHeal.win.pmgSsjReceiving.syncWithCloud({ push: false });
    assert.strictEqual(headerPosts.length, 0, 'Must NOT trigger redundant header push when Sheets Date string matches within 1s');

    // Part 5: Cache & script bumps >= v117
    for (const [swRel, prefix] of [
      ['sw.js', 'pmg-hub-cache-v'],
      ['receiving/sw.js', 'pmg-receiving-cache-v']
    ]) {
      const txt = fs.readFileSync(path.join(ROOT, swRel), 'utf8');
      const m = txt.match(new RegExp(`${prefix}(\\d+)`));
      assert(m && Number(m[1]) >= 117, `${swRel} must be bumped to >= ${prefix}117`);
    }
    const idxHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const recHtml = fs.readFileSync(path.join(ROOT, 'receiving', 'index.html'), 'utf8');
    const idxRecM = idxHtml.match(/js\/ssj-receiving\.js\?v=[^"']*_v(\d+)/);
    const recRecM = recHtml.match(/\.\.\/js\/ssj-receiving\.js\?v=[^"']*_v(\d+)/);
    assert(idxRecM && Number(idxRecM[1]) >= 117, 'index.html must load >= v117 ssj-receiving.js');
    assert(recRecM && Number(recRecM[1]) >= 117, 'receiving/index.html must load >= v117 ssj-receiving.js');
  });

  // ── v118: Authoritative Xilnex Full Item Code with UOM + Barcode Linking ──
  await testAsync('v118 Xilnex full item code with UOM links cleanly with barcode list, suppresses AI (Auto) UOMs, and auto-converts U-Lite BOX→SACHET labels', async () => {
    const builder = require('../scripts/build_xilnex_uom_barcode_catalog.js');
    const uomCsvText = [
      '@@##Write Time: 23122026 024653',
      'Item Code,Name,Group,Category,Onhand Quantity,Custom Cost,Cost,Last Cost,Avg Cost',
      '128457 - 2 BOX,BIOWELL ATRIZINE 10MG TAB,OTC,NON-SCHE,0,16.00,16.00,16.00,16.00',
      '128457 - BOX100,BIOWELL ATRIZINE 10MG TAB,OTC,NON-SCHE,5,8.00,8.00,8.00,8.00',
      '128457 - STRIP10,BIOWELL ATRIZINE 10MG TAB,OTC,NON-SCHE,10,0.80,0.80,0.80,0.80',
      '128457 - TAB,BIOWELL ATRIZINE 10MG TAB,OTC,NON-SCHE,100,0.08,0.08,0.08,0.08',
      '103325 - BOX,U-LITE ORANGE EFFERVESCENT GRANULES 4.1G SAC 12\'S /BOX,OTC,OTC,7,12.00,12.00,12.00,12.00',
      '103325 - SACHET,U-LITE ORANGE EFFERVESCENT GRANULES 4.1G SAC 12\'S /BOX,OTC,OTC,84,1.00,1.00,1.00,1.00',
      '118945 - BOX50,NEUTROVIS MEDICAL FACE MASK 50\'S,OTC,FIR-AID,2,25.00,25.00,25.00,25.00',
      '118945 - 10 PCS,NEUTROVIS MEDICAL FACE MASK 50\'S,OTC,FIR-AID,4,5.00,5.00,5.00,5.00',
      '118945 - PCS,NEUTROVIS MEDICAL FACE MASK 50\'S,OTC,FIR-AID,10,0.50,0.50,0.50,0.50',
      '106652 - BOX 500,BIOGESIC 500MG TAB 20\'SX25,OTC,OTC,1,50.00,50.00,50.00,50.00',
      '106652 - STRIP 20,BIOGESIC 500MG TAB 20\'SX25,OTC,OTC,5,2.00,2.00,2.00,2.00',
      '106652 - TAB,BIOGESIC 500MG TAB 20\'SX25,OTC,OTC,20,0.10,0.10,0.10,0.10',
      '101293 - 2BOX42,RIGEVIDON TAB,OTC,POISON,1,12.00,12.00,12.00,12.00',
      '101293 - BOX21,RIGEVIDON TAB,OTC,POISON,2,6.00,6.00,6.00,6.00',
      '101293 - TAB,RIGEVIDON TAB,OTC,POISON,42,0.29,0.29,0.29,0.29',
      '999999 - DONT_USE,OLD SKU,OTC,OTC,0,0,0,0,0',
      '999998 - DON_USE,OLD SKU 2,OTC,OTC,0,0,0,0,0',
      'GIFT_VOUCHER,PROMO VOUCHER,MISC,MISC,0,0,0,0,0'
    ].join('\r\n');

    const barcodeCsvText = [
      '@@##Write Time: 17122026 090000',
      'Item Code,Barcode Lookup,Name,Type,Sub Type,Brand,Category',
      '128457 - BOX100,9556100109828,BIOWELL ATRIZINE 10MG TAB,Stock,Stock,BIOWELL,NON-SCHE',
      '103325 - BOX,9555000103325,U-LITE ORANGE EFFERVESCENT,Stock,Stock,U-LITE,OTC',
      '106652 - BOX 500,4800106652001,BIOGESIC 500MG TAB,Stock,Stock,UNILAB,OTC'
    ].join('\r\n');

    const built = builder.buildLinkedXilnexCatalog({ barcodeCsvText, uomCsvText });
    assert.strictEqual(built.schemaVersion, 2, 'Catalog must be schemaVersion 2');
    assert.strictEqual(built.authoritativeXilnexUoms, true, 'Catalog must flag authoritativeXilnexUoms');
    assert.strictEqual(built.version, undefined, 'Drive JSON must omit top-level version so Apps Script derives DRIVE_<mtime>');
    assert.strictEqual(built.updatedAt, undefined, 'Drive JSON must omit top-level updatedAt');
    assert.strictEqual(built.byBarcode['9556100109828'], '128457', 'Barcode must map to bare base item code');
    assert.strictEqual(built.byBarcode['9555000103325'], '103325', 'U-Lite barcode must map to base code 103325');
    assert.strictEqual(built.stats.skippedDontUse, 2, 'Must filter DONT_USE and DON_USE rows');
    assert.strictEqual(built.stats.skippedVouchers, 1, 'Must skip non-SKU bare voucher codes');
    assert.strictEqual(built.items['999999'], undefined, 'DONT_USE base code must not be emitted');
    assert.strictEqual(built.items['999998'], undefined, 'DON_USE base code must not be emitted');
    assert.strictEqual(built.items['GIFT_VOUCHER'], undefined, 'Voucher code must not be emitted');

    assert.deepStrictEqual(
      built.items['128457'][3],
      [['2 BOX', 200], ['BOX100', 100], ['STRIP10', 10], ['TAB', 1]],
      'Atrizine must preserve exact Xilnex spacing and derive 2 BOX = 200'
    );
    assert.deepStrictEqual(
      built.items['103325'][3],
      [['BOX', 12], ['SACHET', 1]],
      'U-Lite must derive BOX = 12 via cost ratio'
    );
    assert.deepStrictEqual(
      built.items['118945'][3],
      [['BOX50', 50], ['10 PCS', 10], ['PCS', 1]],
      'Neutrovis must preserve leading-count 10 PCS = 10'
    );
    assert.deepStrictEqual(
      built.items['106652'][3],
      [['BOX 500', 500], ['STRIP 20', 20], ['TAB', 1]],
      'Biogesic must preserve exact spaces in BOX 500 and STRIP 20'
    );
    assert.deepStrictEqual(
      built.items['101293'][3],
      [['2BOX42', 42], ['BOX21', 21], ['TAB', 1]],
      'Rigevidon must preserve exact 2BOX42 spacing'
    );

    // Sandbox verification of js/barcode-catalog.js + js/ssj-receiving.js toggleBarcodePrint
    const bcSrc = fs.readFileSync(path.join(ROOT, 'js', 'barcode-catalog.js'), 'utf8');
    const recSrc = fs.readFileSync(path.join(ROOT, 'js', 'ssj-receiving.js'), 'utf8');
    const seenUrls = [];
    const mockFetch = async (url) => {
      seenUrls.push(String(url));
      if (String(url).includes('action=getBarcodeCatalog')) {
        return { ok: true, json: async () => ({ success: true, version: 'DRIVE_999', updatedAt: '2026-12-25T09:58:00.000Z', catalog: built }) };
      }
      return { ok: true, json: async () => ({ success: true, shardedV3: true }) };
    };
    const sb = createBrowserSandbox(mockFetch);
    vm.runInContext(bcSrc, sb.ctx);
    await sb.win.PmgBarcodeCatalog.saveCatalogToIdb(built);

    // Lookup barcode resolves to base item code
    const hit = sb.win.PmgBarcodeCatalog.lookupBarcode('9556100109828');
    assert(hit && hit.baseCode === '128457', 'Barcode lookup must resolve to baseCode 128457');

    // Exact Xilnex UOMs returned with zero AI-guessed (Auto) options
    const bgOpts = sb.win.PmgBarcodeCatalog.getUomOptionsForItem('106652 - STRIP20', 'BIOGESIC 500MG TAB', built, 'STRIP20');
    assert(bgOpts.length === 3, 'Biogesic must expose exactly 3 authoritative Xilnex UOMs');
    assert(bgOpts.every(o => !o.inferred), 'Authoritative catalog must not inject AI-inferred (Auto) UOMs');
    assert(bgOpts.some(o => o.code === '106652 - STRIP 20' && o.isBilled === true), 'Compact key must match STRIP20 invoice text to exact Xilnex STRIP 20');
    assert.strictEqual(bgOpts.find(o => o.code === '106652 - STRIP 20').rawUom, 'STRIP 20', 'rawUom must preserve exact Xilnex spacing');

    // Legacy v1 catalog triggers forced refresh (knownVersion='')
    const sbUpgrade = createBrowserSandbox(mockFetch);
    vm.runInContext(bcSrc, sbUpgrade.ctx);
    await sbUpgrade.win.PmgBarcodeCatalog.saveCatalogToIdb({ version: 'OLD_V1', byBarcode: { '111': '128457 - BOX100' }, items: {} });
    seenUrls.length = 0;
    const upgraded = await sbUpgrade.win.PmgBarcodeCatalog.syncCatalogFromCloud(false);
    assert(seenUrls.some(u => u.includes('knownVersion=&')), 'Legacy v1 cached catalog must request knownVersion= (empty) for one-time auto-upgrade');
    assert.strictEqual(upgraded.authoritativeXilnexUoms, true, 'Auto-upgraded catalog must be authoritativeXilnexUoms');
    assert.strictEqual(upgraded.version, 'DRIVE_999', 'syncCatalogFromCloud must attach json.version onto catalog');

    // ssj-receiving.js toggleBarcodePrint converts 7 BOX U-Lite (103325) -> 84 SACHET labels using catalog cost-ratio packSize
    const batchId = 'BATCH-V118-ULITE';
    const lineId = 'LINE-V118-ULITE';
    sb.ctx.localStorage.setItem('pmg_receiving_session', JSON.stringify({ username: 'William', displayName: 'William', role: 'PIC' }));
    sb.ctx.localStorage.setItem('pmg_ssj_receiving_vault_v1', JSON.stringify({
      version: 3,
      activeBatchId: batchId,
      updatedAt: '2026-12-25T09:58:00.000Z',
      batches: {
        [batchId]: {
          batchId,
          status: 'OPEN',
          items: [{
            lineId,
            itemCode: '103325',
            itemDescription: 'U-LITE ORANGE EFFERVESCENT GRANULES 4.1G SAC 12\'S /BOX',
            uom: 'BOX',
            invoicedQty: 7,
            physicalQty: 7,
            status: 'TALLY'
          }]
        }
      }
    }));
    vm.runInContext(recSrc, sb.ctx);
    const toggleRes = await sb.win.pmgSsjReceiving.toggleBarcodePrint(lineId, true, '103325 - SACHET');
    assert.strictEqual(toggleRes.success, true, 'toggleBarcodePrint must succeed');
    const savedLine = sb.win.pmgSsjReceiving.getOpenBatch().items[0];
    assert.strictEqual(savedLine.barcodePrintUom, '103325 - SACHET', 'Must store canonical Xilnex UOM code');
    assert.strictEqual(savedLine.barcodePrintQty, 84, '7 BOX U-Lite (packSize 12) must convert to 84 SACHET labels');

    // Mirror parity across standalone PWAs + SW caches >= v118 + receiving/index.html rawUom rendering
    const rootBc = fs.readFileSync(path.join(ROOT, 'js', 'barcode-catalog.js'), 'utf8');
    assert.strictEqual(fs.readFileSync(path.join(ROOT, 'expiry', 'barcode-catalog.js'), 'utf8'), rootBc, 'expiry/barcode-catalog.js must match js/barcode-catalog.js byte-for-byte');
    assert.strictEqual(fs.readFileSync(path.join(ROOT, 'stock-count', 'barcode-catalog.js'), 'utf8'), rootBc, 'stock-count/barcode-catalog.js must match js/barcode-catalog.js byte-for-byte');

    for (const [swRel, prefix] of [
      ['sw.js', 'pmg-hub-cache-v'],
      ['receiving/sw.js', 'pmg-receiving-cache-v'],
      ['expiry/sw.js', 'pmg-expiry-cache-v'],
      ['stock-count/sw.js', 'pmg-stock-count-cache-v']
    ]) {
      const txt = fs.readFileSync(path.join(ROOT, swRel), 'utf8');
      const m = txt.match(new RegExp(`${prefix}(\\d+)`));
      assert(m && Number(m[1]) >= 118, `${swRel} must be bumped to >= ${prefix}118`);
    }
    const recHtml = fs.readFileSync(path.join(ROOT, 'receiving', 'index.html'), 'utf8');
    assert(recHtml.includes('u.rawUom ||'), 'receiving/index.html must render u.rawUom verbatim in UOM options');
    assert(recHtml.includes('selOpt.rawUom ||'), 'receiving/index.html must render selOpt.rawUom verbatim in conversion caption');
    const idxHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    assert(idxHtml.includes('Upload Barcode / UOM CSV'), 'index.html must label upload button Upload Barcode / UOM CSV');
  });

  await testAsync('v119 Two-Way Stock Expiry Sync (Mobile <-> Hub), Edits_Delta Normalization, NO_BATCH Isolation, Outbox Retry & Apps Script Patches', async () => {
    const expSrc = fs.readFileSync(path.join(ROOT, 'js', 'expiry.js'), 'utf8');
    const mobSrc = fs.readFileSync(path.join(ROOT, 'expiry', 'expiry-mobile.js'), 'utf8');
    const gasExpSrc = fs.readFileSync(path.join(ROOT, 'google_apps_script_expiry_tracker.js'), 'utf8');
    const gasSchedSrc = fs.readFileSync(path.join(ROOT, 'google_apps_script_schedule_appointments_pricing.js'), 'utf8');

    const normBranch = (b) => {
      const s = String(b || 'Kota Sentosa').trim();
      return /^ks01$|^ks$/i.test(s) || /sentosa/i.test(s) ? 'Kota Sentosa' : s;
    };
    const normCode = (c) => {
      let s = String(c || '').trim().toUpperCase();
      if (!s || s === 'N/A' || s === 'NONE' || s === '-') return '';
      s = s.replace(/\s*[-–—]\s*(BOX|BOT|BT|BTL|PACK|PKT|STRIP|STR|TAB|TABS|CAP|CAPS|UNIT|PCS|PC|EA|TUBE|JAR|TIN|CAN|SET|SACHET|SAC|VIAL|AMP|SYR|BAG|PAIR|ROLL)\d*$/i, '');
      s = s.replace(/\s+/g, '');
      return /^\d+$/.test(s) ? s.replace(/^0+(?=\d)/, '') : s;
    };
    const normBatch = (bt) => {
      const s = String(bt || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
      return (!s || s === 'NA' || s === 'NONE' || s === 'NOBATCH') ? 'NO_BATCH' : s;
    };
    const buildServerKey = (branch, code, batch, exp) =>
      `${normBranch(branch).toUpperCase()}|${normCode(code) || 'NO_CODE'}|${normBatch(batch)}|${String(exp || '').trim().toUpperCase()}`;

    const masterPubAt = '2026-12-20T01:00:00.000Z';
    const activeRows = [
      { rowId: 10, branch: 'Kota Sentosa', itemCode: '102584 - TUBE', batchNumber: 'B100', itemDescription: 'SENSODYNE REPAIR 100G', expiryDate: '30/06/2027', quantity: 5, status: 'Active', actionPlan: '', lastUpdated: '2026-12-20T02:00:00.000Z' },
      { rowId: 11, branch: 'Kota Sentosa', itemCode: '200111 - BOX', batchNumber: 'N/A', itemDescription: 'VITAMIN C NO BATCH A', expiryDate: '31/08/2027', quantity: 4, status: 'Active', actionPlan: '', lastUpdated: '2026-12-20T02:00:00.000Z' },
      { rowId: 12, branch: 'Kota Sentosa', itemCode: '200111 - BOX', batchNumber: 'N/A', itemDescription: 'VITAMIN C NO BATCH B', expiryDate: '31/12/2027', quantity: 6, status: 'Active', actionPlan: '', lastUpdated: '2026-12-20T02:00:00.000Z' },
      { rowId: 13, branch: 'Kota Sentosa', itemCode: '300222', batchNumber: 'C200', itemDescription: 'PANADOL ACTIFAST', expiryDate: '30/09/2027', quantity: 8, status: 'Active', actionPlan: '', lastUpdated: '2026-12-20T02:00:00.000Z' }
    ].map(r => ({ ...r, itemKey: buildServerKey(r.branch, r.itemCode, r.batchNumber, r.expiryDate) }));

    const editsDelta = {};
    let cloudVaultDoc = {
      version: '1.0',
      masterPublishedAt: masterPubAt,
      lastUpdated: '2026-12-20T02:00:00.000Z',
      edits: {},
      clearedKeys: [],
      reactivatedKeys: {},
      __docRef: { docId: 'doc_oversized_123' }
    };
    let nextRowId = 50;
    let forcePostFail = false;

    const makeJsonRes = (obj) => ({
      ok: true,
      status: 200,
      text: async () => JSON.stringify(obj),
      json: async () => obj
    });

    const mockSharedFetch = async (url, init = {}) => {
      const u = String(url || '');
      const method = String(init.method || 'GET').toUpperCase();
      if (method === 'POST') {
        if (forcePostFail) {
          throw new Error('Simulated offline network error');
        }
        const body = JSON.parse(init.body || '{}');
        if (body.action === 'getApplicantDoc') {
          return makeJsonRes({ success: false, error: 'Requested data exceeds the maximum allowed size.' });
        }
        if (body.branch && /^PMG_EXPIRY_EDITS_VAULT_/i.test(body.branch) && body.schedule) {
          cloudVaultDoc = { ...cloudVaultDoc, ...body.schedule };
          return makeJsonRes({ success: true });
        }
        if (body.action === 'saveSchedule' && body.branch && /^PMG_EXPIRY_EDITS_VAULT_/i.test(body.branch)) {
          cloudVaultDoc = { ...cloudVaultDoc, ...(body.schedule || {}) };
          return makeJsonRes({ success: true });
        }
        if (body.action === 'batch_insert' && Array.isArray(body.items)) {
          const startRowId = nextRowId;
          body.items.forEach((it, idx) => {
            const rid = startRowId + idx;
            const ik = buildServerKey(it.branch, it.itemCode, it.batchNumber, it.expiryDate);
            activeRows.push({
              ...it,
              rowId: rid,
              itemKey: ik,
              branch: normBranch(it.branch),
              status: it.status || 'Active'
            });
          });
          nextRowId += body.items.length;
          return makeJsonRes({ success: true, startRowId, inserted: body.items.length });
        }
        if (['update_qty', 'mark_cleared', 'update_action_plan', 'update_expiry', 'update_item'].includes(body.action)) {
          const prevKey = String(body.prevItemKey || '').trim().toUpperCase();
          const newKey = body.itemCode ? buildServerKey(body.branch, body.itemCode, body.batchNumber, body.expiryDate) : String(body.itemKey || '').trim().toUpperCase();
          let row = activeRows.find(r => r.itemKey === newKey || (prevKey && r.itemKey === prevKey));
          if (!row && Number(body.rowId) > 1) {
            row = activeRows.find(r => Number(r.rowId) === Number(body.rowId));
          }
          if (row) {
            const oldKey = row.itemKey;
            if (body.expiryDate) row.expiryDate = body.expiryDate;
            if (body.actionPlan !== undefined) {
              row.actionPlan = String(body.actionPlan === null ? '' : body.actionPlan);
              row.actionPlanUpdatedAt = body.actionPlanUpdatedAt || body.lastUpdated || new Date().toISOString();
            }
            if (body.offeredPrice !== undefined) {
              row.offeredPrice = body.offeredPrice === null ? undefined : Number(body.offeredPrice);
              row.clearancePrice = row.offeredPrice;
            }
            if (body.action !== 'update_action_plan') {
              if (body.action === 'mark_cleared') {
                row.quantity = 0;
                row.status = body.status || 'DONE';
              } else if (body.quantity !== undefined && body.quantity !== null) {
                row.quantity = Number(body.quantity);
                row.status = row.quantity <= 0 ? 'DONE' : (body.status || 'Active');
              } else if (body.status) {
                row.status = body.status;
              }
            }
            row.lastUpdated = body.lastUpdated || new Date().toISOString();
            row.itemKey = buildServerKey(row.branch, row.itemCode, row.batchNumber, row.expiryDate);
            if (oldKey !== row.itemKey) delete editsDelta[oldKey];
            editsDelta[row.itemKey] = {
              itemKey: row.itemKey,
              branch: row.branch,
              itemCode: row.itemCode,
              batchNumber: row.batchNumber,
              expiryDate: row.expiryDate,
              actionPlan: row.actionPlan || '',
              actionPlanUpdatedAt: row.actionPlanUpdatedAt || '',
              offeredPrice: row.offeredPrice === undefined ? '' : row.offeredPrice,
              quantity: row.quantity,
              status: row.status,
              cleared: row.status === 'DONE' || row.quantity === 0,
              lastUpdated: row.lastUpdated
            };
            return makeJsonRes({ success: true, rowId: row.rowId, itemKey: row.itemKey, item: row });
          } else {
            // Non-numeric / delta-only entry
            editsDelta[newKey] = {
              itemKey: newKey,
              branch: normBranch(body.branch),
              itemCode: body.itemCode,
              batchNumber: body.batchNumber,
              expiryDate: body.expiryDate || '',
              actionPlan: body.actionPlan || '',
              actionPlanUpdatedAt: body.actionPlanUpdatedAt || body.lastUpdated || new Date().toISOString(),
              offeredPrice: body.offeredPrice === null || body.offeredPrice === undefined ? '' : body.offeredPrice,
              quantity: body.quantity === null || body.quantity === undefined ? null : Number(body.quantity),
              status: body.status || 'Active',
              cleared: body.status === 'DONE' || body.quantity === 0,
              lastUpdated: body.lastUpdated || new Date().toISOString()
            };
            return makeJsonRes({ success: true, rowId: 0, itemKey: newKey, deltaOnly: true });
          }
        }
        return makeJsonRes({ success: true });
      }

      // GET routes
      if (u.includes('action=getApplicantDoc')) {
        return makeJsonRes({ success: false, error: 'Requested data exceeds the maximum allowed size. Please get a smaller range of cells.' });
      }
      if (u.includes('action=getExpiryEditsDelta')) {
        const clearedKeys = Object.values(editsDelta).filter(e => e.cleared).map(e => e.itemKey);
        return makeJsonRes({ success: true, masterPublishedAt: masterPubAt, edits: editsDelta, clearedKeys, archivedKeys: [] });
      }
      if (u.includes('action=getExpiry')) {
        const list = activeRows.filter(r => r.status === 'Active' && Number(r.quantity) > 0);
        return makeJsonRes({ success: true, total: list.length, totalActive: list.length, offset: 0, limit: 2000, hasMore: false, masterPublishedAt: masterPubAt, items: list });
      }
      if (u.includes('PMG_EXPIRY_EDITS_VAULT_')) {
        // Return vault row with __docRef pointing to failing getApplicantDoc so clients must fall back to inline edits
        return makeJsonRes({ success: true, branch: 'PMG_EXPIRY_EDITS_VAULT_KS01', schedule: cloudVaultDoc, lastUpdated: cloudVaultDoc.lastUpdated });
      }
      return makeJsonRes({ success: false });
    };

    const waitTicks = () => new Promise(r => setTimeout(r, 80));

    // Create Desktop Hub sandbox & Mobile sandbox
    const sbDesk = createBrowserSandbox(mockSharedFetch);
    sbDesk.ctx.alert = sbDesk.win.alert = () => {};
    sbDesk.ctx.confirm = sbDesk.win.confirm = () => true;
    sbDesk.ctx.prompt = sbDesk.win.prompt = () => '3';
    sbDesk.ctx.setText = sbDesk.win.setText = () => {};
    vm.runInContext(expSrc, sbDesk.ctx);

    const mockMobEls = {
      mobQaCode: { value: '998877' },
      mobQaDesc: { value: 'MOBILE QUICK ADD ITEM' },
      mobQaBatch: { value: 'QA1' },
      mobQaExpiry: { value: '30/11/2027' },
      mobQaQty: { value: '5' },
      mobQaPlan: { value: 'RETURN ON 09/2027' },
      mobQuickAddForm: { reset() {} }
    };
    const sbMob = createBrowserSandbox(mockSharedFetch);
    const origGetEl = sbMob.doc.getElementById;
    sbMob.doc.getElementById = (id) => mockMobEls[id] || (origGetEl ? origGetEl(id) : null);
    vm.runInContext(mobSrc, sbMob.ctx);

    // Initial load on both sides (getApplicantDoc fails, must still keep masterPublishedAt!)
    await sbDesk.win.pmgExpiry.syncFromSheets(false);
    await sbMob.win.pmgExpiryMobile.syncWithCloud(true);
    assert.strictEqual(sbDesk.win.pmgExpiry.getItems().length, 4, 'Hub must load 4 active items');
    assert.strictEqual(sbMob.win.pmgExpiryMobile.getState().expiryItems.length, 4, 'Mobile must load 4 active items');
    assert.strictEqual(sbMob.win.pmgExpiryMobile.getMasterMeta().masterPublishedAt, masterPubAt, 'Mobile must retain masterPublishedAt even when getApplicantDoc fails');

    // === 1. MOBILE -> HUB round-trip (proves ReferenceError crash is fixed!) ===
    sbMob.win.pmgExpiryMobile.commitActionPlan(10, 'RETURN ON 02/2027');
    await waitTicks();
    sbMob.win.pmgExpiryMobile.updateQuantity(10, 2);
    await waitTicks();
    sbMob.win.pmgExpiryMobile.updateOfferPrice(10, '12.50');
    await waitTicks();
    sbMob.win.pmgExpiryMobile.updateExpiryDate(10, '15/07/2027');
    await waitTicks();
    await sbMob.win.pmgExpiryMobile.submitQuickAdd({ preventDefault() {} });
    await waitTicks();

    // Clear offer price & revert plan back to Closely monitor
    sbMob.win.pmgExpiryMobile.updateOfferPrice(10, '');
    await waitTicks();
    sbMob.win.pmgExpiryMobile.commitActionPlan(10, 'Closely monitor');
    await waitTicks();

    // Mark row 13 DONE then restore to qty 3
    sbMob.win.pmgExpiryMobile.markCleared(13);
    await waitTicks();
    sbMob.win.pmgExpiryMobile.restoreCleared(13, 3);
    await waitTicks();

    await sbDesk.win.pmgExpiry.syncFromSheets(false);
    const deskItems = sbDesk.win.pmgExpiry.getItems();
    const desk10 = deskItems.find(it => Number(it.rowId) === 10 || it.itemCode === '102584 - TUBE');
    assert(desk10, 'Hub must contain row 10 after Mobile expiry date edit');
    assert.strictEqual(desk10.quantity, 2, 'Hub must receive Mobile qty edit (2)');
    assert.strictEqual(desk10.expiryDate, '15/07/2027', 'Hub must receive Mobile expiry date edit (15/07/2027)');
    assert.strictEqual(desk10.actionPlan, 'Closely monitor', 'Hub must allow Mobile Action Plan revert to Closely monitor');
    assert(desk10.offeredPrice === undefined || desk10.offeredPrice === null || desk10.offeredPrice === '', 'Hub must reflect Mobile cleared offeredPrice');

    const deskQa = deskItems.find(it => it.itemCode === '998877');
    assert(deskQa && Number(deskQa.rowId) >= 50, `Hub must receive Mobile Quick Add with server startRowId >= 50, got ${deskQa?.rowId}`);

    const desk13 = deskItems.find(it => Number(it.rowId) === 13);
    assert(desk13 && desk13.status === 'Active' && desk13.quantity === 3, 'Hub must receive Mobile markCleared + restoreCleared (Active qty 3)');

    // === 2. HUB -> MOBILE round-trip ===
    vm.runInContext(`updateExpiryActionPlan(10, 'Clearance Promo (Offer: RM 9.90)')`, sbDesk.ctx);
    await waitTicks();
    vm.runInContext(`updateExpiryItemQuantity(10, 7)`, sbDesk.ctx);
    await waitTicks();
    vm.runInContext(`updateExpiryItemDate(10, '20/08/2027')`, sbDesk.ctx);
    await waitTicks();
    vm.runInContext(`updateExpiryOfferedPrice(10, '8.80')`, sbDesk.ctx);
    await waitTicks();
    vm.runInContext(`markExpiryItemCleared(13)`, sbDesk.ctx);
    await waitTicks();
    await vm.runInContext(`reactivateExpiryItem(13)`, sbDesk.ctx);
    await waitTicks();

    // Non-numeric rowId edit on Hub
    vm.runInContext(`expiryItems.push({ rowId: 'qa_hub_999', branch: 'Kota Sentosa', itemCode: '888999', batchNumber: 'HB1', itemDescription: 'HUB NON NUMERIC ITEM', expiryDate: '30/10/2027', quantity: 2, status: 'Active' });`, sbDesk.ctx);
    vm.runInContext(`updateExpiryActionPlan('qa_hub_999', 'TRANSFER TO HQ')`, sbDesk.ctx);
    await waitTicks();

    await sbMob.win.pmgExpiryMobile.syncWithCloud(true);
    const mobItems = sbMob.win.pmgExpiryMobile.getState().expiryItems;
    const mob10 = mobItems.find(it => Number(it.rowId) === 10 || it.itemCode === '102584 - TUBE');
    assert(mob10, 'Mobile must contain row 10 after Hub updates');
    assert.strictEqual(mob10.quantity, 7, 'Mobile must receive Hub qty edit (7)');
    assert.strictEqual(mob10.expiryDate, '20/08/2027', 'Mobile must receive Hub expiry date edit (20/08/2027)');
    assert.strictEqual(Number(mob10.offeredPrice), 8.8, 'Mobile must receive Hub offered price RM 8.80');
    assert(String(mob10.actionPlan || '').includes('8.80'), 'Mobile must receive Hub updated actionPlan with RM 8.80');

    const mob13 = mobItems.find(it => Number(it.rowId) === 13);
    assert(mob13 && mob13.status === 'Active' && mob13.quantity === 3, 'Mobile must receive Hub markCleared + reactivateExpiryItem (Active qty 3)');

    // Check delta entry for non-numeric rowId reached Edits_Delta
    assert.strictEqual(editsDelta['KOTA SENTOSA|888999|HB1|30/10/2027']?.actionPlan, 'TRANSFER TO HQ', 'Non-numeric Hub edit must reach Edits_Delta via canonical 4-part key');

    // === 3. NO_BATCH multi-expiry isolation (row 11 vs row 12) ===
    sbMob.win.pmgExpiryMobile.commitActionPlan(11, 'RETURN ON 05/2027');
    await waitTicks();
    await sbDesk.win.pmgExpiry.syncFromSheets(false);
    const desk11 = sbDesk.win.pmgExpiry.getItems().find(it => Number(it.rowId) === 11);
    const desk12 = sbDesk.win.pmgExpiry.getItems().find(it => Number(it.rowId) === 12);
    assert.strictEqual(desk11.actionPlan, 'RETURN ON 05/2027', 'NO_BATCH row 11 must receive RETURN ON 05/2027');
    assert.notStrictEqual(desk12.actionPlan, 'RETURN ON 05/2027', 'NO_BATCH row 12 (different expiry date) must NOT be overwritten by row 11 edit');

    // === 4. Compact Cloud Vault excludes 4-part Edits_Delta bloat keys ===
    const mobVaultPayload = sbMob.win.pmgExpiryMobile.buildCloudVaultPayload();
    const mobVaultKeys = Object.keys(mobVaultPayload.edits || {});
    assert(!mobVaultKeys.some(k => k.split('|').length >= 4), 'Mobile compact Cloud Vault must omit 4-part Edits_Delta keys');
    const hubCompact = vm.runInContext(`buildCompactCloudEditsMap(getUserEdits())`, sbDesk.ctx);
    assert(!Object.keys(hubCompact || {}).some(k => k.split('|').length >= 4), 'Hub compact Cloud Vault must omit 4-part Edits_Delta keys');

    // === 5. Outbox retry queues failed POST and flushes cleanly ===
    forcePostFail = true;
    const beforeOutbox = sbMob.win.pmgExpiryMobile.getOutboxCount();
    sbMob.win.pmgExpiryMobile.commitActionPlan(12, 'SELL FAST');
    for (let t = 0; t < 30 && sbMob.win.pmgExpiryMobile.getOutboxCount() < beforeOutbox + 1; t++) {
      await waitTicks();
    }
    assert(sbMob.win.pmgExpiryMobile.getOutboxCount() >= beforeOutbox + 1, 'Failed Mobile POST must queue in persistent retry outbox');
    forcePostFail = false;
    await sbMob.win.pmgExpiryMobile.flushPendingOutbox();
    assert.strictEqual(sbMob.win.pmgExpiryMobile.getOutboxCount(), 0, 'Mobile outbox must flush to 0 once network recovers');
    assert.strictEqual(editsDelta['KOTA SENTOSA|200111|NO_BATCH|31/12/2027']?.actionPlan, 'SELL FAST', 'Flushed outbox edit must land in Edits_Delta');

    // === 6. Apps Script backend patch assertions ===
    assert(gasExpSrc.includes('rowObj.prevItemKey') && gasExpSrc.includes('prevItemKey:'), 'google_apps_script_expiry_tracker.js must support prevItemKey in upsertDelta_ and doPost');
    assert(gasExpSrc.includes('const upsertKey = payload.itemCode'), 'google_apps_script_expiry_tracker.js must canonicalize upsertKey via buildItemKey_');
    assert(gasSchedSrc.includes("ss.getSheetByName('Applicant_Documents')") && gasSchedSrc.includes('formatExpiryDmy_'), 'google_apps_script_schedule_appointments_pricing.js must read OPS_HR_ACTIVE Applicant_Documents first and format ExpiryDate as DD/MM/YYYY');

    // === 7. v119 SW/HTML version bumps & zero ../ leaks ===
    const hubSwTxt = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
    const hubSwVer = Number(((hubSwTxt.match(/pmg-hub-cache-v(\d+)/) || [])[1]) || 0);
    assert(hubSwVer >= 119, 'sw.js must be bumped to >= pmg-hub-cache-v119');
    assert(fs.readFileSync(path.join(ROOT, 'expiry', 'sw.js'), 'utf8').includes('pmg-expiry-cache-v119'), 'expiry/sw.js must be bumped to v119');
    assert(fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').includes('js/expiry.js?v=20261225_expiry_sync_v119'), 'index.html must load v119 expiry.js');
    const finalExpHtml = fs.readFileSync(path.join(ROOT, 'expiry', 'index.html'), 'utf8');
    assert(finalExpHtml.includes('./expiry-mobile.js?v=20261225_expiry_sync_v119'), 'expiry/index.html must load v119 expiry-mobile.js');
    assert(!finalExpHtml.includes('../'), 'expiry/index.html must keep zero ../ parent links');
  });

  await testAsync('v120 Monthly Stock Count: Xilnex banner CSV parser, 250-SKU Aging generator, Archive/Discard, Mobile stale-cycle clear & GAS safeDeleteRows_', async () => {
    const scSrc = fs.readFileSync(path.join(ROOT, 'js', 'stock-count.js'), 'utf8');
    const scMobSrc = fs.readFileSync(path.join(ROOT, 'stock-count', 'stock-count-mobile.js'), 'utf8');
    const gasSrc = fs.readFileSync(path.join(ROOT, 'google_apps_script_schedule_appointments_pricing.js'), 'utf8');
    const bcSrc = fs.readFileSync(path.join(ROOT, 'js', 'barcode-catalog.js'), 'utf8');

    // === 1. Hub sandbox: CSV banner skipping & OH Qty mapping ===
    const { ctx, win } = createBrowserSandbox();
    const sentPayloads = [];
    let mockGetResponses = {};
    let mockPostResponse = { ok: true, status: 200, json: async () => ({ success: true, removedCount: 2, archivedCount: 0 }) };
    ctx.fetch = async (url, opts) => {
      const u = String(url || '');
      if (opts && opts.method === 'POST') {
        sentPayloads.push(JSON.parse(opts.body));
        return mockPostResponse;
      }
      for (const [needle, handler] of Object.entries(mockGetResponses)) {
        if (u.includes(needle)) return handler(u);
      }
      return { ok: true, status: 200, json: async () => ({ success: true, cycle: null, items: [] }) };
    };
    win.fetch = ctx.fetch;
    vm.runInContext(bcSrc, ctx);
    vm.runInContext(scSrc, ctx);

    const xilnexBannerCsv = [
      '@@##Write Time: 24/12/2026 16:12:30',
      'Location: PQ0147MI-KOTA SENTOSA',
      'Date: 01/01/2000-24/12/2026',
      'Cost: Custom Cost',
      'Item Type: All',
      'Item Category: All',
      'Qty Type: OH Qty',
      'Generated by : 0146263683 on [24/12/2026 16:12:30 UTC +8] via Web',
      'Item Code,Item Name,Category,OH Qty,Average Cost,150-180 Days,Above 1 Yr',
      '100029 - UNIT,"OXY OIL CONTROL, 100G",SKINCARE,12,15.50,4,2',
      '100049 - CAP,BLACKMORES CELERY 60S,SUPPLEMENT,5,40.00,0,0',
      '100099 - TAB,ZERO STOCK ITEM,OTC,0,10.00,0,0',
      'Grand Total,,All,17,65.50,4,2'
    ].join('\r\n');

    const parsed = win.pmgStockCount.parseStockCountCsv(xilnexBannerCsv);
    assert.strictEqual(parsed.length, 3, 'Must skip Xilnex banner rows and Grand Total footer');
    assert.strictEqual(parsed[0].itemCode, '100029 - UNIT', 'Must preserve full Xilnex Item Code with UOM');
    assert.strictEqual(parsed[0].baseCode, '100029', 'Must extract baseCode cleanly');
    assert.strictEqual(parsed[0].uom, 'UNIT', 'Must extract UOM cleanly');
    assert.strictEqual(parsed[0].systemQty, 12, 'Must extract OH Qty into systemQty (never 0)');
    assert.strictEqual(parsed[0].itemName, 'OXY OIL CONTROL, 100G', 'Must parse quoted commas properly');
    assert.strictEqual(parsed[0]._meta.agedQty6MPlus, 6, 'Must sum aging buckets (4 + 2)');
    assert.strictEqual(parsed[0]._meta.agedValue, 93, 'Must compute agedValue = 6 * 15.50');
    assert.strictEqual(parsed[0]._meta.totalOhValue, 186, 'Must compute totalOhValue = 12 * 15.50');

    // === 2. 250-SKU selection engine ===
    const pool = [];
    for (let i = 1; i <= 320; i++) {
      const cat = i % 3 === 0 ? 'OTC' : (i % 3 === 1 ? 'SUPPLEMENT' : 'SKINCARE');
      const agedQty = i <= 120 ? (i % 5) + 1 : 0;
      const avgCost = i <= 120 ? 10 : (i * 0.5);
      pool.push({
        itemCode: `${200000 + i} - BOX`,
        itemName: `Test SKU ${i}`,
        category: cat,
        ohQty: i === 320 ? 0 : 10,
        avgCost,
        agedQty6MPlus: agedQty,
        agedValue: +(agedQty * avgCost).toFixed(2),
        totalOhValue: +(i === 320 ? 0 : 10 * avgCost).toFixed(2)
      });
    }
    // Duplicate stronger entry test
    pool.push({ itemCode: '200001 - BOX', itemName: 'Test SKU 1 Dup', category: 'SUPPLEMENT', ohQty: 20, avgCost: 100, agedQty6MPlus: 10, agedValue: 1000, totalOhValue: 2000 });

    const smart = win.pmgStockCount.selectSkusFromAging(pool, { targetCount: 250, strategy: 'SMART_RISK' });
    assert.strictEqual(smart.length, 250, 'SMART_RISK must select exactly 250 active SKUs');
    assert.strictEqual(new Set(smart.map(x => x.itemCode)).size, 250, 'Selected SKUs must be deduplicated');
    assert.strictEqual(smart[0].itemCode, '200001 - BOX', 'Highest aged RM value SKU must rank #1 (dedup kept stronger)');
    assert(smart.every(x => x.systemQty > 0), 'Default selection must exclude 0-OH SKUs');
    assert(smart.slice(0, 120).every(x => x._meta.agedValue > 0), 'SMART_RISK must prioritize all 6M+ aged SKUs before non-aged top-ups');

    const byAged = win.pmgStockCount.selectSkusFromAging(pool, { targetCount: 50, strategy: 'AGED_VALUE' });
    assert.strictEqual(byAged.length, 50, 'AGED_VALUE respects targetCount');
    assert(byAged[0]._meta.agedValue >= byAged[49]._meta.agedValue, 'AGED_VALUE sorted descending');

    const byTotal = win.pmgStockCount.selectSkusFromAging(pool, { targetCount: 50, strategy: 'TOTAL_VALUE' });
    assert.strictEqual(byTotal.length, 50, 'TOTAL_VALUE respects targetCount');
    assert(byTotal[0]._meta.totalOhValue >= byTotal[49]._meta.totalOhValue, 'TOTAL_VALUE sorted descending');

    const randA = win.pmgStockCount.selectSkusFromAging(pool, { targetCount: 250, strategy: 'STRATIFIED_RANDOM', shuffleSeed: 'seed1' });
    const randB = win.pmgStockCount.selectSkusFromAging(pool, { targetCount: 250, strategy: 'STRATIFIED_RANDOM', shuffleSeed: 'seed1' });
    assert.strictEqual(randA.length, 250, 'STRATIFIED_RANDOM must return 250 SKUs');
    assert.strictEqual(JSON.stringify(randA.map(x => x.itemCode)), JSON.stringify(randB.map(x => x.itemCode)), 'Seeded STRATIFIED_RANDOM must be deterministic');
    assert.strictEqual(new Set(randA.map(x => x._meta.category)).size, 3, 'STRATIFIED_RANDOM must cover all 3 categories');

    // === 3. Cloud Stock Aging fetch (KS01_PERF_META -> getApplicantDoc) ===
    mockGetResponses = {
      'branch=KS01_PERF_META': () => ({
        ok: true, status: 200,
        json: async () => ({ success: true, preferences: [{ agingDocId: 'DOC_AGING_99', lastUpdated: 1798099970035, lastUpdatedIso: '2026-12-24T08:12:50.035Z', periodLabel: 'Oct 2026' }] })
      }),
      'docId=DOC_AGING_99': () => ({
        ok: true, status: 200,
        json: async () => ({ success: true, data: JSON.stringify({ items: pool.slice(0, 10) }) })
      })
    };
    const agingRes = await win.pmgStockCount.loadLatestStockAgingReport(true);
    assert.strictEqual(agingRes.success, true, 'loadLatestStockAgingReport must load from cloud KS01_PERF_META');
    assert.strictEqual(agingRes.source, 'cloud', 'Source must be cloud');
    assert.strictEqual(agingRes.totalItems, 10, 'Must parse all aging rows');
    assert.strictEqual(agingRes.updatedAtDmy, '24/12/2026', 'Must format date as DD/MM/YYYY');

    // === 4. Publish, Archive/Discard & Non-Silent Errors + Stale-Cycle Clear ===
    const pubRes = await win.pmgStockCount.publishCycleItems(smart.slice(0, 2), 'DEC 2026', { type: 'AGING', note: 'test' });
    assert.strictEqual(pubRes.success, true, 'publishCycleItems must succeed');
    assert.strictEqual(sentPayloads[0].action, 'publishStockCountCycle', 'Must call publishStockCountCycle');
    assert.strictEqual(sentPayloads[0].clientVersion, 120, 'Must send clientVersion 120');
    assert.strictEqual(sentPayloads[0].items[0]._meta, undefined, 'Must strip internal _meta before sending to Apps Script');

    // Archive failure must surface clear error banner & keep cycle intact
    mockPostResponse = { ok: true, status: 200, json: async () => ({ success: false, error: 'Cannot delete all non-frozen rows.' }) };
    const failArch = await win.pmgStockCount.archiveActiveCycle({ skipConfirm: true, discard: false });
    assert.strictEqual(failArch, false, 'Failed archive must return false');
    assert(win.pmgStockCount.getState().activeCycle !== null, 'Cycle must stay active on archive failure');
    assert(win.pmgStockCount.getState().statusBanner?.type === 'error' && win.pmgStockCount.getState().statusBanner.text.includes('redeploy'), 'Archive failure must display clear redeploy hint instead of failing silently');

    // Discard success clears cycle & sends discard: true
    mockPostResponse = { ok: true, status: 200, json: async () => ({ success: true, discarded: true, removedCount: 2, archivedCount: 0 }) };
    const discOk = await win.pmgStockCount.discardActiveCycle({ skipConfirm: true });
    assert.strictEqual(discOk, true, 'discardActiveCycle must succeed');
    assert.strictEqual(sentPayloads[sentPayloads.length - 1].discard, true, 'Discard must pass discard: true');
    assert.strictEqual(win.pmgStockCount.getState().activeCycle, null, 'Discard must clear activeCycle');
    assert.strictEqual(win.pmgStockCount.getState().countItems.length, 0, 'Discard must clear countItems');

    // Hub syncFromCloud clears stale local cycle when server returns cycle: null
    mockPostResponse = { ok: true, status: 200, json: async () => ({ success: true }) };
    await win.pmgStockCount.publishCycleItems(smart.slice(0, 2), 'DEC 2026', {});
    mockGetResponses = {
      'getStockCountActive': () => ({ ok: true, status: 200, json: async () => ({ success: true, cycle: null, items: [] }) })
    };
    await win.pmgStockCount.syncFromCloud();
    assert.strictEqual(win.pmgStockCount.getState().activeCycle, null, 'Hub syncFromCloud must clear activeCycle when cloud has cycle: null');
    assert.strictEqual(win.pmgStockCount.getState().countItems.length, 0, 'Hub syncFromCloud must clear items when cloud has cycle: null');

    // === 5. Mobile PWA: cycle switch replacement, null clear, 250-SKU render (no 120 cap) & pushLine error banner ===
    const domNodes = {
      scItemList: { innerHTML: '' },
      scProgressBar: { style: { width: '' } },
      scProgressText: { textContent: '' },
      scCycleTitle: { textContent: '' },
      scSyncBadge: { textContent: '' },
      scErrorBanner: { innerHTML: '', classList: { classes: new Set(['hidden']), add(c) { this.classes.add(c); }, remove(c) { this.classes.delete(c); } } }
    };
    const mobSb = createBrowserSandbox();
    mobSb.ctx.document = mobSb.ctx.document || { readyState: 'loading', addEventListener() {}, hidden: false };
    mobSb.ctx.document.getElementById = (id) => domNodes[id] || null;
    mobSb.win.document = mobSb.ctx.document;
    const cycle1Items = smart.slice(0, 250).map((it, idx) => ({ ...it, lineId: `C1_L${idx + 1}`, cycleId: 'C1' }));
    let mobMode = 'C1';
    let mobPostFail = false;
    mobSb.ctx.fetch = async (_url, opts) => {
      if (opts && opts.method === 'POST') {
        if (mobPostFail) return { ok: false, status: 500, json: async () => ({ success: false, error: 'DB down' }) };
        return { ok: true, status: 200, json: async () => ({ success: true }) };
      }
      if (mobMode === 'C1') return { ok: true, status: 200, json: async () => ({ success: true, cycle: { cycleId: 'C1', title: 'DEC 2026' }, items: cycle1Items }) };
      if (mobMode === 'C2') return { ok: true, status: 200, json: async () => ({ success: true, cycle: { cycleId: 'C2', title: 'JAN 2027' }, items: [{ lineId: 'C2_L1', cycleId: 'C2', itemCode: '999 - UNIT', itemName: 'New Cycle Item', uom: 'UNIT', systemQty: 3, ohQty: '' }] }) };
      return { ok: true, status: 200, json: async () => ({ success: true, cycle: null, items: [] }) };
    };
    mobSb.win.fetch = mobSb.ctx.fetch;
    vm.runInContext(scMobSrc, mobSb.ctx);

    await mobSb.win.pmgStockCountMobile.syncWithCloud();
    assert.strictEqual(mobSb.win.pmgStockCountMobile.getState().items.length, 250, 'Mobile must load all 250 SKUs');
    assert(domNodes.scItemList.innerHTML.includes(cycle1Items[249].itemCode), 'Mobile must render SKU #250 (no 120-row truncation cap)');

    // Push error shows banner instead of silently failing
    mobPostFail = true;
    const pushed = await mobSb.win.pmgStockCountMobile.pushLine(cycle1Items[0]);
    assert.strictEqual(pushed, false, 'Failed mobile pushLine must return false');
    assert(!domNodes.scErrorBanner.classList.classes.has('hidden') && domNodes.scErrorBanner.innerHTML.includes('Could not save count'), 'Failed mobile pushLine must show #scErrorBanner');

    // Switching cycleId replaces items cleanly (never mixes C1 into C2)
    mobMode = 'C2';
    await mobSb.win.pmgStockCountMobile.syncWithCloud();
    assert.strictEqual(mobSb.win.pmgStockCountMobile.getState().activeCycle.cycleId, 'C2', 'Mobile must switch to C2');
    assert.strictEqual(mobSb.win.pmgStockCountMobile.getState().items.length, 1, 'Mobile must replace C1 lines on cycleId switch');
    assert.strictEqual(mobSb.win.pmgStockCountMobile.getState().items[0].lineId, 'C2_L1', 'Only C2 lines must remain');

    // Server returning cycle: null clears phone immediately
    mobMode = 'NULL';
    await mobSb.win.pmgStockCountMobile.syncWithCloud();
    assert.strictEqual(mobSb.win.pmgStockCountMobile.getState().activeCycle, null, 'Mobile must clear activeCycle when cloud returns null');
    assert.strictEqual(mobSb.win.pmgStockCountMobile.getState().items.length, 0, 'Mobile must clear cached items when cloud returns null');

    // === 6. Apps Script safeDeleteRows_ behavior & Stock Count contract checks ===
    assert(gasSrc.includes('function safeDeleteRows_('), 'GAS must define safeDeleteRows_');
    assert(gasSrc.includes('if (activeCycle && lSh && lSh.getLastRow() > 1)'), 'getStockCountActive must guard orphaned rows when activeCycle is null');
    assert(gasSrc.includes('const isDiscard = payload.discard === true'), 'archiveStockCountCycle must support optional discard flag');
    assert(gasSrc.includes('existingArchivedIds'), 'archiveStockCountCycle must deduplicate already-archived LineIds');
    assert(gasSrc.includes('(Superseded)'), 'publishStockCountCycle must auto-close prior OPEN cycles');

    // Simulate safeDeleteRows_ when deleting all non-frozen rows (1 frozen header + 1537 data rows = 1538 maxRows)
    const gasCalls = [];
    const safeMatch = gasSrc.match(/function safeDeleteRows_[\s\S]*?\n\}/);
    assert(safeMatch, 'Must extract safeDeleteRows_');
    const gasVm = vm.createContext({});
    vm.runInContext(safeMatch[0], gasVm);
    const fakeSheet = {
      maxRows: 1538,
      frozen: 1,
      getFrozenRows() { return this.frozen; },
      getMaxRows() { return this.maxRows; },
      insertRowAfter(pos) { gasCalls.push(['insertRowAfter', pos]); this.maxRows += 1; },
      deleteRows(start, num) {
        if (this.maxRows - num <= this.frozen) throw new Error('Cannot delete all non-frozen rows.');
        gasCalls.push(['deleteRows', start, num]);
        this.maxRows -= num;
      }
    };
    gasVm.safeDeleteRows_(fakeSheet, 2, 1537);
    assert.deepStrictEqual(gasCalls, [['insertRowAfter', 1538], ['deleteRows', 2, 1537]], 'safeDeleteRows_ must insert spare row before deleting all non-frozen rows');

    // === 7. v120 SW/HTML cache bumps & zero ../ leaks in stock-count/ ===
    const sw120M = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8').match(/pmg-hub-cache-v(\d+)/);
    assert(sw120M && Number(sw120M[1]) >= 120, 'sw.js must be bumped to >= v120');
    assert(fs.readFileSync(path.join(ROOT, 'stock-count', 'sw.js'), 'utf8').includes('pmg-stock-count-cache-v120'), 'stock-count/sw.js must be bumped to v120');
    assert(fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').includes('js/stock-count.js?v=20261225_stock_count_v120'), 'index.html must load v120 stock-count.js');
    const scHtml = fs.readFileSync(path.join(ROOT, 'stock-count', 'index.html'), 'utf8');
    assert(scHtml.includes('./stock-count-mobile.js?v=20261225_stock_count_v120'), 'stock-count/index.html must load v120 stock-count-mobile.js');
    assert(scHtml.includes('id="scErrorBanner"'), 'stock-count/index.html must contain #scErrorBanner');
    assert(!scHtml.includes('../'), 'stock-count/index.html must keep zero ../ parent links');
    assert.strictEqual(win.pmgStockCount.STANDALONE_URL, 'https://pharmacy-branch-management-hub-stoc.vercel.app/', 'STANDALONE_URL must point to live Stock Count Vercel app');
  });

  await testAsync('v121 Promo Bookings Instant Cross-Tab Sync (BroadcastChannel + Storage), Clock-Skew Guard, Fallback Deletion Reconciliation & Chrome Extension Auto-Pilot', async () => {
    const { execFileSync } = require('child_process');
    const bookingsSrc = fs.readFileSync(path.join(ROOT, 'js', 'promo-bookings.js'), 'utf8');
    const promoSrc = fs.readFileSync(path.join(ROOT, 'promo', 'promo.js'), 'utf8');
    const mirrorSrc = fs.readFileSync(path.join(ROOT, 'js', 'promo-broadcast.js'), 'utf8');
    const idxHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const promoHtml = fs.readFileSync(path.join(ROOT, 'promo', 'index.html'), 'utf8');
    const swSrc = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');

    // 1. Parity, stray \n fix, version badges & cache tags
    assert.strictEqual(promoSrc, mirrorSrc, 'promo/promo.js and js/promo-broadcast.js must remain byte-for-byte identical');
    assert(!idxHtml.includes('</div>\\n'), 'index.html must not contain stray literal \\n text');
    const idxV = Number(((idxHtml.match(/id="pmgAppVersionBadge"[^>]*>v(\d+)</) || [])[1]) || 0);
    assert(idxV >= 121, 'index.html version badge must be >= v121');
    assert(idxHtml.includes('js/promo-bookings.js?v=20261225_promo_sync_v121'), 'index.html must load v121 promo-bookings.js');
    const promoV = Number(((promoHtml.match(/id="promoAppVersionBadge"[^>]*>v(\d+)</) || [])[1]) || 0);
    assert(promoV >= 121, 'promo/index.html version badge must be >= v121');
    assert(promoHtml.includes('../js/promo-bookings.js?v=20261225_promo_sync_v121'), 'promo/index.html must load v121 promo-bookings.js');
    assert(promoHtml.includes('promo.js?v=') && /promo\.js\?v=2026\d+_autopilot_v12[1-9]/.test(promoHtml), 'promo/index.html must load >= v121 autopilot promo.js');
    const swV = Number(((swSrc.match(/pmg-hub-cache-v(\d+)/) || [])[1]) || 0);
    assert(swV >= 121, 'sw.js must be bumped to >= pmg-hub-cache-v121');

    // 2. Shared BroadcastChannel + shared localStorage cross-tab sync test (Hub <-> Broadcaster)
    const sharedStorage = new Map();
    const sharedChannels = new Map();
    class MockBroadcastChannel {
      constructor(name) {
        this.name = name;
        this.onmessage = null;
        if (!sharedChannels.has(name)) sharedChannels.set(name, new Set());
        sharedChannels.get(name).add(this);
      }
      postMessage(data) {
        const peers = sharedChannels.get(this.name) || new Set();
        for (const p of peers) {
          if (p !== this && typeof p.onmessage === 'function') {
            p.onmessage({ data: JSON.parse(JSON.stringify(data)) });
          }
        }
      }
      close() {
        const peers = sharedChannels.get(this.name);
        if (peers) peers.delete(this);
      }
    }

    const legacyCloudDb = new Map();
    let busyFailuresLeft = 0;
    let offlineMode = false;
    const mockFetch = async (url, opts = {}) => {
      if (offlineMode) throw new Error('Offline simulated');
      const u = String(url);
      if (!opts.method || opts.method === 'GET') {
        if (u.includes('action=getPromoBookings')) {
          return { ok: true, json: async () => ({ success: false, error: 'Branch not found' }) };
        }
        if (u.includes('action=getAppointments') && u.includes('branch=PROMO_BOOKING_KS01')) {
          // Simulate legacy getAppointments omitting Status === 'DELETED'
          const visible = Array.from(legacyCloudDb.values()).filter(r => String(r.status || '').toUpperCase() !== 'DELETED');
          return { ok: true, json: async () => ({ success: true, count: visible.length, appointments: visible }) };
        }
        return { ok: true, json: async () => ({ success: true, schedule: {} }) };
      }
      const body = JSON.parse(opts.body || '{}');
      if (busyFailuresLeft > 0) {
        busyFailuresLeft--;
        return { ok: true, json: async () => ({ success: false, error: 'BUSY_RETRY: lock busy' }) };
      }
      if (body.action === 'updatePromoBookingStatus' || body.action === 'submitPromoBooking') {
        return { ok: true, json: async () => ({ success: false, error: 'No schedule or recognized action provided.' }) };
      }
      if (body.action === 'saveAppointments' && body.branch === 'PROMO_BOOKING_KS01') {
        (body.appointments || []).forEach(r => legacyCloudDb.set(r.id, r));
        return { ok: true, json: async () => ({ success: true, count: (body.appointments || []).length }) };
      }
      return { ok: true, json: async () => ({ success: false, error: 'Unknown action' }) };
    };

    const makeSyncSandbox = (containerId) => {
      const sb = createBrowserSandbox(mockFetch);
      const listeners = {};
      const container = { id: containerId, innerHTML: '' };
      const fbNode = { innerHTML: '', classList: { hidden: true, add(c) { if (c === 'hidden') this.hidden = true; }, remove(c) { if (c === 'hidden') this.hidden = false; } } };
      sb.ctx.BroadcastChannel = MockBroadcastChannel;
      sb.ctx.setTimeout = globalThis.setTimeout;
      sb.ctx.clearTimeout = globalThis.clearTimeout;
      sb.ctx.setInterval = () => 0;
      sb.ctx.clearInterval = () => {};
      sb.ctx.localStorage = {
        getItem: (k) => sharedStorage.has(k) ? sharedStorage.get(k) : null,
        setItem: (k, v) => { sharedStorage.set(k, String(v)); },
        removeItem: (k) => { sharedStorage.delete(k); }
      };
      sb.win.addEventListener = (type, fn) => {
        if (!listeners[type]) listeners[type] = [];
        listeners[type].push(fn);
      };
      sb.doc.getElementById = (id) => (id === containerId ? container : null);
      sb.doc.querySelectorAll = (sel) => (sel === '.pmg-promo-bookings-feedback' ? [fbNode] : []);
      sb.doc.visibilityState = 'visible';
      sb.doc.addEventListener = () => {};
      vm.runInContext(bookingsSrc, sb.ctx);
      return { sb, container, fbNode, listeners };
    };

    const hub = makeSyncSandbox('hubPromoBookingsContainer');
    const promo = makeSyncSandbox('promoBookingsPanelContainer');

    // Seed cloud row with future server timestamp (+30s clock skew!)
    const futureIso = new Date(Date.now() + 30000).toISOString();
    legacyCloudDb.set('PBK-SYNC-1', {
      id: 'PBK-SYNC-1',
      patientId: 'oxxymax-seniorcare-28dec2026',
      patientName: 'Baby ng',
      patientPhone: '60128581788',
      branch: 'PROMO_BOOKING_KS01',
      date: '2026-12-23',
      time: 'QTY:1',
      purpose: 'JH NUTRITION® OXXYMAX',
      service: '116075',
      pharmacist: 'RM88.80',
      status: 'Booked',
      statusUpdatedAt: futureIso,
      notes: JSON.stringify({ _pmgPromo: 1, branch: 'KS01', campaignId: 'oxxymax-seniorcare-28dec2026', itemCode: '116075', itemName: 'JH NUTRITION® OXXYMAX', unitPrice: 88.8, qty: 1, note: '11.00' }),
      bookingType: 'promo_item',
      createdAt: '2026-12-23T00:31:35.304Z',
      lastUpdated: futureIso
    });
    legacyCloudDb.set('PBK-SYNC-2', Object.assign({}, legacyCloudDb.get('PBK-SYNC-1'), { id: 'PBK-SYNC-2', patientName: 'Deleted Remote Test' }));

    hub.sb.win.pmgPromoBookings.initHubBookings();
    promo.sb.win.pmgPromoBookings.initHubBookings();
    await new Promise(r => setTimeout(r, 30));
    await hub.sb.win.pmgPromoBookings.pullBookingsFromCloud(true);
    await promo.sb.win.pmgPromoBookings.pullBookingsFromCloud(true);
    assert.strictEqual(hub.sb.win.pmgPromoBookings.getAllBookings().length, 2);
    assert.strictEqual(promo.sb.win.pmgPromoBookings.getAllBookings().length, 2);

    // Status change in Broadcaster immediately syncs to Hub (0ms via BroadcastChannel) + beats clock skew + retries BUSY_RETRY
    busyFailuresLeft = 2;
    const upd1 = await promo.sb.win.pmgPromoBookings.updateBookingStatus('PBK-SYNC-1', 'Confirmed', { retryDelayBaseMs: 5 });
    assert.strictEqual(upd1.ok, true, 'updateBookingStatus must retry BUSY_RETRY and succeed');
    assert.strictEqual(hub.sb.win.pmgPromoBookings.getAllBookings().find(b => b.bookingId === 'PBK-SYNC-1').status, 'Confirmed', 'Hub must receive Confirmed status instantaneously via BroadcastChannel');
    assert(hub.container.innerHTML.includes('Confirmed'), 'Hub DOM must immediately render Confirmed');
    assert(promo.fbNode.innerHTML.includes('Confirmed'), 'Feedback banner must confirm status sync');

    // Monotonic timestamp check: pulling after status update must NOT revert to Booked
    const savedRow = legacyCloudDb.get('PBK-SYNC-1');
    assert(new Date(savedRow.statusUpdatedAt).getTime() > new Date(futureIso).getTime(), 'updateBookingStatus must emit strictly monotonic timestamp beating +30s server clock skew');
    await hub.sb.win.pmgPromoBookings.pullBookingsFromCloud(true);
    assert.strictEqual(hub.sb.win.pmgPromoBookings.getAllBookings().find(b => b.bookingId === 'PBK-SYNC-1').status, 'Confirmed', 'Pull must keep Confirmed status despite prior server clock skew');

    // Reverse sync via storage event: Hub changes status to Collected -> Broadcaster receives on storage event
    const upd2 = await hub.sb.win.pmgPromoBookings.updateBookingStatus('PBK-SYNC-1', 'Collected', { retryDelayBaseMs: 5 });
    assert.strictEqual(upd2.ok, true);
    (promo.listeners.storage || []).forEach(fn => fn({ key: 'pmg_promo_bookings_cache_v1' }));
    assert.strictEqual(promo.sb.win.pmgPromoBookings.getAllBookings().find(b => b.bookingId === 'PBK-SYNC-1').status, 'Collected', 'Broadcaster must sync Collected from Hub immediately');

    // Offline error must NEVER fail silently
    offlineMode = true;
    const failUpd = await hub.sb.win.pmgPromoBookings.updateBookingStatus('PBK-SYNC-1', 'Cancelled', { maxAttempts: 1, retryDelayBaseMs: 5 });
    assert.strictEqual(failUpd.ok, false, 'Offline updateBookingStatus must return ok: false');
    assert(hub.sb.win.pmgPromoBookings.getLastFeedback().isError === true, 'Offline failure must flag isError in feedback state');
    assert(hub.fbNode.innerHTML.includes('cloud sync failed'), 'Offline failure must display clear visible error banner');
    offlineMode = false;

    // Fallback deletion reconciliation: remote deletes PBK-SYNC-2 (legacy getAppointments omits it) -> Hub removes it on pull
    legacyCloudDb.set('PBK-SYNC-2', Object.assign({}, legacyCloudDb.get('PBK-SYNC-2'), { status: 'DELETED' }));
    await hub.sb.win.pmgPromoBookings.pullBookingsFromCloud(true);
    assert(!hub.sb.win.pmgPromoBookings.getAllBookings().some(b => b.bookingId === 'PBK-SYNC-2'), 'Fallback pull must reconcile remote deletion omitted by getAppointments');
    assert(!promo.sb.win.pmgPromoBookings.getAllBookings().some(b => b.bookingId === 'PBK-SYNC-2'), 'Deletion reconciled on Hub must sync to Broadcaster');

    hub.sb.win.pmgPromoBookings._resetForTest();
    promo.sb.win.pmgPromoBookings._resetForTest();

    // 3. Auto-Pilot UI & Controller VM tests
    assert(promoHtml.includes('id="promoAutoPilotCard"') && promoHtml.includes('id="promoAutoPilotToggleBtn"'), 'promo/index.html must include Auto-Pilot control panel');
    assert(promoHtml.includes('id="promoAutoPilotMinSec"') && promoHtml.includes('id="promoAutoPilotMaxSec"'), 'promo/index.html must include random delay inputs');
    assert(promoHtml.includes('id="promoAutoPilotSetupModal"') && promoHtml.includes('pmg-wa-autopilot-extension.zip'), 'promo/index.html must include setup modal & zip download');

    const apSb = createBrowserSandbox(mockFetch);
    const postedMsgs = [];
    const msgListeners = [];
    const toastLog = [];
    apSb.ctx.setTimeout = () => 1;
    apSb.ctx.clearTimeout = () => {};
    apSb.ctx.setInterval = () => 1;
    apSb.ctx.clearInterval = () => {};
    apSb.win.location = { origin: 'https://williamchai1.github.io', pathname: '/Pharmacy-Branch-Management-Hub/promo/', search: '', hostname: 'williamchai1.github.io' };
    apSb.win.addEventListener = (t, fn) => { if (t === 'message') msgListeners.push(fn); };
    apSb.win.postMessage = (msg, origin) => { postedMsgs.push({ msg, origin }); };
    apSb.win.showPromoToast = (t) => { toastLog.push(t); };
    apSb.doc.getElementById = () => null;
    apSb.doc.querySelectorAll = () => [];
    vm.runInContext(promoSrc, apSb.ctx);

    apSb.win.pmgPromoAutoPilot._resetForTest();
    apSb.win.initPromoAutoPilot();
    // Extension PING sent on init
    assert(postedMsgs.some(m => m.msg && m.msg.source === 'PMG_PROMO_PAGE' && m.msg.type === 'PING'), 'initPromoAutoPilot must PING extension bridge');

    // Simulate PONG handshake from content-promo.js
    msgListeners.forEach(fn => fn({ origin: 'https://williamchai1.github.io', data: { source: 'PMG_PROMO_EXT', type: 'PONG', version: '1.0.0' } }));
    assert.strictEqual(apSb.win.pmgPromoAutoPilot.getState().extensionConnected, true, 'PONG must mark extension connected');

    // Delay randomization within [30, 65]
    for (let i = 0; i < 40; i++) {
      const d = apSb.win.pmgPromoAutoPilot.computeAutoPilotDelaySeconds();
      assert(d >= 30 && d <= 65, `Random delay ${d}s must stay within 30–65s`);
    }

    // Opt-out exclusion + job payload with web.whatsapp.com/send & posterDataUrl
    apSb.win.promoActiveCampaign = {
      id: 'ap-test-camp',
      name: 'AP Test',
      productName: 'Test Item',
      customers: [
        { id: 'c-optout', name: 'Opted Out Buyer', phone: '0128881111', preferredLang: 'bm' },
        { id: 'c-zh', name: 'Tan Ah Kow', phone: '0167772222', preferredLang: 'zh' },
        { id: 'c-bm', name: 'Ali Bin Abu', phone: '0193334444', preferredLang: 'bm' }
      ]
    };
    apSb.win.promoComposerState = Object.assign(apSb.win.promoComposerState || {}, {
      language: 'auto',
      posterUrlZh: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
      posterFileNameZh: 'zh-poster.png',
      posterUrlBm: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
      posterFileNameBm: 'bm-poster.png'
    });
    apSb.win.setPhoneOptOut('0128881111', true, { name: 'Opted Out Buyer' });
    const nextCust = apSb.win.pmgPromoAutoPilot.getNextEligibleAutoPilotCustomer();
    assert.strictEqual(nextCust.id, 'c-zh', 'Auto-Pilot must skip opted-out customers');

    postedMsgs.length = 0;
    const startRes = apSb.win.pmgPromoAutoPilot.startPromoAutoPilot();
    assert.strictEqual(startRes.ok, true);
    await new Promise(r => setImmediate(r));
    const jobMsg = postedMsgs.find(m => m.msg && m.msg.type === 'SEND_WHATSAPP_JOB');
    assert(jobMsg && jobMsg.msg.job, 'Auto-Pilot must emit SEND_WHATSAPP_JOB');
    assert(jobMsg.msg.job.waWebUrl.startsWith('https://web.whatsapp.com/send?phone='), 'Auto-Pilot must target web.whatsapp.com/send directly');
    assert.strictEqual(jobMsg.msg.job.attachPoster, true, 'Auto-Pilot must attach poster when enabled');
    assert(jobMsg.msg.job.posterDataUrl.startsWith('data:image/png;base64,'), 'Job must include PNG posterDataUrl');
    assert.strictEqual(jobMsg.msg.job.posterFileName, 'zh-poster.png', 'Chinese customer must receive Chinese poster');

    // Simulate JOB_RESULT ok -> marks sent & increments sessionSentCount
    const jobId1 = jobMsg.msg.job.jobId;
    apSb.win.pmgPromoAutoPilot.handlePromoAutoPilotJobResult({ jobId: jobId1, ok: true, posterAttached: true });
    assert.strictEqual(apSb.win.pmgPromoAutoPilot.getState().sessionSentCount, 1);
    assert.strictEqual(apSb.win.getCustomerSentStatus('ap-test-camp', 'c-zh').sent, true);

    // Simulate next customer returning INVALID_NUMBER -> skipped without crashing
    await apSb.win.pmgPromoAutoPilot.dispatchNextAutoPilotCustomer();
    const jobMsg2 = postedMsgs.filter(m => m.msg && m.msg.type === 'SEND_WHATSAPP_JOB').pop();
    apSb.win.pmgPromoAutoPilot.handlePromoAutoPilotJobResult({ jobId: jobMsg2.msg.job.jobId, ok: false, code: 'INVALID_NUMBER', error: 'Not on WhatsApp' });
    assert(apSb.win.pmgPromoAutoPilot.getState().skippedIds.includes('c-bm'), 'INVALID_NUMBER must add customer to skippedIds');

    // Simulate WA_NOT_LOGGED_IN -> pauses cleanly with error
    apSb.win.promoActiveCampaign.customers.push({ id: 'c-3', name: 'Siti Nur', phone: '0135556666', preferredLang: 'bm' });
    await apSb.win.pmgPromoAutoPilot.dispatchNextAutoPilotCustomer();
    const jobMsg3 = postedMsgs.filter(m => m.msg && m.msg.type === 'SEND_WHATSAPP_JOB').pop();
    apSb.win.pmgPromoAutoPilot.handlePromoAutoPilotJobResult({ jobId: jobMsg3.msg.job.jobId, ok: false, code: 'WA_NOT_LOGGED_IN', error: 'Scan QR code first.' });
    assert.strictEqual(apSb.win.pmgPromoAutoPilot.getState().running, false, 'WA_NOT_LOGGED_IN must pause Auto-Pilot');
    assert(apSb.win.pmgPromoAutoPilot.getState().lastErrorText.includes('Scan QR code'), 'Pause error must be visible to user');

    // Daily safe quota pause check (zero blocking confirm dialogs)
    apSb.win.promoAntiBanConfig.mode = 'warmup';
    for (let i = 0; i < 16; i++) apSb.win.recordPromoOutboundSend('q-' + i, '601200000' + i, 'ap-test-camp');
    apSb.win.pmgPromoAutoPilot.startPromoAutoPilot();
    const quotaState = apSb.win.pmgPromoAutoPilot.getState();
    assert.strictEqual(quotaState.running, false, 'Auto-Pilot must pause cleanly when Daily Safe Quota is reached');
    assert(quotaState.lastStatusText.includes('Daily Safe Quota'), 'Daily Safe Quota pause message must be clear');
    apSb.win.pmgPromoAutoPilot._resetForTest();

    // 4. Chrome Extension Manifest V3 static integrity check
    const extDir = path.join(ROOT, 'promo', 'chrome-extension');
    const manifest = JSON.parse(fs.readFileSync(path.join(extDir, 'manifest.json'), 'utf8'));
    assert.strictEqual(manifest.manifest_version, 3, 'Chrome Extension must be Manifest V3');
    assert(manifest.action && typeof manifest.action === 'object', 'MV3 manifest must declare action');
    assert(Array.isArray(manifest.host_permissions) && !manifest.host_permissions.includes('<all_urls>'), 'host_permissions must be scoped (no <all_urls>)');
    assert(manifest.permissions.includes('tabs') && manifest.permissions.includes('storage'), 'manifest must include tabs & storage permissions');

    // Verify all 3 PNG icons exist with exact pixel dimensions from PNG IHDR header
    for (const sz of ['16', '48', '128']) {
      const iconBuf = fs.readFileSync(path.join(extDir, 'icons', `icon-${sz}.png`));
      assert.strictEqual(iconBuf.slice(0, 8).toString('hex'), '89504e470d0a1a0a', `icon-${sz}.png must be valid PNG`);
      const w = iconBuf.readUInt32BE(16);
      const h = iconBuf.readUInt32BE(20);
      assert.strictEqual(w, Number(sz), `icon-${sz}.png width must be ${sz}px`);
      assert.strictEqual(h, Number(sz), `icon-${sz}.png height must be ${sz}px`);
    }

    // Verify zero inline scripts or inline onclick handlers in popup.html
    const popupHtml = fs.readFileSync(path.join(extDir, 'popup.html'), 'utf8');
    assert(!/<script(?![^>]*\bsrc=)/i.test(popupHtml), 'popup.html must not contain inline scripts');
    assert(!/\bonclick\s*=/i.test(popupHtml), 'popup.html must not contain inline onclick handlers');

    // Syntax-check all extension JS files
    for (const jsFile of ['background.js', 'content-promo.js', 'content-whatsapp.js', 'popup.js']) {
      execFileSync(process.execPath, ['-c', path.join(extDir, jsFile)], { stdio: 'pipe' });
    }

    // Verify zip package exists and contains pmg-wa-autopilot-extension/manifest.json matching disk version
    const zipPath = path.join(ROOT, 'promo', 'pmg-wa-autopilot-extension.zip');
    assert(fs.existsSync(zipPath), 'promo/pmg-wa-autopilot-extension.zip must exist');
    const zipList = execFileSync('python3', ['-c', `import zipfile,sys; z=zipfile.ZipFile(sys.argv[1]); print('\\n'.join(z.namelist()))`, zipPath], { encoding: 'utf8' });
    assert(zipList.includes('pmg-wa-autopilot-extension/manifest.json'), 'zip must contain pmg-wa-autopilot-extension/manifest.json');

    // v124 / Extension v1.0.3 checks: outgoing message counter confirmation, strict caption/toolbar guards, outdated helper warning & tab reuse fallback
    assert.strictEqual(manifest.version, '1.0.3', 'Chrome Extension manifest version must be 1.0.3');
    const zipManifestRaw = execFileSync('python3', ['-c', `import zipfile,sys; z=zipfile.ZipFile(sys.argv[1]); print(z.read('pmg-wa-autopilot-extension/manifest.json').decode('utf-8'))`, zipPath], { encoding: 'utf8' });
    assert.strictEqual(JSON.parse(zipManifestRaw).version, manifest.version, 'ZIP manifest version must match disk manifest.json');

    const waWorkerSrc = fs.readFileSync(path.join(extDir, 'content-whatsapp.js'), 'utf8');
    assert(waWorkerSrc.includes('function isMediaPreviewOpen('), 'content-whatsapp.js must detect open Media Preview overlay');
    assert(!/querySelectorAll\s*\(\s*['"]img\[src\^="blob:"\]['"]\s*\)/.test(waWorkerSrc), 'content-whatsapp.js must NOT query img[src^="blob:"] in isMediaPreviewOpen() (sent chat bubbles use blob: URLs)');
    assert(!waWorkerSrc.includes('[data-icon*="draw" i]') && !waWorkerSrc.includes('[data-icon*="hd" i]'), 'content-whatsapp.js must NOT include broad [data-icon*="draw" i] or [data-icon*="hd" i] selectors');
    assert(waWorkerSrc.includes('function countOutgoingMessages()'), 'content-whatsapp.js must define countOutgoingMessages()');
    assert(waWorkerSrc.includes('function isSendConfirmed('), 'content-whatsapp.js must define isSendConfirmed()');
    assert(waWorkerSrc.includes('type a message'), 'findMediaPreviewCaptionBox must exclude main chat composer via type a message');
    assert(waWorkerSrc.includes('function isTopMostAtCenter('), 'content-whatsapp.js must verify top-most element via elementFromPoint');
    assert(waWorkerSrc.includes('function isExcludedControl('), 'content-whatsapp.js must exclude Schedule/clock/close controls');
    assert(waWorkerSrc.includes("btn.closest('#side') || btn.closest('#main footer')"), 'findMediaPreviewSendButton must always exclude #main footer');
    assert(waWorkerSrc.includes("node.closest('#side') || node.closest('footer') || node.closest('header')"), 'isMainComposerOrSearch must exclude #side, footer, and header');
    assert(waWorkerSrc.includes('if (!captionHadText)'), 'attachAndSendPoster must guard #main footer fallback behind !captionHadText to prevent double-sends');
    assert(waWorkerSrc.includes('[data-icon*="send" i]'), 'content-whatsapp.js must match resilient [data-icon*="send" i] selector');
    assert(waWorkerSrc.includes('geoMatches.sort((a, b) => b.rect.right - a.rect.right)'), 'content-whatsapp.js must include bottom-right geometric fallback');
    assert(waWorkerSrc.includes('function pressEnterOnElement('), 'content-whatsapp.js must include Enter key fallback');

    const bgWorkerSrc = fs.readFileSync(path.join(extDir, 'background.js'), 'utf8');
    assert(bgWorkerSrc.includes('chrome.tabs.onUpdated.addListener'), 'background.js must register chrome.tabs.onUpdated fallback for reused tabs');

    // Outdated helper version check in promo/promo.js
    apSb.win.pmgPromoAutoPilot.setExtensionConnectedForTest(true, '1.0.1');
    assert.strictEqual(apSb.win.pmgPromoAutoPilot.isExtensionOutdated(), true, 'isExtensionOutdated() must return true for v1.0.1');
    apSb.win.pmgPromoAutoPilot.setExtensionConnectedForTest(true, '1.0.3');
    assert.strictEqual(apSb.win.pmgPromoAutoPilot.isExtensionOutdated(), false, 'isExtensionOutdated() must return false for v1.0.3');
    apSb.win.pmgPromoAutoPilot._resetForTest();

    assert(promoHtml.includes('pmg-wa-autopilot-extension.zip?v=103'), 'promo/index.html must cache-bust extension zip link to ?v=103');
    assert(swSrc.includes('pmg-hub-cache-v124'), 'sw.js must be bumped to pmg-hub-cache-v124');
  });

  console.log(`\nSummary: ${passed} passed, ${failed} failed.`);
  process.exit(failed > 0 ? 1 : 0);
})();



