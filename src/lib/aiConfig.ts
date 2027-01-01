import { GEMINI_MODEL } from '../types';
import { getLang, tr, type AppLang } from './i18n';

export type AiProviderId =
  | 'openrouter'
  | 'groq'
  | 'mistral'
  | 'huggingface'
  | 'gemini'
  | 'custom';

export interface AiProviderMeta {
  id: AiProviderId;
  name: string;
  shortName: string;
  baseUrl: string;
  defaultModel: string;
  modelPlaceholder: string;
  keyPlaceholder: string;
  keyOptional?: boolean;
  /** True when the provider reliably supports browser CORS directly. */
  corsDirect: boolean;
  /** True when this provider supports the Vercel /api/ai relay for CORS-free calls. */
  supportsRelay: boolean;
  supportsVision: 'yes' | 'model' | 'no';
  docsUrl: string;
  docsLabel: string;
  badgeFa: string;
  badgeEn: string;
  summaryFa: string;
  summaryEn: string;
  regionFa: string;
  regionEn: string;
}

export const AI_PROVIDERS: AiProviderMeta[] = [
  {
    id: 'openrouter',
    name: 'OpenRouter (Free Router)',
    shortName: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'openrouter/free',
    modelPlaceholder: 'openrouter/free',
    keyPlaceholder: 'sk-or-v1-...',
    corsDirect: true,
    supportsRelay: true,
    supportsVision: 'model',
    docsUrl: 'https://openrouter.ai/keys',
    docsLabel: 'OpenRouter Keys',
    badgeFa: 'رایگان · چندمدلی',
    badgeEn: 'Free · Multi-model',
    summaryFa:
      'با یک کلید رایگان به ده‌ها مدل متن‌باز سبک و سریع (از جمله مدل‌های :free) دسترسی دارید. بهترین انتخاب برای متن‌های پرتعداد بدون نیاز به ارسال عکس.',
    summaryEn:
      'Access dozens of free lightweight models with one key (openrouter/free auto-picks an available free model). Great for high-volume pasted text.',
    regionFa: 'در بسیاری از مناطق در دسترس است و مستقیم در مرورگر کار می‌کند.',
    regionEn: 'Broad global access and works directly from the browser (CORS enabled).',
  },
  {
    id: 'groq',
    name: 'Groq (Ultra-Fast Free Tier)',
    shortName: 'Groq',
    baseUrl: 'https://api.groq.com/openai/v1',
    defaultModel: 'openai/gpt-oss-120b',
    modelPlaceholder: 'openai/gpt-oss-120b',
    keyPlaceholder: 'gsk_...',
    corsDirect: false,
    supportsRelay: true,
    supportsVision: 'model',
    docsUrl: 'https://console.groq.com/keys',
    docsLabel: 'Groq Console',
    badgeFa: 'فوق‌سریع · رایگان',
    badgeEn: 'Ultra-fast · Free',
    summaryFa:
      'سریع‌ترین پاسخ برای تحلیل متن فاکتورها با سهمیه رایگان بدون نیاز به کارت بانکی. نام مدل را می‌توانید از لیست مدل‌های Groq تغییر دهید.',
    summaryEn:
      'Blazing-fast text parsing with a free tier (no credit card required). Model ID can be changed anytime to match active Groq models.',
    regionFa: 'روی نسخه وب از طریق رله سرور برنامه (بدون خطای CORS) فراخوانی می‌شود.',
    regionEn: 'Uses the app’s stateless server relay on Vercel to avoid browser CORS errors.',
  },
  {
    id: 'mistral',
    name: 'Mistral AI (Free Mode)',
    shortName: 'Mistral',
    baseUrl: 'https://api.mistral.ai/v1',
    defaultModel: 'mistral-small-latest',
    modelPlaceholder: 'mistral-small-latest',
    keyPlaceholder: 'mistral-...',
    corsDirect: false,
    supportsRelay: true,
    supportsVision: 'model',
    docsUrl: 'https://console.mistral.ai/api-keys',
    docsLabel: 'Mistral Studio',
    badgeFa: 'اروپایی · سبک',
    badgeEn: 'EU · Lightweight',
    summaryFa:
      'ارائه‌دهنده اروپایی با حالت رایگان و مدل سبک mistral-small-latest برای استخراج دقیق JSON از متن فاکتورهای فارسی و انگلیسی.',
    summaryEn:
      'European AI provider with Free Mode and lightweight mistral-small-latest, strong at structured JSON extraction from Persian & English text.',
    regionFa: 'اروپایی — روی نسخه وب بدون خطای CORS از طریق سرور برنامه کار می‌کند.',
    regionEn: 'EU-hosted alternative; routes through the app’s stateless relay on Vercel.',
  },
  {
    id: 'huggingface',
    name: 'Hugging Face Router',
    shortName: 'Hugging Face',
    baseUrl: 'https://router.huggingface.co/v1',
    defaultModel: 'Qwen/Qwen2.5-7B-Instruct',
    modelPlaceholder: 'Qwen/Qwen2.5-7B-Instruct',
    keyPlaceholder: 'hf_...',
    corsDirect: false,
    supportsRelay: true,
    supportsVision: 'model',
    docsUrl: 'https://huggingface.co/settings/tokens',
    docsLabel: 'HF Tokens',
    badgeFa: 'متن‌باز · چندزبانه',
    badgeEn: 'Open-weight · Multilingual',
    summaryFa:
      'دسترسی به مدل‌های متن‌باز سبک مثل Qwen2.5 (بسیار خوب در متن‌های فارسی) با اعتبار رایگان ماهانه روی Hugging Face.',
    summaryEn:
      'Unified router for open-weight models like Qwen2.5 (strong Persian & English handling) with free monthly inference credits.',
    regionFa: 'روی نسخه وب از طریق رله سرور برنامه (بدون خطای CORS) فراخوانی می‌شود.',
    regionEn: 'Routes through the app’s stateless relay on Vercel to avoid CORS issues.',
  },
  {
    id: 'gemini',
    name: 'Google Gemini',
    shortName: 'Gemini',
    baseUrl: '',
    defaultModel: GEMINI_MODEL,
    modelPlaceholder: GEMINI_MODEL,
    keyPlaceholder: 'AIza...',
    corsDirect: true,
    supportsRelay: false,
    supportsVision: 'yes',
    docsUrl: 'https://aistudio.google.com/app/apikey',
    docsLabel: 'Google AI Studio',
    badgeFa: 'عکس + متن · دقیق',
    badgeEn: 'Photo + Text',
    summaryFa:
      'دقیق‌ترین گزینه برای خواندن مستقیم عکس فاکتور و متن‌های فارسی/انگلیسی در صورت در دسترس بودن در منطقه شما.',
    summaryEn:
      'Strongest built-in option for direct invoice photo OCR plus Persian & English text parsing where accessible.',
    regionFa: 'در برخی مناطق ممکن است محدود یا نیاز به VPN داشته باشد.',
    regionEn: 'May be geo-restricted in certain regions without a VPN.',
  },
  {
    id: 'custom',
    name: 'Custom / Local (Ollama, LM Studio, Proxy)',
    shortName: 'Custom / Local',
    baseUrl: 'http://localhost:11434/v1',
    defaultModel: 'qwen2.5:7b',
    modelPlaceholder: 'qwen2.5:7b',
    keyPlaceholder: 'Optional API key...',
    keyOptional: true,
    corsDirect: true,
    supportsRelay: false,
    supportsVision: 'model',
    docsUrl: 'https://ollama.com',
    docsLabel: 'Ollama',
    badgeFa: 'بدون محدودیت · محلی',
    badgeEn: 'Uncensored · Local',
    summaryFa:
      'اتصال به هر سرویس سازگار با OpenAI: مدل‌های کاملاً آفلاین و بدون سانسور روی لپ‌تاپ (Ollama / LM Studio) یا پروکسی منطقه‌ای دلخواه.',
    summaryEn:
      'Connect any OpenAI-compatible URL: 100% private/offline local models (Ollama, LM Studio) or any third-party gateway/proxy.',
    regionFa: 'هیچ محدودیت منطقه‌ای ندارد؛ روی Ollama حتی بدون اینترنت و کلید کار می‌کند.',
    regionEn: 'No regional blocks; Ollama & LM Studio run offline with no API key required.',
  },
];

