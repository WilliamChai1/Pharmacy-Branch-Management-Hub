# PMG Kota Sentosa (KS01) — FY2027 Post-Annual Meeting Ecosystem Reconstruction & Antigravity Prompt Playbook

This playbook translates the **Director's Post-Annual Meeting Directives** (`Direction.docx`) and **KS01 November 2026 MBR Findings** (`85.00% Total: 79.00% Core + 6.00% Bonus`) into a unified **S.M.A.R.T.** (*Specific, Measurable, Accountable, Reliable, Time-bound*) operating system across your three Antigravity webapps — with **zero duplicate inputs** and **ready-to-paste `/plan` prompts** for `pmgareasales` and `pmg-pa-training`.

---

## 1. Unified 3-Webapp S.M.A.R.T. Architecture (Zero Duplication)

| Strategic Pillar & KPI Target | Why / Gap from MBR & Directors | Exact App Owner | How It Works |
| :--- | :--- | :--- | :--- |
| **1. AL & RD Auto-Adjusted Individual Daily Targets** | Directors require fair daily sales targets accounting for Annual Leave (`AL`) & Rest Days (`RD`). | **`pmgareasales`** (`app.js` + `Code.gs`) | Uses existing `#personalAlMonthlyInput` & `#personalAlRemainingInput` in `pmgareasales` — upgraded to proportionately auto-adjust personal monthly/shift targets & sync to Google Sheets. *(No duplicate leave input in PMG Hub.)* |
| **2. Basket Size (TS) `RM 50.00 – RM 60.00`** | Nov ATV `RM 42.85` (`+4.41%`). Needed to survive 2027 palm oil / market downturn + minimum wage hike & fund increments/commissions. | **`pmgareasales`** + **`pmg-pa-training`** + **`PMG Hub`** | Live `RM 50–60` ATV tracker in `pmgareasales`; full clinic-grade DPOS bundles trained in `pmg-pa-training`; benchmarked in `PMG Hub` Tab 8 & Morning Huddle. |
| **3. Clinic-Standard 360° Care & Official DPOS (`2 HB + 1 HM`)** | HB hit `RM 159.9k` vs `RM 182.2k` Tier-3 (`-RM 22.3k`); Nurhafizah (`32.9% HB`) & Farizin (`38.0% HB`) below `40%` floor. | **`pmg-pa-training`** + **`pmgareasales`** (`dpos.js`) | Full-perspective treatment (e.g. Fever = Med + Patch + Thermometer + Supplement; Commercial Milk → Nutri Alpha / Flexsure Gold) + `2 HB + 1 HM` graded in Voice Role-Play & Quizzes. |
| **4. Small Talk, Empathy & Family-Circle Questioning** | *"Transaction is more important than every other thing."* Build warm trust so new customers return. | **`pmg-pa-training`** + **`pmgareasales`** (`dpos.js`) | Trains & grades empathy + household screening: *"Aiyo, ada demam tinggi, mesti rasa susah… Ahli keluarga lain ada simptom sama?"* |
| **5. Pre-Prescription Consent, Soft Switch & Graceful Rejection** | Never hard-push; protect long-term customer trust. | **`pmg-pa-training`** + **`pmgareasales`** (`dpos.js`) | Explain medication type & purpose BEFORE prescribing → softly ask HM/HB switch → if rejected, share benefit & say *"Tak apa, boleh datang semula bila-bila masa!"* |
| **6. Smart Cross-Category PWP & Pre-Counter Setup** | Campaign Sales `23.3%` vs `≥25.0%` (`-RM 5.8k`). Customers ignore counter PWP list. | **`pmg-pa-training`** + **`PMG Hub`** + **`pmgareasales`** | Move PWP display & list **before counter**; if customer already bought supplements, pitch **home-use PWP (e.g. shampoo)**; highlight PWP equivalents on non-HB picks. |
| **7. PeKa B40 (`1/day` · `RM 5` Reward) & IPH Referrals (`≥5/mo`)** | `1 PeKa B40/day` (`30/mo`) via PMG Hub earns `RM 5` per successful clinic referral + `+5%` Bonus KPI. | **`PMG Hub`** (`patient/` + `fy2027-kpi-engine.js`) | 1-Tap PeKa B40 / IPH toggle in Clinical Encounter saves clinical notes locally/OneDrive (PDPA-isolated) while syncing anonymous count + `RM 5 × N` tally to Cloud KPI Vault. |
| **8. Public Medicare App (`>RM 50` Receipt Rule → `≥10%` Tx)** | Currently `<2.0%` (`0/2.5%` Unacceptable). | **`pmgareasales`** + **`pmg-pa-training`** + **`PMG Hub`** | Every customer spending **`> RM 50`** is invited to install Medicare App to use voucher — **strictly when no customer is waiting in queue**. |
| **9. Google Review (`5.00★`, min 250) & Glucose Screen (`≥9%` Tx)** | Review `≤4.69★` (`0%`), Glucose `<3%` (`1/5%` Bonus). | **`PMG Hub`** + **`pmgareasales`** | Counter & consult room QR standees + 7:30–10:30 AM chronic walk-in glucose checks + 1-tap post-POCT WhatsApp links. |
| **10. Front-Door Bulk Slow-Movers & `≥90%` Branch Audit** | Cycle `2.20m` (`RM 80.9k ≥180d`), Audit `Fair` (`6/15%`). | **`PMG Hub`** (`audit.js` / `inventory.js`) + **`pmgareasales`** (6S) | Bulk-display slow movers **right at front entrance**; freeze `>3.5m` manual POs; **zero eating in front of customers**; daily mini-vacuum dust cleanup. |

