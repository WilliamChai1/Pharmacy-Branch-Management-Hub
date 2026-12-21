// js/data.js — PMG Branch Operations & Management Hub
// Static fallback data (used when offline or Google Sheets is unreachable).
// Live data is fetched from Google Sheets on every app load — see GOOGLE_SHEETS_CONFIG below.

'use strict';

// ─── GOOGLE SHEETS CONFIG ─────────────────────────────────────────────────────
//
// ✅ SAFE TO PUBLISH TO WEB (operational data, no passwords):
//    • Staff sheet   → Nickname, EmpNo, EmpName, BranchName
//    • Branches sheet → BranchName, shift start times
//
// 🔴 NEVER PUBLISH TO WEB:
//    • Users / credentials (usernames & PINs).
//    • Keep credentials ONLY in the USERS array below in this file.
//    • To change a PIN → edit USERS in this file → push to GitHub (~1 min).
//
// SETUP (one-time):
//   1. Upload Rymnet Conversion Excel to Google Sheets.
//   2. Click "Staff" tab → File → Share → Publish to web
//      → Select "Staff" → Format: CSV → Publish → copy URL.
//   3. Paste URL into staffCSV below. Leave usersCSV EMPTY.
//   4. Push data.js to GitHub — staff list auto-syncs on every page load.
//
const GOOGLE_SHEETS_CONFIG = {
  usersCSV:  '',   // 🔴 KEEP EMPTY — credentials never go to the web
  staffCSV:  'https://docs.google.com/spreadsheets/d/e/2PACX-1vTlHMEjiMuH7Km9XtJkwENvsephsxLD6gMoX1uNrpyg-MOB24NU3-PaYbz53UvegxvnHVYbrBwHz693/pub?gid=1659746892&single=true&output=csv',
  branchCSV: '',   // ✅ Paste published Branches CSV URL here (optional)
};

// ─── BRANCHES (The 7 Outlets Managed by Branch In-Charge) ───────────────────────
const BRANCHES = [
  { code: 'MATANG JAYA',  name: 'Matang Jaya',   startTime: '0800', companyName: 'PMG PHARMACY (MATANG JAYA) SDN BHD',  address: 'LOT 694G, BLOCK C, LOT 6798, SYNERGY SQUARE, MATANG JAYA, 93050 KUCHING, SARAWAK.' },
  { code: 'SUNGAI MOYAN', name: 'Sungai Moyan',  startTime: '0800', companyName: 'PMG PHARMACY (SUNGAI MOYAN) SDN BHD', address: 'E-1-45, LOT 4568, GROUND FLOOR, BLOCK 10, MLD, GENESIS WALK, JALAN BATU KAWA/MATANG, 93250 KUCHING, SARAWAK.' },
  { code: 'MALIHAH',      name: 'Malihah',       startTime: '0800', companyName: 'PMG PHARMACY (MALIHAH) SDN BHD',      address: 'NO. 44-45, LOT 4792-4793, GROUND FLOOR, BLOCK 8, MATANG LAND DISTRICT, TAMAN SUNGAI TENGAH VALLEY, BATU 7, JALAN BELATOK, 93050 KUCHING, SARAWAK.' },
  { code: 'METROCITY',    name: 'Metrocity',     startTime: '0830', companyName: 'PMG PHARMACY (METROCITY) SDN BHD',    address: 'LOT 22, METROCITY COMMERCIAL CENTRE, JALAN MATANG, 93050 KUCHING, SARAWAK.' },
  { code: 'ASTANA',       name: 'Astana',        startTime: '0800', companyName: 'PMG PHARMACY (ASTANA) SDN BHD',       address: 'LOT 10000, GROUND FLOOR, SECTION 65, KTLD, JALAN ASTANA, PETRA JAYA, 93050 KUCHING, SARAWAK.' },
  { code: 'SAMARIANG',    name: 'Samariang',     startTime: '0730', companyName: 'PMG PHARMACY (SAMARIANG) SDN BHD',    address: 'GROUND FLOOR, SUBLOT 18, LOT 5587, AREA S3B, BANDAR BARU SAMARIANG, JALAN SULTAN TENGAH, 93050 KUCHING, SARAWAK.' },
  { code: 'KS01',         name: 'Kota Sentosa',  startTime: '0730', companyName: 'PMG PHARMACY (KOTA SENTOSA) SDN BHD', address: 'GROUND FLOOR, NO. 7, LOT 39, BLOCK 233, KNLD, 7TH MILE BAZAAR, PENRISSEN ROAD, 93250 KUCHING, SARAWAK.' }
];

