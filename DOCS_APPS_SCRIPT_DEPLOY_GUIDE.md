# PMG Management Hub (KS01) — Sharded Database v3 & v105 Deployment Guide

All new Google Drive folders and spreadsheets have already been created and migrated under **`PMG_KS01_Database/`** in your Google Drive. Your old spreadsheets (`Rymnet Conversion` and `PMG Master Stock Expiry`) were **NOT modified** — they remain untouched as read-only backups.

---

## Provisioned Google Drive Database IDs

- **Root Folder (`PMG_KS01_Database`)**: `1fRNeojfPDK_06ydFXqP5allTONIC9S-p`
- **Master Registry (`PMG_DB_Registry`)**: `11-b-eXQ5aArWWkEB0PjUVuSyS5I_STAwlGEWGqOm8pw` *(already embedded in both Apps Script files)*
- **Barcode Catalog JSON (`PMG_DB_Barcode_Catalog.json`)**: `1jOHLA2YWjp-zY4JBDy5DmbpCPfpz_8-n` *(46,204 SKUs, 46,155 barcodes)*
- **Active Stock Expiry (`PMG_DB_Stock_Expiry_Active`)**: `1oB1Z4ugThgWLWyDhktxezlHxy0VCuL4kRMtof2Q4g7I` *(7,804 active rows + `Edits_Delta`)*
- **Stock Expiry Archive 2026**: `1LjrM14juUT3q_4DNfznOGdjY4mQwV1Xf9mdg_otZUVQ` *(2,113 cleared/done rows)*
- **Active SSJ Receiving (`PMG_DB_SSJ_Receiving_Active`)**: `1wGdnsQtpnNsfmXbOCqg92xxSzmiIiNswqubYr3ImP9U` *(1 open shipment `KS01_SHIP_20261219_1740`, 510 lines + 6 Open HQ Issues)*
- **SSJ Monthly Shard Dec 2026 (`PMG_DB_SSJ_Invoices_2026_12`)**: `1Rdl24G3QTRMLBkEFnfIHFKQQlR6-XolPzvFOI1YXhC0` *(864 lines; future months auto-created!)*
- **SSJ Archive 2026**: `1g5hMiFt2ufV133Z12LauXy8GRH6E8WvzBswPAqW7XKs` *(2 closed shipments, 354 lines)*
- **Active Returns/CN**: `1XcbfzNg3LCZIMO3B-uiu5Sjhice7uhKt1d2IFxUT9KM` *(20 active returns, 14 suppliers)*
- **Returns Archive 2026**: `1VNxc12kzp2jkVQHgvydyHOoM35A3nYOQvYpNwcEMf3Q` *(17 archived returns)*
- **Monthly Stock Count 2026**: `1uISivz3wRx6dowFO9pH0hdikgz-XGwAwlcO0Kc0dzHc` *(System Qty visible / NOT blinded)*
- **Monthly Stock Count Archive 2026**: `1h6KqmM3ew2fyDZGLsAZxuWyldWoBFJMxPkfgaYTch3E`
- **Ops, Schedule, HR & Non-Clinical Appointments**: `1f17i121daxV-34o1PzbN31LlK_6X7WkrgDtfvlo2wOU` *(135 appointments, 0 NRICs — strict PDPA)*
- **Performance, Inventory & Promo**: `1oWIbFw5LiiKlS_hMySURYnwicYlG1qhtw5VQcio0iig` + **`Drive_Blobs/`** (`1e0dzwhENIydSwo33Z0QAnwt1omDpZFGM`, 43 files)

> **Strict Malaysia PDPA Reminder**: Patient Care clinical records (encounters, vitals, POCT, medications, allergies, NRIC, PDFs) are **NOT** in any Google Sheet or Drive file above. They stay strictly **Local + Company OneDrive**.

---

## Step 1: Redeploy Both Google Apps Scripts (Keep Exact Same URLs!)

