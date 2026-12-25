# PMG Pharmacy Management Hub — Kota Sentosa (KS01)

## 1. Project Overview
- **Tech Stack:** Zero-build Vanilla JS (ES6+), HTML5 PWAs, Tailwind CSS (CDN) + `css/custom.css`, Font Awesome 6, SheetJS (`xlsx`), ExcelJS, jsPDF, PapaParse, JSZip, CryptoJS; Node.js 22 & Python 3.12 scripts (`scripts/`).
- **Deployments:**
  - **Main Hub & Web Suites (GitHub Pages):** `index.html`, `patient/`, `promo/`, `performance/`, `book/` (`williamchai1.github.io/Pharmacy-Branch-Management-Hub/`).
  - **Standalone Mobile PWAs (Vercel, isolated Root Directories):** `receiving/` (root `vercel.json` → `pmg-ssj-receiving.vercel.app`), `expiry/` (`expiry/vercel.json` → `pmg-stock-expiry.vercel.app`), `stock-count/` (`stock-count/vercel.json` → `pmg-stock-count.vercel.app`).
- **Cloud Sync Backend (Hybrid PDPA Architecture):**
  - **Google Apps Script + Sharded Sheets DB v3 (`PMG_DB_Registry`) & Drive Blobs:** `google_apps_script_schedule_appointments_pricing.js` (main router: Receiving monthly shards, Returns/CN, Stock Count, Schedule/HR, Pricing, Promo/Bookings, Barcode Catalog v2 JSON) and `google_apps_script_expiry_tracker.js` (Stock Expiry Active + Archive). See `DOCS_APPS_SCRIPT_DEPLOY_GUIDE.md` for IDs & redeploy rules (always edit existing deployment → New version).
  - **Patient Clinical Data (Malaysia PDPA — Local + Company OneDrive ONLY):** `js/patient.js`, `patient/index.html`, `js/db.js`, `js/onedrive-sync.js`. Clinical encounters, vitals, POCT panels, medications, allergies, NRIC, and medical PDFs **must never** be sent to Google Sheets/Drive/Apps Script (`window.PMG_PDPA_MEDICAL_CLOUD_GUARD = true`).
- **AI Model Standard:** Use **Gemini 3.x only** — primary `gemini-3.5-flash-lite`, fallback `gemini-3.1-flash-lite`, deep synthesis/OCR `gemini-3.8-flash` (tertiary `gemini-3.5-flash` / `gemini-3.6-flash`). **Never** use retired Gemini **1.5, 2.0, or 2.5** models.

