import {
  GEMINI_MODEL,
  type AiFactorExtraction,
  type DepartmentId,
  type FactorDirection,
  type ScannedFactorResult,
} from '../types';
import { formatDateJalali, normalizeDigits, todayISO } from './format';
import { cleanCompanyName } from './aiImport';
import { getLang, tr } from './i18n';

const GEMINI_KEY_STORAGE = 'factorflow_gemini_api_key_v1';

export function getSavedGeminiKey(): string {
  try {
    const local = localStorage.getItem(GEMINI_KEY_STORAGE);
    if (local && local.trim()) return local.trim();
  } catch {
    // ignore
  }
  return (import.meta.env.VITE_GEMINI_API_KEY ?? '').trim();
}

export function isGeminiKeyFromEnv(): boolean {
  try {
    const local = localStorage.getItem(GEMINI_KEY_STORAGE);
    if (local && local.trim()) return false;
  } catch {
    // ignore
  }
  return Boolean((import.meta.env.VITE_GEMINI_API_KEY ?? '').trim());
}

export function saveGeminiKey(key: string): void {
  const trimmed = key.trim();
  if (!trimmed) {
    localStorage.removeItem(GEMINI_KEY_STORAGE);
  } else {
    localStorage.setItem(GEMINI_KEY_STORAGE, trimmed);
  }
}

export function getRawLocalGeminiKey(): string {
  try {
    return localStorage.getItem(GEMINI_KEY_STORAGE) ?? '';
  } catch {
    return '';
  }
}

export interface CompressedImage {
  dataUrl: string;
  base64: string;
  sizeBytes: number;
  width: number;
  height: number;
}

function estimateBase64Bytes(dataUrl: string): number {
  const comma = dataUrl.indexOf(',');
  const b64 = comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
  return Math.round((b64.length * 3) / 4);
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(tr('خواندن فایل تصویر ممکن نشد.', 'Could not read image file.')));
    };
    img.src = url;
  });
}

function renderCanvas(img: HTMLImageElement, maxWidth: number, quality: number): CompressedImage {
  const naturalW = img.naturalWidth || img.width;
  const naturalH = img.naturalHeight || img.height;
  const scale = naturalW > maxWidth ? maxWidth / naturalW : 1;
  const width = Math.max(1, Math.round(naturalW * scale));
  const height = Math.max(1, Math.round(naturalH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error(tr('بستر Canvas 2D در دسترس نیست.', 'Canvas 2D context is not available.'));
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  const dataUrl = canvas.toDataURL('image/jpeg', quality);
  const comma = dataUrl.indexOf(',');
  const base64 = comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
  return {
    dataUrl,
    base64,
    sizeBytes: estimateBase64Bytes(dataUrl),
    width,
    height,
  };
}

/**
 * Compresses an invoice image for Gemini extraction (max 1200px, JPEG 0.75).
 */
export async function compressForScan(file: File): Promise<CompressedImage> {
  const img = await loadImageElement(file);
  return renderCanvas(img, 1200, 0.75);
}

/**
 * Compresses an invoice image further so the stored receipt attachment stays under ~120 KB.
 */
export async function compressForStorage(file: File, targetBytes = 120 * 1024): Promise<CompressedImage> {
  const img = await loadImageElement(file);
  const presets: Array<[number, number]> = [
    [960, 0.65],
    [800, 0.58],
    [680, 0.5],
    [560, 0.45],
    [480, 0.4],
  ];
  let best = renderCanvas(img, presets[0][0], presets[0][1]);
  if (best.sizeBytes <= targetBytes) return best;
  for (let i = 1; i < presets.length; i++) {
    best = renderCanvas(img, presets[i][0], presets[i][1]);
    if (best.sizeBytes <= targetBytes) return best;
  }
  return best;
}

/** Turns common Gemini/network errors into a short localized message for the UI. */
export function describeGeminiError(err: unknown): string {
  const raw = err instanceof Error ? err.message : '';
  if (/API key|API_KEY|permission|unauthenticated|401|403/i.test(raw)) {
    return tr(
      'کلید API جمنای نامعتبر است یا دسترسی ندارد. لطفاً کلید را در تنظیمات بررسی کنید.',
      'Gemini API key is invalid or unauthorized. Please check your key in Settings.'
    );
  }
  if (/429|quota|RESOURCE_EXHAUSTED|rate limit/i.test(raw)) {
    return tr(
      'سهمیه یا محدودیت درخواست Gemini پر شده است. کمی بعد دوباره امتحان کنید.',
      'Gemini API quota or rate limit exceeded. Please try again shortly.'
    );
  }
  if (/network|fetch|Failed to fetch|offline|timeout|ECONN/i.test(raw)) {
    return tr(
      'اتصال اینترنت برقرار نیست یا پاسخ Gemini دیر شد. دوباره امتحان کنید.',
      'No internet connection or Gemini request timed out. Please try again.'
    );
  }
  return raw || tr('تحلیل با هوش مصنوعی ناموفق بود.', 'AI analysis failed.');
}

function parseGeminiJson(text: string): Record<string, unknown> {
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    const cleaned = text.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
    return JSON.parse(cleaned) as Record<string, unknown>;
  }
}

function safeAmount(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw >= 0) return Math.round(raw);
  if (typeof raw === 'string') {
    const n = Number(normalizeDigits(raw).replace(/[^0-9.]/g, ''));
    if (Number.isFinite(n) && n >= 0) return Math.round(n);
  }
  return null;
}

