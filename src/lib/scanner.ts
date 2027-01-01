import {
  type AiFactorExtraction,
  type DepartmentId,
  type FactorDirection,
  type ScannedFactorResult,
} from '../types';
import {
  getAiConfig,
  getEnvGeminiKey,
  getProviderApiKey,
  getProviderBaseUrl,
  getProviderMeta,
  getProviderModel,
  isAiConfigured,
  isGeminiKeyFromEnv,
  saveAiConfig,
  saveProviderQuickKey,
  type AiConfig,
} from './aiConfig';
import { formatDateJalali, normalizeDigits, todayISO } from './format';
import { cleanCompanyName } from './aiImport';
import { getLang, tr } from './i18n';

export { isAiConfigured, isGeminiKeyFromEnv };

const RELAY_ALLOWED_BASES = new Set([
  'https://openrouter.ai/api/v1',
  'https://api.mistral.ai/v1',
  'https://api.groq.com/openai/v1',
  'https://router.huggingface.co/v1',
  'https://api.cerebras.ai/v1',
  'https://api.deepseek.com/v1',
]);

/** Backward-compatible helper for Gemini key lookups. */
export function getSavedGeminiKey(): string {
  return getProviderApiKey(getAiConfig(), 'gemini');
}

export function saveGeminiKey(key: string): void {
  saveProviderQuickKey(key, 'gemini');
}

