// js/db.js — IndexedDB Storage Engine for Large Documents & Attachments
'use strict';

const DB_NAME = 'PMG_HEALTH_DB';
const DB_VERSION = 2;
const STORE_DOCUMENTS = 'documents';
const STORE_APP_DATA = 'app_data';
const PATIENTS_IDB_OFFLOAD_FLAG_KEY = 'pmg_patients_idb_offloaded_v1';
const DELETED_PATIENT_DOCS_STORAGE_KEY = 'pmg_deleted_patient_docs';

let dbInstance = null;

function openIndexedDB() {
  return new Promise((resolve, reject) => {
    if (dbInstance) return resolve(dbInstance);

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(STORE_DOCUMENTS)) {
        const docStore = db.createObjectStore(STORE_DOCUMENTS, { keyPath: 'id' });
        docStore.createIndex('patientId', 'patientId', { unique: false });
        docStore.createIndex('date', 'date', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_APP_DATA)) {
        db.createObjectStore(STORE_APP_DATA);
      }
    };

    request.onsuccess = (e) => {
      dbInstance = e.target.result;
      resolve(dbInstance);
    };

    request.onerror = (e) => {
      console.error('IndexedDB open error:', e);
      reject(e);
    };
  });
}

// ─── MIME TYPE NORMALIZATION FOR LAB REPORTS (PDF / IMAGES) ──────────────────
function inferPatientDocMime(fileName, declaredType) {
  const decl = String(declaredType || '').trim().toLowerCase();
  if (decl && decl !== 'application/octet-stream' && decl !== 'binary/octet-stream') {
    return decl === 'image/jpg' ? 'image/jpeg' : decl;
  }
  const lowerName = String(fileName || '').trim().toLowerCase();
  if (lowerName.endsWith('.pdf')) return 'application/pdf';
  if (lowerName.endsWith('.jpg') || lowerName.endsWith('.jpeg')) return 'image/jpeg';
  if (lowerName.endsWith('.png')) return 'image/png';
  if (lowerName.endsWith('.webp')) return 'image/webp';
  if (lowerName.endsWith('.gif')) return 'image/gif';
  return decl || 'application/octet-stream';
}

// ─── SAVE DOCUMENT (FILE / BLOB) ─────────────────────────────────────────────
async function savePatientDocument(patientId, file, notes = '') {
  const db = await openIndexedDB();
  return new Promise((resolve, reject) => {
    const docId = 'DOC-' + Date.now() + '-' + Math.random().toString(36).substr(2, 5);
    const resolvedType = inferPatientDocMime(file && file.name, file && file.type);
    const record = {
      id: docId,
      patientId: patientId,
      name: (file && file.name) || 'Lab_Report',
      type: resolvedType,
      size: (file && file.size) || 0,
      date: new Date().toISOString().split('T')[0],
      createdAt: new Date().toISOString(),
      blob: file, // Store binary Blob directly in IndexedDB!
      notes: notes
    };

    const tx = db.transaction([STORE_DOCUMENTS], 'readwrite');
    const store = tx.objectStore(STORE_DOCUMENTS);
    const req = store.add(record);

    req.onsuccess = () => resolve(record);
    req.onerror = (e) => reject(e);
  });
}

// ─── GET DOCUMENTS FOR A PATIENT ─────────────────────────────────────────────
async function getPatientDocuments(patientId) {
  const db = await openIndexedDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_DOCUMENTS], 'readonly');
    const store = tx.objectStore(STORE_DOCUMENTS);
    const index = store.index('patientId');
    const req = index.getAll(patientId);

    req.onsuccess = (e) => resolve(e.target.result || []);
    req.onerror = (e) => reject(e);
  });
}

// ─── GET SINGLE DOCUMENT BY ID ───────────────────────────────────────────────
async function getDocumentById(docId) {
  const db = await openIndexedDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_DOCUMENTS], 'readonly');
    const store = tx.objectStore(STORE_DOCUMENTS);
    const req = store.get(docId);

    req.onsuccess = (e) => resolve(e.target.result || null);
    req.onerror = (e) => reject(e);
  });
}