function safeIsoDate(raw: unknown): string {
  const value = typeof raw === 'string' ? normalizeDigits(raw).trim() : '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return '';
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) {
    return '';
  }
  return value;
}

function safeDepartment(raw: unknown, hint: DepartmentId): DepartmentId {
  return raw === 'medicine' || raw === 'cosmetics' ? raw : hint;
}

function safeDirection(raw: unknown): FactorDirection {
  return raw === 'they_owe' ? 'they_owe' : 'we_owe';
}

function safeText(raw: unknown, maxLength: number): string {
  return typeof raw === 'string' ? raw.trim().slice(0, maxLength) : '';
}

export async function extractFactorWithGemini(
  image: CompressedImage,
  department: DepartmentId,
  apiKey: string
): Promise<ScannedFactorResult> {
  const trimmedKey = apiKey.trim();
  if (!trimmedKey) {
    throw new Error(
      tr(
        'کلید API جمنای تنظیم نشده است. لطفاً کلید خود را در تنظیمات وارد کنید.',
        'Gemini API key is not configured. Please enter your key in Settings.'
      )
    );
  }

  const outputLanguage = getLang() === 'en' ? 'English' : 'Persian (Farsi)';

  // Lazy-load @google/genai only when the user actually runs a scan
  const { GoogleGenAI, Type } = await import('@google/genai');
  const ai = new GoogleGenAI({ apiKey: trimmedKey });

  const deptLabel =
    department === 'medicine'
      ? 'pharmacy / medicine / pharmaceutical supplies'
      : 'cosmetics / skincare / beauty / personal care';

  const prompt = [
    `You are reading a supplier invoice ("factor") photo for a drugstore. The user opened it from the ${deptLabel} page, but the invoice itself decides the right department.`,
    'The invoice may be printed in Persian (Farsi) or English; read it carefully and ignore unrelated text.',
    'Extract the key invoice details accurately and return STRICT JSON matching the schema.',
    '- department: "medicine" if the products/supplier are medicines, pharmaceutical products, medical supplies or a pharmaceutical distributor; "cosmetics" if they are cosmetics, skincare, beauty, hygiene or personal care. If truly unclear use the value "' + department + '".',
    '- factorNumber: invoice/factor/receipt number as printed (empty string if missing).',
    '- date: invoice date in YYYY-MM-DD format (convert if another format is printed; empty string if unreadable).',
    '- totalAmount: grand total final payable amount in Iranian Toman as a plain number (no currency symbol or commas). If the invoice total is printed in Rials, divide it by 10 to convert to Tomans. Use null if unreadable.',
    `- itemSummary: concise comma-separated summary of the main products listed (include quantities if clear, max ~180 characters). Write this summary in ${outputLanguage}. Ignore totals, discounts, addresses and other clutter.`,
    '- companyName: supplier/distributor/vendor name printed on the invoice (the seller, not the buyer; empty string if missing).',
    `- notes: optional brief details such as discount, tax, batch note, or check due date if printed (empty string if none). Write in ${outputLanguage} if present.`,
    '- direction: "we_owe" for a normal purchase invoice where the pharmacy owes the supplier; "they_owe" only if the document clearly says the supplier owes the pharmacy.',
  ].join('\n');

  const response = await ai.models.generateContent({
    model: GEMINI_MODEL,
    contents: [
      {
        inlineData: {
          mimeType: 'image/jpeg',
          data: image.base64,
        },
      },
      prompt,
    ],
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          department: { type: Type.STRING },
          factorNumber: { type: Type.STRING },
          date: { type: Type.STRING },
          totalAmount: { type: Type.NUMBER, nullable: true },
          itemSummary: { type: Type.STRING },
          companyName: { type: Type.STRING },
          notes: { type: Type.STRING },
          direction: { type: Type.STRING },
        },
        required: [
          'department',
          'factorNumber',
          'date',
          'itemSummary',
          'companyName',
          'notes',
          'direction',
        ],
      },
    },
  });

  const text = (response.text ?? '').trim();
  if (!text) {
    throw new Error(
      tr(
        'Gemini پاسخ خالی برگرداند. لطفاً عکس واضح‌تری امتحان کنید.',
        'Gemini returned an empty response. Please try a clearer photo.'
      )
    );
  }

  const parsed = parseGeminiJson(text);

  return {
    department: safeDepartment(parsed.department, department),
    factorNumber: safeText(parsed.factorNumber, 60),
    date: safeIsoDate(parsed.date),
    totalAmount: safeAmount(parsed.totalAmount),
    itemSummary: safeText(parsed.itemSummary, 1000),
    companyName: cleanCompanyName(safeText(parsed.companyName, 160)),
    notes: safeText(parsed.notes, 300),
    direction: safeDirection(parsed.direction),
  };
}