export function getRawLocalGeminiKey(): string {
  return getAiConfig().keys.gemini ?? '';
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
  if (!ctx) {
    throw new Error(tr('بستر Canvas 2D در دسترس نیست.', 'Canvas 2D context is not available.'));
  }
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
 * Compresses an invoice image for AI extraction (max 1200px, JPEG 0.75).
 */
export async function compressForScan(file: File): Promise<CompressedImage> {
  const img = await loadImageElement(file);
  return renderCanvas(img, 1200, 0.75);
}

/**
 * Compresses an invoice image further so the stored receipt attachment stays under ~120 KB.
 */
export async function compressForStorage(
  file: File,
  targetBytes = 120 * 1024
): Promise<CompressedImage> {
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

/** Turns common AI provider/network errors into a short localized message for the UI. */
export function describeAiError(err: unknown): string {
  const raw = err instanceof Error ? err.message : '';
  const providerName = getProviderMeta(getAiConfig().provider).shortName;

  if (/API key|API_KEY|invalid_api_key|permission|unauthenticated|401|403|Unauthorized/i.test(raw)) {
    return tr(
      `کلید API برای ${providerName} نامعتبر است یا دسترسی ندارد. لطفاً در تنظیمات → هوش مصنوعی بررسی کنید.`,
      `API key for ${providerName} is invalid or unauthorized. Please check Settings → AI.`
    );
  }
  if (/429|quota|RESOURCE_EXHAUSTED|rate limit|Too Many Requests/i.test(raw)) {
    return tr(
      `سهمیه یا محدودیت نرخ درخواست ${providerName} پر شده است. کمی صبر کنید یا ارائه‌دهنده دیگری (مثل OpenRouter / Groq / Mistral) انتخاب کنید.`,
      `Rate limit or free quota exceeded on ${providerName}. Wait a moment or switch provider in Settings → AI.`
    );
  }
  if (/image|vision|multimodal|content.*array|unsupported.*media/i.test(raw)) {
    return tr(
      `مدل انتخاب‌شده در ${providerName} از خواندن عکس پشتیبانی نمی‌کند. متن فاکتور را وارد کنید یا یک مدل تصویری / Gemini انتخاب کنید.`,
      `The selected model on ${providerName} does not support image input. Paste invoice text instead or choose a vision-capable model / Gemini.`
    );
  }
  if (/model.*not found|does not exist|404.*model|No endpoints found/i.test(raw)) {
    return tr(
      `نام مدل انتخاب‌شده روی ${providerName} پیدا نشد. در تنظیمات → هوش مصنوعی نام مدل را بررسی کنید (برای OpenRouter از openrouter/free استفاده کنید).`,
      `Model not found on ${providerName}. Check the Model ID in Settings → AI (for OpenRouter, use openrouter/free).`
    );
  }
  if (/CORS|Failed to fetch|network|offline|timeout|ECONN/i.test(raw)) {
    return tr(
      `اتصال به ${providerName} برقرار نشد (اینترنت، CORS یا محدودیت منطقه‌ای). می‌توانید OpenRouter، مدل محلی Ollama یا نسخه آنلاین Vercel را امتحان کنید.`,
      `Could not reach ${providerName} (network, CORS, or regional block). Try OpenRouter, local Ollama, or the hosted Vercel link.`
    );
  }
  return raw || tr('تحلیل با هوش مصنوعی ناموفق بود.', 'AI analysis failed.');
}

/** Backward-compatible alias. */
export const describeGeminiError = describeAiError;

function extractJsonObject(text: string): string {
  // Strip reasoning blocks (e.g. DeepSeek/Qwen <think>...</think>) and markdown code fences.
  const withoutThink = text.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(withoutThink);
  if (fenced?.[1]) return fenced[1].trim();
  const start = withoutThink.indexOf('{');
  const end = withoutThink.lastIndexOf('}');
  if (start >= 0 && end > start) {
    return withoutThink.slice(start, end + 1);
  }
  return withoutThink;
}

function parseAiJson(text: string): Record<string, unknown> {
  const cleaned = extractJsonObject(text);
  return JSON.parse(cleaned) as Record<string, unknown>;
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

function buildPhotoPrompt(department: DepartmentId): string {
  const outputLanguage = getLang() === 'en' ? 'English' : 'Persian (Farsi)';
  const deptLabel =
    department === 'medicine'
      ? 'pharmacy / medicine / pharmaceutical supplies'
      : 'cosmetics / skincare / beauty / personal care';

  return [
    `You are reading a supplier invoice ("factor") photo for a drugstore. The user opened it from the ${deptLabel} page, but the invoice itself decides the right department.`,
    'The invoice may be printed in Persian (Farsi) or English; read it carefully and ignore unrelated text.',
    'Extract the key invoice details accurately and return STRICT JSON ONLY (no markdown, no explanation) with these exact keys:',
    '- department: "medicine" if the products/supplier are medicines, pharmaceutical products, medical supplies or a pharmaceutical distributor; "cosmetics" if they are cosmetics, skincare, beauty, hygiene or personal care. If truly unclear use "' +
      department +
      '".',
    '- factorNumber: invoice/factor/receipt number as printed (empty string if missing).',
    '- date: invoice date in YYYY-MM-DD format (convert if another format is printed; empty string if unreadable).',
    '- totalAmount: grand total final payable amount in Iranian Toman as a plain number (no currency symbol or commas). If the invoice total is printed in Rials, divide it by 10 to convert to Tomans. Use null if unreadable.',
    `- itemSummary: concise comma-separated summary of the main products listed (include quantities if clear, max ~180 characters). Write this summary in ${outputLanguage}. Ignore totals, discounts, addresses and other clutter.`,
    '- companyName: supplier/distributor/vendor name printed on the invoice (the seller, not the buyer; empty string if missing).',
    `- notes: optional brief details such as discount, tax, batch note, or check due date if printed (empty string if none). Write in ${outputLanguage} if present.`,
    '- direction: "we_owe" for a normal purchase invoice where the pharmacy owes the supplier; "they_owe" only if the document clearly says the supplier owes the pharmacy.',
  ].join('\n');
}

function buildTextPrompt(invoiceText: string, hintDepartment: DepartmentId): string {
  const outputLanguage = getLang() === 'en' ? 'English' : 'Persian';
  const itemSep = getLang() === 'en' ? ', ' : '، ';
  const today = todayISO();
  const todayJalali = formatDateJalali(today);

  return [
    'You help a pharmacy (drugstore) record supplier purchase invoices ("factors").',
    'The user pasted RAW, CLUTTERED text: it may come from SMS, WhatsApp, a chat, a delivery note or an OCR app.',
    'It can contain greetings, ads, addresses, phone numbers, order tracking, payment reminders and other noise.',
    'Read it carefully, keep ONLY the information needed to record the purchase invoice, and ignore all unrelated text.',
    'Return STRICT JSON ONLY (no markdown, no commentary) with these exact keys:',
    '- department: "medicine" if the invoice is about medicines, pharmaceutical products, medical supplies/equipment or a pharmaceutical distributor; "cosmetics" if it is about cosmetics, skincare, beauty, hygiene, personal care or a cosmetics distributor. Decide from the supplier name and the products. If truly unclear use "' +
      hintDepartment +
      '".',
    '- companyName: name of the supplier / seller company or person the purchase was made from (NOT the buyer/pharmacy, not a courier). Clean it: no labels like "فروشنده:" or extra text. Empty string if not found.',
    '- factorNumber: printed invoice / factor / receipt number (empty string if missing).',
    '- date: the invoice date in YYYY-MM-DD (Gregorian). If the text has a Jalali date convert it to Gregorian. If several dates exist, pick the invoice date, not a due date. Empty string if not found. Today is ' +
      today +
      ' (' +
      todayJalali +
      ' Jalali).',
    '- totalAmount: final total payable amount of the invoice in Iranian Tomans as a plain number. If the amount is in Rials, divide by 10. Pick the final invoice total (not a line item, subtotal, discount or previous balance). null if not found.',
    `- items: concise ${outputLanguage} summary of the purchased products only (with quantities if stated), separated by "${itemSep}", max ~300 characters. Do not include totals, discounts, shipping, greetings or other clutter.`,
    `- notes: only important invoice details such as discount, tax, due date or payment terms (short ${outputLanguage} text, empty string if none).`,
    '- direction: "we_owe" for a normal purchase invoice where the pharmacy owes the supplier; "they_owe" only if the text clearly says the supplier owes the pharmacy or that we are receiving money.',
    '',
    '--- START OF PASTED TEXT ---',
    invoiceText,
    '--- END OF PASTED TEXT ---',
  ].join('\n');
}

type OpenAiMessageContent =
  | string
  | Array<
      | { type: 'text'; text: string }
      | { type: 'image_url'; image_url: { url: string } }
    >;

interface OpenAiMessage {
  role: 'system' | 'user';
  content: OpenAiMessageContent;
}

function readUpstreamErrorMessage(data: unknown, status: number): string {
  if (data && typeof data === 'object') {
    const obj = data as { error?: unknown; message?: unknown };
    if (typeof obj.error === 'string' && obj.error.trim()) return obj.error.trim();
    if (obj.error && typeof obj.error === 'object') {
      const msg = (obj.error as { message?: unknown }).message;
      if (typeof msg === 'string' && msg.trim()) return msg.trim();
    }
    if (typeof obj.message === 'string' && obj.message.trim()) return obj.message.trim();
  }
  return `HTTP ${status}`;
}

function readChatCompletionText(data: unknown): string {
  if (!data || typeof data !== 'object') return '';
  const choices = (data as { choices?: unknown }).choices;
  if (!Array.isArray(choices) || choices.length === 0) return '';
  const message = (choices[0] as { message?: { content?: unknown } }).message;
  const content = message?.content;
  if (typeof content === 'string') return content.trim();
  if (Array.isArray(content)) {
    return content
      .map((part) => (part && typeof part === 'object' ? String((part as { text?: unknown }).text ?? '') : ''))
      .join('')
      .trim();
  }
  return '';
}

async function sendOpenAiRequest(params: {
  baseUrl: string;
  apiKey: string;
  model: string;
  messages: OpenAiMessage[];
  viaRelay: boolean;
  useJsonFormat: boolean;
  maxTokens?: number;
}): Promise<{ ok: boolean; status: number; data: unknown }> {
  const { baseUrl, apiKey, model, messages, viaRelay, useJsonFormat, maxTokens = 1024 } = params;

  if (viaRelay) {
    const res = await fetch('/api/ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        baseUrl,
        apiKey,
        model,
        messages,
        temperature: 0.1,
        maxTokens,
        responseFormat: useJsonFormat ? { type: 'json_object' } : undefined,
      }),
    });
    const data = await res.json().catch(() => null);
    return { ok: res.ok, status: res.status, data };
  }

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
  if (baseUrl === 'https://openrouter.ai/api/v1') {
    headers['X-Title'] = 'FactorFlow';
  }

  const body: Record<string, unknown> = {
    model,
    messages,
    temperature: 0.1,
    max_tokens: maxTokens,
  };
  if (useJsonFormat) {
    body.response_format = { type: 'json_object' };
  }

  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => null);
  return { ok: res.ok, status: res.status, data };
}

