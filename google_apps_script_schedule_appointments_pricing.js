// ══════════════════════════════════════════════════════════════════════════════
// PMG Pharmacy — Pharmacist Schedule, Patient Appointments & Pricing Matrix API
// Sheet: Rymnet Conversion & PMG Walao
// Tabs: PharmacistSchedule, Patient_Appointments, Pricing_Matrix
// ══════════════════════════════════════════════════════════════════════════════

const TAB_SCHEDULE = 'PharmacistSchedule';
const TAB_APPOINTMENTS = 'Patient_Appointments';
const TAB_PRICING = 'Pricing_Matrix';
const TAB_RECRUITMENT = 'Job_Applicants';
const TAB_PREFERENCES = 'Staff_Preferences';
const TAB_SHORT_LINKS = 'Short_Links';
const TAB_PROMO_BOOKINGS = 'Promo_Bookings';
const PROMO_BOOKING_HEADERS = [
  'BookingId', 'Branch', 'CampaignId', 'ItemCode', 'ItemName', 'UnitPrice', 'Qty',
  'CustomerName', 'CustomerPhone', 'Status', 'StatusUpdatedAt', 'Notes', 'Source',
  'CreatedAt', 'UpdatedAt', 'UpdatedBy'
];

// ── SHARDED DATABASE v3 REGISTRY (v105) ──
const PMG_DB_REGISTRY_ID = '11-b-eXQ5aArWWkEB0PjUVuSyS5I_STAwlGEWGqOm8pw';
const REGISTRY_CACHE_KEY = 'PMG_DB_REGISTRY_SCHED_V1';
const REGISTRY_CACHE_TTL = 21600; // 6 hours
const PMG_SCHEMA_VERSION = 3;
const PMG_MIN_CLIENT_VERSION = 105;

const SSJ_SHIPMENTS_HEADERS = [
  'BatchId','Title','Branch','Status','ShardPeriod','CreatedAt','UpdatedAt','CreatedBy','ClosedAt','ClosedBy','CloseReason',
  'ReopenedAt','ReopenedBy','HqReportExportedAt','HqReportExportedBy','InvoicesJson','DeletedInvoicesJson'
];
const SSJ_LINES_HEADERS = [
  'LineId','BatchId','InvoiceNo','InvoiceDate','Vendor','SourceFile','LineNo','ItemCode','UOM','ItemDescription','InvoicedQty',
  'InvoiceBatchNumber','InvoiceExpiryDate','BatchNumber','ExpiryDate','HasExpiry','Status','CountMode','PhysicalQty','BoxCountsJson',
  'CheckedBySummary','LastCheckedBy','LastCheckedByEmpId','LastCheckedAt','ComplainReason','CustomRemark','AppliedExpiryQty','AppliedExpiryBatch',
  'AppliedExpiryDate','AppliedExpiryRowId','AppliedExpiryRevision','HqResolvedAt','HqResolvedBy','HqResolutionNote','HqResolvedUpdatedAt',
  'BarcodePrintEnabled','BarcodePrintUom','BarcodePrintQty','BarcodePrintToggledBy','BarcodePrintUpdatedAt','CreatedAt','UpdatedAt'
];
const HQ_ISSUES_HEADERS = [
  'LineId','BatchId','InvoiceNo','InvoiceDate','ItemCode','ItemDescription','InvoicedQty','PhysicalQty',
  'ComplainReason','CustomRemark','Status','HqResolvedAt','HqResolvedBy','HqResolutionNote','UpdatedAt'
];
const BARCODE_QUEUE_HEADERS = [
  'QueueId','BatchId','InvoiceNo','LineId','ItemCodeWithUom','BaseItemCode','Uom','PrintQty','ItemDescription','ToggledBy','ToggledAt','ExportedAt','Status'
];
const RETURNS_HEADERS = [
  'ReturnId','Branch','DoNumber','Date','RecordType','Supplier','DestCompany','DestAttn','DestPhone','TotalCartons','Status',
  'VerifiedBy','PickupBy','PickupDate','CnNumber','CnAmount','CnDate','XilnexKeyed','XilnexKeyedDate','XilnexKeyedBy',
  'TransferReceivedBy','TransferReceivedAt','SignedProofBlobId','Remarks','ItemsJson','PayloadJson','CreatedAt','UpdatedAt'
];
const STOCK_COUNT_CYCLE_HEADERS = ['CycleId','Title','Branch','MonthPeriod','Status','CreatedAt','CreatedBy','ClosedAt','ClosedBy','TotalSkus','CountedSkus','VarianceSkus'];
const STOCK_COUNT_LINE_HEADERS = ['LineId','CycleId','ItemCode','BaseCode','ItemName','UOM','SystemQty','OhQty','Variance','LocationBreakdownJson','CountedBy','CountedAt','Remarks','ManagerReviewedBy','ManagerReviewedAt','Status','UpdatedAt'];
const DOCS_INDEX_HEADERS = ['DocId','ApplicationId','Field','FileName','MimeType','Size','DriveFileId','StorageType','CreatedAt'];
const PDPA_STRIP_FIELDS = ['ic','patientic','nric','icreg','customeric','renteric','dob','medicalhistory','encounters','medications','vitals','poctdata','poct','lipidpanel','hba1c','renalpanel','liverpanel','allergies','chronicconditions','soapnotes','clinicalnotes','progressnotes','hsiscores','hsiscore','hsitier'];

const APPOINTMENT_HEADERS = [
  'AppointmentId', 'PatientId', 'PatientName', 'PatientPhone',
  'Branch', 'Date', 'Time', 'Purpose', 'Service', 'Pharmacist',
  'Status', 'StatusUpdatedAt', 'Notes', 'BookingType', 'CreatedAt',
  'LastUpdated', 'UpdatedBy'
];

const PRICING_HEADERS = [
  'Item Code', 'Item Name', 'Brand', 'Category', 'Supplier',
  'Custom Cost', 'Member Price', 'Non-Member Price', 'Gross Margin (%)',
  'Supermarket Price', 'Chain Pharmacy Price', 'Strategy Tag',
  'Competitor Name', 'Notes', 'LastUpdated', 'UpdatedBy'
];

const RECRUITMENT_HEADERS = [
  'ApplicationId', 'AppliedAt', 'Name', 'Position', 'Branch',
  'IC', 'Phone', 'Email', 'DOB', 'Age', 'Gender', 'Race',
  'Status', 'AIScore', 'AIVerdict', 'SPM', 'Education',
  'WorkHistory', 'Languages', 'Smoking', 'Resume_URL', 'PayloadJSON', 'LastUpdated'
];

function authorizeDriveAndSheets() {
  const reg = getRegistryMap_(true);
  if (reg.DRIVE_BLOBS_FOLDER) DriveApp.getFolderById(reg.DRIVE_BLOBS_FOLDER).getName();
  if (reg.BARCODE_CATALOG_FILE) DriveApp.getFileById(reg.BARCODE_CATALOG_FILE).getName();
  Logger.log('Authorized Drive & Sheets OK. Domains: ' + Object.keys(reg).length);
  return true;
}

function doOptions(e) {
  return ContentService.createTextOutput('')
    .setMimeType(ContentService.MimeType.TEXT);
}

function doGet(e) {
  try {
    const action = (e.parameter && e.parameter.action ? e.parameter.action : '').trim();

    // ── v105: SHARDED DB v3 GET ENDPOINTS (Active-Only Bounded Reads + Pagination + Drive_Blobs) ──
    const v3GetRes = handleShardedV3Get_(action, e.parameter || {});
    if (v3GetRes !== null) return v3GetRes;
    const ss = openDomainSs_('OPS_HR_ACTIVE') || SpreadsheetApp.getActiveSpreadsheet();

    // ── 1. ACTION: GET APPOINTMENTS ──
    if (action === 'getAppointments') {
      const aptSheet = ss.getSheetByName(TAB_APPOINTMENTS);
      if (!aptSheet) {
        return buildResponse({ success: true, count: 0, appointments: [] });
      }
      const data = aptSheet.getDataRange().getValues();
      if (data.length <= 1) return buildResponse({ success: true, count: 0, appointments: [] });

      const hasLegacyIcCol = String(data[0][4] || '').trim().toLowerCase() === 'patientic';
      const off = hasLegacyIcCol ? 1 : 0;
      const branchParam = (e.parameter.branch || '').trim().toLowerCase();
      const appointments = [];

      for (let i = 1; i < data.length; i++) {
        const row = data[i];
        if (!row || !row[0]) continue;
        const aptStatus = String(row[10 + off] || 'Scheduled').trim();
        if (aptStatus.toUpperCase() === 'DELETED') continue;

        const aptBranch = String(row[4 + off] || '').trim();
        if (branchParam && branchParam !== 'all' && aptBranch.toLowerCase() !== branchParam) {
          continue;
        }

        appointments.push({
          id: String(row[0]).trim(),
          patientId: String(row[1] || '').trim(),
          patientName: String(row[2] || '').trim(),
          patientPhone: String(row[3] || '').trim(),
          branch: aptBranch || 'Kota Sentosa',
          date: formatDateStr(row[5 + off]),
          time: String(row[6 + off] || '').trim(),
          purpose: String(row[7 + off] || '').trim(),
          service: String(row[8 + off] || '').trim(),
          pharmacist: String(row[9 + off] || '').trim(),
          status: aptStatus,
          statusUpdatedAt: String(row[11 + off] || '').trim(),
          notes: String(row[12 + off] || '').trim(),
          bookingType: String(row[13 + off] || 'in_person').trim(),
          createdAt: String(row[14 + off] || '').trim(),
          lastUpdated: String(row[15 + off] || '').trim(),
          updatedBy: String(row[16 + off] || '').trim()
        });
      }
      return buildResponse({ success: true, count: appointments.length, appointments: appointments });
    }

    // ── 2. ACTION: GET PRICING MATRIX ──
    if (action === 'getPricingMatrix') {
      const pSheet = ss.getSheetByName(TAB_PRICING);
      if (!pSheet) {
        return buildResponse({ success: true, count: 0, skus: [] });
      }
      const data = pSheet.getDataRange().getValues();
      if (data.length <= 1) return buildResponse({ success: true, count: 0, skus: [] });

      const skus = [];
      for (let i = 1; i < data.length; i++) {
        const row = data[i];
        if (!row || (!row[0] && !row[1])) continue;
        const code = String(row[0] || '').trim();
        const name = String(row[1] || '').trim();
        const cost = parseFloat(row[5]) || 0;
        const sp = parseFloat(row[6]) || 0;
        const nonMemberSp = parseFloat(row[7]) || (sp > 0 ? parseFloat((sp * 1.1).toFixed(2)) : 0);

        skus.push({
          rowId: i + 1,
          id: 'sku-' + (code ? code.replace(/[^a-zA-Z0-9_-]/g, '_') : i),
          code: code || 'N/A',
          name: name || 'Untitled Item',
          brand: String(row[2] || 'General').trim(),
          category: String(row[3] || 'General OTC').trim(),
          supplier: String(row[4] || 'Direct').trim(),
          costPrice: cost,
          standardSp: sp,
          currentBranchSp: sp,
          nonMemberSp: nonMemberSp,
          supermarketPrice: row[9] ? parseFloat(row[9]) : null,
          chainPharmacyPrice: row[10] ? parseFloat(row[10]) : null,
          strategyTag: String(row[11] || 'core_rx').trim(),
          competitorName: String(row[12] || 'Local Competitors').trim(),
          notes: String(row[13] || '').trim(),
          lastUpdated: String(row[14] || ''),
          updatedBy: String(row[15] || '')
        });
      }
      return buildResponse({ success: true, count: skus.length, skus: skus });
    }

    // ── 3. ACTION: GET JOB APPLICATIONS ──
    // ── 3. ACTION: GET JOB APPLICATIONS ──
    if (action === 'getJobApplications' || action === 'getJobApplicants') {
      let recSheet = ss.getSheetByName('Job_Applicants') 
                  || ss.getSheetByName('Form responses 1') 
                  || ss.getSheetByName('Form Responses 1') 
                  || ss.getSheetByName('Tindak Balas Borang 1') 
                  || ss.getSheetByName('Job_Applications') 
                  || ss.getSheetByName(TAB_RECRUITMENT);

      if (!recSheet) {
        const allSheets = ss.getSheets();
        for (let sIdx = 0; sIdx < allSheets.length; sIdx++) {
          const sName = allSheets[sIdx].getName().toLowerCase();
          if (sName.includes('form') || sName.includes('response') || sName.includes('tindak') || sName.includes('applicant') || sName.includes('borang')) {
            recSheet = allSheets[sIdx];
            break;
          }
        }
      }

      if (!recSheet) {
        return buildResponse({ success: true, count: 0, applications: [] });
      }
      const data = recSheet.getDataRange().getValues();
      if (data.length <= 1) return buildResponse({ success: true, count: 0, applications: [] });

      const headerRow = data[0].map(h => String(h || '').trim().toLowerCase());
      const colMap = {};
      headerRow.forEach((h, idx) => {
        if (h.includes('id') || h.includes('app_id') || h.includes('applicationid') || h.includes('application')) colMap.id = colMap.id ?? idx;
        if (h.includes('applied') || h.includes('timestamp') || h.includes('masa') || h.includes('date') || h.includes('tarikh')) colMap.appliedAt = colMap.appliedAt ?? idx;
        if (h.includes('name') || h.includes('nama')) colMap.name = colMap.name ?? idx;
        if (h.includes('position') || h.includes('jawatan')) colMap.position = colMap.position ?? idx;
        if (h.includes('branch') || h.includes('cawangan')) colMap.preferredBranch = colMap.preferredBranch ?? idx;
        if ((h === 'ic' || h === 'nric' || h.startsWith('ic ') || h.includes('kad pengenalan') || h.includes('mykad') || h.includes('k/p')) && !h.includes('application')) colMap.ic = colMap.ic ?? idx;
        if (h.includes('phone') || h.includes('tel') || h.includes('mobile') || h.includes('whatsapp') || h.includes('nombor')) colMap.phone = colMap.phone ?? idx;
        if (h.includes('email') || h.includes('emel')) colMap.email = colMap.email ?? idx;
        if (h.includes('dob') || h.includes('birth') || h.includes('lahir')) colMap.dob = colMap.dob ?? idx;
        if (h.includes('age') || h.includes('umur')) colMap.age = colMap.age ?? idx;
        if (h.includes('gender') || h.includes('jantina')) colMap.gender = colMap.gender ?? idx;
        if (h.includes('race') || h.includes('bangsa') || h.includes('kaum')) colMap.race = colMap.race ?? idx;
        if (h.includes('status') || h.includes('status permohonan')) colMap.status = colMap.status ?? idx;
        if (h.includes('score') || h.includes('skor')) colMap.aiScore = colMap.aiScore ?? idx;
        if (h.includes('verdict') || h.includes('keputusan')) colMap.aiVerdict = colMap.aiVerdict ?? idx;
        if (h.includes('spm')) colMap.spm = colMap.spm ?? idx;
        if (h.includes('education') || h.includes('higher') || h.includes('qual') || h.includes('kelayakan') || h.includes('pendidikan')) colMap.highestQual = colMap.highestQual ?? idx;
        if (h.includes('work') || h.includes('history') || h.includes('employment') || h.includes('experience') || h.includes('pengalaman') || h.includes('residential') || h.includes('area')) colMap.workHistory = colMap.workHistory ?? idx;
        if (h.includes('lang') || h.includes('bahasa')) colMap.languages = colMap.languages ?? idx;
        if (h.includes('smok') || h.includes('vape') || h.includes('merokok')) colMap.smokes = colMap.smokes ?? idx;
        if (h.includes('resume') || h.includes('doc') || h.includes('file') || h.includes('muat naik') || h.includes('slip')) colMap.resumeUrl = colMap.resumeUrl ?? idx;
        if (h.includes('payload') || h.includes('json')) colMap.payload = colMap.payload ?? idx;
      });

      const apps = [];
      for (let i = 1; i < data.length; i++) {
        const row = data[i];
        if (!row || (!row[0] && !row[colMap.name ?? 1])) continue;
        let appObj = null;
        const pCol = colMap.payload !== undefined ? colMap.payload : 20;
        try {
          if (row[pCol]) appObj = JSON.parse(row[pCol]);
        } catch (_) {}

        if (!appObj) {
          const rawName = String(row[colMap.name ?? 1] || '').trim();
          if (!rawName) continue;
          const rawApplied = String(row[colMap.appliedAt ?? 0] || '').trim();
          let rawId = colMap.id !== undefined ? String(row[colMap.id] || '').trim() : '';
          if (!rawId || rawId.toLowerCase() === rawApplied.toLowerCase()) {
            let h = 0;
            const seed = rawName + rawApplied;
            for (let c = 0; c < seed.length; c++) h = (Math.imul(31, h) + seed.charCodeAt(c)) | 0;
            rawId = 'APP-' + Math.abs(h).toString(36).toUpperCase();
          }

          appObj = {
            id: rawId,
            appliedAt: rawApplied || new Date().toISOString(),
            name: rawName,
            position: String(row[colMap.position ?? 3] || 'Pharmacist Assistant').trim(),
            preferredBranch: String(row[colMap.preferredBranch ?? 4] || 'Kota Sentosa').trim(),
            ic: String(row[colMap.ic ?? 5] || '').trim(),
            phone: String(row[colMap.phone ?? 6] || '').trim(),
            email: String(row[colMap.email ?? 7] || '').trim(),
            dob: String(row[colMap.dob ?? 8] || '').trim(),
            age: row[colMap.age ?? 9] || '',
            gender: String(row[colMap.gender ?? 10] || '').trim(),
            race: String(row[colMap.race ?? 11] || 'Chinese').trim(),
            status: String(row[colMap.status ?? 12] || 'screening').trim(),
            aiScore: row[colMap.aiScore ?? 13] || 82,
            aiVerdict: String(row[colMap.aiVerdict ?? 14] || 'Eligible / Ready for Review').trim(),
            spm: String(row[colMap.spm ?? 15] || '').trim(),
            highestQual: String(row[colMap.highestQual ?? 16] || '').trim(),
            workHistory: String(row[colMap.workHistory ?? 17] || '').trim(),
            languages: String(row[colMap.languages ?? 18] || '').trim(),
            smokes: String(row[colMap.smokes ?? 19] || 'No').trim()
          };
        }

        const rUrl = colMap.resumeUrl !== undefined ? String(row[colMap.resumeUrl] || '').trim() : '';
        const spmVal = colMap.spm !== undefined ? String(row[colMap.spm] || '').trim() : '';
        const qualVal = colMap.highestQual !== undefined ? String(row[colMap.highestQual] || '').trim() : '';

        if (!Array.isArray(appObj.docs) || appObj.docs.length === 0) {
          const docs = [];
          if (spmVal && spmVal.startsWith('http')) docs.push({ field: 'fileSpm', name: 'SPM_Result.pdf', url: spmVal });
          if (qualVal && qualVal.startsWith('http')) docs.push({ field: 'fileHigherEdu', name: 'Higher_Education.pdf', url: qualVal });
          if (rUrl && rUrl.startsWith('http') && rUrl !== spmVal && rUrl !== qualVal) {
            docs.push({ field: 'fileResume', name: 'Resume.pdf', url: rUrl });
          }
          appObj.docs = docs;
        }

        if (rUrl) appObj.resumeUrl = rUrl;
        else if (qualVal && qualVal.startsWith('http')) appObj.resumeUrl = qualVal;
        else if (spmVal && spmVal.startsWith('http')) appObj.resumeUrl = spmVal;

        apps.push(appObj);
      }
      return buildResponse({ success: true, count: apps.length, applications: apps });
    }

    // ── 3B. ACTION: GET DRIVE FILE BASE64 (FOR VISION SCANNING) ──
    if (action === 'getDriveFileBase64' || action === 'fetchDriveFile') {
      let fileId = String(e.parameter.fileId || '').trim();
      const fileUrl = String(e.parameter.url || '').trim();
      if (!fileId && fileUrl) {
        const m1 = fileUrl.match(/\/d\/([a-zA-Z0-9_-]+)/);
        if (m1 && m1[1]) fileId = m1[1];
        else {
          const m2 = fileUrl.match(/[?&]id=([a-zA-Z0-9_-]+)/);
          if (m2 && m2[1]) fileId = m2[1];
        }
      }
      if (!fileId) return buildResponse({ success: false, error: 'No fileId or valid Drive url provided' });
      try {
        const file = DriveApp.getFileById(fileId);
        const blob = file.getBlob();
        const b64 = Utilities.base64Encode(blob.getBytes());
        return buildResponse({
          success: true,
          fileId: fileId,
          name: file.getName(),
          mimeType: file.getMimeType(),
          base64: b64
        });
      } catch (fErr) {
        return buildResponse({ success: false, error: 'DriveApp error: ' + fErr.message });
      }
    }

    // ── 3C. ACTION: GET APPLICANT DOCUMENT FROM SECURE VAULT ──
    if (action === 'getApplicantDoc' || action === 'fetchApplicantDocument') {
      const appId = String(e.parameter.appId || '').trim();
      const docId = String(e.parameter.docId || '').trim();
      const field = String(e.parameter.field || '').trim().toLowerCase();
      const name = String(e.parameter.name || '').trim().toLowerCase();

      // v105: Check native Drive_Blobs index first (fast, zero sheet-chunk bloat!)
      try {
        const blobRes = readDriveBlobByIndex_(docId, appId, field, name);
        if (blobRes) return buildResponse(blobRes);
      } catch (blobErr) { console.warn('Drive_Blobs read fallback:', blobErr); }

      const candidateSheets = [];
      const primaryDocSheet = ss ? ss.getSheetByName('Applicant_Documents') : null;
      if (primaryDocSheet) candidateSheets.push(primaryDocSheet);
      const activeSs = SpreadsheetApp.getActiveSpreadsheet();
      if (activeSs && (!ss || activeSs.getId() !== ss.getId())) {
        const legacyDocSheet = activeSs.getSheetByName('Applicant_Documents');
        if (legacyDocSheet) candidateSheets.push(legacyDocSheet);
      }
      if (candidateSheets.length === 0) return buildResponse({ success: false, error: 'Applicant_Documents sheet not found' });

      // v103: NEVER bulk-read the whole Applicant_Documents sheet - with years of 35KB chunks it exceeds
      // Apps Script's max read size ("Requested data exceeds the maximum allowed size") and every chunked vault
      // (SSJ Receiving, Stock Expiry edits, Returns, Performance) becomes unreadable. Scan the light ID columns
      // first, then read only the matching chunk rows.
      const matched = [];
      let hadRows = false;
      for (let sIdx = 0; sIdx < candidateSheets.length; sIdx++) {
        const docSheet = candidateSheets[sIdx];
        try {
          const lastDocRow = docSheet.getLastRow();
          if (lastDocRow <= 1) continue;
          hadRows = true;
          const idCols = docSheet.getRange(2, 1, lastDocRow - 1, 4).getValues();
          const hitRows = [];
          for (let i = 0; i < idCols.length; i++) {
            const r = idCols[i];
            const rDocId = String(r[0] || '').trim();
            const rAppId = String(r[1] || '').trim();
            const rField = String(r[2] || '').trim().toLowerCase();
            const rName = String(r[3] || '').trim().toLowerCase();
            let hit = false;
            if (docId && rDocId === docId) hit = true;
            else if (!docId && appId && rAppId === appId) {
              if (!field && !name) hit = true;
              else if (field && rField === field) hit = true;
              else if (name && rName === name) hit = true;
            }
            if (hit) hitRows.push(i + 2);
          }
          if (hitRows.length === 0) continue;
          let runStart = 0;
          for (let h = 0; h < hitRows.length; h++) {
            const isRunEnd = (h === hitRows.length - 1) || hitRows[h + 1] !== hitRows[h] + 1;
            if (isRunEnd) {
              const runFirst = hitRows[runStart];
              const runLast = hitRows[h];
              // Cap each getRange read to at most 5 rows (~175KB) so Apps Script never throws max read size
              for (let cursor = runFirst; cursor <= runLast; cursor += 5) {
                const cnt = Math.min(5, runLast - cursor + 1);
                docSheet.getRange(cursor, 1, cnt, 10).getValues().forEach(function (row) { matched.push(row); });
              }
              runStart = h + 1;
            }
          }
          if (matched.length > 0) break;
        } catch (sheetReadErr) {
          console.warn('Applicant_Documents candidate read skipped:', sheetReadErr);
        }
      }

      if (!hadRows && matched.length === 0) return buildResponse({ success: false, error: 'No documents stored in vault' });
      if (matched.length === 0) return buildResponse({ success: false, error: 'Document not found' });

      // If queried by appId without explicit docId and multiple versions exist, pick the latest uploaded docId
      const targetDocId = docId || String(matched[matched.length - 1][0] || '').trim();
      const targetChunks = targetDocId
        ? matched.filter(r => String(r[0] || '').trim() === targetDocId)
        : matched;

      targetChunks.sort((a, b) => (Number(a[6]) || 0) - (Number(b[6]) || 0));
      const mimeType = targetChunks[0][4] || 'image/jpeg';
      const fileName = targetChunks[0][3] || 'document.jpg';
      const fullData = targetChunks.map(m => String(m[8] || '')).join('');

      return buildResponse({
        success: true,
        docId: targetChunks[0][0],
        appId: targetChunks[0][1],
        name: fileName,
        mimeType: mimeType,
        data: fullData
      });
    }

    // ── 4. ACTION: GET STAFF PREFERENCES ──
    if (action === 'getStaffPreferences') {
      const branchParam = (e.parameter.branch || 'KS01').trim();
      return handleGetStaffPreferences(branchParam);
    }

    // ── 4b. ACTION: SHORTEN SINGLE URL (PDPA-SAFE + GOOGLE SHEETS CACHE) ──
    if (action === 'shortenUrl') {
      const targetUrl = String(e.parameter.url || '').trim();
      const aliasParam = String(e.parameter.alias || '').trim();
      const aliases = (targetUrl && aliasParam) ? { [targetUrl]: aliasParam } : null;
      const result = handleShortenUrlsBatch(ss, targetUrl ? [targetUrl] : [], aliases);
      return buildResponse({
        success: true,
        shortUrl: (result.map && result.map[targetUrl]) || targetUrl,
        map: result.map || {},
        skippedPdpa: result.skippedPdpa || []
      });
    }

    // ── 4c. ACTION: GET PROMO BOOKINGS (PERF_PROMO_ACTIVE + LEGACY PRE-REDEPLOY FALLBACK MERGE) ──
    if (action === 'getPromoBookings') {
      return handleGetPromoBookings_(ss, e.parameter || {});
    }

    // ── 5. DEFAULT: GET PHARMACIST SCHEDULE / VAULTS ──
    const branch = (e.parameter.branch || 'Kota Sentosa').trim();
    if (branch === 'PMG_SSJ_RECEIVING_VAULT_KS01' && String(e.parameter.legacyRaw || '') !== '1') {
      try {
        const shardedSsj = buildAssembledSsjVaultFromShards_('KS01');
        if (shardedSsj) return buildResponse({ success: true, branch, schedule: shardedSsj, lastUpdated: shardedSsj.updatedAt, updatedBy: 'ShardedDB_v3' });
      } catch (shErr) { console.warn('Sharded SSJ fallback to legacy row:', shErr); }
    }
    if (/^PMG_EXPIRY_EDITS_VAULT_/i.test(branch)) {
      const vaultRow = readPerfPromoVaultRow_(branch);
      const shardVault = assembleExpiryEditsVaultFromShard_();
      const baseEdits = (vaultRow && vaultRow.data && typeof vaultRow.data.edits === 'object') ? vaultRow.data.edits : {};
      const mergedEdits = Object.assign({}, baseEdits, (shardVault && shardVault.edits) ? shardVault.edits : {});
      const masterPublishedAt = (vaultRow && vaultRow.data && vaultRow.data.masterPublishedAt) ||
        (shardVault && shardVault.masterPublishedAt) || '';
      const assembled = Object.assign({}, (vaultRow && vaultRow.data) || { version: '1.0' }, {
        edits: mergedEdits,
        lastUpdated: (shardVault && shardVault.lastUpdated) || (vaultRow && vaultRow.lastUpdated) || new Date().toISOString()
      });
      if (masterPublishedAt) assembled.masterPublishedAt = masterPublishedAt;
      return buildResponse({ success: true, branch, schedule: assembled, lastUpdated: assembled.lastUpdated, updatedBy: (vaultRow && vaultRow.updatedBy) || 'ShardedDB_v3' });
    }
    if (/^PMG_RETURNS_VAULT_/i.test(branch)) {
      const vaultRow = readPerfPromoVaultRow_(branch);
      const shardVault = assembleReturnsVaultFromShard_(branch);
      const vTs = vaultRow && vaultRow.lastUpdated ? new Date(vaultRow.lastUpdated).getTime() : 0;
      const sTs = shardVault && shardVault.lastUpdated ? new Date(shardVault.lastUpdated).getTime() : 0;
      const chosen = (vaultRow && vaultRow.data && vTs > sTs) ? vaultRow.data : shardVault;
      if (chosen) {
        return buildResponse({
          success: true,
          branch,
          schedule: chosen,
          lastUpdated: chosen.lastUpdated || (vaultRow && vaultRow.lastUpdated) || new Date().toISOString(),
          updatedBy: (chosen === shardVault ? 'ShardedDB_v3' : (vaultRow && vaultRow.updatedBy)) || 'ShardedDB_v3'
        });
      }
    }
    if (isPerfPromoVaultKey_(branch)) {
      const hit = readPerfPromoVaultRow_(branch);
      if (hit) {
        return buildResponse({
          success: true,
          branch: hit.vaultKey || branch,
          schedule: hit.data,
          lastUpdated: hit.lastUpdated,
          updatedBy: hit.updatedBy
        });
      }
    }
    let sheet = ss.getSheetByName(TAB_SCHEDULE);

    if (!sheet) {
      sheet = ss.insertSheet(TAB_SCHEDULE);
      sheet.appendRow(['BranchCode', 'BranchName', 'ScheduleJSON', 'LastUpdated', 'UpdatedBy']);
      return buildResponse({ success: false, error: 'Sheet just created, no data yet.' });
    }

    const data = sheet.getDataRange().getValues();
    for (let i = 1; i < data.length; i++) {
      if (matchBranchScheduleRow_(data[i][0], data[i][1], branch)) {
        const rowBranch = String(data[i][1] || data[i][0] || '').trim();
        let sched;
        try { sched = JSON.parse(data[i][2]); } catch(_) { sched = null; }
        if (sched && Array.isArray(sched.onlineBookings)) {
          sched.onlineBookings = sched.onlineBookings.filter(b => String(b.status || '').toUpperCase() !== 'DELETED');
        }
        return buildResponse({
          success: true,
          branch: rowBranch,
          schedule: sched,
          lastUpdated: data[i][3],
          updatedBy: data[i][4]
        });
      }
    }

    return buildResponse({ success: false, error: 'Branch not found: ' + branch });
  } catch(err) {
    return buildResponse({ success: false, error: err.message });
  }
}

