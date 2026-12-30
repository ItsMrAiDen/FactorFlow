# FactorFlow

![React](https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178c6?logo=typescript&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Neon-336791?logo=postgresql&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-06b6d4?logo=tailwindcss&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-6-646cff?logo=vite&logoColor=white)
![Bilingual](https://img.shields.io/badge/Language-English%20%7C%20Persian-0f766e)
![PWA](https://img.shields.io/badge/PWA-Offline--First-0f766e)
![License: MIT](https://img.shields.io/badge/License-MIT-slate)

**A fast, offline-first full-stack Progressive Web App (PWA) purpose-built for drugstores and pharmacies to manage supplier invoices ("factors"), product purchases, receipt photos, and installment payment settlements across desktop and mobile.**

Available in both **English (LTR)** and **Persian (RTL)** with an instant one-click language switcher at the top of every screen, FactorFlow works seamlessly across two storage modes:
- **Zero-Setup Local Mode:** Works immediately out of the box using browser `IndexedDB` — starting with an empty store so anyone can double-click `Start-FactorFlow.bat` / `.command` (or run Vite) and keep private pharmacy records locally offline.
- **Full-Stack Cloud Sync Mode (PostgreSQL + REST API):** When deployed on Vercel with Neon PostgreSQL (`DATABASE_URL` / `POSTGRES_URL`), users can register private Email + Password accounts and synchronize their pharmacy invoices and receipt images between smartphone and laptop — functioning reliably **both online and offline** via a local `IndexedDB` cache and background outbox queue.

---

## Key Features

### 1. Drugstore Department Management
- **Two Isolated Pharmacy Departments:**
  - **Medicine & Pharmaceuticals:** Tracks prescription drugs, OTC medications, medical supplies, and pharmaceutical distributors.
  - **Cosmetics, Beauty & Personal Care:** Tracks skincare, makeup, toiletries, and personal care suppliers.
- **Live Department & Store Totals:** View company counts, total billed, total paid, and remaining balances per department alongside a unified **Combined Store Totals** bar with pure-CSS progress indicators.
- **One-Click Header Switcher:** Jump directly between Medicine and Cosmetics from the top header without losing workflow focus.

### 2. Full Bilingual Support (English & Persian) & Light / Dark Theme
- **Instant Top-Bar Language Switcher (`English` ↔ `فارسی`):** Available on the Sign-In screen, PIN Lock screen, and main navigation bar. Switching updates document direction (`dir="ltr"` / `dir="rtl"`), UI copy, chart axes, validation messages, API responses (`X-App-Lang`), sample datasets, and CSV column headers in real time.
- **Light, Dark & System Theme Modes:** Accessible one-click Light/Dark toggle in the top header, Sign-In, and PIN Lock screens (plus **Light / Dark / System** selector in **Settings**), with automatic OS `prefers-color-scheme` detection, zero-flash pre-render initialization, WCAG-compliant contrast, visible keyboard focus rings, and `prefers-reduced-motion` support.
- **Calendar & Currency Localization:** Supports **Gregorian** dates in English mode and **Jalali (Shamsi) + Gregorian** dual calendar formatting in Persian mode, paired with lossless **Toman + Rial** currency formatting (`1 Toman = 10 Rial`).

### 3. Supplier Directory & Invoice ("Factor") Ledger
- **Department-Scoped Company Directory:** Add, edit, and safely delete suppliers/contacts (`Distributor`, `Wholesaler`, `Sales Rep`, `Vendor`, `Other`) with cascade confirmation prompts, instant search, and filter tabs (`All`, `Unsettled`, `Settled`).
- **Permanent Sequential Serials:** Assigns an immutable sequential serial number (`#1, #2, #3...`) to every invoice alongside printed vendor factor numbers for fast lookup and auditing.
- **Balance Direction & Automatic Overpayment Handling:** Supports both **`We Owe`** (standard purchases) and **`They Owe`** invoices, automatically flipping settlement badges to overpayment states if recorded payments exceed an invoice total.
- **Responsive Across Devices:** Renders a dense desktop table on larger screens and automatically adapts to stacked touch-friendly cards on smartphones.

### 4. Interactive Factor Details & Per-Factor Installment Settlements
- **Full Products, Items & Notes Drawer:** Expand any factor row or card (or click any factor in Analytics) to view the complete untruncated items description, factor notes, receipt photo preview, and settlement ledger in a dedicated **Factor Details Modal** or inline drawer.
- **Interactive Settlement Payments:** Click any recorded payment (`Date Paid`, `Amount`, `Payment Method`: `Cash`, `Bank Transfer`, `Card`, `Check`, `Other`, `Reference #`, `Notes`) to edit it immediately, click **Settlements** to jump directly to payments, or click **Settle Remaining** to auto-fill the remaining balance with today's date.
- **Instant Recalculation & Sorting:** Sort factors by **Newest Date**, **Oldest Date**, **Highest Total**, or **Highest Remaining Balance**; every payment recalculates status badges, company totals, and store summaries in real time.

### 5. Smart AI Invoice Scanner & Unstructured Text Parser
- **Photo Scanner + Compressed Receipt Storage:** Capture invoice photos directly from a mobile camera (`capture="environment"`) or upload files from desktop. Images are compressed client-side via HTML5 Canvas (`1200px` max width at `0.75` JPEG quality for scanning, plus an optional `<120 KB` archived receipt copy for lazy-loaded viewing).
- **Gemini AI Extraction (`gemini-2.5-flash`):** Dynamically loads `@google/genai` only when scanning to extract department (`medicine` vs. `cosmetics`), supplier name, factor number, date, grand total (converting Rials to Tomans automatically), purchased products summary, direction, and notes — highlighting auto-filled inputs for human review before saving.
- **Raw Invoice Text Parser (Online AI + Offline Fallback):** Paste cluttered invoice messages from SMS, WhatsApp, or OCR tools directly into the **Quick AI Factor Entry** or **Add Factor** modal. Works with Gemini AI for noisy text or falls back to the built-in Persian/English heuristic & pharmacy product-keyword parser completely offline.

### 6. Interactive Multi-Period Analytics & Drill-Downs
- **9 Timeframes + Custom Date Range:** Explore store-wide or department analytics across **Daily**, **Weekly**, **1 Month**, **3 Months**, **6 Months**, **9 Months**, **12 Months**, **All Time**, and **Custom** date ranges (Gregorian calendar in English mode, Jalali/Shamsi + Gregorian in Persian mode).
- **Single & Multi-Bar Chart Selection:** By default (with no bars selected), charts show the overall summary and factors for the entire timeframe; click one or multiple bars to aggregate and drill into specific intervals, or clear filters to return to the full period.
- **Interactive Payment Methods & Sortable Factor Lists:** Click any payment method (`Cash`, `Bank Transfer`, `Card`, `Check`, `Other`) to list its settlement payments and jump directly to that factor's settlements drawer, and sort ranked/period factor lists by **Amount**, **Newest Date**, **Oldest Date**, or **Remaining Balance** with full detail modals on click.
- **Per-Company Analytics Tab:** Dedicated analytics inside every supplier page featuring the same interactive timeframes, multi-bar filtering, settlement breakdowns, and sortable factor timelines.

### 7. Multi-Device Sync, Local Backups & Exports
- **Offline-First Sync Engine:** Renders instantaneously from per-user `IndexedDB` caches (`cloudSnapshots`, `cloudReceipts`) while queuing offline edits in `syncOutbox` and flushing automatically on reconnect or tab focus.
- **Automatic In-Browser Snapshots:** Retains up to **10 automatic** and **12 manual/safety** (`pre-restore`, `pre-import`) snapshots per account inside `IndexedDB` (including receipt attachments) with one-click restoration.
- **Portable JSON & Excel-Ready CSV Exports:** Export or import complete `.json` backups (with optional receipt blobs), and download UTF-8 BOM `.csv` spreadsheets scoped to Medicine, Cosmetics, or the full store.

### 8. Security & Privacy Architecture
- **Multi-User Authentication:** Salted `crypto.scrypt` password hashing (`timingSafeEqual`), `HttpOnly` HMAC-SHA256 session cookies, in-app password change, and optional forgot-password email recovery (`Resend`).
- **4-to-6 Digit PIN Privacy Gate:** Touch- and keyboard-friendly keypad lock screen hashed with salted `SHA-256` in `localStorage` and session-unlocked per tab — mandatory in Local Mode and available as an optional counter lock in Cloud Mode.
- **Opt-In Sample Data & Clean Default Reset:** Starts cleanly with zero sample data; evaluators can load bilingual pharmacy demo datasets, clear sample records without affecting real entries, or **Reset All to Default** anytime (automatically saving an in-browser safety backup first).

---

## Architecture & Tech Stack

- **Frontend:** React 19, TypeScript 5.7, Vite 6, Tailwind CSS v4, Lucide React, `@fontsource/vazirmatn`
- **Backend API:** Vercel Serverless Functions (Node.js TypeScript)
- **Database & Sync:** PostgreSQL (`@neondatabase/serverless` on Neon — auto-creates composite `(user_id, id)` tables) + native browser `IndexedDB` offline cache & outbox
- **AI Integration:** Dynamically code-split Google Gemini SDK (`@google/genai`, `gemini-2.5-flash`) + pure HTML5 Canvas image compression
- **PWA & Zero-Bloat Charts:** Pure-CSS progress bars and stacked charts (zero heavy chart/animation/OCR runtimes) and custom Vite Service Worker precaching (`/sw.js`, excluding `/api/*`)

```text
├── api/                         # Vercel Serverless TypeScript REST API
│   ├── _lib/
│   │   ├── db.ts                # Neon Postgres pool, transactions & auto schema bootstrap
│   │   └── auth.ts              # scrypt password hashing, HMAC-SHA256 cookies & request locale helper
│   ├── auth.ts                  # Register, login, logout, password change & reset endpoints
│   ├── health.ts                # Runtime capability check (cloudEnabled / emailResetEnabled)
│   ├── sync.ts                  # Transactional outbox batch sync & per-user snapshot endpoint
│   └── receipts.ts              # Lazy per-user receipt image fetch endpoint
├── public/                      # PWA manifest, SVG favicon & app icons
├── src/
│   ├── components/              # Bilingual RTL/LTR UI components, charts, AuthScreen & modals
│   ├── lib/
│   │   ├── i18n.ts              # Persistent EN/FA language store & domain label maps
│   │   ├── theme.ts             # Persistent Light/Dark/System theme store & meta sync
│   │   ├── idbStore.ts          # Native IndexedDB storage, snapshots, cloud cache & outbox
│   │   ├── cloudAuth.ts         # Session API client with offline cached-user support
│   │   ├── cloudStore.ts        # Offline-first optimistic cloud repository scoped per uid
│   │   ├── scanner.ts           # HTML5 Canvas compression & Gemini photo/text extraction
│   │   ├── factorTextParser.ts  # Offline Persian/English heuristic invoice parser
│   │   ├── analytics.ts         # Multi-period (daily/weekly/monthly/custom) series & KPI aggregations
│   │   ├── backups.ts           # Rolling local snapshot creation, pruning & restoration
│   │   ├── sampleData.ts        # Bilingual English/Persian pharmacy demo dataset generator
│   │   └── storage.ts           # Unified Local/Cloud storage facade & CSV/JSON exporters
│   ├── App.tsx                  # Auth/PIN gates, routing & background sync lifecycle
│   └── types.ts                 # Strict TypeScript domain models
├── Start-FactorFlow.bat         # Windows 1-click local launcher
├── Start-FactorFlow.command     # macOS 1-click local launcher
├── SETUP.md                     # Detailed deployment guide (Vercel + Neon Postgres + PWA)
└── vite.config.ts               # Vite configuration + offline PWA service worker generator
```

---

## Getting Started

Every fresh installation begins with an empty database so pharmacies and evaluators can enter their own suppliers and invoices immediately.

### Prerequisites
- [Node.js](https://nodejs.org/) v18+

### Option 1: 1-Click Local Launch (Windows / macOS)
1. Clone or download the repository:
   ```bash
   git clone https://github.com/ItsMrAiDen/FactorFlow.git
   cd FactorFlow
   ```
2. Double-click **`Start-FactorFlow.bat`** (Windows) or **`Start-FactorFlow.command`** (macOS) — it installs dependencies, builds the production app on first run, starts the local server, and opens FactorFlow in your browser.

Or run manually from a terminal:
```bash
npm install
npm run build
npm run serve
```
Open **http://localhost:4173** in Chrome or Edge and click **Install** in the address bar to install FactorFlow as a desktop PWA.

### Option 2: Cloud Sync Deployment (Free Vercel + Neon PostgreSQL)
1. Import **`ItsMrAiDen/FactorFlow`** in [Vercel](https://vercel.com/) (Framework Preset: **Vite**) and click **Deploy**.
2. Open the Vercel project → **Storage → Create Database → Neon (Serverless Postgres)** → link it to your project (`POSTGRES_URL` / `DATABASE_URL` is injected automatically).
3. Go to **Settings → Environment Variables** and add `AUTH_SECRET` (any long random string).
4. Redeploy once (`Deployments → ⋮ → Redeploy`) so the backend activates. Anyone opening your URL can create an account, install the PWA on desktop and mobile, work offline or online, and sync their pharmacy invoices across devices.

See **[SETUP.md](./SETUP.md)** for optional **Resend** password-reset setup, **Gemini API** configuration, and environment variables.

---

## License

MIT — see [LICENSE](./LICENSE).