async function callOpenAiCompatibleChat(
  config: AiConfig,
  messages: OpenAiMessage[],
  maxTokens = 1024
): Promise<string> {
  const meta = getProviderMeta(config.provider);
  const baseUrl = getProviderBaseUrl(config);
  const apiKey = getProviderApiKey(config);
  const model = getProviderModel(config);

  if (!baseUrl) {
    throw new Error(tr('آدرس سرور (Base URL) تنظیم نشده است.', 'Base URL is not configured.'));
  }
  if (!meta.keyOptional && !apiKey) {
    throw new Error(
      tr(
        `کلید API برای ${meta.shortName} تنظیم نشده است. لطفاً کلید خود را در تنظیمات وارد کنید.`,
        `API key for ${meta.shortName} is not configured. Please enter your key in Settings.`
      )
    );
  }

  const canRelay = RELAY_ALLOWED_BASES.has(baseUrl) && Boolean(apiKey);
  const preferRelay = !meta.corsDirect && canRelay;

  const execute = async (useJsonFormat: boolean) => {
    let attemptViaRelay = preferRelay;
    try {
      const first = await sendOpenAiRequest({
        baseUrl,
        apiKey,
        model,
        messages,
        viaRelay: attemptViaRelay,
        useJsonFormat,
        maxTokens,
      });
      // In pure local Vite dev/preview without Vercel serverless routes, /api/ai returns 404.
      if (attemptViaRelay && first.status === 404 && !first.ok) {
        attemptViaRelay = false;
        return await sendOpenAiRequest({
          baseUrl,
          apiKey,
          model,
          messages,
          viaRelay: false,
          useJsonFormat,
          maxTokens,
        });
      }
      return first;
    } catch (err) {
      // If direct browser fetch fails (e.g. CORS block) and the host is allowlisted, try /api/ai relay.
      if (!attemptViaRelay && canRelay) {
        return await sendOpenAiRequest({
          baseUrl,
          apiKey,
          model,
          messages,
          viaRelay: true,
          useJsonFormat,
          maxTokens,
        });
      }
      throw err;
    }
  };

  let res = await execute(true);

  // Some free/open-weight models reject `response_format: { type: "json_object" }`. Retry cleanly without it.
  if (!res.ok && res.status === 400) {
    const errMsg = readUpstreamErrorMessage(res.data, res.status);
    if (/response_format|json_object|unsupported|schema/i.test(errMsg)) {
      res = await execute(false);
    }
  }

  if (!res.ok) {
    const errMsg = readUpstreamErrorMessage(res.data, res.status);
    throw new Error(`${res.status}: ${errMsg}`);
  }

  const content = readChatCompletionText(res.data);
  if (!content) {
    throw new Error(
      tr(
        `${meta.shortName} پاسخ خالی برگرداند. لطفاً دوباره امتحان کنید.`,
        `${meta.shortName} returned an empty response. Please try again.`
      )
    );
  }
  return content;
}