---

## 2. Ready-to-Paste Prompt #1 — `pmgareasales` Project (`WilliamChai1/pmgareasales`)

Open your **`pmgareasales`** project in Antigravity and paste the prompt below directly:

```markdown
/plan
Following our Post-Annual Meeting directives from the Directors and our Kota Sentosa (KS01) November 2026 MBR findings (85.0% PMS score; Total Sales RM 362k, HB RM 159.9k vs RM 182.2k Tier-3, Basket Size RM 42.85 vs new FY27 target RM 50–60, Medicare App <2% vs ≥10%, Audit Fair 75–79.9%), please plan and implement a strictly additive S.M.A.R.T. (Specific, Measurable, Accountable, Reliable, Time-bound) upgrade across `pmgareasales`:

> ⚠️ **CRITICAL NON-DESTRUCTIVE GUARDRAIL (MUST FOLLOW):**
> **DO NOT delete, overwrite, or replace any existing training modules**, clinical topics (`data/clinical_upsell_modules.js`, `data/dpos_catalog.js`, `data/dpos_localized_quizzes.js`, `data/dpos_week1.js`, `data/house_brands.js`), user accounts, `DailySales` records, or historical quiz/role-play completion scores. Extend existing arrays, rubrics, and UI views strictly additively!

### 1. Auto-Adjust Teammate Targets Using Existing AL Inputs (`app.js` & `backend/Code.gs`)
- Inspect `calculatePersonalWorkingDays()`, `renderPersonalDailyTargetCalculator()`, and `onPersonalAlInputChange()` in `app.js` (around lines 5217–5438) where teammates already key in `#personalAlMonthlyInput` (`monthlyAl`) and `#personalAlRemainingInput` (`upcomingAl`).
- **Fix Bug 1 (Fair Target Auto-Adjustment)**: Right now, taking Annual Leave (`monthlyAl`) keeps `ctx.fullTsTarget` / `ctx.fullHbTarget` unchanged and squeezes the unreduced monthly target into fewer remaining shifts (`tsRem / wd.netRemWorkDays`), creating an unrealistic daily spike after leave. Update the math so:
  - Baseline working shifts = `wd.baseMonthWorkDays` (`daysInMonth - 1.5 off/wk`).
  - Net working shifts after AL = `wd.netMonthWorkDays` (`baseMonthWorkDays - monthlyAl`).
  - Auto-adjusted personal monthly target = `Math.round(fullTarget * (wd.netMonthWorkDays / wd.baseMonthWorkDays))` for TS, HB, and HM!
  - Show both the **Auto-Adjusted Monthly Target (after AL)** and the **Remaining Daily Shift Target** (`(adjustedMonthlyTarget - mtdActual) / wd.netRemWorkDays`), while displaying how any AL-day store gap is shared across active on-duty store shifts so the branch still hits store target (`RM 360k TS / RM 182.2k HB`).