// ─── DELETE DOCUMENT ─────────────────────────────────────────────────────────
async function deletePatientDocument(docId) {
  const db = await openIndexedDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_DOCUMENTS], 'readwrite');
    const store = tx.objectStore(STORE_DOCUMENTS);
    const req = store.delete(docId);

    req.onsuccess = () => resolve(true);
    req.onerror = (e) => reject(e);
  });
}

// ─── HELPER: FORMAT BYTES ────────────────────────────────────────────────────
function formatFileSize(bytes) {
  if (!bytes || bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

// ─── BLOB <-> DATAURL HELPERS ────────────────────────────────────────────────
function blobToDataURL(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

function dataURLtoBlob(dataurl) {
  const arr = dataurl.split(',');
  const mime = arr[0].match(/:(.*?);/)[1];
  const bstr = atob(arr[1]);
  let n = bstr.length;
  const u8arr = new Uint8Array(n);
  while (n--) {
    u8arr[n] = bstr.charCodeAt(n);
  }
  return new Blob([u8arr], { type: mime });
}

// ─── EXPORT ALL DOCUMENTS METADATA (LIGHTWEIGHT, NO BASE64 MEMORY LEAKS) ──────
async function exportAllDocumentsMetadata() {
  const db = await openIndexedDB();
  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction([STORE_DOCUMENTS], 'readonly');
      const store = tx.objectStore(STORE_DOCUMENTS);
      const req = store.getAll();

      req.onsuccess = (e) => {
        const records = e.target.result || [];
        const metadata = records.map(rec => ({
          id: rec.id,
          patientId: rec.patientId,
          name: rec.name,
          type: rec.type,
          size: rec.size,
          date: rec.date,
          createdAt: rec.createdAt,
          notes: rec.notes || ''
        }));
        resolve(metadata);
      };

      req.onerror = () => reject(req.error);
    } catch (err) {
      reject(err);
    }
  });
}

// ─── EXPORT ALL DOCUMENTS (FOR PEN DRIVE BACKUP) ─────────────────────────────
async function exportAllDocuments() {
  const db = await openIndexedDB();
  return new Promise(async (resolve, reject) => {
    try {
      const tx = db.transaction([STORE_DOCUMENTS], 'readonly');
      const store = tx.objectStore(STORE_DOCUMENTS);
      const req = store.getAll();

      req.onsuccess = async (e) => {
        const records = e.target.result || [];
        const exported = [];

        for (const rec of records) {
          let dataUrl = '';
          if (rec.blob) {
            try {
              dataUrl = await blobToDataURL(rec.blob);
            } catch (err) {
              console.warn('Failed to convert blob for doc:', rec.id, err);
            }
          }
          exported.push({
            id: rec.id,
            patientId: rec.patientId,
            name: rec.name,
            type: rec.type,
            size: rec.size,
            date: rec.date,
            createdAt: rec.createdAt,
            notes: rec.notes || '',
            dataUrl: dataUrl
          });
        }

        resolve(exported);
      };

      req.onerror = (e) => reject(e);
    } catch (err) {
      reject(err);
    }
  });
}

