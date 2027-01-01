import type { VercelRequest, VercelResponse } from '@vercel/node';

// Strict HTTPS allowlist to avoid turning this relay into an open SSRF proxy.
const ALLOWED_BASE_URLS = new Set([
  'https://openrouter.ai/api/v1',
  'https://api.mistral.ai/v1',
  'https://api.groq.com/openai/v1',
  'https://router.huggingface.co/v1',
  'https://api.cerebras.ai/v1',
  'https://api.deepseek.com/v1',
]);

interface AiRelayBody {
  baseUrl?: unknown;
  apiKey?: unknown;
  model?: unknown;
  messages?: unknown;
  responseFormat?: unknown;
  temperature?: unknown;
  maxTokens?: unknown;
}

function normalizeBaseUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().replace(/\/+$/, '');
}

/**
 * Lightweight stateless CORS relay for allowlisted OpenAI-compatible AI providers.
 * User API keys are never logged, stored, or persisted on the server.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as AiRelayBody;
  const baseUrl = normalizeBaseUrl(body.baseUrl);
  if (!ALLOWED_BASE_URLS.has(baseUrl)) {
    res.status(400).json({ error: 'Provider base URL is not allowlisted for server relay.' });
    return;
  }

  const apiKey = typeof body.apiKey === 'string' ? body.apiKey.trim() : '';
  if (!apiKey) {
    res.status(400).json({ error: 'API key is required.' });
    return;
  }

  const model = typeof body.model === 'string' ? body.model.trim() : '';
  if (!model || model.length > 160) {
    res.status(400).json({ error: 'A valid model ID is required.' });
    return;
  }

  if (!Array.isArray(body.messages) || body.messages.length === 0 || body.messages.length > 8) {
    res.status(400).json({ error: 'Invalid messages payload.' });
    return;
  }

  const payload: Record<string, unknown> = {
    model,
    messages: body.messages,
  };

  if (typeof body.temperature === 'number' && Number.isFinite(body.temperature)) {
    payload.temperature = Math.max(0, Math.min(2, body.temperature));
  }
  if (typeof body.maxTokens === 'number' && Number.isFinite(body.maxTokens)) {
    payload.max_tokens = Math.max(32, Math.min(4096, Math.round(body.maxTokens)));
  }
  if (
    body.responseFormat &&
    typeof body.responseFormat === 'object' &&
    (body.responseFormat as { type?: unknown }).type === 'json_object'
  ) {
    payload.response_format = { type: 'json_object' };
  }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
  };

  if (baseUrl === 'https://openrouter.ai/api/v1') {
    headers['X-Title'] = 'FactorFlow';
  }

  try {
    const upstream = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });

    const text = await upstream.text();
    let parsed: unknown = null;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      parsed = { error: { message: text.slice(0, 400) || `HTTP ${upstream.status}` } };
    }

    res.status(upstream.status).json(parsed);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Upstream provider request failed.';
    res.status(502).json({ error: { message } });
  }
}