- **Fix Bug 2 (Cloud Sync for AL)**: Sync each teammate's `monthlyAl` and `upcomingAl` (`YYYY-MM` + `username`) via `backend/Code.gs` (`saveStaffAl` action & returned in `getDashboardData`) with `localStorage` fallback so the PIC Leaderboard, PNG Report (`renderReportCanvasNative`), and Daily Briefing (`openDailyBriefingModal` & `scripts/send_daily_briefing_cron.js`) automatically reflect each teammate's AL-adjusted targets on all devices.

### 2. FY27 Basket Size (`RM 50–60`) & Daily Counter KPI Trackers (`app.js` & `index.html`)
- Add a clear **Basket Size (TS) S.M.A.R.T. Gauge** on both the Store Summary and Personal Card comparing live MTD & Daily Basket Size (`TS / Cust`) against the Director's new **FY27 `RM 50.00 – RM 60.00` survival target** (highlighting teammates below `RM 40` Basket or `<40% HB`, e.g., coaching floor for sub-40% HB staff).
- Add lightweight daily shift quick-check indicators in the Daily Briefing & Dashboard for:
  - **Public Medicare App (`≥10%` of Transactions)**: Remind cashiers to invite every **`> RM 50` receipt customer** to install the Medicare App for voucher redemption **strictly when no customer is waiting in queue**.
  - **PeKa B40 Clinic Referral (`1/day` = `RM 5` incentive via PMG Hub)** & **5★ Google Review / Morning Glucose Check (`≥9%` tx)**.

### 3. Additively Extend DPOS Trilingual Voice Role-Play & Quizzes (`dpos.js`, `data/clinical_upsell_modules.js`, `.agents/agents/dpos-clinical-simulator.md`, `.agents/agents/frontline-upsell-coach.md`)
While keeping 100% of existing clinical topics and localized quizzes intact, extend the 100-point AI Role-Play evaluator prompt and customer objection logic to train and score all 5 Director Frontline Mandates (in BM, Mandarin, and English):
1. **Warm Small Talk + Genuine Empathy + Family-Circle Questioning (20 pts)**: Never ask cold symptom checklists only. Must express empathy first + ask if household members have similar symptoms (e.g., *"Aiyo, ada demam tinggi, mesti rasa susah. Saya bagi cara dan ubat yang cepat turunkan demam ya. Adakah ahli keluarga lain pun ada simptom yang sama?"*).
2. **Clinic-Standard 360° Treatment Plan (25 pts)**: Never answer from one angle only. Provide complete clinic-grade care (e.g., Fever = Medication + Fever Patch + Thermometer Check + Immune Supplement; Chronic/Commercial Milk buyer → soft education toward HB clinical nutrition like Nutri Alpha / Flexsure Gold).
3. **Official DPOS `2 HB + 1 HM` Formula (20 pts)**: Diagnose + Prescribe Medication, OTC, or Supplement including **2 House Brand (HB) + 1 High Margin (HM)** items to achieve the `RM 50–60` basket naturally.
4. **Respectful Pre-Prescription Consent, Soft Switch & Graceful Rejection (20 pts)**:
   - Explain **what** each medication/item is and **what it is for** BEFORE prescribing/packing, checking that the customer has no objection.
   - Use a soft, respectful tone to ask if they want to switch to a High Margin / House Brand option — **penalize hard-pushing**.
   - When the AI customer rejects an item, award full marks if the staff briefly shares its benefit, smiles, and says *"Tak apa / It's okay, kalau perlukan nanti boleh datang semula bila-bila masa!"*
5. **Smart Cross-Category PWP & >RM 50 App Close (15 pts)**:
   - If the customer is already buying multiple supplements, do **NOT** suggest another PWP supplement — suggest a **daily home-use PWP item (such as shampoo / personal care)** instead!
   - If the customer picks a non-HB item that has a similar item on PWP, inform them of the PWP deal.
   - If total basket `> RM 50` (and no queue), invite them to install the **Public Medicare App** to claim their voucher.