// ─── USERS / CREDENTIALS (secure internal storage) ───────────────────────────
// Stored securely inside app code — NEVER publish passwords to Google Sheets web CSV.
// Permitted roles: Branch In-Charge, Pharmacist, Branch Manager, Assistant Branch Manager.
// Regular Staff rows cannot log in.
let USERS = [
  // ── Branch In-Charge (All Branches + Patient Care + Management Suite) ──
  { username: 'williamchai', password: '833445', branch: 'ALL',          role: 'AM',         displayName: 'William Chai Yee Sian (Pharmacist)', empNo: 'PMG00831' },
  { username: 'am',          password: '9999',   branch: 'ALL',          role: 'AM',         displayName: 'Branch In-Charge',                   empNo: 'PMG00831' },

  // ── Branch Managers & Assistant Branch Managers (Inventory + Roster only) ──
  { username: 'Louna',       password: '100711', branch: 'Kota Sentosa', role: 'ABM',        displayName: 'Haniesha Louna (ABM)',         empNo: 'PMG01294' },

  // ── Pharmacists (Inventory + Roster only; Patient Care remains AM-only for now) ──
  { username: 'Aylwinchai',  password: '446688', branch: 'Kota Sentosa', role: 'Pharmacist', displayName: 'William Chai Yee Sian (Pharmacist)',  empNo: 'PMG00831' },
  { username: 'amychai',     password: '123456', branch: 'Matang Jaya',  role: 'Pharmacist', displayName: 'Amy Chai (Pharmacist)',        empNo: ''         },

  // ── Generic Branch Accounts ──
  { username: 'KS01',        password: '1234',   branch: 'Kota Sentosa', role: 'BM',         displayName: 'Manager KS01' },
  { username: 'BR02',        password: '1234',   branch: 'Branch 02',    role: 'BM',         displayName: 'Manager BR02' },
  { username: 'BR03',        password: '1234',   branch: 'Branch 03',    role: 'BM',         displayName: 'Manager BR03' },
  { username: 'BR04',        password: '1234',   branch: 'Branch 04',    role: 'BM',         displayName: 'Manager BR04' },
  { username: 'BR05',        password: '1234',   branch: 'Branch 05',    role: 'BM',         displayName: 'Manager BR05' },
  { username: 'BR06',        password: '1234',   branch: 'Branch 06',    role: 'BM',         displayName: 'Manager BR06' },

  // ── Regular Branch Staff (Restricted to PMG Sales WebApp only) ──
  { username: 'Fiona',       password: '267524', branch: 'Kota Sentosa', role: 'Staff',      displayName: 'Fiona Fiena (Staff)',          empNo: 'PMG01780' },
  { username: 'Penny',       password: '692692', branch: 'Kota Sentosa', role: 'Staff',      displayName: 'Jong Pei Choo (Staff)',        empNo: 'PMG02694' },
  { username: 'Nurhafizah',  password: '161799', branch: 'Kota Sentosa', role: 'Staff',      displayName: 'Nurhafizah (Staff)',           empNo: 'PMG02070' },
  { username: 'Christina',   password: '303300', branch: 'Kota Sentosa', role: 'Pharmacist', displayName: 'Christina Lee Ying Ying (PRP)', empNo: 'PMG03033' },
  { username: 'Vanessa',     password: '1234',   branch: 'Kota Sentosa', role: 'Staff',      displayName: 'Vanessa Anak Blaise (Staff)',  empNo: 'PMG04331' },
  { username: 'Agnes',       password: '1234',   branch: 'Kota Sentosa', role: 'Staff',      displayName: 'Agnes Azliana Anak Johnny (Trainee)', empNo: 'PMG04501' },
];

// ─── STAFF NICKNAME → RYMNET MAPPING (offline fallback) ──────────────────────
// When Google Sheets is reachable, this is overridden by live sheet data.
// Roselin (PMG03631) and Jamie (PMG03532) have left PMG — removed 19 Sep 2026.
// Daniela Janet (PMG03062) has resigned — removed 04 Oct 2026.
// Ting Kwang Yu (PMG00723) and Kenix Ling (PMG02963) left PMG Kota Sentosa effective Nov 2026.
// Meylina Elvy Anak Joswai (PMG04324) has resigned — removed 01 Nov 2026.
// Vanessa Anak Blaise (PMG04331) joined PMG Kota Sentosa on 1 Nov 2026.
// Agnes Azliana Anak Johnny (PMG04501) joined PMG Kota Sentosa on 14 Dec 2026 (Trainee, Iban).
let STAFF_MAP = [
  // ── Kota Sentosa (KS01) — active staff only (Ting, Kenix, Meylina, Janet departed) ──
  { branch: 'Kota Sentosa', branchCode: 'KS01', nickname: 'WILLIAM',    empNo: 'PMG00831', empName: 'CHAI YEE SIAN'                   },
  { branch: 'Kota Sentosa', branchCode: 'KS01', nickname: 'LOUNA',      empNo: 'PMG01294', empName: 'HANIESHA LOUNA ANAK DAGENG'       },
  { branch: 'Kota Sentosa', branchCode: 'KS01', nickname: 'FIONA',      empNo: 'PMG01780', empName: 'FIONA FIENA ANAK JAMES'           },
  { branch: 'Kota Sentosa', branchCode: 'KS01', nickname: 'NURHAFIZAH', empNo: 'PMG02070', empName: 'NURHAFIZAH BINTI PAULI'           },
  { branch: 'Kota Sentosa', branchCode: 'KS01', nickname: 'PENNY',      empNo: 'PMG02694', empName: 'JONG PEI CHOO'                   },
  { branch: 'Kota Sentosa', branchCode: 'KS01', nickname: 'FARIZIN',    empNo: 'PMG03375', empName: 'MUHAMMAD NUR FARIZIN BIN ABDULLAH'},
  { branch: 'Kota Sentosa', branchCode: 'KS01', nickname: 'CHRISTINA',  empNo: 'PMG03033', empName: 'CHRISTINA LEE YING YING'          },
  { branch: 'Kota Sentosa', branchCode: 'KS01', nickname: 'VANESSA',    empNo: 'PMG04331', empName: 'VANESSA ANAK BLAISE'              },
  { branch: 'Kota Sentosa', branchCode: 'KS01', nickname: 'AGNES',      empNo: 'PMG04501', empName: 'AGNES AZLIANA ANAK JOHNNY'        },
  // ── BR02–BR06: add rows here OR just update the Google Sheet ──
];
const DEFAULT_STAFF_MAP_SNAPSHOT = STAFF_MAP.map(s => ({ ...s }));