function doPost(e) {
  try {
    const __v3Lock = LockService.getScriptLock();
    const __hasV3Lock = __v3Lock.tryLock(15000);
    if (!__hasV3Lock) return buildResponse({ success: false, error: 'BUSY_RETRY: Another write is in progress.' });
    try {
    const payload = JSON.parse(e.postData.contents);
    const action = payload.action;
    // v105: Server-side PDPA scrubbing on operational endpoints (never store NRIC/clinical fields)
    const v3PostRes = handleShardedV3Post_(action, payload, new Date().toISOString(), String(payload.updatedBy || 'Pharmacist'));
    if (v3PostRes !== null) return v3PostRes;
    const ss = openDomainSs_('OPS_HR_ACTIVE') || SpreadsheetApp.getActiveSpreadsheet();
    const now = new Date().toISOString();
    const updatedBy = payload.updatedBy || 'Staff';

    // ── 0. ACTION: SHORTEN URLS BATCH (PDPA-SAFE + SHORT_LINKS SHEET CACHE + READABLE ALIAS) ──
    if (action === 'shortenUrls' || action === 'shortenUrl') {
      const list = Array.isArray(payload.urls)
        ? payload.urls
        : (payload.url ? [payload.url] : []);
      const aliases = (payload.aliases && typeof payload.aliases === 'object' && !Array.isArray(payload.aliases))
        ? payload.aliases
        : ((payload.url && payload.alias) ? { [String(payload.url).trim()]: String(payload.alias).trim() } : null);
      const result = handleShortenUrlsBatch(ss, list, aliases);
      const firstUrl = list[0] ? String(list[0]).trim() : '';
      return buildResponse({
        success: true,
        shortUrl: firstUrl ? ((result.map && result.map[firstUrl]) || firstUrl) : '',
        map: result.map || {},
        skippedPdpa: result.skippedPdpa || []
      });
    }

    // ── 0b. ACTION: SUBMIT PROMO ITEM BOOKING (ATOMIC PER-ROW UPSERT, PDPA-SAFE) ──
    if (action === 'submitPromoBooking') {
      return handleSubmitPromoBooking_(ss, payload, now, updatedBy);
    }

    // ── 0c. ACTION: UPDATE PROMO ITEM BOOKING STATUS / QTY / NOTES (MONOTONIC + LEGACY SYNC) ──
    if (action === 'updatePromoBookingStatus') {
      return handleUpdatePromoBookingStatus_(ss, payload, now, updatedBy);
    }

    // ── 1. ACTION: UPDATE APPOINTMENT STATUS (TICK / COMPLETE / MISSED) ──
    if (action === 'updateAppointmentStatus') {
      const aptSheet = ss.getSheetByName(TAB_APPOINTMENTS) || ss.insertSheet(TAB_APPOINTMENTS);
      if (aptSheet.getLastRow() === 0) {
        aptSheet.appendRow(APPOINTMENT_HEADERS);
        aptSheet.getRange(1, 1, 1, APPOINTMENT_HEADERS.length).setFontWeight('bold');
      }

      const aptId = String(payload.appointmentId || '').trim();
      const newStatus = String(payload.status || 'Completed').trim();
      const statusUpdatedAt = payload.statusUpdatedAt || now;
      const data = aptSheet.getDataRange().getValues();
      const hasLegacyIcCol = data.length > 0 && String(data[0][4] || '').trim().toLowerCase() === 'patientic';
      const off = hasLegacyIcCol ? 1 : 0;

      let foundRow = 0;
      for (let i = 1; i < data.length; i++) {
        if (String(data[i][0]).trim() === aptId) {
          foundRow = i + 1;
          break;
        }
      }

      if (foundRow > 1) {
        aptSheet.getRange(foundRow, 11 + off).setValue(newStatus); // Status
        aptSheet.getRange(foundRow, 12 + off).setValue(statusUpdatedAt); // StatusUpdatedAt
        aptSheet.getRange(foundRow, 16 + off).setValue(now); // LastUpdated
        aptSheet.getRange(foundRow, 17 + off).setValue(updatedBy); // UpdatedBy
      } else if (payload.appointment) {
        const a = stripPdpaFields_(payload.appointment);
        const safeNotes = String(a.notes || '').replace(/\b\d{6}-?\d{2}-?\d{4}\b/g, '[REDACTED]');
        aptSheet.appendRow([
          aptId,
          a.patientId || '',
          a.patientName || '',
          a.patientPhone || '',
          a.branch || 'Kota Sentosa',
          formatDateStr(a.date),
          a.time || '',
          a.purpose || '',
          a.service || '',
          a.pharmacist || '',
          newStatus,
          statusUpdatedAt,
          safeNotes,
          a.bookingType || 'in_person',
          a.createdAt || now,
          now,
          updatedBy
        ]);
      }

      // Also sync status inside PharmacistSchedule onlineBookings if present
      try {
        const branch = payload.branch || (payload.appointment && payload.appointment.branch) || 'Kota Sentosa';
        const schedSheet = ss.getSheetByName(TAB_SCHEDULE);
        if (schedSheet) {
          const sData = schedSheet.getDataRange().getValues();
          for (let i = 1; i < sData.length; i++) {
            if (String(sData[i][0]).toLowerCase().trim() === branch.toLowerCase().trim()) {
              let sched = null;
              try { sched = JSON.parse(sData[i][2]); } catch(_) {}
              if (sched && Array.isArray(sched.onlineBookings)) {
                let modified = false;
                sched.onlineBookings.forEach(b => {
                  if ((b.id && b.id === aptId) || (b.ref && b.ref === aptId)) {
                    b.status = newStatus;
                    b.statusUpdatedAt = statusUpdatedAt;
                    modified = true;
                  }
                });
                if (modified) {
                  sched.lastUpdated = now;
                  schedSheet.getRange(i + 1, 3).setValue(JSON.stringify(sched));
                  schedSheet.getRange(i + 1, 4).setValue(now);
                  schedSheet.getRange(i + 1, 5).setValue(updatedBy);
                }
              }
              break;
            }
          }
        }
      } catch(e) {
        // Non-fatal
      }

      return buildResponse({ success: true, appointmentId: aptId, status: newStatus, statusUpdatedAt: statusUpdatedAt });
    }

    // ── 2. ACTION: SAVE APPOINTMENTS BATCH ──
    if (action === 'saveAppointments') {
      const aptSheet = ss.getSheetByName(TAB_APPOINTMENTS) || ss.insertSheet(TAB_APPOINTMENTS);
      if (aptSheet.getLastRow() === 0) {
        aptSheet.appendRow(APPOINTMENT_HEADERS);
        aptSheet.getRange(1, 1, 1, APPOINTMENT_HEADERS.length).setFontWeight('bold');
      }
      const appointments = payload.appointments || [];
      const data = aptSheet.getDataRange().getValues();
      const aptMap = new Map();
      for (let i = 1; i < data.length; i++) {
        const id = String(data[i][0]).trim();
        if (id) aptMap.set(id, i + 1);
      }

      appointments.forEach(rawA => {
        const a = stripPdpaFields_(rawA);
        const id = String(a.id || '').trim();
        if (!id) return;
        const safeNotes = String(a.notes || '').replace(/\b\d{6}-?\d{2}-?\d{4}\b/g, '[REDACTED]');
        const rowVals = [
          id,
          a.patientId || '',
          a.patientName || '',
          a.patientPhone || '',
          a.branch || 'Kota Sentosa',
          formatDateStr(a.date),
          a.time || '',
          a.purpose || '',
          a.service || '',
          a.pharmacist || '',
          a.status || 'Scheduled',
          a.statusUpdatedAt || now,
          safeNotes,
          a.bookingType || 'in_person',
          a.createdAt || now,
          now,
          updatedBy
        ];
        if (aptMap.has(id)) {
          const rNum = aptMap.get(id);
          aptSheet.getRange(rNum, 1, 1, rowVals.length).setValues([rowVals]);
        } else {
          aptSheet.appendRow(rowVals);
          aptMap.set(id, aptSheet.getLastRow());
        }
      });
      return buildResponse({ success: true, count: appointments.length });
    }

    // ── 3. ACTION: SAVE PRICING MATRIX ──
    if (action === 'savePricingMatrix') {
      const pSheet = ss.getSheetByName(TAB_PRICING) || ss.insertSheet(TAB_PRICING);
      const skus = payload.skus || [];

      pSheet.clear();
      pSheet.appendRow(PRICING_HEADERS);
      pSheet.getRange(1, 1, 1, PRICING_HEADERS.length).setFontWeight('bold');

      const rowsToAdd = [];
      skus.forEach(s => {
        const cost = parseFloat(s.costPrice) || 0;
        const sp = parseFloat(s.standardSp) || 0;
        const margin = sp > 0 ? (((sp - cost) / sp) * 100).toFixed(2) + '%' : '0.00%';
        rowsToAdd.push([
          s.code || '',
          s.name || '',
          s.brand || 'General',
          s.category || 'General OTC',
          s.supplier || 'Direct',
          cost,
          sp,
          parseFloat(s.nonMemberSp) || sp,
          margin,
          s.supermarketPrice ? parseFloat(s.supermarketPrice) : '',
          s.chainPharmacyPrice ? parseFloat(s.chainPharmacyPrice) : '',
          s.strategyTag || 'core_rx',
          s.competitorName || 'Local Competitors',
          s.notes || '',
          now,
          updatedBy
        ]);
      });

      if (rowsToAdd.length > 0) {
        pSheet.getRange(2, 1, rowsToAdd.length, PRICING_HEADERS.length).setValues(rowsToAdd);
      }
      return buildResponse({ success: true, count: rowsToAdd.length });
    }

    // ── 4. ACTION: SUBMIT JOB APPLICATION ──
    if (action === 'submitJobApplication' || action === 'submitJobApplicant') {
      const recSheet = ss.getSheetByName('Job_Applicants') || ss.getSheetByName('Job_Applications') || ss.insertSheet('Job_Applicants');
      if (recSheet.getLastRow() === 0) {
        recSheet.appendRow(RECRUITMENT_HEADERS);
        recSheet.getRange(1, 1, 1, RECRUITMENT_HEADERS.length).setFontWeight('bold');
      }

      const a = payload.application || {};
      const appId = String(a.id || ('APP-' + Date.now())).trim();

      // 1. Upload documents/resume to Google Drive if base64 data is present
      let resumeUrl = String(a.resumeUrl || '').trim();
      const processedDocs = [];

      if (Array.isArray(a.docs) && a.docs.length > 0) {
        let driveFolder = null;
        try {
          const folderName = 'PMG_Job_Applicant_Resumes';
          const folders = DriveApp.getFoldersByName(folderName);
          if (folders.hasNext()) {
            driveFolder = folders.next();
          } else {
            driveFolder = DriveApp.createFolder(folderName);
          }
        } catch (fErr) {
          console.warn('Drive folder retrieval failed: ' + fErr.message);
        }

        a.docs.forEach((doc, dIdx) => {
          if (!doc) return;
          const cleanFileName = String(doc.name || `document_${dIdx + 1}.pdf`).replace(/[^a-zA-Z0-9._-]/g, '_');
          const finalFileName = `${appId}_${cleanFileName}`;
          const mime = doc.type || 'image/jpeg';
          let fileUrl = '';
          let saved = false;

          // Attempt 1: Upload to Google Drive if authorized
          if (doc.data && driveFolder) {
            try {
              const cleanB64 = doc.data.includes(',') ? doc.data.split(',')[1] : doc.data;
              const decoded = Utilities.base64Decode(cleanB64);
              const blob = Utilities.newBlob(decoded, mime, finalFileName);
              const file = driveFolder.createFile(blob);
              file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
              fileUrl = file.getUrl();
              saved = true;
              if (!resumeUrl) resumeUrl = fileUrl;
            } catch (dErr) {
              console.warn('Drive save error: ' + dErr.message);
            }
          }

          // Attempt 2: Fallback to Applicant_Documents sheet tab (zero permission errors)
          if (!saved && doc.data) {
            try {
              const legSs = SpreadsheetApp.getActiveSpreadsheet() || ss;
      let docSheet = legSs.getSheetByName('Applicant_Documents');
              if (!docSheet) {
                docSheet = ss.insertSheet('Applicant_Documents');
                docSheet.appendRow(['DocId', 'ApplicationId', 'Field', 'FileName', 'MimeType', 'Size', 'ChunkIndex', 'TotalChunks', 'DataChunk', 'CreatedAt']);
              }
              const docId = `${appId}_${doc.field || 'doc'}_${dIdx + 1}`;
              const fullData = doc.data;
              const chunkSize = 35000;
              const totalChunks = Math.ceil(fullData.length / chunkSize);
              for (let c = 0; c < totalChunks; c++) {
                const chunk = fullData.substring(c * chunkSize, (c + 1) * chunkSize);
                docSheet.appendRow([docId, appId, doc.field || 'file', doc.name || cleanFileName, mime, doc.size || 0, c, totalChunks, chunk, now]);
              }
              fileUrl = `sheet://doc/${docId}`;
              saved = true;
              if (!resumeUrl) resumeUrl = fileUrl;
            } catch (sErr) {
              console.warn('Applicant_Documents vault fallback error: ' + sErr.message);
            }
          }

          if (saved) {
            processedDocs.push({
              field: doc.field || 'file',
              name: doc.name || cleanFileName,
              size: doc.size || 0,
              type: mime,
              url: fileUrl
            });
          } else if (doc.url) {
            if (!resumeUrl) resumeUrl = doc.url;
            processedDocs.push(doc);
          } else {
            processedDocs.push({
              field: doc.field || 'file',
              name: doc.name || cleanFileName,
              size: doc.size || 0,
              type: mime,
              url: ''
            });
          }
        });
      }

      // 2. Build lightweight JSON payload (stripping huge base64 strings to prevent 50,000 char cell overflow)
      const cleanApp = Object.assign({}, a);
      cleanApp.resumeUrl = resumeUrl;
      cleanApp.docs = processedDocs;

      // Retain compact passport photo thumbnail directly in record if under 35k chars
      if (a.photoThumbnail && a.photoThumbnail.length < 35000) {
        cleanApp.photoThumbnail = a.photoThumbnail;
      } else {
        const photoDoc = (a.docs || []).find(d => d.field === 'filePhoto' && d.data && d.data.length < 35000);
        if (photoDoc) cleanApp.photoThumbnail = photoDoc.data;
      }

      const payloadStr = JSON.stringify(cleanApp);

      // 3. Match columns dynamically
      const headers = recSheet.getRange(1, 1, 1, recSheet.getLastColumn()).getValues()[0];
      const headerLower = headers.map(h => String(h || '').trim().toLowerCase());
      const colMap = {};
      headerLower.forEach((h, idx) => {
        if (h.includes('id') || h.includes('app_id') || h.includes('application')) colMap.id = colMap.id ?? idx;
        if (h.includes('applied') || h.includes('timestamp') || h.includes('date')) colMap.appliedAt = colMap.appliedAt ?? idx;
        if (h.includes('name')) colMap.name = colMap.name ?? idx;
        if (h.includes('position')) colMap.position = colMap.position ?? idx;
        if (h.includes('branch')) colMap.preferredBranch = colMap.preferredBranch ?? idx;
        if ((h === 'ic' || h === 'nric' || h.startsWith('ic ') || h.includes('kad pengenalan') || h.includes('mykad') || h.includes('k/p')) && !h.includes('application')) colMap.ic = colMap.ic ?? idx;
        if (h.includes('phone') || h.includes('tel') || h.includes('mobile')) colMap.phone = colMap.phone ?? idx;
        if (h.includes('email')) colMap.email = colMap.email ?? idx;
        if (h.includes('dob') || h.includes('birth')) colMap.dob = colMap.dob ?? idx;
        if (h.includes('age')) colMap.age = colMap.age ?? idx;
        if (h.includes('gender')) colMap.gender = colMap.gender ?? idx;
        if (h.includes('race')) colMap.race = colMap.race ?? idx;
        if (h.includes('status')) colMap.status = colMap.status ?? idx;
        if (h.includes('score')) colMap.aiScore = colMap.aiScore ?? idx;
        if (h.includes('verdict')) colMap.aiVerdict = colMap.aiVerdict ?? idx;
        if (h.includes('spm')) colMap.spm = colMap.spm ?? idx;
        if (h.includes('education') || h.includes('qual')) colMap.highestQual = colMap.highestQual ?? idx;
        if (h.includes('work') || h.includes('history') || h.includes('employment')) colMap.workHistory = colMap.workHistory ?? idx;
        if (h.includes('lang')) colMap.languages = colMap.languages ?? idx;
        if (h.includes('smok')) colMap.smokes = colMap.smokes ?? idx;
        if (h.includes('resume') || h.includes('doc') || h.includes('file')) colMap.resumeUrl = colMap.resumeUrl ?? idx;
        if (h.includes('payload') || h.includes('json')) colMap.payload = colMap.payload ?? idx;
        if (h.includes('lastupdated') || h.includes('updated')) colMap.lastUpdated = colMap.lastUpdated ?? idx;
      });

      const rowValues = new Array(headers.length).fill('');
      if (colMap.id !== undefined) rowValues[colMap.id] = appId;
      if (colMap.appliedAt !== undefined) rowValues[colMap.appliedAt] = a.appliedAt || now;
      if (colMap.name !== undefined) rowValues[colMap.name] = a.name || '';
      if (colMap.position !== undefined) rowValues[colMap.position] = a.position || '';
      if (colMap.preferredBranch !== undefined) rowValues[colMap.preferredBranch] = a.preferredBranch || 'Kota Sentosa';
      if (colMap.ic !== undefined) rowValues[colMap.ic] = a.ic || '';
      if (colMap.phone !== undefined) rowValues[colMap.phone] = a.phone || '';
      if (colMap.email !== undefined) rowValues[colMap.email] = a.email || '';
      if (colMap.dob !== undefined) rowValues[colMap.dob] = a.dob || '';
      if (colMap.age !== undefined) rowValues[colMap.age] = a.age || '';
      if (colMap.gender !== undefined) rowValues[colMap.gender] = a.gender || '';
      if (colMap.race !== undefined) rowValues[colMap.race] = a.race || '';
      if (colMap.status !== undefined) rowValues[colMap.status] = a.status || 'new';
      if (colMap.aiScore !== undefined) rowValues[colMap.aiScore] = a.aiScore || '';
      if (colMap.aiVerdict !== undefined) rowValues[colMap.aiVerdict] = a.aiVerdict || '';
      if (colMap.spm !== undefined) rowValues[colMap.spm] = a.spm || '';
      if (colMap.highestQual !== undefined) rowValues[colMap.highestQual] = a.highestQual || '';
      if (colMap.workHistory !== undefined) rowValues[colMap.workHistory] = a.workHistory || '';
      if (colMap.languages !== undefined) rowValues[colMap.languages] = a.languages || '';
      if (colMap.smokes !== undefined) rowValues[colMap.smokes] = a.smokes || 'No';
      if (colMap.resumeUrl !== undefined) rowValues[colMap.resumeUrl] = resumeUrl;
      if (colMap.payload !== undefined) rowValues[colMap.payload] = payloadStr;
      if (colMap.lastUpdated !== undefined) rowValues[colMap.lastUpdated] = now;

      // Check if row already exists for update vs append
      const data = recSheet.getDataRange().getValues();
      let foundRow = 0;
      const idIdx = colMap.id !== undefined ? colMap.id : 0;
      for (let i = 1; i < data.length; i++) {
        if (String(data[i][idIdx]).trim() === appId) {
          foundRow = i + 1;
          break;
        }
      }

      if (foundRow > 1) {
        recSheet.getRange(foundRow, 1, 1, rowValues.length).setValues([rowValues]);
      } else {
        recSheet.appendRow(rowValues);
      }

      SpreadsheetApp.flush();

      return buildResponse({
        success: true,
        applicationId: appId,
        resumeUrl: resumeUrl,
        message: 'Application recorded to Job_Applicants successfully.'
      });
    }

    // ── 4B. ACTION: UPLOAD / ATTACH APPLICANT DOCUMENT TO VAULT ──
    if (action === 'uploadApplicantDoc' || action === 'attachApplicantDoc') {
      const appId = String(payload.appId || '').trim();
      const doc = payload.doc || {};
      if (!appId || !doc.data) return buildResponse({ success: false, error: 'Missing appId or doc.data' });

      let docSheet = ss.getSheetByName('Applicant_Documents');
      if (!docSheet) {
        docSheet = ss.insertSheet('Applicant_Documents');
        docSheet.appendRow(['DocId', 'ApplicationId', 'Field', 'FileName', 'MimeType', 'Size', 'ChunkIndex', 'TotalChunks', 'DataChunk', 'CreatedAt']);
      }
      const docId = `${appId}_${doc.field || 'doc'}_${Date.now()}`;
      const fullData = String(doc.data || '');
      // v105: Store directly as native Google Drive file in Drive_Blobs/ (no sheet row bloat!)
      try {
        const blobSaved = saveDriveBlobAndIndex_(docId, appId, doc.field || 'file', doc.name || 'document', doc.type || 'application/octet-stream', doc.size || fullData.length, fullData);
        if (blobSaved) {
          return buildResponse({ success: true, docId: docId, driveFileId: blobSaved.driveFileId, fileUrl: `drive://blob/${blobSaved.driveFileId}`, storage: 'drive_blob', message: 'Saved to native Drive_Blobs/' });
        }
      } catch (blobWriteErr) { console.warn('Drive_Blobs write fallback to Applicant_Documents:', blobWriteErr); }
      const chunkSize = 35000;
      const totalChunks = Math.max(1, Math.ceil(fullData.length / chunkSize));
      const rowsToInsert = [];
      for (let c = 0; c < totalChunks; c++) {
        const chunk = fullData.substring(c * chunkSize, (c + 1) * chunkSize);
        rowsToInsert.push([docId, appId, doc.field || 'file', doc.name || 'document', doc.type || 'image/jpeg', doc.size || 0, c, totalChunks, chunk, now]);
      }
      if (rowsToInsert.length > 0) {
        const startRow = docSheet.getLastRow() + 1;
        docSheet.getRange(startRow, 1, rowsToInsert.length, rowsToInsert[0].length).setValues(rowsToInsert);
      }
      const fileUrl = `sheet://doc/${docId}`;

      // Update in Job_Applicants PayloadJSON
      let recSheet = ss.getSheetByName('Job_Applicants') || ss.getSheetByName('Form responses 1');
      if (recSheet) {
        const data = recSheet.getDataRange().getValues();
        for (let i = 1; i < data.length; i++) {
          if (String(data[i][0]).trim() === appId) {
            try {
              const pCol = 21; // PayloadJSON
              const currentPayload = JSON.parse(data[i][pCol] || '{}');
              if (!Array.isArray(currentPayload.docs)) currentPayload.docs = [];
              const existingIdx = currentPayload.docs.findIndex(d => d.field === doc.field);
              const newDocEntry = {
                field: doc.field || 'file',
                name: doc.name || 'document',
                size: doc.size || 0,
                type: doc.type || 'image/jpeg',
                url: fileUrl
              };
              if (existingIdx !== -1) {
                currentPayload.docs[existingIdx] = newDocEntry;
              } else {
                currentPayload.docs.push(newDocEntry);
              }
              if (doc.field === 'filePhoto' && fullData.length < 35000) {
                currentPayload.photoThumbnail = fullData;
              }
              recSheet.getRange(i + 1, pCol + 1).setValue(JSON.stringify(currentPayload));
            } catch (_) {}
            break;
          }
        }
      }

      // v103: auto-prune superseded versions of system vaults (PMG_*) so Applicant_Documents never bloats again.
      let prunedRows = 0;
      try {
        if (/^PMG_/.test(appId)) prunedRows = pruneSupersededVaultDocs_(docSheet, appId, doc.field || 'doc', docId, 2);
      } catch (pruneErr) { console.warn('Vault prune skipped: ' + pruneErr); }

      SpreadsheetApp.flush();
      return buildResponse({ success: true, docId: docId, fileUrl: fileUrl, message: 'Document saved to vault successfully', prunedRows: prunedRows });
    }

    // ── 5. ACTION: SAVE STAFF PREFERENCES ──
    if (action === 'saveStaffPreferences') {
      return handleSaveStaffPreferences(payload);
    }

    // ── 6. ACTION: DELETE PATIENT PROFILE (CASCADE HARD DELETION) ──
    if (action === 'deletePatient' || action === 'deletePatientProfile') {
      const patientId = String(payload.patientId || '').trim();
      const patientIc = String(payload.patientIc || '').replace(/\D/g, '');
      const patientName = String(payload.patientName || '').trim();
      const patientNameLower = patientName.toLowerCase();
      const patientPhone = String(payload.patientPhone || payload.phone || '').trim();
      const patientPhoneClean = patientPhone.replace(/\D/g, '');
      const branch = String(payload.branch || 'Kota Sentosa').trim();

      if (!patientId && !patientIc && !patientName && !patientPhone) {
        return buildResponse({ success: false, error: 'Missing patient identification (ID, IC, Name, or Phone)' });
      }

      let totalDeletedRows = 0;
      const tabDetails = {};
      const tabErrors = [];

      function rowMatchesPatient(rowVals) {
        if (!rowVals || !rowVals.length) return false;
        for (let col = 0; col < rowVals.length; col++) {
          const val = rowVals[col];
          if (val === null || val === undefined || val === '') continue;
          const valStr = String(val).trim();
          const valLower = valStr.toLowerCase();
          const valDigits = valStr.replace(/\D/g, '');

          // 1. Exact ID match (case-insensitive)
          if (patientId && (valStr === patientId || valLower === patientId.toLowerCase())) {
            return true;
          }

          // 2. Name match (case-insensitive)
          if (patientNameLower && (valLower === patientNameLower || valLower.includes(patientNameLower))) {
            return true;
          }

          // 3. IC match (digits comparison, min 6 digits)
          if (patientIc && patientIc.length >= 6 && valDigits === patientIc) {
            return true;
          }

          // 4. Phone match (exact digits or 8-digit suffix match)
          if (patientPhoneClean && patientPhoneClean.length >= 7) {
            if (valDigits === patientPhoneClean) return true;
            if (patientPhoneClean.length >= 8 && valDigits.length >= 8) {
              if (valDigits.endsWith(patientPhoneClean.slice(-8)) || patientPhoneClean.endsWith(valDigits.slice(-8))) {
                return true;
              }
            }
          }
        }
        return false;
      }

      function processTabDeletion(tabNameList) {
        tabNameList.forEach(tName => {
          try {
            const sheet = ss.getSheetByName(tName);
            if (!sheet || sheet.getLastRow() <= 1) return;

            const data = sheet.getDataRange().getValues();
            let countForTab = 0;

            for (let r = data.length - 1; r >= 1; r--) {
              const row = data[r];
              if (rowMatchesPatient(row)) {
                sheet.deleteRow(r + 1);
                countForTab++;
                totalDeletedRows++;
              }
            }
            if (countForTab > 0) {
              tabDetails[tName] = countForTab;
            }
          } catch (tErr) {
            tabErrors.push({ tab: tName, error: tErr.message });
          }
        });
      }

      // 1. 'Patients' (Master Directory)
      const patientDirTabs = ['Patients', 'Patients_Master', 'PatientsMaster', 'PatientProfiles', 'Patient Directory', 'Patient_Master'];
      processTabDeletion(patientDirTabs);

      // 2. 'Overdue_Refills' & 'Appointments' (Active & Missed refills)
      const overdueRefillTabs = [
        'Overdue & Missed Refills', 'Overdue_Refills', 'OverdueRefills',
        'Missed_Refills', 'Missed Refills', 'Refills', 'Active & Missed refills',
        'Overdue_Missed_Refills', 'Overdue Refills'
      ];
      processTabDeletion(overdueRefillTabs);

      const appointmentTabs = ['Patient_Appointments', 'Appointments', 'Patient Appointments'];
      processTabDeletion(appointmentTabs);

      // 3. 'SOAP_Encounters' / 'Consultation_History'
      const clinicalTabs = [
        'SOAP_Encounters', 'SOAP Encounters', 'SOAP',
        'Consultation_History', 'Consultation History', 'Consultations',
        'Encounters', 'Patient_Encounters'
      ];
      processTabDeletion(clinicalTabs);

      // 4. Remove bookings from PharmacistSchedule tab
      try {
        const schedSheet = ss.getSheetByName(TAB_SCHEDULE) || ss.getSheetByName('PharmacistSchedule');
        if (schedSheet && schedSheet.getLastRow() > 1) {
          const sData = schedSheet.getDataRange().getValues();
          for (let r = 1; r < sData.length; r++) {
            const rowBranch = String(sData[r][0] || '').trim();
            if (rowBranch.toLowerCase() === branch.toLowerCase() || branch.toLowerCase() === 'all') {
              try {
                const sched = JSON.parse(sData[r][2]);
                if (sched && Array.isArray(sched.onlineBookings)) {
                  const prevLen = sched.onlineBookings.length;
                  sched.onlineBookings = sched.onlineBookings.filter(b => {
                    const bPatId = String(b.patientId || b.id || '').trim();
                    const bIc = String(b.patientIc || b.ic || '').replace(/\D/g, '');
                    const bName = String(b.patientName || b.name || '').trim().toLowerCase();
                    const bPhone = String(b.patientPhone || b.phone || '').replace(/\D/g, '');
                    if (patientId && bPatId === patientId) return false;
                    if (patientNameLower && bName === patientNameLower) return false;
                    if (patientIc && bIc && bIc === patientIc) return false;
                    if (patientPhoneClean && bPhone && bPhone === patientPhoneClean) return false;
                    return true;
                  });
                  if (sched.onlineBookings.length !== prevLen) {
                    schedSheet.getRange(r + 1, 3).setValue(JSON.stringify(sched));
                    schedSheet.getRange(r + 1, 4).setValue(now);
                    schedSheet.getRange(r + 1, 5).setValue(updatedBy);
                  }
                }
              } catch (_) {}
            }
          }
        }
      } catch (sErr) {
        tabErrors.push({ tab: 'PharmacistSchedule', error: sErr.message });
      }

      SpreadsheetApp.flush();

      return buildResponse({
        success: true,
        patientId: patientId,
        patientName: patientName,
        deletedRowsCount: totalDeletedRows,
        tabDetails: tabDetails,
        tabErrors: tabErrors,
        message: 'Patient profile cascade deletion committed to Google Sheet successfully.'
      });
    }

    // ── 7. ACTION: UPDATE QTY / MARK CLEARED / UPDATE EXPIRY ITEM ──
    if (action === 'update_qty' || action === 'mark_cleared' || action === 'update_expiry' || action === 'update_item' || action === 'updateExpiryItem') {
      const expTabNames = ['Master_Expiry_List', 'Expiry', 'Expiry_Tracker'];
      let expSheet = null;
      for (const tName of expTabNames) {
        expSheet = ss.getSheetByName(tName);
        if (expSheet) break;
      }
      if (!expSheet) {
        return buildResponse({ success: true, message: 'Acknowledged updateExpiryItem', status: payload.status || 'DONE' });
      }

      const rowId = parseInt(payload.rowId, 10);
      const isMarkCleared = action === 'mark_cleared' || payload.subAction === 'mark_cleared' || String(payload.status).toUpperCase() === 'DONE' || String(payload.status).toUpperCase() === 'CLEARED' || String(payload.status).toUpperCase() === 'COMPLETED';
      const newQty = isMarkCleared ? 0 : (payload.quantity !== undefined ? parseFloat(payload.quantity) : null);
      const newExp = payload.expiryDate ? formatDateStr(payload.expiryDate) : null;
      const newCode = payload.itemCode ? String(payload.itemCode).trim() : null;
      const newDesc = payload.itemDescription ? String(payload.itemDescription).trim() : null;
      const newBatch = payload.batchNumber ? String(payload.batchNumber).trim() : null;
      const newStatus = isMarkCleared ? (payload.status || 'DONE') : (payload.status || 'Active');

      let targetRow = (rowId > 1 && rowId <= expSheet.getLastRow()) ? rowId : 0;

      if (targetRow === 0 && (payload.itemCode || payload.batchNumber || payload.itemDescription)) {
        const data = expSheet.getDataRange().getValues();
        const targetCode = (payload.itemCode ? String(payload.itemCode).trim().toUpperCase() : '');
        const targetBranch = (payload.branch ? String(payload.branch).trim().toLowerCase() : '');

        for (let i = 1; i < data.length; i++) {
          const r = data[i];
          const rCode = String(r[2] || '').trim().toUpperCase();
          const rBranch = String(r[0] || '').trim().toLowerCase();
          const matchBranch = !targetBranch || targetBranch === 'all' || rBranch === targetBranch;

          if (targetCode && targetCode !== 'N/A' && rCode === targetCode && matchBranch) {
            targetRow = i + 1;
            break;
          }
        }
      }

      if (targetRow > 1) {
        if (newCode !== null && newCode !== '') expSheet.getRange(targetRow, 3).setValue(newCode);
        if (newDesc !== null && newDesc !== '') expSheet.getRange(targetRow, 4).setValue(newDesc);
        if (newBatch !== null && newBatch !== '') expSheet.getRange(targetRow, 2).setValue(newBatch);
        if (newExp !== null && newExp !== '') expSheet.getRange(targetRow, 5).setValue(newExp);
        if (newQty !== null && !isNaN(newQty)) expSheet.getRange(targetRow, 6).setValue(newQty);
        expSheet.getRange(targetRow, 8).setValue(newStatus);
        expSheet.getRange(targetRow, 9).setValue(now);
        expSheet.getRange(targetRow, 10).setValue(updatedBy);
        SpreadsheetApp.flush();
        return buildResponse({ success: true, rowId: targetRow, status: newStatus, expiryDate: newExp, quantity: newQty });
      }

      if (isMarkCleared && (payload.itemCode || payload.itemDescription)) {
        expSheet.appendRow([
          payload.branch || 'Kota Sentosa',
          payload.batchNumber || 'N/A',
          payload.itemCode || 'N/A',
          payload.itemDescription || '',
          formatDateStr(payload.expiryDate),
          0,
          'Manual Clearance',
          newStatus,
          now,
          updatedBy
        ]);
        SpreadsheetApp.flush();
        targetRow = expSheet.getLastRow();
        return buildResponse({ success: true, rowId: targetRow, status: newStatus, message: 'Row appended and marked ' + newStatus });
      }

      SpreadsheetApp.flush();
      return buildResponse({ success: true, message: 'Expiry update processed' });
    }

    // ── 8. DEFAULT: SAVE PHARMACIST SCHEDULE / VAULTS ──
    const branch = (payload.branch || 'Kota Sentosa').trim();
    const sched = payload.schedule;

    if (!sched) return buildResponse({ success: false, error: 'No schedule or recognized action provided.' });

    if (isPerfPromoVaultKey_(branch)) {
      writePerfPromoVaultRow_(branch, sched, updatedBy, now);
      SpreadsheetApp.flush();
      return buildResponse({ success: true, branch: branch, lastUpdated: now });
    }

    let sheet = ss.getSheetByName(TAB_SCHEDULE);
    if (!sheet) {
      sheet = ss.insertSheet(TAB_SCHEDULE);
      sheet.appendRow(['BranchCode', 'BranchName', 'ScheduleJSON', 'LastUpdated', 'UpdatedBy']);
    }

    const schedJson = JSON.stringify(sched);
    const branchName = sched.branchName || branch;
    const data = sheet.getDataRange().getValues();

    let found = false;
    for (let i = 1; i < data.length; i++) {
      if (matchBranchScheduleRow_(data[i][0], data[i][1], branch)) {
        const keepCode = String(data[i][0] || branch).trim();
        const keepName = String(data[i][1] || branchName).trim();
        sheet.getRange(i + 1, 1, 1, 5).setValues([[keepCode, keepName, schedJson, now, updatedBy]]);
        found = true;
        break;
      }
    }
    if (!found) {
      sheet.appendRow([branch, branchName, schedJson, now, updatedBy]);
    }

    SpreadsheetApp.flush();
    return buildResponse({ success: true, branch: branch, lastUpdated: now });
    } finally { try { __v3Lock.releaseLock(); } catch (_) {} }
  } catch(err) {
    return buildResponse({ success: false, error: err.message });
  }
}

