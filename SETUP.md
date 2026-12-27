# FactorFlow — Plain-English Setup Guide

**FactorFlow** works **immediately with zero setup** in Local Mode (data is saved safely inside the browser's `IndexedDB`). Use this guide whenever you want to:
1. Pre-set a shared store PIN
2. Enable **Smart Photo Scanning** with a free Gemini API key
3. Turn on **Phone + Laptop Cloud Sync** with free Firebase Firestore
4. Deploy FactorFlow online for free (Vercel or Netlify) so any laptop or phone can open and install it from a link

---

## 1. Run FactorFlow in Chrome (Laptop)

You need **Node.js** installed once; after `npm install` everything runs on your own computer. You do **not** need internet to use FactorFlow.

### Option A — Quick dev mode
```bash
npm install
npm run dev
```
Open **http://localhost:5173** in Chrome.

### Option B — Offline / installable app (recommended for daily use)
```bash
npm install
npm run build
npm run serve
```
Open **http://localhost:4173** in Chrome.

- After the first load, the service worker caches the whole app shell (pages, scripts, styles, Vazirmatn font), so it keeps opening **with no internet** — even if the terminal / `npm run serve` is closed, or the internet is down. If a future update is deployed, just reload once while online to refresh the cache.
- If the page ever refuses to open after clearing browser data, run `npm run serve` again and reopen `http://localhost:4173`.
- To install it as a desktop app: click the **install icon** at the right end of Chrome's address bar (monitor with a down-arrow) or open **⋮ → Cast, save, and share → Install page as app…** (wording varies by Chrome version). FactorFlow then opens in its own window with its own Start-menu/taskbar shortcut.
- All data is saved in your browser's **IndexedDB** on that computer, so closing the browser or restarting Windows does not lose anything.

### Use FactorFlow on your phone (same Wi-Fi)
1. On the laptop run `npm run start` (dev, port 5173) or `npm run serve` (offline build, port 4173).
2. Find the laptop's Wi-Fi IP address: open Command Prompt and run `ipconfig`, then read **IPv4 Address** (for example `192.168.1.25`). Allow Node.js through Windows Firewall if Windows asks.
3. On the phone (same Wi-Fi), open Chrome and go to `http://192.168.1.25:5173` (or `:4173` for the built version).

> **Important — local data is per device/browser.** Local Mode stores records inside *that* browser on *that* device. Phone and laptop both work offline on their own, but they do **not** automatically share records in Local Mode. To keep one shared dataset:
> - **Cloud sync (automatic):** enable the free Firebase keys in section 4 — then phone and laptop stay in sync and still keep working offline through Firestore's offline cache.
> - **Manual:** Settings → download a JSON backup on one device and import it on the other.
>
> Also, installing as an offline app / service worker on a phone requires **HTTPS** (or `localhost`). A plain `http://192.168.x.x` LAN link works while the laptop is on, but for a truly offline phone app deploy the built site over HTTPS (section 5, free on Vercel/Netlify) and use Chrome's **Add to Home screen / Install app**.

---

## 2. Setting the Staff PIN

### Option A — First-Run Setup (Easiest)
Do nothing! On the very first visit, FactorFlow asks you to create and confirm a **4-to-6 digit PIN**. It saves a SHA-256 hash in the browser, and you can change it anytime inside **Settings → Change Staff PIN**.

### Option B — Fixed Store PIN via `.env`
Copy `.env.example` to `.env` and add:

```env
VITE_APP_PIN=4829
```

Restart the dev server (or redeploy). Whenever `VITE_APP_PIN` is set, everyone unlocks the app with that PIN.

> **Tip:** Closing the browser tab automatically locks FactorFlow again. Refreshing the page keeps you unlocked so staff don't get interrupted.

---

## 3. Enabling Smart Factor Analysis (Free Gemini API Key)

Without a key, you can still attach compressed receipt photos manually and paste factor text (a simple built-in parser fills the fields). With a free Gemini key, FactorFlow reads invoice photos **and cluttered pasted text** automatically: department, supplier company/person, invoice number, date, total amount, and a Persian summary of the purchased products.

1. Go to [Google AI Studio](https://aistudio.google.com/apikey) and sign in with a Google account.
2. Click **Create API Key** and copy the key (starts with `AIza...`).
3. **Easiest way:** Open FactorFlow → **Settings** (تنظیمات) → **«تحلیل هوشمند عکس و متن فاکتور (Gemini API)»** → paste your key → click **ذخیره کلید**. You can also paste the key directly inside the quick-import dialog on each department page. (Stored only on that device, never synced.)
4. **Optional `.env` way:** Put `VITE_GEMINI_API_KEY=your_key_here` in `.env` before deploying.

To change the Gemini model later, edit the single constant `GEMINI_MODEL` inside `src/types.ts` (currently `gemini-2.5-flash`).

---

## 4. Enabling Multi-User Accounts & Cloud Sync (Free Firebase Auth + Firestore)

When Firebase keys are **empty**, FactorFlow runs in **Local Mode (`IndexedDB`)**.
When you add the Firebase keys below, FactorFlow automatically enables **User Accounts (Email + Password)** and **Cloud Sync Mode** with offline persistence enabled:
- Anyone opening your hosted link can **create their own free account** with email and password (or choose "Use local mode on this device only").
- Logging into the same account on both a smartphone and a laptop syncs **only that user's** data automatically, both online and offline.
- Firestore Security Rules guarantee that every user can read and write **only their own** `users/{userId}` documents.

### Step-by-step:
1. Go to the [Firebase Console](https://console.firebase.google.com/) and click **Create a project** (e.g., `factorflow-app`). You can turn off Google Analytics.
2. Enable **Email/Password Authentication**:
   - In the left menu, click **Build → Authentication → Get started**.
   - Under **Sign-in method**, click **Email/Password**, turn **Enable** on, and click **Save**.
3. Create the **Firestore Database**:
   - In the left menu, click **Build → Firestore Database → Create database**.
   - Choose a region close to you and start in **Production mode**.
4. Set **per-user Security Rules**:
   - Open **Firestore Database → Rules**, paste these rules so each user can access only their own data:
   ```text
   rules_version = '2';
   service cloud.firestore {
     match /databases/{database}/documents {
       match /users/{userId}/{document=**} {
         allow read, write: if request.auth != null && request.auth.uid == userId;
       }
     }
   }
   ```
   Click **Publish**.
5. Click the **Gear icon → Project settings**, scroll down to **Your apps**, and click the **Web (`</>`)** icon to register a web app (nickname: `FactorFlow`).
6. Copy the 6 values from the shown `firebaseConfig` object into your `.env` file (or your Vercel/Netlify Environment Variables):

```env
VITE_FIREBASE_API_KEY=your_api_key
VITE_FIREBASE_AUTH_DOMAIN=your_project.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your_project_id
VITE_FIREBASE_STORAGE_BUCKET=your_project.appspot.com
VITE_FIREBASE_MESSAGING_SENDER_ID=1234567890
VITE_FIREBASE_APP_ID=1:1234567890:web:abcdef
```

6. Restart or redeploy FactorFlow. Anyone opening the app can now create an account or sign in, and the header badge shows their synced Cloud Account.

> **Note:** Compressed receipt photos are stored in a separate `receipts` subcollection (each kept under ~120 KB) so loading company and factor tables remains fast and responsive on any device.

---

## 5. Free Deployment (Vercel or Netlify)

Deploying online lets you open and install FactorFlow from a clean HTTPS link on any desktop or smartphone—no code or Node.js required on client devices.

### Deploy on Vercel (Free)
1. Push this folder to a private GitHub repository.
2. Sign in to [Vercel](https://vercel.com/) and click **Add New → Project**.
3. Select your `FactorFlow` repo.
4. Framework Preset is automatically detected as **Vite**.
5. Expand **Environment Variables** and add any optional `VITE_APP_PIN`, `VITE_GEMINI_API_KEY`, or `VITE_FIREBASE_*` values you want.
6. Click **Deploy**. Bookmark the generated `https://...vercel.app` link on the store laptop and add it to your phone's Home Screen!

### Deploy on Netlify (Free)
1. Sign in to [Netlify](https://www.netlify.com/) and click **Add new site → Import an existing project**.
2. Connect your GitHub repo.
3. Build command: `npm run build` · Publish directory: `dist`.
4. Add any optional `VITE_*` variables under **Site configuration → Environment variables**.
5. Click **Deploy site**.

---

## 6. Automatic Backups & Safety Tips
- **Automatic local self-backup (on by default):** after data loads or changes, FactorFlow writes a complete versioned snapshot — companies, factors, payments **and receipt photos** — into a separate `backups` store inside the same browser database. No setup is needed.
  - It keeps the **10 newest automatic backups** plus the **12 newest manual / safety backups**; older ones are rotated out automatically. Duplicate unchanged snapshots are skipped.
  - A **safety backup is always taken before restoring a backup or importing a JSON file**, so an accidental click can itself be undone.
  - Open **Settings → پشتیبان‌های خودکار** (Automatic backups) to see the list, click **بازیابی** (Restore) to roll back to any snapshot, **دانلود** to save a snapshot as a JSON file, or **ثبت پشتیبان دستی** to create an extra manual backup right now.
  - **Home-page backup panel:** the first page after the PIN (**انتخاب بخش**) also has a **«پشتیبان‌گیری دستی از داده‌ها»** panel with two buttons: **«ثبت پشتیبان دستی»** (creates the same in-browser manual snapshot and shows the item counts/size) and **«دانلود فایل پشتیبان (JSON)»** (immediately downloads a complete backup including receipt photos — use this file to move your data to another laptop/phone via **Settings → ورود پشتیبان (JSON)**).
  - Backups live inside this browser profile on this device. Clearing site data or reinstalling the browser removes them too — download a JSON backup occasionally (or use Cloud Sync) as an extra off-device copy.
- **JSON / CSV export:** **Settings → پشتیبان‌گیری و صفحات گسترده** still lets you download a JSON backup (optional receipts) or import one, plus **CSV exports** for Excel / Google Sheets (with both Toman and Rial columns and Jalali + Gregorian dates).
- **Offline:** the installed build works without internet, including the dashboard and month-by-month factor drill-downs. Only Gemini AI analysis (photo/text) and Firebase cloud sync need internet.
- Want to test without touching real records? Click **Settings → Load Sample Data**, explore both departments, then click **Clear Sample Data** when ready.

---

## 7. Settled vs. Overpaid Labels
When payments on a factor reach its total, its status becomes **تسویه‌شده** and the direction label no longer says «ما بدهکاریم». If you paid more than the total:
- on a factor where you owed the supplier → it shows **طلبکاریم** (you are now owed the excess), and
- on a factor where they owed you → it shows **ما بدهکاریم** (you now owe the excess).

The extra amount is counted in the "طلب ما از دیگران" / "بدهی ما" dashboards and shown on the company page, factor row, settlement panel and CSV export.

---

## 8. Sequential Factor Numbers & Pasted-Text Entry
- **Sequential number (شماره ترتیبی):** every factor gets a permanent number automatically — the first saved factor is **#۱**, the next is **#۲**, and so on. It never changes when you edit a factor, and deleting a factor does not renumber the others. Older factors that were saved before this feature get numbers automatically once, in the order they were created.
  - The number is shown on the company factor list, mobile cards, month drill-downs, analytics "largest factors" lists, receipt preview, delete confirmation, and in the CSV export (**شماره ترتیبی** column).
  - In a company's search box you can type the number (`22`, `۲۲`, `#۲۲`, `فاکتور ۲۲`, `شماره 22`) to find that factor. Searching by the printed invoice number, item names, notes or date still works.
- **Paste factor text instead of a photo:** in the add/edit factor window, right under the photo scanner there is **«ورود فاکتور از متن (بدون عکس)»**. Paste the invoice text (from SMS, WhatsApp, or an OCR scanner app) and press **«استخراج و پر کردن فیلدها»**. It detects:
  - printed invoice number (`شماره فاکتور: INV-2041`, `Invoice No: F-990`),
  - date in Jalali (`۱۴۰۵/۰۱/۱۵`, `۲۵ خرداد ۱۴۰۵`) or Gregorian (`2026-11-05`),
  - total amount in Toman or Rial (`مبلغ کل: ۵۰۰٬۰۰۰ تومان`; Rial amounts are converted to Toman),
  - items (`اقلام:` on the same line or on the following lines),
  - supplier name (`تأمین‌کننده:`), notes (`یادداشت:` / `توضیحات:`) and direction (`جهت فاکتور: دریافتنی / پرداختنی`).
  - The detected fields are highlighted so you can review them. If the detected supplier differs from the company page you are on, a warning shows both names.
- **Photo scanner unchanged:** the smart photo scanner (Gemini or manual photo attachment) still works exactly as before and sits in the same window above the text box.
- **AI help for messy text:** when a Gemini key is configured, pressing the text button in the add-factor window also uses Gemini first (to ignore greetings, ads, addresses and other irrelevant text) and falls back to the simple parser if the AI call fails. Unlabeled product lines (for example `۳۰ بسته ایبوپروفن ۴۰۰`) are picked up by the simple parser too when they contain product words or quantities.

---

## 9. Quick AI Import from the Department Pages (Photo or Text)

Both department pages (**«دارو و محصولات دارویی»** and **«آرایشی، بهداشتی و مراقبت شخصی»**) have a highlighted box **«ثبت سریع فاکتور با هوش مصنوعی — عکس یا متن»** with two buttons:

- **«اسکن عکس فاکتور»** — take or upload a photo of the invoice.
- **«ورود متن فاکتور»** — paste the invoice text from SMS, WhatsApp, a delivery note or an OCR app, no matter how cluttered it is.

What happens after you press analyze / choose a photo:

1. **Gemini reads the input** (when a key is set) and returns only: the right department (`medicine` or `cosmetics`), supplier company/person name, invoice number, invoice date, final total in **Toman** (Rial amounts are divided by 10), a concise Persian list of purchased products, notes and factor direction. Greetings, ads, phone numbers, addresses and payment reminders are ignored. Today's date is given to the model so relative dates like «امروز» are resolved.
2. **Without a key** (or if the AI call fails) the text box falls back to the local parser: supplier, date, amount, factor number, notes and products are extracted with heuristics, the department is guessed from product/supplier keywords, and a notice explains that the simple analysis was used. Photo scanning without a key is disabled with a clear message (a photo still needs AI/OCR).
3. **Review before saving:** the extracted values appear in an editable form. The department buttons switch automatically to the detected department (you can override it for a new company). In the company/person field, existing names are suggested; if the typed name matches an existing company/person (even with small differences like «پخش دارو آپکس» vs «پخش داروی آپکس»), a green note says the factor will be added to that existing company and the department is locked to that company's department. Otherwise a blue note says a **new company/person will be created** in the chosen department.
4. **Save:** pressing **«ثبت فاکتور برای همین شرکت»** or **«ساخت شرکت جدید و ثبت فاکتور»** stores the factor with the next sequential number (شماره ترتیبی), creates the company if needed (role guessed from the name, e.g. پخش → Distributor), and attaches the compressed photo as the receipt in photo mode. A done screen shows the serial number and a button **«مشاهده فاکتورهای این شرکت»** to jump straight to that company's page.

Company matching logic lives in `src/lib/aiImport.ts` (normalizes Persian/Arabic letters, ZWNJ, digits and punctuation; matches exact names, then token/compact containment such as «پیور گلو» ↔ «مراقبت شخصی پیورگلو»). Text/keyword heuristics live in `src/lib/productKeywords.ts`, and the UI is `src/components/QuickImportModal.tsx`.