> **Important**: Do **NOT** click "New deployment" (that creates a brand new URL and disconnects the apps). Always edit the **existing** deployment and select **New version**.

### Script A — Main Router / Receiving / Returns / Stock Count / Barcode Catalog
1. Open the Apps Script project attached to your **schedule / appointments / pricing** endpoint (`AKfycbyYf...`).
2. Select all code in `Code.gs`, delete it, and paste the full contents of **`google_apps_script_schedule_appointments_pricing.js`** from GitHub.
3. Click **Save** (floppy disk icon).
4. Click **Deploy → Manage deployments**.
5. Click the **Pencil (Edit)** icon on the active Web App deployment.
6. Under **Version**, select **New version**.
7. Click **Deploy**. *(If Google asks to authorize Drive access for `Drive_Blobs/`, click **Review permissions → Allow**.)*

### Script B — Stock Expiry Tracker v3
1. Open the Apps Script project attached to your **stock expiry** endpoint (`AKfycbyp0...`).
2. Replace all code in `Code.gs` with the full contents of **`google_apps_script_expiry_tracker.js`**.
3. Click **Save**.
4. Click **Deploy → Manage deployments → Pencil (Edit) → Version: New version → Deploy**.

---

## Step 2: Create Separate Vercel Project for Monthly Stock Count (`stock-count/`)

1. Log in to **Vercel** → click **Add New… → Project**.
2. Import your GitHub repository: **`WilliamChai1/Pharmacy-Branch-Management-Hub`**.
3. Name the project (e.g. `pmg-stock-count`).
4. Set **Root Directory** to: **`stock-count`** *(click Edit → pick `stock-count`)*.
5. Framework Preset: **Other**. Leave Build Command & Output Directory blank.
6. Click **Deploy**.
7. Share the new URL (e.g. `https://pmg-stock-count.vercel.app/`) with teammates so they can install it on their phones!

---

## Step 3: Post-Deploy Verification Checklist

1. **Hub PC 1**: Hard-refresh (`Ctrl + Shift + R`) until top badge shows **`v105`**.
2. **Stock Receiving Phone App (`/receiving/`)**: Close the app completely and reopen it so it updates from `v95` → **`v105`**.
   - Your **19 Dec shipment (510 lines)** should appear immediately!
   - Tap the **Camera icon** in the Search Box to scan a product barcode.
   - Toggle **Print Barcode: ON** on `128457 - BOX100` → pick `128457 - STRIP10 (Auto)` → verify the label count auto-calculates.
   - On Hub PC 1, click **Barcode CSV** right next to `HQ STOCK PROBLEM (.xlsx)` to download the Xilnex-ready CSV.
3. **Stock Expiry Two-Way Action Plan Sync**:
   - Change an item from `Closely monitor` → `Clearance Promo / PWP` on the **Expiry Phone App** (`v105`).
   - Click **Sync Google Sheet** on Hub PC 1 → confirm it shows `Clearance Promo / PWP`.
   - Revert it on Hub PC 1 → tap Sync on the phone → confirm it reverts on the phone too!
4. **Shop PC 2 OneDrive Patient Sync**:
   - Open Patient Care on **Shop PC 2** and **PC 1**. Check the top OneDrive badge — if amber (**Read-Only** or **Paused**), click **Resume Write Access** once!
   - Add a test note on Shop PC 2 → confirm `sync_devices/patients_<deviceId>.json` appears inside OneDrive `KOTA SENTOSA/`, and PC 1 picks it up automatically within 90 seconds (or on 1 click of Sync).
5. **Monthly Stock Count**:
   - On Hub PC 1 → open **Monthly Stock Count** tab → click **Upload SKU CSV** → verify teammates see all SKUs **with System Qty visible** on their phones!
   - Count 2 test SKUs on phone → click **Sync Phones** on Hub → add a Manager **Remark** → click **Export Excel (.xlsx)** and confirm live `Variance` formulas (`=E2-D2`).