/**
 * Reads staff preferences for a specific branch.
 * Expected Sheet Columns: [BranchCode (Col A), DataJson (Col B), LastUpdated (Col C), UpdatedBy (Col D)]
 */
function handleGetStaffPreferences(branchCode) {
  const targetBranch = String(branchCode || 'KS01').trim().toUpperCase();
  if (isPerfPromoVaultKey_(targetBranch)) {
    const hit = readPerfPromoVaultRow_(targetBranch);
    if (hit) {
      return createJsonResponse({
        success: true,
        status: 'success',
        branch: targetBranch,
        preferences: hit.data,
        data: hit.data,
        lastUpdated: hit.lastUpdated || null,
        updatedBy: hit.updatedBy || 'System'
      });
    }
    return createJsonResponse({
      success: true,
      status: 'success',
      branch: targetBranch,
      preferences: [],
      data: [],
      lastUpdated: null,
      updatedBy: null
    });
  }

  const ss = openDomainSs_('OPS_HR_ACTIVE') || SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(TAB_PREFERENCES) || ss.getSheetByName('StaffPreferences');

  if (!sheet) {
    sheet = ss.insertSheet(TAB_PREFERENCES);
    sheet.appendRow(['Branch', 'DataJson', 'LastUpdated', 'UpdatedBy']);
    sheet.getRange(1, 1, 1, 4).setFontWeight('bold');
  }

  const rows = sheet.getDataRange().getValues();
  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][0]).trim().toUpperCase() === targetBranch) {
      let parsedPrefs = [];
      try {
        parsedPrefs = JSON.parse(rows[i][1] || '[]');
      } catch (_) {
        parsedPrefs = [];
      }
      const lastUpdatedVal = rows[i][2]
        ? (rows[i][2] instanceof Date ? rows[i][2].toISOString() : String(rows[i][2]))
        : null;
      const updatedByVal = rows[i][3] ? String(rows[i][3]) : 'System';

      return createJsonResponse({
        success: true,
        status: 'success',
        branch: targetBranch,
        preferences: parsedPrefs,
        data: parsedPrefs,
        lastUpdated: lastUpdatedVal,
        updatedBy: updatedByVal
      });
    }
  }

  return createJsonResponse({
    success: true,
    status: 'success',
    branch: targetBranch,
    preferences: [],
    data: [],
    lastUpdated: null,
    updatedBy: null
  });
}

