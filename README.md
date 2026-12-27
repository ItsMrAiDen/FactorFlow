# FactorFlow

**A fast, offline-first PWA for managing supplier invoices ("factors"), purchase histories, and installment settlements — built specifically for low-end laptops and mobile devices.**

FactorFlow starts completely empty with **zero pre-loaded personal or store data**, runs locally out of the box using browser `IndexedDB`, and optionally syncs across phone and desktop via Firebase Firestore. Its UI is designed in **Persian (RTL)** with full **Jalali (Persian) + Gregorian** calendar support and **Toman / Rial** dual-currency formatting.

---

## Key Features

- **Two Isolated Departments:** Manage **Medicine & Pharmaceuticals** and **Cosmetics, Beauty & Personal Care** separately, each with its own supplier directory, totals, and settlement progress, plus a combined store overview.
- **Per-Factor Installment Settlements:** Log partial or full payments (`Cash`, `Bank Transfer`, `Card`, `Check`, `Other`), use the one-click **Settle Remaining** helper, and automatically track overpayments (switching direction state to receivable/payable).
- **Permanent Sequential Factor Numbers:** Auto-assigned `#1, #2, #3...` serial numbers alongside printed invoice numbers for instant search and filing.
- **Smart Invoice Input (Photo, Text & AI):**
  - **Camera / Photo Scan:** Client-side HTML5 Canvas resizing (`1200px` scan + `<120 KB` compressed receipt attachment) with optional **Gemini (`gemini-2.5-flash`)** JSON extraction.
  - **Messy Text Parser + AI:** Paste raw invoice messages from SMS, WhatsApp, or OCR apps — Gemini (or the built-in Persian/English heuristic parser offline) extracts supplier, department, date, total amount (converting Rials to Tomans), and product summaries for review before saving.
- **Analytics & Monthly Drill-Downs:** Pure-CSS bar charts and KPI cards tracking monthly spending by Jalali month, top suppliers, unpaid debt rankings, payment method breakdowns, and per-company analytics.
- **Privacy PIN Lock:** Touch- and keyboard-friendly 4–6 digit PIN screen (salted SHA-256 hash in `localStorage`, unlocked state scoped to `sessionStorage`).
- **Automatic Local Self-Backups & Exports:** Versioned `IndexedDB` snapshots with one-click restore, manual JSON export/import (with optional receipt photos), and UTF-8 Excel-ready CSV exports.
- **Offline-Ready Installable PWA:** Custom Vite service worker precaches the app shell and `Vazirmatn` font so it installs on desktop or mobile and works with no internet connection.

---

## Engineering & Performance Highlights

- **Feather-Light Footprint:** Built with React 19, TypeScript, Tailwind CSS v4, and Lucide icons — **no** heavy charting libraries (Recharts/Chart.js/D3), **no** animation frameworks, **no** client-side OCR bundles, and **no** GPU-heavy `backdrop-blur` effects.
- **Lazy Dynamic Chunks:** `@google/genai` and `firebase/firestore` are dynamically imported *only* when used, keeping the initial Local Mode bundle tiny and fast on older hardware.
- **Separated Receipt Blob Storage:** Compressed receipt photos live in a dedicated `receipts` store/subcollection and are fetched lazily only when opened in the preview modal.

---

## Quick Start (Run Locally with Your Own Data)

Every fresh installation starts with an empty database so you can enter your own suppliers and invoices immediately.

### Prerequisites
- [Node.js](https://nodejs.org/) (v18 or newer)

### 1. Clone & Install
```bash
git clone https://github.com/ItsMrAiDen/FactorFlow.git
cd FactorFlow
npm install
```

### 2. Run in Development Mode
```bash
npm run dev
```
Open **http://localhost:5173** in your browser. On first launch, create a 4–6 digit PIN to enter.

### 3. Run the Production / Offline PWA Build (Recommended for Daily Use)
```bash
npm run build
npm run serve
```
Open **http://localhost:4173** in Chrome or Edge, then use the browser's **Install App** icon in the address bar to install FactorFlow to your desktop.

> Want to explore the UI before entering real records? Open **Settings → Sample Data** (`تنظیمات ← داده‌های نمونه`) to load realistic sample suppliers and invoices, and clear them anytime with one click.

---

## Optional Configuration (`.env`)

Copy `.env.example` to `.env` if you want to customize environment-level settings (never commit `.env` to Git):

- **Fixed Staff PIN:** Set `VITE_APP_PIN=1234` (otherwise users set their own PIN on first run).
- **Gemini AI Invoice Scanner:** Set `VITE_GEMINI_API_KEY=...` or paste a free key from [Google AI Studio](https://aistudio.google.com/apikey) directly inside **Settings → AI** on each device.
- **Phone + Laptop Cloud Sync (Firebase Firestore):** Fill in the six `VITE_FIREBASE_*` keys in `.env` to switch automatically from Local `IndexedDB` mode to offline-cached Cloud Sync.

See [SETUP.md](./SETUP.md) for detailed instructions on Firebase rules, LAN phone access, and free deployment to Vercel or Netlify.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 6, Tailwind CSS v4
- **Typography & Icons:** `@fontsource/vazirmatn`, `lucide-react`
- **Local Persistence:** Native browser `IndexedDB` (`companies`, `factors`, `payments`, `receipts`, `backups`)
- **Optional Cloud Sync:** Firebase Firestore (`persistentLocalCache`)
- **Optional AI Extraction:** Google Gemini API (`@google/genai` — `gemini-2.5-flash`)

---

## License

Released under the [MIT License](./LICENSE).
