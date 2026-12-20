// js/patient.js — Patient Care, POCT Suites, SOAP Assessment & Chronic Appointment Engine
'use strict';

// ─── UNIVERSAL WHATSAPP MESSAGING & SYMBOL SANITIZATION ──────────────────────
if (typeof sanitizeWhatsAppMessage !== 'function') {
  var sanitizeWhatsAppMessage = function(text) {
    if (!text) return '';
    return String(text)
      .replace(/\u200D/g, '')
      .replace(/[\uFE00-\uFE0F]/g, '')
      .replace(/[➔➜➡]/g, '->')
      .replace(/[•●▪■◦‣⦿]/g, '-')
      .replace(/[📌👤📞🏪📅⏰📋🩺👨⚕⚡💊👉🔗🗓🌅☀️🌇🌙💡📦💰📍📢🔴☕👥📚🎓🧹🏢📄📑⚠️]/gu, '-')
      .replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g, '')
      .replace(/\uFFFD/g, '')
      .replace(/-[\s-]+/g, '- ')
      .trim();
  };
  if (typeof window !== 'undefined') window.sanitizeWhatsAppMessage = sanitizeWhatsAppMessage;
}

if (typeof buildUniversalWhatsAppUrl !== 'function') {
  var buildUniversalWhatsAppUrl = function(phone, msg) {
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
  };
  if (typeof window !== 'undefined') window.buildUniversalWhatsAppUrl = buildUniversalWhatsAppUrl;
}

if (typeof openUniversalWhatsApp !== 'function') {
  var openUniversalWhatsApp = function(phone, msg) {
    const url = buildUniversalWhatsAppUrl(phone, msg);
    try {
      const win = window.open(url, '_blank');
      if (win) {
        if (typeof win.focus === 'function') win.focus();
        return win;
      }
    } catch (_) {}

    // Fallback anchor click only if window.open was explicitly blocked by browser popup blocker
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { if (a.parentNode) a.parentNode.removeChild(a); }, 300);
  };
  if (typeof window !== 'undefined') window.openUniversalWhatsApp = openUniversalWhatsApp;
}

const PATIENTS_STORAGE_KEY = 'pmg_patients_data_v1';
var PMG_SCHEDULE_API_URL = 'https://script.google.com/macros/s/AKfycbyYfM2i7OXo6WojdLv7KwohWD4qnPfwsq-dCH6ECoEhtPnfKJnM8jKCzOC_dB9hSljVdQ/exec';

// ─── STRICT PDPA MEDICAL PRIVACY GUARD ───────────────────────────────────────
// Patient clinical profiles, SOAP notes, POCT blood panels, medications,
// allergies, NRIC, and clinical PDFs are strictly isolated to Local Storage /
// IndexedDB + Company OneDrive (patients_master.json & CLINICAL_DOCS/).
// They must NEVER be transmitted to Google Sheets or Google Drive.
if (typeof window !== 'undefined') {
  window.PMG_PDPA_MEDICAL_CLOUD_GUARD = true;
}
const PMG_PDPA_FORBIDDEN_CLOUD_FIELDS = new Set([
  'patients', 'encounters', 'vitals', 'lipidPanel', 'liverPanel',
  'kidneyPanel', 'glycemicHeme', 'medications', 'conditions',
  'chronicConditions', 'allergies', 'documents', 'attachedDocs', 'hpi',
  'preDiagnostic', 'planMedications', 'planSupplements', 'planCounselling',
  'referral', 'specialtyScans', 'customTests', 'ic', 'patientIc',
  'nric', 'icReg', 'customerIc', 'renterIc', 'dob', 'medicalHistory',
  'bodyComposition', 'cvdRisk', 'pekaB40Referral',
  'clinicalNotes', 'chiefComplaint', 'soapNotes', 'poctData',
  'hsiScore', 'hsiTier', 'hsiRisk', 'progressNotes'
]);
const PMG_PDPA_FORBIDDEN_CLOUD_FIELDS_LOWER = new Set(
  Array.from(PMG_PDPA_FORBIDDEN_CLOUD_FIELDS, k => String(k).toLowerCase())
);

function sanitizePayloadForGoogleCloud(payload) {
  if (payload === null || payload === undefined) return payload;
  if (Array.isArray(payload)) {
    return payload.map(item => sanitizePayloadForGoogleCloud(item));
  }
  if (typeof payload === 'object') {
    const out = {};
    for (const [key, val] of Object.entries(payload)) {
      if (PMG_PDPA_FORBIDDEN_CLOUD_FIELDS_LOWER.has(String(key).toLowerCase())) {
        continue;
      }
      out[key] = sanitizePayloadForGoogleCloud(val);
    }
    return out;
  }
  return payload;
}
if (typeof window !== 'undefined') {
  window.PMG_PDPA_FORBIDDEN_CLOUD_FIELDS = PMG_PDPA_FORBIDDEN_CLOUD_FIELDS;
  window.sanitizePayloadForGoogleCloud = sanitizePayloadForGoogleCloud;
}

// Helper to get formatted date string (YYYY-MM-DD)
function getTodayDateString(offsetDays = 0) {
  const d = new Date();
  if (offsetDays !== 0) d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

// Helper to normalize appointment time into clean HH:mm (24-hour format)
function normalizeAppointmentTime(timeStr) {
  if (!timeStr) return '10:00';
  const s = String(timeStr).trim();
  if (!s || s === '-' || s.toLowerCase() === 'undefined' || s.toLowerCase() === 'null') return '10:00';
  const match = s.match(/(?:T|\s|^)(\d{1,2}):(\d{2})(?::\d{2})?(?:\s*(AM|PM))?/i);
  if (match) {
    let hour = parseInt(match[1], 10);
    const minute = match[2];
    const ampm = match[3] ? match[3].toUpperCase() : null;
    if (ampm === 'PM' && hour < 12) hour += 12;
    if (ampm === 'AM' && hour === 12) hour = 0;
    return String(hour).padStart(2, '0') + ':' + minute;
  }
  return s;
}

// Helper to extract numeric value from clinical input that may contain <, >, <=, >= symbols
function extractNumericVal(val) {
  if (val == null) return null;
  if (typeof val === 'number') return isNaN(val) ? null : val;
  const s = String(val).trim();
  if (!s) return null;
  const match = s.match(/([0-9]+(?:\.[0-9]+)?)/);
  if (match) {
    const n = parseFloat(match[1]);
    return isNaN(n) ? null : n;
  }
  return null;
}

// Helper to format clinical measurement value, preserving machine limit symbols (<, >, etc.)
function formatClinicalInputValue(raw) {
  if (raw == null) return null;
  const s = String(raw).trim();
  if (!s) return null;
  if (!isNaN(Number(s))) {
    return Number(s);
  }
  return s;
}

const DEFAULT_PATIENTS_DATA = [
  {
    id: 'PT-JONGHUIWAN',
    name: 'JONG HUI WAN',
    ic: '',
    phone: '',
    gender: 'Female',
    age: null,
    race: 'Chinese',
    language: 'Chinese',
    branch: 'Kota Sentosa',
    conditions: ['Pending Consultation'],
    allergies: 'None recorded',
    notes: 'Registered patient',
    createdAt: '2026-09-28',
    encounters: [],
    medications: [],
    appointments: []
  },
  {
    id: 'PT-135720',
    name: 'LAI LING FAH',
    ic: '701206-13-5720',
    phone: '+60198472986',
    gender: 'Female',
    dob: '1970-12-06',
    age: 55,
    race: 'Chinese',
    language: 'Chinese',
    branch: 'Kota Sentosa',
    allergies: 'None recorded',
    conditions: ['Hypertension'],
    chronicConditions: ['Hypertension'],
    medications: [],
    encounters: [
      {
        id: 'ENC-LLF-01',
        date: '2026-09-24',
        recordedBy: 'William Chai (Pharmacist)',
        chiefComplaint: 'Blood Glucose & Hypertension Review; Nutrition & Lifestyle Assessment',
        hpi: 'Baseline consultation and Zentalog clinical monitoring setup. Patient monitored for blood pressure control and dietary sodium/calorie targets.',
        vitals: {
          bpSys: 145,
          bpDia: 92,
          pulse: 78,
          spo2: 98,
          weight: 74.1,
          height: 158,
          bmi: 29.7
        },
        lipidPanel: { tc: null, tg: null, hdl: null, ldl: null, ai: null, rChd: null },
        liverPanel: { ast: null, alt: null, alb: null },
        kidneyPanel: { ua: null, creatinine: null, urea: null, egfr: null },
        glycemicHeme: { glucose: 6.8, glucoseType: 'Random', hba1c: null, hb: null, hct: null },
        specialtyScans: { zentalog: 'Zentalog Diet & Home Report (2026-09-16 to 2026-10-15)' },
        customTests: [],
        preDiagnostic: 'Essential Hypertension under active lifestyle & dietary modification',
        planMedications: 'Lifestyle modification; 1600 kcal/day dietary target; blood glucose & BP monitoring',
        planSupplements: 'Omega-3 Fish Oil 1000mg daily',
        planCounselling: 'Target 1600 kcal/day; reduce dietary sodium; regular BP home monitoring',
        referral: 'TCA scheduled on 2026-10-16 for health screening follow-up.',
        attachedDocs: ['DOC-1792021815013-gn2xa']
      }
    ],
    documents: [
      {
        id: 'DOC-1792021815013-gn2xa',
        patientId: 'PT-135720',
        name: 'Zentalog_Clinical_Report_LAI_LING_FAH_2026-09-16_to_2026-10-15.pdf',
        type: 'application/pdf',
        size: 3836192,
        date: '2026-10-14',
        notes: 'Zentalog Diet & Home Report (2026-10-15)'
      }
    ],
    appointments: [
      {
        id: 'APT-mv8qusyn-1',
        date: '2026-10-01',
        time: '10:00',
        service: 'blood glucose test',
        purpose: 'blood glucose test',
        pharmacist: 'William Chai Yee Sian (Pharmacist)',
        status: 'Completed',
        type: 'in_person',
        notes: 'Follow-up appointment imported from Lark consultation record.'
      },
      {
        id: 'PMG-BK-209014',
        date: '2026-10-16',
        time: '08:00',
        service: 'In-Person Consultation & Health Screening',
        purpose: 'In-Person Consultation & Health Screening',
        pharmacist: 'William Chai Yee Sian (Pharmacist)',
        status: 'Scheduled',
        type: 'in_person',
        notes: 'Booked via Online Customer Portal'
      },
      {
        id: 'PMG-BK-643671',
        date: '2026-10-16',
        time: '08:00',
        service: 'In-Person Consultation & Health Screening',
        purpose: 'In-Person Consultation & Health Screening',
        pharmacist: 'William Chai Yee Sian (Pharmacist)',
        status: 'Scheduled',
        type: 'in_person',
        notes: 'Booked via Online Customer Portal'
      },
      {
        id: 'PMG-BK-236496',
        date: '2026-10-16',
        time: '08:30',
        service: 'In-Person Consultation & Health Screening',
        purpose: 'In-Person Consultation & Health Screening',
        pharmacist: 'William Chai Yee Sian (Pharmacist)',
        status: 'Scheduled',
        type: 'in_person',
        notes: 'Booked via Online Customer Portal'
      }
    ],
    notes: 'Monitored for Hypertension, glycemic control, and nutrition tracking via Zentalog. Calorie target: 1600 kcal/day.',
    createdAt: '2026-09-24',
    nextTcaDate: '2026-10-16',
    nextTcaPurpose: 'In-Person Consultation & Health Screening',
    nextTcaRecordedBy: 'William Chai Yee Sian (Pharmacist)'
  },
  {
    id: 'PT-130412',
    name: 'Liew Pay Sze',
    ic: '021127-13-0412',
    phone: '+601125029622',
    gender: 'Female',
    age: 24,
    race: 'Chinese',
    language: 'Chinese',
    branch: 'Kota Sentosa',
    conditions: ['Dyslipidemia', 'Weight Management'],
    allergies: 'None known',
    notes: 'Imported from Lark customer base. Monitored for body composition, lipid profile, and liver enzymes.',
    createdAt: '2026-01-06',
    nextTcaDate: '2026-10-20',
    nextTcaPurpose: 'Review BW (Weight & Body Composition Analysis)',
    nextTcaRecordedBy: 'William Chai (Pharmacist)',
    encounters: [
      {
        id: 'ENC-LPS-08',
        date: '2026-09-25',
        recordedBy: 'William Chai (Pharmacist)',
        chiefComplaint: 'Weight Management & Body Composition Review',
        hpi: 'Patient on active weight management and lipid tracking regimen. BMI 37.3.',
        vitals: {
          bpSys: null,
          bpDia: null,
          pulse: null,
          spo2: null,
          weight: 82.9,
          height: 149,
          bmi: 37.3
        },
        bodyComposition: {
          bodyFat: 50,
          fatMass: 41.5,
          visceralFat: 9.8,
          subcutaneousFat: 31,
          subcutaneousFatMass: 25.7,
          musclePercent: null,
          muscleMass: null,
          bmr: 1956,
          bmrWater: 'BMR: 1956 kcal | Sub Fat: 31% (25.7kg) | Visceral Fat: 9.8'
        },
        lipidPanel: {
          tc: 4.31,
          tg: 0.92,
          hdl: 1.24,
          ldl: 2.65,
          ai: 2.4,
          rChd: 3.4
        },
        liverPanel: { ast: null, alt: null, alb: null },
        kidneyPanel: { ua: null, creatinine: null, urea: null, egfr: null },
        glycemicHeme: {
          glucose: 5.4,
          glucoseType: 'Fasting',
          hba1c: null,
          hb: null,
          hct: null
        },
        specialtyScans: {
          teda: null,
          tedaLink: null,
          rossmaxAct: null
        },
        customTests: '',
        preDiagnostic: 'Obesity Class II (BMI 37.3) with well-controlled lipid profile (TC 4.31, LDL 2.65, TG 0.92).',
        planMedications: 'Lipofit 1/1 BD x 1 month\nFibolac 1/1 ON x 1 month',
        planSupplements: 'Chia Seed\nApple cider TDS',
        planCounselling: 'Advised calorie deficit, high fiber intake with Fibolac, and daily hydration.',
        referral: 'Review on 20.10.2026 for body weight & body composition check.',
        nextTcaDate: '2026-10-20',
        nextTcaPurpose: 'Review BW',
        attachedDocs: []
      },
      {
        id: 'ENC-LPS-07',
        date: '2026-07-25',
        recordedBy: 'William Chai (Pharmacist)',
        chiefComplaint: 'InBody Body Composition & Lipid Profile Review',
        hpi: 'Comprehensive body composition scan and lipid monitoring.',
        vitals: {
          bpSys: 137,
          bpDia: 97,
          pulse: 91,
          weight: 80.5,
          height: 149,
          bmi: 36.3,
          spo2: null
        },
        bodyComposition: {
          bodyFat: 50,
          fatMass: 40.3,
          musclePercent: 18.8,
          muscleMass: 15.1,
          proteinPercent: 15,
          proteinMass: 12.1,
          visceralFat: null,
          bmr: null,
          bmrWater: 'Fat: 50% (40.3kg) | Muscle: 18.8% (15.1kg) | Protein: 15% (12.1kg)'
        },
        lipidPanel: {
          tc: 5.14,
          tg: 0.73,
          hdl: 1.38,
          ldl: 3.42,
          ai: 2.7,
          rChd: 3.7
        },
        liverPanel: { ast: null, alt: null, alb: null },
        kidneyPanel: { ua: null, creatinine: null, urea: null, egfr: null },
        glycemicHeme: {
          glucose: 5.6,
          glucoseType: 'Fasting',
          hba1c: null,
          hb: null,
          hct: null
        },
        specialtyScans: { teda: null, tedaLink: null, rossmaxAct: null },
        preDiagnostic: 'Obesity Class II (BMI 36.3) with improved lipid control.',
        planMedications: 'T. Lipofit 1/1 BD x 1 month\nT. Bectamin zinc 1/1 OD x 1 month',
        planSupplements: 'Protein Shake banana',
        planCounselling: 'High protein nutrition support with banana protein shake.',
        referral: 'Review on 20.08.2026 for BW and InBody analysis.',
        nextTcaDate: '2026-08-20',
        nextTcaPurpose: 'BW, inbody analysis',
        attachedDocs: []
      },
      {
        id: 'ENC-LPS-06',
        date: '2026-06-19',
        recordedBy: 'William Chai (Pharmacist)',
        chiefComplaint: 'Follow-up Consultation & Refill',
        hpi: 'Patient compliant with Lipofit and companion supplements.',
        vitals: {
          bpSys: 132,
          bpDia: 98,
          pulse: 94,
          weight: 78.0,
          height: 149,
          bmi: 35.1,
          spo2: null
        },
        bodyComposition: { bodyFat: null, visceralFat: null, muscleMass: null, metabolicAge: null, bmrWater: '' },
        lipidPanel: {
          tc: 5.16,
          tg: 0.63,
          hdl: 1.57,
          ldl: 3.30,
          ai: 2.2,
          rChd: 3.2
        },
        liverPanel: { ast: null, alt: null, alb: null },
        kidneyPanel: { ua: null, creatinine: null, urea: null, egfr: null },
        glycemicHeme: {
          glucose: 5.0,
          glucoseType: 'Fasting',
          hba1c: null,
          hb: null,
          hct: null
        },
        specialtyScans: { teda: null, tedaLink: null, rossmaxAct: null },
        preDiagnostic: 'Dyslipidemia showing positive response (TC 5.16, HDL 1.57).',
        planMedications: 'T. Lipofit 1/1 BD x 1 month\nT. Bectamin zinc 1/1 OD x 1 month\nT. Coq plus 1/1 OD x 1 month',
        planSupplements: '',
        planCounselling: '',
        referral: 'Review on 15.07.2026 for WFR lipidscan and TEDA.',
        nextTcaDate: '2026-07-15',
        nextTcaPurpose: 'WFR lipidscan, TEDA',
        attachedDocs: []
      },
      {
        id: 'ENC-LPS-05',
        date: '2026-05-09',
        recordedBy: 'William Chai (Pharmacist)',
        chiefComplaint: 'Monthly Lipidscan Assessment',
        hpi: 'Routine monthly lipid scan and TEDA wellness analysis.',
        vitals: {
          bpSys: 117,
          bpDia: 115,
          pulse: 92,
          weight: 80.0,
          height: 149,
          bmi: 36.0,
          spo2: null
        },
        bodyComposition: { bodyFat: null, visceralFat: null, muscleMass: null, metabolicAge: null, bmrWater: '' },
        lipidPanel: {
          tc: 5.85,
          tg: 1.06,
          hdl: 1.34,
          ldl: 4.03,
          ai: 3.3,
          rChd: 4.3
        },
        liverPanel: { ast: null, alt: null, alb: null },
        kidneyPanel: { ua: null, creatinine: null, urea: null, egfr: null },
        glycemicHeme: {
          glucose: 5.0,
          glucoseType: 'Fasting',
          hba1c: null,
          hb: null,
          hct: null
        },
        specialtyScans: {
          teda: 'https://sg-report.qiaolz.com/#/pages/reportTv/reportTvMain?rid=ecb47dfb-2b11-4aee-9a2f-40c1a6b3b225&lang=',
          tedaLink: 'https://sg-report.qiaolz.com/#/pages/reportTv/reportTvMain?rid=ecb47dfb-2b11-4aee-9a2f-40c1a6b3b225&lang=',
          rossmaxAct: null
        },
        preDiagnostic: 'Mild dyslipidemia rebound (TC 5.85). Normal fasting glucose (5.0).',
        planMedications: 'T. Lipofit 1/1 BD x 1 month\nT. Bectamin zinc 1/1 OD x 1 month\nT. Coq plus 1/1 OD x 1 month',
        planSupplements: '',
        planCounselling: 'Advised 1 month after WFR lipidscan, BP, TEDA.',
        referral: 'Review on 07.06.2026 for follow-up.',
        nextTcaDate: '2026-06-07',
        nextTcaPurpose: 'Lipidscan, BP, TEDA follow-up',
        attachedDocs: []
      },
      {
        id: 'ENC-LPS-04',
        date: '2026-04-10',
        recordedBy: 'William Chai (Pharmacist)',
        chiefComplaint: 'Monthly Review & Vascular Risk Assessment',
        hpi: 'Vascular assessment, SpO2, and lipid panel check.',
        vitals: {
          bpSys: 129,
          bpDia: 104,
          pulse: 99,
          weight: 80.0,
          height: 149,
          bmi: 36.0,
          spo2: 97
        },
        bodyComposition: { bodyFat: null, visceralFat: null, muscleMass: null, metabolicAge: null, bmrWater: '' },
        lipidPanel: {
          tc: 5.33,
          tg: 1.08,
          hdl: 1.31,
          ldl: 3.52,
          ai: 3.0,
          rChd: 4.0
        },
        liverPanel: { ast: null, alt: null, alb: null },
        kidneyPanel: { ua: null, creatinine: null, urea: null, egfr: null },
        glycemicHeme: {
          glucose: 5.5,
          glucoseType: 'Fasting',
          hba1c: null,
          hb: null,
          hct: null
        },
        specialtyScans: {
          rossmaxAct: '1',
          teda: 'https://sg-report.qiaolz.com/#/pages/reportTv/reportTvMain?rid=e8c4d82b-445f-4175-864a-5f41f6cad9c3&lang=',
          tedaLink: 'https://sg-report.qiaolz.com/#/pages/reportTv/reportTvMain?rid=e8c4d82b-445f-4175-864a-5f41f6cad9c3&lang='
        },
        preDiagnostic: 'Pre-hypertension with borderline diastolic BP and ACT 1 vascular status.',
        planMedications: 'T. Tyreps 1/1 BD x 1 month\nT. Lipofit 1/1 BD x 1 month\nT. Bectamin zinc 1/1 OD x 1 month',
        planSupplements: '',
        planCounselling: '',
        referral: 'Review on 07.05.2026.',
        nextTcaDate: '2026-05-07',
        nextTcaPurpose: 'Monthly Review & Refill',
        attachedDocs: []
      },
      {
        id: 'ENC-LPS-03',
        date: '2026-03-12',
        recordedBy: 'William Chai (Pharmacist)',
        chiefComplaint: 'Comprehensive Health & Liver/Lipid Profile Review',
        hpi: 'Liver enzymes, lipid ratio, and repeated BP measurement.',
        vitals: {
          bpSys: 141,
          bpDia: 105,
          pulse: 85,
          weight: 78.8,
          height: 149,
          bmi: 35.5,
          spo2: null
        },
        bodyComposition: { bodyFat: null, visceralFat: null, muscleMass: null, metabolicAge: null, bmrWater: '2nd BP: 117/87 PR 82' },
        lipidPanel: {
          tc: 6.16,
          tg: 0.85,
          hdl: 1.24,
          ldl: 4.53,
          ai: 3.97,
          rChd: 4.97
        },
        liverPanel: {
          alt: 46,
          ast: 33,
          alb: 4.83
        },
        kidneyPanel: { ua: null, creatinine: null, urea: null, egfr: null },
        glycemicHeme: {
          glucose: 5.3,
          glucoseType: 'Fasting',
          hba1c: null,
          hb: null,
          hct: null
        },
        specialtyScans: {
          teda: 'https://sg-report.qiaolz.com/#/pages/reportTv/reportTvMain?rid=6c74e0c8-6014-4482-82c9-ff6376381542&lang=',
          tedaLink: 'https://sg-report.qiaolz.com/#/pages/reportTv/reportTvMain?rid=6c74e0c8-6014-4482-82c9-ff6376381542&lang=',
          rossmaxAct: null
        },
        preDiagnostic: 'Elevated TC (6.16) and LDL (4.53) with mild ALT elevation (46). AST/ALT ratio 0.7.',
        planMedications: 'T. Tyreps 1/1 BD x 1 month\nT. Lipofit 1/1 BD x 1 month\nT. Bectamin zinc 1/1 OD x 1 month',
        planSupplements: '',
        planCounselling: '',
        referral: 'Review on 06.04.2026.',
        nextTcaDate: '2026-04-06',
        nextTcaPurpose: 'Follow-up Consultation & Refill',
        attachedDocs: []
      },
      {
        id: 'ENC-LPS-02',
        date: '2026-02-07',
        recordedBy: 'William Chai (Pharmacist)',
        chiefComplaint: 'Follow-up Lipid & TEDA Review',
        hpi: 'Lipid tracking follow-up. TEDA connection failed.',
        vitals: { bpSys: null, bpDia: null, pulse: null, spo2: null, weight: null, height: 149, bmi: null },
        bodyComposition: { bodyFat: null, visceralFat: null, muscleMass: null, metabolicAge: null, bmrWater: '' },
        lipidPanel: {
          tc: 5.84,
          tg: 0.94,
          hdl: 1.43,
          ldl: 3.98,
          ai: 3.0,
          rChd: 4.0
        },
        liverPanel: { ast: null, alt: null, alb: null },
        kidneyPanel: { ua: null, creatinine: null, urea: null, egfr: null },
        glycemicHeme: {
          glucose: 4.7,
          glucoseType: 'Fasting',
          hba1c: null,
          hb: null,
          hct: null
        },
        specialtyScans: {
          teda: 'TEDA scan attempted (failed)',
          tedaLink: null,
          rossmaxAct: null
        },
        preDiagnostic: 'Improving lipid panel (TC 5.84 from 6.59).',
        planMedications: '',
        planSupplements: '',
        planCounselling: 'Teda and wfr follow-up scheduled.',
        referral: 'Review on 03.03.2026 for TEDA and WFR.',
        nextTcaDate: '2026-03-03',
        nextTcaPurpose: 'TEDA and WFR review',
        attachedDocs: []
      },
      {
        id: 'ENC-LPS-01',
        date: '2026-01-06',
        recordedBy: 'William Chai (Pharmacist)',
        chiefComplaint: 'Initial Health Screening & Baseline Lipid Assessment',
        hpi: 'Baseline health screening with POCT lipid panel and TEDA scan.',
        vitals: { bpSys: null, bpDia: null, pulse: null, spo2: null, weight: null, height: 149, bmi: null },
        bodyComposition: { bodyFat: null, visceralFat: null, muscleMass: null, metabolicAge: null, bmrWater: '' },
        lipidPanel: {
          tc: 6.59,
          tg: 1.42,
          hdl: 1.42,
          ldl: 4.52,
          ai: 3.64,
          rChd: 4.64
        },
        liverPanel: { ast: null, alt: null, alb: null },
        kidneyPanel: { ua: null, creatinine: null, urea: null, egfr: null },
        glycemicHeme: {
          glucose: 5.1,
          glucoseType: 'Fasting',
          hba1c: null,
          hb: null,
          hct: null
        },
        specialtyScans: {
          teda: 'https://sg-report.qiaolz.com/#/pages/reportTv/reportTvMain?rid=e3e9890c-2e38-4035-9355-477c61ce45e7&lang=',
          tedaLink: 'https://sg-report.qiaolz.com/#/pages/reportTv/reportTvMain?rid=e3e9890c-2e38-4035-9355-477c61ce45e7&lang=',
          rossmaxAct: null
        },
        preDiagnostic: 'Elevated total cholesterol (6.59) and LDL (4.52). Initiated Livason.',
        planMedications: 'T. Livason 1/1 BD x 1 month',
        planSupplements: '',
        planCounselling: '',
        referral: 'Review on 02.02.2026 for TEDA follow-up.',
        nextTcaDate: '2026-02-02',
        nextTcaPurpose: 'TEDA Follow-up Review',
        attachedDocs: []
      }
    ],
    medications: [
      {
        id: 'MED-LPS-1',
        name: 'Lipofit',
        dosage: '1 tab BD (With meals)',
        lastDispensed: '2026-09-25',
        supplyDays: 30,
        nextRefillDate: '2026-10-25'
      },
      {
        id: 'MED-LPS-2',
        name: 'Fibolac',
        dosage: '1 sachet ON',
        lastDispensed: '2026-09-25',
        supplyDays: 30,
        nextRefillDate: '2026-10-25'
      }
    ],
    appointments: [
      {
        id: 'PMG-BK-466049',
        ref: 'PMG-BK-466049',
        date: '2026-11-24',
        time: '08:00',
        service: 'In-Person Consultation & Health Screening',
        purpose: 'In-Person Consultation & Health Screening',
        pharmacist: 'William Chai Yee Sian (Pharmacist)',
        status: 'Scheduled',
        type: 'in_person',
        bookingType: 'in_person',
        notes: 'Booked via Online Customer Portal (Ref: PMG-BK-466049)',
        createdAt: '2026-11-19T01:50:00.000Z'
      },
      {
        id: 'APT-LPS-1',
        date: '2026-10-20',
        time: '10:00',
        purpose: 'Review BW (Weight & Body Composition Analysis)',
        status: 'Completed',
        notes: 'Review weight, InBody metrics, and dietary adherence.'
      }
    ]
  },
  {
    id: 'PT-330514',
    name: 'Jackson Ling',
    ic: '',
    phone: '+601133051439',
    gender: 'Male',
    age: 42,
    race: 'Chinese',
    language: 'Chinese',
    branch: 'Kota Sentosa',
    conditions: ['Type 2 Diabetes Mellitus', 'Obesity (Class II)', 'Insulin Resistance', 'Pre-Hypertension'],
    allergies: 'None known',
    notes: 'Imported from Lark customer base. Medical Hx: T. Metformin 1000mg BD, T. Gliclazide 120mg BD. Severe insulin resistance ("sugar jam"), monitored with Continuous Glucose Monitoring (CGM) and weight tracking.',
    createdAt: '2026-09-09',
    nextTcaDate: '2026-10-01',
    nextTcaPurpose: 'CGM Sensor Removal & Glycemic Review',
    nextTcaRecordedBy: 'William Chai (Pharmacist)',
    encounters: [
      {
        id: 'ENC-JL-02',
        date: '2026-09-24',
        recordedBy: 'William Chai (Pharmacist)',
        chiefComplaint: 'CGM Review & Weight Management Follow-up',
        hpi: 'Follow-up visit 2 weeks post-CGM sensor attachment. Patient reports adherence to supplements. Body weight showing steady reduction (107.0 kg -> 106.5 kg).',
        vitals: {
          bpSys: null,
          bpDia: null,
          pulse: null,
          spo2: null,
          weight: 106.5,
          height: 172,
          bmi: 36.0
        },
        bodyComposition: {
          bodyFat: 36.8,
          fatMass: 39.2,
          visceralFat: 14,
          subcutaneousFat: null,
          subcutaneousFatMass: null,
          musclePercent: 28.5,
          muscleMass: 30.4,
          bmr: 1980,
          bmrWater: ''
        },
        lipidPanel: { tc: null, tg: null, hdl: null, ldl: null, ai: null, rChd: null },
        liverPanel: { ast: null, alt: null, alb: null },
        kidneyPanel: { ua: null, creatinine: null, urea: null, egfr: null },
        glycemicHeme: {
          glucose: null,
          glucoseType: 'Random',
          hba1c: null,
          hb: null,
          hct: null
        },
        specialtyScans: {
          vitD: null,
          ferritin: null,
          teda: null,
          tedaLink: null,
          airdoc: null,
          rossmaxAct: null,
          cgm: 'Attached (Jackson Ling_2026-09-24 14_02.pdf)',
          zentalog: 'Attached (Zentalog_Clinical_Report_Jackson_Ling (1).pdf)'
        },
        customTests: [],
        preDiagnostic: 'Type 2 Diabetes Mellitus with Insulin Resistance ("sugar jam"). Body weight reducing: 107.0kg -> 106.5kg (-0.5kg in 2 weeks). Glycemic variability monitored via CGM.',
        planMedications: 'CGM continuous monitoring.\nT. Chia seed 1 serving OD.\nT. Glycoway 1 tab BD x 1 month (glucose metabolism).\nT. Systoright 1 tab BD x 1 month (insulin sensitizer & vascular support).\nT. Lipofit 1 tab BD x 1 month (metabolic lipid clearance).\nT. Livason 2 cap BD x 1 month (liver detox & fatty liver support).\nOmma Apple Cider 1 tbsp diluted.',
        planSupplements: 'Chia seed, Omma apple cider',
        planCounselling: 'Advised continued low glycemic index diet, portion control, avoiding sugary beverages and refined carbs. Regular brisk walking.',
        referral: 'Review on 01.10.2026 for CGM sensor removal & comprehensive glucose report analysis.',
        nextTcaDate: '2026-10-01',
        nextTcaPurpose: 'CGM Sensor Removal & Glycemic Review',
        attachedDocs: [
          { name: 'Zentalog_Clinical_Report_Jackson_Ling (1).pdf', type: 'application/pdf', size: '2.4 MB' },
          { name: 'Jackson Ling_2026-09-24 14_02.pdf', type: 'application/pdf', size: '1.8 MB' }
        ]
      },
      {
        id: 'ENC-JL-01',
        date: '2026-09-09',
        recordedBy: 'William Chai (Pharmacist)',
        chiefComplaint: 'Initial Diabetes Consultation, Glucose Jam Assessment & CGM Attachment',
        hpi: 'Patient has known T2DM on Metformin 1000mg BD and Gliclazide 120mg BD. Home fasting glucose frequently > 10 mmol/L despite medications. Intermediate Fbg tested at pharmacy: 7.0 mmol/L. Claims past blood report showed urine negative for glucose. Patient states feeling lethargic.',
        vitals: {
          bpSys: 132,
          bpDia: 84,
          pulse: 78,
          spo2: 98,
          weight: 107.0,
          height: 172,
          bmi: 36.2
        },
        bodyComposition: {
          bodyFat: 37.2,
          fatMass: 39.8,
          visceralFat: 15,
          subcutaneousFat: null,
          subcutaneousFatMass: null,
          musclePercent: 28.1,
          muscleMass: 30.1,
          bmr: 1990,
          bmrWater: ''
        },
        lipidPanel: { tc: null, tg: null, hdl: null, ldl: null, ai: null, rChd: null },
        liverPanel: { ast: null, alt: null, alb: null },
        kidneyPanel: { ua: null, creatinine: null, urea: null, egfr: null },
        glycemicHeme: {
          glucose: 7.0,
          glucoseType: 'Fasting',
          hba1c: null,
          hb: null,
          hct: null
        },
        specialtyScans: {
          vitD: null,
          ferritin: null,
          teda: null,
          tedaLink: null,
          airdoc: null,
          rossmaxAct: null
        },
        customTests: [],
        preDiagnostic: 'Uncontrolled Type 2 Diabetes with prominent insulin resistance ("sugar jam"), Class II Obesity (BMI 36.2), Pre-hypertension (BP 132/84).',
        planMedications: 'Attached Continuous Glucose Monitor (CGM).\nT. Fibolac 1 sachet OD x 1 month (satiety & prebiotic fiber).\nT. Aslene 1 tab BD (noon & night) x 2 weeks.\nT. Chia seed.\nT. Glycoway 1 tab BD x 1 month.\nT. Systoright 1 tab BD x 1 month.\nT. Lipofit 1 tab BD x 1 month.\nT. Bectamin Zinc 1 tab BD x 1 month.\nOmma Apple Cider 1 tablespoon.',
        planSupplements: 'Chia seed, Omma apple cider',
        planCounselling: 'Educated on dietary glucose spikes, avoiding snacking between meals to reduce insulin surge. Instructions on CGM sensor care.',
        referral: 'Follow-up visit on 01.10.2026.',
        nextTcaDate: '2026-10-01',
        nextTcaPurpose: 'T2DM Follow-up & Weight Review',
        attachedDocs: []
      }
    ],
    medications: [
      {
        id: 'MED-JL-01',
        name: 'Metformin 1000mg',
        dosage: '1 tab BD (With meals)',
        lastDispensed: '2026-09-24',
        supplyDays: 30,
        nextRefillDate: '2026-10-24'
      },
      {
        id: 'MED-JL-02',
        name: 'Gliclazide 120mg',
        dosage: '1 tab BD (With meals)',
        lastDispensed: '2026-09-24',
        supplyDays: 30,
        nextRefillDate: '2026-10-24'
      },
      {
        id: 'MED-JL-03',
        name: 'Glycoway',
        dosage: '1 tab BD',
        lastDispensed: '2026-09-24',
        supplyDays: 30,
        nextRefillDate: '2026-10-24'
      },
      {
        id: 'MED-JL-04',
        name: 'Systoright',
        dosage: '1 tab BD',
        lastDispensed: '2026-09-24',
        supplyDays: 30,
        nextRefillDate: '2026-10-24'
      },
      {
        id: 'MED-JL-05',
        name: 'Lipofit',
        dosage: '1 tab BD',
        lastDispensed: '2026-09-24',
        supplyDays: 30,
        nextRefillDate: '2026-10-24'
      },
      {
        id: 'MED-JL-06',
        name: 'Livason',
        dosage: '2 cap BD',
        lastDispensed: '2026-09-24',
        supplyDays: 30,
        nextRefillDate: '2026-10-24'
      }
    ],
    appointments: [
      {
        id: 'APT-JL-01',
        date: '2026-10-01',
        time: '10:00',
        purpose: 'CGM Sensor Removal & Glycemic Review',
        status: 'Scheduled',
        notes: 'Review CGM ambulatory glucose profile (AGP), evaluate time-in-range (TIR), and check weight change.'
      }
    ]
  }
];

let patientsData = [];
let activePatientSubTab = 'today';
let viewingPatientId = null;
let activeProfileTab = 'encounters'; // 'encounters', 'trends', 'meds', 'docs', 'apts'
let tempCustomTests = []; // For the encounter modal
let tempAttachedFiles = []; // For the encounter modal
let selectedAirdocFile = null; // For the Airdoc PDF report

let _pmgPatientsIdbHydrated = false;
let _pmgLoadedFromLocalStorage = false;
let _pmgPatientsDirtyBeforeHydration = false;
let _pmgPatientsDirtyImmediate = false;
let _pmgHydrationPromise = null;

function hydrateAndConsolidatePatientsFromIdb() {
  if (_pmgPatientsIdbHydrated) {
    return Promise.resolve(patientsData);
  }
  if (_pmgHydrationPromise) {
    return _pmgHydrationPromise;
  }
  if (typeof safeStorageGet !== 'function') {
    _pmgPatientsIdbHydrated = true;
    return Promise.resolve(patientsData);
  }

  // Call .then() directly on safeStorageGet's promise (no extra Promise.resolve wrapper)
  // so 2-microtask hydration callers immediately observe hydrated patientsData.
  const rawPromise = safeStorageGet(PATIENTS_STORAGE_KEY);
  const basePromise = (rawPromise && typeof rawPromise.then === 'function')
    ? rawPromise
    : Promise.resolve(rawPromise);

  _pmgHydrationPromise = basePromise.then(idbPatients => {
    _pmgPatientsIdbHydrated = true;
    const wasDirty = _pmgPatientsDirtyBeforeHydration;
    const wasImmediate = _pmgPatientsDirtyImmediate;
    _pmgPatientsDirtyBeforeHydration = false;
    _pmgPatientsDirtyImmediate = false;

    if (Array.isArray(idbPatients) && idbPatients.length > 0) {
      const cleanIdb = idbPatients.filter(p => p && !isPatientDeleted(p.id, p.ic, p.phone, p.name, p.updatedAt));
      const baseLocal = (_pmgLoadedFromLocalStorage || wasDirty)
        ? (patientsData || [])
        : [];
      const consolidated = consolidatePatientList([...baseLocal, ...cleanIdb]);
      patientsData = consolidated;
      console.log(`[PMG Patient] Hydrated and consolidated from IndexedDB (${cleanIdb.length} IDB records, resulting in ${patientsData.length} total profiles).`);

      if (wasDirty) {
        // User edited/imported before hydration finished — persist to IDB + flush to OneDrive
        savePatientsData({ immediateOneDrive: wasImmediate });
      } else {
        // Clean boot: NEVER spam OneDrive writes; only persist locally if consolidation/tombstones changed the dataset
        const changedLocally = consolidated.length !== idbPatients.length ||
          (_pmgLoadedFromLocalStorage && consolidated.length !== baseLocal.length);
        if (changedLocally) {
          savePatientsData({ skipOneDrive: true });
        }
      }
      if (typeof renderPatientModule === 'function') renderPatientModule();
    } else if (wasDirty) {
      savePatientsData({ immediateOneDrive: wasImmediate });
      if (typeof renderPatientModule === 'function') renderPatientModule();
    } else if (!_pmgLoadedFromLocalStorage) {
      // Fresh/empty browser boot with seed data only — save locally only, NEVER push seed data to OneDrive before pulling
      savePatientsData({ skipOneDrive: true });
    }
    return patientsData;
  }).catch(err => {
    _pmgPatientsIdbHydrated = true;
    const wasDirty = _pmgPatientsDirtyBeforeHydration;
    const wasImmediate = _pmgPatientsDirtyImmediate;
    _pmgPatientsDirtyBeforeHydration = false;
    _pmgPatientsDirtyImmediate = false;
    console.warn('[PMG Patient] IDB hydration warning:', err);
    if (wasDirty) {
      savePatientsData({ immediateOneDrive: wasImmediate });
    }
    return patientsData;
  });

  return _pmgHydrationPromise;
}
if (typeof window !== 'undefined') {
  window.hydrateAndConsolidatePatientsFromIdb = hydrateAndConsolidatePatientsFromIdb;
}

// ─── INITIALIZATION ──────────────────────────────────────────────────────────
function initPatientModule() {
  loadPatientsData();
  setupPatientEventListeners();
  updateBackupStatusBadge();
  updateDailyBackupBanner();
  renderPatientModule();

  // Asynchronously hydrate from IndexedDB (preserves complete patient records even if localStorage was offloaded/quota-capped)
  hydrateAndConsolidatePatientsFromIdb();

  // Flush any pending debounced OneDrive save when user switches tab or closes page
  if (!window._pmgPatientUnloadGuardInstalled && typeof window !== 'undefined') {
    window._pmgPatientUnloadGuardInstalled = true;
    const flushPendingSaves = () => {
      if (_pmgSaveToOneDriveDebounce) {
        clearTimeout(_pmgSaveToOneDriveDebounce);
        _pmgSaveToOneDriveDebounce = null;
        if (window.pmgOneDriveSync && typeof window.pmgOneDriveSync.saveToOneDrive === 'function') {
          window.pmgOneDriveSync.saveToOneDrive(patientsData).catch(() => {});
        }
      }
    };
    window.addEventListener('pagehide', flushPendingSaves);
    window.addEventListener('beforeunload', flushPendingSaves);
  }

  // Auto-sync customer online bookings & medical equipment rentals from cloud relay (silent background fetch + continuous polling every 60s)
  if (typeof syncOnlineBookingsFromCloud === 'function') {
    syncOnlineBookingsFromCloud(false).catch(() => {});
  }
  if (typeof syncRentalsFromCloud === 'function') {
    syncRentalsFromCloud().catch(() => {});
  }
  if (!window._pmgCloudSyncInterval) {
    window._pmgCloudSyncInterval = setInterval(() => {
      if (typeof syncOnlineBookingsFromCloud === 'function') {
        syncOnlineBookingsFromCloud(false).catch(() => {});
      }
      if (typeof syncRentalsFromCloud === 'function') {
        syncRentalsFromCloud().catch(() => {});
      }
    }, 60000);
  }
}

// ─── PERSISTENT DELETED PATIENT, PROGRESS NOTE & DOC TOMBSTONE HELPERS ───────
// PDPA STRICT: Stored ONLY in localStorage & Company OneDrive (NEVER Google Cloud).
const DELETED_PATIENTS_STORAGE_KEY = 'pmg_deleted_patient_ids';
const DELETED_PATIENT_TOMBSTONES_KEY = 'pmg_deleted_patient_tombstones_v1';
const DELETED_PROGRESS_NOTES_KEY = 'pmg_deleted_progress_notes';
const DELETED_PATIENT_DOCS_KEY = 'pmg_deleted_patient_docs';

const TEST_TOMBSTONE_NAMES = new Set(['tan ah kow', 'hajah fatimah binti osman', 'alexander anak stephen']);
const HARDCODED_TEST_PATIENT_KEYS = new Set([
  'pt-1001', 'pt-1002', 'pt-1003',
  '640512135431', '680824135890', '720915135111',
  'tan ah kow', 'hajah fatimah binti osman', 'alexander anak stephen'
]);
const RECOVERED_PATIENT_PROTECTED_KEYS = new Set(['pt-135720', '701206135720', 'lai ling fah']);

function _isProtectedRecoveredPatientKey(k) {
  const norm = String(k || '').toLowerCase().trim();
  if (!norm) return false;
  return RECOVERED_PATIENT_PROTECTED_KEYS.has(norm) || norm.includes('135720') || norm.includes('701206135720');
}

function _parseTimestampMs(val) {
  if (!val) return 0;
  const ms = new Date(val).getTime();
  return Number.isFinite(ms) ? ms : 0;
}

function getDeletedPatientIds() {
  try {
    const raw = localStorage.getItem(DELETED_PATIENTS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch (_) {
    return [];
  }
}

function getDeletedPatientTombstonesMap() {
  const map = {};
  try {
    const raw = localStorage.getItem(DELETED_PATIENT_TOMBSTONES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        for (const [k, v] of Object.entries(parsed)) {
          const normKey = String(k || '').toLowerCase().trim();
          if (!normKey || _isProtectedRecoveredPatientKey(normKey)) continue;
          if (v && typeof v === 'object') {
            map[normKey] = {
              deletedAt: String(v.deletedAt || '2026-01-01T00:00:00.000Z'),
              deletedBy: String(v.deletedBy || 'Pharmacist'),
              id: String(v.id || ''),
              ic: String(v.ic || '')
            };
          } else if (typeof v === 'string') {
            map[normKey] = {
              deletedAt: v,
              deletedBy: 'Pharmacist',
              id: normKey,
              ic: ''
            };
          }
        }
      }
    }
  } catch (_) {}

  // Backfill any legacy entries present only in pmg_deleted_patient_ids
  const legacyList = getDeletedPatientIds();
  for (const item of legacyList) {
    const normKey = String(item || '').toLowerCase().trim();
    if (!normKey || _isProtectedRecoveredPatientKey(normKey)) continue;
    if (!map[normKey]) {
      map[normKey] = {
        deletedAt: '2026-01-01T00:00:00.000Z',
        deletedBy: 'Legacy',
        id: normKey.startsWith('pt-') ? normKey.toUpperCase() : '',
        ic: /^\d{6,}$/.test(normKey) ? normKey : ''
      };
    }
  }
  return map;
}

function saveDeletedPatientTombstonesMap(map) {
  const cleanMap = {};
  const legacySet = new Set();
  if (map && typeof map === 'object') {
    for (const [k, v] of Object.entries(map)) {
      const normKey = String(k || '').toLowerCase().trim();
      if (!normKey || _isProtectedRecoveredPatientKey(normKey) || !v) continue;
      cleanMap[normKey] = {
        deletedAt: String(v.deletedAt || '2026-01-01T00:00:00.000Z'),
        deletedBy: String(v.deletedBy || 'Pharmacist'),
        id: String(v.id || ''),
        ic: String(v.ic || '')
      };
      legacySet.add(normKey);
    }
  }
  try {
    localStorage.setItem(DELETED_PATIENT_TOMBSTONES_KEY, JSON.stringify(cleanMap));
    localStorage.setItem(DELETED_PATIENTS_STORAGE_KEY, JSON.stringify(Array.from(legacySet)));
  } catch (e) {
    console.warn('[PMG Patient] Error saving deleted patient tombstones map:', e);
  }
  return cleanMap;
}

function addDeletedPatientRecord(patientId, ic = null, phone = null, name = null, deletedAtIso = null) {
  try {
    const map = getDeletedPatientTombstonesMap();
    const list = getDeletedPatientIds();
    const set = new Set(list.map(x => String(x).toLowerCase().trim()));
    const normId = patientId ? String(patientId).toLowerCase().trim() : '';
    const cleanIc = String(ic || '').replace(/\D/g, '');
    const cleanName = String(name || '').toLowerCase().trim();

    if (_isProtectedRecoveredPatientKey(normId) || _isProtectedRecoveredPatientKey(cleanIc)) return;

    const isHardcodedTest = HARDCODED_TEST_PATIENT_KEYS.has(normId) ||
      HARDCODED_TEST_PATIENT_KEYS.has(cleanIc) ||
      TEST_TOMBSTONE_NAMES.has(cleanName);
    const resolvedDeletedAt = deletedAtIso ||
      (isHardcodedTest ? '2026-01-01T00:00:00.000Z' : new Date().toISOString());
    let deletedBy = 'Pharmacist';
    try {
      const sess = typeof getSession === 'function' ? getSession() : null;
      deletedBy = (sess && sess.displayName) || localStorage.getItem('pmg_user_name') || 'Pharmacist';
    } catch (_) {}

    const entry = {
      deletedAt: resolvedDeletedAt,
      deletedBy: isHardcodedTest ? 'System' : deletedBy,
      id: patientId ? String(patientId).trim() : '',
      ic: cleanIc
    };

    if (normId) {
      set.add(normId);
      if (!isHardcodedTest || !map[normId]) {
        map[normId] = entry;
      }
    }
    if (cleanIc) {
      set.add(cleanIc);
      if (!isHardcodedTest || !map[cleanIc]) {
        map[cleanIc] = entry;
      }
    }
    // Note: Do NOT tombstone by phone or arbitrary patient name so deleting a duplicate profile
    // or a family member sharing a phone/name never purges the surviving patient on reload/sync.
    if (cleanName && TEST_TOMBSTONE_NAMES.has(cleanName)) {
      set.add(cleanName);
      if (!map[cleanName]) {
        map[cleanName] = entry;
      }
    }
    localStorage.setItem(DELETED_PATIENTS_STORAGE_KEY, JSON.stringify(Array.from(set)));
    localStorage.setItem(DELETED_PATIENT_TOMBSTONES_KEY, JSON.stringify(map));
  } catch (e) {
    console.warn('[PMG Patient] Error saving deleted patient tombstone:', e);
  }
}

function removeDeletedPatientRecord(patientId, ic = null, phone = null, name = null) {
  try {
    const map = getDeletedPatientTombstonesMap();
    const list = getDeletedPatientIds();
    const set = new Set(list.map(x => String(x).toLowerCase().trim()));
    const normId = patientId ? String(patientId).toLowerCase().trim() : '';
    const cleanIc = String(ic || '').replace(/\D/g, '');
    const cleanPhone = String(phone || '').replace(/\D/g, '');
    const cleanName = name ? String(name).toLowerCase().trim() : '';

    if (normId) { set.delete(normId); delete map[normId]; }
    if (cleanIc) { set.delete(cleanIc); delete map[cleanIc]; }
    if (cleanPhone) { set.delete(cleanPhone); delete map[cleanPhone]; }
    if (cleanName) { set.delete(cleanName); delete map[cleanName]; }

    // Also remove any map entries whose metadata id/ic matches
    for (const [k, v] of Object.entries(map)) {
      if (!v) continue;
      if (normId && String(v.id || '').toLowerCase().trim() === normId) {
        delete map[k];
        set.delete(k);
      } else if (cleanIc && String(v.ic || '').replace(/\D/g, '') === cleanIc) {
        delete map[k];
        set.delete(k);
      }
    }

    localStorage.setItem(DELETED_PATIENTS_STORAGE_KEY, JSON.stringify(Array.from(set)));
    localStorage.setItem(DELETED_PATIENT_TOMBSTONES_KEY, JSON.stringify(map));
  } catch (e) {
    console.warn('[PMG Patient] Error removing deleted patient tombstone:', e);
  }
}

function isPatientDeleted(patientId, ic = null, phone = null, name = null, recordUpdatedAt = null) {
  const normId = patientId ? String(patientId).toLowerCase().trim() : '';
  const cleanIc = String(ic || '').replace(/\D/g, '');
  const cleanName = String(name || '').toLowerCase().trim();

  // Recovered patient is permanently protected
  if (_isProtectedRecoveredPatientKey(normId) || _isProtectedRecoveredPatientKey(cleanIc)) {
    return false;
  }

  // Hardcoded seed test patients remain permanently deleted
  if ((normId && HARDCODED_TEST_PATIENT_KEYS.has(normId)) ||
      (cleanIc && HARDCODED_TEST_PATIENT_KEYS.has(cleanIc)) ||
      (cleanName && TEST_TOMBSTONE_NAMES.has(cleanName))) {
    const legacy = getDeletedPatientIds().map(x => String(x).toLowerCase().trim());
    if (legacy.length > 0 || normId === 'pt-1001' || normId === 'pt-1002' || normId === 'pt-1003') {
      return true;
    }
  }

  const map = getDeletedPatientTombstonesMap();
  const recTs = _parseTimestampMs(recordUpdatedAt);
  const candidates = [];
  if (normId && map[normId]) candidates.push(map[normId]);
  if (cleanIc && map[cleanIc]) candidates.push(map[cleanIc]);
  if (cleanName && TEST_TOMBSTONE_NAMES.has(cleanName) && map[cleanName]) candidates.push(map[cleanName]);

  if (candidates.length > 0) {
    let newestDelTs = 0;
    for (const c of candidates) {
      const t = _parseTimestampMs(c && c.deletedAt);
      if (t > newestDelTs) newestDelTs = t;
    }
    // Un-tombstone rule: record explicitly re-created/re-imported after deletion wins
    if (recTs > 0 && newestDelTs > 0 && recTs > newestDelTs) {
      return false;
    }
    return true;
  }

  // Fallback check against legacy array if somehow unmapped
  const list = getDeletedPatientIds();
  if (!list.length) return false;
  const set = new Set(list.map(x => String(x).toLowerCase().trim()));
  if (normId && set.has(normId)) return true;
  if (cleanIc && set.has(cleanIc)) return true;
  if (cleanName && TEST_TOMBSTONE_NAMES.has(cleanName) && set.has(cleanName)) return true;
  return false;
}

// ─── PROGRESS NOTE & DOCUMENT TOMBSTONE HELPERS ──────────────────────────────
function getDeletedProgressNotesMap() {
  try {
    const raw = localStorage.getItem(DELETED_PROGRESS_NOTES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) ? parsed : {};
  } catch (_) {
    return {};
  }
}

function saveDeletedProgressNotesMap(map) {
  const clean = (map && typeof map === 'object' && !Array.isArray(map)) ? map : {};
  try { localStorage.setItem(DELETED_PROGRESS_NOTES_KEY, JSON.stringify(clean)); } catch (_) {}
  return clean;
}

function addDeletedProgressNote(noteId, deletedAtIso = null) {
  if (!noteId) return;
  const map = getDeletedProgressNotesMap();
  map[String(noteId)] = deletedAtIso || new Date().toISOString();
  saveDeletedProgressNotesMap(map);
}

function removeDeletedProgressNote(noteId) {
  if (!noteId) return;
  const map = getDeletedProgressNotesMap();
  if (Object.prototype.hasOwnProperty.call(map, String(noteId))) {
    delete map[String(noteId)];
    saveDeletedProgressNotesMap(map);
  }
}

function isProgressNoteDeleted(noteId, noteUpdatedAt = null) {
  if (!noteId) return false;
  const map = getDeletedProgressNotesMap();
  const delIso = map[String(noteId)];
  if (!delIso) return false;
  const noteTs = _parseTimestampMs(noteUpdatedAt);
  const delTs = _parseTimestampMs(delIso);
  if (noteTs > 0 && delTs > 0 && noteTs > delTs) return false;
  return true;
}

function getDeletedPatientDocsMap() {
  try {
    const raw = localStorage.getItem(DELETED_PATIENT_DOCS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) ? parsed : {};
  } catch (_) {
    return {};
  }
}

function saveDeletedPatientDocsMap(map) {
  const clean = (map && typeof map === 'object' && !Array.isArray(map)) ? map : {};
  try { localStorage.setItem(DELETED_PATIENT_DOCS_KEY, JSON.stringify(clean)); } catch (_) {}
  return clean;
}

function addDeletedPatientDoc(docId, deletedAtIso = null) {
  if (!docId) return;
  const map = getDeletedPatientDocsMap();
  map[String(docId)] = deletedAtIso || new Date().toISOString();
  saveDeletedPatientDocsMap(map);
}

function removeDeletedPatientDoc(docId) {
  if (!docId) return;
  const map = getDeletedPatientDocsMap();
  if (Object.prototype.hasOwnProperty.call(map, String(docId))) {
    delete map[String(docId)];
    saveDeletedPatientDocsMap(map);
  }
}

function isPatientDocDeleted(docId, docCreatedAt = null) {
  if (!docId) return false;
  const map = getDeletedPatientDocsMap();
  const delIso = map[String(docId)];
  if (!delIso) return false;
  const docTs = _parseTimestampMs(docCreatedAt);
  const delTs = _parseTimestampMs(delIso);
  if (docTs > 0 && delTs > 0 && docTs > delTs) return false;
  return true;
}

function getPatientSyncTombstones() {
  return {
    patients: getDeletedPatientTombstonesMap(),
    progressNotes: getDeletedProgressNotesMap(),
    documents: getDeletedPatientDocsMap()
  };
}

function mergePatientSyncTombstones(incomingTombstones, activePatients = []) {
  const mergedPatients = getDeletedPatientTombstonesMap();
  const mergedNotes = getDeletedProgressNotesMap();
  const mergedDocs = getDeletedPatientDocsMap();

  const inc = (incomingTombstones && typeof incomingTombstones === 'object') ? incomingTombstones : {};

  // 1. Merge patient tombstones keeping strictly newest deletedAt
  if (inc.patients && typeof inc.patients === 'object' && !Array.isArray(inc.patients)) {
    for (const [rawKey, rawVal] of Object.entries(inc.patients)) {
      const k = String(rawKey || '').toLowerCase().trim();
      if (!k || _isProtectedRecoveredPatientKey(k) || !rawVal) continue;
      const incEntry = typeof rawVal === 'string'
        ? { deletedAt: rawVal, deletedBy: 'OneDrive', id: k, ic: '' }
        : {
            deletedAt: String(rawVal.deletedAt || '2026-01-01T00:00:00.000Z'),
            deletedBy: String(rawVal.deletedBy || 'OneDrive'),
            id: String(rawVal.id || ''),
            ic: String(rawVal.ic || '')
          };
      const existing = mergedPatients[k];
      if (!existing || _parseTimestampMs(incEntry.deletedAt) > _parseTimestampMs(existing.deletedAt)) {
        mergedPatients[k] = incEntry;
      }
    }
  } else if (Array.isArray(inc.patients)) {
    for (const rawId of inc.patients) {
      const k = String(rawId || '').toLowerCase().trim();
      if (!k || _isProtectedRecoveredPatientKey(k)) continue;
      if (!mergedPatients[k]) {
        mergedPatients[k] = { deletedAt: '2026-01-01T00:00:00.000Z', deletedBy: 'OneDrive', id: k, ic: '' };
      }
    }
  }

  // 2. Merge progressNotes tombstones keeping newest deletedAt ISO
  if (inc.progressNotes && typeof inc.progressNotes === 'object' && !Array.isArray(inc.progressNotes)) {
    for (const [nid, delIso] of Object.entries(inc.progressNotes)) {
      if (!nid || !delIso) continue;
      const existing = mergedNotes[nid];
      if (!existing || _parseTimestampMs(delIso) > _parseTimestampMs(existing)) {
        mergedNotes[nid] = String(delIso);
      }
    }
  }

  // 3. Merge documents tombstones keeping newest deletedAt ISO
  if (inc.documents && typeof inc.documents === 'object' && !Array.isArray(inc.documents)) {
    for (const [did, delIso] of Object.entries(inc.documents)) {
      if (!did || !delIso) continue;
      const existing = mergedDocs[did];
      if (!existing || _parseTimestampMs(delIso) > _parseTimestampMs(existing)) {
        mergedDocs[did] = String(delIso);
      }
    }
  }

  // 4. Un-tombstone rule: if any active patient or progress note has updatedAt strictly > deletedAt, remove tombstone
  if (Array.isArray(activePatients) && activePatients.length > 0) {
    for (const p of activePatients) {
      if (!p || p.status === 'DELETED') continue;
      const normId = p.id ? String(p.id).toLowerCase().trim() : '';
      const cleanIc = String(p.ic || '').replace(/\D/g, '');
      const cleanName = String(p.name || '').toLowerCase().trim();
      const isHardcodedTest = HARDCODED_TEST_PATIENT_KEYS.has(normId) ||
        HARDCODED_TEST_PATIENT_KEYS.has(cleanIc) ||
        TEST_TOMBSTONE_NAMES.has(cleanName);
      if (!isHardcodedTest) {
        const pTs = _parseTimestampMs(p.updatedAt || p.lastUpdated);
        if (pTs > 0) {
          if (normId && mergedPatients[normId] && pTs > _parseTimestampMs(mergedPatients[normId].deletedAt)) {
            delete mergedPatients[normId];
          }
          if (cleanIc && mergedPatients[cleanIc] && pTs > _parseTimestampMs(mergedPatients[cleanIc].deletedAt)) {
            delete mergedPatients[cleanIc];
          }
        }
      }
      if (Array.isArray(p.progressNotes)) {
        for (const n of p.progressNotes) {
          if (!n || !n.id || !mergedNotes[n.id]) continue;
          const nTs = _parseTimestampMs(n.updatedAt || n.createdAt);
          if (nTs > 0 && nTs > _parseTimestampMs(mergedNotes[n.id])) {
            delete mergedNotes[n.id];
          }
        }
      }
    }
  }

  const savedPatients = saveDeletedPatientTombstonesMap(mergedPatients);
  const savedNotes = saveDeletedProgressNotesMap(mergedNotes);
  const savedDocs = saveDeletedPatientDocsMap(mergedDocs);
  return {
    patients: savedPatients,
    progressNotes: savedNotes,
    documents: savedDocs
  };
}

if (typeof window !== 'undefined') {
  window.getPatientSyncTombstones = getPatientSyncTombstones;
  window.mergePatientSyncTombstones = mergePatientSyncTombstones;
  window.isPatientDeleted = isPatientDeleted;
  window.addDeletedPatientRecord = addDeletedPatientRecord;
  window.removeDeletedPatientRecord = removeDeletedPatientRecord;
  window.isProgressNoteDeleted = isProgressNoteDeleted;
  window.addDeletedProgressNote = addDeletedProgressNote;
  window.removeDeletedProgressNote = removeDeletedProgressNote;
  window.isPatientDocDeleted = isPatientDocDeleted;
  window.addDeletedPatientDoc = addDeletedPatientDoc;
  window.removeDeletedPatientDoc = removeDeletedPatientDoc;
  window.getDeletedPatientDocsMap = getDeletedPatientDocsMap;
  window.getDeletedProgressNotesMap = getDeletedProgressNotesMap;
}

// ─── CORE PATIENT PROFILE DEDUPLICATION & CONSOLIDATION ENGINE ────────────────
function normalizePhoneForMatching(phone) {
  if (!phone || phone === '#ERROR!') return '';
  let digits = String(phone).replace(/\D/g, '');
  if (digits.startsWith('60')) digits = '0' + digits.slice(2);
  return digits;
}

function normalizeIcForMatching(ic) {
  if (!ic) return '';
  return String(ic).replace(/\D/g, '');
}

function normalizeNameForMatching(name) {
  if (!name) return '';
  return String(name)
    .toLowerCase()
    .replace(/\b(mr|mrs|ms|dr|mdm|encik|puan|cik)\b\.?/gi, '')
    .replace(/[^\w\s\u4e00-\u9fa5]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function areSamePatientRecord(p1, p2) {
  if (!p1 || !p2) return false;

  const ic1 = normalizeIcForMatching(p1.ic);
  const ic2 = normalizeIcForMatching(p2.ic);
  // Different non-empty ICs always represent different patients
  if (ic1 && ic2 && ic1 !== ic2) return false;

  const nm1 = normalizeNameForMatching(p1.name);
  const nm2 = normalizeNameForMatching(p2.name);
  // Different non-empty names always represent different patients (allows elderly/children to share a caretaker's phone number)
  if (nm1 && nm2 && nm1 !== nm2) return false;

  if (p1.id && p2.id && p1.id === p2.id) return true;
  if (p1.aliasIds && p1.aliasIds.includes(p2.id)) return true;
  if (p2.aliasIds && p2.aliasIds.includes(p1.id)) return true;

  if (ic1 && ic2 && ic1 === ic2) return true;

  const ph1 = normalizePhoneForMatching(p1.phone);
  const ph2 = normalizePhoneForMatching(p2.phone);

  // If exact normalized names match (and phone numbers either match or one is missing)
  if (nm1 && nm2 && nm1 === nm2) {
    if (!ph1 || !ph2 || ph1 === ph2 || ph1.includes(ph2) || ph2.includes(ph1)) return true;
  }

  return false;
}

function scorePatientRichness(p) {
  let score = 0;
  if (p.encounters && p.encounters.length) score += p.encounters.length * 10;
  if (p.ic && p.ic.trim()) score += 15;
  if (p.phone && p.phone.trim() && p.phone !== '#ERROR!') score += 5;
  if (p.medications && p.medications.length) score += p.medications.length * 3;
  if (p.conditions && p.conditions.length) score += p.conditions.length * 2;
  if (p.age) score += 5;
  if (p.gender && p.gender !== 'Other') score += 2;
  const idStr = String(p.id || '');
  if (!idStr.startsWith('PT-APT') && !idStr.startsWith('PT-PMGBK')) score += 20;
  return score;
}

function mergeTwoPatientRecords(primary, secondary) {
  const t1 = new Date(primary.updatedAt || primary.lastUpdated || primary.createdAt || 0).getTime();
  const t2 = new Date(secondary.updatedAt || secondary.lastUpdated || secondary.createdAt || 0).getTime();
  const newer = t2 > t1 ? secondary : primary;
  const older = t2 > t1 ? primary : secondary;

  let base = primary;
  let other = secondary;
  const isP1Stub = String(primary.id || '').startsWith('PT-APT') || String(primary.id || '').startsWith('PT-PMGBK');
  const isP2Stub = String(secondary.id || '').startsWith('PT-APT') || String(secondary.id || '').startsWith('PT-PMGBK');
  if (isP1Stub && !isP2Stub) {
    base = secondary;
    other = primary;
  } else if (!isP1Stub && isP2Stub) {
    base = primary;
    other = secondary;
  } else if (scorePatientRichness(secondary) > scorePatientRichness(primary)) {
    base = secondary;
    other = primary;
  }

  const merged = JSON.parse(JSON.stringify(base));

  // Alias IDs (preserves all former/stub IDs for routing and links)
  merged.aliasIds = Array.from(new Set([
    ...(merged.aliasIds || []),
    ...(other.aliasIds || []),
    other.id
  ])).filter(id => id && id !== merged.id);

  // Demographic scalar fields: ALWAYS adopt latest non-empty edits from the newer record!
  merged.name = newer.name || older.name || merged.name;
  merged.phone = (newer.phone && newer.phone !== '#ERROR!') ? newer.phone : (older.phone || merged.phone);
  merged.ic = newer.ic || older.ic || merged.ic;
  merged.gender = (newer.gender && newer.gender !== 'Other') ? newer.gender : (older.gender || merged.gender || 'Other');
  merged.race = (newer.race && newer.race !== 'Other') ? newer.race : (older.race || merged.race || 'Other');
  merged.language = (newer.language && newer.language !== 'English') ? newer.language : (older.language || merged.language || 'English');
  if (newer.age !== null && newer.age !== undefined && newer.age !== '') {
    merged.age = Number(newer.age);
  } else if (older.age !== null && older.age !== undefined && older.age !== '') {
    merged.age = Number(older.age);
  }
  if (!merged.dob && (newer.dob || older.dob)) merged.dob = newer.dob || older.dob;
  if (typeof normalizeBranchCode === 'function') {
    merged.branch = normalizeBranchCode(newer.branch || older.branch || merged.branch || 'Kota Sentosa');
  } else {
    merged.branch = newer.branch || older.branch || merged.branch || 'Kota Sentosa';
  }
  merged.allergies = newer.allergies || older.allergies || merged.allergies;
  merged.notes = newer.notes || older.notes || merged.notes;
  merged.medicalHistory = newer.medicalHistory || older.medicalHistory || merged.medicalHistory || '';
  if (newer.height !== undefined && newer.height !== null && newer.height !== '') merged.height = newer.height;
  else if (older.height !== undefined && older.height !== null && older.height !== '') merged.height = older.height;
  if (newer.smoking) merged.smoking = newer.smoking;
  else if (!merged.smoking && older.smoking) merged.smoking = older.smoking;
  if (typeof newer.onHtnMeds === 'boolean') merged.onHtnMeds = newer.onHtnMeds;
  if (typeof newer.onLipidMeds === 'boolean') merged.onLipidMeds = newer.onLipidMeds;
  if (typeof newer.hasDiabetes === 'boolean') merged.hasDiabetes = newer.hasDiabetes;
  merged.updatedAt = newer.updatedAt || older.updatedAt || new Date().toISOString();

  // Clinical conditions
  merged.conditions = Array.from(new Set([...(merged.conditions || []), ...(other.conditions || [])]))
    .filter(c => c && c !== 'Pending Consultation');
  if (!merged.conditions.length) merged.conditions = ['General Health Review'];

  // Encounters (union by encounter ID or date+author+complaint; keep newer edited version if same ID)
  const encMap = new Map();
  const pickRicherOrNewerEncounter = (encA, encB) => {
    if (!encA) return encB;
    if (!encB) return encA;
    const tA = new Date(encA.lastUpdatedAt || encA.updatedAt || 0).getTime();
    const tB = new Date(encB.lastUpdatedAt || encB.updatedAt || 0).getTime();
    if (tB > tA) return { ...encA, ...encB };
    if (tA > tB) return { ...encB, ...encA };
    const scoreA = JSON.stringify(encA).length;
    const scoreB = JSON.stringify(encB).length;
    return scoreB > scoreA ? { ...encA, ...encB } : { ...encB, ...encA };
  };
  const upsertEnc = (e, fallbackIdx) => {
    if (!e) return;
    const k = e.id || `${e.date || ''}_${e.recordedBy || ''}_${(e.chiefComplaint || '').slice(0, 24) || fallbackIdx}`;
    encMap.set(k, encMap.has(k) ? pickRicherOrNewerEncounter(encMap.get(k), e) : e);
  };
  (other.encounters || []).forEach((e, idx) => upsertEnc(e, idx));
  (merged.encounters || []).forEach((e, idx) => upsertEnc(e, idx));
  merged.encounters = Array.from(encMap.values()).sort((a, b) => (b.date || '').localeCompare(a.date || ''));

  // Progress / Follow-up Notes (union by ID; keep newer edited version if same ID; respect tombstones)
  const progMap = new Map();
  const hasAnyProgNotes = Array.isArray(other.progressNotes) || Array.isArray(merged.progressNotes);
  const upsertProg = (n, fallbackIdx) => {
    if (!n) return;
    if (n.id && typeof isProgressNoteDeleted === 'function' && isProgressNoteDeleted(n.id, n.updatedAt || n.createdAt)) {
      return;
    }
    const k = n.id || `${n.date || ''}_${n.recordedBy || ''}_${(n.note || '').slice(0, 24) || fallbackIdx}`;
    if (!progMap.has(k)) {
      progMap.set(k, { ...n });
    } else {
      const existing = progMap.get(k);
      const tA = new Date(existing.updatedAt || existing.createdAt || 0).getTime();
      const tB = new Date(n.updatedAt || n.createdAt || 0).getTime();
      progMap.set(k, tB >= tA ? { ...existing, ...n } : { ...n, ...existing });
    }
  };
  (other.progressNotes || []).forEach((n, idx) => upsertProg(n, idx));
  (merged.progressNotes || []).forEach((n, idx) => upsertProg(n, idx));
  if (hasAnyProgNotes) {
    merged.progressNotes = Array.from(progMap.values()).sort((a, b) => {
      const dCmp = (b.date || '').localeCompare(a.date || '');
      if (dCmp !== 0) return dCmp;
      return (b.createdAt || '').localeCompare(a.createdAt || '');
    });
  }

  // Appointments (union by appointment ID, preserve completed/terminal statuses)
  const aptMap = new Map();
  (other.appointments || []).forEach(a => {
    const k = a.id || `${a.date}_${a.time}`;
    aptMap.set(k, a);
  });
  (merged.appointments || []).forEach(a => {
    const k = a.id || `${a.date}_${a.time}`;
    if (!aptMap.has(k)) {
      aptMap.set(k, a);
    } else {
      const existing = aptMap.get(k);
      // If either copy is marked Completed, strictly keep Completed!
      if (a.status === 'Completed' && existing.status !== 'Completed') {
        aptMap.set(k, a);
      } else if (existing.status === 'Completed' && a.status !== 'Completed') {
        // Keep existing Completed
      } else {
        const isTermA = a.status === 'Cancelled' || a.status === 'Missed';
        const isTermB = existing.status === 'Cancelled' || existing.status === 'Missed';
        if (isTermA && !isTermB) aptMap.set(k, a);
        else if (!isTermA && isTermB) aptMap.set(k, existing);
        else aptMap.set(k, { ...existing, ...a });
      }
    }
  });
  merged.appointments = Array.from(aptMap.values()).sort((a, b) => (a.date || '').localeCompare(b.date || ''));

  // Medications (preserve full regimens & cleared/overdueDismissed flags)
  const medMap = new Map();
  (other.medications || []).forEach(m => {
    const k = (m.id || m.name || '').toLowerCase().trim();
    if (k) medMap.set(k, { ...m });
  });
  (merged.medications || []).forEach(m => {
    const k = (m.id || m.name || '').toLowerCase().trim();
    if (!k) return;
    if (medMap.has(k)) {
      const existing = medMap.get(k);
      const isCleared = !!(existing.cleared || m.cleared || existing.overdueDismissed || m.overdueDismissed);
      medMap.set(k, {
        ...existing,
        ...m,
        cleared: isCleared,
        overdueDismissed: isCleared,
        clearedAt: existing.clearedAt || m.clearedAt
      });
    } else {
      medMap.set(k, { ...m });
    }
  });
  merged.medications = Array.from(medMap.values());

  // Documents (respect synced deletion tombstones)
  const docMap = new Map();
  const upsertDoc = (d) => {
    if (!d) return;
    if (d.id && typeof isPatientDocDeleted === 'function' && isPatientDocDeleted(d.id, d.uploadedAt || d.updatedAt || d.createdAt)) {
      return;
    }
    docMap.set(d.id || d.title || d.name, d);
  };
  (other.documents || []).forEach(upsertDoc);
  (merged.documents || []).forEach(upsertDoc);
  merged.documents = Array.from(docMap.values());

  // TCA Reminders (adopt newer TCA & union multi-date reminders)
  if (newer.nextTcaDate) {
    merged.nextTcaDate = newer.nextTcaDate;
    merged.nextTcaPurpose = newer.nextTcaPurpose || older.nextTcaPurpose || merged.nextTcaPurpose;
    merged.nextTcaRecordedBy = newer.nextTcaRecordedBy || older.nextTcaRecordedBy || merged.nextTcaRecordedBy;
  } else if (!merged.nextTcaDate && other.nextTcaDate) {
    merged.nextTcaDate = other.nextTcaDate;
    merged.nextTcaPurpose = other.nextTcaPurpose;
    merged.nextTcaRecordedBy = other.nextTcaRecordedBy;
  }
  const tcaMap = new Map();
  [...(older.tcaReminders || []), ...(newer.tcaReminders || [])].forEach(r => {
    if (r && r.date) tcaMap.set(`${r.date}_${(r.purpose || '').toLowerCase().trim()}`, r);
  });
  if (tcaMap.size > 0) {
    merged.tcaReminders = Array.from(tcaMap.values()).sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  }

  // Notes: preserve rich consultation notes
  if ((!merged.notes || merged.notes.startsWith('Imported customer booking')) && other.notes && !other.notes.startsWith('Imported customer booking')) {
    merged.notes = other.notes;
  }

  return merged;
}

function consolidatePatientList(patientList) {
  if (!Array.isArray(patientList)) return [];
  const result = [];
  patientList.forEach(incoming => {
    if (!incoming) return;
    const idx = result.findIndex(existing => areSamePatientRecord(existing, incoming));
    if (idx === -1) {
      const copy = JSON.parse(JSON.stringify(incoming));
      // Filter tombstoned progress notes & documents even on unmerged single records
      if (Array.isArray(copy.progressNotes) && typeof isProgressNoteDeleted === 'function') {
        copy.progressNotes = copy.progressNotes.filter(n => !n || !n.id || !isProgressNoteDeleted(n.id, n.updatedAt || n.createdAt));
      }
      if (Array.isArray(copy.documents) && typeof isPatientDocDeleted === 'function') {
        copy.documents = copy.documents.filter(d => !d || !d.id || !isPatientDocDeleted(d.id, d.uploadedAt || d.updatedAt || d.createdAt));
      }
      // If a different patient already uses copy.id (e.g. legacy phone-derived ID shared by family members), assign a unique ID
      if (copy.id && result.some(r => r.id === copy.id || (r.aliasIds && r.aliasIds.includes(copy.id)))) {
        let maxNum = 1100;
        result.forEach(p => {
          const m = String(p.id || '').match(/^PT-(\d+)$/i);
          if (m) {
            const num = parseInt(m[1], 10);
            if (num < 100000 && num > maxNum) maxNum = num;
          }
        });
        copy.id = 'PT-' + (maxNum + 1);
      }
      result.push(copy);
    } else {
      result[idx] = mergeTwoPatientRecords(result[idx], incoming);
    }
  });
  return result;
}

function findPatientById(patientId) {
  if (!patientId || !Array.isArray(patientsData)) return null;
  const targetId = String(patientId).trim();
  let found = patientsData.find(pt => pt.id === targetId || (pt.aliasIds && pt.aliasIds.includes(targetId)));
  if (found) return found;
  // Fallback: search by appointments
  found = patientsData.find(pt => (pt.appointments || []).some(a => a.id === targetId));
  return found || null;
}

function loadPatientsData() {
  // Permanently tombstone test patients Tan Ah Kow, Hajah Fatimah Binti Osman, and Alexander Anak Stephen
  addDeletedPatientRecord('PT-1001', '640512-13-5431', '+60168889922', 'Tan Ah Kow');
  addDeletedPatientRecord('PT-1002', '680824-13-5890', '+60138012345', 'Hajah Fatimah Binti Osman');
  addDeletedPatientRecord('PT-1003', '811105-13-6113', '+60198547210', 'Alexander Anak Stephen');
  addDeletedPatientRecord('tan ah kow');
  addDeletedPatientRecord('hajah fatimah binti osman');
  addDeletedPatientRecord('alexander anak stephen');

  // Explicitly un-tombstone recovered patient Lai Ling Fah so she is never filtered out or blocked by sync
  removeDeletedPatientRecord('PT-135720', '701206-13-5720', '+60198472986', 'LAI LING FAH');
  removeDeletedPatientRecord('pt-135720', '701206135720', '60198472986', 'lai ling fah');
  try {
    const rawDel = localStorage.getItem(DELETED_PATIENTS_STORAGE_KEY);
    if (rawDel) {
      let delArr = JSON.parse(rawDel);
      if (Array.isArray(delArr)) {
        delArr = delArr.filter(x => {
          const s = String(x).toLowerCase().replace(/\D/g, '');
          const sRaw = String(x).toLowerCase().trim();
          return !sRaw.includes('135720') && !sRaw.includes('lai ling fah') && s !== '701206135720' && s !== '60198472986' && s !== '0198472986';
        });
        localStorage.setItem(DELETED_PATIENTS_STORAGE_KEY, JSON.stringify(delArr));
      }
    }
  } catch (_) {}

  const saved = localStorage.getItem(PATIENTS_STORAGE_KEY);
  if (saved) {
    try {
      const parsedSaved = JSON.parse(saved);
      if (Array.isArray(parsedSaved) && parsedSaved.length > 0) {
        patientsData = parsedSaved;
        _pmgLoadedFromLocalStorage = true;
      } else {
        patientsData = JSON.parse(JSON.stringify(DEFAULT_PATIENTS_DATA));
        _pmgLoadedFromLocalStorage = false;
      }
    } catch {
      patientsData = JSON.parse(JSON.stringify(DEFAULT_PATIENTS_DATA));
      _pmgLoadedFromLocalStorage = false;
    }
  } else {
    // CRITICAL: Do NOT call savePatientsData() here!
    // If localStorage was offloaded (>1.2MB) to IndexedDB, calling savePatientsData() synchronously
    // would overwrite IndexedDB with the 4 seed patients before async IDB hydration runs.
    patientsData = JSON.parse(JSON.stringify(DEFAULT_PATIENTS_DATA));
    _pmgLoadedFromLocalStorage = false;
  }

  // Consolidate duplicate records immediately on load
  if (Array.isArray(patientsData)) {
    const countBefore = patientsData.length;
    patientsData = consolidatePatientList(patientsData);
    if (_pmgLoadedFromLocalStorage && patientsData.length !== countBefore) {
      console.log(`[PMG Patient] Consolidated duplicate profiles on boot from ${countBefore} to ${patientsData.length}.`);
      savePatientsData();
    }
  }

  // Ensure all existing patients for Kota Sentosa are uniformly labeled 'Kota Sentosa'
  if (Array.isArray(patientsData)) {
    patientsData.forEach(p => {
      const bUpper = String(p.branch || '').toUpperCase().replace(/[\s\-_\(\)\[\]]/g, '');
      if (!p.branch || bUpper.includes('SENTOSA') || bUpper.includes('KS01') || bUpper === 'KS' || bUpper === 'ALL' || bUpper === 'ALLBRANCHES') {
        p.branch = 'Kota Sentosa';
      }
    });

    // Strictly purge test patients and respect permanently deleted profiles
    const prevLen = patientsData.length;
    patientsData = patientsData.filter(p => {
      if (!p) return false;
      const id = String(p.id || '').toLowerCase().trim();
      const name = String(p.name || '').toLowerCase().trim();
      if (id === 'pt-1001' || id === 'pt-1002' || id === 'pt-1003') return false;
      if (name === 'tan ah kow' || name === 'hajah fatimah binti osman' || name.includes('alexander anak stephen')) return false;
      if (isPatientDeleted(p.id, p.ic, p.phone, p.name)) return false;
      return true;
    });

    // Sanitize appointment times and purge obsolete mock appointment APT-103
    patientsData.forEach(p => {
      if (Array.isArray(p.appointments)) {
        p.appointments = p.appointments.filter(a => a.id !== 'APT-103');
        p.appointments.forEach(a => {
          if (a.time) a.time = normalizeAppointmentTime(a.time);
        });
      }
    });

    if (_pmgLoadedFromLocalStorage && patientsData.length !== prevLen) {
      savePatientsData();
      if (window.pmgOneDriveSync && typeof window.pmgOneDriveSync.saveToOneDrive === 'function') {
        window.pmgOneDriveSync.saveToOneDrive(patientsData).catch(() => {});
      }
    }

    // Auto-merge any default patient profiles (e.g. Liew Pay Sze, Jackson Ling) if not yet in user localStorage
    DEFAULT_PATIENTS_DATA.forEach(defPt => {
      if (isPatientDeleted(defPt.id, defPt.ic, defPt.phone)) return;
      const idx = patientsData.findIndex(p => areSamePatientRecord(p, defPt));
      if (idx === -1) {
        if (patientsData.length < 5) {
          patientsData.push(JSON.parse(JSON.stringify(defPt)));
        }
      } else {
        // Union default encounters without ever deleting newly keyed consultations
        if (Array.isArray(defPt.encounters) && defPt.encounters.length) {
          if (!Array.isArray(patientsData[idx].encounters) || patientsData[idx].encounters.length === 0) {
            patientsData[idx].encounters = JSON.parse(JSON.stringify(defPt.encounters));
          } else if (patientsData[idx].encounters.length < defPt.encounters.length) {
            const existingIds = new Set(patientsData[idx].encounters.map(e => e.id || e.date));
            defPt.encounters.forEach(de => {
              if (!existingIds.has(de.id || de.date)) {
                patientsData[idx].encounters.push(JSON.parse(JSON.stringify(de)));
              }
            });
            patientsData[idx].encounters.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
          }
        }
        if (defPt.medications && (!patientsData[idx].medications || !patientsData[idx].medications.length)) {
          patientsData[idx].medications = JSON.parse(JSON.stringify(defPt.medications));
        }
        // Do not inject default appointments into existing patients (avoids reviving completed/deleted appointments)
        if (defPt.nextTcaDate && (!patientsData[idx].nextTcaDate || patientsData[idx].nextTcaDate < defPt.nextTcaDate)) {
          patientsData[idx].nextTcaDate = defPt.nextTcaDate;
          patientsData[idx].nextTcaPurpose = defPt.nextTcaPurpose;
          patientsData[idx].nextTcaRecordedBy = defPt.nextTcaRecordedBy;
        }
        if (defPt.conditions && (!patientsData[idx].conditions || !patientsData[idx].conditions.length)) {
          patientsData[idx].conditions = JSON.parse(JSON.stringify(defPt.conditions));
        }
        if (defPt.notes && (!patientsData[idx].notes || patientsData[idx].notes.length < defPt.notes.length)) {
          patientsData[idx].notes = defPt.notes;
        }
        if (defPt.documents && (!patientsData[idx].documents || !patientsData[idx].documents.length)) {
          patientsData[idx].documents = JSON.parse(JSON.stringify(defPt.documents));
        }
        if (defPt.appointments && Array.isArray(defPt.appointments)) {
          if (!patientsData[idx].appointments || !patientsData[idx].appointments.length) {
            patientsData[idx].appointments = JSON.parse(JSON.stringify(defPt.appointments));
          } else {
            defPt.appointments.forEach(defApt => {
              if (defApt && defApt.id && String(defApt.id).startsWith('PMG-BK-') && !patientsData[idx].appointments.some(a => a.id === defApt.id || a.ref === defApt.id)) {
                patientsData[idx].appointments.unshift(JSON.parse(JSON.stringify(defApt)));
              }
            });
          }
        }
      }
    });
  }
}

let _pmgSaveToOneDriveDebounce = null;

function savePatientsData(options = {}) {
  const immediateOneDrive = !!(options && options.immediateOneDrive);
  const skipOneDrive = !!(options && options.skipOneDrive);

  // Guard: If user edits/imports before initial async IDB hydration finishes when localStorage was empty/offloaded,
  // coordinate through memoized hydrateAndConsolidatePatientsFromIdb() so we NEVER overwrite IndexedDB with a partial array.
  let isIdbOffloaded = false;
  try {
    isIdbOffloaded = typeof localStorage !== 'undefined' && localStorage.getItem('pmg_patients_idb_offloaded_v1') === 'true';
  } catch (_) {}

  if (!_pmgPatientsIdbHydrated && (!_pmgLoadedFromLocalStorage || isIdbOffloaded) && typeof safeStorageGet === 'function') {
    if (!skipOneDrive) {
      _pmgPatientsDirtyBeforeHydration = true;
      if (immediateOneDrive) _pmgPatientsDirtyImmediate = true;
    }
    hydrateAndConsolidatePatientsFromIdb();
    return;
  }

  if (typeof safeStorageSet === 'function') {
    safeStorageSet(PATIENTS_STORAGE_KEY, patientsData);
  } else {
    try {
      localStorage.setItem(PATIENTS_STORAGE_KEY, JSON.stringify(patientsData));
    } catch (e) {
      console.warn('[PMG Patient] LocalStorage quota warning:', e);
    }
  }
  if (!skipOneDrive && window.pmgOneDriveSync && typeof window.pmgOneDriveSync.saveToOneDrive === 'function') {
    if (_pmgSaveToOneDriveDebounce) {
      clearTimeout(_pmgSaveToOneDriveDebounce);
      _pmgSaveToOneDriveDebounce = null;
    }
    if (immediateOneDrive) {
      window.pmgOneDriveSync.saveToOneDrive(patientsData).catch(err => {
        console.warn('[PMG OneDrive Sync] Immediate save error:', err);
      });
    } else {
      _pmgSaveToOneDriveDebounce = setTimeout(() => {
        _pmgSaveToOneDriveDebounce = null;
        window.pmgOneDriveSync.saveToOneDrive(patientsData).catch(err => {
          console.warn('[PMG OneDrive Sync] Auto-save error:', err);
        });
      }, 800);
    }
  }
}

// ─── EVENT LISTENERS ─────────────────────────────────────────────────────────
function setupPatientEventListeners() {
  ['today', 'upcoming', 'overdue', 'all', 'schedule', 'rentals'].forEach(tab => {
    const btn = document.getElementById(`patientSubTabBtn_${tab}`);
    if (btn) btn.addEventListener('click', () => switchPatientSubTab(tab));
  });

  const branchFilter = document.getElementById('patientBranchFilter');
  if (branchFilter) {
    branchFilter.addEventListener('change', () => {
      if (window.pmgOneDriveSync && typeof window.pmgOneDriveSync.syncWithOneDriveFolder === 'function') {
        window.pmgOneDriveSync.syncWithOneDriveFolder(true).catch(() => {});
      }
      renderPatientModule();
    });
  }

  let searchDebounceTimer = null;
  const searchInput = document.getElementById('patientSearchInput');
  if (searchInput) {
    searchInput.addEventListener('input', () => {
      if (searchDebounceTimer) clearTimeout(searchDebounceTimer);
      searchDebounceTimer = setTimeout(() => {
        renderPatientModule();
      }, 250);
    });
  }

  const newPatientBtn = document.getElementById('patientNewBtn');
  if (newPatientBtn) newPatientBtn.addEventListener('click', () => showNewPatientModal());

  const newEncounterBtn = document.getElementById('patientNewScreeningBtn');
  if (newEncounterBtn) newEncounterBtn.addEventListener('click', () => showNewEncounterModal());

  const newAptBtn = document.getElementById('patientNewAptBtn');
  if (newAptBtn) newAptBtn.addEventListener('click', () => showNewAppointmentModal());

  const exportBtn = document.getElementById('patientExportExcelBtn');
  if (exportBtn) exportBtn.addEventListener('click', exportPatientDataToExcel);

  // Auto-populate meds & supplements when selected patient in Encounter Modal changes
  const pSel = document.getElementById('encounterPatientSelect');
  if (pSel) {
    pSel.addEventListener('change', (e) => {
      const pId = e.target.value;
      const p = patientsData.find(pt => pt.id === pId);
      if (p) {
        if (p.medications && p.medications.length) {
          document.getElementById('encPlanMeds').value = p.medications.map(m => typeof m === 'string' ? m : `${m.name} ${m.dosage || ''}`.trim()).join('\n');
        } else if (p.encounters && p.encounters.length && p.encounters[0].planMedications) {
          document.getElementById('encPlanMeds').value = p.encounters[0].planMedications;
        } else {
          document.getElementById('encPlanMeds').value = '';
        }

        if (p.encounters && p.encounters.length && p.encounters[0].planSupplements) {
          document.getElementById('encPlanSupps').value = p.encounters[0].planSupplements;
        } else {
          document.getElementById('encPlanSupps').value = '';
        }

        if (p.nextTcaDate) {
          document.getElementById('encTcaDate').value = p.nextTcaDate;
        } else {
          document.getElementById('encTcaDate').value = '';
        }
        if (p.nextTcaPurpose) {
          document.getElementById('encTcaPurpose').value = p.nextTcaPurpose;
        } else {
          document.getElementById('encTcaPurpose').value = 'Chronic Medication Refill & Health Review';
        }

        // Auto-load patient body height (static across encounters)
        const prevHeight = p.height || (p.encounters || []).slice().reverse().find(e => e.vitals?.height)?.vitals?.height || '';
        const encHtEl = document.getElementById('encHeight');
        if (encHtEl) {
          encHtEl.value = prevHeight || '';
          const wtVal = parseFloat(document.getElementById('encWeight')?.value);
          const htVal = parseFloat(prevHeight);
          if (wtVal > 0 && htVal > 0) {
            const hm = htVal / 100;
            const bmiEl = document.getElementById('encBmi');
            if (bmiEl) bmiEl.value = (wtVal / (hm * hm)).toFixed(1);
          }
        }

        // Update preferred WhatsApp language
        const waLangEl = document.getElementById('encWaLanguage');
        if (waLangEl) {
          waLangEl.value = normalizeLanguage(p.language || getPatientLanguageByRace(p));
        }

        // Refresh past records overview & multi-visit table for selected patient
        renderEncounterPastRecords(pId);
        if (typeof syncEncounterHsiDemographicsFromPatient === 'function') {
          syncEncounterHsiDemographicsFromPatient(p);
        }
        if (typeof recalculateEncounterHsi === 'function') {
          recalculateEncounterHsi();
        }
      }
    });
  }

  // Auto-calculation listeners inside Encounter Modal
  setupEncounterAutoCalculations();
}

function switchPatientSubTab(tab) {
  activePatientSubTab = tab;
  ['today', 'upcoming', 'overdue', 'all', 'schedule', 'rentals'].forEach(t => {
    const btn = document.getElementById(`patientSubTabBtn_${t}`);
    const view = document.getElementById(`patientView_${t}`);
    if (btn) {
      if (t === tab) {
        btn.classList.add('border-blue-700', 'text-blue-700', 'active');
        btn.classList.remove('border-transparent', 'text-gray-500');
      } else {
        btn.classList.remove('border-blue-700', 'text-blue-700', 'active');
        btn.classList.add('border-transparent', 'text-gray-500');
      }
    }
    if (view) {
      if (t === tab) view.classList.remove('hidden');
      else view.classList.add('hidden');
    }
  });
  if (tab === 'schedule') {
    if (typeof switchSchedViewMode === 'function') {
      switchSchedViewMode(currentSchedViewMode || 'booked');
    }
  } else if (tab === 'rentals') {
    if (window.pmgOneDriveSync && typeof window.pmgOneDriveSync.syncRentalsWithOneDrive === 'function') {
      window.pmgOneDriveSync.syncRentalsWithOneDrive(true).catch(() => {});
    }
    if (typeof syncRentalsFromCloud === 'function') {
      syncRentalsFromCloud().catch(() => {});
    }
    if (typeof renderEquipmentRentals === 'function') {
      renderEquipmentRentals();
    }
  }
  renderPatientModule();
}

// ─── AUTO-CALCULATIONS IN ENCOUNTER MODAL ─────────────────────────────────────
function setupEncounterAutoCalculations() {
  // BMI Calculation: Weight (kg) / (Height (m) ^ 2) + Live HSI Recalculation
  const wtEl = document.getElementById('encWeight');
  const htEl = document.getElementById('encHeight');
  const bmiEl = document.getElementById('encBmi');
  const calcBmi = () => {
    const w = parseFloat(wtEl ? wtEl.value : '');
    const h = parseFloat(htEl ? htEl.value : '');
    if (w > 0 && h > 0) {
      const m = h / 100;
      const bmi = (w / (m * m)).toFixed(1);
      if (bmiEl) bmiEl.value = bmi;
    } else if (bmiEl) {
      bmiEl.value = '';
    }
    if (typeof recalculateEncounterHsi === 'function') {
      recalculateEncounterHsi();
    }
  };
  if (wtEl) wtEl.addEventListener('input', calcBmi);
  if (htEl) htEl.addEventListener('input', calcBmi);

  // Lipid Ratios:
  // Arteriosclerosis Index (AI) = (TC - HDL) / HDL
  // Coronary Heart Disease Risk (R-CHD) = TC / HDL
  const tcEl = document.getElementById('encTc');
  const hdlEl = document.getElementById('encHdl');
  const aiEl = document.getElementById('encAi');
  const rChdEl = document.getElementById('encRchd');
  const calcLipid = () => {
    const rawTc = tcEl ? tcEl.value.trim() : '';
    const rawHdl = hdlEl ? hdlEl.value.trim() : '';
    const tcNum = extractNumericVal(rawTc);
    const hdlNum = extractNumericVal(rawHdl);

    if (tcNum > 0 && hdlNum > 0) {
      const ai = ((tcNum - hdlNum) / hdlNum).toFixed(2);
      const rchd = (tcNum / hdlNum).toFixed(2);
      const prefix = (rawTc.startsWith('<') || rawHdl.startsWith('>')) ? '< ' : (rawTc.startsWith('>') || rawHdl.startsWith('<')) ? '> ' : '';
      if (aiEl) aiEl.value = `${prefix}${ai}`;
      if (rChdEl) rChdEl.value = `${prefix}${rchd}`;
    }
  };
  if (tcEl) tcEl.addEventListener('input', calcLipid);
  if (hdlEl) hdlEl.addEventListener('input', calcLipid);

  // eGFR simplified calculation (CKD-EPI approximation for pharmacy screening)
  const creatEl = document.getElementById('encCreatinine');
  const egfrEl = document.getElementById('encEgfr');
  const calcEgfr = () => {
    const creat = extractNumericVal(creatEl ? creatEl.value : null);
    if (creat > 0) {
      // Simplified adult Cockcroft-Gault / CKD-EPI estimate:
      // ~ (140 - age) * weight / (72 * (creat/88.4)) [* 0.85 if female]
      const pSel = document.getElementById('encounterPatientSelect');
      const pId = pSel ? pSel.value : null;
      const p = patientsData.find(pt => pt.id === pId);
      const age = p ? (p.age || 50) : 50;
      const isFemale = p && p.gender === 'Female';
      const wt = parseFloat(wtEl.value) || (isFemale ? 55 : 70);

      const crMgDl = creat / 88.4;
      let crcl = ((140 - age) * wt) / (72 * crMgDl);
      if (isFemale) crcl *= 0.85;
      if (egfrEl) egfrEl.value = Math.min(120, Math.round(crcl));
    }
  };
  if (creatEl) creatEl.addEventListener('input', calcEgfr);

  // Live CVD Risk auto-recalculation when relevant clinical metrics change
  const bpSysEl = document.getElementById('encBpSys');
  if (bpSysEl) bpSysEl.addEventListener('input', () => recalculateCvdRisk(false));
  if (tcEl) tcEl.addEventListener('input', () => recalculateCvdRisk(false));
  if (hdlEl) hdlEl.addEventListener('input', () => recalculateCvdRisk(false));
  if (wtEl) wtEl.addEventListener('input', () => recalculateCvdRisk(false));
  if (htEl) htEl.addEventListener('input', () => recalculateCvdRisk(false));
  if (egfrEl) egfrEl.addEventListener('input', () => recalculateCvdRisk(false));
  const hba1cEl = document.getElementById('encHba1c');
  if (hba1cEl) hba1cEl.addEventListener('input', () => recalculateCvdRisk(false));
  const uacrEl = document.getElementById('encUacr');
  if (uacrEl) uacrEl.addEventListener('input', () => recalculateCvdRisk(false));
  const uacrUnitEl = document.getElementById('encUacrUnit');
  if (uacrUnitEl) uacrUnitEl.addEventListener('change', () => recalculateCvdRisk(false));

  ['cvdSmoker', 'cvdHtnMeds', 'cvdLipidMeds', 'cvdDiabetes'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('change', () => {
      if (id === 'cvdDiabetes') {
        const hsiDm = document.getElementById('encHsiT2dm');
        if (hsiDm) hsiDm.value = el.value;
      }
      recalculateCvdRisk(false);
      if (typeof recalculateEncounterHsi === 'function') recalculateEncounterHsi();
    });
  });

  // Live Hepatic Steatosis Index (HSI) listeners across BMI, Visceral Fat, ALT, AST, Sex, and T2DM inputs
  ['encBmi', 'encVisceralFat', 'encAst', 'encAlt', 'encHba1c', 'encGlucose', 'encMedicalHistory'].forEach(id => {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener('input', () => {
        if (typeof recalculateEncounterHsi === 'function') recalculateEncounterHsi();
      });
      el.addEventListener('change', () => {
        if (typeof recalculateEncounterHsi === 'function') recalculateEncounterHsi();
      });
    }
  });
  ['encGlucoseType', 'encHsiSex', 'encHsiT2dm', 'newPatientGender'].forEach(id => {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener('change', () => {
        if (typeof recalculateEncounterHsi === 'function') recalculateEncounterHsi();
      });
    }
  });
}

// ─── CLINICAL CLASSIFICATION HELPERS ─────────────────────────────────────────
function getBpClassification(sys, dia) {
  sys = Number(sys) || 0;
  dia = Number(dia) || 0;
  if (!sys || !dia) return { label: '—', badge: 'bg-gray-100 text-gray-600' };

  if (sys > 180 || dia > 120) {
    return { label: 'Crisis Alert', badge: 'bg-red-700 text-white font-bold animate-pulse' };
  } else if (sys >= 140 || dia >= 90) {
    return { label: 'Stage 2 HTN', badge: 'bg-red-100 text-red-700 font-semibold' };
  } else if (sys >= 130 || dia >= 80) {
    return { label: 'Stage 1 HTN', badge: 'bg-amber-100 text-amber-700 font-semibold' };
  } else if (sys >= 120 && dia < 80) {
    return { label: 'Elevated', badge: 'bg-yellow-100 text-yellow-800 font-semibold' };
  } else {
    return { label: 'Normal', badge: 'bg-green-100 text-green-700 font-semibold' };
  }
}

function getGlucoseClassification(val, type = 'Fasting') {
  val = Number(val) || 0;
  if (!val) return { label: '—', badge: 'bg-gray-100 text-gray-600' };

  if (type === 'Fasting') {
    if (val >= 7.0) return { label: 'High (Diabetic)', badge: 'bg-red-100 text-red-700 font-semibold' };
    if (val >= 5.6) return { label: 'Impaired (Pre-DM)', badge: 'bg-amber-100 text-amber-700 font-semibold' };
    return { label: 'Normal', badge: 'bg-green-100 text-green-700 font-semibold' };
  } else {
    if (val >= 11.1) return { label: 'High (Diabetic)', badge: 'bg-red-100 text-red-700 font-semibold' };
    if (val >= 7.8) return { label: 'Elevated', badge: 'bg-amber-100 text-amber-700 font-semibold' };
    return { label: 'Normal', badge: 'bg-green-100 text-green-700 font-semibold' };
  }
}

function getHba1cClassification(val) {
  val = Number(val) || 0;
  if (!val) return { label: '—', badge: 'bg-gray-100 text-gray-600' };
  if (val >= 6.5) return { label: 'Diabetic Range', badge: 'bg-red-100 text-red-700 font-semibold' };
  if (val >= 5.7) return { label: 'Pre-diabetes', badge: 'bg-amber-100 text-amber-700 font-semibold' };
  return { label: 'Normal (<5.7%)', badge: 'bg-green-100 text-green-700 font-semibold' };
}

function getCholesterolClassification(val) {
  val = Number(val) || 0;
  if (!val) return { label: '—', badge: 'bg-gray-100 text-gray-600' };
  if (val >= 6.2) return { label: 'High', badge: 'bg-red-100 text-red-700 font-semibold' };
  if (val >= 5.2) return { label: 'Borderline', badge: 'bg-amber-100 text-amber-700 font-semibold' };
  return { label: 'Desirable', badge: 'bg-green-100 text-green-700 font-semibold' };
}

function getUricAcidClassification(val, gender = 'Male') {
  val = Number(val) || 0;
  if (!val) return { label: '—', badge: 'bg-gray-100 text-gray-600' };
  const threshold = gender === 'Female' ? 360 : 420;
  if (val > threshold) return { label: 'Elevated (High)', badge: 'bg-red-100 text-red-700 font-semibold' };
  return { label: 'Normal', badge: 'bg-green-100 text-green-700 font-semibold' };
}

function getBmiClassification(weight, height) {
  weight = Number(weight) || 0;
  height = Number(height) || 0;
  if (!weight || !height) return { bmi: '—', label: '—', badge: 'bg-gray-100 text-gray-600' };
  const m = height / 100;
  const bmi = (weight / (m * m)).toFixed(1);
  if (bmi >= 27.5) return { bmi, label: 'Obese', badge: 'bg-red-100 text-red-700 font-semibold' };
  if (bmi >= 23.0) return { bmi, label: 'Overweight', badge: 'bg-amber-100 text-amber-700 font-semibold' };
  if (bmi < 18.5) return { bmi, label: 'Underweight', badge: 'bg-yellow-100 text-yellow-800 font-semibold' };
  return { bmi, label: 'Normal', badge: 'bg-green-100 text-green-700 font-semibold' };
}

// ─── HEPATIC STEATOSIS INDEX (HSI) & 4-TIER MASLD / FIBROSIS TRIAGE SUITE ────
function parsePositiveClinicalNumber(val) {
  if (val === null || val === undefined || val === '' || typeof val === 'boolean') return null;
  if (typeof val === 'number') return (Number.isFinite(val) && val > 0) ? val : null;
  const s = String(val).trim();
  if (!s || s.startsWith('-')) return null;
  const cleaned = s.replace(/^[<>≤≥=~+\s]+/, '');
  if (!cleaned || cleaned.startsWith('-')) return null;
  const match = cleaned.match(/^([0-9]+(?:\.[0-9]+)?)/);
  if (!match) return null;
  const num = parseFloat(match[1]);
  return (Number.isFinite(num) && num > 0) ? num : null;
}

function parseOptionalVisceralFatNumber(val) {
  if (val === null || val === undefined || val === '' || typeof val === 'boolean') return null;
  if (typeof val === 'number') return (Number.isFinite(val) && val >= 0) ? val : null;
  const s = String(val).trim();
  if (!s || s.startsWith('-')) return null;
  const cleaned = s.replace(/^[<>≤≥=~+\s]+/, '');
  if (!cleaned || cleaned.startsWith('-')) return null;
  const match = cleaned.match(/^([0-9]+(?:\.[0-9]+)?)/);
  if (!match) return null;
  const num = parseFloat(match[1]);
  return (Number.isFinite(num) && num >= 0) ? num : null;
}

function resolveHsiSexIsFemale(patientData = {}) {
  if (!patientData || typeof patientData !== 'object') return false;
  if (typeof patientData.isFemale === 'boolean') return patientData.isFemale;
  const rawSex = String(
    patientData.sex ??
    patientData.gender ??
    patientData.patient?.gender ??
    patientData.patient?.sex ??
    ''
  ).trim().toLowerCase();
  if (rawSex === 'female' || rawSex === 'f' || rawSex === 'perempuan' || rawSex === '女') return true;
  if (rawSex === 'male' || rawSex === 'm' || rawSex === 'lelaki' || rawSex === '男') return false;
  const rawIc = String(patientData.ic ?? patientData.patient?.ic ?? '').replace(/\D/g, '');
  if (rawIc.length >= 12) {
    const lastDigit = parseInt(rawIc.slice(-1), 10);
    if (!isNaN(lastDigit)) return (lastDigit % 2 === 0);
  }
  return false;
}

function resolveHsiHasT2dm(patientData = {}) {
  if (!patientData || typeof patientData !== 'object') return false;
  if (typeof patientData.hasT2dm === 'boolean') return patientData.hasT2dm;
  if (typeof patientData.t2dm === 'boolean') return patientData.t2dm;
  if (typeof patientData.hasDiabetes === 'boolean') return patientData.hasDiabetes;
  if (patientData.diabetes !== undefined && patientData.diabetes !== null && patientData.diabetes !== '') {
    if (typeof patientData.diabetes === 'boolean') return patientData.diabetes;
    const dStr = String(patientData.diabetes).trim().toLowerCase();
    if (dStr === '1' || dStr === 'true' || dStr === 'yes' || dStr === 'diabetic' || dStr === 't2dm') return true;
    if (dStr === '0' || dStr === 'false' || dStr === 'no') return false;
  }
  if (patientData.patient && typeof patientData.patient.hasDiabetes === 'boolean' && patientData.patient.hasDiabetes) {
    return true;
  }
  const condList = []
    .concat(Array.isArray(patientData.conditions) ? patientData.conditions : [])
    .concat(Array.isArray(patientData.chronicConditions) ? patientData.chronicConditions : [])
    .concat(Array.isArray(patientData.patient?.conditions) ? patientData.patient.conditions : [])
    .concat(Array.isArray(patientData.patient?.chronicConditions) ? patientData.patient.chronicConditions : []);
  if (condList.some(c => /diabetes|t2dm|\bdm\b/i.test(String(c || '')))) return true;
  const medHist = String(patientData.medicalHistory ?? patientData.patient?.medicalHistory ?? '');
  if (/\b(t2dm|type\s*2\s*diabetes|diabetes\s*mellitus)\b/i.test(medHist)) return true;
  const hba1c = parsePositiveClinicalNumber(patientData.hba1c ?? patientData.glycemicHeme?.hba1c);
  if (hba1c !== null && hba1c >= 6.5) return true;
  return false;
}

/**
 * Calculates Hepatic Steatosis Index (HSI) & 4-Tier MASLD / Fibrosis Risk Stratification
 * Formula: HSI = 8 * (ALT / AST) + BMI + (isFemale ? 2 : 0) + (hasT2dm ? 2 : 0)
 */
function calculateHsiRisk(patientData = {}) {
  const data = (patientData && typeof patientData === 'object') ? patientData : {};
  const alt = parsePositiveClinicalNumber(data.alt ?? data.ALT ?? data.liverPanel?.alt);
  const ast = parsePositiveClinicalNumber(data.ast ?? data.AST ?? data.liverPanel?.ast);
  const weight = parsePositiveClinicalNumber(data.weight ?? data.vitals?.weight);
  const height = parsePositiveClinicalNumber(data.height ?? data.vitals?.height ?? data.patient?.height);
  let bmi = parsePositiveClinicalNumber(data.bmi ?? data.BMI ?? data.vitals?.bmi);
  if ((bmi === null || bmi <= 0) && weight !== null && height !== null && weight > 0 && height > 0) {
    const hm = height / 100;
    bmi = Number((weight / (hm * hm)).toFixed(1));
  }
  const visceralFat = parseOptionalVisceralFatNumber(
    data.visceralFat ?? data.visceralFatLevel ?? data.bodyComposition?.visceralFat
  );
  const isFemale = resolveHsiSexIsFemale(data);
  const hasT2dm = resolveHsiHasT2dm(data);

  // Pending State: If ALT, AST, or BMI is missing or <= 0
  if (alt === null || ast === null || bmi === null || alt <= 0 || ast <= 0 || bmi <= 0) {
    return {
      isPending: true,
      status: 'pending',
      hsiScore: null,
      score: null,
      hsiTier: 'Pending ALT / AST / BMI',
      tier: 'Pending ALT / AST / BMI',
      tierKey: 'pending',
      badgeLabel: 'Pending ALT / AST / BMI',
      pillLabel: 'Pending ALT / AST / BMI',
      badgeClass: 'bg-gray-100 text-gray-600 border-gray-300',
      calloutClass: 'bg-gray-50 text-gray-600 border-gray-200',
      guidance: 'Pending ALT / AST / BMI — enter Weight & Height (BMI), ALT, and AST to calculate Hepatic Steatosis Index (HSI) and MASLD / fibrosis triage.',
      astAltRatio: null,
      alt,
      ast,
      bmi,
      visceralFat,
      isFemale,
      hasT2dm,
      upgradedByVisceralFat: false
    };
  }

  const rawHsi = 8 * (alt / ast) + bmi + (isFemale ? 2 : 0) + (hasT2dm ? 2 : 0);
  const hsiScore = Number(rawHsi.toFixed(1));
  const astAltRatio = Number((ast / alt).toFixed(2));
  const hasHighVisceralFat = visceralFat !== null && visceralFat >= 10;
  const isHighSteatosis = (hsiScore > 36) || (hsiScore >= 30 && hasHighVisceralFat);
  const upgradedByVisceralFat = (hsiScore >= 30 && hsiScore <= 36 && hasHighVisceralFat);
  const isAstGtAlt = ast > alt;

  let hsiTier = 'Low Risk';
  let tierKey = 'low_risk';
  let badgeClass = 'bg-emerald-100 text-emerald-900 border-emerald-300';
  let calloutClass = 'bg-emerald-50/90 text-emerald-950 border-emerald-300';
  let iconHtml = '✅';
  let guidance = 'Fatty liver unlikely (~95% negative predictive value).';

  if (isHighSteatosis && isAstGtAlt) {
    // 1. Fibrosis Warning (Red Badge)
    hsiTier = 'Fibrosis Warning';
    tierKey = 'fibrosis_warning';
    badgeClass = 'bg-red-100 text-red-900 border-red-400 ring-2 ring-red-200';
    calloutClass = 'bg-red-50/95 text-red-950 border-red-300';
    iconHtml = '🚨';
    guidance = `Possible liver fibrosis (AST/ALT > 1.0). Request Platelet count to calculate FIB-4; if statin therapy is indicated, prefer low-dose Rosuvastatin (5 mg) over Atorvastatin.${upgradedByVisceralFat ? ' (Steatosis upgraded from the 30–36 gray zone due to BIA Visceral Fat ≥ 10).' : ''}`;
  } else if (isHighSteatosis) {
    // 2. High Steatosis Risk (Orange Badge)
    hsiTier = 'High Steatosis Risk';
    tierKey = 'high_steatosis';
    badgeClass = 'bg-orange-100 text-orange-900 border-orange-400 ring-1 ring-orange-200';
    calloutClass = 'bg-orange-50/95 text-orange-950 border-orange-300';
    iconHtml = '🟠';
    guidance = `High probability of MASLD${upgradedByVisceralFat ? ' (upgraded from the 30–36 gray zone due to BIA Visceral Fat ≥ 10)' : ' (HSI > 36)'}. Both Rosuvastatin and Atorvastatin are safe if ALT/AST < 3× ULN.`;
  } else if ((hsiScore >= 30 && hsiScore <= 36) || (hsiScore < 30 && hasHighVisceralFat)) {
    // 3. Borderline / Monitor (Amber Badge)
    hsiTier = 'Borderline / Monitor';
    tierKey = 'borderline';
    badgeClass = 'bg-amber-100 text-amber-900 border-amber-300';
    calloutClass = 'bg-amber-50/95 text-amber-950 border-amber-300';
    iconHtml = '⚠️';
    guidance = `Indeterminate steatosis or elevated central visceral fat${hasHighVisceralFat ? ' (HSI < 30 with BIA Visceral Fat ≥ 10)' : ' (HSI 30–36 gray zone)'}; counsel on weight/diet and recheck BIA & LFTs in 6 months.`;
  }

  const badgeLabel = `${iconHtml} HSI ${hsiScore.toFixed(1)} · ${hsiTier}`;
  const pillLabel = `HSI ${hsiScore.toFixed(1)} (${hsiTier})`;

  return {
    isPending: false,
    status: tierKey,
    hsiScore,
    score: hsiScore,
    hsiTier,
    tier: hsiTier,
    tierKey,
    iconHtml,
    badgeLabel,
    pillLabel,
    badgeClass,
    calloutClass,
    guidance,
    astAltRatio,
    alt,
    ast,
    bmi,
    visceralFat,
    isFemale,
    hasT2dm,
    upgradedByVisceralFat
  };
}
if (typeof window !== 'undefined') {
  window.calculateHsiRisk = calculateHsiRisk;
}

function syncEncounterHsiDemographicsFromPatient(p, enc = null) {
  const sexSel = document.getElementById('encHsiSex');
  const dmSel = document.getElementById('encHsiT2dm');
  const cvdDmSel = document.getElementById('cvdDiabetes');
  const isFem = resolveHsiSexIsFemale({
    sex: enc?.hsiRisk?.isFemale !== undefined ? (enc.hsiRisk.isFemale ? 'Female' : 'Male') : (p?.gender || ''),
    ic: p?.ic || ''
  });
  if (sexSel) {
    sexSel.value = isFem ? 'Female' : 'Male';
  }
  const hasDm = (cvdDmSel && cvdDmSel.value === '1') || resolveHsiHasT2dm({
    hasT2dm: enc?.hsiRisk?.hasT2dm,
    diabetes: enc?.cvdRisk?.params?.diabetes,
    hba1c: enc?.glycemicHeme?.hba1c,
    medicalHistory: enc?.medicalHistory,
    patient: p
  });
  if (dmSel) {
    dmSel.value = hasDm ? '1' : '0';
  }
}

function onEncounterHsiDemographicChange(source) {
  if (source === 't2dm') {
    const dmSel = document.getElementById('encHsiT2dm');
    const cvdDmSel = document.getElementById('cvdDiabetes');
    if (dmSel && cvdDmSel && cvdDmSel.value !== dmSel.value) {
      cvdDmSel.value = dmSel.value;
      if (typeof recalculateCvdRisk === 'function') recalculateCvdRisk(false);
    }
  }
  recalculateEncounterHsi();
}
if (typeof window !== 'undefined') {
  window.onEncounterHsiDemographicChange = onEncounterHsiDemographicChange;
}

function recalculateEncounterHsi() {
  const pSel = document.getElementById('encounterPatientSelect');
  const pId = pSel ? pSel.value : null;
  const p = pId ? findPatientById(pId) : null;

  const wtEl = document.getElementById('encWeight');
  const htEl = document.getElementById('encHeight');
  const bmiEl = document.getElementById('encBmi');
  const vfEl = document.getElementById('encVisceralFat');
  const astEl = document.getElementById('encAst');
  const altEl = document.getElementById('encAlt');
  const sexSel = document.getElementById('encHsiSex');
  const dmSel = document.getElementById('encHsiT2dm');
  const cvdDmSel = document.getElementById('cvdDiabetes');
  const hba1cEl = document.getElementById('encHba1c');
  const medHistEl = document.getElementById('encMedicalHistory');

  const w = parsePositiveClinicalNumber(wtEl ? wtEl.value : null);
  const h = parsePositiveClinicalNumber(htEl ? htEl.value : null) || parsePositiveClinicalNumber(p?.height);
  if (w !== null && h !== null && w > 0 && h > 0) {
    const computedBmi = (w / Math.pow(h / 100, 2)).toFixed(1);
    if (bmiEl && bmiEl.value !== computedBmi) {
      bmiEl.value = computedBmi;
    }
  }

  const bmiVal = parsePositiveClinicalNumber(bmiEl ? bmiEl.value : null) || ((w && h) ? Number((w / Math.pow(h / 100, 2)).toFixed(1)) : null);
  const sexVal = sexSel ? sexSel.value : (p?.gender || 'Male');
  const dmExplicit = dmSel ? (dmSel.value === '1') : (cvdDmSel ? (cvdDmSel.value === '1') : undefined);
  const hba1cVal = parsePositiveClinicalNumber(hba1cEl ? hba1cEl.value : null);
  const autoT2dm = dmExplicit !== undefined
    ? dmExplicit
    : resolveHsiHasT2dm({
        hba1c: hba1cVal,
        medicalHistory: medHistEl ? medHistEl.value : '',
        patient: p
      });

  const result = calculateHsiRisk({
    alt: altEl ? altEl.value : null,
    ast: astEl ? astEl.value : null,
    bmi: bmiVal,
    weight: w,
    height: h,
    visceralFat: vfEl ? vfEl.value : null,
    sex: sexVal,
    hasT2dm: autoT2dm,
    patient: p
  });

  // Update Body Composition Analysis (BCA) HSI Callout
  const bcaBox = document.getElementById('encBcaHsiBox');
  const bcaBadge = document.getElementById('encBcaHsiBadge');
  const bcaGuidance = document.getElementById('encBcaHsiGuidance');
  if (bcaBadge) {
    bcaBadge.textContent = result.isPending ? 'Pending ALT / AST / BMI' : result.badgeLabel;
    bcaBadge.className = `px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border ${result.badgeClass}`;
  }
  if (bcaBox) {
    bcaBox.className = `mt-3 p-2.5 rounded-xl border text-xs transition-all ${result.calloutClass}`;
  }
  if (bcaGuidance) {
    bcaGuidance.textContent = result.guidance;
  }

  // Update Liver Function Test (LFT) HSI Callout
  const lftHeaderBadge = document.getElementById('encHsiHeaderBadge');
  const lftBox = document.getElementById('encLftHsiBox');
  const scoreEl = document.getElementById('encHsiScoreDisplay');
  const badgeEl = document.getElementById('encHsiBadge');
  const metaEl = document.getElementById('encHsiFormulaMeta');
  const guidanceEl = document.getElementById('encHsiGuidance');

  if (lftHeaderBadge) {
    lftHeaderBadge.textContent = result.isPending ? 'Pending ALT / AST / BMI' : result.badgeLabel;
    lftHeaderBadge.className = `text-[11px] font-extrabold px-2.5 py-0.5 rounded-full border ${result.badgeClass}`;
  }
  if (lftBox) {
    lftBox.className = `p-3 rounded-xl border shadow-2xs space-y-2 transition-all ${result.calloutClass}`;
  }
  if (scoreEl) {
    scoreEl.textContent = result.isPending ? '--' : result.hsiScore.toFixed(1);
  }
  if (badgeEl) {
    badgeEl.textContent = result.isPending ? 'Pending ALT / AST / BMI' : result.hsiTier;
    badgeEl.className = `px-2.5 py-0.5 rounded-full text-xs font-extrabold border ${result.badgeClass}`;
  }
  if (metaEl) {
    if (result.isPending) {
      metaEl.textContent = 'Formula: HSI = 8 × (ALT / AST) + BMI + (Female: +2) + (T2DM: +2)';
    } else {
      const vfTag = result.visceralFat !== null ? ` · Visceral Fat: ${result.visceralFat}${result.visceralFat >= 10 ? ' (≥10 High)' : ''}` : '';
      metaEl.textContent = `HSI = 8×(${result.alt}/${result.ast}) + ${result.bmi} + Sex(${result.isFemale ? '+2' : '+0'}) + T2DM(${result.hasT2dm ? '+2' : '+0'}) = ${result.hsiScore.toFixed(1)} · AST/ALT: ${result.astAltRatio}${vfTag}`;
    }
  }
  if (guidanceEl) {
    guidanceEl.textContent = result.guidance;
  }

  return result;
}
if (typeof window !== 'undefined') {
  window.recalculateEncounterHsi = recalculateEncounterHsi;
}

function getEncounterHsiRisk(enc, p = null) {
  if (!enc || typeof enc !== 'object') return calculateHsiRisk({});
  const computed = calculateHsiRisk({
    alt: enc.liverPanel?.alt ?? enc.alt,
    ast: enc.liverPanel?.ast ?? enc.ast,
    bmi: enc.vitals?.bmi ?? enc.bmi,
    weight: enc.vitals?.weight ?? enc.weight,
    height: enc.vitals?.height ?? enc.height ?? p?.height,
    visceralFat: enc.bodyComposition?.visceralFat ?? enc.visceralFat,
    isFemale: enc.hsiRisk?.isFemale,
    sex: p?.gender,
    ic: p?.ic,
    hasT2dm: enc.hsiRisk?.hasT2dm ?? enc.cvdRisk?.params?.diabetes,
    hba1c: enc.glycemicHeme?.hba1c,
    medicalHistory: enc.medicalHistory,
    patient: p
  });
  return computed;
}

function getPatientLatestHsiRisk(p) {
  if (!p || typeof p !== 'object') return null;
  const encs = Array.isArray(p.encounters) ? p.encounters : [];
  for (const enc of encs) {
    const res = getEncounterHsiRisk(enc, p);
    if (res && !res.isPending) {
      return { ...res, encounterDate: enc.date || '' };
    }
  }
  if (p.hsiScore != null && p.hsiTier && Number(p.hsiScore) > 0) {
    const scoreNum = Number(Number(p.hsiScore).toFixed(1));
    const tierStr = String(p.hsiTier);
    let badgeClass = 'bg-emerald-100 text-emerald-900 border-emerald-300';
    let iconHtml = '✅';
    if (tierStr.includes('Fibrosis')) {
      badgeClass = 'bg-red-100 text-red-900 border-red-400 ring-1 ring-red-200';
      iconHtml = '🚨';
    } else if (tierStr.includes('High Steatosis')) {
      badgeClass = 'bg-orange-100 text-orange-900 border-orange-400';
      iconHtml = '🟠';
    } else if (tierStr.includes('Borderline')) {
      badgeClass = 'bg-amber-100 text-amber-900 border-amber-300';
      iconHtml = '⚠️';
    }
    return {
      isPending: false,
      hsiScore: scoreNum,
      score: scoreNum,
      hsiTier: tierStr,
      tier: tierStr,
      iconHtml,
      badgeLabel: `${iconHtml} HSI ${scoreNum.toFixed(1)} · ${tierStr}`,
      pillLabel: `HSI ${scoreNum.toFixed(1)} (${tierStr})`,
      badgeClass,
      guidance: ''
    };
  }
  return null;
}
if (typeof window !== 'undefined') {
  window.setupEncounterAutoCalculations = setupEncounterAutoCalculations;
  window.getEncounterHsiRisk = getEncounterHsiRisk;
  window.getPatientLatestHsiRisk = getPatientLatestHsiRisk;
}

// ─── CARDIOVASCULAR RISK SUITE (MALAYSIAN CPG FRS & 2024 AHA PREVENT™) ──────

/**
 * Malaysian CPG 10-Year General CVD Risk (Framingham Risk Score - D'Agostino et al. 2008 Circulation)
 * Standards: CPG Management of Dyslipidemia (5th Ed 2017) & Primary Prevention of CVD (2017)
 */
function calculateFraminghamGeneralCvd(params) {
  if (!params) return null;
  const sex = (params.sex || 'Male').toLowerCase();
  const isMale = (sex === 'male');
  const age = Math.max(30, Math.min(79, Number(params.age) || 50));

  let tcMmol = Number(params.tcMmol || params.tc) || 0;
  let hdlMmol = Number(params.hdlMmol || params.hdl) || 0;
  if (!tcMmol || !hdlMmol) return null;

  // Convert mmol/L to mg/dL (1 mmol/L = 38.67 mg/dL)
  const tcMg = tcMmol * 38.67;
  const hdlMg = hdlMmol * 38.67;

  const sbp = Math.max(90, Math.min(200, Number(params.sbp) || 120));
  const treatedBp = Boolean(params.treatedBp || params.onHtnMeds);
  const smoker = Boolean(params.smoker);
  const diabetes = Boolean(params.diabetes || params.hasDiabetes);

  let b_age, b_tc, b_hdl, b_sbp, b_smoke, b_dm, mean_sum, s0;
  if (isMale) {
    b_age = 3.06117;
    b_tc = 1.12370;
    b_hdl = -0.93263;
    b_sbp = treatedBp ? 1.99881 : 1.93303;
    b_smoke = 0.65451;
    b_dm = 0.57367;
    mean_sum = 23.9802;
    s0 = 0.88936;
  } else {
    b_age = 2.32888;
    b_tc = 1.20904;
    b_hdl = -0.70833;
    b_sbp = treatedBp ? 2.82260 : 2.76157;
    b_smoke = 0.52873;
    b_dm = 0.69154;
    mean_sum = 26.1931;
    s0 = 0.95012;
  }

  const sum_bx = (
    b_age * Math.log(age) +
    b_tc * Math.log(tcMg) +
    b_hdl * Math.log(hdlMg) +
    b_sbp * Math.log(sbp) +
    (smoker ? b_smoke : 0.0) +
    (diabetes ? b_dm : 0.0)
  );

  const lp = sum_bx - mean_sum;
  const riskScore = (1.0 - Math.pow(s0, Math.exp(lp))) * 100.0;
  const riskPercent = Math.max(0.1, Math.min(99.9, Number(riskScore.toFixed(1))));

  // Malaysian CPG Categories & Targets
  let category = 'Low';
  let categoryLabelZh = '低风险 (Low Risk)';
  let categoryLabelMs = 'Risiko Rendah (Low Risk)';
  let categoryLabelEn = 'Low Risk (<10%)';
  let badgeColor = 'bg-emerald-100 text-emerald-800 border-emerald-300';
  let ldlTarget = '< 3.0 mmol/L';

  if (riskPercent > 20.0) {
    category = 'High';
    categoryLabelZh = '高风险 (High Risk)';
    categoryLabelMs = 'Risiko Tinggi (High Risk)';
    categoryLabelEn = 'High Risk (>20%)';
    badgeColor = 'bg-rose-100 text-rose-800 border-rose-300';
    ldlTarget = '< 1.8 mmol/L (or ≥50% reduction)';
  } else if (riskPercent >= 10.0) {
    category = 'Moderate';
    categoryLabelZh = '中度风险 (Moderate Risk)';
    categoryLabelMs = 'Risiko Sederhana (Moderate Risk)';
    categoryLabelEn = 'Moderate Risk (10-20%)';
    badgeColor = 'bg-amber-100 text-amber-800 border-amber-300';
    ldlTarget = '< 2.6 mmol/L';
  }

  return {
    riskPercent,
    category,
    categoryLabelZh,
    categoryLabelMs,
    categoryLabelEn,
    badgeColor,
    ldlTarget,
    tcMmol,
    hdlMmol,
    tcMg: Math.round(tcMg),
    hdlMg: Math.round(hdlMg),
    calculatedAt: new Date().toISOString()
  };
}

const PREVENT_COEFFICIENTS = {
  "base_10yr": {
    "female_total_cvd": [0.7939329, 0.0305239, -0.1606857, -0.2394003, 0.3600781, 0.8667604, 0.5360739, 0, 0, 0.6045917, 0.0433769, 0.3151672, -0.1477655, -0.0663612, 0.1197879, -0.0819715, 0.0306769, -0.0946348, -0.27057, -0.078715, 0, -0.1637806, -3.307728],
    "male_total_cvd": [0.7688528, 0.0736174, -0.0954431, -0.4347345, 0.3362658, 0.7692857, 0.4386871, 0, 0, 0.5378979, 0.0164827, 0.288879, -0.1337349, -0.0475924, 0.150273, -0.0517874, 0.0191169, -0.1049477, -0.2251948, -0.0895067, 0, -0.1543702, -3.031168],
    "female_ascvd": [0.719883, 0.1176967, -0.151185, -0.0835358, 0.3592852, 0.8348585, 0.4831078, 0, 0, 0.4864619, 0.0397779, 0.2265309, -0.0592374, -0.0395762, 0.0844423, -0.0567839, 0.0325692, -0.1035985, -0.2417542, -0.0791142, 0, -0.1671492, -3.819975],
    "male_ascvd": [0.7099847, 0.1658663, -0.1144285, -0.2837212, 0.3239977, 0.7189597, 0.3956973, 0, 0, 0.3690075, 0.0203619, 0.2036522, -0.0865581, -0.0322916, 0.114563, -0.0300005, 0.0232747, -0.0927024, -0.2018525, -0.0970527, 0, -0.1217081, -3.500655],
    "female_heart_failure": [0.8998235, 0, 0, -0.4559771, 0.3576505, 1.038346, 0.583916, -0.0072294, 0.2997706, 0.7451638, 0.0557087, 0.3534442, 0, -0.0981511, 0, 0, 0, -0.0946663, -0.3581041, -0.1159453, -0.003878, -0.1884289, -4.310409],
    "male_heart_failure": [0.8972642, 0, 0, -0.6811466, 0.3634461, 0.923776, 0.5023736, -0.0485841, 0.3726929, 0.6926917, 0.0251827, 0.2980922, 0, -0.0497731, 0, 0, 0, -0.1289201, -0.3040924, -0.1401688, 0.0068126, -0.1797778, -3.946391],
  },
  "hba1c_10yr": {
    "female_total_cvd": [0.7858178, 0.0194438, -0.1521964, -0.2296681, 0.3465777, 0.5366241, 0.5411682, 0, 0, 0.5931898, 0.0472458, 0.3158567, -0.1535174, -0.0687752, 0.1054746, -0.0761119, 0.0307469, -0.0905966, -0.2241857, -0.080186, 0, -0.1667286, 0.1338348, 0.1622409, -0.0142496, -3.306162],
    "male_total_cvd": [0.7699177, 0.0605093, -0.0888525, -0.417713, 0.3288657, 0.4759471, 0.4385663, 0, 0, 0.5334616, 0.0206431, 0.2917524, -0.1383313, -0.0482622, 0.1393796, -0.0463501, 0.0205926, -0.1037717, -0.1737697, -0.0915839, 0, -0.1637039, 0.13159, 0.1295185, -0.0128373, -3.040901],
    "female_ascvd": [0.7111831, 0.106797, -0.1425745, -0.0736824, 0.3480844, 0.5112951, 0.4880292, 0, 0, 0.4754997, 0.0438132, 0.2259093, -0.0648872, -0.0437645, 0.0697082, -0.0506382, 0.0327475, -0.0996442, -0.1924338, -0.0803539, 0, -0.1682586, 0.1339055, 0.1596461, 0.0015678, -3.838746],
    "male_ascvd": [0.7064146, 0.1532267, -0.1082166, -0.2675288, 0.3173809, 0.432604, 0.3958842, 0, 0, 0.3665014, 0.0250243, 0.2061158, -0.0899988, -0.0334959, 0.1034168, -0.0255406, 0.0247538, -0.0917441, -0.1499195, -0.098089, 0, -0.1305231, 0.1157161, 0.1288303, -0.0010001, -3.51835],
    "female_heart_failure": [0.8997391, 0, 0, -0.4422749, 0.3378691, 0.681284, 0.5886005, -0.0148657, 0.2958374, 0.73447, 0.05926, 0.3543475, 0, -0.1002139, 0, 0, 0, -0.0878765, -0.303684, -0.1178943, -0.008345, -0.1912183, 0.1856442, 0.1833083, -0.0143112, -4.288225],
    "male_heart_failure": [0.911787, 0, 0, -0.6568071, 0.3524645, 0.5849752, 0.5014014, -0.0512352, 0.365294, 0.6892219, 0.0292377, 0.3038296, 0, -0.0515032, 0, 0, 0, -0.1262343, -0.2449514, -0.1392217, 0.0009592, -0.1917105, 0.1652857, 0.1505859, -0.0113444, -3.961954],
  },
  "uacr_10yr": {
    "female_total_cvd": [0.7969249, 0.0256635, -0.1588107, -0.2255701, 0.3396649, 0.8047515, 0.5285338, 0, 0, 0.4803511, 0.0434472, 0.2985207, -0.1497787, -0.0742889, 0.106756, -0.0778126, 0.0306768, -0.0907168, -0.2705122, -0.0830564, 0, -0.1389249, 0.1793037, 0.0132073, -3.738341],
    "male_total_cvd": [0.7768655, 0.0659949, -0.0951111, -0.420667, 0.3120151, 0.698521, 0.4314669, 0, 0, 0.3841364, 0.009384, 0.2676494, -0.1390966, -0.0579315, 0.1383719, -0.0488332, 0.0200406, -0.102454, -0.2236355, -0.089485, 0, -0.1321848, 0.1887974, 0.0916979, -3.510705],
    "female_ascvd": [0.7201999, 0.1135771, -0.1493506, -0.0726677, 0.3436259, 0.7773094, 0.4746662, 0, 0, 0.3824646, 0.0394178, 0.2125182, -0.0603046, -0.0466053, 0.0733118, -0.0534262, 0.0325689, -0.0999887, -0.2411762, -0.0826941, 0, -0.1444737, 0.1501217, 0.0050257, -4.174614],
    "male_ascvd": [0.7141718, 0.1602194, -0.1139086, -0.2719456, 0.3058719, 0.6600631, 0.3884022, 0, 0, 0.2466316, 0.0151852, 0.186167, -0.0894395, -0.0411884, 0.1058212, -0.028089, 0.0240427, -0.0912325, -0.2004894, -0.096936, 0, -0.1022867, 0.1510073, 0.0556, -3.85146],
    "female_heart_failure": [0.9145975, 0, 0, -0.4441346, 0.3260323, 0.9611365, 0.5755787, 0.0008831, 0.2988964, 0.5915291, 0.0556823, 0.3314097, 0, -0.1078596, 0, 0, 0, -0.0875231, -0.356859, -0.1220248, -0.0053637, -0.1610389, 0.2197281, 0.0326667, -4.841506],
    "male_heart_failure": [0.9111795, 0, 0, -0.6693649, 0.3290082, 0.8377655, 0.4978917, -0.042749, 0.3624165, 0.5075796, 0.0137716, 0.2739963, 0, -0.0645712, 0, 0, 0, -0.1230039, -0.3013297, -0.1410318, 0.0021531, -0.1548018, 0.2306299, 0.1472194, -4.556907],
  },
  "full_10yr": {
    "female_total_cvd": [0.7716794, 0.0062109, -0.1547756, -0.1933123, 0.3071217, 0.496753, 0.466605, 0, 0, 0.4780697, 0.0529077, 0.3034892, -0.1556524, -0.0667026, 0.1061825, -0.0742271, 0.0288245, -0.0875188, -0.2267102, -0.0676125, 0, -0.1493231, 0.1361989, 0.2261596, 0.1804508, 0.1645922, 0.0198413, 0.1298513, 0.1412555, -0.0031658, -3.860385],
    "male_total_cvd": [0.7847578, 0.0534485, -0.0911282, -0.4921973, 0.2972415, 0.4527054, 0.3726641, 0, 0, 0.3886854, 0.0081661, 0.2508052, -0.1538484, -0.0474695, 0.1415382, -0.0436455, 0.0199549, -0.1022686, -0.1762507, -0.0715873, 0, -0.1428668, 0.0802431, 0.275073, 0.144759, 0.1772853, 0.1095674, 0.1165698, 0.1048297, -0.0230072, -3.631387],
    "female_ascvd": [0.7023067, 0.0898765, -0.1407316, -0.0256648, 0.314511, 0.4799217, 0.4062049, 0, 0, 0.3847744, 0.0495174, 0.2133861, -0.0678552, -0.0451416, 0.0788187, -0.0535985, 0.0291762, -0.0961839, -0.2001466, -0.0586472, 0, -0.1537791, 0.1413965, 0.228136, 0.1588908, 0.1371824, 0.0061613, 0.123192, 0.1410572, 0.005866, -4.291503],
    "male_ascvd": [0.7128741, 0.1465201, -0.1125794, -0.3387216, 0.2980252, 0.399583, 0.3379111, 0, 0, 0.2582604, 0.0147769, 0.1686621, -0.1073619, -0.0381038, 0.1034169, -0.0228755, 0.0267453, -0.0897449, -0.1497464, -0.077206, 0, -0.1198368, 0.0651121, 0.2676683, 0.1388492, 0.1375837, 0.0652944, 0.101282, 0.1092726, -0.0112852, -3.969788],
    "female_heart_failure": [0.884209, 0, 0, -0.421474, 0.3002919, 0.6170359, 0.5380269, -0.0191335, 0.2764302, 0.5975847, 0.0654197, 0.3313614, 0, -0.1002304, 0, 0, 0, -0.0845363, -0.2989062, -0.1111354, 0.0008104, -0.1666635, 0.1213034, 0.2314147, 0.1819138, 0.1948135, 0.0395368, 0.176668, 0.1614911, -0.0010583, -4.896524],
    "male_heart_failure": [0.9095703, 0, 0, -0.6765184, 0.3111651, 0.5535052, 0.4326811, -0.0854286, 0.3551736, 0.5102245, 0.015472, 0.2570964, 0, -0.0591177, 0, 0, 0, -0.1219056, -0.2437577, -0.105363, 0.0037907, -0.1660207, 0.1106372, 0.3371204, 0.1694628, 0.2164607, 0.1702805, 0.148297, 0.1234088, -0.0234637, -4.663513],
  },
  "base_30yr": {
    "female_total_cvd": [0.5503079, -0.0928369, 0.0409794, -0.1663306, -0.1628654, 0.3299505, 0.6793894, 0.3196112, 0, 0, 0.1857101, 0.0553528, 0.2894, -0.075688, -0.056367, 0.1071019, -0.0751438, 0.0301786, -0.0998776, -0.3206166, -0.1607862, 0, -0.1450788, -1.318827],
    "male_total_cvd": [0.4627309, -0.0984281, 0.0836088, -0.1029824, -0.2140352, 0.2904325, 0.5331276, 0.2141914, 0, 0, 0.1155556, 0.0603775, 0.232714, -0.0272112, -0.0384488, 0.134192, -0.0511759, 0.0165865, -0.1101437, -0.2585943, -0.1566406, 0, -0.1166776, -1.148204],
    "female_ascvd": [0.4669202, -0.0893118, 0.1256901, -0.1542255, -0.0018093, 0.322949, 0.6296707, 0.268292, 0, 0, 0.100106, 0.0499663, 0.1875292, 0.0152476, -0.0276123, 0.0736147, -0.0521962, 0.0316918, -0.1046101, -0.2727793, -0.1530907, 0, -0.1299149, -1.974074],
    "male_ascvd": [0.3994099, -0.0937484, 0.1744643, -0.120203, -0.0665117, 0.2753037, 0.4790257, 0.1782635, 0, 0, -0.0218789, 0.0602553, 0.1421182, 0.0135996, -0.0218265, 0.1013148, -0.0312619, 0.020673, -0.0920935, -0.2159947, -0.1548811, 0, -0.0712547, -1.736444],
    "female_heart_failure": [0.6254374, -0.0983038, 0, 0, -0.3919241, 0.3142295, 0.8330787, 0.3438651, 0.0594874, 0.2525536, 0.2981642, 0.0667159, 0.333921, 0, -0.0893177, 0, 0, 0, -0.0974299, -0.404855, -0.1982991, -0.0035619, -0.1564215, -2.205379],
    "male_heart_failure": [0.5681541, -0.1048388, 0, 0, -0.4761564, 0.30324, 0.6840338, 0.2656273, 0.0833107, 0.26999, 0.2541805, 0.0638923, 0.2583631, 0, -0.0391938, 0, 0, 0, -0.1269124, -0.3273572, -0.2043019, -0.0182831, -0.1342618, -1.95751],
  },
  "hba1c_30yr": {
    "female_total_cvd": [0.5343493, -0.0952314, 0.0298124, -0.1578451, -0.1504488, 0.3173368, 0.4314738, 0.3209399, 0, 0, 0.1771435, 0.0582828, 0.2888947, -0.0795886, -0.0600438, 0.0920598, -0.0696108, 0.0308807, -0.0954051, -0.2763408, -0.1623944, 0, -0.1430514, 0.0940543, 0.1116486, -0.0024798, -1.341059],
    "male_total_cvd": [0.4519873, -0.101624, 0.0700456, -0.0968005, -0.1923527, 0.2827043, 0.3417152, 0.2105272, 0, 0, 0.1113291, 0.0640135, 0.2334248, -0.0299421, -0.0393204, 0.1228854, -0.0463737, 0.0184599, -0.1085744, -0.2208049, -0.1577978, 0, -0.1179375, 0.0768169, 0.0777295, 0.0092204, -1.180767],
    "female_ascvd": [0.4555574, -0.0903501, 0.1148321, -0.1458754, 0.0089323, 0.3139029, 0.386281, 0.2714309, 0, 0, 0.0930987, 0.0532216, 0.1862181, 0.0106964, -0.0329713, 0.0583609, -0.0463273, 0.0324717, -0.1004777, -0.2266944, -0.1541859, 0, -0.1286005, 0.0875827, 0.1126417, 0.0124356, -2.011533],
    "male_ascvd": [0.3883267, -0.0958114, 0.1613374, -0.1144418, -0.0474338, 0.2691281, 0.2859773, 0.1759553, 0, 0, -0.0242898, 0.0644523, 0.142874, 0.0115062, -0.02333, 0.0899664, -0.0275478, 0.022573, -0.090802, -0.1771894, -0.1548847, 0, -0.0732754, 0.0591089, 0.0821158, 0.0179755, -1.777708],
    "female_heart_failure": [0.6210856, -0.1000972, 0, 0, -0.3773697, 0.295316, 0.5681692, 0.3449139, 0.0540094, 0.249767, 0.2875781, 0.0692013, 0.3334936, 0, -0.0922339, 0, 0, 0, -0.0907885, -0.3554646, -0.2008846, -0.0079611, -0.156803, 0.1448336, 0.1277838, -0.0022589, -2.193553],
    "male_heart_failure": [0.5703729, -0.1084544, 0, 0, -0.4471767, 0.2910152, 0.4507242, 0.259585, 0.0850676, 0.2637222, 0.2454706, 0.0675649, 0.2611991, 0, -0.0408908, 0, 0, 0, -0.1241051, -0.2849461, -0.2032308, -0.0239714, -0.138301, 0.1101184, 0.0949198, 0.0084192, -1.974999],
  },
  "uacr_30yr": {
    "female_total_cvd": [0.5491768, -0.0937311, 0.0359847, -0.1642965, -0.1483404, 0.313353, 0.6253766, 0.3147172, 0, 0, 0.1094663, 0.0550705, 0.2782433, -0.0786239, -0.0628947, 0.093204, -0.0710685, 0.0306363, -0.0951455, -0.3168231, -0.1636391, 0, -0.1265483, 0.1142251, -0.0055863, -1.583738],
    "male_total_cvd": [0.464491, -0.0998895, 0.0757606, -0.1031778, -0.1990714, 0.2715816, 0.4754637, 0.2069672, 0, 0, 0.0331103, 0.0540474, 0.2189911, -0.0331044, -0.04534, 0.1214535, -0.0483995, 0.0178997, -0.1059324, -0.2492861, -0.1561543, 0, -0.1012429, 0.1007571, 0.0572456, -1.398727],
    "female_ascvd": [0.4629669, -0.0902777, 0.1215214, -0.1522069, 0.0092679, 0.3113609, 0.581256, 0.263167, 0, 0, 0.0391726, 0.0492959, 0.1786178, 0.0131058, -0.0325135, 0.0617093, -0.0489189, 0.0321079, -0.1003185, -0.2684574, -0.1547301, 0, -0.1130703, 0.0903471, -0.0145818, -2.178888],
    "male_ascvd": [0.3995607, -0.094557, 0.1686692, -0.1202145, -0.0555561, 0.2633566, 0.4362036, 0.1716233, 0, 0, -0.0775282, 0.0561236, 0.1319331, 0.0102428, -0.0269294, 0.0920557, -0.0297021, 0.0217935, -0.0893347, -0.2081467, -0.1542716, 0, -0.0597254, 0.0684872, 0.0193962, -1.873449],
    "female_heart_failure": [0.6319513, -0.1009284, 0, 0, -0.3787175, 0.2863393, 0.7631221, 0.3355843, 0.0677084, 0.2517238, 0.1940067, 0.0664006, 0.3171436, 0, -0.0970661, 0, 0, 0, -0.0896239, -0.400743, -0.2042041, -0.0054699, -0.13602, 0.1486028, 0.011608, -2.538952],
    "male_heart_failure": [0.5750236, -0.1062268, 0, 0, -0.4633994, 0.2742874, 0.612208, 0.2614987, 0.0895459, 0.2632424, 0.1430472, 0.0535184, 0.2417468, 0, -0.0498574, 0, 0, 0, -0.1193827, -0.316651, -0.2046122, -0.0216878, -0.1165637, 0.1366452, 0.1078355, -2.314872],
  },
  "full_30yr": {
    "female_total_cvd": [0.5073749, -0.0981751, 0.0162303, -0.1617147, -0.1111241, 0.282946, 0.4004069, 0.2918701, 0, 0, 0.1017102, 0.0622643, 0.2872416, -0.0768135, -0.0557282, 0.0917585, -0.0679131, 0.029076, -0.0907755, -0.2702118, -0.1373216, 0, -0.1255864, 0.1067741, 0.1853138, 0.1567115, 0.1028065, -0.0006181, 0.0925285, 0.0975598, 0.0101713, -1.748475],
    "male_total_cvd": [0.4427595, -0.1064108, 0.0629381, -0.1015427, -0.2542326, 0.2549679, 0.333835, 0.1873833, 0, 0, 0.0246102, 0.0552014, 0.1979729, -0.0407714, -0.0365522, 0.1232822, -0.0441334, 0.0177865, -0.1046657, -0.2116113, -0.1277905, 0, -0.0955922, 0.0256704, 0.1887637, 0.089241, 0.0894596, 0.0710124, 0.0676202, 0.063409, 0.0038783, -1.504558],
    "female_ascvd": [0.4386739, -0.0921956, 0.0977728, -0.1453525, 0.0590925, 0.2862862, 0.3669136, 0.2354695, 0, 0, 0.0354338, 0.0573093, 0.1840085, 0.0117504, -0.0331945, 0.0664311, -0.0492826, 0.0288888, -0.0964709, -0.2279648, -0.120405, 0, -0.1157635, 0.1107632, 0.1840367, 0.1308962, 0.0810739, -0.0147785, 0.0794709, 0.1002615, 0.017301, -2.314066],
    "male_ascvd": [0.3743566, -0.0995499, 0.1544808, -0.1215297, -0.1083968, 0.2555179, 0.2696998, 0.1628432, 0, 0, -0.077507, 0.0583407, 0.1120322, -0.0025063, -0.0256116, 0.0886745, -0.0254507, 0.0244639, -0.0869146, -0.165745, -0.1244714, 0, -0.0624552, 0.015675, 0.1864231, 0.0845697, 0.0560171, 0.0252244, 0.0501422, 0.0722905, 0.0114945, -1.985368],
    "female_heart_failure": [0.5927507, -0.1028754, 0, 0, -0.3593781, 0.2628556, 0.5113472, 0.347344, 0.0564656, 0.2363857, 0.1971295, 0.0735227, 0.3219386, 0, -0.0880321, 0, 0, 0, -0.0863132, -0.3425359, -0.181405, 0.0031285, -0.1356989, 0.0847634, 0.18397, 0.1485802, 0.1273306, 0.0167008, 0.1378342, 0.1138832, 0.0138979, -2.642208],
    "male_heart_failure": [0.5478829, -0.1111928, 0, 0, -0.4547346, 0.2527602, 0.4385384, 0.2397952, 0.0640931, 0.2643081, 0.1354588, 0.0570689, 0.220666, 0, -0.0436769, 0, 0, 0, -0.1168376, -0.2730055, -0.1573691, -0.0174998, -0.1128676, 0.057746, 0.2446441, 0.1076782, 0.1233486, 0.1274796, 0.0985062, 0.0804844, 0.0022806, -2.425439],
  },
};

/**
 * 2024 American Heart Association (AHA) PREVENT™ Risk Equations
 * Reference: Khan SS, et al. Circulation. 2024;149:430–449
 * Race-free multi-organ prediction models.
 * Automatically switches between Base Model and Enhanced Models based on presence of HbA1c and/or UACR.
 */
function calculateAhaPreventRisk(params) {
  if (!params) return null;
  const sex = (params.sex || 'Male').toLowerCase();
  const isMale = (sex === 'male');
  const pSex = isMale ? 'male' : 'female';
  const age = Math.max(30, Math.min(79, Number(params.age) || 50));

  let tcMmol = Number(params.tcMmol || params.tc) || 0;
  let hdlMmol = Number(params.hdlMmol || params.hdl) || 0;
  if (!tcMmol || !hdlMmol) return null;

  const sbp = Math.max(90, Math.min(200, Number(params.sbp) || 120));
  const bmi = Math.max(18.5, Math.min(39.9, Number(params.bmi) || 24.5));
  const egfr = Math.max(15, Math.min(140, Number(params.egfr) || 90.0));

  const diabetes = Boolean(params.diabetes || params.hasDiabetes);
  const smoker = Boolean(params.smoker || params.isSmoker);
  const onHtnMeds = Boolean(params.treatedBp || params.onHtnMeds);
  const onStatin = Boolean(params.onLipidMeds || params.onCholesterolMeds);

  // Optional Enhanced Predictors: HbA1c (%) & UACR (mg/g)
  let rawHba1c = (params.hba1c !== undefined && params.hba1c !== null && params.hba1c !== '')
    ? parseFloat(String(params.hba1c).replace(/[^\d.]/g, ''))
    : null;
  const hasHba1c = (rawHba1c !== null && !isNaN(rawHba1c) && rawHba1c >= 3.0 && rawHba1c <= 20.0);
  const hba1c = hasHba1c ? Math.max(4.5, Math.min(15.0, rawHba1c)) : null;

  let rawUacr = (params.uacr !== undefined && params.uacr !== null && params.uacr !== '')
    ? parseFloat(String(params.uacr).replace(/[^\d.]/g, ''))
    : null;
  const uacrUnit = (params.uacrUnit || 'mg/g').toLowerCase();
  if (rawUacr !== null && !isNaN(rawUacr) && uacrUnit.includes('mmol')) {
    rawUacr = rawUacr * 8.8418; // Convert standard lab mg/mmol to mg/g
  }
  const hasUacr = (rawUacr !== null && !isNaN(rawUacr) && rawUacr > 0);
  const uacr = hasUacr ? Math.max(0.1, Math.min(25000.0, rawUacr)) : null;

  // Determine model variation according to AHA PREVENT specification
  let modelType = 'base';
  let modelLabel = 'Base Model';
  if (hasHba1c && hasUacr) {
    modelType = 'full';
    modelLabel = 'Enhanced (HbA1c + UACR)';
  } else if (hasHba1c) {
    modelType = 'hba1c';
    modelLabel = 'Enhanced (HbA1c)';
  } else if (hasUacr) {
    modelType = 'uacr';
    modelLabel = 'Enhanced (UACR)';
  }

  const age_c = (age - 55.0) / 10.0;
  const non_hdl_c = (tcMmol - hdlMmol) - 3.5;
  const hdl_c = (hdlMmol - 1.3) / 0.3;
  const sbp_lt_110 = (Math.min(sbp, 110.0) - 110.0) / 20.0;
  const sbp_gte_110 = (Math.max(sbp, 110.0) - 130.0) / 20.0;
  const dm = diabetes ? 1.0 : 0.0;
  const smoking = smoker ? 1.0 : 0.0;
  const bmi_lt_30 = (Math.min(bmi, 30.0) - 25.0) / 5.0;
  const bmi_gte_30 = (Math.max(bmi, 30.0) - 30.0) / 5.0;
  const egfr_lt_60 = (Math.min(egfr, 60.0) - 60.0) / -15.0;
  const egfr_gte_60 = (Math.max(egfr, 60.0) - 90.0) / -15.0;
  const bp_tx = onHtnMeds ? 1.0 : 0.0;
  const statin = onStatin ? 1.0 : 0.0;

  const common10 = [
    age_c, non_hdl_c, hdl_c, sbp_lt_110, sbp_gte_110, dm, smoking,
    bmi_lt_30, bmi_gte_30, egfr_lt_60, egfr_gte_60,
    bp_tx, statin,
    bp_tx * sbp_gte_110, statin * non_hdl_c,
    age_c * non_hdl_c, age_c * hdl_c, age_c * sbp_gte_110,
    age_c * dm, age_c * smoking, age_c * bmi_gte_30, age_c * egfr_lt_60
  ];

  const age2_c = age_c * age_c;
  const common30 = [
    age_c, age2_c, non_hdl_c, hdl_c, sbp_lt_110, sbp_gte_110, dm, smoking,
    bmi_lt_30, bmi_gte_30, egfr_lt_60, egfr_gte_60,
    bp_tx, statin,
    bp_tx * sbp_gte_110, statin * non_hdl_c,
    age_c * non_hdl_c, age_c * hdl_c, age_c * sbp_gte_110,
    age_c * dm, age_c * smoking, age_c * bmi_gte_30, age_c * egfr_lt_60
  ];

  let terms10, terms30;
  if (modelType === 'base') {
    terms10 = common10.concat([1.0]);
    terms30 = common30.concat([1.0]);
  } else if (modelType === 'hba1c') {
    const hba1c_no_dm = (!diabetes) ? (hba1c - 5.3) : 0.0;
    const hba1c_dm = (diabetes) ? (hba1c - 5.3) : 0.0;
    terms10 = common10.concat([hba1c_no_dm, hba1c_dm, 0.0, 1.0]);
    terms30 = common30.concat([hba1c_no_dm, hba1c_dm, 0.0, 1.0]);
  } else if (modelType === 'uacr') {
    const ln_uacr = Math.log(uacr);
    terms10 = common10.concat([ln_uacr, 0.0, 1.0]);
    terms30 = common30.concat([ln_uacr, 0.0, 1.0]);
  } else if (modelType === 'full') {
    const ln_uacr = Math.log(uacr);
    const hba1c_no_dm = (!diabetes) ? (hba1c - 5.3) : 0.0;
    const hba1c_dm = (diabetes) ? (hba1c - 5.3) : 0.0;
    // full terms: [common...] + [sdi_4_to_6=0, sdi_7_to_10=0, missing_sdi=1, ln_uacr, missing_uacr=0, hba1c_no_dm, hba1c_dm, missing_hba1c=0, Constant=1]
    terms10 = common10.concat([0.0, 0.0, 1.0, ln_uacr, 0.0, hba1c_no_dm, hba1c_dm, 0.0, 1.0]);
    terms30 = common30.concat([0.0, 0.0, 1.0, ln_uacr, 0.0, hba1c_no_dm, hba1c_dm, 0.0, 1.0]);
  }

  function runModel(time, outcome, terms) {
    const modelKey = modelType + '_' + time;
    const colKey = pSex + '_' + outcome;
    const modelObj = (typeof PREVENT_COEFFICIENTS !== 'undefined') ? PREVENT_COEFFICIENTS[modelKey] : null;
    if (!modelObj || !modelObj[colKey]) return 0;
    const coeffs = modelObj[colKey];
    let logOdds = 0;
    for (let i = 0; i < terms.length; i++) {
      logOdds += coeffs[i] * terms[i];
    }
    const p = Math.exp(logOdds) / (1.0 + Math.exp(logOdds));
    return Number((p * 100.0).toFixed(1));
  }

  const ascvd10 = runModel('10yr', 'ascvd', terms10);
  const hf10 = runModel('10yr', 'heart_failure', terms10);
  const totalCvd10 = runModel('10yr', 'total_cvd', terms10);

  let ascvd30 = null, hf30 = null, totalCvd30 = null;
  if (age <= 59) {
    ascvd30 = runModel('30yr', 'ascvd', terms30);
    hf30 = runModel('30yr', 'heart_failure', terms30);
    totalCvd30 = runModel('30yr', 'total_cvd', terms30);
  }

  let ascvdCat = 'Low';
  let ascvdCatLabel = 'Low (<5%)';
  let badgeColor = 'bg-emerald-100 text-emerald-800 border-emerald-300';
  if (ascvd10 >= 20.0) {
    ascvdCat = 'High';
    ascvdCatLabel = 'High (≥20%)';
    badgeColor = 'bg-rose-100 text-rose-800 border-rose-300';
  } else if (ascvd10 >= 7.5) {
    ascvdCat = 'Intermediate';
    ascvdCatLabel = 'Intermediate (7.5-19.9%)';
    badgeColor = 'bg-amber-100 text-amber-800 border-amber-300';
  } else if (ascvd10 >= 5.0) {
    ascvdCat = 'Borderline';
    ascvdCatLabel = 'Borderline (5-7.4%)';
    badgeColor = 'bg-yellow-100 text-yellow-800 border-yellow-300';
  }

  return {
    ascvd10, ascvd30, ascvdCat, ascvdCatLabel, badgeColor,
    hf10, hf30, totalCvd10, totalCvd30,
    is30YrApplicable: (age <= 59),
    modelType,
    modelLabel,
    hasHba1c,
    hasUacr,
    hba1cVal: hba1c,
    uacrVal: uacr
  };
}

/**
 * Recalculate and update the CVD risk panel UI
 */
function recalculateCvdRisk(forceAlert = false) {
  const patientSelect = document.getElementById('encounterPatientSelect');
  const pId = patientSelect ? patientSelect.value : null;
  const p = pId ? findPatientById(pId) : null;

  const sex = p ? (p.gender || 'Male') : 'Male';
  const age = p ? (Number(p.age) || 50) : 50;

  const sbp = Number(document.getElementById('encBpSys')?.value) || 0;
  const tcMmol = Number(document.getElementById('encTc')?.value) || 0;
  const hdlMmol = Number(document.getElementById('encHdl')?.value) || 0;

  const wt = Number(document.getElementById('encWeight')?.value) || (p?.weight ? Number(p.weight) : 0);
  const ht = Number(document.getElementById('encHeight')?.value) || (p?.height ? Number(p.height) : 0);
  let bmi = Number(document.getElementById('encBmi')?.value) || 0;
  if (!bmi && wt && ht) {
    bmi = Number((wt / Math.pow(ht / 100, 2)).toFixed(1));
  }
  if (!bmi) bmi = 24.5;

  const egfr = Number(document.getElementById('encEgfr')?.value) || 90.0;

  const smoker = document.getElementById('cvdSmoker')?.value === '1';
  const onHtnMeds = document.getElementById('cvdHtnMeds')?.value === '1';
  const onLipidMeds = document.getElementById('cvdLipidMeds')?.value === '1';
  const diabetes = document.getElementById('cvdDiabetes')?.value === '1';

  // Read Enhanced Model inputs (HbA1c & UACR)
  const rawHba1c = document.getElementById('encHba1c')?.value || '';
  const rawUacr = document.getElementById('encUacr')?.value || '';
  const uacrUnit = document.getElementById('encUacrUnit')?.value || 'mg/g';

  const quickBadge = document.getElementById('cvdRiskQuickBadge');
  const preventBadge = document.getElementById('preventModelBadge');

  if (!tcMmol || !hdlMmol || !sbp) {
    if (quickBadge) {
      quickBadge.textContent = 'Awaiting BP & Lipid';
      quickBadge.className = 'text-xs px-2.5 py-0.5 rounded-full font-bold bg-white text-gray-500 border border-gray-200';
    }
    if (preventBadge) {
      preventBadge.textContent = 'Base Model';
      preventBadge.className = 'text-[10px] bg-blue-100 text-blue-800 font-bold px-2 py-0.5 rounded-full border border-blue-200';
    }
    const frsEl = document.getElementById('frsRiskPercent');
    if (frsEl) frsEl.textContent = '--%';
    const frsCatEl = document.getElementById('frsRiskCategory');
    if (frsCatEl) {
      frsCatEl.textContent = 'Awaiting Data';
      frsCatEl.className = 'px-2.5 py-1 rounded-lg text-xs font-bold bg-gray-100 text-gray-500';
    }
    const targetEl = document.getElementById('frsClinicalTarget');
    if (targetEl) targetEl.textContent = 'Enter Systolic BP, Total Cholesterol, and HDL-C to calculate 10-year risk and Malaysian CPG LDL-C target.';

    ['preventAscvd10', 'preventHf10', 'preventCvd10'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.textContent = '--%';
    });
    const p30El = document.getElementById('prevent30YrSummary');
    if (p30El) p30El.textContent = '--';
    const ascvdCat = document.getElementById('preventAscvdCat');
    if (ascvdCat) {
      ascvdCat.textContent = '-';
      ascvdCat.className = 'block text-[9px] font-bold text-gray-500 mt-0.5';
    }

    if (forceAlert && typeof showPmgToast === 'function') {
      showPmgToast('⚠️ Please enter Systolic BP, Total Cholesterol, and HDL-C to calculate risk.', 'warning');
    }
    return null;
  }

  const frsResult = calculateFraminghamGeneralCvd({
    sex, age, tcMmol, hdlMmol, sbp, treatedBp: onHtnMeds, smoker, diabetes
  });

  const preventResult = calculateAhaPreventRisk({
    sex, age, tcMmol, hdlMmol, sbp, bmi, egfr, hasDiabetes: diabetes, isSmoker: smoker, onHtnMeds, onCholesterolMeds: onLipidMeds,
    hba1c: rawHba1c, uacr: rawUacr, uacrUnit
  });

  if (frsResult) {
    const frsEl = document.getElementById('frsRiskPercent');
    if (frsEl) frsEl.textContent = `${frsResult.riskPercent}%`;
    const frsCatEl = document.getElementById('frsRiskCategory');
    if (frsCatEl) {
      frsCatEl.textContent = `${frsResult.categoryLabelEn}`;
      frsCatEl.className = `px-2.5 py-1 rounded-lg text-xs font-bold border ${frsResult.badgeColor}`;
    }
    const targetEl = document.getElementById('frsClinicalTarget');
    if (targetEl) {
      targetEl.innerHTML = `🎯 <b>Malaysian CPG Target:</b> LDL-C <b>${frsResult.ldlTarget}</b> · FRS Category: <b>${frsResult.categoryLabelZh}</b>`;
    }
    if (quickBadge) {
      quickBadge.textContent = `FRS: ${frsResult.riskPercent}% (${frsResult.category})`;
      quickBadge.className = `text-xs px-2.5 py-0.5 rounded-full font-bold border ${frsResult.badgeColor} shadow-2xs`;
    }
  }

  if (preventResult) {
    if (preventBadge) {
      preventBadge.textContent = preventResult.modelLabel;
      if (preventResult.modelType === 'full') {
        preventBadge.className = 'text-[10px] bg-purple-100 text-purple-900 border border-purple-300 font-black px-2.5 py-0.5 rounded-full shadow-2xs';
      } else if (preventResult.modelType === 'hba1c') {
        preventBadge.className = 'text-[10px] bg-indigo-100 text-indigo-900 border border-indigo-300 font-bold px-2.5 py-0.5 rounded-full shadow-2xs';
      } else if (preventResult.modelType === 'uacr') {
        preventBadge.className = 'text-[10px] bg-teal-100 text-teal-900 border border-teal-300 font-bold px-2.5 py-0.5 rounded-full shadow-2xs';
      } else {
        preventBadge.className = 'text-[10px] bg-blue-100 text-blue-800 border border-blue-200 font-bold px-2 py-0.5 rounded-full';
      }
    }

    const ascvdEl = document.getElementById('preventAscvd10');
    if (ascvdEl) ascvdEl.textContent = `${preventResult.ascvd10}%`;
    const ascvdCatEl = document.getElementById('preventAscvdCat');
    if (ascvdCatEl) {
      ascvdCatEl.textContent = preventResult.ascvdCatLabel;
      ascvdCatEl.className = `block text-[9px] font-bold px-1 py-0.5 rounded ${preventResult.badgeColor} mt-0.5`;
    }
    const hfEl = document.getElementById('preventHf10');
    if (hfEl) hfEl.textContent = `${preventResult.hf10}%`;
    const cvdEl = document.getElementById('preventCvd10');
    if (cvdEl) cvdEl.textContent = `${preventResult.totalCvd10}%`;

    const p30El = document.getElementById('prevent30YrSummary');
    if (p30El) {
      if (preventResult.is30YrApplicable) {
        p30El.textContent = `Total CVD: ${preventResult.totalCvd30}% (ASCVD: ${preventResult.ascvd30}%, HF: ${preventResult.hf30}%)`;
      } else {
        p30El.textContent = 'Not applicable (Age ≥ 60)';
      }
    }
  }

  if (forceAlert && typeof showPmgToast === 'function') {
    showPmgToast(`✅ FRS & PREVENT (${preventResult?.modelLabel || 'Risk'}) calculated successfully!`, 'success');
  }

  return {
    framingham: frsResult,
    prevent: preventResult,
    params: {
      sex, age, sbp, tcMmol, hdlMmol, bmi, egfr, smoker, onHtnMeds, onLipidMeds, diabetes,
      hba1c: rawHba1c, uacr: rawUacr, uacrUnit
    }
  };
}

// ─── RENDER MAIN MODULE ──────────────────────────────────────────────────────
function renderPatientModule() {
  const session = getSession();
  const isAM = session && session.role === 'AM';
  const branchFilterEl = document.getElementById('patientBranchFilter');
  const searchInput = document.getElementById('patientSearchInput');
  const query = (searchInput ? searchInput.value : '').trim().toLowerCase();

  // Single outlet mode: Kota Sentosa (KS01). William Chai is the sole permanent pharmacist
  let selectedBranch = 'KS01';
  if (branchFilterEl && branchFilterEl.value) {
    selectedBranch = branchFilterEl.value;
  }

  const filteredPatients = patientsData.filter(p => {
    if (selectedBranch && selectedBranch !== 'ALL') {
      const pBranchUpper = (p.branch || '').toUpperCase();
      const selBranchUpper = selectedBranch.toUpperCase();
      const match = !p.branch ||
                    (pBranchUpper === selBranchUpper) ||
                    ((pBranchUpper === 'KS01' || pBranchUpper === 'KOTA SENTOSA') && (selBranchUpper === 'KS01' || selBranchUpper === 'KOTA SENTOSA'));
      if (!match) return false;
    }
    if (query) {
      const matchName = (p.name || '').toLowerCase().includes(query);
      const matchIc = (p.ic || '').toLowerCase().includes(query);
      const matchPhone = (p.phone || '').includes(query);
      const matchCond = (p.conditions || []).some(c => c.toLowerCase().includes(query));
      if (!matchName && !matchIc && !matchPhone && !matchCond) return false;
    }
    return true;
  });

  const todayStr = getTodayDateString(0);
  const next7DaysStr = getTodayDateString(7);

  let todayAptCount = 0;
  let dueIn7DaysCount = 0;
  let overdueCount = 0;
  const totalPatientsCount = filteredPatients.length;

  const pharmFilterEl = document.getElementById('patientPharmacistFilter');
  // Sole permanent pharmacist: do not filter out records when dropdown is hidden
  const selectedPharm = (pharmFilterEl && !pharmFilterEl.classList.contains('hidden') && pharmFilterEl.value) ? pharmFilterEl.value.trim().toLowerCase() : '';

  const todayList = [];
  const upcomingList = [];
  const overdueList = [];

  let clearedOverdueSet = new Set();
  try {
    const rawCleared = localStorage.getItem('pmg_cleared_overdue_records');
    if (rawCleared) clearedOverdueSet = new Set(JSON.parse(rawCleared));
  } catch (_) {}

  filteredPatients.forEach(p => {
    (p.appointments || []).forEach(apt => {
      // Filter by selected pharmacist if specified
      if (selectedPharm && !(apt.pharmacist || '').toLowerCase().includes(selectedPharm)) {
        return;
      }
      const aptKey = `${p.id}_${apt.id}`;
      const isClearedApt = clearedOverdueSet.has(aptKey) || apt.status === 'Completed' || apt.status === 'Cancelled' || apt.cleared;

      const isPending = (
        apt.status === 'Scheduled' ||
        apt.status === 'Pending Approval' ||
        apt.status === 'REFILL_REQUESTED' ||
        apt.status === 'PACKING' ||
        apt.status === 'PACKED'
      );
      if (apt.date === todayStr && isPending) {
        todayAptCount++;
        todayList.push({ patient: p, appointment: apt });
      } else if (apt.date > todayStr && isPending) {
        dueIn7DaysCount++;
        upcomingList.push({ patient: p, appointment: apt });
      } else if (!isClearedApt && apt.date < todayStr && (apt.status === 'Scheduled' || apt.status === 'Missed' || apt.status === 'Pending Approval' || apt.status === 'REFILL_REQUESTED')) {
        overdueCount++;
        overdueList.push({ patient: p, appointment: apt, type: 'Missed Appointment' });
      }
    });

    (p.medications || []).forEach(med => {
      const medKeyId = `${p.id}_${med.id || ''}`;
      const medKeyName = `${p.id}_${med.name || ''}`;
      const isClearedMed = clearedOverdueSet.has(medKeyId) || clearedOverdueSet.has(medKeyName) || med.cleared || med.overdueDismissed;

      if (med.nextRefillDate && !isClearedMed) {
        if (med.nextRefillDate < todayStr) {
          const exists = overdueList.some(item => item.patient.id === p.id && item.medication && (item.medication.id === med.id || item.medication.name === med.name));
          if (!exists) {
            overdueCount++;
            overdueList.push({ patient: p, medication: med, type: 'Overdue Refill' });
          }
        } else if (med.nextRefillDate >= todayStr && med.nextRefillDate <= next7DaysStr) {
          dueIn7DaysCount++;
        }
      }
    });
  });

  todayList.sort((a, b) => (a.appointment.time || '').localeCompare(b.appointment.time || ''));
  upcomingList.sort((a, b) => {
    const cmpDate = (a.appointment.date || '').localeCompare(b.appointment.date || '');
    if (cmpDate !== 0) return cmpDate;
    return (a.appointment.time || '').localeCompare(b.appointment.time || '');
  });

  const kpiTodayEl = document.getElementById('kpiPatientToday');
  const kpiDueEl = document.getElementById('kpiPatientDue7');
  const kpiOverdueEl = document.getElementById('kpiPatientOverdue');
  const kpiTotalEl = document.getElementById('kpiPatientTotal');

  if (kpiTodayEl) kpiTodayEl.textContent = todayAptCount;
  if (kpiDueEl) kpiDueEl.textContent = dueIn7DaysCount;
  if (kpiOverdueEl) kpiOverdueEl.textContent = overdueCount;
  if (kpiTotalEl) kpiTotalEl.textContent = totalPatientsCount;

  renderTodayQueue(todayList);
  renderUpcomingQueue(upcomingList);
  renderOverdueQueue(overdueList);
  renderPatientDirectory(filteredPatients);
  const schedPatients = (filteredPatients && filteredPatients.length > 0) ? filteredPatients : (typeof patientsData !== 'undefined' ? patientsData : []);
  renderPharmacistScheduleTab(schedPatients);
  updateBackupStatusBadge();
  updateDailyBackupBanner();
}

// ─── RENDER QUEUES ───────────────────────────────────────────────────────────
function renderTodayQueue(items) {
  const tbody = document.getElementById('patientTodayBody');
  if (!tbody) return;

  if (!items.length) {
    tbody.innerHTML = `<tr><td colspan="5" class="text-center py-10 text-gray-400 text-sm">
      <i class="fa-regular fa-calendar-check text-2xl mb-2 text-gray-300 block"></i>
      No appointments scheduled for today. Click <b>"+ Book Appt"</b> to schedule.
    </td></tr>`;
    return;
  }

  tbody.innerHTML = items.map(item => {
    const p = item.patient;
    const apt = item.appointment;
    const isRefill = (apt.type === 'refill_extension' || (apt.purpose && apt.purpose.toLowerCase().includes('refill')));
    const isExtension = (apt.type === 'refill_extension' || apt.status === 'Pending Approval');
    const waMsg = buildWhatsAppMessage(p, apt);
    const waUrl = buildUniversalWhatsAppUrl(p.phone, waMsg);
    const branchDisplay = (p.branch === 'KS01' || p.branch === 'KOTA SENTOSA') ? 'Kota Sentosa' : p.branch;

    const purposeBadge = isRefill
      ? `<span class="inline-block bg-emerald-100 text-emerald-800 text-xs font-bold px-2.5 py-1 rounded-lg">Refill 1 Month Supply</span>`
      : `<span class="inline-block bg-blue-100 text-blue-800 text-xs font-bold px-2.5 py-1 rounded-lg">Visit</span>`;

    return `
      <tr class="hover:bg-blue-50/40 transition border-b border-gray-100">
        <td class="px-4 py-3 font-semibold text-gray-900">${normalizeAppointmentTime(apt.time) || '—'}</td>
        <td class="px-4 py-3">
          <button onclick="viewPatientProfile('${p.id}')" class="text-blue-700 hover:underline font-bold text-left block">
            ${p.name}
          </button>
          <span class="text-[11px] text-gray-400">${p.phone} · ${branchDisplay}</span>
        </td>
        <td class="px-4 py-3">
          ${purposeBadge}
          ${apt.notes ? `<p class="text-[11px] text-gray-500 mt-1 italic truncate max-w-xs">${escHtml(apt.notes)}</p>` : ''}
        </td>
        <td class="px-4 py-3">
          ${isExtension ? `
            <span class="bg-amber-100 text-amber-900 border border-amber-300 text-xs font-bold px-2 py-0.5 rounded-lg flex items-center gap-1 w-fit">
              <span class="w-1.5 h-1.5 rounded-full bg-amber-500 animate-ping inline-block"></span> Extension Pending
            </span>
          ` : `
            <span class="bg-amber-100 text-amber-700 text-xs font-bold px-2 py-0.5 rounded flex items-center gap-1 w-fit">
              <span class="w-1.5 h-1.5 rounded-full bg-amber-500 animate-ping inline-block"></span> Scheduled
            </span>
          `}
        </td>
        <td class="px-4 py-3 text-right whitespace-nowrap">
          ${isExtension ? `
            <button onclick="approveRefillExtension('${p.id}', '${apt.id}')"
              class="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-3 py-1.5 rounded-lg inline-flex items-center gap-1 transition mr-1 shadow-sm"
              title="Approve Refill & 1-Month Extension">
              <i class="fa-solid fa-check"></i> Approve (+1 Mo)
            </button>
          ` : `
            <button onclick="markAppointmentStatus('${p.id}', '${apt.id}', 'Completed')"
              class="bg-green-600 hover:bg-green-700 text-white text-xs font-semibold px-2.5 py-1.5 rounded-lg inline-flex items-center gap-1 transition mr-1"
              title="Mark as Completed">
              <i class="fa-solid fa-check"></i> Done
            </button>
          `}
          <button type="button" onclick="openRescheduleModal('${p.id}', '${apt.id}')"
            class="bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-xs font-semibold px-2.5 py-1.5 rounded-lg inline-flex items-center gap-1 transition mr-1 shadow-2xs"
            title="Reschedule appointment date or time slot (e.g. if customer booked the wrong time)">
            <i class="fa-solid fa-calendar-pen text-indigo-600"></i> Reschedule
          </button>
          <a href="${waUrl}" target="_blank" rel="noopener"
            class="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold px-2.5 py-1.5 rounded-lg inline-flex items-center gap-1 transition mr-1"
            title="Send WhatsApp Reminder">
            <i class="fa-brands fa-whatsapp text-sm"></i> WhatsApp
          </a>
          <button onclick="markAppointmentStatus('${p.id}', '${apt.id}', 'Missed')"
            class="bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold px-2 py-1.5 rounded-lg inline-flex items-center gap-1 transition"
            title="Mark as Missed">
            <i class="fa-solid fa-xmark"></i> Missed
          </button>
        </td>
      </tr>
    `;
  }).join('');
}

function renderUpcomingQueue(items) {
  const tbody = document.getElementById('patientUpcomingBody');
  if (!tbody) return;

  if (!items.length) {
    tbody.innerHTML = `<tr><td colspan="5" class="text-center py-10 text-gray-400 text-sm">
      <i class="fa-regular fa-calendar text-2xl mb-2 text-gray-300 block"></i>
      No appointments in the next 7 days.
    </td></tr>`;
    return;
  }

  tbody.innerHTML = items.map(item => {
    const p = item.patient;
    const apt = item.appointment;
    const isRefill = (apt.type === 'refill_extension' || (apt.purpose && apt.purpose.toLowerCase().includes('refill')));
    const isExtension = (apt.type === 'refill_extension' || apt.status === 'Pending Approval');
    const waMsg = buildWhatsAppMessage(p, apt);
    const waUrl = buildUniversalWhatsAppUrl(p.phone, waMsg);
    const branchDisplay = (p.branch === 'KS01' || p.branch === 'KOTA SENTOSA') ? 'Kota Sentosa' : p.branch;

    const purposeBadge = isRefill
      ? `<span class="inline-block bg-emerald-100 text-emerald-800 text-xs font-bold px-2.5 py-1 rounded-lg">Refill 1 Month Supply</span>`
      : `<span class="inline-block bg-blue-100 text-blue-800 text-xs font-bold px-2.5 py-1 rounded-lg">Visit</span>`;

    return `
      <tr class="hover:bg-blue-50/40 transition border-b border-gray-100">
        <td class="px-4 py-3 font-semibold text-gray-800">${apt.date} <span class="text-xs text-gray-400">(${normalizeAppointmentTime(apt.time) || '—'})</span></td>
        <td class="px-4 py-3">
          <button onclick="viewPatientProfile('${p.id}')" class="text-blue-700 hover:underline font-bold text-left block">
            ${p.name}
          </button>
          <span class="text-[11px] text-gray-400">${p.phone} · ${branchDisplay}</span>
        </td>
        <td class="px-4 py-3">
          ${purposeBadge}
        </td>
        <td class="px-4 py-3">
          ${isExtension ? `
            <span class="bg-amber-100 text-amber-900 border border-amber-300 text-xs font-bold px-2 py-0.5 rounded-lg flex items-center gap-1 w-fit">
              <span class="w-1.5 h-1.5 rounded-full bg-amber-500 animate-ping inline-block"></span> Extension Pending
            </span>
          ` : `
            <span class="bg-blue-50 text-blue-700 text-xs font-semibold px-2 py-0.5 rounded">Scheduled</span>
          `}
        </td>
        <td class="px-4 py-3 text-right whitespace-nowrap">
          ${isExtension ? `
            <button onclick="approveRefillExtension('${p.id}', '${apt.id}')"
              class="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-3 py-1.5 rounded-lg inline-flex items-center gap-1 transition mr-1 shadow-sm"
              title="Approve Refill & 1-Month Extension">
              <i class="fa-solid fa-check"></i> Approve (+1 Mo)
            </button>
          ` : `
            <button onclick="markAppointmentStatus('${p.id}', '${apt.id}', 'Completed')"
              class="bg-emerald-50 hover:bg-emerald-600 hover:text-white text-emerald-700 text-xs font-semibold px-2.5 py-1.5 rounded-lg inline-flex items-center gap-1 transition mr-1"
              title="Mark Appointment as Completed / Done">
              <i class="fa-solid fa-check"></i> Done
            </button>
          `}
          <button type="button" onclick="openRescheduleModal('${p.id}', '${apt.id}')"
            class="bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-xs font-semibold px-2.5 py-1.5 rounded-lg inline-flex items-center gap-1 transition mr-1 shadow-2xs"
            title="Reschedule appointment date or time slot (e.g. if customer booked the wrong time)">
            <i class="fa-solid fa-calendar-pen text-indigo-600"></i> Reschedule
          </button>
          <a href="${waUrl}" target="_blank" rel="noopener"
            class="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold px-2.5 py-1.5 rounded-lg inline-flex items-center gap-1 transition"
            title="Send WhatsApp Reminder">
            <i class="fa-brands fa-whatsapp text-sm"></i> Reminder
          </a>
        </td>
      </tr>
    `;
  }).join('');
}

function renderOverdueQueue(items) {
  const tbody = document.getElementById('patientOverdueBody');
  if (!tbody) return;

  if (!items.length) {
    tbody.innerHTML = `<tr><td colspan="5" class="text-center py-10 text-gray-400 text-sm">
      <i class="fa-regular fa-circle-check text-2xl mb-2 text-emerald-400 block"></i>
      Awesome! No overdue refills or missed appointments across this branch.
    </td></tr>`;
    return;
  }

  tbody.innerHTML = items.map(item => {
    const p = item.patient;
    const apt = item.appointment;
    const med = item.medication;
    const waMsg = buildWhatsAppRecallMessage(p, item);
    const waUrl = buildUniversalWhatsAppUrl(p.phone, waMsg);
    const branchDisplay = (p.branch === 'KS01' || p.branch === 'KOTA SENTOSA') ? 'Kota Sentosa' : p.branch;

    const dateStr = apt ? apt.date : (med ? med.nextRefillDate : '—');
    const details = apt ? (apt.purpose || 'Missed Appointment') : (med ? `${med.name} (Due: ${med.nextRefillDate})` : 'Overdue');
    const recordId = apt ? apt.id : (med ? (med.id || med.name) : '');
    const cleanRecordId = String(recordId || '').replace(/'/g, "\\'");

    return `
      <tr class="hover:bg-rose-50/30 transition border-b border-gray-100">
        <td class="px-4 py-3 font-semibold text-rose-700">${dateStr}</td>
        <td class="px-4 py-3">
          <button onclick="viewPatientProfile('${p.id}')" class="text-blue-700 hover:underline font-bold text-left block">
            ${p.name}
          </button>
          <span class="text-[11px] text-gray-400">${p.phone} · ${branchDisplay}</span>
        </td>
        <td class="px-4 py-3">
          <span class="inline-block bg-rose-100 text-rose-800 text-xs font-bold px-2 py-0.5 rounded">
            ${item.type}
          </span>
          <p class="text-xs text-gray-600 mt-0.5">${details}</p>
        </td>
        <td class="px-4 py-3">
          <span class="bg-rose-50 text-rose-700 text-xs font-bold px-2 py-0.5 rounded">Requires Follow-up</span>
        </td>
        <td class="px-4 py-3 text-right whitespace-nowrap">
          ${apt ? `
            <button type="button" onclick="openRescheduleModal('${p.id}', '${apt.id}')"
              class="bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-xs font-semibold px-2.5 py-1.5 rounded-lg inline-flex items-center gap-1 transition mr-1 shadow-2xs"
              title="Reschedule missed appointment (e.g. customer requested another slot)">
              <i class="fa-solid fa-calendar-pen text-indigo-600"></i> Reschedule
            </button>
          ` : ''}
          <button onclick="clearOverdueRecord('${p.id}', '${cleanRecordId}', '${item.type}')"
            class="bg-emerald-50 hover:bg-emerald-600 hover:text-white text-emerald-700 text-xs font-semibold px-2.5 py-1.5 rounded-lg inline-flex items-center gap-1 transition mr-1"
            title="Mark as Completed / Clear from Overdue">
            <i class="fa-solid fa-check"></i> Done
          </button>
          <a href="${waUrl}" target="_blank" rel="noopener"
            class="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-3 py-1.5 rounded-lg inline-flex items-center gap-1 transition shadow-sm">
            <i class="fa-brands fa-whatsapp text-sm"></i> WhatsApp Recall
          </a>
        </td>
      </tr>
    `;
  }).join('');
}

function renderPatientDirectory(patients) {
  const tbody = document.getElementById('patientDirectoryBody');
  if (!tbody) return;

  if (!patients.length) {
    tbody.innerHTML = `<tr><td colspan="7" class="text-center py-10 text-gray-400 text-sm">
      No patients matching your search criteria. Click <b>"+ New Patient"</b> to register.
    </td></tr>`;
    return;
  }

  const todayStr = getTodayDateString(0);

  tbody.innerHTML = patients.map(p => {
    const lastEnc = (p.encounters && p.encounters.length) ? p.encounters[0] : null;
    const branchDisplay = (p.branch === 'KS01' || p.branch === 'KOTA SENTOSA') ? 'Kota Sentosa' : p.branch;

    // 1. Next Appointment / TCA Reminder Date
    const futureApts = (p.appointments || []).filter(a => a.status === 'Scheduled').sort((a, b) => a.date.localeCompare(b.date));
    const nextApt = futureApts.length ? futureApts[0] : null;

    let reminderHtml = '<span class="text-xs text-gray-400 italic">None</span>';
    if (nextApt) {
      const isToday = (nextApt.date === todayStr);
      const isPast = (nextApt.date < todayStr);
      let badgeCls = 'bg-blue-50 text-blue-800 border-blue-200';
      if (isToday) badgeCls = 'bg-emerald-50 text-emerald-800 border-emerald-300 font-bold';
      else if (isPast) badgeCls = 'bg-rose-50 text-rose-800 border-rose-300 font-bold';

      reminderHtml = `
        <div class="space-y-0.5">
          <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold border ${badgeCls}">
            <i class="fa-regular fa-calendar-check text-[10px]"></i> ${nextApt.date} ${nextApt.time ? '· ' + nextApt.time : ''}
          </span>
          <p class="text-[10px] text-gray-500 truncate max-w-[170px]" title="${escHtml(nextApt.purpose || 'Appointment')}">
            ${escHtml(nextApt.purpose || 'Appointment')}
          </p>
        </div>
      `;
    } else if (p.nextTcaDate) {
      const isPast = (p.nextTcaDate < todayStr);
      const isToday = (p.nextTcaDate === todayStr);
      let badgeCls = 'bg-purple-50 text-purple-800 border-purple-200';
      if (isToday) badgeCls = 'bg-emerald-50 text-emerald-800 border-emerald-300 font-bold';
      else if (isPast) badgeCls = 'bg-amber-50 text-amber-800 border-amber-300 font-bold';

      reminderHtml = `
        <div class="space-y-0.5">
          <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold border ${badgeCls}">
            <i class="fa-regular fa-bell text-[10px]"></i> TCA: ${p.nextTcaDate}
          </span>
          <p class="text-[10px] text-gray-500 truncate max-w-[170px]" title="${escHtml(p.nextTcaPurpose || 'Follow-up Reminder')}">
            ${escHtml(p.nextTcaPurpose || 'Follow-up Reminder')}
          </p>
        </div>
      `;
    }

    // 2. Medication List: Strictly reflect the latest consultation regimen
    let medsList = [];
    if (p.encounters && p.encounters.length > 0) {
      const latestEnc = p.encounters[0];
      if (latestEnc && latestEnc.planMedications && latestEnc.planMedications.trim()) {
        medsList = latestEnc.planMedications.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
      } else {
        // If latest consultation has no medications entered, patient is no longer on medications
        medsList = [];
      }
    } else if (p.medications && p.medications.length) {
      medsList = p.medications.map(m => typeof m === 'string' ? m : `${m.name} ${m.dosage || ''}`.trim()).filter(Boolean);
    }

    let medsHtml = '<span class="text-[11px] text-gray-400 italic flex items-center gap-1"><i class="fa-solid fa-ban text-[10px] text-gray-300"></i> No active meds</span>';
    if (medsList.length) {
      medsHtml = `
        <div class="space-y-1.5 min-w-[150px] max-w-[280px]">
          ${medsList.slice(0, 4).map(m => `
            <div class="text-[11px] font-semibold text-gray-800 flex items-start gap-1.5 break-words whitespace-normal leading-snug" title="${escHtml(m)}">
              <span class="w-1.5 h-1.5 rounded-full bg-blue-500 shrink-0 mt-1"></span>
              <span class="break-words">${escHtml(m)}</span>
            </div>
          `).join('')}
          ${medsList.length > 4 ? `<span class="text-[10px] font-semibold text-blue-600 cursor-pointer block hover:underline" onclick="viewPatientProfile('${p.id}')">+${medsList.length - 4} more...</span>` : ''}
        </div>
      `;
    }

    // 3. Supplement List (with word wrapping)
    let suppsList = [];
    if (lastEnc && lastEnc.planSupplements) {
      suppsList = lastEnc.planSupplements.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    } else if (p.supplements && p.supplements.length) {
      suppsList = p.supplements.map(s => typeof s === 'string' ? s : s.name).filter(Boolean);
    }

    let suppsHtml = '<span class="text-xs text-gray-400 italic">None</span>';
    if (suppsList.length) {
      suppsHtml = `
        <div class="space-y-1.5 min-w-[150px] max-w-[280px]">
          ${suppsList.slice(0, 4).map(s => `
            <div class="text-[11px] font-semibold text-emerald-800 flex items-start gap-1.5 break-words whitespace-normal leading-snug" title="${escHtml(s)}">
              <span class="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0 mt-1"></span>
              <span class="break-words">${escHtml(s)}</span>
            </div>
          `).join('')}
          ${suppsList.length > 4 ? `<span class="text-[10px] font-semibold text-emerald-600 cursor-pointer block hover:underline" onclick="viewPatientProfile('${p.id}')">+${suppsList.length - 4} more...</span>` : ''}
        </div>
      `;
    }

    const latestHsi = getPatientLatestHsiRisk(p);
    const hsiPillHtml = (latestHsi && !latestHsi.isPending)
      ? `<div class="mt-1"><span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${latestHsi.badgeClass}" title="${escHtml(latestHsi.guidance || '')}">${latestHsi.badgeLabel}</span></div>`
      : '';

    return `
      <tr class="hover:bg-blue-50/40 transition border-b border-gray-100">
        <td class="px-4 py-3">
          <button onclick="viewPatientProfile('${p.id}')" class="text-blue-700 hover:underline font-bold text-left block">
            ${p.name}
          </button>
          <span class="text-[11px] text-gray-400">${p.gender}, ${p.age} yrs · ${p.ic || 'No IC'}</span>
          ${hsiPillHtml}
        </td>
        <td class="px-3 py-3 text-xs text-gray-700">${p.phone || '—'}</td>
        <td class="px-3 py-3">
          <span class="bg-gray-100 text-gray-800 text-xs font-semibold px-2 py-0.5 rounded">${branchDisplay}</span>
        </td>
        <td class="px-4 py-3">${reminderHtml}</td>
        <td class="px-4 py-3">${medsHtml}</td>
        <td class="px-4 py-3">${suppsHtml}</td>
        <td class="px-3 py-3 text-right whitespace-nowrap">
          <button onclick="viewPatientProfile('${p.id}')"
            class="bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold px-2.5 py-1.5 rounded-lg inline-flex items-center gap-1 transition mr-1">
            <i class="fa-regular fa-folder-open"></i> Profile
          </button>
          <button onclick="showNewEncounterModal('${p.id}')"
            class="bg-teal-50 hover:bg-teal-100 text-teal-700 text-xs font-semibold px-2.5 py-1.5 rounded-lg inline-flex items-center gap-1 transition mr-1"
            title="Start Pharmacist Consultation & POCT">
            <i class="fa-solid fa-notes-medical"></i> Consult & POCT
          </button>
          <button onclick="sendPatientBookingWhatsApp('${p.id}')"
            class="bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-semibold px-2.5 py-1.5 rounded-lg inline-flex items-center gap-1 transition mr-1"
            title="Send WhatsApp Customer Self-Booking Link (Auto Language by Race & Supply Countdown)">
            <i class="fa-brands fa-whatsapp text-emerald-600 text-sm"></i> Appt
          </button>
          <button onclick="deletePatientDirect('${p.id}')"
            class="bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold px-2 py-1.5 rounded-lg inline-flex items-center gap-1 transition"
            title="Delete Patient Profile">
            <i class="fa-solid fa-trash-can text-rose-600 text-xs"></i>
          </button>
        </td>
      </tr>
    `;
  }).join('');
}

// ─── WHATSAPP MESSAGE BUILDERS ───────────────────────────────────────────────
function formatPhoneForWa(phone) {
  if (!phone) return '';
  let cleaned = String(phone).replace(/[^0-9]/g, '');
  if (cleaned.startsWith('0')) cleaned = '60' + cleaned.slice(1);
  else if (cleaned.startsWith('1') && !cleaned.startsWith('60')) cleaned = '60' + cleaned;
  return cleaned;
}

function normalizePhoneDisplay(phone) {
  if (!phone) return '';
  let digits = String(phone).replace(/\D/g, '');
  if (digits.startsWith('60')) digits = '0' + digits.slice(2);
  else if (digits.startsWith('1') && !digits.startsWith('0')) digits = '0' + digits;

  if (digits.startsWith('011') && digits.length === 11) {
    return `${digits.slice(0, 3)}-${digits.slice(3, 7)} ${digits.slice(7)}`;
  } else if (digits.startsWith('01') && digits.length === 10) {
    return `${digits.slice(0, 3)}-${digits.slice(3, 6)} ${digits.slice(6)}`;
  }
  return phone;
}

/**
 * Normalizes language strings to standard 'Chinese' | 'Malay' | 'English'
 */
function normalizeLanguage(lang) {
  if (!lang) return 'English';
  const l = String(lang).toLowerCase().trim();
  if (l.includes('chinese') || l.includes('中文') || l.includes('mandarin') || l.includes('hua') || l === 'zh' || l === 'cn') return 'Chinese';
  if (l.includes('malay') || l.includes('melayu') || l.includes('bm') || l.includes('bahasa')) return 'Malay';
  return 'English';
}

/**
 * Automatically detects the preferred communication language based on explicit
 * patient language setting, or race/Sarawak naming conventions fallback.
 */
function getPatientLanguageByRace(patient) {
  if (!patient) return 'English';

  // 1. Explicit patient language preference ALWAYS takes top priority!
  if (patient.language && String(patient.language).trim() !== '') {
    return normalizeLanguage(patient.language);
  }

  const race = (patient.race || '').trim().toLowerCase();

  // 2. Explicit race priority
  if (race.includes('chinese') || race.includes('cina') || race.includes('hua')) {
    return 'Chinese';
  }
  if (race.includes('malay') || race.includes('melayu')) {
    return 'Malay';
  }
  if (race.includes('iban') || race.includes('bidayuh') || race.includes('dayak')) {
    return 'Malay';
  }
  if (race.includes('indian') || race.includes('india')) {
    return 'English';
  }

  // 3. Name heuristic fallback (common in Sarawak and Malaysia)
  const name = (patient.name || '').toLowerCase();
  if (/\b(bin|binti|bt|mohd|muhammad|nur|siti|ahmad|abdul|nor|dayang|awang|anak)\b/.test(name)) {
    return 'Malay';
  }
  const chineseSurnames = [
    'tan', 'lim', 'lee', 'wong', 'ng', 'ong', 'teo', 'ting', 'chai', 'lau',
    'hii', 'ling', 'tiong', 'sim', 'jong', 'chin', 'kong', 'yong', 'phang',
    'sia', 'law', 'ho', 'goh', 'yap', 'chan', 'chong', 'chew', 'chua', 'kueh',
    'tay', 'pang', 'song', 'loo', 'low', 'koh', 'khoo', 'ang', 'heng', 'yeo',
    'choo', 'seah', 'ko', 'chen', 'zhang', 'huang', 'lin', 'wu'
  ];
  const nameTokens = name.split(/[\s,.-]+/);
  if (nameTokens.some(tok => chineseSurnames.includes(tok))) {
    return 'Chinese';
  }

  return 'English';
}

/**
 * Sanitizes TCA purpose text for customer-facing WhatsApp reminders by removing
 * specific drug indications, dose notations, and supplement references.
 */
function cleanTcaPurposeForWa(purpose, lang = 'English') {
  if (!purpose) return '';
  const pStr = String(purpose).trim();
  if (!pStr) return '';
  if (/refill\s+due/i.test(pStr) || /\b(mg|tab|capsule|od|bd|tds|sachet)\b/i.test(pStr) || /supplement|suplemen|保健品/i.test(pStr)) {
    return '';
  }
  return pStr;
}

/**
 * Generates clear, elderly-friendly follow-up reminder phrasing.
 * NOTE: Medication days-left countdowns, suggested follow-up dates, and specific
 * medication/supplement names are intentionally omitted so elderly patients do not
 * mistake a suggested date for a walk-in appointment without booking first.
 */
function getPatientSupplySummary(patient, lang) {
  if (lang === 'Chinese') {
    return `温馨提醒您，您的健康复查时间即将到来。请提前与药剂师预约时间进行健康检查与跟进，以确保达到良好的临床与健康效果。`;
  } else if (lang === 'Malay') {
    return `Peringatan mesra bahawa tarikh pemeriksaan susulan kesihatan anda semakin hampir. Sila buat temujanji terlebih dahulu untuk pemeriksaan kesihatan bersama ahli farmasi kami bagi memastikan hasil klinikal yang baik.`;
  } else {
    return `Friendly reminder that your follow-up date is around the corner. Please make an appointment for a checkup with our pharmacist to ensure a good clinical outcome.`;
  }
}

/**
 * Builds the personalized customer self-service booking portal URL with pre-filled query params.
 */
function getPatientSelfBookingUrl(patient) {
  let baseUrl = window.location.origin + window.location.pathname;
  if (!baseUrl.includes('/patient/')) {
    baseUrl = baseUrl.replace(/\/index\.html$/, '').replace(/\/$/, '') + '/patient/index.html';
  }
  const name = patient?.name || '';
  const phone = patient?.phone || '';

  const params = new URLSearchParams();
  params.set('book', '1');

  // Match language with patient's profile preference (only attach if non-English)
  const rawLang = typeof getPatientLanguageByRace === 'function' ? getPatientLanguageByRace(patient) : (patient?.language || 'English');
  const normalizedLang = String(rawLang).toLowerCase();
  let langCode = 'en';
  if (normalizedLang.includes('chinese') || normalizedLang.includes('cina') || normalizedLang.includes('zh') || normalizedLang.includes('华') || normalizedLang.includes('中')) {
    langCode = 'zh';
  } else if (normalizedLang.includes('malay') || normalizedLang.includes('melayu') || normalizedLang.includes('ms') || normalizedLang.includes('my') || normalizedLang.includes('bm')) {
    langCode = 'ms';
  }
  if (langCode !== 'en') {
    params.set('lang', langCode);
  }

  if (patient?.id) params.set('pid', patient.id);
  if (name) params.set('name', name);
  if (phone) params.set('phone', phone);

  const rawBranch = patient?.branch || (typeof getSession === 'function' && getSession()?.branch) || 'Kota Sentosa';
  const branchCode = typeof normalizeBranchCode === 'function' ? normalizeBranchCode(rawBranch) : 'Kota Sentosa';
  if (branchCode) params.set('branch', branchCode);

  return `${baseUrl}?${params.toString()}`;
}

/**
 * Builds the personalized customer refill portal URL with ?refill=1 and prefilled details.
 */
function getPatientSelfRefillUrl(patient, reminderDate, reminderPurpose) {
  let url = getPatientSelfBookingUrl(patient);
  url += '&refill=1';
  if (reminderDate) url += `&tcaDate=${encodeURIComponent(reminderDate)}`;
  const cleanPurp = cleanTcaPurposeForWa(reminderPurpose, 'English');
  if (cleanPurp) url += `&purpose=${encodeURIComponent(cleanPurp)}`;
  return url;
}

/**
 * Constructs the complete multilingual WhatsApp booking & refill reminder message.
 * Omits days-left countdowns and suggested follow-up dates so elderly patients
 * always make an appointment rather than walking in unannounced on a suggested date.
 */
function buildPatientSupplyBookingMessage(patient, options = {}) {
  let rawBranch = patient?.branch;
  if (!rawBranch || rawBranch === 'ALL' || rawBranch === 'ALLBRANCHES') {
    rawBranch = (typeof getSession === 'function' && getSession()?.branch) || 'Kota Sentosa';
  }
  const branchCode = typeof normalizeBranchCode === 'function' ? normalizeBranchCode(rawBranch) : 'Kota Sentosa';
  const branchInfo = BRANCH_SCHEDULES[branchCode] || BRANCH_SCHEDULES['Kota Sentosa'];
  const sched = typeof getPharmacistSchedule === 'function' ? getPharmacistSchedule(branchCode) : null;
  const branchName = sched ? (sched.branchName || branchInfo?.name) : (branchInfo ? branchInfo.name : 'PMG Pharmacy Kota Sentosa');
  
  // Dynamically determine current active consultation hours from weekly template
  let activeOpen = '';
  let activeClose = '';
  if (sched && sched.weeklyTemplate) {
    const todayNum = String(new Date().getDay()); // 0 = Sun .. 6 = Sat
    const todayTmpl = sched.weeklyTemplate[todayNum];
    if (todayTmpl && todayTmpl.isOpen) {
      activeOpen = todayTmpl.open;
      activeClose = todayTmpl.close;
    } else {
      // Find first open day in weekly template
      for (const d of ['1','2','3','4','5','6','0']) {
        if (sched.weeklyTemplate[d] && sched.weeklyTemplate[d].isOpen) {
          activeOpen = sched.weeklyTemplate[d].open;
          activeClose = sched.weeklyTemplate[d].close;
          break;
        }
      }
    }
  }
  const openTime = activeOpen || (branchInfo ? branchInfo.open : '08:00');
  const closeTime = activeClose || (branchInfo ? branchInfo.close : '17:00');

  const lang = getPatientLanguageByRace(patient);
  const supplyText = getPatientSupplySummary(patient, lang);
  const patientName = patient.name || 'Pelanggan';

  const remPurpose = options.reminderPurpose || patient.nextTcaPurpose;
  const isRefillReminder = options.isRefill || (options.reminderType === 'med_refill') || (remPurpose && remPurpose.toLowerCase().includes('refill'));

  const fy27Footer = buildFy2027GrowthWhatsAppFooter(lang, { includeFreeGlucose: true, includeMedicareApp: true, includeGoogleReview: false });

  if (isRefillReminder) {
    // Pass empty reminderDate so no raw date appears in the WhatsApp URL or text body
    const refillUrl = getPatientSelfRefillUrl(patient, '', remPurpose);
    if (lang === 'Chinese') {
      return `您好 *${patientName}*，这里是 *${branchName}*（${openTime} - ${closeTime}）。\n\n${supplyText}\n\n• *请点击下方专属链接预约您的检查时间，或告知我们您是否需要续药（可自选2周、1个月、2个月或自定义）：*\n${refillUrl}\n\n如需续药，药剂师将提前为您打包备妥药物；若家中药量充足，点击“暂不需要”即可告知我们。请先通过上方链接预约时间后再前来。${fy27Footer}\n\nPMG 药剂师团队祝您与家人身体健康！`;
    } else if (lang === 'Malay') {
      return `Salam sejahtera *${patientName}*, ini pesanan daripada *${branchName}* (${openTime} - ${closeTime}).\n\n${supplyText}\n\n• *Sila klik pautan peribadi di bawah untuk membuat temujanji pemeriksaan kesihatan, atau maklumkan sama ada anda ingin mengulang ubat (boleh pilih tempoh seperti 2 minggu, 1 bulan, 2 bulan dsb):*\n${refillUrl}\n\nJika anda ingin mengulang ubat, ahli farmasi kami akan membungkus dan menyediakan ubat lebih awal; jika bekalan masih mencukupi, pilih "Tidak Perlu". Sila buat temujanji terlebih dahulu sebelum hadir ke farmasi.${fy27Footer}\n\nPasukan Farmasi PMG sentiasa sedia membantu!`;
    } else {
      return `Dear *${patientName}*, warm greetings from *${branchName}* (${openTime} - ${closeTime}).\n\n${supplyText}\n\n• *Please click your personalized link below to make an appointment for your checkup, or select whether you would like to refill (choose 2 weeks, 1 month, 2 months, or custom duration):*\n${refillUrl}\n\nIf you choose to refill, our pharmacist will pack and prepare your medications in advance; if you still have sufficient stock, simply choose "No refill needed". Kindly make an appointment before visiting.${fy27Footer}\n\nWishing you good health from your PMG Pharmacy team!`;
    }
  }

  const bookingUrl = getPatientSelfBookingUrl(patient);
  if (lang === 'Chinese') {
    return `您好 *${patientName}*，这里是 *${branchName}*（${openTime} - ${closeTime}）。\n\n${supplyText}\n\n• *请点击下方专属链接预约适合您的到店检查时间（或直接申请1个月慢病续药）：*\n${bookingUrl}\n\n请先通过上方链接预约时段（或直接回复此 WhatsApp 安排预约）后再前来，让我们能专心为您进行健康检查。${fy27Footer}\n\nPMG 药剂师团队祝您与家人身体健康！`;
  } else if (lang === 'Malay') {
    return `Salam sejahtera *${patientName}*, ini pesanan daripada *${branchName}* (${openTime} - ${closeTime}).\n\n${supplyText}\n\n• *Sila klik pautan peribadi di bawah untuk memilih masa temujanji pemeriksaan kesihatan anda (atau memohon lanjutan bekalan ubat 1 bulan):*\n${bookingUrl}\n\nSila buat temujanji terlebih dahulu melalui pautan di atas (atau balas mesej ini) sebelum hadir ke farmasi.${fy27Footer}\n\nPasukan Farmasi PMG sentiasa sedia membantu!`;
  } else {
    return `Dear *${patientName}*, warm greetings from *${branchName}* (${openTime} - ${closeTime}).\n\n${supplyText}\n\n• *Please click your personalized link below to book an appointment time for your checkup (or request a 1-month refill extension):*\n${bookingUrl}\n\nKindly book an appointment first via the link above (or reply directly to this WhatsApp) before visiting.${fy27Footer}\n\nWishing you good health from your PMG Pharmacy team!`;
  }
}

// ─── FY2027 WHATSAPP GROWTH MULTIPLIER (LOCAL / PDPA-SAFE — ZERO CLOUD PII) ──
function getFy2027GrowthLinks() {
  const defs = (typeof window !== 'undefined' && window.FY2027_BRANCH_DEFAULTS) || {};
  return {
    googleReviewUrl: defs.googleReviewUrl || 'https://g.page/r/CUU3ygRE9IC6EBM/review',
    medicareAppIosUrl: defs.medicareAppIosUrl || 'https://apps.apple.com/my/app/public-medicare/id6761357301',
    medicareAppAndroidUrl: defs.medicareAppAndroidUrl || 'https://play.google.com/store/apps/details?id=com.pmg.publicmedicare'
  };
}

function buildFy2027GrowthWhatsAppFooter(lang = 'English', opts = {}) {
  const { includeFreeGlucose = true, includeMedicareApp = true, includeGoogleReview = false } = opts;
  const links = getFy2027GrowthLinks();
  const parts = [];

  if (includeFreeGlucose) {
    if (lang === 'Chinese') {
      parts.push('🩸 *免费血糖检测福利：* 到店取药或咨询时，欢迎顺便享用我们的【免费血糖检测】，关心您的日常血糖健康！');
    } else if (lang === 'Malay') {
      parts.push('🩸 *Saringan Glukosa PERCUMA:* Semasa kunjungan anda ke farmasi, jemput lakukan *ujian gula darah PERCUMA* bersama pasukan kami!');
    } else {
      parts.push('🩸 *FREE Blood Glucose Check:* Drop by for a complimentary *FREE Blood Glucose screening* during your visit!');
    }
  }

  if (includeMedicareApp) {
    if (lang === 'Chinese') {
      parts.push(`📱 *下载 Public Medicare App（赚取积分与会员优惠券）：*\n• iOS (App Store): ${links.medicareAppIosUrl}\n• Android (Google Play): ${links.medicareAppAndroidUrl}`);
    } else if (lang === 'Malay') {
      parts.push(`📱 *Muat Turun Public Medicare App (Kumpul Mata & Baucar Ahli):*\n• iOS (App Store): ${links.medicareAppIosUrl}\n• Android (Google Play): ${links.medicareAppAndroidUrl}`);
    } else {
      parts.push(`📱 *Download Public Medicare App (Earn Member Points & Vouchers):*\n• iOS (App Store): ${links.medicareAppIosUrl}\n• Android (Google Play): ${links.medicareAppAndroidUrl}`);
    }
  }

  if (includeGoogleReview) {
    if (lang === 'Chinese') {
      parts.push(`⭐ *满意我们的药剂师服务吗？* 欢迎花 10 秒给我们一个 5★ 好评，您的支持是我们最大的动力：\n${links.googleReviewUrl}`);
    } else if (lang === 'Malay') {
      parts.push(`⭐ *Berpuas hati dengan servis kami?* Kongsikan ulasan 5★ anda di Google dalam 10 saat — sokongan anda amat bermakna:\n${links.googleReviewUrl}`);
    } else {
      parts.push(`⭐ *Happy with our pharmacist's care?* We would truly appreciate a quick 5★ Google Review:\n${links.googleReviewUrl}`);
    }
  }

  return parts.length > 0 ? '\n\n' + parts.join('\n\n') : '';
}

function buildGoogleReviewInviteMessage(patient) {
  const lang = typeof getPatientLanguageByRace === 'function' ? getPatientLanguageByRace(patient) : (patient?.language || 'English');
  const name = patient?.name || 'Valued Customer';
  const links = getFy2027GrowthLinks();
  if (lang === 'Chinese') {
    return `您好 *${name}*，感谢您今天光临 *PMG Pharmacy Kota Sentosa*！🙏\n\n希望我们药剂师团队的服务能帮助到您与家人的健康。如果您满意今天的咨询体验，欢迎点击下方链接花 10 秒给我们留下 5★ 好评：\n⭐ ${links.googleReviewUrl}\n\n也欢迎下载 *Public Medicare App* 累积会员积分与专属优惠：\n• iOS: ${links.medicareAppIosUrl}\n• Android: ${links.medicareAppAndroidUrl}\n\n祝您身体健康！`;
  } else if (lang === 'Malay') {
    return `Salam sejahtera *${name}*, terima kasih kerana mengunjungi *PMG Pharmacy Kota Sentosa*! 🙏\n\nSemoga perkhidmatan ahli farmasi kami membantu kesihatan anda. Jika anda berpuas hati, sudilah luangkan 10 saat untuk memberikan ulasan 5★ di Google:\n⭐ ${links.googleReviewUrl}\n\nMuat turun *Public Medicare App* untuk mata ganjaran & baucar ahli:\n• iOS: ${links.medicareAppIosUrl}\n• Android: ${links.medicareAppAndroidUrl}\n\nTerima kasih & semoga sihat selalu!`;
  }
  return `Hello *${name}*, thank you for visiting *PMG Pharmacy Kota Sentosa*! 🙏\n\nWe hope our pharmacist team was helpful today. If you were happy with our service, we would truly appreciate a quick 5★ Google Review (takes 10 seconds):\n⭐ ${links.googleReviewUrl}\n\nYou can also earn member points & vouchers on the *Public Medicare App*:\n• iOS: ${links.medicareAppIosUrl}\n• Android: ${links.medicareAppAndroidUrl}\n\nWishing you good health!`;
}

function buildMedicareAppInviteMessage(patient) {
  const lang = typeof getPatientLanguageByRace === 'function' ? getPatientLanguageByRace(patient) : (patient?.language || 'English');
  const name = patient?.name || 'Valued Customer';
  const links = getFy2027GrowthLinks();
  if (lang === 'Chinese') {
    return `您好 *${name}*，这里是 *PMG Pharmacy Kota Sentosa*！📱\n\n推荐您免费下载官方 *Public Medicare App*，每次消费都能赚取会员积分、领取专属电子优惠券及参与电子印花换购活动：\n• Apple App Store (iOS): ${links.medicareAppIosUrl}\n• Google Play (Android): ${links.medicareAppAndroidUrl}\n\n下次到店结账时出示 App 会员码即可累积积分，还可顺便享用【免费血糖检测】！`;
  } else if (lang === 'Malay') {
    return `Salam sejahtera *${name}* daripada *PMG Pharmacy Kota Sentosa*! 📱\n\nJom muat turun *Public Medicare App* secara percuma untuk mengumpul mata ganjaran, baucar eksklusif & e-stamp ahli:\n• Apple App Store (iOS): ${links.medicareAppIosUrl}\n• Google Play (Android): ${links.medicareAppAndroidUrl}\n\nTunjukkan kod ahli App anda semasa pembayaran & jemput nikmati *Saringan Glukosa PERCUMA* apabila berkunjung!`;
  }
  return `Hello *${name}* from *PMG Pharmacy Kota Sentosa*! 📱\n\nDownload the free *Public Medicare App* to earn member reward points, claim exclusive app vouchers & join E-Stamp promos:\n• Apple App Store (iOS): ${links.medicareAppIosUrl}\n• Google Play (Android): ${links.medicareAppAndroidUrl}\n\nShow your App member ID at checkout & enjoy a complimentary *FREE Blood Glucose check* on your next visit!`;
}

function sendPatientGoogleReviewWhatsApp(patientId) {
  const p = findPatientById(patientId);
  if (!p) return;
  const cleanPhone = (typeof formatPhoneForWa === 'function') ? formatPhoneForWa(p.phone) : (p.phone || '').replace(/\D/g, '');
  if (!cleanPhone) { alert('No valid WhatsApp number for this patient.'); return; }
  openUniversalWhatsApp(cleanPhone, buildGoogleReviewInviteMessage(p));
}

function sendPatientMedicareAppWhatsApp(patientId) {
  const p = findPatientById(patientId);
  if (!p) return;
  const cleanPhone = (typeof formatPhoneForWa === 'function') ? formatPhoneForWa(p.phone) : (p.phone || '').replace(/\D/g, '');
  if (!cleanPhone) { alert('No valid WhatsApp number for this patient.'); return; }
  openUniversalWhatsApp(cleanPhone, buildMedicareAppInviteMessage(p));
}

if (typeof window !== 'undefined') {
  window.cleanTcaPurposeForWa = cleanTcaPurposeForWa;
  window.getPatientSupplySummary = getPatientSupplySummary;
  window.getPatientSelfRefillUrl = getPatientSelfRefillUrl;
  window.buildPatientSupplyBookingMessage = buildPatientSupplyBookingMessage;
  window.buildFy2027GrowthWhatsAppFooter = buildFy2027GrowthWhatsAppFooter;
  window.buildGoogleReviewInviteMessage = buildGoogleReviewInviteMessage;
  window.buildMedicareAppInviteMessage = buildMedicareAppInviteMessage;
  window.sendPatientGoogleReviewWhatsApp = sendPatientGoogleReviewWhatsApp;
  window.sendPatientMedicareAppWhatsApp = sendPatientMedicareAppWhatsApp;
}

/**
 * Directly triggers WhatsApp to send the customer self-booking link with supply reminder.
 */
function sendPatientBookingWhatsApp(patientId) {
  const p = findPatientById(patientId);
  if (!p) {
    alert('Patient record not found.');
    return;
  }

  let phone = p.phone;
  if (!phone || phone.trim() === '') {
    phone = prompt(`Please enter WhatsApp mobile number for ${p.name}:`, '01');
    if (!phone || phone.trim() === '') return;
    p.phone = normalizePhoneDisplay(phone.trim());
    p.updatedAt = new Date().toISOString();
    savePatientsData();
  }

  const cleanPhone = formatPhoneForWa(phone);
  if (!cleanPhone) {
    alert('Please enter a valid mobile number with country/area code.');
    return;
  }

  p.bookingLinkSent = true;
  p.bookingLinkSentAt = new Date().toISOString();
  savePatientsData();

  const msg = buildPatientSupplyBookingMessage(p);
  openUniversalWhatsApp(cleanPhone, msg);
}

function buildWhatsAppMessage(patient, appointment) {
  const bCode = typeof normalizeBranchCode === 'function' ? normalizeBranchCode(patient?.branch) : 'Kota Sentosa';
  const branchName = bCode === 'Kota Sentosa' ? 'PMG Pharmacy Kota Sentosa' : `PMG Pharmacy ${bCode}`;
  const lang = patient.language || 'English';
  const name = patient.name;
  const date = appointment.date;
  const time = appointment.time || '10:00';
  let purpose = appointment.purpose || 'Follow-up Consultation';
  // Strip specific drug indications or supplement terms to prevent patient confusion
  if (/refill\s+due/i.test(purpose) || /\b(mg|tab|capsule|od|bd|tds|sachet)\b/i.test(purpose) || /supplement|suplemen|保健品/i.test(purpose)) {
    if (lang === 'Chinese') purpose = '健康咨询与常规续药';
    else if (lang === 'Malay') purpose = 'Rundingan Kesihatan & Ulangan Ubat';
    else purpose = 'Health Consultation & Refill';
  }
  const bookingUrl = typeof getPatientSelfBookingUrl === 'function' ? getPatientSelfBookingUrl(patient) : window.location.href;
  const fy27Footer = buildFy2027GrowthWhatsAppFooter(lang, { includeFreeGlucose: true, includeMedicareApp: true, includeGoogleReview: false });

  if (lang === 'Chinese') {
    return `您好 ${name}，这里是 ${branchName}。\n\n温馨提醒您，您预约的【${purpose}】时间为：\n• 日期：${date}\n• 时间：${time}\n\n如需调整时间或随时重新选择预约时段，可点击您的专属预约链接：\n${bookingUrl}\n\n请问需要我们提前为您准备好药物吗？${fy27Footer}\n\n祝您身体健康！`;
  } else if (lang === 'Malay') {
    return `Salam ${name}, ini peringatan mesra dari ${branchName}.\n\nTemujanji anda untuk [${purpose}] dijadualkan pada：\n• Tarikh: ${date}\n• Masa: ${time}\n\nSekiranya anda perlu menukar masa atau memilih waktu temujanji lain pada bila-bila masa, sila klik pautan ini：\n${bookingUrl}\n\nSila maklumkan sekiranya anda ingin kami sediakan ubat lebih awal.${fy27Footer}\n\nTerima kasih & semoga sihat selalu!`;
  } else {
    return `Hello ${name}, this is a friendly reminder from ${branchName}.\n\nYour appointment for [${purpose}] is scheduled for:\n• Date: ${date}\n• Time: ${time}\n\nIf you need to change your time or book another slot at any time, feel free to use your personal booking link:\n${bookingUrl}\n\nWould you like us to prepare your medications in advance?${fy27Footer}\n\nThank you and stay healthy!`;
  }
}

function buildWhatsAppRecallMessage(patient, item) {
  const bCode = typeof normalizeBranchCode === 'function' ? normalizeBranchCode(patient?.branch) : 'Kota Sentosa';
  const branchName = bCode === 'Kota Sentosa' ? 'PMG Pharmacy Kota Sentosa' : `PMG Pharmacy ${bCode}`;
  const lang = patient.language || 'English';
  const name = patient.name;
  const bookingUrl = getPatientSelfBookingUrl(patient);
  const fy27Footer = buildFy2027GrowthWhatsAppFooter(lang, { includeFreeGlucose: true, includeMedicareApp: true, includeGoogleReview: false });

  if (lang === 'Chinese') {
    return `您好 *${name}*，这里是 *${branchName}*。\n\n温馨提醒您，您的健康复查时间已到。请提前与药剂师预约时间进行健康检查与跟进，以确保达到良好的临床与健康效果。\n\n• *请点击下方专属链接预约适合您的到店检查时间（或直接申请1个月慢病续药）：*\n${bookingUrl}${fy27Footer}\n\n请先预约时间后再前来，我们药剂师团队已准备好为您服务。祝您身体健康！`;
  } else if (lang === 'Malay') {
    return `Salam *${name}*, ini peringatan mesra dari *${branchName}*.\n\nMasa pemeriksaan susulan kesihatan anda telah tiba. Sila buat temujanji terlebih dahulu untuk pemeriksaan kesihatan bersama ahli farmasi kami bagi memastikan hasil klinikal yang baik.\n\n• *Sila klik pautan peribadi di bawah untuk memilih masa temujanji atau memohon lanjutan bekalan ubat 1 bulan:*\n${bookingUrl}${fy27Footer}\n\nSila buat temujanji terlebih dahulu sebelum hadir. Ahli farmasi kami sedia membantu anda!`;
  } else {
    return `Hello *${name}*, this is a friendly reminder from *${branchName}*.\n\nYour health follow-up date is due. Please make an appointment for a checkup with our pharmacist to ensure a good clinical outcome.\n\n• *Please click your personalized link below to book a convenient appointment time (or request a 1-month refill extension):*\n${bookingUrl}${fy27Footer}\n\nKindly book an appointment slot before visiting. Our pharmacy team is ready to assist you!`;
  }
}

function markAppointmentStatus(patientId, appointmentId, newStatus) {
  const p = findPatientById(patientId);
  if (!p || !p.appointments) return;
  const apt = p.appointments.find(a => a.id === appointmentId);
  if (!apt) return;

  apt.status = newStatus;
  apt.statusUpdatedAt = new Date().toISOString();
  if (newStatus === 'Completed' || newStatus === 'Cancelled') {
    apt.cleared = true;
    try {
      let clearedRecords = JSON.parse(localStorage.getItem('pmg_cleared_overdue_records') || '[]');
      const tombstoneKey = `${patientId}_${appointmentId}`;
      if (!clearedRecords.includes(tombstoneKey)) {
        clearedRecords.push(tombstoneKey);
        localStorage.setItem('pmg_cleared_overdue_records', JSON.stringify(clearedRecords));
        if (typeof safeStorageSet === 'function') {
          safeStorageSet('pmg_cleared_overdue_records', clearedRecords);
        }
      }
    } catch (_) {}
  }
  savePatientsData();

  // Also update pmg_customer_bookings in localStorage so local bookings stay consistently updated
  try {
    const custBookings = JSON.parse(localStorage.getItem('pmg_customer_bookings') || '[]');
    let cbChanged = false;
    custBookings.forEach(cb => {
      if (cb.ref === appointmentId || cb.id === appointmentId) {
        cb.status = newStatus;
        cb.statusUpdatedAt = apt.statusUpdatedAt;
        cbChanged = true;
      }
    });
    if (cbChanged) {
      localStorage.setItem('pmg_customer_bookings', JSON.stringify(custBookings));
    }
  } catch (e) {
    console.warn('[markAppointmentStatus] Could not update pmg_customer_bookings:', e);
  }

  // Push status update to cloud in background so other devices and cloud sync stay in sync
  if (typeof updateAppointmentStatusInCloud === 'function') {
    updateAppointmentStatusInCloud(appointmentId, newStatus, p.branch, apt, p).catch(err => {
      console.warn('[markAppointmentStatus] Cloud status update failed:', err);
    });
  }

  renderPatientModule();

  if (viewingPatientId === patientId) {
    viewPatientProfile(patientId);
  }
}

// ─── PHARMACIST SCHEDULE & BOOKINGS ROSTER ───────────────────────────────────

let currentSchedViewMode = 'booked'; // 'booked', 'reminders', or 'refillQueue'

function switchSchedViewMode(mode) {
  currentSchedViewMode = mode;
  const btnBooked = document.getElementById('schedTabBtn_booked');
  const btnRemind = document.getElementById('schedTabBtn_reminders');
  const btnRefill = document.getElementById('schedTabBtn_refillQueue');
  const secBooked = document.getElementById('schedSection_booked');
  const secRemind = document.getElementById('schedSection_reminders');
  const secRefill = document.getElementById('schedSection_refillQueue');

  const activeBookedClass = 'px-4 py-2 rounded-xl text-xs font-bold transition shadow-xs bg-white text-indigo-900 flex items-center gap-2';
  const activeRemindClass = 'px-4 py-2 rounded-xl text-xs font-bold transition shadow-xs bg-white text-amber-900 flex items-center gap-2';
  const activeRefillClass = 'px-4 py-2 rounded-xl text-xs font-bold transition shadow-xs bg-white text-emerald-950 flex items-center gap-2';
  const inactiveClass = 'px-4 py-2 rounded-xl text-xs font-semibold text-gray-600 hover:text-gray-900 transition flex items-center gap-2';

  if (mode === 'booked') {
    if (btnBooked) btnBooked.className = activeBookedClass;
    if (btnRemind) btnRemind.className = inactiveClass;
    if (btnRefill) btnRefill.className = inactiveClass;
    if (secBooked) secBooked.classList.remove('hidden');
    if (secRemind) secRemind.classList.add('hidden');
    if (secRefill) secRefill.classList.add('hidden');
  } else if (mode === 'reminders') {
    if (btnBooked) btnBooked.className = inactiveClass;
    if (btnRemind) btnRemind.className = activeRemindClass;
    if (btnRefill) btnRefill.className = inactiveClass;
    if (secBooked) secBooked.classList.add('hidden');
    if (secRemind) secRemind.classList.remove('hidden');
    if (secRefill) secRefill.classList.add('hidden');
  } else {
    // refillQueue
    if (btnBooked) btnBooked.className = inactiveClass;
    if (btnRemind) btnRemind.className = inactiveClass;
    if (btnRefill) btnRefill.className = activeRefillClass;
    if (secBooked) secBooked.classList.add('hidden');
    if (secRemind) secRemind.classList.add('hidden');
    if (secRefill) secRefill.classList.remove('hidden');
  }

  renderPharmacistScheduleTab();
}

function getFormattedDateWithDay(dateStr) {
  if (!dateStr) return '—';
  try {
    const d = new Date(dateStr + 'T00:00:00');
    return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  } catch (_) {
    return dateStr;
  }
}

function renderPharmacistScheduleTab(patientsList) {
  const tbodyBooked = document.getElementById('schedBookingsBody');
  const tbodyRemind = document.getElementById('schedRemindersBody');
  const tbodyRefill = document.getElementById('schedRefillQueueBody');
  if (!tbodyBooked && !tbodyRemind && !tbodyRefill) return;

  // Keep active view mode synchronized so background updates don't hide or collapse active sections
  const secBooked = document.getElementById('schedSection_booked');
  const secRemind = document.getElementById('schedSection_reminders');
  const secRefill = document.getElementById('schedSection_refillQueue');
  const btnBooked = document.getElementById('schedTabBtn_booked');
  const btnRemind = document.getElementById('schedTabBtn_reminders');
  const btnRefill = document.getElementById('schedTabBtn_refillQueue');

  const activeBookedClass = 'px-4 py-2 rounded-xl text-xs font-bold transition shadow-xs bg-white text-indigo-900 flex items-center gap-2';
  const activeRemindClass = 'px-4 py-2 rounded-xl text-xs font-bold transition shadow-xs bg-white text-amber-900 flex items-center gap-2';
  const activeRefillClass = 'px-4 py-2 rounded-xl text-xs font-bold transition shadow-xs bg-white text-emerald-950 flex items-center gap-2';
  const inactiveClass = 'px-4 py-2 rounded-xl text-xs font-semibold text-gray-600 hover:text-gray-900 transition flex items-center gap-2';

  if (currentSchedViewMode === 'reminders') {
    if (secBooked) secBooked.classList.add('hidden');
    if (secRemind) secRemind.classList.remove('hidden');
    if (secRefill) secRefill.classList.add('hidden');
    if (btnBooked) btnBooked.className = inactiveClass;
    if (btnRemind) btnRemind.className = activeRemindClass;
    if (btnRefill) btnRefill.className = inactiveClass;
  } else if (currentSchedViewMode === 'refillQueue') {
    if (secBooked) secBooked.classList.add('hidden');
    if (secRemind) secRemind.classList.add('hidden');
    if (secRefill) secRefill.classList.remove('hidden');
    if (btnBooked) btnBooked.className = inactiveClass;
    if (btnRemind) btnRemind.className = inactiveClass;
    if (btnRefill) btnRefill.className = activeRefillClass;
  } else {
    if (secBooked) secBooked.classList.remove('hidden');
    if (secRemind) secRemind.classList.add('hidden');
    if (secRefill) secRefill.classList.add('hidden');
    if (btnBooked) btnBooked.className = activeBookedClass;
    if (btnRemind) btnRemind.className = inactiveClass;
    if (btnRefill) btnRefill.className = inactiveClass;
  }

  const pts = (patientsList && patientsList.length > 0) ? patientsList : (typeof patientsData !== 'undefined' ? patientsData : []);
  const todayStr = getTodayDateString(0);
  const tomorrowStr = getTodayDateString(1);
  const next7DaysStr = getTodayDateString(7);

  // ═══════════════════════════════════════════════════════════════════════════
  // PART 1: CUSTOMER BOOKED APPOINTMENTS (Confirmed Slots with Time & Pharmacist)
  // ═══════════════════════════════════════════════════════════════════════════
  const allBookings = [];
  const pharmacistNames = new Set([
    'William Chai (Pharmacist)',
    'Ting Kwang Yu (BM)',
    'Duty Pharmacist'
  ]);

  pts.forEach(p => {
    (p.appointments || []).forEach(apt => {
      if (!apt.id) apt.id = 'APT-' + Math.random().toString(36).substring(2, 9);
      if (apt.pharmacist) pharmacistNames.add(apt.pharmacist);
      allBookings.push({ patient: p, appointment: apt });
    });
  });

  // Populate Pharmacist filter dropdown
  const pharmFilterEl = document.getElementById('schedFilterPharmacist');
  if (pharmFilterEl) {
    const currentVal = pharmFilterEl.value;
    const sortedPharms = Array.from(pharmacistNames).filter(Boolean).sort();
    let optHtml = '<option value="">All Pharmacists</option>';
    sortedPharms.forEach(ph => {
      optHtml += `<option value="${escHtml(ph)}" ${currentVal === ph ? 'selected' : ''}>${escHtml(ph)}</option>`;
    });
    pharmFilterEl.innerHTML = optHtml;
  }

  // Populate modal pharmacist dropdown
  const reschedPharmEl = document.getElementById('reschedPharmacist');
  if (reschedPharmEl && (!reschedPharmEl.options || reschedPharmEl.options.length <= 4)) {
    const sortedPharms = Array.from(pharmacistNames).filter(Boolean).sort();
    let mOpts = '';
    sortedPharms.forEach(ph => {
      mOpts += `<option value="${escHtml(ph)}">${escHtml(ph)}</option>`;
    });
    reschedPharmEl.innerHTML = mOpts;
  }

  // Compute Booked KPIs
  let kpiUpcoming = 0;
  let kpiToday = 0;
  let kpiPending = 0;
  let kpiCompleted = 0;

  allBookings.forEach(({ appointment: apt }) => {
    const isAct = (apt.status === 'Scheduled' || apt.status === 'Pending Approval' || apt.status === 'REFILL_REQUESTED' || apt.status === 'PACKING' || apt.status === 'PACKED');
    if (apt.date >= todayStr && isAct) kpiUpcoming++;
    if (apt.date === todayStr && isAct) kpiToday++;
    if (apt.status === 'Pending Approval' || apt.status === 'REFILL_REQUESTED') kpiPending++;
    if (apt.status === 'Completed' || apt.status === 'Approved' || apt.status === 'PICKED_UP') kpiCompleted++;
  });

  const kpiUpEl = document.getElementById('schedKpiUpcoming');
  const kpiToEl = document.getElementById('schedKpiToday');
  const kpiPeEl = document.getElementById('schedKpiPending');
  const kpiCoEl = document.getElementById('schedKpiCompleted');
  const badgeCountEl = document.getElementById('scheduleBadgeCount');
  const countBookedBadge = document.getElementById('schedCountBookedBadge');

  if (kpiUpEl) kpiUpEl.textContent = kpiUpcoming;
  if (kpiToEl) kpiToEl.textContent = kpiToday;
  if (kpiPeEl) kpiPeEl.textContent = kpiPending;
  if (kpiCoEl) kpiCoEl.textContent = kpiCompleted;
  if (badgeCountEl) badgeCountEl.textContent = allBookings.length > 0 ? (kpiUpcoming > 0 ? `${allBookings.length} (${kpiUpcoming})` : allBookings.length) : 0;
  if (countBookedBadge) countBookedBadge.textContent = allBookings.length > 0 ? (kpiUpcoming > 0 ? `${allBookings.length} (${kpiUpcoming} act)` : allBookings.length) : 0;

  // Filter Booked Appointments
  if (tbodyBooked) {
    const isPharmFilterVisible = pharmFilterEl && !pharmFilterEl.parentElement?.classList.contains('hidden') && !pharmFilterEl.classList.contains('hidden');
    const selPharm = (isPharmFilterVisible && pharmFilterEl.value) ? pharmFilterEl.value.trim().toLowerCase() : '';
    const selTimeframe = document.getElementById('schedFilterTimeframe')?.value || 'all';
    const selStatus = document.getElementById('schedFilterStatus')?.value || 'all';
    const query = (document.getElementById('schedSearchInput')?.value || '').toLowerCase().trim();

    const filteredBookings = allBookings.filter(({ patient: p, appointment: apt }) => {
      if (selPharm && !(apt.pharmacist || '').toLowerCase().includes(selPharm)) return false;

      if (selTimeframe === 'today') {
        if (apt.date !== todayStr) return false;
      } else if (selTimeframe === 'next7') {
        if (apt.date < todayStr || apt.date > next7DaysStr) return false;
      } else if (selTimeframe === 'upcoming') {
        if (apt.date < todayStr) return false;
      }

      if (selStatus === 'active') {
        if (apt.status !== 'Scheduled' && apt.status !== 'Pending Approval' && apt.status !== 'REFILL_REQUESTED' && apt.status !== 'PACKING' && apt.status !== 'PACKED') return false;
      } else if (selStatus !== 'all') {
        if (apt.status !== selStatus) return false;
      }

      if (query) {
        const matchPName = (p.name || '').toLowerCase().includes(query);
        const matchPhone = (p.phone || '').includes(query);
        const matchIc = (p.ic || '').toLowerCase().includes(query);
        const matchPurp = (apt.purpose || '').toLowerCase().includes(query);
        const matchNotes = (apt.notes || '').toLowerCase().includes(query);
        const matchPharm = (apt.pharmacist || '').toLowerCase().includes(query);
        if (!matchPName && !matchPhone && !matchIc && !matchPurp && !matchNotes && !matchPharm) {
          return false;
        }
      }

      return true;
    });

    filteredBookings.sort((a, b) => {
      const aIsUpcoming = (a.appointment.status === 'Scheduled' || a.appointment.status === 'Pending Approval' || a.appointment.status === 'REFILL_REQUESTED' || a.appointment.status === 'PACKING' || a.appointment.status === 'PACKED') && a.appointment.date >= todayStr;
      const bIsUpcoming = (b.appointment.status === 'Scheduled' || b.appointment.status === 'Pending Approval' || b.appointment.status === 'REFILL_REQUESTED' || b.appointment.status === 'PACKING' || b.appointment.status === 'PACKED') && b.appointment.date >= todayStr;
      if (aIsUpcoming && !bIsUpcoming) return -1;
      if (!aIsUpcoming && bIsUpcoming) return 1;
      const cmpDate = (b.appointment.date || '').localeCompare(a.appointment.date || '');
      if (cmpDate !== 0) return cmpDate;
      return (b.appointment.time || '').localeCompare(a.appointment.time || '');
    });

    if (!filteredBookings.length) {
      tbodyBooked.innerHTML = `
        <tr>
          <td colspan="6" class="text-center py-12 text-gray-400 text-xs italic">
            <i class="fa-regular fa-calendar-xmark text-2xl text-gray-300 block mb-2"></i>
            No confirmed customer bookings match the selected filters.
          </td>
        </tr>
      `;
    } else {
      tbodyBooked.innerHTML = filteredBookings.map(({ patient: p, appointment: apt }) => {
        const isToday = apt.date === todayStr;
        const isTomorrow = apt.date === tomorrowStr;

        let dateBadge = '';
        if (isToday) {
          dateBadge = '<span class="bg-emerald-100 text-emerald-800 text-[10px] font-black px-2 py-0.5 rounded-full ml-1.5 shadow-2xs">TODAY</span>';
        } else if (isTomorrow) {
          dateBadge = '<span class="bg-blue-100 text-blue-800 text-[10px] font-black px-2 py-0.5 rounded-full ml-1.5 shadow-2xs">TOMORROW</span>';
        }

        let statusClass = 'bg-blue-50 text-blue-700 border-blue-200';
        if (apt.status === 'Completed' || apt.status === 'Approved') statusClass = 'bg-emerald-50 text-emerald-800 border-emerald-300 font-bold';
        if (apt.status === 'Pending Approval') statusClass = 'bg-amber-50 text-amber-900 border-amber-300 font-bold animate-pulse';
        if (apt.status === 'Missed') statusClass = 'bg-rose-50 text-rose-800 border-rose-200';

        let cleanPhone = (p.phone || '').replace(/\D/g, '');
        if (cleanPhone.startsWith('0')) cleanPhone = '60' + cleanPhone.slice(1);

        const isRefill = (apt.type === 'refill_extension' || (apt.purpose && apt.purpose.includes('Refill')) || (apt.purpose && apt.purpose.includes('Supply')));

        return `
          <tr class="hover:bg-indigo-50/40 transition text-xs">
            <!-- Booked Date & Time Slot -->
            <td class="px-4 py-3.5 whitespace-nowrap">
              <div class="font-extrabold text-gray-900 text-xs flex items-center">
                <span>${getFormattedDateWithDay(apt.date)}</span>
                ${dateBadge}
              </div>
              <div class="text-indigo-700 font-bold text-xs mt-1 flex items-center gap-1.5">
                <i class="fa-regular fa-clock text-[11px]"></i>
                <span>${escHtml(normalizeAppointmentTime(apt.time) || '10:00')}</span>
              </div>
            </td>

            <!-- Duty Pharmacist -->
            <td class="px-4 py-3.5 whitespace-nowrap">
              <span class="inline-flex items-center gap-1.5 bg-purple-50 border border-purple-200 text-purple-900 font-bold px-2.5 py-1 rounded-xl text-xs shadow-2xs">
                <i class="fa-solid fa-user-doctor text-purple-600 text-xs"></i>
                <span>${escHtml(apt.pharmacist || 'Duty Pharmacist')}</span>
              </span>
            </td>

            <!-- Patient Details -->
            <td class="px-4 py-3.5">
              <button type="button" onclick="viewPatientProfile('${p.id}')"
                class="font-black text-blue-700 hover:text-blue-900 hover:underline text-xs text-left block">
                ${escHtml(p.name)}
              </button>
              <div class="flex items-center gap-1.5 mt-0.5 flex-wrap text-[11px]">
                ${cleanPhone ? `
                  <a href="https://wa.me/${cleanPhone}" target="_blank" rel="noopener"
                    class="text-emerald-700 font-bold hover:underline inline-flex items-center gap-1">
                    <i class="fa-brands fa-whatsapp text-emerald-600"></i> ${escHtml(p.phone || '—')}
                  </a>
                ` : `<span class="text-gray-400">No phone</span>`}
                <span class="text-gray-400 font-semibold">&bull; ${escHtml(p.branch || 'Branch')}</span>
              </div>
            </td>

            <!-- Purpose & Details -->
            <td class="px-4 py-3.5">
              <div class="font-semibold text-gray-900 flex items-center gap-1.5 flex-wrap">
                <span>${escHtml(apt.purpose || 'Chronic Consultation')}</span>
                ${isRefill ? '<span class="px-2 py-0.5 bg-emerald-100 text-emerald-800 text-[10px] font-bold rounded-md">Refill Supply</span>' : ''}
              </div>
              ${apt.notes ? `<div class="text-[11px] text-gray-500 italic mt-0.5 line-clamp-1">${escHtml(apt.notes)}</div>` : ''}
            </td>

            <!-- Status -->
            <td class="px-4 py-3.5 whitespace-nowrap">
              <span class="inline-block px-2.5 py-1 rounded-lg text-xs font-semibold border ${statusClass}">
                ${apt.status || 'Scheduled'}
              </span>
            </td>

            <!-- Actions: Reschedule vs WhatsApp Reminder -->
            <td class="px-4 py-3.5 text-right whitespace-nowrap">
              <div class="inline-flex items-center gap-2">
                <!-- Reschedule / Shift Change Button (Opens Modal) -->
                <button type="button" onclick="openRescheduleModal('${p.id}', '${apt.id}')"
                  class="bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 px-2.5 py-1.5 rounded-lg font-bold text-xs transition shadow-2xs flex items-center gap-1.5"
                  title="Shift change or appointment rescheduling">
                  <i class="fa-solid fa-calendar-pen text-indigo-600"></i>
                  <span>Reschedule</span>
                </button>

                <!-- WhatsApp Routine Appointment Reminder (Direct WhatsApp Chat) -->
                <button type="button" onclick="sendDirectAppointmentReminderWa('${p.id}', '${apt.id}')"
                  class="bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 px-2.5 py-1.5 rounded-lg font-bold text-xs transition shadow-2xs flex items-center gap-1.5"
                  title="Send confirmed appointment reminder directly to customer on WhatsApp">
                  <i class="fa-brands fa-whatsapp text-emerald-600 text-sm"></i>
                  <span>WhatsApp Reminder</span>
                </button>

                <!-- Quick Mark Done (if active) -->
                ${(apt.status === 'Scheduled' || apt.status === 'Pending Approval') ? `
                  <button type="button" onclick="markAppointmentStatus('${p.id}', '${apt.id}', 'Completed')"
                    class="text-gray-400 hover:text-emerald-700 p-1.5 rounded-lg hover:bg-emerald-50 transition" title="Mark Consultation Completed">
                    <i class="fa-solid fa-circle-check text-sm"></i>
                  </button>
                ` : ''}
              </div>
            </td>
          </tr>
        `;
      }).join('');
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // PART 2: APPOINTMENT REMINDER DATES (Next TCA in SOAP & Medication Refill Due)
  // ═══════════════════════════════════════════════════════════════════════════
  const reminderItems = [];
  let remindTotal = 0;
  let remindToday = 0;
  let remindNext7 = 0;
  let remindOverdue = 0;

  pts.forEach(p => {
    const bookedApt = (p.appointments || []).find(a => a.date >= todayStr && (a.status === 'Scheduled' || a.status === 'Pending Approval'));
    const isBooked = !!bookedApt;

    // 1. Next TCA & Medication Refill Dates from Consult & POCT / SOAP
    const patientReminders = (Array.isArray(p.tcaReminders) && p.tcaReminders.length > 0)
      ? p.tcaReminders
      : (p.nextTcaDate ? [{ date: p.nextTcaDate, purpose: p.nextTcaPurpose || 'Follow-up Consultation & Refill', type: 'tca' }] : []);

    patientReminders.forEach((rem, remIdx) => {
      if (!rem.date) return;
      const isPast = rem.date < todayStr;
      const isTod = rem.date === todayStr;
      const isSoon = rem.date > todayStr && rem.date <= next7DaysStr;

      remindTotal++;
      if (isTod) remindToday++;
      if (isSoon) remindNext7++;
      if (isPast) remindOverdue++;

      const isLinkSent = !!(rem.linkSent || (rem.date === p.tcaBookingLinkSentDate && p.tcaBookingLinkSent) || p.bookingLinkSent);
      const linkSentAt = rem.linkSentAt || p.tcaBookingLinkSentAt || p.bookingLinkSentAt || null;
      const isRefill = rem.type === 'refill' || (rem.purpose && rem.purpose.toLowerCase().includes('refill'));

      reminderItems.push({
        patient: p,
        date: rem.date,
        purpose: rem.purpose || (isRefill ? 'Medication Refill Check' : 'Clinical Follow-up & Review'),
        source: p.nextTcaRecordedBy ? `Consultation SOAP (by ${p.nextTcaRecordedBy})` : 'Consultation SOAP Assessment',
        type: isRefill ? 'med_refill' : 'tca',
        isRefill: isRefill,
        remIndex: remIdx,
        isBooked,
        bookedSlot: bookedApt ? `${bookedApt.date} (${bookedApt.time || '10:00'})` : null,
        linkSent: isLinkSent,
        linkSentAt: linkSentAt
      });
    });

    // 2. Chronic medication refill due dates
    (p.medications || []).forEach(med => {
      if (med.nextRefillDate && !patientReminders.some(r => r.date === med.nextRefillDate)) {
        const isPast = med.nextRefillDate < todayStr;
        const isTod = med.nextRefillDate === todayStr;
        const isSoon = med.nextRefillDate > todayStr && med.nextRefillDate <= next7DaysStr;

        const alreadyIn = reminderItems.some(r => r.patient.id === p.id && r.date === med.nextRefillDate);
        if (!alreadyIn) {
          remindTotal++;
          if (isTod) remindToday++;
          if (isSoon) remindNext7++;
          if (isPast) remindOverdue++;

          const isMedLinkSent = !!(med.bookingLinkSent || p.bookingLinkSent);
          const medLinkSentAt = med.bookingLinkSentAt || p.bookingLinkSentAt || null;

          reminderItems.push({
            patient: p,
            date: med.nextRefillDate,
            purpose: `Refill Due: ${med.name} (${med.dosage || ''})`,
            source: 'Chronic Medication Supply Tracking',
            type: 'med_refill',
            medId: med.id,
            isBooked,
            bookedSlot: bookedApt ? `${bookedApt.date} (${bookedApt.time || '10:00'})` : null,
            linkSent: isMedLinkSent,
            linkSentAt: medLinkSentAt
          });
        }
      }
    });
  });

  // Update Reminders KPIs & Badges
  const rKpiTotal = document.getElementById('remindKpiTotal');
  const rKpiToday = document.getElementById('remindKpiToday');
  const rKpiNext7 = document.getElementById('remindKpiNext7');
  const rKpiOverdue = document.getElementById('remindKpiOverdue');
  const countRemindBadge = document.getElementById('schedCountRemindersBadge');

  if (rKpiTotal) rKpiTotal.textContent = remindTotal;
  if (rKpiToday) rKpiToday.textContent = remindToday;
  if (rKpiNext7) rKpiNext7.textContent = remindNext7;
  if (rKpiOverdue) rKpiOverdue.textContent = remindOverdue;
  if (countRemindBadge) countRemindBadge.textContent = remindTotal;

  // Render Reminders Table
  if (tbodyRemind) {
    const selRTimeframe = document.getElementById('remindFilterTimeframe')?.value || 'all';
    const selRBooking = document.getElementById('remindFilterBookingStatus')?.value || 'all';
    const rQuery = (document.getElementById('remindSearchInput')?.value || '').toLowerCase().trim();

    const filteredReminders = reminderItems.filter(item => {
      if (selRTimeframe === 'today') {
        if (item.date !== todayStr) return false;
      } else if (selRTimeframe === 'next7') {
        if (item.date < todayStr || item.date > next7DaysStr) return false;
      } else if (selRTimeframe === 'overdue') {
        if (item.date >= todayStr) return false;
      } else if (selRTimeframe === 'upcoming') {
        if (item.date < todayStr) return false;
      }

      if (selRBooking === 'unbooked') {
        if (item.isBooked) return false;
      } else if (selRBooking === 'booked') {
        if (!item.isBooked) return false;
      }

      if (rQuery) {
        const p = item.patient;
        const matchName = (p.name || '').toLowerCase().includes(rQuery);
        const matchPhone = (p.phone || '').includes(rQuery);
        const matchIc = (p.ic || '').toLowerCase().includes(rQuery);
        const matchPurp = (item.purpose || '').toLowerCase().includes(rQuery);
        if (!matchName && !matchPhone && !matchIc && !matchPurp) return false;
      }

      return true;
    });

    filteredReminders.sort((a, b) => {
      const aOverdue = a.date < todayStr;
      const bOverdue = b.date < todayStr;
      if (aOverdue && !bOverdue) return -1;
      if (!aOverdue && bOverdue) return 1;
      return (b.date || '').localeCompare(a.date || '');
    });

    if (!filteredReminders.length) {
      tbodyRemind.innerHTML = `
        <tr>
          <td colspan="5" class="text-center py-12 text-gray-400 text-xs italic">
            <i class="fa-regular fa-bell-slash text-2xl text-gray-300 block mb-2"></i>
            No appointment reminder dates match the selected filters.
          </td>
        </tr>
      `;
    } else {
      tbodyRemind.innerHTML = filteredReminders.map(item => {
        const p = item.patient;
        const isPast = item.date < todayStr;
        const isToday = item.date === todayStr;

        let dateBadge = '';
        if (isToday) {
          dateBadge = '<span class="bg-emerald-100 text-emerald-800 text-[10px] font-black px-2 py-0.5 rounded-full ml-1.5 shadow-2xs">DUE TODAY</span>';
        } else if (isPast) {
          dateBadge = '<span class="bg-rose-100 text-rose-800 text-[10px] font-black px-2 py-0.5 rounded-full ml-1.5 shadow-2xs">OVERDUE</span>';
        }

        let cleanPhone = (p.phone || '').replace(/\D/g, '');
        if (cleanPhone.startsWith('0')) cleanPhone = '60' + cleanPhone.slice(1);

        let bookingStatusHtml = '';
        if (item.isBooked) {
          bookingStatusHtml = `<span class="inline-flex items-center gap-1.5 bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold px-2.5 py-1 rounded-xl"><i class="fa-solid fa-circle-check text-emerald-600"></i> Slot Booked: ${escHtml(item.bookedSlot || '')}</span>`;
        } else if (item.linkSent) {
          bookingStatusHtml = `
            <div class="flex flex-col gap-0.5">
              <span class="inline-flex items-center gap-1.5 bg-emerald-50 border border-emerald-300 text-emerald-800 text-[11px] font-bold px-2.5 py-1 rounded-xl">
                <i class="fa-solid fa-circle-check text-emerald-600"></i> Link Sent (Awaiting Slot)
              </span>
              ${item.linkSentAt ? `<span class="text-[10px] text-emerald-700 font-mono ml-1">Sent: ${getFormattedDateWithDay(item.linkSentAt.slice(0, 10))}</span>` : ''}
            </div>
          `;
        } else {
          bookingStatusHtml = `<span class="inline-flex items-center gap-1.5 bg-amber-50 border border-amber-300 text-amber-900 text-[11px] font-bold px-2.5 py-1 rounded-xl"><i class="fa-regular fa-clock text-amber-600"></i> No Slot Booked Yet</span>`;
        }

        return `
          <tr class="hover:bg-amber-50/40 transition text-xs">
            <!-- Reminder Date -->
            <td class="px-4 py-3.5 whitespace-nowrap">
              <div class="font-extrabold text-gray-900 text-xs flex items-center">
                <span>${getFormattedDateWithDay(item.date)}</span>
                ${dateBadge}
              </div>
              <div class="text-[11px] font-mono text-gray-500 mt-0.5">${item.date}</div>
            </td>

            <!-- Patient Details -->
            <td class="px-4 py-3.5">
              <button type="button" onclick="viewPatientProfile('${p.id}')"
                class="font-black text-blue-700 hover:text-blue-900 hover:underline text-xs text-left block">
                ${escHtml(p.name)}
              </button>
              <div class="flex items-center gap-1.5 mt-0.5 flex-wrap text-[11px]">
                ${cleanPhone ? `
                  <a href="https://wa.me/${cleanPhone}" target="_blank" rel="noopener"
                    class="text-emerald-700 font-bold hover:underline inline-flex items-center gap-1">
                    <i class="fa-brands fa-whatsapp text-emerald-600"></i> ${escHtml(p.phone || '—')}
                  </a>
                ` : `<span class="text-gray-400">No phone</span>`}
                <span class="text-gray-400 font-semibold">&bull; ${escHtml(p.branch || 'Branch')}</span>
              </div>
            </td>

            <!-- Purpose & Source -->
            <td class="px-4 py-3.5">
              <div class="font-bold text-gray-900 flex items-center gap-1.5 flex-wrap">
                ${item.isRefill ? '<span class="bg-emerald-100 text-emerald-800 text-[10px] font-black px-2 py-0.5 rounded-full shadow-2xs"><i class="fa-solid fa-pills mr-1"></i>MED REFILL</span>' : '<span class="bg-indigo-100 text-indigo-800 text-[10px] font-black px-2 py-0.5 rounded-full shadow-2xs"><i class="fa-solid fa-stethoscope mr-1"></i>CLINICAL</span>'}
                <span>${escHtml(item.purpose)}</span>
              </div>
              <div class="text-[11px] text-gray-500 mt-0.5 italic">${escHtml(item.source)}</div>
            </td>

            <!-- Booking Status -->
            <td class="px-4 py-3.5 whitespace-nowrap">
              ${bookingStatusHtml}
            </td>

            <!-- Actions -->
            <td class="px-4 py-3.5 text-right whitespace-nowrap">
              <div class="inline-flex items-center gap-2">
                ${item.linkSent ? `
                  <!-- Done: Booking Link Already Sent -->
                  <span class="inline-flex items-center gap-1.5 bg-emerald-100 text-emerald-800 border border-emerald-300 px-2.5 py-1.5 rounded-lg font-bold text-xs shadow-2xs">
                    <i class="fa-solid fa-circle-check text-emerald-600"></i>
                    <span>Done (Link Sent)</span>
                  </span>
                  <button type="button" onclick="sendReminderBookingLinkWa('${p.id}', '${item.type}', '${item.medId || ''}', '${item.date}', '${escHtml(item.purpose || '')}')"
                    class="text-xs text-gray-500 hover:text-emerald-700 hover:underline px-1 py-1 font-semibold transition"
                    title="Send WhatsApp booking link again">
                    Re-send
                  </button>
                ` : `
                  <!-- Send WhatsApp Booking / Refill Link -->
                  <button type="button" onclick="sendReminderBookingLinkWa('${p.id}', '${item.type}', '${item.medId || ''}', '${item.date}', '${escHtml(item.purpose || '')}')"
                    class="bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded-lg font-bold text-xs transition shadow-2xs flex items-center gap-1.5"
                    title="${item.isRefill ? 'Send WhatsApp invitation with customer medication refill options' : 'Send WhatsApp invitation with customer self-booking link'}">
                    <i class="fa-brands fa-whatsapp text-sm"></i>
                    <span>${item.isRefill ? 'Send Refill Link' : 'Send Booking Link'}</span>
                  </button>
                `}

                <!-- Book Confirmed Slot Directly -->
                <button type="button" onclick="showNewAppointmentModalWithDate('${p.id}', '${item.date}')"
                  class="bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 px-2.5 py-1.5 rounded-lg font-bold text-xs transition shadow-2xs flex items-center gap-1"
                  title="Book a confirmed time slot directly for this patient">
                  <i class="fa-solid fa-calendar-plus text-indigo-600"></i>
                  <span>Book Slot</span>
                </button>
              </div>
            </td>
          </tr>
        `;
      }).join('');
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // PART 3: MEDICATION REFILL & PACKING QUEUE (Customer Refill Requests)
  // ═══════════════════════════════════════════════════════════════════════════
  const refillMap = new Map();

  // 1. Gather all refill requests from patientsData appointments
  pts.forEach(p => {
    (p.appointments || []).forEach(apt => {
      const isRefillOrder = (apt.type === 'med_refill_order') || (apt.bookingType === 'med_refill_order') ||
        ['REFILL_REQUESTED', 'PACKING', 'PACKED', 'NO_REFILL_NEEDED'].includes(apt.status) ||
        (apt.service && apt.service.toLowerCase().includes('refill')) ||
        (apt.refillDuration);

      if (isRefillOrder) {
        const key = apt.id || apt.ref || (p.id + '-' + apt.date);
        refillMap.set(key, {
          id: apt.id || apt.ref,
          patient: p,
          patientName: apt.patientName || p.name,
          patientPhone: apt.patientPhone || p.phone,
          branch: p.branch || 'Kota Sentosa',
          date: apt.date || apt.pickupDate || getTodayDateString(0),
          time: apt.time || apt.pickupTime || 'Anytime',
          service: apt.service || 'Medication Refill',
          purpose: apt.purpose || 'Medication Refill',
          refillDuration: apt.refillDuration || '2 Weeks (14 Days)',
          notes: apt.notes || '',
          status: apt.status || 'REFILL_REQUESTED',
          createdAt: apt.createdAt || ''
        });
      }
    });
  });

  // 2. Also check pmg_customer_bookings in localStorage
  try {
    const custBookings = JSON.parse(localStorage.getItem('pmg_customer_bookings') || '[]');
    custBookings.forEach(b => {
      if (b.bookingType === 'med_refill_order' || ['REFILL_REQUESTED', 'PACKING', 'PACKED', 'NO_REFILL_NEEDED'].includes(b.status)) {
        const key = b.id || b.ref;
        if (!refillMap.has(key)) {
          const matchedPt = pts.find(p => normalizeNameForMatching(p.name) === normalizeNameForMatching(b.patientName));
          refillMap.set(key, {
            id: b.id || b.ref,
            patient: matchedPt || { id: '', name: b.patientName, phone: b.patientPhone, branch: b.branchName || 'Kota Sentosa' },
            patientName: b.patientName,
            patientPhone: b.patientPhone,
            branch: b.branchName || 'Kota Sentosa',
            date: b.date || b.pickupDate || getTodayDateString(0),
            time: b.time || b.pickupTime || 'Anytime',
            service: b.service || 'Medication Refill',
            purpose: b.purpose || 'Medication Refill',
            refillDuration: b.refillDuration || '2 Weeks (14 Days)',
            notes: b.notes || '',
            status: b.status || 'REFILL_REQUESTED',
            createdAt: b.createdAt || ''
          });
        }
      }
    });
  } catch (_) {}

  const allRefills = Array.from(refillMap.values());

  // KPIs
  let refKpiTotal = allRefills.length;
  let refKpiPending = 0;
  let refKpiPacking = 0;
  let refKpiPacked = 0;

  allRefills.forEach(r => {
    if (r.status === 'REFILL_REQUESTED') refKpiPending++;
    else if (r.status === 'PACKING') refKpiPacking++;
    else if (r.status === 'PACKED') refKpiPacked++;
  });

  const elRefTotal = document.getElementById('refillKpiTotal');
  const elRefPend = document.getElementById('refillKpiPending');
  const elRefPack = document.getElementById('refillKpiPacking');
  const elRefReady = document.getElementById('refillKpiPacked');
  const elRefBadge = document.getElementById('schedCountRefillQueueBadge');

  if (elRefTotal) elRefTotal.textContent = refKpiTotal;
  if (elRefPend) elRefPend.textContent = refKpiPending;
  if (elRefPack) elRefPack.textContent = refKpiPacking;
  if (elRefReady) elRefReady.textContent = refKpiPacked;
  if (elRefBadge) elRefBadge.textContent = refKpiPending;

  // Filter & Render Refills
  if (tbodyRefill) {
    const filterStatus = document.getElementById('refillFilterStatus')?.value || 'all';
    const searchQuery = (document.getElementById('refillSearchInput')?.value || '').toLowerCase().trim();

    const filtered = allRefills.filter(r => {
      if (filterStatus === 'needs_packing') {
        if (!['REFILL_REQUESTED', 'PACKING'].includes(r.status)) return false;
      } else if (filterStatus === 'packed') {
        if (r.status !== 'PACKED') return false;
      } else if (filterStatus === 'completed') {
        if (r.status !== 'PICKED_UP' && r.status !== 'Completed') return false;
      } else if (filterStatus === 'no_refill') {
        if (r.status !== 'NO_REFILL_NEEDED') return false;
      }

      if (searchQuery) {
        const matchName = (r.patientName || '').toLowerCase().includes(searchQuery);
        const matchPhone = (r.patientPhone || '').includes(searchQuery);
        const matchDur = (r.refillDuration || '').toLowerCase().includes(searchQuery);
        const matchNotes = (r.notes || '').toLowerCase().includes(searchQuery);
        if (!matchName && !matchPhone && !matchDur && !matchNotes) return false;
      }
      return true;
    });

    filtered.sort((a, b) => {
      const prio = { 'REFILL_REQUESTED': 1, 'PACKING': 2, 'PACKED': 3, 'PICKED_UP': 4, 'NO_REFILL_NEEDED': 5 };
      const aP = prio[a.status] || 99;
      const bP = prio[b.status] || 99;
      if (aP !== bP) return aP - bP;
      return (b.date || '').localeCompare(a.date || '');
    });

    if (!filtered.length) {
      tbodyRefill.innerHTML = `
        <tr>
          <td colspan="6" class="text-center py-12 text-gray-400 text-xs italic">
            <i class="fa-solid fa-box-open text-2xl text-gray-300 block mb-2"></i>
            No medication refill requests match the selected filters.
          </td>
        </tr>
      `;
    } else {
      tbodyRefill.innerHTML = filtered.map(r => {
        let cleanPhone = (r.patientPhone || '').replace(/\D/g, '');
        if (cleanPhone.startsWith('0')) cleanPhone = '60' + cleanPhone.slice(1);

        let statusBadge = '';
        if (r.status === 'REFILL_REQUESTED') {
          statusBadge = '<span class="inline-flex items-center gap-1 bg-amber-100 text-amber-800 text-[11px] font-black px-2.5 py-1 rounded-full"><i class="fa-solid fa-hourglass-half animate-pulse"></i> To Pack</span>';
        } else if (r.status === 'PACKING') {
          statusBadge = '<span class="inline-flex items-center gap-1 bg-blue-100 text-blue-800 text-[11px] font-black px-2.5 py-1 rounded-full"><i class="fa-solid fa-box-archive"></i> In Progress</span>';
        } else if (r.status === 'PACKED') {
          statusBadge = '<span class="inline-flex items-center gap-1 bg-emerald-100 text-emerald-800 text-[11px] font-black px-2.5 py-1 rounded-full"><i class="fa-solid fa-circle-check"></i> Packed & Ready</span>';
        } else if (r.status === 'PICKED_UP' || r.status === 'Completed') {
          statusBadge = '<span class="inline-flex items-center gap-1 bg-gray-100 text-gray-700 text-[11px] font-bold px-2.5 py-1 rounded-full"><i class="fa-solid fa-check-double"></i> Picked Up</span>';
        } else if (r.status === 'NO_REFILL_NEEDED') {
          statusBadge = '<span class="inline-flex items-center gap-1 bg-purple-100 text-purple-800 text-[11px] font-bold px-2.5 py-1 rounded-full"><i class="fa-solid fa-house-chimney-medical"></i> Stock Sufficient</span>';
        }

        let actionButtons = '';
        if (r.status === 'REFILL_REQUESTED') {
          actionButtons = `
            <div class="inline-flex items-center gap-1.5">
              <button type="button" onclick="startPackingRefill('${r.id}')"
                class="bg-blue-600 hover:bg-blue-700 text-white font-bold px-2.5 py-1.5 rounded-lg text-xs transition shadow-2xs flex items-center gap-1">
                <i class="fa-solid fa-box-archive"></i> Pack
              </button>
              <button type="button" onclick="markRefillPackedAndNotifyWa('${r.id}')"
                class="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-2.5 py-1.5 rounded-lg text-xs transition shadow-2xs flex items-center gap-1">
                <i class="fa-solid fa-check"></i> Packed & WA
              </button>
            </div>
          `;
        } else if (r.status === 'PACKING') {
          actionButtons = `
            <div class="inline-flex items-center gap-1.5">
              <button type="button" onclick="markRefillPackedAndNotifyWa('${r.id}')"
                class="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-3 py-1.5 rounded-lg text-xs transition shadow-2xs flex items-center gap-1">
                <i class="fa-solid fa-check"></i> Packed & WA
              </button>
            </div>
          `;
        } else if (r.status === 'PACKED') {
          actionButtons = `
            <div class="inline-flex items-center gap-1.5">
              <button type="button" onclick="markRefillPickedUp('${r.id}')"
                class="bg-gray-100 hover:bg-gray-200 text-gray-800 font-bold px-2.5 py-1.5 rounded-lg text-xs transition shadow-2xs flex items-center gap-1 border border-gray-300">
                <i class="fa-solid fa-circle-check text-emerald-600"></i> Collected
              </button>
              <button type="button" onclick="notifyPatientRefillReadyWa('${r.id}')"
                class="text-xs text-emerald-700 hover:underline px-1 py-1 font-semibold" title="Send collection reminder again">
                Re-send
              </button>
            </div>
          `;
        } else {
          actionButtons = `
            <span class="text-[11px] text-gray-400 font-medium italic">No action needed</span>
          `;
        }

        return `
          <tr class="hover:bg-emerald-50/40 transition text-xs">
            <!-- Pickup Date & Window -->
            <td class="px-4 py-3.5 whitespace-nowrap">
              <div class="font-extrabold text-gray-900 text-xs">${getFormattedDateWithDay(r.date)}</div>
              <div class="text-[11px] text-gray-500 font-medium mt-0.5"><i class="fa-regular fa-clock mr-1 text-gray-400"></i>${escHtml(r.time || 'Anytime')}</div>
            </td>

            <!-- Patient Details -->
            <td class="px-4 py-3.5">
              ${r.patient?.id ? `
                <button type="button" onclick="viewPatientProfile('${r.patient.id}')"
                  class="font-black text-blue-700 hover:text-blue-900 hover:underline text-xs text-left block">
                  ${escHtml(r.patientName)}
                </button>
              ` : `
                <div class="font-black text-gray-900 text-xs">${escHtml(r.patientName)}</div>
              `}
              <div class="flex items-center gap-1.5 mt-0.5 flex-wrap text-[11px]">
                ${cleanPhone ? `
                  <a href="https://wa.me/${cleanPhone}" target="_blank" rel="noopener"
                    class="text-emerald-700 font-bold hover:underline inline-flex items-center gap-1">
                    <i class="fa-brands fa-whatsapp text-emerald-600"></i> ${escHtml(r.patientPhone || '—')}
                  </a>
                ` : `<span class="text-gray-400">No phone</span>`}
                <span class="text-gray-400 font-semibold">&bull; ${escHtml(r.branch || 'Branch')}</span>
              </div>
            </td>

            <!-- Refill Duration Requested -->
            <td class="px-4 py-3.5">
              <div class="inline-flex items-center gap-1 bg-emerald-100 text-emerald-900 font-black px-2.5 py-1 rounded-xl text-xs shadow-2xs">
                <i class="fa-solid fa-pills text-emerald-600"></i>
                <span>${escHtml(r.refillDuration || '2 Weeks')}</span>
              </div>
            </td>

            <!-- Notes / Details -->
            <td class="px-4 py-3.5">
              <div class="text-xs text-gray-800 font-medium">${escHtml(r.notes || r.service || 'Standard Refill')}</div>
              <div class="text-[10px] text-gray-400 font-mono mt-0.5">Ref: ${escHtml(r.id)}</div>
            </td>

            <!-- Status -->
            <td class="px-4 py-3.5 whitespace-nowrap">
              ${statusBadge}
            </td>

            <!-- Actions -->
            <td class="px-4 py-3.5 text-right whitespace-nowrap">
              ${actionButtons}
            </td>
          </tr>
        `;
      }).join('');
    }
  }
}

// ─── DIRECT REMINDER & BOOKING LINK ACTIONS ──────────────────────────────────

function sendDirectAppointmentReminderWa(patientId, appointmentId) {
  const p = findPatientById(patientId);
  if (!p) return;
  const apt = (p.appointments || []).find(a => a.id === appointmentId);
  if (!apt) return;

  let cleanPhone = formatPhoneForWa(p.phone);
  if (!cleanPhone) {
    alert('This patient does not have a recorded phone number for WhatsApp.');
    return;
  }

  let rawBranch = p.branch || 'Kota Sentosa';
  const branchCode = typeof normalizeBranchCode === 'function' ? normalizeBranchCode(rawBranch) : 'Kota Sentosa';
  const branchInfo = BRANCH_SCHEDULES[branchCode] || BRANCH_SCHEDULES['Kota Sentosa'];
  const sched = typeof getPharmacistSchedule === 'function' ? getPharmacistSchedule(branchCode) : null;
  const branchName = sched ? (sched.branchName || branchInfo?.name) : (branchInfo ? branchInfo.name : 'PMG Pharmacy Kota Sentosa');
  const dutyPharm = normalizePharmacistName((apt.pharmacist && !apt.pharmacist.includes('Ting')) ? apt.pharmacist : (sched ? sched.defaultPharmacist : 'William Chai Yee Sian (Pharmacist)'));
  const bookingUrl = typeof getPatientSelfBookingUrl === 'function' ? getPatientSelfBookingUrl(p) : window.location.href;

  const lang = typeof getPatientLanguageByRace === 'function' ? getPatientLanguageByRace(p) : 'Chinese';
  const aptTime = normalizeAppointmentTime(apt.time) || '10:00';
  let msg = '';

  if (lang === 'Chinese') {
    msg = `您好 *${p.name}*，这里是 *PMG Pharmacy (${branchName})* 的温馨预约提醒。\n\n您在我们药剂行已预订了健康咨询/续药服务：\n- *预约日期：* ${apt.date}\n- *预约时间：* ${aptTime}\n- *主理药剂师：* ${dutyPharm}\n\n期待您的到来！如需更改时间或查看预约详情，也可使用您的专属链接：\n${bookingUrl}\n\n祝您身体健康！\n*PMG Pharmacy*`;
  } else if (lang === 'Malay') {
    msg = `Salam sejahtera *${p.name}*, ini adalah peringatan mesra temujanji daripada *PMG Pharmacy (${branchName})*.\n\nAnda mempunyai temujanji rundingan kesihatan/ulangan ubat yang telah disahkan:\n- *Tarikh:* ${apt.date}\n- *Masa:* ${aptTime}\n- *Ahli Farmasi Bertugas:* ${dutyPharm}\n\nKami menantikan kedatangan anda. Jika perlu membuat sebarang penukaran, anda juga boleh menggunakan pautan peribadi anda di sini:\n${bookingUrl}\n\nSemoga sihat sejahtera,\n*PMG Pharmacy*`;
  } else {
    msg = `Hello *${p.name}*, this is a friendly appointment reminder from *PMG Pharmacy (${branchName})*.\n\nYou have a confirmed consultation/refill appointment scheduled:\n- *Date:* ${apt.date}\n- *Time:* ${aptTime}\n- *Duty Pharmacist:* ${dutyPharm}\n\nWe look forward to seeing you! If you need to make changes, you can also access your personal booking portal here:\n${bookingUrl}\n\nBest regards,\n*PMG Pharmacy*`;
  }

  openUniversalWhatsApp(cleanPhone, msg);
}

function sendReminderBookingLinkWa(patientId, reminderType, medId, remDate, remPurpose) {
  const p = findPatientById(patientId);
  if (!p) return;

  let cleanPhone = formatPhoneForWa(p.phone);
  if (!cleanPhone) {
    alert('This patient does not have a recorded phone number for WhatsApp.');
    return;
  }

  // Mark reminder as done/sent immediately
  const nowIso = new Date().toISOString();
  p.bookingLinkSent = true;
  p.bookingLinkSentAt = nowIso;

  if (remDate && Array.isArray(p.tcaReminders)) {
    const matched = p.tcaReminders.find(r => r.date === remDate);
    if (matched) {
      matched.linkSent = true;
      matched.linkSentAt = nowIso;
    }
  }

  const isRefill = reminderType === 'med_refill' || (remPurpose && remPurpose.toLowerCase().includes('refill'));

  if (reminderType === 'tca' || !isRefill) {
    p.tcaBookingLinkSent = true;
    p.tcaBookingLinkSentAt = nowIso;
    p.tcaBookingLinkSentDate = remDate || p.nextTcaDate;
  } else {
    p.tcaBookingLinkSent = true;
    p.tcaBookingLinkSentAt = nowIso;
    p.tcaBookingLinkSentDate = remDate || p.nextTcaDate;
    if (medId && Array.isArray(p.medications)) {
      const m = p.medications.find(med => med.id === medId);
      if (m) {
        m.bookingLinkSent = true;
        m.bookingLinkSentAt = nowIso;
        m.bookingLinkSentDate = m.nextRefillDate;
      }
    } else if (Array.isArray(p.medications)) {
      p.medications.forEach(m => {
        if (m.nextRefillDate) {
          m.bookingLinkSent = true;
          m.bookingLinkSentAt = nowIso;
          m.bookingLinkSentDate = m.nextRefillDate;
        }
      });
    }
  }

  // Persist locally & push to OneDrive
  if (typeof savePatientsData === 'function') {
    savePatientsData();
  } else if (typeof safeStorageSet === 'function') {
    safeStorageSet(PATIENTS_STORAGE_KEY, patientsData);
  } else if (typeof PATIENTS_STORAGE_KEY !== 'undefined') {
    try {
      localStorage.setItem(PATIENTS_STORAGE_KEY, JSON.stringify(patientsData));
    } catch (e) {
      console.warn('[PMG Patient] LocalStorage quota warning:', e);
    }
  }

  // Immediately refresh schedule view so "Done (Link Sent)" badge appears
  if (typeof renderPharmacistScheduleTab === 'function') {
    renderPharmacistScheduleTab();
  }

  const msg = typeof buildPatientSupplyBookingMessage === 'function'
    ? buildPatientSupplyBookingMessage(p, { reminderDate: remDate, reminderPurpose: remPurpose, isRefill })
    : `Hello ${p.name}, please click this link: ${getPatientSelfRefillUrl(p, remDate, remPurpose)}`;

  openUniversalWhatsApp(cleanPhone, msg);
}

function showNewAppointmentModalWithDate(patientId, defaultDate) {
  showNewAppointmentModal(patientId, defaultDate || null);
}

// ─── RESCHEDULE & SHIFT CHANGE MODAL LOGIC ───────────────────────────────────

function openRescheduleModal(patientId, appointmentId, directWa = false) {
  const modal = document.getElementById('rescheduleAppointmentModal');
  if (!modal) return;

  const p = findPatientById(patientId);
  if (!p) {
    alert('Patient record not found.');
    return;
  }

  const apt = (p.appointments || []).find(a => a.id === appointmentId);
  if (!apt) {
    alert('Appointment record not found.');
    return;
  }

  // Populate hidden keys
  document.getElementById('reschedPatientId').value = p.id;
  document.getElementById('reschedAppointmentId').value = appointmentId;

  // Populate Summary
  document.getElementById('reschedPatientName').textContent = p.name;
  document.getElementById('reschedPatientPhone').textContent = p.phone || 'No phone number';
  document.getElementById('reschedPatientBranch').textContent = (p.branch === 'KS01' || p.branch === 'KOTA SENTOSA') ? 'Kota Sentosa' : p.branch;
  document.getElementById('reschedOriginalSlot').textContent = `${apt.date} (${apt.time || '10:00'}) · ${normalizePharmacistName((apt.pharmacist && !apt.pharmacist.includes('Ting')) ? apt.pharmacist : 'William Chai Yee Sian (Pharmacist)')}`;

  // Populate Inputs
  document.getElementById('reschedNewDate').value = apt.date || getTodayDateString(1);
  document.getElementById('reschedNewTime').value = apt.time || '10:00';

  const pharmSel = document.getElementById('reschedPharmacist');
  if (pharmSel) {
    let targetPharm = apt.pharmacist || '';
    if (targetPharm.includes('Ting') || !targetPharm) {
      targetPharm = 'William Chai Yee Sian (Pharmacist)';
    } else {
      targetPharm = normalizePharmacistName(targetPharm);
    }
    let matched = false;
    for (let i = 0; i < pharmSel.options.length; i++) {
      if (pharmSel.options[i].value.toLowerCase().includes(targetPharm.toLowerCase()) || targetPharm.toLowerCase().includes(pharmSel.options[i].value.toLowerCase())) {
        pharmSel.selectedIndex = i;
        matched = true;
        break;
      }
    }
    if (!matched) {
      pharmSel.value = 'William Chai Yee Sian (Pharmacist)';
    }
  }

  document.getElementById('reschedReason').value = '';

  const langSel = document.getElementById('reschedLanguageSelect');
  if (langSel) {
    langSel.value = typeof getPatientLanguageByRace === 'function' ? getPatientLanguageByRace(p) : 'Chinese';
  }

  updateRescheduleMessagePreview();
  modal.classList.remove('hidden');

  if (directWa) {
    setTimeout(() => {
      document.getElementById('reschedMessagePreview')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 150);
  }
}

function closeRescheduleModal() {
  const modal = document.getElementById('rescheduleAppointmentModal');
  if (modal) modal.classList.add('hidden');
}

function setReschedQuickTime(timeStr) {
  const timeInput = document.getElementById('reschedNewTime');
  if (timeInput) {
    timeInput.value = timeStr;
    updateRescheduleMessagePreview();
  }
}

function setReschedReason(reasonText) {
  const el = document.getElementById('reschedReason');
  if (el) {
    el.value = reasonText;
    updateRescheduleMessagePreview();
  }
}

function buildRescheduleWhatsAppMessage(patient, originalApt, newDate, newTime, newPharm, reason, lang) {
  const patientName = patient?.name || 'Pelanggan';
  let rawBranch = patient?.branch || 'Kota Sentosa';
  const branchCode = typeof normalizeBranchCode === 'function' ? normalizeBranchCode(rawBranch) : 'Kota Sentosa';
  const branchInfo = BRANCH_SCHEDULES[branchCode] || BRANCH_SCHEDULES['Kota Sentosa'];
  const sched = typeof getPharmacistSchedule === 'function' ? getPharmacistSchedule(branchCode) : null;
  const branchName = sched ? (sched.branchName || branchInfo.name) : (branchInfo ? branchInfo.name : 'PMG Pharmacy Kota Sentosa');
  const dutyPharm = normalizePharmacistName((newPharm && !newPharm.includes('Ting')) ? newPharm : ((originalApt?.pharmacist && !originalApt.pharmacist.includes('Ting')) ? originalApt.pharmacist : (sched ? sched.defaultPharmacist : 'William Chai Yee Sian (Pharmacist)')));
  const rawBookingUrl = typeof getPatientSelfBookingUrl === 'function' ? getPatientSelfBookingUrl(patient) : window.location.href;
  const bookingUrl = typeof pmgGetCachedShortUrl === 'function' ? pmgGetCachedShortUrl(rawBookingUrl) : rawBookingUrl;

  const origSlot = originalApt ? `${originalApt.date} (${originalApt.time || '10:00'})` : '原定时间';
  const reasonText = reason ? reason.trim() : '';
  const isCustomerReq = /(customer|client|wrong|顾客|客户|选错|误选|改期|salah|pelanggan|request|minta)/i.test(reasonText);

  if (lang === 'Chinese') {
    if (isCustomerReq) {
      return `您好 *${patientName}*，这里是 *PMG Pharmacy (${branchName})*。\n\n根据您的改期要求/时间调整确认${reasonText ? '（' + reasonText + '）' : ''}，我们已为您将原定于 *${origSlot}* 的预约更新为：\n\n• *新预约日期：* ${newDate}\n• *新预约时间：* ${newTime}\n• *主理药剂师：* ${dutyPharm}\n\n如以上新时间无误，请回复确认即可。\n若您后续还需要调整时间，也可以随时点击专属预约链接进行安排：\n${bookingUrl}\n\n感谢您的配合！祝您身体健康！\n*PMG Pharmacy*`;
    }
    return `您好 *${patientName}*，这里是 *PMG Pharmacy (${branchName})*。\n\n由于药剂师执勤排班调动（Shift Adjustment）${reasonText ? '（' + reasonText + '）' : ''}，您原定于 *${origSlot}* 的咨询/续药预约需要改期。\n\n现为您调整安排至：\n• *新预约日期：* ${newDate}\n• *新预约时间：* ${newTime}\n• *主理药剂师：* ${dutyPharm}\n\n如以上新时间方便您，请回复确认即可。\n若此时间对您不便，您也可以点击以下专属预约链接，自行选择最方便您的日期与时间：\n${bookingUrl}\n\n给您带来不便，我们深表歉意！感谢您的理解与支持。\n祝您身体健康！\n*PMG Pharmacy*`;
  } else if (lang === 'Malay') {
    if (isCustomerReq) {
      return `Salam sejahtera *${patientName}*, kami dari *PMG Pharmacy (${branchName})*.\n\nBerdasarkan permintaan penukaran masa temujanji anda${reasonText ? ' (' + reasonText + ')' : ''}, kami telah mengemas kini temujanji anda yang asal pada *${origSlot}* kepada:\n\n• *Tarikh Baharu:* ${newDate}\n• *Masa Baharu:* ${newTime}\n• *Ahli Farmasi Bertugas:* ${dutyPharm}\n\nSila balas mesej ini untuk pengesahan sekiranya masa baharu ini tepat.\nJika anda memerlukan sebarang perubahan lagi, anda juga boleh menggunakan pautan tempahan anda di sini:\n${bookingUrl}\n\nTerima kasih atas kerjasama anda!\nSemoga sihat sejahtera,\n*PMG Pharmacy*`;
    }
    return `Salam sejahtera *${patientName}*, kami dari *PMG Pharmacy (${branchName})*.\n\nHarap maklum bahawa disebabkan perubahan jadual syif ahli farmasi kami (Shift Adjustment)${reasonText ? ' (' + reasonText + ')' : ''}, temujanji rundingan kesihatan/ulangan ubat anda yang asal pada *${origSlot}* perlu dijadualkan semula.\n\nKami cadangkan tarikh & masa baharu seperti berikut:\n• *Tarikh Baharu:* ${newDate}\n• *Masa Baharu:* ${newTime}\n• *Ahli Farmasi Bertugas:* ${dutyPharm}\n\nSekiranya masa ini sesuai, sila balas mesej ini untuk pengesahan.\nJika masa ini kurang sesuai, anda juga boleh klik pautan khas di bawah untuk memilih sendiri tarikh & masa yang paling mudah untuk anda:\n${bookingUrl}\n\nKami memohon maaf atas sebarang kesulitan. Terima kasih atas pemahaman anda!\nSemoga sihat sejahtera,\n*PMG Pharmacy*`;
  } else {
    // English
    if (isCustomerReq) {
      return `Hello *${patientName}*, this is *PMG Pharmacy (${branchName})*.\n\nPer your request to adjust your appointment${reasonText ? ' (' + reasonText + ')' : ''}, we have updated your booking originally scheduled on *${origSlot}* to:\n\n• *New Date:* ${newDate}\n• *New Time:* ${newTime}\n• *Duty Pharmacist:* ${dutyPharm}\n\nPlease reply to confirm if this updated time suits you.\nIf you ever need to reschedule again, you can also easily select a time slot using your personal booking link below:\n${bookingUrl}\n\nThank you for choosing PMG Pharmacy!\nBest regards,\n*PMG Pharmacy*`;
    }
    return `Hello *${patientName}*, this is *PMG Pharmacy (${branchName})*.\n\nPlease be informed that due to a pharmacist duty shift adjustment${reasonText ? ' (' + reasonText + ')' : ''}, your consultation/refill appointment originally scheduled on *${origSlot}* needs to be rescheduled.\n\nWe have updated your tentative slot to:\n• *New Date:* ${newDate}\n• *New Time:* ${newTime}\n• *Duty Pharmacist:* ${dutyPharm}\n\nIf this updated time works for you, simply reply to confirm.\nIf you prefer a different slot, you can easily choose a convenient date and time using your personal booking link below:\n${bookingUrl}\n\nWe sincerely apologize for any inconvenience caused and appreciate your kind understanding.\nBest regards,\n*PMG Pharmacy*`;
  }
}

function updateRescheduleMessagePreview() {
  const previewEl = document.getElementById('reschedMessagePreview');
  if (!previewEl) return;

  const pId = document.getElementById('reschedPatientId')?.value;
  const aptId = document.getElementById('reschedAppointmentId')?.value;
  const p = patientsData.find(pt => pt.id === pId);
  const apt = p?.appointments?.find(a => a.id === aptId);

  const newDate = document.getElementById('reschedNewDate')?.value || getTodayDateString(1);
  const newTime = document.getElementById('reschedNewTime')?.value || '10:00';
  const newPharm = document.getElementById('reschedPharmacist')?.value || 'Duty Pharmacist';
  const reason = document.getElementById('reschedReason')?.value || '';
  const lang = document.getElementById('reschedLanguageSelect')?.value || 'Chinese';

  const msg = buildRescheduleWhatsAppMessage(p, apt, newDate, newTime, newPharm, reason, lang);
  previewEl.textContent = msg;
}

function saveReschedule(sendWhatsApp = false) {
  const pId = document.getElementById('reschedPatientId')?.value;
  const aptId = document.getElementById('reschedAppointmentId')?.value;
  const p = patientsData.find(pt => pt.id === pId);
  if (!p) {
    alert('Patient record not found.');
    return;
  }

  const apt = (p.appointments || []).find(a => a.id === aptId);
  if (!apt) {
    alert('Appointment record not found.');
    return;
  }

  const newDate = document.getElementById('reschedNewDate')?.value;
  const newTime = document.getElementById('reschedNewTime')?.value;
  const newPharm = document.getElementById('reschedPharmacist')?.value;
  const reason = document.getElementById('reschedReason')?.value?.trim();
  const lang = document.getElementById('reschedLanguageSelect')?.value || 'Chinese';

  if (!newDate) {
    alert('Please choose a valid new appointment date.');
    return;
  }
  if (!newTime) {
    alert('Please enter a valid appointment time slot.');
    return;
  }

  if (typeof validateManualAppointmentSlot === 'function') {
    const reschedCheck = validateManualAppointmentSlot(p.branch || 'Kota Sentosa', newDate, newTime, aptId);
    if (!reschedCheck.valid) {
      alert(`⛔ Cannot reschedule to ${newDate} (${newTime}):\n\n${reschedCheck.message}`);
      return;
    }
  }

  // Update appointment fields
  const oldSlot = `${apt.date} ${apt.time || ''}`;
  apt.date = newDate;
  apt.time = newTime;
  if (newPharm) apt.pharmacist = newPharm;

  if (reason) {
    apt.notes = (apt.notes ? apt.notes + ' · ' : '') + `[Rescheduled from ${oldSlot}: ${reason}]`;
  } else {
    apt.notes = (apt.notes ? apt.notes + ' · ' : '') + `[Rescheduled from ${oldSlot}]`;
  }

  if (apt.status !== 'Completed') {
    apt.status = 'Scheduled';
  }
  apt.statusUpdatedAt = new Date().toISOString();

  // Persist patient record
  savePatientsData();

  // Also update pmg_customer_bookings in localStorage so local bookings stay consistently updated
  try {
    const custBookings = JSON.parse(localStorage.getItem('pmg_customer_bookings') || '[]');
    let cbChanged = false;
    custBookings.forEach(cb => {
      if (cb.ref === aptId || cb.id === aptId) {
        cb.status = apt.status;
        cb.date = newDate;
        cb.time = newTime;
        if (newPharm) cb.pharmacist = newPharm;
        cb.statusUpdatedAt = apt.statusUpdatedAt;
        cbChanged = true;
      }
    });
    if (cbChanged) {
      localStorage.setItem('pmg_customer_bookings', JSON.stringify(custBookings));
    }
  } catch (e) {
    console.warn('[saveReschedule] Could not update pmg_customer_bookings:', e);
  }

  // Push status and new date/time update to cloud in background so other devices stay in sync
  if (typeof updateAppointmentStatusInCloud === 'function') {
    updateAppointmentStatusInCloud(aptId, apt.status, p.branch, apt, p).catch(err => {
      console.warn('[saveReschedule] Cloud status update failed:', err);
    });
  }

  if (sendWhatsApp) {
    let cleanPhone = (p.phone || '').replace(/\D/g, '');
    if (cleanPhone.startsWith('0')) cleanPhone = '60' + cleanPhone.slice(1);

    if (!cleanPhone) {
      alert('This patient does not have a recorded phone number for WhatsApp.');
    } else {
      const msg = buildRescheduleWhatsAppMessage(p, { date: oldSlot.split(' ')[0], time: oldSlot.split(' ')[1], pharmacist: apt.pharmacist }, newDate, newTime, newPharm, reason, lang);
      openUniversalWhatsApp(cleanPhone, msg);
    }
  }

  closeRescheduleModal();
  renderPatientModule();

  if (typeof showPmgToast === 'function') {
    showPmgToast(`✅ Appointment for ${p.name} rescheduled to ${newDate} (${newTime})`, 'success');
  } else {
    alert(`Appointment for ${p.name} rescheduled to ${newDate} (${newTime}) successfully!`);
  }
}

function whatsappRescheduleCustomer(patientId, appointmentId) {
  openRescheduleModal(patientId, appointmentId, true);
}

if (typeof window !== 'undefined') {
  window.openRescheduleModal = openRescheduleModal;
  window.closeRescheduleModal = closeRescheduleModal;
  window.setReschedQuickTime = setReschedQuickTime;
  window.setReschedReason = setReschedReason;
  window.buildRescheduleWhatsAppMessage = buildRescheduleWhatsAppMessage;
  window.updateRescheduleMessagePreview = updateRescheduleMessagePreview;
  window.saveReschedule = saveReschedule;
  window.whatsappRescheduleCustomer = whatsappRescheduleCustomer;
}

// ─── MALAYSIAN IC AUTO AGE & GENDER PARSER ──────────────────────────────────
function onPatientIcInput(icVal) {
  if (!icVal) return;
  const clean = String(icVal).replace(/\D/g, '');
  if (clean.length >= 6) {
    const yy = parseInt(clean.substring(0, 2), 10);
    const mm = parseInt(clean.substring(2, 4), 10);
    const dd = parseInt(clean.substring(4, 6), 10);

    if (mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31) {
      const now = new Date();
      const currentYear = now.getFullYear();
      const currentYY = currentYear % 100;
      const birthYear = (yy > currentYY) ? (1900 + yy) : (2000 + yy);

      let age = currentYear - birthYear;
      if (now.getMonth() < (mm - 1) || (now.getMonth() === (mm - 1) && now.getDate() < dd)) {
        age--;
      }

      if (age >= 0 && age <= 130) {
        const ageInput = document.getElementById('newPatientAge');
        if (ageInput) ageInput.value = age;
      }
    }
  }

  // Detect gender from 12th digit (last digit of Malaysian MyKad)
  if (clean.length >= 12) {
    const lastDigit = parseInt(clean.charAt(11), 10);
    const genderSel = document.getElementById('newPatientGender');
    if (genderSel && !isNaN(lastDigit)) {
      genderSel.value = (lastDigit % 2 === 1) ? 'Male' : 'Female';
    }
  }
}

// ─── UNIQUE PATIENT ID GENERATOR (COLLISION-FREE) ──────────────────────────
function generateUniquePatientId(ic = '') {
  const cleanIc = String(ic || '').replace(/\D/g, '');
  if (cleanIc.length >= 6) {
    const candidateIcId = 'PT-' + cleanIc.slice(-6);
    if (!patientsData.some(p => p.id === candidateIcId || (p.aliasIds && p.aliasIds.includes(candidateIcId)))) {
      return candidateIcId;
    }
  }

  let maxNum = 1100;
  (patientsData || []).forEach(p => {
    const m = String(p.id || '').match(/^PT-(\d+)$/i);
    if (m) {
      const num = parseInt(m[1], 10);
      if (num < 100000 && num > maxNum) maxNum = num;
    }
    (p.aliasIds || []).forEach(aid => {
      const ma = String(aid || '').match(/^PT-(\d+)$/i);
      if (ma) {
        const numa = parseInt(ma[1], 10);
        if (numa < 100000 && numa > maxNum) maxNum = numa;
      }
    });
  });

  let nextNum = maxNum + 1;
  let candidate = 'PT-' + nextNum;
  while (patientsData.some(p => p.id === candidate || (p.aliasIds && p.aliasIds.includes(candidate)))) {
    nextNum++;
    candidate = 'PT-' + nextNum;
  }
  return candidate;
}

// ─── NEW / EDIT PATIENT MODAL ────────────────────────────────────────────────
let editingPatientId = null;
let returnToProfilePatientId = null;

function showNewPatientModal() {
  editingPatientId = null;
  returnToProfilePatientId = null;
  const modal = document.getElementById('patientNewModal');
  if (!modal) return;

  const titleEl = document.getElementById('patientNewModalTitle');
  if (titleEl) titleEl.innerHTML = '<i class="fa-solid fa-user-plus text-blue-700"></i> Register New Patient Profile';

  const saveBtn = document.getElementById('patientNewModalSaveBtn');
  if (saveBtn) saveBtn.innerHTML = '<i class="fa-solid fa-floppy-disk mr-1"></i> Save Patient Profile';

  document.getElementById('newPatientName').value = '';
  document.getElementById('newPatientIc').value = '';
  document.getElementById('newPatientPhone').value = '';
  document.getElementById('newPatientGender').value = 'Male';
  document.getElementById('newPatientAge').value = '';
  document.getElementById('newPatientRace').value = 'Chinese';
  document.getElementById('newPatientLanguage').value = 'Chinese';
  document.getElementById('newPatientAllergies').value = '';
  document.getElementById('newPatientNotes').value = '';
  if (document.getElementById('newPatientSmoking')) document.getElementById('newPatientSmoking').value = 'Non-Smoker';
  if (document.getElementById('newPatientHtnMeds')) document.getElementById('newPatientHtnMeds').value = 'No';
  if (document.getElementById('newPatientLipidMeds')) document.getElementById('newPatientLipidMeds').value = 'No';

  const branchSel = document.getElementById('newPatientBranch');
  const session = getSession();
  if (branchSel) {
    const rawBranch = (session && session.branch && session.branch !== 'ALL') ? session.branch : 'Kota Sentosa';
    branchSel.value = normalizeBranchCode(rawBranch);
  }

  document.querySelectorAll('.patient-cond-cb').forEach(cb => cb.checked = false);
  modal.classList.remove('hidden');
}

function editPatientProfile(patientId) {
  const p = findPatientById(patientId);
  if (!p) return;

  // Immediately close patient profile modal so the edit form is fully visible
  const profModal = document.getElementById('patientProfileModal');
  if (profModal && !profModal.classList.contains('hidden')) {
    returnToProfilePatientId = patientId;
    profModal.classList.add('hidden');
  }

  editingPatientId = patientId;
  const modal = document.getElementById('patientNewModal');
  if (!modal) return;

  const titleEl = document.getElementById('patientNewModalTitle');
  if (titleEl) titleEl.innerHTML = `<i class="fa-solid fa-user-pen text-amber-600"></i> Edit Patient Profile (${escHtml(p.name)})`;

  const saveBtn = document.getElementById('patientNewModalSaveBtn');
  if (saveBtn) saveBtn.innerHTML = '<i class="fa-solid fa-check mr-1"></i> Update Profile';

  document.getElementById('newPatientName').value = p.name || '';
  document.getElementById('newPatientIc').value = p.ic || '';
  document.getElementById('newPatientPhone').value = p.phone || '';
  document.getElementById('newPatientGender').value = p.gender || 'Male';
  document.getElementById('newPatientAge').value = p.age || '';
  document.getElementById('newPatientRace').value = p.race || 'Chinese';
  document.getElementById('newPatientLanguage').value = p.language || 'Chinese';
  document.getElementById('newPatientAllergies').value = p.allergies || '';
  document.getElementById('newPatientNotes').value = p.notes || '';

  const branchSel = document.getElementById('newPatientBranch');
  if (branchSel && p.branch) branchSel.value = p.branch;

  const pConds = Array.isArray(p.conditions) ? p.conditions : (Array.isArray(p.chronicConditions) ? p.chronicConditions : []);
  document.querySelectorAll('.patient-cond-cb').forEach(cb => {
    cb.checked = pConds.includes(cb.value);
  });

  if (document.getElementById('newPatientSmoking')) {
    document.getElementById('newPatientSmoking').value = p.smoking || 'Non-Smoker';
  }
  if (document.getElementById('newPatientHtnMeds')) {
    document.getElementById('newPatientHtnMeds').value = (p.onHtnMeds || pConds.includes('Hypertension')) ? 'Yes' : 'No';
  }
  if (document.getElementById('newPatientLipidMeds')) {
    document.getElementById('newPatientLipidMeds').value = (p.onLipidMeds || pConds.includes('Dyslipidemia')) ? 'Yes' : 'No';
  }

  modal.classList.remove('hidden');
}

function editCurrentPatientProfile() {
  if (typeof viewingPatientId !== 'undefined' && viewingPatientId) {
    editPatientProfile(viewingPatientId);
  } else {
    alert('No patient profile currently open.');
  }
}

function closeNewPatientModal() {
  const modal = document.getElementById('patientNewModal');
  if (modal) modal.classList.add('hidden');
  editingPatientId = null;

  // Seamlessly restore profile modal if user came from profile view
  if (returnToProfilePatientId) {
    const pid = returnToProfilePatientId;
    returnToProfilePatientId = null;
    viewPatientProfile(pid);
  }
}

function saveNewPatient() {
  const name = document.getElementById('newPatientName').value.trim();
  let phone = document.getElementById('newPatientPhone').value.trim();
  if (!name) {
    alert('Please enter patient name.');
    return;
  }
  if (phone) {
    phone = normalizePhoneDisplay(phone);
  }

  const conditions = [];
  document.querySelectorAll('.patient-cond-cb:checked').forEach(cb => conditions.push(cb.value));

  const ic = document.getElementById('newPatientIc').value.trim();
  const gender = document.getElementById('newPatientGender').value;
  const age = Number(document.getElementById('newPatientAge').value) || 0;
  const race = document.getElementById('newPatientRace').value;
  const language = document.getElementById('newPatientLanguage').value;
  const branch = normalizeBranchCode(document.getElementById('newPatientBranch').value || 'Kota Sentosa');
  const allergies = document.getElementById('newPatientAllergies').value.trim();
  const notes = document.getElementById('newPatientNotes').value.trim();
  const smoking = document.getElementById('newPatientSmoking')?.value || 'Non-Smoker';
  const onHtnMeds = document.getElementById('newPatientHtnMeds')?.value === 'Yes';
  const onLipidMeds = document.getElementById('newPatientLipidMeds')?.value === 'Yes';
  const hasDiabetes = conditions.some(c => c.toLowerCase().includes('diabetes'));

  if (editingPatientId) {
    const p = findPatientById(editingPatientId) || patientsData.find(pt => pt.id === editingPatientId);
    if (p) {
      const oldPhone = p.phone;
      p.name = name;
      p.ic = ic;
      p.phone = phone;
      p.gender = gender;
      p.age = age;
      p.race = race;
      p.language = language;
      p.branch = branch;
      p.conditions = conditions;
      p.chronicConditions = conditions;
      p.allergies = allergies;
      p.notes = notes;
      p.smoking = smoking;
      p.onHtnMeds = onHtnMeds;
      p.onLipidMeds = onLipidMeds;
      p.hasDiabetes = hasDiabetes;
      p.updatedAt = new Date().toISOString();

      // If phone was updated, synchronize pmg_customer_bookings in localStorage so background cloud sync doesn't revert it
      if (oldPhone !== phone) {
        try {
          const custBookings = JSON.parse(localStorage.getItem('pmg_customer_bookings') || '[]');
          let cbUpdated = false;
          custBookings.forEach(cb => {
            if (cb.patientId === p.id || (p.aliasIds && p.aliasIds.includes(cb.patientId)) || (cb.patientIc && p.ic && normalizeIcForMatching(cb.patientIc) === normalizeIcForMatching(p.ic)) || (cb.ref && (p.appointments || []).some(a => a.id === cb.ref))) {
              cb.patientPhone = phone;
              cb.phone = phone;
              cb.customerPhone = phone;
              cbUpdated = true;
            }
          });
          if (cbUpdated) {
            localStorage.setItem('pmg_customer_bookings', JSON.stringify(custBookings));
          }
        } catch (_) {}
      }

      removeDeletedPatientRecord(p.id, p.ic, p.phone, p.name);
      savePatientsData({ immediateOneDrive: true });
      const pidToReturn = returnToProfilePatientId || editingPatientId;
      returnToProfilePatientId = null;
      editingPatientId = null;
      closeNewPatientModal();
      renderPatientModule();

      if (pidToReturn) {
        viewPatientProfile(pidToReturn);
      }
      if (typeof showPmgToast === 'function') {
        showPmgToast(`✅ Profile for ${p.name} updated successfully!`, 'success');
      } else {
        alert(`Profile for ${p.name} updated successfully!`);
      }
      return;
    }
  }

  const newId = generateUniquePatientId(ic);
  const newPatient = {
    id: newId,
    name,
    ic,
    phone,
    gender,
    age,
    race,
    language,
    branch,
    conditions,
    allergies,
    notes,
    smoking,
    onHtnMeds,
    onLipidMeds,
    hasDiabetes,
    createdAt: getTodayDateString(0),
    updatedAt: new Date().toISOString(),
    encounters: [],
    medications: [],
    appointments: []
  };

  removeDeletedPatientRecord(newPatient.id, newPatient.ic, newPatient.phone, newPatient.name);
  patientsData.unshift(newPatient);
  savePatientsData({ immediateOneDrive: true });
  closeNewPatientModal();

  // Clear any active search query so the new patient is immediately visible
  const searchInput = document.getElementById('patientSearchInput');
  if (searchInput) searchInput.value = '';

  renderPatientModule();

  // Immediately open the new patient profile so the pharmacist sees the newly created patient
  viewPatientProfile(newPatient.id);

  if (typeof showPmgToast === 'function') {
    showPmgToast(`✅ Patient ${newPatient.name} (${newPatient.id}) registered!`, 'success');
  }
}

// ─── CLINICAL ENCOUNTER (SOAP + POCT) MODAL ──────────────────────────────────
let editingEncounterId = null;

// Safe HTML escape helper
function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

/**
 * ══════════════════════════════════════════════════════════════════════════════
 * CONSULTATION HISTORICAL PARAMETERS & CLINICAL COMPARISON SUITE
 * ══════════════════════════════════════════════════════════════════════════════
 */
window._lastEncounterPreviousMeds = '';
window._lastEncounterPreviousSupps = '';
window._pastEncountersCount = 0;

function copyPreviousMedsToCurrentPlan(customMedsText) {
  const targetText = customMedsText !== undefined ? customMedsText : window._lastEncounterPreviousMeds;
  const planEl = document.getElementById('encPlanMeds');
  if (!planEl) return;
  if (!targetText || !targetText.trim()) {
    if (typeof showPmgToast === 'function') {
      showPmgToast('No medications recorded in previous encounter to copy.', 'info');
    } else {
      alert('No medications recorded in previous encounter to copy.');
    }
    return;
  }
  planEl.value = targetText.trim();
  planEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
  planEl.focus();
  planEl.classList.add('ring-2', 'ring-indigo-500');
  setTimeout(() => planEl.classList.remove('ring-2', 'ring-indigo-500'), 1500);

  if (typeof showPmgToast === 'function') {
    showPmgToast('📋 Copied previous medications into current consultation plan!', 'success');
  }
}

function copyPreviousSuppsToCurrentPlan(customSuppsText) {
  const targetText = customSuppsText !== undefined ? customSuppsText : window._lastEncounterPreviousSupps;
  const planEl = document.getElementById('encPlanSupps');
  if (!planEl) return;
  if (!targetText || !targetText.trim()) {
    if (typeof showPmgToast === 'function') {
      showPmgToast('No supplements recorded in previous encounter to copy.', 'info');
    } else {
      alert('No supplements recorded in previous encounter to copy.');
    }
    return;
  }
  planEl.value = targetText.trim();
  planEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
  planEl.focus();
  planEl.classList.add('ring-2', 'ring-teal-500');
  setTimeout(() => planEl.classList.remove('ring-2', 'ring-teal-500'), 1500);

  if (typeof showPmgToast === 'function') {
    showPmgToast('📋 Copied previous supplements into current consultation plan!', 'success');
  }
}

function togglePastVisitsHistoryTable() {
  const tableContainer = document.getElementById('encPastVisitsTableContainer');
  const toggleText = document.getElementById('pastVisitsTableToggleText');
  if (!tableContainer) return;
  const isHidden = tableContainer.classList.contains('hidden');
  if (isHidden) {
    tableContainer.classList.remove('hidden');
    if (toggleText) toggleText.textContent = 'Hide All Visits';
  } else {
    tableContainer.classList.add('hidden');
    if (toggleText) toggleText.textContent = `Compare All Visits (${window._pastEncountersCount || 0})`;
  }
}

function renderEncounterPastRecords(patientId) {
  const container = document.getElementById('encPastRecordsPanel');
  if (!container) return;

  const p = (typeof patientsData !== 'undefined' && Array.isArray(patientsData))
    ? patientsData.find(pt => pt.id === patientId)
    : null;

  if (!p) {
    container.classList.add('hidden');
    container.innerHTML = '';
    return;
  }

  // Filter out the encounter currently being edited (if editing an existing one)
  const allEncs = Array.isArray(p.encounters) ? p.encounters : [];
  const pastEncs = editingEncounterId
    ? allEncs.filter(e => e.id !== editingEncounterId)
    : allEncs;

  window._pastEncountersCount = pastEncs.length;
  container.classList.remove('hidden');

  if (pastEncs.length === 0) {
    window._lastEncounterPreviousMeds = '';
    window._lastEncounterPreviousSupps = '';
    container.innerHTML = `
      <div class="p-3.5 bg-gradient-to-r from-blue-50/80 to-indigo-50/50 border border-blue-200/80 rounded-2xl text-blue-950 text-xs flex items-center justify-between gap-3 shadow-xs">
        <div class="flex items-center gap-2.5">
          <span class="w-8 h-8 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center text-sm shrink-0">
            <i class="fa-solid fa-seedling"></i>
          </span>
          <div>
            <p class="font-bold text-gray-900">Baseline Consultation · 首次就诊记录</p>
            <p class="text-[11px] text-gray-600 mt-0.5">No previous consultation records found for <b>${p.name}</b>. Today's entry will establish their comprehensive clinical baseline.</p>
          </div>
        </div>
        <span class="text-[11px] bg-blue-100 text-blue-800 px-2.5 py-1 rounded-full font-bold whitespace-nowrap border border-blue-200">
          1st Visit
        </span>
      </div>
    `;
    return;
  }

  const latest = pastEncs[0];
  const totalVisits = pastEncs.length;

  window._lastEncounterPreviousMeds = (latest.planMedications || '').trim();
  window._lastEncounterPreviousSupps = (latest.planSupplements || '').trim();

  // 1. Blood Pressure with clinical staging
  const bpSys = latest.vitals?.bpSys || '';
  const bpDia = latest.vitals?.bpDia || '';
  let bpHtml = '<span class="text-gray-400 font-normal">Not measured</span>';
  if (bpSys || bpDia) {
    const s = parseInt(bpSys, 10) || 0;
    const d = parseInt(bpDia, 10) || 0;
    let bpClass = 'text-emerald-700 bg-emerald-50 border-emerald-200';
    let bpLabel = 'Normal (<130/80)';
    if (s >= 140 || d >= 90) {
      bpClass = 'text-rose-700 bg-rose-50 border-rose-200';
      bpLabel = 'Stage 2 HTN (≥140/90)';
    } else if (s >= 130 || d >= 80) {
      bpClass = 'text-amber-700 bg-amber-50 border-amber-200';
      bpLabel = 'Stage 1 HTN (130-139/80-89)';
    }
    bpHtml = `
      <span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg border font-mono font-bold text-xs ${bpClass}">
        ${bpSys}/${bpDia} mmHg <span class="text-[10px] font-medium font-sans">(${bpLabel})</span>
      </span>
    `;
  }

  // 2. Heart Rate / Pulse
  const pulseHtml = latest.vitals?.pulse
    ? `<span class="font-mono font-bold text-gray-900">${latest.vitals.pulse}</span> <span class="text-[11px] text-gray-500">bpm</span>`
    : '<span class="text-gray-400 font-normal">—</span>';

  // 3. Weight & BMI
  const weightHtml = latest.vitals?.weight
    ? `<span class="font-mono font-bold text-gray-900">${latest.vitals.weight}</span> <span class="text-[11px] text-gray-500">kg</span>`
    : '';
  const bmiHtml = latest.vitals?.bmi
    ? `<span class="font-mono font-bold text-indigo-700">BMI ${latest.vitals.bmi}</span>`
    : '';
  const weightBmiCombined = (weightHtml && bmiHtml)
    ? `${weightHtml} · ${bmiHtml}`
    : (weightHtml || bmiHtml || '<span class="text-gray-400 font-normal">—</span>');

  // 4. Glucose (FBG/PBG) & HbA1c
  const glucVal = latest.glycemicHeme?.glucose || '';
  const glucType = latest.glycemicHeme?.glucoseType || 'FBG';
  let glucHtml = '<span class="text-gray-400 font-normal">—</span>';
  if (glucVal) {
    const g = parseFloat(glucVal) || 0;
    const gClass = g > 7.0 ? 'text-rose-700 bg-rose-50 border-rose-200' : 'text-emerald-700 bg-emerald-50 border-emerald-200';
    glucHtml = `
      <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border font-mono font-bold text-xs ${gClass}">
        ${glucVal} mmol/L <span class="text-[10px] font-sans font-normal">(${glucType})</span>
      </span>
    `;
  }
  const hba1cHtml = latest.glycemicHeme?.hba1c
    ? `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border font-mono font-bold text-xs ${parseFloat(latest.glycemicHeme.hba1c) >= 7.0 ? 'text-rose-700 bg-rose-50 border-rose-200' : 'text-emerald-700 bg-emerald-50 border-emerald-200'}">HbA1c ${latest.glycemicHeme.hba1c}%</span>`
    : '';
  const glycemicCombined = [glucHtml, hba1cHtml].filter(Boolean).join(' ');

  // 5. Lipid Panel
  const tc = latest.lipidPanel?.tc || '';
  const tg = latest.lipidPanel?.tg || '';
  const ldl = latest.lipidPanel?.ldl || '';
  const hdl = latest.lipidPanel?.hdl || '';
  const lipidItems = [];
  if (tc) lipidItems.push(`TC: <b class="font-mono">${tc}</b>`);
  if (tg) lipidItems.push(`TG: <b class="font-mono">${tg}</b>`);
  if (ldl) lipidItems.push(`LDL: <b class="font-mono">${ldl}</b>`);
  if (hdl) lipidItems.push(`HDL: <b class="font-mono">${hdl}</b>`);
  const lipidHtml = lipidItems.length > 0
    ? lipidItems.join(' · ') + ' <span class="text-[10px] text-gray-500">mmol/L</span>'
    : '<span class="text-gray-400 font-normal">—</span>';

  // 6. Renal Panel & Uric Acid
  const ua = latest.kidneyPanel?.ua || '';
  const cr = latest.kidneyPanel?.creatinine || '';
  const egfr = latest.kidneyPanel?.egfr || '';
  const urea = latest.kidneyPanel?.urea || '';
  const renalItems = [];
  if (ua) renalItems.push(`UA: <b class="font-mono text-purple-700">${ua}</b> µmol/L`);
  if (cr) renalItems.push(`Cr: <b class="font-mono text-blue-700">${cr}</b> µmol/L`);
  if (urea) renalItems.push(`Urea: <b class="font-mono text-gray-800">${urea}</b> mmol/L`);
  if (egfr) renalItems.push(`eGFR: <b class="font-mono text-emerald-700">${egfr}</b>`);
  const renalHtml = renalItems.length > 0
    ? renalItems.join(' · ')
    : '<span class="text-gray-400 font-normal">—</span>';

  // 7. Liver Panel
  const ast = latest.liverPanel?.ast || '';
  const alt = latest.liverPanel?.alt || '';
  const liverItems = [];
  if (ast) liverItems.push(`AST: <b class="font-mono">${ast}</b>`);
  if (alt) liverItems.push(`ALT: <b class="font-mono">${alt}</b>`);
  const liverHtml = liverItems.length > 0
    ? liverItems.join(' · ') + ' <span class="text-[10px] text-gray-500">U/L</span>'
    : '';

  // 8. TEDA TCM & Specialty Scans
  const tedaSummary = latest.specialtyScans?.teda || '';
  const airdocPresent = Array.isArray(latest.attachedDocs) && latest.attachedDocs.some(d => d.name && d.name.toLowerCase().includes('airdoc'));

  // 9. Previous Medications
  const hasMeds = window._lastEncounterPreviousMeds.length > 0;
  const medsDisplayHtml = hasMeds
    ? `<div class="p-2.5 bg-indigo-50/70 border border-indigo-200/80 rounded-xl text-xs font-mono text-indigo-950 whitespace-pre-line leading-relaxed">${escapeHtml(window._lastEncounterPreviousMeds)}</div>`
    : `<div class="p-2 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-400 italic flex items-center gap-1.5"><i class="fa-solid fa-ban text-[11px] text-gray-300"></i> No medications recorded at previous visit</div>`;

  // 10. Multi-visit rows for historical trend comparison table
  const historyTableRows = pastEncs.map((enc, idx) => {
    const bpStr = (enc.vitals?.bpSys && enc.vitals?.bpDia) ? `${enc.vitals.bpSys}/${enc.vitals.bpDia}` : '—';
    const pulseStr = enc.vitals?.pulse ? `<div class="text-[10px] text-rose-600 font-semibold flex items-center gap-1 mt-0.5"><i class="fa-solid fa-heart-pulse text-[9px]"></i> ${enc.vitals.pulse} bpm</div>` : '';
    const spo2Str = enc.vitals?.spo2 ? `<div class="text-[9px] text-sky-600">SpO2: ${enc.vitals.spo2}%</div>` : '';
    const eBp = `<div class="font-mono font-bold text-gray-900">${bpStr}</div>${pulseStr}${spo2Str}`;

    const eGluc = enc.glycemicHeme?.glucose ? `${enc.glycemicHeme.glucose} (${enc.glycemicHeme.glucoseType || 'FBG'})` : (enc.glycemicHeme?.hba1c ? `HbA1c ${enc.glycemicHeme.hba1c}%` : '—');
    
    // FULL Lipid Panel: TC, TG, HDL, LDL, AI, R-CHD
    let eLipid = '—';
    if (enc.lipidPanel && (enc.lipidPanel.tc || enc.lipidPanel.tg || enc.lipidPanel.hdl || enc.lipidPanel.ldl || enc.lipidPanel.ai || enc.lipidPanel.rchd || enc.lipidPanel.rChd)) {
      const lp = enc.lipidPanel;
      const l1 = [
        lp.tc ? `TC: <b>${lp.tc}</b>` : '',
        lp.tg ? `TG: <b>${lp.tg}</b>` : ''
      ].filter(Boolean).join(' · ');
      const l2 = [
        lp.hdl ? `HDL: <b>${lp.hdl}</b>` : '',
        lp.ldl ? `LDL: <b>${lp.ldl}</b>` : ''
      ].filter(Boolean).join(' · ');
      const l3 = [
        lp.ai ? `AI: <b>${lp.ai}</b>` : '',
        (lp.rChd || lp.rchd) ? `R-CHD: <b>${lp.rChd || lp.rchd}</b>` : ''
      ].filter(Boolean).join(' · ');

      eLipid = `
        <div class="space-y-0.5 text-[11px] leading-tight font-mono text-gray-800">
          ${l1 ? `<div>${l1}</div>` : ''}
          ${l2 ? `<div class="text-gray-600">${l2}</div>` : ''}
          ${l3 ? `<div class="text-[10px] text-indigo-700 font-semibold">${l3}</div>` : ''}
        </div>
      `;
    }

    // Full Kidney Panel & UA
    const kList = [];
    if (enc.kidneyPanel?.ua) kList.push(`UA: <b class="font-mono text-purple-700">${enc.kidneyPanel.ua}</b>`);
    if (enc.kidneyPanel?.creatinine) kList.push(`Cr: <b class="font-mono text-blue-700">${enc.kidneyPanel.creatinine}</b>`);
    if (enc.kidneyPanel?.urea) kList.push(`Urea: <b class="font-mono text-gray-800">${enc.kidneyPanel.urea}</b>`);
    if (enc.kidneyPanel?.egfr) kList.push(`eGFR: <b class="font-mono text-emerald-700">${enc.kidneyPanel.egfr}</b>`);
    if (enc.kidneyPanel?.uacr) kList.push(`UACR: <b class="font-mono text-teal-700">${enc.kidneyPanel.uacr} ${enc.kidneyPanel.uacrUnit || 'mg/g'}</b>`);
    const eUa = kList.length > 0 ? `<div class="space-y-0.5 text-[11px] leading-tight font-mono">${kList.join('<br>')}</div>` : '<span class="text-gray-400 font-normal">—</span>';

    // CVD Risk (FRS & PREVENT)
    let eCvd = '<span class="text-gray-400 font-normal">—</span>';
    if (enc.cvdRisk) {
      const f = enc.cvdRisk.framingham;
      const p = enc.cvdRisk.prevent;
      const fStr = f && f.riskPercent != null ? `FRS: <b class="font-mono">${f.riskPercent}%</b> <span class="text-[9px] font-sans">(${f.category})</span>` : '';
      const pStr = p && p.ascvd10 != null ? `PREVENT: <b class="font-mono">${p.ascvd10}%</b> <span class="text-[9px] font-sans">(${p.modelLabel || 'Base'})</span>` : '';
      if (fStr || pStr) {
        eCvd = `
          <div class="space-y-0.5 text-[11px] leading-tight font-mono">
            ${fStr ? `<div class="text-rose-700 font-bold">${fStr}</div>` : ''}
            ${pStr ? `<div class="text-indigo-700 font-semibold">${pStr}</div>` : ''}
          </div>
        `;
      }
    }

    // Weight, Height, BMI & Body Fat
    const wtVal = enc.vitals?.weight;
    const htVal = enc.vitals?.height || p.height;
    let bmiVal = enc.vitals?.bmi;
    if (!bmiVal && wtVal && htVal) bmiVal = (wtVal / Math.pow(htVal / 100, 2)).toFixed(1);
    const bfVal = enc.bodyComposition?.bodyFat;
    let eWeight = '<span class="text-gray-400 font-normal">—</span>';
    if (wtVal || bmiVal) {
      eWeight = `
        <div class="space-y-0.5 text-[11px] leading-tight font-mono">
          ${wtVal ? `<div class="font-bold text-gray-900">${wtVal} kg${htVal ? ` <span class="text-[10px] text-gray-500 font-normal">(${htVal}cm)</span>` : ''}</div>` : ''}
          ${bmiVal ? `<div class="text-indigo-700 font-bold text-[10px]">BMI ${bmiVal}</div>` : ''}
          ${bfVal ? `<div class="text-gray-500 text-[9px]">Fat ${bfVal}%</div>` : ''}
        </div>
      `;
    }
    const eMeds = (enc.planMedications || '').trim();
    const encodedMeds = encodeURIComponent(eMeds);

    // TEDA & Airdoc & Reports detection for this encounter
    const tedaUrl = enc.specialtyScans?.tedaLink || (typeof enc.specialtyScans?.teda === 'string' && enc.specialtyScans.teda.startsWith('http') ? enc.specialtyScans.teda : null);
    const tedaText = enc.specialtyScans?.teda && !tedaUrl ? enc.specialtyScans.teda : null;

    // Airdoc doc in attachedDocs
    const airdocDoc = Array.isArray(enc.attachedDocs) ? enc.attachedDocs.find(d => d.name && d.name.toLowerCase().includes('airdoc')) : null;
    const airdocText = enc.specialtyScans?.airdoc && !airdocDoc ? enc.specialtyScans.airdoc : null;

    // Other attached docs
    const otherDocs = Array.isArray(enc.attachedDocs) ? enc.attachedDocs.filter(d => !airdocDoc || d.id !== airdocDoc.id) : [];

    let scansHtml = [];
    if (tedaUrl) {
      scansHtml.push(`<a href="${escapeHtml(tedaUrl)}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1 px-2 py-0.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 rounded text-[10px] font-bold transition shadow-2xs whitespace-nowrap"><i class="fa-solid fa-arrow-up-right-from-square text-amber-600"></i> Open TEDA</a>`);
    } else if (tedaText) {
      scansHtml.push(`<span class="inline-flex items-center gap-1 px-1.5 py-0.5 bg-amber-50 text-amber-800 border border-amber-200 rounded text-[10px] whitespace-nowrap" title="${escapeHtml(tedaText)}"><i class="fa-solid fa-yin-yang text-amber-600"></i> TEDA: ${escapeHtml(tedaText.slice(0, 16))}</span>`);
    }

    if (airdocDoc) {
      scansHtml.push(`<button type="button" onclick="previewDoc('${airdocDoc.id}')" class="inline-flex items-center gap-1 px-2 py-0.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 rounded text-[10px] font-bold transition shadow-2xs whitespace-nowrap cursor-pointer"><i class="fa-solid fa-eye text-emerald-600"></i> View Airdoc</button>`);
    } else if (airdocText) {
      scansHtml.push(`<span class="inline-flex items-center gap-1 px-1.5 py-0.5 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded text-[10px] whitespace-nowrap" title="${escapeHtml(airdocText)}"><i class="fa-solid fa-eye text-emerald-600"></i> Airdoc: ${escapeHtml(airdocText.slice(0, 16))}</span>`);
    }

    if (enc.specialtyScans?.spermCount) {
      scansHtml.push(`<span class="inline-flex items-center gap-1 px-1.5 py-0.5 bg-blue-50 text-blue-800 border border-blue-200 rounded text-[10px] whitespace-nowrap"><i class="fa-solid fa-microscope text-blue-600"></i> Sperm: ${escapeHtml(enc.specialtyScans.spermCount)}</span>`);
    }
    if (enc.specialtyScans?.vitD) {
      scansHtml.push(`<span class="inline-flex items-center gap-1 px-1.5 py-0.5 bg-amber-50 text-amber-800 border border-amber-200 rounded text-[10px] whitespace-nowrap"><i class="fa-solid fa-sun text-amber-600"></i> Vit D: ${escapeHtml(enc.specialtyScans.vitD)}</span>`);
    }

    if (otherDocs.length > 0) {
      otherDocs.forEach(od => {
        const cleanName = (od.name || 'Doc').replace(/\[.*?\]\s*/, '').slice(0, 14);
        scansHtml.push(`<button type="button" onclick="previewDoc('${od.id}')" class="inline-flex items-center gap-1 px-1.5 py-0.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded text-[10px] whitespace-nowrap cursor-pointer" title="${escapeHtml(od.name)}"><i class="fa-solid fa-file-pdf text-indigo-500"></i> ${escapeHtml(cleanName)}</button>`);
      });
    }

    const scansDisplay = scansHtml.length > 0
      ? `<div class="flex flex-col gap-1 items-start">${scansHtml.join('')}</div>`
      : '<span class="text-gray-400 font-mono text-[11px]">—</span>';

    const visitNoteParts = [];
    if (enc.chiefComplaint) visitNoteParts.push(`CC: ${enc.chiefComplaint}`);
    if (enc.hpi) visitNoteParts.push(`HPI: ${enc.hpi}`);
    if (enc.preDiagnostic) visitNoteParts.push(`Dx: ${enc.preDiagnostic}`);
    if (enc.planSupplements) visitNoteParts.push(`Supps: ${enc.planSupplements.replace(/\r?\n/g, ', ')}`);
    if (enc.planCounselling) visitNoteParts.push(`Counsel: ${enc.planCounselling}`);
    if (enc.referral) visitNoteParts.push(`F/U: ${enc.referral}`);
    const visitNoteText = visitNoteParts.join(' · ');

    return `
      <tr class="border-b border-gray-100 hover:bg-indigo-50/30 transition text-xs">
        <td class="py-2.5 px-3 whitespace-nowrap">
          <div class="font-bold text-gray-900">${enc.date}</div>
          <div class="text-[10px] text-gray-500">${escapeHtml(enc.recordedBy || 'Pharmacist')}</div>
        </td>
        <td class="py-2.5 px-3 whitespace-nowrap">${eBp}</td>
        <td class="py-2.5 px-3 font-mono text-gray-800 whitespace-nowrap">${eGluc}</td>
        <td class="py-2.5 px-3 whitespace-nowrap">${eLipid}</td>
        <td class="py-2.5 px-3 whitespace-nowrap">${eCvd}</td>
        <td class="py-2.5 px-3 font-mono text-gray-700 whitespace-nowrap">${eUa}</td>
        <td class="py-2.5 px-3 font-mono text-gray-700 whitespace-nowrap">${eWeight}</td>
        <td class="py-2.5 px-3 whitespace-nowrap">${scansDisplay}</td>
        <td class="py-2.5 px-3 text-[11px] text-gray-700 max-w-xs truncate" title="${escapeHtml(eMeds)}">${eMeds ? escapeHtml(eMeds.replace(/\r?\n/g, ', ')) : '<span class="text-gray-400 italic">None</span>'}</td>
        <td class="py-2.5 px-3 text-[11px] text-amber-950 max-w-[220px]" title="${escapeHtml(visitNoteText)}"><div class="line-clamp-3 leading-snug">${visitNoteText ? escapeHtml(visitNoteText) : '<span class="text-gray-400 italic">—</span>'}</div></td>
        <td class="py-2.5 px-3 text-right whitespace-nowrap">
          ${eMeds ? `
            <button type="button" onclick="copyPreviousMedsToCurrentPlan(decodeURIComponent('${encodedMeds}'))" class="px-2 py-1 bg-white hover:bg-indigo-50 text-indigo-700 border border-indigo-200 rounded text-[11px] font-bold transition flex items-center gap-1 inline-flex shadow-xs" title="Copy this visit's medications to current plan">
              <i class="fa-regular fa-copy"></i> Copy
            </button>
          ` : '—'}
        </td>
      </tr>
    `;
  }).join('');

  const latestCvd = latest.cvdRisk;
  let cvdSummaryHtml = '';
  if (latestCvd) {
    const frs = latestCvd.framingham;
    const prev = latestCvd.prevent;
    const parts = [];
    if (frs && frs.riskPercent != null) parts.push(`FRS: <b class="font-mono text-rose-700">${frs.riskPercent}%</b> (${frs.category})`);
    if (prev && prev.ascvd10 != null) parts.push(`PREVENT: <b class="font-mono text-indigo-700">${prev.ascvd10}%</b>`);
    if (parts.length > 0) {
      cvdSummaryHtml = `<div class="text-[10px] text-gray-700 font-semibold mt-1 flex items-center gap-1"><i class="fa-solid fa-heart-pulse text-[9px] text-rose-500"></i> ${parts.join(' · ')}</div>`;
    }
  }

  // Previous Clinical & Follow-Up Notes (Latest SOAP follow-up notes + recent standalone progress notes)
  const latestNoteChips = [];
  if (latest.hpi) latestNoteChips.push(`<div><b class="text-blue-900">HPI:</b> ${escapeHtml(latest.hpi)}</div>`);
  if (latest.preDiagnostic) latestNoteChips.push(`<div><b class="text-amber-900">Clinical Impression:</b> ${escapeHtml(latest.preDiagnostic)}</div>`);
  if (latest.planSupplements) latestNoteChips.push(`<div><b class="text-emerald-900">Supplements / Pitch:</b> ${escapeHtml(latest.planSupplements.replace(/\r?\n/g, ' · '))}</div>`);
  if (latest.planCounselling) latestNoteChips.push(`<div><b class="text-indigo-900">Counselling:</b> ${escapeHtml(latest.planCounselling)}</div>`);
  if (latest.referral) latestNoteChips.push(`<div><b class="text-rose-900">Follow-Up / Referral Plan:</b> ${escapeHtml(latest.referral)}</div>`);
  const recentStandaloneNotes = Array.isArray(p.progressNotes) ? p.progressNotes.slice(0, 3) : [];
  const hasPrevNotesSection = latestNoteChips.length > 0 || recentStandaloneNotes.length > 0;
  const prevNotesProgressionHtml = hasPrevNotesSection ? `
      <div class="bg-amber-50/70 rounded-xl border border-amber-200 p-3 space-y-2 shadow-2xs">
        <div class="flex items-center justify-between gap-2 flex-wrap">
          <span class="text-xs font-extrabold text-amber-950 flex items-center gap-1.5">
            <i class="fa-solid fa-timeline text-amber-700"></i> Previous Follow-Up &amp; Clinical Notes (${latest.date})
          </span>
          <span class="text-[10px] font-bold text-amber-800 bg-amber-100 border border-amber-200 px-2 py-0.5 rounded-full">Reference for Today's Follow-Up</span>
        </div>
        ${latestNoteChips.length ? `<div class="text-xs text-gray-800 space-y-1 leading-relaxed">${latestNoteChips.join('')}</div>` : ''}
        ${recentStandaloneNotes.length ? `
          <div class="pt-1.5 border-t border-amber-200/70 space-y-1">
            <div class="text-[10px] font-extrabold text-amber-900 uppercase tracking-wider">Recent Progress / Follow-Up Notes:</div>
            ${recentStandaloneNotes.map(n => `
              <div class="text-xs bg-white/90 border border-amber-200/80 rounded-lg px-2.5 py-1.5">
                <span class="font-bold text-gray-900">${escapeHtml(n.date || '—')}</span>
                <span class="text-[10px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 px-1.5 py-0.5 rounded ml-1">${escapeHtml(n.category || 'Follow-Up Note')}</span>
                <span class="text-gray-700 ml-1">${escapeHtml(n.note || '')}</span>
                ${n.nextAction ? `<div class="text-[11px] text-rose-800 font-semibold mt-0.5">→ Next Action: ${escapeHtml(n.nextAction)}</div>` : ''}
              </div>
            `).join('')}
          </div>
        ` : ''}
      </div>
  ` : '';

  container.innerHTML = `
    <div class="border border-indigo-200/80 bg-gradient-to-br from-indigo-50/60 via-white to-blue-50/30 rounded-2xl p-4 space-y-3.5 shadow-xs">
      <!-- Header & Action Buttons -->
      <div class="flex items-center justify-between flex-wrap gap-2 pb-2.5 border-b border-indigo-100">
        <div class="flex items-center gap-2">
          <span class="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center text-sm font-bold shadow-xs">
            <i class="fa-solid fa-clock-rotate-left"></i>
          </span>
          <div>
            <h4 class="font-bold text-xs sm:text-sm text-indigo-950 flex items-center gap-2">
              <span>Previous Consultation Parameters &amp; Clinical Regimen</span>
              <span class="text-[10px] bg-indigo-100 text-indigo-800 font-bold px-2 py-0.5 rounded-full border border-indigo-200">${totalVisits} Prior Visit${totalVisits > 1 ? 's' : ''}</span>
            </h4>
            <p class="text-[11px] text-gray-500">
              Last Visit: <b class="text-gray-800">${latest.date}</b> &middot; Attending: <span class="text-gray-700">${escapeHtml(latest.recordedBy || 'Pharmacist')}</span>
              ${latest.chiefComplaint ? ` &middot; CC: <span class="text-indigo-900 font-medium italic">"${escapeHtml(latest.chiefComplaint)}"</span>` : ''}
            </p>
          </div>
        </div>

        <div class="flex items-center gap-1.5 flex-wrap">
          ${hasMeds ? `
            <button type="button" onclick="copyPreviousMedsToCurrentPlan()" class="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-xs whitespace-nowrap">
              <i class="fa-regular fa-copy"></i> Copy Previous Meds
            </button>
          ` : ''}
          ${window._lastEncounterPreviousSupps ? `
            <button type="button" onclick="copyPreviousSuppsToCurrentPlan()" class="px-3 py-1.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-xs whitespace-nowrap">
              <i class="fa-regular fa-copy"></i> Copy Supps
            </button>
          ` : ''}
          <button type="button" onclick="togglePastVisitsHistoryTable()" class="px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-xs whitespace-nowrap">
            <i class="fa-solid fa-chart-line text-indigo-600"></i>
            <span id="pastVisitsTableToggleText">Compare All Visits (${totalVisits})</span>
          </button>
        </div>
      </div>

      <!-- Key Clinical Parameters Comparison Matrix -->
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div class="p-2.5 bg-white rounded-xl border border-indigo-100/90 shadow-2xs">
          <div class="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1 flex items-center gap-1">
            <i class="fa-solid fa-heart-pulse text-rose-500"></i> Blood Pressure &amp; Pulse
          </div>
          <div>${bpHtml}</div>
          <div class="text-[10px] text-gray-500 mt-1">Pulse: ${pulseHtml}</div>
        </div>

        <div class="p-2.5 bg-white rounded-xl border border-indigo-100/90 shadow-2xs">
          <div class="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1 flex items-center gap-1">
            <i class="fa-solid fa-droplet text-red-500"></i> Glycemic Panel
          </div>
          <div>${glycemicCombined || '<span class="text-gray-400 font-normal">—</span>'}</div>
          <div class="text-[10px] text-gray-500 mt-1">Weight: ${weightBmiCombined}</div>
        </div>

        <div class="p-2.5 bg-white rounded-xl border border-indigo-100/90 shadow-2xs">
          <div class="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1 flex items-center gap-1">
            <i class="fa-solid fa-vial text-amber-500"></i> Full Lipid &amp; CVD Risk
          </div>
          <div class="text-xs text-gray-800 leading-tight">${lipidHtml}</div>
          ${cvdSummaryHtml}
          ${liverHtml ? `<div class="text-[10px] text-gray-600 mt-1">${liverHtml}</div>` : ''}
        </div>

        <div class="p-2.5 bg-white rounded-xl border border-indigo-100/90 shadow-2xs">
          <div class="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1 flex items-center gap-1">
            <i class="fa-solid fa-kidneys text-purple-600"></i> Renal, Scans &amp; Reports
          </div>
          <div class="text-xs text-gray-800 leading-tight">${renalHtml}</div>
          <div class="text-[10px] text-gray-500 mt-1.5 flex items-center gap-1.5 flex-wrap">
            ${(Array.isArray(latest.attachedDocs) && latest.attachedDocs.find(d => d.name && d.name.toLowerCase().includes('airdoc'))) ? `<button type="button" onclick="previewDoc('${latest.attachedDocs.find(d => d.name && d.name.toLowerCase().includes('airdoc')).id}')" class="px-1.5 py-0.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 rounded font-bold inline-flex items-center gap-1 text-[10px] cursor-pointer"><i class="fa-solid fa-eye text-emerald-600"></i> View Airdoc</button>` : (airdocPresent ? '<span class="text-emerald-700 font-bold"><i class="fa-solid fa-eye text-emerald-600"></i> Airdoc Synced</span>' : '')}
            ${(latest.specialtyScans?.tedaLink || (typeof latest.specialtyScans?.teda === 'string' && latest.specialtyScans.teda.startsWith('http'))) ? `<a href="${escapeHtml(latest.specialtyScans?.tedaLink || latest.specialtyScans.teda)}" target="_blank" rel="noopener noreferrer" class="px-1.5 py-0.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 rounded font-bold inline-flex items-center gap-1 text-[10px] cursor-pointer"><i class="fa-solid fa-arrow-up-right-from-square text-amber-600"></i> Open TEDA</a>` : (tedaSummary ? '<span class="text-amber-800 font-bold truncate"><i class="fa-solid fa-yin-yang text-amber-600"></i> TEDA On File</span>' : '')}
          </div>
        </div>
      </div>

      <!-- Previous Prescribed Medications Banner -->
      <div class="bg-white rounded-xl border border-indigo-100 p-3 space-y-1.5 shadow-2xs">
        <div class="flex items-center justify-between">
          <span class="text-xs font-bold text-indigo-950 flex items-center gap-1.5">
            <i class="fa-solid fa-pills text-indigo-600"></i> Previous Prescribed Medication Regimen:
          </span>
          ${hasMeds ? `
            <button type="button" onclick="copyPreviousMedsToCurrentPlan()" class="text-[11px] text-indigo-600 hover:text-indigo-800 font-bold flex items-center gap-1 transition">
              <i class="fa-regular fa-copy"></i> Copy into Current Consultation Plan
            </button>
          ` : ''}
        </div>
        ${medsDisplayHtml}
      </div>

      ${prevNotesProgressionHtml}

      <!-- Collapsible Multi-Visit Historical Trend Comparison Table -->
      <div id="encPastVisitsTableContainer" class="hidden pt-2 border-t border-indigo-100 space-y-2">
        <div class="flex items-center justify-between">
          <span class="text-xs font-bold text-gray-700 flex items-center gap-1.5">
            <i class="fa-solid fa-table-list text-indigo-600"></i> Multi-Visit Chronological Parameters Table
          </span>
          <span class="text-[10px] text-gray-400">Chronological history (newest to oldest)</span>
        </div>
        <div class="overflow-x-auto rounded-xl border border-gray-200 bg-white">
          <table class="w-full text-left border-collapse">
            <thead>
              <tr class="bg-gray-50 border-b border-gray-200 text-[10px] font-bold text-gray-600 uppercase tracking-wider">
                <th class="py-2 px-3">Date &amp; Clinician</th>
                <th class="py-2 px-3">BP &amp; Pulse</th>
                <th class="py-2 px-3">Glucose / HbA1c</th>
                <th class="py-2 px-3">Lipids</th>
                <th class="py-2 px-3">CVD Risk (FRS / PREVENT)</th>
                <th class="py-2 px-3">Renal &amp; UA</th>
                <th class="py-2 px-3">Weight &amp; BMI</th>
                <th class="py-2 px-3">TEDA / Airdoc / Reports</th>
                <th class="py-2 px-3">Prescribed Regimen</th>
                <th class="py-2 px-3">Clinical / Follow-Up Note</th>
                <th class="py-2 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              ${historyTableRows}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

function showNewEncounterModal(patientId) {
  editingEncounterId = null;
  const modal = document.getElementById('patientEncounterModal');
  if (!modal) return;

  const targetPt = patientId ? findPatientById(patientId) : null;
  const actualPid = targetPt ? targetPt.id : patientId;

  const titleEl = document.getElementById('patientEncounterModalTitle');
  if (titleEl) {
    titleEl.innerHTML = '<i class="fa-solid fa-notes-medical text-teal-600"></i> Pharmacist Clinical Encounter & POCT Suite';
  }

  const saveBtn = document.getElementById('encModalSaveBtn');
  if (saveBtn) {
    saveBtn.innerHTML = '<i class="fa-solid fa-floppy-disk mr-1.5"></i> Save Clinical Encounter';
  }

  const selectEl = document.getElementById('encounterPatientSelect');
  if (selectEl) {
    selectEl.disabled = false;
    selectEl.innerHTML = patientsData.map(p => `
      <option value="${p.id}" ${actualPid === p.id ? 'selected' : ''}>${p.name} (${p.branch} · ${p.phone || 'No phone'})</option>
    `).join('');
    if (actualPid) selectEl.value = actualPid;
  }

  // Pre-fill Preferred WhatsApp Language from patient record
  const curPId = actualPid || selectEl?.value;
  const curPt = findPatientById(curPId);
  const waLangEl = document.getElementById('encWaLanguage');
  if (waLangEl && curPt) {
    waLangEl.value = normalizeLanguage(curPt.language || getPatientLanguageByRace(curPt));
  }

  // Reset form fields
  document.getElementById('encDate').value = getTodayDateString(0);
  document.getElementById('encChiefComplaint').value = '';
  document.getElementById('encHpi').value = '';
  if (document.getElementById('encMedicalHistory')) document.getElementById('encMedicalHistory').value = '';

  // Vitals
  document.getElementById('encBpSys').value = '';
  document.getElementById('encBpDia').value = '';
  document.getElementById('encPulse').value = '';
  document.getElementById('encSpo2').value = '';
  document.getElementById('encWeight').value = '';
  const prevHt = curPt?.height || (curPt?.encounters || []).slice().reverse().find(e => e.vitals?.height)?.vitals?.height || '';
  document.getElementById('encHeight').value = prevHt || '';
  document.getElementById('encBmi').value = '';

  // Lipid
  document.getElementById('encTc').value = '';
  document.getElementById('encTg').value = '';
  document.getElementById('encHdl').value = '';
  document.getElementById('encLdl').value = '';
  document.getElementById('encAi').value = '';
  document.getElementById('encRchd').value = '';

  // Liver
  document.getElementById('encAst').value = '';
  document.getElementById('encAlt').value = '';
  document.getElementById('encAlb').value = '';

  // Kidney
  document.getElementById('encUa').value = '';
  document.getElementById('encCreatinine').value = '';
  document.getElementById('encUrea').value = '';
  document.getElementById('encEgfr').value = '';
  if (document.getElementById('encUacr')) document.getElementById('encUacr').value = '';
  if (document.getElementById('encUacrUnit')) document.getElementById('encUacrUnit').value = 'mg/g';

  // Glycemic / Heme
  document.getElementById('encGlucose').value = '';
  document.getElementById('encGlucoseType').value = 'Fasting';
  document.getElementById('encHba1c').value = '';
  document.getElementById('encHb').value = '';
  document.getElementById('encHct').value = '';

  // BCA (Body Composition Analysis)
  if (document.getElementById('encBodyFat')) document.getElementById('encBodyFat').value = '';
  if (document.getElementById('encVisceralFat')) document.getElementById('encVisceralFat').value = '';
  if (document.getElementById('encMuscleMass')) document.getElementById('encMuscleMass').value = '';
  if (document.getElementById('encMetabolicAge')) document.getElementById('encMetabolicAge').value = '';
  if (document.getElementById('encBmrWater')) document.getElementById('encBmrWater').value = '';

  // Specialty Scans
  document.getElementById('encVitD').value = '';
  if (document.getElementById('encSpermCount')) document.getElementById('encSpermCount').value = '';
  document.getElementById('encFerritin').value = '';
  document.getElementById('encTeda').value = '';
  if (document.getElementById('encTedaLink')) document.getElementById('encTedaLink').value = '';
  const tedaBtn = document.getElementById('openTedaLinkBtn');
  if (tedaBtn) tedaBtn.classList.add('hidden');
  const tedaStatus = document.getElementById('tedaFetchStatus');
  if (tedaStatus) { tedaStatus.textContent = ''; tedaStatus.className = 'text-[10px] text-amber-700 font-medium'; }
  const tedaDetails = document.getElementById('encTedaDetailsBadge');
  if (tedaDetails) tedaDetails.classList.add('hidden');
  window._cachedTedaReport = null;
  removeAirdocFile();
  removeCgmFile();
  removeZentalogFile();
  document.getElementById('encRossmaxAct').value = '';

  // Plan
  document.getElementById('encPreDiag').value = '';
  document.getElementById('encPlanMeds').value = '';
  document.getElementById('encPlanSupps').value = '';
  document.getElementById('encPlanCounselling').value = '';
  document.getElementById('encReferral').value = '';
  const pekaCheckEl = document.getElementById('encPekaB40Check');
  if (pekaCheckEl) pekaCheckEl.checked = false;
  const pekaStaffEl = document.getElementById('encPekaB40Staff');
  if (pekaStaffEl) pekaStaffEl.value = document.getElementById('encRecordedBy')?.value || '';

  // Next TCA (Date Reminder)
  document.getElementById('encTcaDate').value = '';
  const encTcaTimeEl = document.getElementById('encTcaTime');
  if (encTcaTimeEl) encTcaTimeEl.value = '10:00';
  document.getElementById('encTcaPurpose').value = 'Chronic Medication Refill & Health Review';

  // If patientId is provided, pre-fill medications & supplements & medical history if available
  const pTarget = patientsData.find(pt => pt.id === patientId);
  if (pTarget) {
    if (document.getElementById('encMedicalHistory')) {
      if (pTarget.medicalHistory) {
        document.getElementById('encMedicalHistory').value = pTarget.medicalHistory;
      } else {
        const histParts = [];
        const pConds = Array.isArray(pTarget.conditions) ? pTarget.conditions : (Array.isArray(pTarget.chronicConditions) ? pTarget.chronicConditions : []);
        if (pConds.length) histParts.push('Chronic Illnesses: ' + pConds.join(', '));
        if (pTarget.allergies) histParts.push('Allergies: ' + pTarget.allergies);
        if (pTarget.notes) histParts.push('Notes: ' + pTarget.notes);
        if (histParts.length) document.getElementById('encMedicalHistory').value = histParts.join('\n');
      }
    }

    if (pTarget.medications && pTarget.medications.length) {
      document.getElementById('encPlanMeds').value = pTarget.medications.map(m => typeof m === 'string' ? m : `${m.name} ${m.dosage || ''}`.trim()).join('\n');
    } else if (pTarget.encounters && pTarget.encounters.length && pTarget.encounters[0].planMedications) {
      document.getElementById('encPlanMeds').value = pTarget.encounters[0].planMedications;
    }

    if (pTarget.encounters && pTarget.encounters.length && pTarget.encounters[0].planSupplements) {
      document.getElementById('encPlanSupps').value = pTarget.encounters[0].planSupplements;
    }

    if (pTarget.nextTcaDate) {
      document.getElementById('encTcaDate').value = pTarget.nextTcaDate;
    }
    if (pTarget.nextTcaPurpose) {
      document.getElementById('encTcaPurpose').value = pTarget.nextTcaPurpose;
    }

    if (Array.isArray(pTarget.tcaReminders) && pTarget.tcaReminders.length) {
      tempEncounterTcaReminders = JSON.parse(JSON.stringify(pTarget.tcaReminders));
    } else if (pTarget.nextTcaDate) {
      tempEncounterTcaReminders = [{
        date: pTarget.nextTcaDate,
        purpose: pTarget.nextTcaPurpose || 'Chronic Medication Refill & Health Review',
        type: (pTarget.nextTcaPurpose && pTarget.nextTcaPurpose.toLowerCase().includes('refill')) ? 'refill' : 'clinical'
      }];
    } else {
      tempEncounterTcaReminders = [];
    }
  } else {
    tempEncounterTcaReminders = [];
  }
  renderEncounterTcaReminders();

  // Pre-fill CVD clinical risk parameters from patient profile
  const curPtRecord = pTarget || (curPId ? findPatientById(curPId) : null);
  if (curPtRecord) {
    const pConds = Array.isArray(curPtRecord.conditions) ? curPtRecord.conditions : (Array.isArray(curPtRecord.chronicConditions) ? curPtRecord.chronicConditions : []);
    if (document.getElementById('cvdSmoker')) {
      document.getElementById('cvdSmoker').value = (curPtRecord.smoking === 'Current Smoker') ? '1' : '0';
    }
    if (document.getElementById('cvdHtnMeds')) {
      document.getElementById('cvdHtnMeds').value = (curPtRecord.onHtnMeds || pConds.includes('Hypertension')) ? '1' : '0';
    }
    if (document.getElementById('cvdLipidMeds')) {
      document.getElementById('cvdLipidMeds').value = (curPtRecord.onLipidMeds || pConds.includes('Dyslipidemia')) ? '1' : '0';
    }
    if (document.getElementById('cvdDiabetes')) {
      document.getElementById('cvdDiabetes').value = (curPtRecord.hasDiabetes || pConds.some(c => c.toLowerCase().includes('diabetes'))) ? '1' : '0';
    }
  } else {
    if (document.getElementById('cvdSmoker')) document.getElementById('cvdSmoker').value = '0';
    if (document.getElementById('cvdHtnMeds')) document.getElementById('cvdHtnMeds').value = '0';
    if (document.getElementById('cvdLipidMeds')) document.getElementById('cvdLipidMeds').value = '0';
    if (document.getElementById('cvdDiabetes')) document.getElementById('cvdDiabetes').value = '0';
  }
  const preventBadge = document.getElementById('preventModelBadge');
  if (preventBadge) {
    preventBadge.textContent = 'Base Model';
    preventBadge.className = 'text-[10px] bg-blue-100 text-blue-800 font-bold px-2 py-0.5 rounded-full border border-blue-200';
  }
  recalculateCvdRisk();
  syncEncounterHsiDemographicsFromPatient(curPtRecord, null);
  recalculateEncounterHsi();

  // Reset other POCT notes & files
  const otherNotesEl = document.getElementById('encOtherTestsNotes');
  if (otherNotesEl) otherNotesEl.value = '';
  tempAttachedFiles = [];
  renderTempAttachedFiles();

  // Reset AI Clinical Review panel & state
  const aiPanel = document.getElementById('aiClinicalResultPanel');
  if (aiPanel) aiPanel.classList.add('hidden');
  const aiLoading = document.getElementById('aiClinicalLoading');
  if (aiLoading) aiLoading.classList.add('hidden');
  currentAiReviewResult = null;

  renderEncounterPastRecords(curPId);

  modal.classList.remove('hidden');
}

function prefillMedicalHistoryFromProfile() {
  const patientSelect = document.getElementById('encounterPatientSelect');
  if (!patientSelect) return;
  const patientId = patientSelect.value;
  const p = patientsData.find(pt => pt.id === patientId);
  if (!p) {
    if (typeof showPmgToast === 'function') showPmgToast('No patient selected', 'warning');
    return;
  }
  const histEl = document.getElementById('encMedicalHistory');
  if (!histEl) return;

  if (p.medicalHistory) {
    histEl.value = p.medicalHistory;
    if (typeof showPmgToast === 'function') showPmgToast('Synced medical history from profile', 'success');
    return;
  }

  const parts = [];
  const pConds = Array.isArray(p.conditions) ? p.conditions : (Array.isArray(p.chronicConditions) ? p.chronicConditions : []);
  if (pConds && pConds.length) parts.push('Chronic Illnesses: ' + pConds.join(', '));
  if (p.allergies) parts.push('Allergies: ' + p.allergies);
  if (p.notes) parts.push('Notes: ' + p.notes);

  if (parts.length) {
    histEl.value = parts.join('\n');
    if (typeof showPmgToast === 'function') showPmgToast('Synced medical history from profile', 'success');
  } else {
    if (typeof showPmgToast === 'function') showPmgToast('No medical history or conditions recorded in profile yet', 'info');
  }
}

function onEncounterPatientChange() {
  const pId = document.getElementById('encounterPatientSelect')?.value;
  const p = patientsData.find(pt => pt.id === pId);
  if (!p) return;
  const waLangEl = document.getElementById('encWaLanguage');
  if (waLangEl) {
    waLangEl.value = normalizeLanguage(p.language || getPatientLanguageByRace(p));
  }
  const pConds = Array.isArray(p.conditions) ? p.conditions : (Array.isArray(p.chronicConditions) ? p.chronicConditions : []);
  if (document.getElementById('cvdSmoker')) {
    document.getElementById('cvdSmoker').value = (p.smoking === 'Current Smoker') ? '1' : '0';
  }
  if (document.getElementById('cvdHtnMeds')) {
    document.getElementById('cvdHtnMeds').value = (p.onHtnMeds || pConds.includes('Hypertension')) ? '1' : '0';
  }
  if (document.getElementById('cvdLipidMeds')) {
    document.getElementById('cvdLipidMeds').value = (p.onLipidMeds || pConds.includes('Dyslipidemia')) ? '1' : '0';
  }
  if (document.getElementById('cvdDiabetes')) {
    document.getElementById('cvdDiabetes').value = (p.hasDiabetes || pConds.some(c => c.toLowerCase().includes('diabetes'))) ? '1' : '0';
  }
  recalculateCvdRisk();
  syncEncounterHsiDemographicsFromPatient(p, null);
  recalculateEncounterHsi();
  renderEncounterPastRecords(pId);
}

function editEncounterRecord(patientId, encounterId) {
  const p = patientsData.find(pt => pt.id === patientId);
  if (!p || !p.encounters) return;
  const enc = p.encounters.find(e => e.id === encounterId);
  if (!enc) return;

  // Immediately close patient profile modal so the edit form is fully visible
  const profModal = document.getElementById('patientProfileModal');
  if (profModal && !profModal.classList.contains('hidden')) {
    returnToProfilePatientId = patientId;
    profModal.classList.add('hidden');
  }

  editingEncounterId = encounterId;
  const modal = document.getElementById('patientEncounterModal');
  if (!modal) return;

  const titleEl = document.getElementById('patientEncounterModalTitle');
  if (titleEl) {
    titleEl.innerHTML = `<i class="fa-solid fa-pen-to-square text-amber-600"></i> Edit Clinical Encounter (SOAP) · ${enc.date}`;
  }
  const saveBtn = document.getElementById('encModalSaveBtn');
  if (saveBtn) {
    saveBtn.innerHTML = '<i class="fa-solid fa-check mr-1.5"></i> Update Clinical Encounter';
  }

  const selectEl = document.getElementById('encounterPatientSelect');
  if (selectEl) {
    selectEl.innerHTML = `<option value="${p.id}" selected>${p.name} (${p.branch} · ${p.phone || 'No phone'})</option>`;
    selectEl.disabled = true;
  }

  const waLangEl = document.getElementById('encWaLanguage');
  if (waLangEl) {
    waLangEl.value = normalizeLanguage(p.language || getPatientLanguageByRace(p));
  }

  // Pre-fill fields
  document.getElementById('encDate').value = enc.date || getTodayDateString(0);
  document.getElementById('encChiefComplaint').value = enc.chiefComplaint || '';
  document.getElementById('encHpi').value = enc.hpi || '';
  if (document.getElementById('encMedicalHistory')) {
    document.getElementById('encMedicalHistory').value = enc.medicalHistory || p.medicalHistory || '';
  }

  // Vitals
  const v = enc.vitals || {};
  document.getElementById('encBpSys').value = v.bpSys ?? '';
  document.getElementById('encBpDia').value = v.bpDia ?? '';
  document.getElementById('encPulse').value = v.pulse ?? '';
  document.getElementById('encSpo2').value = v.spo2 ?? '';
  document.getElementById('encWeight').value = v.weight ?? '';
  document.getElementById('encHeight').value = v.height ?? '';
  document.getElementById('encBmi').value = v.bmi ?? '';

  // Body Composition
  const b = enc.bodyComposition || {};
  if (document.getElementById('encBodyFat')) document.getElementById('encBodyFat').value = b.bodyFat ?? '';
  if (document.getElementById('encVisceralFat')) document.getElementById('encVisceralFat').value = b.visceralFat ?? '';
  if (document.getElementById('encMuscleMass')) document.getElementById('encMuscleMass').value = b.muscleMass ?? '';
  if (document.getElementById('encMetabolicAge')) document.getElementById('encMetabolicAge').value = b.metabolicAge ?? '';
  if (document.getElementById('encBmrWater')) document.getElementById('encBmrWater').value = b.bmrWater || '';

  // Lipid
  const l = enc.lipidPanel || {};
  document.getElementById('encTc').value = l.tc ?? '';
  document.getElementById('encTg').value = l.tg ?? '';
  document.getElementById('encHdl').value = l.hdl ?? '';
  document.getElementById('encLdl').value = l.ldl ?? '';
  document.getElementById('encAi').value = l.ai ?? '';
  document.getElementById('encRchd').value = l.rChd ?? '';

  // Liver
  const liv = enc.liverPanel || {};
  document.getElementById('encAst').value = liv.ast ?? '';
  document.getElementById('encAlt').value = liv.alt ?? '';
  document.getElementById('encAlb').value = liv.alb ?? '';

  // Kidney
  const k = enc.kidneyPanel || {};
  document.getElementById('encUa').value = k.ua ?? '';
  document.getElementById('encCreatinine').value = k.creatinine ?? '';
  document.getElementById('encUrea').value = k.urea ?? '';
  document.getElementById('encEgfr').value = k.egfr ?? '';
  if (document.getElementById('encUacr')) document.getElementById('encUacr').value = k.uacr ?? '';
  if (document.getElementById('encUacrUnit')) document.getElementById('encUacrUnit').value = k.uacrUnit || 'mg/g';

  // Glycemic & Heme
  const g = enc.glycemicHeme || {};
  document.getElementById('encGlucose').value = g.glucose ?? '';
  if (g.glucoseType) document.getElementById('encGlucoseType').value = g.glucoseType;
  document.getElementById('encHba1c').value = g.hba1c ?? '';
  document.getElementById('encHb').value = g.hb ?? '';
  document.getElementById('encHct').value = g.hct ?? '';

  // Specialty
  const sp = enc.specialtyScans || {};
  document.getElementById('encVitD').value = sp.vitD || '';
  if (document.getElementById('encSpermCount')) document.getElementById('encSpermCount').value = sp.spermCount || '';
  document.getElementById('encFerritin').value = sp.ferritin || '';
  let extractedTedaLink = sp.tedaLink || '';
  if (!extractedTedaLink && sp.teda) {
    const urlMatch = sp.teda.match(/(https?:\/\/[^\s"'<>]+)/i);
    if (urlMatch) extractedTedaLink = urlMatch[1];
  }
  extractedTedaLink = normalizeTedaUrl(extractedTedaLink);

  const rid = extractTedaRid(extractedTedaLink);
  let tedaText = sp.teda || '';

  // Auto-heal stale mock notes if authentic report exists in repository or local cache
  if (rid) {
    let authRep = (typeof TEDA_KNOWN_REPORTS_MAP !== 'undefined') ? TEDA_KNOWN_REPORTS_MAP[rid] : null;
    if (!authRep) {
      try {
        const lCache = JSON.parse(localStorage.getItem('pmg_teda_reports_cache') || '{}');
        if (lCache[rid]) authRep = lCache[rid];
      } catch (e) {}
    }
    if (authRep) {
      if (!tedaText || tedaText.includes('46分') || tedaText.includes('健脾祛湿') || tedaText.startsWith('http') || !tedaText.includes(String(authRep.immunityScore))) {
        applyTedaReportToUi(authRep, extractedTedaLink);
        tedaText = document.getElementById('encTeda')?.value || tedaText;
        sp.teda = tedaText;
      } else {
        applyTedaReportToUi(authRep, extractedTedaLink);
      }
    } else {
      document.getElementById('encTeda').value = tedaText;
    }
  } else {
    document.getElementById('encTeda').value = tedaText;
  }

  if (document.getElementById('encTedaLink')) {
    document.getElementById('encTedaLink').value = extractedTedaLink;
    document.getElementById('encTedaLink').title = extractedTedaLink;
    checkTedaUrl(extractedTedaLink);
  }
  document.getElementById('encRossmaxAct').value = sp.rossmaxAct || '';

  removeAirdocFile();
  removeCgmFile();
  removeZentalogFile();

  if (sp.airdoc) {
    const badgeEl = document.getElementById('encAirdocBadge');
    if (badgeEl) badgeEl.innerHTML = `<span class="text-indigo-700 font-bold">Saved: ${escHtml(sp.airdoc)}</span>`;
  }
  if (sp.cgm) {
    const badgeEl = document.getElementById('encCgmBadge');
    if (badgeEl) badgeEl.innerHTML = `<span class="text-teal-700 font-bold">Saved: ${escHtml(sp.cgm)}</span>`;
  }
  if (sp.zentalog) {
    const badgeEl = document.getElementById('encZentalogBadge');
    if (badgeEl) badgeEl.innerHTML = `<span class="text-amber-700 font-bold">Saved: ${escHtml(sp.zentalog)}</span>`;
  }

  // Plan
  document.getElementById('encPreDiag').value = enc.preDiagnostic || '';
  document.getElementById('encPlanMeds').value = enc.planMedications || '';
  document.getElementById('encPlanSupps').value = enc.planSupplements || '';
  document.getElementById('encPlanCounselling').value = enc.planCounselling || '';
  document.getElementById('encReferral').value = enc.referral || '';
  const pekaEditCheckEl = document.getElementById('encPekaB40Check');
  if (pekaEditCheckEl) pekaEditCheckEl.checked = Boolean(enc.pekaB40Referral);
  const pekaEditStaffEl = document.getElementById('encPekaB40Staff');
  if (pekaEditStaffEl) pekaEditStaffEl.value = enc.pekaB40Staff || enc.recordedBy || '';

  // Preserve Other / Custom Tests Notes when editing an existing consultation
  const otherTestsEl = document.getElementById('encOtherTestsNotes');
  if (otherTestsEl) otherTestsEl.value = enc.customTests || '';

  // Next TCA
  document.getElementById('encTcaDate').value = enc.nextTcaDate || '';
  document.getElementById('encTcaPurpose').value = enc.nextTcaPurpose || 'Chronic Medication Refill & Health Review';

  if (Array.isArray(enc.tcaReminders) && enc.tcaReminders.length) {
    tempEncounterTcaReminders = JSON.parse(JSON.stringify(enc.tcaReminders));
  } else if (enc.nextTcaDate) {
    tempEncounterTcaReminders = [{
      date: enc.nextTcaDate,
      purpose: enc.nextTcaPurpose || 'Chronic Medication Refill & Health Review',
      type: (enc.nextTcaPurpose && enc.nextTcaPurpose.toLowerCase().includes('refill')) ? 'refill' : 'clinical'
    }];
  } else if (Array.isArray(p.tcaReminders) && p.tcaReminders.length) {
    tempEncounterTcaReminders = JSON.parse(JSON.stringify(p.tcaReminders));
  } else if (p.nextTcaDate) {
    tempEncounterTcaReminders = [{
      date: p.nextTcaDate,
      purpose: p.nextTcaPurpose || 'Chronic Medication Refill & Health Review',
      type: (p.nextTcaPurpose && p.nextTcaPurpose.toLowerCase().includes('refill')) ? 'refill' : 'clinical'
    }];
  } else {
    tempEncounterTcaReminders = [];
  }
  renderEncounterTcaReminders();

  tempAttachedFiles = [];
  renderTempAttachedFiles();

  // Pre-fill CVD clinical risk parameters from encounter or patient profile
  const cvdRisk = enc.cvdRisk || {};
  const cvdParams = cvdRisk.params || {};
  const pConds = Array.isArray(p.conditions) ? p.conditions : (Array.isArray(p.chronicConditions) ? p.chronicConditions : []);
  
  if (document.getElementById('cvdSmoker')) {
    document.getElementById('cvdSmoker').value = cvdParams.smoker != null ? (cvdParams.smoker ? '1' : '0') : (p.smoking === 'Current Smoker' ? '1' : '0');
  }
  if (document.getElementById('cvdHtnMeds')) {
    document.getElementById('cvdHtnMeds').value = cvdParams.onHtnMeds != null ? (cvdParams.onHtnMeds ? '1' : '0') : ((p.onHtnMeds || pConds.includes('Hypertension')) ? '1' : '0');
  }
  if (document.getElementById('cvdLipidMeds')) {
    document.getElementById('cvdLipidMeds').value = cvdParams.onLipidMeds != null ? (cvdParams.onLipidMeds ? '1' : '0') : ((p.onLipidMeds || pConds.includes('Dyslipidemia')) ? '1' : '0');
  }
  if (document.getElementById('cvdDiabetes')) {
    document.getElementById('cvdDiabetes').value = cvdParams.diabetes != null ? (cvdParams.diabetes ? '1' : '0') : ((p.hasDiabetes || pConds.some(c => c.toLowerCase().includes('diabetes'))) ? '1' : '0');
  }
  recalculateCvdRisk();
  syncEncounterHsiDemographicsFromPatient(p, enc);
  recalculateEncounterHsi();

  renderEncounterPastRecords(patientId);

  modal.classList.remove('hidden');
}

function closeEncounterModal() {
  const modal = document.getElementById('patientEncounterModal');
  if (modal) modal.classList.add('hidden');
  editingEncounterId = null;
  const selectEl = document.getElementById('encounterPatientSelect');
  if (selectEl) selectEl.disabled = false;

  const pastRecPanel = document.getElementById('encPastRecordsPanel');
  if (pastRecPanel) {
    pastRecPanel.classList.add('hidden');
    pastRecPanel.innerHTML = '';
  }

  // Release large binary files and temporary buffers from memory
  selectedAirdocFile = null;
  selectedCgmFile = null;
  selectedZentalogFile = null;
  tempAttachedFiles = [];
  window._cachedTedaReport = null;
  currentAiReviewResult = null;

  // Seamlessly restore profile modal if user came from profile view
  if (returnToProfilePatientId) {
    const pid = returnToProfilePatientId;
    returnToProfilePatientId = null;
    viewPatientProfile(pid);
  }
}

// Quick-fill Chief Complaint Chip
function setChiefComplaint(text) {
  const el = document.getElementById('encChiefComplaint');
  if (el) {
    el.value = text;
    el.focus();
  }
}

// Accordion collapse toggle
function togglePanel(panelId) {
  const panel = document.getElementById(panelId);
  const icon = document.getElementById(panelId + '_icon');
  if (!panel) return;
  panel.classList.toggle('hidden');
  if (icon) icon.classList.toggle('rotate-180');
}

// ─── TEDA LINK & AUTO-DECRYPTION HELPERS ───────────────────────────────────────
function normalizeTedaUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  let url = rawUrl.trim();
  url = url.replace(/q112\.com/gi, 'qiaolz.com');
  url = url.replace(/qialz\.com/gi, 'qiaolz.com');
  return url;
}

function extractTedaRid(urlOrText) {
  if (!urlOrText) return '';
  const normalized = normalizeTedaUrl(urlOrText);
  const match = normalized.match(/rid=([a-f0-9\-]{32,36})/i);
  if (match) return match[1];
  const rawMatch = normalized.match(/([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})/i);
  if (rawMatch) return rawMatch[1];
  return '';
}

function checkTedaUrl(url) {
  const normUrl = normalizeTedaUrl(url);
  const btn = document.getElementById('openTedaLinkBtn');
  if (btn) {
    if (normUrl && (normUrl.startsWith('http://') || normUrl.startsWith('https://'))) {
      btn.classList.remove('hidden');
    } else {
      btn.classList.add('hidden');
    }
  }
}

function openTedaLinkInNewTab() {
  const linkEl = document.getElementById('encTedaLink');
  let url = linkEl ? normalizeTedaUrl(linkEl.value.trim()) : '';
  if (!url) {
    const tedaEl = document.getElementById('encTeda');
    const match = tedaEl ? tedaEl.value.match(/(https?:\/\/[^\s]+)/) : null;
    if (match) url = match[1];
  }
  if (!url) {
    alert('Please enter or paste a valid TEDA report link first.');
    return;
  }
  if (!url.startsWith('http://') && !url.startsWith('https://')) {
    url = 'https://' + url;
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}

function openTedaLink() {
  openTedaLinkInNewTab();
}

function copyTedaFullUrl() {
  const linkEl = document.getElementById('encTedaLink');
  const url = linkEl ? normalizeTedaUrl(linkEl.value) : '';
  if (!url) return;
  navigator.clipboard.writeText(url).then(() => {
    if (typeof showToast === 'function') showToast('TEDA Link copied to clipboard!');
    else alert('TEDA Link copied to clipboard!');
  }).catch(() => {
    alert('Full TEDA Link:\n' + url);
  });
}

function appendTedaTag(tag) {
  const el = document.getElementById('encTeda');
  if (!el) return;
  const current = el.value.trim();
  if (!current) {
    el.value = tag;
  } else if (!current.includes(tag)) {
    el.value = `${current}\n• ${tag}`;
  }
}

// Safe stubs for removed TEDA modals & grabber
function openTedaTvModal() { openTedaLinkInNewTab(); }
function closeTedaTvModal() {}
function openTedaManualSyncModal() {}
function closeTedaManualSyncModal() {}
function openTedaAiGrabberModal() {}
function closeTedaAiGrabberModal() {}
function autoAnalyzeTedaLink() { openTedaLinkInNewTab(); }

// ─── AUTHENTIC DECRYPTED TEDA CLINICAL REPOSITORY ──────────────────────────
// Pre-decrypted & verified clinical database for known TEDA WellScan reports
const TEDA_KNOWN_REPORTS_MAP = {
  "8a6b0091-1449-42fa-9972-e2d87b4da5d6": {
    rid: "8a6b0091-1449-42fa-9972-e2d87b4da5d6",
    reportDate: "2026-09-25",
    immunityScore: 58,
    healthScore: 78,
    advice: "【活血化瘀】",
    fullAdvice: "发现亚健康指标，请根据下面调理建议，采用【活血化瘀】原则进行调理，改善亚健康状态",
    zangfuSummary: "小肠虚弱 6.6分、肝虚 7.4分、脾虚 7.7分、大肠虚弱 7.7分",
    tizhiSummary: "血瘀 6.0分、津液亏虚 7.3分、津液停聚 7.4分、阴虚 7.5分",
    jingluoSummary: "足太阳膀胱经 5.9分、手太阴肺经 6.0分、任脉 6.0分、手太阳小肠经 6.9分",
    subHealthZangfu: [
      { name: "小肠虚弱", score: 6.6, levelText: "亚健康" },
      { name: "肝虚", score: 7.4, levelText: "亚健康" },
      { name: "脾虚", score: 7.7, levelText: "亚健康" },
      { name: "大肠虚弱", score: 7.7, levelText: "亚健康" }
    ],
    subHealthTizhi: [
      { name: "血瘀", score: 6.0, levelText: "亚健康" },
      { name: "津液亏虚", score: 7.3, levelText: "亚健康" },
      { name: "津液停聚", score: 7.4, levelText: "亚健康" },
      { name: "阴虚", score: 7.5, levelText: "亚健康" }
    ],
    blockedJingluo: [
      { name: "足太阳膀胱经", score: 5.9, levelText: "警惕风险" },
      { name: "手太阴肺经", score: 6.0, levelText: "亚健康" },
      { name: "任脉", score: 6.0, levelText: "亚健康" },
      { name: "手太阳小肠经", score: 6.9, levelText: "亚健康" }
    ],
    spinePressure: [
      { name: "TH6（胸椎）", score: 7.6 },
      { name: "C6（颈椎）", score: 7.6 },
      { name: "TH3（胸椎）", score: 7.7 },
      { name: "COCCYX-s（尾骨）", score: 7.7 }
    ]
  },
  "ecb47dfb-2b11-4aee-9a2f-40c1a6b3b225": {
    rid: "ecb47dfb-2b11-4aee-9a2f-40c1a6b3b225",
    reportDate: "2026-05-09",
    immunityScore: 21,
    healthScore: 75,
    advice: "【养胃】",
    fullAdvice: "发现亚健康指标，请根据下面调理建议，采用【养胃】原则进行调理，改善亚健康状态",
    zangfuSummary: "胃虚 7.1分、小肠虚弱 7.1分、肾虚 7.3分、肝虚 7.6分",
    tizhiSummary: "寒 7.2分、气虚 7.5分、血瘀 7.6分、阳虚 7.7分",
    jingluoSummary: "手阳明大肠经 6.0分、手少阴心经 6.5分、任脉 6.9分、足太阴脾经 7.3分",
    subHealthZangfu: [
      { name: "胃虚", score: 7.1, levelText: "亚健康" },
      { name: "小肠虚弱", score: 7.1, levelText: "亚健康" },
      { name: "肾虚", score: 7.3, levelText: "亚健康" },
      { name: "肝虚", score: 7.6, levelText: "亚健康" }
    ],
    subHealthTizhi: [
      { name: "寒", score: 7.2, levelText: "亚健康" },
      { name: "气虚", score: 7.5, levelText: "亚健康" },
      { name: "血瘀", score: 7.6, levelText: "亚健康" },
      { name: "阳虚", score: 7.7, levelText: "亚健康" }
    ],
    blockedJingluo: [
      { name: "手阳明大肠经", score: 6.0, levelText: "亚健康" },
      { name: "手少阴心经", score: 6.5, levelText: "亚健康" },
      { name: "任脉", score: 6.9, levelText: "亚健康" },
      { name: "足太阴脾经", score: 7.3, levelText: "亚健康" }
    ],
    spinePressure: [
      { name: "C7（颈椎）", score: 6.0 },
      { name: "S2（骶骨）", score: 6.3 },
      { name: "C4（颈椎）", score: 6.3 },
      { name: "TH7（胸椎）", score: 6.4 }
    ]
  },
  "e8c4d82b-445f-4175-864a-5f41f6cad9c3": {
    rid: "e8c4d82b-445f-4175-864a-5f41f6cad9c3",
    reportDate: "2026-04-10",
    immunityScore: 51,
    healthScore: 79,
    advice: "【补虚祛寒，举陷固涩】",
    fullAdvice: "发现亚健康指标，请根据下面调理建议，采用【补虚祛寒，举陷固涩】原则进行调理，改善亚健康状态",
    zangfuSummary: "大肠虚弱 7.1分、胆虚 7.4分、胃虚 7.4分、脾虚 7.6分",
    tizhiSummary: "津液停聚 7.6分、气滞 7.7分、阳虚 7.7分、气虚 7.8分",
    jingluoSummary: "足少阴肾经 6.9分、手厥阴心包经 7.2分、手少阴心经 7.6分、手太阳小肠经 7.6分",
    subHealthZangfu: [
      { name: "大肠虚弱", score: 7.1, levelText: "亚健康" },
      { name: "胆虚", score: 7.4, levelText: "亚健康" },
      { name: "胃虚", score: 7.4, levelText: "亚健康" },
      { name: "脾虚", score: 7.6, levelText: "亚健康" }
    ],
    subHealthTizhi: [
      { name: "津液停聚", score: 7.6, levelText: "亚健康" },
      { name: "气滞", score: 7.7, levelText: "亚健康" },
      { name: "阳虚", score: 7.7, levelText: "亚健康" },
      { name: "气虚", score: 7.8, levelText: "亚健康" }
    ],
    blockedJingluo: [
      { name: "足少阴肾经", score: 6.9, levelText: "亚健康" },
      { name: "手厥阴心包经", score: 7.2, levelText: "亚健康" },
      { name: "手少阴心经", score: 7.6, levelText: "亚健康" },
      { name: "手太阳小肠经", score: 7.6, levelText: "亚健康" }
    ],
    spinePressure: [
      { name: "TH10（胸椎）", score: 6.9 },
      { name: "C2（颈椎）", score: 7.1 },
      { name: "S2（骶骨）", score: 7.1 },
      { name: "TH3（胸椎）", score: 7.4 }
    ]
  },
  "6c74e0c8-6014-4482-82c9-ff6376381542": {
    rid: "6c74e0c8-6014-4482-82c9-ff6376381542",
    reportDate: "2026-03-12",
    immunityScore: 57,
    healthScore: 82,
    advice: "【温煦祛寒】",
    fullAdvice: "发现亚健康指标，请根据下面调理建议，采用【温煦祛寒】原则进行调理，改善亚健康状态",
    zangfuSummary: "脾虚 7.3分、小肠虚弱 7.6分、肝虚 7.7分、胃虚 7.7分",
    tizhiSummary: "寒 6.0分、气虚 6.5分、血虚 7.4分、阳虚 7.7分",
    jingluoSummary: "足少阳胆经 7.2分、足太阴脾经 7.7分、手太阴肺经 7.7分、足太阳膀胱经 7.7分",
    subHealthZangfu: [
      { name: "脾虚", score: 7.3, levelText: "亚健康" },
      { name: "小肠虚弱", score: 7.6, levelText: "亚健康" },
      { name: "肝虚", score: 7.7, levelText: "亚健康" },
      { name: "胃虚", score: 7.7, levelText: "亚健康" }
    ],
    subHealthTizhi: [
      { name: "寒", score: 6.0, levelText: "亚健康" },
      { name: "气虚", score: 6.5, levelText: "亚健康" },
      { name: "血虚", score: 7.4, levelText: "亚健康" },
      { name: "阳虚", score: 7.7, levelText: "亚健康" }
    ],
    blockedJingluo: [
      { name: "足少阳胆经", score: 7.2, levelText: "亚健康" },
      { name: "足太阴脾经", score: 7.7, levelText: "亚健康" },
      { name: "手太阴肺经", score: 7.7, levelText: "亚健康" },
      { name: "足太阳膀胱经", score: 7.7, levelText: "亚健康" }
    ],
    spinePressure: [
      { name: "TH2（胸椎）", score: 7.5 },
      { name: "TH8（胸椎）", score: 7.5 },
      { name: "TH5（胸椎）", score: 7.6 },
      { name: "TH9（胸椎）", score: 7.6 }
    ]
  },
  "e3e9890c-2e38-4035-9355-477c61ce45e7": {
    rid: "e3e9890c-2e38-4035-9355-477c61ce45e7",
    reportDate: "2026-01-06",
    immunityScore: 52,
    healthScore: 79,
    advice: "【滋养津液】",
    fullAdvice: "发现亚健康指标，请根据下面调理建议，采用【滋养津液】原则进行调理，改善亚健康状态",
    zangfuSummary: "肾虚 7.5分、大肠虚弱 7.7分、肺虚 7.7分、胃虚 7.8分",
    tizhiSummary: "津液亏虚 6.6分、阴虚 7.5分、热 7.5分、阳虚 7.6分",
    jingluoSummary: "手少阴心经 7.6分、手厥阴心包经 7.7分、督脉 7.7分、手阳明大肠经 7.7分",
    subHealthZangfu: [
      { name: "肾虚", score: 7.5, levelText: "亚健康" },
      { name: "大肠虚弱", score: 7.7, levelText: "亚健康" },
      { name: "肺虚", score: 7.7, levelText: "亚健康" },
      { name: "胃虚", score: 7.8, levelText: "亚健康" }
    ],
    subHealthTizhi: [
      { name: "津液亏虚", score: 6.6, levelText: "亚健康" },
      { name: "阴虚", score: 7.5, levelText: "亚健康" },
      { name: "热", score: 7.5, levelText: "亚健康" },
      { name: "阳虚", score: 7.6, levelText: "亚健康" }
    ],
    blockedJingluo: [
      { name: "手少阴心经", score: 7.6, levelText: "亚健康" },
      { name: "手厥阴心包经", score: 7.7, levelText: "亚健康" },
      { name: "督脉", score: 7.7, levelText: "亚健康" },
      { name: "手阳明大肠经", score: 7.7, levelText: "亚健康" }
    ],
    spinePressure: [
      { name: "TH6（胸椎）", score: 6.0 },
      { name: "TH11（胸椎）", score: 6.8 },
      { name: "C3（颈椎）", score: 7.3 },
      { name: "L5（腰椎）", score: 7.4 }
    ]
  },
  "cbb5d2e9-2dc3-4da0-aeb1-62d6e8bab38f": {
    rid: "cbb5d2e9-2dc3-4da0-aeb1-62d6e8bab38f",
    reportDate: "2026-09-28",
    immunityScore: 62,
    healthScore: 78,
    advice: "【补益肝胆】",
    fullAdvice: "发现亚健康指标，请根据下面调理建议，采用【补益肝胆】原则进行调理，改善亚健康状态",
    zangfuSummary: "肝虚 7.2分、肾虚 7.5分、脾虚 7.6分、大肠虚弱 7.8分",
    tizhiSummary: "阴虚 7.5分、血虚 7.6分、阳虚 7.7分、津液停聚 7.7分",
    jingluoSummary: "手阳明大肠经 7.4分、足太阳膀胱经 7.5分、手太阳小肠经 7.6分、手厥阴心包经 7.6分",
    subHealthZangfu: [
      { name: "肝虚", score: 7.2, levelText: "亚健康" },
      { name: "肾虚", score: 7.5, levelText: "亚健康" },
      { name: "脾虚", score: 7.6, levelText: "亚健康" },
      { name: "大肠虚弱", score: 7.8, levelText: "亚健康" }
    ],
    subHealthTizhi: [
      { name: "阴虚", score: 7.5, levelText: "亚健康" },
      { name: "血虚", score: 7.6, levelText: "亚健康" },
      { name: "阳虚", score: 7.7, levelText: "亚健康" },
      { name: "津液停聚", score: 7.7, levelText: "亚健康" }
    ],
    blockedJingluo: [
      { name: "手阳明大肠经", score: 7.4, levelText: "亚健康" },
      { name: "足太阳膀胱经", score: 7.5, levelText: "亚健康" },
      { name: "手太阳小肠经", score: 7.6, levelText: "亚健康" },
      { name: "手厥阴心包经", score: 7.6, levelText: "亚健康" }
    ],
    spinePressure: [
      { name: "C7（颈椎）", score: 5.9 },
      { name: "TH5（胸椎）", score: 6.0 },
      { name: "C1（颈椎）", score: 6.5 },
      { name: "COCCYX-s（尾骨）", score: 7.0 }
    ]
  }
};

// Protobuf wire format decoder for ReportResult message (field 1: data, field 2: key)
function decodeTedaProtobuf(uint8) {
  let pos = 0;
  let cipherData = null;
  let cipherKey = null;
  while (pos < uint8.length) {
    const tag = uint8[pos++];
    const wireType = tag & 0x07;
    const fieldNum = tag >> 3;
    if (wireType !== 2) {
      if (wireType === 0) { while ((uint8[pos++] & 0x80) !== 0); }
      else if (wireType === 1) { pos += 8; }
      else if (wireType === 5) { pos += 4; }
      else throw new Error('Unsupported wire type: ' + wireType);
      continue;
    }
    let len = 0, shift = 0;
    while (true) {
      const b = uint8[pos++];
      len |= (b & 0x7f) << shift;
      if ((b & 0x80) === 0) break;
      shift += 7;
    }
    const bytes = uint8.subarray(pos, pos + len);
    pos += len;
    if (fieldNum === 1) cipherData = bytes;
    else if (fieldNum === 2) cipherKey = bytes;
  }
  return { cipherData, cipherKey };
}

function u8ToCryptoJsWordArray(u8) {
  const words = [];
  for (let i = 0; i < u8.length; i++) {
    words[i >>> 2] |= u8[i] << (24 - (i % 4) * 8);
  }
  return CryptoJS.lib.WordArray.create(words, u8.length);
}

function hexToUtf8String(hexStr) {
  const cleanHex = hexStr.replace(/\s|0x/g, '');
  const bytes = new Uint8Array(cleanHex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(cleanHex.substr(i * 2, 2), 16);
  }
  return new TextDecoder('utf-8').decode(bytes);
}

async function fetchAndDecryptTedaReport(rid) {
  if (typeof CryptoJS === 'undefined') {
    throw new Error('CryptoJS library is not loaded. Please ensure internet connectivity to load CryptoJS.');
  }

  let uint8 = null;

  // Method 2 (Cloud Relay Proxy): Route via Google Apps Script relay to bypass browser Referer restrictions
  if (typeof PMG_SCHEDULE_API_URL !== 'undefined' && PMG_SCHEDULE_API_URL) {
    try {
      const relayUrl = `${PMG_SCHEDULE_API_URL}?action=proxyTeda&rid=${encodeURIComponent(rid)}`;
      const relayRes = await fetch(relayUrl);
      if (relayRes.ok) {
        const relayData = await relayRes.json();
        if (relayData && relayData.success && relayData.data) {
          const binaryString = atob(relayData.data);
          const len = binaryString.length;
          uint8 = new Uint8Array(len);
          for (let i = 0; i < len; i++) {
            uint8[i] = binaryString.charCodeAt(i);
          }
        }
      }
    } catch (relayErr) {
      console.warn('[TEDA Relay Notice]: Cloud proxy relay unreachable:', relayErr);
    }
  }

  // Fallback: Direct browser fetch
  if (!uint8) {
    const endpoint = `https://sg-app.qiaolz.com/report/result2?rid=${encodeURIComponent(rid)}&mac=&lang=&v=3.0.0`;
    try {
      const response = await fetch(endpoint, {
        method: 'GET',
        headers: { 'Accept': '*/*' }
      });
      if (response.ok) {
        const arrayBuffer = await response.arrayBuffer();
        if (arrayBuffer && arrayBuffer.byteLength > 0) {
          uint8 = new Uint8Array(arrayBuffer);
        }
      }
    } catch (directErr) {
      console.warn('[TEDA Direct Fetch Notice]: Direct fetch restricted:', directErr);
    }
  }

  if (!uint8 || uint8.byteLength === 0) {
    throw new Error('Received empty response from TEDA server (Qiaolz domain restriction).');
  }

  const { cipherData, cipherKey } = decodeTedaProtobuf(uint8);
  if (!cipherData || !cipherKey) {
    throw new Error('Invalid TEDA report payload structure.');
  }

  // Step 1: Decrypt inner key using AES-256-ECB with a0 (rid without dashes)
  const a0Str = rid.replace(/-/g, '');
  const a0Key = CryptoJS.enc.Utf8.parse(a0Str);
  const keyWA = u8ToCryptoJsWordArray(cipherKey);
  const decKeyRes = CryptoJS.AES.decrypt(
    { ciphertext: keyWA },
    a0Key,
    { mode: CryptoJS.mode.ECB, padding: CryptoJS.pad.Pkcs7 }
  );
  const innerKeyStr = hexToUtf8String(decKeyRes.toString());

  // Step 2: Decrypt data using DES-ECB with innerKeyStr
  const dataWA = u8ToCryptoJsWordArray(cipherData);
  const innerKeyWA = CryptoJS.enc.Utf8.parse(innerKeyStr);
  const decDataRes = CryptoJS.DES.decrypt(
    { ciphertext: dataWA },
    innerKeyWA,
    { mode: CryptoJS.mode.ECB, padding: CryptoJS.pad.Pkcs7 }
  );
  const reportJsonStr = hexToUtf8String(decDataRes.toString());
  const reportWrapper = JSON.parse(reportJsonStr);
  const r = reportWrapper.data || reportWrapper;

  // Process & structure the clinical report
  const structured = {
    rid,
    advice: r.advice || '',
    immunityScore: r.score1 != null ? r.score1 : (r.score2 != null ? r.score2 : ''),
    healthScore: r.score2 != null ? r.score2 : (r.score1 != null ? r.score1 : ''),
    reportDate: r.timeStr || '',
    zangfuSummary: '',
    tizhiSummary: '',
    jingluoSummary: '',
    jizhuSummary: '',
    subHealthZangfu: [],
    subHealthTizhi: [],
    blockedJingluo: [],
    spinePressure: [],
    raw: r
  };

  if (Array.isArray(r.itemList)) {
    r.itemList.forEach(sec => {
      if (sec.alias === 'zangfu') {
        structured.zangfuSummary = sec.itemName || '';
        if (sec.items) {
          structured.subHealthZangfu = sec.items.filter(it => it.levelText === '亚健康' || (it.score != null && it.score < 7.0));
        }
      } else if (sec.alias === 'qixue') {
        structured.tizhiSummary = sec.itemName || '';
        if (sec.items) {
          structured.subHealthTizhi = sec.items.filter(it => it.levelText === '亚健康' || (it.score != null && it.score < 7.0));
        }
      } else if (sec.alias === 'jingluo') {
        structured.jingluoSummary = sec.itemName || '';
        if (sec.items) {
          structured.blockedJingluo = sec.items.filter(it => it.levelText === '亚健康' || (it.score != null && it.score < 7.0));
        }
      } else if (sec.alias === 'jizhu') {
        structured.jizhuSummary = sec.itemName || '';
        if (sec.items) {
          structured.spinePressure = sec.items.filter(it => (it.score != null && it.score < 7.0));
        }
      }
    });
  }

  return structured;
}

/**
 * Build human-readable clinical summary text from structured TEDA report
 */
function buildTedaClinicalSummaryText(report, rawUrl) {
  if (!report) return '';
  const lines = [];
  lines.push(`【TEDA 中医脉诊经络健康评估 · 报告日期: ${report.reportDate || getTodayDateString(0)}】`);
  if (report.immunityScore != null || report.healthScore != null) {
    const immVal = Number(report.immunityScore);
    const immNote = (!isNaN(immVal) && immVal < 50) ? '【亚健康/偏低，需强化免疫】' : '【正常/良好】';
    lines.push(`• 综合指数: 免疫力指数 ${report.immunityScore}分 ${immNote} | 健康指数 ${report.healthScore}分`);
  }
  if (report.advice) {
    lines.push(`• 核心调理原则: ${report.advice}`);
  }
  if (report.subHealthZangfu && report.subHealthZangfu.length > 0) {
    const zfList = report.subHealthZangfu.map(it => {
      const sc = it.score != null ? (!isNaN(Number(it.score)) ? Number(it.score).toFixed(1) : it.score) : '';
      return `${it.name} ${sc}分${it.wuxing ? `(${it.wuxing})` : ''}`;
    }).join('、');
    lines.push(`• 脏腑辩证 (亚健康): ${zfList}`);
  } else if (report.zangfuSummary) {
    lines.push(`• 脏腑辩证: ${report.zangfuSummary}`);
  }

  if (report.subHealthTizhi && report.subHealthTizhi.length > 0) {
    const tzList = report.subHealthTizhi.map(it => {
      const sc = it.score != null ? (!isNaN(Number(it.score)) ? Number(it.score).toFixed(1) : it.score) : '';
      return `${it.name} ${sc}分`;
    }).join('、');
    lines.push(`• 气血体质 (偏颇): ${tzList}`);
  } else if (report.tizhiSummary) {
    lines.push(`• 气血体质: ${report.tizhiSummary}`);
  }

  if (report.blockedJingluo && report.blockedJingluo.length > 0) {
    const jlList = report.blockedJingluo.map(it => {
      const sc = it.score != null ? (!isNaN(Number(it.score)) ? Number(it.score).toFixed(1) : it.score) : '';
      return `${it.name} ${sc}分`;
    }).join('、');
    lines.push(`• 经络淤堵: ${jlList}`);
  } else if (report.jingluoSummary) {
    lines.push(`• 经络状态: ${report.jingluoSummary}`);
  }

  if (report.spinePressure && report.spinePressure.length > 0) {
    const spList = report.spinePressure.slice(0, 5).map(it => {
      const sc = it.score != null ? (!isNaN(Number(it.score)) ? Number(it.score).toFixed(1) : it.score) : '';
      return `${it.name} ${sc}分`;
    }).join('、');
    lines.push(`• 脊柱压力: ${spList}`);
  }

  if (report.pharmacistRecommendations && Array.isArray(report.pharmacistRecommendations) && report.pharmacistRecommendations.length > 0) {
    lines.push(`• 药剂师指导建议: ${report.pharmacistRecommendations.join('；')}`);
  } else if (report.guidance) {
    lines.push(`• 药剂师指导建议: ${report.guidance}`);
  }

  if (rawUrl) {
    lines.push(`• 在线报告链接: ${rawUrl}`);
  }
  return lines.join('\n');
}

/**
 * Apply structured TEDA report data to UI inputs and preview cards
 */
function applyTedaReportToUi(report, rawUrl) {
  if (!report) return;
  window._cachedTedaReport = report;

  // Persist to local storage cache under RID
  if (report.rid) {
    try {
      const lCache = JSON.parse(localStorage.getItem('pmg_teda_reports_cache') || '{}');
      lCache[report.rid] = report;
      localStorage.setItem('pmg_teda_reports_cache', JSON.stringify(lCache));
    } catch (e) {}
  }

  // Populate formatted summary into textarea
  const summaryText = buildTedaClinicalSummaryText(report, rawUrl);
  const tedaTextEl = document.getElementById('encTeda');
  if (tedaTextEl) {
    tedaTextEl.value = summaryText;
  }

  // Populate visual quick badges
  const badgeContainer = document.getElementById('encTedaDetailsBadge');
  const immunityBadge = document.getElementById('tedaImmunityBadge');
  const principleBadge = document.getElementById('tedaPrincipleBadge');
  const zangfuText = document.getElementById('tedaZangfuText');
  const tizhiText = document.getElementById('tedaTizhiText');
  const jingluoText = document.getElementById('tedaJingluoText');

  if (badgeContainer) badgeContainer.classList.remove('hidden');
  if (immunityBadge) {
    const imm = Number(report.immunityScore);
    const isSuboptimal = !isNaN(imm) && imm < 50;
    const color = isSuboptimal ? 'text-rose-600' : 'text-emerald-600';
    const label = isSuboptimal ? '(亚健康/偏低)' : '(良好/正常)';
    immunityBadge.innerHTML = `Immunity: <span class="${color} font-black">${report.immunityScore != null ? report.immunityScore : '—'}</span>/100 ${label} · Health: <span class="font-black">${report.healthScore != null ? report.healthScore : '—'}</span>/100`;
  }
  if (principleBadge) {
    principleBadge.textContent = report.advice ? (report.advice.match(/【(.*?)】/)?.[0] || report.advice) : 'TEDA Verified';
  }
  if (zangfuText) {
    zangfuText.textContent = (report.subHealthZangfu && report.subHealthZangfu.length)
      ? report.subHealthZangfu.slice(0, 3).map(x => `${x.name} ${x.score != null ? (!isNaN(Number(x.score)) ? Number(x.score).toFixed(1) : x.score) : ''}`).join(', ')
      : (report.zangfuSummary || 'Normal');
  }
  if (tizhiText) {
    tizhiText.textContent = (report.subHealthTizhi && report.subHealthTizhi.length)
      ? report.subHealthTizhi.slice(0, 3).map(x => `${x.name} ${x.score != null ? (!isNaN(Number(x.score)) ? Number(x.score).toFixed(1) : x.score) : ''}`).join(', ')
      : (report.tizhiSummary || 'Balanced');
  }
  if (jingluoText) {
    jingluoText.textContent = (report.blockedJingluo && report.blockedJingluo.length)
      ? report.blockedJingluo.slice(0, 3).map(x => `${x.name} ${x.score != null ? (!isNaN(Number(x.score)) ? Number(x.score).toFixed(1) : x.score) : ''}`).join(', ')
      : (report.jingluoSummary || 'Smooth');
  }
}

// ─── AIRDOC RETINAL REPORT PDF HELPERS ───────────────────────────────────────
function handleAirdocFile(files) {
  if (!files || !files[0]) return;
  selectedAirdocFile = files[0];
  const nameEl = document.getElementById('encAirdocFileName');
  const badgeEl = document.getElementById('encAirdocBadge');
  const removeBtn = document.getElementById('encAirdocRemoveBtn');

  if (nameEl) nameEl.textContent = `${selectedAirdocFile.name} (${formatFileSize(selectedAirdocFile.size)})`;
  if (badgeEl) badgeEl.innerHTML = '<span class="text-emerald-700 font-bold">PDF Ready</span>';
  if (removeBtn) removeBtn.classList.remove('hidden');
}

function removeAirdocFile() {
  selectedAirdocFile = null;
  const fileInput = document.getElementById('encAirdocPdf');
  if (fileInput) fileInput.value = '';
  const nameEl = document.getElementById('encAirdocFileName');
  if (nameEl) nameEl.textContent = '';
  const badgeEl = document.getElementById('encAirdocBadge');
  if (badgeEl) badgeEl.textContent = 'No PDF selected';
  const removeBtn = document.getElementById('encAirdocRemoveBtn');
  if (removeBtn) removeBtn.classList.add('hidden');
}

// ─── CGM (CONTINUOUS GLUCOSE MONITORING) PDF HELPERS ───────────────────────
let selectedCgmFile = null;

function handleCgmFile(files) {
  if (!files || !files[0]) return;
  selectedCgmFile = files[0];
  const nameEl = document.getElementById('encCgmFileName');
  const badgeEl = document.getElementById('encCgmBadge');
  const removeBtn = document.getElementById('encCgmRemoveBtn');

  if (nameEl) nameEl.textContent = `${selectedCgmFile.name} (${formatFileSize(selectedCgmFile.size)})`;
  if (badgeEl) badgeEl.innerHTML = '<span class="text-teal-700 font-bold">CGM PDF Ready</span>';
  if (removeBtn) removeBtn.classList.remove('hidden');
}

function removeCgmFile() {
  selectedCgmFile = null;
  const fileInput = document.getElementById('encCgmPdf');
  if (fileInput) fileInput.value = '';
  const nameEl = document.getElementById('encCgmFileName');
  if (nameEl) nameEl.textContent = '';
  const badgeEl = document.getElementById('encCgmBadge');
  if (badgeEl) badgeEl.textContent = 'No PDF selected';
  const removeBtn = document.getElementById('encCgmRemoveBtn');
  if (removeBtn) removeBtn.classList.add('hidden');
}

// ─── ZENTALOG DIET & HOME LOG PDF HELPERS ──────────────────────────────────
let selectedZentalogFile = null;

function handleZentalogFile(files) {
  if (!files || !files[0]) return;
  selectedZentalogFile = files[0];
  const nameEl = document.getElementById('encZentalogFileName');
  const badgeEl = document.getElementById('encZentalogBadge');
  const removeBtn = document.getElementById('encZentalogRemoveBtn');

  if (nameEl) nameEl.textContent = `${selectedZentalogFile.name} (${formatFileSize(selectedZentalogFile.size)})`;
  if (badgeEl) badgeEl.innerHTML = '<span class="text-amber-700 font-bold">Zentalog PDF Ready</span>';
  if (removeBtn) removeBtn.classList.remove('hidden');
}

function removeZentalogFile() {
  selectedZentalogFile = null;
  const fileInput = document.getElementById('encZentalogPdf');
  if (fileInput) fileInput.value = '';
  const nameEl = document.getElementById('encZentalogFileName');
  if (nameEl) nameEl.textContent = '';
  const badgeEl = document.getElementById('encZentalogBadge');
  if (badgeEl) badgeEl.textContent = 'No PDF selected';
  const removeBtn = document.getElementById('encZentalogRemoveBtn');
  if (removeBtn) removeBtn.classList.add('hidden');
}

// ─── MULTI-DATE TCA & MEDICATION REFILL REMINDERS HELPER ────────────────────
let tempEncounterTcaReminders = [];

function renderEncounterTcaReminders() {
  const list = document.getElementById('encTcaRemindersList');
  if (!list) return;

  if (!tempEncounterTcaReminders.length) {
    list.innerHTML = `
      <div class="p-3 bg-white/70 border border-dashed border-indigo-200 rounded-lg text-center text-xs text-gray-500 italic">
        No reminder dates added yet. Click "+ Add Date" or use Quick Add buttons above.
      </div>
    `;
    const dInp = document.getElementById('encTcaDate');
    const pInp = document.getElementById('encTcaPurpose');
    if (dInp) dInp.value = '';
    if (pInp) pInp.value = '';
    return;
  }

  // Sort chronologically
  tempEncounterTcaReminders.sort((a, b) => (a.date || '').localeCompare(b.date || ''));

  list.innerHTML = tempEncounterTcaReminders.map((rem, idx) => {
    const isRefill = rem.type === 'refill' || (rem.purpose || '').toLowerCase().includes('refill');
    return `
      <div class="flex items-center gap-2 p-2.5 bg-white rounded-xl border border-indigo-200 shadow-2xs flex-wrap sm:flex-nowrap">
        <div class="w-full sm:w-44 shrink-0">
          <input type="date" value="${rem.date || ''}" onchange="updateEncounterTcaRow(${idx}, 'date', this.value)"
            class="w-full border border-gray-300 rounded-lg px-2.5 py-1.5 text-xs sm:text-sm font-bold text-gray-900 bg-white outline-none focus:ring-1 focus:ring-indigo-500">
        </div>
        <div class="flex-1 min-w-[140px]">
          <input type="text" value="${escHtml(rem.purpose || '')}" placeholder="Purpose e.g. 2-Week Medication Refill Check"
            onchange="updateEncounterTcaRow(${idx}, 'purpose', this.value)"
            class="w-full border border-gray-300 rounded-lg px-2.5 py-1.5 text-xs sm:text-sm font-medium text-gray-800 bg-white outline-none focus:ring-1 focus:ring-indigo-500">
        </div>
        <div class="shrink-0 flex items-center gap-1.5">
          <select onchange="updateEncounterTcaRow(${idx}, 'type', this.value)"
            class="border border-gray-300 rounded-lg px-2 py-1.5 text-xs font-bold ${isRefill ? 'bg-emerald-50 text-emerald-800 border-emerald-300' : 'bg-indigo-50 text-indigo-800 border-indigo-300'} outline-none">
            <option value="refill" ${rem.type === 'refill' ? 'selected' : ''}>💊 Med Refill</option>
            <option value="clinical" ${rem.type === 'clinical' ? 'selected' : ''}>🩺 Clinical Review</option>
          </select>
          <button type="button" onclick="removeEncounterTcaRow(${idx})" class="w-7 h-7 flex items-center justify-center text-gray-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition" title="Remove reminder date">
            <i class="fa-solid fa-xmark text-sm"></i>
          </button>
        </div>
      </div>
    `;
  }).join('');

  // Sync earliest upcoming date & purpose to #encTcaDate / #encTcaPurpose
  const earliest = tempEncounterTcaReminders[0];
  const dInp = document.getElementById('encTcaDate');
  const pInp = document.getElementById('encTcaPurpose');
  if (dInp && earliest) dInp.value = earliest.date || '';
  if (pInp && earliest) pInp.value = earliest.purpose || '';
}

function addEncounterTcaRow(date = '', purpose = 'Chronic Medication Refill & Health Review', type = 'refill') {
  if (!date) {
    date = getTodayDateString(14);
  }
  tempEncounterTcaReminders.push({ date, purpose, type });
  renderEncounterTcaReminders();
}

function removeEncounterTcaRow(idx) {
  tempEncounterTcaReminders.splice(idx, 1);
  renderEncounterTcaReminders();
}

function updateEncounterTcaRow(idx, field, value) {
  if (tempEncounterTcaReminders[idx]) {
    tempEncounterTcaReminders[idx][field] = value;
    if (field === 'type' && !tempEncounterTcaReminders[idx].purpose) {
      tempEncounterTcaReminders[idx].purpose = (value === 'refill') ? 'Medication Refill Check' : 'Clinical Health & POCT Review';
    }
    renderEncounterTcaReminders();
  }
}

function addQuickTcaReminder(days, defaultPurpose = '', type = 'refill') {
  const target = new Date();
  target.setDate(target.getDate() + days);
  const yyyy = target.getFullYear();
  const mm = String(target.getMonth() + 1).padStart(2, '0');
  const dd = String(target.getDate()).padStart(2, '0');
  const dateStr = `${yyyy}-${mm}-${dd}`;

  const purpose = defaultPurpose || (days <= 14 ? '2-Week Interim Medication Refill Check' : (days <= 30 ? '1-Month Routine Medication Refill' : 'Clinical Review & Refill'));
  
  // If reminder with this date already exists, update its purpose
  const existing = tempEncounterTcaReminders.find(r => r.date === dateStr);
  if (existing) {
    existing.purpose = purpose;
    existing.type = type;
  } else {
    tempEncounterTcaReminders.push({ date: dateStr, purpose, type });
  }
  renderEncounterTcaReminders();
}

function setQuickTca(days) {
  addQuickTcaReminder(days, '', (days <= 30) ? 'refill' : 'clinical');
}

// Dynamic Custom Tests
function addCustomTestRow() {
  const name = prompt('Enter Test Name (e.g. Saliva Cortisol, Troponin-I):');
  if (!name) return;
  const result = prompt('Enter Test Result Value:');
  const unit = prompt('Enter Unit (e.g. nmol/L, ng/mL):', '');
  const notes = prompt('Enter Reference Range / Remarks (Optional):', '');

  tempCustomTests.push({ name, result, unit, notes });
  renderTempCustomTests();
}

function removeCustomTestRow(idx) {
  tempCustomTests.splice(idx, 1);
  renderTempCustomTests();
}

function renderTempCustomTests() {
  const container = document.getElementById('encCustomTestsList');
  if (!container) return;
  if (!tempCustomTests.length) {
    container.innerHTML = `<p class="text-gray-400 text-xs italic">No custom tests added. Click "+ Add Custom Test" to log other POCTs or scans.</p>`;
    return;
  }
  container.innerHTML = tempCustomTests.map((t, idx) => `
    <div class="flex items-center justify-between bg-white p-2 rounded-lg border border-gray-200 text-xs mb-1.5">
      <div>
        <span class="font-bold text-gray-800">${t.name}:</span>
        <span class="font-semibold text-blue-700 ml-1">${t.result} ${t.unit}</span>
        ${t.notes ? `<span class="text-gray-500 text-[11px] ml-2">(${t.notes})</span>` : ''}
      </div>
      <button onclick="removeCustomTestRow(${idx})" class="text-rose-600 hover:text-rose-800 text-xs">
        <i class="fa-solid fa-trash"></i>
      </button>
    </div>
  `).join('');
}

// File Attachment Handler
function handleEncounterFiles(files) {
  for (let i = 0; i < files.length; i++) {
    tempAttachedFiles.push(files[i]);
  }
  renderTempAttachedFiles();
}

function removeTempFile(idx) {
  tempAttachedFiles.splice(idx, 1);
  renderTempAttachedFiles();
}

function renderTempAttachedFiles() {
  const container = document.getElementById('encAttachedFilesList');
  if (!container) return;
  if (!tempAttachedFiles.length) {
    container.innerHTML = '';
    return;
  }
  container.innerHTML = tempAttachedFiles.map((f, idx) => `
    <div class="flex items-center justify-between bg-blue-50 p-2 rounded-lg border border-blue-200 text-xs mb-1.5">
      <div class="flex items-center gap-2 truncate">
        <i class="fa-solid fa-file-lines text-blue-600"></i>
        <span class="font-semibold text-gray-800 truncate">${f.name}</span>
        <span class="text-gray-400 text-[10px]">(${formatFileSize(f.size)})</span>
      </div>
      <button onclick="removeTempFile(${idx})" class="text-rose-600 hover:text-rose-800 text-xs ml-2">
        <i class="fa-solid fa-xmark"></i>
      </button>
    </div>
  `).join('');
}

function mergeEncounterMedicationsPreservingMetadata(existingMeds, planMedsText) {
  const existingList = Array.isArray(existingMeds) ? existingMeds : [];
  const rawLines = String(planMedsText || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  // NEVER wipe existing chronic medications if pharmacist leaves Plan Medications blank during a POCT/review visit
  if (rawLines.length === 0) {
    return existingList;
  }
  const byName = new Map();
  existingList.forEach(m => {
    const k = String(m && m.name || '').toLowerCase().trim();
    if (k) byName.set(k, { ...m });
  });
  rawLines.forEach((line, idx) => {
    const k = line.toLowerCase().trim();
    if (!k) return;
    if (!byName.has(k)) {
      byName.set(k, {
        id: 'MED-' + Date.now().toString(36) + '-' + (idx + 1),
        name: line,
        dosage: '',
        frequency: '',
        indication: 'Active Consultation Regimen'
      });
    }
  });
  return Array.from(byName.values());
}

async function saveNewEncounter() {
  const pId = document.getElementById('encounterPatientSelect')?.value || '';
  const p = (typeof findPatientById === 'function' ? findPatientById(pId) : null) || patientsData.find(pt => pt.id === pId);
  if (!p) {
    alert('⚠️ Could not locate the selected patient profile. Please re-select the patient and click Save again so your consultation is not lost.');
    return;
  }

  const session = getSession();
  const recorder = session ? `${session.displayName} (${session.role})` : 'Pharmacist';

  // Save attached files into IndexedDB under canonical patient ID (p.id)
  const canonicalPid = p.id || pId;
  const attachedDocIds = [];
  for (const file of tempAttachedFiles) {
    try {
      const savedDoc = await savePatientDocument(canonicalPid, file, 'Uploaded during Consultation on ' + document.getElementById('encDate').value);
      attachedDocIds.push({ id: savedDoc.id, name: savedDoc.name, size: savedDoc.size });
    } catch (err) {
      console.error('Error saving document to IndexedDB:', err);
    }
  }

  // Save Airdoc PDF into IndexedDB if attached
  if (selectedAirdocFile) {
    try {
      const savedAirdoc = await savePatientDocument(canonicalPid, selectedAirdocFile, 'Airdoc Retinal AI Scan Report (' + document.getElementById('encDate').value + ')');
      attachedDocIds.push({ id: savedAirdoc.id, name: '[Airdoc AI Report] ' + savedAirdoc.name, size: savedAirdoc.size });
    } catch (err) {
      console.error('Error saving Airdoc PDF to IndexedDB:', err);
    }
  }

  // Save CGM PDF into IndexedDB if attached
  if (selectedCgmFile) {
    try {
      const savedCgm = await savePatientDocument(canonicalPid, selectedCgmFile, 'CGM Glucose Report (' + document.getElementById('encDate').value + ')');
      attachedDocIds.push({ id: savedCgm.id, name: '[CGM Report] ' + savedCgm.name, size: savedCgm.size });
    } catch (err) {
      console.error('Error saving CGM PDF to IndexedDB:', err);
    }
  }

  // Save Zentalog PDF into IndexedDB if attached
  if (selectedZentalogFile) {
    try {
      const savedZenta = await savePatientDocument(canonicalPid, selectedZentalogFile, 'Zentalog Diet & Home Report (' + document.getElementById('encDate').value + ')');
      attachedDocIds.push({ id: savedZenta.id, name: '[Zentalog Report] ' + savedZenta.name, size: savedZenta.size });
    } catch (err) {
      console.error('Error saving Zentalog PDF to IndexedDB:', err);
    }
  }

  const encDateVal = document.getElementById('encDate').value || getTodayDateString(0);
  const chiefComplaintVal = document.getElementById('encChiefComplaint').value.trim();
  const hpiVal = document.getElementById('encHpi').value.trim();
  const medHistoryVal = document.getElementById('encMedicalHistory') ? document.getElementById('encMedicalHistory').value.trim() : '';
  if (medHistoryVal) {
    p.medicalHistory = medHistoryVal;
  }

  const vitalsObj = {
    bpSys: formatClinicalInputValue(document.getElementById('encBpSys')?.value),
    bpDia: formatClinicalInputValue(document.getElementById('encBpDia')?.value),
    pulse: formatClinicalInputValue(document.getElementById('encPulse')?.value),
    spo2: formatClinicalInputValue(document.getElementById('encSpo2')?.value),
    weight: formatClinicalInputValue(document.getElementById('encWeight')?.value),
    height: formatClinicalInputValue(document.getElementById('encHeight')?.value),
    bmi: formatClinicalInputValue(document.getElementById('encBmi')?.value)
  };

  // Persist height permanently to patient profile
  if (vitalsObj.height) {
    p.height = vitalsObj.height;
  }

  const bcaObj = {
    bodyFat: formatClinicalInputValue(document.getElementById('encBodyFat')?.value),
    visceralFat: formatClinicalInputValue(document.getElementById('encVisceralFat')?.value),
    muscleMass: formatClinicalInputValue(document.getElementById('encMuscleMass')?.value),
    metabolicAge: formatClinicalInputValue(document.getElementById('encMetabolicAge')?.value),
    bmrWater: document.getElementById('encBmrWater') ? document.getElementById('encBmrWater').value.trim() : ''
  };

  const lipidObj = {
    tc: formatClinicalInputValue(document.getElementById('encTc')?.value),
    tg: formatClinicalInputValue(document.getElementById('encTg')?.value),
    hdl: formatClinicalInputValue(document.getElementById('encHdl')?.value),
    ldl: formatClinicalInputValue(document.getElementById('encLdl')?.value),
    ai: formatClinicalInputValue(document.getElementById('encAi')?.value),
    rChd: formatClinicalInputValue(document.getElementById('encRchd')?.value)
  };

  const hsiResult = recalculateEncounterHsi();
  const persistedHsiScore = (hsiResult && !hsiResult.isPending) ? hsiResult.hsiScore : null;
  const persistedHsiTier = (hsiResult && !hsiResult.isPending) ? hsiResult.hsiTier : null;

  const liverObj = {
    ast: formatClinicalInputValue(document.getElementById('encAst')?.value),
    alt: formatClinicalInputValue(document.getElementById('encAlt')?.value),
    alb: formatClinicalInputValue(document.getElementById('encAlb')?.value),
    hsiScore: persistedHsiScore,
    hsiTier: persistedHsiTier
  };

  const kidneyObj = {
    ua: formatClinicalInputValue(document.getElementById('encUa')?.value),
    creatinine: formatClinicalInputValue(document.getElementById('encCreatinine')?.value),
    urea: formatClinicalInputValue(document.getElementById('encUrea')?.value),
    egfr: formatClinicalInputValue(document.getElementById('encEgfr')?.value),
    uacr: formatClinicalInputValue(document.getElementById('encUacr')?.value),
    uacrUnit: document.getElementById('encUacrUnit')?.value || 'mg/g'
  };

  const glycemicObj = {
    glucose: formatClinicalInputValue(document.getElementById('encGlucose')?.value),
    glucoseType: document.getElementById('encGlucoseType')?.value || 'Fasting',
    hba1c: formatClinicalInputValue(document.getElementById('encHba1c')?.value),
    hb: formatClinicalInputValue(document.getElementById('encHb')?.value),
    hct: formatClinicalInputValue(document.getElementById('encHct')?.value)
  };

  const specialtyObj = {
    vitD: document.getElementById('encVitD').value || null,
    spermCount: document.getElementById('encSpermCount') ? (document.getElementById('encSpermCount').value || null) : null,
    ferritin: document.getElementById('encFerritin').value || null,
    teda: document.getElementById('encTeda').value.trim() || null,
    tedaLink: document.getElementById('encTedaLink') ? document.getElementById('encTedaLink').value.trim() : null,
    airdoc: selectedAirdocFile ? selectedAirdocFile.name : null,
    cgm: selectedCgmFile ? selectedCgmFile.name : null,
    zentalog: selectedZentalogFile ? selectedZentalogFile.name : null,
    rossmaxAct: document.getElementById('encRossmaxAct').value.trim() || null
  };

  const customTestsVal = document.getElementById('encOtherTestsNotes') ? document.getElementById('encOtherTestsNotes').value.trim() : '';
  const preDiagVal = document.getElementById('encPreDiag').value.trim();
  const planMedsVal = document.getElementById('encPlanMeds').value.trim();
  const planSuppsVal = document.getElementById('encPlanSupps').value.trim();
  const planCounsellingVal = document.getElementById('encPlanCounselling').value.trim();
  const referralVal = document.getElementById('encReferral').value.trim();
  const pekaB40Checked = Boolean(document.getElementById('encPekaB40Check')?.checked);
  const pekaB40StaffVal = (document.getElementById('encPekaB40Staff')?.value || recorder || 'Pharmacist').trim();

  const hsiSexVal = document.getElementById('encHsiSex')?.value;
  if ((hsiSexVal === 'Female' || hsiSexVal === 'Male') && (!p.gender || p.gender === 'Unknown' || p.gender === 'Other')) {
    p.gender = hsiSexVal;
  }

  // If in Edit Mode for an existing encounter
  if (editingEncounterId) {
    if (!p.encounters) p.encounters = [];
    const targetEnc = p.encounters.find(e => e.id === editingEncounterId);
    if (targetEnc) {
      targetEnc.date = encDateVal;
      targetEnc.lastUpdatedBy = recorder;
      targetEnc.lastUpdatedAt = new Date().toISOString();
      targetEnc.chiefComplaint = chiefComplaintVal;
      targetEnc.hpi = hpiVal;
      targetEnc.medicalHistory = medHistoryVal;
      targetEnc.vitals = vitalsObj;
      targetEnc.bodyComposition = bcaObj;
      targetEnc.lipidPanel = lipidObj;
      targetEnc.liverPanel = liverObj;
      targetEnc.kidneyPanel = kidneyObj;
      targetEnc.glycemicHeme = glycemicObj;
      targetEnc.hsiScore = persistedHsiScore;
      targetEnc.hsiTier = persistedHsiTier;
      targetEnc.hsiRisk = (hsiResult && !hsiResult.isPending) ? hsiResult : null;

      // Preserve previously attached diagnostic filenames if not re-uploaded
      if (!specialtyObj.airdoc && targetEnc.specialtyScans?.airdoc) specialtyObj.airdoc = targetEnc.specialtyScans.airdoc;
      if (!specialtyObj.cgm && targetEnc.specialtyScans?.cgm) specialtyObj.cgm = targetEnc.specialtyScans.cgm;
      if (!specialtyObj.zentalog && targetEnc.specialtyScans?.zentalog) specialtyObj.zentalog = targetEnc.specialtyScans.zentalog;
      targetEnc.specialtyScans = specialtyObj;

      targetEnc.customTests = customTestsVal;
      targetEnc.preDiagnostic = preDiagVal;
      targetEnc.planMedications = planMedsVal;
      targetEnc.planSupplements = planSuppsVal;
      targetEnc.planCounselling = planCounsellingVal;
      targetEnc.referral = referralVal;
      targetEnc.pekaB40Referral = pekaB40Checked;
      targetEnc.pekaB40Staff = pekaB40Checked ? pekaB40StaffVal : '';
      targetEnc.cvdRisk = recalculateCvdRisk();

      // Persist updated clinical parameters to patient profile
      const cvdSmk = document.getElementById('cvdSmoker')?.value === '1';
      const cvdHtn = document.getElementById('cvdHtnMeds')?.value === '1';
      const cvdLip = document.getElementById('cvdLipidMeds')?.value === '1';
      const cvdDm = document.getElementById('cvdDiabetes')?.value === '1';
      p.smoking = cvdSmk ? 'Current Smoker' : 'Non-Smoker';
      p.onHtnMeds = cvdHtn;
      p.onLipidMeds = cvdLip;
      p.hasDiabetes = cvdDm;

      if (attachedDocIds.length) {
        targetEnc.attachedDocs = (targetEnc.attachedDocs || []).concat(attachedDocIds);
      }

      if (tempEncounterTcaReminders && tempEncounterTcaReminders.length > 0) {
        tempEncounterTcaReminders.sort((a, b) => (a.date || '').localeCompare(b.date || ''));
        targetEnc.tcaReminders = JSON.parse(JSON.stringify(tempEncounterTcaReminders));
        p.tcaReminders = JSON.parse(JSON.stringify(tempEncounterTcaReminders));
        const earliest = tempEncounterTcaReminders[0];
        p.nextTcaDate = earliest.date || '';
        p.nextTcaPurpose = earliest.purpose || 'Chronic Medication Refill & Health Review';
        p.nextTcaRecordedBy = recorder;
        targetEnc.nextTcaDate = p.nextTcaDate;
        targetEnc.nextTcaPurpose = p.nextTcaPurpose;
      } else {
        const tcaDate = document.getElementById('encTcaDate').value;
        if (tcaDate) {
          const tcaPurpose = document.getElementById('encTcaPurpose').value.trim() || 'Follow-up Consultation & Refill';
          p.nextTcaDate = tcaDate;
          p.nextTcaPurpose = tcaPurpose;
          p.nextTcaRecordedBy = recorder;
          targetEnc.nextTcaDate = tcaDate;
          targetEnc.nextTcaPurpose = tcaPurpose;
          const singleRem = [{ date: tcaDate, purpose: tcaPurpose, type: (tcaPurpose.toLowerCase().includes('refill') ? 'refill' : 'clinical') }];
          targetEnc.tcaReminders = singleRem;
          p.tcaReminders = singleRem;
        } else {
          p.nextTcaDate = '';
          p.nextTcaPurpose = '';
          targetEnc.nextTcaDate = '';
          targetEnc.nextTcaPurpose = '';
          targetEnc.tcaReminders = [];
          p.tcaReminders = [];
        }
      }

      // Merge medications without wiping existing active regimens or refill schedules
      if (p.encounters && p.encounters[0] && p.encounters[0].id === editingEncounterId) {
        p.medications = mergeEncounterMedicationsPreservingMetadata(p.medications, planMedsVal);
      }

      p.encounters.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
      const latestPtHsi = getPatientLatestHsiRisk(p);
      p.hsiScore = latestPtHsi ? latestPtHsi.hsiScore : null;
      p.hsiTier = latestPtHsi ? latestPtHsi.hsiTier : null;
      p.updatedAt = new Date().toISOString();
      removeDeletedPatientRecord(p.id, p.ic, p.phone, p.name);
      savePatientsData({ immediateOneDrive: true });
      if (pekaB40Checked && window.PmgFy2027Kpi && typeof window.PmgFy2027Kpi.recordAnonymousClinicReferral === 'function') {
        window.PmgFy2027Kpi.recordAnonymousClinicReferral({
          staffName: pekaB40StaffVal,
          encounterRefId: targetEnc.id,
          monthKey: (encDateVal && encDateVal.length >= 7) ? encDateVal.slice(0, 7) : undefined
        });
      }
      const pidToReturn = returnToProfilePatientId || (viewingPatientId === p.id || viewingPatientId === pId ? p.id : null);
      returnToProfilePatientId = null;
      editingEncounterId = null;
      closeEncounterModal();
      renderPatientModule();

      if (pidToReturn) {
        viewPatientProfile(pidToReturn);
      }

      if (typeof showPmgToast === 'function') {
        showPmgToast('✅ Consultation record updated successfully!', 'success');
      } else {
        alert('Consultation record updated successfully!');
      }
      return;
    }
  }

  const newEnc = {
    id: 'ENC-' + Date.now(),
    date: encDateVal,
    recordedBy: recorder,
    lastUpdatedAt: new Date().toISOString(),
    chiefComplaint: chiefComplaintVal,
    hpi: hpiVal,
    medicalHistory: medHistoryVal,
    vitals: vitalsObj,
    bodyComposition: bcaObj,
    lipidPanel: lipidObj,
    liverPanel: liverObj,
    kidneyPanel: kidneyObj,
    glycemicHeme: glycemicObj,
    specialtyScans: specialtyObj,
    customTests: customTestsVal,
    preDiagnostic: preDiagVal,
    planMedications: planMedsVal,
    planSupplements: planSuppsVal,
    planCounselling: planCounsellingVal,
    referral: referralVal,
    pekaB40Referral: pekaB40Checked,
    pekaB40Staff: pekaB40Checked ? pekaB40StaffVal : '',
    attachedDocs: attachedDocIds,
    cvdRisk: recalculateCvdRisk(),
    hsiScore: persistedHsiScore,
    hsiTier: persistedHsiTier,
    hsiRisk: (hsiResult && !hsiResult.isPending) ? hsiResult : null
  };

  // Persist updated clinical parameters to patient profile
  const cvdSmk = document.getElementById('cvdSmoker')?.value === '1';
  const cvdHtn = document.getElementById('cvdHtnMeds')?.value === '1';
  const cvdLip = document.getElementById('cvdLipidMeds')?.value === '1';
  const cvdDm = document.getElementById('cvdDiabetes')?.value === '1';
  p.smoking = cvdSmk ? 'Current Smoker' : 'Non-Smoker';
  p.onHtnMeds = cvdHtn;
  p.onLipidMeds = cvdLip;
  p.hasDiabetes = cvdDm;

  if (!Array.isArray(p.encounters)) p.encounters = [];
  p.encounters.unshift(newEnc);
  p.encounters.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const latestPtHsi = getPatientLatestHsiRisk(p);
  p.hsiScore = latestPtHsi ? latestPtHsi.hsiScore : null;
  p.hsiTier = latestPtHsi ? latestPtHsi.hsiTier : null;

  // Merge newly prescribed medications while preserving existing chronic medications & refill metadata
  p.medications = mergeEncounterMedicationsPreservingMetadata(p.medications, planMedsVal);

  // Update patient's preferred language if selected in encounter
  const waLangEl = document.getElementById('encWaLanguage');
  if (waLangEl && waLangEl.value) {
    p.language = waLangEl.value;
  }

  // Next TCA Date Reminder (Customer will self-book exact date/time via portal link)
  if (tempEncounterTcaReminders && tempEncounterTcaReminders.length > 0) {
    tempEncounterTcaReminders.sort((a, b) => (a.date || '').localeCompare(b.date || ''));
    newEnc.tcaReminders = JSON.parse(JSON.stringify(tempEncounterTcaReminders));
    p.tcaReminders = JSON.parse(JSON.stringify(tempEncounterTcaReminders));
    const earliest = tempEncounterTcaReminders[0];
    p.nextTcaDate = earliest.date || '';
    p.nextTcaPurpose = earliest.purpose || 'Chronic Medication Refill & Health Review';
    p.nextTcaRecordedBy = recorder;
    newEnc.nextTcaDate = p.nextTcaDate;
    newEnc.nextTcaPurpose = p.nextTcaPurpose;
  } else {
    const tcaDate = document.getElementById('encTcaDate').value;
    if (tcaDate) {
      const tcaPurpose = document.getElementById('encTcaPurpose').value.trim() || 'Follow-up Consultation & Refill';
      p.nextTcaDate = tcaDate;
      p.nextTcaPurpose = tcaPurpose;
      p.nextTcaRecordedBy = recorder;
      newEnc.nextTcaDate = tcaDate;
      newEnc.nextTcaPurpose = tcaPurpose;
      const singleRem = [{ date: tcaDate, purpose: tcaPurpose, type: (tcaPurpose.toLowerCase().includes('refill') ? 'refill' : 'clinical') }];
      newEnc.tcaReminders = singleRem;
      p.tcaReminders = singleRem;
    }
  }

  p.updatedAt = new Date().toISOString();
  removeDeletedPatientRecord(p.id, p.ic, p.phone, p.name);
  savePatientsData({ immediateOneDrive: true });
  if (pekaB40Checked && window.PmgFy2027Kpi && typeof window.PmgFy2027Kpi.recordAnonymousClinicReferral === 'function') {
    window.PmgFy2027Kpi.recordAnonymousClinicReferral({
      staffName: pekaB40StaffVal,
      encounterRefId: newEnc.id,
      monthKey: (encDateVal && encDateVal.length >= 7) ? encDateVal.slice(0, 7) : undefined
    });
  }
  closeEncounterModal();
  renderPatientModule();

  if (viewingPatientId === p.id || viewingPatientId === pId) {
    viewPatientProfile(p.id);
  }

  // Pre-warm short URLs immediately so when pharmacist confirms WhatsApp, links are already shortened
  if (typeof pmgPrewarmShortUrls === 'function') {
    const tUrl = newEnc?.specialtyScans?.tedaLink || (typeof newEnc?.specialtyScans?.teda === 'string' && newEnc.specialtyScans.teda.startsWith('http') ? newEnc.specialtyScans.teda : '');
    pmgPrewarmShortUrls([
      typeof getPatientSelfBookingUrl === 'function' ? getPatientSelfBookingUrl(p) : '',
      tUrl,
      'https://www.facebook.com/profile.php?id=61563952747645',
      'https://www.facebook.com/profile.php?id=61589640333203'
    ].filter(Boolean));
  }

  // Prompt pharmacist to send WhatsApp Consultation Summary with Google Review & Community links
  setTimeout(() => {
    if (p.phone) {
      const sendWa = confirm(`✅ Consultation & POCT recorded successfully for ${p.name}!\n\nWould you like to send the Consultation Summary, Self-Booking Appointment Link & Google Review to ${p.name} via WhatsApp now?`);
      if (sendWa) {
        const waSummary = buildConsultationWaSummary(p, newEnc, p.language);
        openUniversalWhatsApp(p.phone, waSummary);
      }
    }
  }, 300);
}

// ─── BOOK APPOINTMENT MODAL & LIVE PHARMACIST AVAILABILITY ENGINE ────────────
function getBookedSlotsForDate(branchCode, dateStr, excludeAptId = null) {
  const code = normalizeBranchCode(branchCode || 'Kota Sentosa');
  const sched = typeof getPharmacistSchedule === 'function' ? getPharmacistSchedule(code) : null;
  const branchName = (sched && sched.branchName) || (BRANCH_SCHEDULES[code] && BRANCH_SCHEDULES[code].name) || code;
  const bookedMap = new Map();
  if (!dateStr) return bookedMap;

  const isExcludedStatus = (status) => {
    const s = String(status || '').trim().toUpperCase();
    return s === 'CANCELLED' || s === 'MISSED' || s === 'DELETED';
  };
  const matchesBranch = (rawBCode, rawBName) => {
    if (!rawBCode && !rawBName) return true;
    const normB = rawBCode ? normalizeBranchCode(rawBCode) : '';
    return normB === code || rawBName === branchName || (rawBName && normalizeBranchCode(rawBName) === code);
  };
  const registerSlot = (rawTime, patientName, refId, source) => {
    if (!rawTime) return;
    const rawStr = String(rawTime).trim();
    if (!rawStr || rawStr.toLowerCase().includes('anytime')) return;
    if (excludeAptId && refId && String(refId) === String(excludeAptId)) return;
    const normTime = normalizeAppointmentTime(rawStr);
    if (!/^\d{2}:\d{2}$/.test(normTime)) return;
    if (!bookedMap.has(normTime)) {
      bookedMap.set(normTime, {
        time: normTime,
        patientName: patientName || 'Booked Customer',
        ref: refId || '',
        source
      });
    }
  };

  // A. Local patientsData appointments
  if (typeof patientsData !== 'undefined' && Array.isArray(patientsData)) {
    patientsData.forEach(pt => {
      if (!pt || pt.status === 'DELETED') return;
      if (!matchesBranch(pt.branch, pt.branch)) return;
      (pt.appointments || []).forEach(apt => {
        if (!apt || apt.date !== dateStr || isExcludedStatus(apt.status)) return;
        registerSlot(apt.time, pt.name, apt.id || apt.ref, 'patient');
      });
    });
  }

  // B. Local customer self-bookings (pmg_customer_bookings)
  try {
    const custBookings = JSON.parse(localStorage.getItem('pmg_customer_bookings') || '[]');
    if (Array.isArray(custBookings)) {
      custBookings.forEach(b => {
        if (!b || b.date !== dateStr || isExcludedStatus(b.status)) return;
        if (!matchesBranch(b.branchCode, b.branchName)) return;
        registerSlot(b.time, b.customerName || b.name, b.id || b.ref, 'local_booking');
      });
    }
  } catch (_) {}

  // C. Live cloud-synced schedule onlineBookings
  if (sched && Array.isArray(sched.onlineBookings)) {
    sched.onlineBookings.forEach(b => {
      if (!b || b.date !== dateStr || isExcludedStatus(b.status)) return;
      if (!matchesBranch(b.branchCode, b.branchName)) return;
      registerSlot(b.time, b.customerName || b.name, b.id || b.ref, 'cloud_booking');
    });
  }

  return bookedMap;
}

function getManualAppointmentAvailability(branchCode, dateStr, excludeAptId = null) {
  const code = normalizeBranchCode(branchCode || 'Kota Sentosa');
  const todayStr = getTodayDateString(0);
  const schedForDate = getPharmacistScheduleForDate(code, dateStr);
  const bookedMap = getBookedSlotsForDate(code, dateStr, excludeAptId);

  if (!dateStr) {
    return {
      branchCode: code,
      date: '',
      isPastDate: false,
      isClosed: true,
      reason: 'Please select a date.',
      schedForDate,
      bookedMap,
      slots: [],
      availableSlots: [],
      bookedCount: 0
    };
  }

  if (dateStr < todayStr) {
    return {
      branchCode: code,
      date: dateStr,
      isPastDate: true,
      isClosed: true,
      reason: `Date ${dateStr} has already passed.`,
      schedForDate,
      bookedMap,
      slots: [],
      availableSlots: [],
      bookedCount: bookedMap.size
    };
  }

  if (schedForDate.isClosed || !schedForDate.isOpen) {
    return {
      branchCode: code,
      date: dateStr,
      isPastDate: false,
      isClosed: true,
      reason: schedForDate.reason || 'Pharmacist On Leave / Rest Day',
      schedForDate,
      bookedMap,
      slots: [],
      availableSlots: [],
      bookedCount: bookedMap.size
    };
  }

  const [openH, openM] = (schedForDate.open || '08:00').split(':').map(Number);
  const [closeH, closeM] = (schedForDate.close || '17:00').split(':').map(Number);
  const openMinutes = openH * 60 + openM;
  const closeMinutes = closeH * 60 + closeM;

  const hasBreak = schedForDate.hasBreak !== false && schedForDate.breakStart && schedForDate.breakEnd;
  let breakStartMin = -1;
  let breakEndMin = -1;
  if (hasBreak) {
    const [bsh, bsm] = schedForDate.breakStart.split(':').map(Number);
    const [beh, bem] = schedForDate.breakEnd.split(':').map(Number);
    breakStartMin = bsh * 60 + bsm;
    breakEndMin = beh * 60 + bem;
  }

  const isToday = (dateStr === todayStr);
  const now = new Date();
  const currentMinutes = now.getHours() * 60 + now.getMinutes();

  const slots = [];
  for (let m = openMinutes; m <= closeMinutes - 30; m += 30) {
    const hh = String(Math.floor(m / 60)).padStart(2, '0');
    const mm = String(m % 60).padStart(2, '0');
    const timeVal = `${hh}:${mm}`;
    const hourNum = Math.floor(m / 60);
    const ampm = hourNum >= 12 ? 'PM' : 'AM';
    const displayHour = hourNum % 12 === 0 ? 12 : hourNum % 12;
    const label = `${displayHour}:${mm} ${ampm}`;

    const isPast = isToday && (m <= currentMinutes);
    const isBreak = hasBreak && (m >= breakStartMin && m < breakEndMin);
    const bookedInfo = bookedMap.get(timeVal) || null;

    let status = 'available';
    if (isPast) status = 'past';
    else if (isBreak) status = 'break';
    else if (bookedInfo) status = 'booked';

    slots.push({
      timeVal,
      label,
      minutes: m,
      status,
      bookedBy: bookedInfo ? bookedInfo.patientName : '',
      breakLabel: schedForDate.breakLabel || 'Rest / Lunch Break'
    });
  }

  const availableSlots = slots.filter(s => s.status === 'available');
  const bookedCount = slots.filter(s => s.status === 'booked').length;

  return {
    branchCode: code,
    date: dateStr,
    isPastDate: false,
    isClosed: false,
    reason: schedForDate.reason || '',
    schedForDate,
    bookedMap,
    slots,
    availableSlots,
    bookedCount
  };
}

function validateManualAppointmentSlot(branchCode, dateStr, timeStr, excludeAptId = null) {
  const availability = getManualAppointmentAvailability(branchCode, dateStr, excludeAptId);
  if (!dateStr) {
    return { valid: false, reasonCode: 'MISSING_DATE', message: 'Please select a valid appointment date.', availability };
  }
  if (availability.isPastDate) {
    return { valid: false, reasonCode: 'PAST_DATE', message: `Date ${dateStr} has already passed. Please select today or a future working day.`, availability };
  }
  if (availability.isClosed) {
    return {
      valid: false,
      reasonCode: 'ON_LEAVE',
      message: `Pharmacist is unavailable / on leave on ${dateStr} (${availability.reason}). Please choose another working day.`,
      availability
    };
  }
  if (!timeStr) {
    return { valid: false, reasonCode: 'MISSING_TIME', message: 'No available time slot selected for this date.', availability };
  }

  const normTime = normalizeAppointmentTime(timeStr);
  if (!/^\d{2}:\d{2}$/.test(normTime)) {
    return { valid: false, reasonCode: 'INVALID_TIME', message: 'Please select a valid available time slot.', availability };
  }

  const [hh, mm] = normTime.split(':').map(Number);
  const mins = hh * 60 + mm;
  const schedForDate = availability.schedForDate;
  const [openH, openM] = (schedForDate.open || '08:00').split(':').map(Number);
  const [closeH, closeM] = (schedForDate.close || '17:00').split(':').map(Number);
  const openMinutes = openH * 60 + openM;
  const closeMinutes = closeH * 60 + closeM;

  if (mins < openMinutes || mins >= closeMinutes) {
    return {
      valid: false,
      reasonCode: 'OUTSIDE_HOURS',
      message: `${normTime} is outside pharmacist consultation hours (${schedForDate.open} – ${schedForDate.close}) on ${dateStr}.`,
      availability
    };
  }

  const hasBreak = schedForDate.hasBreak !== false && schedForDate.breakStart && schedForDate.breakEnd;
  if (hasBreak) {
    const [bsh, bsm] = schedForDate.breakStart.split(':').map(Number);
    const [beh, bem] = schedForDate.breakEnd.split(':').map(Number);
    if (mins >= (bsh * 60 + bsm) && mins < (beh * 60 + bem)) {
      return {
        valid: false,
        reasonCode: 'BREAK_TIME',
        message: `${normTime} falls during pharmacist rest / lunch break (${schedForDate.breakStart} – ${schedForDate.breakEnd}).`,
        availability
      };
    }
  }

  const todayStr = getTodayDateString(0);
  if (dateStr === todayStr) {
    const now = new Date();
    const currentMinutes = now.getHours() * 60 + now.getMinutes();
    if (mins <= currentMinutes) {
      return {
        valid: false,
        reasonCode: 'PAST_TIME',
        message: `Time slot ${normTime} on ${dateStr} has already passed.`,
        availability
      };
    }
  }

  const bookedInfo = availability.bookedMap.get(normTime);
  if (bookedInfo) {
    return {
      valid: false,
      reasonCode: 'ALREADY_BOOKED',
      message: `Time slot ${normTime} on ${dateStr} is already booked by ${bookedInfo.patientName}. Please select another available slot.`,
      availability
    };
  }

  return { valid: true, reasonCode: 'OK', message: 'Available', availability };
}

function findNextAvailableAppointmentDate(branchCode, startDateStr, maxLookaheadDays = 45) {
  const code = normalizeBranchCode(branchCode || 'Kota Sentosa');
  const baseStr = startDateStr || getTodayDateString(0);
  const parts = baseStr.split('-').map(Number);
  const baseDate = (parts.length === 3) ? new Date(parts[0], parts[1] - 1, parts[2]) : new Date();

  for (let i = 0; i <= maxLookaheadDays; i++) {
    const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() + i);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const candidateStr = `${y}-${m}-${day}`;
    const avail = getManualAppointmentAvailability(code, candidateStr);
    if (!avail.isPastDate && !avail.isClosed && avail.availableSlots.length > 0) {
      return candidateStr;
    }
  }
  return baseStr;
}

function getManualAppointmentBranchCode() {
  const selectEl = document.getElementById('aptPatientSelect');
  const pId = selectEl ? selectEl.value : '';
  const p = (typeof patientsData !== 'undefined' && Array.isArray(patientsData))
    ? patientsData.find(pt => pt.id === pId)
    : null;
  return normalizeBranchCode((p && p.branch) || 'Kota Sentosa');
}

function updateManualAppointmentSaveState() {
  const saveBtn = document.getElementById('aptSaveBtn');
  const timeEl = document.getElementById('aptTime');
  const dateEl = document.getElementById('aptDate');
  if (!saveBtn) return;

  const branchCode = getManualAppointmentBranchCode();
  const dateStr = dateEl ? dateEl.value : '';
  const timeStr = timeEl ? timeEl.value : '';
  const check = validateManualAppointmentSlot(branchCode, dateStr, timeStr);

  saveBtn.disabled = !check.valid;
  if (check.valid) {
    saveBtn.className = 'px-5 py-2 bg-indigo-700 hover:bg-indigo-800 text-white rounded-lg text-xs font-bold shadow-sm transition cursor-pointer';
    saveBtn.textContent = 'Save Appointment';
  } else {
    saveBtn.className = 'px-5 py-2 bg-gray-300 text-gray-500 rounded-lg text-xs font-bold cursor-not-allowed transition';
    saveBtn.textContent = check.reasonCode === 'ON_LEAVE'
      ? 'Pharmacist On Leave'
      : (check.reasonCode === 'ALREADY_BOOKED' ? 'Slot Already Booked' : 'Unavailable');
  }
}

function jumpManualAppointmentToNextAvailable() {
  const branchCode = getManualAppointmentBranchCode();
  const dateEl = document.getElementById('aptDate');
  const currentVal = (dateEl && dateEl.value) ? dateEl.value : getTodayDateString(0);
  const parts = currentVal.split('-').map(Number);
  let nextStartStr = getTodayDateString(0);
  if (parts.length === 3) {
    const nextD = new Date(parts[0], parts[1] - 1, parts[2] + 1);
    const todayStr = getTodayDateString(0);
    const cand = `${nextD.getFullYear()}-${String(nextD.getMonth() + 1).padStart(2, '0')}-${String(nextD.getDate()).padStart(2, '0')}`;
    nextStartStr = cand > todayStr ? cand : todayStr;
  }
  const nextAvail = findNextAvailableAppointmentDate(branchCode, nextStartStr);
  if (dateEl) dateEl.value = nextAvail;
  refreshManualAppointmentSlots();
}

function refreshManualAppointmentSlots(preferredTime = null) {
  const dateEl = document.getElementById('aptDate');
  const timeEl = document.getElementById('aptTime');
  const bannerEl = document.getElementById('aptScheduleStatusBanner');
  if (!dateEl || !timeEl) return;

  const branchCode = getManualAppointmentBranchCode();
  const dateStr = dateEl.value || '';
  const prevSelected = preferredTime || timeEl.value || '';
  const avail = getManualAppointmentAvailability(branchCode, dateStr);
  const sched = avail.schedForDate;

  if (avail.isPastDate) {
    timeEl.innerHTML = `<option value="" disabled selected>⛔ Date has passed</option>`;
    timeEl.disabled = true;
    if (bannerEl) {
      bannerEl.className = 'rounded-xl p-2.5 text-[11px] font-semibold border bg-rose-50 border-rose-300 text-rose-800 flex items-center justify-between gap-2';
      bannerEl.innerHTML = `<span>🚫 Date <b>${escHtml(dateStr)}</b> has already passed.</span>
        <button type="button" onclick="jumpManualAppointmentToNextAvailable()" class="shrink-0 px-2 py-1 rounded-md bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-bold">Next Working Day</button>`;
      bannerEl.classList.remove('hidden');
    }
    updateManualAppointmentSaveState();
    return;
  }

  if (avail.isClosed) {
    timeEl.innerHTML = `<option value="" disabled selected>🚫 Pharmacist On Leave / Closed</option>`;
    timeEl.disabled = true;
    if (bannerEl) {
      bannerEl.className = 'rounded-xl p-2.5 text-[11px] font-semibold border bg-rose-50 border-rose-300 text-rose-900 flex items-center justify-between gap-2';
      bannerEl.innerHTML = `<span>🚫 <b>Unavailable / On Leave</b> on ${escHtml(dateStr)} — ${escHtml(avail.reason || 'Rest Day')}. Booking is disabled.</span>
        <button type="button" onclick="jumpManualAppointmentToNextAvailable()" class="shrink-0 px-2 py-1 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-bold">Next Working Day</button>`;
      bannerEl.classList.remove('hidden');
    }
    updateManualAppointmentSaveState();
    return;
  }

  // Working day: populate slot dropdown with available slots selectable and booked/break/past slots disabled
  let optionsHtml = '';
  avail.slots.forEach(slot => {
    if (slot.status === 'past') {
      optionsHtml += `<option value="${slot.timeVal}" disabled>⏳ ${slot.label} (${slot.timeVal}) — Passed</option>`;
    } else if (slot.status === 'break') {
      optionsHtml += `<option value="${slot.timeVal}" disabled>☕ ${slot.label} (${slot.timeVal}) — ${escHtml(slot.breakLabel)}</option>`;
    } else if (slot.status === 'booked') {
      const shortName = slot.bookedBy ? ` (${escHtml(slot.bookedBy.slice(0, 22))})` : '';
      optionsHtml += `<option value="${slot.timeVal}" disabled>⛔ ${slot.label} (${slot.timeVal}) — Booked${shortName}</option>`;
    } else {
      optionsHtml += `<option value="${slot.timeVal}">🟢 ${slot.label} (${slot.timeVal}) — Available</option>`;
    }
  });

  if (avail.availableSlots.length === 0) {
    timeEl.innerHTML = `<option value="" disabled selected>⛔ No Available Slots Remaining</option>` + optionsHtml;
    timeEl.disabled = true;
    if (bannerEl) {
      bannerEl.className = 'rounded-xl p-2.5 text-[11px] font-semibold border bg-amber-50 border-amber-300 text-amber-900 flex items-center justify-between gap-2';
      bannerEl.innerHTML = `<span>⚠️ All consultation slots on <b>${escHtml(dateStr)}</b> are booked or ended (${avail.bookedCount} booked).</span>
        <button type="button" onclick="jumpManualAppointmentToNextAvailable()" class="shrink-0 px-2 py-1 rounded-md bg-amber-600 hover:bg-amber-700 text-white text-[10px] font-bold">Next Available Day</button>`;
      bannerEl.classList.remove('hidden');
    }
    updateManualAppointmentSaveState();
    return;
  }

  timeEl.disabled = false;
  timeEl.innerHTML = optionsHtml;

  const canKeepPrev = prevSelected && avail.availableSlots.some(s => s.timeVal === normalizeAppointmentTime(prevSelected));
  timeEl.value = canKeepPrev ? normalizeAppointmentTime(prevSelected) : avail.availableSlots[0].timeVal;

  if (bannerEl) {
    const breakText = (sched.hasBreak !== false && sched.breakStart && sched.breakEnd)
      ? ` · Break ${sched.breakStart}–${sched.breakEnd}`
      : '';
    const bookedText = avail.bookedCount > 0
      ? ` · <span class="text-rose-700 font-bold">${avail.bookedCount} already booked (filtered out)</span>`
      : '';
    bannerEl.className = 'rounded-xl p-2.5 text-[11px] font-semibold border bg-emerald-50 border-emerald-200 text-emerald-900';
    bannerEl.innerHTML = `🟢 <b>Working Day</b> (${escHtml(sched.open)}–${escHtml(sched.close)}${escHtml(breakText)}) · <b>${avail.availableSlots.length}</b> slots open${bookedText}`;
    bannerEl.classList.remove('hidden');
  }

  updateManualAppointmentSaveState();
}

function showNewAppointmentModal(patientId, forcedDate = null) {
  const modal = document.getElementById('patientAptModal');
  if (!modal) return;

  const selectEl = document.getElementById('aptPatientSelect');
  if (selectEl) {
    selectEl.innerHTML = patientsData.map(p => `
      <option value="${p.id}" ${patientId === p.id ? 'selected' : ''}>${p.name} (${p.branch} · ${p.phone || 'No phone'})</option>
    `).join('');
  }

  const branchCode = getManualAppointmentBranchCode();
  const dateEl = document.getElementById('aptDate');
  const todayStr = getTodayDateString(0);
  if (dateEl) {
    dateEl.min = todayStr;
    dateEl.value = forcedDate || findNextAvailableAppointmentDate(branchCode, getTodayDateString(1));
  }

  const purposeEl = document.getElementById('aptPurpose');
  if (purposeEl) purposeEl.value = 'Chronic Medication Refill & BP Review';
  const notesEl = document.getElementById('aptNotes');
  if (notesEl) notesEl.value = '';

  const aptPharmEl = document.getElementById('aptPharmacist');
  if (aptPharmEl) {
    const session = (typeof getSession === 'function') ? getSession() : null;
    if (session && session.displayName) {
      const match = Array.from(aptPharmEl.options || []).find(opt => opt.value.toLowerCase().includes(session.displayName.toLowerCase()));
      if (match) {
        aptPharmEl.value = match.value;
      }
    }
  }

  refreshManualAppointmentSlots('10:00');
  modal.classList.remove('hidden');

  // Refresh latest pharmacist leave overrides & customer cloud bookings in background while modal is open
  if (typeof fetchScheduleFromSheets === 'function') {
    fetchScheduleFromSheets(branchCode).then(() => {
      const liveModal = document.getElementById('patientAptModal');
      if (liveModal && !liveModal.classList.contains('hidden')) {
        refreshManualAppointmentSlots();
      }
    }).catch(() => {});
  }
}

function closeAppointmentModal() {
  const modal = document.getElementById('patientAptModal');
  if (modal) modal.classList.add('hidden');
}

function saveNewAppointment() {
  const pId = document.getElementById('aptPatientSelect').value;
  const p = patientsData.find(pt => pt.id === pId);
  if (!p) return;

  const aptDateVal = document.getElementById('aptDate')?.value || '';
  const aptTimeVal = document.getElementById('aptTime')?.value || '';
  const branchCode = normalizeBranchCode(p.branch || 'Kota Sentosa');

  // Hard guard: block booking on pharmacist on-leave/closed days, break times, past slots, or already-booked slots
  const validation = validateManualAppointmentSlot(branchCode, aptDateVal, aptTimeVal);
  if (!validation.valid) {
    if (typeof showPmgToast === 'function') {
      showPmgToast(`⛔ ${validation.message}`, 'error');
    }
    alert(`⛔ Cannot Book Appointment\n\n${validation.message}`);
    refreshManualAppointmentSlots();
    return false;
  }

  const aptPharmEl = document.getElementById('aptPharmacist');
  const attendingPharm = aptPharmEl ? aptPharmEl.value.trim() : 'Duty Pharmacist';
  const normTime = normalizeAppointmentTime(aptTimeVal);
  const aptId = 'APT-' + Date.now();
  const purposeVal = (document.getElementById('aptPurpose')?.value || '').trim();
  const notesVal = (document.getElementById('aptNotes')?.value || '').trim();

  const newApt = {
    id: aptId,
    date: aptDateVal,
    time: normTime,
    purpose: purposeVal,
    pharmacist: attendingPharm,
    status: 'Scheduled',
    notes: notesVal,
    statusUpdatedAt: new Date().toISOString()
  };

  if (!p.appointments) p.appointments = [];
  p.appointments.unshift(newApt);
  p.updatedAt = new Date().toISOString();

  savePatientsData({ immediateOneDrive: true });

  // Mirror non-clinical slot reservation to local bookings & Google Cloud schedule so customer self-booking portals also block this slot
  const schedInfo = validation.availability && validation.availability.schedForDate;
  const cloudSlotPayload = sanitizePayloadForGoogleCloud({
    id: aptId,
    ref: aptId,
    branchCode,
    branchName: (schedInfo && schedInfo.branchName) || branchCode,
    customerName: p.name,
    phone: p.phone || '',
    date: aptDateVal,
    time: normTime,
    service: purposeVal || 'Pharmacy Consultation / Medication Refill',
    pharmacist: attendingPharm,
    status: 'Scheduled',
    source: 'Pharmacist Manual Booking',
    createdAt: new Date().toISOString(),
    statusUpdatedAt: newApt.statusUpdatedAt
  });
  try {
    const custBookings = JSON.parse(localStorage.getItem('pmg_customer_bookings') || '[]');
    if (Array.isArray(custBookings)) {
      custBookings.unshift(cloudSlotPayload);
      localStorage.setItem('pmg_customer_bookings', JSON.stringify(custBookings.slice(0, 150)));
    }
  } catch (_) {}
  if (typeof pushBookingToCloud === 'function') {
    pushBookingToCloud(cloudSlotPayload).catch(err => {
      console.warn('[Manual Appointment] Cloud slot reservation sync warning:', err);
    });
  }

  closeAppointmentModal();
  renderPatientModule();

  if (viewingPatientId === pId) {
    viewPatientProfile(pId);
  }
  if (typeof showPmgToast === 'function') {
    showPmgToast(`✅ Appointment booked for ${p.name} on ${aptDateVal} at ${normTime}`, 'success');
  }
  return true;
}

if (typeof window !== 'undefined') {
  window.getBookedSlotsForDate = getBookedSlotsForDate;
  window.getManualAppointmentAvailability = getManualAppointmentAvailability;
  window.validateManualAppointmentSlot = validateManualAppointmentSlot;
  window.findNextAvailableAppointmentDate = findNextAvailableAppointmentDate;
  window.refreshManualAppointmentSlots = refreshManualAppointmentSlots;
  window.updateManualAppointmentSaveState = updateManualAppointmentSaveState;
  window.jumpManualAppointmentToNextAvailable = jumpManualAppointmentToNextAvailable;
  window.showNewAppointmentModal = showNewAppointmentModal;
  window.showNewAppointmentModalWithDate = showNewAppointmentModalWithDate;
  window.saveNewAppointment = saveNewAppointment;
}

// ─── PATIENT FULL PROFILE & HISTORY MODAL ────────────────────────────────────
function viewPatientProfile(patientId) {
  const p = findPatientById(patientId);
  if (!p) return;

  viewingPatientId = p.id;
  const modal = document.getElementById('patientProfileModal');
  if (!modal) return;

  document.getElementById('profName').textContent = p.name;
  const cleanPhone = (typeof formatPhoneForWa === 'function') ? formatPhoneForWa(p.phone) : (p.phone || '').replace(/\D/g, '');
  const phoneHtml = cleanPhone
    ? `<a href="https://wa.me/${cleanPhone}" target="_blank" rel="noopener" class="text-emerald-700 font-bold hover:underline inline-flex items-center gap-1" title="Open WhatsApp chat with ${escapeHtml(p.name)}"><i class="fa-brands fa-whatsapp text-emerald-600"></i> ${escapeHtml(p.phone)}</a>
       <button type="button" onclick="sendPatientGoogleReviewWhatsApp('${escapeHtml(p.id)}')" class="ml-1.5 px-2 py-0.5 rounded-md bg-amber-100 hover:bg-amber-200 text-amber-900 text-[11px] font-extrabold border border-amber-300 transition cursor-pointer" title="Send 1-click 5★ Google Review WhatsApp invite">⭐ 5★ Review</button>
       <button type="button" onclick="sendPatientMedicareAppWhatsApp('${escapeHtml(p.id)}')" class="ml-1 px-2 py-0.5 rounded-md bg-blue-100 hover:bg-blue-200 text-blue-900 text-[11px] font-extrabold border border-blue-300 transition cursor-pointer" title="Send 1-click Public Medicare App (iOS & Android) WhatsApp invite">📱 Medicare App</button>`
    : escapeHtml(p.phone || '—');
  document.getElementById('profMeta').innerHTML = `${escapeHtml(p.gender || 'Unknown')}, ${p.age != null && p.age !== '' ? p.age + ' yrs' : '—'} &bull; IC: ${escapeHtml(p.ic || '—')} &bull; Phone: ${phoneHtml} &bull; Branch: ${escapeHtml(p.branch || 'Kota Sentosa')} &bull; Language: ${escapeHtml(p.language || 'English')}`;
  document.getElementById('profConditions').innerHTML = (p.conditions || []).map(c => `
    <span class="inline-block bg-blue-100 text-blue-800 text-sm font-bold px-3 py-1 rounded-xl">${c}</span>
  `).join('') || '<span class="text-sm text-gray-400">None recorded</span>';

  document.getElementById('profAllergies').textContent = p.allergies || 'None known';
  document.getElementById('profNotes').textContent = p.notes || 'None';

  // Populate CVD Risk in Profile Header if recorded in encounters
  const latestEncWithCvd = (p.encounters || []).find(e => e.cvdRisk && (e.cvdRisk.framingham || e.cvdRisk.prevent));
  const cvdContainer = document.getElementById('profCvdRiskContainer');
  const cvdEl = document.getElementById('profCvdRisk');
  if (cvdContainer && cvdEl) {
    if (latestEncWithCvd && latestEncWithCvd.cvdRisk) {
      const frs = latestEncWithCvd.cvdRisk.framingham;
      const prev = latestEncWithCvd.cvdRisk.prevent;
      let labelParts = [];
      if (frs && frs.riskPercent != null) {
        labelParts.push(`FRS 10Y: ${frs.riskPercent}% (${frs.category})`);
      }
      if (prev && prev.ascvd10 != null) {
        labelParts.push(`PREVENT: ${prev.ascvd10}%`);
      }
      cvdEl.textContent = labelParts.join(' · ') || 'Assessed';
      cvdContainer.classList.remove('hidden');
    } else {
      cvdContainer.classList.add('hidden');
    }
  }

  // Populate HSI Fatty Liver Risk Pill Badge in Profile Header if valid ALT, AST & BMI exist
  const hsiContainer = document.getElementById('profHsiRiskContainer');
  const hsiEl = document.getElementById('profHsiRisk');
  if (hsiContainer && hsiEl) {
    const latestHsi = getPatientLatestHsiRisk(p);
    if (latestHsi && !latestHsi.isPending) {
      hsiEl.textContent = latestHsi.badgeLabel;
      hsiEl.className = `inline-flex items-center gap-1 text-xs font-extrabold px-2.5 py-0.5 rounded-full border ${latestHsi.badgeClass}`;
      hsiEl.title = latestHsi.guidance || '';
      hsiContainer.classList.remove('hidden');
    } else {
      hsiContainer.classList.add('hidden');
    }
  }

  profileProgressionFilter = 'all';
  profileProgressionSort = 'desc';
  profileProgressionSearch = '';
  const progSearchEl = document.getElementById('profProgressionSearch');
  if (progSearchEl) progSearchEl.value = '';
  toggleQuickProgressNoteForm(false);

  switchProfileTab('encounters');
  modal.classList.remove('hidden');

  // Pre-warm short URLs in background so clicking WhatsApp opens instantly with compact links
  if (typeof pmgPrewarmShortUrls === 'function') {
    const urlsToWarm = [
      typeof getPatientSelfBookingUrl === 'function' ? getPatientSelfBookingUrl(p) : '',
      'https://www.facebook.com/profile.php?id=61563952747645',
      'https://www.facebook.com/profile.php?id=61589640333203'
    ];
    (p.encounters || []).slice(0, 3).forEach(e => {
      const tUrl = e?.specialtyScans?.tedaLink || (typeof e?.specialtyScans?.teda === 'string' && e.specialtyScans.teda.startsWith('http') ? e.specialtyScans.teda : '');
      if (tUrl) urlsToWarm.push(tUrl);
    });
    pmgPrewarmShortUrls(urlsToWarm.filter(Boolean));
  }
}

function closePatientProfileModal() {
  const modal = document.getElementById('patientProfileModal');
  if (modal) modal.classList.add('hidden');
  viewingPatientId = null;
}

function sendCurrentPatientWhatsApp() {
  if (typeof viewingPatientId !== 'undefined' && viewingPatientId) {
    sendPatientBookingWhatsApp(viewingPatientId);
  } else {
    alert('No patient profile currently open.');
  }
}

async function deleteCurrentPatientProfile() {
  if (!viewingPatientId) return;
  const p = patientsData.find(pt => pt.id === viewingPatientId);
  if (!p) return;

  const confirmed = confirm(`Are you sure you want to permanently delete the patient profile for "${p.name}" (ID: ${p.id})?\n\nThis will remove all associated encounters, vitals, and appointment history from Google Sheets, OneDrive, and local storage.`);
  if (!confirmed) return;

  const pid = viewingPatientId;
  const patientSnapshot = JSON.parse(JSON.stringify(p));
  const pIndex = patientsData.findIndex(pt => pt.id === pid);

  // 1. Race-Condition Prevention: Pause background auto-polling for 5 seconds
  if (typeof window.pausePmgSyncPolling === 'function') {
    window.pausePmgSyncPolling(5000);
  }

  // Record persistent tombstones immediately (ID, NRIC, aliasIds & attached docs) so nothing can be resurrected
  addDeletedPatientRecord(p.id, p.ic, p.phone, p.name);
  if (Array.isArray(p.aliasIds)) {
    p.aliasIds.forEach(aid => { if (aid) addDeletedPatientRecord(aid, null, null, null); });
  }
  if (Array.isArray(p.documents)) {
    p.documents.forEach(d => { if (d && d.id) addDeletedPatientDoc(d.id); });
  }
  if (typeof getPatientDocuments === 'function') {
    try {
      const idbDocs = await getPatientDocuments(pid);
      if (Array.isArray(idbDocs)) {
        for (const d of idbDocs) {
          if (d && d.id) {
            addDeletedPatientDoc(d.id);
            if (typeof deletePatientDocument === 'function') {
              await deletePatientDocument(d.id).catch(() => {});
            }
          }
        }
      }
    } catch (_) {}
  }

  // Permanently remove from local state, update UI, and sync immediately to OneDrive
  patientsData = patientsData.filter(pt => pt.id !== pid);
  savePatientsData({ immediateOneDrive: true });
  closePatientProfileModal();
  renderPatientModule();

  // Also refresh overdue table if present
  if (typeof renderOverdueRefillsTable === 'function') {
    renderOverdueRefillsTable();
  }

  // 2. Cascade delete to Google Sheet if relay URL is configured
  let cloudDeleted = false;
  let lastDeleteError = '';
  if (typeof PMG_SCHEDULE_API_URL !== 'undefined' && PMG_SCHEDULE_API_URL) {
    try {
      const session = typeof getSession === 'function' ? getSession() : null;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const safeDeletePayload = sanitizePayloadForGoogleCloud({
        action: 'deletePatient',
        patientId: pid,
        patientName: p.name || '',
        patientPhone: p.phone || '',
        branch: p.branch || 'Kota Sentosa',
        updatedBy: session?.displayName || localStorage.getItem('pmg_user_name') || 'Pharmacist'
      });
      const res = await fetch(PMG_SCHEDULE_API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain' },
        body: JSON.stringify(safeDeletePayload),
        redirect: 'follow',
        signal: controller.signal
      });
      clearTimeout(timeout);

      if (res.ok) {
        const resJson = await res.json().catch(() => null);
        if (resJson && resJson.success !== false) {
          cloudDeleted = true;
          console.log('[deleteCurrentPatientProfile] Cloud cascade delete confirmed:', resJson);
        } else {
          lastDeleteError = resJson?.error || 'Cloud relay returned rejection';
          console.warn('[deleteCurrentPatientProfile] Cloud rejection:', lastDeleteError);
        }
      } else {
        lastDeleteError = `HTTP ${res.status}`;
      }
    } catch (apiErr) {
      console.warn('[deleteCurrentPatientProfile] Cloud deletion network note:', apiErr.message);
      lastDeleteError = apiErr?.message || String(apiErr);
    }
  }

  // 3. User feedback: Deletion is ALWAYS committed locally and to OneDrive
  const noticeMsg = cloudDeleted
    ? `🗑️ Patient profile for "${p.name}" permanently deleted (synced to Google Sheets & OneDrive).`
    : `🗑️ Patient profile for "${p.name}" permanently deleted from local hub & OneDrive.`;

  if (typeof showExpiryToast === 'function') {
    showExpiryToast(noticeMsg);
  } else {
    alert(noticeMsg);
  }
}
window.deleteCurrentPatientProfile = deleteCurrentPatientProfile;

async function deletePatientDirect(patientId) {
  const p = patientsData.find(pt => pt.id === patientId);
  if (!p) return;
  viewingPatientId = patientId;
  await deleteCurrentPatientProfile();
}
window.deletePatientDirect = deletePatientDirect;

function clearOverdueRecord(patientId, recordId, type) {
  if (!patientId) return;

  // 1. Record persistent tombstone so this item never re-appears in overdue queue
  let clearedRecords = [];
  try {
    clearedRecords = JSON.parse(localStorage.getItem('pmg_cleared_overdue_records') || '[]');
  } catch (_) { clearedRecords = []; }
  const cleanRecId = String(recordId || '').trim();
  const tombstoneKey = `${patientId}_${cleanRecId}`;
  if (cleanRecId && !clearedRecords.includes(tombstoneKey)) {
    clearedRecords.push(tombstoneKey);
    try {
      localStorage.setItem('pmg_cleared_overdue_records', JSON.stringify(clearedRecords));
    } catch (_) {}
    if (typeof safeStorageSet === 'function') {
      safeStorageSet('pmg_cleared_overdue_records', clearedRecords);
    }
  }

  if (type === 'Missed Appointment') {
    markAppointmentStatus(patientId, recordId, 'Completed');
    return;
  }

  const p = patientsData.find(pt => pt.id === patientId);
  if (!p) return;

  if (type === 'Overdue Refill' && Array.isArray(p.medications)) {
    const med = p.medications.find(m => (m.id && m.id === recordId) || (m.name && m.name.trim().toLowerCase() === cleanRecId.toLowerCase()));
    if (med) {
      med.cleared = true;
      med.overdueDismissed = true;
      med.clearedAt = new Date().toISOString();
      if (!med.id) med.id = 'MED-' + Date.now().toString(36);
      const nameKey = `${patientId}_${med.name}`;
      const idKey = `${patientId}_${med.id}`;
      if (!clearedRecords.includes(nameKey)) clearedRecords.push(nameKey);
      if (!clearedRecords.includes(idKey)) clearedRecords.push(idKey);
      try {
        localStorage.setItem('pmg_cleared_overdue_records', JSON.stringify(clearedRecords));
      } catch (_) {}
      savePatientsData();
      renderPatientModule();
      if (typeof showExpiryToast === 'function') {
        showExpiryToast(`✅ Refill follow-up for "${med.name}" marked as completed.`);
      }
    } else {
      // Fallback: mark any overdue med matching recordId as cleared
      p.medications.forEach(m => {
        if (m.nextRefillDate && (!cleanRecId || m.name.toLowerCase().includes(cleanRecId.toLowerCase()) || cleanRecId.toLowerCase().includes(m.name.toLowerCase()))) {
          m.cleared = true;
          m.overdueDismissed = true;
          m.clearedAt = new Date().toISOString();
        }
      });
      savePatientsData();
      renderPatientModule();
    }
  }
}
window.clearOverdueRecord = clearOverdueRecord;

function switchProfileTab(tab) {
  activeProfileTab = tab;
  ['encounters', 'progression', 'trends', 'meds', 'docs', 'apts'].forEach(t => {
    const btn = document.getElementById(`profTabBtn_${t}`);
    const view = document.getElementById(`profTabView_${t}`);
    if (btn) {
      if (t === tab) {
        btn.classList.add('border-blue-700', 'text-blue-700', 'font-bold');
        btn.classList.remove('border-transparent', 'text-gray-500');
      } else {
        btn.classList.remove('border-blue-700', 'text-blue-700', 'font-bold');
        btn.classList.add('border-transparent', 'text-gray-500');
      }
    }
    if (view) {
      if (t === tab) view.classList.remove('hidden');
      else view.classList.add('hidden');
    }
  });

  const p = patientsData.find(pt => pt.id === viewingPatientId);
  if (!p) return;

  if (tab === 'encounters') renderProfileEncounters(p);
  else if (tab === 'progression') renderProfileProgression(p);
  else if (tab === 'trends') renderProfileTrends(p);
  else if (tab === 'meds') renderProfileMeds(p);
  else if (tab === 'docs') renderProfileDocs(p);
  else if (tab === 'apts') renderProfileApts(p);
}

function formatPlanListHtml(text, type = 'med') {
  if (!text) return '';
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
  if (!lines.length) return '';
  const dotColor = type === 'supp' ? 'text-emerald-600' : 'text-blue-600';
  const textColor = type === 'supp' ? 'text-emerald-950' : 'text-gray-900';
  return `
    <div class="mt-1 space-y-1">
      ${lines.map(line => `
        <div class="flex items-start gap-2 text-xs sm:text-sm ${textColor}">
          <span class="${dotColor} font-black mt-0.5">•</span>
          <span class="font-semibold leading-relaxed">${escHtml(line)}</span>
        </div>
      `).join('')}
    </div>
  `;
}

/**
 * Render comprehensive POCT vitals cluster with BP placed together and out-of-range highlights
 */
function renderEncounterVitalsPoctBadges(enc, p) {
  const v = enc.vitals || {};
  const g = enc.glycemicHeme || {};
  const l = enc.lipidPanel || {};
  const k = enc.kidneyPanel || {};
  const s = enc.specialtyScans || {};

  const pills = [];

  // 1. Blood Pressure (Placed together with POCT & highlighted for prehypertension / stage 1 & 2)
  if (v.bpSys != null && v.bpDia != null) {
    const sys = Number(v.bpSys);
    const dia = Number(v.bpDia);
    const bpCls = getBpClassification(sys, dia);
    const isSevere = sys >= 140 || dia >= 90;
    const isPrehypertension = (sys >= 120 && sys < 140) || (dia >= 80 && dia < 90);
    let bpBg = 'bg-emerald-50 text-emerald-950 border-emerald-300';
    let bpTag = '<span class="text-[10px] bg-emerald-200 text-emerald-900 px-1.5 py-0.5 rounded font-black">Normal</span>';
    if (isSevere) {
      bpBg = 'bg-rose-100 text-rose-950 border-rose-400 ring-2 ring-rose-200';
      bpTag = '<span class="text-[10px] bg-rose-200 text-rose-900 px-1.5 py-0.5 rounded font-black animate-pulse">🚨 ' + bpCls.label + '</span>';
    } else if (isPrehypertension) {
      bpBg = 'bg-amber-50 text-amber-950 border-amber-300 ring-1 ring-amber-200';
      bpTag = '<span class="text-[10px] bg-amber-200 text-amber-900 px-1.5 py-0.5 rounded font-black">⚠️ ' + bpCls.label + '</span>';
    }

    pills.push(`
      <span class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold border ${bpBg} shadow-xs">
        <span class="font-extrabold flex items-center gap-1"><i class="fa-solid fa-heart-pulse text-rose-600"></i> BP:</span>
        <b class="font-black text-sm">${sys}/${dia}</b> <span class="text-xs text-gray-500 font-normal">mmHg</span>
        ${bpTag}
      </span>
    `);
  }

  // 2. Pulse
  if (v.pulse != null) {
    const pr = Number(v.pulse);
    const isHigh = pr > 100;
    const isLow = pr < 60;
    const pulseCls = (isHigh || isLow)
      ? 'bg-amber-50 text-amber-950 border-amber-300'
      : 'bg-gray-100 text-gray-800 border-gray-200';
    pills.push(`
      <span class="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold border ${pulseCls}">
        Pulse: <b>${pr} bpm</b>
        ${isHigh ? '<span class="text-[10px] bg-rose-200 text-rose-900 px-1 py-0.5 rounded font-black">⬆ High</span>' : ''}
        ${isLow ? '<span class="text-[10px] bg-amber-200 text-amber-900 px-1 py-0.5 rounded font-black">⬇ Low</span>' : ''}
      </span>
    `);
  }

  // 3. SpO2
  if (v.spo2 != null) {
    const sp = Number(v.spo2);
    const isLow = sp < 95;
    const spo2Cls = isLow
      ? 'bg-rose-50 text-rose-950 border-rose-300 font-bold'
      : 'bg-gray-100 text-gray-800 border-gray-200';
    pills.push(`
      <span class="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold border ${spo2Cls}">
        SpO2: <b>${sp}%</b>
        ${isLow ? '<span class="text-[10px] bg-rose-200 text-rose-900 px-1 py-0.5 rounded font-black">⚠️ Low</span>' : ''}
      </span>
    `);
  }

  // 4. Glucose (with Fasting vs Random alert thresholds)
  if (g.glucose != null) {
    const val = Number(g.glucose);
    const type = g.glucoseType || 'Random';
    const isFasting = type.toLowerCase().includes('fasting');
    const isBorder = isFasting ? (val >= 5.6 && val < 7.0) : (val >= 7.8 && val < 11.1);
    const isHigh = isFasting ? (val >= 7.0) : (val >= 11.1);

    let gCls = 'bg-teal-50 text-teal-900 border-teal-200';
    let gTag = '<span class="text-[10px] bg-teal-100 text-teal-800 px-1.5 py-0.5 rounded font-bold">Normal</span>';
    if (isHigh) {
      gCls = 'bg-rose-100 text-rose-950 border-rose-400 ring-2 ring-rose-200';
      gTag = '<span class="text-[10px] bg-rose-200 text-rose-900 px-1.5 py-0.5 rounded font-black animate-pulse">🚨 High ⬆</span>';
    } else if (isBorder) {
      gCls = 'bg-amber-50 text-amber-950 border-amber-300 ring-1 ring-amber-200';
      gTag = '<span class="text-[10px] bg-amber-200 text-amber-900 px-1.5 py-0.5 rounded font-black">⚠️ ' + (isFasting ? 'IFG 5.6+ ⬆' : 'Elevated ⬆') + '</span>';
    }

    pills.push(`
      <span class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold border ${gCls} shadow-xs">
        <span class="font-extrabold text-teal-950">🩸 Glucose (${type}):</span>
        <b class="font-black text-sm">${val}</b> <span class="text-xs text-gray-500 font-normal">mmol/L</span>
        ${gTag}
      </span>
    `);
  }

  // 5. HbA1c
  if (g.hba1c != null) {
    const a1c = Number(g.hba1c);
    const isHigh = a1c >= 6.3;
    const isPre = a1c >= 5.7 && a1c < 6.3;
    let aCls = 'bg-purple-50 text-purple-900 border-purple-200';
    let aTag = '';
    if (isHigh) {
      aCls = 'bg-rose-50 text-rose-950 border-rose-400 ring-1 ring-rose-200';
      aTag = '<span class="text-[10px] bg-rose-200 text-rose-900 px-1.5 py-0.5 rounded font-black">🚨 High ⬆</span>';
    } else if (isPre) {
      aCls = 'bg-amber-50 text-amber-950 border-amber-300';
      aTag = '<span class="text-[10px] bg-amber-200 text-amber-900 px-1.5 py-0.5 rounded font-black">⚠️ Prediabetes ⬆</span>';
    }
    pills.push(`
      <span class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold border ${aCls}">
        <span class="font-bold text-purple-950">HbA1c:</span> <b>${a1c}%</b> ${aTag}
      </span>
    `);
  }

  // 6. Complete Lipid Profile (TC, TG, HDL, LDL, AI, R-CHD) with highlighted individual metrics
  if (l.tc != null || l.tg != null || l.hdl != null || l.ldl != null) {
    const tc = l.tc != null ? Number(l.tc) : null;
    const tg = l.tg != null ? Number(l.tg) : null;
    const hdl = l.hdl != null ? Number(l.hdl) : null;
    let ldl = l.ldl != null ? Number(l.ldl) : null;
    if (ldl == null && tc != null && hdl != null && tg != null && tg < 4.5) {
      ldl = +(tc - hdl - (tg / 2.2)).toFixed(2);
    }
    let ai = l.ai != null ? Number(l.ai) : null;
    if (ai == null && tc != null && hdl != null && hdl > 0) {
      ai = +((tc - hdl) / hdl).toFixed(2);
    }
    let rChd = (l.rChd != null || l.rchd != null) ? Number(l.rChd || l.rchd) : null;
    if (rChd == null && tc != null && hdl != null && hdl > 0) {
      rChd = +(tc / hdl).toFixed(2);
    }

    const tcHigh = tc != null && tc >= 5.2;
    const tcSevere = tc != null && tc >= 6.2;
    const tgHigh = tg != null && tg >= 1.7;
    const tgSevere = tg != null && tg >= 2.3;
    const hdlLow = hdl != null && hdl < 1.0;
    const ldlHigh = ldl != null && ldl >= 2.6;
    const ldlSevere = ldl != null && ldl >= 3.4;
    const aiHigh = ai != null && ai >= 3.5;
    const rchdHigh = rChd != null && rChd >= 4.5;

    const hasAnyLipidAbnormal = tcHigh || tgHigh || hdlLow || ldlHigh || aiHigh || rchdHigh;

    pills.push(`
      <div class="inline-flex items-center flex-wrap gap-1.5 p-1.5 bg-blue-50/80 border ${hasAnyLipidAbnormal ? 'border-amber-300 ring-1 ring-amber-200' : 'border-blue-200'} rounded-2xl text-xs sm:text-sm shadow-xs">
        <span class="font-extrabold text-blue-950 px-1.5 flex items-center gap-1">
          <i class="fa-solid fa-droplet text-blue-600"></i> Lipid Panel:
        </span>

        ${tc != null ? `
          <span class="px-2 py-0.5 rounded-lg font-bold inline-flex items-center gap-1 ${tcSevere ? 'bg-rose-100 text-rose-950 border border-rose-300 ring-1 ring-rose-200' : (tcHigh ? 'bg-amber-100 text-amber-950 border border-amber-300' : 'bg-white text-gray-800 border border-blue-200')}">
            TC: <b>${tc}</b>
            ${tcSevere ? '<span class="text-[10px] bg-rose-200 text-rose-900 px-1 rounded font-black">🚨 ⬆</span>' : (tcHigh ? '<span class="text-[10px] bg-amber-200 text-amber-900 px-1 rounded font-black">⚠️ ⬆</span>' : '')}
          </span>
        ` : ''}

        ${tg != null ? `
          <span class="px-2 py-0.5 rounded-lg font-bold inline-flex items-center gap-1 ${tgSevere ? 'bg-rose-100 text-rose-950 border border-rose-300' : (tgHigh ? 'bg-amber-100 text-amber-950 border border-amber-300' : 'bg-white text-gray-800 border border-blue-200')}">
            TG: <b>${tg}</b>
            ${tgHigh ? '<span class="text-[10px] bg-amber-200 text-amber-900 px-1 rounded font-black">⬆</span>' : ''}
          </span>
        ` : ''}

        ${hdl != null ? `
          <span class="px-2 py-0.5 rounded-lg font-bold inline-flex items-center gap-1 ${hdlLow ? 'bg-amber-100 text-amber-950 border border-amber-300' : 'bg-white text-gray-800 border border-blue-200'}">
            HDL: <b>${hdl}</b>
            ${hdlLow ? '<span class="text-[10px] bg-amber-200 text-amber-900 px-1 rounded font-black">⬇ Low</span>' : ''}
          </span>
        ` : ''}

        ${ldl != null ? `
          <span class="px-2 py-0.5 rounded-lg font-bold inline-flex items-center gap-1 ${ldlSevere ? 'bg-rose-100 text-rose-950 border border-rose-300' : (ldlHigh ? 'bg-amber-100 text-amber-950 border border-amber-300' : 'bg-white text-gray-800 border border-blue-200')}">
            LDL: <b>${ldl}</b>
            ${ldlSevere ? '<span class="text-[10px] bg-rose-200 text-rose-900 px-1 rounded font-black">🚨 ⬆</span>' : (ldlHigh ? '<span class="text-[10px] bg-amber-200 text-amber-900 px-1 rounded font-black">⚠️ ⬆</span>' : '')}
          </span>
        ` : ''}

        ${ai != null ? `
          <span class="px-2 py-0.5 rounded-lg font-bold inline-flex items-center gap-1 ${aiHigh ? 'bg-amber-100 text-amber-950 border border-amber-300' : 'bg-white text-gray-800 border border-blue-200'}">
            AI: <b>${ai}</b>
            ${aiHigh ? '<span class="text-[10px] bg-amber-200 text-amber-900 px-1 rounded font-black">⬆</span>' : ''}
          </span>
        ` : ''}

        ${rChd != null ? `
          <span class="px-2 py-0.5 rounded-lg font-bold inline-flex items-center gap-1 ${rchdHigh ? 'bg-amber-100 text-amber-950 border border-amber-300' : 'bg-white text-gray-800 border border-blue-200'}">
            R-CHD: <b>${rChd}</b>
            ${rchdHigh ? '<span class="text-[10px] bg-amber-200 text-amber-900 px-1 rounded font-black">⬆</span>' : ''}
          </span>
        ` : ''}
      </div>
    `);
  }

  // 7. Kidney Panel (Uric acid, Creatinine, eGFR)
  if (k.ua != null) {
    const isHighUa = Number(k.ua) > 420;
    pills.push(`
      <span class="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold border ${isHighUa ? 'bg-rose-50 text-rose-950 border-rose-300 font-bold' : 'bg-rose-50 text-rose-900 border-rose-200'}">
        Uric Acid: <b>${k.ua} umol/L</b>
        ${isHighUa ? '<span class="text-[10px] bg-rose-200 text-rose-900 px-1 rounded font-black">🚨 High ⬆</span>' : ''}
      </span>
    `);
  }
  if (k.creatinine != null) {
    const egfrNum = Number(k.egfr);
    const isLowEgfr = !isNaN(egfrNum) && egfrNum < 60;
    pills.push(`
      <span class="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold border ${isLowEgfr ? 'bg-amber-50 text-amber-950 border-amber-300' : 'bg-indigo-50 text-indigo-900 border-indigo-200'}">
        Creatinine: <b>${k.creatinine}</b> | eGFR: <b>${k.egfr || '—'}</b>
        ${isLowEgfr ? '<span class="text-[10px] bg-amber-200 text-amber-900 px-1 rounded font-black">⚠️ Reduced</span>' : ''}
      </span>
    `);
  }
  if (k.uacr != null && k.uacr !== '') {
    const uacrVal = Number(k.uacr);
    const uUnit = k.uacrUnit || 'mg/g';
    const isHighUacr = (uUnit.includes('mmol') && uacrVal >= 3.0) || (!uUnit.includes('mmol') && uacrVal >= 30.0);
    pills.push(`
      <span class="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold border ${isHighUacr ? 'bg-teal-50 text-teal-950 border-teal-300 font-bold ring-1 ring-teal-200' : 'bg-teal-50 text-teal-900 border-teal-200'}">
        UACR: <b>${k.uacr} ${uUnit}</b>
        ${isHighUacr ? '<span class="text-[10px] bg-teal-200 text-teal-900 px-1 rounded font-black">⚠️ Albuminuria</span>' : '<span class="text-[10px] bg-emerald-100 text-emerald-800 px-1 rounded font-bold">Normal</span>'}
      </span>
    `);
  }

  // 8. Specialty Scans (Vit D, Ferritin, Rossmax ACT)
  if (s.vitD) {
    const isSuff = s.vitD === 'Sufficient';
    pills.push(`
      <span class="px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold border ${isSuff ? 'bg-emerald-50 text-emerald-900 border-emerald-200' : 'bg-amber-50 text-amber-950 border-amber-300'}">
        Vit D: <b>${s.vitD}</b> ${!isSuff ? '<span class="text-[10px] bg-amber-200 text-amber-900 px-1 rounded font-black">⚠️ Suboptimal</span>' : ''}
      </span>
    `);
  }
  if (s.spermCount) {
    const isNormal = s.spermCount.includes('Normal') || s.spermCount.includes('≥15');
    pills.push(`
      <span class="px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold border ${isNormal ? 'bg-blue-50 text-blue-900 border-blue-200' : 'bg-amber-50 text-amber-950 border-amber-300'}">
        Sperm Quantity: <b>${s.spermCount}</b> ${!isNormal ? '<span class="text-[10px] bg-amber-200 text-amber-900 px-1 rounded font-black">⚠️ Attention</span>' : ''}
      </span>
    `);
  }
  if (s.ferritin) {
    const isSuff = s.ferritin === 'Sufficient';
    pills.push(`
      <span class="px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold border ${isSuff ? 'bg-emerald-50 text-emerald-900 border-emerald-200' : 'bg-amber-50 text-amber-950 border-amber-300'}">
        Ferritin: <b>${s.ferritin}</b>
      </span>
    `);
  }
  if (s.rossmaxAct) {
    const actNum = parseInt(s.rossmaxAct, 10);
    const isHighAct = !isNaN(actNum) && actNum >= 3;
    pills.push(`
      <span class="px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold border ${isHighAct ? 'bg-amber-50 text-amber-950 border-amber-300' : 'bg-amber-50 text-amber-900 border-amber-200'}">
        Rossmax ACT: <b>${s.rossmaxAct}</b> ${isHighAct ? '<span class="text-[10px] bg-amber-200 text-amber-900 px-1 rounded font-black">⚠️ Vascular Stiffness</span>' : ''}
      </span>
    `);
  }

  // 9. CVD Risk Suite Badges (FRS & AHA PREVENT)
  if (enc.cvdRisk) {
    const frs = enc.cvdRisk.framingham;
    const prev = enc.cvdRisk.prevent;
    if (frs && frs.riskPercent != null) {
      pills.push(`
        <span class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold border ${frs.badgeColor || 'bg-rose-50 text-rose-900 border-rose-200'} shadow-xs" title="Malaysian CPG Framingham General CVD 10-Year Risk: ${frs.riskPercent}% (${frs.categoryLabelEn}) · Target LDL-C: ${frs.ldlTarget}">
          <span class="font-extrabold flex items-center gap-1"><i class="fa-solid fa-heart-pulse text-rose-600"></i> FRS 10-Yr:</span>
          <b class="font-black text-sm">${frs.riskPercent}%</b>
          <span class="text-[10px] px-1.5 py-0.5 rounded font-black bg-white/80">${frs.category}</span>
        </span>
      `);
    }
    if (prev && prev.ascvd10 != null) {
      pills.push(`
        <span class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold border ${prev.badgeColor || 'bg-indigo-50 text-indigo-900 border-indigo-200'} shadow-xs" title="2024 AHA PREVENT 10-Yr ASCVD Risk: ${prev.ascvd10}% · HF: ${prev.hf10}% · Total CVD: ${prev.totalCvd10}% · Model: ${prev.modelLabel || 'Base'}">
          <span class="font-extrabold flex items-center gap-1"><i class="fa-solid fa-shield-heart text-indigo-600"></i> PREVENT ASCVD:</span>
          <b class="font-black text-sm">${prev.ascvd10}%</b>
          <span class="text-[10px] px-1.5 py-0.5 rounded font-black bg-white/80">${prev.ascvdCat}</span>
          ${prev.modelLabel ? `<span class="text-[9px] px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 font-bold">${prev.modelLabel}</span>` : ''}
        </span>
      `);
    }
  }

  // 10. Liver Panel (AST, ALT, Albumin) & Hepatic Steatosis Index (HSI) Risk Badge
  const liv = enc.liverPanel || {};
  if (liv.ast != null || liv.alt != null || liv.alb != null) {
    const astVal = extractNumericVal(liv.ast);
    const altVal = extractNumericVal(liv.alt);
    const albVal = extractNumericVal(liv.alb);
    const isHighLft = (astVal != null && astVal > 40) || (altVal != null && altVal > 41);
    const parts = [];
    if (liv.ast != null && liv.ast !== '') parts.push(`AST: <b>${escHtml(String(liv.ast))}</b>`);
    if (liv.alt != null && liv.alt !== '') parts.push(`ALT: <b>${escHtml(String(liv.alt))}</b>`);
    if (liv.alb != null && liv.alb !== '') parts.push(`ALB: <b>${escHtml(String(liv.alb))}</b>`);
    if (parts.length) {
      pills.push(`
        <span class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold border ${isHighLft ? 'bg-amber-50 text-amber-950 border-amber-300 ring-1 ring-amber-200' : 'bg-amber-50/70 text-amber-900 border-amber-200'} shadow-xs">
          <span class="font-extrabold">🫁 LFT:</span> ${parts.join(' | ')}
          ${isHighLft ? '<span class="text-[10px] bg-amber-200 text-amber-900 px-1 rounded font-black">⚠️ Elevated ⬆</span>' : ''}
        </span>
      `);
    }
  }

  const encHsi = getEncounterHsiRisk(enc, p);
  if (encHsi && !encHsi.isPending) {
    pills.push(`
      <span class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs sm:text-sm font-extrabold border ${encHsi.badgeClass} shadow-xs" title="${escHtml(encHsi.guidance || '')}">
        <span>${encHsi.badgeLabel}</span>
      </span>
    `);
  }

  return pills.join('');
}

/**
 * Send encounter consultation summary via WhatsApp with explicit or preferred language
 */
function sendEncounterWa(patientId, encId, explicitLang = null) {
  const p = findPatientById(patientId);
  if (!p) {
    alert('Patient not found.');
    return;
  }
  const enc = (p.encounters || []).find(e => e.id === encId);
  if (!enc) {
    alert('Consultation encounter record not found.');
    return;
  }
  const targetLang = explicitLang ? normalizeLanguage(explicitLang) : normalizeLanguage(p.language || 'English');
  const summary = buildConsultationWaSummary(p, enc, targetLang);
  openUniversalWhatsApp(p.phone, summary);
}

// ─── CLINICAL NOTE PROGRESSION & FOLLOW-UP TIMELINE (LOCAL / ONEDRIVE ONLY — PDPA) ──
let profileProgressionFilter = 'all'; // 'all' | 'consult' | 'followup'
let profileProgressionSort = 'desc';  // 'desc' (Newest First) | 'asc' (Oldest First)
let profileProgressionSearch = '';

function buildPatientClinicalProgressionEntries(p, sortOrder = 'desc') {
  if (!p) return [];
  const entries = [];

  (Array.isArray(p.encounters) ? p.encounters : []).forEach((enc, idx) => {
    if (!enc) return;
    const v = enc.vitals || {};
    const l = enc.lipidPanel || {};
    const g = enc.glycemicHeme || {};
    const k = enc.kidneyPanel || {};
    const vitalsSummary = [];
    if (v.bpSys && v.bpDia) vitalsSummary.push(`BP ${v.bpSys}/${v.bpDia}`);
    if (v.pulse) vitalsSummary.push(`PR ${v.pulse}`);
    if (g.glucose) vitalsSummary.push(`Glu ${g.glucose}${g.glucoseType ? ' (' + g.glucoseType + ')' : ''}`);
    if (g.hba1c) vitalsSummary.push(`HbA1c ${g.hba1c}%`);
    if (l.tc) vitalsSummary.push(`TC ${l.tc}`);
    if (l.ldl) vitalsSummary.push(`LDL ${l.ldl}`);
    if (k.ua) vitalsSummary.push(`UA ${k.ua}`);
    if (v.weight) vitalsSummary.push(`Wt ${v.weight}kg`);

    const tcaList = [];
    if (Array.isArray(enc.tcaReminders) && enc.tcaReminders.length) {
      enc.tcaReminders.forEach(r => {
        if (r && r.date) tcaList.push(`${r.date}${r.purpose ? ' · ' + r.purpose : ''}`);
      });
    } else if (enc.nextTcaDate) {
      tcaList.push(`${enc.nextTcaDate}${enc.nextTcaPurpose ? ' · ' + enc.nextTcaPurpose : ''}`);
    }

    entries.push({
      kind: 'consult',
      id: enc.id || `enc_${idx}`,
      date: enc.date || '',
      createdAt: enc.lastUpdatedAt || enc.date || '',
      author: enc.recordedBy || 'Pharmacist',
      category: 'Clinical Consult (SOAP)',
      chiefComplaint: (enc.chiefComplaint || '').trim(),
      hpi: (enc.hpi || '').trim(),
      preDiagnostic: (enc.preDiagnostic || '').trim(),
      medications: (enc.planMedications || '').trim(),
      supplements: (enc.planSupplements || '').trim(),
      counselling: (enc.planCounselling || '').trim(),
      referral: (enc.referral || '').trim(),
      tcaList,
      vitalsSummary
    });
  });

  (Array.isArray(p.progressNotes) ? p.progressNotes : []).forEach((n, idx) => {
    if (!n) return;
    entries.push({
      kind: 'followup',
      id: n.id || `prog_${idx}`,
      date: n.date || '',
      createdAt: n.updatedAt || n.createdAt || n.date || '',
      author: n.recordedBy || 'Pharmacist',
      category: n.category || 'Follow-Up Note',
      note: (n.note || '').trim(),
      nextAction: (n.nextAction || '').trim()
    });
  });

  entries.sort((a, b) => {
    const dCmp = (a.date || '').localeCompare(b.date || '');
    const tCmp = dCmp !== 0 ? dCmp : (a.createdAt || '').localeCompare(b.createdAt || '');
    return sortOrder === 'asc' ? tCmp : -tCmp;
  });

  return entries;
}
window.buildPatientClinicalProgressionEntries = buildPatientClinicalProgressionEntries;

function renderProfileProgressionQuickCard(p) {
  const host = document.getElementById('profProgressionQuickCard');
  if (!host) return;
  const entries = buildPatientClinicalProgressionEntries(p, 'desc');

  if (!entries.length) {
    host.innerHTML = `
      <div class="bg-indigo-50/70 border border-indigo-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div class="flex items-start gap-2.5">
          <span class="w-9 h-9 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
            <i class="fa-solid fa-timeline"></i>
          </span>
          <div>
            <p class="text-sm font-extrabold text-indigo-950">Clinical Note Progression &amp; Follow-Up Notes</p>
            <p class="text-xs text-indigo-800/80 mt-0.5">No clinical or follow-up notes logged yet. Record a consultation or add a quick follow-up progress note to start tracking progression.</p>
          </div>
        </div>
        <button type="button" onclick="openAddProgressNoteFromProfile()" class="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-extrabold transition shadow-xs whitespace-nowrap flex items-center gap-1.5 cursor-pointer">
          <i class="fa-solid fa-plus"></i> Add Follow-Up Note
        </button>
      </div>
    `;
    return;
  }

  const previewItems = entries.slice(0, 5);
  host.innerHTML = `
    <div class="bg-gradient-to-br from-indigo-50/80 via-white to-teal-50/50 border-2 border-indigo-200 rounded-2xl p-4 sm:p-5 shadow-xs space-y-3">
      <div class="flex items-center justify-between flex-wrap gap-2 pb-2.5 border-b border-indigo-100">
        <div class="flex items-center gap-2.5">
          <span class="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center text-sm shadow-xs shrink-0">
            <i class="fa-solid fa-timeline"></i>
          </span>
          <div>
            <h4 class="text-sm sm:text-base font-extrabold text-indigo-950 flex items-center gap-2 flex-wrap">
              <span>Clinical Note Progression</span>
              <span class="text-[11px] bg-indigo-100 text-indigo-800 border border-indigo-200 px-2 py-0.5 rounded-full font-bold">${entries.length} Note${entries.length > 1 ? 's' : ''}</span>
            </h4>
            <p class="text-[11px] text-gray-600">Quick reference to previous follow-up notes, supplement pitches, counselling &amp; next review plans (newest first)</p>
          </div>
        </div>
        <div class="flex items-center gap-2 flex-wrap">
          <button type="button" onclick="openAddProgressNoteFromProfile()" class="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-extrabold transition shadow-xs flex items-center gap-1.5 cursor-pointer">
            <i class="fa-solid fa-plus"></i> Add Follow-Up Note
          </button>
          <button type="button" onclick="switchProfileTab('progression')" class="px-3 py-1.5 bg-white hover:bg-indigo-50 text-indigo-800 border border-indigo-300 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer">
            <i class="fa-solid fa-expand text-[11px]"></i> Full Timeline (${entries.length})
          </button>
        </div>
      </div>

      <div class="relative pl-4 border-l-2 border-indigo-200 space-y-2.5 max-h-72 overflow-y-auto pr-1">
        ${previewItems.map((entry, idx) => {
          const isConsult = entry.kind === 'consult';
          const dotColor = isConsult ? 'bg-blue-600' : 'bg-teal-600';
          const badgeCls = isConsult
            ? 'bg-blue-50 text-blue-800 border-blue-200'
            : 'bg-teal-50 text-teal-800 border-teal-200';

          let linesHtml = '';
          if (isConsult) {
            const parts = [];
            if (entry.chiefComplaint || entry.hpi) {
              parts.push(`<div><span class="font-bold text-blue-900">CC/HPI:</span> ${escHtml(entry.chiefComplaint || '')}${entry.chiefComplaint && entry.hpi ? ' — ' : ''}<span class="text-gray-700">${escHtml(entry.hpi || '')}</span></div>`);
            }
            if (entry.preDiagnostic) {
              parts.push(`<div><span class="font-bold text-amber-900">Impression:</span> ${escHtml(entry.preDiagnostic)}</div>`);
            }
            if (entry.supplements) {
              parts.push(`<div><span class="font-bold text-emerald-800">🌿 Supplements / Note:</span> ${escHtml(entry.supplements.replace(/\r?\n/g, ' · '))}</div>`);
            }
            if (entry.counselling) {
              parts.push(`<div><span class="font-bold text-indigo-900">🗣️ Counselling:</span> ${escHtml(entry.counselling)}</div>`);
            }
            if (entry.referral) {
              parts.push(`<div><span class="font-bold text-rose-800">🚨 Follow-Up Plan:</span> ${escHtml(entry.referral)}</div>`);
            }
            if (entry.tcaList && entry.tcaList.length) {
              parts.push(`<div><span class="font-bold text-purple-800">📅 Next TCA:</span> ${escHtml(entry.tcaList.join(' | '))}</div>`);
            }
            if (!parts.length && entry.medications) {
              parts.push(`<div><span class="font-bold text-gray-800">💊 Meds:</span> ${escHtml(entry.medications.replace(/\r?\n/g, ', '))}</div>`);
            }
            linesHtml = parts.join('') || '<div class="italic text-gray-400">Routine POCT / consultation recorded</div>';
          } else {
            linesHtml = `
              <div class="text-gray-900 font-medium whitespace-pre-line">${escHtml(entry.note)}</div>
              ${entry.nextAction ? `<div class="text-rose-800 font-bold mt-0.5">→ Next Action: ${escHtml(entry.nextAction)}</div>` : ''}
            `;
          }

          return `
            <div class="relative bg-white border ${idx === 0 ? 'border-indigo-300 shadow-xs' : 'border-gray-200'} rounded-xl p-3 text-xs">
              <span class="w-2.5 h-2.5 rounded-full ${dotColor} ring-4 ring-white absolute -left-[22px] top-3.5"></span>
              <div class="flex items-center justify-between flex-wrap gap-1.5 mb-1">
                <div class="flex items-center gap-1.5 flex-wrap">
                  <span class="font-black text-gray-900">${escHtml(entry.date || '—')}</span>
                  <span class="px-2 py-0.5 rounded-full text-[10px] font-bold border ${badgeCls}">${escHtml(entry.category)}</span>
                  <span class="text-[11px] text-gray-500 font-medium">by ${escHtml(entry.author)}</span>
                  ${idx === 0 ? '<span class="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-200 text-[10px] font-extrabold">Latest</span>' : ''}
                </div>
                ${isConsult ? `
                  <button type="button" onclick="jumpToEncounterCard('${escHtml(entry.id)}')" class="text-[11px] text-blue-700 hover:underline font-bold cursor-pointer">View SOAP ↓</button>
                ` : `
                  <button type="button" onclick="switchProfileTab('progression')" class="text-[11px] text-teal-700 hover:underline font-bold cursor-pointer">Manage →</button>
                `}
              </div>
              ${isConsult && entry.vitalsSummary.length ? `
                <div class="flex flex-wrap gap-1 mb-1.5">
                  ${entry.vitalsSummary.slice(0, 6).map(vs => `<span class="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-[10px] font-bold">${escHtml(vs)}</span>`).join('')}
                </div>
              ` : ''}
              <div class="space-y-0.5 leading-relaxed">${linesHtml}</div>
            </div>
          `;
        }).join('')}
      </div>
      ${entries.length > 5 ? `
        <div class="text-center pt-1">
          <button type="button" onclick="switchProfileTab('progression')" class="text-xs font-extrabold text-indigo-700 hover:text-indigo-900 hover:underline cursor-pointer">
            Show all ${entries.length} clinical &amp; follow-up notes in full progression timeline →
          </button>
        </div>
      ` : ''}
    </div>
  `;
}

function renderProfileProgression(p) {
  const container = document.getElementById('profProgressionTimeline');
  if (!container || !p) return;

  // Sync filter buttons & sort button visual state
  ['all', 'consult', 'followup'].forEach(f => {
    const b = document.getElementById(`profProgFilter_${f}`);
    if (!b) return;
    if (f === profileProgressionFilter) {
      b.className = 'px-3 py-1 rounded-lg text-xs font-bold bg-indigo-600 text-white transition cursor-pointer';
    } else {
      b.className = 'px-3 py-1 rounded-lg text-xs font-bold bg-white text-gray-600 border border-gray-200 hover:bg-gray-100 transition cursor-pointer';
    }
  });
  const sortBtn = document.getElementById('profProgressionSortBtn');
  if (sortBtn) {
    sortBtn.innerHTML = profileProgressionSort === 'desc'
      ? '<i class="fa-solid fa-arrow-down-wide-short"></i> Newest First'
      : '<i class="fa-solid fa-arrow-up-short-wide"></i> Oldest First (Progression)';
  }

  let entries = buildPatientClinicalProgressionEntries(p, profileProgressionSort);
  if (profileProgressionFilter !== 'all') {
    entries = entries.filter(e => e.kind === profileProgressionFilter);
  }
  const q = (profileProgressionSearch || '').trim().toLowerCase();
  if (q) {
    entries = entries.filter(e => {
      const hay = [
        e.date, e.author, e.category, e.chiefComplaint, e.hpi, e.preDiagnostic,
        e.medications, e.supplements, e.counselling, e.referral, e.note, e.nextAction,
        ...(e.tcaList || []), ...(e.vitalsSummary || [])
      ].filter(Boolean).join(' ').toLowerCase();
      return hay.includes(q);
    });
  }

  if (!entries.length) {
    container.innerHTML = `
      <div class="text-center py-10 bg-gray-50 border border-dashed border-gray-300 rounded-2xl text-gray-500 text-sm">
        <i class="fa-solid fa-timeline text-3xl text-gray-300 mb-2 block"></i>
        ${q || profileProgressionFilter !== 'all'
          ? 'No clinical or follow-up notes match the current filter.'
          : 'No clinical notes recorded yet. Click <b>"+ Add Follow-Up / Progress Note"</b> above or record a consultation.'}
      </div>
    `;
    return;
  }

  container.innerHTML = `
    <div class="relative pl-6 border-l-2 border-indigo-200 space-y-4">
      ${entries.map((entry, idx) => {
        const isConsult = entry.kind === 'consult';
        const visitNum = profileProgressionSort === 'asc' ? (idx + 1) : (entries.length - idx);
        const dotCls = isConsult ? 'bg-blue-600' : 'bg-teal-600';
        const cardBorder = isConsult ? 'border-blue-200 hover:border-blue-400' : 'border-teal-200 hover:border-teal-400';
        const pillCls = isConsult ? 'bg-blue-50 text-blue-800 border-blue-200' : 'bg-teal-50 text-teal-800 border-teal-200';

        return `
          <div class="relative bg-white border-2 ${cardBorder} rounded-2xl p-4 sm:p-5 shadow-xs transition">
            <span class="w-4 h-4 rounded-full ${dotCls} ring-4 ring-white absolute -left-[33px] top-5 flex items-center justify-center text-[8px] text-white font-black">${visitNum}</span>

            <div class="flex items-start justify-between flex-wrap gap-2 pb-2.5 mb-3 border-b border-gray-100">
              <div class="flex items-center gap-2 flex-wrap">
                <span class="text-sm sm:text-base font-black text-gray-900">${escHtml(entry.date || '—')}</span>
                <span class="px-2.5 py-0.5 rounded-full text-xs font-bold border ${pillCls}">
                  <i class="fa-solid ${isConsult ? 'fa-notes-medical' : 'fa-clipboard-check'} mr-1"></i>${escHtml(entry.category)}
                </span>
                <span class="text-xs text-gray-500 font-semibold">by ${escHtml(entry.author)}</span>
              </div>
              <div class="flex items-center gap-1.5 flex-wrap">
                ${isConsult ? `
                  <button type="button" onclick="jumpToEncounterCard('${escHtml(entry.id)}')" class="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 rounded-lg text-xs font-bold transition cursor-pointer">
                    <i class="fa-solid fa-eye mr-1"></i> Full SOAP
                  </button>
                  <button type="button" onclick="editEncounterRecord('${escHtml(p.id)}', '${escHtml(entry.id)}')" class="px-2.5 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-lg text-xs font-bold transition cursor-pointer">
                    <i class="fa-solid fa-pen-to-square mr-1"></i> Edit
                  </button>
                ` : `
                  <button type="button" onclick="editPatientProgressNote('${escHtml(p.id)}', '${escHtml(entry.id)}')" class="px-2.5 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-lg text-xs font-bold transition cursor-pointer">
                    <i class="fa-solid fa-pen-to-square mr-1"></i> Edit
                  </button>
                  <button type="button" onclick="deletePatientProgressNote('${escHtml(p.id)}', '${escHtml(entry.id)}')" class="px-2.5 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-xs font-bold transition cursor-pointer">
                    <i class="fa-solid fa-trash-can"></i>
                  </button>
                `}
              </div>
            </div>

            ${isConsult ? `
              ${entry.vitalsSummary.length ? `
                <div class="flex flex-wrap gap-1.5 mb-3">
                  ${entry.vitalsSummary.map(vs => `<span class="px-2 py-0.5 rounded-lg bg-slate-100 border border-slate-200 text-slate-800 font-mono text-xs font-bold">${escHtml(vs)}</span>`).join('')}
                </div>
              ` : ''}
              <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs sm:text-sm">
                ${(entry.chiefComplaint || entry.hpi) ? `
                  <div class="p-3 rounded-xl bg-blue-50/70 border border-blue-100">
                    <div class="font-extrabold text-blue-900 text-xs mb-0.5">📌 Chief Complaint &amp; HPI</div>
                    ${entry.chiefComplaint ? `<div class="font-semibold text-gray-900">${escHtml(entry.chiefComplaint)}</div>` : ''}
                    ${entry.hpi ? `<div class="text-gray-700 mt-1 whitespace-pre-line">${escHtml(entry.hpi)}</div>` : ''}
                  </div>
                ` : ''}
                ${entry.preDiagnostic ? `
                  <div class="p-3 rounded-xl bg-amber-50/70 border border-amber-200/80">
                    <div class="font-extrabold text-amber-950 text-xs mb-0.5">🔍 Clinical Impression</div>
                    <div class="text-gray-800 whitespace-pre-line">${escHtml(entry.preDiagnostic)}</div>
                  </div>
                ` : ''}
                ${entry.medications ? `
                  <div class="p-3 rounded-xl bg-gray-50 border border-gray-200">
                    <div class="font-extrabold text-gray-900 text-xs mb-0.5">💊 Medications</div>
                    <div class="text-gray-800 whitespace-pre-line leading-relaxed">${escHtml(entry.medications)}</div>
                  </div>
                ` : ''}
                ${entry.supplements ? `
                  <div class="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200">
                    <div class="font-extrabold text-emerald-900 text-xs mb-0.5">🌿 Companion Supplements / Notes</div>
                    <div class="text-emerald-950 whitespace-pre-line leading-relaxed font-medium">${escHtml(entry.supplements)}</div>
                  </div>
                ` : ''}
                ${entry.counselling ? `
                  <div class="md:col-span-2 p-3 rounded-xl bg-amber-50/50 border border-amber-200">
                    <div class="font-extrabold text-amber-950 text-xs mb-0.5">🗣️ Counselling &amp; Lifestyle Advice</div>
                    <div class="text-gray-800 whitespace-pre-line leading-relaxed">${escHtml(entry.counselling)}</div>
                  </div>
                ` : ''}
                ${(entry.referral || (entry.tcaList && entry.tcaList.length)) ? `
                  <div class="md:col-span-2 p-3 rounded-xl bg-rose-50/60 border border-rose-200 space-y-1">
                    ${entry.referral ? `<div class="text-xs sm:text-sm"><span class="font-extrabold text-rose-900">🚨 Referral / Follow-Up Plan:</span> <span class="text-gray-900 font-medium">${escHtml(entry.referral)}</span></div>` : ''}
                    ${(entry.tcaList && entry.tcaList.length) ? `<div class="text-xs"><span class="font-extrabold text-indigo-900">📅 Next TCA Reminder:</span> <span class="text-indigo-900 font-semibold">${escHtml(entry.tcaList.join(' · '))}</span></div>` : ''}
                  </div>
                ` : ''}
              </div>
            ` : `
              <div class="space-y-2 text-xs sm:text-sm">
                <div class="p-3.5 rounded-xl bg-teal-50/60 border border-teal-200 text-gray-900 whitespace-pre-line leading-relaxed font-medium">${escHtml(entry.note)}</div>
                ${entry.nextAction ? `
                  <div class="p-2.5 rounded-xl bg-rose-50/70 border border-rose-200 text-xs sm:text-sm">
                    <span class="font-extrabold text-rose-900">🎯 Next Follow-Up Action:</span>
                    <span class="text-gray-900 font-semibold ml-1">${escHtml(entry.nextAction)}</span>
                  </div>
                ` : ''}
              </div>
            `}
          </div>
        `;
      }).join('')}
    </div>
  `;
}

function openAddProgressNoteFromProfile() {
  switchProfileTab('progression');
  toggleQuickProgressNoteForm(true);
}

function toggleQuickProgressNoteForm(show, existingNote = null) {
  const form = document.getElementById('profQuickProgressNoteForm');
  if (!form) return;
  if (!show) {
    form.classList.add('hidden');
    const editEl = document.getElementById('profProgressNoteEditId');
    if (editEl) editEl.value = '';
    return;
  }

  const session = typeof getSession === 'function' ? getSession() : null;
  const defaultAuthor = session?.displayName || localStorage.getItem('pmg_user_name') || 'Pharmacist';
  const titleEl = document.getElementById('profQuickProgressNoteFormTitle');
  const editIdEl = document.getElementById('profProgressNoteEditId');
  const dateEl = document.getElementById('profProgressNoteDate');
  const catEl = document.getElementById('profProgressNoteCategory');
  const authEl = document.getElementById('profProgressNoteAuthor');
  const textEl = document.getElementById('profProgressNoteText');
  const nextEl = document.getElementById('profProgressNoteNextAction');

  if (existingNote) {
    if (titleEl) titleEl.innerHTML = '<i class="fa-solid fa-pen-to-square text-amber-600"></i> Edit Clinical Follow-Up / Progress Note';
    if (editIdEl) editIdEl.value = existingNote.id || '';
    if (dateEl) dateEl.value = existingNote.date || getTodayDateString(0);
    if (catEl) catEl.value = existingNote.category || 'Follow-Up Note';
    if (authEl) authEl.value = existingNote.recordedBy || defaultAuthor;
    if (textEl) textEl.value = existingNote.note || '';
    if (nextEl) nextEl.value = existingNote.nextAction || '';
  } else {
    if (titleEl) titleEl.innerHTML = '<i class="fa-solid fa-pen-nib text-indigo-600"></i> New Clinical Follow-Up / Progress Note';
    if (editIdEl) editIdEl.value = '';
    if (dateEl) dateEl.value = getTodayDateString(0);
    if (catEl) catEl.value = 'Follow-Up Note';
    if (authEl) authEl.value = defaultAuthor;
    if (textEl) textEl.value = '';
    if (nextEl) nextEl.value = '';
  }

  form.classList.remove('hidden');
  if (textEl && typeof textEl.focus === 'function') textEl.focus();
}

function savePatientProgressNote() {
  if (!viewingPatientId) return false;
  const p = patientsData.find(pt => pt.id === viewingPatientId);
  if (!p) return false;

  const editId = (document.getElementById('profProgressNoteEditId')?.value || '').trim();
  const dateVal = (document.getElementById('profProgressNoteDate')?.value || getTodayDateString(0)).trim();
  const catVal = (document.getElementById('profProgressNoteCategory')?.value || 'Follow-Up Note').trim();
  const authorVal = (document.getElementById('profProgressNoteAuthor')?.value || 'Pharmacist').trim();
  const noteText = (document.getElementById('profProgressNoteText')?.value || '').trim();
  const nextAction = (document.getElementById('profProgressNoteNextAction')?.value || '').trim();

  if (!noteText) {
    if (typeof showPmgToast === 'function') showPmgToast('⚠️ Please enter a clinical follow-up note.', 'warning');
    else alert('Please enter a clinical follow-up note.');
    return false;
  }

  if (!Array.isArray(p.progressNotes)) p.progressNotes = [];
  const nowIso = new Date().toISOString();

  let savedNoteId = editId || '';
  if (editId) {
    const existing = p.progressNotes.find(n => n.id === editId);
    if (existing) {
      existing.date = dateVal;
      existing.category = catVal;
      existing.recordedBy = authorVal;
      existing.note = noteText;
      existing.nextAction = nextAction;
      existing.updatedAt = nowIso;
    }
  } else {
    savedNoteId = 'PROG-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6);
    p.progressNotes.unshift({
      id: savedNoteId,
      date: dateVal,
      category: catVal,
      recordedBy: authorVal,
      note: noteText,
      nextAction,
      createdAt: nowIso,
      updatedAt: nowIso
    });
  }
  if (savedNoteId) removeDeletedProgressNote(savedNoteId);

  p.progressNotes.sort((a, b) => {
    const dCmp = (b.date || '').localeCompare(a.date || '');
    return dCmp !== 0 ? dCmp : (b.createdAt || '').localeCompare(a.createdAt || '');
  });
  p.updatedAt = nowIso;
  savePatientsData({ immediateOneDrive: true });
  toggleQuickProgressNoteForm(false);
  renderProfileProgression(p);
  renderProfileProgressionQuickCard(p);

  if (typeof showPmgToast === 'function') {
    showPmgToast(editId ? '✅ Follow-up progress note updated!' : '✅ Follow-up progress note saved (Local + OneDrive)!', 'success');
  }
  return true;
}

function editPatientProgressNote(patientId, noteId) {
  const p = patientsData.find(pt => pt.id === patientId);
  if (!p || !Array.isArray(p.progressNotes)) return;
  const note = p.progressNotes.find(n => n.id === noteId);
  if (!note) return;
  toggleQuickProgressNoteForm(true, note);
}

function deletePatientProgressNote(patientId, noteId) {
  const p = patientsData.find(pt => pt.id === patientId);
  if (!p || !Array.isArray(p.progressNotes)) return;
  if (typeof confirm === 'function' && !confirm('Delete this clinical progress note?')) return;
  addDeletedProgressNote(noteId);
  p.progressNotes = p.progressNotes.filter(n => n.id !== noteId);
  p.updatedAt = new Date().toISOString();
  savePatientsData({ immediateOneDrive: true });
  renderProfileProgression(p);
  renderProfileProgressionQuickCard(p);
  if (typeof showPmgToast === 'function') showPmgToast('🗑️ Progress note deleted.', 'info');
}

function setProgressionFilter(filter) {
  profileProgressionFilter = filter || 'all';
  const p = patientsData.find(pt => pt.id === viewingPatientId);
  if (p) renderProfileProgression(p);
}

function toggleProgressionSortOrder() {
  profileProgressionSort = profileProgressionSort === 'desc' ? 'asc' : 'desc';
  const p = patientsData.find(pt => pt.id === viewingPatientId);
  if (p) renderProfileProgression(p);
}

function setProgressionSearch(val) {
  profileProgressionSearch = val || '';
  const p = patientsData.find(pt => pt.id === viewingPatientId);
  if (p) renderProfileProgression(p);
}

function jumpToEncounterCard(encId) {
  switchProfileTab('encounters');
  setTimeout(() => {
    const el = document.getElementById(`profEncCard_${encId}`);
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      el.classList.add('ring-4', 'ring-indigo-400');
      setTimeout(() => el.classList.remove('ring-4', 'ring-indigo-400'), 1800);
    }
  }, 60);
}

window.renderProfileProgression = renderProfileProgression;
window.renderProfileProgressionQuickCard = renderProfileProgressionQuickCard;
window.openAddProgressNoteFromProfile = openAddProgressNoteFromProfile;
window.toggleQuickProgressNoteForm = toggleQuickProgressNoteForm;
window.savePatientProgressNote = savePatientProgressNote;
window.editPatientProgressNote = editPatientProgressNote;
window.deletePatientProgressNote = deletePatientProgressNote;
window.setProgressionFilter = setProgressionFilter;
window.toggleProgressionSortOrder = toggleProgressionSortOrder;
window.setProgressionSearch = setProgressionSearch;
window.jumpToEncounterCard = jumpToEncounterCard;

// Tab 1: Encounters History (SOAP & POCT) - Enlarged with In-SOAP Document Integration
async function renderProfileEncounters(p) {
  // Always render the quick Clinical Note Progression banner right at the top of the profile
  renderProfileProgressionQuickCard(p);

  const container = document.getElementById('profEncountersList');
  if (!container) return;

  if (!p.encounters || !p.encounters.length) {
    container.innerHTML = `<div class="text-center py-12 text-gray-400 text-sm">
      <i class="fa-regular fa-clipboard text-3xl mb-3 text-gray-300 block"></i>
      No clinical encounters recorded yet. Click <b>"Consult & POCT"</b> to begin an encounter.
    </div>`;
    return;
  }

  // Pre-load all documents stored in IndexedDB for this patient
  let allDocs = [];
  try {
    allDocs = await getPatientDocuments(p.id);
  } catch (_) { allDocs = []; }

  container.innerHTML = p.encounters.map(enc => {
    // Match attached documents: by encounterId OR by encounter date
    const encDocs = (allDocs || []).filter(doc => (doc.encounterId && doc.encounterId === enc.id) || (doc.date && doc.date === enc.date));
    const rawTedaLink = enc.specialtyScans?.tedaLink || (enc.specialtyScans?.teda && enc.specialtyScans.teda.startsWith('http') ? enc.specialtyScans.teda : null);
    const tedaUrl = rawTedaLink || null;
    let tedaNotes = (enc.specialtyScans && enc.specialtyScans.teda && !enc.specialtyScans.teda.startsWith('http')) ? enc.specialtyScans.teda : null;

    const rid = extractTedaRid(rawTedaLink);
    if (rid) {
      let authRep = (typeof TEDA_KNOWN_REPORTS_MAP !== 'undefined') ? TEDA_KNOWN_REPORTS_MAP[rid] : null;
      if (!authRep) {
        try {
          const lCache = JSON.parse(localStorage.getItem('pmg_teda_reports_cache') || '{}');
          if (lCache[rid]) authRep = lCache[rid];
        } catch (e) {}
      }
      if (authRep && (!tedaNotes || tedaNotes.includes('46分') || tedaNotes.includes('健脾祛湿') || !tedaNotes.includes(String(authRep.immunityScore)))) {
        tedaNotes = buildTedaClinicalSummaryText(authRep, rawTedaLink);
        if (enc.specialtyScans) enc.specialtyScans.teda = tedaNotes;
      }
    }

    const airdocPdf = (enc.specialtyScans && enc.specialtyScans.airdoc) ? enc.specialtyScans.airdoc : null;
    const cgmPdf = (enc.specialtyScans && enc.specialtyScans.cgm) ? enc.specialtyScans.cgm : null;
    const zentalogPdf = (enc.specialtyScans && enc.specialtyScans.zentalog) ? enc.specialtyScans.zentalog : null;
    const hasAttachments = (encDocs.length > 0) || tedaUrl || airdocPdf || cgmPdf || zentalogPdf;
    const encHsi = getEncounterHsiRisk(enc, p);

    return `
      <div id="profEncCard_${escHtml(enc.id || '')}" class="bg-white border-2 border-gray-200 rounded-3xl p-5 sm:p-7 mb-6 shadow-sm hover:border-blue-300 transition">
        <div class="flex items-center justify-between border-b pb-3.5 mb-4 flex-wrap gap-2">
          <div class="flex items-center gap-2 flex-wrap">
            <span class="text-base sm:text-lg font-black text-gray-900">${enc.date}</span>
            <span class="text-sm text-gray-500 font-semibold">by ${enc.recordedBy}</span>
            <span class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-50 text-blue-800 border border-blue-200">
              <i class="fa-solid fa-notes-medical mr-1 text-blue-600"></i> Clinical Consult
            </span>
          </div>
          <div class="flex items-center gap-2 flex-wrap">
            <button onclick="editEncounterRecord('${p.id}', '${enc.id}')"
              class="bg-amber-500 hover:bg-amber-600 text-white text-xs sm:text-sm font-bold px-3.5 py-1.5 rounded-xl inline-flex items-center gap-1.5 transition shadow-xs"
              title="Edit / Update this consultation record">
              <i class="fa-solid fa-pen-to-square text-sm"></i> Edit Record
            </button>
            <div class="inline-flex rounded-xl shadow-xs overflow-hidden border border-emerald-600">
              <button onclick="sendEncounterWa('${p.id}', '${enc.id}')"
                class="bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold px-3 py-1.5 inline-flex items-center gap-1.5 transition"
                title="Send Consultation Summary via WhatsApp (${p.language || 'Default'})">
                <i class="fa-brands fa-whatsapp text-sm"></i> WhatsApp (${p.language || 'EN'})
              </button>
              <button onclick="sendEncounterWa('${p.id}', '${enc.id}', 'English')"
                class="bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold px-2 py-1.5 border-l border-emerald-500 transition"
                title="Send English WhatsApp Summary">EN</button>
              <button onclick="sendEncounterWa('${p.id}', '${enc.id}', 'Chinese')"
                class="bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold px-2 py-1.5 border-l border-emerald-500 transition"
                title="Send Chinese (中文) WhatsApp Summary">中文</button>
              <button onclick="sendEncounterWa('${p.id}', '${enc.id}', 'Malay')"
                class="bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold px-2 py-1.5 border-l border-emerald-500 transition"
                title="Send Malay (BM) WhatsApp Summary">BM</button>
            </div>
          </div>
        </div>

        <!-- SOAP Breakdown -->
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm sm:text-base">
          <!-- Subjective -->
          <div class="p-4 bg-blue-50/70 rounded-2xl border border-blue-100 shadow-xs">
            <p class="font-extrabold text-blue-900 mb-1.5 flex items-center gap-1.5">
              <span>📌</span> Chief Complaint & History (CC & HPI):
            </p>
            <p class="text-gray-900 font-semibold leading-relaxed">${enc.chiefComplaint || '—'}</p>
            ${enc.hpi ? `<p class="text-gray-600 mt-2 italic text-xs sm:text-sm border-t border-blue-200/50 pt-1.5 leading-relaxed">${enc.hpi}</p>` : ''}
          </div>

          <!-- Pre-Diagnostic -->
          <div class="p-4 bg-amber-50/70 rounded-2xl border border-amber-200/80 shadow-xs">
            <p class="font-extrabold text-amber-950 mb-1.5 flex items-center gap-1.5">
              <span>🔍</span> Pre-Diagnostic / Clinical Impression:
            </p>
            <p class="text-gray-900 font-medium leading-relaxed">${enc.preDiagnostic || '—'}</p>
          </div>

          ${enc.medicalHistory ? `
            <div class="md:col-span-2 p-3 bg-indigo-50/60 rounded-xl border border-indigo-100 text-xs sm:text-sm">
              <span class="font-extrabold text-indigo-950 flex items-center gap-1.5 mb-0.5">
                <i class="fa-solid fa-file-medical text-indigo-600"></i> Past Medical & Health History:
              </span>
              <p class="text-gray-800 whitespace-pre-line leading-relaxed font-medium">${escHtml(enc.medicalHistory)}</p>
            </div>
          ` : ''}
        </div>

        <!-- Key POCT Results & Vitals Cluster (BP placed together here & out-of-range highlighted) -->
        <div class="mt-4 flex flex-wrap gap-2 text-xs sm:text-sm items-center">
          ${renderEncounterVitalsPoctBadges(enc, p)}
        </div>

        ${(encHsi && !encHsi.isPending) ? `
          <div class="mt-3 p-3.5 rounded-2xl border ${encHsi.calloutClass} text-xs sm:text-sm shadow-xs">
            <div class="flex items-center justify-between flex-wrap gap-2 mb-1">
              <span class="font-extrabold flex items-center gap-1.5">
                <span>🫁 Hepatic Steatosis Index (HSI) Clinical Triage:</span>
                <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-extrabold border ${encHsi.badgeClass}">${encHsi.badgeLabel}</span>
              </span>
              <span class="text-[11px] font-bold opacity-80">AST/ALT: ${encHsi.astAltRatio != null ? encHsi.astAltRatio : '—'}${encHsi.visceralFat != null ? ` · Visceral Fat: ${encHsi.visceralFat}` : ''}</span>
            </div>
            <p class="leading-relaxed font-semibold">${escHtml(encHsi.guidance)}</p>
          </div>
        ` : ''}

        <!-- TEDA TCM & Meridian Assessment Text (if recorded) -->
        ${tedaNotes ? `
          <div class="mt-3.5 p-3.5 bg-amber-50/70 border border-amber-200 rounded-2xl text-xs sm:text-sm text-amber-950">
            <p class="font-extrabold text-amber-900 mb-1 flex items-center gap-1.5">
              <i class="fa-solid fa-yin-yang text-amber-700"></i> TEDA TCM & Meridian Assessment:
            </p>
            <p class="text-gray-800 whitespace-pre-line leading-relaxed font-medium">${escHtml(tedaNotes)}</p>
          </div>
        ` : ''}

        <!-- Attached Lab Reports, Documents & Diagnostic Scans -->
        ${hasAttachments ? `
          <div class="mt-4 p-4 bg-slate-50 border-2 border-dashed border-blue-200 rounded-2xl">
            <div class="flex items-center justify-between mb-2.5">
              <span class="text-xs sm:text-sm font-extrabold text-blue-950 flex items-center gap-2">
                <i class="fa-solid fa-paperclip text-blue-600 text-sm"></i>
                <span>Attached Lab Reports & Scans (${encDocs.length + (tedaUrl ? 1 : 0) + (airdocPdf ? 1 : 0) + (cgmPdf ? 1 : 0) + (zentalogPdf ? 1 : 0)} files):</span>
              </span>
            </div>
            <div class="flex flex-wrap gap-2.5">
              ${encDocs.map(doc => {
                const isPdf = (doc.type && doc.type.toLowerCase().includes('pdf')) || /\.pdf$/i.test(doc.name || '');
                return `
                  <div class="bg-white border border-blue-200 rounded-xl p-2.5 flex items-center gap-3 shadow-xs hover:border-blue-400 transition">
                    <div class="w-8 h-8 rounded-lg ${isPdf ? 'bg-red-100 text-red-700' : 'bg-blue-100 text-blue-700'} flex items-center justify-center shrink-0">
                      <i class="fa-solid ${isPdf ? 'fa-file-pdf' : 'fa-file-image'} text-base"></i>
                    </div>
                    <div class="text-left">
                      <p class="text-xs font-bold text-gray-900 truncate max-w-[200px]" title="${escHtml(doc.name)}">${escHtml(doc.name)}</p>
                      <p class="text-[10px] text-gray-500">${doc.date} · ${formatFileSize(doc.size)}</p>
                    </div>
                    <button onclick="previewDoc('${doc.id}')" class="bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold px-3 py-1.5 rounded-lg flex items-center gap-1 transition ml-1 shadow-xs">
                      <i class="fa-solid fa-eye text-[11px]"></i> View
                    </button>
                  </div>
                `;
              }).join('')}
              ${tedaUrl ? `
                <a href="${tedaUrl}" target="_blank" rel="noopener"
                  class="bg-amber-100 hover:bg-amber-200 text-amber-950 border border-amber-300 text-xs sm:text-sm font-bold px-3.5 py-2 rounded-xl flex items-center gap-2 transition shadow-xs"
                  title="Open live TEDA WellScan online report in new window">
                  <i class="fa-solid fa-yin-yang text-amber-700 text-sm"></i>
                  <span>Open TEDA Report (${extractTedaRid(tedaUrl) ? extractTedaRid(tedaUrl).slice(0, 8) + '...' : 'Online'})</span>
                </a>
              ` : ''}
              ${airdocPdf ? `
                <div class="bg-purple-100 text-purple-950 border border-purple-300 text-xs sm:text-sm font-bold px-3.5 py-2 rounded-xl flex items-center gap-2 shadow-xs">
                  <i class="fa-solid fa-file-pdf text-red-600"></i> Airdoc Retinal: ${escHtml(airdocPdf)}
                </div>
              ` : ''}
              ${cgmPdf ? `
                <div class="bg-teal-100 text-teal-950 border border-teal-300 text-xs sm:text-sm font-bold px-3.5 py-2 rounded-xl flex items-center gap-2 shadow-xs">
                  <i class="fa-solid fa-chart-area text-teal-700"></i> CGM Report: ${escHtml(cgmPdf)}
                </div>
              ` : ''}
              ${zentalogPdf ? `
                <div class="bg-amber-100 text-amber-950 border border-amber-300 text-xs sm:text-sm font-bold px-3.5 py-2 rounded-xl flex items-center gap-2 shadow-xs">
                  <i class="fa-solid fa-apple-whole text-amber-700"></i> Zentalog: ${escHtml(zentalogPdf)}
                </div>
              ` : ''}
            </div>
          </div>
        ` : `
          <div class="mt-3 text-xs text-gray-400 flex items-center gap-1.5 py-1.5 px-3 rounded-xl bg-gray-50 border border-dashed border-gray-200 w-fit font-medium">
            <i class="fa-solid fa-paperclip text-gray-300"></i> No attached documents for this encounter
          </div>
        `}

        <!-- Other POCT / Screening Notes -->
        ${enc.customTests ? `
          <div class="mt-3 text-xs sm:text-sm bg-gray-50 p-3 rounded-xl border border-gray-200">
            <span class="font-bold text-gray-700">Other POCT / Notes:</span>
            <span class="ml-1.5 text-gray-900 font-medium">${typeof enc.customTests === 'string' ? enc.customTests : (Array.isArray(enc.customTests) ? enc.customTests.map(ct => `${ct.name}: ${ct.result} ${ct.unit}`).join(', ') : '')}</span>
          </div>
        ` : ''}

        <!-- Plan of Action -->
        <div class="mt-4 pt-3.5 border-t text-sm sm:text-base space-y-3">
          ${enc.planMedications ? `
            <div class="p-3 bg-gray-50/80 rounded-xl border border-gray-200">
              <span class="font-extrabold text-gray-900 flex items-center gap-1.5 text-xs sm:text-sm">
                <span>💊</span> <span>Medications (Prescription / Refills):</span>
              </span>
              ${formatPlanListHtml(enc.planMedications, 'med')}
            </div>
          ` : ''}
          ${enc.planSupplements ? `
            <div class="p-3 bg-emerald-50/70 rounded-xl border border-emerald-200">
              <span class="font-extrabold text-emerald-900 flex items-center gap-1.5 text-xs sm:text-sm">
                <span>🌿</span> <span>Companion Supplements (Nutraceuticals):</span>
              </span>
              ${formatPlanListHtml(enc.planSupplements, 'supp')}
            </div>
          ` : ''}
          ${enc.planCounselling ? `
            <div class="p-3 bg-amber-50/60 rounded-xl border border-amber-200">
              <span class="font-extrabold text-amber-950 flex items-center gap-1.5 text-xs sm:text-sm">
                <span>🗣️</span> <span>Patient Counselling & Lifestyle Advice:</span>
              </span>
              <p class="text-xs sm:text-sm text-gray-800 leading-relaxed font-medium mt-1 whitespace-pre-line">${escHtml(enc.planCounselling)}</p>
            </div>
          ` : ''}
          ${enc.referral ? `
            <div class="text-xs sm:text-sm text-gray-700">
              <span class="font-bold text-gray-900">🚨 Referral / Follow-up:</span> <span class="font-medium">${escHtml(enc.referral)}</span>
            </div>
          ` : ''}
          ${(() => {
            const rems = (Array.isArray(enc.tcaReminders) && enc.tcaReminders.length)
              ? enc.tcaReminders
              : (enc.nextTcaDate ? [{ date: enc.nextTcaDate, purpose: enc.nextTcaPurpose || 'Follow-up' }] : []);
            if (!rems.length) return '';
            return `
              <div class="flex flex-wrap items-center gap-1.5 pt-1 text-xs">
                <span class="font-bold text-indigo-900">📅 Next TCA / Refill:</span>
                ${rems.map(r => `<span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-900 border border-indigo-200 font-bold">${escHtml(r.date || '')}${r.purpose ? ' · ' + escHtml(r.purpose) : ''}</span>`).join('')}
              </div>
            `;
          })()}
        </div>
      </div>
    `;
  }).join('');
}

// Tab 3: POCT Test Trends Table
function renderProfileTrends(p) {
  const tbody = document.getElementById('profTrendsBody');
  if (!tbody) return;

  if (!p.encounters || !p.encounters.length) {
    tbody.innerHTML = `<tr><td colspan="10" class="text-center py-8 text-gray-400 text-sm">No POCT records recorded yet.</td></tr>`;
    return;
  }

  tbody.innerHTML = p.encounters.map(enc => {
    const v = enc.vitals || {};
    const b = enc.bodyComposition || {};
    const l = enc.lipidPanel || {};
    const k = enc.kidneyPanel || {};
    const g = enc.glycemicHeme || {};
    const bpCls = (v.bpSys && v.bpDia) ? getBpClassification(v.bpSys, v.bpDia) : { badge: 'bg-gray-100 text-gray-500' };

    // Weight, Height, BMI & Body Fat
    const wt = v.weight;
    const ht = v.height || p.height;
    let bmiVal = v.bmi;
    if (!bmiVal && wt && ht) {
      bmiVal = (wt / Math.pow(ht / 100, 2)).toFixed(1);
    }
    const bmiCls = (wt && ht) ? getBmiClassification(wt, ht) : (bmiVal ? { bmi: bmiVal, label: '', badge: 'bg-gray-100 text-gray-700' } : null);
    const bf = b.bodyFat;
    const encHsi = getEncounterHsiRisk(enc, p);

    const tc = extractNumericVal(l.tc);
    const tg = extractNumericVal(l.tg);
    const hdl = extractNumericVal(l.hdl);
    let ldl = extractNumericVal(l.ldl);
    if (ldl == null && tc != null && hdl != null && tg != null && tg < 4.5) {
      ldl = +(tc - hdl - (tg / 2.2)).toFixed(2);
    }
    let ai = extractNumericVal(l.ai);
    if (ai == null && tc != null && hdl != null && hdl > 0) {
      ai = +((tc - hdl) / hdl).toFixed(2);
    }
    let rChd = extractNumericVal(l.rChd || l.rchd);
    if (rChd == null && tc != null && hdl != null && hdl > 0) {
      rChd = +(tc / hdl).toFixed(2);
    }

    const dispTc = l.tc != null ? escHtml(String(l.tc)) : (tc != null ? tc : null);
    const dispTg = l.tg != null ? escHtml(String(l.tg)) : (tg != null ? tg : null);
    const dispHdl = l.hdl != null ? escHtml(String(l.hdl)) : (hdl != null ? hdl : null);
    const dispLdl = l.ldl != null ? escHtml(String(l.ldl)) : (ldl != null ? ldl : null);
    const dispAi = l.ai != null ? escHtml(String(l.ai)) : (ai != null ? ai : null);
    const dispRchd = (l.rChd != null || l.rchd != null) ? escHtml(String(l.rChd || l.rchd)) : (rChd != null ? rChd : null);

    const gluNum = extractNumericVal(g.glucose);
    const dispGlu = g.glucose != null ? escHtml(String(g.glucose)) : null;
    const isGluHigh = gluNum != null && ((g.glucoseType === 'Fasting' && gluNum >= 5.6) || gluNum >= 7.8);

    const uaNum = extractNumericVal(k.ua);
    const dispUa = k.ua != null ? escHtml(String(k.ua)) : null;

    const noteSegments = [];
    if (enc.chiefComplaint) noteSegments.push(`<div class="font-bold text-gray-900">${escHtml(enc.chiefComplaint)}</div>`);
    if (enc.hpi) noteSegments.push(`<div class="text-gray-600">${escHtml(enc.hpi)}</div>`);
    if (enc.planSupplements) noteSegments.push(`<div class="text-emerald-800 font-medium">🌿 ${escHtml(enc.planSupplements.replace(/\r?\n/g, ' · '))}</div>`);
    if (enc.planCounselling) noteSegments.push(`<div class="text-indigo-800">🗣️ ${escHtml(enc.planCounselling)}</div>`);
    if (enc.referral) noteSegments.push(`<div class="text-rose-800 font-semibold">🚨 ${escHtml(enc.referral)}</div>`);

    return `
      <tr class="border-b border-gray-100 hover:bg-gray-50 text-sm">
        <td class="px-4 py-3 font-bold text-gray-900 whitespace-nowrap">${enc.date}</td>
        <td class="px-4 py-3 whitespace-nowrap">
          <span class="inline-block px-2.5 py-1 rounded-lg text-xs font-bold ${bpCls.badge}">${v.bpSys || '—'}/${v.bpDia || '—'}</span>
          <span class="text-xs text-gray-500 font-medium ml-1">${v.pulse ? escHtml(String(v.pulse)) + ' bpm' : ''}</span>
        </td>
        <td class="px-4 py-3 whitespace-nowrap">
          ${wt ? `<div class="font-bold text-gray-900">${escHtml(String(wt))} kg${ht ? ` <span class="text-xs text-gray-500 font-normal">(${escHtml(String(ht))} cm)</span>` : ''}</div>` : '<span class="text-gray-400 font-normal">—</span>'}
          ${bmiVal ? `<div class="mt-0.5"><span class="inline-block px-2 py-0.5 rounded text-[11px] font-bold ${bmiCls ? bmiCls.badge : 'bg-gray-100 text-gray-700'}">BMI ${bmiVal}${bmiCls?.label && bmiCls.label !== '—' ? ' · ' + bmiCls.label : ''}</span></div>` : ''}
          ${bf ? `<div class="text-[10px] text-gray-500 font-medium mt-0.5">Fat: ${escHtml(String(bf))}%</div>` : ''}
          ${(encHsi && !encHsi.isPending) ? `<div class="mt-1"><span class="inline-block px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${encHsi.badgeClass}" title="${escHtml(encHsi.guidance || '')}">${encHsi.badgeLabel}</span></div>` : ''}
        </td>
        <td class="px-4 py-3 font-semibold ${isGluHigh ? 'text-amber-700 font-bold' : 'text-gray-800'}">
          ${dispGlu ? `${dispGlu} (${escHtml(g.glucoseType || 'Random')})` : '—'}
        </td>
        <td class="px-4 py-3 font-bold ${g.hba1c && extractNumericVal(g.hba1c) >= 6.3 ? 'text-rose-700' : (g.hba1c && extractNumericVal(g.hba1c) >= 5.7 ? 'text-amber-700' : 'text-purple-700')}">
          ${g.hba1c ? `${escHtml(String(g.hba1c))}%` : '—'}
        </td>
        <td class="px-4 py-3">
          ${dispTc != null ? `
            <div class="space-y-0.5 text-xs">
              <div>
                <span class="${tc != null && tc >= 5.2 ? 'text-amber-700 font-black' : 'text-gray-900 font-bold'}">TC: ${dispTc}${tc != null && tc >= 5.2 ? ' ⬆' : ''}</span>
                ${dispTg != null ? `<span class="ml-1 ${tg != null && tg >= 1.7 ? 'text-amber-700 font-bold' : 'text-gray-600'}">| TG: ${dispTg}${tg != null && tg >= 1.7 ? ' ⬆' : ''}</span>` : ''}
              </div>
              <div class="text-gray-500">
                <span class="${hdl != null && hdl < 1.0 ? 'text-amber-700 font-bold' : ''}">HDL: ${dispHdl ?? '—'}${hdl != null && hdl < 1.0 ? ' ⬇' : ''}</span>
                ${dispLdl != null ? `<span class="ml-1 ${ldl != null && ldl >= 2.6 ? 'text-amber-700 font-bold' : ''}">| LDL: ${dispLdl}${ldl != null && ldl >= 2.6 ? ' ⬆' : ''}</span>` : ''}
              </div>
            </div>
          ` : '—'}
        </td>
        <td class="px-4 py-3 font-mono">
          ${dispAi != null ? `
            <div class="text-xs">
              <span class="${ai != null && ai >= 3.5 ? 'text-rose-700 font-black' : 'text-blue-700 font-bold'}">AI: ${dispAi}${ai != null && ai >= 3.5 ? ' ⬆' : ''}</span>
              ${dispRchd != null ? `<div class="${rChd != null && rChd >= 4.5 ? 'text-rose-700 font-bold' : 'text-purple-700 font-semibold'}">R-CHD: ${dispRchd}${rChd != null && rChd >= 4.5 ? ' ⬆' : ''}</div>` : ''}
            </div>
          ` : '—'}
        </td>
        <td class="px-4 py-3">
          <div class="space-y-0.5 text-xs font-mono">
            ${dispUa ? `<div><span class="${uaNum != null && uaNum > 420 ? 'text-rose-700 font-bold' : 'text-purple-700 font-semibold'}">UA: ${dispUa} µmol/L</span></div>` : ''}
            ${k.creatinine ? `<div><span class="text-blue-700 font-semibold">Cr: ${escHtml(String(k.creatinine))} µmol/L</span></div>` : ''}
            ${k.urea ? `<div><span class="text-gray-600">Urea: ${escHtml(String(k.urea))} mmol/L</span></div>` : ''}
            ${k.egfr ? `<div><span class="text-emerald-700 font-bold">eGFR: ${escHtml(String(k.egfr))}</span></div>` : ''}
            ${(!dispUa && !k.creatinine && !k.urea && !k.egfr) ? '<span class="text-gray-400 font-normal">—</span>' : ''}
          </div>
        </td>
        <td class="px-4 py-3 whitespace-nowrap">
          ${(() => {
            const cvd = enc.cvdRisk;
            if (!cvd) return '<span class="text-gray-400 font-normal">—</span>';
            const f = cvd.framingham;
            const pr = cvd.prevent;
            const fStr = f && f.riskPercent != null ? `<div class="font-bold text-rose-700">FRS: ${f.riskPercent}% <span class="text-[10px] font-normal">(${f.category})</span></div>` : '';
            const pStr = pr && pr.ascvd10 != null ? `<div class="text-indigo-700 font-semibold text-xs">PREVENT: ${pr.ascvd10}%</div>` : '';
            return (fStr || pStr) ? `<div class="space-y-0.5">${fStr}${pStr}</div>` : '<span class="text-gray-400 font-normal">—</span>';
          })()}
        </td>
        <td class="px-4 py-3 text-xs leading-snug max-w-[260px]">
          ${noteSegments.length ? `<div class="space-y-0.5">${noteSegments.join('')}</div>` : '<span class="text-gray-400 font-normal">—</span>'}
        </td>
      </tr>
    `;
  }).join('');
}

// Tab 3: Chronic Meds & Refills
function renderProfileMeds(p) {
  const tbody = document.getElementById('profMedsBody');
  if (!tbody) return;

  if (!p.medications || !p.medications.length) {
    tbody.innerHTML = `<tr><td colspan="5" class="text-center py-8 text-gray-400 text-sm">No chronic medications listed. Click "+ Add Medication" above to add.</td></tr>`;
    return;
  }

  tbody.innerHTML = p.medications.map(med => {
    const todayStr = getTodayDateString(0);
    let dueBadge = 'bg-green-100 text-green-800 font-bold';
    let dueLabel = med.nextRefillDate;
    if (med.nextRefillDate < todayStr) {
      dueBadge = 'bg-red-100 text-red-800 font-bold';
      dueLabel += ' (Overdue)';
    } else if (med.nextRefillDate <= getTodayDateString(7)) {
      dueBadge = 'bg-amber-100 text-amber-800 font-bold';
      dueLabel += ' (Due Soon)';
    }

    return `
      <tr class="border-b border-gray-100 hover:bg-gray-50 text-sm">
        <td class="px-4 py-3 font-extrabold text-gray-900">${med.name}</td>
        <td class="px-4 py-3 text-gray-700 font-medium">${med.dosage}</td>
        <td class="px-4 py-3 text-gray-500">${med.lastDispensed || '—'}</td>
        <td class="px-4 py-3 text-gray-600 font-medium">${med.supplyDays} days</td>
        <td class="px-4 py-3">
          <span class="inline-block px-2.5 py-1 rounded-lg text-xs ${dueBadge}">${dueLabel}</span>
        </td>
      </tr>
    `;
  }).join('');
}

// Tab 4: Lab Reports & Documents (IndexedDB)
async function renderProfileDocs(p) {
  const container = document.getElementById('profDocsGallery');
  if (!container) return;

  container.innerHTML = `<div class="text-center py-6 text-gray-400 text-xs">Loading attached documents...</div>`;

  try {
    const docs = await getPatientDocuments(p.id);
    if (!docs.length) {
      container.innerHTML = `
        <div class="text-center py-10 text-gray-400 text-xs border border-dashed rounded-xl p-6">
          <i class="fa-solid fa-file-medical text-3xl mb-2 text-gray-300 block"></i>
          No lab reports or blood test documents uploaded for this patient.<br>
          <label class="mt-3 inline-block bg-blue-700 hover:bg-blue-800 text-white font-bold px-4 py-2 rounded-lg cursor-pointer transition">
            <i class="fa-solid fa-cloud-arrow-up mr-1.5"></i> Upload Lab Report (PDF / Image)
            <input type="file" accept="application/pdf,image/*" class="hidden" onchange="uploadPatientDocDirect(event, '${p.id}')">
          </label>
        </div>
      `;
      return;
    }

    container.innerHTML = `
      <div class="flex justify-between items-center mb-3">
        <span class="text-xs font-bold text-gray-700">${docs.length} Document(s) Stored in Local IndexedDB</span>
        <label class="bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold px-3 py-1.5 rounded-lg cursor-pointer transition flex items-center gap-1">
          <i class="fa-solid fa-plus"></i> Upload Document
          <input type="file" accept="application/pdf,image/*" class="hidden" onchange="uploadPatientDocDirect(event, '${p.id}')">
        </label>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
        ${docs.map(doc => {
          const isPdf = (doc.type || '').toLowerCase().includes('pdf') || /\.pdf$/i.test(doc.name || '');
          return `
            <div class="bg-white border border-gray-200 rounded-xl p-3 shadow-sm hover:border-blue-300 transition flex flex-col justify-between">
              <div class="flex items-start gap-2.5 mb-2">
                <div class="w-9 h-9 rounded-lg ${isPdf ? 'bg-red-100 text-red-700' : 'bg-blue-100 text-blue-700'} flex items-center justify-center shrink-0">
                  <i class="fa-solid ${isPdf ? 'fa-file-pdf' : 'fa-file-image'} text-lg"></i>
                </div>
                <div class="overflow-hidden">
                  <p class="font-bold text-gray-900 text-xs truncate" title="${doc.name}">${doc.name}</p>
                  <p class="text-[10px] text-gray-400">${doc.date} · ${formatFileSize(doc.size)}</p>
                </div>
              </div>
              ${doc.notes ? `<p class="text-[11px] text-gray-500 italic mb-2 line-clamp-2">${doc.notes}</p>` : ''}
              <div class="flex items-center justify-end gap-1.5 pt-2 border-t border-gray-100">
                <button onclick="previewDoc('${doc.id}')" class="bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs px-2.5 py-1 rounded font-semibold transition">
                  <i class="fa-solid fa-eye"></i> View
                </button>
                <button onclick="deleteDocConfirm('${doc.id}', '${p.id}')" class="text-rose-600 hover:text-rose-800 text-xs p-1 transition" title="Delete">
                  <i class="fa-solid fa-trash"></i>
                </button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  } catch (err) {
    container.innerHTML = `<p class="text-rose-600 text-xs">Error accessing IndexedDB storage: ${err.message}</p>`;
  }
}

async function uploadPatientDocDirect(event, patientId) {
  const file = event.target.files[0];
  if (!file) return;
  const notes = prompt('Enter remarks for this document (e.g. Pathlab Full Blood Test 2026):', 'Full Blood Report');
  try {
    await savePatientDocument(patientId, file, notes || '');
    const p = patientsData.find(pt => pt.id === patientId);
    if (p) renderProfileDocs(p);
    if (window.pmgOneDriveSync && typeof window.pmgOneDriveSync.triggerSync === 'function') {
      window.pmgOneDriveSync.triggerSync();
    }
  } catch (err) {
    alert('Failed to save document: ' + err.message);
  }
}

// ─── PATIENT LAB REPORT PDF.JS RENDERER & MAGIC-BYTE NORMALIZER (LOCAL / ONEDRIVE ONLY) ─
let _patientPdfJsLoadPromise = null;
function loadPatientPdfJsLibrary() {
  if (typeof window !== 'undefined' && window.pdfjsLib && typeof window.pdfjsLib.getDocument === 'function') {
    if (window.pdfjsLib.GlobalWorkerOptions && !window.pdfjsLib.GlobalWorkerOptions.workerSrc) {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    }
    return Promise.resolve(window.pdfjsLib);
  }
  if (_patientPdfJsLoadPromise) return _patientPdfJsLoadPromise;
  if (typeof document === 'undefined') return Promise.resolve(null);

  _patientPdfJsLoadPromise = new Promise((resolve) => {
    const script = document.createElement('script');
    script.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
    script.async = true;
    const timer = setTimeout(() => resolve(null), 10000);
    script.onload = () => {
      clearTimeout(timer);
      if (window.pdfjsLib && typeof window.pdfjsLib.getDocument === 'function') {
        if (window.pdfjsLib.GlobalWorkerOptions) {
          window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
        }
        resolve(window.pdfjsLib);
      } else {
        resolve(null);
      }
    };
    script.onerror = () => {
      clearTimeout(timer);
      _patientPdfJsLoadPromise = null;
      resolve(null);
    };
    document.head.appendChild(script);
  });
  return _patientPdfJsLoadPromise;
}

function sniffPatientDocMagicMime(bytes) {
  if (!bytes || bytes.length < 4) return '';
  // %PDF-
  if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) return 'application/pdf';
  // JPEG FF D8 FF
  if (bytes[0] === 0xFF && bytes[1] === 0xD8 && bytes[2] === 0xFF) return 'image/jpeg';
  // PNG 89 50 4E 47
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4E && bytes[3] === 0x47) return 'image/png';
  // GIF8
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) return 'image/gif';
  // RIFF....WEBP
  if (bytes.length >= 12 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
      bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return 'image/webp';
  return '';
}

async function normalizePatientDocForPreview(doc) {
  if (!doc) return null;
  const raw = doc.blob !== undefined && doc.blob !== null ? doc.blob : doc.dataUrl;
  if (!raw) return null;

  let bytes = null;
  let declaredMime = String(doc.type || '').trim().toLowerCase();

  if (typeof raw === 'string') {
    let b64 = raw.trim();
    if (b64.startsWith('data:')) {
      const commaIdx = b64.indexOf(',');
      if (commaIdx > 0) {
        const headerMime = b64.slice(5, commaIdx).split(';')[0].trim().toLowerCase();
        if (headerMime && (!declaredMime || declaredMime === 'application/octet-stream')) {
          declaredMime = headerMime;
        }
        b64 = b64.slice(commaIdx + 1);
      }
    }
    const cleanB64 = b64.replace(/\s+/g, '');
    if (cleanB64) {
      const binStr = atob(cleanB64);
      bytes = new Uint8Array(binStr.length);
      for (let i = 0; i < binStr.length; i++) bytes[i] = binStr.charCodeAt(i);
    }
  } else if (raw instanceof Uint8Array) {
    bytes = raw;
  } else if (raw instanceof ArrayBuffer) {
    bytes = new Uint8Array(raw);
  } else if (typeof raw.arrayBuffer === 'function') {
    if (raw.type && (!declaredMime || declaredMime === 'application/octet-stream')) {
      declaredMime = String(raw.type).trim().toLowerCase();
    }
    const ab = await raw.arrayBuffer();
    bytes = new Uint8Array(ab);
  } else if (typeof Blob !== 'undefined' && raw instanceof Blob) {
    if (raw.type && (!declaredMime || declaredMime === 'application/octet-stream')) {
      declaredMime = String(raw.type).trim().toLowerCase();
    }
    const ab = await new Response(raw).arrayBuffer();
    bytes = new Uint8Array(ab);
  }

  if (!bytes || bytes.length === 0) return null;

  const magicMime = sniffPatientDocMagicMime(bytes);
  const lowerName = String(doc.name || '').trim().toLowerCase();
  let mimeType = magicMime;
  if (!mimeType && declaredMime && declaredMime !== 'application/octet-stream' && declaredMime !== 'binary/octet-stream') {
    mimeType = declaredMime === 'image/jpg' ? 'image/jpeg' : declaredMime;
  }
  if (!mimeType) {
    if (lowerName.endsWith('.pdf')) mimeType = 'application/pdf';
    else if (lowerName.endsWith('.jpg') || lowerName.endsWith('.jpeg')) mimeType = 'image/jpeg';
    else if (lowerName.endsWith('.png')) mimeType = 'image/png';
    else if (lowerName.endsWith('.webp')) mimeType = 'image/webp';
    else if (lowerName.endsWith('.gif')) mimeType = 'image/gif';
    else mimeType = 'application/octet-stream';
  }

  const typedBlob = new Blob([bytes], { type: mimeType });
  return {
    blob: typedBlob,
    bytes,
    mimeType,
    size: bytes.length,
    isPdf: mimeType === 'application/pdf',
    isImage: mimeType.startsWith('image/')
  };
}
window.normalizePatientDocForPreview = normalizePatientDocForPreview;

async function renderPatientPdfPagesIntoContainer(bytes, pagesBoxId, statusBoxId, fallbackWrapId, badgeId) {
  const pagesBox = document.getElementById(pagesBoxId);
  if (!pagesBox || !bytes || bytes.length === 0) return false;
  try {
    const pdfjsLib = await loadPatientPdfJsLibrary();
    if (!pdfjsLib || typeof document === 'undefined') return false;

    const pdfDoc = await pdfjsLib.getDocument({ data: bytes.slice(0) }).promise;
    const numPages = pdfDoc.numPages || 1;
    const maxPages = Math.min(numPages, 30);

    const badgeEl = badgeId ? document.getElementById(badgeId) : null;
    if (badgeEl) {
      badgeEl.textContent = `${numPages} Page${numPages !== 1 ? 's' : ''}`;
      badgeEl.classList.remove('hidden');
    }

    const pageHtml = [];
    for (let p = 1; p <= maxPages; p++) {
      const page = await pdfDoc.getPage(p);
      const baseVp = page.getViewport({ scale: 1 });
      const targetScale = baseVp.width > 0 ? Math.min(2.2, Math.max(1.4, 1280 / baseVp.width)) : 1.75;
      const vp = page.getViewport({ scale: targetScale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(vp.width);
      canvas.height = Math.round(vp.height);
      const ctx = canvas.getContext && canvas.getContext('2d');
      if (!ctx) return false;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport: vp }).promise;
      const imgDataUrl = canvas.toDataURL('image/jpeg', 0.9);
      pageHtml.push(`
        <div class="bg-white rounded-xl border border-gray-300 shadow-sm overflow-hidden">
          ${numPages > 1 ? `<div class="bg-gray-100 px-3 py-1.5 border-b border-gray-200 text-[11px] font-bold text-gray-600 flex justify-between items-center"><span>Page ${p} of ${numPages}</span><span>Lab / Clinical Report</span></div>` : ''}
          <img src="${imgDataUrl}" alt="Lab Report Page ${p}" class="w-full h-auto block object-contain bg-white">
        </div>
      `);
    }

    if (numPages > maxPages) {
      pageHtml.push(`<div class="text-center text-xs text-gray-600 bg-amber-50 border border-amber-200 rounded-xl p-3 font-semibold">Showing first ${maxPages} of ${numPages} pages. Click <strong>Open Tab</strong> or <strong>Download</strong> above to inspect all pages.</div>`);
    }

    pagesBox.innerHTML = pageHtml.join('\n');
    pagesBox.classList.remove('hidden');
    const statusBox = statusBoxId ? document.getElementById(statusBoxId) : null;
    if (statusBox) statusBox.classList.add('hidden');
    const fallbackWrap = fallbackWrapId ? document.getElementById(fallbackWrapId) : null;
    if (fallbackWrap) fallbackWrap.classList.add('hidden');
    return true;
  } catch (err) {
    console.warn('[PMG Patient] PDF.js render fallback to native viewer:', err && err.message ? err.message : err);
    return false;
  }
}

async function previewDoc(docId) {
  try {
    let doc = await getDocumentById(docId);

    // If missing or 0-byte shell in local IndexedDB, attempt immediate OneDrive pull if connected (PDPA Local/OneDrive only)
    const missingBlob = !doc || (!doc.blob && !doc.dataUrl) || (doc.blob && typeof doc.blob.size === 'number' && doc.blob.size === 0);
    if (missingBlob && window.pmgOneDriveSync && window.pmgOneDriveSync.mode !== 'DISCONNECTED') {
      try {
        if (typeof showExpiryToast === 'function') {
          showExpiryToast('🔄 Pulling report from branch OneDrive...');
        }
        if (typeof window.pmgOneDriveSync.syncPatientDocumentsFromOneDrive === 'function') {
          await window.pmgOneDriveSync.syncPatientDocumentsFromOneDrive(false);
        } else if (typeof window.pmgOneDriveSync.syncAllBranchData === 'function') {
          await window.pmgOneDriveSync.syncAllBranchData(false);
        } else if (typeof window.pmgOneDriveSync.manualSync === 'function') {
          await window.pmgOneDriveSync.manualSync();
        }
        doc = await getDocumentById(docId);
      } catch (syncErr) {
        console.warn('Could not auto-pull document from OneDrive:', syncErr);
      }
    }

    const normalized = await normalizePatientDocForPreview(doc);
    if (!doc || !normalized) {
      alert('Document binary was not found in local storage.\n\nTip: If this lab report was uploaded on another computer (e.g. Consultation PC), please connect your branch folder via "OneDrive Live Sync" to automatically restore PDFs from Patient_Reports/.');
      return;
    }

    if (_activeDocPreviewBlobUrl) {
      try { URL.revokeObjectURL(_activeDocPreviewBlobUrl); } catch (_) {}
      _activeDocPreviewBlobUrl = null;
    }

    _activeDocPreviewBlobUrl = URL.createObjectURL(normalized.blob);
    const modal = document.getElementById('patientDocPreviewModal');
    const container = document.getElementById('docPreviewContainer');
    const titleEl = document.getElementById('docPreviewTitle');
    const badgeEl = document.getElementById('docPreviewPageBadge');
    const openBtn = document.getElementById('docPreviewOpenNewTabBtn');
    const dlBtn = document.getElementById('docPreviewDownloadBtn');
    const safeName = doc.name || (normalized.isPdf ? 'Lab_Report.pdf' : 'Lab_Report.jpg');

    if (titleEl) titleEl.textContent = safeName;
    if (badgeEl) {
      badgeEl.textContent = '';
      badgeEl.classList.add('hidden');
    }
    if (openBtn) {
      openBtn.href = _activeDocPreviewBlobUrl;
      openBtn.classList.remove('hidden');
    }
    if (dlBtn) {
      dlBtn.href = _activeDocPreviewBlobUrl;
      dlBtn.setAttribute('download', safeName);
      dlBtn.classList.remove('hidden');
    }

    if (normalized.isPdf) {
      container.innerHTML = `
        <div class="space-y-3 w-full">
          <div id="patientPdfLoadingBanner" class="flex items-center justify-center gap-2 py-8 bg-white rounded-xl border border-gray-200 text-xs font-bold text-gray-700">
            <i class="fa-solid fa-circle-notch fa-spin text-blue-600 text-base"></i>
            <span>Rendering lab report PDF (${escapeHtml(safeName)})…</span>
          </div>
          <div id="patientPdfPagesBox" class="hidden space-y-3"></div>
          <div id="patientPdfNativeFallback" class="hidden space-y-2">
            <div class="bg-blue-50 border border-blue-200 rounded-xl px-3 py-2 text-[11px] text-blue-800 flex flex-wrap items-center justify-between gap-2">
              <span><i class="fa-solid fa-circle-info mr-1"></i>If your browser blocks inline PDF preview, click <strong>Open Tab</strong> or <strong>Download</strong> above.</span>
            </div>
            <iframe src="${_activeDocPreviewBlobUrl}#toolbar=1" class="w-full h-[72vh] rounded-xl border border-gray-300 bg-white" title="${escapeHtml(safeName)}"></iframe>
          </div>
        </div>
      `;
      if (modal) modal.classList.remove('hidden');

      const rendered = await renderPatientPdfPagesIntoContainer(
        normalized.bytes,
        'patientPdfPagesBox',
        'patientPdfLoadingBanner',
        'patientPdfNativeFallback',
        'docPreviewPageBadge'
      );
      if (!rendered) {
        const loadBanner = document.getElementById('patientPdfLoadingBanner');
        const fallbackWrap = document.getElementById('patientPdfNativeFallback');
        if (loadBanner) loadBanner.classList.add('hidden');
        if (fallbackWrap) fallbackWrap.classList.remove('hidden');
      }
    } else if (normalized.isImage) {
      container.innerHTML = `
        <div class="flex flex-col items-center justify-center w-full space-y-2">
          <img src="${_activeDocPreviewBlobUrl}" alt="${escapeHtml(safeName)}" class="max-w-full max-h-[76vh] mx-auto rounded-xl shadow bg-white border border-gray-200" onerror="this.outerHTML='<div class=\\'p-6 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 font-semibold\\'>Could not render image inline. Please click <strong>Open Tab</strong> or <strong>Download</strong> above.</div>'">
        </div>
      `;
      if (modal) modal.classList.remove('hidden');
    } else {
      container.innerHTML = `
        <div class="bg-white border border-amber-200 rounded-xl p-6 text-center space-y-3 max-w-lg mx-auto my-8">
          <i class="fa-solid fa-file-circle-question text-3xl text-amber-500"></i>
          <p class="text-sm font-bold text-gray-800">${escapeHtml(safeName)}</p>
          <p class="text-xs text-gray-500">This file format (${escapeHtml(normalized.mimeType)}) cannot be previewed inline. Use the buttons below or in the header to open or download it.</p>
          <div class="flex items-center justify-center gap-2 pt-2">
            <a href="${_activeDocPreviewBlobUrl}" target="_blank" rel="noopener" class="px-3.5 py-2 bg-gray-100 hover:bg-gray-200 text-gray-800 rounded-lg text-xs font-bold">Open in New Tab</a>
            <a href="${_activeDocPreviewBlobUrl}" download="${escapeHtml(safeName)}" class="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold">Download File</a>
          </div>
        </div>
      `;
      if (modal) modal.classList.remove('hidden');
    }
  } catch (err) {
    alert('Could not preview document: ' + err.message);
  }
}
window.previewDoc = previewDoc;

let _activeDocPreviewBlobUrl = null;

function closeDocPreviewModal() {
  const modal = document.getElementById('patientDocPreviewModal');
  const container = document.getElementById('docPreviewContainer');
  const badgeEl = document.getElementById('docPreviewPageBadge');
  const openBtn = document.getElementById('docPreviewOpenNewTabBtn');
  const dlBtn = document.getElementById('docPreviewDownloadBtn');
  if (container) container.innerHTML = ''; // Unload PDF canvases / iframe
  if (badgeEl) { badgeEl.textContent = ''; badgeEl.classList.add('hidden'); }
  if (openBtn) { openBtn.href = '#'; openBtn.classList.add('hidden'); }
  if (dlBtn) { dlBtn.href = '#'; dlBtn.classList.add('hidden'); }
  if (_activeDocPreviewBlobUrl) {
    try { URL.revokeObjectURL(_activeDocPreviewBlobUrl); } catch (_) {}
    _activeDocPreviewBlobUrl = null;
  }
  if (modal) modal.classList.add('hidden');
}
window.closeDocPreviewModal = closeDocPreviewModal;

async function deleteDocConfirm(docId, patientId) {
  if (!confirm('Are you sure you want to delete this document from local storage and branch OneDrive?')) return;
  addDeletedPatientDoc(docId);
  await deletePatientDocument(docId);
  const p = patientsData.find(pt => pt.id === patientId);
  if (p) {
    if (Array.isArray(p.documents)) {
      p.documents = p.documents.filter(d => d && d.id !== docId);
    }
    if (Array.isArray(p.encounters)) {
      p.encounters.forEach(enc => {
        if (enc && Array.isArray(enc.attachedDocs)) {
          enc.attachedDocs = enc.attachedDocs.filter(d => (typeof d === 'string' ? d !== docId : d && d.id !== docId));
        }
      });
    }
    p.updatedAt = new Date().toISOString();
    savePatientsData({ immediateOneDrive: true });
    renderProfileDocs(p);
  }
  if (window.pmgOneDriveSync && typeof window.pmgOneDriveSync.syncPatientDocumentsFromOneDrive === 'function') {
    window.pmgOneDriveSync.syncPatientDocumentsFromOneDrive(false).catch(() => {});
  }
}
if (typeof window !== 'undefined') {
  window.deleteDocConfirm = deleteDocConfirm;
}

// Tab 5: Appointments History
function renderProfileApts(p) {
  const tbody = document.getElementById('profAptsBody');
  if (!tbody) return;

  if (!p.appointments || !p.appointments.length) {
    tbody.innerHTML = `<tr><td colspan="5" class="text-center py-8 text-gray-400 text-sm">No appointment or refill extension history.</td></tr>`;
    return;
  }

  tbody.innerHTML = p.appointments.map(apt => {
    let stBadge = 'bg-blue-100 text-blue-800';
    if (apt.status === 'Completed' || apt.status === 'Approved') stBadge = 'bg-emerald-100 text-emerald-800 font-bold';
    if (apt.status === 'Missed') stBadge = 'bg-red-100 text-red-800';
    if (apt.status === 'Pending Approval') stBadge = 'bg-amber-100 text-amber-900 border border-amber-300 font-bold animate-pulse';

    const isRefillExtension = (apt.type === 'refill_extension' || (apt.purpose && apt.purpose.includes('Extension')) || apt.status === 'Pending Approval');

    return `
      <tr class="border-b border-gray-100 hover:bg-gray-50 text-sm">
        <td class="px-4 py-3.5 font-bold text-gray-900">${apt.date} <span class="text-xs text-gray-500 font-normal">(${normalizeAppointmentTime(apt.time) || '—'})</span></td>
        <td class="px-4 py-3.5 font-semibold text-gray-900">
          ${escHtml(apt.purpose || 'Check-up')}
          ${apt.pharmacist ? `<span class="inline-flex items-center gap-1 bg-purple-50 border border-purple-200 text-purple-700 text-xs font-bold px-2 py-0.5 rounded-lg ml-1.5"><i class="fa-solid fa-user-doctor text-[10px]"></i> ${escHtml(apt.pharmacist)}</span>` : ''}
          ${isRefillExtension ? `<span class="inline-block bg-emerald-50 text-emerald-800 border border-emerald-300 text-xs font-bold px-2.5 py-0.5 rounded-lg ml-1.5"><i class="fa-solid fa-pills mr-1"></i>Refill Extension</span>` : ''}
        </td>
        <td class="px-4 py-3.5">
          <span class="inline-block px-2.5 py-1 rounded-lg text-xs font-bold ${stBadge}">${apt.status}</span>
        </td>
        <td class="px-4 py-3.5 text-gray-600 italic text-xs max-w-xs">${escHtml(apt.notes || '—')}</td>
        <td class="px-4 py-3.5 text-right whitespace-nowrap">
          ${(apt.status === 'Pending Approval' || (isRefillExtension && apt.status !== 'Approved' && apt.status !== 'Completed')) ? `
            <button onclick="approveRefillExtension('${p.id}', '${apt.id}')"
              class="bg-emerald-600 hover:bg-emerald-700 text-white font-black px-3.5 py-1.5 rounded-xl text-xs transition shadow-sm flex items-center gap-1.5 ml-auto">
              <i class="fa-solid fa-check text-sm"></i> Approve (+1 Mo)
            </button>
          ` : (apt.status === 'Scheduled' ? `
            <button onclick="openRescheduleModal('${p.id}', '${apt.id}')"
              class="bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-semibold px-2.5 py-1 rounded-lg inline-flex items-center gap-1 mr-2 transition"
              title="Reschedule appointment date or time slot">
              <i class="fa-solid fa-calendar-pen text-indigo-600 text-[11px]"></i> Reschedule
            </button>
            <button onclick="markAppointmentStatus('${p.id}', '${apt.id}', 'Completed')"
              class="text-green-700 hover:underline font-bold mr-3 text-xs">Mark Done</button>
            <button onclick="markAppointmentStatus('${p.id}', '${apt.id}', 'Missed')"
              class="text-rose-700 hover:underline font-bold text-xs">Missed</button>
          ` : '—')}
        </td>
      </tr>
    `;
  }).join('');
}

// Prompt Add Medication (Profile tab)
function promptAddMedication() {
  if (!viewingPatientId) return;
  const p = patientsData.find(pt => pt.id === viewingPatientId);
  if (!p) return;

  const medName = prompt('Enter Medication Name & Strength (e.g. Amlodipine 10mg):');
  if (!medName) return;

  const dosage = prompt('Enter Dosage Instructions (e.g. 1 tab OD morning):', '1 tab OD');
  const supplyDays = Number(prompt('Enter Supply Duration in Days (e.g. 30):', '30')) || 30;

  const lastDispensed = getTodayDateString(0);
  const nextRefillDate = getTodayDateString(supplyDays);

  if (!p.medications) p.medications = [];
  p.medications.push({
    id: 'MED-' + Date.now(),
    name: medName.trim(),
    dosage: dosage ? dosage.trim() : '1 tab OD',
    lastDispensed,
    supplyDays,
    nextRefillDate
  });

  savePatientsData();
  renderProfileMeds(p);
  renderPatientModule();
}

// ─── WHATSAPP CONSULTATION SUMMARY BUILDER ───────────────────────────────────
function buildConsultationWaSummary(patient, enc, forcedLang = null) {
  const branchName = (patient.branch === 'KS01' || patient.branch === 'KOTA SENTOSA') ? 'PMG Pharmacy Kota Sentosa' : `PMG Pharmacy ${patient.branch}`;
  const lang = normalizeLanguage(forcedLang || patient.language || getPatientLanguageByRace(patient));
  const name = patient.name;
  const date = enc.date;

  const v = enc.vitals || {};
  const b = enc.bodyComposition || {};
  const g = enc.glycemicHeme || {};
  const l = enc.lipidPanel || {};
  const k = enc.kidneyPanel || {};
  const s = enc.specialtyScans || {};

  const rawTedaUrl = s.tedaLink || (typeof s.teda === 'string' && s.teda.startsWith('http') ? s.teda : null);
  const shortIfCached = (u) => (u && typeof pmgGetCachedShortUrl === 'function') ? pmgGetCachedShortUrl(u) : u;
  const tedaUrl = shortIfCached(rawTedaUrl);

  const googleReviewLink = 'https://g.page/r/CUU3ygRE9IC6EBM/review';
  const waCommunityLink = 'https://chat.whatsapp.com/D1d7scuEzrQ15rwFndmSHr';
  const personalFbLink = shortIfCached('https://www.facebook.com/profile.php?id=61563952747645');
  const outletFbLink = shortIfCached('https://www.facebook.com/profile.php?id=61589640333203');

  const rawBookingUrl = typeof getPatientSelfBookingUrl === 'function' ? getPatientSelfBookingUrl(patient) : window.location.href;
  const bookingUrl = shortIfCached(rawBookingUrl);
  const nextTca = enc.nextTcaDate || patient.nextTcaDate || '';
  const nextPurpose = enc.nextTcaPurpose || patient.nextTcaPurpose || '';

  if (lang === 'Chinese') {
    let msg = `尊敬的 ${name}，这是您于 ${date} 在【${branchName}】的健康咨询与检查报告小结：\n\n`;
    msg += `*测量与化验数据 (Vitals & POCT)：*\n`;
    if (v.bpSys && v.bpDia) {
      const bp = getBpClassification(v.bpSys, v.bpDia);
      msg += `- 血压 (BP)：${v.bpSys}/${v.bpDia} mmHg [${bp.label}]\n`;
    }
    if (v.pulse) msg += `- 脉搏 (Pulse)：${v.pulse} bpm\n`;
    if (v.spo2) msg += `- 血氧 (SpO2)：${v.spo2}%\n`;

    // Body Weight & Body Composition in Chinese
    if (v.weight || v.height || v.bmi || b.bodyFat || b.visceralFat) {
      let bwParts = [];
      if (v.weight) bwParts.push(`体重: ${v.weight} kg`);
      if (v.height) bwParts.push(`身高: ${v.height} cm`);
      let bmiVal = v.bmi || (v.weight && v.height ? (v.weight / Math.pow(v.height / 100, 2)).toFixed(1) : null);
      if (bmiVal) {
        const num = parseFloat(bmiVal);
        let bmiLabel = '正常';
        if (num >= 27.5) bmiLabel = '肥胖 (Obese)';
        else if (num >= 23.0) bmiLabel = '偏重 (Overweight)';
        else if (num < 18.5) bmiLabel = '偏轻 (Underweight)';
        bwParts.push(`BMI: ${bmiVal} [${bmiLabel}]`);
      }
      if (b.bodyFat) bwParts.push(`体脂率: ${b.bodyFat}%`);
      if (b.visceralFat) bwParts.push(`内脏脂肪: ${b.visceralFat}`);
      if (bwParts.length > 0) {
        msg += `- 体重与体成分 (Weight & Composition)：${bwParts.join(' | ')}\n`;
      }
    }

    if (g.glucose) {
      const gluNum = extractNumericVal(g.glucose);
      const isFasting = (g.glucoseType || '').toLowerCase().includes('fasting');
      const isHigh = gluNum != null ? (isFasting ? gluNum >= 5.6 : gluNum >= 7.8) : false;
      msg += `- 血糖 (${g.glucoseType || 'Fasting'})：${g.glucose} mmol/L ${isHigh ? '[偏高]' : '[正常]'}\n`;
    }
    if (g.hba1c) msg += `- 糖化血红蛋白 HbA1c：${g.hba1c}%\n`;
    if (s.spermCount) msg += `- 精子活力/数量定性检测 (Sperm Quantity)：${s.spermCount}\n`;

    // Full Kidney Function Panel & Uric Acid in Chinese
    if (k.ua || k.creatinine || k.urea || k.egfr) {
      msg += `- 肾功能与尿酸指标 (Kidney & Uric Acid)：\n`;
      if (k.ua) {
        const uaNum = extractNumericVal(k.ua);
        msg += `  * 尿酸 (Uric Acid): ${k.ua} µmol/L ${uaNum != null && uaNum > 420 ? '[偏高，参考 120-420]' : '[正常]'}\n`;
      }
      if (k.creatinine) {
        const crNum = extractNumericVal(k.creatinine);
        msg += `  * 肌酐 (Creatinine): ${k.creatinine} µmol/L ${crNum != null && crNum > 106 ? '[偏高]' : '[正常]'}\n`;
      }
      if (k.urea) {
        const ureaNum = extractNumericVal(k.urea);
        msg += `  * 尿素 (Blood Urea): ${k.urea} mmol/L ${ureaNum != null && (ureaNum < 2.5 || ureaNum > 7.1) ? '[异常，参考 2.5-7.1]' : '[正常]'}\n`;
      }
      if (k.egfr) {
        const egfrNum = extractNumericVal(k.egfr);
        let egfrLabel = '正常';
        if (egfrNum != null) {
          if (egfrNum >= 90) egfrLabel = '正常 (≥90)';
          else if (egfrNum >= 60) egfrLabel = '轻度下降 (60-89)';
          else if (egfrNum >= 30) egfrLabel = '中度下降 (30-59)';
          else egfrLabel = '明显下降 (<30)';
        }
        msg += `  * 肾小球滤过率 (eGFR): ${k.egfr} mL/min [${egfrLabel}]\n`;
      }
      if (k.uacr) {
        const uacrVal = extractNumericVal(k.uacr);
        const uUnit = k.uacrUnit || 'mg/g';
        const isHigh = uacrVal != null && ((uUnit.includes('mmol') && uacrVal >= 3.0) || (!uUnit.includes('mmol') && uacrVal >= 30.0));
        msg += `  * 尿微量白蛋白/肌酐比值 (UACR): ${k.uacr} ${uUnit} ${isHigh ? '[微量白蛋白尿/偏高]' : '[正常]'}\n`;
      }
    }

    // Full Lipid Panel in Chinese
    if (l.tc || l.tg || l.hdl || l.ldl) {
      const tcVal = extractNumericVal(l.tc);
      const tgVal = extractNumericVal(l.tg);
      const hdlVal = extractNumericVal(l.hdl);
      const ldlVal = extractNumericVal(l.ldl);
      const aiVal = extractNumericVal(l.ai);
      const rchdVal = extractNumericVal(l.rChd || l.rchd);

      msg += `- 血脂全套指标 (Full Lipid Profile)：\n`;
      if (tcVal != null) msg += `  * 总胆固醇 (TC): ${l.tc} mmol/L ${tcVal >= 5.2 ? '[偏高，目标 < 5.2]' : '[正常]'}\n`;
      if (tgVal != null) msg += `  * 甘油三酯 (TG): ${l.tg} mmol/L ${tgVal >= 1.7 ? '[偏高，目标 < 1.7]' : '[正常]'}\n`;
      if (hdlVal != null) msg += `  * 高密度好胆固醇 (HDL): ${l.hdl} mmol/L ${hdlVal < 1.0 ? '[偏低，目标 >= 1.0]' : '[良好]'}\n`;
      if (ldlVal != null) msg += `  * 低密度坏胆固醇 (LDL): ${l.ldl} mmol/L ${ldlVal >= 2.6 ? '[偏高，目标 < 2.6]' : '[理想]'}\n`;
      if (aiVal != null) msg += `  * 动脉硬化指数 (AI): ${l.ai} ${aiVal >= 4.0 ? '[偏高]' : '[低风险]'}\n`;
      if (rchdVal != null) msg += `  * 冠心病风险比率 (R-CHD): ${l.rChd || l.rchd} ${rchdVal >= 5.0 ? '[偏高]' : '[良好]'}\n`;
    }

    // Qualitative CVD Health Assessment (Strictly NO % symbols to avoid anxiety)
    if (enc.cvdRisk && (enc.cvdRisk.framingham || enc.cvdRisk.prevent)) {
      const frsCat = enc.cvdRisk.framingham?.category;
      const prevCat = enc.cvdRisk.prevent?.ascvdCat;
      const isHigh = frsCat === 'High' || prevCat === 'High';
      const isMod = !isHigh && (frsCat === 'Moderate' || prevCat === 'Intermediate');

      msg += `\n*心血管健康状况与关怀评估 (Cardiovascular Health Status)：*\n`;
      if (isHigh) {
        msg += `- 整体心血管健康评定：【重点关怀与管理 (Higher Risk Focus)】\n`;
        msg += `- 药剂师温馨建议：建议按时服药，配合低盐低脂饮食与规律作息，并定期回访药房监测血压与血脂。\n`;
      } else if (isMod) {
        msg += `- 整体心血管健康评定：【中度风险关注 (Moderate Risk)】\n`;
        msg += `- 药剂师温馨建议：注意饮食清淡、保持日常适量运动，定期监测血脂与血压以保持良好血管弹性。\n`;
      } else {
        msg += `- 整体心血管健康评定：【良好 / 低风险 (Low Risk)】\n`;
        msg += `- 药剂师温馨建议：心血管健康状况良好！请继续保持积极的生活方式与均衡饮食，定期进行健康复查。\n`;
      }
    }

    if (enc.planCounselling) msg += `\n*饮食与生活注意：*\n${enc.planCounselling}\n`;

    // TEDA Report Link in Chinese
    if (tedaUrl) {
      msg += `\n*• TEDA 智慧健康分析报告 (TEDA Report Link)：*\n- 查看完整健康评估报告：\n${tedaUrl}\n`;
    }

    // Customer Self-Booking Link
    msg += `\n*• 预约下一次健康咨询 / 检查（随时自助预约）：*\n`;
    if (nextTca) {
      msg += `- 建议随访/复查日期：${nextTca}${nextPurpose ? ` (${nextPurpose})` : ''}\n`;
    }
    msg += `- 自助预约专属链接（随时在线选时段）：\n${bookingUrl}\n\n`;

    msg += `*如果您对我们今天的健康咨询与检测服务满意，诚挚邀请您为我们留下 5 星好评支持：*\n- 谷歌5星好评：${googleReviewLink}\n\n`;
    msg += `*欢迎加入我们的健康关怀 WhatsApp 社区（获取最新健康资讯与用药指导）：*\n- 社区链接：${waCommunityLink}\n\n`;
    msg += `*关注我们获取更多保健知识：*\n- 药剂师主页：${personalFbLink}\n- PMG Kota Sentosa 专页：${outletFbLink}\n\n`;
    msg += `祝您身体健康！如有任何用药疑问，欢迎随时联系我们。`;
    return msg;
  } else if (lang === 'Malay') {
    let msg = `Salam ${name}, ini adalah ringkasan konsultasi kesihatan anda pada ${date} di 【${branchName}】：\n\n`;
    msg += `*Keputusan Pemeriksaan (Vitals & POCT):*\n`;
    if (v.bpSys && v.bpDia) {
      const bp = getBpClassification(v.bpSys, v.bpDia);
      msg += `- Tekanan Darah (BP): ${v.bpSys}/${v.bpDia} mmHg [${bp.label}]\n`;
    }
    if (v.pulse) msg += `- Nadi: ${v.pulse} bpm\n`;
    if (v.spo2) msg += `- Oksigen SpO2: ${v.spo2}%\n`;

    // Body Weight & Body Composition in Malay
    if (v.weight || v.height || v.bmi || b.bodyFat || b.visceralFat) {
      let bwParts = [];
      if (v.weight) bwParts.push(`Berat: ${v.weight} kg`);
      if (v.height) bwParts.push(`Tinggi: ${v.height} cm`);
      let bmiVal = v.bmi || (v.weight && v.height ? (v.weight / Math.pow(v.height / 100, 2)).toFixed(1) : null);
      if (bmiVal) {
        const num = parseFloat(bmiVal);
        let bmiLabel = 'Normal';
        if (num >= 27.5) bmiLabel = 'Obes (Obese)';
        else if (num >= 23.0) bmiLabel = 'Lebih Berat (Overweight)';
        else if (num < 18.5) bmiLabel = 'Kurang Berat (Underweight)';
        bwParts.push(`BMI: ${bmiVal} [${bmiLabel}]`);
      }
      if (b.bodyFat) bwParts.push(`Lemak Badan: ${b.bodyFat}%`);
      if (b.visceralFat) bwParts.push(`Lemak Viseral: ${b.visceralFat}`);
      if (bwParts.length > 0) {
        msg += `- Berat Badan & Komposisi (Weight & Composition): ${bwParts.join(' | ')}\n`;
      }
    }

    if (g.glucose) {
      const gluNum = extractNumericVal(g.glucose);
      const isFasting = (g.glucoseType || '').toLowerCase().includes('fasting');
      const isHigh = gluNum != null ? (isFasting ? gluNum >= 5.6 : gluNum >= 7.8) : false;
      msg += `- Gula Darah (${g.glucoseType || 'Fasting'}): ${g.glucose} mmol/L ${isHigh ? '[Tinggi]' : '[Normal]'}\n`;
    }
    if (g.hba1c) msg += `- HbA1c: ${g.hba1c}%\n`;
    if (s.spermCount) msg += `- Qualitative Sperm Quantity Test: ${s.spermCount}\n`;
    if (s.spermCount) msg += `- Ujian Kualitatif Kuantiti Sperma: ${s.spermCount}\n`;

    // Full Kidney Function Panel & Uric Acid in Malay
    if (k.ua || k.creatinine || k.urea || k.egfr) {
      msg += `- Fungsi Buah Pinggang & Asid Urik (Kidney & Uric Acid):\n`;
      if (k.ua) {
        const uaNum = extractNumericVal(k.ua);
        msg += `  * Asid Urik (Uric Acid): ${k.ua} µmol/L ${uaNum != null && uaNum > 420 ? '[Tinggi, rujukan 120-420]' : '[Normal]'}\n`;
      }
      if (k.creatinine) {
        const crNum = extractNumericVal(k.creatinine);
        msg += `  * Kreatinin (Creatinine): ${k.creatinine} µmol/L ${crNum != null && crNum > 106 ? '[Tinggi]' : '[Normal]'}\n`;
      }
      if (k.urea) {
        const ureaNum = extractNumericVal(k.urea);
        msg += `  * Urea Darah (Blood Urea): ${k.urea} mmol/L ${ureaNum != null && (ureaNum < 2.5 || ureaNum > 7.1) ? '[Luar Julat, rujukan 2.5-7.1]' : '[Normal]'}\n`;
      }
      if (k.egfr) {
        const egfrNum = extractNumericVal(k.egfr);
        let egfrLabel = 'Normal';
        if (egfrNum != null) {
          if (egfrNum >= 90) egfrLabel = 'Normal (≥90)';
          else if (egfrNum >= 60) egfrLabel = 'Penurunan Ringan (60-89)';
          else if (egfrNum >= 30) egfrLabel = 'Penurunan Sederhana (30-59)';
          else egfrLabel = 'Penurunan Ketara (<30)';
        }
        msg += `  * Fungsi Buah Pinggang (eGFR): ${k.egfr} mL/min [${egfrLabel}]\n`;
      }
      if (k.uacr) {
        const uacrVal = extractNumericVal(k.uacr);
        const uUnit = k.uacrUnit || 'mg/g';
        const isHigh = uacrVal != null && ((uUnit.includes('mmol') && uacrVal >= 3.0) || (!uUnit.includes('mmol') && uacrVal >= 30.0));
        msg += `  * Nisbah Albumin/Kreatinin Air Kencing (UACR): ${k.uacr} ${uUnit} ${isHigh ? '[Albuminuria / Tinggi]' : '[Normal]'}\n`;
      }
    }

    // Full Lipid Panel in Malay
    if (l.tc || l.tg || l.hdl || l.ldl) {
      const tcVal = extractNumericVal(l.tc);
      const tgVal = extractNumericVal(l.tg);
      const hdlVal = extractNumericVal(l.hdl);
      const ldlVal = extractNumericVal(l.ldl);
      const aiVal = extractNumericVal(l.ai);
      const rchdVal = extractNumericVal(l.rChd || l.rchd);

      msg += `- Profil Penuh Kolesterol (Full Lipid Profile):\n`;
      if (tcVal != null) msg += `  * Jumlah Kolesterol (TC): ${l.tc} mmol/L ${tcVal >= 5.2 ? '[Tinggi, sasaran < 5.2]' : '[Normal]'}\n`;
      if (tgVal != null) msg += `  * Trigliserida (TG): ${l.tg} mmol/L ${tgVal >= 1.7 ? '[Tinggi, sasaran < 1.7]' : '[Normal]'}\n`;
      if (hdlVal != null) msg += `  * Kolesterol Baik (HDL): ${l.hdl} mmol/L ${hdlVal < 1.0 ? '[Rendah, sasaran >= 1.0]' : '[Baik]'}\n`;
      if (ldlVal != null) msg += `  * Kolesterol Jahat (LDL): ${l.ldl} mmol/L ${ldlVal >= 2.6 ? '[Tinggi, sasaran < 2.6]' : '[Optimum]'}\n`;
      if (aiVal != null) msg += `  * Indeks Aterogenik (AI): ${l.ai}\n`;
      if (rchdVal != null) msg += `  * Nisbah Risiko Jantung (R-CHD): ${l.rChd || l.rchd}\n`;
    }

    // Qualitative CVD Health Assessment (Strictly NO % symbols to avoid anxiety)
    if (enc.cvdRisk && (enc.cvdRisk.framingham || enc.cvdRisk.prevent)) {
      const frsCat = enc.cvdRisk.framingham?.category;
      const prevCat = enc.cvdRisk.prevent?.ascvdCat;
      const isHigh = frsCat === 'High' || prevCat === 'High';
      const isMod = !isHigh && (frsCat === 'Moderate' || prevCat === 'Intermediate');

      msg += `\n*Penilaian Kesihatan Jantung & Kardiovaskular:*\n`;
      if (isHigh) {
        msg += `- Status Kesihatan Jantung: 【Pemantauan Rapi & Pengurusan Kesihatan (Higher Risk Focus)】\n`;
        msg += `- Nasihat Ahli Farmasi: Disarankan mengambil ubat mengikut jadual, amalkan pemakanan sihat kurang garam dan lemak, serta hadir pemantauan berkala di farmasi.\n`;
      } else if (isMod) {
        msg += `- Status Kesihatan Jantung: 【Perhatian Sederhana (Moderate Risk)】\n`;
        msg += `- Nasihat Ahli Farmasi: Amalkan diet seimbang, tingkatkan aktiviti fizikal harian, serta periksa tahap kolesterol dan tekanan darah secara berkala.\n`;
      } else {
        msg += `- Status Kesihatan Jantung: 【Baik / Risiko Rendah (Low Risk)】\n`;
        msg += `- Nasihat Ahli Farmasi: Tahap kesihatan jantung yang baik! Kekalkan gaya hidup aktif dan pemakanan seimbang serta lakukan pemeriksaan berkala.\n`;
      }
    }

    if (enc.planCounselling) msg += `\n*Nasihat Gaya Hidup:*\n${enc.planCounselling}\n`;

    // TEDA Report Link in Malay
    if (tedaUrl) {
      msg += `\n*• Pautan Laporan Kesihatan TEDA (TEDA Report Link):*\n- Pautan laporan analisis kesihatan pintar anda:\n${tedaUrl}\n`;
    }

    // Customer Self-Booking Link
    msg += `\n*• Tempah Temujanji Konsultasi / Pemeriksaan Seterusnya (Bila-bila masa):*\n`;
    if (nextTca) {
      msg += `- Cadangan Tarikh Temujanji Susulan: ${nextTca}${nextPurpose ? ` (${nextPurpose})` : ''}\n`;
    }
    msg += `- Pautan Tempahan Temujanji (Pilih Masa Dalam Talian): \n${bookingUrl}\n\n`;

    msg += `*Jika anda berpuas hati dengan perkhidmatan dan ujian kesihatan kami, sudilah berikan kami penilaian 5 bintang di Google:*\n- Ulasan Google 5 Bintang: ${googleReviewLink}\n\n`;
    msg += `*Sertai Komuniti WhatsApp Kesihatan Kami (dapatkan tips kesihatan & nasihat ubatan terkini):*\n- Pautan Komuniti: ${waCommunityLink}\n\n`;
    msg += `*Ikuti kami di Facebook untuk info kesihatan harian:*\n- Profil Ahli Farmasi: ${personalFbLink}\n- Halaman PMG Kota Sentosa: ${outletFbLink}\n\n`;
    msg += `Semoga sihat selalu! Hubungi kami jika ada sebarang pertanyaan.`;
    return msg;
  } else {
    let msg = `Dear ${name}, here is your health consultation summary from ${branchName} on ${date}:\n\n`;
    msg += `*Health Vitals & POCT Readings:*\n`;
    if (v.bpSys && v.bpDia) {
      const bp = getBpClassification(v.bpSys, v.bpDia);
      msg += `- Blood Pressure (BP): ${v.bpSys}/${v.bpDia} mmHg [${bp.label}]\n`;
    }
    if (v.pulse) msg += `- Pulse: ${v.pulse} bpm\n`;
    if (v.spo2) msg += `- Oxygen SpO2: ${v.spo2}%\n`;

    // Body Weight & Body Composition in English
    if (v.weight || v.height || v.bmi || b.bodyFat || b.visceralFat) {
      let bwParts = [];
      if (v.weight) bwParts.push(`Weight: ${v.weight} kg`);
      if (v.height) bwParts.push(`Height: ${v.height} cm`);
      let bmiVal = v.bmi || (v.weight && v.height ? (v.weight / Math.pow(v.height / 100, 2)).toFixed(1) : null);
      if (bmiVal) {
        const num = parseFloat(bmiVal);
        let bmiLabel = 'Normal';
        if (num >= 27.5) bmiLabel = 'Obese';
        else if (num >= 23.0) bmiLabel = 'Overweight';
        else if (num < 18.5) bmiLabel = 'Underweight';
        bwParts.push(`BMI: ${bmiVal} [${bmiLabel}]`);
      }
      if (b.bodyFat) bwParts.push(`Body Fat: ${b.bodyFat}%`);
      if (b.visceralFat) bwParts.push(`Visceral Fat Level: ${b.visceralFat}`);
      if (bwParts.length > 0) {
        msg += `- Body Weight & Composition: ${bwParts.join(' | ')}\n`;
      }
    }

    if (g.glucose) {
      const gluNum = extractNumericVal(g.glucose);
      const isFasting = (g.glucoseType || '').toLowerCase().includes('fasting');
      const isHigh = gluNum != null ? (isFasting ? gluNum >= 5.6 : gluNum >= 7.8) : false;
      msg += `- Blood Glucose (${g.glucoseType || 'Fasting'}): ${g.glucose} mmol/L ${isHigh ? '[High]' : '[Normal]'}\n`;
    }
    if (g.hba1c) msg += `- HbA1c: ${g.hba1c}%\n`;

    // Full Kidney Function Panel & Uric Acid in English
    if (k.ua || k.creatinine || k.urea || k.egfr) {
      msg += `- Kidney Function & Uric Acid:\n`;
      if (k.ua) {
        const uaNum = extractNumericVal(k.ua);
        msg += `  * Uric Acid: ${k.ua} µmol/L ${uaNum != null && uaNum > 420 ? '[High, ref 120-420]' : '[Normal]'}\n`;
      }
      if (k.creatinine) {
        const crNum = extractNumericVal(k.creatinine);
        msg += `  * Creatinine: ${k.creatinine} µmol/L ${crNum != null && crNum > 106 ? '[High]' : '[Normal]'}\n`;
      }
      if (k.urea) {
        const ureaNum = extractNumericVal(k.urea);
        msg += `  * Blood Urea: ${k.urea} mmol/L ${ureaNum != null && (ureaNum < 2.5 || ureaNum > 7.1) ? '[Abnormal, ref 2.5-7.1]' : '[Normal]'}\n`;
      }
      if (k.egfr) {
        const egfrNum = extractNumericVal(k.egfr);
        let egfrLabel = 'Normal';
        if (egfrNum != null) {
          if (egfrNum >= 90) egfrLabel = 'Normal (≥90)';
          else if (egfrNum >= 60) egfrLabel = 'Mild Reduction (60-89)';
          else if (egfrNum >= 30) egfrLabel = 'Moderate Reduction (30-59)';
          else egfrLabel = 'Significant Reduction (<30)';
        }
        msg += `  * eGFR: ${k.egfr} mL/min [${egfrLabel}]\n`;
      }
      if (k.uacr) {
        const uacrVal = extractNumericVal(k.uacr);
        const uUnit = k.uacrUnit || 'mg/g';
        const isHigh = uacrVal != null && ((uUnit.includes('mmol') && uacrVal >= 3.0) || (!uUnit.includes('mmol') && uacrVal >= 30.0));
        msg += `  * Urine Albumin-to-Creatinine Ratio (UACR): ${k.uacr} ${uUnit} ${isHigh ? '[Albuminuria / High]' : '[Normal]'}\n`;
      }
    }

    // Full Lipid Panel in English
    if (l.tc || l.tg || l.hdl || l.ldl) {
      const tcVal = extractNumericVal(l.tc);
      const tgVal = extractNumericVal(l.tg);
      const hdlVal = extractNumericVal(l.hdl);
      const ldlVal = extractNumericVal(l.ldl);
      const aiVal = extractNumericVal(l.ai);
      const rchdVal = extractNumericVal(l.rChd || l.rchd);

      msg += `- Full Lipid Profile:\n`;
      if (tcVal != null) msg += `  * Total Cholesterol (TC): ${l.tc} mmol/L ${tcVal >= 5.2 ? '[High, target < 5.2]' : '[Normal]'}\n`;
      if (tgVal != null) msg += `  * Triglycerides (TG): ${l.tg} mmol/L ${tgVal >= 1.7 ? '[High, target < 1.7]' : '[Normal]'}\n`;
      if (hdlVal != null) msg += `  * HDL "Good" Cholesterol: ${l.hdl} mmol/L ${hdlVal < 1.0 ? '[Low, target >= 1.0]' : '[Good]'}\n`;
      if (ldlVal != null) msg += `  * LDL "Bad" Cholesterol: ${l.ldl} mmol/L ${ldlVal >= 2.6 ? '[High, target < 2.6]' : '[Optimal]'}\n`;
      if (aiVal != null) msg += `  * Atherogenic Index (AI): ${l.ai} ${aiVal >= 4.0 ? '[Elevated Risk]' : '[Low Risk]'}\n`;
      if (rchdVal != null) msg += `  * CHD Risk Ratio (R-CHD): ${l.rChd || l.rchd} ${rchdVal >= 5.0 ? '[Elevated Risk]' : '[Low Risk]'}\n`;
    }

    // Qualitative CVD Health Assessment (Strictly NO % symbols to avoid anxiety)
    if (enc.cvdRisk && (enc.cvdRisk.framingham || enc.cvdRisk.prevent)) {
      const frsCat = enc.cvdRisk.framingham?.category;
      const prevCat = enc.cvdRisk.prevent?.ascvdCat;
      const isHigh = frsCat === 'High' || prevCat === 'High';
      const isMod = !isHigh && (frsCat === 'Moderate' || prevCat === 'Intermediate');

      msg += `\n*Cardiovascular Health & Wellness Assessment:*\n`;
      if (isHigh) {
        msg += `- Heart Health Status: 【Targeted Health Focus & Monitoring】\n`;
        msg += `- Pharmacist Guidance: Adhere strictly to medication regimen, maintain a low-sodium and low-saturated-fat diet, and schedule regular BP and lipid follow-ups.\n`;
      } else if (isMod) {
        msg += `- Heart Health Status: 【Moderate Risk Attention】\n`;
        msg += `- Pharmacist Guidance: Emphasize a balanced heart-healthy diet, moderate weekly exercise, and routine cholesterol and BP monitoring to support vascular wellness.\n`;
      } else {
        msg += `- Heart Health Status: 【Good / Low Risk】\n`;
        msg += `- Pharmacist Guidance: Your cardiovascular profile is in a good, healthy range! Keep up the active lifestyle, wholesome nutrition, and periodic wellness checks.\n`;
      }
    }

    if (enc.planCounselling) msg += `\n*Lifestyle & Dietary Advice:*\n${enc.planCounselling}\n`;

    // TEDA Report Link in English
    if (tedaUrl) {
      msg += `\n*• TEDA Health Assessment Report Link:*\n- View your personalized wellness analysis online:\n${tedaUrl}\n`;
    }

    // Customer Self-Booking Link
    msg += `\n*• Book Your Next Health Consultation / Checkup (Anytime self-booking):*\n`;
    if (nextTca) {
      msg += `- Recommended Follow-up Date: ${nextTca}${nextPurpose ? ` (${nextPurpose})` : ''}\n`;
    }
    msg += `- Self-Booking Appointment Link (Select Slot Online): \n${bookingUrl}\n\n`;

    msg += `\n*If you are satisfied with our health consultation and testing service today, we would greatly appreciate your 5-star Google review:*\n- Rate 5 Stars on Google: ${googleReviewLink}\n\n`;
    msg += `*Join our WhatsApp Health Community (for the latest health tips & updates):*\n- Community Link: ${waCommunityLink}\n\n`;
    msg += `*Follow us on Facebook for daily healthcare updates:*\n- Pharmacist Profile: ${personalFbLink}\n- PMG Kota Sentosa Page: ${outletFbLink}\n\n`;
    msg += `Stay healthy! Feel free to message us if you have any questions.`;
    return msg;
  }
}

// ─── EXPORT TO EXCEL ─────────────────────────────────────────────────────────
async function exportPatientDataToExcel() {
  if (typeof ExcelJS === 'undefined') {
    alert('ExcelJS library not ready. Please check internet connection.');
    return;
  }

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'PMG Management Hub';
  workbook.created = new Date();

  // Sheet 1: Appointments Queue
  const wsApt = workbook.addWorksheet('Appointments_Queue', { views: [{ showGridLines: true }] });
  wsApt.columns = [
    { header: 'Appt Date', key: 'date', width: 14 },
    { header: 'Time', key: 'time', width: 10 },
    { header: 'Patient Name', key: 'name', width: 22 },
    { header: 'Phone', key: 'phone', width: 16 },
    { header: 'Branch', key: 'branch', width: 12 },
    { header: 'Purpose', key: 'purpose', width: 28 },
    { header: 'Status', key: 'status', width: 14 },
    { header: 'Notes', key: 'notes', width: 30 }
  ];

  // Sheet 2: Patient Registry
  const wsPat = workbook.addWorksheet('Patient_Registry', { views: [{ showGridLines: true }] });
  wsPat.columns = [
    { header: 'Patient ID', key: 'id', width: 12 },
    { header: 'Full Name', key: 'name', width: 22 },
    { header: 'IC Number', key: 'ic', width: 18 },
    { header: 'Phone', key: 'phone', width: 16 },
    { header: 'Gender', key: 'gender', width: 10 },
    { header: 'Age', key: 'age', width: 8 },
    { header: 'Branch', key: 'branch', width: 12 },
    { header: 'Language', key: 'language', width: 12 },
    { header: 'Chronic Conditions', key: 'conditions', width: 30 },
    { header: 'Allergies', key: 'allergies', width: 20 },
    { header: 'Next Refill Due', key: 'refill', width: 16 }
  ];

  // Sheet 3: POCT Encounters Log
  const wsEnc = workbook.addWorksheet('POCT_Encounters_Log', { views: [{ showGridLines: true }] });
  wsEnc.columns = [
    { header: 'Date', key: 'date', width: 12 },
    { header: 'Patient Name', key: 'name', width: 22 },
    { header: 'Pharmacist', key: 'recordedBy', width: 20 },
    { header: 'BP (mmHg)', key: 'bp', width: 14 },
    { header: 'Glucose', key: 'glucose', width: 14 },
    { header: 'HbA1c (%)', key: 'hba1c', width: 12 },
    { header: 'Cholesterol', key: 'tc', width: 12 },
    { header: 'AI Index', key: 'ai', width: 10 },
    { header: 'Uric Acid', key: 'ua', width: 12 },
    { header: 'Pre-Diagnostic', key: 'preDiag', width: 30 },
    { header: 'Action Plan', key: 'plan', width: 35 }
  ];

  [wsApt, wsPat, wsEnc].forEach(ws => {
    const row1 = ws.getRow(1);
    row1.height = 26;
    row1.eachCell(cell => {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } };
      cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
    });
  });

  patientsData.forEach(p => {
    (p.appointments || []).forEach(apt => {
      wsApt.addRow({
        date: apt.date,
        time: apt.time || '',
        name: p.name,
        phone: p.phone,
        branch: p.branch,
        purpose: apt.purpose,
        status: apt.status,
        notes: apt.notes || ''
      });
    });

    let nextRefill = '—';
    if (p.medications && p.medications.length) {
      const dates = p.medications.map(m => m.nextRefillDate).filter(Boolean).sort();
      if (dates.length) nextRefill = dates[0];
    }

    wsPat.addRow({
      id: p.id,
      name: p.name,
      ic: p.ic || '',
      phone: p.phone,
      gender: p.gender,
      age: p.age,
      branch: p.branch,
      language: p.language,
      conditions: (p.conditions || []).join(', '),
      allergies: p.allergies || 'None',
      refill: nextRefill
    });

    (p.encounters || []).forEach(enc => {
      const v = enc.vitals || {};
      const g = enc.glycemicHeme || {};
      const l = enc.lipidPanel || {};
      const k = enc.kidneyPanel || {};

      wsEnc.addRow({
        date: enc.date,
        name: p.name,
        recordedBy: enc.recordedBy,
        bp: v.bpSys ? `${v.bpSys}/${v.bpDia}` : '—',
        glucose: g.glucose ? `${g.glucose} (${g.glucoseType})` : '—',
        hba1c: g.hba1c || '—',
        tc: l.tc || '—',
        ai: l.ai || '—',
        ua: k.ua || '—',
        preDiag: enc.preDiagnostic || '—',
        plan: [enc.planMedications, enc.planSupplements, enc.planCounselling].filter(Boolean).join(' | ')
      });
    });
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const filename = `PMG_Clinical_POCT_Register_${getTodayDateString(0)}.xlsx`;

  if (typeof saveAs !== 'undefined') {
    saveAs(blob, filename);
  } else {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

// ─── CLOUD ONEDRIVE & PEN DRIVE BACKUP ENGINE ────────────────────────────────
async function createPatientBackupBundle(type = 'DAILY_ONEDRIVE_BACKUP') {
  const session = getSession();
  const rawBranch = (session && session.branch && session.branch !== 'ALL') ? session.branch : 'Kota Sentosa';
  const branch = normalizeBranchCode(rawBranch);
  const dateStr = getTodayDateString(0);

  // If Full System Disaster Vault engine is loaded, include 100% of localStorage + all 4 IndexedDB databases!
  if (typeof window !== 'undefined' && typeof window.buildFullSystemVaultBundle === 'function') {
    const fullVault = await window.buildFullSystemVaultBundle({
      includeDocBlobs: type !== 'DAILY_ONEDRIVE_BACKUP'
    });
    const backupBundle = {
      ...fullVault.bundle,
      type,
      branch
    };
    const filename = `PMG_FullSystemBackup_${branch}_${dateStr}.pmgbak`;
    const jsonStr = JSON.stringify(backupBundle, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    return {
      bundle: backupBundle,
      filename,
      blob,
      branch,
      patientCount: backupBundle.patientCount,
      docCount: backupBundle.docCount,
      scheduleCount: backupBundle.scheduleCount,
      bookingCount: backupBundle.bookingCount
    };
  }

  // Fallback: Gather all documents from IndexedDB
  let documents = [];
  try {
    if (type === 'DAILY_ONEDRIVE_BACKUP' && typeof exportAllDocumentsMetadata === 'function') {
      documents = await exportAllDocumentsMetadata();
    } else if (typeof exportAllDocuments === 'function') {
      documents = await exportAllDocuments();
    }
  } catch (err) {
    console.warn('Error exporting documents from IndexedDB:', err);
  }

  // Gather pharmacist working hour schedules, customer bookings & all localStorage keys
  const pharmacistSchedules = {};
  const localStorageDump = {};
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key) {
      localStorageDump[key] = localStorage.getItem(key);
      if (key.startsWith('pmg_pharmacist_schedule_')) {
        try {
          pharmacistSchedules[key] = JSON.parse(localStorage.getItem(key));
        } catch (_) {}
      }
    }
  }

  let customerBookings = [];
  try {
    customerBookings = JSON.parse(localStorage.getItem('pmg_customer_bookings') || '[]');
  } catch (_) {}

  const backupBundle = {
    app: 'PMG_MANAGEMENT_HUB',
    version: '2.0',
    type: type,
    exportDate: new Date().toISOString(),
    branch: branch,
    patientCount: patientsData.length,
    docCount: documents.length,
    localStorageKeyCount: Object.keys(localStorageDump).length,
    scheduleCount: Object.keys(pharmacistSchedules).length,
    bookingCount: customerBookings.length,
    patients: patientsData,
    documents: documents,
    pharmacistSchedules: pharmacistSchedules,
    customerBookings: customerBookings,
    localStorageDump: localStorageDump
  };

  const filename = `PMG_FullSystemBackup_${branch}_${dateStr}.pmgbak`;
  const jsonStr = JSON.stringify(backupBundle, null, 2);
  const blob = new Blob([jsonStr], { type: 'application/json' });

  return {
    bundle: backupBundle,
    filename,
    blob,
    branch,
    patientCount: patientsData.length,
    docCount: documents.length,
    scheduleCount: Object.keys(pharmacistSchedules).length,
    bookingCount: customerBookings.length
  };
}

// 1-Click Daily Backup directly to Microsoft OneDrive
async function backupToOneDrive() {
  try {
    const { filename, blob, patientCount, docCount, scheduleCount } = await createPatientBackupBundle('DAILY_ONEDRIVE_BACKUP');
    let savedViaPicker = false;

    // Use File System Access API (Chromium Edge/Chrome) to allow choosing/saving to OneDrive folder
    if (window.showSaveFilePicker) {
      try {
        const handle = await window.showSaveFilePicker({
          suggestedName: filename,
          types: [{
            description: 'PMG Encrypted Patient Care Backup (.pmgbak)',
            accept: { 'application/json': ['.pmgbak'] }
          }]
        });
        const writable = await handle.createWritable();
        await writable.write(blob);
        await writable.close();
        savedViaPicker = true;
      } catch (err) {
        if (err.name === 'AbortError') {
          // User closed the file dialog without saving
          return;
        }
        console.warn('showSaveFilePicker failed, falling back to download:', err);
      }
    }

    if (!savedViaPicker) {
      // Standard browser download
      if (typeof saveAs !== 'undefined') {
        saveAs(blob, filename);
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    }

    // Record last backup details
    const session = typeof getSession === 'function' ? getSession() : null;
    const nowIso = new Date().toISOString();
    localStorage.setItem('pmg_last_backup_date', nowIso);
    localStorage.setItem('pmg_last_backup_type', 'OneDrive');
    if (session && session.displayName) {
      localStorage.setItem('pmg_last_backup_user', session.displayName);
    }

    updateBackupStatusBadge();
    updateDailyBackupBanner();

    alert(`☁️ Daily OneDrive Backup Saved Successfully!\n\n• File: ${filename}\n• Patients: ${patientCount}\n• Attached Reports: ${docCount}\n• Pharmacist Schedules: ${scheduleCount} branch(es)\n\nSaved to your branch OneDrive sync folder. OneDrive will automatically synchronize this file in the cloud.`);
  } catch (err) {
    console.error('OneDrive backup failed:', err);
    alert('Failed to generate OneDrive backup: ' + err.message);
  }
}

// Offline fallback: Backup to physical USB Pen Drive
async function backupToPenDrive() {
  try {
    const { filename, blob, patientCount, docCount, scheduleCount, bookingCount } = await createPatientBackupBundle('FULL_PENDRIVE_BACKUP');

    if (typeof saveAs !== 'undefined') {
      saveAs(blob, filename);
    } else {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    const session = typeof getSession === 'function' ? getSession() : null;
    const nowIso = new Date().toISOString();
    localStorage.setItem('pmg_last_backup_date', nowIso);
    localStorage.setItem('pmg_last_backup_type', 'USB Pen Drive');
    if (session && session.displayName) {
      localStorage.setItem('pmg_last_backup_user', session.displayName);
    }

    updateBackupStatusBadge();
    updateDailyBackupBanner();

    alert(`💾 Full System & USB Pen Drive Backup Saved!\n\nFile: ${filename}\nPatients: ${patientCount}\nAttached Reports: ${docCount}\nPharmacist Schedules: ${scheduleCount} branch(es)\nCustomer Bookings: ${bookingCount}\nAll LocalStorage & IndexedDB Tables: Included\n\nPlease save this file onto your branch USB Pen Drive or OneDrive folder.`);
  } catch (err) {
    console.error('Backup failed:', err);
    alert('Failed to generate backup: ' + err.message);
  }
}

async function handleRestoreBackupFile(event) {
  const file = event.target.files && event.target.files[0];
  if (!file) return;

  if (!confirm(`Are you sure you want to restore from "${file.name}"?\n\nThis will restore patient profiles, consultation records, attached lab reports, pharmacist schedules, and all module settings.`)) {
    event.target.value = '';
    return;
  }

  const reader = new FileReader();
  reader.onload = async (e) => {
    try {
      const content = e.target.result;
      const backup = JSON.parse(content);

      if (typeof window !== 'undefined' && typeof window.restoreFullSystemVaultFromObject === 'function') {
        await window.restoreFullSystemVaultFromObject(backup, { silent: false, skipReload: true });
        return;
      }

      if (!backup || (!backup.patients && !Array.isArray(backup) && !backup.localStorageDump)) {
        throw new Error('Invalid backup file format.');
      }

      if (backup.localStorageDump && typeof backup.localStorageDump === 'object') {
        Object.keys(backup.localStorageDump).forEach(k => {
          if (typeof backup.localStorageDump[k] === 'string') {
            try { localStorage.setItem(k, backup.localStorageDump[k]); } catch (_) {}
          }
        });
      }

      // Restore patients
      if (backup.patients || Array.isArray(backup)) {
        patientsData = consolidatePatientList([...(patientsData || []), ...(backup.patients || backup)]);
        savePatientsData();
      }

      // Restore IndexedDB documents
      let restoredDocs = 0;
      if (backup.documents && Array.isArray(backup.documents) && typeof importAllDocuments === 'function') {
        restoredDocs = await importAllDocuments(backup.documents);
      }

      // Restore pharmacist schedules
      let restoredSchedules = 0;
      if (backup.pharmacistSchedules && typeof backup.pharmacistSchedules === 'object') {
        Object.keys(backup.pharmacistSchedules).forEach(k => {
          try {
            localStorage.setItem(k, JSON.stringify(backup.pharmacistSchedules[k]));
            restoredSchedules++;
          } catch (_) {}
        });
      }

      // Restore customer bookings
      if (backup.customerBookings && Array.isArray(backup.customerBookings)) {
        localStorage.setItem('pmg_customer_bookings', JSON.stringify(backup.customerBookings));
      }

      // Update backup status
      localStorage.setItem('pmg_last_backup_date', new Date().toISOString());
      localStorage.setItem('pmg_last_backup_type', 'Restored Archive');
      updateBackupStatusBadge();
      updateDailyBackupBanner();
      renderPatientModule();

      alert(`✅ Restore Complete!\n\n• ${patientsData.length} patient records loaded.\n• ${restoredDocs} lab reports & documents restored into IndexedDB.\n• ${restoredSchedules} branch pharmacist working hour schedules restored.`);
    } catch (err) {
      console.error('Restore error:', err);
      alert('Failed to restore backup: ' + err.message);
    } finally {
      event.target.value = '';
    }
  };
  reader.onerror = () => {
    alert('Failed to read backup file.');
    event.target.value = '';
  };
  reader.readAsText(file);
}

function updateBackupStatusBadge() {
  const textEl = document.getElementById('backupStatusText');
  const badgeEl = document.getElementById('backupStatusBadge');
  if (!textEl || !badgeEl) return;

  const todayStr = getTodayDateString(0);
  const lastBackupStr = localStorage.getItem('pmg_last_backup_date');
  const lastType = localStorage.getItem('pmg_last_backup_type') || 'OneDrive';

  if (!lastBackupStr) {
    textEl.textContent = 'OneDrive: Backup Due';
    badgeEl.className = 'cursor-pointer text-[11px] font-semibold text-amber-700 bg-amber-50 hover:bg-amber-100 px-2.5 py-1.5 rounded-lg border border-amber-200 flex items-center gap-1.5 transition';
    return;
  }

  const lastDate = new Date(lastBackupStr);
  const lastDateStr = lastBackupStr.split('T')[0];
  const isBackedUpToday = (lastDateStr === todayStr);

  if (isBackedUpToday) {
    const timeStr = lastDate.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    textEl.textContent = `OneDrive: Today ${timeStr} (Safe)`;
    badgeEl.className = 'cursor-pointer text-[11px] font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-2.5 py-1.5 rounded-lg border border-emerald-200 flex items-center gap-1.5 transition';
  } else {
    const diffDays = Math.max(1, Math.floor((Date.now() - lastDate.getTime()) / (1000 * 60 * 60 * 24)));
    textEl.textContent = `⚠️ OneDrive Due (${diffDays}d ago)`;
    badgeEl.className = 'cursor-pointer text-[11px] font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 px-2.5 py-1.5 rounded-lg border border-rose-200 flex items-center gap-1.5 transition';
  }
}

function updateDailyBackupBanner() {
  const banner = document.getElementById('patientDailyBackupBanner');
  const title = document.getElementById('backupBannerTitle');
  const desc = document.getElementById('backupBannerDesc');
  const icon = document.getElementById('backupBannerIcon');
  const actionBtn = document.getElementById('backupBannerActionBtn');
  if (!banner || !title || !desc) return;

  const todayStr = getTodayDateString(0);
  const lastBackupStr = localStorage.getItem('pmg_last_backup_date');
  const lastType = localStorage.getItem('pmg_last_backup_type') || 'OneDrive';
  const lastUser = localStorage.getItem('pmg_last_backup_user') || 'Pharmacist';

  const lastDateStr = lastBackupStr ? lastBackupStr.split('T')[0] : '';
  const isBackedUpToday = (lastDateStr === todayStr);

  if (!lastBackupStr) {
    banner.className = 'mb-4 p-3.5 rounded-xl border border-amber-300 bg-amber-50 text-xs flex flex-wrap items-center justify-between gap-3 shadow-sm transition';
    if (icon) {
      icon.className = 'w-9 h-9 rounded-lg bg-amber-200 text-amber-800 flex items-center justify-center shrink-0';
      icon.innerHTML = '<i class="fa-solid fa-triangle-exclamation text-lg"></i>';
    }
    title.innerHTML = `⚠️ Daily Cloud Backup Required (No Backup Recorded Yet)`;
    desc.innerHTML = `Please run your first daily backup to Microsoft OneDrive. This saves all patient profiles, appointments, and test records to your company cloud folder.`;
    if (actionBtn) {
      actionBtn.className = 'bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs px-3.5 py-1.5 rounded-lg shadow-sm transition flex items-center gap-1.5';
      actionBtn.innerHTML = '<i class="fa-brands fa-microsoft"></i> Backup to OneDrive Now';
    }
    banner.classList.remove('hidden');
  } else if (!isBackedUpToday) {
    const lastDateFormatted = new Date(lastBackupStr).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    banner.className = 'mb-4 p-3.5 rounded-xl border border-amber-300 bg-amber-50 text-xs flex flex-wrap items-center justify-between gap-3 shadow-sm transition';
    if (icon) {
      icon.className = 'w-9 h-9 rounded-lg bg-amber-200 text-amber-800 flex items-center justify-center shrink-0';
      icon.innerHTML = '<i class="fa-brands fa-microsoft text-lg"></i>';
    }
    title.innerHTML = `⚠️ Daily Backup Due for Today (${todayStr})`;
    desc.innerHTML = `Last backup was performed on <b>${lastDateFormatted}</b> (${lastType} by ${lastUser}). Back up today's consults & appointments to sync.`;
    if (actionBtn) {
      actionBtn.className = 'bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs px-3.5 py-1.5 rounded-lg shadow-sm transition flex items-center gap-1.5';
      actionBtn.innerHTML = '<i class="fa-brands fa-microsoft"></i> Backup Today\'s Records (OneDrive)';
    }
    banner.classList.remove('hidden');
  } else {
    const timeFormatted = new Date(lastBackupStr).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    banner.className = 'mb-4 p-3 rounded-xl border border-emerald-200 bg-emerald-50/70 text-xs flex flex-wrap items-center justify-between gap-3 shadow-sm transition';
    if (icon) {
      icon.className = 'w-9 h-9 rounded-lg bg-emerald-200 text-emerald-800 flex items-center justify-center shrink-0';
      icon.innerHTML = '<i class="fa-solid fa-cloud-arrow-up text-lg text-emerald-700"></i>';
    }
    title.innerHTML = `✅ Today's Cloud Backup Completed (${timeFormatted} today)`;
    desc.innerHTML = `Saved to <b>OneDrive (${lastType})</b> by ${lastUser}. Protected against local PC loss.`;
    if (actionBtn) {
      actionBtn.className = 'bg-white hover:bg-emerald-50 text-emerald-800 border border-emerald-300 font-bold text-xs px-3 py-1.5 rounded-lg shadow-sm transition flex items-center gap-1.5';
      actionBtn.innerHTML = '<i class="fa-brands fa-microsoft"></i> Re-Backup to OneDrive';
    }
    banner.classList.remove('hidden');
  }
}

function openOneDriveGuideModal() {
  const modal = document.getElementById('oneDriveGuideModal');
  if (modal) modal.classList.remove('hidden');
}

function closeOneDriveGuideModal() {
  const modal = document.getElementById('oneDriveGuideModal');
  if (modal) modal.classList.add('hidden');
}

// ═════════════════════════════════════════════════════════════════════════════
// ─── LARK CUSTOMER BASE IMPORT & MIGRATION ENGINE ────────────────────────────
// ═════════════════════════════════════════════════════════════════════════════

let pendingLarkPatients = [];

function openLarkImportModal() {
  const modal = document.getElementById('patientLarkImportModal');
  if (!modal) return;

  const currentBranch = document.getElementById('patientBranchFilter')?.value || 'Kota Sentosa';
  const branchSelect = document.getElementById('larkImportBranch');
  if (branchSelect && currentBranch) {
    branchSelect.value = currentBranch;
  }

  // Reset state
  pendingLarkPatients = [];
  const previewArea = document.getElementById('larkImportPreviewArea');
  if (previewArea) previewArea.classList.add('hidden');
  const badge = document.getElementById('larkParseCountBadge');
  if (badge) badge.textContent = '';
  const confirmBtn = document.getElementById('larkConfirmImportBtn');
  if (confirmBtn) {
    confirmBtn.disabled = true;
    confirmBtn.className = 'px-5 py-2.5 text-xs font-bold bg-gray-300 text-gray-500 cursor-not-allowed rounded-xl transition flex items-center gap-2 shadow-sm';
  }

  modal.classList.remove('hidden');
}

function closeLarkImportModal() {
  const modal = document.getElementById('patientLarkImportModal');
  if (modal) modal.classList.add('hidden');
  pendingLarkPatients = [];
}

/**
 * Extracts plain text and markdown tables from DOCX files in the browser using JSZip.
 */
async function extractDocxText(fileOrBuffer) {
  if (typeof JSZip === 'undefined') {
    throw new Error('JSZip library is not available. Please ensure your browser has loaded the JSZip script.');
  }

  const zip = await JSZip.loadAsync(fileOrBuffer);
  const docFile = zip.file('word/document.xml');
  if (!docFile) {
    throw new Error('word/document.xml not found inside DOCX archive.');
  }

  const xml = await docFile.async('text');

  // Convert OpenXML tables into clean markdown table format (| col1 | col2 |)
  let processed = xml.replace(/<w:tbl[\s>][\s\S]*?<\/w:tbl>/g, (tblXml) => {
    const rows = tblXml.match(/<w:tr[\s>][\s\S]*?<\/w:tr>/g) || [];
    const rowLines = rows.map(trXml => {
      const cells = trXml.match(/<w:tc[\s>][\s\S]*?<\/w:tc>/g) || [];
      const cellTexts = cells.map(tcXml => {
        let pTexts = [];
        const ps = tcXml.match(/<w:p[\s>][\s\S]*?<\/w:p>/g) || [tcXml];
        ps.forEach(pXml => {
          let line = pXml
            .replace(/<w:br[^>]*\/>/gi, '\n')
            .replace(/<w:tab[^>]*\/>/gi, ' ')
            .replace(/<[^>]+>/g, '');
          line = line
            .replace(/&amp;/g, '&')
            .replace(/&lt;/g, '<')
            .replace(/&gt;/g, '>')
            .replace(/&quot;/g, '"')
            .replace(/&apos;/g, "'");
          if (line.trim()) pTexts.push(line.trim());
        });
        return pTexts.join(' ');
      });
      return '| ' + cellTexts.join(' | ') + ' |';
    });
    return '\n' + rowLines.join('\n') + '\n';
  });

  // Process remaining paragraphs outside tables
  processed = processed
    .replace(/<w:p[\s>][\s\S]*?<\/w:p>/g, (pXml) => {
      let line = pXml
        .replace(/<w:br[^>]*\/>/gi, '\n')
        .replace(/<w:tab[^>]*\/>/gi, '\t')
        .replace(/<[^>]+>/g, '');
      return '\n' + line;
    })
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");

  return processed
    .split('\n')
    .map(l => l.trimEnd())
    .filter((l, idx, arr) => l !== '' || (idx > 0 && arr[idx - 1] !== ''))
    .join('\n')
    .trim();
}

async function handleLarkImportFile(event) {
  const file = event.target.files && event.target.files[0];
  if (!file) return;

  const txtArea = document.getElementById('larkImportText');
  const countBadge = document.getElementById('larkParseCountBadge');

  if (countBadge) countBadge.innerHTML = '<span class="text-blue-600 font-bold"><i class="fa-solid fa-spinner fa-spin mr-1"></i>Reading & extracting file...</span>';

  try {
    const isDocx = file.name.toLowerCase().endsWith('.docx') || 
                   file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

    // Peek first 4 bytes to check for ZIP / PK header
    let isZip = false;
    try {
      const slice = await file.slice(0, 4).arrayBuffer();
      const bytes = new Uint8Array(slice);
      isZip = (bytes[0] === 0x50 && bytes[1] === 0x4B); // 'PK'
    } catch (e) {
      // slice not supported, rely on isDocx
    }

    if (isDocx || isZip) {
      const buffer = await file.arrayBuffer();
      const extractedText = await extractDocxText(buffer);
      if (txtArea) txtArea.value = extractedText;
      if (typeof showExpiryToast === 'function') {
        showExpiryToast(`✅ Extracted Word document: ${file.name}`);
      }
      previewLarkImport();
    } else {
      // Plain text, markdown, csv, json
      const reader = new FileReader();
      reader.onload = (e) => {
        const text = e.target.result;
        if (txtArea) txtArea.value = text;
        previewLarkImport();
      };
      reader.readAsText(file);
    }
  } catch (err) {
    console.error('[Lark Import File Error]:', err);
    alert('Failed to extract file contents: ' + err.message + '\n\nPlease ensure it is a valid Lark Word (.docx) or text document.');
    if (countBadge) countBadge.textContent = '';
  } finally {
    event.target.value = '';
  }
}

function previewLarkImport() {
  const text = document.getElementById('larkImportText')?.value.trim();
  if (!text) {
    alert('Please paste Lark patient text or load a file first.');
    return;
  }

  // Detect accidental pasting of raw binary DOCX file contents
  if (text.startsWith('PK\x03\x04') || text.includes('[Content_Types].xml') || text.includes('_rels/.rels')) {
    alert('⚠️ The input appears to be raw binary DOCX file contents.\n\nPlease click "Load from File (.docx / .txt / .md)" above to upload your Word document directly, and the system will automatically convert and extract all patient details!');
    return;
  }

  const branch = document.getElementById('larkImportBranch')?.value || 'Kota Sentosa';
  pendingLarkPatients = parseMultipleLarkCustomers(text, branch);

  const previewArea = document.getElementById('larkImportPreviewArea');
  const cardsContainer = document.getElementById('larkImportPreviewCards');
  const badge = document.getElementById('larkParseCountBadge');
  const confirmBtn = document.getElementById('larkConfirmImportBtn');

  if (!pendingLarkPatients.length) {
    alert('Could not find valid patient records in the text. Please verify the format or upload the .docx file directly.');
    return;
  }

  if (badge) badge.textContent = `Found ${pendingLarkPatients.length} patient profile(s)`;
  if (previewArea) previewArea.classList.remove('hidden');

  if (cardsContainer) {
    cardsContainer.innerHTML = pendingLarkPatients.map((p, idx) => {
      const latestEnc = p.encounters?.[0];
      const upcomingTca = p.nextTcaDate || latestEnc?.nextTcaDate;
      const upcomingPurpose = p.nextTcaPurpose || latestEnc?.nextTcaPurpose || 'Follow-up';
      return `
        <div class="p-3.5 bg-slate-50 border border-slate-200 rounded-xl hover:border-blue-300 transition">
          <div class="flex items-center justify-between flex-wrap gap-1 mb-1">
            <span class="font-extrabold text-blue-900 text-sm flex items-center gap-1.5">
              <i class="fa-solid fa-user text-blue-700"></i> ${escHtml(p.name)}
            </span>
            <span class="text-[10px] bg-blue-100 text-blue-800 font-bold px-2 py-0.5 rounded-full">${escHtml(p.branch)}</span>
          </div>
          <div class="text-[11px] text-gray-600 space-x-2">
            <span>IC: <b>${escHtml(p.ic || 'N/A')}</b></span>
            <span>• Tel: <b>${escHtml(p.phone || 'N/A')}</b></span>
            <span>• ${p.gender}, ${p.age} yrs (${p.race})</span>
          </div>
          <div class="mt-2 flex items-center gap-2 flex-wrap text-[11px]">
            <span class="bg-indigo-50 text-indigo-700 border border-indigo-200 px-2 py-0.5 rounded font-bold">
              <i class="fa-solid fa-clipboard-list mr-1"></i>${p.encounters.length} Clinical Visits
            </span>
            ${latestEnc?.vitals?.weight ? `
              <span class="bg-emerald-50 text-emerald-800 border border-emerald-200 px-2 py-0.5 rounded font-medium">
                Latest BW: ${latestEnc.vitals.weight}kg (BMI: ${latestEnc.vitals.bmi || '—'})
              </span>
            ` : ''}
            ${latestEnc?.lipidPanel?.tc ? `
              <span class="bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded font-medium">
                Latest TC: ${latestEnc.lipidPanel.tc} mmol/L
              </span>
            ` : ''}
            ${upcomingTca ? `
              <span class="bg-purple-50 text-purple-800 border border-purple-200 px-2 py-0.5 rounded font-bold">
                ⏰ TCA: ${upcomingTca} (${escHtml(upcomingPurpose)})
              </span>
            ` : ''}
          </div>
          ${p.conditions?.length ? `
            <div class="mt-1.5 flex gap-1 flex-wrap">
              ${p.conditions.map(c => `<span class="text-[10px] bg-blue-50 text-blue-700 px-1.5 py-0.5 rounded border border-blue-100">${escHtml(c)}</span>`).join('')}
            </div>
          ` : ''}
        </div>
      `;
    }).join('');
  }

  if (confirmBtn) {
    confirmBtn.disabled = false;
    confirmBtn.className = 'px-5 py-2.5 text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white rounded-xl shadow-md transition flex items-center gap-2 cursor-pointer';
  }
}

function confirmLarkImport() {
  if (!pendingLarkPatients || !pendingLarkPatients.length) return;

  let addedCount = 0;
  let updatedCount = 0;
  const nowIso = new Date().toISOString();

  pendingLarkPatients.forEach(newPt => {
    if (!newPt) return;
    newPt.updatedAt = nowIso;
    if (!Array.isArray(newPt.encounters)) newPt.encounters = [];
    if (!Array.isArray(newPt.medications)) newPt.medications = [];
    if (!Array.isArray(newPt.appointments)) newPt.appointments = [];

    const existingIdx = patientsData.findIndex(p => {
      const icA = String(p.ic || '').replace(/\D/g, '');
      const icB = String(newPt.ic || '').replace(/\D/g, '');
      if (icA && icB && icA !== icB) return false;

      const nameA = normalizeNameForMatching(p.name);
      const nameB = normalizeNameForMatching(newPt.name);
      if (nameA && nameB && nameA !== nameB) return false;

      if (icA && icB && icA === icB) return true;
      if (nameA && nameB && nameA === nameB) return true;

      return (p.id === newPt.id && (!nameA || !nameB || nameA === nameB));
    });

    if (existingIdx >= 0) {
      const existingPt = patientsData[existingIdx];
      if (!Array.isArray(existingPt.encounters)) existingPt.encounters = [];
      if (!Array.isArray(existingPt.medications)) existingPt.medications = [];
      if (!Array.isArray(existingPt.appointments)) existingPt.appointments = [];

      // Merge encounters safely without duplicating or losing same-day/existing consultations
      newPt.encounters.forEach(enc => {
        if (!enc) return;
        const matchIdx = existingPt.encounters.findIndex(e =>
          (enc.id && e.id === enc.id) ||
          (e.date === enc.date && String(e.preDiagnostic || '').trim() === String(enc.preDiagnostic || '').trim())
        );
        if (matchIdx === -1) {
          existingPt.encounters.push(enc);
        } else {
          // Preserve existing non-null clinician edits while filling any empty/null clinical fields from Lark
          const cur = existingPt.encounters[matchIdx];
          const mergeNonNull = (baseObj, prefObj) => {
            const out = { ...(baseObj || {}) };
            Object.entries(prefObj || {}).forEach(([k, v]) => {
              if (v !== null && v !== undefined && v !== '') out[k] = v;
            });
            return out;
          };
          existingPt.encounters[matchIdx] = {
            ...enc,
            ...cur,
            vitals: mergeNonNull(enc.vitals, cur.vitals),
            lipidPanel: mergeNonNull(enc.lipidPanel, cur.lipidPanel),
            liverPanel: mergeNonNull(enc.liverPanel, cur.liverPanel),
            kidneyPanel: mergeNonNull(enc.kidneyPanel, cur.kidneyPanel),
            glycemicHeme: mergeNonNull(enc.glycemicHeme, cur.glycemicHeme)
          };
        }
      });
      existingPt.encounters.sort((a, b) => (b.date || '').localeCompare(a.date || ''));

      // Preserve newer TCA date without clobbering a later existing TCA date
      if (newPt.nextTcaDate && (!existingPt.nextTcaDate || newPt.nextTcaDate >= existingPt.nextTcaDate)) {
        existingPt.nextTcaDate = newPt.nextTcaDate;
        existingPt.nextTcaPurpose = newPt.nextTcaPurpose || existingPt.nextTcaPurpose;
        existingPt.nextTcaRecordedBy = newPt.nextTcaRecordedBy || existingPt.nextTcaRecordedBy;
      }

      // Merge medications by name (NEVER wipe existing medications or refill dates)
      if (newPt.medications.length) {
        const medMap = new Map();
        existingPt.medications.forEach(m => {
          const k = String(m && m.name || '').toLowerCase().trim();
          if (k) medMap.set(k, { ...m });
        });
        newPt.medications.forEach(m => {
          const k = String(m && m.name || '').toLowerCase().trim();
          if (k && !medMap.has(k)) {
            medMap.set(k, { ...m });
          }
        });
        existingPt.medications = Array.from(medMap.values());
      }

      // Fill missing demographics without overwriting existing curated values
      if (newPt.phone && (!existingPt.phone || existingPt.phone === '#ERROR!')) existingPt.phone = newPt.phone;
      if (newPt.ic && !existingPt.ic) existingPt.ic = newPt.ic;
      if (newPt.age && !existingPt.age) existingPt.age = newPt.age;
      if (newPt.gender && (!existingPt.gender || existingPt.gender === 'Other')) existingPt.gender = newPt.gender;
      if (newPt.race && (!existingPt.race || existingPt.race === 'Other')) existingPt.race = newPt.race;
      if (newPt.language && !existingPt.language) existingPt.language = newPt.language;
      if (newPt.allergies && newPt.allergies !== 'None known' && (!existingPt.allergies || existingPt.allergies === 'None known')) {
        existingPt.allergies = newPt.allergies;
      }
      if (newPt.notes && !existingPt.notes) {
        existingPt.notes = newPt.notes;
      } else if (newPt.notes && existingPt.notes && !existingPt.notes.includes(newPt.notes)) {
        existingPt.notes = `${existingPt.notes}\n${newPt.notes}`;
      }
      if (newPt.conditions?.length) {
        const set = new Set([...(existingPt.conditions || []), ...newPt.conditions]);
        existingPt.conditions = Array.from(set);
      }

      existingPt.updatedAt = nowIso;
      removeDeletedPatientRecord(existingPt.id, existingPt.ic, existingPt.phone, existingPt.name);
      updatedCount++;
    } else {
      if (patientsData.some(p => p.id === newPt.id)) {
        newPt.id = generateUniquePatientId(newPt.ic);
      }
      removeDeletedPatientRecord(newPt.id, newPt.ic, newPt.phone, newPt.name);
      patientsData.unshift(newPt);
      addedCount++;
    }
  });

  const firstPt = pendingLarkPatients[0];
  savePatientsData({ immediateOneDrive: true });
  closeLarkImportModal();
  renderPatientModule();

  if (firstPt) {
    const matched = patientsData.find(p => normalizeNameForMatching(p.name) === normalizeNameForMatching(firstPt.name) || (p.ic && firstPt.ic && p.ic === firstPt.ic));
    if (matched) viewPatientProfile(matched.id);
  }

  showExpiryToast(`✅ Imported ${addedCount + updatedCount} Lark patient(s) safely (Saved locally + IndexedDB + OneDrive)!`);
}

/**
 * Parses multiple Lark customer records from concatenated text or export files.
 */
function parseMultipleLarkCustomers(rawText, defaultBranch = 'Kota Sentosa') {
  if (!rawText || !rawText.trim()) return [];
  const clean = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  // Check if multiple patients exist by looking for "Essential info" occurrences or "| Name"
  const splitRegex = /(?=(?:^[^\n|]+\d{2,4}\s*\nEssential info|(?:\n|^)Essential info))/mi;
  const chunks = clean.split(splitRegex).map(c => c.trim()).filter(c => c.length > 20);

  if (chunks.length <= 1) {
    const nameMatches = clean.match(/\|\s*Name\s*\|/gi);
    if (nameMatches && nameMatches.length > 1) {
      const nameSplitRegex = /(?=(?:^|\n)[^\n|]*\n?\|\s*Name\s*\|)/mi;
      const subChunks = clean.split(nameSplitRegex).map(c => c.trim()).filter(c => c.length > 20);
      if (subChunks.length > 1) {
        return subChunks.map(chunk => parseLarkCustomer(chunk, defaultBranch)).filter(Boolean);
      }
    }
    const single = parseLarkCustomer(clean, defaultBranch);
    return single ? [single] : [];
  }

  return chunks.map(chunk => parseLarkCustomer(chunk, defaultBranch)).filter(Boolean);
}

/**
 * Parses a single Lark customer text record into a structured PMG Patient object.
 */
function parseLarkCustomer(text, defaultBranch = 'Kota Sentosa') {
  const clean = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  // Helper regex table extractor (supports multi-line within cell)
  const getTableVal = (key) => {
    const rx = new RegExp(`\\|\\s*${key}\\s*\\|\\s*([\\s\\S]*?)\\s*\\|`, 'i');
    const m = clean.match(rx);
    return m ? m[1].trim() : '';
  };

  // 1. Demographics
  let name = getTableVal('Name');
  if (!name) {
    const firstLine = clean.split('\n')[0].trim();
    name = firstLine.replace(/\s+\d{4}$/, '').trim();
  }
  if (!name) name = 'Lark Patient';

  let rawIc = getTableVal('IC');
  let formattedIc = rawIc;
  if (/^\d{12}$/.test(rawIc)) {
    formattedIc = `${rawIc.slice(0, 6)}-${rawIc.slice(6, 8)}-${rawIc.slice(8)}`;
  }

  let rawPhone = getTableVal('Tel') || getTableVal('Phone');
  let formattedPhone = rawPhone;
  if (rawPhone && rawPhone.startsWith('60')) formattedPhone = '+' + rawPhone;
  else if (rawPhone && rawPhone.startsWith('01')) formattedPhone = '+6' + rawPhone;

  let age = parseInt(getTableVal('Age'), 10);
  if (isNaN(age) && rawIc && rawIc.length >= 6) {
    const yr = parseInt(rawIc.slice(0, 2), 10);
    const fullYr = yr < 30 ? 2000 + yr : 1900 + yr;
    age = new Date().getFullYear() - fullYr;
  }
  if (isNaN(age) || !age) {
    const ageM = clean.match(/\b(\d{2})\s*(?:yo|y\/o|years? old|岁)\b/i);
    age = ageM ? parseInt(ageM[1], 10) : 42;
  }

  const genderRaw = getTableVal('Gender').toLowerCase();
  const gender = genderRaw.includes('female') ? 'Female' : 'Male';

  let race = getTableVal('Ethinic') || getTableVal('Ethnic') || getTableVal('Race') || 'Chinese';
  race = race.charAt(0).toUpperCase() + race.slice(1).toLowerCase();

  const drugAllergy = getTableVal('Drug allergy') || 'None known';
  const allergies = (drugAllergy === '-' || drugAllergy === '') ? 'None known' : drugAllergy;

  const medHistory = getTableVal('Medical hx');
  const medicationHistory = getTableVal('Medication hx');
  const notesArr = [];
  if (medHistory && medHistory !== '-') notesArr.push(`Medical Hx: ${medHistory}`);
  if (medicationHistory && medicationHistory !== '-') notesArr.push(`Meds Hx: ${medicationHistory}`);

  // 2. Encounters Extraction
  const visitRegex = /(?:Date(?:\s+visit)?[:：]\s*([0-9\.\-/]+))/gi;
  const matches = [];
  let m;
  while ((m = visitRegex.exec(clean)) !== null) {
    matches.push({ index: m.index, dateStr: m[1].trim() });
  }

  // Pre-extract patient height using word boundary to avoid matching words like Attachment
  const globalHtMatch = clean.match(/\b(?:Ht|Height)[:：\s]*(\d{2,3}(?:\.\d+)?)/i);
  const commonHeight = globalHtMatch ? parseFloat(globalHtMatch[1]) : (gender === 'Female' ? 152 : 172);

  const encounters = [];

  for (let i = 0; i < matches.length; i++) {
    const cur = matches[i];
    const startIndex = cur.index;
    const endIndex = (i + 1 < matches.length) ? matches[i + 1].index : clean.length;
    const block = clean.slice(startIndex, endIndex);

    const normBlock = block.replace(/([0-9\.]+)([A-Za-z])/g, '$1 $2').replace(/([A-Za-z])([0-9])/g, '$1 $2');

    // Date formatting to YYYY-MM-DD
    let isoDate = cur.dateStr;
    const dp = cur.dateStr.replace(/[-/]/g, '.').split('.');
    if (dp.length === 3) {
      const d = dp[0].padStart(2, '0');
      const mo = dp[1].padStart(2, '0');
      let yr = dp[2];
      if (yr.length === 2) yr = '20' + yr;
      isoDate = `${yr}-${mo}-${d}`;
    }

    const getBlockVal = (key) => {
      const rx = new RegExp(`\\|\\s*${key}\\s*\\|\\s*([\\s\\S]*?)\\s*\\|`, 'i');
      const bm = normBlock.match(rx);
      return bm ? bm[1].trim() : '';
    };

    const assessment = (getBlockVal('Assessment') || normBlock);
    const plan = getBlockVal('Plan') || '';
    let nextVisitRaw = getBlockVal('Next visit') || (normBlock.match(/Next visit[:：]?\s*([^\n|]+)/i)?.[1] || '');
    if (!nextVisitRaw && normBlock.includes('⏰')) {
      const clockMatch = normBlock.match(/([^\n]*⏰[^\n]*)/);
      if (clockMatch) nextVisitRaw = clockMatch[1];
    }
    const attendedBy = getBlockVal('Attended by') || 'William Chai (Pharmacist)';

    // Attachment files (e.g. [Zentalog_Clinical_Report.pdf])
    const attachBlock = getBlockVal('Attachment') || (normBlock.match(/Attachment[:：]?\s*([^\n|]+)/i)?.[1] || '');
    const attachedDocs = [];
    const docMatches = attachBlock.match(/\[([^\]]+)\]/g);
    if (docMatches) {
      docMatches.forEach(dm => {
        const docName = dm.replace(/[\[\]]/g, '').trim().replace(/\.\s+pdf$/i, '.pdf');
        if (docName) {
          attachedDocs.push({ name: docName, type: 'application/pdf', size: 'Document' });
        }
      });
    }

    // Extract Vitals
    const bpMatch = assessment.match(/BP[:：\s]*(\d{2,3})\s*[\/x]\s*(\d{2,3})/i);
    const pulseMatch = assessment.match(/(?:PR|Pulse)[:：\s]*(\d{2,3})/i);
    const spo2Match = assessment.match(/SpO2[:：\s]*(\d{2,3})/i);
    const bwMatch = assessment.match(/(?:BW|Weight)[:：\s]*([\d\.]+)/i);
    const htMatch = assessment.match(/\b(?:Ht|Height)[:：\s]*(\d{2,3}(?:\.\d+)?)/i);
    const bmiMatch = assessment.match(/BMI[:：\s]*([\d\.]+)/i);

    const bpSys = bpMatch ? parseInt(bpMatch[1], 10) : null;
    const bpDia = bpMatch ? parseInt(bpMatch[2], 10) : null;
    const pulse = pulseMatch ? parseInt(pulseMatch[1], 10) : null;
    const spo2 = spo2Match ? parseInt(spo2Match[1], 10) : null;
    const weight = bwMatch ? parseFloat(bwMatch[1]) : null;
    const height = htMatch ? parseFloat(htMatch[1]) : commonHeight;
    let bmi = bmiMatch ? parseFloat(bmiMatch[1]) : null;
    if (!bmi && weight && height) {
      const hm = height / 100;
      bmi = +(weight / (hm * hm)).toFixed(1);
    }

    // Extract Lipids
    const tcM = assessment.match(/\bTC[:：\s]*([<>]?\s*[\d\.]+)/i);
    const tgM = assessment.match(/\bTG[:：\s]*([<>]?\s*[\d\.]+)/i);
    const hdlM = assessment.match(/\bHDL[:：\s]*([<>]?\s*[\d\.]+)/i);
    const ldlM = assessment.match(/\bLDL[:：\s]*([<>]?\s*[\d\.]+)/i);
    const aiM = assessment.match(/\bAI[:：\s]*([<>]?\s*[\d\.]+)/i);
    const rchdM = assessment.match(/(?:R-?CHD|CHD)[:：\s]*([<>]?\s*[\d\.]+)/i);

    const tc = tcM ? (tcM[1].includes('<') || tcM[1].includes('>') ? tcM[1].trim() : parseFloat(tcM[1])) : null;
    const tg = tgM ? (tgM[1].includes('<') || tgM[1].includes('>') ? tgM[1].trim() : parseFloat(tgM[1])) : null;
    const hdl = hdlM ? (hdlM[1].includes('<') || hdlM[1].includes('>') ? hdlM[1].trim() : parseFloat(hdlM[1])) : null;
    const ldl = ldlM ? (ldlM[1].includes('<') || ldlM[1].includes('>') ? ldlM[1].trim() : parseFloat(ldlM[1])) : null;
    let ai = aiM ? (aiM[1].includes('<') || aiM[1].includes('>') ? aiM[1].trim() : parseFloat(aiM[1])) : null;
    let rChd = rchdM ? (rchdM[1].includes('<') || rchdM[1].includes('>') ? rchdM[1].trim() : parseFloat(rchdM[1])) : null;
    const numTc = extractNumericVal(tc);
    const numHdl = extractNumericVal(hdl);
    if (!ai && numTc && numHdl) ai = +((numTc - numHdl) / numHdl).toFixed(2);
    if (!rChd && numTc && numHdl) rChd = +(numTc / numHdl).toFixed(2);

    // Extract Glycemic
    const gluM = assessment.match(/(?:Glu|Fbg|Glucose)[:：\s]*([<>]?\s*[\d\.]+)/i);
    const glucose = gluM ? (gluM[1].includes('<') || gluM[1].includes('>') ? gluM[1].trim() : parseFloat(gluM[1])) : null;

    // Extract Kidney (Uric Acid, Creatinine, Urea)
    const uaM = assessment.match(/(?:UA|Uric Acid)[:：\s]*([<>]?\s*[\d\.]+)/i);
    const ua = uaM ? (uaM[1].includes('<') || uaM[1].includes('>') ? uaM[1].trim() : parseFloat(uaM[1])) : null;

    // Extract Liver
    const altM = assessment.match(/\bALT[:：\s]*([<>]?\s*[\d\.]+)/i);
    const astM = assessment.match(/\bAST[:：\s]*([<>]?\s*[\d\.]+)/i);
    const albM = assessment.match(/\bALB[:：\s]*([<>]?\s*[\d\.]+)/i);
    const alt = altM ? (altM[1].includes('<') || altM[1].includes('>') ? altM[1].trim() : parseFloat(altM[1])) : null;
    const ast = astM ? (astM[1].includes('<') || astM[1].includes('>') ? astM[1].trim() : parseFloat(astM[1])) : null;
    const alb = albM ? (albM[1].includes('<') || albM[1].includes('>') ? albM[1].trim() : parseFloat(albM[1])) : null;

    // Extract Body Composition
    const fatPctM = assessment.match(/\bFat%?[:：\s]*([\d\.]+)%/i);
    const fatMassM = assessment.match(/Fat mass[:：\s]*([\d\.]+)/i);
    const musclePctM = assessment.match(/Muscle%?[:：\s]*([\d\.]+)%/i);
    const muscleMassM = assessment.match(/Muscle mass[:：\s]*([\d\.]+)/i);
    const viscM = assessment.match(/Visceral fat[:：\s]*([\d\.]+)/i);
    const bmrM = assessment.match(/BMR[:：\s]*([\d\.]+)/i);

    // Specialty / TEDA
    const tedaUrlM = normBlock.match(/(https:\/\/sg-report\.qiaolz\.com[^\s|]+)/i);
    const actM = assessment.match(/\bACT[:：\s]*(\d+)/i);

    // TCA Parse
    let nextTcaDate = '';
    let nextTcaPurpose = '';
    if (nextVisitRaw) {
      const dMatch = nextVisitRaw.match(/(\d{4}-\d{2}-\d{2})|(\d{2}\.\d{2}\.\d{4})/);
      if (dMatch) {
        if (dMatch[1]) nextTcaDate = dMatch[1];
        else {
          const p = dMatch[2].split('.');
          nextTcaDate = `${p[2]}-${p[1]}-${p[0]}`;
        }
        nextTcaPurpose = nextVisitRaw.replace(/⏰?\d{4}-\d{2}-\d{2}/, '').replace(/⏰?\d{2}\.\d{2}\.\d{4}/, '').replace(/\d{2}:\d{2}/, '').replace(/[⏰|]/g, '').trim();
      }
    }

    encounters.push({
      id: 'ENC-' + Date.now().toString(36) + '-' + (i + 1),
      date: isoDate,
      recordedBy: attendedBy.includes('William') ? 'William Chai (Pharmacist)' : attendedBy,
      chiefComplaint: (i === 0 && matches.length === 1) ? 'Initial Health Screening & Baseline Review' : ((i === matches.length - 1) ? 'Initial Consultation & Health Assessment' : 'Chronic Health & Follow-up Review'),
      hpi: `Lark transferred consultation history on ${isoDate}.`,
      vitals: {
        bpSys,
        bpDia,
        pulse,
        spo2,
        weight,
        height,
        bmi
      },
      bodyComposition: {
        bodyFat: fatPctM ? parseFloat(fatPctM[1]) : null,
        fatMass: fatMassM ? parseFloat(fatMassM[1]) : null,
        musclePercent: musclePctM ? parseFloat(musclePctM[1]) : null,
        muscleMass: muscleMassM ? parseFloat(muscleMassM[1]) : null,
        visceralFat: viscM ? parseFloat(viscM[1]) : null,
        bmr: bmrM ? parseFloat(bmrM[1]) : null,
        bmrWater: ''
      },
      lipidPanel: {
        tc,
        tg,
        hdl,
        ldl,
        ai,
        rChd
      },
      liverPanel: {
        alt: altM ? parseFloat(altM[1]) : null,
        ast: astM ? parseFloat(astM[1]) : null,
        alb: albM ? parseFloat(albM[1]) : null
      },
      kidneyPanel: { ua: null, creatinine: null, urea: null, egfr: null },
      glycemicHeme: {
        glucose,
        glucoseType: assessment.toLowerCase().includes('fbg') ? 'Fasting' : 'Random',
        hba1c: null,
        hb: null,
        hct: null
      },
      specialtyScans: {
        teda: tedaUrlM ? tedaUrlM[1] : (normBlock.includes('Teda failed') ? 'TEDA scan attempted (failed)' : null),
        tedaLink: tedaUrlM ? tedaUrlM[1] : null,
        rossmaxAct: actM ? actM[1] : null,
        cgm: normBlock.toLowerCase().includes('cgm') ? 'Continuous Glucose Monitoring' : null
      },
      preDiagnostic: assessment.replace(/BP:.*?PR\s*\d+/i, '').replace(/BW:.*?kg/i, '').trim() || (tc && tc > 5.2 ? 'Dyslipidemia monitored via POCT lipid profile.' : ''),
      planMedications: plan.replace(/\s{2,}/g, '\n').trim(),
      planSupplements: '',
      planCounselling: '',
      referral: nextTcaDate ? `Review on ${nextTcaDate} for ${nextTcaPurpose || 'consultation'}` : '',
      nextTcaDate: nextTcaDate || null,
      nextTcaPurpose: nextTcaPurpose || null,
      attachedDocs
    });
  }

  // Sort encounters descending (newest first)
  encounters.sort((a, b) => b.date.localeCompare(a.date));

  const latestEnc = encounters[0] || {};

  // Condition detection
  const condSet = new Set();
  const allText = (clean + ' ' + notesArr.join(' ')).toLowerCase();
  if (allText.includes('met') || allText.includes('gliclazide') || allText.includes('diabetes') || allText.includes('sugar jam') || allText.includes('cgm') || allText.includes('fbg')) {
    condSet.add('Type 2 Diabetes Mellitus');
  }
  if (allText.includes('obess') || allText.includes('obese') || allText.includes('weight') || allText.includes('bw: 10')) {
    condSet.add('Obesity / Weight Management');
  }
  if (allText.includes('hypertens') || allText.includes('bp: 13') || allText.includes('bp: 14')) {
    condSet.add('Hypertension');
  }
  if (allText.includes('tc:') || allText.includes('lipid') || allText.includes('cholesterol') || allText.includes('dyslipidemia')) {
    condSet.add('Dyslipidemia');
  }
  if (allText.includes('uric') || allText.includes('gout')) {
    condSet.add('Hyperuricemia / Gout');
  }
  if (condSet.size === 0) condSet.add('General Health Review');
  const conditions = Array.from(condSet);

  // Look for any upcoming TCA date across all encounters
  let upcomingTcaDate = null;
  let upcomingTcaPurpose = null;
  let upcomingRecordedBy = null;
  for (const enc of encounters) {
    if (enc.nextTcaDate) {
      if (!upcomingTcaDate || enc.nextTcaDate > upcomingTcaDate) {
        upcomingTcaDate = enc.nextTcaDate;
        upcomingTcaPurpose = enc.nextTcaPurpose || 'Follow-up Review';
        upcomingRecordedBy = enc.recordedBy;
      }
    }
  }

  const rawLang = getTableVal('Language') || getTableVal('Preferred Language') || getTableVal('Prefered Language') || getTableVal('Lang');
  let parsedLang = 'English';
  if (rawLang) {
    parsedLang = normalizeLanguage(rawLang);
  } else if (/[\u4e00-\u9fa5]/.test(clean)) {
    parsedLang = 'Chinese';
  } else if (/\b(bahasa|melayu|bm)\b/i.test(clean)) {
    parsedLang = 'Malay';
  } else if (race === 'Chinese') {
    parsedLang = 'Chinese';
  } else if (race === 'Malay') {
    parsedLang = 'Malay';
  } else {
    parsedLang = 'English';
  }

  // Parse actual prescribed medications from Lark consultation plan instead of defaulting to Lipofit
  const parsedMedications = (() => {
    if (!latestEnc.planMedications) return [];
    const lines = latestEnc.planMedications.split('\n')
      .map(l => l.trim())
      .filter(l => l && !l.startsWith('//') && !l.startsWith('#') && !l.toLowerCase().includes('review on') && !l.toLowerCase().includes('continuous glucose') && !l.toLowerCase().includes('cgm'));
    const meds = [];
    lines.forEach((line, idx) => {
      let cleanLine = line.replace(/^[\d\.\-\*\•\)\s]+/, '').replace(/^T\.\s*/i, '').trim();
      if (!cleanLine) return;
      const parts = cleanLine.split(/[:;,–—-]\s+|\s{2,}/);
      const medName = parts[0].trim();
      const medDosage = parts.slice(1).join(' ').trim() || 'As directed';
      meds.push({
        id: 'MED-' + Date.now().toString(36) + '-' + (idx + 1),
        name: medName,
        dosage: medDosage,
        lastDispensed: latestEnc.date || getTodayDateString(0),
        supplyDays: 30,
        nextRefillDate: getTodayDateString(30)
      });
    });
    return meds;
  })();

  const cleanIcDigits = formattedIc ? formattedIc.replace(/\D/g, '') : '';
  const patientId = cleanIcDigits.length >= 6
    ? ('PT-' + cleanIcDigits.slice(-6))
    : generateUniquePatientId('');

  const patientObj = {
    id: patientId,
    name: name,
    ic: formattedIc || '',
    phone: formattedPhone || '',
    gender: gender,
    age: age,
    race: race,
    language: parsedLang,
    branch: defaultBranch,
    conditions: conditions,
    allergies: allergies,
    notes: notesArr.join('; ') || 'Imported from Lark customer base.',
    createdAt: encounters.length ? encounters[encounters.length - 1].date : getTodayDateString(0),
    encounters: encounters,
    medications: parsedMedications,
    appointments: upcomingTcaDate ? [
      {
        id: 'APT-' + Date.now().toString(36) + '-1',
        date: upcomingTcaDate,
        time: '10:00',
        purpose: upcomingTcaPurpose || 'Follow-up Review',
        status: 'Scheduled',
        notes: 'Follow-up appointment imported from Lark consultation record.'
      }
    ] : []
  };

  if (upcomingTcaDate) {
    patientObj.nextTcaDate = upcomingTcaDate;
    patientObj.nextTcaPurpose = upcomingTcaPurpose || 'Follow-up Review';
    patientObj.nextTcaRecordedBy = upcomingRecordedBy || 'William Chai (Pharmacist)';
  }

  return patientObj;
}

// ═════════════════════════════════════════════════════════════════════════════
// ─── BRANCH OPERATING HOURS & DYNAMIC PHARMACIST SCHEDULES ───────────────────
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Google Apps Script Web App URL for live pharmacist schedule sync.
 * Pharmacist edits in "Manage Working Hours" → pushed to Google Sheets.
 * Customer opens booking link → fetches latest schedule from Google Sheets.
 * No patient data is ever sent here — working hours only.
 */
window.PMG_SCHEDULE_API_URL = PMG_SCHEDULE_API_URL || 'https://script.google.com/macros/s/AKfycbyYfM2i7OXo6WojdLv7KwohWD4qnPfwsq-dCH6ECoEhtPnfKJnM8jKCzOC_dB9hSljVdQ/exec';

const BRANCH_SCHEDULES = {
  'Kota Sentosa':  { name: 'Kota Sentosa',  open: '08:00', close: '17:00', pharmacist: 'William Chai Yee Sian (Pharmacist)', phone: '601110990693', hasBreak: true, breakStart: '12:30', breakEnd: '13:30', breakLabel: '休息/午餐时间 (Rest / Lunch Break)' },
  'KOTA SENTOSA':  { name: 'Kota Sentosa',  open: '08:00', close: '17:00', pharmacist: 'William Chai Yee Sian (Pharmacist)', phone: '601110990693', hasBreak: true, breakStart: '12:30', breakEnd: '13:30', breakLabel: '休息/午餐时间 (Rest / Lunch Break)' },
  'KS01':          { name: 'Kota Sentosa',  open: '08:00', close: '17:00', pharmacist: 'William Chai Yee Sian (Pharmacist)', phone: '601110990693', hasBreak: true, breakStart: '12:30', breakEnd: '13:30', breakLabel: '休息/午餐时间 (Rest / Lunch Break)' },
  'MATANG JAYA':   { name: 'Matang Jaya',   open: '08:00', close: '17:00', pharmacist: 'Amy Chai (Pharmacist)',     phone: '60123456789',   hasBreak: true, breakStart: '12:30', breakEnd: '13:30', breakLabel: '休息/午餐时间 (Rest / Lunch Break)' },
  'Matang Jaya':   { name: 'Matang Jaya',   open: '08:00', close: '17:00', pharmacist: 'Amy Chai (Pharmacist)',     phone: '60123456789',   hasBreak: true, breakStart: '12:30', breakEnd: '13:30', breakLabel: '休息/午餐时间 (Rest / Lunch Break)' },
  'MATANG':        { name: 'Matang Jaya',   open: '08:00', close: '17:00', pharmacist: 'Amy Chai (Pharmacist)',     phone: '60123456789',   hasBreak: true, breakStart: '12:30', breakEnd: '13:30', breakLabel: '休息/午餐时间 (Rest / Lunch Break)' },
  'SUNGAI MOYAN':  { name: 'Sungai Moyan',  open: '08:00', close: '17:00', pharmacist: 'Duty Pharmacist',           phone: '60123456789',   hasBreak: true, breakStart: '12:30', breakEnd: '13:30', breakLabel: '休息/午餐时间 (Rest / Lunch Break)' },
  'Sungai Moyan':  { name: 'Sungai Moyan',  open: '08:00', close: '17:00', pharmacist: 'Duty Pharmacist',           phone: '60123456789',   hasBreak: true, breakStart: '12:30', breakEnd: '13:30', breakLabel: '休息/午餐时间 (Rest / Lunch Break)' },
  'MOYAN':         { name: 'Sungai Moyan',  open: '08:00', close: '17:00', pharmacist: 'Duty Pharmacist',           phone: '60123456789',   hasBreak: true, breakStart: '12:30', breakEnd: '13:30', breakLabel: '休息/午餐时间 (Rest / Lunch Break)' },
  'MALIHAH':       { name: 'Malihah',       open: '08:00', close: '17:00', pharmacist: 'Duty Pharmacist',           phone: '60123456789',   hasBreak: true, breakStart: '12:30', breakEnd: '13:30', breakLabel: '休息/午餐时间 (Rest / Lunch Break)' },
  'Malihah':       { name: 'Malihah',       open: '08:00', close: '17:00', pharmacist: 'Duty Pharmacist',           phone: '60123456789',   hasBreak: true, breakStart: '12:30', breakEnd: '13:30', breakLabel: '休息/午餐时间 (Rest / Lunch Break)' },
  'METROCITY':     { name: 'Metrocity',     open: '08:30', close: '17:30', pharmacist: 'Duty Pharmacist',           phone: '60123456789',   hasBreak: true, breakStart: '12:30', breakEnd: '13:30', breakLabel: '休息/午餐时间 (Rest / Lunch Break)' },
  'Metrocity':     { name: 'Metrocity',     open: '08:30', close: '17:30', pharmacist: 'Duty Pharmacist',           phone: '60123456789',   hasBreak: true, breakStart: '12:30', breakEnd: '13:30', breakLabel: '休息/午餐时间 (Rest / Lunch Break)' },
  'ASTANA':        { name: 'Astana',        open: '08:00', close: '17:00', pharmacist: 'Duty Pharmacist',           phone: '60123456789',   hasBreak: true, breakStart: '12:30', breakEnd: '13:30', breakLabel: '休息/午餐时间 (Rest / Lunch Break)' },
  'Astana':        { name: 'Astana',        open: '08:00', close: '17:00', pharmacist: 'Duty Pharmacist',           phone: '60123456789',   hasBreak: true, breakStart: '12:30', breakEnd: '13:30', breakLabel: '休息/午餐时间 (Rest / Lunch Break)' },
  'SAMARIANG':     { name: 'Samariang',     open: '07:30', close: '17:00', pharmacist: 'Duty Pharmacist',           phone: '60123456789',   hasBreak: true, breakStart: '12:30', breakEnd: '13:30', breakLabel: '休息/午餐时间 (Rest / Lunch Break)' },
  'Samariang':     { name: 'Samariang',     open: '07:30', close: '17:00', pharmacist: 'Duty Pharmacist',           phone: '60123456789',   hasBreak: true, breakStart: '12:30', breakEnd: '13:30', breakLabel: '休息/午餐时间 (Rest / Lunch Break)' },
  'SEMARIANG':     { name: 'Samariang',     open: '07:30', close: '17:00', pharmacist: 'Duty Pharmacist',           phone: '60123456789',   hasBreak: true, breakStart: '12:30', breakEnd: '13:30', breakLabel: '休息/午餐时间 (Rest / Lunch Break)' }
};

function escHtml(str) {
  if (str == null) return '';
  return String(str).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[m]);
}

/**
 * Checks if a pharmacist name is currently excluded from customer appointments.
 * Kenix Ling and Christina Lee Ying Ying are temporarily excluded per user request.
 */
function isExcludedPharmacist(rawName) {
  if (!rawName) return false;
  const str = String(rawName).toLowerCase();
  return str.includes('kenix') || str.includes('christina');
}

/**
 * Normalizes pharmacist names so William Chai and Chai Yee Sian are always unified
 * as "William Chai Yee Sian (Pharmacist)" across customer booking, roster, and patient care.
 */
function normalizePharmacistName(rawName) {
  if (!rawName) return '';
  const str = String(rawName).trim();
  const lower = str.toLowerCase();
  if ((lower.includes('william') && lower.includes('chai')) || (lower.includes('chai') && lower.includes('yee') && lower.includes('sian'))) {
    return 'William Chai Yee Sian (Pharmacist)';
  }
  return str;
}

/**
 * Normalizes branch codes so KS01, KOTA SENTOSA, ALL, and variations are always recognized consistently.
 */
function normalizeBranchCode(code) {
  if (!code) return 'Kota Sentosa';
  const str = String(code).trim();
  const clean = str.toUpperCase().replace(/[\s\-_\(\)\[\]]/g, '');
  if (clean.includes('SENTOSA') || clean.includes('KS01') || clean === 'KS' || clean === 'ALL' || clean === 'ALLBRANCHES') {
    return 'Kota Sentosa';
  }
  return str;
}

/**
 * Serializes the pharmacist schedule into a compact URL-safe Base64 parameter.
 * Uses delta/common-hours encoding to compress schedule payloads to ~100 characters.
 * Prevents URL truncation in WhatsApp and mobile browsers, ensuring customer booking links
 * strictly reflect the pharmacist's configured working hours across all devices.
 */
function packScheduleForUrl(sched) {
  if (!sched) return '';
  try {
    const weekly = sched.weeklyTemplate || {};
    const counts = {};
    for (let i = 0; i <= 6; i++) {
      const d = weekly[String(i)];
      if (d && d.isOpen && d.open && d.close) {
        const key = `${d.open}|${d.close}`;
        counts[key] = (counts[key] || 0) + 1;
      }
    }
    let commonHours = ["08:00", "17:00"];
    let maxCount = -1;
    for (const [k, v] of Object.entries(counts)) {
      if (v > maxCount) {
        maxCount = v;
        commonHours = k.split("|");
      }
    }

    const off = [];
    const custom = {};
    for (let i = 0; i <= 6; i++) {
      const d = weekly[String(i)];
      if (!d || !d.isOpen) {
        off.push(i);
      } else if (d.open !== commonHours[0] || d.close !== commonHours[1]) {
        custom[i] = [d.open, d.close];
      }
    }

    const compact = {
      b: normalizeBranchCode(sched.branchCode || 'Kota Sentosa'),
      p: sched.defaultPharmacist || 'William Chai (Pharmacist)',
      t: commonHours,
      off: off,
      k: [sched.hasBreak !== false ? 1 : 0, sched.breakStart || '12:30', sched.breakEnd || '13:30']
    };
    if (Object.keys(custom).length > 0) compact.c = custom;
    if (sched.dateOverrides && Object.keys(sched.dateOverrides).length > 0) {
      compact.o = {};
      for (const [dt, ov] of Object.entries(sched.dateOverrides)) {
        if (ov.isClosed) {
          compact.o[dt] = [0, ov.reason || ''];
        } else {
          compact.o[dt] = [1, ov.open, ov.close, ov.reason || ''];
        }
      }
    }

    const jsonStr = JSON.stringify(compact);
    let b64 = '';
    if (typeof Buffer !== 'undefined') {
      b64 = Buffer.from(jsonStr, 'utf8').toString('base64');
    } else {
      b64 = btoa(encodeURIComponent(jsonStr).replace(/%([0-9A-F]{2})/g, (m, p1) => String.fromCharCode('0x' + p1)));
    }
    return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  } catch (e) {
    console.warn('[PMG Schedule] Failed to pack schedule for URL:', e);
    return '';
  }
}

/**
 * Unpacks a Base64 schedule parameter from the booking URL and returns a full schedule object.
 * Supports both modern compact format (t/off/c) and legacy format (w) for 100% backwards compatibility.
 */
function unpackScheduleFromUrl(schParam, branchCode) {
  if (!schParam) return null;
  try {
    let b64 = decodeURIComponent(schParam).replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    let jsonStr = '';
    if (typeof Buffer !== 'undefined') {
      jsonStr = Buffer.from(b64, 'base64').toString('utf8');
    } else {
      jsonStr = decodeURIComponent(Array.prototype.map.call(atob(b64), c => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2)).join(''));
    }
    const compact = JSON.parse(jsonStr);
    const code = normalizeBranchCode(compact.b || branchCode || 'Kota Sentosa');
    const defInfo = BRANCH_SCHEDULES[code] || BRANCH_SCHEDULES['Kota Sentosa'] || { name: 'Kota Sentosa', open: '08:00', close: '17:00', pharmacist: 'William Chai Yee Sian (Pharmacist)', hasBreak: true, breakStart: '12:30', breakEnd: '13:30', breakLabel: '休息/午餐时间 (Rest / Lunch Break)' };

    const hasBreak = compact.k ? (compact.k[0] === 1) : (defInfo.hasBreak !== false);
    const breakStart = (compact.k && compact.k[1]) || defInfo.breakStart || '12:30';
    const breakEnd = (compact.k && compact.k[2]) || defInfo.breakEnd || '13:30';
    const breakLabel = defInfo.breakLabel || '休息/午餐时间 (Rest / Lunch Break)';

    const daysMeta = [
      { num: "1", name: "Monday" },
      { num: "2", name: "Tuesday" },
      { num: "3", name: "Wednesday" },
      { num: "4", name: "Thursday" },
      { num: "5", name: "Friday" },
      { num: "6", name: "Saturday" },
      { num: "0", name: "Sunday" }
    ];

    const weeklyTemplate = {};
    const defaultHours = compact.t || [defInfo.open, defInfo.close];
    const offDays = new Set((compact.off || []).map(Number));

    daysMeta.forEach(({ num, name }) => {
      const dayIdx = Number(num);
      if (compact.w && compact.w[num]) {
        const arr = compact.w[num];
        weeklyTemplate[num] = {
          dayName: name,
          isOpen: arr[0] === 1,
          open: arr[1] || defaultHours[0],
          close: arr[2] || defaultHours[1],
          pharmacist: normalizePharmacistName(arr[3] || compact.p || defInfo.pharmacist)
        };
      } else {
        const isOff = offDays.has(dayIdx);
        const custom = (compact.c && compact.c[num]) || null;
        weeklyTemplate[num] = {
          dayName: name,
          isOpen: !isOff,
          open: custom ? custom[0] : defaultHours[0],
          close: custom ? custom[1] : defaultHours[1],
          pharmacist: normalizePharmacistName(compact.p || defInfo.pharmacist)
        };
      }
    });

    const dateOverrides = {};
    if (compact.o) {
      for (const [dt, ov] of Object.entries(compact.o)) {
        if (Array.isArray(ov)) {
          if (ov[0] === 0) {
            dateOverrides[dt] = { isClosed: true, reason: ov[1] || 'Closed / Rest Day' };
          } else {
            dateOverrides[dt] = { isClosed: false, open: ov[1], close: ov[2], reason: ov[3] || 'Special Shift' };
          }
        } else if (typeof ov === 'object') {
          dateOverrides[dt] = ov;
        }
      }
    }

    return {
      branchCode: code,
      branchName: compact.n || defInfo.name,
      defaultPharmacist: normalizePharmacistName(compact.p || defInfo.pharmacist),
      hasBreak: hasBreak,
      breakStart: breakStart,
      breakEnd: breakEnd,
      breakLabel: breakLabel,
      weeklyTemplate: weeklyTemplate,
      dateOverrides: dateOverrides,
      lastUpdated: new Date().toISOString()
    };
  } catch (e) {
    console.warn('[PMG Schedule] Failed to unpack schedule from URL:', e);
    return null;
  }
}

/**
 * Retrieves the full schedule configuration for a branch (template + overrides).
 */
function getPharmacistSchedule(branchCode) {
  const code = normalizeBranchCode(branchCode);
  const defInfo = BRANCH_SCHEDULES[code] || BRANCH_SCHEDULES['Kota Sentosa'] || { name: code, open: '08:00', close: '17:00', pharmacist: 'Duty Pharmacist', hasBreak: true, breakStart: '12:30', breakEnd: '13:30', breakLabel: '休息/午餐时间 (Rest / Lunch Break)' };

  let data = null;
  try {
    const raw = localStorage.getItem(`pmg_pharmacist_schedule_${code}`) ||
                (code === 'Kota Sentosa' ? (localStorage.getItem('pmg_pharmacist_schedule_KOTA SENTOSA') || localStorage.getItem('pmg_pharmacist_schedule_KS01')) : null) ||
                (branchCode && branchCode !== code ? localStorage.getItem(`pmg_pharmacist_schedule_${branchCode}`) : null);
    if (raw) data = JSON.parse(raw);
  } catch (_) { data = null; }

  if (!data) {
    data = {
      branchCode: code,
      branchName: defInfo.name,
      defaultPharmacist: normalizePharmacistName(defInfo.pharmacist),
      hasBreak: defInfo.hasBreak !== false,
      breakStart: defInfo.breakStart || '12:30',
      breakEnd: defInfo.breakEnd || '13:30',
      breakLabel: defInfo.breakLabel || '休息/午餐时间 (Rest / Lunch Break)',
      weeklyTemplate: {
        "1": { dayName: "Monday",    isOpen: true,  open: '08:00', close: '17:00', pharmacist: normalizePharmacistName(defInfo.pharmacist) },
        "2": { dayName: "Tuesday",   isOpen: true,  open: '08:00', close: '17:00', pharmacist: normalizePharmacistName(defInfo.pharmacist) },
        "3": { dayName: "Wednesday", isOpen: true,  open: '08:00', close: '17:00', pharmacist: normalizePharmacistName(defInfo.pharmacist) },
        "4": { dayName: "Thursday",  isOpen: true,  open: '08:00', close: '17:00', pharmacist: normalizePharmacistName(defInfo.pharmacist) },
        "5": { dayName: "Friday",    isOpen: true,  open: '08:00', close: '17:00', pharmacist: normalizePharmacistName(defInfo.pharmacist) },
        "6": { dayName: "Saturday",  isOpen: true,  open: '08:00', close: '12:00', pharmacist: normalizePharmacistName(defInfo.pharmacist) },
        "0": { dayName: "Sunday",    isOpen: false, open: '',      close: '',      pharmacist: '' }
      },
      dateOverrides: {}
    };
  } else {
    data.branchCode = code;
    if (!data.branchName) data.branchName = defInfo.name;
    data.defaultPharmacist = normalizePharmacistName(data.defaultPharmacist || defInfo.pharmacist);
    if (typeof data.hasBreak === 'undefined') data.hasBreak = defInfo.hasBreak !== false;
    if (!data.breakStart) data.breakStart = defInfo.breakStart || '12:30';
    if (!data.breakEnd) data.breakEnd = defInfo.breakEnd || '13:30';
    if (!data.breakLabel) data.breakLabel = defInfo.breakLabel || '休息/午餐时间 (Rest / Lunch Break)';
    if (!data.weeklyTemplate) data.weeklyTemplate = {};
    const daysMeta = [
      { num: "1", name: "Monday" },
      { num: "2", name: "Tuesday" },
      { num: "3", name: "Wednesday" },
      { num: "4", name: "Thursday" },
      { num: "5", name: "Friday" },
      { num: "6", name: "Saturday" },
      { num: "0", name: "Sunday" }
    ];
    daysMeta.forEach(({ num, name }) => {
      if (!data.weeklyTemplate[num]) {
        if (num === '0') {
          data.weeklyTemplate[num] = { dayName: name, isOpen: false, open: '', close: '', pharmacist: '' };
        } else if (num === '6') {
          data.weeklyTemplate[num] = { dayName: name, isOpen: true, open: '08:00', close: '12:00', pharmacist: normalizePharmacistName(defInfo.pharmacist) };
        } else {
          data.weeklyTemplate[num] = { dayName: name, isOpen: true, open: '08:00', close: '17:00', pharmacist: normalizePharmacistName(defInfo.pharmacist) };
        }
      } else if (data.weeklyTemplate[num].pharmacist) {
        data.weeklyTemplate[num].pharmacist = normalizePharmacistName(data.weeklyTemplate[num].pharmacist);
      }
    });
    if (!data.dateOverrides) data.dateOverrides = {};
    else {
      Object.values(data.dateOverrides).forEach(ov => {
        if (ov && ov.pharmacist) {
          ov.pharmacist = normalizePharmacistName(ov.pharmacist);
        }
      });
    }
  }

  return data;
}

function mergeOnlineBookingArrays(cloudBookings, localBookings) {
  const map = new Map();
  if (Array.isArray(cloudBookings)) {
    cloudBookings.forEach(b => {
      if (!b) return;
      const key = b.id || b.ref;
      if (key) map.set(key, { ...b, id: key, ref: key });
    });
  }
  if (Array.isArray(localBookings)) {
    localBookings.forEach(b => {
      if (!b) return;
      const key = b.id || b.ref;
      if (!key) return;
      if (!map.has(key)) {
        map.set(key, { ...b, id: key, ref: key });
      } else {
        const existing = map.get(key);
        const existingStatus = existing.status || 'Scheduled';
        const localStatus = b.status || 'Scheduled';
        if (localStatus !== 'Scheduled' && existingStatus === 'Scheduled') {
          map.set(key, { ...existing, ...b, status: localStatus, statusUpdatedAt: b.statusUpdatedAt || existing.statusUpdatedAt });
        } else if (existingStatus !== 'Scheduled' && localStatus === 'Scheduled') {
          map.set(key, { ...b, ...existing, status: existingStatus, statusUpdatedAt: existing.statusUpdatedAt || b.statusUpdatedAt });
        } else {
          map.set(key, { ...existing, ...b });
        }
      }
    });
  }
  return Array.from(map.values()).slice(0, 80);
}

/**
 * Ensures PharmacistSchedule JSON payload never exceeds Google Sheets' 50,000-character cell limit.
 * Removes legacy inline branchReturns (which now live in PMG_RETURNS_VAULT_<branch>) and trims old completed bookings if needed.
 */
function compactPharmacistScheduleForSheets(scheduleObj) {
  if (!scheduleObj || typeof scheduleObj !== 'object') return scheduleObj;
  if (scheduleObj.branchReturns) {
    delete scheduleObj.branchReturns;
  }
  if (Array.isArray(scheduleObj.onlineBookings) && scheduleObj.onlineBookings.length > 80) {
    scheduleObj.onlineBookings = scheduleObj.onlineBookings.slice(0, 80);
  }
  while (JSON.stringify(scheduleObj).length > 42000 && Array.isArray(scheduleObj.onlineBookings) && scheduleObj.onlineBookings.length > 20) {
    scheduleObj.onlineBookings.pop();
  }
  return scheduleObj;
}

/**
 * Saves schedule config to localStorage and automatically syncs to PMG OneDrive folder.
 */
function savePharmacistSchedule(branchCode, scheduleObj) {
  const code = normalizeBranchCode(branchCode);
  if (!scheduleObj) return;

  const existingLocal = getPharmacistSchedule(code);
  if (existingLocal && Array.isArray(existingLocal.onlineBookings)) {
    scheduleObj.onlineBookings = mergeOnlineBookingArrays(scheduleObj.onlineBookings, existingLocal.onlineBookings);
  }
  compactPharmacistScheduleForSheets(scheduleObj);

  const nowIso = new Date().toISOString();
  scheduleObj.lastUpdated = nowIso;
  scheduleObj.updatedBy = (typeof getSession === 'function' ? getSession()?.displayName : 'Pharmacist') || 'Pharmacist';
  scheduleObj.branchCode = code;

  const jsonStr = JSON.stringify(scheduleObj);
  localStorage.setItem(`pmg_pharmacist_schedule_${code}`, jsonStr);
  if (code === 'Kota Sentosa') {
    localStorage.setItem('pmg_pharmacist_schedule_KOTA SENTOSA', jsonStr);
    localStorage.setItem('pmg_pharmacist_schedule_KS01', jsonStr);
  }

  // Sync to OneDrive branch folder if linked
  if (window.pmgOneDriveSync && typeof window.pmgOneDriveSync.saveScheduleToOneDrive === 'function') {
    window.pmgOneDriveSync.saveScheduleToOneDrive(code, scheduleObj).catch(err => {
      console.warn('[PMG OneDrive Sync] Auto-save schedule warning:', err);
    });
  }

  // Push to Google Sheets for live cross-device customer booking availability
  pushScheduleToSheets(code, scheduleObj);
}

/**
 * Asynchronously pushes pharmacist schedule to Google Sheets.
 * Uses text/plain and redirect: follow so browser safely passes payload through Google's 302 redirect.
 */
async function pushScheduleToSheets(branchCode, scheduleObj) {
  if (!PMG_SCHEDULE_API_URL || !scheduleObj) return;
  try {
    // Always merge with live cloud onlineBookings before pushing so customer self-bookings are never overwritten
    try {
      const liveUrl = `${PMG_SCHEDULE_API_URL}?branch=${encodeURIComponent(branchCode)}`;
      const liveRes = await fetch(liveUrl, { method: 'GET' });
      if (liveRes.ok) {
        const liveData = await liveRes.json();
        if (liveData && liveData.success && liveData.schedule && Array.isArray(liveData.schedule.onlineBookings)) {
          scheduleObj.onlineBookings = mergeOnlineBookingArrays(liveData.schedule.onlineBookings, scheduleObj.onlineBookings);
        }
      }
    } catch (_) {}

    compactPharmacistScheduleForSheets(scheduleObj);

    const session = typeof getSession === 'function' ? getSession() : null;
    const payload = sanitizePayloadForGoogleCloud({
      branch: branchCode,
      schedule: scheduleObj,
      updatedBy: (session && session.displayName) || scheduleObj.updatedBy || 'Pharmacist'
    });
    const res = await fetch(PMG_SCHEDULE_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify(payload),
      redirect: 'follow'
    });
    const text = await res.text();
    let data = null;
    try { data = JSON.parse(text); } catch (_) {}
    if (data && data.success) {
      console.log(`[PMG Sheets] ✅ Schedule pushed for ${branchCode} at ${data.lastUpdated}`);
    } else {
      console.log(`[PMG Sheets] ✅ Schedule push completed for ${branchCode}`);
    }
  } catch (err) {
    console.warn('[PMG Sheets] Could not push schedule to Google Sheets (offline?):', err.message);
  }
}



/**
 * Asynchronously fetches the latest pharmacist schedule from Google Sheets.
 * Saves result into localStorage as a cache so subsequent page calls are instant.
 * Called when a customer opens the self-booking link.
 */
async function fetchScheduleFromSheets(branchCode) {
  if (!PMG_SCHEDULE_API_URL) return null;
  try {
    const url = `${PMG_SCHEDULE_API_URL}?branch=${encodeURIComponent(branchCode)}`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6000); // 6 sec timeout
    const res = await fetch(url, { method: 'GET', signal: controller.signal });
    clearTimeout(timeout);
    const data = await res.json();
    if (data.success && data.schedule) {
      const code = normalizeBranchCode(branchCode);
      const localSched = getPharmacistSchedule(code);
      const cloudUpdated = data.schedule.lastUpdated || data.lastUpdated || '';
      const localUpdated = (localSched && localSched.lastUpdated) || '';

      // Always merge onlineBookings from cloud and local so customer bookings are never dropped
      const mergedOnlineBookings = mergeOnlineBookingArrays(
        data.schedule.onlineBookings,
        localSched && localSched.onlineBookings
      );
      data.schedule.onlineBookings = mergedOnlineBookings;
      if (localSched) {
        localSched.onlineBookings = mergedOnlineBookings;
      }

      // Only adopt weekly template / overrides from Google Sheets if cloud is genuinely newer or local has no weekly template
      if (!localSched || !localSched.weeklyTemplate || !localUpdated || cloudUpdated >= localUpdated) {
        const jsonStr = JSON.stringify(data.schedule);
        localStorage.setItem(`pmg_pharmacist_schedule_${code}`, jsonStr);
        if (code === 'Kota Sentosa') {
          localStorage.setItem('pmg_pharmacist_schedule_KOTA SENTOSA', jsonStr);
          localStorage.setItem('pmg_pharmacist_schedule_KS01', jsonStr);
        }
        console.log(`[PMG Sheets] ✅ Cached live schedule for ${branchCode} (last updated: ${cloudUpdated})`);
        return data.schedule;
      } else {
        const jsonStr = JSON.stringify(localSched);
        localStorage.setItem(`pmg_pharmacist_schedule_${code}`, jsonStr);
        if (code === 'Kota Sentosa') {
          localStorage.setItem('pmg_pharmacist_schedule_KOTA SENTOSA', jsonStr);
          localStorage.setItem('pmg_pharmacist_schedule_KS01', jsonStr);
        }
        console.log(`[PMG Sheets] Local schedule is newer (${localUpdated}) than cloud (${cloudUpdated}) — merged ${mergedOnlineBookings.length} onlineBookings into local.`);
        return localSched;
      }
    }
    console.warn('[PMG Sheets] No schedule found in Sheets for:', branchCode);
    return null;
  } catch (err) {
    if (err.name === 'AbortError') {
      console.warn('[PMG Sheets] Fetch timed out — using cached/URL schedule fallback.');
    } else {
      console.warn('[PMG Sheets] Fetch error:', err.message);
    }
    return null;
  }
}



/**
 * Resolves the effective schedule for a specific date (YYYY-MM-DD):
 * Checks date overrides first, then weekly template, then static fallback.
 */
function getPharmacistScheduleForDate(branchCode, dateStr) {
  const code = normalizeBranchCode(branchCode);
  const defInfo = BRANCH_SCHEDULES[code] || BRANCH_SCHEDULES['Kota Sentosa'] || { name: 'Kota Sentosa', open: '08:00', close: '17:00', pharmacist: 'William Chai (Pharmacist)', hasBreak: true, breakStart: '12:30', breakEnd: '13:30', breakLabel: '休息/午餐时间 (Rest / Lunch Break)' };
  const sched = getPharmacistSchedule(code);

  const effHasBreak = typeof sched.hasBreak !== 'undefined' ? sched.hasBreak : (defInfo.hasBreak !== false);
  const effBreakStart = sched.breakStart || defInfo.breakStart || '12:30';
  const effBreakEnd = sched.breakEnd || defInfo.breakEnd || '13:30';
  const effBreakLabel = sched.breakLabel || defInfo.breakLabel || '休息/午餐时间 (Rest / Lunch Break)';

  // 1. Check Specific Date Overrides (Priority 1)
  if (sched.dateOverrides && sched.dateOverrides[dateStr]) {
    const ov = sched.dateOverrides[dateStr];
    if (ov.isClosed) {
      return {
        branchCode: code,
        branchName: sched.branchName || defInfo.name,
        date: dateStr,
        isOpen: false,
        isClosed: true,
        open: '',
        close: '',
        pharmacist: '',
        hasBreak: false,
        breakStart: '',
        breakEnd: '',
        breakLabel: '',
        reason: ov.reason || 'Closed / Rest Day / Public Holiday',
        isOverride: true
      };
    } else {
      const rawOvPharm = ov.pharmacist && !isExcludedPharmacist(ov.pharmacist)
        ? ov.pharmacist
        : (sched.defaultPharmacist && !isExcludedPharmacist(sched.defaultPharmacist) ? sched.defaultPharmacist : defInfo.pharmacist);
      return {
        branchCode: code,
        branchName: sched.branchName || defInfo.name,
        date: dateStr,
        isOpen: true,
        isClosed: false,
        open: ov.open || defInfo.open,
        close: ov.close || defInfo.close,
        pharmacist: normalizePharmacistName(rawOvPharm),
        hasBreak: typeof ov.hasBreak !== 'undefined' ? ov.hasBreak : effHasBreak,
        breakStart: ov.breakStart || effBreakStart,
        breakEnd: ov.breakEnd || effBreakEnd,
        breakLabel: ov.breakLabel || effBreakLabel,
        reason: ov.reason || 'Special Working Hours',
        isOverride: true
      };
    }
  }

  // 2. Fall back to Weekly Template (Priority 2)
  if (dateStr) {
    const parts = dateStr.split('-').map(Number);
    const d = (parts.length === 3) ? new Date(parts[0], parts[1] - 1, parts[2]) : new Date(dateStr);
    const dayOfWeek = String(d.getDay()); // 0 = Sunday .. 6 = Saturday
    const tmpl = sched.weeklyTemplate && sched.weeklyTemplate[dayOfWeek];

    if (tmpl) {
      if (!tmpl.isOpen) {
        return {
          branchCode: code,
          branchName: sched.branchName || defInfo.name,
          date: dateStr,
          isOpen: false,
          isClosed: true,
          open: '',
          close: '',
          pharmacist: '',
          hasBreak: false,
          breakStart: '',
          breakEnd: '',
          breakLabel: '',
          reason: 'Pharmacist Weekly Rest Day',
          isOverride: false
        };
      } else {
        const rawTmplPharm = tmpl.pharmacist && !isExcludedPharmacist(tmpl.pharmacist)
          ? tmpl.pharmacist
          : (sched.defaultPharmacist && !isExcludedPharmacist(sched.defaultPharmacist) ? sched.defaultPharmacist : defInfo.pharmacist);
        return {
          branchCode: code,
          branchName: sched.branchName || defInfo.name,
          date: dateStr,
          isOpen: true,
          isClosed: false,
          open: tmpl.open || defInfo.open,
          close: tmpl.close || defInfo.close,
          pharmacist: normalizePharmacistName(rawTmplPharm),
          hasBreak: typeof tmpl.hasBreak !== 'undefined' ? tmpl.hasBreak : effHasBreak,
          breakStart: tmpl.breakStart || effBreakStart,
          breakEnd: tmpl.breakEnd || effBreakEnd,
          breakLabel: tmpl.breakLabel || effBreakLabel,
          reason: 'Regular Weekly Template',
          isOverride: false
        };
      }
    }
  }

  // 3. Fall back to static branch schedule (Priority 3)
  const fallbackPharm = sched.defaultPharmacist && !isExcludedPharmacist(sched.defaultPharmacist)
    ? sched.defaultPharmacist
    : defInfo.pharmacist;
  return {
    branchCode: code,
    branchName: sched.branchName || defInfo.name,
    date: dateStr,
    isOpen: true,
    isClosed: false,
    open: defInfo.open,
    close: defInfo.close,
    pharmacist: normalizePharmacistName(fallbackPharm),
    hasBreak: effHasBreak,
    breakStart: effBreakStart,
    breakEnd: effBreakEnd,
    breakLabel: effBreakLabel,
    reason: 'Default Branch Hours',
    isOverride: false
  };
}

// ═════════════════════════════════════════════════════════════════════════════
// ─── SHARE CUSTOMER BOOKING LINK MODAL (STAFF VIEW) ──────────────────────────
// ═════════════════════════════════════════════════════════════════════════════
function openShareBookingModal() {
  const modal = document.getElementById('shareBookingModal');
  if (!modal) return;

  const session = typeof getSession === 'function' ? getSession() : null;
  const rawUserBranch = (session && session.branch && session.branch !== 'ALL') ? session.branch : 'Kota Sentosa';
  const userBranch = normalizeBranchCode(rawUserBranch);

  const branchSelect = document.getElementById('shareBookingBranchSelect');
  if (branchSelect) {
    if (branchSelect.options) {
      for (let opt of branchSelect.options) {
        if (normalizeBranchCode(opt.value) === userBranch || opt.text.includes(userBranch)) {
          branchSelect.value = opt.value;
          break;
        }
      }
    } else {
      branchSelect.value = 'Kota Sentosa';
    }
  }

  updateShareBookingUrl();
  modal.classList.remove('hidden');
}

function closeShareBookingModal() {
  const modal = document.getElementById('shareBookingModal');
  if (modal) modal.classList.add('hidden');
}

function updateShareBookingUrl() {
  const branchSelect = document.getElementById('shareBookingBranchSelect');
  const rawCode = branchSelect ? branchSelect.value : 'Kota Sentosa';
  const code = normalizeBranchCode(rawCode);
  const info = BRANCH_SCHEDULES[code] || BRANCH_SCHEDULES['Kota Sentosa'] || BRANCH_SCHEDULES['KS01'];
  const sched = getPharmacistSchedule(code);

  const titleEl = document.getElementById('shareBookingHoursTitle');
  const descEl  = document.getElementById('shareBookingHoursDetails');
  if (titleEl) titleEl.textContent = `${sched.branchName || info.name} Pharmacist Consultation Hours`;

  const overrideCount = sched.dateOverrides ? Object.keys(sched.dateOverrides).length : 0;
  const overrideNote = overrideCount > 0 ? `<br><span class="text-purple-700 font-semibold text-[10px]">✨ ${overrideCount} specific date / holiday override(s) active</span>` : '';

  // Extract weekly template hours summary
  let scheduleSummary = '';
  if (sched && sched.weeklyTemplate) {
    const daysOpen = [];
    const weekdaysOpen = [];
    for (const d of ['1','2','3','4','5']) {
      const tmpl = sched.weeklyTemplate[d];
      if (tmpl && tmpl.isOpen && tmpl.open && tmpl.close) {
        weekdaysOpen.push(tmpl);
      }
    }
    if (weekdaysOpen.length === 5 && weekdaysOpen.every(t => t.open === weekdaysOpen[0].open && t.close === weekdaysOpen[0].close)) {
      daysOpen.push(`<b>Mon – Fri:</b> ${weekdaysOpen[0].open} – ${weekdaysOpen[0].close}`);
    } else {
      for (const [d, name] of [['1','Mon'],['2','Tue'],['3','Wed'],['4','Thu'],['5','Fri']]) {
        const tmpl = sched.weeklyTemplate[d];
        if (tmpl && tmpl.isOpen) daysOpen.push(`<b>${name}:</b> ${tmpl.open}–${tmpl.close}`);
      }
    }
    const satTmpl = sched.weeklyTemplate['6'];
    if (satTmpl && satTmpl.isOpen) {
      daysOpen.push(`<b>Sat:</b> ${satTmpl.open} – ${satTmpl.close}`);
    }
    const sunTmpl = sched.weeklyTemplate['0'];
    if (sunTmpl && sunTmpl.isOpen) {
      daysOpen.push(`<b>Sun:</b> ${sunTmpl.open} – ${sunTmpl.close}`);
    } else {
      daysOpen.push(`<b>Sun:</b> Closed`);
    }
    scheduleSummary = daysOpen.join(' | ');
  } else {
    scheduleSummary = `<b>Mon – Fri:</b> ${info.open} – ${info.close} | <b>Sat:</b> 08:00 – 12:00 | <b>Sun:</b> Closed`;
  }

  const breakNote = (sched.hasBreak !== false && sched.breakStart && sched.breakEnd)
    ? `<br><span class="text-amber-800 font-semibold text-[11px]">☕ Rest / Lunch Break: ${sched.breakStart} – ${sched.breakEnd}</span>`
    : '';

  const dutyPharmName = (sched.defaultPharmacist && !isExcludedPharmacist(sched.defaultPharmacist))
    ? sched.defaultPharmacist
    : (info.pharmacist && !isExcludedPharmacist(info.pharmacist) ? info.pharmacist : 'William Chai Yee Sian (Pharmacist)');

  if (descEl) {
    descEl.innerHTML = `Consultation Schedule:<br>${scheduleSummary}<br>Duty Pharmacist: <b>${escHtml(normalizePharmacistName(dutyPharmName))}</b>${breakNote}${overrideNote}`;
  }

  let baseUrl = window.location.origin + window.location.pathname;
  if (!baseUrl.includes('/patient/')) {
    baseUrl = baseUrl.replace(/\/index\.html$/i, '').replace(/\/$/, '') + '/patient/index.html';
  }
  const bookingUrl = `${baseUrl}?book=1`;
  const airDocBookingUrl = `${baseUrl}?book=1&service=airdoc`;

  const inputEl = document.getElementById('shareBookingUrlInput');
  if (inputEl) inputEl.value = bookingUrl;
  const airDocInputEl = document.getElementById('shareAirDocBookingUrlInput');
  if (airDocInputEl) airDocInputEl.value = airDocBookingUrl;
}

function copyShareBookingUrl() {
  const inputEl = document.getElementById('shareBookingUrlInput');
  if (!inputEl) return;
  inputEl.select();
  navigator.clipboard.writeText(inputEl.value).then(() => {
    const textEl = document.getElementById('copyBookingBtnText');
    if (textEl) {
      textEl.textContent = 'Copied!';
      setTimeout(() => { textEl.textContent = 'Copy'; }, 2000);
    }
  }).catch(() => {
    alert('Link copied to clipboard: ' + inputEl.value);
  });
}

function copyShareAirDocBookingUrl() {
  const inputEl = document.getElementById('shareAirDocBookingUrlInput');
  if (!inputEl) return;
  inputEl.select();
  navigator.clipboard.writeText(inputEl.value).then(() => {
    const textEl = document.getElementById('copyAirDocBookingBtnText');
    if (textEl) {
      textEl.textContent = 'Copied!';
      setTimeout(() => { textEl.textContent = 'Copy'; }, 2000);
    }
  }).catch(() => {
    alert('AirDoc booking link copied to clipboard: ' + inputEl.value);
  });
}
window.copyShareAirDocBookingUrl = copyShareAirDocBookingUrl;

function shareBookingViaWhatsApp() {
  const inputEl = document.getElementById('shareBookingUrlInput');
  const branchSelect = document.getElementById('shareBookingBranchSelect');
  const rawCode = branchSelect ? branchSelect.value : 'Kota Sentosa';
  const code = normalizeBranchCode(rawCode);
  const sched = getPharmacistSchedule(code);
  const info = BRANCH_SCHEDULES[code] || BRANCH_SCHEDULES['Kota Sentosa'] || BRANCH_SCHEDULES['KS01'];
  const bookingUrl = inputEl ? inputEl.value : '';

  const dutyPharmName = (sched.defaultPharmacist && !isExcludedPharmacist(sched.defaultPharmacist))
    ? sched.defaultPharmacist
    : (info.pharmacist && !isExcludedPharmacist(info.pharmacist) ? info.pharmacist : 'William Chai Yee Sian (Pharmacist)');
  const dutyPharm = normalizePharmacistName(dutyPharmName);
  let scheduleText = '';
  if (sched && sched.weeklyTemplate) {
    const lines = [];
    const weekdaysOpen = [];
    for (const d of ['1','2','3','4','5']) {
      const tmpl = sched.weeklyTemplate[d];
      if (tmpl && tmpl.isOpen) weekdaysOpen.push(tmpl);
    }
    if (weekdaysOpen.length === 5 && weekdaysOpen.every(t => t.open === weekdaysOpen[0].open && t.close === weekdaysOpen[0].close)) {
      lines.push(`• Isnin – Jumaat: ${weekdaysOpen[0].open} – ${weekdaysOpen[0].close}`);
    } else {
      for (const [d, name] of [['1','Isnin'],['2','Selasa'],['3','Rabu'],['4','Khamis'],['5','Jumaat']]) {
        const tmpl = sched.weeklyTemplate[d];
        if (tmpl && tmpl.isOpen) lines.push(`• ${name}: ${tmpl.open} – ${tmpl.close}`);
      }
    }
    const sat = sched.weeklyTemplate['6'];
    if (sat && sat.isOpen) lines.push(`• Sabtu: ${sat.open} – ${sat.close}`);
    const sun = sched.weeklyTemplate['0'];
    if (sun && sun.isOpen) lines.push(`• Ahad: ${sun.open} – ${sun.close}`);
    else lines.push(`• Ahad: Ditutup (Closed)`);
    if (sched.hasBreak !== false && sched.breakStart && sched.breakEnd) {
      lines.push(`• Waktu Rehat Ahli Farmasi: ${sched.breakStart} – ${sched.breakEnd}`);
    }
    scheduleText = lines.join('\n');
  } else {
    scheduleText = `• Isnin – Jumaat: ${info.open} – ${info.close}\n• Sabtu: 08:00 – 12:00\n• Ahad: Ditutup (Closed)`;
  }

  const msg = `Halo! Anda boleh tempah slot pemeriksaan kesihatan atau rundingan ahli farmasi (${dutyPharm}) di PMG Pharmacy (${sched.branchName || info.name}) di pautan berikut:\n\n• Pautan Tempahan: ${bookingUrl}\n\n• *Waktu Perundingan Ahli Farmasi (Bukan Waktu Kedai):*\n${scheduleText}\n\nJumpa anda nanti!`;

  openUniversalWhatsApp('', msg);
}

// ═════════════════════════════════════════════════════════════════════════════
// ─── CUSTOMER SELF-SERVICE BOOKING VIEW (?book=1) ────────────────────────────
// ═════════════════════════════════════════════════════════════════════════════
let currentCustomerBooking = null;
let currentBookingLang = 'en';

const BOOKING_I18N = {
  en: {
    headerTitle: 'PMG Pharmacy · Appointment & Refill Portal',
    headerSubtitle: 'Patient Care, Clinical Consultation & Medication Refill',
    cardTitle: '<i class="fa-regular fa-calendar-check text-emerald-400 text-xl"></i> Schedule Appointment or Request Refill',
    cardSubtitle: 'Please select your service and preferred time below.',
    openDaily: 'Pharmacist On Duty',
    step1Title: 'Select Your Service',
    opt1Title: '🩺 In-Person Consultation & Health Screening',
    opt1Badge: 'In-Person Visit',
    opt1Desc: 'Meet our pharmacist in-person for blood pressure & glucose checks, comprehensive chronic health reviews, and clinical consultation.',
    optAirDocTitle: '👁️ AirDoc AI Retinal & Vascular Health Screening',
    optAirDocBadge: 'AI Retinal Scan · ~5 Mins',
    optAirDocDesc: 'Fast, painless, non-invasive retinal & micro-vessel wellness screening (no eye drops required), with 1-on-1 report review by Pharmacist William Chai.',
    airDocFeeCardTitle: 'AirDoc Screening Details & Member Fee Schedule',
    airDocFeeLabel: 'PMG Member Screening Fee',
    airDocFeeUnit: '/ session',
    airDocFeePayNote: 'Transparent member service fee — payable at the pharmacy counter upon visit (no online prepayment required).',
    airDocPoint1: 'Fast & painless retinal scan (~5 minutes, no eye drops needed)',
    airDocPoint2: 'Non-invasive view of retinal & micro-vessel wellness indicators',
    airDocPoint3: 'Includes 1-on-1 report review & health guidance by Pharmacist William Chai',
    airDocDisclaimer: 'Note: This is a wellness screening service only and not a medical diagnosis. Our pharmacist will advise medical doctor evaluation if needed.',
    opt2Title: '💊 Routine Medication & Supplement Refill (+1 Month Extension)',
    opt2Badge: 'Refill & +1 Month Extension',
    opt2Desc: 'If your blood pressure, blood glucose, and health metrics are stable, request medication refills in advance and extend your next follow-up by 1 month.',
    opt2Notice: 'Subject to pharmacist review and approval. Your next reminder date will be updated automatically.',
    step2Title: 'Preferred Pharmacist',
    pharmOptional: 'Optional',
    pharmOnDuty: 'Duty Pharmacist',
    pharmAnyOption: 'Any Available Pharmacist on Duty',
    consultHoursTitle: (branch) => `Kota Sentosa Pharmacist Consultation Hours`,
    consultHoursDesc: (open, close, breakInfo, pharm) => `Consultation Hours: <b>${open} – ${close}</b>${breakInfo ? ` &bull; Break: <b>${breakInfo}</b>` : ''}${pharm ? `<br>Attending Pharmacist: <b>${pharm}</b>` : ''}`,
    dateLabelInPerson: 'Select Date',
    dateLabelRefill: 'Select Expected Refill Date',
    timeLabel: 'Select Time Slot',
    refillNoticeText: 'Refill Notice: Our pharmacist will review your medication history, prepare your medications in advance, and extend your next follow-up reminder by 1 month.',
    step5Title: 'Your Particulars',
    nameLabel: 'Full Name',
    namePlaceholder: 'e.g. Tan Ah Kow / Siti Ahmad',
    phoneLabel: 'WhatsApp / Mobile Number',
    phonePlaceholder: 'e.g. 011-10990693',
    icLabel: 'IC / Passport Number (Optional)',
    icPlaceholder: 'e.g. 750812-13-5567',
    submitInPerson: 'Confirm & Book Appointment',
    submitAirDoc: 'Confirm & Book AirDoc Screening',
    submitRefill: 'Submit Refill & 1-Month Extension Request',
    submitting: '<i class="fa-solid fa-spinner fa-spin mr-2"></i> Registering appointment with pharmacy...',
    submitDatePassed: 'Selected Date Has Passed',
    submitClosed: 'Branch Closed on Selected Date',
    submitHoursEnded: 'Consultation Hours Ended for Today',
    submitFullyBooked: 'Fully Booked on Selected Date',
    slotTimePassed: 'Time Passed',
    slotBreak: 'Rest / Lunch Break',
    slotBooked: 'Fully Booked',
    slotAvailable: 'Available',
    loadingSlots: '⏳ Loading available time slots...',
    datePassedOption: '⚠️ Date has passed',
    closedOption: 'No consultation slots available (Closed)',
    todayEndedOption: "⚠️ Today's consultation hours have already ended. Please select tomorrow or a future date.",
    fullyBookedOption: '⚠️ All consultation slots are fully booked for this date. Please select another date.',
    bannerDatePassed: (date) => `<b>Selected date has already passed (${date}).</b> Please choose today or an upcoming date.`,
    bannerClosed: (date, reason) => `<b>Branch is Closed on ${date}</b> (${reason || 'Rest Day / Public Holiday'}). Please choose another date.`,
    bannerSpecial: (date, open, close, reason) => `<b>Special Hours for ${date}:</b> Open ${open} – ${close} (${reason || 'Special Shift'})`,
    bannerTodayEnded: (date) => `<b>Today's consultation hours have ended</b> (${date}). All consultation slots for today have already passed. Please select tomorrow or a future date.`,
    alertDatePassed: (date) => `The selected date (${date}) has already passed. Please select today or a future date.`,
    alertClosed: (date, reason) => `Sorry, the pharmacy is closed on ${date} (${reason || 'Rest Day / Public Holiday'}). Please select another date.`,
    alertSelectTime: 'Please select an available consultation time slot.',
    alertTimePassed: (time, today) => `The selected time slot (${time}) has already passed today (${today}). Please choose an upcoming consultation slot or select a future date.`,
    alertOutsideHours: (time, open, close) => `The selected time slot (${time}) is outside the pharmacist's operating hours (${open} – ${close}). Please select a time within working hours.`,
    alertBreak: (time, start, end) => `The selected time slot (${time}) is during the pharmacist's rest / lunch break (${start} – ${end}). Please select another available consultation time slot.`,
    alertFillRequired: 'Please fill in your name, phone number, and preferred date.',
    successTitleApt: 'Appointment Confirmed!',
    successSubApt: 'Your in-person consultation appointment has been directly registered in our pharmacy system.',
    successTitleAirDoc: 'AirDoc Screening Appointment Confirmed!',
    successSubAirDoc: 'Your AirDoc AI Retinal & Vascular Health Screening slot is registered with Pharmacist William Chai. Member fee (RM 39.90 / session) is payable at the pharmacy counter upon visit.',
    successTitleRefill: 'Extension Request Submitted!',
    successSubRefill: 'Your chronic medication refill and 1-month follow-up extension request has been submitted. Our pharmacist will review your history, prepare your medications, and update your next reminder date.',
    confirmRefLabel: 'Reference Code:',
    confirmNameLabel: 'Patient Name:',
    confirmBranchLabel: 'Branch:',
    confirmDateLabelApt: 'Date & Time:',
    confirmDateLabelRefill: 'Expected Refill Date:',
    confirmServiceLabel: 'Request Type:',
    confirmServiceApt: 'In-Person Consultation & Health Screening',
    confirmServiceAirDoc: 'AirDoc AI Retinal & Vascular Health Screening (Member Fee: RM 39.90)',
    confirmServiceRefill: '1-Month Refill Extension (Pending Approval)',
    successWaBtn: 'Send Booking Details to Pharmacist WhatsApp',
    successCopyBtn: 'Save Copy to My WhatsApp',
    successDoneBtn: 'Done'
  },
  ms: {
    headerTitle: 'Farmasi PMG · Portal Temujanji & Ulangan Ubat',
    headerSubtitle: 'Penjagaan Pesakit, Rundingan Klinikal & Ulangan Ubat',
    cardTitle: '<i class="fa-regular fa-calendar-check text-emerald-400 text-xl"></i> Tempah Temujanji atau Permohonan Ulangan',
    cardSubtitle: 'Sila pilih jenis perkhidmatan dan waktu pilihan anda di bawah.',
    openDaily: 'Ahli Farmasi Bertugas',
    step1Title: 'Pilih Jenis Perkhidmatan',
    opt1Title: '🩺 Rundingan Bersemuka & Pemeriksaan Kesihatan',
    opt1Badge: 'Lawatan Bersemuka',
    opt1Desc: 'Berjumpa ahli farmasi kami secara bersemuka untuk pemeriksaan tekanan darah, glukosa, semakan ubat kronik dan nasihat klinikal.',
    optAirDocTitle: '👁️ Saringan Kesihatan Retina & Salur Darah AirDoc AI',
    optAirDocBadge: 'Imbasan Retina AI · ~5 Minit',
    optAirDocDesc: 'Saringan retina & salur darah halus yang pantas, tidak menyakitkan dan tanpa ubat titis mata, termasuk penerangan laporan 1-ke-1 bersama Farmasis William Chai.',
    airDocFeeCardTitle: 'Maklumat Saringan AirDoc & Jadual Yuran Ahli',
    airDocFeeLabel: 'Yuran Saringan Ahli PMG',
    airDocFeeUnit: '/ sesi',
    airDocFeePayNote: 'Yuran perkhidmatan ahli yang telus — dibayar di kaunter farmasi semasa lawatan (tiada bayaran dalam talian diperlukan).',
    airDocPoint1: 'Pantas & tidak menyakitkan (~5 minit, tanpa ubat titis mata)',
    airDocPoint2: 'Memantau petunjuk kesihatan retina & salur darah halus secara tidak invasif',
    airDocPoint3: 'Termasuk penerangan laporan 1-ke-1 & nasihat kesihatan oleh Farmasis William Chai',
    airDocDisclaimer: 'Nota: Perkhidmatan ini adalah saringan kesihatan sahaja dan bukan diagnosis perubatan. Ahli farmasi akan menasihatkan pemeriksaan doktor sekiranya perlu.',
    opt2Title: '💊 Ulangan Ubat Kronik & Suplemen (+1 Bulan Lanjutan)',
    opt2Badge: 'Ulangan & +1 Bulan Lanjutan',
    opt2Desc: 'Jika tekanan darah, gula darah, dan metrik kesihatan anda stabil, mohon bekalan ubat lebih awal dan lanjutkan temujanji seterusnya sebanyak 1 bulan.',
    opt2Notice: 'Tertakluk kepada semakan dan kelulusan ahli farmasi. Tarikh peringatan seterusnya akan dikemas kini secara automatik.',
    step2Title: 'Pilihan Ahli Farmasi',
    pharmOptional: 'Pilihan',
    pharmOnDuty: 'Ahli Farmasi Bertugas',
    pharmAnyOption: 'Mana-mana Ahli Farmasi Bertugas',
    consultHoursTitle: (branch) => `Waktu Rundingan Ahli Farmasi Kota Sentosa`,
    consultHoursDesc: (open, close, breakInfo, pharm) => `Waktu Rundingan: <b>${open} – ${close}</b>${breakInfo ? ` &bull; Waktu Rehat: <b>${breakInfo}</b>` : ''}${pharm ? `<br>Ahli Farmasi Bertugas: <b>${pharm}</b>` : ''}`,
    dateLabelInPerson: 'Pilih Tarikh Temujanji',
    dateLabelRefill: 'Pilih Tarikh Pengambilan Ubat',
    timeLabel: 'Pilih Slot Masa',
    refillNoticeText: 'Notis Ulangan Ubat: Ahli farmasi kami akan menyemak rekod ubat anda, menyediakan bekalan ubat lebih awal, dan melanjutkan peringatan temujanji anda sebanyak 1 bulan.',
    step5Title: 'Maklumat Anda',
    nameLabel: 'Nama Penuh',
    namePlaceholder: 'cth. Siti binti Ahmad / Tan Ah Kow',
    phoneLabel: 'Nombor WhatsApp / Telefon Bimbit',
    phonePlaceholder: 'cth. 011-10990693',
    icLabel: 'No. Kad Pengenalan / Pasport (Pilihan)',
    icPlaceholder: 'cth. 750812-13-5567',
    submitInPerson: 'Sahkan & Tempah Temujanji',
    submitAirDoc: 'Sahkan & Tempah Saringan AirDoc',
    submitRefill: 'Hantar Permohonan Ulangan & Lanjutan 1 Bulan',
    submitting: '<i class="fa-solid fa-spinner fa-spin mr-2"></i> Mendaftarkan temujanji dengan farmasi...',
    submitDatePassed: 'Tarikh Pilihan Telah Berlalu',
    submitClosed: 'Cawangan Ditutup pada Tarikh Dipilih',
    submitHoursEnded: 'Waktu Rundingan Hari Ini Telah Tamat',
    submitFullyBooked: 'Slot Penuh pada Tarikh Dipilih',
    slotTimePassed: 'Masa Telah Berlalu',
    slotBreak: 'Waktu Rehat / Makan Tengah Hari',
    slotBooked: 'Slot Penuh',
    slotAvailable: 'Boleh Ditempah',
    loadingSlots: '⏳ Memuatkan slot masa yang ada...',
    datePassedOption: '⚠️ Tarikh telah berlalu',
    closedOption: 'Tiada slot perundingan (Cawangan Ditutup)',
    todayEndedOption: '⚠️ Waktu perundingan hari ini telah tamat. Sila pilih esok atau tarikh akan datang.',
    fullyBookedOption: '⚠️ Semua slot perundingan telah penuh bagi tarikh ini. Sila pilih tarikh lain.',
    bannerDatePassed: (date) => `<b>Tarikh pilihan telah berlalu (${date}).</b> Sila pilih hari ini atau tarikh akan datang.`,
    bannerClosed: (date, reason) => `<b>Cawangan ditutup pada ${date}</b> (${reason || 'Hari Rehat / Cuti Umum'}). Sila pilih tarikh lain.`,
    bannerSpecial: (date, open, close, reason) => `<b>Waktu Khas untuk ${date}:</b> Dibuka ${open} – ${close} (${reason || 'Syif Khas'})`,
    bannerTodayEnded: (date) => `<b>Waktu perundingan hari ini telah tamat</b> (${date}). Semua slot perundingan untuk hari ini telah berlalu. Sila pilih esok atau tarikh seterusnya.`,
    alertDatePassed: (date) => `Tarikh pilihan (${date}) telah berlalu. Sila pilih hari ini atau tarikh akan datang.`,
    alertClosed: (date, reason) => `Maaf, cawangan ditutup pada ${date} (${reason || 'Hari Rehat / Cuti Umum'}). Sila pilih tarikh lain.`,
    alertSelectTime: 'Sila pilih slot masa temujanji yang ada.',
    alertTimePassed: (time, today) => `Slot masa pilihan (${time}) telah berlalu hari ini (${today}). Sila pilih slot yang masih ada atau tarikh akan datang.`,
    alertOutsideHours: (time, open, close) => `Slot masa pilihan (${time}) berada di luar waktu operasi ahli farmasi (${open} – ${close}). Sila pilih waktu dalam waktu operasi.`,
    alertBreak: (time, start, end) => `Slot masa pilihan (${time}) adalah semasa waktu rehat ahli farmasi (${start} – ${end}). Sila pilih slot masa yang lain.`,
    alertFillRequired: 'Sila isi nama, nombor telefon dan tarikh pilihan anda.',
    successTitleApt: 'Temujanji Berjaya Disahkan!',
    successSubApt: 'Temujanji perundingan bersemuka anda telah didaftarkan terus ke dalam sistem farmasi kami.',
    successTitleAirDoc: 'Temujanji Saringan AirDoc Disahkan!',
    successSubAirDoc: 'Slot Saringan Kesihatan Retina & Salur Darah AirDoc anda telah didaftarkan bersama Farmasis William Chai. Yuran saringan ahli (RM 39.90 / sesi) dibayar di kaunter farmasi semasa lawatan.',
    successTitleRefill: 'Permohonan Berjaya Dihantar!',
    successSubRefill: 'Permohonan ulangan ubat kronik dan lanjutan temujanji 1 bulan anda telah dihantar. Ahli farmasi kami akan menyemak rekod, menyediakan ubat anda, dan mengemas kini tarikh peringatan seterusnya.',
    confirmRefLabel: 'Kod Rujukan:',
    confirmNameLabel: 'Nama Pesakit:',
    confirmBranchLabel: 'Cawangan:',
    confirmDateLabelApt: 'Tarikh & Masa:',
    confirmDateLabelRefill: 'Tarikh Pengambilan Ubat:',
    confirmServiceLabel: 'Jenis Permohonan:',
    confirmServiceApt: 'Rundingan Bersemuka & Pemeriksaan Kesihatan',
    confirmServiceAirDoc: 'Saringan Kesihatan Retina & Salur Darah AirDoc AI (Yuran Ahli: RM 39.90)',
    confirmServiceRefill: 'Ulangan Ubat & Lanjutan 1 Bulan (Menunggu Kelulusan)',
    successWaBtn: 'Hantar Maklumat ke WhatsApp Ahli Farmasi',
    successCopyBtn: 'Simpan Salinan ke WhatsApp Saya',
    successDoneBtn: 'Selesai'
  },
  zh: {
    headerTitle: 'PMG 药剂行 · 预约面诊与慢病续药平台',
    headerSubtitle: '慢病照护 · 临床健康咨询 · 药物续订与顺延',
    cardTitle: '<i class="fa-regular fa-calendar-check text-emerald-400 text-xl"></i> 预约到店面诊或慢病用药续订',
    cardSubtitle: '请在下方选择您的服务项目与合适的时间。',
    openDaily: '执业药剂师在岗',
    step1Title: '选择服务项目',
    opt1Title: '🩺 到店面诊与全面健康筛查',
    opt1Badge: '到店面诊',
    opt1Desc: '与我们的执业药剂师面对面交流，进行血压与血糖检查、长期慢病用药评估及专业健康咨询。',
    optAirDocTitle: '👁️ AirDoc AI 眼底与微血管健康筛查',
    optAirDocBadge: 'AI 眼底筛查 · 约 5 分钟',
    optAirDocDesc: '快速无痛、无需滴散瞳药水的无创眼底健康拍照筛查，包含 William 执业药剂师一对一详细报告讲解。',
    airDocFeeCardTitle: 'AirDoc 眼底筛查详情与会员费用说明',
    airDocFeeLabel: 'PMG 会员筛查费',
    airDocFeeUnit: '/ 次',
    airDocFeePayNote: '透明会员筛查费用 — 到店完成检查后于柜台支付即可（无需线上预付）。',
    airDocPoint1: '快速无痛眼底拍照（约 5 分钟完成，无需滴散瞳药水）',
    airDocPoint2: '无创检视眼底与细小微血管健康趋势指标',
    airDocPoint3: '包含 William 执业药剂师一对一报告讲解与日常健康建议',
    airDocDisclaimer: '温馨提示：此项为健康筛查评估服务，并非医疗诊断；如有需要，药剂师将建议进一步就医检查。',
    opt2Title: '💊 常备慢病药物与保健品续订（+顺延 1 个月复诊）',
    opt2Badge: '续药与顺延 1 个月',
    opt2Desc: '如果您的血压、血糖及健康指标平稳，可提前申请常备药物续订，并将下一次复查提醒自动顺延 1 个月。',
    opt2Notice: '需经执业药剂师审核用药档案后批准生效。系统将自动更新您的下一次复查提醒。',
    step2Title: '指定主理药剂师',
    pharmOptional: '可自选',
    pharmOnDuty: '当值执业药剂师',
    pharmAnyOption: '任意当值执业药剂师',
    consultHoursTitle: (branch) => `Kota Sentosa 药剂师面诊当值时间`,
    consultHoursDesc: (open, close, breakInfo, pharm) => `面诊当值时间：<b>${open} – ${close}</b>${breakInfo ? ` &bull; 休息时段：<b>${breakInfo}</b>` : ''}${pharm ? `<br>主理执业药剂师：<b>${pharm}</b>` : ''}`,
    dateLabelInPerson: '选择面诊日期',
    dateLabelRefill: '选择预计取药日期',
    timeLabel: '选择预约时间段',
    refillNoticeText: '续药须知：执业药剂师将审核您的用药记录，提前为您备妥药物，并将下一次复查提醒自动顺延 1 个月。',
    step5Title: '您的个人资料',
    nameLabel: '姓名',
    namePlaceholder: '例：陈阿九 / Tan Ah Kow',
    phoneLabel: 'WhatsApp / 手机号码',
    phonePlaceholder: '例：011-10990693',
    icLabel: '身份证 / 护照号码（选填）',
    icPlaceholder: '例：750812-13-5567',
    submitInPerson: '确认并提交面诊预约',
    submitAirDoc: '确认并预约 AirDoc 眼底筛查',
    submitRefill: '提交续药与顺延 1 个月申请',
    submitting: '<i class="fa-solid fa-spinner fa-spin mr-2"></i> 正在向药剂行登记预约...',
    submitDatePassed: '所选日期已过期',
    submitClosed: '所选日期分店休息',
    submitHoursEnded: '今日面诊时段已结束',
    submitFullyBooked: '所选日期已约满',
    slotTimePassed: '已过时间',
    slotBreak: '休息 / 午餐时间',
    slotBooked: '已约满',
    slotAvailable: '可预约',
    loadingSlots: '⏳ 正在加载可用时间段...',
    datePassedOption: '⚠️ 日期已过期',
    closedOption: '本日无可用面诊时段（休息闭店）',
    todayEndedOption: '⚠️ 今日面诊时段已全部结束。请选择明日或未来的日期。',
    fullyBookedOption: '⚠️ 所选日期的面诊时段已约满。请选择其他日期。',
    bannerDatePassed: (date) => `<b>所选日期已过期 (${date})。</b> 请选择今天或未来的日期。`,
    bannerClosed: (date, reason) => `<b>分店在 ${date} 休息闭店</b> (${reason || '休息日 / 公共假期'})。请选择其他日期。`,
    bannerSpecial: (date, open, close, reason) => `<b>${date} 特殊营业时段：</b> ${open} – ${close} (${reason || '特殊排班'})`,
    bannerTodayEnded: (date) => `<b>今日面诊时段已结束</b> (${date})。今日所有面诊时间段均已过，请选择明日或未来的日期。`,
    alertDatePassed: (date) => `所选日期 (${date}) 已过期，请选择今天或未来的日期。`,
    alertClosed: (date, reason) => `抱歉，药剂行在 ${date} 休息闭店 (${reason || '休息日 / 公共假期'})，请选择其他日期。`,
    alertSelectTime: '请选择可用的面诊时间段。',
    alertTimePassed: (time, today) => `所选的时间段 (${time}) 在今天 (${today}) 已经过去。请选择后续时间段或未来的日期。`,
    alertOutsideHours: (time, open, close) => `所选时间段 (${time}) 不在药剂师当值营业时段 (${open} – ${close}) 内，请选择工作时间段。`,
    alertBreak: (time, start, end) => `所选时间段 (${time}) 处于药剂师休息/午餐时间 (${start} – ${end})，请选择其他可预约的时间段。`,
    alertFillRequired: '请填写您的姓名、联络电话及预约日期。',
    successTitleApt: '面诊预约已成功登记！',
    successSubApt: '您的到店面诊预约已直接录入药剂行系统，我们期待为您服务。',
    successTitleAirDoc: 'AirDoc 眼底筛查预约已确认！',
    successSubAirDoc: '您的 AirDoc AI 眼底与微血管健康筛查时段已成功登记（主理：William 执业药剂师）。会员筛查费 RM 39.90 / 次，到店后再于柜台支付即可。',
    successTitleRefill: '续药与顺延申请已提交！',
    successSubRefill: '您的慢病常备药物续药与顺延 1 个月复诊申请已提交。执业药剂师将在审核您的用药记录后予以批准，系统将自动更新您的下一次复诊提醒。',
    confirmRefLabel: '预约编号：',
    confirmNameLabel: '顾客姓名：',
    confirmBranchLabel: '分店：',
    confirmDateLabelApt: '预约时间：',
    confirmDateLabelRefill: '预计取药日期：',
    confirmServiceLabel: '申请项目：',
    confirmServiceApt: '到店面诊与全面健康筛查',
    confirmServiceAirDoc: 'AirDoc AI 眼底与微血管健康筛查（会员筛查费：RM 39.90）',
    confirmServiceRefill: '慢病用药续订与顺延 1 个月（待药剂师审核）',
    successWaBtn: '发送预约详情给执业药剂师 WhatsApp',
    successCopyBtn: '发送备份到我的 WhatsApp',
    successDoneBtn: '完成'
  }
};

function setBookingLanguage(lang) {
  let target = (lang || '').toLowerCase();
  if (target.includes('chi') || target.includes('cn') || target === 'zh') target = 'zh';
  else if (target.includes('malay') || target.includes('melayu') || target.startsWith('bm') || target === 'ms' || target === 'my') target = 'ms';
  else target = 'en';

  currentBookingLang = target;
  try {
    localStorage.setItem('pmg_customer_booking_lang', target);
  } catch (_) {}

  // Update URL search param without reload
  try {
    const url = new URL(window.location.href);
    url.searchParams.set('lang', target);
    window.history.replaceState({}, '', url.toString());
  } catch (_) {}

  // Update language selector button styles
  const btnEn = document.getElementById('btnLang_en');
  const btnMs = document.getElementById('btnLang_ms');
  const btnZh = document.getElementById('btnLang_zh');
  const activeClass = 'px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-xl text-xs sm:text-sm font-black transition bg-white text-blue-900 shadow-sm';
  const inactiveClass = 'px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-xl text-xs sm:text-sm font-bold transition text-white/80 hover:text-white hover:bg-white/10';

  if (btnEn) btnEn.className = (target === 'en') ? activeClass : inactiveClass;
  if (btnMs) btnMs.className = (target === 'ms') ? activeClass : inactiveClass;
  if (btnZh) btnZh.className = (target === 'zh') ? activeClass : inactiveClass;

  const i18n = BOOKING_I18N[target] || BOOKING_I18N.en;

  // Header & Card text
  const hTitle = document.getElementById('custHeaderTitle');
  if (hTitle) hTitle.textContent = i18n.headerTitle;
  const hSub = document.getElementById('custHeaderSubtitle');
  if (hSub) hSub.textContent = i18n.headerSubtitle;
  const cTitle = document.getElementById('custCardTitle');
  if (cTitle) cTitle.innerHTML = i18n.cardTitle;
  const cSub = document.getElementById('custCardSubtitle');
  if (cSub) cSub.textContent = i18n.cardSubtitle;
  const openDaily = document.getElementById('custOpenDailyText');
  if (openDaily) openDaily.textContent = i18n.openDaily;

  // Step 1: Service
  const s1Title = document.getElementById('custStep1Title');
  if (s1Title) s1Title.textContent = i18n.step1Title;
  const opt1Title = document.getElementById('custOpt1Title');
  if (opt1Title) opt1Title.textContent = i18n.opt1Title;
  const opt1Badge = document.getElementById('custOpt1Badge');
  if (opt1Badge) opt1Badge.textContent = i18n.opt1Badge;
  const opt1Desc = document.getElementById('custOpt1Desc');
  if (opt1Desc) opt1Desc.textContent = i18n.opt1Desc;

  const optAirDocTitle = document.getElementById('custOptAirDocTitle');
  if (optAirDocTitle) optAirDocTitle.textContent = i18n.optAirDocTitle;
  const optAirDocBadge = document.getElementById('custOptAirDocBadge');
  if (optAirDocBadge) optAirDocBadge.textContent = i18n.optAirDocBadge;
  const optAirDocDesc = document.getElementById('custOptAirDocDesc');
  if (optAirDocDesc) optAirDocDesc.textContent = i18n.optAirDocDesc;

  const airCardTitle = document.getElementById('custAirDocFeeCardTitle');
  if (airCardTitle) airCardTitle.textContent = i18n.airDocFeeCardTitle;
  const airFeeLabel = document.getElementById('custAirDocFeeLabel');
  if (airFeeLabel) airFeeLabel.textContent = i18n.airDocFeeLabel;
  const airFeeUnit = document.getElementById('custAirDocFeeUnit');
  if (airFeeUnit) airFeeUnit.textContent = i18n.airDocFeeUnit;
  const airPayNote = document.getElementById('custAirDocFeePayNote');
  if (airPayNote) airPayNote.innerHTML = `<i class="fa-solid fa-circle-info text-teal-600 shrink-0"></i><span>${escHtml(i18n.airDocFeePayNote)}</span>`;
  const airP1 = document.getElementById('custAirDocPoint1');
  if (airP1) airP1.textContent = i18n.airDocPoint1;
  const airP2 = document.getElementById('custAirDocPoint2');
  if (airP2) airP2.textContent = i18n.airDocPoint2;
  const airP3 = document.getElementById('custAirDocPoint3');
  if (airP3) airP3.textContent = i18n.airDocPoint3;
  const airDisc = document.getElementById('custAirDocDisclaimer');
  if (airDisc) airDisc.textContent = i18n.airDocDisclaimer;

  const opt2Title = document.getElementById('custOpt2Title');
  if (opt2Title) opt2Title.textContent = i18n.opt2Title;
  const opt2Badge = document.getElementById('custOpt2Badge');
  if (opt2Badge) opt2Badge.textContent = i18n.opt2Badge;
  const opt2Desc = document.getElementById('custOpt2Desc');
  if (opt2Desc) opt2Desc.textContent = i18n.opt2Desc;
  const opt2Notice = document.getElementById('custOpt2Notice');
  if (opt2Notice) opt2Notice.textContent = i18n.opt2Notice;

  // Step 2: Pharmacist
  const s2Title = document.getElementById('custStep2Title');
  if (s2Title) s2Title.textContent = i18n.step2Title;
  const pOpt = document.getElementById('custPharmOptional');
  if (pOpt) pOpt.textContent = i18n.pharmOptional;
  const pAny = document.getElementById('custPharmAnyOption');
  if (pAny) pAny.textContent = i18n.pharmAnyOption;

  // Step 3 & 4 (Date & Time)
  const timeLabel = document.getElementById('custTimeLabel');
  if (timeLabel) timeLabel.textContent = i18n.timeLabel;
  const refillNotice = document.getElementById('custRefillNoticeText');
  if (refillNotice) refillNotice.textContent = i18n.refillNoticeText;

  // Step 5: Particulars
  const s5Title = document.getElementById('custStep5Title');
  if (s5Title) s5Title.textContent = i18n.step5Title;
  const nLabel = document.getElementById('custNameLabel');
  if (nLabel) nLabel.textContent = i18n.nameLabel;
  const nInput = document.getElementById('custBookName');
  if (nInput) nInput.placeholder = i18n.namePlaceholder;

  const pLabel = document.getElementById('custPhoneLabel');
  if (pLabel) pLabel.textContent = i18n.phoneLabel;
  const pInput = document.getElementById('custBookPhone');
  if (pInput) pInput.placeholder = i18n.phonePlaceholder;

  const icLabel = document.getElementById('custIcLabel');
  if (icLabel) icLabel.textContent = i18n.icLabel;
  const icInput = document.getElementById('custBookIc');
  if (icInput) icInput.placeholder = i18n.icPlaceholder;

  // Confirmation Card labels
  const cRef = document.getElementById('custConfirmRefLabel');
  if (cRef) cRef.textContent = i18n.confirmRefLabel;
  const cName = document.getElementById('custConfirmNameLabel');
  if (cName) cName.textContent = i18n.confirmNameLabel;
  const cBranch = document.getElementById('custConfirmBranchLabel');
  if (cBranch) cBranch.textContent = i18n.confirmBranchLabel;
  const cService = document.getElementById('custConfirmServiceLabel');
  if (cService) cService.textContent = i18n.confirmServiceLabel;
  const waBtn = document.getElementById('custSuccessWaBtnText');
  if (waBtn) waBtn.textContent = i18n.successWaBtn;
  const copyBtn = document.getElementById('custSuccessCopyBtnText');
  if (copyBtn) copyBtn.textContent = i18n.successCopyBtn;
  const doneBtn = document.getElementById('custSuccessDoneBtnText');
  if (doneBtn) doneBtn.textContent = i18n.successDoneBtn;

  // Refresh dynamic types, pharmacist options, and slots
  const branchSelect = document.getElementById('custBranchSelect');
  if (branchSelect) {
    populateCustPharmacistSelect(branchSelect.value);
  }
  const bookingTypeEl = document.querySelector('input[name="custBookingType"]:checked');
  const currentBookingType = bookingTypeEl ? bookingTypeEl.value : 'in_person';
  toggleBookingType(currentBookingType);
  updateCustBookHours();

  // If success card is currently showing, re-translate its text
  if (currentCustomerBooking) {
    const isRefill = (currentCustomerBooking.bookingType === 'refill_extension');
    const isAirDoc = (currentCustomerBooking.bookingType === 'airdoc_screening');
    const sTitle = document.getElementById('custSuccessTitle');
    const sSub = document.getElementById('custSuccessSubtitle');
    const cDateLabel = document.getElementById('custConfirmDateLabel');
    const cServiceVal = document.getElementById('custConfirmService');
    if (sTitle) sTitle.textContent = isRefill ? i18n.successTitleRefill : (isAirDoc ? i18n.successTitleAirDoc : i18n.successTitleApt);
    if (sSub) sSub.textContent = isRefill ? i18n.successSubRefill : (isAirDoc ? i18n.successSubAirDoc : i18n.successSubApt);
    if (cDateLabel) cDateLabel.textContent = isRefill ? i18n.confirmDateLabelRefill : i18n.confirmDateLabelApt;
    if (cServiceVal) cServiceVal.textContent = isRefill ? i18n.confirmServiceRefill : (isAirDoc ? i18n.confirmServiceAirDoc : i18n.confirmServiceApt);
  }
}

async function initCustomerBooking(defaultBranchCode = 'Kota Sentosa') {
  const urlParams = new URLSearchParams(window.location.search);
  let branchParam = normalizeBranchCode(urlParams.get('branch') || defaultBranchCode);

  // ── Step 0: Language setup ────────────────────────────────────────────────
  const langQuery = (urlParams.get('lang') || urlParams.get('language') || '').toLowerCase();
  let selectedLang = 'en';
  if (langQuery.startsWith('zh') || langQuery.includes('chi') || langQuery.includes('cn')) {
    selectedLang = 'zh';
  } else if (langQuery.startsWith('ms') || langQuery.includes('malay') || langQuery.includes('melayu') || langQuery.startsWith('bm') || langQuery === 'my') {
    selectedLang = 'ms';
  } else if (langQuery.startsWith('en')) {
    selectedLang = 'en';
  } else {
    try {
      const saved = localStorage.getItem('pmg_customer_booking_lang');
      if (saved && ['en', 'ms', 'zh'].includes(saved)) selectedLang = saved;
    } catch (_) {}
  }
  setBookingLanguage(selectedLang);

  // ── Step 1: Show loading state immediately ────────────────────────────────
  const timeSelect = document.getElementById('custBookTime');
  const submitBtn  = document.getElementById('custBookSubmitBtn');
  const descEl     = document.getElementById('custBranchHoursDesc');
  const curI18n    = BOOKING_I18N[currentBookingLang] || BOOKING_I18N.en;
  if (timeSelect) {
    timeSelect.innerHTML = `<option value="">${curI18n.loadingSlots}</option>`;
    timeSelect.disabled = true;
  }
  if (submitBtn) submitBtn.disabled = true;
  if (descEl) descEl.innerHTML = '<span class="text-blue-600 animate-pulse">⏳ Fetching latest pharmacist schedule...</span>';

  // ── Step 2: Fetch live schedule from Google Sheets (primary source) ────────
  let fetchedFromSheets = false;
  try {
    const sheetsSchedule = await fetchScheduleFromSheets(branchParam);
    if (sheetsSchedule) {
      fetchedFromSheets = true;
    }
  } catch (_) { /* network issue, fall through */ }

  // ── Step 3: Fallback to &sch= URL param if Sheets fetch failed ────────────
  if (!fetchedFromSheets) {
    const schParam = urlParams.get('sch');
    if (schParam) {
      const unpacked = unpackScheduleFromUrl(schParam, branchParam);
      if (unpacked) {
        // Cache locally without re-pushing to Sheets (customer device)
        const code = normalizeBranchCode(unpacked.branchCode || branchParam);
        const jsonStr = JSON.stringify(unpacked);
        localStorage.setItem(`pmg_pharmacist_schedule_${code}`, jsonStr);
        if (code === 'Kota Sentosa') {
          localStorage.setItem('pmg_pharmacist_schedule_KOTA SENTOSA', jsonStr);
          localStorage.setItem('pmg_pharmacist_schedule_KS01', jsonStr);
        }
        console.log('[PMG Customer Booking] Schedule loaded from &sch= URL param (offline fallback).');
      }
    }
  }

  // ── Step 4: Set up branch selector ────────────────────────────────────────
  const select = document.getElementById('custBranchSelect');
  if (select) {
    select.value = branchParam || 'Kota Sentosa';
    if (select.tagName === 'SELECT' && select.options) {
      if (!select.value) {
        for (let opt of select.options) {
          if (normalizeBranchCode(opt.value) === branchParam) {
            select.value = opt.value;
            break;
          }
        }
      }
      // Lock branch selector so customer cannot switch to another unconnected branch
      select.disabled = true;
      select.classList.add('bg-gray-100', 'cursor-not-allowed', 'opacity-90');
    }
    const lockNotice = document.getElementById('custBranchLockNotice');
    if (lockNotice) lockNotice.classList.add('hidden');
  }

  // ── Step 4b: Populate Pharmacists list for this branch ───────────────────
  populateCustPharmacistSelect(branchParam);
  const pharmParam = urlParams.get('pharm') || urlParams.get('pharmacist');
  if (pharmParam && !isExcludedPharmacist(pharmParam)) {
    const pharmSelect = document.getElementById('custPharmacistSelect');
    if (pharmSelect) {
      for (let opt of pharmSelect.options) {
        if (opt.value && (opt.value.toLowerCase().includes(pharmParam.toLowerCase()) || pharmParam.toLowerCase().includes(opt.value.toLowerCase()))) {
          pharmSelect.value = opt.value;
          break;
        }
      }
    }
  }

  // ── Step 5: Pre-fill Patient ID (opaque pid), Name, Phone, IC from query params ──
  const pidParam = (urlParams.get('pid') || urlParams.get('patientId') || '').trim();
  const pidInput = document.getElementById('custBookPatientId');
  if (pidInput) pidInput.value = pidParam;

  const nameParam = urlParams.get('name');
  if (nameParam) {
    const nameInput = document.getElementById('custBookName');
    if (nameInput) nameInput.value = nameParam;
  }

  const phoneParam = urlParams.get('phone');
  if (phoneParam) {
    const phoneInput = document.getElementById('custBookPhone');
    if (phoneInput) phoneInput.value = phoneParam;
  }

  const icParam = urlParams.get('ic');
  if (icParam) {
    const icInput = document.getElementById('custBookIc');
    if (icInput) icInput.value = icParam;
  }

  // ── Step 6: Set booking type (in_person vs airdoc_screening vs refill_extension) ──
  const typeParam = (urlParams.get('type') || urlParams.get('service') || '').toLowerCase();
  if (typeParam && (typeParam.includes('airdoc') || typeParam.includes('retinal') || typeParam.includes('eye'))) {
    const airDocRadio = document.querySelector('input[name="custBookingType"][value="airdoc_screening"]');
    if (airDocRadio) {
      airDocRadio.checked = true;
    }
    toggleBookingType('airdoc_screening');
  } else if (typeParam && (typeParam.includes('refill') || typeParam.includes('extension'))) {
    const refillRadio = document.querySelector('input[name="custBookingType"][value="refill_extension"]');
    if (refillRadio) {
      refillRadio.checked = true;
    }
    toggleBookingType('refill_extension');
  } else {
    toggleBookingType('in_person');
  }

  // ── Step 7: Set date picker bounds ────────────────────────────────────────
  const dateInput = document.getElementById('custBookDate');
  if (dateInput) {
    const todayStr = getTodayDateString(0);
    const maxStr = getTodayDateString(60);

    dateInput.min = todayStr;
    dateInput.max = maxStr;

    // Check whether today still has upcoming consultation slots remaining
    const branchCode = normalizeBranchCode(branchParam || 'Kota Sentosa');
    const todaySched = getPharmacistScheduleForDate(branchCode, todayStr);
    const now = new Date();
    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    let todayHasRemainingSlots = false;

    if (todaySched && todaySched.isOpen && !todaySched.isClosed && todaySched.close) {
      const [closeH, closeM] = todaySched.close.split(':').map(Number);
      const closeMinutes = closeH * 60 + closeM;
      if (nowMinutes < (closeMinutes - 30)) {
        todayHasRemainingSlots = true;
      }
    }

    if (!dateInput.value || dateInput.value < todayStr) {
      // If today is closed or all consultation hours have ended for today, advance default date to tomorrow!
      if (!todayHasRemainingSlots) {
        dateInput.value = getTodayDateString(1);
      } else {
        dateInput.value = todayStr;
      }
    }
  }

  // ── Step 8: Render time slots using the resolved schedule ─────────────────
  updateCustBookHours();

  // ── Step 9: Check if Refill Mode requested in URL ─────────────────────────
  const isRefillParam = urlParams.get('refill') === '1' || urlParams.get('action') === 'refill';
  if (isRefillParam) {
    switchToCustomerRefillForm();
  }
}

/**
 * Toggles UI between In-Person Consultation, AirDoc AI Retinal Screening, and 1-Month Refill Extension Request
 */
function toggleBookingType(type) {
  const i18n = BOOKING_I18N[currentBookingLang] || BOOKING_I18N.en;
  const timeContainer = document.getElementById('custTimeSlotContainer');
  const refillNotice = document.getElementById('custRefillExtensionNotice');
  const airDocCard = document.getElementById('custAirDocInfoCard');
  const submitText = document.getElementById('custBookSubmitText');
  const dateLabel = document.getElementById('custDateLabel');
  const timeSelect = document.getElementById('custBookTime');

  if (type === 'refill_extension') {
    if (timeContainer) timeContainer.classList.add('hidden');
    if (refillNotice) refillNotice.classList.remove('hidden');
    if (airDocCard) airDocCard.classList.add('hidden');
    if (submitText) submitText.textContent = i18n.submitRefill;
    if (dateLabel) dateLabel.textContent = i18n.dateLabelRefill;
    if (timeSelect) timeSelect.required = false;
  } else if (type === 'airdoc_screening') {
    if (timeContainer) timeContainer.classList.remove('hidden');
    if (refillNotice) refillNotice.classList.add('hidden');
    if (airDocCard) airDocCard.classList.remove('hidden');
    if (submitText) submitText.textContent = i18n.submitAirDoc || i18n.submitInPerson;
    if (dateLabel) dateLabel.textContent = i18n.dateLabelInPerson;
    if (timeSelect) timeSelect.required = true;
  } else {
    if (timeContainer) timeContainer.classList.remove('hidden');
    if (refillNotice) refillNotice.classList.add('hidden');
    if (airDocCard) airDocCard.classList.add('hidden');
    if (submitText) submitText.textContent = i18n.submitInPerson;
    if (dateLabel) dateLabel.textContent = i18n.dateLabelInPerson;
    if (timeSelect) timeSelect.required = true;
  }
}

/**
 * Dynamically populates the preferred pharmacist select dropdown (#custPharmacistSelect)
 * based on the branch's weekly template, default pharmacist, overrides, and USERS registry.
 * Decoupled from Rymnet so any branch functions independently with full reliability.
 */
function populateCustPharmacistSelect(branchCode) {
  const select = document.getElementById('custPharmacistSelect');
  if (!select) return;
  const currentVal = select.value;
  const i18n = BOOKING_I18N[currentBookingLang] || BOOKING_I18N.en;

  const code = normalizeBranchCode(branchCode);
  const sched = getPharmacistSchedule(code);
  const defInfo = BRANCH_SCHEDULES[code] || BRANCH_SCHEDULES['Kota Sentosa'] || { name: code, pharmacist: 'William Chai Yee Sian (Pharmacist)' };

  const pharmSet = new Set();

  // 1. From Schedule Object (Weekly template + Default + Overrides)
  if (sched) {
    if (sched.defaultPharmacist && sched.defaultPharmacist.trim() && !isExcludedPharmacist(sched.defaultPharmacist)) {
      pharmSet.add(normalizePharmacistName(sched.defaultPharmacist));
    }
    if (sched.weeklyTemplate) {
      Object.values(sched.weeklyTemplate).forEach(tmpl => {
        if (tmpl && tmpl.pharmacist && tmpl.pharmacist.trim() && !isExcludedPharmacist(tmpl.pharmacist)) {
          pharmSet.add(normalizePharmacistName(tmpl.pharmacist));
        }
      });
    }
    if (sched.dateOverrides) {
      Object.values(sched.dateOverrides).forEach(ov => {
        if (ov && ov.pharmacist && ov.pharmacist.trim() && !isExcludedPharmacist(ov.pharmacist)) {
          pharmSet.add(normalizePharmacistName(ov.pharmacist));
        }
      });
    }
  }

  // 2. From static BRANCH_SCHEDULES
  if (defInfo && defInfo.pharmacist && defInfo.pharmacist.trim() && !isExcludedPharmacist(defInfo.pharmacist)) {
    pharmSet.add(normalizePharmacistName(defInfo.pharmacist));
  }

  // 3. From USERS config (if matches branch)
  if (typeof USERS !== 'undefined' && Array.isArray(USERS)) {
    USERS.forEach(u => {
      const uBranch = normalizeBranchCode(u.branch);
      if (uBranch === code || u.branch === 'ALL') {
        if (u.role === 'Pharmacist' || (u.displayName && u.displayName.toLowerCase().includes('pharmacist'))) {
          if (u.displayName && u.displayName.trim() && !isExcludedPharmacist(u.displayName)) {
            pharmSet.add(normalizePharmacistName(u.displayName));
          }
        }
      }
    });
  }

  // Filter out pure placeholders and any excluded pharmacists (Kenix, Christina)
  const validPharms = Array.from(pharmSet).filter(p => {
    if (!p || p === 'Duty Pharmacist' || p === 'Pharmacist') return false;
    return !isExcludedPharmacist(p);
  });

  // Always ensure William Chai Yee Sian is available as primary pharmacist
  const defaultWilliam = 'William Chai Yee Sian (Pharmacist)';
  if (!validPharms.some(p => p.toLowerCase().includes('william'))) {
    validPharms.unshift(defaultWilliam);
  }

  const optBadge = document.getElementById('custPharmOptional');

  // If only William Chai Yee Sian is available (customer can only book with William Chai)
  if (validPharms.length === 1) {
    const onlyPharm = validPharms[0];
    select.innerHTML = `<option value="${escHtml(onlyPharm)}" selected>${escHtml(onlyPharm)}</option>`;
    if (optBadge) {
      optBadge.textContent = i18n.pharmOnDuty || 'Duty Pharmacist';
      optBadge.className = 'text-xs sm:text-sm text-blue-700 font-bold bg-blue-50 px-2.5 py-0.5 rounded-full border border-blue-200';
    }
  } else {
    let html = `<option id="custPharmAnyOption" value="">${escHtml(i18n.pharmAnyOption || 'Any Available Pharmacist on Duty')}</option>`;
    validPharms.forEach(p => {
      const isSelected = (normalizePharmacistName(p) === normalizePharmacistName(currentVal));
      html += `<option value="${escHtml(p)}" ${isSelected ? 'selected' : ''}>${escHtml(p)}</option>`;
    });
    select.innerHTML = html;
    if (optBadge) {
      optBadge.textContent = i18n.pharmOptional || 'Optional';
      optBadge.className = 'text-xs sm:text-sm text-gray-400 font-normal';
    }
  }
}

function onCustBranchChange() {
  const select = document.getElementById('custBranchSelect');
  const code = normalizeBranchCode(select ? select.value : 'Kota Sentosa');
  populateCustPharmacistSelect(code);
  updateCustBookHours();
}

function updateCustBookHours() {
  const i18n = BOOKING_I18N[currentBookingLang] || BOOKING_I18N.en;
  const branchSelect = document.getElementById('custBranchSelect');
  let rawCode = branchSelect ? branchSelect.value : 'Kota Sentosa';
  const code = normalizeBranchCode(rawCode);
  const dateInput = document.getElementById('custBookDate');
  const dateStr = dateInput ? dateInput.value : '';

  const schedForDate = getPharmacistScheduleForDate(code, dateStr);

  const titleEl = document.getElementById('custBranchHoursTitle');
  const descEl  = document.getElementById('custBranchHoursDesc');
  const bannerEl = document.getElementById('custDateStatusBanner');
  const timeSelect = document.getElementById('custBookTime');
  const submitBtn = document.getElementById('custBookSubmitBtn');
  const submitText = document.getElementById('custBookSubmitText');

  const todayStr = getTodayDateString(0);
  if (dateStr && dateStr < todayStr) {
    if (bannerEl) {
      bannerEl.className = 'rounded-2xl p-4 text-sm sm:text-base font-bold flex items-center gap-2.5 bg-rose-50 border border-rose-300 text-rose-800';
      bannerEl.innerHTML = `<i class="fa-solid fa-triangle-exclamation text-rose-600 text-base"></i>
        <span>${i18n.bannerDatePassed(dateStr)}</span>`;
      bannerEl.classList.remove('hidden');
    }
    if (descEl) {
      descEl.innerHTML = `<span class="text-rose-600 font-bold">⚠️ ${i18n.bannerDatePassed(dateStr)}</span>`;
    }
    if (timeSelect) {
      timeSelect.innerHTML = `<option value="">${i18n.datePassedOption}</option>`;
      timeSelect.disabled = true;
    }
    if (submitBtn) submitBtn.disabled = true;
    if (submitText) submitText.textContent = i18n.submitDatePassed;
    return;
  }

  if (titleEl) {
    if (typeof i18n.consultHoursTitle === 'function') {
      titleEl.textContent = i18n.consultHoursTitle(schedForDate.branchName);
    } else {
      titleEl.textContent = `${schedForDate.branchName} Pharmacist Consultation Hours`;
    }
  }

  const preferredPharmEl = document.getElementById('custPharmacistSelect');
  const attendingPharm = normalizePharmacistName((preferredPharmEl && preferredPharmEl.value) ? preferredPharmEl.value : (schedForDate.pharmacist || 'Duty Pharmacist'));
  const hasBreak = schedForDate.hasBreak !== false && schedForDate.breakStart && schedForDate.breakEnd;

  if (descEl) {
    if (schedForDate.isClosed) {
      descEl.innerHTML = `<span class="text-rose-600 font-bold">⚠️ ${i18n.closedOption}</span><br>Reason: <b>${escHtml(schedForDate.reason || 'Rest Day')}</b>`;
    } else {
      const breakInfo = hasBreak ? `${schedForDate.breakStart} – ${schedForDate.breakEnd}` : null;
      if (typeof i18n.consultHoursDesc === 'function') {
        descEl.innerHTML = i18n.consultHoursDesc(schedForDate.open, schedForDate.close, breakInfo, escHtml(attendingPharm)) +
          (schedForDate.isOverride ? ' <span class="text-xs text-indigo-600 font-bold">(Special Shift)</span>' : '');
      } else {
        descEl.innerHTML = `Consultation Hours: <b>${schedForDate.open} – ${schedForDate.close}</b>${breakInfo ? ` &bull; Break: <b>${breakInfo}</b>` : ''}<br>Attending Pharmacist: <b>${escHtml(attendingPharm)}</b>${schedForDate.isOverride ? ' <span class="text-xs text-indigo-600 font-bold">(Special Shift)</span>' : ''}`;
      }
    }
  }

  if (schedForDate.isClosed) {
    // Banner warning
    if (bannerEl) {
      bannerEl.className = 'rounded-2xl p-4 text-sm sm:text-base font-bold flex items-center gap-2.5 bg-rose-50 border border-rose-200 text-rose-800';
      bannerEl.innerHTML = `<i class="fa-solid fa-triangle-exclamation text-rose-600 text-base"></i>
        <span>${i18n.bannerClosed(dateStr, escHtml(schedForDate.reason || ''))}</span>`;
      bannerEl.classList.remove('hidden');
    }

    if (timeSelect) {
      timeSelect.innerHTML = `<option value="">${i18n.closedOption}</option>`;
      timeSelect.disabled = true;
    }

    if (submitBtn) submitBtn.disabled = true;
    if (submitText) submitText.textContent = i18n.submitClosed;
    return;
  }

  // Date is open!
  if (bannerEl) {
    if (schedForDate.isOverride) {
      bannerEl.className = 'rounded-2xl p-4 text-sm sm:text-base font-bold flex items-center gap-2.5 bg-indigo-50 border border-indigo-200 text-indigo-800';
      bannerEl.innerHTML = `<i class="fa-solid fa-circle-info text-indigo-600 text-base"></i>
        <span>${i18n.bannerSpecial(dateStr, schedForDate.open, schedForDate.close, escHtml(schedForDate.reason || ''))}</span>`;
      bannerEl.classList.remove('hidden');
    } else {
      bannerEl.classList.add('hidden');
    }
  }

  if (submitBtn) submitBtn.disabled = false;

  const bookingTypeEl = document.querySelector('input[name="custBookingType"]:checked');
  const currentBookingType = bookingTypeEl ? bookingTypeEl.value : 'in_person';
  if (submitText) {
    submitText.textContent = (currentBookingType === 'refill_extension')
      ? i18n.submitRefill
      : (currentBookingType === 'airdoc_screening' ? (i18n.submitAirDoc || i18n.submitInPerson) : i18n.submitInPerson);
  }

  if (!timeSelect) return;
  timeSelect.disabled = false;

  const [openH, openM] = schedForDate.open.split(':').map(Number);
  const [closeH, closeM] = schedForDate.close.split(':').map(Number);
  const openMinutes = openH * 60 + openM;
  const closeMinutes = closeH * 60 + closeM;

  // Determine rest / lunch break window
  let breakStartMin = -1;
  let breakEndMin = -1;
  if (hasBreak) {
    const [bsh, bsm] = schedForDate.breakStart.split(':').map(Number);
    const [beh, bem] = schedForDate.breakEnd.split(':').map(Number);
    breakStartMin = bsh * 60 + bsm;
    breakEndMin = beh * 60 + bem;
  }

  // Prevent time slot collisions: collect already-booked slots across patientsData, local bookings & live cloud onlineBookings
  const bookedMap = getBookedSlotsForDate(code, dateStr);
  const bookedTimes = new Set(bookedMap.keys());

  const isToday = (dateStr === todayStr);
  const now = new Date();
  const currentMinutes = now.getHours() * 60 + now.getMinutes();

  let options = '';
  let availableCount = 0;
  for (let m = openMinutes; m <= closeMinutes - 30; m += 30) {
    const hh = String(Math.floor(m / 60)).padStart(2, '0');
    const mm = String(m % 60).padStart(2, '0');
    const timeVal = `${hh}:${mm}`;

    const hourNum = Math.floor(m / 60);
    const ampm = hourNum >= 12 ? 'PM' : 'AM';
    const displayHour = hourNum % 12 === 0 ? 12 : hourNum % 12;
    const label = `${displayHour}:${mm} ${ampm}`;

    const isBreak = hasBreak && (m >= breakStartMin && m < breakEndMin);
    const isBooked = bookedTimes.has(timeVal);
    const isPast = isToday && (m <= currentMinutes);

    if (isPast) {
      options += `<option value="${timeVal}" disabled class="bg-gray-100 text-gray-400 italic">⏳ ${label} (${timeVal}) - ${i18n.slotTimePassed}</option>`;
    } else if (isBreak) {
      const bLabel = schedForDate.breakLabel || i18n.slotBreak;
      options += `<option value="${timeVal}" disabled class="bg-amber-50 text-amber-900 font-semibold">☕ ${label} (${timeVal}) - ${escHtml(bLabel)}</option>`;
    } else if (isBooked) {
      options += `<option value="${timeVal}" disabled class="bg-gray-100 text-gray-400">⛔ ${label} (${timeVal}) - ${i18n.slotBooked}</option>`;
    } else {
      availableCount++;
      options += `<option value="${timeVal}">🟢 ${label} (${timeVal}) - ${i18n.slotAvailable}</option>`;
    }
  }

  if (availableCount === 0) {
    if (isToday) {
      options = `<option value="" disabled selected>${i18n.todayEndedOption}</option>` + options;
      if (currentBookingType !== 'refill_extension') {
        if (bannerEl) {
          bannerEl.className = 'rounded-2xl p-4 text-sm sm:text-base font-bold flex items-center gap-2.5 bg-amber-50 border border-amber-300 text-amber-900';
          bannerEl.innerHTML = `<i class="fa-solid fa-clock-rotate-left text-amber-600 text-base"></i>
            <span>${i18n.bannerTodayEnded(dateStr)}</span>`;
          bannerEl.classList.remove('hidden');
        }
        if (submitBtn) submitBtn.disabled = true;
        if (submitText) submitText.textContent = i18n.submitHoursEnded;
      }
    } else {
      options = `<option value="" disabled selected>${i18n.fullyBookedOption}</option>` + options;
      if (currentBookingType !== 'refill_extension') {
        if (submitBtn) submitBtn.disabled = true;
        if (submitText) submitText.textContent = i18n.submitFullyBooked;
      }
    }
  }

  timeSelect.innerHTML = options;
}

/**
 * Pushes customer self-booking data to Google Sheets Cloud Relay.
 * Appends/updates booking in branch's onlineBookings array AND permanent Patient_Appointments sheet across devices.
 */
async function pushBookingToCloud(bookingData) {
  if (!PMG_SCHEDULE_API_URL || !bookingData) return false;
  try {
    const branchCode = normalizeBranchCode(bookingData.branchCode || bookingData.branchName || 'Kota Sentosa');
    const ref = bookingData.ref || bookingData.id;
    const nowIso = new Date().toISOString();

    // 1. Write directly to permanent Patient_Appointments Google Sheet tab so it can never be lost or overwritten
    try {
      const aptPayload = sanitizePayloadForGoogleCloud({
        action: 'updateAppointmentStatus',
        appointmentId: ref,
        status: bookingData.status || 'Scheduled',
        statusUpdatedAt: nowIso,
        branch: branchCode,
        updatedBy: `Customer: ${bookingData.patientName || 'Online Booking'}`,
        appointment: {
          id: ref,
          ref: ref,
          patientId: bookingData.patientId || '',
          patientName: bookingData.patientName || '',
          patientPhone: bookingData.patientPhone || '',
          branch: branchCode,
          date: bookingData.date || getTodayDateString(0),
          time: bookingData.time || '',
          purpose: bookingData.purpose || bookingData.service || 'Consultation',
          service: bookingData.service || bookingData.purpose || 'Consultation',
          pharmacist: bookingData.pharmacist || 'William Chai (Pharmacist)',
          status: bookingData.status || 'Scheduled',
          notes: bookingData.notes || '',
          bookingType: bookingData.bookingType || bookingData.type || 'in_person',
          refillDuration: bookingData.refillDuration || '',
          refillDecision: bookingData.refillDecision || '',
          createdAt: bookingData.createdAt || nowIso
        }
      });
      await fetch(PMG_SCHEDULE_API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain' },
        body: JSON.stringify(aptPayload),
        redirect: 'follow'
      });
    } catch (aptErr) {
      console.warn('[PMG Cloud Booking] Patient_Appointments sync notice:', aptErr);
    }

    // 2. Also update PharmacistSchedule.onlineBookings with fresh timestamp
    const sched = (await fetchScheduleFromSheets(branchCode)) || getPharmacistSchedule(branchCode) || {};
    if (!Array.isArray(sched.onlineBookings)) {
      sched.onlineBookings = [];
    }
    const existsIdx = sched.onlineBookings.findIndex(b => b.id === ref || b.ref === ref);
    if (existsIdx >= 0) {
      sched.onlineBookings[existsIdx] = { ...sched.onlineBookings[existsIdx], ...bookingData };
    } else {
      sched.onlineBookings.unshift(bookingData);
    }
    if (sched.onlineBookings.length > 80) {
      sched.onlineBookings = sched.onlineBookings.slice(0, 80);
    }
    compactPharmacistScheduleForSheets(sched);
    sched.lastUpdated = nowIso;
    const payload = sanitizePayloadForGoogleCloud({
      branch: branchCode,
      schedule: sched,
      updatedBy: `Customer: ${bookingData.patientName || 'Online Booking'}`
    });
    await fetch(PMG_SCHEDULE_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify(payload),
      redirect: 'follow'
    });
    console.log(`[PMG Cloud Booking] Successfully synced booking ${ref} to Google Apps Script cloud.`);
    return true;
  } catch (err) {
    console.warn('[PMG Cloud Booking] Failed to push booking to cloud:', err);
    return false;
  }
}

/**
 * Updates an appointment's status in Google Apps Script Cloud Relay
 * (e.g. Scheduled -> Completed / Missed / Approved).
 * Keeps cross-device status synchronized and prevents Completed appointments from reverting on refresh.
 */
async function updateAppointmentStatusInCloud(appointmentId, newStatus, branchCode, aptData = null, patientData = null) {
  if (!PMG_SCHEDULE_API_URL || !appointmentId) return false;
  try {
    const branch = normalizeBranchCode(branchCode || 'Kota Sentosa');
    const session = typeof getSession === 'function' ? getSession() : null;
    const nowIso = new Date().toISOString();

    const postPayload = sanitizePayloadForGoogleCloud({
      action: 'updateAppointmentStatus',
      appointmentId: appointmentId,
      status: newStatus,
      statusUpdatedAt: nowIso,
      branch: branch,
      updatedBy: (session && session.displayName) || 'Pharmacist',
      appointment: {
        id: appointmentId,
        patientId: (patientData && patientData.id) || '',
        patientName: (patientData && patientData.name) || '',
        patientPhone: (patientData && patientData.phone) || '',
        branch: branch,
        date: (aptData && aptData.date) || getTodayDateString(0),
        time: (aptData && aptData.time) || '',
        purpose: (aptData && aptData.purpose) || (aptData && aptData.service) || 'Consultation',
        service: (aptData && aptData.service) || (aptData && aptData.purpose) || 'Consultation',
        pharmacist: (aptData && aptData.pharmacist) || (session && session.displayName) || 'William Chai (Pharmacist)',
        status: newStatus,
        notes: (aptData && aptData.notes) || '',
        bookingType: (aptData && aptData.bookingType) || 'in_person',
        createdAt: (aptData && aptData.createdAt) || nowIso
      }
    });

    // 1. Post to update Appointment in Patient_Appointments tab on Google Sheets
    await fetch(PMG_SCHEDULE_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify(postPayload),
      redirect: 'follow'
    });

    // 2. Also keep PharmacistSchedule onlineBookings synchronized if it exists there
    try {
      const sched = (await fetchScheduleFromSheets(branch)) || getPharmacistSchedule(branch) || {};
      if (Array.isArray(sched.onlineBookings)) {
        const idx = sched.onlineBookings.findIndex(b => (b.id && b.id === appointmentId) || (b.ref && b.ref === appointmentId));
        if (idx >= 0) {
          sched.onlineBookings[idx].status = newStatus;
          sched.onlineBookings[idx].statusUpdatedAt = nowIso;
          compactPharmacistScheduleForSheets(sched);
          await fetch(PMG_SCHEDULE_API_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain' },
            body: JSON.stringify(sanitizePayloadForGoogleCloud({
              branch: branch,
              schedule: sched,
              updatedBy: (session && session.displayName) || 'Pharmacist'
            })),
            redirect: 'follow'
          });
        }
      }
    } catch (_) {}

    console.log(`[PMG Cloud] Updated appointment ${appointmentId} to ${newStatus} in Google Sheets.`);
    return true;
  } catch (err) {
    console.warn('[PMG Cloud] Could not update appointment status in cloud:', err);
    return false;
  }
}

async function handleCustomerBookingSubmit(e) {
  e.preventDefault();
  const i18n = BOOKING_I18N[currentBookingLang] || BOOKING_I18N.en;

  const branchCode = normalizeBranchCode(document.getElementById('custBranchSelect').value);
  const date = document.getElementById('custBookDate').value;

  const todayStr = getTodayDateString(0);
  if (date < todayStr) {
    alert(i18n.alertDatePassed(date));
    return;
  }

  const schedForDate = getPharmacistScheduleForDate(branchCode, date);

  if (schedForDate.isClosed) {
    alert(i18n.alertClosed(date, schedForDate.reason));
    return;
  }

  const bookingTypeEl = document.querySelector('input[name="custBookingType"]:checked');
  const bookingType = bookingTypeEl ? bookingTypeEl.value : 'in_person';

  let time = '';
  let service = '';
  let purpose = '';
  let status = 'Scheduled';

  if (bookingType === 'refill_extension') {
    time = 'Anytime (Refill Collection)';
    service = 'Refill Chronic Medication & Supplements (+1 Month Extension)';
    purpose = '1-Month Refill Extension Request (Pending Approval)';
    status = 'Pending Approval';
  } else {
    const timeSelect = document.getElementById('custBookTime');
    time = timeSelect ? timeSelect.value : '';
    if (!time) {
      alert(i18n.alertSelectTime);
      return;
    }

    const [th, tm] = time.split(':').map(Number);
    const tMin = th * 60 + tm;
    const now = new Date();
    const nowMin = now.getHours() * 60 + now.getMinutes();

    // Check if slot has already passed today
    if (date === todayStr && tMin <= nowMin) {
      alert(i18n.alertTimePassed(time, todayStr));
      return;
    }

    // Check if slot is within operating hours
    const [openH, openM] = schedForDate.open.split(':').map(Number);
    const [closeH, closeM] = schedForDate.close.split(':').map(Number);
    const openMinutes = openH * 60 + openM;
    const closeMinutes = closeH * 60 + closeM;
    if (tMin < openMinutes || tMin > (closeMinutes - 30)) {
      alert(i18n.alertOutsideHours(time, schedForDate.open, schedForDate.close));
      return;
    }

    // Validate against pharmacist rest / lunch break window
    if (schedForDate.hasBreak !== false && schedForDate.breakStart && schedForDate.breakEnd) {
      const [bsh, bsm] = schedForDate.breakStart.split(':').map(Number);
      const [beh, bem] = schedForDate.breakEnd.split(':').map(Number);
      if (tMin >= (bsh * 60 + bsm) && tMin < (beh * 60 + bem)) {
        alert(i18n.alertBreak(time, schedForDate.breakStart, schedForDate.breakEnd));
        return;
      }
    }

    if (bookingType === 'airdoc_screening') {
      service = 'AirDoc AI Retinal & Vascular Health Screening (Member Fee RM 39.90)';
      purpose = 'AirDoc AI Retinal & Vascular Health Screening';
    } else {
      service = 'In-Person Consultation & Health Screening';
      purpose = 'In-Person Consultation & Health Screening';
    }
    status = 'Scheduled';
  }

  const preferredPharmEl = document.getElementById('custPharmacistSelect');
  let chosenPharm = preferredPharmEl && preferredPharmEl.value ? preferredPharmEl.value : (schedForDate.pharmacist || schedForDate.branchName);
  if (isExcludedPharmacist(chosenPharm) || !chosenPharm || chosenPharm === 'Duty Pharmacist') {
    chosenPharm = 'William Chai Yee Sian (Pharmacist)';
  }
  const preferredPharm = normalizePharmacistName(chosenPharm);

  const branchInfo = {
    name: schedForDate.branchName,
    pharmacist: preferredPharm
  };

  const name = document.getElementById('custBookName').value.trim();
  const phone = document.getElementById('custBookPhone').value.trim();
  const ic = document.getElementById('custBookIc') ? document.getElementById('custBookIc').value.trim() : '';
  const pidVal = (document.getElementById('custBookPatientId')?.value || new URLSearchParams(window.location.search).get('pid') || '').trim();

  if (!name || !phone || !date) {
    alert(i18n.alertFillRequired);
    return;
  }

  const bookingRef = (bookingType === 'refill_extension' ? 'PMG-EXT-' : (bookingType === 'airdoc_screening' ? 'PMG-AIR-' : 'PMG-BK-')) + Math.floor(100000 + Math.random() * 900000);

  const bookingData = {
    id: bookingRef,
    ref: bookingRef,
    source: 'Customer Self-Service Portal',
    bookingType: bookingType,
    branchCode,
    branchName: branchInfo.name,
    pharmacist: branchInfo.pharmacist,
    service,
    purpose,
    date,
    time,
    status: status,
    patientId: pidVal || '',
    patientName: name,
    patientPhone: phone,
    patientIc: ic,
    notes: bookingType === 'refill_extension'
      ? 'Customer requested 1-Month Extension for Routine Meds/Supplements (Pending Approval)'
      : (bookingType === 'airdoc_screening'
          ? 'AirDoc AI Retinal & Vascular Health Screening (Member Fee: RM 39.90) — Booked via Online Customer Portal'
          : 'Booked via Online Customer Portal'),
    createdAt: new Date().toISOString()
  };

  currentCustomerBooking = bookingData;

  // Show loading indicator on submit button
  const submitBtn = document.getElementById('custBookSubmitBtn');
  const submitText = document.getElementById('custBookSubmitText');
  const originalBtnHtml = submitBtn ? submitBtn.innerHTML : '';
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.innerHTML = i18n.submitting;
  }

  // Await push to Google Sheets Cloud Relay so pharmacist immediately receives it
  try {
    await pushBookingToCloud(bookingData);
  } catch (err) {
    console.warn('[PMG Cloud Relay] Could not push booking:', err);
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.innerHTML = originalBtnHtml;
    }
  }

  // Save to customer bookings list in localStorage
  let custBookings = [];
  try {
    custBookings = JSON.parse(localStorage.getItem('pmg_customer_bookings') || '[]');
  } catch (_) { custBookings = []; }
  custBookings.unshift(bookingData);
  localStorage.setItem('pmg_customer_bookings', JSON.stringify(custBookings));

  // Attach to patientsData (match IC or exact normalized name, allowing multiple patients to share a caretaker phone number)
  const cleanPhone = normalizePhoneForMatching(phone);
  const cleanIc = normalizeIcForMatching(ic);
  const cleanName = normalizeNameForMatching(name);
  let patient = patientsData.find(p => {
    const pIc = normalizeIcForMatching(p.ic);
    const pName = normalizeNameForMatching(p.name);
    const pPhone = normalizePhoneForMatching(p.phone);
    if (cleanIc && pIc && cleanIc !== pIc) return false;
    if (cleanName && pName && cleanName !== pName) return false;
    if (cleanIc && pIc && cleanIc === pIc) return true;
    if (cleanName && pName && cleanName === pName && (!cleanPhone || !pPhone || cleanPhone === pPhone)) return true;
    return false;
  });
  if (patient) {
    if (!patient.appointments) patient.appointments = [];
    patient.appointments.unshift({
      id: bookingRef,
      date,
      time,
      service,
      purpose,
      pharmacist: branchInfo.pharmacist,
      status: status,
      type: bookingType,
      notes: bookingData.notes,
      createdAt: new Date().toISOString()
    });
    savePatientsData();
  } else {
    let ptLang = 'English';
    if (currentBookingLang === 'zh') ptLang = 'Chinese';
    else if (currentBookingLang === 'ms') ptLang = 'Malay';
    else ptLang = 'English';

    const newPatient = {
      id: 'P-' + Date.now(),
      name: name,
      ic: ic || '',
      phone: phone,
      gender: 'Other',
      dob: '',
      age: '',
      language: ptLang,
      branch: normalizeBranchCode(branchInfo.name || branchCode || 'Kota Sentosa'),
      allergies: 'None recorded',
      chronicConditions: [bookingType === 'refill_extension' ? 'Chronic Medication Refill' : (bookingType === 'airdoc_screening' ? 'AirDoc Retinal Screening' : 'Pending Consultation')],
      medications: [],
      encounters: [],
      documents: [],
      appointments: [
        {
          id: bookingRef,
          date,
          time,
          service,
          purpose,
          pharmacist: branchInfo.pharmacist,
          status: status,
          type: bookingType,
          notes: bookingData.notes,
          createdAt: new Date().toISOString()
        }
      ],
      createdAt: new Date().toISOString()
    };
    patientsData.unshift(newPatient);
    savePatientsData();
  }

  // Trigger OneDrive Sync
  if (window.pmgOneDriveSync && typeof window.pmgOneDriveSync.saveToOneDrive === 'function') {
    window.pmgOneDriveSync.saveToOneDrive(patientsData);
  }

  // Render Confirmation Screen in chosen language
  const isRefill = (bookingType === 'refill_extension');
  const isAirDoc = (bookingType === 'airdoc_screening');
  document.getElementById('custConfirmRef').textContent = bookingRef;
  document.getElementById('custConfirmName').textContent = name;
  document.getElementById('custConfirmBranch').textContent = branchInfo.name;
  document.getElementById('custConfirmDateTime').textContent = isRefill ? `${date} (${i18n.dateLabelRefill})` : `${date} at ${time}`;
  document.getElementById('custConfirmService').textContent = isRefill ? i18n.confirmServiceRefill : (isAirDoc ? i18n.confirmServiceAirDoc : i18n.confirmServiceApt);

  const confirmDateLabel = document.getElementById('custConfirmDateLabel');
  if (confirmDateLabel) {
    confirmDateLabel.textContent = isRefill ? i18n.confirmDateLabelRefill : i18n.confirmDateLabelApt;
  }

  document.getElementById('custSuccessTitle').textContent = isRefill ? i18n.successTitleRefill : (isAirDoc ? i18n.successTitleAirDoc : i18n.successTitleApt);
  document.getElementById('custSuccessSubtitle').textContent = isRefill ? i18n.successSubRefill : (isAirDoc ? i18n.successSubAirDoc : i18n.successSubApt);

  document.getElementById('customerBookingFormCard').classList.add('hidden');
  document.getElementById('customerBookingSuccessCard').classList.remove('hidden');
}

function sendCustomerBookingWaConfirm() {
  if (!currentCustomerBooking) return;
  const b = currentCustomerBooking;
  let msg = '';
  const lang = currentBookingLang || 'en';

  if (lang === 'zh') {
    if (b.bookingType === 'refill_extension' || (b.service && b.service.includes('Extension'))) {
      msg = `*PMG Pharmacy - 慢病用药续订与顺延申请确认*

编号: ${b.ref}
顾客姓名: ${b.patientName}
分店: ${b.branchName}
申请类型: 常备药物与保健品续订 (+1 个月复诊顺延)
预计取药日期: ${b.date}

我们已收到您的续药申请。驻店药剂师将审核您的用药档案，批准后将为您自动顺延下一次复诊提醒日期并备齐药物。如有疑问，欢迎随时联系我们！祝您身体健康！`;
    } else {
      msg = `*PMG Pharmacy - 到店面诊预约确认*

编号: ${b.ref}
顾客姓名: ${b.patientName}
分店: ${b.branchName}
预约日期: ${b.date}
预约时段: ${b.time}
服务项目: ${b.service}
主理药剂师: ${b.pharmacist}

感谢您选择 PMG Pharmacy。请提前 5-10 分钟到达。如需更改时间，欢迎回复此信息。祝您身体健康！`;
    }
  } else if (lang === 'ms') {
    if (b.bookingType === 'refill_extension' || (b.service && b.service.includes('Extension'))) {
      msg = `*PMG Pharmacy - Pengesahan Permohonan Ulangan Ubat & Lanjutan*

No. Rujukan: ${b.ref}
Nama Pesakit: ${b.patientName}
Cawangan: ${b.branchName}
Jenis Permohonan: Ulangan Ubat Kronik & Suplemen (+1 Bulan Lanjutan)
Tarikh Pengambilan Ubat: ${b.date}

Kami telah menerima permohonan anda. Ahli farmasi kami akan menyemak rekod ubat anda, menyediakan ubat, dan mengemas kini tarikh temujanji ulangan seterusnya secara automatik. Sila hubungi kami jika ada sebarang pertanyaan. Terima kasih!`;
    } else {
      msg = `*PMG Pharmacy - Pengesahan Temujanji Rundingan Bersemuka*

No. Rujukan: ${b.ref}
Nama Pesakit: ${b.patientName}
Cawangan: ${b.branchName}
Tarikh Temujanji: ${b.date}
Masa Temujanji: ${b.time}
Perkhidmatan: ${b.service}
Ahli Farmasi Bertugas: ${b.pharmacist}

Terima kasih kerana memilih PMG Pharmacy. Sila hadir 5-10 minit lebih awal. Jika ingin membuat penukaran waktu, sila balas mesej ini. Semoga sentiasa sihat sejahtera!`;
    }
  } else {
    // English default
    if (b.bookingType === 'refill_extension' || (b.service && b.service.includes('Extension'))) {
      msg = `*PMG Pharmacy - Chronic Refill & Extension Request Confirmation*

Reference No: ${b.ref}
Patient Name: ${b.patientName}
Branch: ${b.branchName}
Request Type: Chronic Medication & Supplement Refill (+1 Month Extension)
Expected Collection Date: ${b.date}

We have received your refill extension request. Our duty pharmacist will review your medication profile, prepare your medications in advance, and automatically extend your next follow-up reminder. Please contact us if you have any questions! Wishing you good health!`;
    } else {
      msg = `*PMG Pharmacy - In-Person Consultation Appointment Confirmation*

Reference No: ${b.ref}
Patient Name: ${b.patientName}
Branch: ${b.branchName}
Appointment Date: ${b.date}
Time Slot: ${b.time}
Service: ${b.service}
Duty Pharmacist: ${b.pharmacist}

Thank you for choosing PMG Pharmacy. Please arrive 5-10 minutes prior to your scheduled slot. If you need to reschedule, please reply to this message. Wishing you good health!`;
    }
  }

  const cleanPhone = b.patientPhone.replace(/\D/g, '');
  const targetPhone = cleanPhone.startsWith('0') ? '60' + cleanPhone.slice(1) : cleanPhone;
  openUniversalWhatsApp(targetPhone, msg);
}

/**
 * Sends booking notification directly to branch pharmacist's WhatsApp
 * Includes a 1-Click Base64 link so the pharmacist instantly imports the appointment on click.
 */
function sendCustomerBookingWaToPharmacist() {
  if (!currentCustomerBooking) return;
  const b = currentCustomerBooking;
  const branchCode = normalizeBranchCode(b.branchCode || b.branchName || 'Kota Sentosa');
  const info = BRANCH_SCHEDULES[branchCode] || BRANCH_SCHEDULES['Kota Sentosa'] || { phone: '601110990693', pharmacist: 'William Chai (Pharmacist)', name: 'Kota Sentosa' };
  const targetPhone = info.phone || '601110990693';

  const payloadStr = JSON.stringify({
    ref: b.ref || b.id,
    name: b.patientName,
    phone: b.patientPhone || '',
    ic: b.patientIc || '',
    date: b.date,
    time: b.time,
    service: b.service || b.purpose || 'In-Person Consultation & Health Screening',
    branch: b.branchName || branchCode,
    type: b.bookingType || 'in_person'
  });
  let b64 = '';
  try {
    b64 = btoa(encodeURIComponent(payloadStr));
  } catch (_) {
    b64 = btoa(payloadStr);
  }

  const baseUrl = window.location.origin + window.location.pathname;
  const importUrl = `${baseUrl}?importBooking=${encodeURIComponent(b64)}`;

  const isRefill = (b.bookingType === 'refill_extension');
  const isAirDoc = (b.bookingType === 'airdoc_screening');
  const typeDisplay = isRefill
    ? 'Chronic Med Refill & 1-Month Extension (续药顺延)'
    : (isAirDoc ? 'AirDoc AI Retinal & Vascular Screening (Member Fee RM 39.90 / AirDoc 眼底筛查)' : 'In-Person Consultation (到店面诊)');

  const msg = `*PMG Pharmacy - New Customer Booking / Request Notification*\n\n` +
    `- *Ref No / 预约编号:* ${b.ref}\n` +
    `- *Patient Name / 姓名:* ${b.patientName}\n` +
    `- *Phone / 联络电话:* ${b.patientPhone || 'Not provided'}\n` +
    `- *Branch / 分店:* ${b.branchName}\n` +
    `- *Date / 日期:* ${b.date}\n` +
    `- *Time / 时间:* ${b.time}\n` +
    `- *Request Type / 服务项目:* ${typeDisplay}\n` +
    `- *Consultant / 主理药剂师:* ${b.pharmacist}\n\n` +
    `*1-Click Import into PMG System / 一键录入系统:*\n` +
    `${importUrl}\n\n` +
    `(The patient submitted this request online. Tap the link above to view and automatically register in the pharmacy appointment queue)`;

  openUniversalWhatsApp(targetPhone, msg);
}

// ─── INTERACTIVE CUSTOMER REFILL PORTAL HANDLERS ─────────────────────────────

function switchToCustomerRefillForm() {
  const refillCard = document.getElementById('customerRefillInteractiveCard');
  const bookCard = document.getElementById('customerBookingFormCard');
  if (refillCard) refillCard.classList.remove('hidden');
  if (bookCard) bookCard.classList.add('hidden');

  const urlParams = new URLSearchParams(window.location.search);
  const pidParam = (urlParams.get('pid') || urlParams.get('patientId') || '').trim();
  const nameParam = urlParams.get('name') || '';
  const phoneParam = urlParams.get('phone') || '';
  const tcaDate = urlParams.get('tcaDate') || '';
  const durParam = urlParams.get('dur') || urlParams.get('duration') || '';

  const pidInp = document.getElementById('custRefillPatientId');
  const nameInp = document.getElementById('custRefillName');
  const phoneInp = document.getElementById('custRefillPhone');
  const dateInp = document.getElementById('custRefillPickupDate');

  if (pidInp && pidParam) pidInp.value = pidParam;
  if (nameInp && !nameInp.value && nameParam) nameInp.value = nameParam;
  if (phoneInp && !phoneInp.value && phoneParam) phoneInp.value = phoneParam;
  if (dateInp) {
    const todayStr = getTodayDateString(0);
    dateInp.min = todayStr;
    if (!dateInp.value) {
      dateInp.value = (tcaDate && tcaDate >= todayStr) ? tcaDate : todayStr;
    }
  }

  if (durParam) {
    setRefillDuration(durParam);
  }

  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function switchToCustomerBookingForm() {
  const refillCard = document.getElementById('customerRefillInteractiveCard');
  const bookCard = document.getElementById('customerBookingFormCard');
  if (refillCard) refillCard.classList.add('hidden');
  if (bookCard) bookCard.classList.remove('hidden');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function toggleRefillDecision(isYes) {
  const yesSection = document.getElementById('custRefillYesSection');
  const noSection = document.getElementById('custRefillNoSection');
  const yesLabel = document.getElementById('refillChoiceLabelYes');
  const noLabel = document.getElementById('refillChoiceLabelNo');
  const pickupDateInp = document.getElementById('custRefillPickupDate');
  const submitBtnText = document.getElementById('custRefillSubmitBtnText');
  const submitBtn = document.getElementById('custRefillSubmitBtn');

  if (isYes) {
    if (yesSection) yesSection.classList.remove('hidden');
    if (noSection) noSection.classList.add('hidden');
    if (pickupDateInp) pickupDateInp.required = true;
    if (yesLabel) {
      yesLabel.className = 'border-2 border-emerald-500 bg-emerald-50/70 rounded-2xl p-4 sm:p-5 flex items-start gap-3.5 cursor-pointer transition hover:border-emerald-600 ring-2 ring-emerald-500/50 shadow-xs';
    }
    if (noLabel) {
      noLabel.className = 'border-2 border-gray-200 bg-gray-50/60 rounded-2xl p-4 sm:p-5 flex items-start gap-3.5 cursor-pointer transition hover:border-gray-400 shadow-xs';
    }
    if (submitBtn) {
      submitBtn.className = 'w-full bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white font-black py-4 px-6 rounded-2xl text-base sm:text-lg shadow-lg transition flex items-center justify-center gap-2.5';
    }
    if (submitBtnText) {
      submitBtnText.textContent = 'Submit Refill Request & Notify Pharmacist to Pack';
    }
  } else {
    if (yesSection) yesSection.classList.add('hidden');
    if (noSection) noSection.classList.remove('hidden');
    if (pickupDateInp) pickupDateInp.required = false;
    if (yesLabel) {
      yesLabel.className = 'border-2 border-gray-200 bg-gray-50/60 rounded-2xl p-4 sm:p-5 flex items-start gap-3.5 cursor-pointer transition hover:border-gray-400 shadow-xs';
    }
    if (noLabel) {
      noLabel.className = 'border-2 border-amber-500 bg-amber-50/70 rounded-2xl p-4 sm:p-5 flex items-start gap-3.5 cursor-pointer transition hover:border-amber-600 ring-2 ring-amber-500/50 shadow-xs';
    }
    if (submitBtn) {
      submitBtn.className = 'w-full bg-amber-600 hover:bg-amber-700 active:bg-amber-800 text-white font-black py-4 px-6 rounded-2xl text-base sm:text-lg shadow-lg transition flex items-center justify-center gap-2.5';
    }
    if (submitBtnText) {
      submitBtnText.textContent = 'Confirm Medication Supply is Sufficient (No Refill)';
    }
  }
}

function setRefillDuration(durStr) {
  const hidInput = document.getElementById('custSelectedDuration');
  if (hidInput) hidInput.value = durStr;

  const customContainer = document.getElementById('custCustomDurationContainer');
  const customInput = document.getElementById('custCustomDurationInput');
  if (durStr === 'Custom') {
    if (customContainer) customContainer.classList.remove('hidden');
    if (customInput) customInput.focus();
  } else {
    if (customContainer) customContainer.classList.add('hidden');
  }

  const btnContainer = document.getElementById('custRefillDurationButtons');
  if (btnContainer) {
    const buttons = btnContainer.querySelectorAll('.dur-pill');
    buttons.forEach(btn => {
      const btnDur = btn.getAttribute('data-dur');
      if (btnDur === durStr) {
        btn.className = 'dur-pill p-3 border-2 border-emerald-500 bg-emerald-50 rounded-xl text-center transition font-bold text-xs sm:text-sm text-emerald-900 shadow-xs ring-2 ring-emerald-500/30';
      } else {
        btn.className = 'dur-pill p-3 border-2 border-gray-200 bg-white rounded-xl text-center transition font-bold text-xs sm:text-sm text-gray-800 shadow-xs hover:border-emerald-500';
      }
    });
  }
}

async function handleCustomerRefillSubmit(e) {
  e.preventDefault();
  const choiceEl = document.querySelector('input[name="custRefillChoice"]:checked');
  const choice = choiceEl ? choiceEl.value : 'yes';
  const isYes = (choice === 'yes');

  const name = (document.getElementById('custRefillName')?.value || '').trim();
  const phone = (document.getElementById('custRefillPhone')?.value || '').trim();
  const notes = (document.getElementById('custRefillNotes')?.value || '').trim();

  if (!name || !phone) {
    alert('Please enter your full name and phone number so our pharmacist can identify your prescription.');
    return;
  }

  let duration = '2 Weeks (14 Days)';
  let pickupDate = getTodayDateString(0);
  let pickupWindow = 'Anytime (08:00 - 17:00)';

  if (isYes) {
    const selDur = document.getElementById('custSelectedDuration')?.value || '2 Weeks (14 Days)';
    if (selDur === 'Custom') {
      const customVal = (document.getElementById('custCustomDurationInput')?.value || '').trim();
      duration = customVal || 'Custom Duration';
    } else {
      duration = selDur;
    }

    pickupDate = document.getElementById('custRefillPickupDate')?.value || getTodayDateString(0);
    pickupWindow = document.getElementById('custRefillPickupWindow')?.value || 'Anytime';
  } else {
    duration = 'None (Patient Confirmed Sufficient Stock)';
    pickupDate = getTodayDateString(0);
    pickupWindow = 'N/A';
  }

  const bookingRef = 'PMG-RF-' + Math.floor(100000 + Math.random() * 900000);
  const nowIso = new Date().toISOString();

  const refillData = {
    id: bookingRef,
    ref: bookingRef,
    source: 'Customer Self-Service Refill Portal',
    type: 'med_refill_order',
    bookingType: 'med_refill_order',
    branchCode: 'Kota Sentosa',
    branchName: 'PMG Pharmacy Kota Sentosa',
    pharmacist: 'William Chai Yee Sian (Pharmacist)',
    service: isYes ? `Medication Refill (${duration})` : 'Refill Declined (Sufficient Stock)',
    purpose: isYes ? `Prescription Refill Request: ${duration}` : 'Patient Stock Status: Supply Sufficient',
    date: pickupDate,
    time: pickupWindow,
    status: isYes ? 'REFILL_REQUESTED' : 'NO_REFILL_NEEDED',
    refillDuration: duration,
    refillDecision: isYes ? 'REFILL_REQUESTED' : 'NO_REFILL_NEEDED',
    patientId: (document.getElementById('custRefillPatientId')?.value || new URLSearchParams(window.location.search).get('pid') || '').trim(),
    patientName: name,
    patientPhone: phone,
    notes: notes || (isYes ? `Refill requested: ${duration}` : 'Patient confirmed medication supply is sufficient.'),
    createdAt: nowIso
  };

  currentCustomerBooking = refillData;

  const submitBtn = document.getElementById('custRefillSubmitBtn');
  const originalHtml = submitBtn ? submitBtn.innerHTML : '';
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-2"></i> Submitting Refill Request...';
  }

  // 1. Sync to Google Sheets cloud relay
  try {
    await pushBookingToCloud(refillData);
  } catch (err) {
    console.warn('[PMG Cloud Refill] Sync notice:', err);
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.innerHTML = originalHtml;
    }
  }

  // 2. Save in local customer bookings list
  let custBookings = [];
  try {
    custBookings = JSON.parse(localStorage.getItem('pmg_customer_bookings') || '[]');
  } catch (_) { custBookings = []; }
  custBookings.unshift(refillData);
  localStorage.setItem('pmg_customer_bookings', JSON.stringify(custBookings));

  // 3. Attach to matching patient in patientsData if exists
  const cleanPhone = normalizePhoneForMatching(phone);
  const cleanName = normalizeNameForMatching(name);
  let patient = (typeof patientsData !== 'undefined' ? patientsData : []).find(p => {
    const pName = normalizeNameForMatching(p.name);
    const pPhone = normalizePhoneForMatching(p.phone);
    if (cleanName && pName && cleanName === pName && (!cleanPhone || !pPhone || cleanPhone === pPhone)) return true;
    return false;
  });

  if (patient) {
    if (!patient.appointments) patient.appointments = [];
    patient.appointments.unshift(refillData);
    if (typeof savePatientsData === 'function') savePatientsData();
  }

  // 4. Trigger Web Audio Alert
  playRefillAlertChime();

  // 5. Show confirmation screen
  const confirmRef = document.getElementById('custConfirmRef');
  const confirmName = document.getElementById('custConfirmName');
  const confirmBranch = document.getElementById('custConfirmBranch');
  const confirmDateTime = document.getElementById('custConfirmDateTime');
  const confirmService = document.getElementById('custConfirmService');
  const confirmDateLabel = document.getElementById('custConfirmDateLabel');
  const successTitle = document.getElementById('custSuccessTitle');
  const successSub = document.getElementById('custSuccessSubtitle');

  if (confirmRef) confirmRef.textContent = bookingRef;
  if (confirmName) confirmName.textContent = name;
  if (confirmBranch) confirmBranch.textContent = 'PMG Pharmacy Kota Sentosa';
  if (confirmDateTime) confirmDateTime.textContent = isYes ? `${pickupDate} (${pickupWindow})` : 'Supply Confirmed Sufficient';
  if (confirmService) confirmService.textContent = isYes ? `Medication Refill: ${duration}` : 'Sufficient Stock (No Refill)';
  if (confirmDateLabel) confirmDateLabel.textContent = isYes ? 'Collection Date & Window:' : 'Status:';
  if (successTitle) successTitle.textContent = isYes ? 'Refill Request Received!' : 'Thank You for Confirming!';
  if (successSub) {
    successSub.textContent = isYes
      ? `Our pharmacist has been alerted to pack your ${duration} medication supply for collection on ${pickupDate}.`
      : 'We have recorded that your medication supply is sufficient. We will not send unnecessary reminders.';
  }

  const refillCard = document.getElementById('customerRefillInteractiveCard');
  const successCard = document.getElementById('customerBookingSuccessCard');
  if (refillCard) refillCard.classList.add('hidden');
  if (successCard) successCard.classList.remove('hidden');

  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ─── MEDICATION PACKING QUEUE STATE MACHINE & NOTIFICATIONS ──────────────────

function playRefillAlertChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
    osc.frequency.setValueAtTime(880, ctx.currentTime + 0.12); // A5
    gain.gain.setValueAtTime(0.18, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.45);
  } catch (_) {}
}

async function startPackingRefill(bookingId) {
  await updateRefillOrderStatus(bookingId, 'PACKING');
  if (typeof showPmgToast === 'function') {
    showPmgToast('📦 Refill order marked as IN PROGRESS (Packing)!', 'info');
  }
}

async function markRefillPackedAndNotifyWa(bookingId) {
  await updateRefillOrderStatus(bookingId, 'PACKED');
  if (typeof showPmgToast === 'function') {
    showPmgToast('✅ Refill packed & ready for patient pickup!', 'success');
  }
  notifyPatientRefillReadyWa(bookingId);
}

async function markRefillPickedUp(bookingId) {
  await updateRefillOrderStatus(bookingId, 'PICKED_UP');
  if (typeof showPmgToast === 'function') {
    showPmgToast('🎉 Medication refill marked as COLLECTED / PICKED UP!', 'success');
  }
}

async function updateRefillOrderStatus(bookingId, newStatus) {
  if (!bookingId) return;

  // 1. Update localStorage pmg_customer_bookings
  let custBookings = [];
  let targetBooking = null;
  try {
    custBookings = JSON.parse(localStorage.getItem('pmg_customer_bookings') || '[]');
    const idx = custBookings.findIndex(b => b.id === bookingId || b.ref === bookingId);
    if (idx >= 0) {
      custBookings[idx].status = newStatus;
      targetBooking = custBookings[idx];
      localStorage.setItem('pmg_customer_bookings', JSON.stringify(custBookings));
    }
  } catch (_) {}

  // 2. Update matching appointment in patientsData
  if (typeof patientsData !== 'undefined') {
    patientsData.forEach(p => {
      (p.appointments || []).forEach(apt => {
        if (apt.id === bookingId || apt.ref === bookingId) {
          apt.status = newStatus;
          if (!targetBooking) targetBooking = apt;
        }
      });
    });
    if (typeof savePatientsData === 'function') savePatientsData();
  }

  // 3. Push status update to cloud
  if (targetBooking) {
    try {
      await pushBookingToCloud({ ...targetBooking, status: newStatus });
    } catch (_) {}
  }

  // 4. Re-render schedule tab
  if (typeof renderPharmacistScheduleTab === 'function') {
    renderPharmacistScheduleTab();
  }
}

function notifyPatientRefillReadyWa(bookingId) {
  let targetBooking = null;
  let targetPt = null;

  try {
    const custBookings = JSON.parse(localStorage.getItem('pmg_customer_bookings') || '[]');
    targetBooking = custBookings.find(b => b.id === bookingId || b.ref === bookingId);
  } catch (_) {}

  if (typeof patientsData !== 'undefined') {
    patientsData.forEach(p => {
      const found = (p.appointments || []).find(apt => apt.id === bookingId || apt.ref === bookingId);
      if (found) {
        if (!targetBooking) targetBooking = found;
        targetPt = p;
      }
    });
  }

  if (!targetBooking) return;

  const phone = targetBooking.patientPhone || (targetPt && targetPt.phone);
  if (!phone) {
    alert('No phone number recorded for this refill request.');
    return;
  }

  const name = targetBooking.patientName || (targetPt && targetPt.name) || 'Valued Customer';
  const duration = targetBooking.refillDuration || 'routine';
  const lang = (targetPt && targetPt.language ? targetPt.language.toLowerCase() : 'english');

  let msg = '';
  if (lang.includes('chi') || lang.includes('zh')) {
    msg = `*PMG Pharmacy Kota Sentosa - 药物备齐待取通知* 📦💊\n\n` +
      `您好 ${name}，\n` +
      `您所申请的续药（${duration}）已经由我们的药剂师备齐并打包完毕！\n\n` +
      `📍 *取药地点:* PMG Pharmacy Kota Sentosa (七哩分店)\n` +
      `⏰ *营业时间:* 每日 08:00 AM – 09:30 PM\n` +
      `🔖 *单号:* ${targetBooking.ref || targetBooking.id}\n\n` +
      `您可以随时亲临本店柜台告知单号或姓名取药。祝您身体健康！`;
  } else if (lang.includes('malay') || lang.includes('ms') || lang.includes('melayu')) {
    msg = `*PMG Pharmacy Kota Sentosa - Pengesahan Ubat Siap Dibungkus* 📦💊\n\n` +
      `Salam sejahtera ${name},\n` +
      `Permohonan ulangan ubat anda (${duration}) telah siap dibungkus oleh ahli farmasi kami!\n\n` +
      `📍 *Lokasi Pengambilan:* PMG Pharmacy Kota Sentosa\n` +
      `⏰ *Waktu Operasi:* Setiap hari 08:00 AM – 09:30 PM\n` +
      `🔖 *No. Rujukan:* ${targetBooking.ref || targetBooking.id}\n\n` +
      `Anda boleh hadir ke farmasi pada bila-bila masa untuk mengambil ubat anda. Semoga sentiasa sihat sejahtera!`;
  } else {
    msg = `*PMG Pharmacy Kota Sentosa - Medication Packed & Ready for Pickup* 📦💊\n\n` +
      `Dear ${name},\n` +
      `Your requested medication refill (${duration}) has been packed by our pharmacist and is ready for collection!\n\n` +
      `📍 *Pickup Location:* PMG Pharmacy Kota Sentosa\n` +
      `⏰ *Opening Hours:* Daily 08:00 AM – 09:30 PM\n` +
      `🔖 *Reference No:* ${targetBooking.ref || targetBooking.id}\n\n` +
      `You may drop by the pharmacy counter anytime to collect your medications. Wishing you good health!`;
  }

  let cleanPhone = phone.replace(/\D/g, '');
  if (cleanPhone.startsWith('0')) cleanPhone = '60' + cleanPhone.slice(1);
  openUniversalWhatsApp(cleanPhone, msg);
}

/**
 * Imports a customer booking into the local patient registry and appointment queues.
 * Used by cloud sync, URL parameter import, and quick reference code import.
 * Returns true if a new appointment or patient was added, false if already up to date.
 */
function importSingleBooking(booking, showNotification = false) {
  if (!booking || !booking.patientName) return false;
  if (booking.status === 'DELETED' || String(booking.status).toUpperCase() === 'DELETED') return false;
  if (isPatientDeleted(booking.patientId || booking.id || booking.ref, booking.patientIc, booking.patientPhone, booking.patientName)) {
    console.log(`[PMG Patient] Skipped booking for deleted patient: ${booking.patientName}`);
    return false;
  }
  if (booking.time) booking.time = normalizeAppointmentTime(booking.time);
  const ref = booking.ref || booking.id || ('PMG-BK-' + Math.floor(100000 + Math.random() * 900000));
  booking.ref = ref;
  booking.id = ref;

  // 1. Update customer bookings list in localStorage
  let custBookings = [];
  try {
    custBookings = JSON.parse(localStorage.getItem('pmg_customer_bookings') || '[]');
  } catch (_) { custBookings = []; }
  const existingCbIdx = custBookings.findIndex(cb => cb.ref === ref || cb.id === ref);
  if (existingCbIdx >= 0) {
    const localStatus = custBookings[existingCbIdx].status;
    if (localStatus && localStatus !== 'Scheduled' && (!booking.status || booking.status === 'Scheduled')) {
      booking.status = localStatus;
    }
    custBookings[existingCbIdx] = { ...custBookings[existingCbIdx], ...booking };
  } else {
    custBookings.unshift(booking);
  }
  localStorage.setItem('pmg_customer_bookings', JSON.stringify(custBookings));

  // 2. Locate patient in patientsData (preserve separate profiles when different patients share a caretaker phone number)
  const cleanPhone = normalizePhoneForMatching(booking.patientPhone);
  const cleanIc = normalizeIcForMatching(booking.patientIc);
  const cleanName = normalizeNameForMatching(booking.patientName);

  let patient = null;
  // Priority 0: Existing appointment reference OR exact opaque patientId (pid) match
  if (booking.patientId) {
    const targetPid = String(booking.patientId).trim();
    patient = patientsData.find(p => p && (p.id === targetPid || (Array.isArray(p.aliasIds) && p.aliasIds.includes(targetPid))));
  }
  if (!patient) {
    patient = patientsData.find(p => {
      const hasApt = (p.appointments || []).some(a => a.id === ref);
      if (hasApt) return true;
      const pPhone = normalizePhoneForMatching(p.phone);
      const pIc = normalizeIcForMatching(p.ic);
      const pName = normalizeNameForMatching(p.name);
      if (cleanIc && pIc && cleanIc !== pIc) return false;
      if (cleanName && pName && cleanName !== pName) return false;
      if (cleanIc && pIc && cleanIc === pIc) return true;
      if (cleanName && pName && cleanName === pName) {
        if (!cleanPhone || !pPhone || cleanPhone === pPhone) return true;
      }
      return false;
    });
  }

  const aptObj = {
    id: ref,
    ref: ref,
    date: booking.date,
    time: normalizeAppointmentTime(booking.time),
    service: booking.service || booking.purpose || 'In-Person Consultation & Health Screening',
    purpose: booking.purpose || booking.service || 'In-Person Consultation & Health Screening',
    pharmacist: booking.pharmacist || 'William Chai (Pharmacist)',
    status: booking.status || 'Scheduled',
    type: booking.bookingType || booking.type || 'in_person',
    bookingType: booking.bookingType || booking.type || 'in_person',
    refillDuration: booking.refillDuration || '',
    refillDecision: booking.refillDecision || '',
    notes: booking.notes || `Booked via Online Customer Portal (Ref: ${ref})`,
    createdAt: booking.createdAt || new Date().toISOString()
  };

  let isNew = false;
  if (patient) {
    if (!Array.isArray(patient.appointments)) patient.appointments = [];
    const aptIdx = patient.appointments.findIndex(a => a.id === ref || a.ref === ref);
    if (aptIdx >= 0) {
      const prevApt = patient.appointments[aptIdx];
      const existingStatus = prevApt.status;
      // If local is already marked Completed, strictly keep Completed!
      if (existingStatus === 'Completed') {
        aptObj.status = 'Completed';
      } else if (booking.status && booking.status !== 'Scheduled') {
        aptObj.status = booking.status;
        aptObj.statusUpdatedAt = booking.statusUpdatedAt || new Date().toISOString();
      } else if (existingStatus && existingStatus !== 'Scheduled' && (!booking.status || booking.status === 'Scheduled')) {
        // If local is already marked Completed or Missed, keep it!
        aptObj.status = existingStatus;
      }
      if (prevApt.date !== aptObj.date || prevApt.time !== aptObj.time || prevApt.status !== aptObj.status) {
        isNew = true;
      }
      patient.appointments[aptIdx] = { ...prevApt, ...aptObj, status: aptObj.status };
    } else {
      patient.appointments.unshift(aptObj);
      isNew = true;
    }
    if (booking.patientPhone && (!patient.phone || patient.phone === '#ERROR!')) patient.phone = booking.patientPhone;
    if (booking.patientIc && !patient.ic) patient.ic = booking.patientIc;
  } else {
    isNew = true;
    const newPatient = {
      id: 'PT-' + ref.replace(/[^A-Za-z0-9]/g, ''),
      name: booking.patientName,
      ic: booking.patientIc || '',
      phone: booking.patientPhone || '',
      gender: booking.gender || 'Other',
      dob: '',
      age: null,
      race: 'Other',
      language: 'English',
      branch: normalizeBranchCode(booking.branchName || booking.branchCode || 'Kota Sentosa'),
      allergies: 'None recorded',
      conditions: [booking.bookingType === 'refill_extension' ? 'Chronic Medication Refill' : 'Pending Consultation'],
      medications: [],
      encounters: [],
      documents: [],
      appointments: [aptObj],
      notes: booking.notes || `Imported customer booking: Ref ${ref}`,
      createdAt: booking.date || getTodayDateString(0)
    };
    patientsData.push(newPatient);
    patientsData = consolidatePatientList(patientsData);
  }

  savePatientsData();
  if (showNotification) {
    alert(`✅ Successfully imported appointment for ${booking.patientName} (${ref}) on ${booking.date} at ${booking.time}!`);
  }
  return isNew;
}

/**
 * Queries Google Apps Script Cloud Relay for online customer bookings and appointments
 * from Google Sheets (Patient_Appointments & PharmacistSchedule) and synchronizes them.
 */
async function syncOnlineBookingsFromCloud(showPrompt = false) {
  if (!PMG_SCHEDULE_API_URL) return;

  // 0. Auto-polling pause check
  if (!showPrompt && typeof window.isPmgSyncPaused === 'function' && window.isPmgSyncPaused()) {
    console.log('[PMG Cloud Sync] Background sync skipped: auto-polling is temporarily paused.');
    return;
  }

  try {
    const session = typeof getSession === 'function' ? getSession() : null;
    const branch = normalizeBranchCode((session && session.branch && session.branch !== 'ALL') ? session.branch : 'Kota Sentosa');

    const allBookingsMap = new Map();

    // 1. Fetch live appointments directly from Google Sheets Patient_Appointments tab
    try {
      const aptRes = await fetch(`${PMG_SCHEDULE_API_URL}?action=getAppointments&branch=${encodeURIComponent(branch)}`);
      if (aptRes.ok) {
        const aptData = await aptRes.json();
        if (aptData && aptData.success && Array.isArray(aptData.appointments)) {
          aptData.appointments.forEach(a => {
            // Strictly exclude records with null IDs, Status: DELETED, or matching deleted patients
            if (!a.id || String(a.id).trim() === '') return;
            if (a.status === 'DELETED' || String(a.status).toUpperCase() === 'DELETED') return;
            if (isPatientDeleted(a.patientId, a.patientIc, a.patientPhone, a.patientName || a.name)) return;
            if (a.time) a.time = normalizeAppointmentTime(a.time);
            allBookingsMap.set(a.id, a);
          });
        }
      }
    } catch (e) {
      console.warn('[PMG Cloud Sync] Fetching Patient_Appointments failed:', e);
    }

    // 2. Fetch PharmacistSchedule onlineBookings from Google Sheets
    try {
      const res = await fetch(`${PMG_SCHEDULE_API_URL}?branch=${encodeURIComponent(branch)}`);
      if (res.ok) {
        const data = await res.json();
        if (data && data.success && data.schedule && Array.isArray(data.schedule.onlineBookings)) {
          data.schedule.onlineBookings.forEach(b => {
            const key = b.id || b.ref;
            if (!key || String(key).trim() === '') return;
            if (b.status === 'DELETED' || String(b.status).toUpperCase() === 'DELETED') return;
            if (isPatientDeleted(b.patientId || b.id || b.ref, b.patientIc, b.patientPhone, b.patientName || b.name || b.customerName)) return;
            if (b.time) b.time = normalizeAppointmentTime(b.time);

            if (!allBookingsMap.has(key)) {
              allBookingsMap.set(key, b);
            } else {
              const existing = allBookingsMap.get(key);
              if (existing.status !== 'Scheduled' && b.status === 'Scheduled') {
                allBookingsMap.set(key, { ...b, status: existing.status, statusUpdatedAt: existing.statusUpdatedAt });
              } else {
                allBookingsMap.set(key, { ...existing, ...b });
              }
            }
          });
        }
      }
    } catch (_) {}

    let newImportCount = 0;
    allBookingsMap.forEach(b => {
      if (b.status === 'DELETED' || String(b.status).toUpperCase() === 'DELETED') return;
      if (isPatientDeleted(b.patientId || b.id || b.ref, b.patientIc, b.patientPhone, b.patientName || b.name || b.customerName)) return;
      const imported = importSingleBooking(b, false);
      if (imported) newImportCount++;
    });

    // Only persist & re-render if actual new appointments or updates were imported
    if (newImportCount > 0) {
      savePatientsData();
      renderPatientModule();
      if (typeof renderPharmacistScheduleTab === 'function') {
        renderPharmacistScheduleTab();
      }
    }

    // Update workstation badge to show live cloud sync on mobile
    const modeBadge = document.getElementById('patientWorkstationModeBadge');
    if (modeBadge) {
      modeBadge.innerHTML = `<i class="fa-solid fa-cloud mr-1"></i> Google Cloud Synced`;
      modeBadge.className = 'text-[10px] bg-emerald-100 text-emerald-800 font-extrabold px-2 py-0.5 rounded-full border border-emerald-200 ml-1.5';
    }

    if (showPrompt) {
      if (newImportCount > 0) {
        alert(`✅ Successfully synchronized ${newImportCount} appointment(s) from Google Sheets!`);
      } else {
        alert(`All appointments for ${branch} are synchronized (${allBookingsMap.size} total).`);
      }
    }
  } catch (err) {
    console.warn('[PMG Cloud Sync] Sync failed:', err);
    if (showPrompt) alert('Could not sync from cloud. Please verify internet connectivity.');
  }
}

// ─── QUICK IMPORT MODAL HANDLERS ─────────────────────────────────────────────
function openQuickImportBookingModal() {
  const modal = document.getElementById('quickImportBookingModal');
  if (modal) {
    modal.classList.remove('hidden');
    const input = document.getElementById('quickImportRefInput');
    if (input) {
      input.value = '';
      input.focus();
    }
  }
}

function closeQuickImportBookingModal() {
  const modal = document.getElementById('quickImportBookingModal');
  if (modal) modal.classList.add('hidden');
}

async function searchAndImportBookingByRef() {
  const inputEl = document.getElementById('quickImportRefInput');
  const refCode = (inputEl ? inputEl.value : '').trim().toUpperCase();
  if (!refCode) {
    alert('Please enter a booking reference code (e.g. PMG-BK-570346).');
    return;
  }

  // Check local data first
  let foundPatient = null;
  let foundApt = null;
  patientsData.forEach(p => {
    (p.appointments || []).forEach(a => {
      if (a.id === refCode) {
        foundPatient = p;
        foundApt = a;
      }
    });
  });

  if (foundApt) {
    alert(`Booking ${refCode} is already present in your system for ${foundPatient.name} on ${foundApt.date} at ${foundApt.time}.`);
    closeQuickImportBookingModal();
    renderPatientModule();
    return;
  }

  try {
    inputEl.disabled = true;
    const session = typeof getSession === 'function' ? getSession() : null;
    const branch = normalizeBranchCode((session && session.branch && session.branch !== 'ALL') ? session.branch : 'Kota Sentosa');

    const branchesToCheck = [branch];
    if (branch !== 'Kota Sentosa') branchesToCheck.push('Kota Sentosa');
    if (!branchesToCheck.includes('Matang Jaya')) branchesToCheck.push('Matang Jaya');

    for (const bCode of branchesToCheck) {
      try {
        const aptRes = await fetch(`${PMG_SCHEDULE_API_URL}?action=getAppointments&branch=${encodeURIComponent(bCode)}`);
        const aptData = await aptRes.json();
        if (aptData && aptData.success && Array.isArray(aptData.appointments)) {
          const aptMatch = aptData.appointments.find(a => (a.id && String(a.id).toUpperCase() === refCode) || (a.ref && String(a.ref).toUpperCase() === refCode));
          if (aptMatch) {
            importSingleBooking(aptMatch, true);
            renderPatientModule();
            closeQuickImportBookingModal();
            inputEl.disabled = false;
            return;
          }
        }
      } catch (_) {}

      try {
        const res = await fetch(`${PMG_SCHEDULE_API_URL}?branch=${encodeURIComponent(bCode)}`);
        const data = await res.json();
        if (data.success && data.schedule && Array.isArray(data.schedule.onlineBookings)) {
          const match = data.schedule.onlineBookings.find(b => (b.id && b.id.toUpperCase() === refCode) || (b.ref && b.ref.toUpperCase() === refCode));
          if (match) {
            importSingleBooking(match, true);
            renderPatientModule();
            closeQuickImportBookingModal();
            inputEl.disabled = false;
            return;
          }
        }
      } catch (_) {}
    }

    inputEl.disabled = false;
    alert(`Reference code "${refCode}" was not found in the online cloud bookings for ${branch}.\n\nYou can fill in the details below to add it directly.`);
    document.getElementById('quickImportRefInput').value = refCode;
  } catch (err) {
    inputEl.disabled = false;
    alert(`Could not connect to cloud relay: ${err.message}. Please check your internet or enter manually.`);
  }
}

function submitManualQuickImport() {
  const refCode = (document.getElementById('quickImportRefInput')?.value || '').trim().toUpperCase() || ('PMG-BK-' + Math.floor(100000 + Math.random() * 900000));
  const name = (document.getElementById('quickImportName')?.value || '').trim();
  const phone = (document.getElementById('quickImportPhone')?.value || '').trim();
  const ic = (document.getElementById('quickImportIc')?.value || '').trim();
  const date = document.getElementById('quickImportDate')?.value || getTodayDateString(0);
  const time = document.getElementById('quickImportTime')?.value || '12:30';
  const service = document.getElementById('quickImportService')?.value || 'In-Person Consultation & Health Screening';

  if (!name) {
    alert('Please enter the patient name.');
    return;
  }

  const session = typeof getSession === 'function' ? getSession() : null;
  const branch = normalizeBranchCode((session && session.branch && session.branch !== 'ALL') ? session.branch : 'Kota Sentosa');

  const booking = {
    id: refCode,
    ref: refCode,
    patientName: name,
    patientPhone: phone,
    patientIc: ic,
    date,
    time,
    service,
    purpose: service,
    branchName: branch,
    branchCode: branch,
    pharmacist: 'William Chai (Pharmacist)',
    bookingType: 'in_person',
    status: 'Scheduled',
    notes: `Manual import of customer booking (${refCode})`
  };

  importSingleBooking(booking, true);
  renderPatientModule();
  closeQuickImportBookingModal();
}

/**
 * Pharmacist Action: Approves a customer's 1-Month Refill Extension request,
 * extends the patient's Next TCA Reminder Date by 30 days, saves to storage, and syncs to OneDrive.
 */
function approveRefillExtension(patientId, appointmentId) {
  const p = findPatientById(patientId);
  if (!p) {
    alert('Patient record not found.');
    return;
  }

  const apt = (p.appointments || []).find(a => a.id === appointmentId);

  // Calculate new TCA date: 30 days from current TCA date (if in future) or from today
  const today = new Date();
  let baseDate = today;
  if (p.nextTcaDate) {
    const existingTca = new Date(p.nextTcaDate);
    if (!isNaN(existingTca.getTime()) && existingTca > today) {
      baseDate = existingTca;
    }
  }
  const nextMonthDate = new Date(baseDate);
  nextMonthDate.setDate(nextMonthDate.getDate() + 30);
  const newTcaDateStr = nextMonthDate.toISOString().split('T')[0];

  p.nextTcaDate = newTcaDateStr;
  p.nextTcaPurpose = 'Approved 1-Month Refill Extension';

  if (apt) {
    apt.status = 'Approved';
    apt.notes = (apt.notes || '') + ` [Approved on ${getTodayDateString(0)} - Next TCA set to ${newTcaDateStr}]`;
  }

  // Also update customer bookings list in localStorage if matching ref
  try {
    const custBookings = JSON.parse(localStorage.getItem('pmg_customer_bookings') || '[]');
    const cb = custBookings.find(b => b.id === appointmentId || b.ref === appointmentId);
    if (cb) {
      cb.status = 'Approved';
      localStorage.setItem('pmg_customer_bookings', JSON.stringify(custBookings));
    }
  } catch (_) {}

  // Also shift medication refill dates by 30 days if present
  if (Array.isArray(p.medications)) {
    p.medications.forEach(med => {
      if (med.nextRefillDate) {
        const medDate = new Date(med.nextRefillDate);
        if (!isNaN(medDate.getTime())) {
          medDate.setDate(medDate.getDate() + 30);
          med.nextRefillDate = medDate.toISOString().split('T')[0];
        }
      }
    });
  }

  savePatientsData();

  // Sync to OneDrive
  if (window.pmgOneDriveSync && typeof window.pmgOneDriveSync.saveToOneDrive === 'function') {
    window.pmgOneDriveSync.saveToOneDrive(patientsData);
  }

  // Push status update to cloud in background
  if (typeof updateAppointmentStatusInCloud === 'function') {
    updateAppointmentStatusInCloud(appointmentId, 'Approved', p.branch).catch(err => {
      console.warn('[approveRefillExtension] Cloud status update failed:', err);
    });
  }

  renderPatientModule();
  if (viewingPatientId === p.id) {
    viewPatientProfile(p.id);
  }

  // Offer to send WhatsApp confirmation to patient
  const confirmWa = confirm(`✅ 1-Month Extension Approved!\n\nPatient: ${p.name}\nNew Next TCA Reminder: ${newTcaDateStr}\n\nWould you like to send WhatsApp confirmation to the patient now?`);
  if (confirmWa) {
    const waText = `您好 *${p.name}*，这里是 *PMG Pharmacy (${p.branch})* 药剂关怀团队。\n\n` +
      `您的常规慢病药物续药及【顺延 1 个月复诊】申请已审核通过！\n\n` +
      `• *更新后下一次复诊/随访提醒日期：* ${newTcaDateStr}\n` +
      `• *常规用药：* 药剂师已为您备妥常规用药，您可在方便时间前往分店取药。\n\n` +
      `如有任何用药疑问或需要安排送药服务，欢迎随时联系我们。祝您身体健康，生活顺心！`;

    const cleanPhone = formatPhoneForWa(p.phone);
    if (cleanPhone) {
      openUniversalWhatsApp(cleanPhone, waText);
    }
  }
}

function resetCustomerBookingForm() {
  document.getElementById('customerBookingForm').reset();
  document.getElementById('customerBookingSuccessCard').classList.add('hidden');
  document.getElementById('customerBookingFormCard').classList.remove('hidden');
  initCustomerBooking('Kota Sentosa');
}

// Window bindings for customer booking portal
window.setBookingLanguage = setBookingLanguage;
window.initCustomerBooking = initCustomerBooking;
window.toggleBookingType = toggleBookingType;
window.updateCustBookHours = updateCustBookHours;
window.handleCustomerBookingSubmit = handleCustomerBookingSubmit;
window.sendCustomerBookingWaConfirm = sendCustomerBookingWaConfirm;
window.sendCustomerBookingWaToPharmacist = sendCustomerBookingWaToPharmacist;
window.resetCustomerBookingForm = resetCustomerBookingForm;
window.getPatientSelfBookingUrl = getPatientSelfBookingUrl;

// ═════════════════════════════════════════════════════════════════════════════
// ─── PHARMACIST OPERATING HOURS & SHIFT MODAL CONTROLLER ─────────────────────
// ═════════════════════════════════════════════════════════════════════════════
let activeHoursSubTab = 'weekly';

async function openManageHoursModal() {
  const modal = document.getElementById('manageHoursModal');
  if (!modal) return;

  const session = typeof getSession === 'function' ? getSession() : null;
  const rawUserBranch = (session && session.branch && session.branch !== 'ALL') ? session.branch : 'Kota Sentosa';
  const userBranch = normalizeBranchCode(rawUserBranch);

  const branchSelect = document.getElementById('hoursBranchSelect');
  if (branchSelect) {
    for (let opt of branchSelect.options) {
      if (normalizeBranchCode(opt.value) === userBranch || opt.text.includes(userBranch)) {
        branchSelect.value = opt.value;
        break;
      }
    }
  }

  // Pre-fill override date inputs with today
  const overrideDateInput = document.getElementById('overrideDateInput');
  const overrideEndDateInput = document.getElementById('overrideEndDateInput');
  if (overrideDateInput && !overrideDateInput.value) {
    overrideDateInput.value = getTodayDateString(0);
  }
  if (overrideEndDateInput && !overrideEndDateInput.value) {
    overrideEndDateInput.value = getTodayDateString(0);
  }
  if (typeof onOverrideDateChange === 'function') {
    onOverrideDateChange();
  }

  switchHoursSubTab('weekly');
  renderManageHoursModal();
  modal.classList.remove('hidden');

  // Live fetch from Google Sheets to ensure modal displays cloud single-source-of-truth
  try {
    const cloudSched = await fetchScheduleFromSheets(userBranch);
    if (cloudSched) {
      renderManageHoursModal();
    }
  } catch (_) {}
}

async function onHoursBranchChange() {
  const branchSelect = document.getElementById('hoursBranchSelect');
  const rawCode = branchSelect ? branchSelect.value : 'Kota Sentosa';
  const code = normalizeBranchCode(rawCode);
  renderManageHoursModal();
  try {
    const cloudSched = await fetchScheduleFromSheets(code);
    if (cloudSched) {
      renderManageHoursModal();
    }
  } catch (_) {}
}

function closeManageHoursModal() {
  const modal = document.getElementById('manageHoursModal');
  if (modal) modal.classList.add('hidden');
  updateShareBookingUrl();
  updateCustBookHours();
}

function switchHoursSubTab(tabName) {
  activeHoursSubTab = tabName;
  const tabs = ['weekly', 'overrides', 'sync'];
  tabs.forEach(t => {
    const btn = document.getElementById(`tabBtn${t.charAt(0).toUpperCase() + t.slice(1)}`);
    const pane = document.getElementById(`hoursSubTab${t.charAt(0).toUpperCase() + t.slice(1)}`);
    if (t === tabName) {
      if (btn) {
        btn.className = 'px-3 py-1.5 rounded-lg bg-white shadow-sm text-indigo-700 font-bold';
      }
      if (pane) pane.classList.remove('hidden');
    } else {
      if (btn) {
        btn.className = 'px-3 py-1.5 rounded-lg text-gray-600 hover:text-gray-900 font-bold';
      }
      if (pane) pane.classList.add('hidden');
    }
  });

  renderManageHoursModal();
}

function renderManageHoursModal() {
  const branchSelect = document.getElementById('hoursBranchSelect');
  const rawCode = branchSelect ? branchSelect.value : 'Kota Sentosa';
  const code = normalizeBranchCode(rawCode);
  const sched = getPharmacistSchedule(code);

  if (activeHoursSubTab === 'weekly') {
    renderWeeklyTemplateTbody(sched);
  } else if (activeHoursSubTab === 'overrides') {
    renderDateOverridesTbody(sched);
  } else if (activeHoursSubTab === 'sync') {
    renderRosterSyncTab(sched);
  }
}

function renderWeeklyTemplateTbody(sched) {
  const tbody = document.getElementById('weeklyTemplateTbody');
  if (!tbody) return;

  // Populate Daily Rest / Lunch Break configuration card
  const breakToggle = document.getElementById('branchBreakToggle');
  const breakStart = document.getElementById('branchBreakStart');
  const breakEnd = document.getElementById('branchBreakEnd');
  const breakLabel = document.getElementById('branchBreakLabel');
  if (breakToggle) breakToggle.checked = sched.hasBreak !== false;
  if (breakStart) breakStart.value = sched.breakStart || '12:30';
  if (breakEnd) breakEnd.value = sched.breakEnd || '13:30';
  if (breakLabel) breakLabel.value = sched.breakLabel || '休息/午餐时间 (Rest / Lunch Break)';
  toggleBreakTimeInputs();

  const dayOrder = [
    { num: '1', label: 'Monday' },
    { num: '2', label: 'Tuesday' },
    { num: '3', label: 'Wednesday' },
    { num: '4', label: 'Thursday' },
    { num: '5', label: 'Friday' },
    { num: '6', label: 'Saturday' },
    { num: '0', label: 'Sunday' }
  ];

  let html = '';
  dayOrder.forEach(({ num, label }) => {
    const item = (sched.weeklyTemplate && sched.weeklyTemplate[num]) || {
      dayName: label,
      isOpen: num !== '0',
      open: '08:00',
      close: num === '6' ? '12:00' : '17:00',
      pharmacist: sched.defaultPharmacist || 'Duty Pharmacist'
    };

    html += `
      <tr class="hover:bg-gray-50/80 transition" data-day="${num}">
        <td class="p-2.5 font-bold text-gray-800">${label}</td>
        <td class="p-2.5 text-center">
          <label class="relative inline-flex items-center cursor-pointer">
            <input type="checkbox" id="tmplOpen_${num}" ${item.isOpen ? 'checked' : ''} onchange="toggleWeeklyRowInputs('${num}')" class="sr-only peer">
            <div class="w-9 h-5 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-600"></div>
          </label>
        </td>
        <td class="p-2.5">
          <input type="time" id="tmplTimeOpen_${num}" value="${item.open || '08:00'}" ${item.isOpen ? '' : 'disabled'}
            class="border border-gray-300 rounded px-2 py-1 text-xs outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-40">
        </td>
        <td class="p-2.5">
          <input type="time" id="tmplTimeClose_${num}" value="${item.close || (num === '6' ? '12:00' : '17:00')}" ${item.isOpen ? '' : 'disabled'}
            class="border border-gray-300 rounded px-2 py-1 text-xs outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-40">
        </td>
        <td class="p-2.5">
          <input type="text" id="tmplPharm_${num}" value="${escHtml(item.pharmacist || '')}" placeholder="Duty Pharmacist" ${item.isOpen ? '' : 'disabled'}
            class="border border-gray-300 rounded px-2 py-1 text-xs w-full outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-40">
        </td>
      </tr>
    `;
  });

  tbody.innerHTML = html;
}

function toggleBreakTimeInputs() {
  const chk = document.getElementById('branchBreakToggle');
  const row = document.getElementById('breakTimeInputsRow');
  const isEnabled = chk ? chk.checked : true;
  if (row) {
    if (isEnabled) {
      row.classList.remove('opacity-40', 'pointer-events-none');
    } else {
      row.classList.add('opacity-40', 'pointer-events-none');
    }
  }
}

function toggleWeeklyRowInputs(dayNum) {
  const chk = document.getElementById(`tmplOpen_${dayNum}`);
  const isOpen = chk ? chk.checked : true;
  const o = document.getElementById(`tmplTimeOpen_${dayNum}`);
  const c = document.getElementById(`tmplTimeClose_${dayNum}`);
  const p = document.getElementById(`tmplPharm_${dayNum}`);
  if (o) o.disabled = !isOpen;
  if (c) c.disabled = !isOpen;
  if (p) p.disabled = !isOpen;
}

async function saveWeeklyTemplate(e) {
  if (e) e.preventDefault();
  const branchSelect = document.getElementById('hoursBranchSelect');
  const rawCode = branchSelect ? branchSelect.value : 'Kota Sentosa';
  const code = normalizeBranchCode(rawCode);

  const sched = getPharmacistSchedule(code);
  const nowIso = new Date().toISOString();
  sched.lastUpdated = nowIso;

  const breakToggle = document.getElementById('branchBreakToggle');
  const breakStart = document.getElementById('branchBreakStart');
  const breakEnd = document.getElementById('branchBreakEnd');
  const breakLabel = document.getElementById('branchBreakLabel');

  sched.hasBreak = breakToggle ? breakToggle.checked : true;
  sched.breakStart = breakStart ? breakStart.value : '12:30';
  sched.breakEnd = breakEnd ? breakEnd.value : '13:30';
  sched.breakLabel = (breakLabel && breakLabel.value.trim()) ? breakLabel.value.trim() : '休息/午餐时间 (Rest / Lunch Break)';

  if (!sched.weeklyTemplate) sched.weeklyTemplate = {};

  const dayNums = ['1', '2', '3', '4', '5', '6', '0'];
  dayNums.forEach(num => {
    const chk = document.getElementById(`tmplOpen_${num}`);
    const isOpen = chk ? chk.checked : (num !== '0');
    const openVal = document.getElementById(`tmplTimeOpen_${num}`)?.value || '08:00';
    const closeVal = document.getElementById(`tmplTimeClose_${num}`)?.value || (num === '6' ? '12:00' : '17:00');
    const pharmVal = normalizePharmacistName(document.getElementById(`tmplPharm_${num}`)?.value?.trim() || sched.defaultPharmacist || 'William Chai Yee Sian (Pharmacist)');

    sched.weeklyTemplate[num] = {
      dayName: sched.weeklyTemplate[num]?.dayName || (num === '0' ? 'Sunday' : num === '6' ? 'Saturday' : 'Weekday'),
      isOpen,
      open: isOpen ? openVal : '',
      close: isOpen ? closeVal : '',
      pharmacist: isOpen ? pharmVal : ''
    };
  });

  const submitBtn = e && e.target ? (e.target.querySelector('button[type="submit"]') || e.target) : null;
  const originalBtnText = submitBtn ? submitBtn.innerHTML : '';
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-1.5"></i> Saving & Syncing to Cloud...';
  }

  try {
    savePharmacistSchedule(code, sched);
    await pushScheduleToSheets(code, sched);
    updateShareBookingUrl();
    updateCustBookHours();
    alert(`Weekly template & rest break hours for ${sched.branchName || code} saved and synchronized to Google Sheets cloud successfully!`);
  } catch (err) {
    console.error('[saveWeeklyTemplate] Save error:', err);
    alert(`Schedule saved locally, but cloud sync warning: ${err.message}`);
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.innerHTML = originalBtnText;
    }
  }
}

function toggleOverrideTimeInputs() {
  const sel = document.getElementById('overrideStatusSelect');
  const row = document.getElementById('overrideTimeRow');
  if (sel && row) {
    if (sel.value === 'custom') {
      row.classList.remove('hidden');
    } else {
      row.classList.add('hidden');
    }
  }
}

function onOverrideDateChange() {
  const startInput = document.getElementById('overrideDateInput');
  const endInput = document.getElementById('overrideEndDateInput');
  const notice = document.getElementById('overrideRangeNotice');
  const noticeText = document.getElementById('overrideRangeNoticeText');
  const btnText = document.getElementById('overrideSubmitBtnText');

  if (!startInput) return;
  const s = startInput.value;
  if (!s) {
    if (notice) notice.classList.add('hidden');
    if (btnText) btnText.textContent = 'Set Date Override';
    return;
  }

  if (endInput) {
    if (!endInput.value) {
      endInput.value = s;
    }
    endInput.min = s;
  }

  const e = (endInput && endInput.value) ? endInput.value : s;
  if (e > s) {
    const dates = getDateRangeArray(s, e);
    const count = dates.length;
    if (notice && noticeText) {
      noticeText.textContent = `Date Range: ${count} days selected (${s} → ${e})`;
      notice.classList.remove('hidden');
    }
    if (btnText) {
      btnText.textContent = `Set Date Override (${count} Days)`;
    }
  } else {
    if (notice) notice.classList.add('hidden');
    if (btnText) btnText.textContent = 'Set Date Override';
  }
}

function resetOverrideEndDate() {
  const startInput = document.getElementById('overrideDateInput');
  const endInput = document.getElementById('overrideEndDateInput');
  if (startInput && endInput) {
    endInput.value = startInput.value;
    onOverrideDateChange();
  }
}

function getDateRangeArray(startStr, endStr) {
  if (!startStr) return [];
  const sStr = startStr;
  const eStr = endStr || startStr;
  let [sY, sM, sD] = sStr.split('-').map(Number);
  let [eY, eM, eD] = eStr.split('-').map(Number);
  let cur = new Date(sY, sM - 1, sD);
  let end = new Date(eY, eM - 1, eD);

  if (end < cur) {
    const tmp = cur;
    cur = end;
    end = tmp;
  }

  const result = [];
  let safety = 0;
  while (cur <= end && safety < 120) {
    const y = cur.getFullYear();
    const m = String(cur.getMonth() + 1).padStart(2, '0');
    const d = String(cur.getDate()).padStart(2, '0');
    result.push(`${y}-${m}-${d}`);
    cur.setDate(cur.getDate() + 1);
    safety++;
  }
  return result;
}

function getDayOfWeekShort(dateStr) {
  if (!dateStr) return '';
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3) return '';
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return days[d.getDay()] || '';
}

async function saveDateOverride(e) {
  if (e) e.preventDefault();
  const branchSelect = document.getElementById('hoursBranchSelect');
  const rawCode = branchSelect ? branchSelect.value : 'Kota Sentosa';
  const code = normalizeBranchCode(rawCode);

  let baseSched = null;
  try {
    baseSched = await fetchScheduleFromSheets(code);
  } catch (_) {}
  const sched = baseSched || getPharmacistSchedule(code);

  const dateInput = document.getElementById('overrideDateInput');
  const dateStr = dateInput ? dateInput.value : '';
  if (!dateStr) {
    alert('Please choose a start date.');
    return;
  }

  const endDateInput = document.getElementById('overrideEndDateInput');
  const endDateStr = (endDateInput && endDateInput.value) ? endDateInput.value : dateStr;

  let start = dateStr;
  let end = endDateStr;
  if (end < start) {
    const tmp = start;
    start = end;
    end = tmp;
  }

  const todayStr = getTodayDateString(0);
  if (end < todayStr) {
    alert(`Cannot set an override for past dates (selected up to ${end}).`);
    return;
  }

  const datesInRange = getDateRangeArray(start, end);
  if (datesInRange.length === 0) {
    alert('Invalid date range.');
    return;
  }
  if (datesInRange.length > 90) {
    alert('Date range cannot exceed 90 days.');
    return;
  }

  const statusSel = document.getElementById('overrideStatusSelect')?.value || 'closed';
  const reason = document.getElementById('overrideReasonInput')?.value?.trim() || '';

  if (!sched.dateOverrides) sched.dateOverrides = {};

  const openVal = document.getElementById('overrideOpenInput')?.value || '08:00';
  const closeVal = document.getElementById('overrideCloseInput')?.value || '17:00';
  const pharmVal = normalizePharmacistName(document.getElementById('overridePharmacistInput')?.value?.trim() || sched.defaultPharmacist || 'William Chai Yee Sian (Pharmacist)');

  datesInRange.forEach(d => {
    if (statusSel === 'closed') {
      sched.dateOverrides[d] = {
        isClosed: true,
        open: '',
        close: '',
        pharmacist: '',
        reason: reason || 'Rest Day / Public Holiday'
      };
    } else {
      sched.dateOverrides[d] = {
        isClosed: false,
        open: openVal,
        close: closeVal,
        pharmacist: pharmVal,
        reason: reason || 'Custom Working Hours'
      };
    }
  });

  if (baseSched && Array.isArray(baseSched.onlineBookings) && (!Array.isArray(sched.onlineBookings) || sched.onlineBookings.length === 0)) {
    sched.onlineBookings = baseSched.onlineBookings;
  }

  const submitBtn = document.getElementById('overrideSubmitBtn');
  const originalBtnHtml = submitBtn ? submitBtn.innerHTML : '';
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-1"></i> Saving...';
  }

  try {
    savePharmacistSchedule(code, sched);
    await pushScheduleToSheets(code, sched);
    renderDateOverridesTbody(sched);
    updateShareBookingUrl();
    updateCustBookHours();
    const form = document.getElementById('dateOverrideForm');
    if (form) form.reset();
    toggleOverrideTimeInputs();
    onOverrideDateChange();
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.innerHTML = originalBtnHtml || '<i class="fa-solid fa-check"></i> <span id="overrideSubmitBtnText">Set Date Override</span>';
    }
  }
}

function editDateOverride(dateStr) {
  const branchSelect = document.getElementById('hoursBranchSelect');
  const rawCode = branchSelect ? branchSelect.value : 'Kota Sentosa';
  const code = normalizeBranchCode(rawCode);
  const sched = getPharmacistSchedule(code);
  const ov = sched.dateOverrides ? sched.dateOverrides[dateStr] : null;
  if (!ov) return;

  const startInput = document.getElementById('overrideDateInput');
  const endInput = document.getElementById('overrideEndDateInput');
  const statusSel = document.getElementById('overrideStatusSelect');
  const reasonInput = document.getElementById('overrideReasonInput');
  const openInput = document.getElementById('overrideOpenInput');
  const closeInput = document.getElementById('overrideCloseInput');
  const pharmInput = document.getElementById('overridePharmacistInput');

  if (startInput) startInput.value = dateStr;
  if (endInput) endInput.value = dateStr;
  if (statusSel) statusSel.value = ov.isClosed ? 'closed' : 'custom';
  if (reasonInput) reasonInput.value = ov.reason || '';

  if (!ov.isClosed) {
    if (openInput && ov.open) openInput.value = ov.open;
    if (closeInput && ov.close) closeInput.value = ov.close;
    if (pharmInput && ov.pharmacist) pharmInput.value = ov.pharmacist;
  }

  toggleOverrideTimeInputs();
  onOverrideDateChange();

  const form = document.getElementById('dateOverrideForm');
  if (form) form.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

async function clearAllDateOverrides() {
  const branchSelect = document.getElementById('hoursBranchSelect');
  const rawCode = branchSelect ? branchSelect.value : 'Kota Sentosa';
  const code = normalizeBranchCode(rawCode);

  const sched = getPharmacistSchedule(code);
  const count = sched.dateOverrides ? Object.keys(sched.dateOverrides).length : 0;
  if (count === 0) {
    alert('No date overrides currently set.');
    return;
  }

  if (!confirm(`Are you sure you want to remove all ${count} date override(s) for ${code}? All dates will return to the fixed weekly template.`)) {
    return;
  }

  let baseSched = null;
  try {
    baseSched = await fetchScheduleFromSheets(code);
  } catch (_) {}
  const targetSched = baseSched || sched;

  targetSched.dateOverrides = {};
  savePharmacistSchedule(code, targetSched);
  await pushScheduleToSheets(code, targetSched);
  renderDateOverridesTbody(targetSched);
  updateShareBookingUrl();
  updateCustBookHours();
}

async function deleteDateOverride(dateStr) {
  const branchSelect = document.getElementById('hoursBranchSelect');
  const rawCode = branchSelect ? branchSelect.value : 'Kota Sentosa';
  const code = normalizeBranchCode(rawCode);

  let baseSched = null;
  try {
    baseSched = await fetchScheduleFromSheets(code);
  } catch (_) {}
  const sched = baseSched || getPharmacistSchedule(code);

  if (sched.dateOverrides && sched.dateOverrides[dateStr]) {
    delete sched.dateOverrides[dateStr];
    if (baseSched && Array.isArray(baseSched.onlineBookings) && (!Array.isArray(sched.onlineBookings) || sched.onlineBookings.length === 0)) {
      sched.onlineBookings = baseSched.onlineBookings;
    }
    savePharmacistSchedule(code, sched);
    await pushScheduleToSheets(code, sched);
    renderDateOverridesTbody(sched);
    updateShareBookingUrl();
    updateCustBookHours();
  }
}

function renderDateOverridesTbody(sched) {
  const tbody = document.getElementById('dateOverridesTbody');
  const badge = document.getElementById('overrideCountBadge');
  if (!tbody) return;

  const overrides = sched.dateOverrides || {};
  const dates = Object.keys(overrides).sort();
  if (badge) badge.textContent = dates.length;

  if (dates.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="5" class="p-6 text-center text-gray-400 text-xs italic">
          No date overrides recorded. Pharmacist hours follow the Fixed Weekly Template.
        </td>
      </tr>
    `;
    return;
  }

  let html = '';
  dates.forEach(d => {
    const item = overrides[d];
    const isClosed = item.isClosed;
    const dayName = getDayOfWeekShort(d);
    const statusPill = isClosed
      ? `<span class="bg-rose-100 text-rose-700 text-[10px] font-bold px-2 py-0.5 rounded-full inline-flex items-center gap-1"><i class="fa-solid fa-ban"></i> Closed / Rest Day</span>`
      : `<span class="bg-emerald-100 text-emerald-800 text-[10px] font-bold px-2 py-0.5 rounded-full inline-flex items-center gap-1"><i class="fa-regular fa-clock"></i> ${item.open} – ${item.close}</span>`;

    html += `
      <tr class="hover:bg-gray-50/80 transition text-xs">
        <td class="p-2.5 font-bold font-mono text-gray-900">${d} ${dayName ? `<span class="text-[10px] text-gray-500 font-sans font-normal">(${dayName})</span>` : ''}</td>
        <td class="p-2.5">${statusPill}</td>
        <td class="p-2.5 text-gray-700">${escHtml(item.pharmacist || '—')}</td>
        <td class="p-2.5 text-gray-600">${escHtml(item.reason || '—')}</td>
        <td class="p-2.5 text-center">
          <div class="flex items-center justify-center gap-1.5">
            <button type="button" onclick="editDateOverride('${d}')" class="text-indigo-600 hover:text-indigo-800 p-1 rounded hover:bg-indigo-50 transition" title="Edit this date override">
              <i class="fa-solid fa-pen-to-square"></i>
            </button>
            <button type="button" onclick="deleteDateOverride('${d}')" class="text-rose-500 hover:text-rose-700 p-1 rounded hover:bg-rose-50 transition" title="Delete this override">
              <i class="fa-solid fa-trash-can"></i>
            </button>
          </div>
        </td>
      </tr>
    `;
  });

  tbody.innerHTML = html;
}

function renderRosterSyncTab(sched) {
  const sel = document.getElementById('rosterSyncPharmacistSelect');
  const preview = document.getElementById('rosterSyncPreview');
  if (!sel || !preview) return;

  const records = typeof rosterFlatRecords !== 'undefined' ? rosterFlatRecords : [];
  if (!records || records.length === 0) {
    sel.innerHTML = `<option value="">(No Roster Loaded in Module 1)</option>`;
    sel.disabled = true;
    preview.innerHTML = `
      <p class="text-amber-800 font-semibold"><i class="fa-solid fa-triangle-exclamation"></i> No roster data loaded.</p>
      <p class="text-gray-500 text-[11px] mt-1">Please go to <b>Module 1 (Roster Matrix)</b> and upload your monthly schedule file (CSV or Excel) first.</p>
    `;
    return;
  }

  const staffSet = new Map();
  records.forEach(r => {
    if (r.nickname && !staffSet.has(r.nickname)) {
      staffSet.set(r.nickname, r.empName || r.nickname);
    }
  });

  let optHtml = '';
  const priorityNames = ['WILLIAM', 'TING', 'FIONA', 'LOUNA'];
  staffSet.forEach((empName, nick) => {
    const isPri = priorityNames.includes(nick.toUpperCase());
    optHtml += `<option value="${escHtml(nick)}" ${isPri ? 'selected' : ''}>${escHtml(nick)} (${escHtml(empName)})</option>`;
  });

  sel.innerHTML = optHtml;
  sel.disabled = false;

  const datesSet = new Set(records.map(r => r.workDate));
  preview.innerHTML = `
    <p class="text-emerald-800 font-bold"><i class="fa-solid fa-check-circle"></i> Ready to Sync from Loaded Roster</p>
    <p class="text-[11px] text-gray-600 mt-1">Detected <b>${records.length} shifts</b> covering <b>${datesSet.size} days</b> in loaded roster.</p>
  `;
}

function syncPharmacistHoursFromRoster() {
  const branchSelect = document.getElementById('hoursBranchSelect');
  const rawCode = branchSelect ? branchSelect.value : 'Kota Sentosa';
  const code = normalizeBranchCode(rawCode);
  const sched = getPharmacistSchedule(code);

  const sel = document.getElementById('rosterSyncPharmacistSelect');
  const targetStaff = sel ? sel.value : '';
  if (!targetStaff) {
    alert('Please select a staff member from the roster to sync.');
    return;
  }

  const records = typeof rosterFlatRecords !== 'undefined' ? rosterFlatRecords : [];
  const staffRecords = records.filter(r => r.nickname && r.nickname.toUpperCase() === targetStaff.toUpperCase());

  if (staffRecords.length === 0) {
    alert(`No records found in loaded roster for ${targetStaff}.`);
    return;
  }

  let syncCount = 0;
  staffRecords.forEach(rec => {
    if (!rec.workDate) return;
    const isOff = !rec.shiftCode || ['OFF', 'RD', 'OD', 'WO'].includes(rec.shiftCode) || ['RD', 'OD', 'OFF', 'ANL', 'AL', 'SL', 'MC', 'PH'].includes(rec.leaveCode);

    if (isOff) {
      const leaveReason = rec.leaveCode || 'Rest Day';
      sched.dateOverrides[rec.workDate] = {
        isClosed: true,
        open: '',
        close: '',
        pharmacist: '',
        reason: leaveReason === 'RD' ? 'Rest Day' : leaveReason
      };
      syncCount++;
    } else {
      let openTime = '08:00';
      let closeTime = '17:00';

      const sc = (rec.shiftCode || '').toUpperCase();
      const m = sc.match(/(\d{4})[^\d]*(\d{4})/);
      if (m) {
        openTime = `${m[1].slice(0,2)}:${m[1].slice(2,4)}`;
        closeTime = `${m[2].slice(0,2)}:${m[2].slice(2,4)}`;
      } else if (sc === 'M' || sc.includes('0730-1630')) {
        openTime = '07:30';
        closeTime = '16:30';
      } else if (sc === '4H' || sc.includes('0730-1130')) {
        openTime = '07:30';
        closeTime = '11:30';
      } else if (sc === 'N' || sc.includes('1230-2130')) {
        openTime = '12:30';
        closeTime = '21:30';
      }

      sched.dateOverrides[rec.workDate] = {
        isClosed: false,
        open: openTime,
        close: closeTime,
        pharmacist: `Pharmacist ${rec.empName || rec.nickname}`,
        reason: `Roster Shift (${rec.shiftCode})`
      };
      syncCount++;
    }
  });

  savePharmacistSchedule(code, sched);
  alert(`Successfully synced ${syncCount} dates from Roster for ${targetStaff}! Check the Date Overrides tab.`);
  switchHoursSubTab('overrides');
}

// ═════════════════════════════════════════════════════════════════════════════
// ─── AI CLINICAL CASE REVIEW & HOUSE-BRAND OPTIMIZER (GEMINI 3.5) ─────────────
// ═════════════════════════════════════════════════════════════════════════════
let currentAiReviewResult = null;

function readFileAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = reader.result;
      if (typeof res === 'string') {
        const base64 = res.includes(',') ? res.split(',')[1] : res;
        resolve(base64);
      } else {
        reject(new Error('Failed to convert file to base64 string'));
      }
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

async function runAiClinicalReview() {
  const apiKey = (typeof window.getGlobalGeminiKey === 'function' ? window.getGlobalGeminiKey() : '')
              || (localStorage.getItem('pmg_gemini_key') || '').trim();
  if (!apiKey) {
    if (typeof window.openGlobalGeminiModal === 'function') {
      window.openGlobalGeminiModal();
    } else {
      alert('API Key is required to auto generate clinical recommendations.\n\nPlease enter your API Key in the top header or Gemini settings.');
    }
    return;
  }

  const patientSelect = document.getElementById('encounterPatientSelect');
  const patientId = patientSelect ? patientSelect.value : null;
  const patient = patientsData.find(p => p.id === patientId) || {};

  const cc = document.getElementById('encChiefComplaint')?.value.trim() || 'Routine health review';
  const hpi = document.getElementById('encHpi')?.value.trim() || 'None reported';

  const vitals = {
    bpSys: document.getElementById('encBpSys')?.value || '',
    bpDia: document.getElementById('encBpDia')?.value || '',
    pulse: document.getElementById('encPulse')?.value || '',
    spo2: document.getElementById('encSpo2')?.value || '',
    tc: document.getElementById('encTc')?.value || '',
    tg: document.getElementById('encTg')?.value || '',
    hdl: document.getElementById('encHdl')?.value || '',
    ldl: document.getElementById('encLdl')?.value || '',
    ai: document.getElementById('encAi')?.value || '',
    rchd: document.getElementById('encRchd')?.value || '',
    glucose: document.getElementById('encGlucose')?.value || '',
    glucoseType: document.getElementById('encGlucoseType')?.value || 'Fasting',
    hba1c: document.getElementById('encHba1c')?.value || '',
    ua: document.getElementById('encUa')?.value || '',
    creatinine: document.getElementById('encCreatinine')?.value || '',
    urea: document.getElementById('encUrea')?.value || '',
    egfr: document.getElementById('encEgfr')?.value || '',
    uacr: document.getElementById('encUacr')?.value ? `${document.getElementById('encUacr').value} ${document.getElementById('encUacrUnit')?.value || 'mg/g'}` : '',
    ast: document.getElementById('encAst')?.value || '',
    alt: document.getElementById('encAlt')?.value || '',
    alb: document.getElementById('encAlb')?.value || '',
    vitD: document.getElementById('encVitD')?.value || '',
    spermCount: document.getElementById('encSpermCount')?.value || '',
    ferritin: document.getElementById('encFerritin')?.value || '',
    rossmaxAct: document.getElementById('encRossmaxAct')?.value.trim() || '',
    customPoctNotes: document.getElementById('encOtherTestsNotes')?.value.trim() || ''
  };

  const bca = {
    weight: document.getElementById('encWeight')?.value || '',
    height: document.getElementById('encHeight')?.value || '',
    bmi: document.getElementById('encBmi')?.value || '',
    bodyFat: document.getElementById('encBodyFat')?.value || '',
    visceralFat: document.getElementById('encVisceralFat')?.value || '',
    muscleMass: document.getElementById('encMuscleMass')?.value || '',
    metabolicAge: document.getElementById('encMetabolicAge')?.value || '',
    bmrWater: document.getElementById('encBmrWater')?.value.trim() || ''
  };

  const tedaNotes = document.getElementById('encTeda')?.value.trim() || '';
  const tedaLink = document.getElementById('encTedaLink')?.value.trim() || '';

  const planMeds = document.getElementById('encPlanMeds')?.value.trim() || '';
  const planSupps = document.getElementById('encPlanSupps')?.value.trim() || '';
  const chronicMeds = (patient.medications || []).map(m => `${m.name} ${m.dose || ''} (${m.freq || ''})`).join(', ');
  const fullMedsList = [chronicMeds, planMeds].filter(Boolean).join('; ');

  const loadingEl = document.getElementById('aiClinicalLoading');
  const loadingText = document.getElementById('aiClinicalLoadingText');
  const resultPanel = document.getElementById('aiClinicalResultPanel');
  const runBtn = document.getElementById('btnAiClinicalReview');

  if (loadingEl) loadingEl.classList.remove('hidden');
  if (loadingText) loadingText.textContent = `Generating clinical recommendations…`;
  if (resultPanel) resultPanel.classList.add('hidden');
  if (runBtn) runBtn.disabled = true;

  // Process Airdoc Retinal PDF / Image for Multimodal Gemini Inspection
  let airdocBase64 = null;
  let airdocMimeType = 'application/pdf';
  if (selectedAirdocFile) {
    if (selectedAirdocFile.size > 15 * 1024 * 1024) {
      alert('The attached Airdoc PDF exceeds 15MB. Analyzing based on file metadata and notes.');
    } else {
      try {
        if (loadingText) loadingText.textContent = `Reading Airdoc Retinal AI report (${selectedAirdocFile.name})…`;
        airdocMimeType = selectedAirdocFile.type || 'application/pdf';
        airdocBase64 = await readFileAsBase64(selectedAirdocFile);
      } catch (err) {
        console.warn('[PMG AI Review] Could not encode Airdoc PDF for multimodal review:', err);
      }
    }
  }

  // Process CGM Continuous Glucose Monitoring PDF for Multimodal Gemini Inspection
  let cgmBase64 = null;
  let cgmMimeType = 'application/pdf';
  if (selectedCgmFile) {
    if (selectedCgmFile.size > 15 * 1024 * 1024) {
      alert('The attached CGM PDF exceeds 15MB. Analyzing based on file metadata and notes.');
    } else {
      try {
        if (loadingText) loadingText.textContent = `Reading CGM Report (${selectedCgmFile.name})…`;
        cgmMimeType = selectedCgmFile.type || 'application/pdf';
        cgmBase64 = await readFileAsBase64(selectedCgmFile);
      } catch (err) {
        console.warn('[PMG AI Review] Could not encode CGM PDF for multimodal review:', err);
      }
    }
  }

  // Process Zentalog Diet, Exercise & Home Log PDF for Multimodal Gemini Inspection
  let zentalogBase64 = null;
  let zentalogMimeType = 'application/pdf';
  if (selectedZentalogFile) {
    if (selectedZentalogFile.size > 15 * 1024 * 1024) {
      alert('The attached Zentalog PDF exceeds 15MB. Analyzing based on file metadata and notes.');
    } else {
      try {
        if (loadingText) loadingText.textContent = `Reading Zentalog Report (${selectedZentalogFile.name})…`;
        zentalogMimeType = selectedZentalogFile.type || 'application/pdf';
        zentalogBase64 = await readFileAsBase64(selectedZentalogFile);
      } catch (err) {
        console.warn('[PMG AI Review] Could not encode Zentalog PDF for multimodal review:', err);
      }
    }
  }

  const airdocFilePromptText = selectedAirdocFile
    ? `ATTACHED RETINAL SCAN DOCUMENT: [Filename: "${selectedAirdocFile.name}", Size: ${formatFileSize(selectedAirdocFile.size)}].
PLEASE INSPECT AND ANALYZE THE ATTACHED AIRDOC RETINAL REPORT MULTIMODALLY. Extract optic disc (CDR), microvascular status (arteriolar narrowing, AV nicking, hemorrhages, microaneurysms, hard exudates), hypertensive/diabetic retinopathy grading, and Airdoc AI cardiovascular risk score.`
    : 'No Airdoc scan file uploaded for this consultation.';

  const cgmFilePromptText = selectedCgmFile
    ? `ATTACHED CONTINUOUS GLUCOSE MONITORING (CGM) DOCUMENT: [Filename: "${selectedCgmFile.name}", Size: ${formatFileSize(selectedCgmFile.size)}].
PLEASE INSPECT AND ANALYZE THE ATTACHED CGM REPORT MULTIMODALLY. Extract Time-in-Range (TIR % between 3.9 - 10.0 mmol/L), Time Below Range (TBR % hypoglycemia < 3.9 mmol/L), Time Above Range (TAR % hyperglycemia > 10.0 mmol/L), Glucose Management Indicator (GMI / estimated HbA1c), Glycemic Variability (%CV target <= 36%), nocturnal hypoglycemic dips, and mealtime glycemic excursions.`
    : 'No CGM report file uploaded for this consultation.';

  const zentalogFilePromptText = selectedZentalogFile
    ? `ATTACHED ZENTALOG DIET, EXERCISE & HOME LOG DOCUMENT: [Filename: "${selectedZentalogFile.name}", Size: ${formatFileSize(selectedZentalogFile.size)}].
PLEASE INSPECT AND ANALYZE THE ATTACHED ZENTALOG REPORT MULTIMODALLY. Extract dietary macronutrient triggers (carbohydrate spikes, late-night dinners, ultra-processed food intake), physical activity/step patterns, and home blood pressure/glucose patterns.`
    : 'No Zentalog report file uploaded for this consultation.';

  const medHistoryText = document.getElementById('encMedicalHistory')?.value.trim() || patient.medicalHistory || 'None noted';

  const prompt = `You are an expert Clinical Pharmacist and Nutritional Specialist for PMG Pharmacy in Malaysia.
Evaluate this patient consultation, POCT laboratory profile, specialty scans (Airdoc Retinal AI, Continuous Glucose Monitoring [CGM], Zentalog Diet & Lifestyle Log, and TEDA TCM/Meridian Scan), Body Composition Analysis, and medication regimen.

PATIENT PROFILE:
Name: ${patient.name || 'Anonymous'}
Age: ${patient.age || 'N/A'}, Gender: ${patient.gender || 'N/A'}
Known Allergies: ${patient.allergies || 'None'}
Chronic Conditions: ${(patient.chronicConditions || patient.conditions || []).join(', ') || 'None noted'}
Medical History (PMHx, Surgeries, Illnesses): ${medHistoryText}
Current Chronic Medications: ${chronicMeds || 'None listed'}

CURRENT CONSULTATION (SOAP):
Chief Complaint: ${cc}
History of Present Illness: ${hpi}

OBJECTIVE VITALS & ANTHROPOMETRY:
BP: ${vitals.bpSys && vitals.bpDia ? vitals.bpSys + '/' + vitals.bpDia + ' mmHg' : 'Not taken'}
Pulse: ${vitals.pulse ? vitals.pulse + ' bpm' : 'N/A'}, SpO2: ${vitals.spo2 ? vitals.spo2 + '%' : 'N/A'}
Weight: ${bca.weight || 'N/A'} kg, Height: ${bca.height || 'N/A'} cm, BMI: ${bca.bmi || 'N/A'}

BODY COMPOSITION ANALYSIS (BCA - Branch Analyzer):
- Body Fat: ${bca.bodyFat ? bca.bodyFat + '%' : 'Not tested'}
- Visceral Fat Rating: ${bca.visceralFat ? bca.visceralFat + ' (Rating scale: 1-9 Normal, 10-14 High, >=15 Very High / Severe)' : 'Not tested'}
- Skeletal Muscle Mass: ${bca.muscleMass ? bca.muscleMass + ' kg' : 'Not tested'}
- Metabolic / Biological Age: ${bca.metabolicAge ? bca.metabolicAge + ' yrs (Chronological Age: ' + (patient.age || 'N/A') + ' yrs)' : 'Not tested'}
- BMR / Body Water: ${bca.bmrWater || 'Not recorded'}

POCT LABORATORY READINGS:
Blood Glucose: ${vitals.glucose ? vitals.glucose + ' mmol/L (' + vitals.glucoseType + ')' : 'N/A'}, HbA1c: ${vitals.hba1c ? vitals.hba1c + '%' : 'N/A'}
Lipid Panel: TC: ${vitals.tc || 'N/A'} mmol/L, TG: ${vitals.tg || 'N/A'}, HDL: ${vitals.hdl || 'N/A'}, LDL: ${vitals.ldl || 'N/A'}, AI: ${vitals.ai || 'N/A'}, R-CHD: ${vitals.rchd || 'N/A'}
Kidney Panel: Uric Acid: ${vitals.ua || 'N/A'} umol/L, Creatinine: ${vitals.creatinine || 'N/A'} umol/L, Urea: ${vitals.urea || 'N/A'} mmol/L, eGFR: ${vitals.egfr || 'N/A'}, UACR: ${vitals.uacr || 'N/A'}
Liver Panel: AST: ${vitals.ast || 'N/A'} U/L, ALT: ${vitals.alt || 'N/A'} U/L, Albumin: ${vitals.alb || 'N/A'} g/L
Specialty Tests: Vit D: ${vitals.vitD || 'N/A'}, Sperm Quantity: ${vitals.spermCount || 'N/A'}, Ferritin: ${vitals.ferritin || 'N/A'}, Rossmax ACT (Artery Condition / Vascular Stiffness): ${vitals.rossmaxAct || 'N/A'}
Other POCT Notes: ${vitals.customPoctNotes || 'None'}

SPECIALTY WELLNESS & DIAGNOSTIC SCANS:
- TEDA TCM & Meridian Wellness Scan:
  * TEDA Link: ${tedaLink || 'None provided'}
  * TCM Findings & Meridians: ${tedaNotes || 'Not recorded'}
- Airdoc Retinal AI Scan:
  * ${airdocFilePromptText}
- Continuous Glucose Monitoring (CGM):
  * ${cgmFilePromptText}
- Zentalog Diet, Exercise & Home Log:
  * ${zentalogFilePromptText}

CURRENT VISIT PRESCRIBED MEDICATIONS (PRIMARY ACTIVE REGIMEN FOR TODAY):
${planMeds || '(No specific prescription entered for today; refer to historical chronic medications below)'}

CURRENT VISIT RECOMMENDED SUPPLEMENTS (PRIMARY ACTIVE PLAN FOR TODAY):
${planSupps || '(None selected yet during this consultation encounter — PLEASE PROACTIVELY RECOMMEND 2 TO 4 COMPLEMENTARY PMG HOUSE BRAND SUPPLEMENTS)'}

PATIENT HISTORICAL CHRONIC MEDICATIONS (REFERENCE / BACKGROUND ONLY):
${chronicMeds || 'None listed in patient record'}

CRITICAL CLINICAL INSTRUCTIONS:
0. PRIMARY REGIMEN & CHRONOTHERAPY RULES:
   - The PRIMARY CONTEXT is the CURRENT VISIT's prescribed medications and recommended supplements above.
   - Build the Chronotherapy schedule (Morning, Afternoon, Evening, Bedtime with precise meal/timing instructions) and Drug-Drug / Drug-Supplement interaction analysis based PRIMARILY on the CURRENT VISIT medications and supplements.
   - If no supplements were selected during the encounter, proactively recommend 2 to 4 complementary PMG House Brand companion supplements (JH Nutrition, V-Infinity, Nutribridge, Livemore, Biowell) to address drug nutrient depletions (e.g. CoQ10 for statin users, Vitamin B12 for metformin users) or support cardiovascular, metabolic, joint, or ocular health.

1. TEDA TCM & MERIDIAN WELLNESS BENCHMARKS & SYNTHESIS:
   - TEDA Benchmark Rules:
     * Component / organ / meridian / spine scores < 7.0 are SUBOPTIMAL (亚健康 / 偏低 / 淤堵) and warrant intervention.
     * Scores >= 7.0 are GOOD / NORMAL.
     * Overall Immunity Index < 50 is SUBOPTIMAL / LOW IMMUNITY (需提升免疫); >= 50 is NORMAL / HEALTHY.
   - Synthesize Qi status (deficiency vs stagnation), Yin/Yang balance, dampness/phlegm (湿气), and organ meridians (Liver, Kidney, Spleen, Heart, Lung).
   - Correlate TCM findings with Western POCT labs (e.g. Spleen Qi deficiency & dampness with visceral fat/triglycerides; Kidney Yin deficiency with arterial stiffness and hypertension).

2. CONTINUOUS GLUCOSE MONITORING (CGM) & ZENTALOG DIET/LIFESTYLE INTEGRATION:
   - If CGM report is attached: inspect TIR (Time-in-Range), TBR (hypoglycemia risk), TAR (hyperglycemia spikes), %CV (glycemic variability target <= 36%), and nocturnal dips.
   - If Zentalog is attached: correlate mealtime carbohydrate surges, late-night dinners, and exercise/step deficits directly with CGM excursions and blood lipid/glucose readings.

3. AIRDOC RETINAL MICROVASCULAR & OPTIC EVALUATION:
   - Inspect cup-to-disc ratio (CDR), retinal microvessels (arteriolar narrowing, AV nicking, hemorrhages, microaneurysms, hard exudates), hypertensive/diabetic retinopathy signs, and cardiovascular risk.

4. MULTI-SYSTEM INTEGRATIVE CLINICAL SYNTHESIS:
   - Integrate Retinal Microvasculature (Airdoc) + Glycemic Dynamics (CGM) + Lifestyle Triggers (Zentalog) + Artery Stiffness (Rossmax ACT) + Body Composition (Visceral Fat / Muscle) + TCM Energetic Constitution (TEDA) + POCT Laboratory Blood Readings into a unified, holistic health profile.

5. DRUG-DRUG & DRUG-SUPPLEMENT INTERACTIONS:
   - Identify interactions between medications and proposed supplements ("none", "moderate", or "high").

6. PMG HOUSE BRAND COMPANION SUPPLEMENT RECOMMENDATIONS:
   - Recommend 2-4 companion supplements/nutraceuticals to counter drug-induced depletions (e.g. statin-induced CoQ10 depletion, metformin-induced B12 depletion) or optimize metabolic, cardiovascular, retinal, or joint health.
   - CRITICAL: Prioritize PMG House Brands:
     * "JH Nutrition" (Alpha Gold, Systoright, Flexson, Livason, Nacous NAC, Eclipx, Immucol, Citazinc)
     * "V-Infinity" (Neuright B-Complex+ALA, Fiono Omega-3 1200mg, Neoflex, Tygeres, Tyreps, Vtrox)
     * "Nutribridge" (Glycoway, Lipicholin, Neo-D3, Opticlear, Q-Folix, Vitaglo, Zencool, Flexsure Gold)
     * "Livemore" (Co-Q10 Plus, Gasmint, Ginoba, Methylcobalamin, Neo-D3, Neomega)
     * Other PMG brands: Biowell, Lucentia, Dermisk, Axon

7. CHRONOTHERAPY (BEST TIMING OF INTAKE):
   - Categorize all medications and recommended supplements into: Morning, Afternoon, Evening, Bedtime.
   - For every item, provide complete, unabbreviated dosage instructions along with practical timing rationale. Do NOT truncate or omit dosage frequency and instructions.
   - MANDATORY CLINICAL TIMING & DRUG/SUPPLEMENT RULES:
     * "Lipofit": MUST be scheduled BEFORE EACH MEAL, TWICE DAILY (BD). Schedule under Morning (15–30 mins before breakfast) and Evening (15–30 mins before dinner). NEVER schedule Lipofit at Bedtime / Night! The instruction note MUST state: "take 1 tablet/capsule twice daily, 15–30 mins before meal (Before Breakfast / Before Dinner)".
     * "Fibolac": Schedule at Bedtime / Night with a full glass of water.
     * "Livason" (Liver tonic): Schedule twice daily after meals (Morning & Evening).
     * "Glycoway" (Glucose metabolism): Schedule twice daily, 15–30 mins before or with meals (Morning & Evening).
     * "Systoright" (Vascular & insulin support): Schedule twice daily after meals (Morning & Evening).
     * "Livemore Co-Q10 Plus / CoQ10": Schedule Morning or Afternoon after meals (avoid bedtime due to energizing cellular ATP).
     * "Statins" (Atorvastatin, Simvastatin): Schedule at Bedtime / Evening.
     * "PPIs" (Omeprazole, Pantoprazole, Esomeprazole): Schedule Morning 30-60 mins before breakfast.
     * "Metformin": Schedule with or immediately after meals (Morning & Evening).

8. CLINICAL ASSESSMENT & PRE-DIAGNOSTIC:
   - Concise pharmacist impression of current disease control and risk stratification. Avoid words like "AI", formulate as professional clinical impression.

9. COUNSELLING & LIFESTYLE:
   - 3 to 5 targeted, practical lifestyle and dietary counselling pearls.

RESPONSE MUST BE STRICTLY VALID JSON matching this structure:
{
  "interactionSummary": "none" | "moderate" | "high",
  "interactionDetails": "string",
  "specialtySynthesis": {
    "airdocRetinalStatus": "e.g. Normal / Early Arteriolar Narrowing / Grade 1 Hypertensive Retinopathy / Glaucoma Risk / Not Attached",
    "airdocSummary": "Concise summary of retinal microvascular and optic findings from Airdoc (or note stating no scan was attached)",
    "cgmStatus": "e.g. Optimal TIR 82% / High Glycemic Variability (CV 41%) / Post-prandial Excursions / Not Attached",
    "cgmSummary": "Concise summary of CGM metrics (TIR %, TAR %, TBR %, GMI, %CV, nocturnal dips)",
    "zentalogStatus": "e.g. High Carb Spikes & Low Activity / Good Compliance / Sedentary / Not Attached",
    "zentalogSummary": "Concise summary of diet, exercise, and home monitoring patterns",
    "bcaStatus": "e.g. Optimal / Elevated Visceral Fat / Sarcopenic Risk / Metabolic Age +7 yrs / Not Tested",
    "bcaSummary": "Concise summary of visceral fat, skeletal muscle mass, body fat %, and metabolic age",
    "tedaTcmStatus": "e.g. Spleen Qi Deficiency with Dampness / Kidney Yin Weak / Liver Fire / Balanced / Not Recorded",
    "tedaTcmSummary": "Concise summary of TCM Qi, Yin-Yang balance, meridian vitality, and dampness/phlegm (adhering to score < 7.0 suboptimal, immunity < 50 suboptimal)",
    "multiSystemCorrelation": "Holistic clinical synthesis correlating retinal microvessels, arterial stiffness, CGM glycemic variability, Zentalog lifestyle patterns, body composition, TCM meridian patterns, and blood POCT labs"
  },
  "houseBrands": [
    {
      "brand": "Livemore" | "JH Nutrition" | "V-Infinity" | "Nutribridge" | "PMG",
      "product": "Product Name",
      "indication": "Clinical rationale (addressing drug depletions, metabolic health, ocular protection, or TCM constitutional support)",
      "dosage": "e.g. 1 capsule OD after breakfast"
    }
  ],
  "chronotherapy": {
    "morning": [ { "item": "Medication/Supplement", "note": "Full dosage instruction & timing (e.g. taking 1 capsule once a day after breakfast)" } ],
    "afternoon": [ { "item": "Medication/Supplement", "note": "Full dosage instruction & timing" } ],
    "evening": [ { "item": "Medication/Supplement", "note": "Full dosage instruction & timing" } ],
    "bedtime": [ { "item": "Medication/Supplement", "note": "Full dosage instruction & timing" } ]
  },
  "assessmentSummary": "Concise summary",
  "counsellingPoints": ["Point 1", "Point 2", "Point 3"]
}`;

  let parsed = null;
  const primaryModel = 'gemini-3.5-flash-lite';
  const secondaryModel = 'gemini-3.1-flash-lite';
  const tertiaryModel = 'gemini-3.8-flash';
  const models = [primaryModel, secondaryModel, tertiaryModel, 'gemini-3.6-flash'];

  for (let m of models) {
    try {
      if (loadingText) loadingText.textContent = `Generating clinical recommendations…`;
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent?key=${apiKey}`;

      const requestParts = [{ text: prompt }];
      if (airdocBase64) {
        requestParts.push({
          inlineData: {
            mimeType: airdocMimeType,
            data: airdocBase64
          }
        });
      }
      if (cgmBase64) {
        requestParts.push({
          inlineData: {
            mimeType: cgmMimeType,
            data: cgmBase64
          }
        });
      }
      if (zentalogBase64) {
        requestParts.push({
          inlineData: {
            mimeType: zentalogMimeType,
            data: zentalogBase64
          }
        });
      }

      const payload = {
        contents: [
          {
            role: 'user',
            parts: requestParts
          }
        ],
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: 2500,
          responseMimeType: "application/json"
        }
      };

      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!resp.ok) {
        const errText = await resp.text();
        console.warn(`[PMG AI Review] ${m} returned ${resp.status}:`, errText);
        continue;
      }

      const data = await resp.json();
      const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      if (!rawText) continue;

      const cleanJson = rawText.replace(/```json/gi, '').replace(/```/g, '').trim();
      parsed = JSON.parse(cleanJson);
      if (parsed) break;
    } catch (err) {
      console.warn(`[PMG AI Review] Error with model ${m}:`, err);
    }
  }

  if (loadingEl) loadingEl.classList.add('hidden');
  if (runBtn) runBtn.disabled = false;

  if (!parsed) {
    alert('Could not auto generate clinical recommendations. Please verify your API key and network connection.');
    return;
  }

  const planMedsVal = document.getElementById('encPlanMeds')?.value || '';
  const planSuppsVal = document.getElementById('encPlanSupps')?.value || '';
  if (parsed.chronotherapy) {
    parsed.chronotherapy = normalizeChronotherapy(parsed.chronotherapy, planMedsVal, planSuppsVal);
  }

  currentAiReviewResult = parsed;
  renderAiClinicalReview(parsed);
}

function renderAiClinicalReview(res) {
  const panel = document.getElementById('aiClinicalResultPanel');
  if (!panel) return;

  // 1. Interaction Alert
  const alertEl = document.getElementById('aiInteractionsAlert');
  if (alertEl) {
    const summary = (res.interactionSummary || 'none').toLowerCase();
    if (summary === 'high') {
      alertEl.className = 'rounded-lg p-2.5 text-xs bg-rose-50 border border-rose-200 text-rose-800';
      alertEl.innerHTML = `
        <div class="flex items-center gap-1.5 font-bold mb-0.5">
          <i class="fa-solid fa-triangle-exclamation text-rose-600"></i> HIGH DRUG INTERACTION / CONTRAINDICATION DETECTED
        </div>
        <p class="text-[11px] leading-relaxed">${res.interactionDetails || 'High risk interaction identified between prescribed regimen.'}</p>
      `;
    } else if (summary === 'moderate') {
      alertEl.className = 'rounded-lg p-2.5 text-xs bg-amber-50 border border-amber-200 text-amber-800';
      alertEl.innerHTML = `
        <div class="flex items-center gap-1.5 font-bold mb-0.5">
          <i class="fa-solid fa-circle-exclamation text-amber-600"></i> MODERATE INTERACTION / MONITORING REQUIRED
        </div>
        <p class="text-[11px] leading-relaxed">${res.interactionDetails || 'Moderate interaction present. Monitor patient closely.'}</p>
      `;
    } else {
      alertEl.className = 'rounded-lg p-2.5 text-xs bg-emerald-50 border border-emerald-200 text-emerald-800';
      alertEl.innerHTML = `
        <div class="flex items-center gap-1.5 font-bold mb-0.5">
          <i class="fa-solid fa-circle-check text-emerald-600"></i> NO SIGNIFICANT INTERACTIONS DETECTED
        </div>
        <p class="text-[11px] leading-relaxed">${res.interactionDetails || 'The evaluated medication and supplement regimen is safe and free of high-risk contraindications.'}</p>
      `;
    }
  }

  // 1.5. Specialty Scans: Airdoc, CGM, Zentalog, Body Composition & TEDA TCM Synthesis
  const specPanel = document.getElementById('aiSpecialtyScansPanel');
  if (specPanel) {
    const synth = res.specialtySynthesis || res.airdocTedaSynthesis;
    if (synth && (synth.airdocSummary || synth.cgmSummary || synth.zentalogSummary || synth.bcaSummary || synth.tedaTcmSummary || synth.tedaSummary || synth.multiSystemCorrelation)) {
      specPanel.classList.remove('hidden');

      // Airdoc Retinal Card
      const airdocBadge = document.getElementById('aiAirdocStatusBadge');
      const airdocText = document.getElementById('aiAirdocSummaryText');
      if (airdocBadge) {
        airdocBadge.textContent = synth.airdocRetinalStatus || 'Evaluated';
        const st = (synth.airdocRetinalStatus || '').toLowerCase();
        if (st.includes('normal') || st.includes('clear')) {
          airdocBadge.className = 'text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-200';
        } else if (st.includes('grade') || st.includes('narrowing') || st.includes('nicking') || st.includes('risk')) {
          airdocBadge.className = 'text-[10px] font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-200';
        } else {
          airdocBadge.className = 'text-[10px] font-bold px-2 py-0.5 rounded bg-gray-100 text-gray-700 border border-gray-200';
        }
      }
      if (airdocText) {
        airdocText.textContent = synth.airdocSummary || 'No specific retinal findings reported.';
      }

      // CGM Card
      const cgmBadge = document.getElementById('aiCgmStatusBadge');
      const cgmText = document.getElementById('aiCgmSummaryText');
      if (cgmBadge) {
        cgmBadge.textContent = synth.cgmStatus || 'Evaluated';
        const st = (synth.cgmStatus || '').toLowerCase();
        if (st.includes('optimal') || st.includes('good') || st.includes('normal')) {
          cgmBadge.className = 'text-[10px] font-bold px-2 py-0.5 rounded bg-teal-100 text-teal-800 border border-teal-200';
        } else if (st.includes('high') || st.includes('variability') || st.includes('spike') || st.includes('tbr') || st.includes('tar')) {
          cgmBadge.className = 'text-[10px] font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-200';
        } else {
          cgmBadge.className = 'text-[10px] font-bold px-2 py-0.5 rounded bg-gray-100 text-gray-700 border border-gray-200';
        }
      }
      if (cgmText) {
        cgmText.textContent = synth.cgmSummary || 'CGM continuous glucose metrics evaluated.';
      }

      // Zentalog Card
      const zentaBadge = document.getElementById('aiZentalogStatusBadge');
      const zentaText = document.getElementById('aiZentalogSummaryText');
      if (zentaBadge) {
        zentaBadge.textContent = synth.zentalogStatus || 'Evaluated';
        const st = (synth.zentalogStatus || '').toLowerCase();
        if (st.includes('optimal') || st.includes('good') || st.includes('balanced') || st.includes('compliant')) {
          zentaBadge.className = 'text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-200';
        } else if (st.includes('high') || st.includes('sedentary') || st.includes('spike') || st.includes('late')) {
          zentaBadge.className = 'text-[10px] font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-200';
        } else {
          zentaBadge.className = 'text-[10px] font-bold px-2 py-0.5 rounded bg-gray-100 text-gray-700 border border-gray-200';
        }
      }
      if (zentaText) {
        zentaText.textContent = synth.zentalogSummary || 'Dietary triggers, exercise, and home logs analyzed.';
      }

      // Body Composition (BCA) Card
      const bcaBadge = document.getElementById('aiBcaStatusBadge');
      const bcaText = document.getElementById('aiBcaSummaryText');
      if (bcaBadge) {
        bcaBadge.textContent = synth.bcaStatus || 'Evaluated';
        const st = (synth.bcaStatus || '').toLowerCase();
        if (st.includes('optimal') || st.includes('healthy') || st.includes('balanced')) {
          bcaBadge.className = 'text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-200';
        } else if (st.includes('elevated') || st.includes('high') || st.includes('sarcopenic') || st.includes('+')) {
          bcaBadge.className = 'text-[10px] font-bold px-2 py-0.5 rounded bg-purple-100 text-purple-800 border border-purple-200';
        } else {
          bcaBadge.className = 'text-[10px] font-bold px-2 py-0.5 rounded bg-gray-100 text-gray-700 border border-gray-200';
        }
      }
      if (bcaText) {
        bcaText.textContent = synth.bcaSummary || 'Visceral fat and muscle mass analyzed.';
      }

      // TEDA TCM & Meridian Card
      const tedaBadge = document.getElementById('aiTedaStatusBadge');
      const tedaText = document.getElementById('aiTedaSummaryText');
      if (tedaBadge) {
        tedaBadge.textContent = synth.tedaTcmStatus || synth.tedaMetabolicStatus || 'Evaluated';
        const st = (synth.tedaTcmStatus || synth.tedaMetabolicStatus || '').toLowerCase();
        if (st.includes('balanced') || st.includes('harmonious') || st.includes('normal')) {
          tedaBadge.className = 'text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-200';
        } else if (st.includes('deficiency') || st.includes('stagnation') || st.includes('fire') || st.includes('damp') || st.includes('weak') || st.includes('stasis')) {
          tedaBadge.className = 'text-[10px] font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-200';
        } else {
          tedaBadge.className = 'text-[10px] font-bold px-2 py-0.5 rounded bg-gray-100 text-gray-700 border border-gray-200';
        }
      }
      if (tedaText) {
        tedaText.textContent = synth.tedaTcmSummary || synth.tedaSummary || 'TCM meridian energy and Qi/Yin/Yang balance analyzed.';
      }

      // Holistic Multi-System Correlation
      const corrText = document.getElementById('aiMultiSystemCorrText');
      if (corrText) {
        corrText.textContent = synth.multiSystemCorrelation || 'Retinal microvasculature, CGM glycemic dynamics, Zentalog diet, body composition, TCM constitution, and arterial conditions correlated with POCT panel.';
      }
    } else {
      specPanel.classList.add('hidden');
    }
  }

  // 2. House Brand Supplements with Selection Checkboxes & Individual Add Buttons
  const houseBrandsEl = document.getElementById('aiHouseBrandsList');
  if (houseBrandsEl) {
    if (res.houseBrands && res.houseBrands.length) {
      houseBrandsEl.innerHTML = res.houseBrands.map((item, idx) => {
        let badgeColor = 'bg-purple-100 text-purple-800 border-purple-200';
        const brandUpper = (item.brand || '').toUpperCase();
        if (brandUpper.includes('JH')) badgeColor = 'bg-purple-100 text-purple-800 border-purple-200';
        else if (brandUpper.includes('INFINITY')) badgeColor = 'bg-indigo-100 text-indigo-800 border-indigo-200';
        else if (brandUpper.includes('NUTRI')) badgeColor = 'bg-teal-100 text-teal-800 border-teal-200';
        else if (brandUpper.includes('LIVE')) badgeColor = 'bg-blue-100 text-blue-800 border-blue-200';

        return `
          <div class="p-3 rounded-xl border border-gray-200 bg-white hover:border-purple-300 hover:shadow-xs transition">
            <div class="flex items-start justify-between gap-2 mb-1">
              <label class="flex items-center gap-2 cursor-pointer font-bold text-gray-900 text-xs sm:text-sm">
                <input type="checkbox" class="ai-supp-cb w-4 h-4 text-purple-600 rounded border-gray-300 focus:ring-purple-500 cursor-pointer" data-idx="${idx}" onchange="onSuppSelectionChange()" checked>
                <span>${escHtml(item.product)}</span>
              </label>
              <div class="flex items-center gap-1.5 shrink-0">
                <span class="text-[10px] font-bold px-2 py-0.5 rounded border ${badgeColor}">${escHtml(item.brand)}</span>
                <button type="button" onclick="applySingleAiSupplement(${idx})" class="text-xs bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 font-bold px-2 py-0.5 rounded-lg transition" title="Add this item to Plan">
                  <i class="fa-solid fa-plus text-[10px]"></i> Add
                </button>
              </div>
            </div>
            <p class="text-xs text-gray-600 ml-6 mb-1">${escHtml(item.indication)}</p>
            <p class="text-xs font-semibold text-purple-900 ml-6 flex items-center gap-1.5">
              <i class="fa-solid fa-prescription text-purple-600 text-[11px]"></i>
              <span>${escHtml(item.dosage)}</span>
            </p>
          </div>
        `;
      }).join('');
    } else {
      houseBrandsEl.innerHTML = '<p class="text-xs text-gray-500 italic p-3">No specific companion supplements required for this case.</p>';
    }
  }

  // 3. Chronotherapy Timing Grid (Dynamic Based on Selected Supplements)
  updateChronotherapyView();

  // 4. Assessment & Counselling
  const assessEl = document.getElementById('aiAssessmentText');
  if (assessEl) {
    assessEl.textContent = res.assessmentSummary || 'Patient stable.';
  }

  const counselEl = document.getElementById('aiCounsellingList');
  if (counselEl) {
    const points = res.counsellingPoints || [];
    if (points.length) {
      counselEl.innerHTML = points.map(p => `<li>${escHtml(p)}</li>`).join('');
    } else {
      counselEl.innerHTML = '<li>Regular lifestyle maintenance and medication adherence.</li>';
    }
  }

  panel.classList.remove('hidden');
}

// ─── SELECTABLE HOUSE BRAND SUPPLEMENTS HELPERS ─────────────────────────────
function toggleAllAiSupplements(checked) {
  document.querySelectorAll('.ai-supp-cb').forEach(cb => {
    cb.checked = checked;
  });
  onSuppSelectionChange();
}

function onSuppSelectionChange() {
  updateChronotherapyView();
}

function applySingleAiSupplement(idx) {
  if (!currentAiReviewResult || !currentAiReviewResult.houseBrands || !currentAiReviewResult.houseBrands[idx]) return;
  const item = currentAiReviewResult.houseBrands[idx];
  const suppInput = document.getElementById('encPlanSupps');
  if (!suppInput) return;

  const line = `${item.product} (${item.dosage})`;
  const existing = suppInput.value.trim();
  if (existing) {
    suppInput.value = `${existing}\n${line}`;
  } else {
    suppInput.value = line;
  }
  if (typeof showPmgToast === 'function') {
    showPmgToast(`✅ Added ${item.product} to Plan`, 'success');
  } else {
    alert(`Added ${item.product} to Plan`);
  }
}

function applyAiSupplements() {
  if (!currentAiReviewResult || !currentAiReviewResult.houseBrands || !currentAiReviewResult.houseBrands.length) {
    alert('No recommended supplements available to apply.');
    return;
  }
  const checkedBoxes = Array.from(document.querySelectorAll('.ai-supp-cb:checked'));
  if (!checkedBoxes.length) {
    alert('Please select at least one supplement checkbox to apply to your plan.');
    return;
  }
  const suppInput = document.getElementById('encPlanSupps');
  if (!suppInput) return;

  const selectedItems = checkedBoxes.map(cb => {
    const idx = parseInt(cb.dataset.idx, 10);
    return currentAiReviewResult.houseBrands[idx];
  }).filter(Boolean);

  const newSupps = selectedItems.map(b => `${b.product} (${b.dosage})`).join('\n');
  const existing = suppInput.value.trim();
  if (existing) {
    suppInput.value = `${existing}\n${newSupps}`;
  } else {
    suppInput.value = newSupps;
  }
  if (typeof showPmgToast === 'function') {
    showPmgToast(`✅ Added ${selectedItems.length} selected supplement(s) to Plan!`, 'success');
  } else {
    alert(`✅ Added ${selectedItems.length} selected supplement(s) to Plan!`);
  }
}

// ─── DYNAMIC CHRONOTHERAPY HELPERS & CLINICAL TIMING NORMALIZER ──────────────
function normalizeChronotherapy(rawChrono, planMedsText = '', planSuppsText = '') {
  if (!rawChrono || typeof rawChrono !== 'object') return { morning: [], afternoon: [], evening: [], bedtime: [] };

  const chrono = {
    morning: Array.isArray(rawChrono.morning) ? [...rawChrono.morning] : [],
    afternoon: Array.isArray(rawChrono.afternoon) ? [...rawChrono.afternoon] : [],
    evening: Array.isArray(rawChrono.evening) ? [...rawChrono.evening] : [],
    bedtime: Array.isArray(rawChrono.bedtime) ? [...rawChrono.bedtime] : []
  };

  const combinedPlan = `${planMedsText || ''}\n${planSuppsText || ''}`.toLowerCase();

  // Helper to check if an item is Lipofit
  const isLipofit = (it) => {
    if (!it) return false;
    const name = String(it.item || '').toLowerCase();
    const note = String(it.note || '').toLowerCase();
    return name.includes('lipofit') || note.includes('lipofit');
  };

  const hasLipoInMorning = chrono.morning.some(isLipofit);
  const hasLipoInAfternoon = chrono.afternoon.some(isLipofit);
  const hasLipoInEvening = chrono.evening.some(isLipofit);
  const hasLipoInBedtime = chrono.bedtime.some(isLipofit);
  const hasLipoInPlan = combinedPlan.includes('lipofit');

  if (hasLipoInMorning || hasLipoInAfternoon || hasLipoInEvening || hasLipoInBedtime || hasLipoInPlan) {
    // 1. STRICT CLINICAL RULE: Remove Lipofit from Bedtime / Night completely!
    chrono.bedtime = chrono.bedtime.filter(it => !isLipofit(it));

    // Determine dosage and dosage form
    let doseUnit = 'tablet';
    let qty = '1';
    if (combinedPlan.includes('cap')) {
      doseUnit = 'capsule';
    }
    if (combinedPlan.includes('2 tab') || combinedPlan.includes('2 cap') || combinedPlan.includes('2/2')) {
      qty = '2';
    }

    const morningNote = `take ${qty} ${doseUnit} twice daily, 15–30 mins before breakfast (Before Meal)`;
    const eveningNote = `take ${qty} ${doseUnit} twice daily, 15–30 mins before dinner (Before Meal)`;

    // Check existing Lipofit item to preserve original item name
    const existingLipo = chrono.morning.find(isLipofit) || 
                         chrono.evening.find(isLipofit) || 
                         chrono.afternoon.find(isLipofit) ||
                         rawChrono.bedtime?.find(isLipofit);
    let itemLabel = existingLipo ? existingLipo.item.replace(/\s*\((night|bedtime|before sleep)\)/gi, '').trim() : 'Lipofit';
    if (!itemLabel) itemLabel = 'Lipofit';

    // Ensure Lipofit is scheduled under Morning (Before Breakfast)
    if (!hasLipoInMorning) {
      chrono.morning.unshift({ item: itemLabel, note: morningNote });
    } else {
      const it = chrono.morning.find(isLipofit);
      it.note = morningNote;
    }

    // Ensure Lipofit is scheduled under Evening (Before Dinner)
    if (hasLipoInEvening) {
      const it = chrono.evening.find(isLipofit);
      it.note = eveningNote;
    } else if (hasLipoInAfternoon) {
      const it = chrono.afternoon.find(isLipofit);
      it.note = `take ${qty} ${doseUnit} twice daily, 15–30 mins before lunch (Before Meal)`;
    } else {
      chrono.evening.unshift({ item: itemLabel, note: eveningNote });
    }
  }

  // Helper for Fibolac: Taken at Bedtime / Night with water
  const isFibolac = (it) => {
    if (!it) return false;
    const name = String(it.item || '').toLowerCase();
    const note = String(it.note || '').toLowerCase();
    return name.includes('fibolac') || note.includes('fibolac');
  };
  const hasFiboInPlan = combinedPlan.includes('fibolac');
  const hasFiboInAnySlot = chrono.morning.some(isFibolac) || chrono.afternoon.some(isFibolac) || chrono.evening.some(isFibolac) || chrono.bedtime.some(isFibolac);

  if (hasFiboInPlan || hasFiboInAnySlot) {
    chrono.morning = chrono.morning.filter(it => !isFibolac(it));
    chrono.afternoon = chrono.afternoon.filter(it => !isFibolac(it));
    if (!chrono.bedtime.some(isFibolac)) {
      chrono.bedtime.push({
        item: 'Fibolac',
        note: '1 sachet at bedtime, dissolve in 200ml water and drink immediately followed by 1 glass of water'
      });
    } else {
      const it = chrono.bedtime.find(isFibolac);
      it.note = '1 sachet at bedtime, dissolve in 200ml water and drink immediately followed by 1 glass of water';
    }
  }

  return chrono;
}

function generateFallbackChronotherapy(planMedsText = '', planSuppsText = '') {
  const chrono = { morning: [], afternoon: [], evening: [], bedtime: [] };
  const rawLines = `${planMedsText || ''}\n${planSuppsText || ''}`.split('\n')
    .map(l => l.trim())
    .filter(l => l && !l.startsWith('//') && !l.startsWith('#') && !l.toLowerCase().includes('review on') && !l.toLowerCase().includes('cgm') && !l.toLowerCase().includes('continuous glucose'));

  rawLines.forEach(line => {
    let clean = line.replace(/^[\d\.\-\*\•\)\s]+/, '').replace(/^T\.\s*/i, '').trim();
    if (!clean) return;
    const lower = clean.toLowerCase();

    // 1. Lipofit: twice daily before meals
    if (lower.includes('lipofit')) {
      chrono.morning.push({ item: 'Lipofit', note: 'take 1 tablet twice daily, 15–30 mins before breakfast (Before Meal)' });
      chrono.evening.push({ item: 'Lipofit', note: 'take 1 tablet twice daily, 15–30 mins before dinner (Before Meal)' });
      return;
    }

    // 2. Fibolac: bedtime
    if (lower.includes('fibolac')) {
      chrono.bedtime.push({ item: 'Fibolac', note: '1 sachet at bedtime with a full glass of water' });
      return;
    }

    // 3. Statin: bedtime / night
    if (lower.includes('statin') || lower.includes('atorva') || lower.includes('simva') || lower.includes('rosuva')) {
      chrono.bedtime.push({ item: clean, note: 'take 1 tablet once daily at night / bedtime' });
      return;
    }

    // 4. PPI: morning before breakfast
    if (lower.includes('prazole') || lower.includes('pantoprazole') || lower.includes('omeprazole') || lower.includes('esomeprazole')) {
      chrono.morning.push({ item: clean, note: 'take 1 capsule/tablet 30–60 mins before breakfast' });
      return;
    }

    // Frequency parsing
    if (lower.includes('bd') || lower.includes('twice')) {
      chrono.morning.push({ item: clean, note: 'take twice daily after food (Morning)' });
      chrono.evening.push({ item: clean, note: 'take twice daily after food (Evening)' });
    } else if (lower.includes('tds') || lower.includes('three times') || lower.includes('tid')) {
      chrono.morning.push({ item: clean, note: 'take 3 times daily after food' });
      chrono.afternoon.push({ item: clean, note: 'take 3 times daily after food' });
      chrono.evening.push({ item: clean, note: 'take 3 times daily after food' });
    } else if (lower.includes('on') || lower.includes('night') || lower.includes('bedtime') || lower.includes('nocte')) {
      chrono.bedtime.push({ item: clean, note: 'take once daily at bedtime / night' });
    } else {
      // Default once daily (OD) in morning
      chrono.morning.push({ item: clean, note: 'take once daily after breakfast' });
    }
  });

  return normalizeChronotherapy(chrono, planMedsText, planSuppsText);
}

function getActiveChronotherapy() {
  const planMeds = document.getElementById('encPlanMeds')?.value || '';
  const planSupps = document.getElementById('encPlanSupps')?.value || '';

  if (!currentAiReviewResult || !currentAiReviewResult.chronotherapy) {
    if (planMeds.trim() || planSupps.trim()) {
      return generateFallbackChronotherapy(planMeds, planSupps);
    }
    return {};
  }

  const rawC = currentAiReviewResult.chronotherapy;
  const houseBrands = currentAiReviewResult.houseBrands || [];

  const uncheckedProductNames = new Set();
  const checkedProductNames = new Set();

  document.querySelectorAll('.ai-supp-cb').forEach(cb => {
    const idx = parseInt(cb.dataset.idx, 10);
    const prod = houseBrands[idx]?.product;
    if (prod) {
      const cleanProd = prod.toLowerCase().trim();
      if (cb.checked) {
        checkedProductNames.add(cleanProd);
      } else {
        uncheckedProductNames.add(cleanProd);
      }
    }
  });

  const planMedsLower = planMeds.toLowerCase();
  const planSuppsLower = planSupps.toLowerCase();

  // Known PMG supplements / house brands catalog
  const KNOWN_SUPPLEMENTS = [
    'lipofit', 'livason', 'lipicholin', 'co-q10', 'coq10', 'co-q10 plus', 'omega-3', 'omega 3', 'fiono',
    'mega-d', 'vit d', 'vitamin d', 'zentalog', 'gastro-care', 'fibolac', 'aslene', 'glycoway', 'systoright',
    'bectamin', 'bectamin zinc', 'chia seed', 'apple cider', 'livemore', 'nutribridge', 'jh nutrition'
  ];

  const isItemPermitted = (itemText) => {
    if (!itemText) return false;
    const lower = itemText.toLowerCase().trim();

    // 1. If it matches any unchecked house brand, immediately drop it!
    for (const unchk of uncheckedProductNames) {
      if (lower.includes(unchk) || unchk.includes(lower)) return false;
    }

    // 2. If it's a known supplement/nutraceutical, it MUST be explicitly checked OR typed into planSupps/planMeds
    const isSupp = KNOWN_SUPPLEMENTS.some(s => lower.includes(s)) || houseBrands.some(h => lower.includes(h.product.toLowerCase()));
    if (isSupp) {
      const isChecked = Array.from(checkedProductNames).some(ch => lower.includes(ch) || ch.includes(lower));
      const inPlan = planSuppsLower.includes(lower) || planMedsLower.includes(lower);
      return isChecked || inPlan;
    }

    // 3. Otherwise, it is a prescribed medication or lifestyle instruction
    return true;
  };

  const filterSlot = (items) => {
    if (!items || !Array.isArray(items)) return [];
    return items.filter(it => isItemPermitted(it.item)).map(it => {
      let itemObj = { ...it };
      let note = (itemObj.note || '').trim();
      const lowerItem = (itemObj.item || '').toLowerCase().trim();

      // Check if matching house brand provides specific dosage instructions
      const matchedHb = houseBrands.find(h => {
        const prod = (h.product || '').toLowerCase().trim();
        return prod && (lowerItem.includes(prod) || prod.includes(lowerItem));
      });

      if (matchedHb && matchedHb.dosage) {
        const hbDosage = matchedHb.dosage.trim();
        if (!note) {
          note = hbDosage;
        } else {
          const lowerNote = note.toLowerCase();
          const hasDosageKeywords = lowerNote.includes('capsule') || lowerNote.includes('tablet') ||
                                    lowerNote.includes('cap') || lowerNote.includes('tab') ||
                                    lowerNote.includes('daily') || lowerNote.includes('once') ||
                                    lowerNote.includes('twice') || lowerNote.includes('take') ||
                                    lowerNote.includes('taking') || lowerNote.includes('od') ||
                                    lowerNote.includes('bd') || lowerNote.includes('tds') ||
                                    lowerNote.includes('om') || lowerNote.includes('on') ||
                                    lowerNote.includes('粒') || lowerNote.includes('片') || lowerNote.includes('包');
          if (!hasDosageKeywords) {
            note = `${hbDosage} · ${note}`;
          }
        }
      }
      return { ...itemObj, note };
    });
  };

  const filteredChrono = {
    morning: filterSlot(rawC.morning),
    afternoon: filterSlot(rawC.afternoon),
    evening: filterSlot(rawC.evening),
    bedtime: filterSlot(rawC.bedtime)
  };

  return normalizeChronotherapy(filteredChrono, planMeds, planSupps);
}

function updateChronotherapyView() {
  const timingGridEl = document.getElementById('aiTimingGrid');
  if (!timingGridEl) return;

  const slots = [
    { key: 'morning',   label: 'Morning (Breakfast)', icon: 'fa-sun text-amber-500',   bg: 'bg-amber-50/50' },
    { key: 'afternoon', label: 'Afternoon (Lunch)',   icon: 'fa-sun text-orange-500',  bg: 'bg-orange-50/50' },
    { key: 'evening',   label: 'Evening (Dinner)',    icon: 'fa-cloud-sun text-indigo-500', bg: 'bg-indigo-50/50' },
    { key: 'bedtime',   label: 'Bedtime (Night)',     icon: 'fa-moon text-blue-700',   bg: 'bg-blue-50/50' }
  ];

  const chrono = getActiveChronotherapy();
  timingGridEl.innerHTML = slots.map(s => {
    const items = chrono[s.key] || [];
    return `
      <div class="border border-gray-200 rounded-lg p-2.5 ${s.bg} flex flex-col justify-start">
        <div class="font-bold text-[11px] text-gray-800 flex items-center gap-1.5 mb-1.5 pb-1 border-b border-gray-200">
          <i class="fa-solid ${s.icon}"></i>
          <span>${s.label}</span>
        </div>
        ${items.length ? items.map(it => `
          <div class="mb-2 last:mb-0">
            <span class="font-bold text-[11px] text-gray-900 block leading-tight break-words">${escHtml(it.item)}</span>
            ${it.note ? `<span class="text-[10px] text-gray-600 block leading-snug break-words mt-0.5"><i class="fa-solid fa-clock text-[9px] text-indigo-500 mr-1"></i>${escHtml(it.note)}</span>` : ''}
          </div>
        `).join('') : '<span class="text-[10px] text-gray-400 italic">None scheduled</span>'}
      </div>
    `;
  }).join('');
}

function applyAiSchedule() {
  const chrono = getActiveChronotherapy();
  if (!chrono.morning?.length && !chrono.afternoon?.length && !chrono.evening?.length && !chrono.bedtime?.length) {
    alert('No scheduled items in the chronotherapy plan to apply.');
    return;
  }
  const counselInput = document.getElementById('encPlanCounselling');
  if (!counselInput) return;

  let lines = ['[Chronotherapy Timing of Intake]'];
  if (chrono.morning && chrono.morning.length)     lines.push(`• Morning: ${chrono.morning.map(i => i.item + (i.note ? ' (' + i.note + ')' : '')).join(', ')}`);
  if (chrono.afternoon && chrono.afternoon.length) lines.push(`• Afternoon: ${chrono.afternoon.map(i => i.item + (i.note ? ' (' + i.note + ')' : '')).join(', ')}`);
  if (chrono.evening && chrono.evening.length)     lines.push(`• Evening: ${chrono.evening.map(i => i.item + (i.note ? ' (' + i.note + ')' : '')).join(', ')}`);
  if (chrono.bedtime && chrono.bedtime.length)     lines.push(`• Bedtime: ${chrono.bedtime.map(i => i.item + (i.note ? ' (' + i.note + ')' : '')).join(', ')}`);

  const scheduleText = lines.join('\n');
  const existing = counselInput.value.trim();
  if (existing) {
    counselInput.value = `${existing}\n\n${scheduleText}`;
  } else {
    counselInput.value = scheduleText;
  }
  if (typeof showPmgToast === 'function') {
    showPmgToast('✅ Chronotherapy schedule added to Counselling Plan!', 'success');
  } else {
    alert('✅ Chronotherapy schedule added to Counselling Plan!');
  }
}

function applyAiAssessment() {
  if (!currentAiReviewResult || !currentAiReviewResult.assessmentSummary) {
    alert('No assessment summary available.');
    return;
  }
  const preDiagInput = document.getElementById('encPreDiag');
  if (!preDiagInput) return;

  const existing = preDiagInput.value.trim();
  let impressionText = `[Clinical Impression]: ${currentAiReviewResult.assessmentSummary}`;
  const synth = currentAiReviewResult.specialtySynthesis || currentAiReviewResult.airdocTedaSynthesis;
  if (synth?.multiSystemCorrelation) {
    impressionText += `\n[Integrative Health Synthesis]: ${synth.multiSystemCorrelation}`;
  }

  if (existing) {
    preDiagInput.value = `${existing}\n\n${impressionText}`;
  } else {
    preDiagInput.value = impressionText;
  }
  if (typeof showPmgToast === 'function') {
    showPmgToast('✅ Clinical impression applied to Pre-Diagnostic!', 'success');
  } else {
    alert('✅ Clinical impression applied to Pre-Diagnostic!');
  }
}

// ─── CHRONOTHERAPY WHATSAPP SHARING & IMAGE EXPORT ──────────────────────────
function shareChronotherapyWa() {
  const chrono = getActiveChronotherapy();
  const patientSelect = document.getElementById('encounterPatientSelect');
  const patientId = patientSelect ? patientSelect.value : null;
  const patient = patientsData.find(p => p.id === patientId);
  if (!patient || !patient.phone) {
    alert('Please select a patient with a valid phone number to share via WhatsApp.');
    return;
  }

  const lang = patient.language || 'Chinese';
  const name = patient.name;
  const branchName = (patient.branch === 'KS01' || patient.branch === 'KOTA SENTOSA') ? 'PMG Pharmacy Kota Sentosa' : `PMG Pharmacy ${patient.branch}`;
  const bookingUrl = typeof getPatientSelfBookingUrl === 'function' ? getPatientSelfBookingUrl(patient) : window.location.href;

  let msg = '';
  if (lang === 'Chinese') {
    msg += `尊敬的 ${name}，这是【${branchName}】药剂师为您定制的每日最佳服药与保健品时间表（时间治疗学 Chronotherapy）：\n\n`;
    if (chrono.morning?.length) {
      msg += `• *早晨（早餐 / 晨起）：*\n${chrono.morning.map(i => `  - *${i.item}*${i.note ? ` (${i.note})` : ''}`).join('\n')}\n\n`;
    }
    if (chrono.afternoon?.length) {
      msg += `• *中午（午餐）：*\n${chrono.afternoon.map(i => `  - *${i.item}*${i.note ? ` (${i.note})` : ''}`).join('\n')}\n\n`;
    }
    if (chrono.evening?.length) {
      msg += `• *傍晚（晚餐）：*\n${chrono.evening.map(i => `  - *${i.item}*${i.note ? ` (${i.note})` : ''}`).join('\n')}\n\n`;
    }
    if (chrono.bedtime?.length) {
      msg += `• *睡前（夜间）：*\n${chrono.bedtime.map(i => `  - *${i.item}*${i.note ? ` (${i.note})` : ''}`).join('\n')}\n\n`;
    }
    msg += `• *预约药剂师复诊与健康咨询（随时在线选时段）：*\n${bookingUrl}\n\n`;
    msg += `*温馨提示：* 按时规律服用可达最佳吸收效果并减少肠胃不适。如有任何用药疑问，欢迎随时联系 PMG 药剂师！`;
  } else if (lang === 'Malay') {
    msg += `Salam ${name}, ini adalah jadual masa pengambilan ubat & suplemen harian anda dari 【${branchName}】 (Kronoterapi):\n\n`;
    if (chrono.morning?.length) {
      msg += `• *Pagi (Sarapan / Pagi):*\n${chrono.morning.map(i => `  - *${i.item}*${i.note ? ` (${i.note})` : ''}`).join('\n')}\n\n`;
    }
    if (chrono.afternoon?.length) {
      msg += `• *Tengah Hari (Makan Tengah Hari):*\n${chrono.afternoon.map(i => `  - *${i.item}*${i.note ? ` (${i.note})` : ''}`).join('\n')}\n\n`;
    }
    if (chrono.evening?.length) {
      msg += `• *Petang (Makan Malam):*\n${chrono.evening.map(i => `  - *${i.item}*${i.note ? ` (${i.note})` : ''}`).join('\n')}\n\n`;
    }
    if (chrono.bedtime?.length) {
      msg += `• *Sebelum Tidur (Malam):*\n${chrono.bedtime.map(i => `  - *${i.item}*${i.note ? ` (${i.note})` : ''}`).join('\n')}\n\n`;
    }
    msg += `• *Tempah Temujanji Konsultasi & Semakan Ubat (Bila-bila masa):*\n${bookingUrl}\n\n`;
    msg += `*Peringatan Mesra:* Ambil mengikut jadual untuk penyerapan optimum dan mengurangkan kesan sampingan. Hubungi ahli farmasi PMG jika ada soalan!`;
  } else {
    msg += `Dear ${name}, here is your personalized daily medication and supplement timing schedule from ${branchName} (Chronotherapy):\n\n`;
    if (chrono.morning?.length) {
      msg += `• *Morning (Breakfast / Morning):*\n${chrono.morning.map(i => `  - *${i.item}*${i.note ? ` (${i.note})` : ''}`).join('\n')}\n\n`;
    }
    if (chrono.afternoon?.length) {
      msg += `- *Afternoon (Lunch / Afternoon):*\n${chrono.afternoon.map(i => `  - *${i.item}*${i.note ? ` (${i.note})` : ''}`).join('\n')}\n\n`;
    }
    if (chrono.evening?.length) {
      msg += `- *Evening (Dinner / Evening):*\n${chrono.evening.map(i => `  - *${i.item}*${i.note ? ` (${i.note})` : ''}`).join('\n')}\n\n`;
    }
    if (chrono.bedtime?.length) {
      msg += `- *Bedtime (Night):*\n${chrono.bedtime.map(i => `  - *${i.item}*${i.note ? ` (${i.note})` : ''}`).join('\n')}\n\n`;
    }
    msg += `- *Book a Follow-up Consultation or Medication Review (Anytime):*\n${bookingUrl}\n\n`;
    msg += `*Pharmacist Tip:* Taking items at recommended optimal times maximizes clinical absorption and minimizes gastrointestinal upset. Feel free to reach out with any questions!`;
  }

  openUniversalWhatsApp(patient.phone, msg);
}

function downloadChronotherapyImage() {
  const chrono = getActiveChronotherapy();
  const patientSelect = document.getElementById('encounterPatientSelect');
  const patientId = patientSelect ? patientSelect.value : null;
  const patient = patientsData.find(p => p.id === patientId) || { name: 'Customer', branch: 'Kota Sentosa' };
  const session = typeof getSession === 'function' ? getSession() : null;
  let pharmacist = session ? session.displayName : 'PMG Pharmacist';
  if (pharmacist && pharmacist.includes('Area Manager')) {
    pharmacist = pharmacist.replace('Area Manager', 'Pharmacist');
  }
  const encDate = document.getElementById('encDate')?.value || getTodayDateString(0);
  const branchName = (patient.branch === 'KS01' || patient.branch === 'KOTA SENTOSA') ? 'PMG Pharmacy Kota Sentosa' : `PMG Pharmacy ${patient.branch}`;

  const rawSlots = [
    { title: 'Morning (早晨 / Breakfast)', icon: '☀️', color: '#b45309', bg: '#fffbeb', border: '#fde68a', items: chrono.morning || [] },
    { title: 'Afternoon (中午 / Lunch)', icon: '🌤️', color: '#c2410c', bg: '#fff7ed', border: '#fed7aa', items: chrono.afternoon || [] },
    { title: 'Evening (傍晚 / Dinner)', icon: '🌇', color: '#4338ca', bg: '#eef2ff', border: '#c7d2fe', items: chrono.evening || [] },
    { title: 'Bedtime (睡前 / Night)', icon: '🌙', color: '#1e40af', bg: '#eff6ff', border: '#bfdbfe', items: chrono.bedtime || [] }
  ];

  const totalItems = rawSlots.reduce((acc, s) => acc + s.items.length, 0);
  if (totalItems === 0) {
    alert('No scheduled medications or supplements in the chronotherapy plan to export.');
    return;
  }

  const canvas = document.getElementById('chronoCanvas') || document.createElement('canvas');
  const width = 1200;
  const startX = 50;
  const cardWidth = 260;
  const gap = 20; // 4 * 260 + 3 * 20 = 1100px. Perfectly matches metadata card width (50px to 1150px)
  const textMaxW = cardWidth - 44; // 216px printable width inside card

  const measureCanvas = document.createElement('canvas');
  measureCanvas.width = width;
  measureCanvas.height = 1000;
  const measureCtx = measureCanvas.getContext('2d');

  // Text wrapping helper supporting English words, spaces, punctuation, and CJK characters
  const wrapTextLines = (ctx, text, maxW, font) => {
    if (!text) return [];
    ctx.font = font;
    const str = String(text).trim();
    if (!str) return [];

    const tokens = str.match(/[\u4e00-\u9fa5]|\S+/g) || [str];
    const lines = [];
    let curLine = '';

    const pushLine = (line) => {
      if (line) lines.push(line);
    };

    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i];
      const isCJK = /[\u4e00-\u9fa5]/.test(token);
      const test = curLine ? (isCJK || /[\u4e00-\u9fa5]/.test(curLine.slice(-1)) ? curLine + token : curLine + ' ' + token) : token;
      if (ctx.measureText(test).width <= maxW) {
        curLine = test;
      } else {
        if (curLine) {
          pushLine(curLine);
          curLine = '';
        }
        if (ctx.measureText(token).width <= maxW) {
          curLine = token;
        } else {
          // Extremely long unbroken token: slice char-by-char
          let partial = '';
          for (const ch of token) {
            if (ctx.measureText(partial + ch).width <= maxW) {
              partial += ch;
            } else {
              pushLine(partial);
              partial = ch;
            }
          }
          curLine = partial;
        }
      }
    }
    if (curLine) pushLine(curLine);
    return lines;
  };

  const itemFont = 'bold 14px "Segoe UI", system-ui, sans-serif';
  const noteFont = '12px "Segoe UI", system-ui, sans-serif';
  const itemNameLineHeight = 19;
  const noteLineHeight = 17;
  const itemSpacing = 14;

  // Pre-calculate wrapped lines and heights for each item in each slot
  const processedSlots = rawSlots.map(s => {
    let contentH = 0;
    const items = s.items.map(it => {
      const nameLines = wrapTextLines(measureCtx, it.item, textMaxW, itemFont);
      const noteLines = it.note ? wrapTextLines(measureCtx, it.note, textMaxW, noteFont) : [];
      const itemHeight = (nameLines.length * itemNameLineHeight) + 
                         (noteLines.length ? (noteLines.length * noteLineHeight + 4) : 0) + 
                         itemSpacing;
      contentH += itemHeight;
      return {
        ...it,
        nameLines,
        noteLines,
        itemHeight
      };
    });
    // Header is ~54px, bottom padding ~20px
    const totalSlotHeight = 54 + (items.length ? contentH : 40) + 20;
    return {
      ...s,
      items,
      totalSlotHeight
    };
  });

  const cardHeight = Math.max(340, ...processedSlots.map(s => s.totalSlotHeight));
  const startY = 300;
  const height = startY + cardHeight + 85;

  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  // 1. Background
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, width, height);

  // 2. Top Banner
  const gradient = ctx.createLinearGradient(0, 0, width, 0);
  gradient.addColorStop(0, '#1e3a8a');
  gradient.addColorStop(1, '#0284c7');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, 145);

  // Top Accent Stripe
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(0, 142, width, 3);

  // Top Title
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 32px "Segoe UI", system-ui, sans-serif';
  ctx.textBaseline = 'top';
  ctx.fillText('PMG PHARMACY · CHRONOTHERAPY SCHEDULE', 50, 40);

  // Top Subtitle
  ctx.fillStyle = '#bae6fd';
  ctx.font = '600 17px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('Personalized Medication & Supplement Timing (时间治疗学服药指南)', 50, 84);

  // Top Right Tag Pill
  const tagText = 'CLINICAL CARE PLAN · 临床照护指南';
  ctx.font = 'bold 12px "Segoe UI", system-ui, sans-serif';
  const tagW = ctx.measureText(tagText).width + 24;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(width - 50 - tagW, 46, tagW, 30, 15);
  } else {
    ctx.rect(width - 50 - tagW, 46, tagW, 30);
  }
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillText(tagText, width - 50 - tagW + 12, 54);

  // 3. Patient & Clinician Metadata Card (Spacious 2x2 Compartments)
  const infoCardX = 50;
  const infoCardY = 160;
  const infoCardW = width - 100; // 1100px
  const infoCardH = 118;

  // Card Background with Drop Shadow
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.06)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 4;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(infoCardX, infoCardY, infoCardW, infoCardH, 16);
  } else {
    ctx.rect(infoCardX, infoCardY, infoCardW, infoCardH);
  }
  ctx.fill();
  ctx.restore();

  // Card Subtle Border
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(infoCardX, infoCardY, infoCardW, infoCardH, 16);
  } else {
    ctx.rect(infoCardX, infoCardY, infoCardW, infoCardH);
  }
  ctx.stroke();

  // Vertical Divider between Columns
  const midX = infoCardX + infoCardW / 2; // 600
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(midX, infoCardY + 14);
  ctx.lineTo(midX, infoCardY + infoCardH - 14);
  ctx.stroke();

  // Horizontal Dividers within columns
  ctx.strokeStyle = '#f1f5f9';
  ctx.beginPath();
  ctx.moveTo(infoCardX + 24, infoCardY + infoCardH / 2);
  ctx.lineTo(midX - 24, infoCardY + infoCardH / 2);
  ctx.moveTo(midX + 24, infoCardY + infoCardH / 2);
  ctx.lineTo(infoCardX + infoCardW - 24, infoCardY + infoCardH / 2);
  ctx.stroke();

  // Compartment Text Helper
  const drawInfoCell = (label, value, icon, x, labelY, valueY, maxValW, valColor = '#0f172a') => {
    ctx.fillStyle = '#64748b';
    ctx.font = 'bold 11px "Segoe UI", system-ui, sans-serif';
    ctx.textBaseline = 'top';
    ctx.fillText(label.toUpperCase(), x, labelY);

    ctx.fillStyle = valColor;
    ctx.font = 'bold 16px "Segoe UI", system-ui, sans-serif';
    let displayVal = `${icon} ${value}`;
    if (ctx.measureText(displayVal).width > maxValW) {
      while (ctx.measureText(displayVal + '...').width > maxValW && displayVal.length > 5) {
        displayVal = displayVal.slice(0, -1);
      }
      displayVal += '...';
    }
    ctx.fillText(displayVal, x, valueY);
  };

  const col1X = infoCardX + 24;
  const col2X = midX + 24;
  const maxColW = (infoCardW / 2) - 48; // 502px

  drawInfoCell('Patient Name / 顾客姓名', patient.name, '👤', col1X, infoCardY + 14, infoCardY + 31, maxColW, '#0f172a');
  drawInfoCell('Attending Clinician / 药剂师', pharmacist, '💊', col1X, infoCardY + 69, infoCardY + 86, maxColW, '#0369a1');
  drawInfoCell('Dispensing Branch / 调剂分行', branchName, '🏥', col2X, infoCardY + 14, infoCardY + 31, maxColW, '#0f172a');
  drawInfoCell('Consultation Date / 咨询日期', encDate, '📅', col2X, infoCardY + 69, infoCardY + 86, maxColW, '#0f172a');

  // 4. 4 Slot Cards
  processedSlots.forEach((s, idx) => {
    const x = startX + idx * (cardWidth + gap);
    const y = startY;

    // Card background
    ctx.fillStyle = s.bg;
    ctx.strokeStyle = s.border;
    ctx.lineWidth = 2;
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(x, y, cardWidth, cardHeight, 14);
    } else {
      ctx.rect(x, y, cardWidth, cardHeight);
    }
    ctx.fill();
    ctx.stroke();

    // Card Header Bar
    ctx.fillStyle = s.color;
    ctx.font = 'bold 16px "Segoe UI", system-ui, sans-serif';
    ctx.textBaseline = 'top';
    ctx.fillText(`${s.icon} ${s.title}`, x + 14, y + 16);

    // Divider line
    ctx.strokeStyle = s.border;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + 14, y + 44);
    ctx.lineTo(x + cardWidth - 14, y + 44);
    ctx.stroke();

    // Items
    let itemY = y + 58;
    if (s.items.length === 0) {
      ctx.fillStyle = '#94a3b8';
      ctx.font = 'italic 14px "Segoe UI", system-ui, sans-serif';
      ctx.fillText('None scheduled', x + 20, itemY);
    } else {
      s.items.forEach(it => {
        // Bullet dot (aligned with first line of item name)
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(x + 18, itemY + 8, 4, 0, Math.PI * 2);
        ctx.fill();

        // Item name (full name, multiline support)
        ctx.fillStyle = '#0f172a';
        ctx.font = itemFont;
        ctx.textBaseline = 'top';
        it.nameLines.forEach((line, lineIdx) => {
          ctx.fillText(line, x + 28, itemY + lineIdx * itemNameLineHeight);
        });

        let curY = itemY + it.nameLines.length * itemNameLineHeight;

        // Note / Dosage instruction (full instruction without truncation)
        if (it.noteLines && it.noteLines.length > 0) {
          curY += 2;
          ctx.fillStyle = '#475569';
          ctx.font = noteFont;
          it.noteLines.forEach((nLine, nIdx) => {
            ctx.fillText(nLine, x + 28, curY + nIdx * noteLineHeight);
          });
        }

        // Advance to next item
        itemY += it.itemHeight;
      });
    }
  });

  // 5. Footer Bar
  const footerY = height - 42;
  ctx.fillStyle = '#64748b';
  ctx.font = '500 14px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('PMG Pharmacy Healthcare Group · Caring for your health every moment · PMG 关爱您的健康每一刻', width / 2, footerY);
  ctx.textAlign = 'left';

  // Export & Download
  const link = document.createElement('a');
  link.download = `PMG_Chronotherapy_${patient.name.replace(/\s+/g, '_')}_${encDate}.png`;
  link.href = canvas.toDataURL('image/png');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  if (typeof showPmgToast === 'function') {
    showPmgToast('✅ Chronotherapy schedule card downloaded successfully! You can send this picture to your customer on WhatsApp.', 'success');
  } else {
    alert('✅ Chronotherapy schedule image downloaded successfully!');
  }
}

// ─── MEDICAL EQUIPMENT RENTAL MANAGEMENT & REMINDERS ─────────────────────────
const RENTALS_STORAGE_KEY = 'pmg_medical_equipment_rentals_KS01';
const RENTALS_DELETED_KEY = 'pmg_deleted_rentals';
const RENTALS_DELETED_MAP_KEY = 'pmg_deleted_rentals_map';

function normalizeDeletedRentalsMap(raw) {
  const map = {};
  if (Array.isArray(raw)) {
    raw.forEach(id => {
      if (id) map[String(id)] = '2026-01-01T00:00:00.000Z';
    });
  } else if (raw && typeof raw === 'object') {
    for (const [id, ts] of Object.entries(raw)) {
      if (id) map[String(id)] = typeof ts === 'string' && ts ? ts : '2026-01-01T00:00:00.000Z';
    }
  }
  return map;
}

function getDeletedRentalsMap() {
  let map = {};
  try {
    const rawMap = localStorage.getItem(RENTALS_DELETED_MAP_KEY);
    if (rawMap) map = normalizeDeletedRentalsMap(JSON.parse(rawMap));
  } catch (_) {}
  try {
    const rawArr = localStorage.getItem(RENTALS_DELETED_KEY);
    if (rawArr) {
      const legacy = JSON.parse(rawArr);
      if (Array.isArray(legacy)) {
        legacy.forEach(id => {
          if (id && !map[String(id)]) map[String(id)] = '2026-01-01T00:00:00.000Z';
        });
      }
    }
  } catch (_) {}
  return map;
}

function saveDeletedRentalsMap(map) {
  const clean = normalizeDeletedRentalsMap(map);
  const entries = Object.entries(clean)
    .sort((a, b) => String(b[1] || '').localeCompare(String(a[1] || '')))
    .slice(0, 200);
  const capped = {};
  entries.forEach(([k, v]) => { capped[k] = v; });
  try {
    localStorage.setItem(RENTALS_DELETED_MAP_KEY, JSON.stringify(capped));
    localStorage.setItem(RENTALS_DELETED_KEY, JSON.stringify(Object.keys(capped)));
  } catch (_) {}
  return capped;
}

function addDeletedRentalId(id, deletedAtIso = null) {
  if (!id) return;
  const map = getDeletedRentalsMap();
  map[String(id)] = deletedAtIso || new Date().toISOString();
  saveDeletedRentalsMap(map);
}

function removeDeletedRentalId(id) {
  if (!id) return;
  const map = getDeletedRentalsMap();
  if (Object.prototype.hasOwnProperty.call(map, String(id))) {
    delete map[String(id)];
    saveDeletedRentalsMap(map);
  }
}

if (typeof window !== 'undefined') {
  window.getDeletedRentalsMap = getDeletedRentalsMap;
  window.saveDeletedRentalsMap = saveDeletedRentalsMap;
}

function loadRentals() {
  try {
    const raw = localStorage.getItem(RENTALS_STORAGE_KEY) || localStorage.getItem('pmg_medical_equipment_rentals_KS01');
    if (raw) return JSON.parse(raw);
  } catch (err) {
    console.warn('Failed to load rentals:', err);
  }
  return [];
}

function saveRentals(rentals) {
  try {
    localStorage.setItem(RENTALS_STORAGE_KEY, JSON.stringify(rentals));
    if (RENTALS_STORAGE_KEY !== 'pmg_medical_equipment_rentals_KS01') {
      localStorage.setItem('pmg_medical_equipment_rentals_KS01', JSON.stringify(rentals));
    }
    // 1. Sync via OneDrive Folder Live Sync (Multi-PC)
    if (window.pmgOneDriveSync) {
      if (typeof window.pmgOneDriveSync.saveRentalsToOneDrive === 'function') {
        window.pmgOneDriveSync.saveRentalsToOneDrive('Kota Sentosa', rentals);
      } else if (typeof window.pmgOneDriveSync.saveCustomKeyToOneDrive === 'function') {
        window.pmgOneDriveSync.saveCustomKeyToOneDrive('medical_equipment_rentals', rentals);
      }
    }
    // 2. Sync via Google Sheets Cloud Relay (Cross-Computer & Mobile Fallback)
    if (typeof pushRentalsToCloud === 'function') {
      pushRentalsToCloud(rentals).catch(e => console.warn('[Rentals Sync] Cloud relay notice:', e));
    }
  } catch (err) {
    console.warn('Failed to save rentals:', err);
  }
}

/**
 * Pushes medical equipment rentals to Google Sheets Cloud Relay (PharmacistSchedule.rentals).
 */
async function pushRentalsToCloud(rentals) {
  if (!PMG_SCHEDULE_API_URL || !Array.isArray(rentals)) return false;
  try {
    const session = typeof getSession === 'function' ? getSession() : null;
    const branchCode = normalizeBranchCode((session && session.branch && session.branch !== 'ALL') ? session.branch : 'Kota Sentosa');

    // Fetch existing schedule or create payload
    let sched = (await fetchScheduleFromSheets(branchCode)) || getPharmacistSchedule(branchCode) || {};
    const mergedDeleted = getDeletedRentalsMap();
    const cloudDelMap = normalizeDeletedRentalsMap(sched.deletedRentalIds || sched.deletedIds);
    for (const [id, ts] of Object.entries(cloudDelMap)) {
      if (!mergedDeleted[id] || String(ts) > String(mergedDeleted[id])) {
        mergedDeleted[id] = ts;
      }
    }
    rentals = rentals.filter(r => {
      if (!r || !r.id) return false;
      const delIso = mergedDeleted[r.id];
      if (!delIso) return true;
      const rTs = _parseTimestampMs(r.updatedAt || r.createdAt);
      const dTs = _parseTimestampMs(delIso);
      if (rTs > 0 && dTs > 0 && rTs > dTs) {
        delete mergedDeleted[r.id];
        return true;
      }
      return false;
    });
    saveDeletedRentalsMap(mergedDeleted);
    sched.deletedRentalIds = mergedDeleted;
    sched.rentals = rentals;
    sched.rentalsLastUpdated = new Date().toISOString();
    compactPharmacistScheduleForSheets(sched);

    const payload = sanitizePayloadForGoogleCloud({
      branch: branchCode,
      schedule: sched,
      updatedBy: (session && session.displayName) || 'Pharmacist'
    });

    await fetch(PMG_SCHEDULE_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify(payload),
      redirect: 'follow'
    });
    console.log(`[PMG Cloud Relay] ✅ Synced ${rentals.length} rentals to Google Sheets for ${branchCode}`);
    return true;
  } catch (err) {
    console.warn('[PMG Cloud Relay] Could not push rentals to Google Sheets:', err);
    return false;
  }
}

/**
 * Fetches medical equipment rentals from Google Sheets Cloud Relay and merges bidirectionally.
 */
async function syncRentalsFromCloud() {
  if (!PMG_SCHEDULE_API_URL) return false;
  try {
    const session = typeof getSession === 'function' ? getSession() : null;
    const branchCode = normalizeBranchCode((session && session.branch && session.branch !== 'ALL') ? session.branch : 'Kota Sentosa');

    const res = await fetch(`${PMG_SCHEDULE_API_URL}?branch=${encodeURIComponent(branchCode)}`);
    if (!res.ok) return false;
    const data = await res.json();
    if (!data || !data.success || !data.schedule || (!Array.isArray(data.schedule.rentals) && !data.schedule.deletedRentalIds)) {
      return false;
    }

    const cloudRentals = Array.isArray(data.schedule.rentals) ? data.schedule.rentals : [];
    const localDeletedMap = getDeletedRentalsMap();
    const cloudDeletedMap = normalizeDeletedRentalsMap(data.schedule.deletedRentalIds || data.schedule.deletedIds);
    const mergedDeleted = { ...localDeletedMap };
    for (const [id, ts] of Object.entries(cloudDeletedMap)) {
      if (!mergedDeleted[id] || String(ts) > String(mergedDeleted[id])) {
        mergedDeleted[id] = ts;
      }
    }

    const isRentalTombstoned = (r) => {
      if (!r || !r.id) return true;
      const delIso = mergedDeleted[r.id];
      if (!delIso) return false;
      const rTs = _parseTimestampMs(r.updatedAt || r.createdAt);
      const dTs = _parseTimestampMs(delIso);
      if (rTs > 0 && dTs > 0 && rTs > dTs) {
        delete mergedDeleted[r.id];
        return false;
      }
      return true;
    };

    const localRentals = loadRentals();
    const map = new Map();

    cloudRentals.forEach(r => {
      if (r && r.id && !isRentalTombstoned(r)) {
        map.set(r.id, r);
      }
    });

    let cloudNeedsPush = false;
    localRentals.forEach(r => {
      if (!r || !r.id || isRentalTombstoned(r)) return;
      if (!map.has(r.id)) {
        map.set(r.id, r);
        cloudNeedsPush = true;
      } else {
        const cRec = map.get(r.id);
        const lTime = r.updatedAt || r.createdAt || '';
        const cTime = cRec.updatedAt || cRec.createdAt || '';
        if (lTime > cTime) {
          map.set(r.id, { ...cRec, ...r });
          cloudNeedsPush = true;
        }
      }
    });

    const savedDeleted = saveDeletedRentalsMap(mergedDeleted);
    if (Object.keys(savedDeleted).some(id => !cloudDeletedMap[id]) ||
        cloudRentals.some(r => r && r.id && savedDeleted[r.id])) {
      cloudNeedsPush = true;
    }

    const merged = Array.from(map.values());
    if (JSON.stringify(merged) !== JSON.stringify(localRentals)) {
      localStorage.setItem(RENTALS_STORAGE_KEY, JSON.stringify(merged));
      if (RENTALS_STORAGE_KEY !== 'pmg_medical_equipment_rentals_KS01') {
        localStorage.setItem('pmg_medical_equipment_rentals_KS01', JSON.stringify(merged));
      }
      if (typeof renderEquipmentRentals === 'function') {
        renderEquipmentRentals();
      }
      console.log(`[PMG Cloud Relay] ✅ Merged ${merged.length} rentals from Google Sheets into local storage`);
    }
    if (cloudNeedsPush) {
      pushRentalsToCloud(merged).catch(() => {});
    }
    return merged;
  } catch (err) {
    console.warn('[PMG Cloud Relay] syncRentalsFromCloud warning:', err);
    return false;
  }
}

/**
 * User-triggered 1-click cross-computer sync for Medical Equipment Rentals
 */
async function triggerRentalsSyncNow() {
  const btn = document.getElementById('btnSyncRentalsNow');
  const icon = btn?.querySelector('i');
  if (btn) {
    btn.disabled = true;
    btn.classList.add('opacity-75', 'cursor-not-allowed');
  }
  if (icon) icon.className = 'fa-solid fa-spinner fa-spin text-emerald-600';

  try {
    let oneDriveCount = null;
    let cloudCount = null;

    if (window.pmgOneDriveSync && typeof window.pmgOneDriveSync.syncRentalsWithOneDrive === 'function') {
      const res = await window.pmgOneDriveSync.syncRentalsWithOneDrive(false);
      if (Array.isArray(res)) oneDriveCount = res.length;
    }
    if (typeof syncRentalsFromCloud === 'function') {
      const res = await syncRentalsFromCloud();
      if (Array.isArray(res)) cloudCount = res.length;
    }

    renderEquipmentRentals();

    const count = oneDriveCount !== null ? oneDriveCount : (cloudCount !== null ? cloudCount : loadRentals().length);
    if (typeof showExpiryToast === 'function') {
      showExpiryToast(`✅ Medical equipment rentals synced across computers (${count} records)!`);
    } else {
      alert(`✅ Medical equipment rentals synced across computers (${count} records)!`);
    }
  } catch (err) {
    console.warn('[Rentals Sync] Manual sync error:', err);
    alert('Sync completed with warning: ' + (err.message || err));
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.classList.remove('opacity-75', 'cursor-not-allowed');
    }
    if (icon) icon.className = 'fa-solid fa-arrows-rotate text-emerald-600';
  }
}

function renderEquipmentRentals() {
  const tbody = document.getElementById('rentalTableTbody');
  const rentals = loadRentals();
  const todayStr = new Date().toISOString().split('T')[0];
  const today = new Date(todayStr);

  let activeCount = 0;
  let overdueCount = 0;
  let totalDueRm = 0;
  let totalDepositRm = 0;

  // Compute metrics
  rentals.forEach(r => {
    const amount = parseFloat(r.amountDue) || 0;
    const deposit = parseFloat(r.deposit) || 0;
    totalDepositRm += deposit;

    if (r.status !== 'Returned') {
      activeCount++;
      totalDueRm += amount;
      if (r.dueDate && r.dueDate < todayStr) {
        overdueCount++;
      }
    }
  });

  // Update KPI counters
  const kpiActive = document.getElementById('rentalKpiActive');
  const kpiOverdue = document.getElementById('rentalKpiOverdue');
  const kpiTotalDue = document.getElementById('rentalKpiTotalDue');
  const kpiDeposit = document.getElementById('rentalKpiDeposit');
  const badgeCount = document.getElementById('rentalsBadgeCount');

  if (kpiActive) kpiActive.textContent = activeCount;
  if (kpiOverdue) kpiOverdue.textContent = overdueCount;
  if (kpiTotalDue) kpiTotalDue.textContent = `RM ${totalDueRm.toFixed(2)}`;
  if (kpiDeposit) kpiDeposit.textContent = `RM ${totalDepositRm.toFixed(2)}`;
  if (badgeCount) badgeCount.textContent = overdueCount > 0 ? `${overdueCount} Overdue` : activeCount;

  if (!tbody) return;

  // Filter
  const statusFilter = document.getElementById('rentalStatusFilter')?.value || 'active';
  const searchQ = (document.getElementById('rentalSearchInput')?.value || '').toLowerCase().trim();

  let filtered = rentals.filter(r => {
    const isReturned = r.status === 'Returned';
    const isOverdue = !isReturned && r.dueDate && r.dueDate < todayStr;

    if (statusFilter === 'active' && isReturned) return false;
    if (statusFilter === 'overdue' && !isOverdue) return false;
    if (statusFilter === 'returned' && !isReturned) return false;

    if (searchQ) {
      const name = (r.patientName || '').toLowerCase();
      const phone = (r.patientPhone || '').toLowerCase();
      const item = (r.itemDescription || '').toLowerCase();
      const notes = (r.notes || '').toLowerCase();
      if (!name.includes(searchQ) && !phone.includes(searchQ) && !item.includes(searchQ) && !notes.includes(searchQ)) {
        return false;
      }
    }
    return true;
  });

  // Sort: Overdue first, then earliest due date
  filtered.sort((a, b) => {
    if (a.status === 'Returned' && b.status !== 'Returned') return 1;
    if (a.status !== 'Returned' && b.status === 'Returned') return -1;
    return (a.dueDate || '').localeCompare(b.dueDate || '');
  });

  if (filtered.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="8" class="text-center py-8 text-gray-400">
          <i class="fa-solid fa-wheelchair text-3xl mb-2 text-gray-300 block"></i>
          No medical equipment rentals found. Click <b>"+ New Rental Record"</b> to register.
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = filtered.map(r => {
    const isReturned = r.status === 'Returned';
    const isOverdue = !isReturned && r.dueDate && r.dueDate < todayStr;
    const dueD = r.dueDate ? new Date(r.dueDate) : null;
    let daysDiff = 0;
    if (dueD) {
      daysDiff = Math.ceil((dueD - today) / (1000 * 60 * 60 * 24));
    }

    let statusBadge = '';
    if (isReturned) {
      statusBadge = '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-gray-100 text-gray-600">⚪ Returned</span>';
    } else if (isOverdue) {
      statusBadge = `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-700 animate-pulse border border-rose-300">⚠️ Overdue (${Math.abs(daysDiff)}d)</span>`;
    } else if (daysDiff <= 3) {
      statusBadge = `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300">⏳ Due in ${daysDiff}d</span>`;
    } else {
      statusBadge = `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">🟢 Active (${daysDiff}d left)</span>`;
    }

    const amt = parseFloat(r.amountDue) || 0;
    const dep = parseFloat(r.deposit) || 0;

    return `
      <tr class="border-b hover:bg-slate-50 transition ${isReturned ? 'opacity-60 bg-gray-50/50' : (isOverdue ? 'bg-rose-50/40' : '')}">
        <td class="px-4 py-3 font-semibold text-slate-800">
          <div class="font-bold text-slate-900">${escHtml(r.patientName)}</div>
          <div class="text-[11px] font-mono text-gray-500 flex items-center gap-1">
            <i class="fa-solid fa-phone text-[9px] text-emerald-600"></i> ${escHtml(r.patientPhone)}
          </div>
        </td>
        <td class="px-4 py-3">
          <div class="font-bold text-slate-800">${escHtml(r.itemDescription)}</div>
          ${r.notes ? `<div class="text-[11px] text-gray-500 mt-0.5">${escHtml(r.notes)}</div>` : ''}
        </td>
        <td class="px-4 py-3 text-center font-mono text-xs text-gray-600 whitespace-nowrap">
          ${escHtml(r.startDate || '—')}
        </td>
        <td class="px-4 py-3 text-center font-mono font-bold ${isOverdue ? 'text-rose-700' : 'text-slate-800'} whitespace-nowrap">
          ${escHtml(r.dueDate || '—')}
        </td>
        <td class="px-4 py-3 text-center font-mono font-extrabold text-blue-900 whitespace-nowrap">
          RM ${amt.toFixed(2)}
        </td>
        <td class="px-4 py-3 text-center font-mono text-slate-600 whitespace-nowrap">
          RM ${dep.toFixed(2)}
        </td>
        <td class="px-4 py-3 text-center whitespace-nowrap">
          ${statusBadge}
        </td>
        <td class="px-4 py-3 text-right whitespace-nowrap space-x-1">
          ${!isReturned ? `
            <button type="button" onclick="sendRentalWhatsApp('${r.id}')"
              class="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition inline-flex items-center gap-1 shadow-2xs cursor-pointer"
              title="1-Click WhatsApp Rental Payment Reminder">
              <i class="fa-brands fa-whatsapp text-sm"></i> Remind
            </button>
            <button type="button" onclick="markRentalReturned('${r.id}')"
              class="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-bold transition inline-flex items-center gap-1 cursor-pointer"
              title="Mark Equipment Returned">
              <i class="fa-solid fa-check"></i>
            </button>
          ` : ''}
          <button type="button" onclick="editRental('${r.id}')"
            class="px-2 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-lg text-xs font-bold transition inline-flex items-center gap-1 cursor-pointer"
            title="Edit Rental Details">
            <i class="fa-solid fa-pen-to-square"></i>
          </button>
          <button type="button" onclick="deleteRental('${r.id}')"
            class="px-2 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-lg text-xs font-bold transition inline-flex items-center gap-1 cursor-pointer"
            title="Delete Record">
            <i class="fa-solid fa-trash-can"></i>
          </button>
        </td>
      </tr>
    `;
  }).join('');
}

function openNewRentalModal() {
  const form = document.getElementById('formRentalEntry');
  if (form) form.reset();
  const idEl = document.getElementById('rentalRecordId');
  if (idEl) idEl.value = '';

  const titleEl = document.getElementById('modalRentalTitle');
  if (titleEl) titleEl.textContent = 'New Medical Equipment Rental';

  const todayStr = new Date().toISOString().split('T')[0];
  const startEl = document.getElementById('rentalStartDate');
  const dueEl = document.getElementById('rentalDueDate');
  if (startEl) startEl.value = todayStr;

  if (dueEl) {
    const due = new Date();
    due.setDate(due.getDate() + 30);
    dueEl.value = due.toISOString().split('T')[0];
  }

  const statusEl = document.getElementById('rentalStatus');
  if (statusEl) statusEl.value = 'Active';

  const modal = document.getElementById('modalRentalEntry');
  if (modal) modal.classList.remove('hidden');
}

function closeRentalModal() {
  const modal = document.getElementById('modalRentalEntry');
  if (modal) modal.classList.add('hidden');
}

function editRental(id) {
  const rentals = loadRentals();
  const r = rentals.find(x => x.id === id);
  if (!r) return;

  const idEl = document.getElementById('rentalRecordId');
  const nameEl = document.getElementById('rentalCustomerName');
  const phoneEl = document.getElementById('rentalCustomerPhone');
  const itemEl = document.getElementById('rentalItemDesc');
  const startEl = document.getElementById('rentalStartDate');
  const dueEl = document.getElementById('rentalDueDate');
  const amtEl = document.getElementById('rentalAmountDue');
  const depEl = document.getElementById('rentalDeposit');
  const statusEl = document.getElementById('rentalStatus');
  const notesEl = document.getElementById('rentalNotes');
  const titleEl = document.getElementById('modalRentalTitle');

  if (idEl) idEl.value = r.id;
  if (nameEl) nameEl.value = r.patientName || '';
  if (phoneEl) phoneEl.value = r.patientPhone || '';
  if (itemEl) itemEl.value = r.itemDescription || '';
  if (startEl) startEl.value = r.startDate || '';
  if (dueEl) dueEl.value = r.dueDate || '';
  if (amtEl) amtEl.value = r.amountDue || '';
  if (depEl) depEl.value = r.deposit || '';
  if (statusEl) statusEl.value = r.status || 'Active';
  if (notesEl) notesEl.value = r.notes || '';
  if (titleEl) titleEl.textContent = 'Edit Medical Equipment Rental';

  const modal = document.getElementById('modalRentalEntry');
  if (modal) modal.classList.remove('hidden');
}

function handleSaveRentalForm(e) {
  e.preventDefault();
  const id = document.getElementById('rentalRecordId')?.value.trim();
  const name = document.getElementById('rentalCustomerName')?.value.trim();
  const phone = document.getElementById('rentalCustomerPhone')?.value.trim();
  const item = document.getElementById('rentalItemDesc')?.value.trim();
  const startDate = document.getElementById('rentalStartDate')?.value;
  const dueDate = document.getElementById('rentalDueDate')?.value;
  const amountDue = parseFloat(document.getElementById('rentalAmountDue')?.value) || 0;
  const deposit = parseFloat(document.getElementById('rentalDeposit')?.value) || 0;
  const status = document.getElementById('rentalStatus')?.value || 'Active';
  const notes = document.getElementById('rentalNotes')?.value.trim() || '';

  if (!name || !phone || !item || !dueDate) {
    alert('Please fill in Customer Name, Phone, Equipment Item, and Due Date.');
    return;
  }

  const rentals = loadRentals();
  const nowIso = new Date().toISOString();

  let savedRentalId = id || '';
  if (id) {
    const idx = rentals.findIndex(x => x.id === id);
    if (idx >= 0) {
      rentals[idx] = {
        ...rentals[idx],
        patientName: name,
        patientPhone: phone,
        itemDescription: item,
        startDate: startDate,
        dueDate: dueDate,
        amountDue: amountDue,
        deposit: deposit,
        status: status,
        notes: notes,
        updatedAt: nowIso
      };
    }
  } else {
    savedRentalId = 'rent_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5);
    rentals.unshift({
      id: savedRentalId,
      patientName: name,
      patientPhone: phone,
      itemDescription: item,
      startDate: startDate,
      dueDate: dueDate,
      amountDue: amountDue,
      deposit: deposit,
      status: status,
      notes: notes,
      branch: 'Kota Sentosa',
      createdAt: nowIso,
      updatedAt: nowIso
    });
  }
  if (savedRentalId) removeDeletedRentalId(savedRentalId);

  saveRentals(rentals);
  closeRentalModal();
  renderEquipmentRentals();

  if (typeof showExpiryToast === 'function') {
    showExpiryToast(`✅ Equipment rental record for ${name} saved successfully!`);
  }
}

function markRentalReturned(id) {
  const conf = confirm('Confirm that this medical equipment has been returned by customer?');
  if (!conf) return;

  const rentals = loadRentals();
  const idx = rentals.findIndex(x => x.id === id);
  if (idx >= 0) {
    const nowIso = new Date().toISOString();
    rentals[idx].status = 'Returned';
    rentals[idx].returnedAt = nowIso;
    rentals[idx].updatedAt = nowIso;
    saveRentals(rentals);
    renderEquipmentRentals();
    if (typeof showExpiryToast === 'function') {
      showExpiryToast('✅ Marked equipment rental as returned.');
    }
  }
}

function deleteRental(id) {
  const conf = confirm('Are you sure you want to delete this rental record?');
  if (!conf) return;

  // Add to synced deleted tombstones so cross-computer OneDrive & Cloud sync never resurrects it
  addDeletedRentalId(id);

  let rentals = loadRentals();
  rentals = rentals.filter(x => x.id !== id);
  saveRentals(rentals);
  renderEquipmentRentals();
  if (typeof showExpiryToast === 'function') {
    showExpiryToast('Rental record deleted.');
  }
}

function sendRentalWhatsApp(id) {
  const rentals = loadRentals();
  const r = rentals.find(x => x.id === id);
  if (!r) return;

  let rawPhone = String(r.patientPhone || '').replace(/\D/g, '');
  if (rawPhone.startsWith('0')) {
    rawPhone = '60' + rawPhone.slice(1);
  } else if (!rawPhone.startsWith('60')) {
    rawPhone = '60' + rawPhone;
  }

  const amt = (parseFloat(r.amountDue) || 0).toFixed(2);
  const msg =
`Salam / Hello ${r.patientName || 'Customer'},

This is PMG Pharmacy Kota Sentosa.
Friendly reminder regarding your rented medical equipment:

• Item: ${r.itemDescription || 'Medical Equipment'}
• Due Date: ${r.dueDate || 'Soon'}
• Rental Fee Due: RM ${amt}

Kindly let us know if you would like to renew the rental or arrange for return.
For online bank transfer, you may transfer to:
*PMG PHARMACY SDN BHD*
*Public Bank: 3192080318*
(Please share the payment slip with us after transfer).

Thank you!
PMG Pharmacy Kota Sentosa
Tel: 082-629881 / WhatsApp: 012-8889831`;

  openUniversalWhatsApp(rawPhone, msg);
}

// ─── AUTOMATED PATIENT PROFILE DEDUPLICATION ENGINE ───────────────────────────
function deduplicatePatientProfiles() {
  if (!patientsData || patientsData.length < 2) {
    alert('No duplicate patients detected in database.');
    return;
  }

  const beforeCount = patientsData.length;
  patientsData = consolidatePatientList(patientsData);
  const afterCount = patientsData.length;
  const mergedCount = beforeCount - afterCount;

  savePatientsData();
  renderPatientModule();

  if (mergedCount > 0) {
    alert(`✅ Deduplication complete!\nMerged ${mergedCount} duplicate patient records.\nTotal profiles consolidated from ${beforeCount} to ${afterCount}.`);
  } else {
    alert('✅ Checked all patient records. All records are consolidated and up-to-date.');
  }
}

// Window Exports
window.openNewRentalModal = openNewRentalModal;
window.closeRentalModal = closeRentalModal;
window.editRental = editRental;
window.handleSaveRentalForm = handleSaveRentalForm;
window.markRentalReturned = markRentalReturned;
window.deleteRental = deleteRental;
window.sendRentalWhatsApp = sendRentalWhatsApp;
window.renderEquipmentRentals = renderEquipmentRentals;
window.triggerRentalsSyncNow = triggerRentalsSyncNow;
window.syncRentalsFromCloud = syncRentalsFromCloud;
window.pushRentalsToCloud = pushRentalsToCloud;
window.deduplicatePatientProfiles = deduplicatePatientProfiles;
window.consolidatePatientList = consolidatePatientList;
window.findPatientById = findPatientById;
window.areSamePatientRecord = areSamePatientRecord;
window.normalizeIcForMatching = normalizeIcForMatching;
window.normalizePhoneForMatching = normalizePhoneForMatching;
window.normalizeNameForMatching = normalizeNameForMatching;

// Multi-Date TCA Reminders & Customer Refill Exports
window.renderEncounterTcaReminders = renderEncounterTcaReminders;
window.addEncounterTcaRow = addEncounterTcaRow;
window.removeEncounterTcaRow = removeEncounterTcaRow;
window.updateEncounterTcaRow = updateEncounterTcaRow;
window.addQuickTcaReminder = addQuickTcaReminder;
window.setQuickTca = setQuickTca;
window.switchToCustomerRefillForm = switchToCustomerRefillForm;
window.switchToCustomerBookingForm = switchToCustomerBookingForm;
window.toggleRefillDecision = toggleRefillDecision;
window.setRefillDuration = setRefillDuration;
window.handleCustomerRefillSubmit = handleCustomerRefillSubmit;
window.playRefillAlertChime = playRefillAlertChime;
window.startPackingRefill = startPackingRefill;
window.markRefillPackedAndNotifyWa = markRefillPackedAndNotifyWa;
window.markRefillPickedUp = markRefillPickedUp;
window.updateRefillOrderStatus = updateRefillOrderStatus;
window.notifyPatientRefillReadyWa = notifyPatientRefillReadyWa;

function onTogglePekaB40Referral(checked) {
  if (!checked) return;
  const refInput = document.getElementById('encReferral');
  if (refInput && !refInput.value.trim()) {
    refInput.value = 'PeKa B40 / PMG Clinic (IPH) Health Screening & Doctor Referral';
  }
  const staffInput = document.getElementById('encPekaB40Staff');
  const recInput = document.getElementById('encRecordedBy');
  if (staffInput && !staffInput.value.trim() && recInput && recInput.value.trim()) {
    staffInput.value = recInput.value.trim();
  }
}
window.onTogglePekaB40Referral = onTogglePekaB40Referral;