// ─── LOOKUP TABLES (rebuilt after any live data load) ────────────────────────
let NICKNAME_LOOKUP = {};

function rebuildLookups() {
  NICKNAME_LOOKUP = {};
  STAFF_MAP.forEach(s => {
    NICKNAME_LOOKUP[s.nickname.toUpperCase().trim()] = s;
  });
}
rebuildLookups(); // Build from fallback data immediately

// ─── LIVE GOOGLE SHEETS LOADER ────────────────────────────────────────────────
// Called once on app boot. Silently falls back to static data if fetch fails.
async function loadLiveSheetData() {
  const indicator = document.getElementById('liveDataIndicator');
  const setIndicator = (msg, colour, titleMsg = '') => {
    if (indicator) {
      indicator.textContent = msg;
      indicator.className = `text-xs px-2.5 py-1 rounded cursor-pointer transition hover:opacity-85 shadow-xs font-semibold ${colour}`;
      if (titleMsg) indicator.title = titleMsg;
      else indicator.title = 'Rymnet Staff Google Sheet Sync status. Click to refresh sync.';
    }
  };

  setIndicator('🔄 Syncing staff sheet…', 'bg-blue-100 text-blue-700');

  let loadedAnything = false;

  // ── Users / Credentials: NEVER loaded from external URL ──────────────────
  // Credentials stay in the USERS array in this file only.
  // This block is intentionally blocked for security — do NOT remove this guard.
  if (GOOGLE_SHEETS_CONFIG.usersCSV) {
    console.warn('[PMG Hub] ⛔ Security: usersCSV is set but will NOT be fetched. ' +
      'Credentials must stay in data.js only. Remove the usersCSV URL.');
    // Do NOT fetch — fall through to local USERS array always.
  }

  // ── Load Staff sheet ──────────────────────────────────────────────────────
  if (GOOGLE_SHEETS_CONFIG.staffCSV) {
    try {
      const resp = await fetchWithTimeout(GOOGLE_SHEETS_CONFIG.staffCSV, 12000);
      if (resp.ok) {
        const text   = await resp.text();
        const parsed = Papa.parse(text, { header: true, skipEmptyLines: true });
        const departedEmpNos = new Set(['PMG00723', 'PMG02963', 'PMG04324', 'PMG03062', 'PMG03631', 'PMG03532']);
        const departedNicks = new Set(['TING', 'KENIX', 'MEYLINA', 'JANET', 'ROSELIN', 'JAMIE']);
        const liveStaff = parsed.data
          .filter(row => {
            if (!row.Nickname || !row.EmpNo) return false;
            const empNo = String(row.EmpNo).trim();
            const nick = String(row.Nickname).trim().toUpperCase();
            if (departedEmpNos.has(empNo) || departedNicks.has(nick)) return false;
            return true;
          })
          .map(row => {
            const branchName = String(row.BranchName || '').trim();
            const bObj       = BRANCHES.find(b => b.name === branchName || b.code === branchName);
            return {
              branch:     branchName,
              branchCode: bObj ? bObj.code : branchName,
              nickname:   String(row.Nickname).trim().toUpperCase(),
              empNo:      String(row.EmpNo).trim(),
              empName:    String(row.EmpName || row.Nickname).trim(),
            };
          });
        if (liveStaff.length > 0) {
          // Preserve newly onboarded active fallback staff (e.g. Agnes PMG04501) until Google Sheet CSV is also updated
          const liveEmpNos = new Set(liveStaff.map(s => s.empNo.toUpperCase()));
          const liveNicks  = new Set(liveStaff.map(s => s.nickname.toUpperCase()));
          DEFAULT_STAFF_MAP_SNAPSHOT.forEach(s => {
            const eNo = s.empNo.toUpperCase();
            const nick = s.nickname.toUpperCase();
            if (!departedEmpNos.has(eNo) && !departedNicks.has(nick) && !liveEmpNos.has(eNo) && !liveNicks.has(nick)) {
              liveStaff.push({ ...s });
            }
          });
          STAFF_MAP = liveStaff;
          rebuildLookups(); // Rebuild with live data
          loadedAnything = true;
          console.log(`[PMG Hub] Loaded ${liveStaff.length} staff from Google Sheets.`);
        }
      }
    } catch (e) {
      console.warn('[PMG Hub] Staff sheet fetch failed, using offline fallback.', e.message);
    }
  }

  // ── Load Branches sheet (optional) ───────────────────────────────────────
  if (GOOGLE_SHEETS_CONFIG.branchCSV) {
    try {
      const resp = await fetchWithTimeout(GOOGLE_SHEETS_CONFIG.branchCSV, 12000);
      if (resp.ok) {
        const text   = await resp.text();
        const parsed = Papa.parse(text, { header: true, skipEmptyLines: true });
        parsed.data.forEach(row => {
          if (!row.BranchName) return;
          const existing = BRANCHES.find(b => b.name === row.BranchName.trim());
          if (existing && row.Col2_StartTime) existing.startTime = String(row.Col2_StartTime).trim();
        });
        loadedAnything = true;
      }
    } catch (e) {
      console.warn('[PMG Hub] Branches sheet fetch failed.', e.message);
    }
  }

  if (loadedAnything) {
    setIndicator('🟢 Google Sheets: Synced', 'bg-green-100 text-green-700 font-semibold', 'Google Sheets Live & Connected: Rymnet Staff Roster, Shift Schedule & Stock Expiry Tracker. Click to re-sync.');
  } else if (GOOGLE_SHEETS_CONFIG.usersCSV || GOOGLE_SHEETS_CONFIG.staffCSV) {
    setIndicator('🟡 Google Sheets: Cached', 'bg-amber-100 text-amber-700 font-semibold', 'Using local cached data for Rymnet Staff, Schedule & Stock Expiry. Click to retry Google Sheets sync.');
  } else {
    setIndicator('📋 Google Sheets: Offline', 'bg-gray-100 text-gray-500 font-medium', 'No remote Google Sheet linked. Using local staff database.');
  }
}