/**
 * Saves staff preferences with an ISO timestamp in Column C and UpdatedBy in Column D.
 */
function handleSaveStaffPreferences(payload) {
  const branchCode = String(payload.branch || 'KS01').trim().toUpperCase();
  const prefArray = payload.preferences || payload.data || [];
  const dataString = JSON.stringify(prefArray);
  const timestamp = payload.lastUpdated ? new Date(payload.lastUpdated).toISOString() : new Date().toISOString();
  const updatedBy = String(payload.updatedBy || 'Staff');

  if (isPerfPromoVaultKey_(branchCode)) {
    const existing = readPerfPromoVaultRow_(branchCode);
    const currentCloudTs = existing && existing.lastUpdated ? String(existing.lastUpdated) : null;
    if (currentCloudTs && new Date(currentCloudTs) > new Date(timestamp)) {
      return createJsonResponse({
        success: false,
        status: 'conflict',
        message: 'Cloud version is newer than submission.',
        lastUpdated: currentCloudTs
      });
    }
    writePerfPromoVaultRow_(branchCode, prefArray, updatedBy, timestamp);
    SpreadsheetApp.flush();
    return createJsonResponse({
      success: true,
      status: 'success',
      branch: branchCode,
      lastUpdated: timestamp,
      updatedBy: updatedBy
    });
  }

  const ss = openDomainSs_('OPS_HR_ACTIVE') || SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(TAB_PREFERENCES) || ss.getSheetByName('StaffPreferences');

  if (!sheet) {
    sheet = ss.insertSheet(TAB_PREFERENCES);
    sheet.appendRow(['Branch', 'DataJson', 'LastUpdated', 'UpdatedBy']);
    sheet.getRange(1, 1, 1, 4).setFontWeight('bold');
  } else if (sheet.getLastRow() === 0) {
    sheet.appendRow(['Branch', 'DataJson', 'LastUpdated', 'UpdatedBy']);
    sheet.getRange(1, 1, 1, 4).setFontWeight('bold');
  }

  const rows = sheet.getDataRange().getValues();
  let rowIndex = -1;

  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][0]).trim().toUpperCase() === branchCode) {
      rowIndex = i + 1; // 1-based index
      break;
    }
  }

  if (rowIndex > 0) {
    // Check if cloud timestamp is newer than payload (prevent race conditions)
    const rawCloudTs = rows[rowIndex - 1][2];
    const currentCloudTs = rawCloudTs
      ? (rawCloudTs instanceof Date ? rawCloudTs.toISOString() : String(rawCloudTs))
      : null;
    if (currentCloudTs && new Date(currentCloudTs) > new Date(timestamp)) {
      return createJsonResponse({
        success: false,
        status: 'conflict',
        message: 'Cloud version is newer than submission.',
        lastUpdated: currentCloudTs
      });
    }

    // Save DataJson in Col B (2), ISO LastUpdated in Col C (3), and UpdatedBy in Col D (4)
    sheet.getRange(rowIndex, 2, 1, 3).setValues([[dataString, timestamp, updatedBy]]);
  } else {
    sheet.appendRow([branchCode, dataString, timestamp, updatedBy]);
  }

  SpreadsheetApp.flush();

  return createJsonResponse({
    success: true,
    status: 'success',
    branch: branchCode,
    lastUpdated: timestamp,
    updatedBy: updatedBy
  });
}

/**
 * PDPA-Safe URL Shortener Bridge (Optional readable is.gd alias -> TinyURL primary -> is.gd random fallback)
 * Permanently caches shortened URLs in the Short_Links tab so all branch PCs share the same short links.
 */