export const CUSTOM_ENDPOINT_PRESETS: Array<{
  label: string;
  baseUrl: string;
  model: string;
  needsKey: boolean;
}> = [
  {
    label: 'Ollama (Local)',
    baseUrl: 'http://localhost:11434/v1',
    model: 'qwen2.5:7b',
    needsKey: false,
  },
  {
    label: 'LM Studio (Local)',
    baseUrl: 'http://localhost:1234/v1',
    model: 'local-model',
    needsKey: false,
  },
  {
    label: 'Cerebras',
    baseUrl: 'https://api.cerebras.ai/v1',
    model: 'llama-3.3-70b',
    needsKey: true,
  },
  {
    label: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    model: 'deepseek-chat',
    needsKey: true,
  },
];

export const AI_PROVIDER_MAP: Record<AiProviderId, AiProviderMeta> = AI_PROVIDERS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<AiProviderId, AiProviderMeta>
);

const AI_CONFIG_STORAGE = 'factorflow_ai_config_v1';
const LEGACY_GEMINI_KEY_STORAGE = 'factorflow_gemini_api_key_v1';

export interface AiConfig {
  provider: AiProviderId;
  keys: Partial<Record<AiProviderId, string>>;
  models: Partial<Record<AiProviderId, string>>;
  customBaseUrl: string;
}