function fetchWithTimeout(url, ms) {
  return Promise.race([
    fetch(url),
    new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms))
  ]);
}

// ─── SHIFT CODE MAPPING ───────────────────────────────────────────────────────
const SHIFT_CODE_MAP = [
  // 8-Hour Full Shifts
  { patterns: ['0730-1630', '07:30-16:30', '07:30 - 16:30', '7:30-16:30', '7.30-4.30PM', '7.30-4.30', '8H_0730-1630', '8H_0730-0430'],  code: '8H_0730-1630' },
  { patterns: ['0800-1700', '08:00-17:00', '08:00 - 17:00', '8:00-17:00', '8.00-5.00PM', '8.00-5.00', '8H_0800-1700'],                     code: '8H_0800-1700' },
  { patterns: ['0830-1730', '08:30-17:30', '08:30 - 17:30', '8:30-17:30', '8.30-5.30PM', '8.30-5.30', '8H_0830-1730'],                     code: '8H_0830-1730' },
  { patterns: ['1230-2130', '12:30-21:30', '12:30 - 21:30', '12.30-9.30PM', '12.30-9.30', '8H_1230-2130'],                                 code: '8H_1230-2130' },
  { patterns: ['1300-2200', '13:00-22:00', '13:00 - 22:00', '1.00-10.00PM', '1.00-10.00', '8H_1300-2200'],                                 code: '8H_1300-2200' },
  { patterns: ['1330-2230', '13:30-22:30', '13:30 - 22:30', '1.30-10.30PM', '1.30-10.30', '8H_1330-2230'],                                 code: '8H_1330-2230' },

  // 5-Hour Half Shifts
  { patterns: ['0730-1230', '07:30-12:30', '7:30-12:30', '7.30-12.30PM', '7.30-12.30', '5H_0730-1230'],                                     code: '5H_0730-1230' },
  { patterns: ['0800-1300', '08:00-13:00', '8:00-13:00', '8.00-1.00PM', '8.00-1.00', '5H_0800-1300'],                                       code: '5H_0800-1300' },
  { patterns: ['1630-2130', '16:30-21:30', '4.30-9.30PM', '4.30-9.30', '5H_1630-2130'],                                                     code: '5H_1630-2130' },

  // 4-Hour Part Shifts
  { patterns: ['0730-1130', '07:30-11:30', '7:30-11:30', '7.30-11.30AM', '7.30-11.30', '4H_0730-1130'],                                     code: '4H_0730-1130' },

  // Rest & Leave Status Codes (Rymnet standard)
  { patterns: ['RD', 'REST DAY', 'REST'],                                                                                                    code: 'RD'           },
  { patterns: ['OD', 'OFF DAY', 'OFF'],                                                                                                      code: 'OD'           },
  { patterns: ['ANL', 'AL', 'ANNUAL LEAVE', 'A/L'],                                                                                          code: 'ANL'          },
  { patterns: ['SL', 'MC', 'SICK LEAVE', 'SICK', 'MEDICAL CERTIFICATE', 'MED CERT'],                                                         code: 'SL'           },
  { patterns: ['PH', 'PUBLIC HOLIDAY', 'PH OFF'],                                                                                            code: 'PH'           },
  { patterns: ['RPL', 'REPLACEMENT LEAVE', 'REPLACEMENT', 'RL'],                                                                             code: 'RPL'          },
  { patterns: ['BL', 'BLOCK LEAVE', 'BEREAVEMENT LEAVE'],                                                                                    code: 'BL'           },
  { patterns: ['EL', 'EMERGENCY LEAVE'],                                                                                                     code: 'EL'           },
  { patterns: ['UPL', 'UNPAID LEAVE'],                                                                                                       code: 'UPL'          },
  { patterns: ['TRAINING', 'TRG'],                                                                                                           code: 'TRG'          },
  { patterns: ['NA', 'N/A'],                                                                                                                 code: 'NA'           },
];