// ─── IMPORT / RESTORE ALL DOCUMENTS (FROM PEN DRIVE BACKUP) ──────────────────
async function importAllDocuments(docsList = []) {
  if (!Array.isArray(docsList) || docsList.length === 0) return 0;
  const db = await openIndexedDB();

  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_DOCUMENTS], 'readwrite');
    const store = tx.objectStore(STORE_DOCUMENTS);
    let count = 0;

    let deletedDocsMap = {};
    try {
      const rawDel = typeof localStorage !== 'undefined' ? localStorage.getItem(DELETED_PATIENT_DOCS_STORAGE_KEY) : null;
      if (rawDel) {
        const parsedDel = JSON.parse(rawDel);
        if (parsedDel && typeof parsedDel === 'object' && !Array.isArray(parsedDel)) {
          deletedDocsMap = parsedDel;
        }
      }
    } catch (_) {}

    for (const doc of docsList) {
      if (!doc || !doc.id) continue;
      const deletedAtIso = deletedDocsMap[doc.id];
      if (deletedAtIso) {
        const docTs = new Date(doc.uploadedAt || doc.updatedAt || doc.createdAt || 0).getTime();
        const delTs = new Date(deletedAtIso || 0).getTime();
        if (!docTs || !delTs || docTs <= delTs) {
          continue; // Respect synced deletion tombstone — never resurrect deleted clinical PDFs/images
        }
      }
      let blob = null;
      if (doc.dataUrl) {
        try {
          blob = dataURLtoBlob(doc.dataUrl);
        } catch (err) {
          console.warn('Failed to reconstruct blob for doc:', doc.id, err);
        }
      }

      const record = {
        id: doc.id,
        patientId: doc.patientId,
        name: doc.name,
        type: doc.type,
        size: doc.size,
        date: doc.date,
        createdAt: doc.createdAt || new Date().toISOString(),
        blob: blob,
        notes: doc.notes || ''
      };

      if (blob) {
        store.put(record);
        count++;
      } else {
        // Metadata-only restore: NEVER overwrite an existing local binary blob with null
        const getReq = store.get(doc.id);
        getReq.onsuccess = () => {
          const existing = getReq.result;
          if (existing && existing.blob) {
            store.put({ ...existing, ...record, blob: existing.blob });
          } else {
            store.put(record);
          }
        };
        count++;
      }
    }

    tx.oncomplete = () => resolve(count);
    tx.onerror = (e) => reject(e);
  });
}

// ─── DIRECT BINARY BLOB PUT (ZERO-BASE64 RESTORE FROM ONEDRIVE Patient_Reports/) ─
async function putDocumentWithBlob(docMeta, fileBlob) {
  if (!docMeta || !docMeta.id || !fileBlob) return false;
  const db = await openIndexedDB();
  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction([STORE_DOCUMENTS], 'readwrite');
      const store = tx.objectStore(STORE_DOCUMENTS);
      const resolvedName = docMeta.name || fileBlob.name || 'Lab_Report.pdf';
      const resolvedType = inferPatientDocMime(resolvedName, docMeta.type || fileBlob.type);
      const record = {
        id: docMeta.id,
        patientId: docMeta.patientId,
        name: resolvedName,
        type: resolvedType,
        size: docMeta.size || fileBlob.size || 0,
        date: docMeta.date || new Date().toISOString().split('T')[0],
        createdAt: docMeta.createdAt || new Date().toISOString(),
        blob: fileBlob,
        notes: docMeta.notes || ''
      };
      store.put(record);
      tx.oncomplete = () => resolve(true);
      tx.onerror = (e) => reject(e);
    } catch (err) {
      reject(err);
    }
  });
}

async function getDocumentsTotalSizeBytes() {
  try {
    const meta = await exportAllDocumentsMetadata();
    return (meta || []).reduce((sum, d) => sum + (Number(d.size) || 0), 0);
  } catch (_) {
    return 0;
  }
}

// ─── KEY-VALUE STORAGE ENGINE (LARGE DATASETS / ZERO QUOTA LIMITS) ───────────
function getIdbItem(key) {
  return new Promise(async (resolve) => {
    try {
      const db = await openIndexedDB();
      if (!db.objectStoreNames.contains(STORE_APP_DATA)) return resolve(null);
      const tx = db.transaction([STORE_APP_DATA], 'readonly');
      const store = tx.objectStore(STORE_APP_DATA);
      const req = store.get(key);
      req.onsuccess = () => resolve(req.result !== undefined ? req.result : null);
      req.onerror = () => resolve(null);
    } catch (e) {
      console.warn('[PMG IDB] getIdbItem error:', e);
      resolve(null);
    }
  });
}

function setIdbItem(key, value) {
  return new Promise(async (resolve) => {
    try {
      const db = await openIndexedDB();
      if (!db.objectStoreNames.contains(STORE_APP_DATA)) return resolve(false);
      const tx = db.transaction([STORE_APP_DATA], 'readwrite');
      const store = tx.objectStore(STORE_APP_DATA);
      let settled = false;
      const done = (ok) => {
        if (settled) return;
        settled = true;
        resolve(ok);
      };
      const req = store.put(value, key);
      tx.oncomplete = () => done(true);
      tx.onerror = (e) => {
        console.warn('[PMG IDB] setIdbItem tx error:', e);
        done(false);
      };
      tx.onabort = (e) => {
        console.warn('[PMG IDB] setIdbItem tx abort:', e);
        done(false);
      };
      req.onerror = (e) => {
        console.warn('[PMG IDB] setIdbItem error:', e);
        done(false);
      };
    } catch (e) {
      console.warn('[PMG IDB] setIdbItem exception:', e);
      resolve(false);
    }
  });
}