function isValidProviderId(raw: unknown): raw is AiProviderId {
  return (
    raw === 'openrouter' ||
    raw === 'groq' ||
    raw === 'mistral' ||
    raw === 'huggingface' ||
    raw === 'gemini' ||
    raw === 'custom'
  );
}

export function getEnvGeminiKey(): string {
  return (import.meta.env.VITE_GEMINI_API_KEY ?? '').trim();
}

export function getLegacyLocalGeminiKey(): string {
  try {
    return (localStorage.getItem(LEGACY_GEMINI_KEY_STORAGE) ?? '').trim();
  } catch {
    return '';
  }
}

export function getAiConfig(): AiConfig {
  const legacyGemini = getLegacyLocalGeminiKey();
  const fallback: AiConfig = {
    provider: legacyGemini || getEnvGeminiKey() ? 'gemini' : 'openrouter',
    keys: legacyGemini ? { gemini: legacyGemini } : {},
    models: {},
    customBaseUrl: 'http://localhost:11434/v1',
  };

  try {
    const raw = localStorage.getItem(AI_CONFIG_STORAGE);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<AiConfig>;
    const provider: AiProviderId = isValidProviderId(parsed.provider)
      ? parsed.provider
      : fallback.provider;
    const keys: Partial<Record<AiProviderId, string>> = {};
    if (parsed.keys && typeof parsed.keys === 'object') {
      for (const p of AI_PROVIDERS) {
        const val = parsed.keys[p.id];
        if (typeof val === 'string' && val.trim()) keys[p.id] = val.trim();
      }
    }
    if (!keys.gemini && legacyGemini) {
      keys.gemini = legacyGemini;
    }
    const models: Partial<Record<AiProviderId, string>> = {};
    if (parsed.models && typeof parsed.models === 'object') {
      for (const p of AI_PROVIDERS) {
        const val = parsed.models[p.id];
        if (typeof val === 'string' && val.trim()) {
          const trimmed = val.trim();
          // Groq retired llama-3.3-70b-versatile for free/developer tiers; auto-migrate.
          models[p.id] =
            p.id === 'groq' && trimmed === 'llama-3.3-70b-versatile'
              ? 'openai/gpt-oss-120b'
              : trimmed;
        }
      }
    }
    const customBaseUrl =
      typeof parsed.customBaseUrl === 'string' && parsed.customBaseUrl.trim()
        ? parsed.customBaseUrl.trim().replace(/\/+$/, '')
        : fallback.customBaseUrl;

    return { provider, keys, models, customBaseUrl };
  } catch {
    return fallback;
  }
}