### 4. Upgrade 6S Gondola & Store Audit Workflow (`app.js` `render6sSection` & `.agents/agents/operational-compliance-agent.md`)
Add explicit daily/weekly compliance verification badges & photo prompts for:
- **Front-Door Bulk Slow-Moving Display**: Slow-moving / ≥180-day stock arranged in bulk right at the front entrance visible as soon as the door opens.
- **Pre-Counter PWP Setup**: PWP items and PWP list placed **before** the checkout counter (so queuing customers browse before paying).
- **Mini-Vacuum Dust Check & Zero Eating Rule**: Dust-free shelves + strict confirmation of **no eating in the outlet except during rest time in the back area (never in front of customers)**.

Validate all modified JS files with `node --check` and bump `sw.js` `CACHE_NAME` + `index.html` `?v=` cache-busters consistently.
```

---

## 3. Ready-to-Paste Prompt #2 — `pmg-pa-training` Project (`WilliamChai1/pmg-pa-training`) — 100% Non-Destructive & Additive

Open your **`pmg-pa-training`** project in Antigravity and paste the prompt below directly:

```markdown
/plan
Following our Post-Annual Meeting message from the Directors and our Kota Sentosa (KS01) November 2026 MBR review, please plan and implement a **strictly additive** S.M.A.R.T. (Specific, Measurable, Accountable, Reliable, Time-bound) Frontline PA Mastery expansion inside `pmg-pa-training` (bilingual Bahasa Melayu + English, prioritizing clear Bahasa Melayu for frontline PAs) so every teammate achieves the `≥80%` Training KPI, lifts Basket Size from `RM 42.85` to `RM 50–60`, and raises every PA above `40–45%` House Brand share:

> ⚠️ **CRITICAL NON-DESTRUCTIVE GUARDRAIL — RETAIN 100% OF CURRENT MODULES (MUST FOLLOW):**
> 1. **First, inspect the entire existing codebase** (all current training modules, clinical/product topics, quiz question banks, UI tabs/navigation, user accounts, and `localStorage` / cloud progress keys).
> 2. **DO NOT delete, overwrite, or replace any existing training modules**, lessons, quizzes, module IDs, UI features, or historical staff completion/quiz scores! Every single existing training module currently in the app is mandatory and MUST remain 100% intact and accessible.
> 3. Implement all new Post-Annual Meeting content **strictly additively** as a **new dedicated Track / Category Tab** (e.g., **"🎯 FY2027 Hala Tuju & S.M.A.R.T. SOP"** alongside the existing Core Training Modules tab/list), using new non-colliding IDs (`fy27_smart_01` through `fy27_smart_08`) so zero existing progress or data is ever lost or reset.

### 1. Add New Additive Track: "FY2027 Hala Tuju & S.M.A.R.T. SOP" (8 Micro-Modules in BM + EN, Alongside Existing Modules)
Keep all existing training modules untouched, and add this new 8-module track with interactive Sarawak/Malaysian pharmacy dialogues and `≥80%`-pass quizzes covering all 8 Director Mandates:

- **Modul Baru 1 (`fy27_smart_01`) — Mengapa Saiz Bakul Mesti Capai RM 50–60 Pada Tahun 2027 (Mindset & Ekonomi)**:
  - Explain the 2027 economic headwinds (China pausing Malaysian palm oil imports until July 2027, market & palm oil price drop, customer spending caution, plus government minimum wage increase pressuring small/retail companies).
  - Connect why lifting Basket Size (`TS`) to **RM 50–60** while protecting transaction count is essential for company survival, job security, annual salary increments, and higher monthly commissions.

- **Modul Baru 2 (`fy27_smart_02`) — Profesionalisme Kedai, Inisiatif & Seni *Small Talk***:
  - **Peraturan Tegas**: Dilarang makan di ruang kedai kecuali waktu rehat di bilik belakang — **jangan sesekali makan di hadapan pelanggan**.
  - Step out from behind the counter proactively within 3 seconds to welcome customers.
  - **Utamakan Transaksi & Kepercayaan**: New customers may lack confidence at first — use a warm, soft tone and natural *small talk* so they feel cared for and return repeatedly.