// ─── PUBLIC HELPERS ──────────────────────────────────────────────────────────

function resolveShiftCode(raw) {
  if (!raw || String(raw).trim() === '') return '';
  const upper = String(raw).toUpperCase().trim();

  // If already standard Rymnet shift pattern (e.g. 8H_0730-1630, 5H_0800-1300, 4H_0730-1130)
  if (/^[0-9]H_[0-9]{4}-[0-9]{4}$/.test(upper)) {
    return upper;
  }

  for (const entry of SHIFT_CODE_MAP) {
    for (const pat of entry.patterns) {
      if (upper === pat.toUpperCase()) return entry.code;
    }
  }

  // Flexible numeric time-range match: "0730-1630" or "730-1630"
  const m = upper.replace(/[:\s]/g, '').match(/^(\d{3,4})-(\d{3,4})$/);
  if (m) {
    const s1 = parseInt(m[1], 10);
    const s2 = parseInt(m[2], 10);
    const diff = Math.round((s2 - s1) / 100);
    const prefix = diff <= 5 ? `${diff}H` : '8H';
    return `${prefix}_${m[1].padStart(4,'0')}-${m[2].padStart(4,'0')}`;
  }

  return upper || 'UNKNOWN';
}

function lookupStaff(query) {
  if (!query) return null;
  const q = String(query).toUpperCase().trim();

  // 1. By nickname
  if (NICKNAME_LOOKUP[q]) return NICKNAME_LOOKUP[q];

  // 2. By EmpNo (e.g. PMG00723)
  const byNo = STAFF_MAP.find(s => s.empNo && s.empNo.toUpperCase().trim() === q);
  if (byNo) return byNo;

  // 3. By full employee name
  const byName = STAFF_MAP.find(s => s.empName && s.empName.toUpperCase().trim() === q);
  if (byName) return byName;

  // 4. By partial/fuzzy name
  const byPartial = STAFF_MAP.find(s => s.empName && s.empName.toUpperCase().includes(q));
  if (byPartial) return byPartial;

  // 5. Common nickname aliases (e.g. HAFIZAH / FIZAH -> NURHAFIZAH, WILIAM -> WILLIAM, FI -> FIONA)
  if (q === 'WILIAM') return lookupStaff('WILLIAM');
  if (q === 'FI') return lookupStaff('FIONA');
  if (q === 'HAFIZAH' || q === 'FIZAH') {
    const h = STAFF_MAP.find(s => s.nickname === 'NURHAFIZAH' || s.empName.toUpperCase().includes('NURHAFIZAH'));
    if (h) return h;
  }

  return null;
}