function removeIdbItem(key) {
  return new Promise(async (resolve) => {
    try {
      const db = await openIndexedDB();
      if (!db.objectStoreNames.contains(STORE_APP_DATA)) return resolve(false);
      const tx = db.transaction([STORE_APP_DATA], 'readwrite');
      const store = tx.objectStore(STORE_APP_DATA);
      const req = store.delete(key);
      req.onsuccess = () => resolve(true);
      req.onerror = () => resolve(false);
    } catch (e) {
      console.warn('[PMG IDB] removeIdbItem exception:', e);
      resolve(false);
    }
  });
}

/**
 * Universal safe storage helper (Zero-Data-Loss Ordering).
 * 1. Writes localStorage SYNCHRONOUSLY FIRST (if <= 1.2MB) so an immediate tab reload/close never loses data.
 * 2. Always persists complete data durably to IndexedDB (zero quota limits).
 * 3. Only offloads localStorage AFTER IndexedDB write succeeds.
 * Note: For known large non-patient catalog arrays (e.g. >1,500 expiry or HQ policy rows, always >1.2MB),
 * skips the wasted synchronous multi-MB JSON.stringify before writing directly to IndexedDB.
 */
async function safeStorageSet(key, value) {
  let serialized = null;
  let isOversized = false;

  const isKnownLargeCatalogArray = (
    (key === 'pmg_stock_expiry_data' || key === 'pmg_hq_return_policy_data') &&
    Array.isArray(value) &&
    value.length > 1500
  );

  // Step 1: Synchronous localStorage write for payloads <= 1.2MB (survives instant reload)
  if (isKnownLargeCatalogArray) {
    isOversized = true;
  } else {
    try {
      serialized = typeof value === 'string' ? value : JSON.stringify(value);
      if (serialized.length <= 1200000) {
        localStorage.setItem(key, serialized);
        if (key === 'pmg_patients_data_v1') {
          try { localStorage.removeItem(PATIENTS_IDB_OFFLOAD_FLAG_KEY); } catch (_) {}
        }
      } else {
        isOversized = true;
      }
    } catch (err) {
      isOversized = true;
      console.warn(`[PMG Storage] LocalStorage quota reached for "${key}". Persisting full dataset to IndexedDB.`, err);
    } finally {
      serialized = null;
    }
  }

  // Step 2: Durable IndexedDB write
  const idbSaved = await setIdbItem(key, value);

  // Step 3: Only clear localStorage copy AFTER IndexedDB commit succeeded
  if (isOversized && idbSaved) {
    try { localStorage.removeItem(key); } catch (_) {}
    if (key === 'pmg_patients_data_v1') {
      try { localStorage.setItem(PATIENTS_IDB_OFFLOAD_FLAG_KEY, 'true'); } catch (_) {}
    }
  }
  return idbSaved || !isOversized;
}

/**
 * Universal safe storage retrieval.
 * Tries IndexedDB first, falls back to localStorage.
 */
async function safeStorageGet(key) {
  try {
    const idbVal = await getIdbItem(key);
    if (idbVal !== null && idbVal !== undefined) return idbVal;
  } catch (_) {}

  try {
    const raw = localStorage.getItem(key);
    if (raw) return JSON.parse(raw);
  } catch (_) {}

  return null;
}

/**
 * Proactively clean up oversized items from localStorage to relieve quota pressure
 * WITHOUT ever overwriting a richer/larger IndexedDB dataset.
 */
