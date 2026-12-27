# FactorFlow — Setup & Deployment Guide

**FactorFlow** is a bilingual (**Persian RTL & English LTR**) invoice and settlement manager built for **drugstores and pharmacies** across two departments (**Medicine & Pharmaceuticals** and **Cosmetics, Beauty & Personal Care**). Use the top-bar language button (`English` ↔ `فارسی`) at any time.

It works **immediately with zero setup** in Local Mode (data is saved safely inside the browser's `IndexedDB`). Use this guide whenever you want to:
1. Run FactorFlow locally with 1 click (`Start-FactorFlow.bat` / `.command`)
2. Enable **Multi-User Accounts & Phone ↔ Laptop Sync** (Free **Vercel + Neon PostgreSQL** — no Google/Firebase needed!)
3. Enable **Smart Photo & Text Scanning** with a free Gemini API key
4. Configure optional PIN defaults or Password Reset emails

---

## 1. Run FactorFlow Locally (Windows / macOS)

You only need [Node.js](https://nodejs.org/) (v18+) installed once.

### Easiest Way — 1-Click Launcher
- **Windows:** Double-click **`Start-FactorFlow.bat`**
- **macOS:** Double-click **`Start-FactorFlow.command`** *(if macOS asks for permission on first run, right-click → Open)*

The launcher automatically runs `npm install` and `npm run build` the first time, opens **http://localhost:4173** in your browser, and serves the offline PWA.

### Terminal Commands
```bash
npm install
npm run build
npm run serve
```
- **Dev mode:** `npm run dev` (http://localhost:5173)
- **Install as a Desktop App:** In Chrome or Edge at http://localhost:4173, click the **Install** icon at the right end of the address bar (`⋮ → Install page as app…`).

---

## 2. Deploy Online With Multi-User Accounts & Phone ↔ Laptop Sync (Free Vercel + Neon PostgreSQL)

When deployed on **Vercel** with a free **Neon PostgreSQL** database:
- **Anyone** opening your link can create their own **Email + Password account** (and install FactorFlow onto their phone & desktop).
- Logging into the same account on both a phone and a laptop syncs **only that user's** data automatically.
- **Offline + Online:** Each device caches that account's invoices locally in `IndexedDB`. Users can view, add, and edit factors even offline — changes queue in a local outbox and sync to PostgreSQL automatically as soon as internet returns.
- **Zero manual SQL required:** The `/api/*` backend creates the PostgreSQL tables automatically on the first request.

### Step-by-Step Setup (~3 Minutes)
1. Sign in to **[Vercel](https://vercel.com/)** with GitHub and click **Add New… → Project**.
2. Import **`ItsMrAiDen/FactorFlow`** (Framework Preset: **Vite**) and click **Deploy**.
3. Once created, go to your Vercel project's **Storage** tab → click **Create Database → Neon (Serverless Postgres)** → follow the prompts to link it to your project. *(Vercel automatically adds `DATABASE_URL` / `POSTGRES_URL` to your Environment Variables.)*
4. *(Recommended)* Go to **Settings → Environment Variables** in Vercel and add:
   - `AUTH_SECRET` = any long random string (used to sign `HttpOnly` login session cookies).
5. *(Optional)* Want **"Forgot Password"** email links enabled? Create a free account at [Resend](https://resend.com/), copy an API key, and add `RESEND_API_KEY` (and optionally `RESEND_FROM`) in Vercel Environment Variables.
6. Go to **Deployments → ⋮ → Redeploy** once after linking Neon Storage so the live site picks up the database variables.

That's it! Open your `https://...vercel.app` link on your laptop and phone, click **Create Account**, and start syncing.

---

## 3. Setting the Staff / Quick Device PIN

- **In Local Mode (no Postgres):** On the first visit, FactorFlow asks you to create and confirm a **4-to-6 digit PIN**. It stores a salted SHA-256 hash in `localStorage`. You can change it anytime under **Settings → Account & Security**.
- **In Cloud Account Mode:** Users sign in with Email + Password directly (no double login prompt!). Inside **Settings → Account & Security**, each user can optionally enable/remove a **4-to-6 digit Quick Device PIN** on shared store computers.
- **Fixed Store PIN via `.env`:** Set `VITE_APP_PIN=4829` if you want a pre-configured device PIN across a private deployment.

---

## 4. Enabling Smart Factor Analysis (Free Gemini API Key)

Without an API key, users can still attach compressed receipt photos manually and paste invoice text (a built-in Persian/English heuristic parser extracts fields offline). With a free Gemini key, FactorFlow reads invoice photos **and cluttered pasted text** automatically.

1. Go to [Google AI Studio](https://aistudio.google.com/apikey) and click **Create API Key**.
2. Open FactorFlow → **Settings → AI** (`تنظیمات ← هوش مصنوعی`) → paste the key → click **Save Key**. (Stored only on that device.)
3. **Optional `.env`:** Set `VITE_GEMINI_API_KEY=...` before building/deploying if you want it active by default.

To change the model later, edit `GEMINI_MODEL` inside `src/types.ts` (currently `gemini-2.5-flash`).

---

## 5. Backups, Exports & Sequential Factor Numbers

- **Automatic Local Self-Backup:** FactorFlow automatically keeps up to **10 automatic snapshots** and **12 manual/safety snapshots** inside `IndexedDB` (scoped per user account), including compressed receipt photos. Restore any snapshot from **Settings → Backups & Exports**.
- **JSON & CSV Exports:** Download a complete JSON backup (with optional receipt photos) or UTF-8 Excel-ready CSV spreadsheets per department or full store.
- **Sequential Factor Numbers:** Every factor automatically gets an immutable `#1, #2, #3...` serial number alongside any printed invoice number.
- **Overpayment Tracking:** Payments exceeding a factor total automatically flip the factor balance badge to **طلبکاریم** (owed to store) or **ما بدهکاریم** (store owes excess) and update analytics accordingly.