async function callGeminiPhoto(
  image: CompressedImage,
  department: DepartmentId,
  apiKey: string,
  model: string
): Promise<string> {
  const { GoogleGenAI, Type } = await import('@google/genai');
  const ai = new GoogleGenAI({ apiKey });
  const response = await ai.models.generateContent({
    model,
    contents: [
      {
        inlineData: {
          mimeType: 'image/jpeg',
          data: image.base64,
        },
      },
      buildPhotoPrompt(department),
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
  return (response.text ?? '').trim();
}

async function callGeminiText(
  invoiceText: string,
  hintDepartment: DepartmentId,
  apiKey: string,
  model: string
): Promise<string> {
  const { GoogleGenAI, Type } = await import('@google/genai');
  const ai = new GoogleGenAI({ apiKey });
  const response = await ai.models.generateContent({
    model,
    contents: buildTextPrompt(invoiceText, hintDepartment),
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
  return (response.text ?? '').trim();
}

export async function extractFactorWithAi(
  image: CompressedImage,
  department: DepartmentId,
  configOverride?: AiConfig
): Promise<ScannedFactorResult> {
  const config = configOverride ?? getAiConfig();
  const model = getProviderModel(config);

  let text = '';
  if (config.provider === 'gemini') {
    const apiKey = getProviderApiKey(config, 'gemini');
    if (!apiKey) {
      throw new Error(
        tr(
          'کلید API جمنای تنظیم نشده است. لطفاً کلید خود را در تنظیمات وارد کنید.',
          'Gemini API key is not configured. Please enter your key in Settings.'
        )
      );
    }
    text = await callGeminiPhoto(image, department, apiKey, model);
  } else {
    text = await callOpenAiCompatibleChat(config, [
      {
        role: 'user',
        content: [
          { type: 'text', text: buildPhotoPrompt(department) },
          { type: 'image_url', image_url: { url: image.dataUrl } },
        ],
      },
    ]);
  }

  if (!text) {
    throw new Error(
      tr(
        'هوش مصنوعی پاسخ خالی برگرداند. لطفاً عکس واضح‌تری امتحان کنید.',
        'AI returned an empty response. Please try a clearer photo.'
      )
    );
  }

  const parsed = parseAiJson(text);
  return {
    department: safeDepartment(parsed.department, department),
    factorNumber: safeText(parsed.factorNumber, 60),
    date: safeIsoDate(parsed.date),
    totalAmount: safeAmount(parsed.totalAmount),
    itemSummary: safeText(parsed.itemSummary ?? parsed.items, 1000),
    companyName: cleanCompanyName(safeText(parsed.companyName, 160)),
    notes: safeText(parsed.notes, 300),
    direction: safeDirection(parsed.direction),
  };
}

export async function extractFactorFromTextWithAi(
  rawText: string,
  hintDepartment: DepartmentId,
  configOverride?: AiConfig
): Promise<AiFactorExtraction> {
  const invoiceText = rawText.trim().slice(0, 15000);
  if (!invoiceText) {
    throw new Error(tr('متنی برای تحلیل وارد نشده است.', 'No text provided to analyze.'));
  }

  const config = configOverride ?? getAiConfig();
  const model = getProviderModel(config);

  let text = '';
  if (config.provider === 'gemini') {
    const apiKey = getProviderApiKey(config, 'gemini');
    if (!apiKey) {
      throw new Error(
        tr(
          'کلید API جمنای تنظیم نشده است. لطفاً کلید خود را در تنظیمات وارد کنید.',
          'Gemini API key is not configured. Please enter your key in Settings.'
        )
      );
    }
    text = await callGeminiText(invoiceText, hintDepartment, apiKey, model);
  } else {
    text = await callOpenAiCompatibleChat(config, [
      {
        role: 'system',
        content: 'You extract pharmacy invoice fields and always respond with strict valid JSON only.',
      },
      { role: 'user', content: buildTextPrompt(invoiceText, hintDepartment) },
    ]);
  }

  if (!text) {
    throw new Error(
      tr(
        'هوش مصنوعی پاسخ خالی برگرداند. لطفاً دوباره امتحان کنید.',
        'AI returned an empty response. Please try again.'
      )
    );
  }

  const parsed = parseAiJson(text);
  return {
    department: safeDepartment(parsed.department, hintDepartment),
    companyName: cleanCompanyName(safeText(parsed.companyName, 160)),
    factorNumber: safeText(parsed.factorNumber, 60),
    date: safeIsoDate(parsed.date),
    totalAmount: safeAmount(parsed.totalAmount),
    items: safeText(parsed.items ?? parsed.itemSummary, 1000),
    notes: safeText(parsed.notes, 300),
    direction: safeDirection(parsed.direction),
  };
}

/** Tests connectivity, key validity, and model availability with a tiny JSON prompt. */
export async function testAiConnection(config: AiConfig): Promise<{ model: string; ok: boolean }> {
  const model = getProviderModel(config);
  if (config.provider === 'gemini') {
    const apiKey = getProviderApiKey(config, 'gemini') || getEnvGeminiKey();
    if (!apiKey) {
      throw new Error(tr('ابتدا کلید API جمنای را وارد کنید.', 'Enter a Gemini API key first.'));
    }
    const { GoogleGenAI } = await import('@google/genai');
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model,
      contents: 'Respond with exact JSON: {"ok":true}',
    });
    const text = (response.text ?? '').trim();
    if (!text) throw new Error(tr('پاسخ خالی دریافت شد.', 'Received empty response.'));
    return { model, ok: true };
  }

  const reply = await callOpenAiCompatibleChat(
    config,
    [{ role: 'user', content: 'Respond with exact JSON: {"ok":true}' }],
    256
  );
  if (!reply) throw new Error(tr('پاسخ خالی دریافت شد.', 'Received empty response.'));
  return { model, ok: true };
}

/** Backward-compatible wrappers for older Gemini call sites. */
export async function extractFactorWithGemini(
  image: CompressedImage,
  department: DepartmentId,
  apiKey: string
): Promise<ScannedFactorResult> {
  const cfg = getAiConfig();
  return extractFactorWithAi(image, department, {
    ...cfg,
    provider: 'gemini',
    keys: { ...cfg.keys, gemini: apiKey },
  });
}

export async function extractFactorFromTextWithGemini(
  rawText: string,
  hintDepartment: DepartmentId,
  apiKey: string
): Promise<AiFactorExtraction> {
  const cfg = getAiConfig();
  return extractFactorFromTextWithAi(rawText, hintDepartment, {
    ...cfg,
    provider: 'gemini',
    keys: { ...cfg.keys, gemini: apiKey },
  });
}

export { saveAiConfig };