async function autoRelieveLocalStorageQuota() {
  try {
    // 1. Stock expiry data (can be 2.8MB+)
    const rawExpiry = localStorage.getItem('pmg_stock_expiry_data');
    if (rawExpiry && rawExpiry.length > 800000) {
      try {
        const parsed = JSON.parse(rawExpiry);
        const existingIdbExp = await getIdbItem('pmg_stock_expiry_data');
        const shouldWrite = !Array.isArray(existingIdbExp) || !Array.isArray(parsed) || parsed.length >= existingIdbExp.length;
        const ok = shouldWrite ? await setIdbItem('pmg_stock_expiry_data', parsed) : true;
        if (ok) {
          localStorage.removeItem('pmg_stock_expiry_data');
          console.log('[PMG Storage] Offloaded stock expiry data to IndexedDB to free localStorage quota.');
        }
      } catch (_) {}
    }

    // 1b. Legacy HQ return policy matrix (1.3MB+ static/synced catalog)
    const rawHqPolicy = localStorage.getItem('pmg_hq_return_policy_data');
    if (rawHqPolicy && rawHqPolicy.length > 400000) {
      try {
        const hasCustomSync = Boolean(localStorage.getItem('pmg_hq_return_last_sync'));
        let ok = true;
        if (hasCustomSync) {
          const parsedPol = JSON.parse(rawHqPolicy);
          if (Array.isArray(parsedPol) && parsedPol.length > 0) {
            ok = await setIdbItem('pmg_hq_return_policy_data', parsedPol);
          }
        }
        if (ok) {
          localStorage.removeItem('pmg_hq_return_policy_data');
          console.log('[PMG Storage] Freed legacy HQ return policy copy from localStorage quota.');
        }
      } catch (_) {}
    }

    // 2. Patient data (can be 1MB+) — NEVER overwrite a larger IndexedDB dataset!
    const rawPatients = localStorage.getItem('pmg_patients_data_v1');
    if (rawPatients) {
      try {
        const parsed = JSON.parse(rawPatients);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const existingIdbPts = await getIdbItem('pmg_patients_data_v1');
          const idbHasMore = Array.isArray(existingIdbPts) && existingIdbPts.length > parsed.length;
          if (!idbHasMore) {
            const ok = await setIdbItem('pmg_patients_data_v1', parsed);
            if (ok && rawPatients.length > 1200000) {
              localStorage.removeItem('pmg_patients_data_v1');
              try { localStorage.setItem(PATIENTS_IDB_OFFLOAD_FLAG_KEY, 'true'); } catch (_) {}
              console.log('[PMG Storage] Offloaded large patients data to IndexedDB to free localStorage quota.');
            } else if (ok) {
              try { localStorage.removeItem(PATIENTS_IDB_OFFLOAD_FLAG_KEY); } catch (_) {}
            }
          } else if (rawPatients.length > 1200000) {
            localStorage.removeItem('pmg_patients_data_v1');
            try { localStorage.setItem(PATIENTS_IDB_OFFLOAD_FLAG_KEY, 'true'); } catch (_) {}
          }
        }
      } catch (_) {}
    }
  } catch (e) {
    console.warn('[PMG Storage] autoRelieveLocalStorageQuota warning:', e);
  }
}

// Run auto-relief on script load
if (typeof window !== 'undefined' && window.indexedDB) {
  setTimeout(() => {
    autoRelieveLocalStorageQuota().catch(() => {});
  }, 100);
}

// Expose on window for cross-module & OneDrive sync engine access
window.openIndexedDB = openIndexedDB;
window.exportAllDocuments = exportAllDocuments;
window.exportAllDocumentsMetadata = exportAllDocumentsMetadata;
window.importAllDocuments = importAllDocuments;
window.dataURLtoBlob = dataURLtoBlob;
window.blobToDataURL = blobToDataURL;
window.savePatientDocument = savePatientDocument;
window.getPatientDocuments = getPatientDocuments;
window.getDocumentById = getDocumentById;
window.deletePatientDocument = deletePatientDocument;
window.putDocumentWithBlob = putDocumentWithBlob;
window.getDocumentsTotalSizeBytes = getDocumentsTotalSizeBytes;
window.getIdbItem = getIdbItem;
window.setIdbItem = setIdbItem;
window.removeIdbItem = removeIdbItem;
window.safeStorageSet = safeStorageSet;
window.safeStorageGet = safeStorageGet;
window.autoRelieveLocalStorageQuota = autoRelieveLocalStorageQuota;
window.PATIENTS_STORAGE_KEY = 'pmg_patients_data_v1';

