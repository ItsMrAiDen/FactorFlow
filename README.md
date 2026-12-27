# FactorFlow

![React](https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178c6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-06b6d4?logo=tailwindcss&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-6-646cff?logo=vite&logoColor=white)
![PWA](https://img.shields.io/badge/PWA-Offline--First-0f766e)
![License: MIT](https://img.shields.io/badge/License-MIT-slate)

**An offline-first Progressive Web App (PWA) for managing supplier invoices ("factors"), purchase histories, and installment settlements across desktop and mobile.**

FactorFlow works immediately out of the box with zero backend required — starting completely empty so anyone can launch it locally or install it as a standalone app and enter their own data privately. For teams and multi-device workflows, optional Firebase integration enables seamless offline-capable synchronization between phone and desktop.

> **Localization:** FactorFlow features a **Persian (RTL)** interface with native **Jalali + Gregorian** dual calendar support, **Toman / Rial** dual-currency formatting, and bundled `Vazirmatn` typography for crisp offline rendering.

---

## Key Capabilities

- **Multi-User Cloud Accounts & Sync:** Built-in Email & Password authentication (via Firebase Auth) isolates every user's data under `users/{uid}` in Firestore, allowing anyone using the hosted app to create an account and sync their own phone and desktop privately — both online and offline.
- **Department-Scoped Accounting:** Separate supplier directories, invoice ledgers, and settlement bars for two distinct departments alongside a unified store-wide summary.
- **Installment & Overpayment Tracking:** Record partial or full settlements (`Cash`, `Bank Transfer`, `Card`, `Check`, `Other`), settle balances in one click, and automatically track overpayments when payments exceed an invoice total.
- **Permanent Sequential Serials:** Every invoice receives an immutable `#1, #2, #3...` serial number alongside printed vendor invoice numbers for instant search and auditing.
- **Smart Invoice Capture (Photo, Text & Optional AI):**
  - **Receipt Photo Scanner:** Compresses photos client-side via HTML5 Canvas (`1200px` scan payload + `<120 KB` archived receipt copy) with optional **Google Gemini (`gemini-2.5-flash`)** structured JSON extraction.
  - **Unstructured Text Parser:** Paste raw invoice notifications from messaging apps or OCR tools; extracts supplier, department, date, total amount (including automatic Rial-to-Toman conversion), and product summaries via Gemini AI or the built-in offline heuristic parser.
- **Analytics & Monthly Drill-Downs:** Pure-CSS visualizations tracking monthly spending trends (6- and 12-month Jalali views), top suppliers, open debt rankings, payment method breakdowns, and per-company analytics.
- **Automatic Local Backups & Exports:** Maintains rolling versioned `IndexedDB` snapshots (including receipts) with one-click restore, manual JSON export/import, and UTF-8 Excel-ready CSV exports.
- **PIN Lock Screen:** Touch- and keyboard-friendly 4–6 digit PIN gate (required in Local Mode, optional quick device lock in Cloud Account Mode) using salted SHA-256 hashing.

---

## Architecture & Engineering Highlights

- **Zero-Bloat UI Architecture:** Built strictly with React 19, TypeScript, Tailwind CSS v4, and Lucide icons — charts, progress bars, and animations use pure CSS without heavy third-party visualization or animation runtimes.
- **Code-Split Optional Integrations:** `@google/genai` and `firebase/firestore` are dynamically imported only when invoked or configured, keeping initial bundle payloads minimal.
- **Decoupled Binary Storage:** Compressed receipt images reside in a dedicated `receipts` store/subcollection and are fetched lazily on preview so directory and ledger views remain instantaneous at scale.
- **Installable Offline-First PWA:** A custom Vite build plugin emits `sw.js`, precaching the application shell and local fonts for reliable offline execution on desktop and mobile browsers.

---

## Project Structure

```text
├── public/                 # PWA manifest, SVG favicon, and app icons
├── src/
│   ├── components/         # Accessible RTL views, pure-CSS charts, and shared ModalShell
│   ├── lib/
│   │   ├── idbStore.ts     # Native IndexedDB repository (companies, factors, payments, receipts, backups)
│   │   ├── firebaseClient.ts # Lazy-loaded Firebase App, Auth, and Firestore persistent cache
│   │   ├── firebaseAuth.ts # Email/password auth, registration, password reset, and sign-out
│   │   ├── firestoreStore.ts # Per-user Firestore repository scoped under users/{uid}
│   │   ├── scanner.ts      # HTML5 Canvas image compression & Gemini structured extraction
│   │   ├── factorTextParser.ts # Offline Persian/English heuristic invoice parser
│   │   ├── analytics.ts    # Monthly Jalali aggregations, debt rankings, and KPIs
│   │   ├── backups.ts      # Deduplicated rolling snapshot engine & restore helpers
│   │   ├── jalali.ts       # Jalali <-> Gregorian date conversion utilities
│   │   └── auth.ts         # Salted SHA-256 PIN verification and session locking
│   ├── App.tsx             # Application state, routing, and storage orchestration
│   └── types.ts            # Strict domain models and localization maps
├── .env.example            # Optional environment configuration template
├── SETUP.md                # Detailed setup guide (Firebase sync, Gemini key, Vercel/Netlify)
└── vite.config.ts          # Vite configuration + offline PWA service worker generator
```

---

## Getting Started

Every fresh installation begins with an empty database so you can start entering your own suppliers and invoices immediately.

### Prerequisites
- [Node.js](https://nodejs.org/) v18+

### Run Locally
```bash
git clone https://github.com/ItsMrAiDen/FactorFlow.git
cd FactorFlow
npm install
npm run dev
```
Open **http://localhost:5173** in your browser and create your 4–6 digit PIN on first launch.

### Production / Installable Offline PWA Build
```bash
npm run build
npm run serve
```
Open **http://localhost:4173** in Chrome or Edge and click the **Install** icon in the address bar to install FactorFlow as a standalone desktop application.

> **Try with Demo Data:** Open **Settings → Sample Data** at any time to load realistic sample suppliers, multi-month factors, and installment payments — and remove them in one click without affecting real entries.

---

## Optional Configuration (`.env`)

Copy `.env.example` to `.env` for environment-level customization (never commit `.env`):

| Variable(s) | Purpose |
| --- | --- |
| `VITE_APP_PIN` | Pre-configures a shared 4–6 digit PIN (if omitted, each user creates their own PIN on first run). |
| `VITE_GEMINI_API_KEY` | Enables AI invoice scanning across devices (users can also enter a personal key locally in Settings). |
| `VITE_FIREBASE_*` | Enables multi-user Email/Password accounts and automatic offline-capable Cloud Sync across desktop and mobile (`users/{uid}`). |

For step-by-step instructions on Firebase Firestore rules, phone + desktop sync, and free deployment to Vercel or Netlify, see **[SETUP.md](./SETUP.md)**.

---

## Tech Stack

- **Core:** React 19, TypeScript, Vite 6, Tailwind CSS v4
- **UI & Typography:** Lucide React, `@fontsource/vazirmatn`
- **Storage:** Browser `IndexedDB` (default) · Firebase Firestore (optional cloud sync)
- **AI Extraction:** Google Gemini API (`@google/genai` — `gemini-2.5-flash`, optional)

---

## License

Licensed under the [MIT License](./LICENSE).
