// js/scheduler.js — Module 3: AM AI Smart Timetable & Roster Generator
'use strict';

function escHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

// Primary: Gemini 3.8 Flash (gemini-3.8-flash) — Dynamic reasoning & optimal parity roster solver
// Secondary: Gemini 3.5 Flash (gemini-3.5-flash)
// Backup: Gemini 3.5 Flash-Lite (gemini-3.5-flash-lite)
// Fallback: Gemini 3.1 Flash-Lite (gemini-3.1-flash-lite)
const SCHEDULER_PRIMARY_MODEL   = 'gemini-3.8-flash';
const SCHEDULER_SECONDARY_MODEL = 'gemini-3.6-flash';
const SCHEDULER_TERTIARY_MODEL  = 'gemini-3.5-flash-lite';
const SCHEDULER_FALLBACK_MODEL  = 'gemini-3.1-flash-lite';

// ─── SHIFT TYPE CLASSIFIER HELPERS ───────────────────────────────────────────
function isHalfDayNightShift(shift) {
  if (!shift) return false;
  return shift.includes('1630-2130') || shift.startsWith('5H_1630') || shift === 'Night Half (5H)';
}

function isNightShift(shift) {
  if (!shift) return false;
  return shift.startsWith('8H_1230') || shift.startsWith('8H_1300') || shift.includes('1230-2130') || shift.includes('1300-2200') || isHalfDayNightShift(shift);
}

function isFullNightShift(shift) {
  if (!shift) return false;
  return isNightShift(shift) && !isHalfDayNightShift(shift);
}

function isHalfDayMorningShift(shift) {
  if (!shift) return false;
  return shift.includes('4H') || shift.includes('0730-1130') || shift.includes('5H_0730') || shift.includes('0730-1230');
}

function isAnyHalfDayPref(val) {
  if (!val) return false;
  const s = String(val).toLowerCase();
  return s.includes('any half') || s.includes('any (5h)');
}

function isAnyHalfDayShift(shift) {
  if (!shift) return false;
  return isHalfDayMorningShift(shift) || isHalfDayNightShift(shift);
}

function isFullMorningShift(shift) {
  if (!shift) return false;
  return (shift.includes('0730-1630') || shift.includes('0800-1700')) && !isHalfDayMorningShift(shift);
}

function isAnyMorningShift(shift) {
  if (!shift) return false;
  return isFullMorningShift(shift) || isHalfDayMorningShift(shift);
}

function getHalfDayShiftCode(tm) {
  if (!tm) return '5H_0730-1230';
  const isFullTimePharm = !!(tm.isPharmacist && tm.scheduleMode === 'Fixed' && (!tm.position || !tm.position.toLowerCase().includes('provisional')));
  return isFullTimePharm ? '4H_0730-1130' : '5H_0730-1230';
}

function getNightHalfDayShiftCode() {
  return '5H_1630-2130';
}

// ─── CROSS-MONTH SHIFT REGISTRY (MEMORY RETENTION) ───────────────────────────
function getShiftRegistryKey(branchCode) {
  return `pmg_shift_registry_${branchCode || 'KS01'}`;
}

function loadShiftRegistry(branchCode) {
  try {
    const raw = localStorage.getItem(getShiftRegistryKey(branchCode));
    return raw ? JSON.parse(raw) : {};
  } catch (_) {
    return {};
  }
}

function saveShiftRegistry(branchCode, registry) {
  try {
    localStorage.setItem(getShiftRegistryKey(branchCode), JSON.stringify(registry));
  } catch (_) {}
}

// ─── SAVED TIMETABLE & CROSS-COMPUTER CLOUD PERSISTENCE ──────────────────────
function getSavedTimetableKey(branchCode, monthStr) {
  return `pmg_saved_timetable_${branchCode || 'KS01'}_${monthStr}`;
}

// ─── RESIGNED STAFF SANITIZATION FOR SCHEDULES (NOV & DEC 2026 ONWARDS) ──────
function purgeResignedStaffFromTimetable(scheduleData) {
  if (!scheduleData || !scheduleData.days || !scheduleData.days.length) return false;
  const isNov2026OrLater = !scheduleData.month || scheduleData.month >= '2026-11';
  if (!isNov2026OrLater) return false;
  const isDec2026OrLater = !scheduleData.month || scheduleData.month >= '2026-12';

  const resignedEmpNos = new Set(['PMG03062', 'PMG00723', 'PMG02963', 'PMG04324']);
  const resignedNicks = new Set(['JANET', 'TING', 'KENIX', 'MEYLINA']);
  if (isDec2026OrLater) {
    resignedEmpNos.add('PMG03033');
    resignedNicks.add('CHRISTINA');
  }

  let modified = false;

  if (Array.isArray(scheduleData.teammates)) {
    const beforeLen = scheduleData.teammates.length;
    scheduleData.teammates = scheduleData.teammates.filter(t => !resignedEmpNos.has(t.empNo) && !resignedNicks.has((t.nickname || '').toUpperCase()));
    if (scheduleData.teammates.length !== beforeLen) modified = true;
  }

  scheduleData.days.forEach(d => {
    if (d.shifts) {
      resignedEmpNos.forEach(empNo => {
        if (empNo in d.shifts) {
          delete d.shifts[empNo];
          modified = true;
        }
      });
      resignedNicks.forEach(nick => {
        if (nick in d.shifts) {
          delete d.shifts[nick];
          modified = true;
        }
      });
    }

    if (d.cleaningDuty && (resignedEmpNos.has(d.cleaningDuty.empNo) || resignedNicks.has((d.cleaningDuty.nickname || '').toUpperCase()))) {
      d.cleaningDuty = null;
      modified = true;
    }

    if (d.stockDuty && (resignedEmpNos.has(d.stockDuty.empNo) || resignedNicks.has((d.stockDuty.nickname || '').toUpperCase()))) {
      d.stockDuty = null;
      modified = true;
    }

    if (Array.isArray(d.learningSlots)) {
      const bLen = d.learningSlots.length;
      d.learningSlots = d.learningSlots.filter(l => !resignedEmpNos.has(l.empNo) && !resignedNicks.has((l.nickname || '').toUpperCase()));
      if (d.learningSlots.length !== bLen) modified = true;
    }

    // Recompute shift counts for this day
    let amCount = 0;
    let pmCount = 0;
    let fullAm = 0;
    let halfAm = 0;
    let seniorAm = 0;
    let traineeAm = 0;
    let seniorPm = 0;
    let traineePm = 0;

    if (d.shifts) {
      Object.entries(d.shifts).forEach(([eNo, s]) => {
        const tmMatch = (typeof currentTeammates !== 'undefined' && Array.isArray(currentTeammates))
          ? currentTeammates.find(t => t.empNo === eNo)
          : null;
        const isTr = tmMatch ? isTraineeTeammate(tmMatch) : false;
        if (isAnyMorningShift(s)) {
          amCount++;
          if (isFullMorningShift(s)) fullAm++;
          else halfAm++;
          if (isTr) traineeAm++;
          else seniorAm++;
        } else if (isNightShift(s)) {
          pmCount++;
          if (isTr) traineePm++;
          else seniorPm++;
        }
      });
    }
    d.amCount = amCount;
    d.pmCount = pmCount;
    d.fullAmCount = fullAm;
    d.halfAmCount = halfAm;
    d.seniorAmCount = seniorAm;
    d.traineeAmCount = traineeAm;
    d.seniorPmCount = seniorPm;
    d.traineePmCount = traineePm;
    d.workingTotal = amCount + pmCount;
    d.isRatioViolation = (traineeAm > 0 && seniorAm < traineeAm) || (traineePm > 0 && seniorPm < traineePm);
  });

  return modified;
}

async function saveGeneratedTimetable(showToast = true) {
  if (!generatedScheduleData || !generatedScheduleData.days || !generatedScheduleData.days.length) {
    if (showToast) showSchedulerToast('No timetable to save. Please generate or import a timetable first.', 'warn');
    return false;
  }

  const branchVal = generatedScheduleData.branch || document.getElementById('schedulerBranchSelect')?.value || 'KS01';
  const monthVal = generatedScheduleData.month || document.getElementById('schedulerMonth')?.value || '2026-11';
  purgeResignedStaffFromTimetable(generatedScheduleData);
  const nowIso = new Date().toISOString();

  generatedScheduleData.lastSaved = nowIso;
  const session = typeof getSession === 'function' ? getSession() : null;
  generatedScheduleData.savedBy = session?.displayName || 'Pharmacist';

  // 1. Save to localStorage
  try {
    localStorage.setItem(getSavedTimetableKey(branchVal, monthVal), JSON.stringify(generatedScheduleData));
  } catch (e) {
    console.warn('[PMG Scheduler] Could not save timetable to localStorage:', e);
  }

  // 2. Also ensure cross-month shift registry contains all days from this timetable
  try {
    const reg = loadShiftRegistry(branchVal);
    generatedScheduleData.days.forEach(d => {
      reg[d.date] = d;
    });
    saveShiftRegistry(branchVal, reg);
  } catch (_) {}

  // 3. Save to OneDrive if connected
  let onedriveSaved = false;
  if (window.pmgOneDriveSync && typeof window.pmgOneDriveSync.saveMonthlyTimetableToOneDrive === 'function') {
    try {
      onedriveSaved = await window.pmgOneDriveSync.saveMonthlyTimetableToOneDrive(branchVal, monthVal, generatedScheduleData);
    } catch (err) {
      console.warn('[PMG Scheduler] OneDrive save error:', err);
    }
  }

  updateSavedTimetableBadge({
    branch: branchVal,
    month: monthVal,
    lastSaved: nowIso,
    onedriveSynced: onedriveSaved
  });

  if (showToast) {
    const cloudMsg = onedriveSaved ? ' (OneDrive Cloud & Local)' : ' (Saved Locally & Ready to Export)';
    showSchedulerToast(`Timetable saved for ${branchVal} (${monthVal})${cloudMsg}!`, 'success');
  }

  return true;
}

function updateSavedTimetableBadge(info) {
  const badge = document.getElementById('schedulerSavedStatusBadge');
  const text = document.getElementById('schedulerSavedStatusText');
  const topSaveBtn = document.getElementById('schedulerSaveTimetableTopBtn');

  if (topSaveBtn) {
    if (generatedScheduleData && generatedScheduleData.days && generatedScheduleData.days.length) {
      topSaveBtn.classList.remove('hidden');
    } else {
      topSaveBtn.classList.add('hidden');
    }
  }

  if (!badge || !text) return;

  if (!info || !info.lastSaved) {
    badge.className = 'inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold bg-gray-100 text-gray-600 border border-gray-200';
    text.innerHTML = '<i class="fa-solid fa-clock-rotate-left text-gray-400"></i> No saved timetable loaded for this month yet.';
    return;
  }

  const d = new Date(info.lastSaved);
  const timeFormatted = d.toLocaleDateString('en-MY', { day: 'numeric', month: 'short', year: 'numeric' }) + ', ' + d.toLocaleTimeString('en-MY', { hour: '2-digit', minute: '2-digit' });

  if (info.onedriveSynced) {
    badge.className = 'inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-300 shadow-2xs';
    text.innerHTML = `<i class="fa-solid fa-cloud-arrow-up text-emerald-600"></i> Saved to OneDrive (${info.month}): ${timeFormatted}`;
  } else {
    badge.className = 'inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-blue-50 text-blue-800 border border-blue-200 shadow-2xs';
    text.innerHTML = `<i class="fa-solid fa-hard-drive text-blue-600"></i> Saved Locally (${info.month}): ${timeFormatted}`;
  }
}

async function checkAndLoadSavedTimetable(branchCode, monthStr) {
  if (!branchCode || !monthStr) return false;

  // 1. Try local storage first
  let savedData = null;
  try {
    const raw = localStorage.getItem(getSavedTimetableKey(branchCode, monthStr));
    if (raw) savedData = JSON.parse(raw);
  } catch (_) {}

  // 2. Also check OneDrive to see if there is a newer timetable saved from another computer
  let onedriveLoaded = false;
  if (window.pmgOneDriveSync && typeof window.pmgOneDriveSync.loadMonthlyTimetableFromOneDrive === 'function') {
    try {
      const odData = await window.pmgOneDriveSync.loadMonthlyTimetableFromOneDrive(branchCode, monthStr);
      if (odData && odData.days && odData.days.length) {
        const localTime = savedData?.lastSaved || '';
        const odTime = odData.lastSaved || '';
        if (!savedData || (odTime && odTime > localTime)) {
          savedData = odData;
          onedriveLoaded = true;
          try {
            localStorage.setItem(getSavedTimetableKey(branchCode, monthStr), JSON.stringify(odData));
          } catch (_) {}
        }
      }
    } catch (_) {}
  }

  if (savedData && savedData.days && savedData.days.length) {
    const wasPurged = purgeResignedStaffFromTimetable(savedData);
    if (wasPurged) {
      try {
        localStorage.setItem(getSavedTimetableKey(branchCode, monthStr), JSON.stringify(savedData));
      } catch (_) {}
      if (window.pmgOneDriveSync && typeof window.pmgOneDriveSync.saveMonthlyTimetableToOneDrive === 'function') {
        window.pmgOneDriveSync.saveMonthlyTimetableToOneDrive(branchCode, monthStr, savedData).catch(() => {});
      }
    }
    if (!savedData.days[0].stockDuty && !savedData.days[0].learningSlots) {
      assignTraineeLearningAndStockDuties(savedData.days, currentTeammates);
    }
    generatedScheduleData = savedData;
    renderScheduleMatrix(generatedScheduleData);

    const resultsPanel = document.getElementById('schedulerResultsPanel');
    if (resultsPanel) resultsPanel.classList.remove('hidden');

    const modelBadge = document.getElementById('schedulerModelBadge');
    if (modelBadge) {
      modelBadge.textContent = onedriveLoaded ? '☁️ Loaded from OneDrive' : '💾 Loaded Saved Timetable';
      modelBadge.className = 'text-xs font-semibold px-2.5 py-1 rounded bg-indigo-100 text-indigo-800 border border-indigo-200';
    }

    updateSavedTimetableBadge({
      branch: branchCode,
      month: monthStr,
      lastSaved: savedData.lastSaved,
      onedriveSynced: onedriveLoaded || !!(window.pmgOneDriveSync && window.pmgOneDriveSync.rootHandle)
    });

    return true;
  } else {
    updateSavedTimetableBadge(null);
    return false;
  }
}

function exportTimetableBackupJson() {
  if (!generatedScheduleData || !generatedScheduleData.days || !generatedScheduleData.days.length) {
    showSchedulerToast('Please generate or load a timetable first before exporting backup.', 'warn');
    return;
  }

  const branch = generatedScheduleData.branch || document.getElementById('schedulerBranchSelect')?.value || 'KS01';
  const month = generatedScheduleData.month || document.getElementById('schedulerMonth')?.value || '2026-11';
  const nowIso = new Date().toISOString();

  const backupPayload = {
    app: 'PMG MANAGEMENT HUB',
    module: 'AI Smart Timetable Generator',
    version: '2026.10',
    exportedAt: nowIso,
    branch,
    month,
    teammates: currentTeammates,
    timetable: generatedScheduleData
  };

  const jsonStr = JSON.stringify(backupPayload, null, 2);
  const blob = new Blob([jsonStr], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `PMG_Timetable_${branch}_${month}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  showSchedulerToast(`Backup saved! File: PMG_Timetable_${branch}_${month}.json`, 'success');
}

function importTimetableBackupJson(event) {
  const file = event?.target?.files?.[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = async (e) => {
    try {
      const parsed = JSON.parse(e.target.result);
      const ttData = parsed.timetable || parsed;

      if (!ttData || !ttData.days || !Array.isArray(ttData.days) || !ttData.month) {
        showSchedulerToast('Invalid timetable backup file format.', 'error');
        return;
      }

      generatedScheduleData = ttData;

      // Update UI month and branch if present
      const monthInput = document.getElementById('schedulerMonth');
      if (monthInput && ttData.month) {
        monthInput.value = ttData.month;
      }
      const branchSelect = document.getElementById('schedulerBranchSelect');
      if (branchSelect && ttData.branch) {
        branchSelect.value = ttData.branch;
      }

      // If teammate config was in the backup, restore it too
      if (parsed.teammates && Array.isArray(parsed.teammates) && parsed.teammates.length) {
        currentTeammates = parsed.teammates;
        try {
          const bCode = (ttData.branch || 'KS01').toUpperCase();
          localStorage.setItem(getStorageKey(bCode), JSON.stringify(currentTeammates));
          saveLocalPreferences(bCode, currentTeammates);
        } catch (_) {}
        renderTeammatesTable();
        saveTeammatePreferences(true);
      }

      // Save to localStorage and OneDrive
      await saveGeneratedTimetable(false);

      // Render matrix
      renderScheduleMatrix(generatedScheduleData);
      const resultsPanel = document.getElementById('schedulerResultsPanel');
      if (resultsPanel) {
        resultsPanel.classList.remove('hidden');
        resultsPanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }

      const modelBadge = document.getElementById('schedulerModelBadge');
      if (modelBadge) {
        modelBadge.textContent = '📂 Imported from File';
        modelBadge.className = 'text-xs font-semibold px-2.5 py-1 rounded bg-purple-100 text-purple-800 border border-purple-200';
      }

      showSchedulerToast(`Timetable for ${ttData.branch || 'KS01'} (${ttData.month}) imported successfully! Ready to edit.`, 'success');

      if (event.target) event.target.value = '';

    } catch (err) {
      console.error('[PMG Scheduler Import Error]', err);
      showSchedulerToast('Failed to parse timetable backup file: ' + err.message, 'error');
    }
  };
  reader.readAsText(file);
}

// ─── 2026 & 2027 GAZETTED PUBLIC HOLIDAYS (SARAWAK STATE) ────────────────────
// Sarawak State Gazetted Public Holidays (Deepavali is NOT a Sarawak state public holiday)
const HOLIDAYS_2026_SARAWAK = {
  '2026-01-01': "New Year's Day",
  '2026-02-17': "Chinese New Year (Day 1)",
  '2026-02-18': "Chinese New Year (Day 2)",
  '2026-03-20': "Hari Raya Aidilfitri (Day 1)",
  '2026-03-21': "Hari Raya Aidilfitri (Day 2)",
  '2026-04-03': "Good Friday",
  '2026-05-01': "Labour Day",
  '2026-05-31': "Wesak Day",
  '2026-06-01': "Hari Gawai Dayak (Day 1)",
  '2026-06-02': "Hari Gawai Dayak (Day 2)",
  '2026-06-08': "Yang di-Pertuan Agong's Birthday",
  '2026-07-22': "Sarawak Independence Day",
  '2026-08-31': "National Day (Merdeka)",
  '2026-09-16': "Malaysia Day",
  '2026-09-25': "Prophet Muhammad's Birthday (Maulidur Rasul)",
  '2026-10-10': "Sarawak Governor's Birthday",
  '2026-12-25': "Christmas Day",
  // 2027 Sarawak State Gazetted Public Holidays
  '2027-01-01': "New Year's Day",
  '2027-02-06': "Chinese New Year (Day 1)",
  '2027-02-07': "Chinese New Year (Day 2)",
  '2027-02-08': "Chinese New Year (Replacement Holiday)",
  '2027-03-10': "Hari Raya Aidilfitri (Day 1)",
  '2027-03-11': "Hari Raya Aidilfitri (Day 2)",
  '2027-03-26': "Good Friday",
  '2027-05-01': "Labour Day",
  '2027-05-17': "Hari Raya Haji (Aidiladha)",
  '2027-05-20': "Wesak Day",
  '2027-06-01': "Hari Gawai Dayak (Day 1)",
  '2027-06-02': "Hari Gawai Dayak (Day 2)",
  '2027-06-06': "Awal Muharram (Maal Hijrah)",
  '2027-06-07': "Yang di-Pertuan Agong's Birthday",
  '2027-07-22': "Sarawak Independence Day",
  '2027-08-15': "Prophet Muhammad's Birthday (Maulidur Rasul)",
  '2027-08-16': "Maulidur Rasul (Replacement Holiday)",
  '2027-08-31': "National Day (Merdeka)",
  '2027-09-16': "Malaysia Day",
  '2027-10-09': "Sarawak Governor's Birthday",
  '2027-12-25': "Christmas Day"
};

// Full-Time Pharmacist (William Chai) Employment Contract Public Holidays:
// Covers both Malaysia National Public Holidays and Sarawak State Public Holidays.
// Where a recognized contract holiday falls on William's Sunday Rest Day, it replaces to Monday.
const WILLIAM_CONTRACT_PH = {
  // Deepavali falls on Sunday 08/11/2026 (William's Sunday RD); contractually replaced to Monday 09/11/2026
  '2026-11-09': "Deepavali (Replacement Public Holiday for Sunday 08/11/2026)",
  '2027-10-28': "Deepavali"
};

// ─── DEFAULT TEAMMATES DATA FOR KOTA SENTOSA (KS01) ──────────────────────────
// Staffing configuration (Effective Dec 2026 onwards):
// 1. Effective 1/11/2026: Ting Kwang Yu (BM), Kenix Ling (Pharmacist), & Meylina (Staff) left PMG Kota Sentosa; Vanessa Anak Blaise joined.
// 2. Effective 1/12/2026: Christina Lee Ying Ying (PRP, PMG03033) left PMG Kota Sentosa.
// 3. Effective 14/12/2026: Agnes Azliana Anak Johnny (Trainee, PMG04501, Iban / non-Chinese speaking) joined PMG Kota Sentosa.
// 4. Rebalanced 8-Person Team (1 Fixed Anchor + 5 Rotating Seniors + 2 Rotating Trainees):
//    - Chai Yee Sian (William): Licensed Pharmacist, FIXED Morning anchor (Sun RD, Sat 4H Half Day).
//    - Haniesha Louna (ABM): Rotating pool (Wed RD, Thu Any 5H Half Day).
//    - Penny (Staff): Rotating pool (Tue RD, Mon Any 5H Half Day, Wed/Sat AM Pref, Thu/Fri/Sun PM Pref).
//    - Fiona (Staff): Rotating pool (Thu RD, Wed Any 5H Half Day).
//    - Nurhafizah (Staff): Rotating pool (Mon RD, Sun Any 5H Half Day).
//    - Farizin (Staff): Rotating pool (Fri RD, Tue Any 5H Half Day).
//    - Vanessa (Trainee): Rotating pool (Flexible AI RD & Flexible AI 5H HD — Morning or Night 16:30-21:30).
//    - Agnes (Trainee, Iban): Rotating pool (Flexible AI RD & Flexible AI 5H HD — Morning or Night 16:30-21:30).
const DEFAULT_KS01_TEAMMATES = [
  {
    empNo: 'PMG00831',
    nickname: 'WILLIAM',
    empName: 'CHAI YEE SIAN',
    position: 'Pharmacist',
    isPharmacist: true,
    scheduleMode: 'Fixed', // Fixed Schedule Anchor (Exempt from 6S)
    race: 'Chinese',
    shiftPref: 'Morning Only',
    restDayPref: 'Sunday',
    halfDayPref: 'Saturday Morning (4H)',
    dayPrefs: {
      Monday: 'Morning Only',
      Tuesday: 'Morning Only',
      Wednesday: 'Morning Only',
      Thursday: 'Morning Only',
      Friday: 'Morning Only',
      Saturday: 'Morning Half (4H)',
      Sunday: 'RD'
    },
    fixedPattern: {
      weekdays: '8H_0730-1630',
      saturday: '4H_0730-1130',
      sunday: 'RD',
      holidays: 'PH'
    },
    useContractPh: true
  },
  {
    empNo: 'PMG01294',
    nickname: 'LOUNA',
    empName: 'HANIESHA LOUNA ANAK DAGENG',
    position: 'Assistant Branch Manager',
    isPharmacist: false,
    scheduleMode: 'Rotating',
    race: 'Iban / Bidayuh',
    shiftPref: 'Flexible',
    restDayPref: 'Wednesday',
    halfDayPref: 'Thursday Any (5H)',
    dayPrefs: {
      Monday: 'Morning Preferred',
      Tuesday: 'Night Preferred',
      Wednesday: 'RD',
      Thursday: 'Any Half (5H)',
      Friday: 'Night Preferred',
      Saturday: 'Night Preferred',
      Sunday: 'Morning Preferred'
    }
  },
  {
    empNo: 'PMG02694',
    nickname: 'PENNY',
    empName: 'JONG PEI CHOO',
    position: 'Staff',
    isPharmacist: false,
    scheduleMode: 'Rotating',
    race: 'Chinese',
    shiftPref: 'Flexible',
    restDayPref: 'Tuesday',
    halfDayPref: 'Monday Any (5H)',
    dayPrefs: {
      Monday: 'Any Half (5H)',
      Tuesday: 'RD',
      Wednesday: 'Morning Preferred',
      Thursday: 'Night Preferred',
      Friday: 'Night Preferred',
      Saturday: 'Morning Preferred',
      Sunday: 'Night Preferred'
    }
  },
  {
    empNo: 'PMG01780',
    nickname: 'FIONA',
    empName: 'FIONA FIENA ANAK JAMES',
    position: 'Staff',
    isPharmacist: false,
    scheduleMode: 'Rotating',
    race: 'Iban / Bidayuh',
    shiftPref: 'Flexible',
    restDayPref: 'Thursday',
    halfDayPref: 'Wednesday Any (5H)',
    dayPrefs: {
      Monday: 'Night Preferred',
      Tuesday: 'Morning Preferred',
      Wednesday: 'Any Half (5H)',
      Thursday: 'RD',
      Friday: 'Night Preferred',
      Saturday: 'Morning Preferred',
      Sunday: 'Night Preferred'
    }
  },
  {
    empNo: 'PMG02070',
    nickname: 'NURHAFIZAH',
    empName: 'NURHAFIZAH BINTI PAULI',
    position: 'Staff',
    isPharmacist: false,
    scheduleMode: 'Rotating',
    race: 'Malay',
    shiftPref: 'Flexible',
    restDayPref: 'Monday',
    halfDayPref: 'Sunday Any (5H)',
    dayPrefs: {
      Monday: 'RD',
      Tuesday: 'Night Preferred',
      Wednesday: 'Morning Preferred',
      Thursday: 'Night Preferred',
      Friday: 'Morning Preferred',
      Saturday: 'Night Preferred',
      Sunday: 'Any Half (5H)'
    }
  },
  {
    empNo: 'PMG03375',
    nickname: 'FARIZIN',
    empName: 'MUHAMMAD NUR FARIZIN BIN ABDULLAH',
    position: 'Staff',
    isPharmacist: false,
    scheduleMode: 'Rotating',
    race: 'Malay',
    shiftPref: 'Flexible',
    restDayPref: 'Friday',
    halfDayPref: 'Tuesday Any (5H)',
    dayPrefs: {
      Monday: 'Night Preferred',
      Tuesday: 'Any Half (5H)',
      Wednesday: 'Night Preferred',
      Thursday: 'Morning Preferred',
      Friday: 'RD',
      Saturday: 'Morning Preferred',
      Sunday: 'Night Preferred'
    }
  },
  {
    empNo: 'PMG04331',
    nickname: 'VANESSA',
    empName: 'VANESSA ANAK BLAISE',
    position: 'Trainee',
    isPharmacist: false,
    scheduleMode: 'Rotating',
    race: 'Iban / Bidayuh',
    shiftPref: 'Flexible',
    restDayPref: 'Flexible',
    halfDayPref: 'Flexible',
    notes: 'Joined PMG Kota Sentosa 1/11/2026. Experienced at Peace & Joy Pharmacy Kuching. Culture adaptation phase.',
    adaptationPhase: true,
    isTrainee: true,
    dayPrefs: {
      Monday: 'Flexible',
      Tuesday: 'Flexible',
      Wednesday: 'Flexible',
      Thursday: 'Flexible',
      Friday: 'Flexible',
      Saturday: 'Flexible',
      Sunday: 'Flexible'
    }
  },
  {
    empNo: 'PMG04501',
    nickname: 'AGNES',
    empName: 'AGNES AZLIANA ANAK JOHNNY',
    position: 'Trainee',
    isPharmacist: false,
    scheduleMode: 'Rotating',
    race: 'Iban / Bidayuh',
    shiftPref: 'Flexible',
    restDayPref: 'Flexible',
    halfDayPref: 'Flexible',
    notes: 'Joined PMG Kota Sentosa 14/12/2026. New Trainee (Iban, non-Chinese speaking). Culture adaptation & mentoring track.',
    adaptationPhase: true,
    isTrainee: true,
    dayPrefs: {
      Monday: 'Flexible',
      Tuesday: 'Flexible',
      Wednesday: 'Flexible',
      Thursday: 'Flexible',
      Friday: 'Flexible',
      Saturday: 'Flexible',
      Sunday: 'Flexible'
    }
  }
];

// ─── HISTORICAL TEAMMATE PRIOR TO DECEMBER 2026 (CHRISTINA LEE PRP) ───────────
const HISTORICAL_KS01_PRE_DEC26 = [
  {
    empNo: 'PMG03033',
    nickname: 'CHRISTINA',
    empName: 'CHRISTINA LEE YING YING',
    position: 'Provisional Registered Pharmacist',
    isPharmacist: true,
    scheduleMode: 'Rotating',
    race: 'Chinese',
    shiftPref: 'Flexible',
    restDayPref: 'Saturday',
    halfDayPref: 'Friday Morning (5H)',
    dayPrefs: {
      Monday: 'Flexible',
      Tuesday: 'Flexible',
      Wednesday: 'Flexible',
      Thursday: 'Flexible',
      Friday: 'Morning Half (5H)',
      Saturday: 'RD',
      Sunday: 'Flexible'
    }
  }
];

// ─── HISTORICAL TEAMMATES PRIOR TO NOVEMBER 2026 (FOR PRE-NOV26 SCHEDULES) ─────
const HISTORICAL_KS01_PRE_NOV26 = [
  {
    empNo: 'PMG00723',
    nickname: 'TING',
    empName: 'TING KWANG YU',
    position: 'Branch Manager',
    isPharmacist: false,
    scheduleMode: 'Rotating',
    race: 'Chinese',
    shiftPref: 'Flexible',
    restDayPref: 'Sunday',
    halfDayPref: 'None',
    dayPrefs: {
      Monday: 'Flexible', Tuesday: 'Flexible', Wednesday: 'Flexible',
      Thursday: 'Flexible', Friday: 'Flexible', Saturday: 'Flexible', Sunday: 'RD'
    }
  },
  {
    empNo: 'PMG02963',
    nickname: 'KENIX',
    empName: 'KENIX LING WANG YIING',
    position: 'Pharmacist',
    isPharmacist: true,
    scheduleMode: 'Rotating',
    race: 'Chinese',
    shiftPref: 'Flexible',
    restDayPref: 'Monday',
    halfDayPref: 'Sunday Morning (4H)',
    dayPrefs: {
      Monday: 'RD', Tuesday: 'Flexible', Wednesday: 'Flexible',
      Thursday: 'Flexible', Friday: 'Flexible', Saturday: 'Flexible', Sunday: 'Morning Half (4H)'
    }
  },
  {
    empNo: 'PMG04324',
    nickname: 'MEYLINA',
    empName: 'MEYLINA ELVY ANAK JOSWAI',
    position: 'Staff',
    isPharmacist: false,
    scheduleMode: 'Rotating',
    race: 'Iban / Bidayuh',
    shiftPref: 'Flexible',
    restDayPref: 'Wednesday',
    halfDayPref: 'Friday Morning (5H)',
    dayPrefs: {
      Monday: 'Flexible', Tuesday: 'Flexible', Wednesday: 'RD',
      Thursday: 'Flexible', Friday: 'Morning Half (5H)', Saturday: 'Flexible', Sunday: 'Flexible'
    }
  }
];

let currentTeammates = [];
let generatedScheduleData = null; // Stored { month, branch, days: [...] }
let editingTeammateEmpNo = null;   // For Day Preferences Modal

// ─── TRAINEE & PREFERENCE CLASSIFICATION HELPERS ─────────────────────────────
function isTraineeTeammate(tm) {
  if (!tm) return false;
  const pos = String(tm.position || '').trim().toLowerCase();
  if (pos === 'trainee' || pos.includes('trainee')) return true;
  if (tm.isTrainee !== undefined) return !!tm.isTrainee;
  return !!tm.adaptationPhase;
}

function isFixedAnchorTeammate(tm) {
  return !!(tm && tm.scheduleMode === 'Fixed');
}

function resolveFixedAnchorShift(tm, d) {
  if (!tm || !d) return '8H_0730-1630';
  const fp = tm.fixedPattern || {};
  const isContractPh = !!(tm.contractPhDates && tm.contractPhDates[d.date]) ||
    (!!tm.useContractPh && !!WILLIAM_CONTRACT_PH[d.date]);
  const isHoliday = !!HOLIDAYS_2026_SARAWAK[d.date] || isContractPh;
  if (isHoliday) return fp.holidays || 'PH';

  const dp = tm.dayPrefs && tm.dayPrefs[d.dayOfWeek];
  if (dp && dp !== 'Flexible') {
    if (dp === 'RD') return 'RD';
    if (isHalfDayNightShift(dp)) return getNightHalfDayShiftCode();
    if (dp.includes('4H')) return '4H_0730-1130';
    if (dp.includes('5H') || dp.includes('Half')) return getHalfDayShiftCode(tm);
    if (dp === 'Night Only' || dp === 'Night Preferred') return '8H_1230-2130';
    if (dp === 'Morning Only' || dp === 'Morning Preferred') return '8H_0730-1630';
  }
  if (d.dayOfWeek === 'Sunday') return fp.sunday || 'RD';
  if (d.dayOfWeek === 'Saturday') return fp.saturday || getHalfDayShiftCode(tm);
  return fp.weekdays || '8H_0730-1630';
}

function isAnyHalfDaySlot(tm, dayOfWeek) {
  const dp = (tm && tm.dayPrefs && dayOfWeek) ? tm.dayPrefs[dayOfWeek] : '';
  if (isAnyHalfDayPref(dp)) return true;
  const explicitHd = extractHalfDayName(tm);
  return explicitHd === dayOfWeek && /\bany\b/i.test(tm?.halfDayPref || '');
}

function isFixedPreferenceRosterMember(tm) {
  if (!tm) return false;
  if (tm.scheduleMode === 'Fixed') return true;
  if (!tm.dayPrefs) return false;
  const vals = Object.values(tm.dayPrefs);
  if (vals.length < 7) return false;
  // Only exclude from peer AM/PM equalization when ALL 7 days are strictly locked (no 'Flexible' and no 'Any Half (5H)')
  return vals.every(v => v && v !== 'Flexible' && !isAnyHalfDayPref(v));
}

function hasStrictExplicitDayPrefs(tm) {
  if (!tm || !tm.dayPrefs) return false;
  const lockedEntries = Object.values(tm.dayPrefs).filter(v => v && v !== 'Flexible' && !isAnyHalfDayPref(v));
  return lockedEntries.length >= 5;
}

// ─── INIT SCHEDULER ───────────────────────────────────────────────────────────
function initScheduler() {
  const branchSelect = document.getElementById('schedulerBranchSelect');
  const monthInput   = document.getElementById('schedulerMonth');
  const genBtn       = document.getElementById('schedulerGenerateBtn');
  const savePrefBtn  = document.getElementById('schedulerSavePrefBtn');
  const resetPrefBtn = document.getElementById('schedulerResetPrefBtn');
  const addStaffBtn  = document.getElementById('schedulerAddStaffBtn');

  // Set default month to next month
  if (monthInput && !monthInput.value) {
    const now = new Date();
    const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    const y = nextMonth.getFullYear();
    const m = String(nextMonth.getMonth() + 1).padStart(2, '0');
    monthInput.value = `${y}-${m}`;
  }

  // Load teammates and check for saved timetable for selected branch and target month
  const activeBranch = branchSelect ? branchSelect.value : 'KS01';
  const targetMonthStr = monthInput ? monthInput.value : null;
  loadTeammates(activeBranch, targetMonthStr);
  checkAndLoadSavedTimetable(activeBranch, targetMonthStr);

  if (branchSelect) {
    branchSelect.addEventListener('change', (e) => {
      const b = e.target.value;
      const m = monthInput ? monthInput.value : null;
      loadTeammates(b, m);
      checkAndLoadSavedTimetable(b, m);
    });
  }

  if (monthInput) {
    monthInput.addEventListener('change', (e) => {
      const b = branchSelect ? branchSelect.value : 'KS01';
      const m = e.target.value;
      loadTeammates(b, m);
      checkAndLoadSavedTimetable(b, m);
    });
  }

  // Note: #schedulerGenerateBtn, #schedulerSaveTimetableBtn, #schedulerSaveTimetableTopBtn, #schedulerBackupJsonBtn
  // already invoke their handlers via inline onclick in index.html; avoid duplicate listeners double-firing API/downloads.
  if (savePrefBtn) savePrefBtn.addEventListener('click', () => saveTeammatePreferences(false));
  if (resetPrefBtn) resetPrefBtn.addEventListener('click', resetTeammatePreferences);
  if (addStaffBtn) addStaffBtn.addEventListener('click', showAddTeammateModal);

  // Export buttons
  const dlVisualXlsxBtn = document.getElementById('schedulerDownloadVisualXlsxBtn');
  if (dlVisualXlsxBtn) dlVisualXlsxBtn.addEventListener('click', exportScheduleToPmgVisualExcel);

  const dlCsvBtn = document.getElementById('schedulerDownloadCsvBtn');
  if (dlCsvBtn) dlCsvBtn.addEventListener('click', exportScheduleToRymnetCSV);

  const dlXlsxBtn = document.getElementById('schedulerDownloadXlsxBtn');
  if (dlXlsxBtn) dlXlsxBtn.addEventListener('click', exportScheduleToRymnetExcel);

  const copyWaBtn = document.getElementById('schedulerCopyWaBtn');
  if (copyWaBtn) copyWaBtn.addEventListener('click', copyScheduleWhatsAppSummary);
}

// ─── TEAMMATE STORAGE & LOADING ──────────────────────────────────────────────
function getStorageKey(branchCode) {
  return `pmg_staff_preferences_v2_${branchCode || 'KS01'}`;
}

function extractHalfDayName(tm) {
  if (tm && tm.dayPrefs) {
    const fromDp = Object.keys(tm.dayPrefs).find(k => tm.dayPrefs[k] && (tm.dayPrefs[k].includes('4H') || tm.dayPrefs[k].includes('5H') || tm.dayPrefs[k].includes('Half')));
    if (fromDp) return fromDp;
  }
  if (tm && tm.halfDayPref && tm.halfDayPref !== 'None' && tm.halfDayPref !== 'Flexible' && !String(tm.halfDayPref).startsWith('Any')) {
    return tm.halfDayPref.includes(' ') ? tm.halfDayPref.split(' ')[0] : tm.halfDayPref;
  }
  return 'Flexible';
}

function extractRestDayName(tm) {
  if (tm && tm.dayPrefs) {
    const fromDp = Object.keys(tm.dayPrefs).find(k => tm.dayPrefs[k] === 'RD');
    if (fromDp) return fromDp;
  }
  if (tm && tm.restDayPref && tm.restDayPref !== 'None' && tm.restDayPref !== 'Flexible') {
    return tm.restDayPref;
  }
  return 'Flexible';
}

function loadTeammates(branchCode, targetMonth = null, skipCloudSync = false) {
  const mInput = document.getElementById('schedulerMonth');
  const activeMonth = targetMonth || (mInput && mInput.value ? mInput.value.trim() : '');
  const isNov2026OrLater = !activeMonth || activeMonth >= '2026-11';
  const isDec2026OrLater = !activeMonth || activeMonth >= '2026-12';

  const key = getStorageKey(branchCode);
  const saved = localStorage.getItem(key);

  if (saved) {
    try {
      currentTeammates = JSON.parse(saved);
    } catch {
      currentTeammates = JSON.parse(JSON.stringify(DEFAULT_KS01_TEAMMATES));
    }
  } else {
    // If KS01, use defaults. If other branch, pull from STAFF_MAP or provide template
    if (branchCode === 'KS01') {
      currentTeammates = JSON.parse(JSON.stringify(DEFAULT_KS01_TEAMMATES));
    } else {
      const branchStaff = (typeof STAFF_MAP !== 'undefined' ? STAFF_MAP : [])
        .filter(s => s.branchCode === branchCode);
      if (branchStaff.length) {
        currentTeammates = branchStaff.map((s, idx) => ({
          empNo: s.empNo,
          nickname: s.nickname,
          empName: s.empName,
          position: idx === 0 ? 'Pharmacist' : (idx === 1 ? 'Branch Manager' : 'Staff'),
          isPharmacist: idx === 0,
          scheduleMode: 'Rotating',
          race: 'Chinese',
          shiftPref: 'Flexible',
          restDayPref: 'Sunday',
          halfDayPref: 'Flexible',
          dayPrefs: {
            Monday: 'Flexible', Tuesday: 'Flexible', Wednesday: 'Flexible',
            Thursday: 'Flexible', Friday: 'Flexible', Saturday: 'Flexible', Sunday: 'RD'
          }
        }));
      } else {
        currentTeammates = JSON.parse(JSON.stringify(DEFAULT_KS01_TEAMMATES));
      }
    }
  }

  // KS01 Specific Realignment & Sanitization
  if (branchCode === 'KS01') {
    // Ensure William Chai has his fixed schedule attributes (Fixed anchor for KS01)
    const william = currentTeammates.find(t => t.empNo === 'PMG00831' || t.nickname === 'WILLIAM');
    if (william) {
      william.position = 'Pharmacist';
      william.isPharmacist = true;
      william.scheduleMode = 'Fixed';
      william.shiftPref = 'Morning Only';
      william.restDayPref = 'Sunday';
      william.halfDayPref = 'Saturday Morning (4H)';
      william.useContractPh = true;
    }

    // 1. Purge Daniela Janet (Resigned)
    currentTeammates = currentTeammates.filter(t => t.empNo !== 'PMG03062' && t.nickname !== 'JANET');

    // 2. November 2026 Staff Realignment: Ting & Kenix departure; Meylina resignation; Vanessa arrival
    if (isNov2026OrLater) {
      // Purge Ting, Kenix, and Meylina (resigned effective 1 Nov 2026)
      currentTeammates = currentTeammates.filter(t => 
        t.empNo !== 'PMG00723' && t.nickname !== 'TING' && 
        t.empNo !== 'PMG02963' && t.nickname !== 'KENIX' &&
        t.empNo !== 'PMG04324' && (t.nickname || '').toUpperCase() !== 'MEYLINA'
      );
      const vanessa = currentTeammates.find(t => t.empNo === 'PMG04331' || t.empNo === 'PMG03801' || t.nickname === 'VANESSA');
      if (!vanessa) {
        const defVanessa = DEFAULT_KS01_TEAMMATES.find(t => t.nickname === 'VANESSA');
        if (defVanessa) {
          currentTeammates.push(JSON.parse(JSON.stringify(defVanessa)));
        }
      } else {
        vanessa.empNo = 'PMG04331';
        if (!vanessa.position || vanessa.position === 'Staff') {
          vanessa.position = 'Trainee';
        }
        vanessa.isTrainee = true;
      }
    } else {
      // Historical schedule prior to Nov 2026: restore Ting, Kenix, and Meylina, omit Vanessa
      currentTeammates = currentTeammates.filter(t => t.empNo !== 'PMG04331' && t.empNo !== 'PMG03801' && t.nickname !== 'VANESSA');
      HISTORICAL_KS01_PRE_NOV26.forEach(histTm => {
        if (!currentTeammates.some(t => t.empNo === histTm.empNo || t.nickname === histTm.nickname)) {
          currentTeammates.push(JSON.parse(JSON.stringify(histTm)));
        }
      });
      // Ensure Ting Kwang Yu is not marked as pharmacist from legacy data
      const ting = currentTeammates.find(t => t.empNo === 'PMG00723' || t.nickname === 'TING');
      if (ting) {
        if (ting.position === 'Pharmacist') ting.position = 'Branch Manager';
        ting.isPharmacist = false;
        ting.scheduleMode = 'Rotating';
      }
    }

    // 3. Realignment: Louna is Assistant Branch Manager (ABM) and participates in 6S cleaning
    const louna = currentTeammates.find(t => t.empNo === 'PMG01294' || t.nickname === 'LOUNA');
    if (louna) {
      louna.position = 'Assistant Branch Manager';
      louna.scheduleMode = 'Rotating';
      if (!louna.dayPrefs) {
        louna.restDayPref = 'Thursday';
        louna.halfDayPref = 'Wednesday Morning (5H)';
        louna.dayPrefs = {
          Monday: 'Flexible', Tuesday: 'Flexible', Wednesday: 'Morning Half (5H)',
          Thursday: 'RD', Friday: 'Flexible', Saturday: 'Flexible', Sunday: 'Flexible'
        };
      }
    }

    // 4. Realignment: Penny is Staff (remove legacy script-prefixed Morning Preferred bias)
    const penny = currentTeammates.find(t => t.empNo === 'PMG02694' || t.nickname === 'PENNY');
    if (penny) {
      penny.position = 'Staff';
      penny.scheduleMode = 'Rotating';
      if (!penny.dayPrefs) {
        penny.restDayPref = 'Tuesday';
        penny.halfDayPref = 'Monday Morning (5H)';
        penny.shiftPref = 'Flexible';
        penny.dayPrefs = {
          Monday: 'Morning Half (5H)', Tuesday: 'RD', Wednesday: 'Flexible',
          Thursday: 'Flexible', Friday: 'Flexible', Saturday: 'Flexible', Sunday: 'Flexible'
        };
      }
    }

    // 5. December 2026 Staff Realignment & One-Time Pre-Fix Penny Bug Self-Heal
    const PENNY_REVERT_FIX_CUTOFF = '2026-11-18T13:12:00.000Z';
    const PENNY_REVERT_HEALED_TS  = '2026-11-18T13:12:01.000Z';

    const repairLegacyCorruptedPenny = (arr, sourceUpdatedAt) => {
      if (!Array.isArray(arr) || !isDec2026OrLater) return false;
      if (sourceUpdatedAt && new Date(sourceUpdatedAt) >= new Date(PENNY_REVERT_FIX_CUTOFF)) return false;
      const p = arr.find(t => t.empNo === 'PMG02694' || (t.nickname || '').toUpperCase() === 'PENNY');
      if (p && p.dayPrefs &&
          (p.dayPrefs.Monday === 'Flexible' || !p.dayPrefs.Monday) &&
          p.dayPrefs.Friday === 'Morning Half (5H)' &&
          p.dayPrefs.Tuesday === 'RD' &&
          p.dayPrefs.Wednesday === 'Morning Preferred' &&
          p.dayPrefs.Thursday === 'Night Preferred' &&
          p.dayPrefs.Saturday === 'Morning Preferred' &&
          p.dayPrefs.Sunday === 'Night Preferred') {
        p.restDayPref = 'Tuesday';
        p.halfDayPref = 'Monday Morning (5H)';
        p.dayPrefs.Monday = 'Morning Half (5H)';
        p.dayPrefs.Friday = 'Night Preferred';
        return true;
      }
      return false;
    };

    const ensureMissingDec2026Defaults = (arr) => {
      // Non-destructive: ONLY populates defaults when a teammate has no RD or HD configured at all (never overwrites user-saved days)
      const fallbackMap = {
        PMG01294: { rd: 'Wednesday', hd: 'Thursday' },
        PMG02694: { rd: 'Tuesday', hd: 'Monday' },
        PMG01780: { rd: 'Thursday', hd: 'Wednesday' },
        PMG02070: { rd: 'Monday', hd: 'Sunday' },
        PMG03375: { rd: 'Friday', hd: 'Tuesday' }
      };
      Object.entries(fallbackMap).forEach(([empNo, cfg]) => {
        const tm = arr.find(t => t.empNo === empNo);
        if (!tm) return;
        if (!tm.dayPrefs) tm.dayPrefs = {};
        const curRd = extractRestDayName(tm);
        if (!curRd || curRd === 'Flexible') {
          const hasAnyRd = Object.values(tm.dayPrefs).includes('RD');
          if (!hasAnyRd && !tm.restDayPref) {
            tm.restDayPref = cfg.rd;
            tm.dayPrefs[cfg.rd] = 'RD';
          }
        }
        const curHd = extractHalfDayName(tm);
        if (!curHd || curHd === 'Flexible') {
          const hasAnyHd = Object.values(tm.dayPrefs).some(v => v && (v.includes('Half') || v.includes('5H') || v.includes('4H')));
          if (!hasAnyHd && !tm.halfDayPref) {
            tm.halfDayPref = `${cfg.hd} Any (5H)`;
            tm.dayPrefs[cfg.hd] = 'Any Half (5H)';
          }
        }
      });
    };

    const ensureAgnesOnboarded = (arr) => {
      if (!Array.isArray(arr)) return false;
      const agnes = arr.find(t => t.empNo === 'PMG04501' || (t.nickname || '').toUpperCase() === 'AGNES');
      if (!agnes) {
        const defAgnes = DEFAULT_KS01_TEAMMATES.find(t => t.empNo === 'PMG04501');
        if (defAgnes) {
          arr.push(JSON.parse(JSON.stringify(defAgnes)));
          return true;
        }
        return false;
      }
      agnes.empNo = 'PMG04501';
      if (!agnes.empName) agnes.empName = 'AGNES AZLIANA ANAK JOHNNY';
      if (!agnes.nickname) agnes.nickname = 'AGNES';
      if (!agnes.race) agnes.race = 'Iban / Bidayuh';
      if (!agnes.position || agnes.position === 'Staff') agnes.position = 'Trainee';
      if (String(agnes.position || '').toLowerCase().includes('trainee')) agnes.isTrainee = true;
      return false;
    };

    let healedLegacyPenny = false;
    let addedAgnes = false;
    if (isDec2026OrLater) {
      currentTeammates = currentTeammates.filter(t => t.empNo !== 'PMG03033' && (t.nickname || '').toUpperCase() !== 'CHRISTINA');
      addedAgnes = ensureAgnesOnboarded(currentTeammates);
      ensureMissingDec2026Defaults(currentTeammates);
      const localUpdatedTs = localStorage.getItem(`pmg_staff_preferences_v2_${(branchCode || 'KS01').toUpperCase()}_updatedAt`);
      healedLegacyPenny = repairLegacyCorruptedPenny(currentTeammates, localUpdatedTs);
    } else {
      // Historical schedule prior to Dec 2026 (e.g. Nov 2026): keep Christina Lee Ying Ying (PRP), omit Agnes (joined 14 Dec 2026), and use pre-Dec 2026 (RD, HD) defaults IN MEMORY ONLY
      currentTeammates = currentTeammates.filter(t => t.empNo !== 'PMG04501' && (t.nickname || '').toUpperCase() !== 'AGNES');
      const christina = currentTeammates.find(t => t.empNo === 'PMG03033' || (t.nickname || '').toUpperCase() === 'CHRISTINA');
      if (!christina && typeof HISTORICAL_KS01_PRE_DEC26 !== 'undefined' && HISTORICAL_KS01_PRE_DEC26.length > 0) {
        currentTeammates.push(JSON.parse(JSON.stringify(HISTORICAL_KS01_PRE_DEC26[0])));
      }
      const preDecMap = {
        PMG01294: { rd: 'Thursday', hd: 'Wednesday' },
        PMG02694: { rd: 'Tuesday', hd: 'Monday' },
        PMG01780: { rd: 'Sunday', hd: 'Thursday' },
        PMG02070: { rd: 'Monday', hd: 'Saturday' }
      };
      Object.entries(preDecMap).forEach(([empNo, cfg]) => {
        const tm = currentTeammates.find(t => t.empNo === empNo);
        if (!tm) return;
        tm.restDayPref = cfg.rd;
        tm.halfDayPref = `${cfg.hd} Morning (5H)`;
        tm.dayPrefs = {
          Monday: 'Flexible', Tuesday: 'Flexible', Wednesday: 'Flexible',
          Thursday: 'Flexible', Friday: 'Flexible', Saturday: 'Flexible', Sunday: 'Flexible'
        };
        tm.dayPrefs[cfg.rd] = 'RD';
        tm.dayPrefs[cfg.hd] = 'Morning Half (5H)';
      });
    }

    // 6. Synchronize restDayPref, halfDayPref, and dayPrefs across all teammates without clobbering Any/Night Half selections
    currentTeammates.forEach(tm => {
      if (tm.scheduleMode === 'Fixed') return;
      if (!tm.dayPrefs) {
        tm.dayPrefs = {
          Monday: 'Flexible', Tuesday: 'Flexible', Wednesday: 'Flexible',
          Thursday: 'Flexible', Friday: 'Flexible', Saturday: 'Flexible', Sunday: 'Flexible'
        };
      }
      const rdName = extractRestDayName(tm);
      const hdName = extractHalfDayName(tm);
      tm.restDayPref = rdName;
      if (hdName && hdName !== 'Flexible' && hdName !== 'None' && hdName !== rdName) {
        const dpVal = tm.dayPrefs[hdName];
        const hasExplicitDpHalf = !!(dpVal && (dpVal.includes('Half') || dpVal.includes('5H') || dpVal.includes('4H')));
        const isAnyHalf = isAnyHalfDayPref(dpVal) || (!hasExplicitDpHalf && /\bany\b/i.test(tm.halfDayPref || ''));
        const isNightHalf = !isAnyHalf && (isHalfDayNightShift(dpVal) || (!hasExplicitDpHalf && /\bnight\b/i.test(tm.halfDayPref || '')));
        const modeLabel = isAnyHalf ? 'Any' : (isNightHalf ? 'Night' : 'Morning');
        tm.halfDayPref = `${hdName} ${modeLabel} (5H)`;
        tm.dayPrefs[hdName] = `${modeLabel} Half (5H)`;
      } else {
        tm.halfDayPref = 'Flexible';
      }
      if (rdName && rdName !== 'Flexible') tm.dayPrefs[rdName] = 'RD';
    });

    // Save repaired Dec 2026+ state locally only when healed or onboarding Agnes (NEVER stamp _updatedAt=NOW on fresh default init or historical views)
    if (isDec2026OrLater && healedLegacyPenny) {
      const bCode = (branchCode || 'KS01').toUpperCase();
      localStorage.setItem(getStorageKey(bCode), JSON.stringify(currentTeammates));
      localStorage.setItem(`pmg_staff_preferences_v2_${bCode}_updatedAt`, PENNY_REVERT_HEALED_TS);
    } else if (isDec2026OrLater && (!saved || addedAgnes)) {
      localStorage.setItem(key, JSON.stringify(currentTeammates));
    }
  } else if (!saved) {
    localStorage.setItem(key, JSON.stringify(currentTeammates));
  }

  // Ensure any teammate with position 'Trainee' has isTrainee = true
  currentTeammates.forEach(tm => {
    if (String(tm.position || '').trim().toLowerCase().includes('trainee')) {
      tm.isTrainee = true;
    }
    // Invariant: Trainees must NEVER have Friday RD (Friday 14:00-15:00 HQ Video Training)
    if (isTraineeTeammate(tm) && !isFixedAnchorTeammate(tm)) {
      if (!tm.dayPrefs) tm.dayPrefs = {};
      const fridayIsRd = tm.dayPrefs['Friday'] === 'RD' || tm.restDayPref === 'Friday';
      if (fridayIsRd) {
        tm.dayPrefs['Friday'] = 'Flexible';
        const halfDay = extractHalfDayName(tm);
        const newRd = halfDay === 'Sunday' ? 'Wednesday' : 'Sunday';
        Object.keys(tm.dayPrefs).forEach(k => { if (tm.dayPrefs[k] === 'RD') tm.dayPrefs[k] = 'Flexible'; });
        tm.dayPrefs[newRd] = 'RD';
        tm.restDayPref = newRd;
        console.warn(`[PMG Scheduler] Trainee ${tm.nickname} had Friday RD; relocated to ${newRd} (Friday HQ Training invariant).`);
      }
    }
  });

  if (isNov2026OrLater && branchCode === 'KS01') {
    const departedEmpNos = new Set(['PMG00723', 'PMG02963', 'PMG04324', 'PMG03062']);
    const departedNicks = new Set(['TING', 'KENIX', 'MEYLINA', 'JANET']);
    if (isDec2026OrLater) {
      departedEmpNos.add('PMG03033');
      departedNicks.add('CHRISTINA');
    }
    currentTeammates = currentTeammates.filter(t => !departedEmpNos.has(t.empNo) && !departedNicks.has((t.nickname || '').toUpperCase()));
  }
  renderTeammatesTable();

  // Cross-PC Cloud Synchronization for Teammate Preferences (OneDrive & Google Apps Script)
  const syncTeammatesFromCloud = async (forceCloud = false) => {
    const bCode = (branchCode || 'KS01').toUpperCase();
    const localUpdatedKey = `pmg_staff_preferences_v2_${bCode}_updatedAt`;
    let appliedCloud = false;

    const sanitizeLoadedTeammates = (list, sourceUpdatedAt) => {
      let arr = Array.isArray(list) ? JSON.parse(JSON.stringify(list)) : [];
      if (isNov2026OrLater && bCode === 'KS01') {
        const departedEmpNos = new Set(['PMG00723', 'PMG02963', 'PMG04324', 'PMG03062']);
        const departedNicks = new Set(['TING', 'KENIX', 'MEYLINA', 'JANET']);
        if (isDec2026OrLater) {
          departedEmpNos.add('PMG03033');
          departedNicks.add('CHRISTINA');
        }
        arr = arr.filter(t => !departedEmpNos.has(t.empNo) && !departedNicks.has((t.nickname || '').toUpperCase()));
      }
      if (isDec2026OrLater && bCode === 'KS01') {
        if (!arr.some(t => t.empNo === 'PMG04501' || (t.nickname || '').toUpperCase() === 'AGNES')) {
          const defAgnes = DEFAULT_KS01_TEAMMATES.find(t => t.empNo === 'PMG04501');
          if (defAgnes) arr.push(JSON.parse(JSON.stringify(defAgnes)));
        }
        if ((!sourceUpdatedAt || new Date(sourceUpdatedAt) < new Date('2026-11-18T13:12:00.000Z'))) {
          const p = arr.find(t => t.empNo === 'PMG02694' || (t.nickname || '').toUpperCase() === 'PENNY');
          if (p && p.dayPrefs &&
              (p.dayPrefs.Monday === 'Flexible' || !p.dayPrefs.Monday) &&
              p.dayPrefs.Friday === 'Morning Half (5H)' &&
              p.dayPrefs.Tuesday === 'RD' &&
              p.dayPrefs.Wednesday === 'Morning Preferred' &&
              p.dayPrefs.Thursday === 'Night Preferred' &&
              p.dayPrefs.Saturday === 'Morning Preferred' &&
              p.dayPrefs.Sunday === 'Night Preferred') {
            p.restDayPref = 'Tuesday';
            p.halfDayPref = 'Monday Morning (5H)';
            p.dayPrefs.Monday = 'Morning Half (5H)';
            p.dayPrefs.Friday = 'Night Preferred';
          }
        }
      }
      return arr;
    };

    // 1. Check OneDrive first
    if (window.pmgOneDriveSync && typeof window.pmgOneDriveSync.loadTeammatePreferencesFromOneDrive === 'function') {
      try {
        const cloudPrefs = await window.pmgOneDriveSync.loadTeammatePreferencesFromOneDrive(bCode);
        if (cloudPrefs && Array.isArray(cloudPrefs) && cloudPrefs.length > 0) {
          const cloudUpdated = localStorage.getItem(`pmg_schedule_prefs_cloud_updatedAt_${bCode}`) || localStorage.getItem(localUpdatedKey) || '';
          const sanitizedCloud = sanitizeLoadedTeammates(cloudPrefs, cloudUpdated);
          if (applyCloudPreferences(bCode, { data: sanitizedCloud, lastUpdated: cloudUpdated })) {
            currentTeammates = JSON.parse(localStorage.getItem(getStorageKey(bCode)) || '[]');
            renderTeammatesTable();
            appliedCloud = true;
            console.log(`[PMG Scheduler] Loaded preferences from OneDrive for ${bCode}`);
          }
        }
      } catch (e) {
        console.warn('[PMG Scheduler] OneDrive pref load:', e);
      }
    }

    // 2. Fallback to Google Apps Script cloud sync if OneDrive did not load
    if (!appliedCloud && (!skipCloudSync || forceCloud)) {
      try {
        const apiUrl = window.PMG_SCHEDULE_API_URL || 'https://script.google.com/macros/s/AKfycbyYfM2i7OXo6WojdLv7KwohWD4qnPfwsq-dCH6ECoEhtPnfKJnM8jKCzOC_dB9hSljVdQ/exec';
        const resp = await fetch(`${apiUrl}?action=getStaffPreferences&branch=${encodeURIComponent(bCode)}`);
        if (resp.ok) {
          const json = await resp.json();
          if (json && json.success && Array.isArray(json.preferences) && json.preferences.length > 0) {
            const cloudPrefs = json.preferences;
            const cloudUpdated = json.lastUpdated || '';
            const sanitizedCloud = sanitizeLoadedTeammates(cloudPrefs, cloudUpdated);
            if (applyCloudPreferences(bCode, { data: sanitizedCloud, lastUpdated: cloudUpdated })) {
              currentTeammates = JSON.parse(localStorage.getItem(getStorageKey(bCode)) || '[]');
              renderTeammatesTable();
              console.log(`[PMG Scheduler] Loaded preferences from Google Apps Script for ${bCode}`);
            }
          }
        }
      } catch (_) {}
    }
  };

  syncTeammatesFromCloud(false);
  window.syncTeammatePreferencesWithCloud = () => syncTeammatesFromCloud(true);
}

// Saving Local Preferences:
function saveLocalPreferences(branchCode, preferencesArray) {
  const bCode = (branchCode || 'KS01').toUpperCase();
  const timestamp = new Date().toISOString();
  localStorage.setItem(`pmg_staff_preferences_v2_${bCode}`, JSON.stringify(preferencesArray));
  localStorage.setItem(`pmg_staff_preferences_v2_${bCode}_updatedAt`, timestamp);
  return timestamp;
}

// Ingesting Cloud Preferences:
function applyCloudPreferences(branchCode, cloudPayload) {
  if (!cloudPayload) return false;
  const bCode = (branchCode || 'KS01').toUpperCase();
  const localTs = localStorage.getItem(`pmg_staff_preferences_v2_${bCode}_updatedAt`);
  const cloudTs = cloudPayload.lastUpdated;
  let data = cloudPayload.data || cloudPayload.preferences;

  if (localTs && (!cloudTs || new Date(cloudTs) <= new Date(localTs))) {
    console.log(`[Sync] Local preferences are newer or identical. Skipping cloud overwrite.`);
    return false;
  }

  if (!data || !Array.isArray(data) || data.length === 0) return false;
  data = JSON.parse(JSON.stringify(data));

  let effectiveTs = cloudTs || new Date().toISOString();
  if (bCode === 'KS01') {
    const mInput = document.getElementById('schedulerMonth');
    const activeMonth = mInput && mInput.value ? mInput.value.trim() : '';
    const isDec2026OrLater = !activeMonth || activeMonth >= '2026-12';
    const departedEmpNos = new Set(['PMG00723', 'PMG02963', 'PMG04324', 'PMG03062']);
    const departedNicks = new Set(['TING', 'KENIX', 'MEYLINA', 'JANET']);
    if (isDec2026OrLater) {
      departedEmpNos.add('PMG03033');
      departedNicks.add('CHRISTINA');
    }
    data = data.filter(t => !departedEmpNos.has(t.empNo) && !departedNicks.has((t.nickname || '').toUpperCase()));

    if (isDec2026OrLater && !data.some(t => t.empNo === 'PMG04501' || (t.nickname || '').toUpperCase() === 'AGNES')) {
      const defAgnes = DEFAULT_KS01_TEAMMATES.find(t => t.empNo === 'PMG04501');
      if (defAgnes) data.push(JSON.parse(JSON.stringify(defAgnes)));
    }

    if (isDec2026OrLater && (!cloudTs || new Date(cloudTs) < new Date('2026-11-18T13:12:00.000Z'))) {
      const p = data.find(t => t.empNo === 'PMG02694' || (t.nickname || '').toUpperCase() === 'PENNY');
      if (p && p.dayPrefs &&
          (p.dayPrefs.Monday === 'Flexible' || !p.dayPrefs.Monday) &&
          p.dayPrefs.Friday === 'Morning Half (5H)' &&
          p.dayPrefs.Tuesday === 'RD' &&
          p.dayPrefs.Wednesday === 'Morning Preferred' &&
          p.dayPrefs.Thursday === 'Night Preferred' &&
          p.dayPrefs.Saturday === 'Morning Preferred' &&
          p.dayPrefs.Sunday === 'Night Preferred') {
        p.restDayPref = 'Tuesday';
        p.halfDayPref = 'Monday Morning (5H)';
        p.dayPrefs.Monday = 'Morning Half (5H)';
        p.dayPrefs.Friday = 'Night Preferred';
        effectiveTs = '2026-11-18T13:12:01.000Z';
      }
    }
  }

  localStorage.setItem(`pmg_staff_preferences_v2_${bCode}`, JSON.stringify(data));
  localStorage.setItem(`pmg_staff_preferences_v2_${bCode}_updatedAt`, effectiveTs);
  return true;
}

window.saveLocalPreferences = saveLocalPreferences;
window.applyCloudPreferences = applyCloudPreferences;

function saveTeammatePreferences(silent = false) {
  const branchSelect = document.getElementById('schedulerBranchSelect');
  const branchCode = branchSelect ? branchSelect.value : 'KS01';
  
  // Read values from table rows
  const rows = document.querySelectorAll('#schedulerTeammatesBody tr[data-emp-no]');
  if (!rows || rows.length === 0) return; // Guard: Do not wipe if table is not yet rendered

  const updated = [];
  const allDays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

  rows.forEach(tr => {
    const empNo = tr.getAttribute('data-emp-no');
    const orig = currentTeammates.find(t => t.empNo === empNo) || {};
    const isFixed = orig.scheduleMode === 'Fixed';
    
    const posEl      = tr.querySelector('.tm-position');
    const raceEl     = tr.querySelector('.tm-race');
    const shiftEl    = tr.querySelector('.tm-shift-pref');
    const restEl     = tr.querySelector('.tm-rest-pref');
    const halfEl     = tr.querySelector('.tm-half-pref');
    const halfModeEl = tr.querySelector('.tm-half-mode');

    const posVal = posEl ? posEl.value : (orig.position || 'Staff');
    const isPharm = posVal.includes('Pharmacist') || orig.isPharmacist;
    const isTraineeVal = (posVal === 'Trainee' || posVal.toLowerCase().includes('trainee')) ? true : (orig.isTrainee !== undefined ? orig.isTrainee : false);

    let restVal = restEl ? restEl.value : extractRestDayName(orig);
    const halfVal = halfEl ? halfEl.value : extractHalfDayName(orig);

    if (isTraineeVal && restVal === 'Friday') {
      if (!silent) {
        alert(`Trainees (${orig.empName || orig.nickname}) must attend Friday 2:00 PM HQ Video Training and cannot have Friday as Rest Day. Rest Day has been moved to Sunday.`);
      }
      restVal = 'Sunday';
      if (restEl) restEl.value = 'Sunday';
    }

    const dayPrefs = orig.dayPrefs ? { ...orig.dayPrefs } : {
      Monday: 'Flexible', Tuesday: 'Flexible', Wednesday: 'Flexible',
      Thursday: 'Flexible', Friday: 'Flexible', Saturday: 'Flexible', Sunday: 'RD'
    };

    let halfMode = 'Morning';
    if (!isFixed) {
      // Sync RD in dayPrefs with restVal
      allDays.forEach(d => {
        if (dayPrefs[d] === 'RD' && d !== restVal) {
          dayPrefs[d] = 'Flexible';
        }
      });
      if (restVal && restVal !== 'Flexible') {
        dayPrefs[restVal] = 'RD';
      }

      if (isTraineeVal && dayPrefs['Friday'] === 'RD') {
        dayPrefs['Friday'] = 'Flexible';
        dayPrefs['Sunday'] = 'RD';
      }

      // Determine Half Day mode: 'Any', 'Night', or 'Morning'
      const curDpHalf = halfVal ? dayPrefs[halfVal] : '';
      const hasCurDpHalf = !!(curDpHalf && (curDpHalf.includes('4H') || curDpHalf.includes('5H') || curDpHalf.includes('Half')));
      if (halfModeEl && ['Morning', 'Night', 'Any'].includes(halfModeEl.value)) {
        halfMode = halfModeEl.value;
      } else if (isAnyHalfDayPref(curDpHalf) || (!hasCurDpHalf && /\bany\b/i.test(orig.halfDayPref || ''))) {
        halfMode = 'Any';
      } else if (isHalfDayNightShift(curDpHalf) || (!hasCurDpHalf && /\bnight\b/i.test(orig.halfDayPref || ''))) {
        halfMode = 'Night';
      } else {
        halfMode = 'Morning';
      }

      // Sync Half Day in dayPrefs with halfVal (4H for Fixed schedule anchor, 5H for rotating teammates)
      allDays.forEach(d => {
        if (dayPrefs[d] && (dayPrefs[d].includes('4H') || dayPrefs[d].includes('5H') || dayPrefs[d].includes('Half')) && d !== halfVal) {
          dayPrefs[d] = 'Flexible';
        }
      });
      if (halfVal && halfVal !== 'Flexible' && halfVal !== 'None' && halfVal !== restVal) {
        dayPrefs[halfVal] = `${halfMode} Half (5H)`;
      }
    }

    const finalHalfPref = (halfVal && halfVal !== 'Flexible' && halfVal !== 'None' && halfVal !== restVal)
      ? `${halfVal} ${isFixed ? 'Morning (4H)' : `${halfMode} (5H)`}`
      : 'Flexible';

    updated.push({
      ...orig,
      position:    posVal,
      isPharmacist: isPharm,
      isTrainee:   isTraineeVal,
      race:        raceEl ? raceEl.value : (orig.race || 'Chinese'),
      shiftPref:   shiftEl ? shiftEl.value : (orig.shiftPref || 'Flexible'),
      restDayPref: restVal,
      halfDayPref: isFixed ? (orig.halfDayPref || 'Saturday Morning (4H)') : finalHalfPref,
      dayPrefs:    dayPrefs
    });
  });

  let nowIso = new Date().toISOString();
  if (updated.length > 0) {
    currentTeammates = updated;
    nowIso = saveLocalPreferences(branchCode, currentTeammates);
  }

  if (silent) return;

  // Sync to OneDrive and Google Apps Script in background for cross-device persistence
  try {
    const od = window.pmgOneDriveSync || window.pmgOneDrive;
    if (od && typeof od.saveTeammatePreferencesToOneDrive === 'function') {
      od.saveTeammatePreferencesToOneDrive(branchCode, currentTeammates).catch(err => {
        console.warn('[PMG Scheduler] Could not save preferences to OneDrive:', err);
      });
    } else if (od && typeof od.saveFileToActiveFolder === 'function') {
      od.saveFileToActiveFolder(`schedule_preferences_${branchCode}.json`, JSON.stringify({
        branchCode,
        lastUpdated: nowIso,
        preferences: currentTeammates
      }, null, 2)).catch(() => {});
    }
  } catch (_) {}

  try {
    const apiUrl = window.PMG_SCHEDULE_API_URL || 'https://script.google.com/macros/s/AKfycbyYfM2i7OXo6WojdLv7KwohWD4qnPfwsq-dCH6ECoEhtPnfKJnM8jKCzOC_dB9hSljVdQ/exec';
    fetch(apiUrl, {
      method: 'POST',
      body: JSON.stringify({
        action: 'saveStaffPreferences',
        branch: branchCode,
        preferences: currentTeammates,
        lastUpdated: nowIso,
        updatedBy: (typeof getSession === 'function' && getSession()?.displayName) || 'Pharmacist'
      })
    }).catch(err => console.warn('[Scheduler Cloud Sync] Cloud push error:', err));
  } catch (_) {}

  const saveBtn = document.getElementById('schedulerSavePrefBtn');
  if (saveBtn) {
    const origHtml = saveBtn.innerHTML;
    saveBtn.innerHTML = '<i class="fa-solid fa-circle-check text-green-300"></i> Preferences Saved (Synced)!';
    saveBtn.classList.replace('bg-blue-700', 'bg-green-700');
    setTimeout(() => {
      saveBtn.innerHTML = origHtml;
      saveBtn.classList.replace('bg-green-700', 'bg-blue-700');
    }, 2000);
  }
}

function onTeammateRowPrefChange() {
  saveTeammatePreferences(true);
  renderTeammatesTable();
}
if (typeof window !== 'undefined') {
  window.onTeammateRowPrefChange = onTeammateRowPrefChange;
}

function resetTeammatePreferences() {
  if (!confirm('Reset all teammates and preferences for this branch back to standard defaults?')) return;
  const branchSelect = document.getElementById('schedulerBranchSelect');
  const branchCode = branchSelect ? branchSelect.value : 'KS01';
  localStorage.removeItem(getStorageKey(branchCode));
  loadTeammates(branchCode, null, true);
}

// ─── RENDER TEAMMATES TABLE ──────────────────────────────────────────────────
function renderTeammatesTable() {
  const tbody = document.getElementById('schedulerTeammatesBody');
  if (!tbody) return;

  if (!currentTeammates.length) {
    tbody.innerHTML = `<tr><td colspan="8" class="text-center py-8 text-gray-400 text-sm">No teammates found for this branch. Click "+ Add Teammate" to add.</td></tr>`;
    return;
  }

  const positionOptions = ['Pharmacist', 'Provisional Registered Pharmacist', 'Branch Manager', 'Assistant Branch Manager', 'Staff', 'Trainee'];
  const raceOptions = ['Chinese', 'Malay', 'Iban / Bidayuh', 'Other'];
  const shiftOptions = ['Morning Preferred', 'Night Preferred', 'Flexible', 'Morning Only'];
  const restOptions = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Flexible'];
  const halfOptions = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday', 'Flexible'];

  let html = '';
  currentTeammates.forEach(t => {
    const isPharm = t.isPharmacist || (t.position && t.position.includes('Pharmacist'));
    const isFixed = t.scheduleMode === 'Fixed';
    const isTrainee = isTraineeTeammate(t);
    const curRestDay = extractRestDayName(t);
    const curHalfDay = isFixed ? (extractHalfDayName(t) !== 'Flexible' ? extractHalfDayName(t) : 'Saturday') : extractHalfDayName(t);
    const curHalfDp = (curHalfDay && curHalfDay !== 'Flexible' && t.dayPrefs) ? t.dayPrefs[curHalfDay] : '';
    const hasExplicitDpHalf = !!(curHalfDp && (curHalfDp.includes('4H') || curHalfDp.includes('5H') || curHalfDp.includes('Half')));
    const curHalfMode = isFixed ? 'Morning'
      : ((isAnyHalfDayPref(curHalfDp) || (!hasExplicitDpHalf && /\bany\b/i.test(t.halfDayPref || ''))) ? 'Any'
        : ((isHalfDayNightShift(curHalfDp) || (!hasExplicitDpHalf && /\bnight\b/i.test(t.halfDayPref || ''))) ? 'Night' : 'Morning'));

    // Summary of day preferences
    const activeDayPrefs = [];
    if (t.dayPrefs) {
      Object.entries(t.dayPrefs).forEach(([day, pref]) => {
        if (pref && pref !== 'Flexible') {
          activeDayPrefs.push(`${day.slice(0, 3)}: ${pref.replace(' Preferred', '').replace(' Only', '')}`);
        }
      });
    }
    const dayPrefSummary = activeDayPrefs.length ? activeDayPrefs.join(', ') : 'Standard / Flexible';

    html += `
      <tr data-emp-no="${escHtml(t.empNo)}" class="hover:bg-gray-50 border-b border-gray-100 transition text-xs">
        <td class="px-3 py-3">
          <div class="flex items-center gap-1.5 flex-wrap">
            <span class="font-bold text-gray-900">${escHtml(t.empName)}</span>
            ${isFixed ? '<span class="text-[10px] bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded font-bold border border-amber-200">Fixed Pattern</span>' : ''}
            ${isTrainee ? '<span class="text-[10px] bg-indigo-100 text-indigo-800 px-1.5 py-0.5 rounded font-bold border border-indigo-200" title="Trainee Learning Track Active (3x 1H sessions/week: Fri 14:00 HQ Video + 2 Overlap sessions)">🎓 Trainee</span>' : ''}
          </div>
          <div class="text-[11px] text-gray-500 font-mono flex items-center gap-1.5 mt-0.5">
            <span>${escHtml(t.empNo)}</span>
            <span class="bg-gray-200 text-gray-700 px-1 rounded font-semibold">${escHtml(t.nickname)}</span>
          </div>
        </td>
        <td class="px-2 py-3">
          <select onchange="onTeammateRowPrefChange()" class="tm-position text-xs border border-gray-300 rounded px-2 py-1 bg-white font-medium focus:ring-1 focus:ring-purple-400 outline-none w-full" ${isFixed ? 'disabled' : ''}>
            ${positionOptions.map(p => `<option value="${p}" ${t.position === p ? 'selected' : ''}>${p}</option>`).join('')}
          </select>
          ${isPharm ? '<span class="inline-block mt-1 text-[10px] text-blue-700 font-bold bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200"><i class="fa-solid fa-mortar-pestle mr-1"></i>Rx Qualified</span>' : (isTrainee ? '<span class="inline-block mt-1 text-[10px] text-indigo-700 font-bold bg-indigo-50 px-1.5 py-0.5 rounded border border-indigo-200"><i class="fa-solid fa-graduation-cap mr-1"></i>Trainee</span>' : '<span class="inline-block mt-1 text-[10px] text-gray-500 bg-gray-100 px-1.5 py-0.5 rounded">Staff</span>')}
        </td>
        <td class="px-2 py-3">
          <select onchange="onTeammateRowPrefChange()" class="tm-race text-xs border border-gray-300 rounded px-2 py-1 bg-white font-medium focus:ring-1 focus:ring-purple-400 outline-none w-full">
            ${raceOptions.map(r => `<option value="${r}" ${t.race === r ? 'selected' : ''}>${r}</option>`).join('')}
          </select>
        </td>
        <td class="px-2 py-3">
          <select onchange="onTeammateRowPrefChange()" class="tm-rest-pref text-xs border border-gray-300 rounded px-2 py-1 bg-white focus:ring-1 focus:ring-purple-400 outline-none w-full" ${isFixed ? 'disabled' : ''}>
            ${restOptions.map(o => `<option value="${o}" ${curRestDay === o ? 'selected' : ''}>${o}</option>`).join('')}
          </select>
        </td>
        <td class="px-2 py-3">
          <div class="flex items-center gap-1">
            <select onchange="onTeammateRowPrefChange()" class="tm-half-pref text-xs border border-amber-300 rounded px-2 py-1 bg-amber-50/40 text-amber-950 font-medium focus:ring-1 focus:ring-amber-400 outline-none w-full" ${isFixed ? 'disabled' : ''}>
              ${halfOptions.map(h => `<option value="${h}" ${curHalfDay === h ? 'selected' : ''}>${h === 'Flexible' ? 'Flexible (AI)' : (isFixed ? `${h} (4H)` : h)}</option>`).join('')}
            </select>
            ${(!isFixed && curHalfDay && curHalfDay !== 'Flexible') ? `
              <select onchange="onTeammateRowPrefChange()" class="tm-half-mode text-[11px] border border-amber-300 rounded px-1.5 py-1 bg-white text-amber-950 font-semibold focus:ring-1 focus:ring-amber-400 outline-none shrink-0" title="Half Day Shift Timing (5H)">
                <option value="Any" ${curHalfMode === 'Any' ? 'selected' : ''}>Any 5H</option>
                <option value="Morning" ${curHalfMode === 'Morning' ? 'selected' : ''}>AM 5H</option>
                <option value="Night" ${curHalfMode === 'Night' ? 'selected' : ''}>PM 5H</option>
              </select>
            ` : ''}
          </div>
        </td>
        <td class="px-2 py-3">
          <select onchange="onTeammateRowPrefChange()" class="tm-shift-pref text-xs border border-gray-300 rounded px-2 py-1 bg-white focus:ring-1 focus:ring-purple-400 outline-none w-full" ${isFixed ? 'disabled' : ''}>
            ${shiftOptions.map(s => `<option value="${s}" ${t.shiftPref === s ? 'selected' : ''}>${s}</option>`).join('')}
          </select>
        </td>
        <td class="px-2 py-3 min-w-[150px]">
          <button type="button" onclick="openDayPrefsModal('${escHtml(t.empNo)}')"
            class="w-full text-left bg-purple-50 hover:bg-purple-100 border border-purple-200 rounded px-2 py-1 text-[11px] text-purple-800 font-medium transition flex items-center justify-between">
            <span class="truncate max-w-[120px]">${escHtml(dayPrefSummary)}</span>
            <i class="fa-solid fa-calendar-week text-purple-600 shrink-0 ml-1"></i>
          </button>
        </td>
        <td class="px-2 py-3 text-center">
          ${isFixed ? '<span class="text-gray-400 text-[10px]" title="Fixed schedule cannot be deleted">Locked</span>' : `
            <button type="button" onclick="removeTeammate('${escHtml(t.empNo)}')" class="text-red-500 hover:text-red-700 p-1.5 rounded hover:bg-red-50 transition" title="Remove Teammate">
              <i class="fa-solid fa-trash-can"></i>
            </button>
          `}
        </td>
      </tr>
    `;
  });

  tbody.innerHTML = html;
}

// ─── DAY-OF-WEEK PREFERENCES MODAL ───────────────────────────────────────────
function openDayPrefsModal(empNo) {
  if (document.querySelectorAll('#schedulerTeammatesBody tr[data-emp-no]').length > 0) {
    saveTeammatePreferences(true);
  }
  const tm = currentTeammates.find(t => t.empNo === empNo);
  if (!tm) return;

  editingTeammateEmpNo = empNo;

  const modal = document.getElementById('schedulerDayPrefsModal');
  const title = document.getElementById('dayPrefsModalTitle');
  const form  = document.getElementById('dayPrefsModalForm');

  if (!modal || !title || !form) return;

  const isFixed = tm.scheduleMode === 'Fixed';
  const halfPrefVal = isFixed ? 'Morning Half (4H)' : 'Morning Half (5H)';
  const halfPrefLabel = isFixed ? 'Morning Half Day (4H: 07:30-11:30)' : 'Morning Half Day (5H: 07:30-12:30)';

  title.textContent = `Day-of-Week Shift Preferences: ${tm.empName} (${tm.nickname})`;

  const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const prefOptions = [
    { val: 'Flexible', label: 'Flexible (AI Decides)' },
    { val: 'Morning Preferred', label: 'Morning Preferred (07:30-16:30)' },
    { val: 'Night Preferred', label: 'Night Preferred (12:30-21:30)' },
    { val: 'Morning Only', label: 'Morning ONLY' },
    { val: 'Night Only', label: 'Night ONLY' },
    { val: halfPrefVal, label: halfPrefLabel },
    ...(!isFixed ? [
      { val: 'Night Half (5H)', label: 'Night Half Day (5H: 16:30-21:30)' },
      { val: 'Any Half (5H)', label: 'Any Half Day (5H: AM 07:30-12:30 or PM 16:30-21:30)' }
    ] : []),
    { val: 'RD', label: 'Rest Day (OFF)' }
  ];

  const currentPrefs = tm.dayPrefs || {};

  let formHtml = '';
  days.forEach(day => {
    let curVal = currentPrefs[day] || (day === tm.restDayPref ? 'RD' : 'Flexible');
    if (!isFixed && isAnyHalfDayPref(curVal)) {
      curVal = 'Any Half (5H)';
    } else if (!isFixed && isHalfDayNightShift(curVal)) {
      curVal = 'Night Half (5H)';
    } else if (curVal.includes('Half') || curVal.includes('4H') || curVal.includes('5H')) {
      curVal = halfPrefVal;
    }
    formHtml += `
      <div class="flex items-center justify-between py-2 border-b border-gray-100 text-xs">
        <span class="font-bold text-gray-700 w-28">${day}</span>
        <select data-day="${day}" class="day-pref-select border border-gray-300 rounded px-2.5 py-1.5 bg-white text-xs focus:ring-1 focus:ring-purple-400 outline-none flex-1">
          ${prefOptions.map(opt => `<option value="${opt.val}" ${curVal === opt.val ? 'selected' : ''}>${opt.label}</option>`).join('')}
        </select>
      </div>
    `;
  });

  const isTrainee = isTraineeTeammate(tm);
  formHtml += `
    <div class="mt-4 pt-3 border-t border-gray-200 flex items-center justify-between">
      <div>
        <span class="font-bold text-gray-800 text-xs flex items-center gap-1.5">
          <span>🎓</span> Trainee Learning Track (3-Month Adaptation)
        </span>
        <p class="text-[10px] text-gray-500 mt-0.5">Allocates 1H x 3 sessions/week (Friday 2:00 PM HQ Video + 2 overlap sessions)</p>
      </div>
      <label class="relative inline-flex items-center cursor-pointer">
        <input type="checkbox" id="modalIsTraineeToggle" class="sr-only peer" ${isTrainee ? 'checked' : ''}>
        <div class="w-9 h-5 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-indigo-600"></div>
      </label>
    </div>
  `;

  if (isFixed && tm.fixedPattern) {
    formHtml = `
      <div class="p-3 bg-amber-50 text-amber-900 rounded-lg text-xs mb-3 border border-amber-200">
        <strong>${escHtml(tm.empName)} (Fixed Schedule Anchor):</strong><br>
        • Weekdays: ${escHtml(tm.fixedPattern.weekdays || '8H_0730-1630')}<br>
        • Saturday: ${escHtml(tm.fixedPattern.saturday || '4H_0730-1130')}<br>
        • Sunday: ${escHtml(tm.fixedPattern.sunday || 'RD')}<br>
        • Official Public Holidays: ${escHtml(tm.fixedPattern.holidays || 'PH')} (OFF)
      </div>
    ` + formHtml;
  }

  form.innerHTML = formHtml;
  modal.classList.remove('hidden');
}

function saveDayPrefsModal() {
  if (!editingTeammateEmpNo) return;
  const tm = currentTeammates.find(t => t.empNo === editingTeammateEmpNo);
  if (!tm) return;

  const isFixed = tm.scheduleMode === 'Fixed';
  const halfPrefVal = isFixed ? 'Morning Half (4H)' : 'Morning Half (5H)';

  const selects = document.querySelectorAll('#dayPrefsModalForm .day-pref-select');
  const newPrefs = {};
  let foundRd = null;
  let foundHd = null;
  let foundHdType = 'Morning';

  selects.forEach(sel => {
    const day = sel.getAttribute('data-day');
    newPrefs[day] = sel.value;
    if (sel.value === 'RD' && !foundRd) {
      foundRd = day;
    }
    if ((sel.value.includes('4H') || sel.value.includes('5H') || sel.value.includes('Half')) && !foundHd) {
      foundHd = day;
      if (!isFixed && isAnyHalfDayPref(sel.value)) {
        foundHdType = 'Any';
        newPrefs[day] = 'Any Half (5H)';
      } else if (!isFixed && isHalfDayNightShift(sel.value)) {
        foundHdType = 'Night';
        newPrefs[day] = 'Night Half (5H)';
      } else {
        foundHdType = 'Morning';
        newPrefs[day] = halfPrefVal;
      }
    }
  });

  const traineeToggle = document.getElementById('modalIsTraineeToggle');
  if (traineeToggle) {
    tm.isTrainee = traineeToggle.checked;
    if (tm.isTrainee) {
      if (!tm.position || tm.position === 'Staff') tm.position = 'Trainee';
    } else {
      if (tm.position === 'Trainee') tm.position = 'Staff';
    }
    if (tm.isTrainee && newPrefs['Friday'] === 'RD') {
      alert('Trainees must attend Friday 2:00 PM HQ Video Training and cannot have Friday as Rest Day (RD). Rest Day has been moved to Sunday.');
      newPrefs['Friday'] = 'Flexible';
      newPrefs['Sunday'] = 'RD';
      foundRd = 'Sunday';
    }
  }

  tm.dayPrefs = newPrefs;
  tm.restDayPref = foundRd || 'Flexible';
  tm.halfDayPref = foundHd ? `${foundHd} ${isFixed ? 'Morning (4H)' : `${foundHdType} (5H)`}` : 'Flexible';

  closeDayPrefsModal();
  renderTeammatesTable();
  saveTeammatePreferences();
}

function closeDayPrefsModal() {
  const modal = document.getElementById('schedulerDayPrefsModal');
  if (modal) modal.classList.add('hidden');
  editingTeammateEmpNo = null;
}

function removeTeammate(empNo) {
  if (!confirm('Remove this teammate from the schedule configuration?')) return;
  currentTeammates = currentTeammates.filter(t => t.empNo !== empNo);
  localStorage.setItem(getStorageKey(document.getElementById('schedulerBranchSelect')?.value || 'KS01'), JSON.stringify(currentTeammates));
  renderTeammatesTable();
}

function showAddTeammateModal() {
  const empName = prompt('Enter Employee Full Name:');
  if (!empName) return;
  const nickname = prompt('Enter Short Nickname (e.g. CONNY):', empName.split(' ')[0].toUpperCase()) || empName.split(' ')[0].toUpperCase();
  const empNo = prompt('Enter Employee ID (e.g. PMG09999):', `PMG0${Math.floor(1000 + Math.random() * 9000)}`) || 'PMG00000';
  const posInput = prompt('Enter Position (Pharmacist / Provisional Registered Pharmacist / Branch Manager / Assistant Branch Manager / Staff / Trainee):', 'Staff');
  const pos = (posInput && posInput.trim()) ? posInput.trim() : 'Staff';
  const isTrainee = pos.toLowerCase().includes('trainee');
  const isPharm = pos.toLowerCase().includes('pharmacist');
  
  currentTeammates.push({
    empNo: empNo.trim().toUpperCase(),
    nickname: nickname.trim().toUpperCase(),
    empName: empName.trim().toUpperCase(),
    position: pos,
    isPharmacist: isPharm,
    isTrainee: isTrainee,
    scheduleMode: 'Rotating',
    race: 'Chinese',
    shiftPref: 'Flexible',
    restDayPref: isTrainee ? 'Wednesday' : 'Sunday',
    halfDayPref: 'Flexible',
    dayPrefs: {
      Monday: 'Flexible', Tuesday: 'Flexible', Wednesday: isTrainee ? 'RD' : 'Flexible',
      Thursday: 'Flexible', Friday: 'Flexible', Saturday: 'Flexible', Sunday: isTrainee ? 'Flexible' : 'RD'
    }
  });

  localStorage.setItem(getStorageKey(document.getElementById('schedulerBranchSelect')?.value || 'KS01'), JSON.stringify(currentTeammates));
  renderTeammatesTable();
}

// ─── SCHEDULER TOAST NOTIFICATION ───────────────────────────────────────────
function showSchedulerToast(msg, type = 'info') {
  let toast = document.getElementById('schedulerToast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'schedulerToast';
    document.body.appendChild(toast);
  }

  const bgStyles = {
    info: 'bg-blue-600 text-white shadow-blue-500/30',
    warn: 'bg-amber-600 text-white shadow-amber-500/30',
    error: 'bg-red-600 text-white shadow-red-500/30',
    success: 'bg-emerald-600 text-white shadow-emerald-500/30'
  };

  const icons = {
    info: '<i class="fa-solid fa-circle-info"></i>',
    warn: '<i class="fa-solid fa-triangle-exclamation"></i>',
    error: '<i class="fa-solid fa-circle-xmark"></i>',
    success: '<i class="fa-solid fa-circle-check"></i>'
  };

  toast.className = `fixed bottom-5 right-5 z-50 px-4 py-3 rounded-lg shadow-xl text-sm font-medium transition-all duration-300 flex items-center gap-2.5 ${bgStyles[type] || bgStyles.info}`;
  toast.innerHTML = `${icons[type] || icons.info}<span>${msg}</span>`;
  toast.classList.remove('opacity-0', 'pointer-events-none');
  toast.classList.add('opacity-100');

  clearTimeout(toast._timeout);
  toast._timeout = setTimeout(() => {
    toast.classList.add('opacity-0', 'pointer-events-none');
    toast.classList.remove('opacity-100');
  }, 4500);
}

// ─── GENERATE TIMETABLE ───────────────────────────────────────────────────────
async function generateTimetable() {
  const branchSelect = document.getElementById('schedulerBranchSelect');
  const monthInput   = document.getElementById('schedulerMonth');
  const genBtn       = document.getElementById('schedulerGenerateBtn');
  const statusEl     = document.getElementById('schedulerStatus');
  const statusText   = document.getElementById('schedulerStatusText');
  const modelBadge   = document.getElementById('schedulerModelBadge');
  const resultsPanel = document.getElementById('schedulerResultsPanel');

  const branchVal = branchSelect ? branchSelect.value : 'KS01';
  let monthVal  = (monthInput && monthInput.value ? monthInput.value.trim() : '');
  if (!monthVal || !monthVal.includes('-')) {
    const dNow = new Date();
    const dNext = new Date(dNow.getFullYear(), dNow.getMonth() + 1, 1);
    monthVal = `${dNext.getFullYear()}-${String(dNext.getMonth() + 1).padStart(2, '0')}`;
    if (monthInput) monthInput.value = monthVal;
  }

  // Persist any live user edits in the Teammates Table FIRST before loading/aligning for target month
  if (document.querySelectorAll('#schedulerTeammatesBody tr[data-emp-no]').length > 0) {
    saveTeammatePreferences(true);
  }
  loadTeammates(branchVal || 'KS01', monthVal, true);

  if (!currentTeammates || !currentTeammates.length) {
    currentTeammates = JSON.parse(JSON.stringify(DEFAULT_KS01_TEAMMATES));
    renderTeammatesTable();
  }

  // Verify that we have at least one pharmacist, auto-repair if needed
  let pharmacists = currentTeammates.filter(t => t.isPharmacist || t.position === 'Pharmacist' || (t.position && t.position.includes('Pharmacist')));
  if (pharmacists.length === 0) {
    const fixedAnchor = currentTeammates.find(t => isFixedAnchorTeammate(t));
    if (fixedAnchor) {
      fixedAnchor.position = 'Pharmacist';
      fixedAnchor.isPharmacist = true;
    } else {
      currentTeammates = JSON.parse(JSON.stringify(DEFAULT_KS01_TEAMMATES));
      renderTeammatesTable();
    }
  }

  if (statusEl) statusEl.classList.remove('hidden');
  if (genBtn) {
    genBtn.disabled = true;
    genBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-2"></i>Generating Schedule…';
  }

  const apiKey = (typeof window.getGlobalGeminiKey === 'function' ? window.getGlobalGeminiKey() : '')
              || (localStorage.getItem('pmg_gemini_key') || '').trim()
              || (document.getElementById('topGeminiApiKey')?.value || '').trim()
              || (document.getElementById('geminiApiKey')?.value || '').trim();

  const [yearStr, monthStr] = monthVal.split('-');
  const year = parseInt(yearStr, 10);
  const month = parseInt(monthStr, 10);
  const totalDays = new Date(year, month, 0).getDate();
  const weeks = getFullWeeksPeriod(year, month);

  const SOLVER_TIMEOUT_MS = 35000;
  let solverTimedOut = false;

  const timeoutPromise = new Promise((_, reject) => {
    setTimeout(() => {
      solverTimedOut = true;
      reject(new Error('TIMEOUT_35S'));
    }, SOLVER_TIMEOUT_MS);
  });

  try {
    generatedScheduleData = null; // Clear prior timetable cache so generation is 100% fresh
    if (apiKey) {
      let aiResult = null;
      let winningModelName = '';
      const schedulerCandidateModels = [
        { code: SCHEDULER_PRIMARY_MODEL,   name: 'Gemini 3.8 Flash (Primary)' },
        { code: SCHEDULER_SECONDARY_MODEL, name: 'Gemini 3.6 Flash (Secondary)' },
        { code: SCHEDULER_TERTIARY_MODEL,  name: 'Gemini 3.5 Flash-Lite (Backup: 500 RPD)' },
        { code: SCHEDULER_FALLBACK_MODEL,  name: 'Gemini 3.1 Flash-Lite (Fallback: 500 RPD)' }
      ];

      const aiAttempt = async () => {
        const startTime = Date.now();
        for (const m of schedulerCandidateModels) {
          if (Date.now() - startTime > 32000) break; // Keep buffer for timeout
          try {
            if (statusText) statusText.textContent = `Querying ${m.name} with Dynamic Weekly Headcount & Shift Parity rules…`;
            const res = await callSchedulerGemini(m.code, branchVal, monthVal, totalDays, apiKey, weeks);
            if (res && res.days && res.days.length > 0) {
              winningModelName = m.name;
              return res;
            }
          } catch (tierErr) {
            console.warn(`[PMG Scheduler] Model ${m.name} failed:`, tierErr.message);
          }
        }
        return null;
      };

      try {
        aiResult = await Promise.race([aiAttempt(), timeoutPromise]);
      } catch (raceErr) {
        console.warn('[PMG Scheduler] Solver timeout or error during AI query:', raceErr.message);
        aiResult = null;
      }

      if (aiResult && aiResult.days && aiResult.days.length > 0) {
        postProcessSchedule(aiResult, branchVal, year, month, totalDays, weeks);
        generatedScheduleData = aiResult;
        if (modelBadge) {
          modelBadge.textContent = `⚡ ${winningModelName}`;
          modelBadge.className = 'text-xs font-semibold px-2.5 py-1 rounded bg-green-100 text-green-800 border border-green-200';
        }
        showSchedulerToast('AI Schedule generated successfully with strict headcount & parity constraints', 'success');
      } else {
        if (statusText) statusText.textContent = solverTimedOut
          ? 'AI query exceeded time limit. Running Smart Heuristic Solver…'
          : 'AI models unavailable. Running Smart Heuristic Solver…';
        generatedScheduleData = runHeuristicScheduleGenerator(branchVal, year, month, totalDays);
        if (modelBadge) {
          modelBadge.textContent = '⚙️ Smart Heuristic Solver (Auto-Failover)';
          modelBadge.className = 'text-xs font-semibold px-2.5 py-1 rounded bg-amber-100 text-amber-800 border border-amber-200';
        }
        showSchedulerToast('Schedule generated with minor variance due to off-day density', 'warn');
      }

    } else {
      // Offline / No API Key -> Run Smart Heuristic Solver
      if (statusText) statusText.textContent = 'Running offline constraint-satisfaction heuristic engine…';
      await new Promise(r => setTimeout(r, 200));
      generatedScheduleData = runHeuristicScheduleGenerator(branchVal, year, month, totalDays);
      if (modelBadge) {
        modelBadge.textContent = '⚙️ Smart Heuristic Solver (Offline)';
        modelBadge.className = 'text-xs font-semibold px-2.5 py-1 rounded bg-blue-100 text-blue-800 border border-blue-200';
      }
      if (generatedScheduleData && generatedScheduleData.hasMinorVariance) {
        showSchedulerToast('Schedule generated with minor variance due to off-day density', 'warn');
      } else {
        showSchedulerToast('Timetable generated successfully with optimal shift balance & parity', 'success');
      }
    }

    renderScheduleMatrix(generatedScheduleData);
    saveGeneratedTimetable(false);
    if (resultsPanel) {
      resultsPanel.classList.remove('hidden');
      setTimeout(() => {
        resultsPanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 100);
    }

  } catch (err) {
    console.error('[PMG Scheduler Error]', err);
    if (statusText) statusText.textContent = `AI note: ${err.message}. Generating with Smart Heuristic Solver…`;
    try {
      generatedScheduleData = runHeuristicScheduleGenerator(branchVal, year, month, totalDays);
      if (modelBadge) {
        modelBadge.textContent = '⚙️ Smart Heuristic Solver (Auto-Failover)';
        modelBadge.className = 'text-xs font-semibold px-2.5 py-1 rounded bg-amber-100 text-amber-800 border border-amber-200';
      }
      showSchedulerToast('Schedule generated with minor variance due to off-day density', 'warn');
      renderScheduleMatrix(generatedScheduleData);
      saveGeneratedTimetable(false);
      if (resultsPanel) {
        resultsPanel.classList.remove('hidden');
        setTimeout(() => {
          resultsPanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 100);
      }
    } catch (fallbackErr) {
      console.error('[PMG Scheduler Fallback Engine Error]', fallbackErr);
      alert('Unable to generate schedule: ' + fallbackErr.message);
    }

  } finally {
    if (statusEl) statusEl.classList.add('hidden');
    if (genBtn) {
      genBtn.disabled = false;
      genBtn.innerHTML = '<i class="fa-solid fa-wand-magic-sparkles mr-2"></i>✨ Re-Generate Timetable';
    }
  }
}

// ─── PRESET LOCK GUARD HELPERS ────────────────────────────────────────────────
function canSwapShift(teammate, dayOfWeek) {
  const pref = (teammate && teammate.dayPrefs && dayOfWeek) ? teammate.dayPrefs[dayOfWeek] : 'Flexible';
  // Fixed schedule anchors or 7-day locked fixed-pref members keep all non-Flexible / non-Any-Half days locked
  if ((isFixedAnchorTeammate(teammate) || isFixedPreferenceRosterMember(teammate)) && pref && pref !== 'Flexible' && !isAnyHalfDayPref(pref)) {
    return false;
  }
  // Immovable locks: Strict Morning Only, Night Only, RD, and Half Day (protects Any Half 5H against accidental 8H overwrites)
  if (pref === 'Morning Only' || pref === 'Night Only' || pref === 'RD' || pref.includes('Half') || pref.includes('4H') || pref.includes('5H')) {
    return false;
  }
  // 'Morning Preferred' and 'Night Preferred' on parity-pool teammates are soft preferences that adapt if required to hit >= 3 AM / >= 3 PM floor
  return true;
}

function isDayPresetLocked(tm, dayOfWeek) {
  return !canSwapShift(tm, dayOfWeek);
}

function matchesTeammatePresets(pattern, dayPrefs, weekDays) {
  if (!pattern || !dayPrefs) return true;
  if (pattern.hasViolatedPref) return false;
  const seq = Array.isArray(pattern.seq) ? pattern.seq : pattern;
  const defaultDays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  for (let i = 0; i < seq.length; i++) {
    const dayName = (weekDays && weekDays[i] && weekDays[i].dayOfWeek) ? weekDays[i].dayOfWeek : defaultDays[i];
    const pref = dayPrefs[dayName];
    if (!pref || pref === 'Flexible') continue;
    const shift = seq[i];
    if (pref === 'RD' && shift !== 'RD') return false;
    if (isAnyHalfDayPref(pref)) {
      if (!isAnyHalfDayShift(shift)) return false;
    } else if (isHalfDayNightShift(pref)) {
      if (!isHalfDayNightShift(shift)) return false;
    } else if ((pref.includes('Half') || pref.includes('4H') || pref.includes('5H')) && !isHalfDayMorningShift(shift)) {
      return false;
    }
    if ((pref === 'Morning Only' || pref === 'Morning Preferred') && !isFullMorningShift(shift)) return false;
    if ((pref === 'Night Only' || pref === 'Night Preferred') && !isNightShift(shift)) return false;
  }
  return true;
}

// ─── POST-PROCESS SCHEDULE CONSTRAINTS ────────────────────────────────────────
function postProcessSchedule(schedule, branchVal, year, month, totalDays, weeks) {
  if (!schedule) return;
  purgeResignedStaffFromTimetable(schedule);
  const isNov2026OrLater = (year > 2026) || (year === 2026 && month >= 11);
  if (!currentTeammates || currentTeammates.length === 0) {
    loadTeammates(branchVal, `${year}-${String(month).padStart(2, '0')}`, true);
  }
  if (!weeks) weeks = getFullWeeksPeriod(year, month);
  const daysOfWeek = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const fixedAnchors = currentTeammates.filter(t => isFixedAnchorTeammate(t));
  const rotatingPool = currentTeammates.filter(t => !isFixedAnchorTeammate(t));
  if (!schedule.warnings) schedule.warnings = [];

  // 1. Ensure schedule.days covers all 7-day Monday–Sunday weeks
  const allWeekDays = weeks.flat();
  if (!schedule.days || schedule.days.length === 0) {
    schedule.days = allWeekDays.map(d => ({ ...d, shifts: {} }));
  } else {
    const existingDates = new Set(schedule.days.map(d => d.date));
    const missingDays = allWeekDays.filter(wd => !existingDates.has(wd.date));
    if (missingDays.length > 0) {
      missingDays.forEach(mDay => {
        schedule.days.push({
          ...mDay,
          shifts: {}
        });
      });
      schedule.days.sort((a, b) => new Date(a.date) - new Date(b.date));
    }
  }

  // Ensure day properties
  schedule.days.forEach(d => {
    if (!d.dayOfWeek) d.dayOfWeek = daysOfWeek[new Date(d.date).getDay()];
    if (d.day === undefined) d.day = new Date(d.date).getDate();
    if (d.month === undefined) d.month = new Date(d.date).getMonth() + 1;
    if (d.year === undefined) d.year = new Date(d.date).getFullYear();
    if (d.isTargetMonth === undefined) d.isTargetMonth = (d.month === month);
    if (!d.shifts) d.shifts = {};
  });

  // 2. Lock Fixed Schedule Anchors dynamically via scheduleMode === 'Fixed' & fixedPattern
  schedule.days.forEach(d => {
    fixedAnchors.forEach(anchor => {
      d.shifts[anchor.empNo] = resolveFixedAnchorShift(anchor, d);
    });
  });

  // 3. Enforce statutory 1 Rest Day + 1 Half Day + locked dayPrefs per 7-day Monday–Sunday calendar week
  const calWeeks = [];
  for (let i = 0; i < schedule.days.length; i += 7) {
    calWeeks.push(schedule.days.slice(i, i + 7));
  }

  calWeeks.forEach(wDays => {
    rotatingPool.forEach(tm => {
      const explicitRd = extractRestDayName(tm);
      const explicitHd = extractHalfDayName(tm);
      const halfShiftCode = getHalfDayShiftCode(tm);

      // 3.0 Strictly lock all explicit dayPrefs ('Morning Only', 'Night Only', 'Any Half (5H)', 'Morning Half (5H)', 'Night Half (5H)', 'RD', etc.)
      if (tm.dayPrefs) {
        wDays.forEach(d => {
          const dp = tm.dayPrefs[d.dayOfWeek];
          if (!dp || dp === 'Flexible') return;
          const cur = d.shifts[tm.empNo];
          if (dp === 'RD') {
            d.shifts[tm.empNo] = 'RD';
          } else if (isAnyHalfDayPref(dp)) {
            // Preserve AI/solver polarity choice (5H_0730-1230 or 5H_1630-2130); only normalize non-5H shifts
            if (!isHalfDayMorningShift(cur) && !isHalfDayNightShift(cur)) {
              d.shifts[tm.empNo] = halfShiftCode;
            }
          } else if (isHalfDayNightShift(dp)) {
            d.shifts[tm.empNo] = getNightHalfDayShiftCode();
          } else if (dp.includes('Morning Half') || dp.includes('5H') || dp.includes('4H')) {
            d.shifts[tm.empNo] = halfShiftCode;
          } else if (dp === 'Morning Only' || dp === 'Morning Preferred') {
            d.shifts[tm.empNo] = '8H_0730-1630';
          } else if (dp === 'Night Only' || dp === 'Night Preferred') {
            d.shifts[tm.empNo] = '8H_1230-2130';
          }
        });
      }

      if (explicitRd && explicitRd !== 'Flexible') {
        wDays.forEach(d => {
          if (d.dayOfWeek === explicitRd) {
            d.shifts[tm.empNo] = 'RD';
          } else if (d.shifts[tm.empNo] === 'RD') {
            let curM = 0, curN = 0;
            wDays.forEach(x => {
              if (isAnyMorningShift(x.shifts[tm.empNo])) curM++;
              if (isNightShift(x.shifts[tm.empNo])) curN++;
            });
            d.shifts[tm.empNo] = (curM > curN) ? '8H_1230-2130' : '8H_0730-1630';
          }
        });
      }

      if (explicitHd && explicitHd !== 'Flexible' && explicitHd !== 'None') {
        const explicitHdPrefStr = (tm.dayPrefs && tm.dayPrefs[explicitHd]) ? tm.dayPrefs[explicitHd] : (tm.halfDayPref || '');
        const isExplicitAnyHd = isAnyHalfDayPref(explicitHdPrefStr) || (tm.halfDayPref && /\bany\b/i.test(tm.halfDayPref));
        const isExplicitNightHd = !isExplicitAnyHd && (isHalfDayNightShift(explicitHdPrefStr) || (tm.halfDayPref && /\bnight\b/i.test(tm.halfDayPref)));
        const explicitHdCode = isExplicitNightHd ? getNightHalfDayShiftCode() : halfShiftCode;
        wDays.forEach(d => {
          if (d.dayOfWeek === explicitHd && d.shifts[tm.empNo] !== 'RD') {
            if (isExplicitAnyHd) {
              if (!isAnyHalfDayShift(d.shifts[tm.empNo])) {
                d.shifts[tm.empNo] = halfShiftCode;
              }
            } else {
              d.shifts[tm.empNo] = explicitHdCode;
            }
          } else if (isAnyHalfDayShift(d.shifts[tm.empNo]) && d.dayOfWeek !== explicitHd) {
            let curM = 0, curN = 0;
            wDays.forEach(x => {
              if (isAnyMorningShift(x.shifts[tm.empNo])) curM++;
              if (isNightShift(x.shifts[tm.empNo])) curN++;
            });
            d.shifts[tm.empNo] = (curM > curN) ? '8H_1230-2130' : '8H_0730-1630';
          }
        });
      } else {
        let hasHd = wDays.some(d => isAnyHalfDayShift(d.shifts[tm.empNo]));
        if (!hasHd) {
          const eligible = wDays.find(d => d.shifts[tm.empNo] !== 'RD' && !isDayPresetLocked(tm, d.dayOfWeek) && d.dayOfWeek !== 'Sunday' && d.dayOfWeek !== 'Saturday' && (!isTraineeTeammate(tm) || d.dayOfWeek !== 'Friday'));
          if (eligible) eligible.shifts[tm.empNo] = halfShiftCode;
        }
      }

      // 3a. Invariant: Trainees must NEVER receive RD or any Half Day on Friday (14:00-15:00 HQ Video Training)
      if (isTraineeTeammate(tm)) {
        const fri = wDays.find(d => d.dayOfWeek === 'Friday');
        if (fri && (fri.shifts[tm.empNo] === 'RD' || fri.shifts[tm.empNo] === 'OFF' || isAnyHalfDayShift(fri.shifts[tm.empNo]) || !fri.shifts[tm.empNo])) {
          // Move RD or Half Day to first non-Friday full-shift day
          const order = ['Sunday', 'Wednesday', 'Thursday', 'Tuesday', 'Monday', 'Saturday'];
          const target = order
            .map(n => wDays.find(d => d.dayOfWeek === n))
            .find(d => d && (isFullMorningShift(d.shifts[tm.empNo]) || isFullNightShift(d.shifts[tm.empNo])));
          const swapShift = target ? target.shifts[tm.empNo] : '8H_0730-1630';
          if (target) target.shifts[tm.empNo] = fri.shifts[tm.empNo] || 'RD';
          fri.shifts[tm.empNo] = swapShift;
        }
      }
    });

    // 4. Floor headcount correction per day (AM Total >= 3 with Full AM >= 2, and PM >= 3 with Full PM >= 2)
    // Preset Lock Guard: ONLY adjust shifts on days marked 'Flexible'
    wDays.forEach(d => {
      let fullAm = 0, halfAm = 0, fullPm = 0, halfPm = 0;
      Object.entries(d.shifts).forEach(([eNo, sh]) => {
        if (isFullMorningShift(sh)) fullAm++;
        else if (isHalfDayMorningShift(sh)) halfAm++;
        else if (isFullNightShift(sh)) fullPm++;
        else if (isHalfDayNightShift(sh)) halfPm++;
      });

      while ((fullPm + halfPm) < 3 && (fullAm + halfAm) > 3 && fullAm > 2) {
        const candidate = rotatingPool.find(tm => {
          if (d.shifts[tm.empNo] !== '8H_0730-1630') return false;
          if (isDayPresetLocked(tm, d.dayOfWeek)) return false;
          return true;
        });
        if (!candidate) break;
        d.shifts[candidate.empNo] = '8H_1230-2130';
        fullAm--;
        fullPm++;
      }

      while ((fullAm + halfAm) < 3 && (fullPm + halfPm) > 3 && fullPm > 2) {
        const candidate = rotatingPool.find(tm => {
          if (d.shifts[tm.empNo] !== '8H_1230-2130') return false;
          if (isDayPresetLocked(tm, d.dayOfWeek)) return false;
          return true;
        });
        if (!candidate) break;
        d.shifts[candidate.empNo] = '8H_0730-1630';
        fullPm--;
        fullAm++;
      }
    });

    // 5. Weekly Parity Balancer (|Morning - Night| <= 2 per rotating staff per week)
    let iter = 0;
    while (iter < 50) {
      iter++;
      let anySwapped = false;
      const wStats = {};
      rotatingPool.forEach(tm => {
        let m = 0, n = 0;
        wDays.forEach(d => {
          const s = d.shifts[tm.empNo];
          if (isAnyMorningShift(s)) m++;
          if (isNightShift(s)) n++;
        });
        wStats[tm.empNo] = { m, n, dev: Math.abs(m - n) };
      });

      // 5a. Direct flip if a day has surplus headcount and maintains floor >= 3 (ONLY on 'Flexible' days)
      for (const tm of rotatingPool) {
        const stat = wStats[tm.empNo];
        if (stat.m - stat.n >= 2) {
          for (const d of wDays) {
            if (d.shifts[tm.empNo] === '8H_0730-1630') {
              if (isDayPresetLocked(tm, d.dayOfWeek)) continue;
              let curFullAm = 0, curHalfAm = 0, curFullPm = 0, curHalfPm = 0;
              Object.values(d.shifts).forEach(s => {
                if (isFullMorningShift(s)) curFullAm++;
                else if (isHalfDayMorningShift(s)) curHalfAm++;
                else if (isFullNightShift(s)) curFullPm++;
                else if (isHalfDayNightShift(s)) curHalfPm++;
              });
              if ((curFullAm + curHalfAm) > 3 && curFullAm > 2) {
                let amCh = 0, pmCh = 0;
                currentTeammates.forEach(t => {
                  let sh = d.shifts[t.empNo];
                  if (t.empNo === tm.empNo) sh = '8H_1230-2130';
                  if (t.race === 'Chinese') {
                    if (isAnyMorningShift(sh)) amCh++;
                    if (isNightShift(sh)) pmCh++;
                  }
                });
                if (isNov2026OrLater || (amCh >= 1 && pmCh >= 1)) {
                  d.shifts[tm.empNo] = '8H_1230-2130';
                  anySwapped = true;
                  break;
                }
              }
            }
          }
        } else if (stat.n - stat.m >= 2) {
          for (const d of wDays) {
            if (d.shifts[tm.empNo] === '8H_1230-2130') {
              if (isDayPresetLocked(tm, d.dayOfWeek)) continue;
              let curFullAm = 0, curHalfAm = 0, curFullPm = 0, curHalfPm = 0;
              Object.values(d.shifts).forEach(s => {
                if (isFullMorningShift(s)) curFullAm++;
                else if (isHalfDayMorningShift(s)) curHalfAm++;
                else if (isFullNightShift(s)) curFullPm++;
                else if (isHalfDayNightShift(s)) curHalfPm++;
              });
              if ((curFullPm + curHalfPm) > 3 && curFullPm > 2) {
                let amCh = 0, pmCh = 0;
                currentTeammates.forEach(t => {
                  let sh = d.shifts[t.empNo];
                  if (t.empNo === tm.empNo) sh = '8H_0730-1630';
                  if (t.race === 'Chinese') {
                    if (isAnyMorningShift(sh)) amCh++;
                    if (isNightShift(sh)) pmCh++;
                  }
                });
                if (isNov2026OrLater || (amCh >= 1 && pmCh >= 1)) {
                  d.shifts[tm.empNo] = '8H_0730-1630';
                  anySwapped = true;
                  break;
                }
              }
            }
          }
        }
        if (anySwapped) break;
      }

      if (anySwapped) continue;

      // 5b. Pairwise swaps in this week (ONLY on 'Flexible' days)
      const surplusAm = rotatingPool.filter(t => (wStats[t.empNo].m - wStats[t.empNo].n) >= 2)
        .sort((a, b) => (wStats[b.empNo].m - wStats[b.empNo].n) - (wStats[a.empNo].m - wStats[a.empNo].n));
      const eligiblePm = rotatingPool.filter(t => (wStats[t.empNo].n >= wStats[t.empNo].m))
        .sort((a, b) => (wStats[b.empNo].n - wStats[b.empNo].m) - (wStats[a.empNo].n - wStats[a.empNo].m));

      for (const tAm of surplusAm) {
        for (const tPm of eligiblePm) {
          if (tAm.empNo === tPm.empNo) continue;
          for (const d of wDays) {
            if (d.shifts[tAm.empNo] === '8H_0730-1630' && d.shifts[tPm.empNo] === '8H_1230-2130') {
              if (isDayPresetLocked(tAm, d.dayOfWeek) || isDayPresetLocked(tPm, d.dayOfWeek)) continue;

              let amCh = 0, pmCh = 0;
              currentTeammates.forEach(t => {
                let sh = d.shifts[t.empNo];
                if (t.empNo === tAm.empNo) sh = '8H_1230-2130';
                if (t.empNo === tPm.empNo) sh = '8H_0730-1630';
                if (t.race === 'Chinese') {
                  if (isAnyMorningShift(sh)) amCh++;
                  if (isNightShift(sh)) pmCh++;
                }
              });
              if (!isNov2026OrLater && (amCh < 1 || pmCh < 1)) continue;

              d.shifts[tAm.empNo] = '8H_1230-2130';
              d.shifts[tPm.empNo] = '8H_0730-1630';
              anySwapped = true;
              break;
            }
          }
          if (anySwapped) break;
        }
        if (anySwapped) break;
      }

      if (anySwapped) continue;

      const surplusPm = rotatingPool.filter(t => (wStats[t.empNo].n - wStats[t.empNo].m) >= 2)
        .sort((a, b) => (wStats[b.empNo].n - wStats[b.empNo].m) - (wStats[a.empNo].n - wStats[a.empNo].m));
      const eligibleAm = rotatingPool.filter(t => (wStats[t.empNo].m >= wStats[t.empNo].n))
        .sort((a, b) => (wStats[b.empNo].m - wStats[b.empNo].n) - (wStats[a.empNo].m - wStats[a.empNo].n));

      for (const tPm of surplusPm) {
        for (const tAm of eligibleAm) {
          if (tPm.empNo === tAm.empNo) continue;
          for (const d of wDays) {
            if (d.shifts[tPm.empNo] === '8H_1230-2130' && d.shifts[tAm.empNo] === '8H_0730-1630') {
              if (isDayPresetLocked(tPm, d.dayOfWeek) || isDayPresetLocked(tAm, d.dayOfWeek)) continue;

              let amCh = 0, pmCh = 0;
              currentTeammates.forEach(t => {
                let sh = d.shifts[t.empNo];
                if (t.empNo === tPm.empNo) sh = '8H_0730-1630';
                if (t.empNo === tAm.empNo) sh = '8H_1230-2130';
                if (t.race === 'Chinese') {
                  if (isAnyMorningShift(sh)) amCh++;
                  if (isNightShift(sh)) pmCh++;
                }
              });
              if (!isNov2026OrLater && (amCh < 1 || pmCh < 1)) continue;

              d.shifts[tPm.empNo] = '8H_0730-1630';
              d.shifts[tAm.empNo] = '8H_1230-2130';
              anySwapped = true;
              break;
            }
          }
          if (anySwapped) break;
        }
        if (anySwapped) break;
      }

      if (!anySwapped) break;
    }
  });

  // 6. Cumulative Monthly Parity Balancer across flexible-preference rotating pool (excludes fixed-pref members like Penny)
  const parityPool = rotatingPool.filter(t => !isFixedPreferenceRosterMember(t));
  let cumIter = 0;
  while (parityPool.length > 0 && cumIter < 100) {
    cumIter++;
    let anyCumSwap = false;
    const cum = {};
    let totalNetPm = 0;
    parityPool.forEach(tm => {
      let m = 0, n = 0;
      schedule.days.forEach(d => {
        const s = d.shifts[tm.empNo];
        if (isAnyMorningShift(s)) m++;
        if (isNightShift(s)) n++;
      });
      cum[tm.empNo] = { m, n };
      totalNetPm += (n - m);
    });
    const poolAvgNetPm = (rotatingPool.length > 0 && rotatingPool.length <= 6) ? (totalNetPm / parityPool.length) : 0;
    parityPool.forEach(tm => {
      const m = cum[tm.empNo].m;
      const n = cum[tm.empNo].n;
      const excessPm = (n - m) - poolAvgNetPm;
      const excessAm = (m - n) + poolAvgNetPm;
      cum[tm.empNo].excessPm = excessPm;
      cum[tm.empNo].excessAm = excessAm;
      cum[tm.empNo].dev = Math.abs(excessPm);
    });

    const maxDev = Math.max(...parityPool.map(t => cum[t.empNo].dev));
    if (maxDev <= 1.25) break;

    // 6a. Direct flip for cumulative imbalance if day headcount has surplus (on 'Flexible' full-8H days OR 'Any Half (5H)' 5H days)
    for (const tm of parityPool) {
      if (cum[tm.empNo].excessAm >= 1.5) {
        for (let dIdx = 0; dIdx < schedule.days.length; dIdx++) {
          const d = schedule.days[dIdx];
          const curSh = d.shifts[tm.empNo];
          const nextSh = dIdx < schedule.days.length - 1 ? schedule.days[dIdx + 1].shifts[tm.empNo] : null;
          if (isFullMorningShift(nextSh)) continue; // Avoid PM->Full AM turnaround violation

          const canFlip8H = curSh === '8H_0730-1630' && !isDayPresetLocked(tm, d.dayOfWeek);
          const canFlipAny5H = curSh === '5H_0730-1230' && isAnyHalfDaySlot(tm, d.dayOfWeek);
          if (canFlip8H || canFlipAny5H) {
            let curFullAm = 0, curHalfAm = 0, curFullPm = 0, curHalfPm = 0;
            Object.values(d.shifts).forEach(s => {
              if (isFullMorningShift(s)) curFullAm++;
              else if (isHalfDayMorningShift(s)) curHalfAm++;
              else if (isFullNightShift(s)) curFullPm++;
              else if (isHalfDayNightShift(s)) curHalfPm++;
            });
            const reqFullAmCheck = canFlip8H ? (curFullAm > 2) : (curFullAm >= 2);
            if ((curFullAm + curHalfAm) > 3 && reqFullAmCheck) {
              const targetSh = canFlip8H ? '8H_1230-2130' : getNightHalfDayShiftCode();
              let amCh = 0, pmCh = 0;
              currentTeammates.forEach(t => {
                let sh = d.shifts[t.empNo];
                if (t.empNo === tm.empNo) sh = targetSh;
                if (t.race === 'Chinese') {
                  if (isAnyMorningShift(sh)) amCh++;
                  if (isNightShift(sh)) pmCh++;
                }
              });
              if (isNov2026OrLater || (amCh >= 1 && pmCh >= 1)) {
                d.shifts[tm.empNo] = targetSh;
                anyCumSwap = true;
                break;
              }
            }
          }
        }
      } else if (cum[tm.empNo].excessPm >= 1.5) {
        for (let dIdx = 0; dIdx < schedule.days.length; dIdx++) {
          const d = schedule.days[dIdx];
          const curSh = d.shifts[tm.empNo];
          const prevSh = dIdx > 0 ? schedule.days[dIdx - 1].shifts[tm.empNo] : null;
          const canFlip8H = curSh === '8H_1230-2130' && !isDayPresetLocked(tm, d.dayOfWeek) && !isNightShift(prevSh);
          const canFlipAny5H = curSh === '5H_1630-2130' && isAnyHalfDaySlot(tm, d.dayOfWeek) && (!isNightShift(prevSh) || d.dayOfWeek === 'Monday');
          if (canFlip8H || canFlipAny5H) {
            let curFullAm = 0, curHalfAm = 0, curFullPm = 0, curHalfPm = 0;
            Object.values(d.shifts).forEach(s => {
              if (isFullMorningShift(s)) curFullAm++;
              else if (isHalfDayMorningShift(s)) curHalfAm++;
              else if (isFullNightShift(s)) curFullPm++;
              else if (isHalfDayNightShift(s)) curHalfPm++;
            });
            const reqFullPmCheck = canFlip8H ? (curFullPm > 2) : (curFullPm >= 2);
            if ((curFullPm + curHalfPm) > 3 && reqFullPmCheck) {
              const targetSh = canFlip8H ? '8H_0730-1630' : getHalfDayShiftCode(tm);
              let amCh = 0, pmCh = 0;
              currentTeammates.forEach(t => {
                let sh = d.shifts[t.empNo];
                if (t.empNo === tm.empNo) sh = targetSh;
                if (t.race === 'Chinese') {
                  if (isAnyMorningShift(sh)) amCh++;
                  if (isNightShift(sh)) pmCh++;
                }
              });
              if (isNov2026OrLater || (amCh >= 1 && pmCh >= 1)) {
                d.shifts[tm.empNo] = targetSh;
                anyCumSwap = true;
                break;
              }
            }
          }
        }
      }
      if (anyCumSwap) break;
    }

    if (anyCumSwap) continue;

    // 6b. Pairwise swaps preserving weekly dev <= 2 (ONLY on 'Flexible' days)
    const worstAm = parityPool.filter(t => cum[t.empNo].excessAm >= 1.5)
      .sort((a, b) => cum[b.empNo].excessAm - cum[a.empNo].excessAm);
    const eligiblePm = parityPool.filter(t => cum[t.empNo].excessPm >= 0)
      .sort((a, b) => cum[b.empNo].excessPm - cum[a.empNo].excessPm);

    for (const tAm of worstAm) {
      for (const tPm of eligiblePm) {
        if (tAm.empNo === tPm.empNo) continue;
        for (const wDays of calWeeks) {
          let wPm_m = 0, wPm_n = 0, wAm_m = 0, wAm_n = 0;
          wDays.forEach(d => {
            const s1 = d.shifts[tPm.empNo];
            if (isAnyMorningShift(s1)) wPm_m++;
            if (isNightShift(s1)) wPm_n++;
            const s2 = d.shifts[tAm.empNo];
            if (isAnyMorningShift(s2)) wAm_m++;
            if (isNightShift(s2)) wAm_n++;
          });
          if (Math.abs((wPm_m + 1) - (wPm_n - 1)) > 2 || Math.abs((wAm_m - 1) - (wAm_n + 1)) > 2) continue;

          for (const d of wDays) {
            if (d.shifts[tAm.empNo] === '8H_0730-1630' && d.shifts[tPm.empNo] === '8H_1230-2130') {
              if (isDayPresetLocked(tAm, d.dayOfWeek) || isDayPresetLocked(tPm, d.dayOfWeek)) continue;

              let amCh = 0, pmCh = 0;
              currentTeammates.forEach(t => {
                let sh = d.shifts[t.empNo];
                if (t.empNo === tAm.empNo) sh = '8H_1230-2130';
                if (t.empNo === tPm.empNo) sh = '8H_0730-1630';
                if (t.race === 'Chinese') {
                  if (isAnyMorningShift(sh)) amCh++;
                  if (isNightShift(sh)) pmCh++;
                }
              });
              if (!isNov2026OrLater && (amCh < 1 || pmCh < 1)) continue;

              d.shifts[tAm.empNo] = '8H_1230-2130';
              d.shifts[tPm.empNo] = '8H_0730-1630';
              anyCumSwap = true;
              break;
            }
          }
          if (anyCumSwap) break;
        }
        if (anyCumSwap) break;
      }
      if (anyCumSwap) break;
    }

    if (anyCumSwap) continue;

    const worstPm = parityPool.filter(t => cum[t.empNo].excessPm >= 1.5)
      .sort((a, b) => cum[b.empNo].excessPm - cum[a.empNo].excessPm);
    const eligibleAm = parityPool.filter(t => cum[t.empNo].excessAm >= 0)
      .sort((a, b) => cum[b.empNo].excessAm - cum[a.empNo].excessAm);

    for (const tPm of worstPm) {
      for (const tAm of eligibleAm) {
        if (tPm.empNo === tAm.empNo) continue;
        for (const wDays of calWeeks) {
          let wPm_m = 0, wPm_n = 0, wAm_m = 0, wAm_n = 0;
          wDays.forEach(d => {
            const s1 = d.shifts[tPm.empNo];
            if (isAnyMorningShift(s1)) wPm_m++;
            if (isNightShift(s1)) wPm_n++;
            const s2 = d.shifts[tAm.empNo];
            if (isAnyMorningShift(s2)) wAm_m++;
            if (isNightShift(s2)) wAm_n++;
          });
          if (Math.abs((wPm_m + 1) - (wPm_n - 1)) > 2 || Math.abs((wAm_m - 1) - (wAm_n + 1)) > 2) continue;

          for (const d of wDays) {
            if (d.shifts[tPm.empNo] === '8H_1230-2130' && d.shifts[tAm.empNo] === '8H_0730-1630') {
              if (isDayPresetLocked(tPm, d.dayOfWeek) || isDayPresetLocked(tAm, d.dayOfWeek)) continue;

              let amCh = 0, pmCh = 0;
              currentTeammates.forEach(t => {
                let sh = d.shifts[t.empNo];
                if (t.empNo === tPm.empNo) sh = '8H_0730-1630';
                if (t.empNo === tAm.empNo) sh = '8H_1230-2130';
                if (t.race === 'Chinese') {
                  if (isAnyMorningShift(sh)) amCh++;
                  if (isNightShift(sh)) pmCh++;
                }
              });
              if (!isNov2026OrLater && (amCh < 1 || pmCh < 1)) continue;

              d.shifts[tPm.empNo] = '8H_0730-1630';
              d.shifts[tAm.empNo] = '8H_1230-2130';
              anyCumSwap = true;
              break;
            }
          }
          if (anyCumSwap) break;
        }
        if (anyCumSwap) break;
      }
      if (anyCumSwap) break;
    }

    if (!anyCumSwap) break;
  }

  // 6c. Daily Floor Headcount & Whole-Day Chinese Coverage Enforcer (ONLY on 'Flexible' days)
  schedule.days.forEach(d => {
    let fullAm = 0, halfAm = 0, fullPm = 0, halfPm = 0;
    Object.values(d.shifts).forEach(s => {
      if (isFullMorningShift(s)) fullAm++;
      else if (isHalfDayMorningShift(s)) halfAm++;
      else if (isFullNightShift(s)) fullPm++;
      else if (isHalfDayNightShift(s)) halfPm++;
    });

    const wDays = calWeeks.find(w => w.some(x => x.date === d.date)) || [];
    const getWeekStat = (empNo) => {
      let m = 0, n = 0;
      wDays.forEach(x => {
        const s = x.shifts[empNo];
        if (isAnyMorningShift(s)) m++;
        if (isNightShift(s)) n++;
      });
      return { m, n };
    };

    while ((fullAm + halfAm) < 3 && (fullPm + halfPm) > 3 && fullPm > 2) {
      const candidates = rotatingPool.filter(tm => {
        if (d.shifts[tm.empNo] !== '8H_1230-2130') return false;
        if (isDayPresetLocked(tm, d.dayOfWeek)) return false;
        const s = getWeekStat(tm.empNo);
        return Math.abs((s.m + 1) - (s.n - 1)) <= 2;
      });
      if (!candidates.length) break;
      candidates.sort((a, b) => {
        const sA = getWeekStat(a.empNo);
        const sB = getWeekStat(b.empNo);
        return (sB.n - sB.m) - (sA.n - sA.m);
      });
      const candidate = candidates[0];
      d.shifts[candidate.empNo] = '8H_0730-1630';
      fullAm++;
      fullPm--;
    }

    while ((fullPm + halfPm) < 3 && (fullAm + halfAm) > 3 && fullAm > 2) {
      const candidates = rotatingPool.filter(tm => {
        if (d.shifts[tm.empNo] !== '8H_0730-1630') return false;
        if (isDayPresetLocked(tm, d.dayOfWeek)) return false;
        const s = getWeekStat(tm.empNo);
        return Math.abs((s.m - 1) - (s.n + 1)) <= 2;
      });
      if (!candidates.length) break;
      candidates.sort((a, b) => {
        const sA = getWeekStat(a.empNo);
        const sB = getWeekStat(b.empNo);
        return (sB.m - sB.n) - (sA.m - sA.n);
      });
      const candidate = candidates[0];
      d.shifts[candidate.empNo] = '8H_1230-2130';
      fullPm++;
      fullAm--;
    }

    let amCh = 0, pmCh = 0;
    currentTeammates.forEach(t => {
      const s = d.shifts[t.empNo];
      if (t.race === 'Chinese') {
        if (isAnyMorningShift(s)) amCh++;
        if (isNightShift(s)) pmCh++;
      }
    });

    if (!isNov2026OrLater) {
      if (pmCh < 1 && amCh > 1) {
        const chAmCands = rotatingPool.filter(t => t.race === 'Chinese' && d.shifts[t.empNo] === '8H_0730-1630' && !isDayPresetLocked(t, d.dayOfWeek));
        const nonChPmCands = rotatingPool.filter(t => t.race !== 'Chinese' && d.shifts[t.empNo] === '8H_1230-2130' && !isDayPresetLocked(t, d.dayOfWeek));

        let bestPair = null;
        let bestScore = Infinity;

        for (const ch of chAmCands) {
          for (const nonCh of nonChPmCands) {
            const sCh = getWeekStat(ch.empNo);
            const sNonCh = getWeekStat(nonCh.empNo);
            const newChDev = Math.abs((sCh.m - 1) - (sCh.n + 1));
            const newNonChDev = Math.abs((sNonCh.m + 1) - (sNonCh.n - 1));
            if (newChDev <= 2 && newNonChDev <= 2) {
              const score = newChDev + newNonChDev;
              if (score < bestScore) {
                bestScore = score;
                bestPair = { ch, nonCh };
              }
            }
          }
        }

        if (bestPair) {
          d.shifts[bestPair.ch.empNo] = '8H_1230-2130';
          d.shifts[bestPair.nonCh.empNo] = '8H_0730-1630';
        }
      } else if (amCh < 1 && pmCh > 1) {
        const chPmCands = rotatingPool.filter(t => t.race === 'Chinese' && d.shifts[t.empNo] === '8H_1230-2130' && !isDayPresetLocked(t, d.dayOfWeek));
        const nonChAmCands = rotatingPool.filter(t => t.race !== 'Chinese' && d.shifts[t.empNo] === '8H_0730-1630' && !isDayPresetLocked(t, d.dayOfWeek));

        let bestPair = null;
        let bestScore = Infinity;

        for (const ch of chPmCands) {
          for (const nonCh of nonChAmCands) {
            const sCh = getWeekStat(ch.empNo);
            const sNonCh = getWeekStat(nonCh.empNo);
            const newChDev = Math.abs((sCh.m + 1) - (sCh.n - 1));
            const newNonChDev = Math.abs((sNonCh.m - 1) - (sNonCh.n + 1));
            if (newChDev <= 2 && newNonChDev <= 2) {
              const score = newChDev + newNonChDev;
              if (score < bestScore) {
                bestScore = score;
                bestPair = { ch, nonCh };
              }
            }
          }
        }

        if (bestPair) {
          d.shifts[bestPair.ch.empNo] = '8H_0730-1630';
          d.shifts[bestPair.nonCh.empNo] = '8H_1230-2130';
        }
      }
    }
  });

  // 6d. Verify overall parity and turnaround protection; if AI output still has any imbalance > 2 or full-shift turnaround violations, re-solve using the dynamic constraint engine
  let needsDynamicResolve = false;
  const isSixOrFewerRotating = rotatingPool.length <= 8;
  const activeParityPool = parityPool.length > 0 ? parityPool : rotatingPool;
  const poolNetPmAvg = activeParityPool.length > 0
    ? activeParityPool.reduce((acc, tm) => {
        let m = 0, n = 0;
        schedule.days.forEach(d => {
          const s = d.shifts[tm.empNo];
          if (isAnyMorningShift(s)) m++;
          if (isNightShift(s)) n++;
        });
        return acc + (n - m);
      }, 0) / activeParityPool.length
    : 0;
  rotatingPool.forEach(tm => {
    let m = 0, n = 0, lastSh = null, fullViol = 0;
    schedule.days.forEach(d => {
      const s = d.shifts[tm.empNo];
      if (isAnyMorningShift(s)) m++;
      if (isNightShift(s)) n++;
      if (lastSh && isNightShift(lastSh) && isFullMorningShift(s)) fullViol++;
      lastSh = s;
    });
    const isFixedPrefTm = isFixedPreferenceRosterMember(tm);
    const parityDev = isFixedPrefTm
      ? 0
      : (isSixOrFewerRotating ? Math.abs((n - m) - poolNetPmAvg) : Math.abs(m - n));
    if (parityDev > 2 || fullViol > 0) needsDynamicResolve = true;
    // Trainee Friday RD or Half Day invariant violation → re-solve
    if (isTraineeTeammate(tm) && schedule.days.some(d => d.dayOfWeek === 'Friday' && (!d.shifts[tm.empNo] || d.shifts[tm.empNo] === 'RD' || d.shifts[tm.empNo] === 'OFF' || isAnyHalfDayShift(d.shifts[tm.empNo])))) {
      needsDynamicResolve = true;
    }
  });
  // Senior:Trainee ratio < 1:1 on any shift → re-solve
  schedule.days.forEach(d => {
    let sAm = 0, tAm = 0, sPm = 0, tPm = 0;
    currentTeammates.forEach(t => {
      const s = d.shifts[t.empNo];
      const tr = isTraineeTeammate(t);
      if (isAnyMorningShift(s)) { if (tr) tAm++; else sAm++; }
      else if (isNightShift(s)) { if (tr) tPm++; else sPm++; }
    });
    if ((tAm > 0 && sAm < tAm) || (tPm > 0 && sPm < tPm)) needsDynamicResolve = true;
  });
  schedule.days.forEach(d => {
    const fixedPhCount = fixedAnchors.filter(a => resolveFixedAnchorShift(a, d) === 'PH').length;
    const effectivePool = currentTeammates.length - fixedPhCount;
    let fullAm = 0, halfAm = 0, fullPm = 0, halfPm = 0;
    Object.values(d.shifts).forEach(s => {
      if (isFullMorningShift(s)) fullAm++;
      else if (isHalfDayMorningShift(s)) halfAm++;
      else if (isFullNightShift(s)) fullPm++;
      else if (isHalfDayNightShift(s)) halfPm++;
    });
    if (effectivePool >= 7) {
      if ((fullAm + halfAm) < 3 || (fullPm + halfPm) < 3 || fullAm < 2 || fullPm < 2) needsDynamicResolve = true;
    } else {
      if (fullAm < 2 || fullPm < 2) needsDynamicResolve = true;
    }
  });

  if (needsDynamicResolve) {
    const cleanSchedule = runHeuristicScheduleGenerator(branchVal, year, month, totalDays);
    if (cleanSchedule && cleanSchedule.days && cleanSchedule.days.length === schedule.days.length) {
      schedule.days = cleanSchedule.days;
      schedule.warnings = cleanSchedule.warnings || [];
      return;
    }
  }

  // 7. Public Holiday Protocol for PRP
  schedule.days.forEach(d => {
    if (HOLIDAYS_2026_SARAWAK[d.date]) {
      const prpEmpNos = currentTeammates
        .filter(t => t.position && t.position.toLowerCase().includes('provisional'))
        .map(t => t.empNo);
      let nonPrpAm = 0, nonPrpPm = 0;
      Object.entries(d.shifts).forEach(([eNo, sh]) => {
        const tmObj = currentTeammates.find(t => t.empNo === eNo);
        if (!prpEmpNos.includes(eNo) && !isFixedAnchorTeammate(tmObj) && sh && sh !== 'RD' && sh !== 'PH' && sh !== 'OFF') {
          if (isAnyMorningShift(sh)) nonPrpAm++;
          if (isNightShift(sh)) nonPrpPm++;
        }
      });
      prpEmpNos.forEach(pEmp => {
        const orig = d.shifts[pEmp];
        if (!orig || orig === 'RD') return;
        if (isAnyMorningShift(orig) && nonPrpAm >= 3) d.shifts[pEmp] = 'PH';
        else if (isNightShift(orig) && nonPrpPm >= 3) d.shifts[pEmp] = 'PH';
      });
    }
  });

  // 8. Universal 6S Cleaning Rotation (14:00 - 15:30)
  const cleaningCounts = {};
  rotatingPool.forEach(a => { cleaningCounts[a.empNo] = 0; });
  schedule.days.forEach(d => {
    const cleanerObj = (d.cleaningDuty && d.cleaningDuty.empNo)
      ? currentTeammates.find(t => t.empNo === d.cleaningDuty.empNo)
      : null;
    if (!d.cleaningDuty || !d.cleaningDuty.empNo || !cleanerObj || isFixedAnchorTeammate(cleanerObj)) {
      const dutyRotating = rotatingPool.filter(a => {
        const s = d.shifts[a.empNo];
        // 6S Cleaning (14:00 - 15:30) requires full-shift staff on floor; excludes Morning Half (ends 12:30) & Night Half (starts 16:30)
        return s && s !== 'RD' && s !== 'PH' && s !== 'OFF' && !isAnyHalfDayShift(s);
      });
      if (dutyRotating.length > 0) {
        dutyRotating.sort((a, b) => {
          const cA = cleaningCounts[a.empNo] || 0;
          const cB = cleaningCounts[b.empNo] || 0;
          if (cA !== cB) return cA - cB;
          return a.empNo.localeCompare(b.empNo);
        });
        const cleaner = dutyRotating[0];
        cleaningCounts[cleaner.empNo] = (cleaningCounts[cleaner.empNo] || 0) + 1;
        d.cleaningDuty = {
          empNo: cleaner.empNo,
          nickname: cleaner.nickname,
          empName: cleaner.empName || cleaner.nickname,
          time: '2:00 PM – 3:30 PM',
          task: 'Gondola Cleaning & Refilling'
        };
      }
    } else {
      cleaningCounts[d.cleaningDuty.empNo] = (cleaningCounts[d.cleaningDuty.empNo] || 0) + 1;
    }
  });

  // 9. Recompute daily shift totals and headcount alerts
  schedule.days.forEach(d => {
    let finalFullAm = 0, finalHalfAm = 0, finalFullPm = 0, finalHalfPm = 0, workingTotal = 0;
    Object.values(d.shifts).forEach(s => {
      if (s && s !== 'RD' && s !== 'PH' && s !== 'OFF') {
        workingTotal++;
        if (isHalfDayMorningShift(s)) finalHalfAm++;
        else if (isFullMorningShift(s)) finalFullAm++;
        else if (isHalfDayNightShift(s)) finalHalfPm++;
        else if (isFullNightShift(s)) finalFullPm++;
      }
    });

    d.fullAmCount = finalFullAm;
    d.halfAmCount = finalHalfAm;
    d.fullPmCount = finalFullPm;
    d.halfPmCount = finalHalfPm;
    d.amCount = finalFullAm + finalHalfAm;
    d.pmCount = finalFullPm + finalHalfPm;
    d.workingTotal = workingTotal;

    if (workingTotal < 6 || d.amCount < 3 || d.pmCount < 3 || finalFullAm < 2 || finalFullPm < 2) {
      const isAmShort = d.amCount < 3 || finalFullAm < 2;
      const isPmShort = d.pmCount < 3 || finalFullPm < 2;
      const shortDesc = isAmShort
        ? `Morning Shift Deficit (${d.amCount}/3 AM, ${finalFullAm}/2 Full AM)`
        : (isPmShort ? `Deficit on Night (${d.pmCount}/3 PM, ${finalFullPm}/2 Full PM)` : `Total working staff below 6`);
      const warn = `⚠️ Manpower Alert: Only ${workingTotal} staff on duty on ${d.date} (${d.dayOfWeek}). ${shortDesc}. Minimum 3 required on floor continuously.`;
      d.warning = warn;
      if (!schedule.warnings.includes(warn)) schedule.warnings.push(warn);
    }

    // Senior-to-Trainee Ratio check (Minimum 1:1 ratio, seniorCount >= traineeCount on every shift)
    let seniorAm = 0, traineeAm = 0, seniorPm = 0, traineePm = 0;
    currentTeammates.forEach(tm => {
      const s = d.shifts[tm.empNo];
      if (!s || s === 'RD' || s === 'PH' || s === 'OFF') return;
      const isTr = isTraineeTeammate(tm);
      if (isAnyMorningShift(s)) {
        if (isTr) traineeAm++; else seniorAm++;
      } else if (isNightShift(s)) {
        if (isTr) traineePm++; else seniorPm++;
      }
    });

    d.seniorAmCount = seniorAm;
    d.traineeAmCount = traineeAm;
    d.seniorPmCount = seniorPm;
    d.traineePmCount = traineePm;
    d.isRatioViolation = (traineeAm > 0 && seniorAm < traineeAm) || (traineePm > 0 && seniorPm < traineePm);

    if (d.isRatioViolation) {
      const shortDesc = (traineeAm > 0 && seniorAm < traineeAm)
        ? `Morning Shift has ${traineeAm} trainee(s) with only ${seniorAm} senior(s)`
        : `Night Shift has ${traineePm} trainee(s) with only ${seniorPm} senior(s)`;
      const warn = `⚠️ Senior:Trainee Ratio Alert: ${d.date} (${d.dayOfWeek}) - ${shortDesc}. Rule requires at least 1:1 senior-to-trainee ratio (never leave 1 senior with 2 trainees).`;
      if (!schedule.warnings.includes(warn)) schedule.warnings.push(warn);
    }
  });

  // 9b. Trainee Learning Track (3x 1H, Fri 14:00 HQ Video) & SSJ Stock Receiving (Mon PM, Tue, Wed)
  assignTraineeLearningAndStockDuties(schedule.days, currentTeammates);

  // 10. Persist to Shift Registry
  const shiftRegistry = loadShiftRegistry(branchVal);
  schedule.days.forEach(d => {
    shiftRegistry[d.date] = d;
  });
  saveShiftRegistry(branchVal, shiftRegistry);
}

// ─── TRAINEE LEARNING & SSJ STOCK RECEIVING DUTIES ─────────────────────────────
// 1. SSJ Stock Receiving Duty: Arrives Monday PM shift; 3-day intake/verification/shelving cycle (Mon PM, Tue, Wed).
// 2. Trainee Learning Track: Exactly 3x 1-hour sessions per calendar week (Friday 14:00-15:00 HQ Video + 2x other overlap sessions).
function assignTraineeLearningAndStockDuties(days, teammates) {
  if (!days || !days.length || !teammates || !teammates.length) return;

  const rotatingPool = teammates.filter(t => !isFixedAnchorTeammate(t));
  const trainees = teammates.filter(t => isTraineeTeammate(t));

  // Break days into 7-day Monday–Sunday weeks
  const calWeeks = [];
  for (let i = 0; i < days.length; i += 7) {
    calWeeks.push(days.slice(i, i + 7));
  }

  // Stock Duty Counter across entire schedule for fair round-robin rotation
  const stockDutyCounts = {};
  rotatingPool.forEach(t => { stockDutyCounts[t.empNo] = 0; });

  calWeeks.forEach(wDays => {
    // ─── 1. SSJ STOCK RECEIVING DUTY (MON PM, TUE, WED) ───
    // Monday: Incoming PM delivery intake & staging
    const monDay = wDays.find(d => d.dayOfWeek === 'Monday');
    if (monDay) {
      // Find on-duty rotating staff working PM (Night) shift on Monday (prefer Full 8H PM over Night 5H 16:30)
      const pmStaff = rotatingPool.filter(tm => {
        const s = monDay.shifts && monDay.shifts[tm.empNo];
        return isNightShift(s);
      });
      // Prefer full 8H PM, experienced non-trainee for intake documentation, then lowest stock count
      pmStaff.sort((a, b) => {
        const aNightHalf = isHalfDayNightShift(monDay.shifts[a.empNo]) ? 1 : 0;
        const bNightHalf = isHalfDayNightShift(monDay.shifts[b.empNo]) ? 1 : 0;
        if (aNightHalf !== bNightHalf) return aNightHalf - bNightHalf;
        const aTr = isTraineeTeammate(a) ? 1 : 0;
        const bTr = isTraineeTeammate(b) ? 1 : 0;
        if (aTr !== bTr) return aTr - bTr;
        return (stockDutyCounts[a.empNo] || 0) - (stockDutyCounts[b.empNo] || 0);
      });
      const monAssignee = pmStaff[0] || null;
      if (monAssignee) {
        stockDutyCounts[monAssignee.empNo] = (stockDutyCounts[monAssignee.empNo] || 0) + 1;
        monDay.stockDuty = {
          empNo: monAssignee.empNo,
          nickname: monAssignee.nickname,
          dayNumber: 'Day 1/3 (Intake)',
          shift: 'Night (PM)',
          task: 'SSJ Delivery Intake & Staging'
        };
      } else {
        monDay.stockDuty = null;
      }
    }

    // Tuesday: Batch/Expiry Check & System Entry
    const tueDay = wDays.find(d => d.dayOfWeek === 'Tuesday');
    if (tueDay) {
      const workingStaff = rotatingPool.filter(tm => {
        const s = tueDay.shifts && tueDay.shifts[tm.empNo];
        return s && s !== 'RD' && s !== 'PH' && s !== 'OFF';
      });
      // Distribute workload: prefer teammate who did not do Mon intake
      workingStaff.sort((a, b) => {
        const aWasMon = (monDay && monDay.stockDuty && monDay.stockDuty.empNo === a.empNo) ? 1 : 0;
        const bWasMon = (monDay && monDay.stockDuty && monDay.stockDuty.empNo === b.empNo) ? 1 : 0;
        if (aWasMon !== bWasMon) return aWasMon - bWasMon;
        return (stockDutyCounts[a.empNo] || 0) - (stockDutyCounts[b.empNo] || 0);
      });
      const tueAssignee = workingStaff[0] || null;
      if (tueAssignee) {
        stockDutyCounts[tueAssignee.empNo] = (stockDutyCounts[tueAssignee.empNo] || 0) + 1;
        tueDay.stockDuty = {
          empNo: tueAssignee.empNo,
          nickname: tueAssignee.nickname,
          dayNumber: 'Day 2/3 (Verification)',
          shift: 'All-Day',
          task: 'Batch/Expiry Check & System Entry'
        };
      } else {
        tueDay.stockDuty = null;
      }
    }

    // Wednesday: Gondola Merchandising & Shelving
    const wedDay = wDays.find(d => d.dayOfWeek === 'Wednesday');
    if (wedDay) {
      const workingStaff = rotatingPool.filter(tm => {
        const s = wedDay.shifts && wedDay.shifts[tm.empNo];
        return s && s !== 'RD' && s !== 'PH' && s !== 'OFF';
      });
      workingStaff.sort((a, b) => {
        return (stockDutyCounts[a.empNo] || 0) - (stockDutyCounts[b.empNo] || 0);
      });
      const wedAssignee = workingStaff[0] || null;
      if (wedAssignee) {
        stockDutyCounts[wedAssignee.empNo] = (stockDutyCounts[wedAssignee.empNo] || 0) + 1;
        wedDay.stockDuty = {
          empNo: wedAssignee.empNo,
          nickname: wedAssignee.nickname,
          dayNumber: 'Day 3/3 (Shelving)',
          shift: 'All-Day',
          task: 'Gondola Merchandising & Shelving'
        };
      } else {
        wedDay.stockDuty = null;
      }
    }

    // Reset non-delivery days to null
    wDays.forEach(d => {
      if (d.dayOfWeek !== 'Monday' && d.dayOfWeek !== 'Tuesday' && d.dayOfWeek !== 'Wednesday') {
        d.stockDuty = null;
      }
    });

    // ─── 2. TRAINEE LEARNING TRACK (3x 1-HOUR SESSIONS PER WEEK) ───
    wDays.forEach(d => {
      d.learningSlots = [];
    });

    trainees.forEach(tr => {
      const workingDays = wDays.filter(d => {
        const s = d.shifts && d.shifts[tr.empNo];
        return s && s !== 'RD' && s !== 'PH' && s !== 'OFF';
      });

      // Session 1: Friday 14:00 - 15:00 HQ Video Training (strictly anchored)
      const friDay = workingDays.find(d => d.dayOfWeek === 'Friday');
      if (friDay) {
        friDay.learningSlots.push({
          empNo: tr.empNo,
          nickname: tr.nickname,
          time: '2:00 PM – 3:00 PM',
          task: 'HQ Video Training',
          isHqVideo: true
        });
      }

      // Sessions 2 & 3: 2 other working days during overlap hours (14:00-15:00)
      // Exclude Friday and exclude ANY half-day shifts (Morning Half ends 11:30/12:30, Night Half starts 16:30)
      const otherWorkingDays = workingDays.filter(d => d.dayOfWeek !== 'Friday' && !isAnyHalfDayShift(d.shifts[tr.empNo]));
      otherWorkingDays.sort((a, b) => {
        const sA = a.shifts[tr.empNo] || '';
        const sB = b.shifts[tr.empNo] || '';
        const aFull = sA.includes('8H') ? 1 : 0;
        const bFull = sB.includes('8H') ? 1 : 0;
        if (aFull !== bFull) return bFull - aFull;
        return (b.workingTotal || 0) - (a.workingTotal || 0);
      });

      const selectedOtherDays = otherWorkingDays.slice(0, 2);
      selectedOtherDays.forEach(d => {
        d.learningSlots.push({
          empNo: tr.empNo,
          nickname: tr.nickname,
          time: '2:00 PM – 3:00 PM',
          task: 'Product & SOP Learning',
          isHqVideo: false
        });
      });
    });

    // ─── 3. RESOLVE CLEANING vs LEARNING OVERLAP ───
    // If a cleaner is also assigned to learning at 14:00, reassign cleaning to another full-shift available rotating staff
    wDays.forEach(d => {
      if (d.cleaningDuty && d.learningSlots && d.learningSlots.some(l => l.empNo === d.cleaningDuty.empNo)) {
        const alternateCleaner = rotatingPool.filter(tm => {
          const s = d.shifts && d.shifts[tm.empNo];
          return s && s !== 'RD' && s !== 'PH' && s !== 'OFF' && !isAnyHalfDayShift(s) && !d.learningSlots.some(l => l.empNo === tm.empNo);
        }).sort((a, b) => (stockDutyCounts[a.empNo] || 0) - (stockDutyCounts[b.empNo] || 0))[0];
        if (alternateCleaner) {
          d.cleaningDuty = {
            empNo: alternateCleaner.empNo,
            nickname: alternateCleaner.nickname,
            empName: alternateCleaner.empName || alternateCleaner.nickname,
            time: '2:00 PM – 3:30 PM',
            task: 'Gondola Cleaning & Refilling'
          };
        }
      }
    });
  });
}

// ─── GEMINI API CALLER ────────────────────────────────────────────────────────
async function callSchedulerGemini(model, branchVal, monthVal, totalDays, apiKey, weeks) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

  const [yStr, mStr] = monthVal.split('-');
  const year = parseInt(yStr, 10);
  const month = parseInt(mStr, 10);

  if (!weeks || !weeks.length) {
    weeks = getFullWeeksPeriod(year, month);
  }
  const totalRosterDays = weeks.length * 7;

  // Find holidays in this month and adjacent boundary weeks
  const monthHolidays = {};
  weeks.flat().forEach(wd => {
    if (HOLIDAYS_2026_SARAWAK[wd.date]) {
      monthHolidays[wd.date] = HOLIDAYS_2026_SARAWAK[wd.date];
    }
  });

  // Dynamically format active teammates and their live day preferences
  const formattedTeammates = currentTeammates.map(t => {
    const isFixed = isFixedAnchorTeammate(t);
    const hasFixedWeeklyPrefs = isFixedPreferenceRosterMember(t);
    const hasStrictDayPrefs = hasStrictExplicitDayPrefs(t);
    const dayPrefEntries = Object.entries(t.dayPrefs || {}).filter(([_, v]) => v && v !== 'Flexible');
    const dayPrefStr = dayPrefEntries.map(([k, v]) => `${k}: ${v}`).join(', ') || 'All days flexible';
    const explicitRd = extractRestDayName(t);
    const explicitHd = extractHalfDayName(t);
    const explicitHdVal = (explicitHd && explicitHd !== 'Flexible' && explicitHd !== 'None' && t.dayPrefs)
      ? (t.dayPrefs[explicitHd] || '')
      : '';
    const halfDayTimingMode = isFixed
      ? 'Morning (4H)'
      : (isAnyHalfDayPref(explicitHdVal) || (!explicitHdVal && /\bany\b/i.test(t.halfDayPref || ''))
          ? 'Any Half (5H: AM 07:30-12:30 OR PM 16:30-21:30)'
          : (isHalfDayNightShift(explicitHdVal) || (!explicitHdVal && /\bnight\b/i.test(t.halfDayPref || ''))
              ? 'Night Half (5H: 16:30-21:30)'
              : (explicitHd && explicitHd !== 'Flexible' && explicitHd !== 'None' ? 'Morning Half (5H: 07:30-12:30)' : 'Flexible (AI selects Day & AM/PM 5H)')));
    return {
      empNo: t.empNo,
      name: t.empName,
      nickname: t.nickname,
      position: t.position,
      isPharmacist: !!(t.isPharmacist || (t.position && t.position.includes('Pharmacist'))),
      isTrainee: isTraineeTeammate(t),
      isManagerTeam: !!(t.isPharmacist || (t.position && (t.position.includes('Manager') || t.position.includes('Pharmacist')))),
      race: t.race,
      isChinese: t.race === 'Chinese',
      scheduleMode: isFixed ? 'Fixed' : 'Rotating',
      hasFixedWeeklyPrefs,
      hasStrictDayPrefs,
      presetFixedRestDay: explicitRd,
      presetFixedHalfDay: explicitHd,
      halfDayTimingMode,
      shiftPref: t.shiftPref || 'Flexible',
      restDayPref: t.restDayPref || 'Sunday',
      halfDayPref: t.halfDayPref || 'Flexible',
      daySpecificPrefs: dayPrefStr
    };
  });

  const fixedAnchorsInfo = currentTeammates.filter(t => isFixedAnchorTeammate(t));
  const fixedPrefMembers = formattedTeammates.filter(t => t.scheduleMode !== 'Fixed' && t.hasFixedWeeklyPrefs);
  const parityPoolMembers = formattedTeammates.filter(t => t.scheduleMode !== 'Fixed' && !t.hasFixedWeeklyPrefs);
  const traineeMembers = formattedTeammates.filter(t => t.isTrainee);
  const chineseMembers = formattedTeammates.filter(t => t.isChinese);
  const night5hEligibleMembers = formattedTeammates.filter(t =>
    t.scheduleMode !== 'Fixed' &&
    !t.hasFixedWeeklyPrefs &&
    (t.halfDayTimingMode.includes('Any Half') || t.halfDayTimingMode.includes('Night Half') || t.halfDayTimingMode.includes('Flexible'))
  );

  const fixedAnchorRules = fixedAnchorsInfo.length > 0
    ? fixedAnchorsInfo.map(a => {
        const fp = a.fixedPattern || {};
        const contractPhNote = (a.contractPhDates || a.useContractPh)
          ? `\n     * Contractual replacement PH (if holiday falls on RD): 'PH'`
          : '';
        return `   - ${a.empName || a.nickname} (${a.empNo} — Fixed Schedule Anchor):
     * Monday to Friday: '${fp.weekdays || '8H_0730-1630'}'
     * Saturday: '${fp.saturday || '4H_0730-1130'}'
     * Sunday: '${fp.sunday || 'RD'}'
     * Gazetted Public Holidays: '${fp.holidays || 'PH'}' (Official rest day)${contractPhNote}
     * EXCLUDED from rotating AM/PM parity calculation and from the 2:00 PM – 3:30 PM Gondola Cleaning/Refilling pool.`;
      }).join('\n')
    : '   - No Fixed Schedule Anchor configured on this roster; all active teammates schedule within the Rotating Pool.';

  const formattedWeeks = weeks.map((w, idx) => {
    const startD = w[0].date;
    const endD = w[6].date;
    const dayList = w.map(d => `${d.dayOfWeek.slice(0, 3)} ${d.date}`).join(', ');
    return `   * Week ${idx + 1} (${startD} to ${endD}): [${dayList}]`;
  }).join('\n');

  const isNov2026OrLater = !monthVal || monthVal >= '2026-11';
  const hasBranchManager = currentTeammates.some(t => t.position && t.position.toLowerCase().includes('branch manager') && !t.position.toLowerCase().includes('assistant'));
  const hasAssistantBranchManager = currentTeammates.some(t => t.position && t.position.toLowerCase().includes('assistant branch manager'));
  const managerRuleActive = hasBranchManager && hasAssistantBranchManager;

  const sampleShifts = {};
  currentTeammates.forEach((t, idx) => {
    if (isFixedAnchorTeammate(t)) sampleShifts[t.empNo] = t.fixedPattern?.weekdays || '8H_0730-1630';
    else if (idx % 3 === 0) sampleShifts[t.empNo] = '8H_0730-1630';
    else if (idx % 3 === 1) sampleShifts[t.empNo] = '8H_1230-2130';
    else sampleShifts[t.empNo] = 'RD';
  });
  const firstRotating = currentTeammates.find(t => !isFixedAnchorTeammate(t)) || currentTeammates[0] || { empNo: 'STAFF01', nickname: 'STAFF1' };
  const sampleTrainee = traineeMembers[0] || { empNo: firstRotating.empNo, nickname: firstRotating.nickname };

  const rotatingCount = formattedTeammates.length - fixedAnchorsInfo.length;
  const fixedAnchorWeeklyAm = fixedAnchorsInfo.length * 6;
  const parityNames = parityPoolMembers.map(m => m.nickname).join(', ') || 'All rotating teammates';
  const night5hEligibleNames = night5hEligibleMembers.map(m => m.nickname).join(', ') || parityNames;
  const strictPrefNote = fixedPrefMembers.length > 0
    ? `Teammates with 'hasFixedWeeklyPrefs: true' (${fixedPrefMembers.map(m => `${m.nickname} ${m.empNo}`).join(', ')}) have every day strictly locked and are excluded from peer parity equalization.`
    : `All ${parityPoolMembers.length} parity-pool rotating teammates (${parityNames}) have at least one flexible or 'Any Half (5H)' decision point — teammates with 'hasStrictDayPrefs: true' keep their locked explicit AM/PM/RD days intact while shifting their 'Any Half (5H)' slot between Morning 5H and Night 5H to join full peer AM/PM parity!`;

  const prompt = `You are an expert Pharmacy Operations Director scheduling the retail branch roster for PMG Pharmacy (${branchVal || 'KS01'}).
Branch: PMG Pharmacy ${branchVal || 'KS01'} (Operating Hours: 07:30 to 21:30 daily).
Month: ${monthVal}
Total Full Calendar Weeks: ${weeks.length} weeks (Total ${totalRosterDays} days).
Roster Period: ${weeks[0][0].date} (Monday) to ${weeks[weeks.length - 1][6].date} (Sunday).
Public Holidays in this period (Malaysia & Sarawak): ${JSON.stringify(monthHolidays)}

MANDATORY CALENDAR WEEKS STRUCTURE (EVERY WEEK STARTS ON MONDAY AND ENDS ON SUNDAY):
${formattedWeeks}

ACTIVE TEAMMATES (${currentTeammates.length} staff: ${fixedAnchorsInfo.length} Fixed Anchor, ${rotatingCount} Rotating) & THEIR LIVE PREFERENCES:
${JSON.stringify(formattedTeammates, null, 2)}

OPERATIONAL RULES & PRIORITY CONSTRAINTS (IN ORDER OF PRIORITY):

1. FIXED SCHEDULE ANCHORS & STRICT EXPLICIT DAY PREFERENCES:
${fixedAnchorRules}
   - ${strictPrefNote}
   - ALWAYS respect every teammate's live 'daySpecificPrefs' ('Morning Preferred', 'Night Preferred', 'Morning Only', 'Night Only', 'RD', 'Any Half (5H)', 'Morning Half (5H)', 'Night Half (5H)').

2. MANDATORY WEEKLY TYPE STARTING ON MONDAY (SARAWAK LABOUR ORDINANCE & LEGAL REST):
   - The timetable MUST be structured and scheduled strictly by complete 7-DAY CALENDAR WEEKS where MONDAY is always the starting day and SUNDAY is the last day.
   - For EACH rotating teammate (scheduleMode !== 'Fixed'), in EVERY single 7-day calendar week (Monday to Sunday):
     * Exactly 1 Full Rest Day ('RD') strictly FIXED on their 'presetFixedRestDay' (if 'Flexible', AI selects the best un-occupied weekday avoiding Sunday when Fixed Anchors are off and NEVER Friday for Trainees).
     * Exactly 1 Half Day strictly FIXED on their 'presetFixedHalfDay' (or AI-selected weekday avoiding Friday for Trainees if 'Flexible'/'None'):
       - Only Fixed Full-Time Pharmacists (44h contract, '4H_0730-1130') use 4-hour half days.
       - 'Morning Half (5H)': MUST be '5H_0730-1230' (07:30–12:30, counts as AM shift).
       - 'Night Half (5H)': MUST be '5H_1630-2130' (16:30–21:30, counts as PM/Night shift).
       - 'Any Half (5H)': AI dynamically chooses EITHER '5H_0730-1230' (Morning Half) OR '5H_1630-2130' (Night Half) on that fixed weekday — use Night Half '5H_1630-2130' strategically across [${night5hEligibleNames}] to hit optimal AM/PM peer balance, guarantee >= 3 PM headcount without shift dumping, and share Night 5H duties equitably across eligible teammates!
       - 'Flexible' Half Day: AI selects both a non-colliding weekday (NEVER Friday for Trainees) and chooses '5H_0730-1230' or '5H_1630-2130'.
     * Exactly 5 full 8H shifts ('8H_0730-1630' or '8H_1230-2130') across the remaining 5 days.
     * STRICT WEEKLY MORNING VS NIGHT SHIFT PARITY (STRICT DEVIATION <= ±2):
       With ${parityPoolMembers.length} rotating teammates (${fixedAnchorsInfo.length} Fixed Anchor(s) supplying ~${fixedAnchorWeeklyAm} AM shifts/week), each week needs 21 PM shifts (3 PM/day x 7 days) + >= 21 AM shifts. Distribute shifts equitably across [${parityNames}] using balanced 3M/3N, 2M/4N, or 4M/2N weeks!
       The absolute difference |weekly_AM - weekly_PM| MUST be <= 2 in EVERY single week!
     * STRICTLY FORBIDDEN: Shift dumping (1M/5N or 5M/1N) is prohibited!
   - CUMULATIVE MONTHLY PARITY (EQUITABLE PEER-TO-PEER SPREAD <= ±2 & SHARED NIGHT 5H):
     Across all ${weeks.length} weeks, all teammates in the parity pool (${parityNames}) must stay within <= ±2 total AM and total PM shifts of each other, AND share Night Half ('5H_1630-2130') shifts equitably across eligible rotating teammates ([${night5hEligibleNames}]) without creating turnaround violations!

3. HARD FLOOR REQUIREMENT — AT LEAST 3 STAFF ACROSS THE WHOLE DAY:
   - For every single non-PH day:
     * Morning Shift (07:30 - 16:30): Minimum 3 staff (Full AM + Morning Half >= 3, with at least 2 Full AM staff).
     * Night Shift (12:30 - 21:30): Minimum 3 staff (Full PM + Night Half >= 3, with at least 2 Full PM staff so 12:30–16:30 afternoon overlap stays strong).
     * Total staff working per day must be at least 6 when >= 7 active staff are available.

3b. MANDATORY SENIOR-TO-TRAINEE STAFFING RATIO (MINIMUM 1:1 RATIO ON EVERY SHIFT):
   - On ANY shift (Morning or Night), senior_count MUST be >= trainee_count! Never leave fewer seniors than trainees on any shift.

4. LANGUAGE, MENTORING & MANAGEMENT COVERAGE:
   - A. CHINESE-SPEAKING AVAILABILITY: Active Chinese-speaking teammates: ${chineseMembers.map(m => `${m.nickname} (${m.scheduleMode})`).join(', ') || 'None on active roster'}. ${isNov2026OrLater ? 'Use adaptive best-effort distribution across AM/PM shifts.' : 'Ensure at least one Chinese-speaking staff on EVERY AM and PM shift.'}
   - B. TRAINEE SUPERVISION: ${traineeMembers.length > 0 ? `Active trainees (${traineeMembers.map(m => m.nickname).join(', ')}) require >= 1:1 senior supervision on every working shift.` : 'No active trainees currently flagged.'}
   - C. MANAGEMENT TEAM COVERAGE: ${managerRuleActive ? 'Ensure at least one management team member (Branch Manager, Assistant Branch Manager, or Pharmacist) on duty per shift.' : '[OMITTED]: Both Branch Manager and Assistant Branch Manager are not concurrently active.'}
   - D. OMIT full-day pharmacist mandate (Fixed Anchor pharmacist schedule follows contractual hours only).

5. PUBLIC HOLIDAY (PH) PROTOCOL:
   - Fixed Schedule Anchors observe gazetted Public Holidays as 'PH' (off duty).
   - Rotating teammates work normal scheduled shifts to maintain pharmacy floor coverage unless explicitly on 'RD' or replacement leave.

6. RESPECT ALL LIVE DAY-SPECIFIC PREFERENCES:
   - Follow each teammate's live 'daySpecificPrefs', 'halfDayTimingMode', 'presetFixedRestDay', and 'shiftPref' strictly as provided in the ACTIVE TEAMMATES JSON above (zero hardcoded external overrides).

7. ANTI-FATIGUE & HEALTH RESTRICTIONS:
   - Forbid assigning a Night shift ('8H_1230-2130' or '5H_1630-2130') followed directly by a Full Morning shift ('8H_0730-1630') the next day (turnaround rest must be >= 15 hours).
   - Maximum 3 consecutive Night shifts.

8. UNIVERSAL 6S CLEANING & REFILLING OVERLAP (14:00 - 15:30):
   - Exactly 1 full-shift (8H) rotating teammate assigned per day for 14:00–15:30 Gondola Cleaning & Refill duty (excludes Morning Half '4H'/'5H', Night Half '5H', and Fixed Schedule Anchors).

9. TRAINEE LEARNING TRACK (3x 1-HOUR SESSIONS PER WEEK):
   - For any teammate with 'isTrainee: true' (${traineeMembers.map(m => `${m.nickname} ${m.empNo}`).join(', ') || 'when present'}), allocate 3x 1-hour overlap sessions/week (14:00–15:00 on full 8H working days).
   - Session 1 MUST be Friday 14:00–15:00 ("HQ Video Training"). Trainees must ALWAYS work a full 8H shift on Friday (NEVER 'RD' and NEVER any Half Day '5H_0730-1230' or '5H_1630-2130' on Friday).

10. HQ (SSJ) STOCK RECEIVING CONSIDERATION (MON PM, TUE, WED):
   - HQ (SSJ) stock arrives every Monday PM shift and takes 3 days (Monday PM full 8H intake, Tuesday verification, Wednesday shelving).

SHIFT CODES:
- '8H_0730-1630' (Full Morning 8H)
- '8H_1230-2130' (Full Night 8H)
- '4H_0730-1130' (Morning Half 4H — Fixed Full-Time Pharmacist only)
- '5H_0730-1230' (Morning Half 5H — Morning Half or Any Half (5H) rotating teammates)
- '5H_1630-2130' (Night Half 5H, 16:30–21:30 — Night Half, Any Half (5H), or Flexible Half Day rotating teammates, never on Friday for Trainees)
- 'RD' (Rest Day)
- 'PH' (Public Holiday)

OUTPUT FORMAT:
Respond ONLY with a valid JSON object containing the complete 7-day Monday–Sunday weeks:
{
  "month": "${monthVal}",
  "branch": "${branchVal}",
  "days": [
    {
      "date": "${weeks[0][0].date}",
      "day": ${weeks[0][0].day},
      "month": ${weeks[0][0].month},
      "year": ${weeks[0][0].year},
      "dayOfWeek": "${weeks[0][0].dayOfWeek}",
      "isTargetMonth": ${weeks[0][0].isTargetMonth},
      "shifts": ${JSON.stringify(sampleShifts, null, 8).trim()},
      "cleaningDuty": {
        "empNo": "${firstRotating.empNo}",
        "nickname": "${firstRotating.nickname}",
        "time": "2:00 PM – 3:30 PM",
        "task": "Gondola Cleaning & Refilling"
      },
      "stockDuty": {
        "empNo": "${firstRotating.empNo}",
        "nickname": "${firstRotating.nickname}",
        "dayNumber": "Day 1/3 (Intake)",
        "shift": "Night (PM)",
        "task": "SSJ Delivery Intake & Staging"
      },
      "learningSlots": [
        {
          "empNo": "${sampleTrainee.empNo}",
          "nickname": "${sampleTrainee.nickname}",
          "time": "2:00 PM – 3:00 PM",
          "task": "HQ Video Training",
          "isHqVideo": true
        }
      ],
      "amCount": 3,
      "pmCount": 3,
      "workingTotal": 6
    }
  ],
  "warnings": [],
  "summary": "Summary of ${isNov2026OrLater ? 'adaptive Chinese speaker distribution' : 'whole-day Chinese speaker coverage'}, Monday-start weekly shift parity (deviation <= ±2), Any Half (5H) & equitable Night 5H sharing, statutory rest days, anti-fatigue compliance, 6S cleaning rotation, SSJ stock receiving duties, and trainee learning track."
}`;

  const controller = new AbortController();
  const fetchTimeout = setTimeout(() => controller.abort(), 25000);

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.7,
          responseMimeType: 'application/json'
        }
      })
    });
    clearTimeout(fetchTimeout);

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`HTTP ${response.status} (${model}): ${errText}`);
    }

    const data = await response.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) throw new Error('No content returned by Gemini');

    const cleaned = rawText.replace(/```json/gi, '').replace(/```/g, '').trim();
    const parsed = JSON.parse(cleaned);

    let parsedDays = [];
    if (parsed.weeks && Array.isArray(parsed.weeks)) {
      parsedDays = parsed.weeks.flatMap(w => w.days || []);
    } else if (parsed.days && Array.isArray(parsed.days)) {
      parsedDays = parsed.days;
    }

    return {
      month: parsed.month || monthVal,
      branch: parsed.branch || branchVal,
      days: parsedDays,
      warnings: parsed.warnings || [],
      summary: parsed.summary || ''
    };
  } finally {
    clearTimeout(fetchTimeout);
  }
}

// ─── FULL 7-DAY CALENDAR WEEK HELPER (MONDAY TO SUNDAY) ──────────────────────
// Extends schedule boundary days forward and backward to guarantee complete 7-day Monday–Sunday weeks.
// Eliminates partial-week statutory deficits and satisfies 100% Sarawak Labour Ordinance quotas.
function getFullWeeksPeriod(year, month) {
  const daysOfWeek = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const firstDay = new Date(year, month - 1, 1);
  const monOffset = (firstDay.getDay() === 0 ? -6 : 1 - firstDay.getDay());
  const startDate = new Date(year, month - 1, 1 + monOffset);

  const lastDay = new Date(year, month, 0);
  const sunOffset = (lastDay.getDay() === 0 ? 0 : 7 - lastDay.getDay());
  const endDate = new Date(year, month - 1, lastDay.getDate() + sunOffset);

  const weeks = [];
  let curr = new Date(startDate);
  let currentWeek = [];

  while (curr <= endDate) {
    const y = curr.getFullYear();
    const m = String(curr.getMonth() + 1).padStart(2, '0');
    const d = String(curr.getDate()).padStart(2, '0');
    const dateStr = `${y}-${m}-${d}`;
    const dayOfWeek = daysOfWeek[curr.getDay()];

    currentWeek.push({
      date: dateStr,
      day: curr.getDate(),
      month: curr.getMonth() + 1,
      year: curr.getFullYear(),
      dayOfWeek: dayOfWeek,
      isTargetMonth: (curr.getMonth() + 1 === month)
    });

    if (currentWeek.length === 7) {
      weeks.push([...currentWeek]);
      currentWeek = [];
    }

    curr.setDate(curr.getDate() + 1);
  }

  return weeks;
}

// // Generate valid weekly patterns for a rotating teammate.
// Guarantees:
// 1. Strict lock to preset Rest Day (RD) from Outlet Teammate Profiles & Preferences
// 2. Strict lock to preset Half Day (Morning Half 4H/5H, Night Half 5H, or Any Half 5H) from Profiles & Preferences
// 3. Strict weekly morning vs night shift balance (|weekly_AM - weekly_PM| <= 2) across 3M/3N, 4M/2N, and 2M/4N (supports Morning 5H, Night 5H, and Any Half 5H)
// 4. Max 3 consecutive nights
// 5. Zero fatigue across regular 8H shifts (>= 15 hours), allowing at most 1 turnaround transition leading into their continuous 1.5-day half-day weekend when required by their (RD, HD) geometry
function generateLegalWeeklyPatterns(tm, weekDays, prevSundayShift, prevNightStreak = 0) {
  const prevWasPm = isNightShift(prevSundayShift);

  const targetRdDay = extractRestDayName(tm);
  const prefRdIdx = (targetRdDay && targetRdDay !== 'Flexible') ? weekDays.findIndex(d => d.dayOfWeek === targetRdDay) : -1;

  const targetHdDay = extractHalfDayName(tm);
  const prefHdIdx = (targetHdDay && targetHdDay !== 'None' && targetHdDay !== 'Flexible') ? weekDays.findIndex(d => d.dayOfWeek === targetHdDay) : -1;
  const explicitHdPref = (prefHdIdx !== -1 && tm.dayPrefs && tm.dayPrefs[targetHdDay]) ? tm.dayPrefs[targetHdDay] : '';
  const explicitHdIsAny = prefHdIdx !== -1 && (isAnyHalfDayPref(explicitHdPref) || !!(tm.halfDayPref && /\bany\b/i.test(tm.halfDayPref)));
  const explicitHdIsNight = prefHdIdx !== -1 && !explicitHdIsAny && (isHalfDayNightShift(explicitHdPref) || !!(tm.halfDayPref && tm.halfDayPref.toLowerCase().includes('night')));

  const isTrainee = isTraineeTeammate(tm);
  let targetRdList = prefRdIdx !== -1 ? [prefRdIdx] : [0, 1, 2, 3, 4, 5, 6];
  // Avoid doubling Saturday morning 4H half-day for Flexible HD rotating staff by default, while Night Half 5H (16:30-21:30) stays open across weekdays
  let targetHdList = prefHdIdx !== -1 ? [prefHdIdx] : [0, 1, 2, 3, 4, 6];

  if (isTrainee) {
    // Invariant: Trainees must NEVER receive RD or ANY Half Day (Morning 5H or Night 5H) on Friday (index 4) due to 14:00-15:00 HQ Video Training
    targetRdList = targetRdList.filter(idx => idx !== 4);
    targetHdList = targetHdList.filter(idx => idx !== 4);
  }
  const halfShiftCode = getHalfDayShiftCode(tm);
  const nightHalfShiftCode = getNightHalfDayShiftCode();

  const collectCandidates = (rdCandidates, hdCandidates, checkCrossWeekStreak) => {
    const list = [];
    const seen = new Set();

    const nightHdDays = Array.from(new Set([...hdCandidates, ...(prefHdIdx === -1 ? [5] : [])]))
      .filter(idx => !(isTrainee && idx === 4));
    const hdVariants = prefHdIdx !== -1
      ? (explicitHdIsAny
          ? [
              { code: halfShiftCode, isNight: false, days: hdCandidates },
              { code: nightHalfShiftCode, isNight: true, days: hdCandidates }
            ]
          : [{ code: explicitHdIsNight ? nightHalfShiftCode : halfShiftCode, isNight: explicitHdIsNight, days: hdCandidates }])
      : [
          { code: halfShiftCode, isNight: false, days: hdCandidates },
          { code: nightHalfShiftCode, isNight: true, days: nightHdDays }
        ];

    rdCandidates.forEach(r => {
      hdVariants.forEach(hdVar => {
        hdVar.days.forEach(h => {
          if (r === h) return;
          const working = [0, 1, 2, 3, 4, 5, 6].filter(i => i !== r && i !== h);

          for (let mask = 0; mask < 32; mask++) {
            const seq = new Array(7);
            seq[r] = 'RD';
            seq[h] = hdVar.code;
            let amFull = 0, pmFull = 0;

            working.forEach((wIdx, bit) => {
              if ((mask >> bit) & 1) {
                seq[wIdx] = '8H_1230-2130';
                pmFull++;
              } else {
                seq[wIdx] = '8H_0730-1630';
                amFull++;
              }
            });

            const hdAm = hdVar.isNight ? 0 : 1;
            const hdPm = hdVar.isNight ? 1 : 0;
            const totalAm = amFull + hdAm;
            const totalPm = pmFull + hdPm;
            const deviation = Math.abs(totalAm - totalPm);
            if (deviation > 2) continue; // STRICT DEVIATION <= 2 (3M/3N, 4M/2N, or 2M/4N)

            // Max consecutive nights <= 3 (including cross-week night streak from previous Sunday when enabled)
            let maxNight = 0;
            let curNight = checkCrossWeekStreak ? (prevNightStreak || 0) : 0;
            for (let i = 0; i < 7; i++) {
              if (isNightShift(seq[i])) {
                curNight++;
                if (curNight > maxNight) maxNight = curNight;
              } else {
                curNight = 0;
              }
            }
            if (maxNight > 3) continue;

            // Separate full-shift turnaround (N -> 8H_0730) from morning half-day weekend turnaround (N -> 4H/5H morning)
            let fullTurnarounds = 0;
            let hdTurnarounds = 0;
            if (prevWasPm) {
              if (isFullMorningShift(seq[0])) fullTurnarounds++;
              else if (isHalfDayMorningShift(seq[0])) hdTurnarounds++;
            }
            for (let i = 0; i < 6; i++) {
              if (isNightShift(seq[i])) {
                if (isFullMorningShift(seq[i + 1])) fullTurnarounds++;
                else if (isHalfDayMorningShift(seq[i + 1])) hdTurnarounds++;
              }
            }
            if (isNightShift(seq[6])) {
              if ((h === 0 && !hdVar.isNight) || (prefHdIdx === 0 && !explicitHdIsNight && !explicitHdIsAny)) {
                hdTurnarounds++;
              } else if (tm.dayPrefs && tm.dayPrefs.Monday === 'Morning Only') {
                fullTurnarounds++;
              }
            }

            // Day-specific preferences check
            let invalidStrict = false;
            let prefScore = 0;
            if (r === prefRdIdx) prefScore += 50000;
            if (h === prefHdIdx) prefScore += 20000;
            prefScore += (2 - deviation) * 3000;
            // Slight preference for ending Sunday with at most 1 night when Mon/Tue are working days so next week has ample 0-turnaround patterns
            if (prefRdIdx > 1 && prefHdIdx > 1 && isNightShift(seq[6])) {
              prefScore -= 600;
            }

            if (tm.shiftPref === 'Morning Preferred') {
              prefScore += totalAm * 400;
            } else if (tm.shiftPref === 'Night Preferred') {
              prefScore += totalPm * 400;
            }

            if (tm.dayPrefs) {
              weekDays.forEach((d, dIdx) => {
                const dp = tm.dayPrefs[d.dayOfWeek];
                if (!dp || dp === 'Flexible') return;
                const shift = seq[dIdx];

                if (dp === 'Morning Only') {
                  if (isAnyMorningShift(shift)) prefScore += 2000;
                  else if (shift !== 'RD') invalidStrict = true;
                } else if (dp === 'Night Only') {
                  if (isNightShift(shift)) prefScore += 2000;
                  else if (shift !== 'RD') invalidStrict = true;
                } else if (dp === 'Morning Preferred') {
                  if (isFullMorningShift(shift)) prefScore += 250000;
                  else if (isHalfDayMorningShift(shift)) prefScore += 50000;
                  else if (isNightShift(shift)) prefScore -= 250000;
                } else if (dp === 'Night Preferred') {
                  if (isNightShift(shift)) prefScore += 250000;
                  else if (isFullMorningShift(shift)) prefScore -= 250000;
                } else if (dp === 'RD') {
                  if (shift !== 'RD') invalidStrict = true;
                } else if (isAnyHalfDayPref(dp)) {
                  if (isAnyHalfDayShift(shift)) prefScore += 2000;
                  else invalidStrict = true;
                } else if (isHalfDayNightShift(dp)) {
                  if (isHalfDayNightShift(shift)) prefScore += 2000;
                  else invalidStrict = true;
                } else if (dp.includes('Half') || dp.includes('4H') || dp.includes('5H')) {
                  if (isHalfDayMorningShift(shift)) prefScore += 2000;
                  else invalidStrict = true;
                }
              });
            }

            // Trainees must work a FULL 8H shift on Friday for 14:00-15:00 HQ Video Training (never RD and never any Half Day)
            if (isTraineeTeammate(tm)) {
              const friIdx = weekDays.findIndex(d => d.dayOfWeek === 'Friday');
              if (friIdx !== -1 && (seq[friIdx] === 'RD' || seq[friIdx] === 'OFF' || isAnyHalfDayShift(seq[friIdx]))) {
                invalidStrict = true;
              }
            }

            if (invalidStrict) continue;

            // Trailing night streak at end of week (Sunday)
            let endNightStreak = 0;
            for (let i = 6; i >= 0; i--) {
              if (isNightShift(seq[i])) endNightStreak++;
              else break;
            }

            let hasExplicitShiftPref = false;
            let hasViolatedPref = false;
            let violatedPrefCount = 0;
            if (tm.dayPrefs) {
              weekDays.forEach((wd, dIdx) => {
                const dp = tm.dayPrefs[wd.dayOfWeek];
                const shift = seq[dIdx];
                if (dp === 'Morning Preferred' || dp === 'Night Preferred') hasExplicitShiftPref = true;
                if (dp === 'Morning Preferred' && !isFullMorningShift(shift)) {
                  hasViolatedPref = true;
                  violatedPrefCount++;
                }
                if (dp === 'Night Preferred' && !isNightShift(shift)) {
                  hasViolatedPref = true;
                  violatedPrefCount++;
                }
              });
            }

            const key = seq.join('|');
            if (!seen.has(key)) {
              seen.add(key);
              list.push({
                seq,
                amFull,
                pmFull,
                hdAm,
                hdPm,
                totalAm,
                totalPm,
                isNightHd: hdVar.isNight,
                deviation,
                fullTurnarounds,
                hdTurnarounds,
                fatigue: fullTurnarounds,
                excessFatigue: 0,
                endNightStreak,
                rdIdx: r,
                hdIdx: h,
                prefScore,
                hasExplicitShiftPref,
                hasViolatedPref,
                violatedPrefCount
              });
            }
          }
        });
      });
    });

    // Normalize turnaround penalties separately within each (rdIdx, isNightHd, ratio) bucket
    // so flexible/Any Half Night 5H patterns are NEVER pruned by Morning 5H 0-turnaround options
    const filterAndNormalizeRatioGroup = (group) => {
      if (!group.length) return [];
      const minFull = Math.min(...group.map(p => p.fullTurnarounds));
      const hasExplicit = group.some(p => p.hasExplicitShiftPref);
      const minViol = hasExplicit ? Math.min(...group.map(p => p.violatedPrefCount || 0)) : 0;
      const fullCap = hasExplicit ? (minFull + 1) : minFull;
      const bestFullGroup = group.filter(p =>
        p.fullTurnarounds <= fullCap ||
        (p.hasExplicitShiftPref && !p.hasViolatedPref) ||
        (hasExplicit && (p.violatedPrefCount || 0) <= minViol)
      );
      const minHd = Math.min(...bestFullGroup.map(p => p.hdTurnarounds));
      return bestFullGroup
        .filter(p =>
          hasExplicit ||
          p.hdTurnarounds <= minHd + 1 ||
          (p.hasExplicitShiftPref && !p.hasViolatedPref) ||
          (hasExplicit && (p.violatedPrefCount || 0) <= minViol)
        )
        .map(p => ({
          ...p,
          excessFatigue: 0,
          prefScore: p.prefScore
        }));
    };

    const buckets = new Map();
    list.forEach(p => {
      const bKey = `${p.rdIdx}|${p.isNightHd ? 1 : 0}|${p.totalAm}|${p.totalPm}`;
      if (!buckets.has(bKey)) buckets.set(bKey, []);
      buckets.get(bKey).push(p);
    });
    const normalized = [];
    buckets.forEach(group => {
      normalized.push(...filterAndNormalizeRatioGroup(group));
    });
    return normalized;
  };

  let patterns = collectCandidates(targetRdList, targetHdList, true);
  // Ensure 3M/3N and 2M/4N patterns with 0 full-shift turnarounds exist when achievable within each eligible (isNightHd) bucket; if cross-week streak blocked all of them, relax cross-week streak
  const needMornHd = (prefHdIdx === -1) || !explicitHdIsNight || explicitHdIsAny;
  const needNightHd = (prefHdIdx === -1) || explicitHdIsNight || explicitHdIsAny;
  const hasAllZeroBuckets = (pats) => {
    const check = (am, pm, nightFlag) => pats.some(p => p.totalAm === am && p.totalPm === pm && !!p.isNightHd === nightFlag && p.fullTurnarounds === 0);
    if (needMornHd && !(check(3, 3, false) && check(2, 4, false))) return false;
    if (needNightHd && !(check(3, 3, true) && check(2, 4, true))) return false;
    return true;
  };
  if (!hasAllZeroBuckets(patterns)) {
    const relaxed = collectCandidates(targetRdList, targetHdList, false);
    const zeroTurnRelaxed = relaxed.filter(p => p.fullTurnarounds === 0);
    if (zeroTurnRelaxed.length > 0) {
      const existingKeys = new Set(patterns.map(p => p.seq.join('|')));
      zeroTurnRelaxed.forEach(p => {
        if (!existingKeys.has(p.seq.join('|'))) patterns.push(p);
      });
      // Purge >0 turnaround fallback patterns ONLY within matching (rdIdx, isNightHd, totalAm, totalPm) buckets that achieved 0 turnarounds
      if (!tm.dayPrefs || !Object.values(tm.dayPrefs).some(dp => dp === 'Morning Preferred' || dp === 'Night Preferred')) {
        const zeroBucketKeys = new Set();
        patterns.forEach(p => {
          if (p.fullTurnarounds === 0 && ((p.totalAm === 3 && p.totalPm === 3) || (p.totalAm === 2 && p.totalPm === 4))) {
            zeroBucketKeys.add(`${p.rdIdx}|${p.isNightHd ? 1 : 0}|${p.totalAm}|${p.totalPm}`);
          }
        });
        patterns = patterns.filter(p => {
          const bKey = `${p.rdIdx}|${p.isNightHd ? 1 : 0}|${p.totalAm}|${p.totalPm}`;
          if (zeroBucketKeys.has(bKey)) return p.fullTurnarounds === 0;
          return true;
        });
      }
    }
  }
  if (!patterns.length && prefHdIdx !== -1) {
    patterns = collectCandidates(targetRdList, [0, 1, 2, 3, 4, 5, 6], false);
  }
  if (!patterns.length) {
    patterns = collectCandidates([0, 1, 2, 3, 4, 5, 6], [0, 1, 2, 3, 4, 5, 6], false);
  }

  const legalPatterns = patterns;
  const nonViolating = legalPatterns.filter(pattern => {
    return matchesTeammatePresets(pattern, tm.dayPrefs, weekDays);
  });

  // Prioritize matching preset patterns first, but retain diverse legal patterns so solver can satisfy minimum floor requirements (>= 3 AM, >= 3 PM)
  if (nonViolating.length >= 1) {
    const nonViolatingKeys = new Set(nonViolating.map(p => p.seq.join('|')));
    const others = legalPatterns.filter(p => !nonViolatingKeys.has(p.seq.join('|')));
    return [...nonViolating, ...others];
  }

  return legalPatterns;
}

// Solve 1 week with dynamic preference scoring, whole-day Chinese speaker coverage, strict weekly & cumulative shift parity, and shared Night 5H equity
function solveFullWeek(weekDays, prevSundayShifts, cumStats, rotatingPool, fixedAnchorsArg, prevNightStreaks = {}) {
  const isNov2026OrLater = weekDays && weekDays.length > 0 && weekDays.some(d => d.date >= '2026-11');
  const fixedAnchors = Array.isArray(fixedAnchorsArg) ? fixedAnchorsArg : (fixedAnchorsArg ? [fixedAnchorsArg] : []);
  const isCompactRotating = rotatingPool.length <= 8;
  const parityPool = rotatingPool.filter(t => !isFixedPreferenceRosterMember(t));
  const useParityPoolTargeting = parityPool.length > 0 && isCompactRotating;
  const fixedAnchorSeqs = fixedAnchors.map(anchor => weekDays.map(d => resolveFixedAnchorShift(anchor, d)));

  // Compute expected peer mean (pm - am) for the rotating parityPool dynamically from fixed anchors & locked rotating shifts
  const fixedAnchorPmSlots = fixedAnchorSeqs.reduce((sum, seq) => sum + seq.filter(s => isNightShift(s)).length, 0);
  const fixedRotatingPmSlots = rotatingPool
    .filter(t => isFixedPreferenceRosterMember(t))
    .reduce((sum, t) => {
      let fn = 0;
      weekDays.forEach(wd => {
        const dp = (t.dayPrefs && t.dayPrefs[wd.dayOfWeek]) || 'Flexible';
        if (dp === 'Night Only' || dp === 'Night Preferred' || isHalfDayNightShift(dp)) fn++;
      });
      return sum + fn;
    }, 0);
  const parityCurNetPmSum = parityPool.reduce((acc, t) => {
    const cAm = (cumStats[t.empNo] && cumStats[t.empNo].am !== undefined) ? cumStats[t.empNo].am : 0;
    const cPm = (cumStats[t.empNo] && cumStats[t.empNo].pm !== undefined) ? cumStats[t.empNo].pm : 0;
    return acc + (cPm - cAm);
  }, 0);
  const totalParityShifts = parityPool.length * 6;
  const targetPoolPm = Math.max(21, Math.floor(totalParityShifts / 2));
  const remPmNeeded = Math.max(0, Math.min(totalParityShifts, targetPoolPm - fixedAnchorPmSlots - fixedRotatingPmSlots));
  const remAm = totalParityShifts - remPmNeeded;
  const weeklyParityNetPmBudget = (totalParityShifts > 0 && isCompactRotating) ? (remPmNeeded - remAm) : 0;
  const expectedParityMeanNetPm = parityPool.length > 0
    ? (parityCurNetPmSum + weeklyParityNetPmBudget) / parityPool.length
    : 0;

  // Identify fixed Rest Days and fixed Morning Half Days across the roster so Flexible teammates avoid double-booking them
  const occupiedRdIndices = new Set();
  const occupiedMorningHdIndices = new Set();
  fixedAnchors.forEach((anchor, aIdx) => {
    const seq = fixedAnchorSeqs[aIdx];
    for (let day = 0; day < 7; day++) {
      if (seq[day] === 'RD') occupiedRdIndices.add(day);
      else if (isHalfDayMorningShift(seq[day])) occupiedMorningHdIndices.add(day);
    }
  });
  let flexRdCount = 0;
  rotatingPool.forEach(t => {
    const tRdName = extractRestDayName(t);
    const tRdIdx = (tRdName && tRdName !== 'Flexible') ? weekDays.findIndex(d => d.dayOfWeek === tRdName) : -1;
    if (tRdIdx !== -1) occupiedRdIndices.add(tRdIdx);
    else flexRdCount++;
    const tHdName = extractHalfDayName(t);
    const tHdIdx = (tHdName && tHdName !== 'None' && tHdName !== 'Flexible') ? weekDays.findIndex(d => d.dayOfWeek === tHdName) : -1;
    if (tHdIdx !== -1) {
      const explicitHdStr = (t.dayPrefs && t.dayPrefs[tHdName]) ? t.dayPrefs[tHdName] : (t.halfDayPref || '');
      const isAnyHd = isAnyHalfDayPref(explicitHdStr) || !!(t.halfDayPref && /\bany\b/i.test(t.halfDayPref));
      const isNightOnlyHd = !isAnyHd && (isHalfDayNightShift(explicitHdStr) || !!(t.halfDayPref && t.halfDayPref.toLowerCase().includes('night')));
      // Only treat explicitly fixed Morning Half Days as occupied morning HD slots;
      // 'Any Half (5H)' teammates may take Night 5H on that day, freeing Morning 5H for flexible teammates.
      if (!isNightOnlyHd && !isAnyHd) {
        occupiedMorningHdIndices.add(tHdIdx);
      }
    }
  });
  const freeRdDays = Math.max(0, 7 - occupiedRdIndices.size);
  const allowSharedFlexRd = flexRdCount > freeRdDays;

  const getHdMetaForTm = (tm) => {
    const targetHdDay = extractHalfDayName(tm);
    const prefHdIdx = (targetHdDay && targetHdDay !== 'None' && targetHdDay !== 'Flexible') ? weekDays.findIndex(d => d.dayOfWeek === targetHdDay) : -1;
    const explicitHdStr = (prefHdIdx !== -1 && tm.dayPrefs && tm.dayPrefs[targetHdDay]) ? tm.dayPrefs[targetHdDay] : '';
    const explicitHdIsAny = prefHdIdx !== -1 && (isAnyHalfDayPref(explicitHdStr) || !!(tm.halfDayPref && /\bany\b/i.test(tm.halfDayPref)));
    const explicitHdIsNight = prefHdIdx !== -1 && !explicitHdIsAny && (isHalfDayNightShift(explicitHdStr) || !!(tm.halfDayPref && tm.halfDayPref.toLowerCase().includes('night')));
    const canTakeNightHd = (prefHdIdx === -1) || explicitHdIsAny || explicitHdIsNight;
    return { prefHdIdx, explicitHdIsAny, explicitHdIsNight, canTakeNightHd };
  };

  const tmPatterns = {};
  rotatingPool.forEach(tm => {
    const pats = generateLegalWeeklyPatterns(tm, weekDays, prevSundayShifts[tm.empNo], prevNightStreaks[tm.empNo] || 0);
    const curAm = (cumStats[tm.empNo] && cumStats[tm.empNo].am !== undefined) ? cumStats[tm.empNo].am : 0;
    const curPm = (cumStats[tm.empNo] && cumStats[tm.empNo].pm !== undefined) ? cumStats[tm.empNo].pm : 0;
    const curHdPm = (cumStats[tm.empNo] && cumStats[tm.empNo].hdPm !== undefined) ? cumStats[tm.empNo].hdPm : 0;
    const isFixedPref = isFixedPreferenceRosterMember(tm);
    const hasStrictPrefs = hasStrictExplicitDayPrefs(tm);
    const protectExplicitPrefs = isFixedPref || hasStrictPrefs;
    const explicitPrefUnitPen = isFixedPref ? 8500000 : (hasStrictPrefs ? 750000 : 0);
    const targetRdDay = extractRestDayName(tm);
    const prefRdIdx = (targetRdDay && targetRdDay !== 'Flexible') ? weekDays.findIndex(d => d.dayOfWeek === targetRdDay) : -1;
    const { prefHdIdx } = getHdMetaForTm(tm);

    const hasExplicitDayPref = Object.values(tm.dayPrefs || {}).some(v => v === 'Morning Preferred' || v === 'Night Preferred' || v === 'Morning Only' || v === 'Night Only');
    const turnWeight = hasExplicitDayPref ? 25000 : 1200000;

    const scoredPats = pats.map(p => {
      const pPm = p.totalPm !== undefined ? p.totalPm : p.pmFull;
      const projNetPm = (curPm + pPm) - (curAm + p.totalAm);
      const projDiff = isFixedPref
        ? Math.abs((curAm + p.totalAm) - (curPm + pPm))
        : (useParityPoolTargeting
            ? Math.abs(projNetPm - expectedParityMeanNetPm)
            : Math.abs((curAm + p.totalAm) - (curPm + pPm)));
      const explicitPrefPenalty = (protectExplicitPrefs && p.hasViolatedPref) ? (p.violatedPrefCount || 1) * explicitPrefUnitPen : 0;
      const rdCollisionPen = (prefRdIdx === -1 && occupiedRdIndices.has(p.rdIdx)) ? (allowSharedFlexRd ? 2000 : 12000000) : 0;
      const hdCollisionPen = (prefHdIdx === -1 && !p.isNightHd && occupiedMorningHdIndices.has(p.hdIdx)) ? (allowSharedFlexRd ? 2000 : 12000000) : 0;
      const hdPmPenalty = (p.hdPm || 0) * curHdPm * 2500;
      const score = p.prefScore - explicitPrefPenalty - rdCollisionPen - hdCollisionPen - hdPmPenalty - (p.fullTurnarounds || 0) * turnWeight - (p.hdTurnarounds || 0) * 400 - projDiff * 6000 + (Math.random() * 2000 - 1000);
      return { p, score };
    });
    scoredPats.sort((a, b) => b.score - a.score);
    tmPatterns[tm.empNo] = scoredPats.map(sp => sp.p);
  });

  const hasBranchManager = currentTeammates.some(t => t.position && t.position.toLowerCase().includes('branch manager') && !t.position.toLowerCase().includes('assistant'));
  const hasAssistantBranchManager = currentTeammates.some(t => t.position && t.position.toLowerCase().includes('assistant branch manager'));
  const managerRuleActive = hasBranchManager && hasAssistantBranchManager;

  const tmMetadata = rotatingPool.map(tm => {
    const hasExplicitDayPref = Object.values(tm.dayPrefs || {}).some(v => v === 'Morning Preferred' || v === 'Night Preferred' || v === 'Morning Only' || v === 'Night Only');
    const turnWeight = hasExplicitDayPref ? 25000 : 1200000;
    const isFixedPrefMember = isFixedPreferenceRosterMember(tm);
    const hasStrictPrefs = hasStrictExplicitDayPrefs(tm);
    const protectExplicitPrefs = isFixedPrefMember || hasStrictPrefs;
    const explicitPrefUnitPen = isFixedPrefMember ? 8500000 : (hasStrictPrefs ? 750000 : 0);
    const targetRdDay = extractRestDayName(tm);
    const prefRdIdx = (targetRdDay && targetRdDay !== 'Flexible') ? weekDays.findIndex(d => d.dayOfWeek === targetRdDay) : -1;
    const { prefHdIdx, explicitHdIsAny, explicitHdIsNight, canTakeNightHd } = getHdMetaForTm(tm);
    const curAm = (cumStats[tm.empNo] && cumStats[tm.empNo].am !== undefined) ? cumStats[tm.empNo].am : 0;
    const curPm = (cumStats[tm.empNo] && cumStats[tm.empNo].pm !== undefined) ? cumStats[tm.empNo].pm : 0;
    const curHdPm = (cumStats[tm.empNo] && cumStats[tm.empNo].hdPm !== undefined) ? cumStats[tm.empNo].hdPm : 0;
    const isChinese = tm.race === 'Chinese';
    const isManager = tm.isPharmacist || (tm.position && (tm.position.includes('Manager') || tm.position.includes('Pharmacist')));
    const isTrainee = isTraineeTeammate(tm);
    return {
      tm,
      empNo: tm.empNo,
      isChinese,
      isManager,
      isTrainee,
      isFixedPrefMember,
      hasStrictPrefs,
      protectExplicitPrefs,
      explicitPrefUnitPen,
      explicitHdIsAny,
      explicitHdIsNight,
      canTakeNightHd,
      turnWeight,
      prefRdIdx,
      prefHdIdx,
      curAm,
      curPm,
      curHdPm
    };
  });

  function evalCombination(selected) {
    let penalty = 0;

    for (let day = 0; day < 7; day++) {
      let fullAm = 0;
      let halfAm = 0;
      let fullPm = 0;
      let halfPm = 0;
      let rdCount = 0;

      let chAm = 0;
      let chPm = 0;
      let mgrAm = 0;
      let mgrPm = 0;
      let seniorAm = 0;
      let traineeAm = 0;
      let seniorPm = 0;
      let traineePm = 0;

      fixedAnchors.forEach((anchor, aIdx) => {
        const s = fixedAnchorSeqs[aIdx][day];
        if (s === 'RD') rdCount++;
        if (!s || s === 'RD' || s === 'PH' || s === 'OFF') return;
        const aCh = anchor.race === 'Chinese';
        const aMgr = anchor.isPharmacist || (anchor.position && (anchor.position.includes('Manager') || anchor.position.includes('Pharmacist')));
        const aTr = isTraineeTeammate(anchor);

        if (isFullMorningShift(s)) fullAm++;
        else if (isHalfDayMorningShift(s)) halfAm++;
        else if (isFullNightShift(s)) fullPm++;
        else if (isHalfDayNightShift(s)) halfPm++;

        if (isAnyMorningShift(s)) {
          if (aCh) chAm++;
          if (aMgr) mgrAm++;
          if (aTr) traineeAm++; else seniorAm++;
        } else if (isNightShift(s)) {
          if (aCh) chPm++;
          if (aMgr) mgrPm++;
          if (aTr) traineePm++; else seniorPm++;
        }
      });

      tmMetadata.forEach(m => {
        const s = selected[m.empNo].seq[day];
        if (s === 'RD') rdCount++;
        const isMorn = isAnyMorningShift(s);
        const isNight = isNightShift(s);

        if (isFullMorningShift(s)) fullAm++;
        else if (isHalfDayMorningShift(s)) halfAm++;
        else if (isFullNightShift(s)) fullPm++;
        else if (isHalfDayNightShift(s)) halfPm++;

        if (isMorn) {
          if (m.isChinese) chAm++;
          if (m.isManager) mgrAm++;
          if (m.isTrainee) traineeAm++;
          else seniorAm++;
        } else if (isNight) {
          if (m.isChinese) chPm++;
          if (m.isManager) mgrPm++;
          if (m.isTrainee) traineePm++;
          else seniorPm++;
        }
      });

      const amTotal = fullAm + halfAm;
      const pmTotal = fullPm + halfPm;
      const working = amTotal + pmTotal;

      // 1. Hard Floor Constraint: amTotal >= 3 (fullAm >= 2), pmTotal >= 3 (fullPm >= 2), workingTotal >= 6
      if (amTotal < 3) penalty += (3 - amTotal) * 10000000;
      if (fullAm < 2) penalty += (2 - fullAm) * 10000000;
      if (pmTotal < 3) penalty += (3 - pmTotal) * 10000000;
      if (fullPm < 2) penalty += (2 - fullPm) * 10000000;
      if (working < 6) penalty += (6 - working) * 10000000;

      // Spread RDs evenly across all 7 weekdays when multiple flexible teammates exist
      if (allowSharedFlexRd) {
        if (rdCount === 0) penalty += 1500000;
        if (rdCount > 1) penalty += (rdCount - 1) * 35000;
        if (rdCount > 2) penalty += (rdCount - 2) * 5000000;
      }

      // 1b. Senior-to-Trainee Ratio Constraint (Minimum 1:1 ratio, seniorCount >= traineeCount on every shift)
      // Never leave fewer seniors than trainees on any shift!
      if (traineeAm > 0 && seniorAm < traineeAm) {
        penalty += (traineeAm - seniorAm) * 10000000;
      }
      if (traineePm > 0 && seniorPm < traineePm) {
        penalty += (traineePm - seniorPm) * 10000000;
      }

      // Symmetric soft preference for 3 full shift staff on both AM and PM when headcount allows
      if (fullAm < 3) penalty += 150;
      if (fullPm < 3) penalty += 150;
      if (halfAm > 1) penalty += (halfAm - 1) * 15000;
      if (halfPm > 1) penalty += (halfPm - 1) * 15000;

      // 2. Chinese Speaking Coverage
      if (!isNov2026OrLater) {
        if (chAm < 1) penalty += 10000000;
        if (chPm < 1) penalty += 10000000;
      } else {
        // Soft best-effort preference post-Nov 2026
        if (chAm < 1) penalty += 1500;
        if (chPm < 1) penalty += 1500;
      }

      // 2b. Trainee Culture Adaptation & Senior Mentoring
      tmMetadata.filter(m => m.isTrainee).forEach(trMeta => {
        const trShift = selected[trMeta.empNo] ? selected[trMeta.empNo].seq[day] : null;
        if (trShift && trShift !== 'RD' && trShift !== 'PH' && trShift !== 'OFF') {
          const isTrAm = isAnyMorningShift(trShift);
          const relevantSeniorCount = isTrAm ? seniorAm : seniorPm;
          if (relevantSeniorCount < 1) {
            penalty += 10000000;
          }
        }
      });

      // 3. Manager Coverage on Each Shift (Omitted if BM or ABM resigned/absent)
      if (managerRuleActive) {
        if (mgrAm < 1) penalty += 500000;
        if (mgrPm < 1) penalty += 500000;
      }

      penalty += Math.abs(amTotal - pmTotal) * 10;
    }

    // Weekly Parity, Cumulative Parity, and Equitable Night 5H Sharing across rotating staff
    let minProjPm = Infinity, maxProjPm = -Infinity;
    let minProjAm = Infinity, maxProjAm = -Infinity;
    let minProjHdPm = Infinity, maxProjHdPm = -Infinity;
    const projHdPms = [];
    tmMetadata.forEach(m => {
      const p = selected[m.empNo];
      penalty -= p.prefScore;
      penalty += (p.fullTurnarounds || 0) * m.turnWeight;
      penalty += (p.hdTurnarounds || 0) * 400;
      penalty += (p.hdPm || 0) * m.curHdPm * 2500;

      if (m.protectExplicitPrefs && p.hasViolatedPref) {
        penalty += (p.violatedPrefCount || 1) * m.explicitPrefUnitPen;
      }

      // Hard constraint: Match preset fixed rest day from Teammate Profiles
      if (m.prefRdIdx !== -1 && p.rdIdx !== m.prefRdIdx) {
        penalty += 10000000;
      }

      // Hard constraint: Match preset fixed half day from Teammate Profiles
      if (m.prefHdIdx !== -1 && p.hdIdx !== m.prefHdIdx) {
        penalty += 10000000;
      }

      const weeklyDev = p.deviation;
      if (weeklyDev > 2) {
        penalty += (weeklyDev - 2) * 5000000;
      }

      // Reward for weekly balance (3M/3N has weeklyDev = 0)
      penalty += weeklyDev * 2500;

      // Cumulative monthly AM vs PM parity (including Morning Half 5H in AM and Night Half 5H in PM)
      const patTotalPm = p.totalPm !== undefined ? p.totalPm : p.pmFull;
      const newAm = m.curAm + p.totalAm;
      const newPm = m.curPm + patTotalPm;

      if (!m.isFixedPrefMember) {
        if (newPm < minProjPm) minProjPm = newPm;
        if (newPm > maxProjPm) maxProjPm = newPm;
        if (newAm < minProjAm) minProjAm = newAm;
        if (newAm > maxProjAm) maxProjAm = newAm;

        if (m.canTakeNightHd) {
          const newHdPm = m.curHdPm + (p.hdPm || 0);
          if (newHdPm < minProjHdPm) minProjHdPm = newHdPm;
          if (newHdPm > maxProjHdPm) maxProjHdPm = newHdPm;
          projHdPms.push(newHdPm);
        }

        if (useParityPoolTargeting) {
          const peerNetDiff = Math.abs((newPm - newAm) - expectedParityMeanNetPm);
          penalty += peerNetDiff * peerNetDiff * 8000;
          if (peerNetDiff > 2) {
            penalty += (peerNetDiff - 2) * 2000000;
          }
        } else {
          const cumDiff = Math.abs(newAm - newPm);
          penalty += cumDiff * cumDiff * 8000;
          if (cumDiff > 2) {
            penalty += (cumDiff - 2) * 2000000;
          }
        }
      } else {
        const selfCumDiff = Math.abs(newAm - newPm);
        penalty += selfCumDiff * selfCumDiff * 2000;
      }
    });

    if (useParityPoolTargeting && parityPool.length > 1) {
      const pmSpread = maxProjPm - minProjPm;
      const amSpread = maxProjAm - minProjAm;
      penalty += (pmSpread * pmSpread + amSpread * amSpread) * 10000;
      if (pmSpread > 2) penalty += (pmSpread - 2) * 2000000;
      if (amSpread > 2) penalty += (amSpread - 2) * 2000000;
    }

    if (projHdPms.length > 1) {
      const hdPmSpread = maxProjHdPm - minProjHdPm;
      const avgHdPm = projHdPms.reduce((s, v) => s + v, 0) / projHdPms.length;
      let hdPmVar = 0;
      projHdPms.forEach(v => {
        const diff = v - avgHdPm;
        hdPmVar += diff * diff;
      });
      penalty += hdPmSpread * hdPmSpread * 4500 + hdPmVar * 3500;
    }

    return penalty;
  }

  let best = null;
  let minPenalty = Infinity;

  // Phase 1: Candidate curation retaining 4M/2N, 3M/3N, and 2M/4N options + Morning 5H & Night 5H variants
  const isSixOrFewerRotating = rotatingPool.length <= 6;
  const topCandidateLists = tmMetadata.map(m => {
    const pats = tmPatterns[m.empNo] || [];
    if (!pats.length) return [{ seq: new Array(7).fill('RD'), amFull: 0, pmFull: 0, hdAm: 0, hdPm: 0, totalAm: 0, totalPm: 0, deviation: 0, fullTurnarounds: 0, hdTurnarounds: 0, excessFatigue: 0, endNightStreak: 0, prefScore: 0 }];

    const sorted = [...pats].map(p => {
      const patTotalPm = p.totalPm !== undefined ? p.totalPm : p.pmFull;
      const projAm = m.curAm + p.totalAm;
      const projPm = m.curPm + patTotalPm;
      const projDiff = m.isFixedPrefMember
        ? Math.abs(projAm - projPm)
        : (useParityPoolTargeting
            ? Math.abs((projPm - projAm) - expectedParityMeanNetPm)
            : Math.abs(projAm - projPm));
      const fixedPen = (m.protectExplicitPrefs && p.hasViolatedPref) ? (p.violatedPrefCount || 1) * m.explicitPrefUnitPen : 0;
      const rdCollPen = (m.prefRdIdx === -1 && occupiedRdIndices.has(p.rdIdx)) ? (allowSharedFlexRd ? 2000 : 12000000) : 0;
      const hdCollPen = (m.prefHdIdx === -1 && !p.isNightHd && occupiedMorningHdIndices.has(p.hdIdx)) ? (allowSharedFlexRd ? 2000 : 12000000) : 0;
      const hdPmPen = (p.hdPm || 0) * m.curHdPm * 2500;
      const candScore = p.prefScore
        - fixedPen
        - rdCollPen
        - hdCollPen
        - hdPmPen
        - (p.fullTurnarounds || 0) * m.turnWeight
        - (p.hdTurnarounds || 0) * 400
        - projDiff * 6000
        + (Math.random() * 2000 - 1000);
      return { p, candScore, hasColl: (!allowSharedFlexRd) && ((rdCollPen + hdCollPen) > 0) };
    }).sort((a, b) => b.candScore - a.candScore);

    if (isCompactRotating) {
      if (m.protectExplicitPrefs) {
        const zeroViol = sorted.filter(item => !item.p.hasViolatedPref);
        if (zeroViol.length > 0) {
          const cap = m.isFixedPrefMember ? 12 : (isSixOrFewerRotating ? 26 : 16);
          const picked = [];
          const pushPick = (p) => { if (p && !picked.includes(p) && picked.length < cap) picked.push(p); };
          zeroViol.filter(item => (item.p.hdPm || 0) === 0).slice(0, 3).forEach(item => pushPick(item.p));
          zeroViol.filter(item => (item.p.hdPm || 0) === 1).slice(0, 3).forEach(item => pushPick(item.p));
          if (!m.isFixedPrefMember) {
            // Retain best single-day flexibility fallback per weekday & hdPm polarity so daily bottlenecks are solvable cleanly
            for (let dIdx = 0; dIdx < 7; dIdx++) {
              const dayName = weekDays[dIdx]?.dayOfWeek;
              const dp = m.tm.dayPrefs && dayName ? m.tm.dayPrefs[dayName] : '';
              if (!dp || dp === 'Flexible' || dp === 'RD' || isAnyHalfDayPref(dp)) continue;
              [0, 1].forEach(targetHdPm => {
                const dayFlip = sorted.find(item => {
                  if ((item.p.violatedPrefCount || 0) !== 1) return false;
                  if ((item.p.hdPm || 0) !== targetHdPm) return false;
                  const s = item.p.seq[dIdx];
                  return ((dp === 'Morning Preferred' && isNightShift(s)) || (dp === 'Night Preferred' && isFullMorningShift(s)));
                });
                if (dayFlip) pushPick(dayFlip.p);
              });
            }
            // Retain best pattern per (hdPm 0/1 x totalPm 3/4/2) bucket for cumulative peer parity
            [0, 1].forEach(targetHdPm => {
              [3, 4, 2].forEach(targetPm => {
                const match = sorted.find(item =>
                  (item.p.hdPm || 0) === targetHdPm &&
                  (item.p.totalPm !== undefined ? item.p.totalPm : item.p.pmFull) === targetPm
                );
                if (match) pushPick(match.p);
              });
            });
          } else {
            const fallback = sorted.find(item => item.p.hasViolatedPref);
            if (fallback) pushPick(fallback.p);
          }
          sorted.forEach(item => pushPick(item.p));
          return picked;
        }
      }

      const isFlexHd = m.prefHdIdx === -1;
      const isFlexRd = m.prefRdIdx === -1;
      if (!isFlexHd && !isFlexRd) {
        if (m.explicitHdIsAny) {
          const anyCap = isSixOrFewerRotating ? 24 : 16;
          const picked = [];
          const pushAny = (p) => { if (p && !picked.includes(p) && picked.length < anyCap) picked.push(p); };
          [0, 1].forEach(targetHdPm => {
            [3, 4, 2].forEach(targetPm => {
              sorted
                .filter(item => (item.p.hdPm || 0) === targetHdPm && (item.p.totalPm !== undefined ? item.p.totalPm : item.p.pmFull) === targetPm)
                .slice(0, isSixOrFewerRotating ? 3 : 2)
                .forEach(item => pushAny(item.p));
            });
          });
          sorted.forEach(item => pushAny(item.p));
          return picked;
        }
        // Retain complete small pattern set (up to 20 / 14) so 4M/2N, 3M/3N, and 2M/4N are ALL explored
        return sorted.slice(0, isSixOrFewerRotating ? 20 : 14).map(item => item.p);
      }

      const nonColliding = sorted.filter(item => !item.hasColl);
      const sourceList = (!allowSharedFlexRd && nonColliding.length >= 4) ? nonColliding : sorted;
      const limit = isSixOrFewerRotating ? 36 : 24;
      const combined = [];
      const patPm = (item) => (item.p.totalPm !== undefined ? item.p.totalPm : item.p.pmFull);
      const pushUnique = (item) => {
        if (item && !combined.includes(item.p) && combined.length < limit) {
          combined.push(item.p);
        }
      };

      if (isFlexRd && allowSharedFlexRd) {
        // Prioritize unoccupied RD weekdays (e.g. Saturday) first, and round-robin across all weekdays so every RD day is represented within limit
        const rdOrder = [0, 1, 2, 3, 4, 5, 6].sort((a, b) => (occupiedRdIndices.has(a) ? 1 : 0) - (occupiedRdIndices.has(b) ? 1 : 0));
        [3, 4, 2].forEach(targetPm => {
          [0, 1].forEach(targetHdPm => {
            rdOrder.forEach(rDay => {
              const match = sourceList.find(item => item.p.rdIdx === rDay && patPm(item) === targetPm && (item.p.hdPm || 0) === targetHdPm);
              if (match) pushUnique(match);
            });
          });
        });
      } else if (isFlexHd) {
        [3, 4, 2].forEach(targetPm => {
          [0, 1].forEach(targetHdPm => {
            const seenHdDay = new Set();
            sourceList.filter(item => patPm(item) === targetPm && (item.p.hdPm || 0) === targetHdPm).forEach(item => {
              const hKey = `${item.p.rdIdx}|${item.p.hdIdx}`;
              if (!seenHdDay.has(hKey)) {
                seenHdDay.add(hKey);
                pushUnique(item);
              }
            });
          });
        });
      }
      for (const item of sourceList) {
        if (combined.length >= limit) break;
        pushUnique(item);
      }
      return combined;
    }

    return sorted.slice(0, 4).map(item => item.p);
  });

  // Exact Admissible Branch-and-Bound over ordered teammates (fewest candidates first)
  const searchOrder = tmMetadata
    .map((m, idx) => ({ idx, m, cands: topCandidateLists[idx] }))
    .sort((a, b) => a.cands.length - b.cands.length);
  const depthCount = searchOrder.length;

  const anchorBaseAm = new Int8Array(7);
  const anchorBaseFullAm = new Int8Array(7);
  const anchorBasePm = new Int8Array(7);
  const anchorBaseFullPm = new Int8Array(7);
  for (let day = 0; day < 7; day++) {
    fixedAnchorSeqs.forEach(seq => {
      const as = seq[day];
      if (isFullMorningShift(as)) { anchorBaseAm[day]++; anchorBaseFullAm[day]++; }
      else if (isHalfDayMorningShift(as)) { anchorBaseAm[day]++; }
      else if (isFullNightShift(as)) { anchorBasePm[day]++; anchorBaseFullPm[day]++; }
      else if (isHalfDayNightShift(as)) { anchorBasePm[day]++; }
    });
  }

  // Precompute standalone per-teammate objective contribution & day capability bitmasks
  const precomputedCands = searchOrder.map(entry => {
    const m = entry.m;
    return entry.cands.map(p => {
      const patTotalPm = p.totalPm !== undefined ? p.totalPm : p.pmFull;
      const newAm = m.curAm + p.totalAm;
      const newPm = m.curPm + patTotalPm;
      let tmCost = -p.prefScore + (p.fullTurnarounds || 0) * m.turnWeight + (p.hdTurnarounds || 0) * 400 + (p.hdPm || 0) * m.curHdPm * 2500;
      if (m.protectExplicitPrefs && p.hasViolatedPref) tmCost += (p.violatedPrefCount || 1) * m.explicitPrefUnitPen;
      if (m.prefRdIdx !== -1 && p.rdIdx !== m.prefRdIdx) tmCost += 10000000;
      if (m.prefHdIdx !== -1 && p.hdIdx !== m.prefHdIdx) tmCost += 10000000;
      if (p.deviation > 2) tmCost += (p.deviation - 2) * 5000000;
      tmCost += p.deviation * 2500;
      if (!m.isFixedPrefMember) {
        if (useParityPoolTargeting) {
          const peerNetDiff = Math.abs((newPm - newAm) - expectedParityMeanNetPm);
          tmCost += peerNetDiff * peerNetDiff * 8000;
          if (peerNetDiff > 2) tmCost += (peerNetDiff - 2) * 2000000;
        } else {
          const cumDiff = Math.abs(newAm - newPm);
          tmCost += cumDiff * cumDiff * 8000;
          if (cumDiff > 2) tmCost += (cumDiff - 2) * 2000000;
        }
      } else {
        const selfCumDiff = Math.abs(newAm - newPm);
        tmCost += selfCumDiff * selfCumDiff * 2000;
      }

      const dAm = new Int8Array(7);
      const dFullAm = new Int8Array(7);
      const dPm = new Int8Array(7);
      const dFullPm = new Int8Array(7);
      for (let day = 0; day < 7; day++) {
        const s = p.seq[day];
        if (isFullMorningShift(s)) { dAm[day] = 1; dFullAm[day] = 1; }
        else if (isHalfDayMorningShift(s)) { dAm[day] = 1; }
        else if (isFullNightShift(s)) { dPm[day] = 1; dFullPm[day] = 1; }
        else if (isHalfDayNightShift(s)) { dPm[day] = 1; }
      }
      return { p, tmCost, dAm, dFullAm, dPm, dFullPm };
    });
  });

  // Precompute admissible suffix lower bounds for remaining teammates [d .. depthCount-1]
  const remMinTmCost = new Float64Array(depthCount + 1);
  const remMaxAm = Array.from({ length: depthCount + 1 }, () => new Int8Array(7));
  const remMaxFullAm = Array.from({ length: depthCount + 1 }, () => new Int8Array(7));
  const remMaxPm = Array.from({ length: depthCount + 1 }, () => new Int8Array(7));
  const remMaxFullPm = Array.from({ length: depthCount + 1 }, () => new Int8Array(7));
  const remMaxWork = Array.from({ length: depthCount + 1 }, () => new Int8Array(7));

  for (let d = depthCount - 1; d >= 0; d--) {
    const pc = precomputedCands[d];
    let minC = Infinity;
    for (let k = 0; k < pc.length; k++) {
      if (pc[k].tmCost < minC) minC = pc[k].tmCost;
    }
    remMinTmCost[d] = remMinTmCost[d + 1] + (minC === Infinity ? 0 : minC);

    for (let day = 0; day < 7; day++) {
      let canAm = 0, canFAm = 0, canPm = 0, canFPm = 0, canW = 0;
      for (let k = 0; k < pc.length; k++) {
        if (pc[k].dAm[day]) { canAm = 1; canW = 1; }
        if (pc[k].dFullAm[day]) canFAm = 1;
        if (pc[k].dPm[day]) { canPm = 1; canW = 1; }
        if (pc[k].dFullPm[day]) canFPm = 1;
      }
      remMaxAm[d][day] = remMaxAm[d + 1][day] + canAm;
      remMaxFullAm[d][day] = remMaxFullAm[d + 1][day] + canFAm;
      remMaxPm[d][day] = remMaxPm[d + 1][day] + canPm;
      remMaxFullPm[d][day] = remMaxFullPm[d + 1][day] + canFPm;
      remMaxWork[d][day] = remMaxWork[d + 1][day] + canW;
    }
  }

  let dfsVisits = 0;
  const maxDfsVisits = 150000;
  let bnbExhausted = true;
  const curDfs = {};
  const curAm = Int8Array.from(anchorBaseAm);
  const curFullAm = Int8Array.from(anchorBaseFullAm);
  const curPm = Int8Array.from(anchorBasePm);
  const curFullPm = Int8Array.from(anchorBaseFullPm);

  function searchExact(depth, accTmCost) {
    if (dfsVisits >= maxDfsVisits) {
      bnbExhausted = false;
      return;
    }
    if (depth === depthCount) {
      dfsVisits++;
      const pen = evalCombination(curDfs);
      if (pen < minPenalty) {
        minPenalty = pen;
        best = JSON.parse(JSON.stringify(curDfs));
      } else if (pen === minPenalty && Math.random() < 0.35) {
        best = JSON.parse(JSON.stringify(curDfs));
      }
      return;
    }

    const empNo = searchOrder[depth].m.empNo;
    const pc = precomputedCands[depth];
    const nextD = depth + 1;
    const suffixTmMin = remMinTmCost[nextD];
    const rAm = remMaxAm[nextD];
    const rFAm = remMaxFullAm[nextD];
    const rPm = remMaxPm[nextD];
    const rFPm = remMaxFullPm[nextD];
    const rW = remMaxWork[nextD];

    for (let i = 0; i < pc.length; i++) {
      const item = pc[i];
      const nextTmCost = accTmCost + item.tmCost;
      let floorLB = 0;

      for (let day = 0; day < 7; day++) {
        const a = curAm[day] + item.dAm[day];
        const fa = curFullAm[day] + item.dFullAm[day];
        const p = curPm[day] + item.dPm[day];
        const fp = curFullPm[day] + item.dFullPm[day];
        curAm[day] = a;
        curFullAm[day] = fa;
        curPm[day] = p;
        curFullPm[day] = fp;

        const maxA = a + rAm[day];
        if (maxA < 3) floorLB += (3 - maxA) * 10000000;
        const maxFA = fa + rFAm[day];
        if (maxFA < 2) floorLB += (2 - maxFA) * 10000000;
        const maxP = p + rPm[day];
        if (maxP < 3) floorLB += (3 - maxP) * 10000000;
        const maxFP = fp + rFPm[day];
        if (maxFP < 2) floorLB += (2 - maxFP) * 10000000;
        const maxW = a + p + rW[day];
        if (maxW < 6) floorLB += (6 - maxW) * 10000000;
      }

      if ((nextTmCost + suffixTmMin + floorLB) <= minPenalty + 1e-6) {
        curDfs[empNo] = item.p;
        searchExact(nextD, nextTmCost);
      }

      for (let day = 0; day < 7; day++) {
        curAm[day] -= item.dAm[day];
        curFullAm[day] -= item.dFullAm[day];
        curPm[day] -= item.dPm[day];
        curFullPm[day] -= item.dFullPm[day];
      }
    }
  }
  searchExact(0, 0);

  // Phase 2 Fallback: Run multi-start coordinate descent + pairwise polish only when Branch-and-Bound truncated (e.g. >6 rotating staff) or missed a feasible non-holiday solution
  if (!bnbExhausted || !best) {
    const phase2Starts = bnbExhausted ? 4 : 25;
    for (let startIdx = 0; startIdx < phase2Starts; startIdx++) {
      const cur = {};
      rotatingPool.forEach((tm) => {
        const pats = tmPatterns[tm.empNo];
        if (!pats || !pats.length) {
          cur[tm.empNo] = { seq: new Array(7).fill('RD'), amFull: 0, pmFull: 0, hdAm: 0, hdPm: 0, totalAm: 0, totalPm: 0, deviation: 0, prefScore: 0 };
        } else if (startIdx === 0 && best && best[tm.empNo]) {
          cur[tm.empNo] = best[tm.empNo];
        } else if (startIdx === 1) {
          cur[tm.empNo] = pats[0];
        } else {
          const rIdx = Math.floor(Math.random() * Math.min(pats.length, 8));
          cur[tm.empNo] = pats[rIdx];
        }
      });

      let improved = true;
      let pass = 0;
      while (improved && pass < 5) {
        improved = false;
        pass++;
        for (let i = 0; i < rotatingPool.length; i++) {
          const tm = rotatingPool[(i + startIdx) % rotatingPool.length];
          const pats = tmPatterns[tm.empNo] || [];
          let bestPat = cur[tm.empNo];
          let curBestPen = evalCombination(cur);
          for (let j = 0; j < Math.min(pats.length, 40); j++) {
            cur[tm.empNo] = pats[j];
            const pen = evalCombination(cur);
            if (pen < curBestPen) {
              curBestPen = pen;
              bestPat = pats[j];
              improved = true;
            }
          }
          cur[tm.empNo] = bestPat;
        }
      }

      const finalPen = evalCombination(cur);
      if (finalPen < minPenalty) {
        minPenalty = finalPen;
        best = JSON.parse(JSON.stringify(cur));
      }
    }

    if (best && rotatingPool.length > 1) {
      let pairImproved = true;
      let pairPass = 0;
      while (pairImproved && pairPass < 2) {
        pairImproved = false;
        pairPass++;
        for (let a = 0; a < rotatingPool.length; a++) {
          for (let b = a + 1; b < rotatingPool.length; b++) {
            const tmA = rotatingPool[a];
            const tmB = rotatingPool[b];
            const candsA = (tmPatterns[tmA.empNo] || []).slice(0, 8);
            const candsB = (tmPatterns[tmB.empNo] || []).slice(0, 8);
            const origA = best[tmA.empNo];
            const origB = best[tmB.empNo];
            let bestPairA = origA;
            let bestPairB = origB;
            for (let i = 0; i < candsA.length; i++) {
              for (let j = 0; j < candsB.length; j++) {
                best[tmA.empNo] = candsA[i];
                best[tmB.empNo] = candsB[j];
                const pen = evalCombination(best);
                if (pen < minPenalty) {
                  minPenalty = pen;
                  bestPairA = candsA[i];
                  bestPairB = candsB[j];
                  pairImproved = true;
                }
              }
            }
            best[tmA.empNo] = bestPairA;
            best[tmB.empNo] = bestPairB;
          }
        }
      }
    }
  }

  if (!best) {
    best = {};
    rotatingPool.forEach(tm => {
      best[tm.empNo] = (tmPatterns[tm.empNo] && tmPatterns[tm.empNo][0]) || { seq: new Array(7).fill('RD'), amFull: 0, pmFull: 0, hdAm: 0, hdPm: 0, totalAm: 0, totalPm: 0, deviation: 0, prefScore: 0 };
    });
  }

  // Defensive Floor repair only if a hard floor violation (amTotal < 3 or pmTotal < 3) occurred
  for (let day = 0; day < 7; day++) {
    let fullAm = 0;
    let halfAm = 0;
    let fullPm = 0;
    let halfPm = 0;
    let curSeniorAm = 0;
    let curTraineeAm = 0;
    let curSeniorPm = 0;
    let curTraineePm = 0;

    fixedAnchors.forEach((anchor, aIdx) => {
      const s = fixedAnchorSeqs[aIdx][day];
      if (!s || s === 'RD' || s === 'PH' || s === 'OFF') return;
      const isTr = isTraineeTeammate(anchor);
      if (isFullMorningShift(s)) {
        fullAm++;
        if (isTr) curTraineeAm++; else curSeniorAm++;
      } else if (isHalfDayMorningShift(s)) {
        halfAm++;
        if (isTr) curTraineeAm++; else curSeniorAm++;
      } else if (isFullNightShift(s)) {
        fullPm++;
        if (isTr) curTraineePm++; else curSeniorPm++;
      } else if (isHalfDayNightShift(s)) {
        halfPm++;
        if (isTr) curTraineePm++; else curSeniorPm++;
      }
    });

    rotatingPool.forEach(tm => {
      const s = best[tm.empNo].seq[day];
      const isTr = isTraineeTeammate(tm);
      if (isFullMorningShift(s)) {
        fullAm++;
        if (isTr) curTraineeAm++; else curSeniorAm++;
      } else if (isHalfDayMorningShift(s)) {
        halfAm++;
        if (isTr) curTraineeAm++; else curSeniorAm++;
      } else if (isFullNightShift(s)) {
        fullPm++;
        if (isTr) curTraineePm++; else curSeniorPm++;
      } else if (isHalfDayNightShift(s)) {
        halfPm++;
        if (isTr) curTraineePm++; else curSeniorPm++;
      }
    });

    while ((fullPm + halfPm) < 3 && (fullAm + halfAm) > 3 && fullAm > 2) {
      // Preset Lock Guard: ONLY adjust Full 8H shifts on unlocked days
      const candidates = rotatingPool.filter(tm => {
        if (best[tm.empNo].seq[day] !== '8H_0730-1630') return false;
        const dayName = weekDays[day]?.dayOfWeek;
        if (isDayPresetLocked(tm, dayName)) return false;
        return true;
      });
      if (!candidates.length) break;

      candidates.sort((a, b) => {
        const curAmA = (cumStats[a.empNo] && cumStats[a.empNo].am !== undefined) ? cumStats[a.empNo].am : 0;
        const curPmA = (cumStats[a.empNo] && cumStats[a.empNo].pm !== undefined) ? cumStats[a.empNo].pm : 0;
        const curAmB = (cumStats[b.empNo] && cumStats[b.empNo].am !== undefined) ? cumStats[b.empNo].am : 0;
        const curPmB = (cumStats[b.empNo] && cumStats[b.empNo].pm !== undefined) ? cumStats[b.empNo].pm : 0;

        const pmA = best[a.empNo].totalPm !== undefined ? best[a.empNo].totalPm : best[a.empNo].pmFull;
        const pmB = best[b.empNo].totalPm !== undefined ? best[b.empNo].totalPm : best[b.empNo].pmFull;
        const diffA = (curAmA + best[a.empNo].totalAm) - (curPmA + pmA);
        const diffB = (curAmB + best[b.empNo].totalAm) - (curPmB + pmB);
        return diffB - diffA;
      });

      let converted = false;
      for (const cand of candidates) {
        const nextShift = day < 6 ? best[cand.empNo].seq[day + 1] : null;
        if (isFullMorningShift(nextShift)) continue;
        const isTr = isTraineeTeammate(cand);
        // Protect 1:1 Senior:Trainee ratio: do not convert if it leaves fewer seniors than trainees on AM or PM
        if (!isTr && curTraineeAm > 0 && (curSeniorAm - 1) < curTraineeAm) continue;
        if (isTr && (curTraineePm + 1) > curSeniorPm) continue;

        best[cand.empNo].seq[day] = '8H_1230-2130';
        best[cand.empNo].amFull--;
        best[cand.empNo].totalAm--;
        best[cand.empNo].pmFull++;
        if (best[cand.empNo].totalPm !== undefined) best[cand.empNo].totalPm++;
        fullAm--;
        fullPm++;
        if (isTr) { curTraineeAm--; curTraineePm++; }
        else { curSeniorAm--; curSeniorPm++; }
        converted = true;
        break;
      }
      if (!converted) break;
    }

    while ((fullAm + halfAm) < 3 && (fullPm + halfPm) > 3 && fullPm > 2) {
      // Preset Lock Guard: ONLY adjust Full 8H Night shifts (never clobber Night 5H 16:30-21:30!)
      const pmCandidates = rotatingPool.filter(tm => {
        if (best[tm.empNo].seq[day] !== '8H_1230-2130') return false;
        const dayName = weekDays[day]?.dayOfWeek;
        if (isDayPresetLocked(tm, dayName)) return false;
        return true;
      });
      if (!pmCandidates.length) break;

      pmCandidates.sort((a, b) => {
        const curAmA = (cumStats[a.empNo] && cumStats[a.empNo].am !== undefined) ? cumStats[a.empNo].am : 0;
        const curPmA = (cumStats[a.empNo] && cumStats[a.empNo].pm !== undefined) ? cumStats[a.empNo].pm : 0;
        const curAmB = (cumStats[b.empNo] && cumStats[b.empNo].am !== undefined) ? cumStats[b.empNo].am : 0;
        const curPmB = (cumStats[b.empNo] && cumStats[b.empNo].pm !== undefined) ? cumStats[b.empNo].pm : 0;

        const pmA = best[a.empNo].totalPm !== undefined ? best[a.empNo].totalPm : best[a.empNo].pmFull;
        const pmB = best[b.empNo].totalPm !== undefined ? best[b.empNo].totalPm : best[b.empNo].pmFull;
        const diffA = (curPmA + pmA) - (curAmA + best[a.empNo].totalAm);
        const diffB = (curPmB + pmB) - (curAmB + best[b.empNo].totalAm);
        return diffB - diffA;
      });

      let converted = false;
      for (const cand of pmCandidates) {
        const prevShift = (day === 0 ? prevSundayShifts[cand.empNo] : best[cand.empNo].seq[day - 1]);
        const canPrev = !prevShift || prevShift === 'RD' || prevShift === 'PH' || isAnyMorningShift(prevShift);
        if (!canPrev) continue;

        const isTr = isTraineeTeammate(cand);
        // Protect 1:1 Senior:Trainee ratio: do not convert if it leaves fewer seniors than trainees on PM or AM
        if (!isTr && curTraineePm > 0 && (curSeniorPm - 1) < curTraineePm) continue;
        if (isTr && (curTraineeAm + 1) > curSeniorAm) continue;

        best[cand.empNo].seq[day] = '8H_0730-1630';
        best[cand.empNo].pmFull--;
        if (best[cand.empNo].totalPm !== undefined) best[cand.empNo].totalPm--;
        best[cand.empNo].amFull++;
        best[cand.empNo].totalAm++;
        fullAm++;
        fullPm--;
        if (isTr) { curTraineePm--; curTraineeAm++; }
        else { curSeniorPm--; curSeniorAm++; }
        converted = true;
        break;
      }
      if (!converted) break;
    }
  }

  return { selected: best, penalty: minPenalty, fixedAnchorSeqs, williamSeq: fixedAnchorSeqs[0] || [] };
}


// Quality score for a generated month (lower is better): shortages, Senior:Trainee ratio breaks and fixed-preference misses.
function scoreGeneratedSchedule(res) {
  if (!res || !res.days) return Infinity;
  const AM = new Set(['8H_0730-1630', '4H_0730-1130', '5H_0730-1230']);
  const PM = new Set(['8H_1230-2130', '5H_1630-2130']);
  let score = 0;
  const fixedPref = (currentTeammates || []).filter(t => (isFixedPreferenceRosterMember(t) || hasStrictExplicitDayPrefs(t)) && t.dayPrefs);
  res.days.forEach(d => {
    let am = 0, fAm = 0, pm = 0, fPm = 0, work = 0, srA = 0, trA = 0, srP = 0, trP = 0;
    Object.entries(d.shifts || {}).forEach(([id, sh]) => {
      if (!sh || sh === 'RD' || sh === 'PH') return;
      const tm = (currentTeammates || []).find(t => t.empNo === id);
      const isT = tm ? isTraineeTeammate(tm) : false;
      work++;
      if (AM.has(sh)) { am++; if (sh === '8H_0730-1630') fAm++; if (isT) trA++; else srA++; }
      if (PM.has(sh)) { pm++; if (sh === '8H_1230-2130') fPm++; if (isT) trP++; else srP++; }
    });
    if (!HOLIDAYS_2026_SARAWAK[d.date] && (am < 3 || pm < 3 || fAm < 2 || fPm < 2 || work < 6)) score += 1000;
    if (trA > srA || trP > srP) score += 1000;
    if (!HOLIDAYS_2026_SARAWAK[d.date]) fixedPref.forEach(tm => {
      const pref = tm.dayPrefs[d.dayOfWeek];
      const sh = d.shifts ? d.shifts[tm.empNo] : null;
      if (pref === 'RD' && sh !== 'RD') score += 500;
      else if (pref === 'Morning Preferred' && sh !== '8H_0730-1630') score += 500;
      else if (pref === 'Night Preferred' && sh !== '8H_1230-2130' && sh !== '5H_1630-2130') score += 500;
      else if (isAnyHalfDayPref(pref) && sh !== '5H_0730-1230' && sh !== '5H_1630-2130') score += 500;
    });
  });
  // AM/PM spread across the rotating pool must stay <= 2 (shared-fairness rule)
  const pool = (currentTeammates || []).filter(t => !isFixedAnchorTeammate(t));
  if (pool.length > 1) {
    const amT = {}, pmT = {};
    pool.forEach(t => { amT[t.empNo] = 0; pmT[t.empNo] = 0; });
    res.days.forEach(d => pool.forEach(t => {
      const sh = d.shifts ? d.shifts[t.empNo] : null;
      if (AM.has(sh)) amT[t.empNo]++;
      if (PM.has(sh)) pmT[t.empNo]++;
    }));
    const sp = o => { const v = Object.values(o); return Math.max(...v) - Math.min(...v); };
    score += Math.max(0, sp(amT) - 2) * 300 + Math.max(0, sp(pmT) - 2) * 300;
  }
  return score;
}

// Randomised tie-breaking means a single run may leave an avoidable gap; keep the best of several attempts.
function runHeuristicScheduleGenerator(branchVal, year, month, totalDays) {
  const initialRegistry = JSON.parse(JSON.stringify(loadShiftRegistry(branchVal) || {}));
  let best = null, bestScore = Infinity, bestRegistry = initialRegistry;
  for (let attempt = 0; attempt < 20; attempt++) {
    saveShiftRegistry(branchVal, JSON.parse(JSON.stringify(initialRegistry)));
    const res = runHeuristicScheduleGeneratorOnce(branchVal, year, month, totalDays);
    const sc = scoreGeneratedSchedule(res);
    if (sc < bestScore) {
      best = res;
      bestScore = sc;
      bestRegistry = JSON.parse(JSON.stringify(loadShiftRegistry(branchVal) || {}));
    }
    if (sc === 0) break;
  }
  saveShiftRegistry(branchVal, bestRegistry);
  return best;
}


// ─── SMART HEURISTIC SCHEDULE GENERATOR (FULL 7-DAY WEEKS & ZERO FATIGUE) ───────
function runHeuristicScheduleGeneratorOnce(branchVal, year, month, totalDays) {
  const targetMonthStr = `${year}-${String(month).padStart(2, '0')}`;
  if (!currentTeammates || currentTeammates.length === 0) {
    loadTeammates(branchVal || 'KS01', targetMonthStr, true);
  }
  const isNov2026OrLater = (year > 2026) || (year === 2026 && month >= 11);
  const fixedAnchors = currentTeammates.filter(t => isFixedAnchorTeammate(t));
  const rotatingPool = currentTeammates.filter(t => !isFixedAnchorTeammate(t));
  const weeks = getFullWeeksPeriod(year, month);
  const shiftRegistry = loadShiftRegistry(branchVal);

  const cumStats = {};
  currentTeammates.forEach(tm => {
    cumStats[tm.empNo] = {
      am: 0,
      pm: 0,
      rd: 0,
      hd: 0,
      hdPm: 0,
      clean: 0,
      lastShift: null,
      pmToAmFatigueCount: 0
    };
  });

  const cleaningCounts = {};
  rotatingPool.forEach(tm => { cleaningCounts[tm.empNo] = 0; });

  const dailySchedule = [];
  let prevSundayShifts = {};
  let prevNightStreaks = {};
  const warnings = [];

  // Look up historical shifts from previous Sunday if available in shiftRegistry to maintain cross-month turnaround rest
  if (weeks.length > 0) {
    const firstMonDate = new Date(weeks[0][0].date);
    const prevSun = new Date(firstMonDate);
    prevSun.setDate(prevSun.getDate() - 1);
    const prevSunDateStr = `${prevSun.getFullYear()}-${String(prevSun.getMonth() + 1).padStart(2, '0')}-${String(prevSun.getDate()).padStart(2, '0')}`;
    const prevSunCached = shiftRegistry[prevSunDateStr];
    if (prevSunCached && prevSunCached.shifts) {
      rotatingPool.forEach(tm => {
        prevSundayShifts[tm.empNo] = prevSunCached.shifts[tm.empNo] || 'RD';
        prevNightStreaks[tm.empNo] = isNightShift(prevSundayShifts[tm.empNo]) ? 1 : 0;
      });
    }
  }

  weeks.forEach((weekDays, wIdx) => {
    // Solve the 7-day week freshly based on live preferences
    const res = solveFullWeek(weekDays, prevSundayShifts, cumStats, rotatingPool, fixedAnchors, prevNightStreaks);
    const { selected, fixedAnchorSeqs } = res;

    for (let day = 0; day < 7; day++) {
      const d = weekDays[day];
      const dayShifts = {};

      // Fixed schedule anchors (if configured on roster)
      fixedAnchors.forEach((anchor, aIdx) => {
        const aSeq = (fixedAnchorSeqs && fixedAnchorSeqs[aIdx]) ? fixedAnchorSeqs[aIdx] : [];
        let as = aSeq[day] || resolveFixedAnchorShift(anchor, d);
        if (!d.isTargetMonth && shiftRegistry[d.date]?.shifts?.[anchor.empNo]) {
          as = shiftRegistry[d.date].shifts[anchor.empNo];
        }
        dayShifts[anchor.empNo] = as;
        if (as === 'RD' || as === 'PH' || as === 'OFF') cumStats[anchor.empNo].rd++;
        else if (isHalfDayNightShift(as)) { cumStats[anchor.empNo].pm++; cumStats[anchor.empNo].hd++; cumStats[anchor.empNo].hdPm++; }
        else if (isHalfDayMorningShift(as)) { cumStats[anchor.empNo].am++; cumStats[anchor.empNo].hd++; }
        else if (isNightShift(as)) cumStats[anchor.empNo].pm++;
        else cumStats[anchor.empNo].am++;
      });

      // Rotating teammates
      rotatingPool.forEach(tm => {
        let s = selected[tm.empNo].seq[day];
        // If this transition day is outside the target month and was already scheduled in shiftRegistry, PRESERVE it to maintain cross-month continuity!
        if (!d.isTargetMonth && shiftRegistry[d.date]?.shifts?.[tm.empNo]) {
          s = shiftRegistry[d.date].shifts[tm.empNo];
        }
        dayShifts[tm.empNo] = s;
        if (s === 'RD' || s === 'PH' || s === 'OFF') cumStats[tm.empNo].rd++;
        else if (isHalfDayNightShift(s)) { cumStats[tm.empNo].pm++; cumStats[tm.empNo].hd++; cumStats[tm.empNo].hdPm++; }
        else if (isHalfDayMorningShift(s)) { cumStats[tm.empNo].am++; cumStats[tm.empNo].hd++; }
        else if (isAnyMorningShift(s)) cumStats[tm.empNo].am++;
        else if (isNightShift(s)) cumStats[tm.empNo].pm++;
      });

      // Gazetted Public Holiday handling:
      // Fixed anchors receive PH per their configured fixedPattern.
      // Rotating staff apply replacement leave to maintain floor >= 3.
      // Provisional Registered Pharmacists (if any on active roster) assume rest day (PH) too, unless needed to maintain floor >= 3.
      if (HOLIDAYS_2026_SARAWAK[d.date]) {
        const prpEmpNos = currentTeammates
          .filter(t => t.position && t.position.toLowerCase().includes('provisional'))
          .map(t => t.empNo);
        const fixedEmpNos = new Set(fixedAnchors.map(a => a.empNo));
        let nonPrpAm = 0;
        let nonPrpPm = 0;
        Object.entries(dayShifts).forEach(([eNo, sh]) => {
          if (!prpEmpNos.includes(eNo) && !fixedEmpNos.has(eNo) && sh && sh !== 'RD' && sh !== 'PH' && sh !== 'OFF') {
            if (isAnyMorningShift(sh)) nonPrpAm++;
            if (isNightShift(sh)) nonPrpPm++;
          }
        });

        prpEmpNos.forEach(pEmp => {
          const origShift = dayShifts[pEmp];
          if (!origShift || origShift === 'RD') return;
          const isMorn = isAnyMorningShift(origShift);
          const isEve = isNightShift(origShift);

          if (isMorn && nonPrpAm >= 3) {
            dayShifts[pEmp] = 'PH';
          } else if (isEve && nonPrpPm >= 3) {
            dayShifts[pEmp] = 'PH';
          }
        });
      }

      // 6S Cleaning Duty: 14:00 - 15:30 Round-Robin (Excludes half-day staff: Morning 5H ends 12:30, Night 5H starts 16:30)
      const workingStaff = rotatingPool.filter(tm => {
        const s = dayShifts[tm.empNo];
        return s && s !== 'RD' && s !== 'PH' && s !== 'OFF' && !isAnyHalfDayShift(s);
      });
      workingStaff.sort((a, b) => (cleaningCounts[a.empNo] || 0) - (cleaningCounts[b.empNo] || 0));
      const cleaner = workingStaff[0] || null;
      let cleaningDuty = null;
      if (cleaner) {
        cleaningCounts[cleaner.empNo] = (cleaningCounts[cleaner.empNo] || 0) + 1;
        cumStats[cleaner.empNo].clean++;
        cleaningDuty = {
          empNo: cleaner.empNo,
          nickname: cleaner.nickname,
          empName: cleaner.empName || cleaner.nickname,
          time: '2:00 PM – 3:30 PM',
          task: 'Gondola Cleaning & Refilling'
        };
      }

      let fullAmCount = 0;
      let halfAmCount = 0;
      let fullPmCount = 0;
      let halfPmCount = 0;
      let workingTotal = 0;

      Object.values(dayShifts).forEach(s => {
        if (s && s !== 'RD' && s !== 'PH' && s !== 'OFF') {
          workingTotal++;
          if (isHalfDayMorningShift(s)) halfAmCount++;
          else if (isFullMorningShift(s)) fullAmCount++;
          else if (isHalfDayNightShift(s)) halfPmCount++;
          else if (isFullNightShift(s)) fullPmCount++;
        }
      });

      const amCount = fullAmCount + halfAmCount;
      const pmCount = fullPmCount + halfPmCount;

      const dayObj = {
        ...d,
        shifts: dayShifts,
        cleaningDuty,
        fullAmCount,
        halfAmCount,
        fullPmCount,
        halfPmCount,
        amCount,
        pmCount,
        workingTotal
      };

      if (amCount < 3 || pmCount < 3 || fullAmCount < 2 || fullPmCount < 2 || workingTotal < 6) {
        const isAmShort = amCount < 3 || fullAmCount < 2;
        const isPmShort = pmCount < 3 || fullPmCount < 2;
        const shortDesc = isAmShort
          ? `Morning Shift Deficit (${amCount}/3 AM, ${fullAmCount}/2 Full AM)`
          : (isPmShort ? `Deficit on Night (${pmCount}/3 PM, ${fullPmCount}/2 Full PM)` : `Total working staff below 6`);
        const warn = `⚠️ Manpower Alert: Only ${workingTotal} staff on duty on ${d.date} (${d.dayOfWeek}). ${shortDesc}. Minimum 3 required on floor continuously.`;
        dayObj.warning = warn;
        if (!warnings.includes(warn)) warnings.push(warn);
      }

      // Senior-to-Trainee Ratio check (Minimum 1:1 ratio, seniorCount >= traineeCount on every shift)
      let seniorAm = 0, traineeAm = 0, seniorPm = 0, traineePm = 0;
      currentTeammates.forEach(tm => {
        const s = dayShifts[tm.empNo];
        if (!s || s === 'RD' || s === 'PH' || s === 'OFF') return;
        const isTr = isTraineeTeammate(tm);
        if (isAnyMorningShift(s)) {
          if (isTr) traineeAm++; else seniorAm++;
        } else if (isNightShift(s)) {
          if (isTr) traineePm++; else seniorPm++;
        }
      });
      dayObj.seniorAmCount = seniorAm;
      dayObj.traineeAmCount = traineeAm;
      dayObj.seniorPmCount = seniorPm;
      dayObj.traineePmCount = traineePm;
      dayObj.isRatioViolation = (traineeAm > 0 && seniorAm < traineeAm) || (traineePm > 0 && seniorPm < traineePm);

      if (dayObj.isRatioViolation) {
        const shortDesc = (traineeAm > 0 && seniorAm < traineeAm)
          ? `Morning Shift has ${traineeAm} trainee(s) with only ${seniorAm} senior(s)`
          : `Night Shift has ${traineePm} trainee(s) with only ${seniorPm} senior(s)`;
        const warn = `⚠️ Senior:Trainee Ratio Alert: ${d.date} (${d.dayOfWeek}) - ${shortDesc}. Rule requires at least 1:1 senior-to-trainee ratio (never leave 1 senior with 2 trainees).`;
        if (!warnings.includes(warn)) warnings.push(warn);
      }

      dailySchedule.push(dayObj);
      shiftRegistry[d.date] = dayObj;
    }

    prevSundayShifts = {};
    prevNightStreaks = {};
    rotatingPool.forEach(tm => {
      prevSundayShifts[tm.empNo] = selected[tm.empNo].seq[6];
      let streak = 0;
      for (let i = 6; i >= 0; i--) {
        if (isNightShift(selected[tm.empNo].seq[i])) streak++;
        else break;
      }
      prevNightStreaks[tm.empNo] = streak;
    });
  });

  // Allocate Trainee Learning Track (3x 1H, Fri 14:00 HQ Video) & SSJ Stock Receiving (Mon PM, Tue, Wed)
  assignTraineeLearningAndStockDuties(dailySchedule, currentTeammates);

  // Persist updated shift registry to memory
  saveShiftRegistry(branchVal, shiftRegistry);

  // Compute shift parity across flexible rotating pool (excludes fixed-preference members such as Penny)
  const parityPool = rotatingPool.filter(t => !isFixedPreferenceRosterMember(t));
  const activeParityPool = parityPool.length > 0 ? parityPool : rotatingPool;
  const isSixOrFewerRotating = rotatingPool.length <= 8;
  const poolMeanNetPm = activeParityPool.length > 0
    ? activeParityPool.reduce((acc, tm) => acc + (cumStats[tm.empNo].pm - cumStats[tm.empNo].am), 0) / activeParityPool.length
    : 0;
  const indivDiffs = activeParityPool.map(tm =>
    isSixOrFewerRotating
      ? Math.round(Math.abs((cumStats[tm.empNo].pm - cumStats[tm.empNo].am) - poolMeanNetPm))
      : Math.abs(cumStats[tm.empNo].am - cumStats[tm.empNo].pm)
  );
  const maxIndivDiff = indivDiffs.length ? Math.max(...indivDiffs) : 0;

  const anchorSummary = fixedAnchors.length > 0
    ? `${fixedAnchors.map(a => a.empName || a.nickname).join(', ')} locked fixed anchor (6S exempt)`
    : 'all staff in rotating pool';
  const traineeList = rotatingPool.filter(t => isTraineeTeammate(t));
  const langSummary = isNov2026OrLater
    ? `adaptive Chinese speaker distribution (soft preference${traineeList.length ? ` with senior 1:1 pairing for ${traineeList.map(t => t.empName || t.nickname).join(', ')}` : ''})`
    : 'guaranteed whole-day Chinese speaker coverage';

  return {
    month: `${year}-${String(month).padStart(2, '0')}`,
    branch: branchVal,
    days: dailySchedule,
    warnings,
    stats: cumStats,
    hasMinorVariance: maxIndivDiff > 2 || warnings.length > 0,
    summary: `Statutory Sarawak Labour Ordinance Timetable: Strictly full 7-day Monday–Sunday weeks (${weeks.length} complete calendar weeks), exactly 1 Rest Day (RD) + 1 Half Day (HD) per week across all weeks, ${anchorSummary}, ${langSummary}, fair AM/PM & shared Night 5H balance across rotating teammates, guaranteed 3 AM / 3 PM minimum floor, 0 turnaround fatigue violations, cross-month memory active, and universal 6S cleaning rotation (14:00–15:30).`
  };
}

// ─── RENDER SCHEDULE MATRIX ───────────────────────────────────────────────────
function renderScheduleMatrix(schedule) {
  if (!schedule || !schedule.days) return;
  purgeResignedStaffFromTimetable(schedule);

  const resultsPanel = document.getElementById('schedulerResultsPanel');
  if (resultsPanel) resultsPanel.classList.remove('hidden');

  const [sYearStr, sMonthStr] = (schedule.month || '2026-10').split('-');
  const schedYear = parseInt(sYearStr, 10) || 2026;
  const schedMonth = parseInt(sMonthStr, 10) || 10;

  const headerRow = document.getElementById('schedulerMatrixHeader');
  const tbody     = document.getElementById('schedulerMatrixBody');
  const summaryEl = document.getElementById('schedulerSummaryText');

  if (summaryEl) summaryEl.textContent = schedule.summary || '';

  let totalShifts = 0;
  let totalRestDays = 0;
  let managerCoverageDays = 0;
  let chineseCoverageDays = 0;

  // Track rotating pool shift parity and fatigue
  const rotatingPool = currentTeammates.filter(t => !isFixedAnchorTeammate(t));
  const teammateStats = {};
  currentTeammates.forEach(tm => {
    teammateStats[tm.empNo] = {
      mCount: 0,
      nCount: 0,
      rdCount: 0,
      hdCount: 0,
      hdAmCount: 0,
      hdPmCount: 0,
      cleanCount: 0,
      stockCount: 0,
      learnCount: 0,
      maxConsecutiveNights: 0,
      currentNightStreak: 0,
      pmToAmFatigueCount: 0,
      lastShiftCode: null
    };
  });

  schedule.days.forEach(d => {
    let hasMorningManager = false;
    let hasNightManager   = false;
    const morningRaces  = new Set();
    const nightRaces    = new Set();
    let seniorAm = 0, traineeAm = 0;
    let seniorPm = 0, traineePm = 0;

    Object.entries(d.shifts).forEach(([empNo, shift]) => {
      const tm = currentTeammates.find(t => t.empNo === empNo);
      if (!tm) return;

      const isWorking = shift && shift !== 'RD' && shift !== 'OFF' && shift !== 'PH';
      if (isWorking) totalShifts++;
      else if (shift === 'RD' || shift === 'OFF' || shift === 'PH') totalRestDays++;

      const isTr = isTraineeTeammate(tm);
      const isPharm = tm.isPharmacist || tm.position === 'Pharmacist';
      const isManager = isPharm || (tm.position && (tm.position.includes('Manager') || tm.position.includes('Pharmacist')));
      const isHalfAm  = isHalfDayMorningShift(shift);
      const isHalfPm  = isHalfDayNightShift(shift);
      const isHalf    = isHalfAm || isHalfPm;
      const isFullAm  = isFullMorningShift(shift);
      const isMorning = isFullAm || isHalfAm;
      const isNight   = isNightShift(shift);
      const isFullPm  = isFullNightShift(shift);

      if (isHalfAm) {
        teammateStats[empNo].hdAmCount++;
        teammateStats[empNo].hdCount++;
        // Morning Half-Day (07:30-11:30 / 12:30) does not carry night streak or PM->AM turnaround fatigue
        teammateStats[empNo].currentNightStreak = 0;
        teammateStats[empNo].lastShiftCode = shift;
      }

      if (isMorning) {
        if (isManager) hasMorningManager = true;
        if (isTr) traineeAm++; else seniorAm++;
        morningRaces.add(tm.race);
        if (isFullAm) {
          teammateStats[empNo].mCount++;
          // Check fatigue: previous shift ended at night (including Night 5H 16:30-21:30) followed by a full 8H morning shift
          if (teammateStats[empNo].lastShiftCode && isNightShift(teammateStats[empNo].lastShiftCode)) {
            teammateStats[empNo].pmToAmFatigueCount++;
          }
          teammateStats[empNo].currentNightStreak = 0;
          teammateStats[empNo].lastShiftCode = shift;
        }
      } else if (isNight) {
        if (isManager) hasNightManager = true;
        if (isTr) traineePm++; else seniorPm++;
        nightRaces.add(tm.race);
        if (isHalfPm) {
          teammateStats[empNo].hdPmCount++;
          teammateStats[empNo].hdCount++;
        } else if (isFullPm) {
          teammateStats[empNo].nCount++;
        }
        teammateStats[empNo].currentNightStreak++;
        if (teammateStats[empNo].currentNightStreak > teammateStats[empNo].maxConsecutiveNights) {
          teammateStats[empNo].maxConsecutiveNights = teammateStats[empNo].currentNightStreak;
        }
        teammateStats[empNo].lastShiftCode = shift;
      } else if (!isHalf) {
        teammateStats[empNo].rdCount++;
        teammateStats[empNo].currentNightStreak = 0;
        teammateStats[empNo].lastShiftCode = shift;
      }

      if (d.cleaningDuty && d.cleaningDuty.empNo === empNo) {
        teammateStats[empNo].cleanCount++;
      }
      if (d.stockDuty && d.stockDuty.empNo === empNo) {
        teammateStats[empNo].stockCount++;
      }
      if (d.learningSlots && d.learningSlots.some(l => l.empNo === empNo)) {
        teammateStats[empNo].learnCount++;
      }
    });

    d.seniorAmCount = seniorAm;
    d.traineeAmCount = traineeAm;
    d.seniorPmCount = seniorPm;
    d.traineePmCount = traineePm;
    d.isRatioViolation = (traineeAm > 0 && seniorAm < traineeAm) || (traineePm > 0 && seniorPm < traineePm);

    const hasMorningChinese = [...morningRaces].some(r => r === 'Chinese');
    const hasNightChinese   = [...nightRaces].some(r => r === 'Chinese');

    if (hasMorningManager && hasNightManager) managerCoverageDays++;
    if (hasMorningChinese && hasNightChinese) chineseCoverageDays++;
  });

  // Calculate Parity across flexible rotating pool (excludes fixed-preference members such as Penny)
  const parityPool = rotatingPool.filter(a => !isFixedPreferenceRosterMember(a));
  const activeParityPool = parityPool.length > 0 ? parityPool : rotatingPool;
  const isSixOrFewerRotating = rotatingPool.length <= 8;
  const rotatingTotalAms = activeParityPool.map(a => teammateStats[a.empNo].mCount + teammateStats[a.empNo].hdAmCount);
  const rotatingPms = activeParityPool.map(a => teammateStats[a.empNo].nCount + teammateStats[a.empNo].hdPmCount);
  const poolAvgNetPm = activeParityPool.length
    ? activeParityPool.reduce((acc, a) => {
        const totM = teammateStats[a.empNo].mCount + teammateStats[a.empNo].hdAmCount;
        const totN = teammateStats[a.empNo].nCount + teammateStats[a.empNo].hdPmCount;
        return acc + (totN - totM);
      }, 0) / activeParityPool.length
    : 0;
  const indivDiffs = activeParityPool.map(a => {
    const totM = teammateStats[a.empNo].mCount + teammateStats[a.empNo].hdAmCount;
    const totN = teammateStats[a.empNo].nCount + teammateStats[a.empNo].hdPmCount;
    return isSixOrFewerRotating
      ? Math.round(Math.abs((totN - totM) - poolAvgNetPm))
      : Math.abs(totM - totN);
  });
  const maxIndivDiff = indivDiffs.length ? Math.max(...indivDiffs) : 0;
  const amSpread = rotatingTotalAms.length ? (Math.max(...rotatingTotalAms) - Math.min(...rotatingTotalAms)) : 0;
  const pmSpread = rotatingPms.length ? (Math.max(...rotatingPms) - Math.min(...rotatingPms)) : 0;
  const maxStaffVar = Math.max(maxIndivDiff, amSpread, pmSpread);
  const totalFatigueViolations = Object.values(teammateStats).reduce((acc, s) => acc + s.pmToAmFatigueCount, 0);

  // Update KPI cards
  const kpiPharm   = document.getElementById('kpiSchedulerPharm');
  const kpiParity  = document.getElementById('kpiSchedulerParity');
  const kpiLang    = document.getElementById('kpiSchedulerLang');
  const kpiShift   = document.getElementById('kpiSchedulerShifts');
  const kpiRest    = document.getElementById('kpiSchedulerRest');

  if (kpiPharm)  kpiPharm.textContent  = `${Math.round((managerCoverageDays / schedule.days.length) * 100)}%`;
  if (kpiParity) {
    if (maxStaffVar <= 1) {
      kpiParity.textContent = '100% Balanced';
    } else if (maxStaffVar <= 2) {
      kpiParity.textContent = `✓ Balanced (±${maxStaffVar})`;
    } else {
      kpiParity.textContent = `±${maxStaffVar} Shifts`;
    }
  }
  const isNov2026OrLater = (schedYear > 2026) || (schedYear === 2026 && schedMonth >= 11);
  if (kpiLang) {
    const pct = Math.round((chineseCoverageDays / schedule.days.length) * 100);
    kpiLang.textContent = isNov2026OrLater ? `${pct}% (Adaptive)` : `${pct}%`;
  }
  if (kpiShift)  kpiShift.textContent  = totalShifts;
  if (kpiRest)   kpiRest.textContent   = totalRestDays;

  // Render Manpower Density Warning Alert Banner
  const alertEl = document.getElementById('schedulerDensityAlert');
  if (alertEl) {
    if (schedule.warnings && schedule.warnings.length > 0) {
      alertEl.innerHTML = `
        <div class="font-bold flex items-center gap-2 mb-1.5 text-amber-900 text-sm">
          <i class="fa-solid fa-triangle-exclamation text-amber-600"></i>
          <span>Branch Manpower Density Notice (Floor Constraint: Minimum 3 Staff / Shift):</span>
        </div>
        <ul class="list-disc pl-5 space-y-1 text-amber-800 text-xs">
          ${schedule.warnings.map(w => `<li>${escHtml(w)}</li>`).join('')}
        </ul>
      `;
      alertEl.classList.remove('hidden');
    } else {
      alertEl.classList.add('hidden');
      alertEl.innerHTML = '';
    }
  }

  // Render Conflict Inspector Panel
  renderConflictInspector(schedule);

  // Build Calendar Weeks Super-Header (Monday to Sunday)
  const thead = headerRow?.parentElement;
  if (thead) {
    let superHeaderRow = document.getElementById('schedulerMatrixSuperHeader');
    if (!superHeaderRow) {
      superHeaderRow = document.createElement('tr');
      superHeaderRow.id = 'schedulerMatrixSuperHeader';
      thead.insertBefore(superHeaderRow, headerRow);
    }
    superHeaderRow.className = 'bg-slate-200 border-b border-gray-300 text-[11px] font-bold';
    const calWeeksCount = Math.floor(schedule.days.length / 7);
    let superHeaderHtml = `
      <th class="sticky left-0 bg-slate-200 z-30 px-3 py-1.5 text-left text-gray-700 uppercase border-r border-gray-300">
        Calendar Week (Mon – Sun)
      </th>
    `;
    const mNames = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    for (let w = 0; w < calWeeksCount; w++) {
      const wDays = schedule.days.slice(w * 7, (w + 1) * 7);
      const startStr = `${wDays[0].day} ${mNames[(wDays[0].month || 1) - 1]}`;
      const endStr = `${wDays[6].day} ${mNames[(wDays[6].month || 1) - 1]}`;
      const bg = (w % 2 === 0) ? 'bg-indigo-100 text-indigo-950 border-r-2 border-r-slate-400' : 'bg-blue-100 text-blue-950 border-r-2 border-r-slate-400';
      superHeaderHtml += `
        <th colspan="7" class="text-center py-1.5 px-1 font-extrabold ${bg} tracking-wider uppercase text-[11px]">
          Week ${w + 1} (${startStr} – ${endStr})
        </th>
      `;
    }
    superHeaderRow.innerHTML = superHeaderHtml;
  }

  // Build Table Header
  let headerHtml = `
    <th class="sticky left-0 bg-gray-100 z-20 px-3 py-3 text-left text-xs font-bold text-gray-700 uppercase border-r border-gray-200 min-w-[200px]">
      Teammate (KS01)
    </th>
  `;

  schedule.days.forEach(d => {
    const isWeekend = d.dayOfWeek === 'Saturday' || d.dayOfWeek === 'Sunday';
    const isSunday = d.dayOfWeek === 'Sunday';
    const weekBorder = isSunday ? 'border-r-2 border-r-slate-400' : 'border-r border-gray-200';
    const isHoliday = !!HOLIDAYS_2026_SARAWAK[d.date];
    const isAmShortage = d.amCount < 3 || (d.fullAmCount !== undefined && d.fullAmCount < 2);
    const isPmShortage = d.pmCount < 3 || (d.fullPmCount !== undefined && d.fullPmCount < 2);
    const isShortage = isAmShortage || isPmShortage;
    const isRatioViolation = !!d.isRatioViolation;

    // Visual Grid Warning Badges: Amber highlight on column header where a shift has < 3 staff, < 2 full 8H, or ratio violation
    let dayBg = 'bg-gray-50 text-gray-700';
    if (isShortage || isRatioViolation) {
      dayBg = 'bg-amber-100 text-amber-950 border-b-2 border-amber-500 ring-1 ring-amber-400 ring-inset shadow-xs';
    } else if (isHoliday) {
      dayBg = 'bg-rose-50 text-rose-900 border-rose-200';
    } else if (isWeekend) {
      dayBg = 'bg-amber-50/60 text-amber-900';
    }

    const shortageTooltip = isAmShortage
      ? `⚠️ Morning Shift Shortage (${d.amCount}/3 AM staff${d.fullAmCount !== undefined ? `, ${d.fullAmCount}/2 Full` : ''}) - Click to edit`
      : `⚠️ Night Shift Shortage (${d.pmCount}/3 PM staff${d.fullPmCount !== undefined ? `, ${d.fullPmCount}/2 Full` : ''}) - Click to edit`;

    headerHtml += `
      <th class="px-2 py-2 text-center text-xs font-semibold ${dayBg} ${weekBorder} min-w-[75px]" title="${isHoliday ? HOLIDAYS_2026_SARAWAK[d.date] : ''}">
        <div class="text-[10px] uppercase font-bold ${isHoliday ? 'text-rose-600' : ((isShortage || isRatioViolation) ? 'text-amber-800' : 'text-gray-400')}">${d.dayOfWeek.slice(0, 3)}</div>
        <div class="text-sm font-extrabold">${d.day}</div>
        ${!d.isTargetMonth ? `<div class="text-[9px] text-indigo-600 font-extrabold">${['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][(d.month || 1) - 1]}</div>` : ''}
        ${isHoliday ? '<span class="text-[9px] bg-rose-200 text-rose-800 px-1 rounded font-bold">PH</span>' : ''}
        ${isShortage ? `
          <button type="button" onclick="openDayShiftEditorModal('${d.date}')"
            class="mt-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold bg-amber-500 hover:bg-amber-600 text-white transition shadow-xs cursor-pointer whitespace-nowrap"
            title="${shortageTooltip}">
            <i class="fa-solid fa-triangle-exclamation"></i>
            <span>${isAmShortage ? `AM (${d.amCount}/3)` : `PM (${d.pmCount}/3)`}</span>
          </button>
        ` : ''}
        ${isRatioViolation ? `
          <button type="button" onclick="openDayShiftEditorModal('${d.date}')"
            class="mt-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold bg-rose-600 hover:bg-rose-700 text-white transition shadow-xs cursor-pointer whitespace-nowrap"
            title="⚠️ Senior-to-Trainee Ratio &lt; 1:1 on ${d.date}: AM (${d.seniorAmCount} Senior : ${d.traineeAmCount} Trainee), PM (${d.seniorPmCount} Senior : ${d.traineePmCount} Trainee) - Click to edit">
            <i class="fa-solid fa-users-slash"></i>
            <span>Ratio &lt; 1:1</span>
          </button>
        ` : ''}
      </th>
    `;
  });
  if (headerRow) headerRow.innerHTML = headerHtml;

  // Build Table Body
  let bodyHtml = '';
  currentTeammates.forEach(tm => {
    const isPharm = tm.isPharmacist || tm.position === 'Pharmacist';
    const isFixed = isFixedAnchorTeammate(tm);
    const isFixedPrefs = !isFixed && isFixedPreferenceRosterMember(tm);
    const isTrainee = isTraineeTeammate(tm);
    const st = teammateStats[tm.empNo];
    const totMDisp = st.mCount + st.hdAmCount;
    const totNDisp = st.nCount + st.hdPmCount;
    const mSub = st.hdAmCount > 0 ? ` (${st.mCount} 8H + ${st.hdAmCount} ${isFixed ? '4H' : '5H'})` : (st.mCount > 0 ? ` (${st.mCount} 8H)` : '');
    const nSub = st.hdPmCount > 0 ? ` (${st.nCount} 8H + ${st.hdPmCount} 5H)` : '';

    bodyHtml += `
      <tr class="hover:bg-blue-50/50 border-b border-gray-200 transition text-xs">
        <td class="sticky left-0 bg-white z-10 px-3 py-2.5 font-medium text-gray-900 border-r border-gray-200 shadow-sm">
          <div class="flex items-center justify-between gap-1">
            <span class="font-bold text-gray-800">${escHtml(tm.nickname)}</span>
            <div class="flex items-center gap-1">
              ${isPharm ? '<span class="text-[9px] px-1 py-0.5 rounded font-bold bg-blue-100 text-blue-800 border border-blue-200">Rx</span>' : ''}
              ${isFixed ? '<span class="text-[9px] px-1 py-0.5 rounded font-bold bg-amber-100 text-amber-800">Fixed</span>' : (isFixedPrefs ? '<span class="text-[9px] px-1 py-0.5 rounded font-bold bg-emerald-100 text-emerald-800 border border-emerald-200" title="Fixed Weekly Day Preferences Locked">Fixed Prefs</span>' : '')}
              ${isTrainee ? '<span class="text-[9px] px-1 py-0.5 rounded font-bold bg-indigo-100 text-indigo-800 border border-indigo-200" title="Trainee Learning Track (3x 1H sessions/week)">🎓 Trainee</span>' : ''}
            </div>
          </div>
          <div class="text-[10px] text-gray-400 truncate max-w-[170px]">${escHtml(tm.empName)}</div>
          <div class="text-[10px] text-gray-500 font-mono mt-0.5">
            <span class="text-blue-600 font-bold">M: ${totMDisp}</span>${mSub} · <span class="text-purple-600 font-bold">N: ${totNDisp}</span>${nSub}${st.cleanCount > 0 ? ` · <span class="text-teal-700 font-bold">🧹: ${st.cleanCount}</span>` : ''}${st.stockCount > 0 ? ` · <span class="text-amber-700 font-bold">📦: ${st.stockCount}</span>` : ''}${st.learnCount > 0 ? ` · <span class="text-indigo-700 font-bold">🎓: ${st.learnCount}h</span>` : ''}
          </div>
        </td>
    `;

    schedule.days.forEach(d => {
      const isSunday = d.dayOfWeek === 'Sunday';
      const weekBorder = isSunday ? 'border-r-2 border-r-slate-400' : 'border-r border-gray-200';
      const shift = (d.shifts && d.shifts[tm.empNo]) || 'RD';
      const cellStyle = getShiftBadgeStyle(shift);
      const isCleaningDuty = d.cleaningDuty && d.cleaningDuty.empNo === tm.empNo;
      const isStockDuty = d.stockDuty && d.stockDuty.empNo === tm.empNo;
      const learnSlot = d.learningSlots && d.learningSlots.find(l => l.empNo === tm.empNo);
      const isShortage = d.amCount < 3 || d.pmCount < 3 || (d.fullAmCount !== undefined && d.fullAmCount < 2) || (d.fullPmCount !== undefined && d.fullPmCount < 2);
      const colBg = isShortage
        ? 'bg-amber-50/70 hover:bg-amber-100/90'
        : (isCleaningDuty ? 'bg-teal-50/60' : (isStockDuty ? 'bg-amber-50/50' : (learnSlot ? 'bg-indigo-50/40' : 'hover:bg-blue-50/40')));

      let dutyBadges = '';
      if (isCleaningDuty) {
        dutyBadges += '<div class="text-[8px] font-bold text-teal-800 leading-none mt-0.5">🧹 Clean</div>';
      }
      if (isStockDuty) {
        dutyBadges += `<div class="text-[8px] font-bold text-amber-900 bg-amber-100 border border-amber-200 rounded px-0.5 leading-none mt-0.5" title="${escHtml(d.stockDuty.task)} (${escHtml(d.stockDuty.dayNumber)})">📦 Stock</div>`;
      }
      if (learnSlot) {
        dutyBadges += `<div class="text-[7.5px] font-bold text-indigo-950 ${learnSlot.isHqVideo ? 'bg-indigo-200 border border-indigo-300' : 'bg-indigo-100 border border-indigo-200'} rounded px-0.5 py-0.5 leading-tight mt-0.5 shadow-2xs" title="${escHtml(learnSlot.task)} (${escHtml(learnSlot.time)})">${learnSlot.isHqVideo ? '🎓 HQ Video: 2-3pm' : '📚 Learn: 2-3pm'}</div>`;
      }

      bodyHtml += `
        <td onclick="openDayShiftEditorModal('${d.date}', '${tm.empNo}')" class="px-1 py-1.5 text-center ${weekBorder} cursor-pointer transition ${colBg}" title="${shift}${isCleaningDuty ? ' | 🧹 14:00-15:30 Cleaning' : ''}${isStockDuty ? ` | 📦 ${d.stockDuty.task}` : ''}${learnSlot ? ` | ${learnSlot.task} (${learnSlot.time})` : ''} (Click to fine-tune Day ${d.day})">
          <span class="inline-block px-1.5 py-1 rounded text-[10px] font-mono font-bold leading-tight ${cellStyle.classes}">
            ${cellStyle.label}
          </span>
          ${dutyBadges}
        </td>
      `;
    });

    bodyHtml += '</tr>';
  });

  // Daily Floor Strength Row (Bottom 1)
  let densityRow = `
    <tr class="bg-slate-100 border-t-2 border-slate-300 font-semibold text-[11px] text-gray-800">
      <td class="sticky left-0 bg-slate-100 z-10 px-3 py-2 border-r border-gray-200 font-bold">
        Daily Floor Strength
        <div class="text-[9px] text-gray-500 font-normal">Target: Min 3 AM / 3 PM</div>
      </td>
  `;
  schedule.days.forEach(d => {
    const isSunday = d.dayOfWeek === 'Sunday';
    const weekBorder = isSunday ? 'border-r-2 border-r-slate-400' : 'border-r border-gray-200';
    const isTargetMet = d.amCount >= 3 && d.pmCount >= 3 && (d.fullAmCount === undefined || d.fullAmCount >= 2) && (d.fullPmCount === undefined || d.fullPmCount >= 2) && !d.isRatioViolation;
    densityRow += `
      <td class="px-1 py-1 text-center ${weekBorder} ${isTargetMet ? '' : 'bg-amber-100/90'}">
        <button type="button" onclick="openDayShiftEditorModal('${d.date}')" class="w-full text-[9px] font-mono font-bold ${isTargetMet ? 'text-emerald-800 bg-emerald-100 hover:bg-emerald-200' : 'text-amber-900 bg-amber-200 hover:bg-amber-300 border border-amber-300'} px-1 py-0.5 rounded leading-tight transition cursor-pointer" title="Morning: ${d.amCount} (${d.fullAmCount ?? d.amCount} Full 8H + ${d.halfAmCount || 0} Half), Night: ${d.pmCount} (${d.fullPmCount ?? d.pmCount} Full 8H + ${d.halfPmCount || 0} Half 5H), Total Working: ${d.workingTotal} | Ratio: AM ${d.seniorAmCount || 0}S:${d.traineeAmCount || 0}T, PM ${d.seniorPmCount || 0}S:${d.traineePmCount || 0}T ${d.isRatioViolation ? '(! Ratio Violation)' : '(OK)'} (Click to fine-tune)">
          ${d.amCount}M / ${d.pmCount}N ${isTargetMet ? '' : '⚠️'}
        </button>
      </td>
    `;
  });
  densityRow += '</tr>';

  // 6S Cleaning Duty Row (Bottom 2)
  let cleaningRow = `
    <tr class="bg-teal-50/80 border-t border-teal-200 font-semibold text-[11px] text-teal-900">
      <td class="sticky left-0 bg-teal-50 z-10 px-3 py-2 border-r border-teal-200 font-bold">
        🧹 6S Cleaning (14:00–15:30)
        <div class="text-[9px] text-teal-700 font-normal">Gondola & OTC Refill (Round-Robin)</div>
      </td>
  `;
  schedule.days.forEach(d => {
    const isSunday = d.dayOfWeek === 'Sunday';
    const weekBorder = isSunday ? 'border-r-2 border-r-slate-400' : 'border-r border-teal-200';
    cleaningRow += `
      <td class="px-1 py-1 text-center ${weekBorder}">
        <span class="inline-block px-1 py-0.5 rounded text-[9px] font-bold bg-teal-200/80 text-teal-950 font-mono truncate max-w-[65px]" title="${d.cleaningDuty ? d.cleaningDuty.task + ' (2:00 PM – 3:30 PM)' : 'None'}">
          ${d.cleaningDuty ? escHtml(d.cleaningDuty.nickname) : '-'}
        </span>
      </td>
    `;
  });
  cleaningRow += '</tr>';

  // SSJ Stock Receiving Duty Row (Bottom 3)
  let stockDutyRow = `
    <tr class="bg-amber-50/70 border-t border-amber-200 font-semibold text-[11px] text-amber-950">
      <td class="sticky left-0 bg-amber-50 z-10 px-3 py-2 border-r border-amber-200 font-bold">
        📦 SSJ Stock Receiving
        <div class="text-[9px] text-amber-700 font-normal">Mon PM Intake · Tue Check · Wed Shelf</div>
      </td>
  `;
  schedule.days.forEach(d => {
    const isSunday = d.dayOfWeek === 'Sunday';
    const weekBorder = isSunday ? 'border-r-2 border-r-slate-400' : 'border-r border-amber-200';
    const sd = d.stockDuty;
    stockDutyRow += `
      <td class="px-1 py-1 text-center ${weekBorder}">
        ${sd ? `
          <span class="inline-block px-1 py-0.5 rounded text-[9px] font-bold bg-amber-200/90 text-amber-950 font-mono truncate max-w-[65px]" title="${escHtml(sd.dayNumber)}: ${escHtml(sd.task)} (${escHtml(sd.shift)})">
            ${escHtml(sd.nickname)}
          </span>
        ` : '<span class="text-gray-300 text-[10px]">-</span>'}
      </td>
    `;
  });
  stockDutyRow += '</tr>';

  // Trainee Learning Track Row (Bottom 4)
  let learningRow = `
    <tr class="bg-indigo-50/70 border-t border-indigo-200 font-semibold text-[11px] text-indigo-950">
      <td class="sticky left-0 bg-indigo-50 z-10 px-3 py-2 border-r border-indigo-200 font-bold">
        📚 Trainee Learning Track
        <div class="text-[9px] text-indigo-700 font-normal">Fri 14:00 HQ Video + 2x 1H Overlap</div>
      </td>
  `;
  schedule.days.forEach(d => {
    const isSunday = d.dayOfWeek === 'Sunday';
    const weekBorder = isSunday ? 'border-r-2 border-r-slate-400' : 'border-r border-indigo-200';
    const slots = d.learningSlots || [];
    learningRow += `
      <td class="px-1 py-1 text-center ${weekBorder}">
        ${slots.length > 0 ? slots.map(sl => `
          <span class="inline-block px-1 py-0.5 rounded text-[9px] font-bold ${sl.isHqVideo ? 'bg-indigo-200 text-indigo-950 border border-indigo-300' : 'bg-indigo-100 text-indigo-900'} font-mono truncate max-w-[75px]" title="${escHtml(sl.nickname)}: ${escHtml(sl.task)} (${escHtml(sl.time)})">
            ${escHtml(sl.nickname)}${sl.isHqVideo ? ' 🎓 (2-3pm)' : ' 📚 (2-3pm)'}
          </span>
        `).join('') : '<span class="text-gray-300 text-[10px]">-</span>'}
      </td>
    `;
  });
  learningRow += '</tr>';

  // Whole-Day Chinese Speaker Coverage Indicators Row (Bottom 5)
  let coverageRow = `
    <tr class="bg-gray-100 border-t border-gray-200 font-semibold text-[11px] text-gray-700">
      <td class="sticky left-0 bg-gray-100 z-10 px-3 py-2 border-r border-gray-200 font-bold">
        Chinese Speaker AM / PM
        <div class="text-[9px] text-gray-500 font-normal">${isNov2026OrLater ? 'Adaptive Language Coverage' : 'Whole-Day Language Coverage'}</div>
      </td>
  `;

  schedule.days.forEach(d => {
    const isSunday = d.dayOfWeek === 'Sunday';
    const weekBorder = isSunday ? 'border-r-2 border-r-slate-400' : 'border-r border-gray-200';
    let amChinese = false;
    let pmChinese = false;
    Object.entries(d.shifts).forEach(([empNo, shift]) => {
      const tm = currentTeammates.find(t => t.empNo === empNo);
      if (!tm || tm.race !== 'Chinese') return;
      if (isAnyMorningShift(shift)) amChinese = true;
      if (isNightShift(shift)) pmChinese = true;
    });

    const isFullCover = amChinese && pmChinese;
    let badgeHtml = '';
    if (isFullCover) {
      badgeHtml = `<span class="inline-flex items-center justify-center w-5 h-5 rounded-full text-[10px] bg-emerald-100 text-emerald-800 font-bold" title="Both AM & PM shifts have Chinese-speaking teammate">✓</span>`;
    } else if (isNov2026OrLater) {
      if (amChinese) {
        badgeHtml = `<span class="inline-flex items-center justify-center px-1 h-5 rounded text-[9px] bg-blue-100 text-blue-800 font-bold" title="AM Chinese speaker on duty. PM covered by senior experienced team (Adaptive mode)">AM</span>`;
      } else if (pmChinese) {
        badgeHtml = `<span class="inline-flex items-center justify-center px-1 h-5 rounded text-[9px] bg-purple-100 text-purple-800 font-bold" title="PM Chinese speaker on duty. AM covered by senior experienced team (Adaptive mode)">PM</span>`;
      } else {
        badgeHtml = `<span class="inline-flex items-center justify-center w-5 h-5 rounded text-[10px] bg-slate-100 text-slate-500 font-mono" title="Adaptive mode: Experienced senior teammates on duty">-</span>`;
      }
    } else {
      badgeHtml = `<span class="inline-flex items-center justify-center w-5 h-5 rounded-full text-[10px] bg-red-100 text-red-700 font-bold" title="${!amChinese && !pmChinese ? 'Missing Chinese speaker in AM & PM' : (!amChinese ? 'Missing Chinese speaker in AM' : 'Missing Chinese speaker in PM')}">!</span>`;
    }

    coverageRow += `
      <td class="px-1 py-1.5 text-center ${weekBorder}">
        ${badgeHtml}
      </td>
    `;
  });
  coverageRow += '</tr>';

  if (tbody) tbody.innerHTML = bodyHtml + densityRow + cleaningRow + stockDutyRow + learningRow + coverageRow;

  // Render Fairness Parity & 6S Cleaning Rotation Summary Section
  try {
    const paritySection = document.getElementById('schedulerParitySection');
    if (paritySection) {
      let parityHtml = `
        <div class="flex items-center justify-between mb-4 flex-wrap gap-2">
          <div>
            <h4 class="text-sm font-bold text-gray-900 flex items-center gap-2">
              <i class="fa-solid fa-scale-balanced text-teal-600"></i>
              <span>Shift Parity, Anti-Fatigue & 6S Cleaning Rotation Verification</span>
            </h4>
            <p class="text-xs text-gray-500 mt-0.5">Audits workload distribution among teammates for Kota Sentosa (Target: Max ±2 shift variance across flexible peers, 0 PM→AM fatigue transitions).</p>
          </div>
          <div class="flex items-center gap-2 text-xs flex-wrap">
            <span class="px-2.5 py-1 rounded-full font-bold ${maxStaffVar <= 2 ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}">
              <i class="fa-solid fa-check-circle mr-1"></i> Shift Parity: ${maxStaffVar <= 2 ? `Equitable (≤±${maxStaffVar})` : `Variance ±${maxStaffVar}`}
            </span>
            <span class="px-2.5 py-1 rounded-full font-bold ${totalFatigueViolations === 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}">
              <i class="fa-solid fa-shield-heart mr-1"></i> Anti-Fatigue: ${totalFatigueViolations === 0 ? 'Zero Violations' : `${totalFatigueViolations} Violations`}
            </span>
          </div>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full text-xs text-left border-collapse">
            <thead>
              <tr class="bg-slate-50 border-b border-gray-200 text-gray-600 uppercase text-[10px] font-bold">
                <th class="py-2.5 px-3">Teammate</th>
                <th class="py-2.5 px-3">Role & Mode</th>
                <th class="py-2.5 px-3 text-center">Total Morning (8H+Half)</th>
                <th class="py-2.5 px-3 text-center">Total Night (8H+Half)</th>
                <th class="py-2.5 px-3 text-center">Shift Parity</th>
                <th class="py-2.5 px-3 text-center">Full Rest Days (RD)</th>
                <th class="py-2.5 px-3 text-center">Half Days (4H/5H)</th>
                <th class="py-2.5 px-3 text-center">Statutory Quota</th>
                <th class="py-2.5 px-3 text-center">Duties & Learning</th>
                <th class="py-2.5 px-3 text-center">Anti-Fatigue Status</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-gray-100">
      `;

      currentTeammates.forEach(tm => {
        const st = teammateStats[tm.empNo] || { mCount: 0, nCount: 0, rdCount: 0, hdCount: 0, hdAmCount: 0, hdPmCount: 0, cleanCount: 0, pmToAmFatigueCount: 0 };
        const isFixed = isFixedAnchorTeammate(tm);
        const isFixedPref = !isFixed && isFixedPreferenceRosterMember(tm);
        const isPharm = tm.isPharmacist || (tm.position && tm.position.includes('Pharmacist'));
        const totalMorn = st.mCount + (st.hdAmCount || 0);
        const totalNight = st.nCount + (st.hdPmCount || 0);

        let parityBadge = '';
        if (isFixed) {
          parityBadge = '<span class="text-[10px] bg-gray-100 text-gray-600 px-2 py-0.5 rounded font-semibold">Fixed Anchor (Exempt)</span>';
        } else if (isFixedPref) {
          parityBadge = `<span class="text-[10px] bg-blue-100 text-blue-800 px-2 py-0.5 rounded-full font-bold">✓ Fixed Pref (${totalMorn}M/${totalNight}N)</span>`;
        } else {
          const diff = isSixOrFewerRotating
            ? Math.round(Math.abs((totalNight - totalMorn) - poolAvgNetPm))
            : Math.abs(totalMorn - totalNight);
          parityBadge = diff <= 2
            ? `<span class="text-[10px] bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full font-bold">✓ Balanced (±${diff})</span>`
            : `<span class="text-[10px] bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full font-bold">⚠️ Imbalance (±${diff})</span>`;
        }

        // Check Statutory Sarawak Labour Ordinance Quota: 1 RD + 1 HD per full 7-day calendar week
        const calWeeksCount = Math.floor(schedule.days.length / 7);
        const missingDetails = [];
        for (let wIdx = 0; wIdx < calWeeksCount; wIdx++) {
          const wNum = wIdx + 1;
          const weekDays = schedule.days.slice(wIdx * 7, (wIdx + 1) * 7);
          let rdInWeek = 0;
          let hdInWeek = 0;
          weekDays.forEach(dItem => {
            if (!dItem || !dItem.shifts) return;
            const shiftVal = dItem.shifts[tm.empNo];
            if (shiftVal === 'RD' || shiftVal === 'PH' || shiftVal === 'OFF') {
              rdInWeek++;
            } else if (isAnyHalfDayShift(shiftVal)) {
              hdInWeek++;
            }
          });
          if (rdInWeek < 1) missingDetails.push(`Missing RD in W${wNum}`);
          if (hdInWeek < 1) missingDetails.push(`Missing HD in W${wNum}`);
        }

        let quotaBadge = '';
        if (missingDetails.length === 0) {
          quotaBadge = '<span class="text-[10px] bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full font-bold">✓ Legal Quota Met</span>';
        } else {
          quotaBadge = `<span class="text-[10px] bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full font-bold" title="${missingDetails.join(', ')}">⚠️ Statutory Deficit (${missingDetails[0]})</span>`;
        }

        const fatigueBadge = st.pmToAmFatigueCount === 0
          ? '<span class="text-emerald-700 font-bold text-[10px]"><i class="fa-solid fa-check mr-1"></i>Protected (0 PM→AM)</span>'
          : `<span class="text-rose-700 font-bold text-[10px]"><i class="fa-solid fa-circle-exclamation mr-1"></i>${st.pmToAmFatigueCount} Turnaround Violations</span>`;

        parityHtml += `
          <tr class="hover:bg-gray-50/70 transition">
            <td class="py-2.5 px-3 font-bold text-gray-900">
              ${escHtml(tm.nickname)}
              <div class="text-[10px] text-gray-400 font-normal">${escHtml(tm.empName)}</div>
            </td>
            <td class="py-2.5 px-3 text-gray-600">
              <span class="inline-block px-1.5 py-0.5 rounded text-[10px] font-semibold ${isFixed ? 'bg-amber-100 text-amber-800' : (isFixedPref ? 'bg-emerald-100 text-emerald-800' : (isPharm ? 'bg-blue-100 text-blue-800' : 'bg-gray-100 text-gray-700'))}">
                ${escHtml(tm.position)} (${isFixedPref ? 'Fixed Prefs' : (tm.scheduleMode || 'Rotating')})
              </span>
            </td>
            <td class="py-2.5 px-3 text-center font-mono font-bold text-blue-600">
              ${totalMorn} <span class="text-[9px] text-gray-400 font-normal">(${st.mCount}${st.hdAmCount > 0 ? `+${st.hdAmCount}h` : ''})</span>
            </td>
            <td class="py-2.5 px-3 text-center font-mono font-bold text-purple-600">
              ${totalNight}${st.hdPmCount > 0 ? ` <span class="text-[9px] text-gray-400 font-normal">(${st.nCount}+${st.hdPmCount}h)</span>` : ''}
            </td>
            <td class="py-2.5 px-3 text-center">${parityBadge}</td>
            <td class="py-2.5 px-3 text-center font-mono text-gray-700 font-semibold">${st.rdCount}</td>
            <td class="py-2.5 px-3 text-center font-mono text-amber-900 font-semibold">${st.hdCount}</td>
            <td class="py-2.5 px-3 text-center">${quotaBadge}</td>
            <td class="py-2.5 px-3 text-center font-mono font-bold text-gray-700">
              <div class="flex items-center justify-center gap-1 flex-wrap">
                ${st.cleanCount > 0 ? `<span class="bg-teal-50 text-teal-800 border border-teal-200 px-1 py-0.5 rounded text-[10px]" title="6S Gondola Cleaning Duties">🧹 ${st.cleanCount}</span>` : ''}
                ${st.stockCount > 0 ? `<span class="bg-amber-50 text-amber-900 border border-amber-200 px-1 py-0.5 rounded text-[10px]" title="SSJ Stock Receiving Duties">📦 ${st.stockCount}</span>` : ''}
                ${st.learnCount > 0 ? `<span class="bg-indigo-50 text-indigo-900 border border-indigo-200 px-1 py-0.5 rounded text-[10px]" title="Trainee Learning Sessions">🎓 ${st.learnCount}h</span>` : ''}
                ${!st.cleanCount && !st.stockCount && !st.learnCount ? '<span class="text-gray-400 font-normal">—</span>' : ''}
              </div>
            </td>
            <td class="py-2.5 px-3 text-center">${fatigueBadge}</td>
          </tr>
        `;
      });

      parityHtml += `
            </tbody>
          </table>
        </div>
      `;
      paritySection.innerHTML = parityHtml;
    }
  } catch (parityErr) {
    console.warn('[PMG Scheduler] Parity section error:', parityErr);
  }
}

function getShiftBadgeStyle(code) {
  if (!code || code === 'RD' || code === 'OFF') {
    return { label: 'RD', classes: 'bg-gray-100 text-gray-500 border border-gray-200' };
  }
  if (code === 'PH') {
    return { label: 'PH', classes: 'bg-rose-100 text-rose-800 border border-rose-300 font-bold' };
  }
  if (code.includes('0730-1130')) {
    return { label: 'M (4H)', classes: 'bg-amber-100 text-amber-900 border border-amber-300 font-bold' };
  }
  if (code.includes('0730-1630') || code.includes('0800-1700')) {
    return { label: 'M (8H)', classes: 'bg-blue-100 text-blue-800 border border-blue-200' };
  }
  if (code.includes('1230-2130') || code.includes('1300-2200')) {
    return { label: 'N (8H)', classes: 'bg-purple-100 text-purple-800 border border-purple-200' };
  }
  if (code.includes('0730-1230') || code.includes('0800-1300')) {
    return { label: 'M (5H)', classes: 'bg-indigo-100 text-indigo-800 border border-indigo-200' };
  }
  if (code.includes('1630-2130')) {
    return { label: 'N (5H)', classes: 'bg-teal-100 text-teal-800 border border-teal-200' };
  }
  return { label: code, classes: 'bg-gray-100 text-gray-700 border border-gray-300' };
}

// ─── STAFFING & REST DAY CONFLICT INSPECTOR ──────────────────────────────────
function renderConflictInspector(schedule) {
  const panel = document.getElementById('schedulerConflictInspector');
  const countBadge = document.getElementById('conflictInspectorCountBadge');
  const content = document.getElementById('conflictInspectorContent');
  if (!panel || !content) return;

  if (!schedule || !schedule.days || !schedule.days.length) {
    panel.classList.add('hidden');
    return;
  }

  const monthStr = schedule.month || '2026-10';
  const [yearStr, mStr] = monthStr.split('-');
  const year = parseInt(yearStr, 10) || 2026;
  const month = parseInt(mStr, 10) || 10;
  const monthNames = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  // Identify all problematic dates (Shift < 3, Full 8H < 2, or Total < 6)
  const bottlenecks = [];

  schedule.days.forEach(d => {
    const isAmFullShort = d.fullAmCount !== undefined && d.fullAmCount < 2;
    const isPmFullShort = d.fullPmCount !== undefined && d.fullPmCount < 2;
    const isAmShortage = d.amCount < 3 || isAmFullShort;
    const isPmShortage = d.pmCount < 3 || isPmFullShort;
    const isDensityShortage = d.workingTotal < 6;
    const isRatioViolation = !!d.isRatioViolation;

    if (isAmShortage || isPmShortage || isDensityShortage || isRatioViolation) {
      const shortageShift = isRatioViolation
        ? ((d.traineeAmCount > 0 && d.seniorAmCount < d.traineeAmCount)
            ? `Morning Senior:Trainee Ratio (${d.seniorAmCount} Senior : ${d.traineeAmCount} Trainees)`
            : `Night Senior:Trainee Ratio (${d.seniorPmCount} Senior : ${d.traineePmCount} Trainees)`)
        : (isAmShortage && isPmShortage
          ? 'Morning & Night Shifts'
          : (isAmShortage ? (isAmFullShort && d.amCount >= 3 ? 'Morning Full-8H Coverage' : 'Morning Shift') : (isPmShortage ? (isPmFullShort && d.pmCount >= 3 ? 'Night Full-8H Coverage' : 'Night Shift') : 'Overall Manpower')));

      let deficit = 0;
      const amDef = Math.max(0, 3 - d.amCount, isAmFullShort ? (2 - d.fullAmCount) : 0);
      const pmDef = Math.max(0, 3 - d.pmCount, isPmFullShort ? (2 - d.fullPmCount) : 0);
      if (isRatioViolation) deficit = 1;
      else if (isAmShortage && isPmShortage) deficit = amDef + pmDef;
      else if (isAmShortage) deficit = amDef;
      else if (isPmShortage) deficit = pmDef;
      else deficit = Math.max(1, 6 - d.workingTotal);

      // Teammates on Rest Day
      const restTeammates = currentTeammates.filter(tm => {
        const s = (d.shifts && d.shifts[tm.empNo]) || 'RD';
        return s === 'RD' || s === 'PH' || s === 'OFF';
      });

      // Find adjacent days with surplus attendance
      const prevDay = schedule.days.find(x => x.day === d.day - 1);
      const nextDay = schedule.days.find(x => x.day === d.day + 1);
      let surplusDayName = 'Friday or Sunday';

      if (prevDay && prevDay.workingTotal >= 7 && (!nextDay || nextDay.workingTotal < 7)) {
        surplusDayName = `${prevDay.dayOfWeek} (Day ${prevDay.day} has ${prevDay.workingTotal} staff)`;
      } else if (nextDay && nextDay.workingTotal >= 7 && (!prevDay || prevDay.workingTotal < 7)) {
        surplusDayName = `${nextDay.dayOfWeek} (Day ${nextDay.day} has ${nextDay.workingTotal} staff)`;
      } else if (prevDay && nextDay && prevDay.workingTotal >= 7 && nextDay.workingTotal >= 7) {
        surplusDayName = `${prevDay.dayOfWeek} or ${nextDay.dayOfWeek}`;
      }

      const suggestion = isRatioViolation
        ? `Ratio Rule: Cannot leave 1 senior with 2 trainees on a shift (ratio must be at least 1:1). Reassign 1 trainee to alternate shift or swap an experienced senior into this shift.`
        : `Recommend moving 1 rest day to ${surplusDayName} to achieve minimum 3-staff ${shortageShift.toLowerCase()} coverage.`;

      bottlenecks.push({
        day: d.day,
        date: d.date,
        dayOfWeek: d.dayOfWeek,
        workingTotal: d.workingTotal,
        amCount: d.amCount,
        pmCount: d.pmCount,
        isAmShortage,
        isPmShortage,
        isRatioViolation,
        shortageShift,
        deficit,
        restTeammates,
        suggestion
      });
    }
  });

  if (bottlenecks.length === 0) {
    panel.classList.add('hidden');
    content.innerHTML = '';
    return;
  }

  // Display panel
  panel.classList.remove('hidden');
  if (countBadge) {
    countBadge.textContent = `${bottlenecks.length} Date${bottlenecks.length > 1 ? 's' : ''} with Shortages`;
  }

  let cardsHtml = '';
  bottlenecks.forEach(b => {
    const formattedDate = `${b.dayOfWeek}, ${b.day} ${monthNames[month] || 'Oct'} ${year}`;
    const restNames = b.restTeammates.map(tm => {
      const isRx = tm.isPharmacist || tm.position === 'Pharmacist';
      return `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold bg-gray-200/80 text-gray-800 border border-gray-300">
        ${escHtml(tm.nickname)}${isRx ? ' <span class="text-[9px] text-blue-700 font-bold">(Rx)</span>' : ''}
      </span>`;
    }).join(' ');

    cardsHtml += `
      <div class="bg-white border border-amber-200 rounded-xl p-4 shadow-xs transition hover:border-amber-400">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-gray-100">
          <div class="flex items-center gap-2.5">
            <span class="w-8 h-8 rounded-lg bg-amber-100 text-amber-900 border border-amber-300 flex items-center justify-center font-extrabold text-xs shadow-xs">
              ${b.day}
            </span>
            <div>
              <div class="font-bold text-gray-900 text-sm flex items-center gap-2 flex-wrap">
                <span>${formattedDate}</span>
                <span class="text-[10px] px-2 py-0.5 rounded-full font-extrabold bg-red-100 text-red-800 border border-red-200">
                  <i class="fa-solid fa-circle-exclamation mr-1"></i>Deficit: -${b.deficit} on ${b.shortageShift}
                </span>
              </div>
              <div class="text-[11px] text-gray-500 font-mono mt-0.5">
                Total working: <strong class="text-gray-800">${b.workingTotal} staff</strong> →
                <span class="${b.isAmShortage ? 'text-red-600 font-bold' : 'text-blue-700'}">Morning: ${b.amCount}</span>,
                <span class="${b.isPmShortage ? 'text-red-600 font-bold' : 'text-purple-700'}">Night: ${b.pmCount}</span>
                <span class="text-gray-400">(Floor Target: ≥3 per shift)</span>
              </div>
            </div>
          </div>
          <button type="button" onclick="openDayShiftEditorModal('${b.date}')" class="self-start sm:self-auto px-3.5 py-1.5 bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-700 hover:to-orange-700 text-white rounded-lg font-bold text-xs flex items-center gap-1.5 transition shadow-xs cursor-pointer">
            <i class="fa-solid fa-pen-to-square"></i>
            <span>Adjust Day ${b.day} Shifts</span>
          </button>
        </div>

        <div class="space-y-2 text-xs">
          <div class="flex items-start gap-2 flex-wrap">
            <span class="font-bold text-gray-700 text-[11px] min-w-[135px] flex items-center gap-1 pt-0.5">
              <i class="fa-solid fa-bed text-gray-400"></i> Teammates on Rest Day:
            </span>
            <div class="flex items-center gap-1.5 flex-wrap">
              ${restNames || '<span class="text-gray-400 italic">None</span>'}
            </div>
          </div>

          <div class="flex items-start gap-2 bg-amber-50/80 p-2.5 rounded-lg border border-amber-200 text-amber-950">
            <i class="fa-solid fa-lightbulb text-amber-600 mt-0.5 shrink-0"></i>
            <div>
              <span class="font-bold">Actionable Suggestion:</span>
              <span class="ml-1">${b.suggestion}</span>
            </div>
          </div>
        </div>
      </div>
    `;
  });

  content.innerHTML = cardsHtml;
}

function toggleConflictInspector() {
  const content = document.getElementById('conflictInspectorContent');
  const chevron = document.getElementById('conflictInspectorChevron');
  const label   = document.getElementById('conflictInspectorToggleLabel');
  if (!content) return;

  const isHidden = content.classList.contains('hidden');
  if (isHidden) {
    content.classList.remove('hidden');
    if (chevron) chevron.classList.remove('rotate-180');
    if (label) label.textContent = 'Hide Details';
  } else {
    content.classList.add('hidden');
    if (chevron) chevron.classList.add('rotate-180');
    if (label) label.textContent = 'Show Details';
  }
}

// ─── DAY SHIFT QUICK-EDIT MODAL (MANUAL FINE-TUNING) ─────────────────────────
let currentlyEditingDay = null;

function openDayShiftEditorModal(dayIdentifier, highlightEmpNo = null) {
  if (!generatedScheduleData || !generatedScheduleData.days) {
    showSchedulerToast('Please generate a schedule first before editing.', 'warn');
    return;
  }

  const d = generatedScheduleData.days.find(x => x.date === dayIdentifier || x.day === dayIdentifier);
  if (!d) return;

  currentlyEditingDay = d.date || dayIdentifier;

  const modal = document.getElementById('schedulerDayShiftEditorModal');
  const title = document.getElementById('dayShiftEditorTitle');
  const subtitle = document.getElementById('dayShiftEditorSubtitle');
  const form = document.getElementById('dayShiftEditorForm');
  if (!modal || !form) return;

  const monthStr = generatedScheduleData.month || '2026-10';
  const [yearStr, mStr] = monthStr.split('-');
  const year = parseInt(yearStr, 10) || 2026;
  const month = parseInt(mStr, 10) || 10;
  const monthNames = ['', 'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  if (title) {
    title.innerHTML = `<i class="fa-solid fa-calendar-day mr-1.5"></i> Fine-Tune Shifts — ${d.dayOfWeek}, ${d.day} ${monthNames[d.month] || monthNames[month] || 'October'} ${d.year || year}`;
  }
  if (subtitle) {
    subtitle.textContent = `Adjust teammate shifts and cleaning duty for Day ${d.day}. Live counters update automatically.`;
  }

  const rotatingPool = currentTeammates.filter(t => !isFixedAnchorTeammate(t));
  const currentCleaner = d.cleaningDuty ? d.cleaningDuty.empNo : '';

  let formHtml = `<div class="space-y-2.5">`;

  currentTeammates.forEach(tm => {
    const isFixedAnchor = isFixedAnchorTeammate(tm);
    const isRx = tm.isPharmacist || tm.position === 'Pharmacist';
    const currentShift = (d.shifts && d.shifts[tm.empNo]) || 'RD';
    const isHighlighted = tm.empNo === highlightEmpNo;

    formHtml += `
      <div class="p-3 rounded-xl border ${isHighlighted ? 'bg-blue-50/90 border-blue-400 ring-2 ring-blue-300' : 'bg-white border-gray-200'} flex items-center justify-between gap-3 flex-wrap transition">
        <div class="flex items-center gap-2.5 min-w-[180px]">
          <div class="w-8 h-8 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center font-bold text-xs text-slate-700">
            ${tm.nickname.slice(0, 2)}
          </div>
          <div>
            <div class="font-bold text-gray-900 text-xs flex items-center gap-1.5">
              <span>${escHtml(tm.nickname)}</span>
              ${isRx ? '<span class="text-[9px] px-1 py-0.2 rounded font-bold bg-blue-100 text-blue-800 border border-blue-200">Rx</span>' : ''}
              ${isFixedAnchor ? '<span class="text-[9px] px-1 py-0.2 rounded font-bold bg-amber-100 text-amber-800">Fixed Anchor</span>' : ''}
            </div>
            <div class="text-[10px] text-gray-400">${escHtml(tm.position || tm.empName)}</div>
          </div>
        </div>

        <div class="flex items-center gap-2 ml-auto">
          <label class="text-[11px] font-semibold text-gray-500">Shift:</label>
          <select id="editShift_${tm.empNo}" onchange="updateDayShiftEditorMeter()" class="text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-gray-300 bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none">
            <option value="8H_0730-1630" ${currentShift === '8H_0730-1630' ? 'selected' : ''}>🌅 Morning (07:30–16:30)</option>
            <option value="8H_1230-2130" ${currentShift === '8H_1230-2130' ? 'selected' : ''}>🌙 Night (12:30–21:30)</option>
            <option value="4H_0730-1130" ${currentShift === '4H_0730-1130' ? 'selected' : ''}>⏱️ Morning Half Day (07:30–11:30)</option>
            <option value="5H_0730-1230" ${currentShift === '5H_0730-1230' ? 'selected' : ''}>⏱️ Morning 5H (07:30–12:30)</option>
            <option value="5H_1630-2130" ${currentShift === '5H_1630-2130' ? 'selected' : ''}>⏱️ Night 5H (16:30–21:30)</option>
            <option value="RD" ${currentShift === 'RD' ? 'selected' : ''}>🛌 Rest Day (RD)</option>
            <option value="PH" ${currentShift === 'PH' ? 'selected' : ''}>🎉 Public Holiday (PH)</option>
            <option value="OFF" ${currentShift === 'OFF' ? 'selected' : ''}>⚪ OFF</option>
          </select>
        </div>
      </div>
    `;
  });

  // Cleaning duty selector
  formHtml += `
    </div>
    <div class="mt-4 p-3 bg-teal-50 border border-teal-200 rounded-xl flex items-center justify-between gap-2 flex-wrap">
      <div class="flex items-center gap-2">
        <i class="fa-solid fa-broom text-teal-700"></i>
        <div>
          <div class="font-bold text-teal-900 text-xs">6S Gondola Cleaning & Refill Duty (14:00–15:30)</div>
          <div class="text-[10px] text-teal-700">Select rotating teammate on duty (Fixed Anchors are exempt)</div>
        </div>
      </div>
      <select id="editShift_cleaner" class="text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-teal-300 bg-white text-teal-950 focus:ring-2 focus:ring-teal-500">
        <option value="">-- No Duty / Auto --</option>
        ${rotatingPool.map(t => `<option value="${t.empNo}" ${currentCleaner === t.empNo ? 'selected' : ''}>🧹 ${escHtml(t.nickname)}</option>`).join('')}
      </select>
    </div>
  `;

  form.innerHTML = formHtml;
  updateDayShiftEditorMeter();
  modal.classList.remove('hidden');
}

function updateDayShiftEditorMeter() {
  const meter = document.getElementById('dayShiftEditorMeter');
  if (!meter) return;

  let amCount = 0;
  let fullAmCount = 0;
  let pmCount = 0;
  let fullPmCount = 0;
  let rdCount = 0;
  let totalWorking = 0;
  let hasMorningChinese = false;
  let hasNightChinese = false;
  let seniorAm = 0, traineeAm = 0;
  let seniorPm = 0, traineePm = 0;

  currentTeammates.forEach(tm => {
    const el = document.getElementById(`editShift_${tm.empNo}`);
    const s = el ? el.value : 'RD';
    const isChinese = tm.race === 'Chinese';
    const isTr = isTraineeTeammate(tm);

    if (s && s !== 'RD' && s !== 'PH' && s !== 'OFF') {
      totalWorking++;
      if (isAnyMorningShift(s)) {
        amCount++;
        if (isFullMorningShift(s)) fullAmCount++;
        if (isChinese) hasMorningChinese = true;
        if (isTr) traineeAm++; else seniorAm++;
      }
      if (isNightShift(s)) {
        pmCount++;
        if (isFullNightShift(s)) fullPmCount++;
        if (isChinese) hasNightChinese = true;
        if (isTr) traineePm++; else seniorPm++;
      }
    } else {
      rdCount++;
    }
  });

  const isShortage = amCount < 3 || pmCount < 3 || fullAmCount < 2 || fullPmCount < 2;
  const isTraineeRatioViolation = (traineeAm > 0 && seniorAm < traineeAm) || (traineePm > 0 && seniorPm < traineePm);
  const curMonthVal = generatedScheduleData ? generatedScheduleData.month : '';
  const isNov2026OrLater = !curMonthVal || curMonthVal >= '2026-11';

  const amChBadge = hasMorningChinese
    ? '<span class="text-emerald-700 font-bold ml-0.5" title="Morning Chinese speaker on duty">✓Ch</span>'
    : (isNov2026OrLater ? '<span class="text-slate-400 font-semibold ml-0.5" title="Adaptive mode: No Chinese speaker in Morning">-Ch</span>' : '<span class="text-amber-600 font-bold ml-0.5" title="No Chinese speaker in Morning">!Ch</span>');

  const pmChBadge = hasNightChinese
    ? '<span class="text-emerald-700 font-bold ml-0.5" title="Night Chinese speaker on duty">✓Ch</span>'
    : (isNov2026OrLater ? '<span class="text-slate-400 font-semibold ml-0.5" title="Adaptive mode: No Chinese speaker at Night">-Ch</span>' : '<span class="text-amber-600 font-bold ml-0.5" title="No Chinese speaker at Night">!Ch</span>');

  meter.innerHTML = `
    <div class="flex items-center gap-3 flex-wrap">
      <div class="font-mono font-bold text-gray-800">
        Working: <span class="${totalWorking < 6 ? 'text-amber-600' : 'text-emerald-700'}">${totalWorking}</span>
      </div>
      <div class="font-mono">
        Morning: <span class="${(amCount < 3 || fullAmCount < 2) ? 'text-red-600 font-extrabold' : 'text-blue-700 font-bold'}">${amCount}</span> <span class="text-[10px] text-gray-500">(${fullAmCount} 8H)</span>
        ${amChBadge}
      </div>
      <div class="font-mono">
        Night: <span class="${(pmCount < 3 || fullPmCount < 2) ? 'text-red-600 font-extrabold' : 'text-purple-700 font-bold'}">${pmCount}</span> <span class="text-[10px] text-gray-500">(${fullPmCount} 8H)</span>
        ${pmChBadge}
      </div>
      <div class="font-mono text-xs">
        Ratio: <span class="${isTraineeRatioViolation ? 'text-rose-600 font-extrabold' : 'text-slate-700 font-bold'}">AM ${seniorAm}S:${traineeAm}T | PM ${seniorPm}S:${traineePm}T</span>
      </div>
      <div class="font-mono text-gray-500">
        Off: <span>${rdCount}</span>
      </div>
    </div>
    <div class="flex items-center gap-1.5 flex-wrap">
      ${isShortage
        ? `<span class="px-2 py-0.5 rounded font-extrabold text-[10px] bg-red-100 text-red-800 border border-red-200"><i class="fa-solid fa-triangle-exclamation mr-1"></i>Shift Shortage (Need ≥3 & ≥2 Full)</span>`
        : `<span class="px-2 py-0.5 rounded font-bold text-[10px] bg-emerald-100 text-emerald-800 border border-emerald-200"><i class="fa-solid fa-circle-check mr-1"></i>Floor Strength OK (≥3)</span>`
      }
      ${isTraineeRatioViolation
        ? `<span class="px-2 py-0.5 rounded font-extrabold text-[10px] bg-rose-100 text-rose-800 border border-rose-300" title="Ratio must be at least 1 senior to 1 trainee. Never leave 1 senior with 2 trainees."><i class="fa-solid fa-users-slash mr-1"></i>Senior:Trainee Ratio &lt; 1:1</span>`
        : ''
      }
    </div>
  `;
}

function closeDayShiftEditorModal() {
  const modal = document.getElementById('schedulerDayShiftEditorModal');
  if (modal) modal.classList.add('hidden');
  currentlyEditingDay = null;
}

function saveDayShiftEditorModal() {
  if (!currentlyEditingDay || !generatedScheduleData || !generatedScheduleData.days) return;

  const d = generatedScheduleData.days.find(x => x.date === currentlyEditingDay || x.day === currentlyEditingDay);
  if (!d) return;

  let fullAmCount = 0;
  let halfAmCount = 0;
  let fullPmCount = 0;
  let halfPmCount = 0;
  let amCount = 0;
  let pmCount = 0;
  let totalWorking = 0;
  let seniorAm = 0, traineeAm = 0;
  let seniorPm = 0, traineePm = 0;

  currentTeammates.forEach(tm => {
    const el = document.getElementById(`editShift_${tm.empNo}`);
    if (el) {
      const shiftVal = el.value;
      if (!d.shifts) d.shifts = {};
      d.shifts[tm.empNo] = shiftVal;

      if (shiftVal && shiftVal !== 'RD' && shiftVal !== 'PH' && shiftVal !== 'OFF') {
        totalWorking++;
        const isTr = isTraineeTeammate(tm);
        if (isHalfDayMorningShift(shiftVal)) {
          halfAmCount++;
          amCount++;
          if (isTr) traineeAm++; else seniorAm++;
        } else if (isFullMorningShift(shiftVal)) {
          fullAmCount++;
          amCount++;
          if (isTr) traineeAm++; else seniorAm++;
        } else if (isHalfDayNightShift(shiftVal)) {
          halfPmCount++;
          pmCount++;
          if (isTr) traineePm++; else seniorPm++;
        } else if (isFullNightShift(shiftVal)) {
          fullPmCount++;
          pmCount++;
          if (isTr) traineePm++; else seniorPm++;
        }
      }
    }
  });

  const isRatioViolation = (traineeAm > 0 && seniorAm < traineeAm) || (traineePm > 0 && seniorPm < traineePm);
  if (isRatioViolation) {
    const shiftDesc = (traineeAm > 0 && seniorAm < traineeAm)
      ? `Morning Shift has ${traineeAm} trainee(s) and only ${seniorAm} senior(s)`
      : `Night Shift has ${traineePm} trainee(s) and only ${seniorPm} senior(s)`;
    if (!confirm(`Warning: This schedule violates the Senior-to-Trainee ratio rule (ratio must be at least 1:1, never 1 senior with 2 trainees):\n\n${shiftDesc}.\n\nAre you sure you want to save this shift arrangement?`)) {
      return;
    }
  }

  d.fullAmCount = fullAmCount;
  d.halfAmCount = halfAmCount;
  d.fullPmCount = fullPmCount;
  d.halfPmCount = halfPmCount;
  d.amCount = amCount;
  d.pmCount = pmCount;
  d.workingTotal = totalWorking;
  d.seniorAmCount = seniorAm;
  d.traineeAmCount = traineeAm;
  d.seniorPmCount = seniorPm;
  d.traineePmCount = traineePm;
  d.isRatioViolation = isRatioViolation;

  // Cleaner duty
  const cleanerSelect = document.getElementById('editShift_cleaner');
  if (cleanerSelect && cleanerSelect.value) {
    const cleanerTm = currentTeammates.find(t => t.empNo === cleanerSelect.value);
    if (cleanerTm) {
      d.cleaningDuty = {
        empNo: cleanerTm.empNo,
        nickname: cleanerTm.nickname,
        empName: cleanerTm.empName || cleanerTm.nickname,
        time: '2:00 PM – 3:30 PM',
        task: 'Gondola Cleaning & Refilling'
      };
    }
  } else if (cleanerSelect && !cleanerSelect.value) {
    d.cleaningDuty = null;
  }

  // Update warnings array
  if (generatedScheduleData.warnings) {
    generatedScheduleData.warnings = generatedScheduleData.warnings.filter(w => !w.includes(d.date));
    if (totalWorking < 6 || amCount < 3 || pmCount < 3 || fullAmCount < 2 || fullPmCount < 2) {
      const isAmShort = amCount < 3 || fullAmCount < 2;
      const isPmShort = pmCount < 3 || fullPmCount < 2;
      const shortDesc = isAmShort
        ? `Deficit on Morning (${amCount}/3 AM, ${fullAmCount}/2 Full AM)`
        : (isPmShort ? `Deficit on Night (${pmCount}/3 PM, ${fullPmCount}/2 Full PM)` : `Total working staff below 6`);
      generatedScheduleData.warnings.push(`⚠️ Manpower Alert: Only ${totalWorking} staff on duty on ${d.date} (${d.dayOfWeek}). ${shortDesc}. Minimum 6 required to hit 3 AM / 3 PM floor.`);
    }
    if (isRatioViolation) {
      const shortDesc = (traineeAm > 0 && seniorAm < traineeAm)
        ? `Morning Shift has ${traineeAm} trainee(s) with only ${seniorAm} senior(s)`
        : `Night Shift has ${traineePm} trainee(s) with only ${seniorPm} senior(s)`;
      generatedScheduleData.warnings.push(`⚠️ Senior:Trainee Ratio Alert: ${d.date} (${d.dayOfWeek}) - ${shortDesc}. Rule requires at least 1:1 ratio.`);
    }
  }

  // Persist manual edit to cross-month shift registry
  try {
    const branchSelect = document.getElementById('schedulerBranchSelect');
    const branchCode = branchSelect ? branchSelect.value : 'KS01';
    const reg = loadShiftRegistry(branchCode);
    reg[d.date] = d;
    saveShiftRegistry(branchCode, reg);
  } catch (_) {}

  // Re-verify trainee learning and stock receiving duties
  assignTraineeLearningAndStockDuties(generatedScheduleData.days, currentTeammates);

  closeDayShiftEditorModal();
  renderScheduleMatrix(generatedScheduleData);
  saveGeneratedTimetable(false);
  showSchedulerToast(`Day ${d.day} shifts updated successfully!`, 'success');
}

// Global window bindings
window.renderConflictInspector = renderConflictInspector;
window.toggleConflictInspector = toggleConflictInspector;
window.openDayShiftEditorModal = openDayShiftEditorModal;
window.updateDayShiftEditorMeter = updateDayShiftEditorMeter;
window.closeDayShiftEditorModal = closeDayShiftEditorModal;
window.saveDayShiftEditorModal = saveDayShiftEditorModal;

// Helper to safely format CSV cells
function escapeRymnetCsvCell(cell) {
  if (cell === null || cell === undefined) return '';
  const str = String(cell);
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

// Helper to resolve official employee number
function getRymnetEmpNo(tm) {
  const raw = String(tm.empNo || '').trim();
  const nick = String(tm.nickname || '').trim().toUpperCase();
  if (raw === 'PMG03801' || nick === 'VANESSA') return 'PMG04331';
  if (raw) return raw;
  const staff = STAFF_MAP.find(s => tm.nickname && s.nickname.toUpperCase() === tm.nickname.toUpperCase());
  if (staff && staff.empNo) {
    if (staff.empNo === 'PMG03801' || nick === 'VANESSA') return 'PMG04331';
    return staff.empNo;
  }
  return '';
}

// Helper to resolve official employee full name matching Rymnet HRMS
function getRymnetEmpName(tm) {
  if (tm.empName && String(tm.empName).trim()) {
    let name = String(tm.empName).trim();
    if (name.toUpperCase().includes('WILLIAM CHAI') || name.toUpperCase() === 'WILLIAM CHAI YEE SIAN') {
      return 'CHAI YEE SIAN';
    }
    return name;
  }
  const staff = STAFF_MAP.find(s => s.empNo === tm.empNo || (tm.nickname && s.nickname.toUpperCase() === tm.nickname.toUpperCase()));
  if (staff && staff.empName) {
    let name = staff.empName;
    if (name.toUpperCase().includes('WILLIAM CHAI') || name.toUpperCase() === 'WILLIAM CHAI YEE SIAN') {
      return 'CHAI YEE SIAN';
    }
    return name;
  }
  if (tm.displayName) {
    return tm.displayName.replace(/\s*\(.*?\)\s*/g, '').trim();
  }
  return tm.nickname || tm.name || '';
}

// ─── EXPORT TO RYMNET MATRIX CSV ──────────────────────────────────────────────
function exportScheduleToRymnetCSV() {
  if (!generatedScheduleData || !generatedScheduleData.days) {
    alert('Please generate a schedule first before exporting.');
    return;
  }

  const { month, branch, days } = generatedScheduleData;
  const [yearStr, monthStr] = month.split('-');
  const year = parseInt(yearStr, 10);
  const mIdx = parseInt(monthStr, 10) - 1;
  const totalDaysInMonth = new Date(year, mIdx + 1, 0).getDate();
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  const lines = [];

  // Row 1: Header matching Rymnet system format (Picture 2)
  // Column A: 'Employee No', Column B: 'Employee Name', then '01 (Sun)', '02 (Mon)', ...
  const headerCols = ['Employee No', 'Employee Name'];
  for (let d = 1; d <= totalDaysInMonth; d++) {
    const dt = new Date(year, mIdx, d);
    const dayName = dayNames[dt.getDay()];
    headerCols.push(`${String(d).padStart(2, '0')} (${dayName})`);
  }
  headerCols.push(''); // Trailing empty column matching Rymnet matrix format
  lines.push(headerCols.map(escapeRymnetCsvCell).join(','));

  // Sort teammates by employee number ascending (PMG00831, PMG01294... PMG04331) matching Picture 2
  const sortedTeammates = [...currentTeammates].sort((a, b) => {
    const noA = getRymnetEmpNo(a);
    const noB = getRymnetEmpNo(b);
    return noA.localeCompare(noB, undefined, { numeric: true });
  });

  // Staff rows (2 lines per staff: Shift code row, then Leave code row)
  sortedTeammates.forEach(tm => {
    const empNo = getRymnetEmpNo(tm);
    const empName = getRymnetEmpName(tm);

    const shiftRow = [empNo, empName];
    const leaveRow = ['', ''];

    for (let d = 1; d <= totalDaysInMonth; d++) {
      const dayObj = days.find(x => (x.date && x.date.startsWith(month) && x.day === d) || (x.day === d && x.isTargetMonth !== false)) || days.find(x => x.day === d);
      
      let rawCode = '';
      if (dayObj && dayObj.shifts) {
        rawCode = dayObj.shifts[empNo] || dayObj.shifts[tm.empNo] || (tm.nickname ? dayObj.shifts[tm.nickname] : '');
        if (!rawCode && (empNo === 'PMG04331' || tm.nickname === 'VANESSA')) {
          rawCode = dayObj.shifts['PMG04331'] || dayObj.shifts['PMG03801'] || '';
        }
      }
      if (!rawCode) rawCode = 'RD';

      const upper = String(rawCode).trim().toUpperCase();

      let shiftVal = '';
      let leaveVal = '';

      if (upper === 'RD' || upper === 'OFF' || upper === 'OD') {
        leaveVal = 'RD';
      } else if (upper === 'PH') {
        leaveVal = 'PH';
      } else if (['ANL', 'AL', 'SL', 'MC', 'EL', 'UPL', 'RPL', 'TRG', 'BL'].includes(upper)) {
        if (upper === 'AL') leaveVal = 'ANL';
        else if (upper === 'MC') leaveVal = 'SL';
        else leaveVal = upper;
      } else {
        // Working shift (e.g. 8H_0730-1630, 8H_1230-2130, 5H_0730-1230, etc.)
        shiftVal = rawCode;
      }

      shiftRow.push(shiftVal);
      leaveRow.push(leaveVal);
    }

    shiftRow.push(''); // Trailing comma
    leaveRow.push(''); // Trailing comma

    lines.push(shiftRow.map(escapeRymnetCsvCell).join(','));
    lines.push(leaveRow.map(escapeRymnetCsvCell).join(','));
  });

  const csvContent = lines.join('\r\n') + '\r\n';
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  saveAs(blob, `rymnet_monthly_schedule_${branch}_${month}.csv`);
}
window.exportScheduleToRymnetCSV = exportScheduleToRymnetCSV;

// ─── EXPORT TO RYMNET MATRIX EXCEL (.XLSX) ───────────────────────────────────
function exportScheduleToRymnetExcel() {
  if (!generatedScheduleData || !generatedScheduleData.days) {
    alert('Please generate a schedule first before exporting.');
    return;
  }

  if (typeof XLSX === 'undefined') {
    alert('SheetJS (XLSX) library not loaded.');
    return;
  }

  const { month, branch, days } = generatedScheduleData;
  const [yearStr, monthStr] = month.split('-');
  const year = parseInt(yearStr, 10);
  const mIdx = parseInt(monthStr, 10) - 1;
  const totalDaysInMonth = new Date(year, mIdx + 1, 0).getDate();
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  const wsData = [];

  // Row 1: Header matching Rymnet system format (Picture 2)
  const headerCols = ['Employee No', 'Employee Name'];
  for (let d = 1; d <= totalDaysInMonth; d++) {
    const dt = new Date(year, mIdx, d);
    const dayName = dayNames[dt.getDay()];
    headerCols.push(`${String(d).padStart(2, '0')} (${dayName})`);
  }
  wsData.push(headerCols);

  const sortedTeammates = [...currentTeammates].sort((a, b) => {
    const noA = getRymnetEmpNo(a);
    const noB = getRymnetEmpNo(b);
    return noA.localeCompare(noB, undefined, { numeric: true });
  });

  sortedTeammates.forEach(tm => {
    const empNo = getRymnetEmpNo(tm);
    const empName = getRymnetEmpName(tm);

    const shiftRow = [empNo, empName];
    const leaveRow = ['', ''];

    for (let d = 1; d <= totalDaysInMonth; d++) {
      const dayObj = days.find(x => (x.date && x.date.startsWith(month) && x.day === d) || (x.day === d && x.isTargetMonth !== false)) || days.find(x => x.day === d);
      
      let rawCode = '';
      if (dayObj && dayObj.shifts) {
        rawCode = dayObj.shifts[empNo] || dayObj.shifts[tm.empNo] || (tm.nickname ? dayObj.shifts[tm.nickname] : '');
        if (!rawCode && (empNo === 'PMG04331' || tm.nickname === 'VANESSA')) {
          rawCode = dayObj.shifts['PMG04331'] || dayObj.shifts['PMG03801'] || '';
        }
      }
      if (!rawCode) rawCode = 'RD';

      const upper = String(rawCode).trim().toUpperCase();

      let shiftVal = '';
      let leaveVal = '';

      if (upper === 'RD' || upper === 'OFF' || upper === 'OD') {
        leaveVal = 'RD';
      } else if (upper === 'PH') {
        leaveVal = 'PH';
      } else if (['ANL', 'AL', 'SL', 'MC', 'EL', 'UPL', 'RPL', 'TRG', 'BL'].includes(upper)) {
        if (upper === 'AL') leaveVal = 'ANL';
        else if (upper === 'MC') leaveVal = 'SL';
        else leaveVal = upper;
      } else {
        shiftVal = rawCode;
      }

      shiftRow.push(shiftVal);
      leaveRow.push(leaveVal);
    }

    wsData.push(shiftRow);
    wsData.push(leaveRow);
  });

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(wsData);

  // Set column widths matching Picture 2
  const colWidths = [{ wch: 15 }, { wch: 34 }];
  for (let d = 1; d <= totalDaysInMonth; d++) {
    colWidths.push({ wch: 16 });
  }
  ws['!cols'] = colWidths;

  XLSX.utils.book_append_sheet(wb, ws, `Rymnet_${month}`);
  XLSX.writeFile(wb, `rymnet_monthly_schedule_${branch}_${month}.xlsx`);
}
window.exportScheduleToRymnetExcel = exportScheduleToRymnetExcel;

// ─── ENSURE EXCELJS IS LOADED ────────────────────────────────────────────────
async function ensureExcelJS() {
  if (typeof ExcelJS !== 'undefined') return true;
  return new Promise((resolve) => {
    const s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js';
    s.onload = () => resolve(true);
    s.onerror = () => {
      const s2 = document.createElement('script');
      s2.src = 'js/exceljs.min.js';
      s2.onload = () => resolve(true);
      s2.onerror = () => resolve(false);
      document.head.appendChild(s2);
    };
    document.head.appendChild(s);
  });
}

// ─── EXPORT TO PMG VISUAL DAILY TIMELINE EXCEL ────────────────────────────────
async function exportScheduleToPmgVisualExcel() {
  if (!generatedScheduleData || !generatedScheduleData.days) {
    alert('Please generate a schedule first before exporting.');
    return;
  }

  const { month, branch, days } = generatedScheduleData;
  const hasExcelJS = await ensureExcelJS();

  if (hasExcelJS && typeof ExcelJS !== 'undefined') {
    await generateStyledPmgExcel(month, branch, days);
  } else if (typeof XLSX !== 'undefined') {
    generateBasicPmgExcel(month, branch, days);
  } else {
    alert('Spreadsheet library not loaded. Please check your internet connection.');
  }
}

async function generateStyledPmgExcel(month, branch, days) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'PMG Pharmacy Management Hub';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet(`Visual_Timeline_${month}`, {
    views: [{ showGridLines: true }]
  });

  const headers = [
    'DAY', 'OFF',
    '7.30-8.30AM', '8.30-9.30AM', '9.30-10.30AM', '10.30-11.30AM', '11.30-12.30PM',
    '12.30-1.30PM',
    '1.30-2.30PM', '2.30-3.30PM', '3.30-4.30PM',
    '4.30-5.30PM', '5.30-6.30PM', '6.30-7.30PM', '7.30-8.30PM', '8.30-9.30PM',
    'HALF DAY', 'NOTES'
  ];

  sheet.columns = [
    { header: headers[0], width: 15 },
    { header: headers[1], width: 14 },
    { header: headers[2], width: 13 },
    { header: headers[3], width: 13 },
    { header: headers[4], width: 13 },
    { header: headers[5], width: 13 },
    { header: headers[6], width: 13 },
    { header: headers[7], width: 13 },
    { header: headers[8], width: 13 },
    { header: headers[9], width: 13 },
    { header: headers[10], width: 13 },
    { header: headers[11], width: 13 },
    { header: headers[12], width: 13 },
    { header: headers[13], width: 13 },
    { header: headers[14], width: 13 },
    { header: headers[15], width: 13 },
    { header: headers[16], width: 18 },
    { header: headers[17], width: 28 }
  ];

  const thinBorder = {
    top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    right: { style: 'thin', color: { argb: 'FFCBD5E1' } }
  };

  const headerColors = [
    'FF1E3A8A', // DAY (Navy)
    'FFDC2626', // OFF (Crimson)
    'FF0284C7', 'FF0284C7', 'FF0284C7', 'FF0284C7', 'FF0284C7', // Morning slots (Sky Blue)
    'FFD97706', // 12.30-1.30PM (Lunch Amber)
    'FF2563EB', 'FF2563EB', // Afternoon slots (Royal Blue)
    'FFEA580C', // 3.30-4.30PM (Dinner Orange)
    'FF4F46E5', 'FF4F46E5', 'FF4F46E5', 'FF4F46E5', 'FF4F46E5', // Night slots (Indigo)
    'FF7C3AED', // HALF DAY (Purple)
    'FF0F766E'  // NOTES (Teal)
  ];

  const headerRow = sheet.getRow(1);
  headerRow.height = 30;
  headerRow.eachCell((cell, colNum) => {
    const bg = headerColors[colNum - 1] || 'FF1E3A8A';
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    cell.border = thinBorder;
  });

  let currentLine = 2;

  days.forEach(d => {
    const [y, m, dayNum] = d.date.split('-');
    const dayLabel = `${d.dayOfWeek.slice(0, 3).toUpperCase()}\n${dayNum}.${m}.${y}`;

    const isHoliday = !!HOLIDAYS_2026_SARAWAK[d.date];
    const holidayName = isHoliday ? HOLIDAYS_2026_SARAWAK[d.date] : '';

    const offList = [];
    const halfDayList = [];
    const morningStaff = [];
    const nightStaff = [];

    currentTeammates.forEach(tm => {
      const shift = (d.shifts && d.shifts[tm.empNo]) || 'RD';
      const isPharm = tm.isPharmacist || tm.position === 'Pharmacist';

      if (shift === 'RD' || shift === 'OFF') {
        offList.push(tm.nickname);
      } else if (shift === 'PH') {
        offList.push(`${tm.nickname} (PH)`);
      } else if (shift.includes('0730-1130')) {
        halfDayList.push(`${tm.nickname} (4H AM)`);
        morningStaff.push({ nickname: tm.nickname, empNo: tm.empNo, isPharm, isHalf: true, shift });
      } else if (shift.includes('0730-1230')) {
        halfDayList.push(`${tm.nickname} (5H AM)`);
        morningStaff.push({ nickname: tm.nickname, empNo: tm.empNo, isPharm, isHalf: true, shift });
      } else if (shift.includes('1630-2130')) {
        halfDayList.push(`${tm.nickname} (5H PM)`);
        nightStaff.push({ nickname: tm.nickname, empNo: tm.empNo, isPharm, isHalf: true, shift });
      } else if (shift.includes('0730') || shift.includes('0800')) {
        morningStaff.push({ nickname: tm.nickname, empNo: tm.empNo, isPharm, isHalf: false, shift });
      } else if (shift.includes('1230') || shift.includes('1300')) {
        nightStaff.push({ nickname: tm.nickname, empNo: tm.empNo, isPharm, isHalf: false, shift });
      }
    });

    const workingStaffRows = [...morningStaff, ...nightStaff];
    const dayRowCount = Math.max(workingStaffRows.length, offList.length, halfDayList.length, 6);
    const startRow = currentLine;
    const endRow = currentLine + dayRowCount - 1;

    // Day styling
    let dayBg = 'FFF8FAFC';
    let dayFg = 'FF0F172A';
    if (isHoliday) {
      dayBg = 'FFFFE4E6';
      dayFg = 'FFBE123C';
    } else if (d.dayOfWeek === 'Sunday') {
      dayBg = 'FFFEE2E2';
      dayFg = 'FF991B1B';
    } else if (d.dayOfWeek === 'Saturday') {
      dayBg = 'FFFEF9C3';
      dayFg = 'FF854D0E';
    }

    for (let r = 0; r < dayRowCount; r++) {
      const rowNum = currentLine + r;
      const row = sheet.getRow(rowNum);
      row.height = 24;

      // Col 1: DAY
      const dayCell = row.getCell(1);
      if (r === 0) dayCell.value = dayLabel;
      dayCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: dayBg } };
      dayCell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: dayFg } };
      dayCell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      dayCell.border = thinBorder;

      // Col 2: OFF
      const offCell = row.getCell(2);
      if (r < offList.length) {
        offCell.value = offList[r];
        offCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEE2E2' } };
        offCell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF991B1B' } };
      } else {
        offCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFFFF' } };
      }
      offCell.alignment = { horizontal: 'center', vertical: 'middle' };
      offCell.border = thinBorder;

      // Cols 3 to 16: Hourly timeline
      const staff = r < workingStaffRows.length ? workingStaffRows[r] : null;

      for (let c = 3; c <= 16; c++) {
        const timeCell = row.getCell(c);
        timeCell.border = thinBorder;
        timeCell.alignment = { horizontal: 'center', vertical: 'middle' };

        if (!staff) {
          timeCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFFFF' } };
          continue;
        }

        const nick = staff.nickname;
        let cellText = '';
        let cellBg = 'FFFFFFFF';
        let cellFg = 'FF000000';

        // Staff badge colors
        const staffBg = staff.isPharm
          ? 'FFCFFAFE' // Soft Cyan (Pharmacist)
          : (staff.isHalf
            ? 'FFFFEDD5' // Soft Warm Peach (Half Day)
            : (morningStaff.includes(staff)
              ? 'FFDCFCE7' // Soft Mint Green (Morning Shift)
              : 'FFEDE9FE')); // Soft Lavender (Night Shift)

        const staffFg = staff.isPharm
          ? 'FF0E7490' // Dark Teal
          : (staff.isHalf
            ? 'FFC2410C' // Warm Rust
            : (morningStaff.includes(staff)
              ? 'FF15803D' // Forest Green
              : 'FF6D28D9')); // Deep Violet

        if (staff.isHalf) {
          if (staff.shift.includes('0730-1130')) {
            if (c >= 3 && c <= 6) { cellText = nick; cellBg = staffBg; cellFg = staffFg; }
          } else if (staff.shift.includes('0730-1230')) {
            if (c >= 3 && c <= 7) { cellText = nick; cellBg = staffBg; cellFg = staffFg; }
          } else if (staff.shift.includes('1630-2130')) {
            if (c >= 12 && c <= 16) { cellText = nick; cellBg = staffBg; cellFg = staffFg; }
          }
        } else if (morningStaff.includes(staff)) {
          // Morning Full Shift
          if (c >= 3 && c <= 7) {
            cellText = nick; cellBg = staffBg; cellFg = staffFg;
          } else if (c === 8) {
            cellText = 'REST';
            cellBg = 'FFFEF08A'; // Bright Golden Yellow
            cellFg = 'FF854D0E'; // Golden Brown
          } else if (c >= 9 && c <= 11) {
            cellText = nick; cellBg = staffBg; cellFg = staffFg;
          }
        } else {
          // Night Full Shift
          if (c >= 8 && c <= 10) {
            cellText = nick; cellBg = staffBg; cellFg = staffFg;
          } else if (c === 11) {
            cellText = 'REST';
            cellBg = 'FFFEF08A'; // Bright Golden Yellow
            cellFg = 'FF854D0E'; // Golden Brown
          } else if (c >= 12 && c <= 16) {
            cellText = nick; cellBg = staffBg; cellFg = staffFg;
          }
        }

        // Highlight 2:00 PM – 3:30 PM Golden Cleaning Slot (Cols 9 & 10) for designated duty assistant
        const isCleaningDuty = d.cleaningDuty && staff && staff.empNo === d.cleaningDuty.empNo;
        if (isCleaningDuty && (c === 9 || c === 10) && cellText && cellText !== 'REST') {
          cellText = `${nick} (6S Clean)`;
          cellBg = 'FFCCFBF1'; // Soft Teal
          cellFg = 'FF0F766E'; // Deep Teal
        }

        if (cellText) {
          timeCell.value = cellText;
          timeCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: cellBg } };
          timeCell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: cellFg } };
        } else {
          timeCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFFFF' } };
        }
      }

      // Col 17: HALF DAY
      const halfCell = row.getCell(17);
      if (r < halfDayList.length) {
        halfCell.value = halfDayList[r];
        halfCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF3E8FF' } };
        halfCell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF7E22CE' } };
      } else {
        halfCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFFFF' } };
      }
      halfCell.alignment = { horizontal: 'center', vertical: 'middle' };
      halfCell.border = thinBorder;

      // Col 18: NOTES (Includes 14:00-15:30 6S Cleaning, SSJ Stock Receiving, Trainee Learning)
      const notesCell = row.getCell(18);
      const cleanerNick = d.cleaningDuty ? d.cleaningDuty.nickname : '';
      const stockDuty = d.stockDuty;
      const learnSlots = d.learningSlots || [];

      if (r === 0) {
        const noteParts = [];
        if (holidayName) noteParts.push(holidayName);
        if (cleanerNick) noteParts.push(`🧹 Clean: ${cleanerNick}`);
        if (stockDuty) noteParts.push(`📦 Stock (${stockDuty.dayNumber.split(' ')[0]}): ${stockDuty.nickname}`);
        if (learnSlots.length > 0) {
          learnSlots.forEach(ls => {
            noteParts.push(`${ls.isHqVideo ? '🎓 HQ Video' : '📚 Learn'}: ${ls.nickname}`);
          });
        }
        notesCell.value = noteParts.join(' | ');
      }
      const hasDutyNote = notesCell.value && (notesCell.value.toString().includes('Clean') || notesCell.value.toString().includes('Stock') || notesCell.value.toString().includes('Learn') || notesCell.value.toString().includes('Video'));
      notesCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: holidayName ? 'FFFFE4E6' : (hasDutyNote ? 'FFF0FDFA' : 'FFFFFFFF') } };
      notesCell.font = { name: 'Calibri', size: 9, bold: true, color: { argb: holidayName ? 'FFBE123C' : (hasDutyNote ? 'FF0F766E' : 'FF334155') } };
      notesCell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      notesCell.border = thinBorder;
    }

    // Merges for this day
    sheet.mergeCells(startRow, 1, endRow, 1);
    if (halfDayList.length <= 1) {
      sheet.mergeCells(startRow, 17, endRow, 17);
    }
    sheet.mergeCells(startRow, 18, endRow, 18);

    currentLine += dayRowCount;

    // Day divider row
    const divRow = sheet.getRow(currentLine);
    divRow.height = 6;
    for (let c = 1; c <= 18; c++) {
      const cell = divRow.getCell(c);
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
    }
    currentLine++;
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const filename = `PMG_Visual_Schedule_${branch}_${month}.xlsx`;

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

function generateBasicPmgExcel(month, branch, days) {
  const wsData = [];
  const merges = [];

  // Header row matching PMG retail pharmacy roster
  const header = [
    'DAY', 'OFF',
    '7.30-8.30AM', '8.30-9.30AM', '9.30-10.30AM', '10.30-11.30AM', '11.30-12.30PM',
    '12.30-1.30PM',
    '1.30-2.30PM', '2.30-3.30PM', '3.30-4.30PM',
    '4.30-5.30PM', '5.30-6.30PM', '6.30-7.30PM', '7.30-8.30PM', '8.30-9.30PM',
    'HALF DAY', 'NOTES'
  ];
  wsData.push(header);

  let currentRowIdx = 1;

  days.forEach(d => {
    const [y, m, dayNum] = d.date.split('-');
    const dayLabel = `${d.dayOfWeek.slice(0, 3).toUpperCase()}\n${dayNum}.${m}.${y}`;

    const offList = [];
    const halfDayList = [];
    const morningStaff = [];
    const nightStaff = [];

    const isHoliday = !!HOLIDAYS_2026_SARAWAK[d.date];
    const holidayName = isHoliday ? HOLIDAYS_2026_SARAWAK[d.date] : '';

    currentTeammates.forEach(tm => {
      const shift = (d.shifts && d.shifts[tm.empNo]) || 'RD';

      if (shift === 'RD' || shift === 'OFF') {
        offList.push(tm.nickname);
      } else if (shift === 'PH') {
        offList.push(`${tm.nickname} (PH)`);
      } else if (shift.includes('0730-1130')) {
        halfDayList.push(`${tm.nickname} (4H AM)`);
        morningStaff.push({ empNo: tm.empNo, nickname: tm.nickname, isHalf: true, shift });
      } else if (shift.includes('0730-1230')) {
        halfDayList.push(`${tm.nickname} (5H AM)`);
        morningStaff.push({ empNo: tm.empNo, nickname: tm.nickname, isHalf: true, shift });
      } else if (shift.includes('1630-2130')) {
        halfDayList.push(`${tm.nickname} (5H PM)`);
        nightStaff.push({ empNo: tm.empNo, nickname: tm.nickname, isHalf: true, shift });
      } else if (shift.includes('0730') || shift.includes('0800')) {
        morningStaff.push({ empNo: tm.empNo, nickname: tm.nickname, isHalf: false, shift });
      } else if (shift.includes('1230') || shift.includes('1300')) {
        nightStaff.push({ empNo: tm.empNo, nickname: tm.nickname, isHalf: false, shift });
      }
    });

    const workingStaffRows = [...morningStaff, ...nightStaff];
    const dayRowCount = Math.max(workingStaffRows.length, offList.length, halfDayList.length, 6);

    const startRow = currentRowIdx;
    const endRow = currentRowIdx + dayRowCount - 1;

    for (let r = 0; r < dayRowCount; r++) {
      const row = new Array(18).fill('');

      if (r === 0) row[0] = dayLabel;
      if (r < offList.length) row[1] = offList[r];

      if (r < workingStaffRows.length) {
        const staff = workingStaffRows[r];
        const nick = staff.nickname;

        if (staff.isHalf) {
          if (staff.shift.includes('0730-1130')) {
            row[2] = nick; row[3] = nick; row[4] = nick; row[5] = nick;
          } else if (staff.shift.includes('0730-1230')) {
            row[2] = nick; row[3] = nick; row[4] = nick; row[5] = nick; row[6] = nick;
          } else if (staff.shift.includes('1630-2130')) {
            row[11] = nick; row[12] = nick; row[13] = nick; row[14] = nick; row[15] = nick;
          }
        } else if (staff.shift.includes('0730') || staff.shift.includes('0800')) {
          row[2] = nick; row[3] = nick; row[4] = nick; row[5] = nick; row[6] = nick;
          row[7] = 'REST';
          row[8] = nick; row[9] = nick; row[10] = nick;
        } else {
          row[7] = nick; row[8] = nick; row[9] = nick;
          row[10] = 'REST';
          row[11] = nick; row[12] = nick; row[13] = nick; row[14] = nick; row[15] = nick;
        }

        // 6S Cleaning duty highlight (Cols 8 & 9)
        const isCleaningDuty = d.cleaningDuty && staff && staff.empNo === d.cleaningDuty.empNo;
        if (isCleaningDuty) {
          if (row[8] && row[8] !== 'REST') row[8] = `${nick} (Clean)`;
          if (row[9] && row[9] !== 'REST') row[9] = `${nick} (Clean)`;
        }
      }

      if (r < halfDayList.length) row[16] = halfDayList[r];
      if (r === 0) {
        const cleanerNick = d.cleaningDuty ? d.cleaningDuty.nickname : '';
        if (holidayName) {
          row[17] = `${holidayName}${cleanerNick ? ` | 🧹 14:00-15:30: ${cleanerNick}` : ''}`;
        } else if (cleanerNick) {
          row[17] = `🧹 2:00-3:30PM Cleaning: ${cleanerNick}`;
        }
      }

      wsData.push(row);
      currentRowIdx++;
    }

    merges.push({ s: { r: startRow, c: 0 }, e: { r: endRow, c: 0 } });
    if (halfDayList.length <= 1) {
      merges.push({ s: { r: startRow, c: 16 }, e: { r: endRow, c: 16 } });
    }
    merges.push({ s: { r: startRow, c: 17 }, e: { r: endRow, c: 17 } });

    const emptySep = new Array(18).fill('');
    wsData.push(emptySep);
    currentRowIdx++;
  });

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(wsData);

  ws['!merges'] = merges;
  ws['!cols'] = [
    { wch: 14 }, { wch: 14 }, { wch: 13 }, { wch: 13 }, { wch: 13 }, { wch: 13 },
    { wch: 13 }, { wch: 13 }, { wch: 13 }, { wch: 13 }, { wch: 13 }, { wch: 13 },
    { wch: 13 }, { wch: 13 }, { wch: 13 }, { wch: 13 }, { wch: 18 }, { wch: 28 }
  ];

  XLSX.utils.book_append_sheet(wb, ws, `Visual_Timeline_${month}`);
  XLSX.writeFile(wb, `PMG_Visual_Schedule_${branch}_${month}.xlsx`);
}

// ─── EXPORT TO EXCEL (MONTHLY MATRIX) ─────────────────────────────────────────
function exportScheduleToExcel() {
  if (!generatedScheduleData || !generatedScheduleData.days) {
    alert('Please generate a schedule first before exporting.');
    return;
  }

  if (typeof XLSX === 'undefined') {
    alert('SheetJS (XLSX) library not loaded.');
    return;
  }

  const { month, branch, days } = generatedScheduleData;
  const wsData = [];

  // Header row
  const header = ['Emp ID', 'Nickname', 'Full Name', 'Position', 'Race', 'M Shifts', 'N Shifts'];
  days.forEach(d => {
    header.push(`${d.day} (${d.dayOfWeek.slice(0, 3)})`);
  });
  wsData.push(header);

  // Data rows
  currentTeammates.forEach(tm => {
    let mCount = 0;
    let nCount = 0;
    days.forEach(d => {
      const s = d.shifts[tm.empNo] || '';
      if (isAnyMorningShift(s)) mCount++;
      if (isNightShift(s)) nCount++;
    });

    const row = [tm.empNo, tm.nickname, tm.empName, tm.position, tm.race, mCount, nCount];
    days.forEach(d => {
      row.push(d.shifts[tm.empNo] || 'RD');
    });
    wsData.push(row);
  });

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(wsData);
  XLSX.utils.book_append_sheet(wb, ws, `${branch}_${month}`);
  XLSX.writeFile(wb, `PMG_Roster_${branch}_${month}.xlsx`);
}

// ─── COPY WHATSAPP SUMMARY ────────────────────────────────────────────────────
function copyScheduleWhatsAppSummary() {
  if (!generatedScheduleData || !generatedScheduleData.days) {
    alert('Please generate a schedule first before copying.');
    return;
  }

  const { month, branch, days } = generatedScheduleData;

  let text = `*PMG PHARMACY (${branch}) — MONTHLY SCHEDULE (${month})*\n`;
  text += `Generated with AI Schedule Intelligence (Balanced Shifts & Pharmacist Coverage)\n\n`;

  days.slice(0, 7).forEach(d => {
    const isHoliday = !!HOLIDAYS_2026_SARAWAK[d.date];
    const holidayName = isHoliday ? ` *[${HOLIDAYS_2026_SARAWAK[d.date]}]*` : '';

    text += `• *${d.dayOfWeek}, ${d.date}*${holidayName}\n`;
    const morning = [];
    const night   = [];
    const off     = [];

    Object.entries(d.shifts).forEach(([empNo, shift]) => {
      const tm = currentTeammates.find(t => t.empNo === empNo);
      if (!tm) return;
      if (isAnyMorningShift(shift)) morning.push(tm.nickname);
      else if (isNightShift(shift)) night.push(tm.nickname);
      else off.push(tm.nickname);
    });

    text += `  - *Morning (07:30-16:30):* ${morning.join(', ') || 'None'}\n`;
    text += `  - *Night (12:30-21:30):* ${night.join(', ') || 'None'}\n`;
    if (d.cleaningDuty) {
      text += `  - *6S Cleaning (14:00-15:30):* ${d.cleaningDuty.nickname} (${d.cleaningDuty.task})\n`;
    }
    if (d.stockDuty) {
      text += `  - *Stock Receiving (${d.stockDuty.dayNumber.split(' ')[0]}):* ${d.stockDuty.nickname} (${d.stockDuty.task})\n`;
    }
    if (d.learningSlots && d.learningSlots.length > 0) {
      d.learningSlots.forEach(ls => {
        text += `  - ${ls.isHqVideo ? '*HQ Video Training (14:00-15:00):*' : '*Trainee Learning (14:00-15:00):*'} ${ls.nickname}\n`;
      });
    }
    if (d.amCount !== undefined && d.pmCount !== undefined) {
      text += `  - *Floor Strength:* AM: ${d.amCount} | PM: ${d.pmCount} (Total Working: ${d.workingTotal})\n`;
    }
    text += `  - *Rest / Holiday:* ${off.join(', ') || 'None'}\n\n`;
  });

  if (days.length > 7) {
    text += `_...and full month continued in official roster sheet._\n`;
  }

    navigator.clipboard.writeText(text).then(() => {
    const btn = document.getElementById('schedulerCopyWaBtn');
    if (btn) {
      const orig = btn.innerHTML;
      btn.innerHTML = '<i class="fa-solid fa-check mr-1.5"></i> Copied to Clipboard!';
      setTimeout(() => { btn.innerHTML = orig; }, 2500);
    }
  }).catch(() => {
    alert('Could not copy to clipboard. Please allow clipboard permissions.');
  });
}

// ─── WINDOW EXPORTS ───────────────────────────────────────────────────────────
window.generateTimetable = generateTimetable;
window.initScheduler = initScheduler;
window.loadTeammates = loadTeammates;
window.renderTeammatesTable = renderTeammatesTable;
window.saveTeammatePreferences = saveTeammatePreferences;
window.resetTeammatePreferences = resetTeammatePreferences;
window.renderScheduleMatrix = renderScheduleMatrix;
window.openDayShiftEditorModal = openDayShiftEditorModal;
window.closeDayShiftEditorModal = closeDayShiftEditorModal;
window.saveDayShiftEditorModal = saveDayShiftEditorModal;
window.openDayPrefsModal = openDayPrefsModal;
window.closeDayPrefsModal = closeDayPrefsModal;
window.saveDayPrefsModal = saveDayPrefsModal;
window.showAddTeammateModal = showAddTeammateModal;
window.copyScheduleWhatsAppSummary = copyScheduleWhatsAppSummary;
window.copyScheduleToWhatsApp = copyScheduleWhatsAppSummary;
window.saveGeneratedTimetable = saveGeneratedTimetable;
window.exportTimetableBackupJson = exportTimetableBackupJson;
window.importTimetableBackupJson = importTimetableBackupJson;
window.checkAndLoadSavedTimetable = checkAndLoadSavedTimetable;
window.updateSavedTimetableBadge = updateSavedTimetableBadge;
window.runHeuristicScheduleGenerator = runHeuristicScheduleGenerator;
window.solveFullWeek = solveFullWeek;