/**
 * Uses Gemini to read cluttered invoice text (SMS, WhatsApp, OCR output, ...)
 * and returns only the fields needed to record the factor: department, supplier
 * company/person, date, total amount in Tomans, purchased products and notes.
 */
export async function extractFactorFromTextWithGemini(
  rawText: string,
  hintDepartment: DepartmentId,
  apiKey: string
): Promise<AiFactorExtraction> {
  const trimmedKey = apiKey.trim();
  if (!trimmedKey) {
    throw new Error(
      tr(
        'کلید API جمنای تنظیم نشده است. لطفاً کلید خود را در تنظیمات وارد کنید.',
        'Gemini API key is not configured. Please enter your key in Settings.'
      )
    );
  }
  const invoiceText = rawText.trim().slice(0, 15000);
  if (!invoiceText) {
    throw new Error(tr('متنی برای تحلیل وارد نشده است.', 'No text provided to analyze.'));
  }

  const outputLanguage = getLang() === 'en' ? 'English' : 'Persian';
  const itemSep = getLang() === 'en' ? ', ' : '، ';

  // Lazy-load @google/genai only when the user actually runs the analysis
  const { GoogleGenAI, Type } = await import('@google/genai');
  const ai = new GoogleGenAI({ apiKey: trimmedKey });

  const today = todayISO();
  const todayJalali = formatDateJalali(today);

  const prompt = [
    'You help a pharmacy (drugstore) record supplier purchase invoices ("factors").',
    'The user pasted RAW, CLUTTERED text: it may come from SMS, WhatsApp, a chat, a delivery note or an OCR app.',
    'It can contain greetings, ads, addresses, phone numbers, order tracking, payment reminders and other noise.',
    'Read it carefully, keep ONLY the information needed to record the purchase invoice, and ignore all unrelated text.',
    'Return STRICT JSON matching the schema:',
    '- department: "medicine" if the invoice is about medicines, pharmaceutical products, medical supplies/equipment or a pharmaceutical distributor; "cosmetics" if it is about cosmetics, skincare, beauty, hygiene, personal care or a cosmetics distributor. Decide from the supplier name and the products. If truly unclear use "' + hintDepartment + '".',
    '- companyName: name of the supplier / seller company or person the purchase was made from (NOT the buyer/pharmacy, not a courier). Clean it: no labels like "فروشنده:" or extra text. Empty string if not found.',
    '- factorNumber: printed invoice / factor / receipt number (empty string if missing).',
    '- date: the invoice date in YYYY-MM-DD (Gregorian). If the text has a Jalali date convert it to Gregorian. If several dates exist, pick the invoice date, not a due date. Empty string if not found. Today is ' + today + ' (' + todayJalali + ' Jalali).',
    '- totalAmount: final total payable amount of the invoice in Iranian Tomans as a plain number. If the amount is in Rials, divide by 10. Pick the final invoice total (not a line item, subtotal, discount or previous balance). null if not found.',
    `- items: concise ${outputLanguage} summary of the purchased products only (with quantities if stated), separated by "${itemSep}", max ~300 characters. Do not include totals, discounts, shipping, greetings or other clutter.`,
    `- notes: only important invoice details such as discount, tax, due date or payment terms (short ${outputLanguage} text, empty string if none).`,
    '- direction: "we_owe" for a normal purchase invoice where the pharmacy owes the supplier; "they_owe" only if the text clearly says the supplier owes the pharmacy or that we are receiving money.',
    '',
    '--- START OF PASTED TEXT ---',
    invoiceText,
    '--- END OF PASTED TEXT ---',
  ].join('\n');

  const response = await ai.models.generateContent({
    model: GEMINI_MODEL,
    contents: prompt,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          department: { type: Type.STRING },
          companyName: { type: Type.STRING },
          factorNumber: { type: Type.STRING },
          date: { type: Type.STRING },
          totalAmount: { type: Type.NUMBER, nullable: true },
          items: { type: Type.STRING },
          notes: { type: Type.STRING },
          direction: { type: Type.STRING },
        },
        required: [
          'department',
          'companyName',
          'factorNumber',
          'date',
          'items',
          'notes',
          'direction',
        ],
      },
    },
  });

  const text = (response.text ?? '').trim();
  if (!text) {
    throw new Error(
      tr(
        'Gemini پاسخ خالی برگرداند. لطفاً دوباره امتحان کنید.',
        'Gemini returned an empty response. Please try again.'
      )
    );
  }

  const parsed = parseGeminiJson(text);

  return {
    department: safeDepartment(parsed.department, hintDepartment),
    companyName: cleanCompanyName(safeText(parsed.companyName, 160)),
    factorNumber: safeText(parsed.factorNumber, 60),
    date: safeIsoDate(parsed.date),
    totalAmount: safeAmount(parsed.totalAmount),
    items: safeText(parsed.items, 1000),
    notes: safeText(parsed.notes, 300),
    direction: safeDirection(parsed.direction),
  };
}