export function saveAiConfig(next: AiConfig): void {
  const cleanedKeys: Partial<Record<AiProviderId, string>> = {};
  for (const p of AI_PROVIDERS) {
    const val = next.keys[p.id]?.trim();
    if (val) cleanedKeys[p.id] = val;
  }
  const cleanedModels: Partial<Record<AiProviderId, string>> = {};
  for (const p of AI_PROVIDERS) {
    const val = next.models[p.id]?.trim();
    if (val) cleanedModels[p.id] = val;
  }
  const payload: AiConfig = {
    provider: next.provider,
    keys: cleanedKeys,
    models: cleanedModels,
    customBaseUrl: next.customBaseUrl.trim().replace(/\/+$/, '') || 'http://localhost:11434/v1',
  };
  try {
    localStorage.setItem(AI_CONFIG_STORAGE, JSON.stringify(payload));
    // Keep legacy key mirrored so older code/helpers stay synced.
    if (cleanedKeys.gemini) {
      localStorage.setItem(LEGACY_GEMINI_KEY_STORAGE, cleanedKeys.gemini);
    } else {
      localStorage.removeItem(LEGACY_GEMINI_KEY_STORAGE);
    }
  } catch {
    // ignore storage errors
  }
}

export function getProviderMeta(id: AiProviderId): AiProviderMeta {
  return AI_PROVIDER_MAP[id];
}

export function getProviderApiKey(config: AiConfig, id: AiProviderId = config.provider): string {
  const local = (config.keys[id] ?? '').trim();
  if (local) return local;
  if (id === 'gemini') return getEnvGeminiKey();
  return '';
}

export function getProviderModel(config: AiConfig, id: AiProviderId = config.provider): string {
  const saved = (config.models[id] ?? '').trim();
  if (saved) return saved;
  return AI_PROVIDER_MAP[id].defaultModel;
}

export function getProviderBaseUrl(config: AiConfig, id: AiProviderId = config.provider): string {
  if (id === 'custom') {
    return (config.customBaseUrl || '').trim().replace(/\/+$/, '');
  }
  return AI_PROVIDER_MAP[id].baseUrl;
}

export function isAiProviderConfigured(config: AiConfig, id: AiProviderId = config.provider): boolean {
  if (id === 'custom') {
    return Boolean(getProviderBaseUrl(config, 'custom') && getProviderModel(config, 'custom'));
  }
  return Boolean(getProviderApiKey(config, id));
}

export function isAiConfigured(): boolean {
  return isAiProviderConfigured(getAiConfig());
}

export function getActiveProviderLabel(): string {
  const cfg = getAiConfig();
  return AI_PROVIDER_MAP[cfg.provider].shortName;
}

export function isGeminiKeyFromEnv(): boolean {
  const cfg = getAiConfig();
  if ((cfg.keys.gemini ?? '').trim()) return false;
  return Boolean(getEnvGeminiKey());
}

export function saveProviderQuickKey(key: string, provider?: AiProviderId): void {
  const cfg = getAiConfig();
  const target = provider ?? cfg.provider;
  const trimmed = key.trim();
  const nextKeys = { ...cfg.keys };
  if (trimmed) nextKeys[target] = trimmed;
  else delete nextKeys[target];
  saveAiConfig({ ...cfg, provider: target, keys: nextKeys });
}

export function getProviderSummary(meta: AiProviderMeta, lang: AppLang = getLang()): {
  badge: string;
  summary: string;
  region: string;
} {
  return {
    badge: tr(meta.badgeFa, meta.badgeEn, lang),
    summary: tr(meta.summaryFa, meta.summaryEn, lang),
    region: tr(meta.regionFa, meta.regionEn, lang),
  };
}