function handleShortenUrlsBatch(ss, rawUrls, aliases) {
  const resultMap = {};
  const skippedPdpa = [];
  if (!Array.isArray(rawUrls) || rawUrls.length === 0) {
    return { map: resultMap, skippedPdpa: skippedPdpa };
  }

  let sheet = ss.getSheetByName(TAB_SHORT_LINKS);
  if (!sheet) {
    sheet = ss.insertSheet(TAB_SHORT_LINKS);
    sheet.appendRow(['OriginalUrl', 'ShortUrl', 'Provider', 'CreatedAt']);
    sheet.getRange(1, 1, 1, 4).setFontWeight('bold');
  }

  const cacheMap = {};
  const rows = sheet.getDataRange().getValues();
  for (let i = 1; i < rows.length; i++) {
    const orig = String(rows[i][0] || '').trim();
    const sh = String(rows[i][1] || '').trim();
    if (orig && sh && /^https?:\/\//i.test(sh)) {
      cacheMap[orig] = sh;
    }
  }

  const aliasMap = (aliases && typeof aliases === 'object' && !Array.isArray(aliases)) ? aliases : {};
  const uniqueUrls = [];
  const seen = {};
  rawUrls.slice(0, 12).forEach(u => {
    const clean = String(u || '').trim();
    if (!clean || !/^https?:\/\//i.test(clean) || seen[clean]) return;
    seen[clean] = true;
    uniqueUrls.push(clean);
  });

  const nowIso = new Date().toISOString();
  const rowsToAppend = [];

  uniqueUrls.forEach(url => {
    // PDPA Guard: strictly block shortening any URL containing raw NRIC query params
    if (/[?&#](ic|patientic|nric)=/i.test(url)) {
      skippedPdpa.push(url);
      return;
    }

    if (cacheMap[url]) {
      resultMap[url] = cacheMap[url];
      return;
    }

    let shortUrl = '';
    let provider = '';

    // 0. Optional Human-Readable Custom Alias via is.gd (e.g. https://is.gd/pmg_ks01_oxxymax)
    const rawAlias = String(aliasMap[url] || '').trim();
    if (rawAlias && /^[a-zA-Z0-9_]{5,30}$/.test(rawAlias)) {
      try {
        const aliasRes = UrlFetchApp.fetch(
          'https://is.gd/create.php?format=simple&url=' + encodeURIComponent(url) + '&shorturl=' + encodeURIComponent(rawAlias),
          { method: 'get', muteHttpExceptions: true, followRedirects: true }
        );
        if (aliasRes.getResponseCode() === 200) {
          const txt = String(aliasRes.getContentText() || '').trim();
          if (/^https?:\/\/is\.gd\/[a-zA-Z0-9_-]+$/i.test(txt)) {
            shortUrl = txt.replace(/^http:\/\//i, 'https://');
            provider = 'isgd_alias';
          }
        }
      } catch (_) {}
    }

    // 1. Primary fallback: TinyURL free create API (preserves query strings & #hash routes via HTTP 301)
    if (!shortUrl) {
      try {
        const tinyRes = UrlFetchApp.fetch(
          'https://tinyurl.com/api-create.php?url=' + encodeURIComponent(url),
          { method: 'get', muteHttpExceptions: true, followRedirects: true }
        );
        if (tinyRes.getResponseCode() === 200) {
          const txt = String(tinyRes.getContentText() || '').trim();
          if (/^https?:\/\/tinyurl\.com\/[a-zA-Z0-9_-]+$/i.test(txt)) {
            shortUrl = txt.replace(/^http:\/\//i, 'https://');
            provider = 'tinyurl';
          }
        }
      } catch (_) {}
    }

    // 2. Secondary fallback: is.gd random simple API
    if (!shortUrl) {
      try {
        const isgdRes = UrlFetchApp.fetch(
          'https://is.gd/create.php?format=simple&url=' + encodeURIComponent(url),
          { method: 'get', muteHttpExceptions: true, followRedirects: true }
        );
        if (isgdRes.getResponseCode() === 200) {
          const txt = String(isgdRes.getContentText() || '').trim();
          if (/^https?:\/\/is\.gd\/[a-zA-Z0-9_-]+$/i.test(txt)) {
            shortUrl = txt.replace(/^http:\/\//i, 'https://');
            provider = 'isgd';
          }
        }
      } catch (_) {}
    }

    if (shortUrl) {
      cacheMap[url] = shortUrl;
      resultMap[url] = shortUrl;
      rowsToAppend.push([url, shortUrl, provider, nowIso]);
    } else {
      resultMap[url] = url;
    }
  });

  if (rowsToAppend.length > 0) {
    const startRow = sheet.getLastRow() + 1;
    sheet.getRange(startRow, 1, rowsToAppend.length, 4).setValues(rowsToAppend);
    SpreadsheetApp.flush();
  }

  return { map: resultMap, skippedPdpa: skippedPdpa };
}

function formatDateStr(val) {
  if (!val) return '';
  if (val instanceof Date) {
    const y = val.getFullYear();
    const m = String(val.getMonth() + 1).padStart(2, '0');
    const d = String(val.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return String(val).trim();
}

/**
 * Output helper to ensure clean JSON responses and eliminate CORS pre-flight drops
 */
function createJsonResponse(data) {
  return ContentService
    .createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}

function buildResponse(obj) {
  return createJsonResponse(obj);
}

// ══════════════════════════════════════════════════════════════════════════════
// AUTOMATED NIGHTLY GOOGLE DRIVE CLOUD BACKUP (NON-PATIENT OPERATIONAL DATA ONLY)
// Strictly PDPA-Compliant: Patient Care clinical records remain Local/OneDrive only.
// Run installDailyCloudBackupTrigger() once in Apps Script Editor to activate.
// ══════════════════════════════════════════════════════════════════════════════
const DAILY_CLOUD_BACKUP_FOLDER = 'PMG_Daily_Cloud_Backups';
const DAILY_CLOUD_BACKUP_PREFIX = 'PMG_CLOUD_BACKUP_';
const DAILY_CLOUD_BACKUP_KEEP_DAYS = 7;

function dailyAutomatedCloudBackup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const ssFile = DriveApp.getFileById(ss.getId());
  const tz = ss.getSpreadsheetTimeZone() || 'Asia/Kuala_Lumpur';
  const todayStr = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
  const backupName = DAILY_CLOUD_BACKUP_PREFIX + todayStr;

  // Locate or create dedicated backup folder in Google Drive
  let backupFolder = null;
  const folders = DriveApp.getFoldersByName(DAILY_CLOUD_BACKUP_FOLDER);
  if (folders.hasNext()) {
    backupFolder = folders.next();
  } else {
    backupFolder = DriveApp.createFolder(DAILY_CLOUD_BACKUP_FOLDER);
  }

  // Idempotent guard: skip if today's backup copy already exists
  const existingToday = backupFolder.getFilesByName(backupName);
  let created = false;
  if (!existingToday.hasNext()) {
    ssFile.makeCopy(backupName, backupFolder);
    created = true;
  }

  // Rolling 7-day retention: collect all backups, sort newest-first, trash older than keepDays
  const allFiles = [];
  const iter = backupFolder.getFiles();
  while (iter.hasNext()) {
    const f = iter.next();
    const fname = f.getName();
    if (fname.indexOf(DAILY_CLOUD_BACKUP_PREFIX) === 0) {
      allFiles.push({ name: fname, file: f });
    }
  }
  allFiles.sort(function(a, b) {
    return b.name.localeCompare(a.name);
  });

  const trashed = [];
  for (let i = DAILY_CLOUD_BACKUP_KEEP_DAYS; i < allFiles.length; i++) {
    allFiles[i].file.setTrashed(true);
    trashed.push(allFiles[i].name);
  }

  Logger.log(
    '[PMG Daily Cloud Backup] Date: ' + todayStr +
    ' | Created: ' + created +
    ' | Kept: ' + Math.min(allFiles.length, DAILY_CLOUD_BACKUP_KEEP_DAYS) +
    ' | Pruned: ' + trashed.length
  );
  return { success: true, date: todayStr, created: created, kept: Math.min(allFiles.length, DAILY_CLOUD_BACKUP_KEEP_DAYS), trashed: trashed };
}

function installDailyCloudBackupTrigger() {
  const existing = ScriptApp.getProjectTriggers();
  for (let i = 0; i < existing.length; i++) {
    if (existing[i].getHandlerFunction() === 'dailyAutomatedCloudBackup') {
      ScriptApp.deleteTrigger(existing[i]);
    }
  }
  ScriptApp.newTrigger('dailyAutomatedCloudBackup')
    .timeBased()
    .everyDays(1)
    .atHour(2)
    .create();

  // Also run an immediate first snapshot so today is backed up right away
  return dailyAutomatedCloudBackup();
}



/**
 * Deletes older chunk rows of the same system vault (appId + field), keeping the newest `keep` docIds
 * (always including `currentDocId`). Works bottom-up in contiguous blocks and is capped per call.
 */
function pruneSupersededVaultDocs_(docSheet, appId, field, currentDocId, keep) {
  const last = docSheet.getLastRow();
  if (last <= 1) return 0;
  const cols = docSheet.getRange(2, 1, last - 1, 3).getValues();
  const fieldNorm = String(field || '').trim().toLowerCase();
  const docIds = {};
  for (let i = 0; i < cols.length; i++) {
    if (String(cols[i][1] || '').trim() === appId && String(cols[i][2] || '').trim().toLowerCase() === fieldNorm) {
      docIds[String(cols[i][0] || '').trim()] = true;
    }
  }
  const ordered = Object.keys(docIds).sort(function (a, b) {
    const na = Number(String(a).split('_').pop()) || 0;
    const nb = Number(String(b).split('_').pop()) || 0;
    return nb - na;
  });
  const keepSet = {};
  keepSet[currentDocId] = true;
  ordered.slice(0, Math.max(1, keep)).forEach(function (d) { keepSet[d] = true; });

  const blocks = [];
  let start = -1;
  for (let i = 0; i <= cols.length; i++) {
    const del = i < cols.length
      && String(cols[i][1] || '').trim() === appId
      && String(cols[i][2] || '').trim().toLowerCase() === fieldNorm
      && !keepSet[String(cols[i][0] || '').trim()];
    if (del && start === -1) start = i;
    if (!del && start !== -1) { blocks.push([start + 2, i - start]); start = -1; }
  }
  let removed = 0;
  for (let b = blocks.length - 1, n = 0; b >= 0 && n < 60; b--, n++) {
    docSheet.deleteRows(blocks[b][0], blocks[b][1]);
    removed += blocks[b][1];
  }
  return removed;
}


// ══════════════════════════════════════════════════════════════════════════════
// PMG SHARDED DATABASE v3 ROUTER, ARCHIVER, BARCODE CATALOG & STOCK COUNT (v105)
// ══════════════════════════════════════════════════════════════════════════════

function clearShardedRegistryCache_() {
  try { CacheService.getScriptCache().remove(REGISTRY_CACHE_KEY); } catch (_) {}
}

function getRegistryMap_(forceRefresh) {
  const cache = (() => { try { return CacheService.getScriptCache(); } catch (_) { return null; } })();
  if (!forceRefresh && cache) {
    try {
      const hit = cache.get(REGISTRY_CACHE_KEY);
      if (hit) {
        const parsed = JSON.parse(hit);
        if (parsed && parsed.SSJ_ACTIVE) return parsed;
      }
    } catch (_) {}
  }
  const map = {};
  try {
    const regSs = SpreadsheetApp.openById(PMG_DB_REGISTRY_ID);
    const sh = regSs.getSheetByName('Registry');
    if (sh && sh.getLastRow() > 1) {
      const rows = sh.getRange(2, 1, sh.getLastRow() - 1, 8).getValues();
      for (let i = 0; i < rows.length; i++) {
        const key = String(rows[i][0] || '').trim();
        const id = String(rows[i][2] || '').trim();
        if (key && id) map[key] = id;
      }
    }
    if (cache && Object.keys(map).length > 0) {
      cache.put(REGISTRY_CACHE_KEY, JSON.stringify(map), REGISTRY_CACHE_TTL);
    }
  } catch (err) {
    console.warn('Registry read notice:', err);
  }
  return map;
}

function registerResource_(domainKey, resourceType, id, title, period, notes) {
  try {
    const regSs = SpreadsheetApp.openById(PMG_DB_REGISTRY_ID);
    const sh = regSs.getSheetByName('Registry');
    if (!sh) return;
    const nowIso = new Date().toISOString();
    const last = sh.getLastRow();
    if (last > 1) {
      const keys = sh.getRange(2, 1, last - 1, 1).getValues();
      for (let i = 0; i < keys.length; i++) {
        if (String(keys[i][0] || '').trim() === domainKey) {
          sh.getRange(i + 2, 1, 1, 8).setValues([[domainKey, resourceType, id, title, period || 'ALL', 'ACTIVE', nowIso, notes || '']]);
          clearShardedRegistryCache_();
          return;
        }
      }
    }
    sh.appendRow([domainKey, resourceType, id, title, period || 'ALL', 'ACTIVE', nowIso, notes || '']);
    clearShardedRegistryCache_();
  } catch (_) {}
}

function openDomainSs_(domainKey) {
  const reg = getRegistryMap_(false);
  if (reg[domainKey]) return SpreadsheetApp.openById(reg[domainKey]);
  return null;
}

function getOrCreateSheetTab_(ss, tabName, headers) {
  let sh = ss.getSheetByName(tabName);
  if (!sh) {
    sh = ss.insertSheet(tabName);
    if (headers && headers.length) sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
  }
  return sh;
}

function recordWatermark_(domainKey, watermarkIso, count, updatedBy) {
  try {
    const regSs = SpreadsheetApp.openById(PMG_DB_REGISTRY_ID);
    const sh = regSs.getSheetByName('Watermarks');
    if (!sh) return;
    const nowIso = new Date().toISOString();
    const last = sh.getLastRow();
    if (last > 1) {
      const keys = sh.getRange(2, 1, last - 1, 1).getValues();
      for (let i = 0; i < keys.length; i++) {
        if (String(keys[i][0] || '').trim() === domainKey) {
          sh.getRange(i + 2, 1, 1, 6).setValues([[domainKey, watermarkIso, PMG_SCHEMA_VERSION, nowIso, count || 0, updatedBy || 'System']]);
          return;
        }
      }
    }
    sh.appendRow([domainKey, watermarkIso, PMG_SCHEMA_VERSION, nowIso, count || 0, updatedBy || 'System']);
  } catch (_) {}
}

function getWatermark_(domainKey) {
  try {
    const regSs = SpreadsheetApp.openById(PMG_DB_REGISTRY_ID);
    const sh = regSs.getSheetByName('Watermarks');
    if (!sh || sh.getLastRow() <= 1) return '';
    const rows = sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues();
    for (let i = 0; i < rows.length; i++) {
      if (String(rows[i][0] || '').trim() === domainKey) return String(rows[i][1] || '');
    }
  } catch (_) {}
  return '';
}

function appendTombstonesV3_(domainKey, keys, action, updatedBy, reason) {
  if (!keys || !keys.length) return;
  try {
    const regSs = SpreadsheetApp.openById(PMG_DB_REGISTRY_ID);
    const sh = regSs.getSheetByName('Tombstones');
    if (!sh) return;
    const nowIso = new Date().toISOString();
    const rows = keys.map(k => [domainKey, String(k), action || 'DELETED', nowIso, updatedBy || 'System', reason || '']);
    sh.getRange(sh.getLastRow() + 1, 1, rows.length, 6).setValues(rows);
  } catch (_) {}
}

function readTombstonesV3_(domainKey) {
  const out = [];
  try {
    const regSs = SpreadsheetApp.openById(PMG_DB_REGISTRY_ID);
    const sh = regSs.getSheetByName('Tombstones');
    if (!sh || sh.getLastRow() <= 1) return out;
    const rows = sh.getRange(2, 1, sh.getLastRow() - 1, 6).getValues();
    for (let i = 0; i < rows.length; i++) {
      if (String(rows[i][0] || '').trim() === domainKey) {
        out.push({ key: String(rows[i][1] || ''), action: String(rows[i][2] || ''), deletedAt: String(rows[i][3] || ''), deletedBy: String(rows[i][4] || ''), reason: String(rows[i][5] || '') });
      }
    }
  } catch (_) {}
  return out;
}

function stripPdpaFields_(obj) {
  if (obj === null || obj === undefined) return obj;
  if (Array.isArray(obj)) return obj.map(stripPdpaFields_);
  if (typeof obj === 'object') {
    const out = {};
    Object.keys(obj).forEach(k => {
      if (PDPA_STRIP_FIELDS.indexOf(String(k).toLowerCase()) !== -1) return;
      out[k] = stripPdpaFields_(obj[k]);
    });
    return out;
  }
  return obj;
}

function parseIsoMsV3_(v) {
  if (!v) return 0;
  if (v instanceof Date) return v.getTime() || 0;
  const ms = new Date(String(v)).getTime();
  return isNaN(ms) ? 0 : ms;
}

function requireClientVersion_(payload) {
  const cv = Number(payload && payload.clientVersion) || 0;
  if (cv < PMG_MIN_CLIENT_VERSION) {
    return buildResponse({ success: false, error: 'CLIENT_OUTDATED', minClientVersion: PMG_MIN_CLIENT_VERSION, message: 'Please refresh/reopen your app to update to v105.' });
  }
  return null;
}

// ── NATIVE GOOGLE DRIVE BLOBS (replaces Applicant_Documents sheet bloat!) ──
function saveDriveBlobAndIndex_(docId, appId, field, fileName, mimeType, size, dataStr) {
  const reg = getRegistryMap_(false);
  if (!reg.DRIVE_BLOBS_FOLDER || !reg.OPS_HR_ACTIVE) return null;
  const folder = DriveApp.getFolderById(reg.DRIVE_BLOBS_FOLDER);
  const cleanB64 = String(dataStr || '').replace(/^data:[^;]+;base64,/, '');
  const isDataUrl = String(dataStr || '').indexOf('data:') === 0;
  let blob;
  if (isDataUrl) {
    const bytes = Utilities.base64Decode(cleanB64);
    blob = Utilities.newBlob(bytes, mimeType || 'application/octet-stream', `${docId}_${fileName || 'file'}`);
  } else {
    blob = Utilities.newBlob(String(dataStr || ''), mimeType || 'application/json', `${docId}_${fileName || 'file.json'}`);
  }
  const file = folder.createFile(blob);
  const driveFileId = file.getId();
  const storageType = isDataUrl ? 'DRIVE_BINARY' : 'DRIVE_JSON';
  const opsSs = SpreadsheetApp.openById(reg.OPS_HR_ACTIVE);
  const idxSh = getOrCreateSheetTab_(opsSs, 'Applicant_Docs_Index', DOCS_INDEX_HEADERS);
  const nowIso = new Date().toISOString();
  idxSh.appendRow([docId, appId, field, fileName, mimeType, size || 0, driveFileId, storageType, nowIso]);
  // Prune older PMG_* blobs of same appId+field (keep latest 2)
  if (/^PMG_/.test(appId) && idxSh.getLastRow() > 2) {
    const rows = idxSh.getRange(2, 1, idxSh.getLastRow() - 1, 7).getValues();
    const matches = [];
    for (let i = 0; i < rows.length; i++) {
      if (String(rows[i][1] || '').trim() === appId && String(rows[i][2] || '').trim().toLowerCase() === String(field).toLowerCase()) {
        matches.push({ sheetRow: i + 2, docId: String(rows[i][0] || ''), driveFileId: String(rows[i][6] || ''), ts: Number(String(rows[i][0] || '').split('_').pop()) || 0 });
      }
    }
    matches.sort((a, b) => b.ts - a.ts);
    const toDrop = matches.slice(2).sort((a, b) => b.sheetRow - a.sheetRow);
    toDrop.forEach(m => {
      try { if (m.driveFileId) DriveApp.getFileById(m.driveFileId).setTrashed(true); } catch (_) {}
      try { idxSh.deleteRow(m.sheetRow); } catch (_) {}
    });
  }
  SpreadsheetApp.flush();
  return { driveFileId };
}

function readDriveBlobByIndex_(docId, appId, field, name) {
  const reg = getRegistryMap_(false);
  if (!reg.OPS_HR_ACTIVE) return null;
  const opsSs = SpreadsheetApp.openById(reg.OPS_HR_ACTIVE);
  const idxSh = opsSs.getSheetByName('Applicant_Docs_Index');
  if (!idxSh || idxSh.getLastRow() <= 1) return null;
  const rows = idxSh.getRange(2, 1, idxSh.getLastRow() - 1, 9).getValues();
  const hits = [];
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const rDocId = String(r[0] || '').trim();
    const rAppId = String(r[1] || '').trim();
    const rField = String(r[2] || '').trim().toLowerCase();
    const rName = String(r[3] || '').trim().toLowerCase();
    if (docId && rDocId === docId) hits.push(r);
    else if (!docId && appId && rAppId === appId && (!field || rField === field) && (!name || rName === name)) hits.push(r);
  }
  if (!hits.length) return null;
  const chosen = hits[hits.length - 1];
  const driveFileId = String(chosen[6] || '').trim();
  if (!driveFileId) return null;
  const file = DriveApp.getFileById(driveFileId);
  const mime = String(chosen[4] || file.getMimeType() || 'application/octet-stream');
  const storageType = String(chosen[7] || '').trim().toUpperCase();
  const blob = file.getBlob();
  const dataOut = storageType === 'DRIVE_JSON'
    ? blob.getDataAsString('UTF-8')
    : `data:${mime};base64,${Utilities.base64Encode(blob.getBytes())}`;
  return {
    success: true,
    docId: String(chosen[0]),
    appId: String(chosen[1]),
    name: String(chosen[3] || file.getName()),
    mimeType: mime,
    data: dataOut,
    storage: storageType === 'DRIVE_JSON' ? 'drive_json' : 'drive_blob'
  };
}

// ── MONTHLY SSJ INVOICE SHARD AUTO-PROVISIONING (12 FILES/YEAR: PMG_DB_SSJ_Invoices_YYYY_MM) ──
function getOrCreateMonthlySsjShard_(period) {
  const cleanP = /^\d{4}_\d{2}$/.test(String(period || '')) ? String(period) : `${new Date().getFullYear()}_${('0' + (new Date().getMonth() + 1)).slice(-2)}`;
  const domainKey = `SSJ_SHARD_${cleanP}`;
  const reg = getRegistryMap_(false);
  if (reg[domainKey]) return SpreadsheetApp.openById(reg[domainKey]);
  const title = `PMG_DB_SSJ_Invoices_${cleanP}`;
  const fresh = SpreadsheetApp.create(title);
  const sh = fresh.getSheets()[0];
  sh.setName('Invoice_Lines');
  sh.getRange(1, 1, 1, SSJ_LINES_HEADERS.length).setValues([SSJ_LINES_HEADERS]).setFontWeight('bold');
  if (reg.SSJ_SHARDS_FOLDER) {
    try {
      const f = DriveApp.getFileById(fresh.getId());
      const target = DriveApp.getFolderById(reg.SSJ_SHARDS_FOLDER);
      target.addFile(f);
      const parents = f.getParents();
      while (parents.hasNext()) {
        const pr = parents.next();
        if (pr.getId() !== target.getId()) pr.removeFile(f);
      }
    } catch (_) {}
  }
  registerResource_(domainKey, 'SPREADSHEET', fresh.getId(), title, cleanP, 'Auto-created monthly SSJ invoice shard');
  return fresh;
}

function deriveShardPeriod_(dateStr) {
  const s = String(dateStr || '').trim();
  let m = s.match(/^(\d{4})[-/](\d{1,2})/);
  if (m) return `${m[1]}_${('0' + m[2]).slice(-2)}`;
  m = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (m) return `${m[3]}_${('0' + m[2]).slice(-2)}`;
  const d = new Date();
  return `${d.getFullYear()}_${('0' + (d.getMonth() + 1)).slice(-2)}`;
}

function rowToSsjLineObj_(r) {
  return {
    lineId: String(r[0] || ''), batchId: String(r[1] || ''), invoiceNo: String(r[2] || ''), invoiceDate: String(r[3] || ''),
    vendor: String(r[4] || 'SSJ Pharma Sdn Bhd'), sourceFile: String(r[5] || ''), lineNo: r[6] === '' ? 0 : Number(r[6]),
    itemCode: String(r[7] || ''), uom: String(r[8] || ''), itemDescription: String(r[9] || ''), invoicedQty: Number(r[10]) || 0,
    invoiceBatchNumber: String(r[11] || ''), invoiceExpiryDate: String(r[12] || ''), batchNumber: String(r[13] || ''),
    expiryDate: String(r[14] || ''), hasExpiry: String(r[15]).toUpperCase() === 'TRUE' || r[15] === true,
    status: String(r[16] || 'PENDING'), countMode: String(r[17] || ''), physicalQty: r[18] === '' ? null : Number(r[18]),
    boxCounts: (() => { try { return JSON.parse(r[19] || '[]'); } catch (_) { return []; } })(),
    checkedBySummary: String(r[20] || ''), lastCheckedBy: String(r[21] || ''), lastCheckedByEmpId: String(r[22] || ''),
    lastCheckedAt: String(r[23] || ''), complainReason: String(r[24] || ''), customRemark: String(r[25] || ''),
    appliedExpiryQty: Number(r[26]) || 0, appliedExpiryBatch: String(r[27] || ''), appliedExpiryDate: String(r[28] || ''),
    appliedExpiryRowId: String(r[29] || ''), appliedExpiryRevision: Number(r[30]) || 0,
    hqResolvedAt: String(r[31] || ''), hqResolvedBy: String(r[32] || ''), hqResolutionNote: String(r[33] || ''),
    hqResolvedUpdatedAt: String(r[34] || ''),
    barcodePrintEnabled: String(r[35]).toUpperCase() === 'TRUE' || r[35] === true,
    barcodePrintUom: String(r[36] || ''), barcodePrintQty: r[37] === '' || r[37] === null ? '' : Number(r[37]),
    barcodePrintToggledBy: String(r[38] || ''), barcodePrintUpdatedAt: String(r[39] || ''),
    createdAt: String(r[40] || ''), updatedAt: String(r[41] || '')
  };
}

function ssjLineObjToRow_(it, batchId, nowIso) {
  return [
    String(it.lineId || ''), String(batchId || it.batchId || ''), String(it.invoiceNo || ''), String(it.invoiceDate || ''),
    String(it.vendor || 'SSJ Pharma Sdn Bhd'), String(it.sourceFile || ''), it.lineNo ?? '', String(it.itemCode || ''),
    String(it.uom || ''), String(it.itemDescription || ''), Number(it.invoicedQty) || 0,
    String(it.invoiceBatchNumber || ''), String(it.invoiceExpiryDate || ''), String(it.batchNumber || ''),
    String(it.expiryDate || ''), it.hasExpiry ? 'TRUE' : 'FALSE', String(it.status || 'PENDING'), String(it.countMode || ''),
    it.physicalQty === null || it.physicalQty === undefined ? '' : Number(it.physicalQty),
    JSON.stringify(it.boxCounts || []), String(it.checkedBySummary || ''), String(it.lastCheckedBy || ''),
    String(it.lastCheckedByEmpId || ''), String(it.lastCheckedAt || ''), String(it.complainReason || ''), String(it.customRemark || ''),
    it.appliedExpiryQty ?? '', String(it.appliedExpiryBatch || ''), String(it.appliedExpiryDate || ''),
    String(it.appliedExpiryRowId || ''), Number(it.appliedExpiryRevision) || 0,
    String(it.hqResolvedAt || ''), String(it.hqResolvedBy || ''), String(it.hqResolutionNote || ''), String(it.hqResolvedUpdatedAt || ''),
    it.barcodePrintEnabled ? 'TRUE' : 'FALSE', String(it.barcodePrintUom || ''),
    (it.barcodePrintQty === '' || it.barcodePrintQty === null || it.barcodePrintQty === undefined) ? '' : Number(it.barcodePrintQty),
    String(it.barcodePrintToggledBy || ''), String(it.barcodePrintUpdatedAt || ''),
    String(it.createdAt || nowIso), String(it.updatedAt || nowIso)
  ];
}

function buildAssembledSsjVaultFromShards_(branch) {
  const ss = openDomainSs_('SSJ_ACTIVE');
  if (!ss) return null;
  const shipSh = ss.getSheetByName('Active_Shipments');
  const lineSh = ss.getSheetByName('Active_Lines');
  const hqSh = ss.getSheetByName('Open_HQ_Issues');
  const batches = {};
  let activeBatchId = '';
  let newestCreated = '';
  if (shipSh && shipSh.getLastRow() > 1) {
    const sRows = shipSh.getRange(2, 1, shipSh.getLastRow() - 1, SSJ_SHIPMENTS_HEADERS.length).getValues();
    for (let i = 0; i < sRows.length; i++) {
      const r = sRows[i];
      const bId = String(r[0] || '').trim();
      if (!bId) continue;
      const status = String(r[3] || 'OPEN').toUpperCase();
      batches[bId] = {
        batchId: bId, title: String(r[1] || ''), branch: String(r[2] || 'Kota Sentosa'), status,
        shardPeriod: String(r[4] || ''), createdAt: String(r[5] || ''), updatedAt: String(r[6] || ''),
        createdBy: String(r[7] || ''), closedAt: String(r[8] || ''), closedBy: String(r[9] || ''),
        closeReason: String(r[10] || ''), reopenedAt: String(r[11] || ''), reopenedBy: String(r[12] || ''),
        hqReportExportedAt: String(r[13] || ''), hqReportExportedBy: String(r[14] || ''),
        invoices: (() => { try { return JSON.parse(r[15] || '[]'); } catch (_) { return []; } })(),
        deletedInvoices: (() => { try { return JSON.parse(r[16] || '{}'); } catch (_) { return {}; } })(),
        items: []
      };
      if (status === 'OPEN' && String(r[5] || '') >= newestCreated) {
        newestCreated = String(r[5] || '');
        activeBatchId = bId;
      }
    }
  }
  if (lineSh && lineSh.getLastRow() > 1) {
    const lRows = lineSh.getRange(2, 1, lineSh.getLastRow() - 1, SSJ_LINES_HEADERS.length).getValues();
    for (let i = 0; i < lRows.length; i++) {
      const it = rowToSsjLineObj_(lRows[i]);
      if (it.batchId && batches[it.batchId]) batches[it.batchId].items.push(it);
    }
  }
  const openHqIssues = [];
  if (hqSh && hqSh.getLastRow() > 1) {
    const hRows = hqSh.getRange(2, 1, hqSh.getLastRow() - 1, HQ_ISSUES_HEADERS.length).getValues();
    for (let i = 0; i < hRows.length; i++) {
      const r = hRows[i];
      if (String(r[10] || 'OPEN').toUpperCase() === 'OPEN') {
        openHqIssues.push({ lineId: r[0], batchId: r[1], invoiceNo: r[2], invoiceDate: r[3], itemCode: r[4], itemDescription: r[5], invoicedQty: r[6], physicalQty: r[7], complainReason: r[8], customRemark: r[9], status: r[10], updatedAt: r[14] });
      }
    }
  }
  const tombs = readTombstonesV3_('SSJ_RECEIVING');
  const deletedBatches = {};
  const archivedBatchIds = [];
  tombs.forEach(t => {
    if (t.action === 'ARCHIVED') archivedBatchIds.push(t.key);
    else deletedBatches[t.key] = t.deletedAt;
  });
  return {
    version: 3,
    schemaVersion: PMG_SCHEMA_VERSION,
    minClientVersion: PMG_MIN_CLIENT_VERSION,
    branch: branch || 'Kota Sentosa',
    activeBatchId,
    updatedAt: new Date().toISOString(),
    archiveWatermark: getWatermark_('SSJ_ACTIVE'),
    archivedBatchIds,
    deletedBatches,
    openHqIssues,
    batches
  };
}

// ── SAFE ROW DELETION HELPER (prevents "Cannot delete all non-frozen rows" crash) ──
function safeDeleteRows_(sh, startRow, numRows) {
  if (!sh || !numRows || numRows <= 0) return;
  const frozen = (typeof sh.getFrozenRows === 'function' ? sh.getFrozenRows() : 0) || 0;
  const maxRows = (typeof sh.getMaxRows === 'function' ? sh.getMaxRows() : 0) || 0;
  if (maxRows > 0 && maxRows - numRows <= frozen) {
    sh.insertRowAfter(maxRows);
  }
  sh.deleteRows(startRow, numRows);
}

// ── STRICT WRITE -> VERIFY -> REMOVE HELPER FOR SHARDED TABLES ──
function moveRowsWriteVerifyRemove_(srcSh, dstSh, matchedEntries, keyColIdx, totalCols, dstExtraColsFn, domainKey, tombstoneAction, updatedBy) {
  if (!matchedEntries.length) return { success: true, archivedCount: 0, verifiedCount: 0, archivedKeys: [] };
  const token = `ARCH_${Date.now()}`;
  const nowIso = new Date().toISOString();
  const toWrite = matchedEntries.map(e => {
    const vals = e.row.slice(0, totalCols);
    while (vals.length < totalCols) vals.push('');
    return dstExtraColsFn ? vals.concat(dstExtraColsFn(nowIso, token)) : vals;
  });
  const dstStart = dstSh.getLastRow() + 1;
  dstSh.getRange(dstStart, 1, toWrite.length, toWrite[0].length).setValues(toWrite);
  SpreadsheetApp.flush();

  // VERIFY written keys exist in destination BEFORE deleting anything from source
  const verifyKeys = dstSh.getRange(dstStart, keyColIdx + 1, toWrite.length, 1).getValues();
  const seen = {};
  for (let i = 0; i < verifyKeys.length; i++) seen[String(verifyKeys[i][0] || '').trim()] = true;
  const missing = matchedEntries.filter(e => !seen[String(e.row[keyColIdx] || '').trim()]);
  if (missing.length > 0) {
    return { success: false, error: `ARCHIVE_VERIFY_FAILED: ${missing.length} row(s) missing in archive. Active untouched.` };
  }

  const keys = matchedEntries.map(e => String(e.row[keyColIdx] || '').trim()).filter(Boolean);
  if (domainKey) appendTombstonesV3_(domainKey, keys, tombstoneAction || 'ARCHIVED', updatedBy, token);
  const rowNums = matchedEntries.map(e => e.sheetRow).sort((a, b) => a - b);
  const blocks = [];
  let start = rowNums[0], len = 1;
  for (let i = 1; i < rowNums.length; i++) {
    if (rowNums[i] === start + len) len++;
    else { blocks.push([start, len]); start = rowNums[i]; len = 1; }
  }
  blocks.push([start, len]);
  for (let b = blocks.length - 1; b >= 0; b--) safeDeleteRows_(srcSh, blocks[b][0], blocks[b][1]);
  SpreadsheetApp.flush();
  return { success: true, archivedCount: matchedEntries.length, verifiedCount: matchedEntries.length, archivedKeys: keys, watermark: nowIso };
}

// ── v3 GET DISPATCHER ──
function handleShardedV3Get_(action, p) {
  if (action === 'proxyTeda') {
    const targetUrl = String(p.url || '').trim();
    if (!targetUrl || targetUrl.indexOf('ajaolz.com') === -1) return buildResponse({ success: false, error: 'Invalid URL' });
    const resp = UrlFetchApp.fetch(targetUrl, { muteHttpExceptions: true });
    return ContentService.createTextOutput(resp.getContentText()).setMimeType(ContentService.MimeType.TEXT);
  }
  // 1. SSJ RECEIVING ACTIVE
  if (action === 'getSsjReceivingActive' || action === 'getSsjReceiving') {
    const assembled = buildAssembledSsjVaultFromShards_(p.branch || 'KS01');
    if (!assembled) return buildResponse({ success: false, error: 'SSJ_ACTIVE not registered' });
    return buildResponse(Object.assign({ success: true, serverNow: new Date().toISOString() }, assembled));
  }

  // 2. SSJ RECEIVING ARCHIVE (on-demand paginated)
  if (action === 'getSsjReceivingArchive' || action === 'getSsjArchive') {
    const year = String(p.year || new Date().getFullYear());
    const offset = Math.max(0, parseInt(p.offset, 10) || 0);
    const limit = Math.min(200, Math.max(1, parseInt(p.limit, 10) || 50));
    const archSs = openDomainSs_(`SSJ_ARCHIVE_${year}`);
    if (!archSs) return buildResponse({ success: true, year, total: 0, offset, limit, hasMore: false, batches: [], lines: [] });
    const sSh = archSs.getSheetByName('Archived_Shipments');
    const lSh = archSs.getSheetByName('Archived_Lines');
    const batches = [];
    if (sSh && sSh.getLastRow() > 1) {
      const sRows = sSh.getRange(2, 1, sSh.getLastRow() - 1, SSJ_SHIPMENTS_HEADERS.length).getValues();
      sRows.forEach(r => batches.push({ batchId: r[0], title: r[1], branch: r[2], status: r[3], shardPeriod: r[4], createdAt: r[5], closedAt: r[8], closeReason: r[10] }));
    }
    const pageBatches = batches.slice(offset, offset + limit);
    const wanted = {};
    pageBatches.forEach(b => { wanted[String(b.batchId)] = true; });
    const lines = [];
    if (lSh && lSh.getLastRow() > 1) {
      const lRows = lSh.getRange(2, 1, lSh.getLastRow() - 1, SSJ_LINES_HEADERS.length).getValues();
      lRows.forEach(r => { if (wanted[String(r[1])]) lines.push(rowToSsjLineObj_(r)); });
    }
    return buildResponse({ success: true, year, total: batches.length, offset, limit, hasMore: offset + limit < batches.length, batches: pageBatches, lines });
  }

  // 3. RETURNS ACTIVE / ARCHIVE
  if (action === 'getReturnsActive') {
    const ss = openDomainSs_('RETURNS_ACTIVE');
    if (!ss) return buildResponse({ success: false, error: 'RETURNS_ACTIVE not registered' });
    const sh = ss.getSheetByName('Active_Returns');
    const offset = Math.max(0, parseInt(p.offset, 10) || 0);
    const limit = Math.min(500, Math.max(1, parseInt(p.limit, 10) || 200));
    const items = [];
    if (sh && sh.getLastRow() > 1) {
      const rows = sh.getRange(2, 1, sh.getLastRow() - 1, RETURNS_HEADERS.length).getValues();
      rows.forEach(r => {
        let obj = {};
        try { obj = JSON.parse(r[25] || '{}'); } catch (_) {}
        if (!obj.id) obj.id = String(r[0] || '');
        if (!obj.doNumber) obj.doNumber = String(r[2] || '');
        if (!obj.status) obj.status = String(r[10] || 'Pending');
        if (!obj.updatedAt) obj.updatedAt = String(r[27] || '');
        items.push(obj);
      });
    }
    const page = items.slice(offset, offset + limit);
    return buildResponse({
      success: true, schemaVersion: PMG_SCHEMA_VERSION, serverNow: new Date().toISOString(),
      archiveWatermark: getWatermark_('RETURNS_ACTIVE'),
      deletedIds: readTombstonesV3_('RETURNS').map(t => t.key),
      total: items.length, offset, limit, hasMore: offset + limit < items.length, items: page
    });
  }

  if (action === 'getReturnsArchive') {
    const year = String(p.year || new Date().getFullYear());
    const offset = Math.max(0, parseInt(p.offset, 10) || 0);
    const limit = Math.min(500, Math.max(1, parseInt(p.limit, 10) || 200));
    const ss = openDomainSs_(`RETURNS_ARCHIVE_${year}`);
    if (!ss) return buildResponse({ success: true, year, total: 0, offset, limit, hasMore: false, items: [] });
    const sh = ss.getSheetByName('Archived_Returns');
    const items = [];
    if (sh && sh.getLastRow() > 1) {
      const rows = sh.getRange(2, 1, sh.getLastRow() - 1, RETURNS_HEADERS.length).getValues();
      rows.forEach(r => {
        let obj = {};
        try { obj = JSON.parse(r[25] || '{}'); } catch (_) {}
        if (!obj.id) obj.id = String(r[0] || '');
        items.push(obj);
      });
    }
    return buildResponse({ success: true, year, total: items.length, offset, limit, hasMore: offset + limit < items.length, items: items.slice(offset, offset + limit) });
  }

  // 4. BARCODE CATALOG (streams native Drive JSON file)
  if (action === 'getBarcodeCatalog') {
    const reg = getRegistryMap_(false);
    if (!reg.BARCODE_CATALOG_FILE) return buildResponse({ success: false, error: 'Barcode catalog not registered' });
    try {
      const file = DriveApp.getFileById(reg.BARCODE_CATALOG_FILE);
      const updated = file.getLastUpdated().toISOString();
      const known = String(p.knownVersion || '').trim();
      const fileVer = `DRIVE_${file.getLastUpdated().getTime()}`;
      if (known && (known === fileVer || known === updated)) {
        return buildResponse({ success: true, upToDate: true, version: fileVer, updatedAt: updated });
      }
      const rawText = file.getBlob().getDataAsString('UTF-8');
      const parsed = JSON.parse(rawText);
      return buildResponse({ success: true, upToDate: false, version: parsed.version || fileVer, updatedAt: parsed.updatedAt || updated, catalog: parsed });
    } catch (err) {
      return buildResponse({ success: false, error: err.message });
    }
  }

  // 5. MONTHLY STOCK COUNT ACTIVE / ARCHIVE (SystemQty ALWAYS visible / NOT blinded!)
  if (action === 'getStockCountActive') {
    const year = String(p.year || new Date().getFullYear());
    const ss = openDomainSs_(`STOCK_COUNT_${year}`) || openDomainSs_('STOCK_COUNT_2026');
    if (!ss) return buildResponse({ success: false, error: 'STOCK_COUNT sheet not registered' });
    const cSh = ss.getSheetByName('Count_Cycles');
    const lSh = ss.getSheetByName('Active_Cycle');
    let activeCycle = null;
    if (cSh && cSh.getLastRow() > 1) {
      const cRows = cSh.getRange(2, 1, cSh.getLastRow() - 1, STOCK_COUNT_CYCLE_HEADERS.length).getValues();
      for (let i = cRows.length - 1; i >= 0; i--) {
        if (String(cRows[i][4] || 'OPEN').toUpperCase() === 'OPEN') {
          const r = cRows[i];
          activeCycle = { cycleId: r[0], title: r[1], branch: r[2], monthPeriod: r[3], status: r[4], createdAt: r[5], createdBy: r[6], totalSkus: Number(r[9]) || 0, countedSkus: Number(r[10]) || 0, varianceSkus: Number(r[11]) || 0 };
          break;
        }
      }
    }
    const items = [];
    if (activeCycle && lSh && lSh.getLastRow() > 1) {
      const lRows = lSh.getRange(2, 1, lSh.getLastRow() - 1, STOCK_COUNT_LINE_HEADERS.length).getValues();
      for (let i = 0; i < lRows.length; i++) {
        const r = lRows[i];
        if (String(r[1]) !== String(activeCycle.cycleId)) continue;
        items.push({
          lineId: String(r[0]), cycleId: String(r[1]), itemCode: String(r[2]), baseCode: String(r[3]),
          itemName: String(r[4]), uom: String(r[5]), systemQty: Number(r[6]) || 0,
          ohQty: r[7] === '' || r[7] === null ? '' : Number(r[7]),
          variance: r[8] === '' || r[8] === null ? '' : Number(r[8]),
          locationBreakdown: (() => { try { return JSON.parse(r[9] || '[]'); } catch (_) { return []; } })(),
          countedBy: String(r[10] || ''), countedAt: String(r[11] || ''), remarks: String(r[12] || ''),
          managerReviewedBy: String(r[13] || ''), managerReviewedAt: String(r[14] || ''),
          status: String(r[15] || 'PENDING'), updatedAt: String(r[16] || '')
        });
      }
    }
    return buildResponse({ success: true, schemaVersion: PMG_SCHEMA_VERSION, blinded: false, serverNow: new Date().toISOString(), archiveWatermark: getWatermark_('STOCK_COUNT'), cycle: activeCycle, items });
  }

  if (action === 'getStockCountArchive') {
    const year = String(p.year || new Date().getFullYear());
    const ss = openDomainSs_(`STOCK_COUNT_ARCHIVE_${year}`) || openDomainSs_('STOCK_COUNT_ARCHIVE_2026');
    if (!ss) return buildResponse({ success: true, year, items: [] });
    const sh = ss.getSheetByName('Archived_Cycle_Lines');
    const items = [];
    if (sh && sh.getLastRow() > 1) {
      const rows = sh.getRange(2, 1, sh.getLastRow() - 1, STOCK_COUNT_LINE_HEADERS.length).getValues();
      rows.forEach(r => items.push({ lineId: r[0], cycleId: r[1], itemCode: r[2], itemName: r[4], uom: r[5], systemQty: Number(r[6]) || 0, ohQty: r[7], variance: r[8], countedBy: r[10], remarks: r[12], status: r[15] }));
    }
    return buildResponse({ success: true, year, total: items.length, items });
  }

  return null;
}

// ── v3 POST DISPATCHER ──
function handleShardedV3Post_(action, payload, nowIso, updatedBy) {
  // 1. SSJ RECEIVING MUTATIONS (require clientVersion >= 105!)
  if (['ingestSsjShipment', 'upsertSsjLine', 'removeSsjInvoice', 'closeAndArchiveSsjShipment', 'resolveSsjHqIssue'].indexOf(action) !== -1) {
    const verErr = requireClientVersion_(payload);
    if (verErr) return verErr;
    const ss = openDomainSs_('SSJ_ACTIVE');
    if (!ss) return buildResponse({ success: false, error: 'SSJ_ACTIVE not registered' });

    if (action === 'ingestSsjShipment') {
      const batch = payload.batch || {};
      const batchId = String(batch.batchId || payload.batchId || `KS01_SHIP_${Date.now()}`).trim();
      const items = Array.isArray(batch.items) ? batch.items : (Array.isArray(payload.items) ? payload.items : []);
      const shardPeriod = deriveShardPeriod_(items[0]?.invoiceDate || batch.createdAt);
      const shipSh = getOrCreateSheetTab_(ss, 'Active_Shipments', SSJ_SHIPMENTS_HEADERS);
      const lineSh = getOrCreateSheetTab_(ss, 'Active_Lines', SSJ_LINES_HEADERS);

      // Upsert shipment header
      const shipRow = [
        batchId, String(batch.title || ''), String(batch.branch || 'Kota Sentosa'), String(batch.status || 'OPEN').toUpperCase(),
        shardPeriod, String(batch.createdAt || nowIso), nowIso, String(batch.createdBy || updatedBy),
        String(batch.closedAt || ''), String(batch.closedBy || ''), String(batch.closeReason || ''),
        String(batch.reopenedAt || ''), String(batch.reopenedBy || ''),
        String(batch.hqReportExportedAt || ''), String(batch.hqReportExportedBy || ''),
        JSON.stringify(batch.invoices || []), JSON.stringify(batch.deletedInvoices || {})
      ];
      let foundShip = 0;
      if (shipSh.getLastRow() > 1) {
        const ids = shipSh.getRange(2, 1, shipSh.getLastRow() - 1, 1).getValues();
        for (let i = 0; i < ids.length; i++) {
          if (String(ids[i][0] || '').trim() === batchId) { foundShip = i + 2; break; }
        }
      }
      if (foundShip) shipSh.getRange(foundShip, 1, 1, SSJ_SHIPMENTS_HEADERS.length).setValues([shipRow]);
      else shipSh.appendRow(shipRow);

      // Write lines into Active_Lines (deduped by LineId) AND monthly shard PMG_DB_SSJ_Invoices_YYYY_MM
      const existingLineIds = {};
      if (lineSh.getLastRow() > 1) {
        const lIds = lineSh.getRange(2, 1, lineSh.getLastRow() - 1, 1).getValues();
        for (let i = 0; i < lIds.length; i++) existingLineIds[String(lIds[i][0] || '').trim()] = i + 2;
      }
      const newRows = [];
      items.forEach(it => {
        if (!it || !it.lineId) return;
        const row = ssjLineObjToRow_(it, batchId, nowIso);
        const existingRow = existingLineIds[String(it.lineId).trim()];
        if (existingRow) lineSh.getRange(existingRow, 1, 1, SSJ_LINES_HEADERS.length).setValues([row]);
        else newRows.push(row);
      });
      if (newRows.length > 0) lineSh.getRange(lineSh.getLastRow() + 1, 1, newRows.length, SSJ_LINES_HEADERS.length).setValues(newRows);

      // Mirror into monthly shard (auto-created if new month!)
      if (items.length > 0) {
        const shardSs = getOrCreateMonthlySsjShard_(shardPeriod);
        const shardSh = getOrCreateSheetTab_(shardSs, 'Invoice_Lines', SSJ_LINES_HEADERS);
        const shardRows = items.filter(x => x && x.lineId).map(it => ssjLineObjToRow_(it, batchId, nowIso));
        if (shardRows.length) shardSh.getRange(shardSh.getLastRow() + 1, 1, shardRows.length, SSJ_LINES_HEADERS.length).setValues(shardRows);
      }
      SpreadsheetApp.flush();
      return buildResponse({ success: true, shardedV3: true, batchId, shardPeriod, lineCount: items.length, serverNow: nowIso });
    }

    if (action === 'upsertSsjLine') {
      const it = payload.line || payload;
      const lineId = String(it.lineId || '').trim();
      if (!lineId) return buildResponse({ success: false, error: 'Missing lineId' });
      const lineSh = getOrCreateSheetTab_(ss, 'Active_Lines', SSJ_LINES_HEADERS);
      const last = lineSh.getLastRow();
      let targetRow = 0;
      if (last > 1) {
        const ids = lineSh.getRange(2, 1, last - 1, 1).getValues();
        for (let i = 0; i < ids.length; i++) {
          if (String(ids[i][0] || '').trim() === lineId) { targetRow = i + 2; break; }
        }
      }
      const nextRow = ssjLineObjToRow_(it, it.batchId || payload.batchId, nowIso);
      if (targetRow) {
        const cur = lineSh.getRange(targetRow, 1, 1, SSJ_LINES_HEADERS.length).getValues()[0];
        const curTs = parseIsoMsV3_(cur[41]);
        const inTs = parseIsoMsV3_(it.updatedAt || nowIso);
        // Preserve strictly newer barcode toggle timestamp independently
        const curBcTs = parseIsoMsV3_(cur[39]);
        const inBcTs = parseIsoMsV3_(it.barcodePrintUpdatedAt);
        if (curTs > inTs) {
          for (let c = 0; c <= 34; c++) nextRow[c] = cur[c];
          nextRow[41] = cur[41];
        }
        if (curBcTs > inBcTs) {
          for (let c = 35; c <= 39; c++) nextRow[c] = cur[c];
        }
        lineSh.getRange(targetRow, 1, 1, SSJ_LINES_HEADERS.length).setValues([nextRow]);
      } else {
        lineSh.appendRow(nextRow);
      }

      // Sync Barcode_Print_Queue when barcode toggle fields are provided
      if (it.barcodePrintEnabled !== undefined) {
        const qSh = getOrCreateSheetTab_(ss, 'Barcode_Print_Queue', BARCODE_QUEUE_HEADERS);
        const qLast = qSh.getLastRow();
        let qRow = 0;
        if (qLast > 1) {
          const qLineIds = qSh.getRange(2, 4, qLast - 1, 1).getValues();
          for (let i = 0; i < qLineIds.length; i++) {
            if (String(qLineIds[i][0] || '').trim() === lineId) { qRow = i + 2; break; }
          }
        }
        if (it.barcodePrintEnabled) {
          const codeWithUom = String(it.barcodePrintUom || it.itemCode || '').trim();
          const baseCode = codeWithUom.split(/\s*[-–—]\s*/)[0].trim();
          const uomOnly = codeWithUom.includes('-') ? codeWithUom.split(/\s*[-–—]\s*/).slice(1).join('-').trim() : (it.uom || '');
          const qVals = [`Q_${lineId}`, String(nextRow[1]), String(nextRow[2]), lineId, codeWithUom, baseCode, uomOnly, (it.barcodePrintQty === '' || it.barcodePrintQty === null || it.barcodePrintQty === undefined) ? '' : Number(it.barcodePrintQty), String(nextRow[9]), String(it.barcodePrintToggledBy || updatedBy), nowIso, '', 'PENDING'];
          if (qRow) qSh.getRange(qRow, 1, 1, BARCODE_QUEUE_HEADERS.length).setValues([qVals]);
          else qSh.appendRow(qVals);
        } else if (qRow) {
          qSh.deleteRow(qRow);
        }
      }

      // Sync Open_HQ_Issues for NOT_TALLY lines
      if (String(nextRow[16] || '').toUpperCase() === 'NOT_TALLY' && !nextRow[31]) {
        const hqSh = getOrCreateSheetTab_(ss, 'Open_HQ_Issues', HQ_ISSUES_HEADERS);
        const hqLast = hqSh.getLastRow();
        let hqRow = 0;
        if (hqLast > 1) {
          const hIds = hqSh.getRange(2, 1, hqLast - 1, 1).getValues();
          for (let i = 0; i < hIds.length; i++) { if (String(hIds[i][0]) === lineId) { hqRow = i + 2; break; } }
        }
        const hVals = [lineId, nextRow[1], nextRow[2], nextRow[3], nextRow[7], nextRow[9], nextRow[10], nextRow[18], nextRow[24], nextRow[25], 'OPEN', '', '', '', nowIso];
        if (hqRow) hqSh.getRange(hqRow, 1, 1, HQ_ISSUES_HEADERS.length).setValues([hVals]);
        else hqSh.appendRow(hVals);
      }

      SpreadsheetApp.flush();
      return buildResponse({ success: true, lineId, serverNow: nowIso });
    }

    if (action === 'closeAndArchiveSsjShipment') {
      const batchId = String(payload.batchId || '').trim();
      if (!batchId) return buildResponse({ success: false, error: 'Missing batchId' });
      const year = String(new Date().getFullYear());
      const archSs = openDomainSs_(`SSJ_ARCHIVE_${year}`) || openDomainSs_('SSJ_ARCHIVE_2026');
      if (!archSs) return buildResponse({ success: false, error: 'SSJ_ARCHIVE not registered' });
      const shipSh = ss.getSheetByName('Active_Shipments');
      const lineSh = ss.getSheetByName('Active_Lines');
      const archShipSh = getOrCreateSheetTab_(archSs, 'Archived_Shipments', SSJ_SHIPMENTS_HEADERS);
      const archLineSh = getOrCreateSheetTab_(archSs, 'Archived_Lines', SSJ_LINES_HEADERS);

      const sMatches = [];
      if (shipSh && shipSh.getLastRow() > 1) {
        const sRows = shipSh.getRange(2, 1, shipSh.getLastRow() - 1, SSJ_SHIPMENTS_HEADERS.length).getValues();
        for (let i = 0; i < sRows.length; i++) {
          if (String(sRows[i][0] || '').trim() === batchId) {
            const copy = sRows[i].slice();
            copy[3] = 'CLOSED'; copy[6] = nowIso; copy[8] = nowIso; copy[9] = updatedBy; copy[10] = payload.closeReason || 'MANUAL_CLOSE';
            sMatches.push({ sheetRow: i + 2, row: copy });
          }
        }
      }
      const lMatches = [];
      if (lineSh && lineSh.getLastRow() > 1) {
        const lRows = lineSh.getRange(2, 1, lineSh.getLastRow() - 1, SSJ_LINES_HEADERS.length).getValues();
        for (let i = 0; i < lRows.length; i++) {
          if (String(lRows[i][1] || '').trim() === batchId) lMatches.push({ sheetRow: i + 2, row: lRows[i] });
        }
      }
      const lineRes = moveRowsWriteVerifyRemove_(lineSh, archLineSh, lMatches, 0, SSJ_LINES_HEADERS.length, null, null, null, updatedBy);
      if (!lineRes.success) return buildResponse(lineRes);
      const shipRes = moveRowsWriteVerifyRemove_(shipSh, archShipSh, sMatches, 0, SSJ_SHIPMENTS_HEADERS.length, null, 'SSJ_RECEIVING', 'ARCHIVED', updatedBy);
      if (!shipRes.success) return buildResponse(shipRes);
      recordWatermark_('SSJ_ACTIVE', nowIso, lMatches.length, updatedBy);
      return buildResponse({ success: true, batchId, archivedLines: lineRes.archivedCount, archivedShipments: shipRes.archivedCount, archiveWatermark: nowIso });
    }

    if (action === 'removeSsjInvoice') {
      const batchId = String(payload.batchId || '').trim();
      const invoiceNo = String(payload.invoiceNo || '').trim();
      const lineSh = ss.getSheetByName('Active_Lines');
      if (lineSh && lineSh.getLastRow() > 1) {
        const rows = lineSh.getRange(2, 1, lineSh.getLastRow() - 1, 3).getValues();
        for (let i = rows.length - 1; i >= 0; i--) {
          if (String(rows[i][1]) === batchId && String(rows[i][2]) === invoiceNo) lineSh.deleteRow(i + 2);
        }
      }
      appendTombstonesV3_('SSJ_RECEIVING', [`${batchId}|INV:${invoiceNo}`], 'DELETED', updatedBy, 'Removed invoice');
      SpreadsheetApp.flush();
      return buildResponse({ success: true, batchId, invoiceNo, serverNow: nowIso });
    }

    if (action === 'resolveSsjHqIssue') {
      const lineId = String(payload.lineId || '').trim();
      const hqSh = ss.getSheetByName('Open_HQ_Issues');
      if (hqSh && hqSh.getLastRow() > 1) {
        const ids = hqSh.getRange(2, 1, hqSh.getLastRow() - 1, 1).getValues();
        for (let i = 0; i < ids.length; i++) {
          if (String(ids[i][0]) === lineId) {
            hqSh.getRange(i + 2, 11, 1, 5).setValues([['RESOLVED', nowIso, updatedBy, String(payload.note || ''), nowIso]]);
            break;
          }
        }
      }
      SpreadsheetApp.flush();
      return buildResponse({ success: true, lineId, serverNow: nowIso });
    }
  }

  // 2. RETURNS/CN DELTA & ARCHIVE
  if (action === 'saveReturnsDelta') {
    const ss = openDomainSs_('RETURNS_ACTIVE');
    if (!ss) return buildResponse({ success: false, error: 'RETURNS_ACTIVE not registered' });
    const sh = getOrCreateSheetTab_(ss, 'Active_Returns', RETURNS_HEADERS);
    const items = Array.isArray(payload.items) ? payload.items : (payload.record ? [payload.record] : []);
    const delIds = Array.isArray(payload.deletedIds) ? payload.deletedIds : [];
    const existing = {};
    if (sh.getLastRow() > 1) {
      const ids = sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues();
      for (let i = 0; i < ids.length; i++) existing[String(ids[i][0] || '').trim()] = i + 2;
    }
    items.forEach(raw => {
      const it = stripPdpaFields_(raw);
      if (!it || !it.id) return;
      const row = [
        String(it.id), String(it.branch || 'Kota Sentosa'), String(it.doNumber || ''), String(it.date || ''), String(it.recordType || ''),
        String(it.supplier || ''), String(it.destCompany || ''), String(it.destAttn || ''), String(it.destPhone || ''), Number(it.totalCartons) || 0,
        String(it.status || 'Pending'), String(it.verifiedBy || ''), String(it.pickupBy || ''), String(it.pickupDate || ''),
        String(it.cnNumber || ''), String(it.cnAmount || ''), String(it.cnDate || ''), it.xilnexKeyed ? 'TRUE' : 'FALSE',
        String(it.xilnexKeyedDate || ''), String(it.xilnexKeyedBy || ''), String(it.transferReceivedBy || ''), String(it.transferReceivedAt || ''),
        String(it.signedProofBlobId || ''), String(it.remarks || ''), JSON.stringify(it.items || []), JSON.stringify(it),
        String(it.createdAt || nowIso), String(it.updatedAt || nowIso)
      ];
      if (existing[it.id]) sh.getRange(existing[it.id], 1, 1, RETURNS_HEADERS.length).setValues([row]);
      else sh.appendRow(row);
    });
    if (delIds.length) {
      appendTombstonesV3_('RETURNS', delIds, 'DELETED', updatedBy, 'User deleted return');
      const delSet = {}; delIds.forEach(d => { delSet[String(d)] = true; });
      if (sh.getLastRow() > 1) {
        const ids = sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues();
        for (let i = ids.length - 1; i >= 0; i--) { if (delSet[String(ids[i][0])]) sh.deleteRow(i + 2); }
      }
    }
    SpreadsheetApp.flush();
    return buildResponse({ success: true, saved: items.length, deleted: delIds.length, serverNow: nowIso });
  }

  if (action === 'archiveCompletedReturns') {
    const ss = openDomainSs_('RETURNS_ACTIVE');
    const archSs = openDomainSs_(`RETURNS_ARCHIVE_${new Date().getFullYear()}`) || openDomainSs_('RETURNS_ARCHIVE_2026');
    if (!ss || !archSs) return buildResponse({ success: false, error: 'Returns sheets not registered' });
    const srcSh = ss.getSheetByName('Active_Returns');
    const dstSh = getOrCreateSheetTab_(archSs, 'Archived_Returns', RETURNS_HEADERS);
    const eligible = [];
    if (srcSh && srcSh.getLastRow() > 1) {
      const rows = srcSh.getRange(2, 1, srcSh.getLastRow() - 1, RETURNS_HEADERS.length).getValues();
      for (let i = 0; i < rows.length; i++) {
        const st = String(rows[i][10] || '').toUpperCase();
        if (st === 'COMPLETED' || st === 'CN RECEIVED' || st === 'ARCHIVED' || st === 'CLOSED') {
          eligible.push({ sheetRow: i + 2, row: rows[i] });
        }
      }
    }
    const res = moveRowsWriteVerifyRemove_(srcSh, dstSh, eligible.slice(0, 200), 0, RETURNS_HEADERS.length, null, 'RETURNS', 'ARCHIVED', updatedBy);
    if (res.success && res.archivedCount > 0) recordWatermark_('RETURNS_ACTIVE', nowIso, res.archivedCount, updatedBy);
    return buildResponse(res);
  }

  // 3. BARCODE CATALOG SAVE (updates Drive JSON in-place)
  if (action === 'saveBarcodeCatalog') {
    const reg = getRegistryMap_(false);
    const cat = payload.catalog;
    if (!cat) return buildResponse({ success: false, error: 'Missing catalog payload' });
    const content = typeof cat === 'string' ? cat : JSON.stringify(cat);
    if (reg.BARCODE_CATALOG_FILE) {
      const file = DriveApp.getFileById(reg.BARCODE_CATALOG_FILE);
      file.setContent(content);
      return buildResponse({ success: true, fileId: file.getId(), version: payload.version || nowIso, updatedAt: nowIso });
    }
    const folder = DriveApp.getFolderById(reg.SYSTEM_FOLDER);
    const created = folder.createFile('PMG_DB_Barcode_Catalog.json', content, 'application/json');
    registerResource_('BARCODE_CATALOG_FILE', 'DRIVE_FILE', created.getId(), 'PMG_DB_Barcode_Catalog.json', 'CURRENT', 'Master barcode catalog JSON');
    return buildResponse({ success: true, fileId: created.getId(), version: payload.version || nowIso, updatedAt: nowIso });
  }

  // 4. MONTHLY STOCK COUNT MUTATIONS
  if (action === 'publishStockCountCycle') {
    const ss = openDomainSs_(`STOCK_COUNT_${new Date().getFullYear()}`) || openDomainSs_('STOCK_COUNT_2026');
    if (!ss) return buildResponse({ success: false, error: 'STOCK_COUNT sheet not registered' });
    const cSh = getOrCreateSheetTab_(ss, 'Count_Cycles', STOCK_COUNT_CYCLE_HEADERS);
    const lSh = getOrCreateSheetTab_(ss, 'Active_Cycle', STOCK_COUNT_LINE_HEADERS);
    const cycleId = String(payload.cycleId || `SC_${new Date().toISOString().slice(0, 7).replace('-', '_')}_${Date.now()}`);
    const items = Array.isArray(payload.items) ? payload.items : [];
    // Mark any prior OPEN cycle rows as CLOSED so superseded cycles can never resurrect
    if (cSh.getLastRow() > 1) {
      const cRows = cSh.getRange(2, 1, cSh.getLastRow() - 1, 5).getValues();
      for (let i = 0; i < cRows.length; i++) {
        if (String(cRows[i][4] || '').toUpperCase() === 'OPEN') {
          cSh.getRange(i + 2, 5).setValue('CLOSED');
          cSh.getRange(i + 2, 8).setValue(nowIso);
          cSh.getRange(i + 2, 9).setValue(`${updatedBy} (Superseded)`);
        }
      }
    }
    // Clear previous open cycle lines safely (prevents "Cannot delete all non-frozen rows")
    if (lSh.getLastRow() > 1) safeDeleteRows_(lSh, 2, lSh.getLastRow() - 1);
    const rows = items.map((it, idx) => [
      String(it.lineId || `${cycleId}_L${idx + 1}`), cycleId, String(it.itemCode || ''),
      String(it.baseCode || String(it.itemCode || '').split(/\s*[-–—]\s*/)[0].trim()),
      String(it.itemName || it.itemDescription || ''), String(it.uom || ''),
      Number(it.systemQty) || 0, '', '', '[]', '', '', '', '', '', 'PENDING', nowIso
    ]);
    if (rows.length) lSh.getRange(2, 1, rows.length, STOCK_COUNT_LINE_HEADERS.length).setValues(rows);
    cSh.appendRow([cycleId, String(payload.title || 'Monthly Stock Check'), String(payload.branch || 'Kota Sentosa'), String(payload.monthPeriod || ''), 'OPEN', nowIso, updatedBy, '', '', rows.length, 0, 0]);
    SpreadsheetApp.flush();
    return buildResponse({ success: true, cycleId, totalSkus: rows.length, serverNow: nowIso });
  }

  if (action === 'upsertStockCountLine' || action === 'saveStockCountRemarks') {
    const ss = openDomainSs_(`STOCK_COUNT_${new Date().getFullYear()}`) || openDomainSs_('STOCK_COUNT_2026');
    if (!ss) return buildResponse({ success: false, error: 'STOCK_COUNT sheet not registered' });
    const lSh = getOrCreateSheetTab_(ss, 'Active_Cycle', STOCK_COUNT_LINE_HEADERS);
    const lineId = String(payload.lineId || '').trim();
    if (!lineId || lSh.getLastRow() <= 1) return buildResponse({ success: false, error: 'Line not found' });
    const ids = lSh.getRange(2, 1, lSh.getLastRow() - 1, 1).getValues();
    let targetRow = 0;
    for (let i = 0; i < ids.length; i++) { if (String(ids[i][0]) === lineId) { targetRow = i + 2; break; } }
    if (!targetRow) return buildResponse({ success: false, error: 'LineId not found' });
    const cur = lSh.getRange(targetRow, 1, 1, STOCK_COUNT_LINE_HEADERS.length).getValues()[0];
    if (action === 'upsertStockCountLine') {
      const oh = payload.ohQty === '' || payload.ohQty === null || payload.ohQty === undefined ? '' : Number(payload.ohQty);
      const sys = Number(cur[6]) || 0;
      cur[7] = oh;
      cur[8] = oh === '' ? '' : (oh - sys);
      if (payload.locationBreakdown !== undefined) cur[9] = JSON.stringify(payload.locationBreakdown || []);
      cur[10] = String(payload.countedBy || updatedBy);
      cur[11] = nowIso;
      if (payload.remarks !== undefined) cur[12] = String(payload.remarks);
      cur[15] = oh === '' ? 'PENDING' : (oh - sys !== 0 ? 'VARIANCE' : 'TALLIED');
    } else {
      cur[12] = String(payload.remarks || '');
      cur[13] = String(payload.managerReviewedBy || updatedBy);
      cur[14] = nowIso;
    }
    cur[16] = nowIso;
    lSh.getRange(targetRow, 1, 1, STOCK_COUNT_LINE_HEADERS.length).setValues([cur]);
    SpreadsheetApp.flush();
    return buildResponse({ success: true, lineId, ohQty: cur[7], variance: cur[8], remarks: cur[12], status: cur[15], serverNow: nowIso });
  }

  if (action === 'archiveStockCountCycle') {
    const cycleId = String(payload.cycleId || '').trim();
    const isDiscard = payload.discard === true || String(payload.mode || '').toUpperCase() === 'DISCARD';
    const ss = openDomainSs_(`STOCK_COUNT_${new Date().getFullYear()}`) || openDomainSs_('STOCK_COUNT_2026');
    const archSs = openDomainSs_(`STOCK_COUNT_ARCHIVE_${new Date().getFullYear()}`) || openDomainSs_('STOCK_COUNT_ARCHIVE_2026');
    if (!ss || (!isDiscard && !archSs)) return buildResponse({ success: false, error: 'STOCK_COUNT sheets not registered' });
    const lSh = ss.getSheetByName('Active_Cycle');

    const deleteRowNumsSafe_ = (sheet, rowNums) => {
      if (!sheet || !rowNums || !rowNums.length) return;
      const sorted = rowNums.slice().sort((a, b) => a - b);
      const blocks = [];
      let start = sorted[0], len = 1;
      for (let i = 1; i < sorted.length; i++) {
        if (sorted[i] === start + len) len++;
        else { blocks.push([start, len]); start = sorted[i]; len = 1; }
      }
      blocks.push([start, len]);
      for (let b = blocks.length - 1; b >= 0; b--) safeDeleteRows_(sheet, blocks[b][0], blocks[b][1]);
    };

    const closeMatchingCycles_ = (closedByLabel) => {
      const cSh = ss.getSheetByName('Count_Cycles');
      if (cSh && cSh.getLastRow() > 1) {
        const cRows = cSh.getRange(2, 1, cSh.getLastRow() - 1, 5).getValues();
        for (let i = 0; i < cRows.length; i++) {
          const idMatch = cycleId ? String(cRows[i][0]) === cycleId : String(cRows[i][4] || '').toUpperCase() === 'OPEN';
          if (idMatch) {
            cSh.getRange(i + 2, 5).setValue('CLOSED');
            cSh.getRange(i + 2, 8).setValue(nowIso);
            cSh.getRange(i + 2, 9).setValue(closedByLabel);
          }
        }
      }
    };

    const eligible = [];
    if (lSh && lSh.getLastRow() > 1) {
      const rows = lSh.getRange(2, 1, lSh.getLastRow() - 1, STOCK_COUNT_LINE_HEADERS.length).getValues();
      for (let i = 0; i < rows.length; i++) {
        if (!cycleId || String(rows[i][1]) === cycleId) eligible.push({ sheetRow: i + 2, row: rows[i] });
      }
    }

    if (isDiscard) {
      deleteRowNumsSafe_(lSh, eligible.map(e => e.sheetRow));
      appendTombstonesV3_('STOCK_COUNT', [cycleId || 'ALL_OPEN'], 'DISCARDED', updatedBy, `DISCARD_${Date.now()}`);
      closeMatchingCycles_(`${updatedBy} (Discarded)`);
      SpreadsheetApp.flush();
      recordWatermark_('STOCK_COUNT', nowIso, eligible.length, updatedBy);
      return buildResponse({ success: true, discarded: true, removedCount: eligible.length, archivedCount: 0, cycleId, watermark: nowIso });
    }

    const dstSh = getOrCreateSheetTab_(archSs, 'Archived_Cycle_Lines', STOCK_COUNT_LINE_HEADERS);
    const existingArchivedIds = {};
    if (dstSh && dstSh.getLastRow() > 1) {
      const archIds = dstSh.getRange(2, 1, dstSh.getLastRow() - 1, 1).getValues();
      for (let i = 0; i < archIds.length; i++) {
        const lid = String(archIds[i][0] || '').trim();
        if (lid) existingArchivedIds[lid] = true;
      }
    }

    const toCopy = [];
    const alreadyArchivedIds = {};
    let alreadyArchivedCount = 0;
    for (let i = 0; i < eligible.length; i++) {
      const lid = String(eligible[i].row[0] || '').trim();
      if (lid && existingArchivedIds[lid]) {
        alreadyArchivedIds[lid] = true;
        alreadyArchivedCount++;
      } else {
        toCopy.push(eligible[i]);
      }
    }

    let res = { success: true, archivedCount: 0, verifiedCount: 0, archivedKeys: [], watermark: nowIso };
    if (toCopy.length > 0) {
      res = moveRowsWriteVerifyRemove_(lSh, dstSh, toCopy, 0, STOCK_COUNT_LINE_HEADERS.length, null, 'STOCK_COUNT', 'ARCHIVED', updatedBy);
      if (!res.success) return buildResponse(res);
    }

    // Safely remove rows whose LineIds were already verified inside Archived_Cycle_Lines (re-read to avoid row shift drift)
    if (alreadyArchivedCount > 0 && lSh && lSh.getLastRow() > 1) {
      const remRows = lSh.getRange(2, 1, lSh.getLastRow() - 1, 2).getValues();
      const toRemoveRows = [];
      for (let i = 0; i < remRows.length; i++) {
        const lid = String(remRows[i][0] || '').trim();
        const cid = String(remRows[i][1] || '');
        if ((!cycleId || cid === cycleId) && alreadyArchivedIds[lid]) toRemoveRows.push(i + 2);
      }
      deleteRowNumsSafe_(lSh, toRemoveRows);
    }

    closeMatchingCycles_(updatedBy);
    SpreadsheetApp.flush();
    recordWatermark_('STOCK_COUNT', nowIso, eligible.length, updatedBy);
    return buildResponse({
      success: true,
      archivedCount: eligible.length,
      newlyArchivedCount: toCopy.length,
      deduplicatedCount: alreadyArchivedCount,
      cycleId,
      watermark: res.watermark || nowIso
    });
  }

  return null;
}

// ── v105b: VAULT_INDEX, EDITS_DELTA, RETURNS_ACTIVE & BRANCH NAME MATCHING HELPERS ──
const VAULT_INDEX_HEADERS = ['VaultKey', 'Module', 'BlobFileId', 'Version', 'UpdatedAt', 'UpdatedBy', 'MetaJson'];

function isPerfPromoVaultKey_(key) {
  const k = String(key || '').trim().toUpperCase();
  if (!k) return false;
  if (k === 'KS01_PERF_META' || k === 'KS01_PERF_ACTION_PLANS') return true;
  return /^(PMG_PROMO_|PMG_INVENTORY_|PMG_OPS_MISC_|PMG_FY2027_|PMG_EXPIRY_EDITS_VAULT_|PMG_RETURNS_VAULT_)/.test(k);
}

function inferVaultModule_(key) {
  const k = String(key || '').trim().toUpperCase();
  if (k.indexOf('_PERF_') !== -1) return 'performance';
  if (k.indexOf('PMG_PROMO_') === 0) return 'promo';
  if (k.indexOf('PMG_INVENTORY_') === 0) return 'inventory';
  if (k.indexOf('PMG_OPS_MISC_') === 0) return 'ops_misc';
  if (k.indexOf('PMG_FY2027_') === 0) return 'fy2027_kpi';
  if (k.indexOf('PMG_EXPIRY_EDITS_VAULT_') === 0) return 'expiry_edits';
  if (k.indexOf('PMG_RETURNS_VAULT_') === 0) return 'returns';
  return 'ops';
}

function readPerfPromoVaultRow_(vaultKey) {
  const target = String(vaultKey || '').trim().toLowerCase();
  if (!target) return null;
  const ss = openDomainSs_('PERF_PROMO_ACTIVE');
  if (!ss) return null;
  const sh = ss.getSheetByName('Vault_Index');
  if (!sh || sh.getLastRow() <= 1) return null;
  const rows = sh.getRange(2, 1, sh.getLastRow() - 1, VAULT_INDEX_HEADERS.length).getValues();
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (String(r[0] || '').trim().toLowerCase() === target) {
      let parsed = null;
      const rawJson = String(r[6] || '').trim();
      if (rawJson) {
        try { parsed = JSON.parse(rawJson); } catch (_) { parsed = null; }
      }
      const rawTs = r[4];
      const tsStr = rawTs ? (rawTs instanceof Date ? rawTs.toISOString() : String(rawTs)) : '';
      return {
        vaultKey: String(r[0] || '').trim(),
        module: String(r[1] || '').trim(),
        blobFileId: String(r[2] || '').trim(),
        version: String(r[3] || '1.0').trim(),
        lastUpdated: tsStr,
        updatedBy: String(r[5] || 'Staff').trim(),
        data: parsed
      };
    }
  }
  return null;
}

function writePerfPromoVaultRow_(vaultKey, dataObj, updatedBy, timestampIso) {
  const key = String(vaultKey || '').trim();
  const ss = openDomainSs_('PERF_PROMO_ACTIVE');
  if (!ss || !key) return false;
  const sh = getOrCreateSheetTab_(ss, 'Vault_Index', VAULT_INDEX_HEADERS);
  const nowIso = timestampIso || new Date().toISOString();
  const blobId = (dataObj && typeof dataObj === 'object' && !Array.isArray(dataObj))
    ? String(dataObj.driveFileId || dataObj.blobFileId || '')
    : '';
  const version = (dataObj && typeof dataObj === 'object' && !Array.isArray(dataObj) && dataObj.version)
    ? String(dataObj.version)
    : '1.0';
  const rowVals = [key, inferVaultModule_(key), blobId, version, nowIso, String(updatedBy || 'Staff'), JSON.stringify(dataObj)];
  const last = sh.getLastRow();
  if (last > 1) {
    const keys = sh.getRange(2, 1, last - 1, 1).getValues();
    for (let i = 0; i < keys.length; i++) {
      if (String(keys[i][0] || '').trim().toLowerCase() === key.toLowerCase()) {
        if (!blobId) {
          const prevBlob = String(sh.getRange(i + 2, 3).getValue() || '').trim();
          if (prevBlob) rowVals[2] = prevBlob;
        }
        sh.getRange(i + 2, 1, 1, VAULT_INDEX_HEADERS.length).setValues([rowVals]);
        return true;
      }
    }
  }
  sh.appendRow(rowVals);
  return true;
}

function formatExpiryDmy_(val) {
  if (!val) return '';
  if (val instanceof Date && !isNaN(val.getTime())) {
    try {
      if (typeof Utilities !== 'undefined' && Utilities.formatDate) {
        const tz = (typeof Session !== 'undefined' && Session.getScriptTimeZone) ? (Session.getScriptTimeZone() || 'Asia/Kuala_Lumpur') : 'Asia/Kuala_Lumpur';
        return Utilities.formatDate(val, tz, 'dd/MM/yyyy');
      }
    } catch (_) {}
    const d = ('0' + val.getDate()).slice(-2);
    const m = ('0' + (val.getMonth() + 1)).slice(-2);
    return d + '/' + m + '/' + val.getFullYear();
  }
  const s = String(val).trim();
  const iso = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (iso) return ('0' + iso[3]).slice(-2) + '/' + ('0' + iso[2]).slice(-2) + '/' + iso[1];
  const dmy = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (dmy) return ('0' + dmy[1]).slice(-2) + '/' + ('0' + dmy[2]).slice(-2) + '/' + dmy[3];
  return s;
}

function assembleExpiryEditsVaultFromShard_() {
  const ss = openDomainSs_('EXPIRY_ACTIVE');
  if (!ss) return null;
  let masterPublishedAt = '';
  try {
    const metaSh = ss.getSheetByName('Edits_Meta');
    if (metaSh && metaSh.getLastRow() > 1) {
      const mRows = metaSh.getRange(2, 1, metaSh.getLastRow() - 1, 2).getValues();
      for (let m = 0; m < mRows.length; m++) {
        if (String(mRows[m][0] || '').trim() === 'masterPublishedAt') {
          let mv = mRows[m][1];
          try { mv = JSON.parse(String(mv)); } catch (_) {}
          masterPublishedAt = mv ? String(mv).trim() : '';
          break;
        }
      }
    }
  } catch (_) {}
  const sh = ss.getSheetByName('Edits_Delta');
  if (!sh || sh.getLastRow() <= 1) return { version: '1.0', lastUpdated: '', masterPublishedAt: masterPublishedAt, edits: {} };
  const rows = sh.getRange(2, 1, sh.getLastRow() - 1, 12).getValues();
  const edits = {};
  let maxTs = '';
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const itemKey = String(r[0] || '').trim();
    if (!itemKey) continue;
    const planTs = r[6] ? (r[6] instanceof Date ? r[6].toISOString() : String(r[6])) : '';
    const lastTs = r[11] ? (r[11] instanceof Date ? r[11].toISOString() : String(r[11])) : '';
    if (planTs && planTs > maxTs) maxTs = planTs;
    if (lastTs && lastTs > maxTs) maxTs = lastTs;
    edits[itemKey] = {
      itemKey: itemKey,
      branch: String(r[1] || 'Kota Sentosa').trim(),
      itemCode: String(r[2] || '').trim(),
      batchNumber: String(r[3] || '').trim(),
      expiryDate: formatExpiryDmy_(r[4]),
      actionPlan: String(r[5] || '').trim(),
      actionPlanUpdatedAt: planTs,
      offeredPrice: r[7] !== '' && r[7] !== null && r[7] !== undefined ? r[7] : '',
      quantity: r[8] !== '' && r[8] !== null && r[8] !== undefined ? Number(r[8]) : null,
      status: String(r[9] || 'Active').trim(),
      cleared: String(r[10] || '').toUpperCase() === 'TRUE',
      lastUpdated: lastTs || planTs
    };
  }
  return { version: '1.0', lastUpdated: maxTs || new Date().toISOString(), masterPublishedAt: masterPublishedAt, edits: edits };
}

function assembleReturnsVaultFromShard_(vaultKey) {
  const ss = openDomainSs_('RETURNS_ACTIVE');
  if (!ss) return null;
  const branchFilter = String(vaultKey || '').replace(/^PMG_RETURNS_VAULT_/i, '').trim().toLowerCase();
  const branchReturns = [];
  let maxTs = '';
  const rSh = ss.getSheetByName('Active_Returns');
  if (rSh && rSh.getLastRow() > 1) {
    const rows = rSh.getRange(2, 1, rSh.getLastRow() - 1, RETURNS_HEADERS.length).getValues();
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      if (!r[0]) continue;
      const rBranch = String(r[1] || 'Kota Sentosa').trim();
      if (branchFilter && branchFilter !== 'all' && rBranch.toLowerCase() !== branchFilter) continue;
      let rec = null;
      if (r[25]) {
        try { rec = JSON.parse(String(r[25])); } catch (_) { rec = null; }
      }
      if (!rec) {
        let items = [];
        try { items = r[24] ? JSON.parse(String(r[24])) : []; } catch (_) { items = []; }
        rec = {
          id: String(r[0]),
          branch: rBranch,
          doNumber: String(r[2] || ''),
          date: String(r[3] || ''),
          recordType: String(r[4] || ''),
          supplier: String(r[5] || ''),
          destCompany: String(r[6] || ''),
          destAttn: String(r[7] || ''),
          destPhone: String(r[8] || ''),
          totalCartons: Number(r[9]) || 0,
          status: String(r[10] || 'Pending'),
          verifiedBy: String(r[11] || ''),
          pickupBy: String(r[12] || ''),
          pickupDate: String(r[13] || ''),
          cnNumber: String(r[14] || ''),
          cnAmount: String(r[15] || ''),
          cnDate: String(r[16] || ''),
          xilnexKeyed: String(r[17] || '').toUpperCase() === 'TRUE',
          xilnexKeyedDate: String(r[18] || ''),
          xilnexKeyedBy: String(r[19] || ''),
          transferReceivedBy: String(r[20] || ''),
          transferReceivedAt: String(r[21] || ''),
          signedProofBlobId: String(r[22] || ''),
          remarks: String(r[23] || ''),
          items: items,
          createdAt: String(r[26] || ''),
          updatedAt: String(r[27] || '')
        };
      }
      const ts = rec.updatedAt || (r[27] instanceof Date ? r[27].toISOString() : String(r[27] || ''));
      if (ts && ts > maxTs) maxTs = ts;
      branchReturns.push(rec);
    }
  }
  const supplierContacts = [];
  const cSh = ss.getSheetByName('Supplier_Contacts');
  if (cSh && cSh.getLastRow() > 1) {
    const cRows = cSh.getRange(2, 1, cSh.getLastRow() - 1, 4).getValues();
    for (let i = 0; i < cRows.length; i++) {
      const cr = cRows[i];
      if (!cr[1]) continue;
      const cBranch = String(cr[0] || 'Kota Sentosa').trim();
      if (branchFilter && branchFilter !== 'all' && cBranch.toLowerCase() !== branchFilter) continue;
      let contact = {};
      try { contact = cr[2] ? JSON.parse(String(cr[2])) : {}; } catch (_) { contact = {}; }
      supplierContacts.push(Object.assign({ branch: cBranch, supplierName: String(cr[1] || '').trim() }, contact));
    }
  }
  return {
    version: '1.0',
    lastUpdated: maxTs || new Date().toISOString(),
    branchReturns: branchReturns,
    supplierContacts: supplierContacts
  };
}

function matchBranchScheduleRow_(rowCode, rowName, query) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return false;
  const code = String(rowCode || '').trim().toLowerCase();
  const name = String(rowName || '').trim().toLowerCase();
  if (code === q || name === q) return true;
  const isKs = (s) => s === 'ks01' || s === 'kota sentosa' || s === 'pmg kota sentosa';
  if (isKs(q) && (isKs(code) || isKs(name))) return true;
  return false;
}

// ── v110: DEDICATED PROMO ITEM BOOKINGS (PERF_PROMO_ACTIVE -> Promo_Bookings + LEGACY MERGE) ──
function redactMalaysiaNric_(val) {
  return String(val || '').replace(/\b\d{6}-?\d{2}-?\d{4}\b/g, '[REDACTED_IC]');
}

function normalizePromoBookingStatus_(rawStatus) {
  const s = String(rawStatus || '').trim();
  const up = s.toUpperCase();
  if (up === 'DELETED') return 'DELETED';
  if (up === 'CONFIRMED') return 'Confirmed';
  if (up === 'COLLECTED' || up === 'COMPLETED') return 'Collected';
  if (up === 'CANCELLED' || up === 'CANCELED') return 'Cancelled';
  return 'Booked';
}

function normalizePromoBranchCode_(rawBranch) {
  const b = String(rawBranch || '').trim();
  if (!b) return 'KS01';
  const low = b.toLowerCase();
  if (low === 'ks01' || low === 'kota sentosa' || low === 'pmg kota sentosa' || low === 'pmg pharmacy kota sentosa' || low === 'promo_booking_ks01') {
    return 'KS01';
  }
  return b;
}

function rowToPromoBookingObj_(r) {
  const toIso = (v) => v ? (v instanceof Date ? v.toISOString() : String(v).trim()) : '';
  return {
    bookingId: String(r[0] || '').trim(),
    branch: normalizePromoBranchCode_(r[1] || 'KS01'),
    campaignId: String(r[2] || '').trim(),
    itemCode: String(r[3] || '').trim(),
    itemName: String(r[4] || '').trim(),
    unitPrice: Number(r[5]) || 0,
    qty: Math.max(1, parseInt(r[6], 10) || 1),
    customerName: String(r[7] || '').trim(),
    phone: String(r[8] || '').trim(),
    status: normalizePromoBookingStatus_(r[9] || 'Booked'),
    statusUpdatedAt: toIso(r[10]),
    notes: String(r[11] || '').trim(),
    source: String(r[12] || 'customer_booking_link').trim(),
    createdAt: toIso(r[13]),
    updatedAt: toIso(r[14]) || toIso(r[10]) || toIso(r[13]),
    updatedBy: String(r[15] || 'Customer').trim()
  };
}

function parseLegacyPromoAppointmentRow_(row, off) {
  const bookingId = String(row[0] || '').trim();
  if (!bookingId) return null;
  const rawBranch = String(row[4 + off] || '').trim();
  const bookingType = String(row[13 + off] || '').trim().toLowerCase();
  if (bookingType !== 'promo_item' && rawBranch.toUpperCase() !== 'PROMO_BOOKING_KS01') return null;

  const toIso = (v) => v ? (v instanceof Date ? v.toISOString() : String(v).trim()) : '';
  const rawNotes = String(row[12 + off] || '').trim();
  let meta = null;
  if (rawNotes && rawNotes.charAt(0) === '{') {
    try {
      const parsed = JSON.parse(rawNotes);
      if (parsed && parsed._pmgPromo) meta = parsed;
    } catch (_) {}
  }

  const timeStr = String(row[6 + off] || '').trim();
  const qtyMatch = timeStr.match(/QTY:(\d+)/i);
  const qty = Math.max(1, parseInt((meta && meta.qty) || (qtyMatch && qtyMatch[1]) || 1, 10) || 1);
  const priceStr = String(row[9 + off] || '').replace(/[^0-9.]/g, '');
  const unitPrice = (meta && meta.unitPrice !== undefined) ? (Number(meta.unitPrice) || 0) : (parseFloat(priceStr) || 0);
  const status = normalizePromoBookingStatus_(row[10 + off] || 'Booked');
  const statusUpdatedAt = toIso(row[11 + off]);
  const createdAt = toIso(row[14 + off]);
  const updatedAt = toIso(row[15 + off]) || statusUpdatedAt || createdAt;

  return {
    bookingId: bookingId,
    branch: normalizePromoBranchCode_((meta && meta.branch) || rawBranch || 'KS01'),
    campaignId: String((meta && meta.campaignId) || row[1] || '').trim(),
    campaignName: String((meta && meta.campaignName) || '').trim(),
    itemCode: String((meta && meta.itemCode) || row[8 + off] || '').trim(),
    itemName: String((meta && meta.itemName) || row[7 + off] || '').trim(),
    unitPrice: unitPrice,
    qty: qty,
    customerName: String(row[2] || '').trim(),
    phone: String(row[3] || '').trim(),
    status: status,
    statusUpdatedAt: statusUpdatedAt || updatedAt,
    notes: String((meta && meta.note !== undefined) ? meta.note : (meta ? '' : rawNotes)).trim(),
    source: String((meta && meta.source) || 'customer_booking_link').trim(),
    createdAt: createdAt || updatedAt,
    updatedAt: updatedAt,
    updatedBy: String(row[16 + off] || 'Customer').trim()
  };
}

function handleSubmitPromoBooking_(opsSs, payload, now, updatedBy) {
  const rawBooking = stripPdpaFields_((payload && payload.booking) || payload || {});
  const customerName = redactMalaysiaNric_(String(rawBooking.customerName || rawBooking.name || '').trim()).slice(0, 120);
  const phone = String(rawBooking.phone || rawBooking.customerPhone || '').replace(/[^\d+]/g, '').slice(0, 20);
  const itemName = redactMalaysiaNric_(String(rawBooking.itemName || '').trim()).slice(0, 180);
  const qty = parseInt(rawBooking.qty, 10);

  if (!customerName || customerName.length < 2) {
    return buildResponse({ success: false, error: 'Customer name is required.' });
  }
  if (!phone || phone.replace(/\D/g, '').length < 8) {
    return buildResponse({ success: false, error: 'Valid customer phone number is required.' });
  }
  if (!itemName) {
    return buildResponse({ success: false, error: 'Promo item name is required.' });
  }
  if (!qty || qty < 1 || qty > 999) {
    return buildResponse({ success: false, error: 'Quantity must be between 1 and 999.' });
  }

  const bookingId = String(rawBooking.bookingId || '').trim() ||
    ('PBK-' + Date.now().toString(36).toUpperCase() + '-' + Math.random().toString(36).slice(2, 6).toUpperCase());
  const branch = normalizePromoBranchCode_(rawBooking.branch || payload.branch || 'KS01');
  const campaignId = String(rawBooking.campaignId || '').trim().slice(0, 80);
  const itemCode = String(rawBooking.itemCode || '').trim().slice(0, 40);
  const unitPrice = Math.max(0, Number(rawBooking.unitPrice) || 0);
  const status = normalizePromoBookingStatus_(rawBooking.status || 'Booked');
  const statusUpdatedAt = String(rawBooking.statusUpdatedAt || now).trim();
  const notes = redactMalaysiaNric_(String(rawBooking.notes || '').trim()).slice(0, 400);
  const source = String(rawBooking.source || 'customer_booking_link').trim().slice(0, 60);
  const createdAt = String(rawBooking.createdAt || now).trim();
  const safeUpdatedBy = redactMalaysiaNric_(String(rawBooking.updatedBy || updatedBy || ('Customer: ' + customerName)).trim()).slice(0, 100);

  const promoSs = openDomainSs_('PERF_PROMO_ACTIVE') || opsSs || SpreadsheetApp.getActiveSpreadsheet();
  const sh = getOrCreateSheetTab_(promoSs, TAB_PROMO_BOOKINGS, PROMO_BOOKING_HEADERS);

  const rowVals = [
    bookingId, branch, campaignId, itemCode, itemName, unitPrice, qty,
    customerName, phone, status, statusUpdatedAt, notes, source,
    createdAt, now, safeUpdatedBy
  ];

  const last = sh.getLastRow();
  let updatedRow = 0;
  if (last > 1) {
    const ids = sh.getRange(2, 1, last - 1, 1).getValues();
    for (let i = 0; i < ids.length; i++) {
      if (String(ids[i][0] || '').trim() === bookingId) {
        updatedRow = i + 2;
        break;
      }
    }
  }

  if (updatedRow > 1) {
    sh.getRange(updatedRow, 1, 1, PROMO_BOOKING_HEADERS.length).setValues([rowVals]);
  } else {
    sh.appendRow(rowVals);
  }
  SpreadsheetApp.flush();

  const savedBooking = rowToPromoBookingObj_(rowVals);
  if (rawBooking.campaignName) savedBooking.campaignName = String(rawBooking.campaignName).trim();

  return buildResponse({
    success: true,
    promoBookingsApi: true,
    bookingId: bookingId,
    booking: savedBooking,
    serverNow: now
  });
}

function handleGetPromoBookings_(opsSs, params) {
  const branchParam = normalizePromoBranchCode_((params && params.branch) || '');
  const filterByBranch = Boolean(params && params.branch && String(params.branch).trim().toLowerCase() !== 'all');
  const campaignFilter = String((params && params.campaignId) || '').trim().toLowerCase();
  const includeDeleted = String((params && params.includeDeleted) || '') === '1';

  const byId = {};

  // 1. Read dedicated PERF_PROMO_ACTIVE -> Promo_Bookings tab
  try {
    const promoSs = openDomainSs_('PERF_PROMO_ACTIVE') || opsSs;
    const sh = promoSs ? promoSs.getSheetByName(TAB_PROMO_BOOKINGS) : null;
    if (sh && sh.getLastRow() > 1) {
      const rows = sh.getRange(2, 1, sh.getLastRow() - 1, PROMO_BOOKING_HEADERS.length).getValues();
      for (let i = 0; i < rows.length; i++) {
        if (!rows[i] || !rows[i][0]) continue;
        const rec = rowToPromoBookingObj_(rows[i]);
        if (!rec.bookingId) continue;
        byId[rec.bookingId] = rec;
      }
    }
  } catch (_) {}

  // 2. Merge any pre-redeploy fallback rows from OPS_HR_ACTIVE -> Patient_Appointments (PROMO_BOOKING_KS01)
  try {
    const aptSheet = opsSs ? opsSs.getSheetByName(TAB_APPOINTMENTS) : null;
    if (aptSheet && aptSheet.getLastRow() > 1) {
      const data = aptSheet.getDataRange().getValues();
      const hasLegacyIcCol = data.length > 0 && String(data[0][4] || '').trim().toLowerCase() === 'patientic';
      const off = hasLegacyIcCol ? 1 : 0;
      for (let i = 1; i < data.length; i++) {
        const legacyRec = parseLegacyPromoAppointmentRow_(data[i], off);
        if (!legacyRec || !legacyRec.bookingId) continue;
        const existing = byId[legacyRec.bookingId];
        if (!existing) {
          byId[legacyRec.bookingId] = legacyRec;
        } else {
          const exTs = parseIsoMsV3_(existing.updatedAt || existing.statusUpdatedAt || existing.createdAt);
          const legTs = parseIsoMsV3_(legacyRec.updatedAt || legacyRec.statusUpdatedAt || legacyRec.createdAt);
          if (legTs > exTs) {
            byId[legacyRec.bookingId] = legacyRec;
          } else if (!existing.campaignName && legacyRec.campaignName) {
            existing.campaignName = legacyRec.campaignName;
          }
        }
      }
    }
  } catch (_) {}

  const bookings = Object.keys(byId).map(k => byId[k]).filter(b => {
    if (!includeDeleted && String(b.status || '').toUpperCase() === 'DELETED') return false;
    if (filterByBranch && normalizePromoBranchCode_(b.branch) !== branchParam) return false;
    if (campaignFilter && String(b.campaignId || '').toLowerCase() !== campaignFilter) return false;
    return true;
  });

  bookings.sort((a, b) => parseIsoMsV3_(b.createdAt || b.updatedAt) - parseIsoMsV3_(a.createdAt || a.updatedAt));

  return buildResponse({
    success: true,
    promoBookingsApi: true,
    count: bookings.length,
    bookings: bookings,
    serverNow: new Date().toISOString()
  });
}

function handleUpdatePromoBookingStatus_(opsSs, payload, now, updatedBy) {
  const bookingId = String((payload && payload.bookingId) || '').trim();
  if (!bookingId) {
    return buildResponse({ success: false, error: 'bookingId is required.' });
  }
  const newStatus = normalizePromoBookingStatus_(payload.status || 'Confirmed');
  const statusUpdatedAt = String(payload.statusUpdatedAt || now).trim();
  const incomingMs = parseIsoMsV3_(statusUpdatedAt) || parseIsoMsV3_(now);
  const safeUpdatedBy = redactMalaysiaNric_(String(updatedBy || 'Staff').trim()).slice(0, 100);
  const hasQty = payload.qty !== undefined && payload.qty !== null && payload.qty !== '';
  const nextQty = hasQty ? Math.max(1, Math.min(999, parseInt(payload.qty, 10) || 1)) : null;
  const hasNotes = payload.notes !== undefined && payload.notes !== null;
  const nextNotes = hasNotes ? redactMalaysiaNric_(String(payload.notes).trim()).slice(0, 400) : null;

  const promoSs = openDomainSs_('PERF_PROMO_ACTIVE') || opsSs || SpreadsheetApp.getActiveSpreadsheet();
  const sh = getOrCreateSheetTab_(promoSs, TAB_PROMO_BOOKINGS, PROMO_BOOKING_HEADERS);

  let foundPromoRow = 0;
  let existingRec = null;
  const last = sh.getLastRow();
  if (last > 1) {
    const rows = sh.getRange(2, 1, last - 1, PROMO_BOOKING_HEADERS.length).getValues();
    for (let i = 0; i < rows.length; i++) {
      if (String(rows[i][0] || '').trim() === bookingId) {
        foundPromoRow = i + 2;
        existingRec = rowToPromoBookingObj_(rows[i]);
        break;
      }
    }
  }

  // Monotonic statusUpdatedAt guard
  if (existingRec) {
    const prevMs = parseIsoMsV3_(existingRec.statusUpdatedAt || existingRec.updatedAt);
    if (prevMs > 0 && incomingMs > 0 && incomingMs < prevMs) {
      return buildResponse({
        success: true,
        promoBookingsApi: true,
        staleIgnored: true,
        bookingId: bookingId,
        status: existingRec.status,
        statusUpdatedAt: existingRec.statusUpdatedAt,
        serverNow: now
      });
    }
  }

  // Also check legacy Patient_Appointments row (so pre-redeploy bookings migrate & never resurrect)
  let legacyRec = null;
  let legacyRowNum = 0;
  let legacyOff = 0;
  const aptSheet = opsSs ? opsSs.getSheetByName(TAB_APPOINTMENTS) : null;
  if (aptSheet && aptSheet.getLastRow() > 1) {
    const aData = aptSheet.getDataRange().getValues();
    const hasLegacyIcCol = aData.length > 0 && String(aData[0][4] || '').trim().toLowerCase() === 'patientic';
    legacyOff = hasLegacyIcCol ? 1 : 0;
    for (let i = 1; i < aData.length; i++) {
      if (String(aData[i][0] || '').trim() === bookingId) {
        legacyRowNum = i + 1;
        legacyRec = parseLegacyPromoAppointmentRow_(aData[i], legacyOff);
        break;
      }
    }
  }

  if (foundPromoRow > 1) {
    const updatedRowVals = [
      existingRec.bookingId,
      existingRec.branch,
      existingRec.campaignId,
      existingRec.itemCode,
      existingRec.itemName,
      existingRec.unitPrice,
      nextQty !== null ? nextQty : existingRec.qty,
      existingRec.customerName,
      existingRec.phone,
      newStatus,
      statusUpdatedAt,
      nextNotes !== null ? nextNotes : existingRec.notes,
      existingRec.source,
      existingRec.createdAt,
      now,
      safeUpdatedBy
    ];
    sh.getRange(foundPromoRow, 1, 1, PROMO_BOOKING_HEADERS.length).setValues([updatedRowVals]);
  } else if (legacyRec) {
    const migratedVals = [
      legacyRec.bookingId,
      legacyRec.branch,
      legacyRec.campaignId,
      legacyRec.itemCode,
      legacyRec.itemName,
      legacyRec.unitPrice,
      nextQty !== null ? nextQty : legacyRec.qty,
      legacyRec.customerName,
      legacyRec.phone,
      newStatus,
      statusUpdatedAt,
      nextNotes !== null ? nextNotes : legacyRec.notes,
      legacyRec.source,
      legacyRec.createdAt,
      now,
      safeUpdatedBy
    ];
    sh.appendRow(migratedVals);
  }

  // Sync status/qty/notes to legacy Patient_Appointments row too so it never resurrects
  if (legacyRowNum > 1 && aptSheet) {
    aptSheet.getRange(legacyRowNum, 11 + legacyOff).setValue(newStatus);
    aptSheet.getRange(legacyRowNum, 12 + legacyOff).setValue(statusUpdatedAt);
    if (nextQty !== null) {
      aptSheet.getRange(legacyRowNum, 7 + legacyOff).setValue('QTY:' + nextQty);
    }
    if (nextNotes !== null && legacyRec) {
      const updatedMeta = JSON.stringify({
        _pmgPromo: 1,
        branch: legacyRec.branch,
        campaignId: legacyRec.campaignId,
        campaignName: legacyRec.campaignName || '',
        itemCode: legacyRec.itemCode,
        itemName: legacyRec.itemName,
        unitPrice: legacyRec.unitPrice,
        qty: nextQty !== null ? nextQty : legacyRec.qty,
        note: nextNotes,
        source: legacyRec.source
      });
      aptSheet.getRange(legacyRowNum, 13 + legacyOff).setValue(updatedMeta);
    }
    aptSheet.getRange(legacyRowNum, 16 + legacyOff).setValue(now);
    aptSheet.getRange(legacyRowNum, 17 + legacyOff).setValue(safeUpdatedBy);
  }

  SpreadsheetApp.flush();

  return buildResponse({
    success: true,
    promoBookingsApi: true,
    bookingId: bookingId,
    status: newStatus,
    statusUpdatedAt: statusUpdatedAt,
    updatedAt: now,
    serverNow: now
  });
}