// Extract staff name and leave code from composite strings like "FARIZIN MC", "HAFIZAH RL", "JANET BL"
function parseStaffAndLeave(rawStr) {
  if (!rawStr) return { staffName: '', leaveCode: '' };
  let s = String(rawStr).trim();

  // Remove parentheses, brackets, colons, or hyphens around leave codes: e.g. "FARIZIN (MC)" -> "FARIZIN MC"
  s = s.replace(/[()[\]:\-]/g, ' ').replace(/\s+/g, ' ').trim();

  let leaveCode = '';
  let staffName = s;

  // Check if string contains a leave code at the end: "FARIZIN MC", "HAFIZAH RL", "JANET BL"
  const endMatch = s.match(/^(.*?)\s+(MC|SL|RL|RPL|AL|ANL|BL|EL|UPL|PH|RD|OD|OFF|HALF|HL)$/i);
  if (endMatch) {
    staffName = endMatch[1].trim();
    leaveCode = endMatch[2].toUpperCase();
  } else {
    // Check if string starts with a leave code: "MC FARIZIN"
    const startMatch = s.match(/^(MC|SL|RL|RPL|AL|ANL|BL|EL|UPL|PH|RD|OD|OFF|HALF|HL)\s+(.*?)$/i);
    if (startMatch) {
      leaveCode = startMatch[1].toUpperCase();
      staffName = startMatch[2].trim();
    }
  }

  // Normalize leave code
  if (leaveCode === 'MC')  leaveCode = 'SL';
  if (leaveCode === 'RL')  leaveCode = 'RPL';
  if (leaveCode === 'AL')  leaveCode = 'ANL';
  if (leaveCode === 'OFF') leaveCode = 'RD';
  if (leaveCode === 'HL' || leaveCode === 'HALF') leaveCode = 'RPL';

  return { staffName, leaveCode };
}

function getBranch(codeOrName) {
  const q = String(codeOrName).trim();
  return BRANCHES.find(b => b.code === q || b.name === q) || null;
}

// ─────────────────────────────────────────────────────────────────────────────
// UNIVERSAL WHATSAPP MESSAGING & SYMBOL SANITIZATION ENGINE
// Prevents \uFFFD (diamond question marks) and 4-byte UTF-8 emoji corruption
// ─────────────────────────────────────────────────────────────────────────────

function sanitizeWhatsAppMessage(text) {
  if (!text) return '';
  return String(text)
    // Strip compound emoji components (ZWJ & variation selectors)
    .replace(/\u200D/g, '')
    .replace(/[\uFE00-\uFE0F]/g, '')
    // Normalize directional arrows to standard ASCII arrows
    .replace(/[➔➜➡]/g, '->')
    // Replace unicode bullets with standard ASCII hyphen
    .replace(/[•●▪■◦‣⦿]/g, '-')
    // Replace all common emojis with a clean standard ASCII hyphen
    .replace(/[📌👤📞🏪📅⏰📋🩺👨⚕⚡💊👉🔗🗓🌅☀️🌇🌙💡📦💰📍📢🔴☕👥📚🎓🧹🏢📄📑⚠️]/gu, '-')
    // Remove any remaining surrogate pairs (emojis > 0xFFFF that corrupt across HTTP 302 redirects)
    .replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g, '')
    // Remove Unicode replacement character (diamond question mark)
    .replace(/\uFFFD/g, '')
    // Clean up duplicate hyphens/bullets
    .replace(/-[\s-]+/g, '- ')
    .trim();
}

function buildUniversalWhatsAppUrl(phone, msg) {
  let clean = String(phone || '').replace(/\D/g, '');
  if (clean.startsWith('0')) {
    clean = '60' + clean.slice(1);
  } else if (clean.startsWith('1') && !clean.startsWith('60')) {
    clean = '60' + clean;
  } else if (clean && !clean.startsWith('60') && clean.length <= 10) {
    clean = '60' + clean;
  }
  const cleanMsg = typeof sanitizeWhatsAppMessage === 'function' ? sanitizeWhatsAppMessage(msg) : String(msg);
  const baseUrl = 'https://api.whatsapp.com/send';
  if (clean) {
    return `${baseUrl}?phone=${clean}&text=${encodeURIComponent(cleanMsg)}`;
  }
  return `${baseUrl}?text=${encodeURIComponent(cleanMsg)}`;
}

// ─── PDPA-SAFE GOOGLE APPS SCRIPT URL SHORTENER BRIDGE ───────────────────────
const PMG_SHORT_URL_CACHE_KEY = 'pmg_short_url_cache_v1';
const PMG_SHORT_URL_FALLBACK_API = 'https://script.google.com/macros/s/AKfycbyYfM2i7OXo6WojdLv7KwohWD4qnPfwsq-dCH6ECoEhtPnfKJnM8jKCzOC_dB9hSljVdQ/exec';
const PMG_SHORT_URL_SKIP_HOSTS = [
  'g.page',
  'chat.whatsapp.com',
  'wa.me',
  'api.whatsapp.com',
  'tinyurl.com',
  'is.gd',
  'bit.ly',
  'maps.app.goo.gl',
  'youtu.be',
  't.me'
];

function getPmgShortenerApiUrl() {
  if (typeof window !== 'undefined' && window.PMG_SCHEDULE_API_URL) {
    return window.PMG_SCHEDULE_API_URL;
  }
  return PMG_SHORT_URL_FALLBACK_API;
}

