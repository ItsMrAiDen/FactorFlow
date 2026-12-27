# FactorFlow

![React](https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178c6?logo=typescript&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Neon-336791?logo=postgresql&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-06b6d4?logo=tailwindcss&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-6-646cff?logo=vite&logoColor=white)
![PWA](https://img.shields.io/badge/PWA-Offline--First-0f766e)
![License: MIT](https://img.shields.io/badge/License-MIT-slate)

**An offline-first full-stack Progressive Web App (PWA) for managing supplier invoices ("factors"), purchase histories, and installment settlements across desktop and mobile.**

FactorFlow runs in two seamless modes:
- **Zero-Setup Local Mode:** Works immediately out of the box using browser `IndexedDB` — starting completely empty so anyone can launch it locally (or double-click `Start-FactorFlow.bat` / `.command`) and store their own private data offline.
- **Full-Stack Cloud Sync Mode (PostgreSQL + REST API):** When deployed on Vercel with Neon PostgreSQL attached (`POSTGRES_URL` / `DATABASE_URL`), anyone can create an Email + Password account and sync their invoices across phone and desktop — working seamlessly **both online and offline** via an `IndexedDB` cache and background sync outbox.

> **Bilingual (English / Persian):** FactorFlow features an instant top-bar **Persian (RTL) / English (LTR)** switcher (`dir="rtl"` / `dir="ltr"`) across all screens, dates (Jalali + Gregorian), charts, CSV exports, and API error messages, with **Toman / Rial** dual-currency formatting and bundled `Vazirmatn` typography for crisp offline rendering.

---

## Key Capabilities

- **Multi-User Accounts & Offline-First Sync:** Built-in Email & Password authentication backed by a TypeScript REST API (`/api/auth`, `/api/sync`, `/api/receipts`) and PostgreSQL (`ff_users`, `ff_companies`, `ff_factors`, `ff_payments`, `ff_receipts`). Every mutation writes immediately to local `IndexedDB` and syncs automatically via an offline outbox queue when online.
- **Department-Scoped Accounting:** Separate supplier directories, invoice ledgers, and settlement bars for two distinct departments alongside a unified store-wide summary.
- **Installment & Overpayment Tracking:** Record partial or full settlements (`Cash`, `Bank Transfer`, `Card`, `Check`, `Other`), settle balances in one click, and automatically track overpayments when payments exceed an invoice total.
- **Permanent Sequential Serials:** Every invoice receives an immutable `#1, #2, #3...` serial number alongside printed vendor invoice numbers for instant search and auditing.
- **Smart Invoice Capture (Photo, Text & Optional AI):**
  - **Receipt Photo Scanner:** Compresses photos client-side via HTML5 Canvas (`1200px` scan payload + `<120 KB` archived receipt copy) with optional **Google Gemini (`gemini-2.5-flash`)** structured JSON extraction.
  - **Unstructured Text Parser:** Paste raw invoice notifications from messaging apps or OCR tools; extracts supplier, department, date, total amount (including automatic Rial-to-Toman conversion), and product summaries via Gemini AI or the built-in offline heuristic parser.
- **Analytics & Monthly Drill-Downs:** Pure-CSS visualizations tracking monthly spending trends (6- and 12-month Jalali views), top suppliers, open debt rankings, payment method breakdowns, and per-company analytics.
- **Automatic Local Backups & Exports:** Maintains rolling owner-scoped `IndexedDB` snapshots (including receipts) with one-click restore, manual JSON export/import, and UTF-8 Excel-ready CSV exports.
- **PIN Privacy Lock:** Touch- and keyboard-friendly 4–6 digit PIN gate (required in Local Mode, optional quick counter lock in Cloud Account Mode) using salted SHA-256 hashing.

---

## Architecture & Engineering Highlights

- **Custom TypeScript REST API & Relational PostgreSQL Schema:**
  - Salted `crypto.scrypt` password hashing (`timingSafeEqual`) and HMAC-SHA256 signed `HttpOnly` session cookies (`api/_lib/auth.ts`).
  - Automatic idempotent PostgreSQL schema creation with composite `(user_id, id)` primary keys and transactional batch sync (`api/sync.ts`).
- **Offline-First Cache + Outbox Queue (`src/lib/cloudStore.ts`):** Reads render instantaneously from per-user `IndexedDB` caches (`cloudSnapshots`, `cloudReceipts`), while offline edits queue in `syncOutbox` and flush automatically on reconnect or window focus.
- **Zero-Bloat UI Architecture:** Built strictly with React 19, TypeScript, Tailwind CSS v4, and Lucide icons — pure-CSS charts and progress bars with zero heavy charting or animation runtimes, and dynamically code-split `@google/genai`.
- **Installable Offline PWA:** Custom Vite build plugin emits `sw.js`, precaching the application shell and local fonts while excluding `/api/*` endpoints from stale caching.

---

## Project Structure

```text
├── api/                    # Vercel Serverless TypeScript REST API
│   ├── _lib/
│   │   ├── db.ts           # Neon Postgres pool, transactions, and auto schema bootstrap
│   │   └── auth.ts         # scrypt password hashing & HMAC-SHA256 HttpOnly cookie sessions
│   ├── auth.ts             # Register, login, logout, password change & reset endpoints
│   ├── health.ts           # Runtime capability check (cloudEnabled / emailResetEnabled)
│   ├── sync.ts             # Transactional sync outbox & full per-user snapshot endpoint
│   └── receipts.ts         # Lazy per-user receipt blob fetch endpoint
├── public/                 # PWA manifest, SVG favicon, and app icons
├── src/
│   ├── components/         # Accessible RTL/LTR views, AuthScreen, pure-CSS charts, ModalShell
│   ├── lib/
│   │   ├── i18n.ts         # Persistent bilingual FA/EN store & localized domain maps
│   │   ├── idbStore.ts     # Native IndexedDB repository (local store + cloud cache & outbox)
│   │   ├── cloudAuth.ts    # Session client with offline cached user fallback
│   │   ├── cloudStore.ts   # Optimistic offline-first sync client scoped per uid
│   │   ├── scanner.ts      # HTML5 Canvas compression & Gemini structured extraction
│   │   ├── factorTextParser.ts # Offline Persian/English heuristic invoice parser
│   │   └── analytics.ts    # Monthly Jalali aggregations, debt rankings, and KPIs
│   ├── App.tsx             # Application routing, auth/PIN gates, and sync lifecycle
│   └── types.ts            # Strict domain models and localization maps
├── Start-FactorFlow.bat    # Windows 1-click local launcher
├── Start-FactorFlow.command # macOS 1-click local launcher
├── .env.example            # Optional environment configuration template
├── SETUP.md                # Full deployment guide (Vercel + Neon Postgres + PWA install)
└── vite.config.ts          # Vite configuration + offline PWA service worker generator
```

---

## Getting Started

Every fresh installation begins with an empty database so you can start entering your own suppliers and invoices immediately.

### Prerequisites
- [Node.js](https://nodejs.org/) v18+

### 1-Click Local Launch (Windows / macOS)
1. Download or clone the repository:
   ```bash
   git clone https://github.com/ItsMrAiDen/FactorFlow.git
   cd FactorFlow
   ```
2. Double-click **`Start-FactorFlow.bat`** (Windows) or **`Start-FactorFlow.command`** (macOS) — it installs dependencies, builds the app on first run, starts the server, and opens FactorFlow in your browser automatically.

Or run manually from a terminal:
```bash
npm install
npm run build
npm run serve
```
Open **http://localhost:4173** in Chrome or Edge and click **Install** in the address bar to install FactorFlow as a desktop app.

> **Try with Demo Data:** Open **Settings → Sample Data** at any time to load realistic sample suppliers, multi-month factors, and installment payments — and remove them in one click without affecting real entries.

---

## Cloud Sync Deployment (Vercel + Neon PostgreSQL)

1. Import **`ItsMrAiDen/FactorFlow`** in [Vercel](https://vercel.com/).
2. Open your Vercel project → **Storage → Create Database → Neon (Serverless Postgres)** → connect it to your project (`POSTGRES_URL` / `DATABASE_URL` is added automatically).
3. *(Recommended)* Add `AUTH_SECRET` (any long random string) under **Settings → Environment Variables**.
4. Deploy! Any user opening your live URL can create an Email + Password account, install the PWA onto their phone and desktop, work online or offline, and sync their account across devices.

See **[SETUP.md](./SETUP.md)** for full details on optional password-reset emails (`RESEND_API_KEY`), Gemini AI setup, and local `.env` customization.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 6, Tailwind CSS v4, Lucide React, `@fontsource/vazirmatn`
- **Backend API:** Vercel Serverless Functions (Node.js TypeScript)
- **Database & Sync:** PostgreSQL (`@neondatabase/serverless` on Neon) + browser `IndexedDB` offline cache & outbox
- **Optional AI Extraction:** Google Gemini API (`@google/genai` — `gemini-2.5-flash`)

---

## License

Licensed under the [MIT License](./LICENSE).