- **Modul Baru 3 (`fy27_smart_03`) — Teknik Menyoal Dengan Empati & Saringan Seisi Keluarga**:
  - Contrast robotic symptom-only questioning vs warm clinical empathy + family check:
    - *Script wajib*: *"Aiyo, ada demam tinggi, mesti rasa susah / sakit badan. Saya bagi cara dan ubat yang cepat turunkan demam ya. Adakah ahli keluarga lain di rumah pun ada simptom yang sama?"*
  - Interactive drill across 6 common walk-in cases (Fever, Cough & Flu, Gastric/GERD, Joint Pain, Eczema/Itch, Chronic Fatigue).

- **Modul Baru 4 (`fy27_smart_04`) — Pelan Rawatan Setaraf Klinik (360°) & Formula Rasmi DPOS (`2 HB + 1 HM`)**:
  - Never answer from one angle only. Train complete clinic-standard care plans:
    - *Fever 360°*: Fever Medication + Cooling Fever Patch + Thermometer Check/Kit + Vitamin C / Immune Supplement.
    - *Commercial Milk Switch*: Respectfully educate commercial adult/pediatric milk buyers on higher-value HB clinical nutrition (e.g., Nutribridge Flexsure Gold / Nutri Alpha).
  - Enforce the official **DPOS** structure: **D**iagnose → **P**rescribe Medication, **O**TC or **S**upplement (**including 2 House Brand [HB] + 1 High Margin [HM] products**).

- **Modul Baru 5 (`fy27_smart_05`) — Terangkan Sebelum Preskripsi, Tukar Jenama Secara Lembut & Terima Penolakan Dengan Hormat**:
  - **Step 1 (Pre-Consent)**: Always explain *what* medication/item you are giving and *what it does* BEFORE packing/prescribing; proceed when the customer shows no rejection.
  - **Step 2 (Soft HM/HB Switch)**: Ask softly and respectfully if they would like to switch to a High Margin / House Brand option — **zero hard-pushing**.
  - **Step 3 (Graceful Rejection)**: If a customer declines an item, briefly mention its health benefit, smile respectfully, and say: *"Tak apa tuan/puan, tiada masalah — kalau perlukan nanti, jemput datang semula bila-bila masa ya!"*

- **Modul Baru 6 (`fy27_smart_06`) — Strategi Bijak PWP & Susunan Sebelum Kaunter**:
  - **Cross-Category Intelligence**: If a customer is already buying several supplements, do **NOT** push another PWP supplement — recommend a practical **home-use PWP item (such as shampoo / body wash / oral care)**!
  - **Equivalent Alert**: If a customer picks a non-house-brand item and a similar item is currently on PWP promo, politely inform them so they save money.
  - **Visual Merchandising**: Keep PWP items & PWP price list **before the checkout counter**; arrange slow-moving stock **in bulk right at the front entrance** where customers see it immediately when the door opens.

- **Modul Baru 7 (`fy27_smart_07`) — Sasaran Harian Kaunter: Aplikasi Medicare (`>RM 50`), Google Review 5★, Glukosa & PeKa B40 (`RM 5`)**:
  - **>RM 50 Medicare App Rule**: Every customer spending **`> RM 50`** must be invited to install the **PMG Public Medicare App** to claim/use their voucher — **ONLY when no other customer is waiting in queue** (Target: `≥10%` of transactions).
  - **PeKa B40 Daily Target**: Spot 1 eligible B40 customer/day (`≥40` years old / B40 criteria) and refer to clinic via **PMG Hub** (`RM 5` cash incentive per successful clinic referral!).
  - **5★ Google Review** & **Morning Free Glucose Check (`≥9%` tx)**.

- **Modul Baru 8 (`fy27_smart_08`) — Latihan Pemulihan Khas (*Buddy Coaching* & Simulasi Bakul RM 50–60)**:
  - Dedicated fast-checkout recovery drills for PAs with high transaction volume but `<40% HB` or `<RM 40` Basket (modeled on pairing with top 49% HB / RM 49+ Basket seniors for 15-min weekly DPOS roleplay).

### 2. Additive S.M.A.R.T. Progress View & Branch KPI Readiness Summary
- Preserve all existing module completion & quiz score records untouched, and display progress across **both** the **Existing Core Training Modules** and the **New FY2027 S.M.A.R.T. Track**, with a 1-click **Branch Training Readiness Summary** (`≥80%` overall pass rate) that the PIC can enter into PMG Hub KPI #16 (Training `5.0%`).
```