function loadPmgShortUrlCache() {
  try {
    if (typeof localStorage === 'undefined') return {};
    const raw = localStorage.getItem(PMG_SHORT_URL_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) ? parsed : {};
  } catch (_) {
    return {};
  }
}

function savePmgShortUrlCache(cacheObj) {
  try {
    if (typeof localStorage === 'undefined' || !cacheObj) return;
    const keys = Object.keys(cacheObj);
    if (keys.length > 400) {
      const trimmed = {};
      keys.slice(keys.length - 400).forEach(k => { trimmed[k] = cacheObj[k]; });
      localStorage.setItem(PMG_SHORT_URL_CACHE_KEY, JSON.stringify(trimmed));
      return;
    }
    localStorage.setItem(PMG_SHORT_URL_CACHE_KEY, JSON.stringify(cacheObj));
  } catch (_) {}
}

function isUrlEligibleForShortening(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  const url = rawUrl.trim();
  if (!/^https?:\/\//i.test(url)) return false;
  if (url.length <= 48) return false;
  // Strict PDPA Guard: never send URLs containing raw NRIC query params to external shorteners
  if (/[?&#](ic|patientic|nric)=/i.test(url)) return false;
  try {
    const parsed = new URL(url);
    const host = (parsed.hostname || '').toLowerCase();
    if (PMG_SHORT_URL_SKIP_HOSTS.some(h => host === h || host.endsWith('.' + h))) {
      return false;
    }
  } catch (_) {
    return false;
  }
  return true;
}

function extractUrlsFromText(text) {
  if (!text || typeof text !== 'string') return [];
  const matches = text.match(/https?:\/\/[^\s<>"{}|\\^`[\]]+/gi) || [];
  const unique = [];
  const seen = new Set();
  matches.forEach(raw => {
    const cleaned = raw.replace(/[.,;:!?)\]}。，；！？）》」』]+$/g, '');
    if (cleaned && !seen.has(cleaned)) {
      seen.add(cleaned);
      unique.push(cleaned);
    }
  });
  return unique;
}

function pmgGetCachedShortUrl(url) {
  if (!url || typeof url !== 'string') return url || '';
  const clean = url.trim();
  if (!isUrlEligibleForShortening(clean)) return clean;
  const cache = loadPmgShortUrlCache();
  return cache[clean] || clean;
}

function pmgApplyCachedShortUrlsToMessage(msg) {
  if (!msg || typeof msg !== 'string') return String(msg || '');
  const urls = extractUrlsFromText(msg);
  if (!urls.length) return msg;
  const cache = loadPmgShortUrlCache();
  let updated = msg;
  urls.forEach(u => {
    if (isUrlEligibleForShortening(u) && cache[u]) {
      updated = updated.split(u).join(cache[u]);
    }
  });
  return updated;
}

async function pmgShortenUrlsBatch(rawUrls, options = {}) {
  const timeoutMs = Number(options.timeoutMs) > 0 ? Number(options.timeoutMs) : 2800;
  const cache = loadPmgShortUrlCache();
  const resultMap = {};
  const uncached = [];
  const seen = new Set();

  (Array.isArray(rawUrls) ? rawUrls : []).forEach(u => {
    const clean = String(u || '').trim();
    if (!clean || seen.has(clean)) return;
    seen.add(clean);
    if (!isUrlEligibleForShortening(clean)) {
      resultMap[clean] = clean;
      return;
    }
    if (cache[clean]) {
      resultMap[clean] = cache[clean];
    } else {
      resultMap[clean] = clean;
      uncached.push(clean);
    }
  });

  if (uncached.length === 0 || typeof fetch !== 'function') {
    return resultMap;
  }

  const apiUrl = getPmgShortenerApiUrl();
  if (!apiUrl) return resultMap;

  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => { try { controller.abort(); } catch (_) {} }, timeoutMs) : null;

  try {
    const reqBody = {
      action: 'shortenUrls',
      urls: uncached.slice(0, 12),
      updatedBy: 'PMG Hub'
    };
    if (options && options.aliases && typeof options.aliases === 'object' && !Array.isArray(options.aliases)) {
      const aliasMap = {};
      uncached.slice(0, 12).forEach(orig => {
        const rawAlias = options.aliases[orig];
        if (typeof rawAlias === 'string') {
          const cleanAlias = rawAlias.trim();
          if (/^[a-zA-Z0-9_]{5,30}$/.test(cleanAlias)) {
            aliasMap[orig] = cleanAlias;
          }
        }
      });
      if (Object.keys(aliasMap).length > 0) {
        reqBody.aliases = aliasMap;
      }
    }
    const fetchOpts = {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify(reqBody),
      redirect: 'follow'
    };
    if (controller) fetchOpts.signal = controller.signal;

    const res = await fetch(apiUrl, fetchOpts);
    if (res && res.ok) {
      const data = await res.json();
      const cloudMap = (data && data.success && data.map && typeof data.map === 'object') ? data.map : null;
      if (cloudMap) {
        let cacheChanged = false;
        uncached.forEach(orig => {
          const candidate = cloudMap[orig];
          if (typeof candidate === 'string' && /^https?:\/\//i.test(candidate) && candidate.length < orig.length) {
            resultMap[orig] = candidate;
            cache[orig] = candidate;
            cacheChanged = true;
          }
        });
        if (cacheChanged) savePmgShortUrlCache(cache);
      }
    }
  } catch (err) {
    // Graceful fallback: keep original URLs so WhatsApp links never break offline or before Apps Script redeploy
    if (typeof console !== 'undefined' && console.warn) {
      console.warn('[PMG URL Shortener] Falling back to original URLs:', err && err.message ? err.message : err);
    }
  } finally {
    if (timer) clearTimeout(timer);
  }

  return resultMap;
}

async function pmgShortenUrlsInMessage(msg, options = {}) {
  const baseText = String(msg || '');
  const urls = extractUrlsFromText(baseText).filter(isUrlEligibleForShortening);
  if (!urls.length) return baseText;

  const map = await pmgShortenUrlsBatch(urls, options);
  let output = baseText;
  urls.forEach(u => {
    const replacement = map[u];
    if (replacement && replacement !== u) {
      output = output.split(u).join(replacement);
    }
  });
  return output;
}

function pmgPrewarmShortUrls(rawUrls) {
  try {
    const eligible = (Array.isArray(rawUrls) ? rawUrls : []).filter(isUrlEligibleForShortening);
    if (!eligible.length) return;
    const cache = loadPmgShortUrlCache();
    const needsFetch = eligible.filter(u => !cache[u]);
    if (!needsFetch.length) return;
    pmgShortenUrlsBatch(needsFetch, { timeoutMs: 4000 }).catch(() => {});
  } catch (_) {}
}

function openUniversalWhatsApp(phone, msg, options = {}) {
  const withCached = (options && options.shorten === false)
    ? String(msg || '')
    : pmgApplyCachedShortUrlsToMessage(msg);

  const uncachedEligible = (options && options.shorten === false)
    ? []
    : extractUrlsFromText(withCached).filter(isUrlEligibleForShortening);

  // Fast synchronous path: all links are already cached (or no long links present)
  if (uncachedEligible.length === 0 || typeof fetch !== 'function') {
    const url = buildUniversalWhatsAppUrl(phone, withCached);
    try {
      const win = window.open(url, '_blank');
      if (win) {
        if (typeof win.focus === 'function') win.focus();
        return win;
      }
    } catch (_) {}

    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { if (a.parentNode) a.parentNode.removeChild(a); }, 300);
    return null;
  }

  // Popup-blocker-proof async path: open tab synchronously on user click, shorten URLs via Google Apps Script, then navigate
  let preOpenedWin = null;
  try {
    preOpenedWin = window.open('about:blank', '_blank');
    if (preOpenedWin && preOpenedWin.document) {
      preOpenedWin.document.title = 'Opening WhatsApp...';
      preOpenedWin.document.body.innerHTML = '<div style="font-family:system-ui,sans-serif;padding:40px;text-align:center;color:#0f172a;"><h3 style="margin-bottom:8px;">⏳ Shortening links &amp; opening WhatsApp…</h3><p style="font-size:13px;color:#64748b;">Please wait a moment (PMG Pharmacy Hub)</p></div>';
    }
  } catch (_) {}

  pmgShortenUrlsInMessage(withCached, { timeoutMs: 2800 })
    .catch(() => withCached)
    .then(finalMsg => {
      const waUrl = buildUniversalWhatsAppUrl(phone, finalMsg);
      if (preOpenedWin && !preOpenedWin.closed) {
        try {
          preOpenedWin.location.href = waUrl;
          if (typeof preOpenedWin.focus === 'function') preOpenedWin.focus();
          return;
        } catch (_) {}
      }
      const a = document.createElement('a');
      a.href = waUrl;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { if (a.parentNode) a.parentNode.removeChild(a); }, 300);
    });

  return preOpenedWin;
}

if (typeof window !== 'undefined') {
  window.sanitizeWhatsAppMessage = sanitizeWhatsAppMessage;
  window.buildUniversalWhatsAppUrl = buildUniversalWhatsAppUrl;
  window.openUniversalWhatsApp = openUniversalWhatsApp;
  window.isUrlEligibleForShortening = isUrlEligibleForShortening;
  window.pmgGetCachedShortUrl = pmgGetCachedShortUrl;
  window.pmgApplyCachedShortUrlsToMessage = pmgApplyCachedShortUrlsToMessage;
  window.pmgShortenUrlsBatch = pmgShortenUrlsBatch;
  window.pmgShortenUrlsInMessage = pmgShortenUrlsInMessage;
  window.pmgPrewarmShortUrls = pmgPrewarmShortUrls;
}