## 2. Module Map
| Module / Section | Key Files | Responsibilities |
| --- | --- | --- |
| **Auto Schedule & Rymnet Roster** | `js/scheduler.js`, `js/roster.js`, `index.html` | AI monthly shift timetable generator, teammate prefs cloud sync, visual Excel & Rymnet HRMS converter. |
| **Marketing & Promo Bookings** | `promo/index.html`, `promo/promo.js`, `js/promo-broadcast.js`, `js/promo-bookings.js`, `book/index.html` | Multilingual WhatsApp promo broadcaster, AI 10x variations, opt-outs, cross-PC progress & customer promo booking portal. |
| **Stock Receiving (SSJ) & Barcodes** | `receiving/index.html`, `receiving/sw.js`, `js/ssj-receiving.js`, `js/barcode-catalog.js`, `js/barcode-scanner.js`, `scripts/build_xilnex_uom_barcode_catalog.js` | Multi-device SSJ invoice tally (OPEN/CLOSED lifecycle), HQ Stock Problem `.xlsx`, Xilnex UOM barcode catalog v2 & label CSV, Android/iOS scanner. |
| **Monthly Stock Count** | `stock-count/index.html`, `stock-count/stock-count-mobile.js`, `stock-count/sw.js`, `js/stock-count.js` | PIC CSV upload, mobile staff stock counting (non-blinded System Qty), manager remarks & Monthly Stock Check `.xlsx` export. |
| **Stock Expiry & HQ Policy** | `expiry/index.html`, `expiry/expiry-mobile.js`, `expiry/sw.js`, `js/expiry.js`, `js/hq_return_policy.js`, `js/seed_expiry_data.js` | Invoice OCR extraction, 9-month KPI expiry tracker, two-way action-plan sync, Write→Verify→Remove archiving & HQ return policy lookup. |
| **Credit Notes & Returns (PRN/DO)** | `js/returns-cn.js`, `index.html` | PRN/DO/CN lifecycle tracker, supplier WhatsApp follow-ups & public supplier DO proof portal (`?doProof=...`). |
| **Inventory Replenishment** | `js/inventory.js`, `index.html` | 6-month sales & stock-aging analysis, reorder engine, inter-branch transfers & Xilnex PO CSV export. |
| **Patient Care & Appointments (PDPA)** | `patient/index.html`, `js/patient.js`, `js/db.js`, `js/onedrive-sync.js` | Clinical encounters, POCT panels, SOAP notes, chronic refills, TEDA TCM, IndexedDB PDFs & OneDrive sync (non-clinical booking/rental only on Google Cloud). |
| **Branch Operations (5S, Pricing, HR)** | `js/audit.js`, `js/pricing-intelligence.js`, `js/recruitment.js` | 5S AI video walkthrough auditor, grounded competitor price/SWOT matrix & HR applicant management. |
| **Commercial & Admin Suite** | `js/commercial-admin.js`, `js/admin-assets.js` | Corporate 3-quotation generator, manual medical/tax invoices & HQ incident report PDF auto-fill. |
| **Outlet Performance, KPI & Decks** | `performance/index.html`, `performance/performance.js`, `js/fy2027-kpi-engine.js`, `scripts/generate_monthly_deck.py` | YoY sales analytics, 3-month teammate KPIs, 6-month aging action plans, FY2027 KPI engine & HQ `.pptx` deck builder. |
| **Core Auth, PWA & Cloud Scripts** | `js/auth.js`, `js/data.js`, `css/custom.css`, `sw.js`, `google_apps_script_schedule_appointments_pricing.js`, `google_apps_script_expiry_tracker.js`, `scripts/verify_cloud_pdpa_suite.js` | Staff session auth, branch config, Hub SW, Apps Script backends, Antigravity rules (`AGENTS.md`) & test suite (`npm test`). |

> **Standalone PWA Mirrors:** `expiry/` mirrors `barcode-catalog.js`, `barcode-scanner.js`, `data.js`, `hq_return_policy.js`, `seed_expiry_data.js` and `stock-count/` mirrors `barcode-catalog.js`, `barcode-scanner.js`, `data.js` (zero `../` imports for Vercel deploys). Keep mirrors byte-for-byte identical when editing shared files.

## 3. Editing Guardrails
- **Scope Discipline:** Stay strictly within the active module requested in each chat; never refactor unrelated modules or files.
- **Schema & Export Stability:** Never alter Google Cloud sync payload schemas, Sheet column headers, Apps Script action contracts, or external export formats (**Rymnet**, **Xilnex** PO / Barcode Printing CSV, HQ Stock Problem / Monthly Stock Check `.xlsx`) without asking first.
- **PDPA Isolation:** Never transmit clinical patient data or NRIC to Google Sheets, Google Drive, or Apps Script endpoints.
- **PWA & Styling:** Preserve mobile-first touch usability and existing CSS (`css/custom.css` + Tailwind classes). Bump `CACHE_NAME` in affected `sw.js` files and script `?v=` tags when frontend JS/HTML changes.
- **Security:** Never hardcode or commit API keys (`AIza...`), `.env*`, or Google Service Account JSON files.
- **Verification & Git:** Run `npm test` before pushing. Keep Git author as `WilliamChai1` for Vercel Hobby deployments.

## 4. Conventions & Wrap-Up
- **Display Formats:** Format displayed dates as **`DD/MM/YYYY`** (Malaysia locale) and currency as **`RM`** (e.g., `RM 12.50`).
- **Error Handling:** Always show clear, user-readable UI error messages (toast, banner, or alert) when sync, network, validation, or permission actions fail — never fail silently.
- **Task Wrap-Up:** End every task with a brief summary of changed files and **2–3 manual test steps** to verify the change on desktop/mobile.
