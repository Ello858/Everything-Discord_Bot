/* © 2026 Ello858 — Everything Discord Bot. Source-available under the EDBL; attribution required. */
import { backoffDelay, sleep } from '../../core/limiter.js';
import { childLogger } from '../../core/logger.js';

const log = childLogger('gemini');

export type GeminiResult<T> = { ok: true; data: T } | { ok: false; error: string; retryable: boolean };

interface BaseRequest {
  system: string;
  prompt: string;
  temperature?: number;
  maxOutputTokens?: number;
  timeoutMs?: number;
  /** Label for logs; never contains message content. */
  label: string;
}

export interface GeminiJsonRequest<T> extends BaseRequest {
  /** Validates and narrows the parsed JSON; throw to reject bad output. */
  validate: (raw: unknown) => T;
  responseSchema?: Record<string, unknown>;
}

interface GeminiApiResponse {
  candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[];
  promptFeedback?: { blockReason?: string };
  error?: { code?: number; message?: string; status?: string };
}

/**
 * Models Google has retired. Requests to them fail for new API keys, so the
 * replacement is used automatically instead of breaking AI features.
 */
export const RETIRED_MODELS: Record<string, string> = {
  'gemini-2.5-flash': 'gemini-3.5-flash-lite',
  'gemini-2.5-pro': 'gemini-3.8-flash',
};

const RETRYABLE_STATUS = new Set([408, 409, 425, 429, 500, 502, 503, 504]);
const DEFAULT_TIMEOUT = 20_000;
const MAX_ATTEMPTS = 3;

/**
 * Thin wrapper over the Gemini generateContent endpoint.
 *
 * Dependency-free: timeouts, exponential backoff on transient errors, quota
 * exhaustion surfaced as a readable message, and strict validation of anything
 * the model returns before it is trusted.
 */
export class GeminiService {
  readonly available: boolean;
  private activeModel: string;

  constructor(
    private readonly apiKey: string | undefined,
    model: string,
  ) {
    this.available = Boolean(apiKey);
    const requested = model.trim();
    const replacement = RETIRED_MODELS[requested];
    if (replacement) {
      log.warn({ from: requested, to: replacement }, 'That Gemini model was retired by Google; using its replacement');
    }
    this.activeModel = replacement ?? requested;
  }

  /** The model actually used; a retired name is swapped for its replacement. */
  get model(): string {
    return this.activeModel;
  }

  get statusLabel(): string {
    return this.available ? `configured (${this.model})` : 'not configured';
  }

  async generateJson<T>(request: GeminiJsonRequest<T>): Promise<GeminiResult<T>> {
    const raw = await this.invoke(request, true);
    if (!raw.ok) return raw;

    let parsed: unknown;
    try {
      parsed = JSON.parse(stripCodeFence(raw.data));
    } catch {
      return { ok: false, error: 'Gemini returned malformed JSON.', retryable: false };
    }
    try {
      return { ok: true, data: request.validate(parsed) };
    } catch (validationError) {
      log.warn({ err: validationError, label: request.label }, 'Rejected invalid Gemini output');
      return { ok: false, error: 'Gemini returned output that failed validation.', retryable: false };
    }
  }

  async generateText(request: BaseRequest): Promise<GeminiResult<string>> {
    return this.invoke(request, false);
  }

  private async invoke(request: BaseRequest, json: boolean): Promise<GeminiResult<string>> {
    if (!this.apiKey) return { ok: false, error: 'Gemini API key is not configured.', retryable: false };

    const generationConfig: Record<string, unknown> = {
      temperature: request.temperature ?? 0.2,
      maxOutputTokens: request.maxOutputTokens ?? 512,
    };
    if (json) {
      generationConfig.responseMimeType = 'application/json';
      const schema = (request as GeminiJsonRequest<unknown>).responseSchema;
      if (schema) generationConfig.responseSchema = schema;
    }

    const body = {
      contents: [{ role: 'user', parts: [{ text: request.prompt }] }],
      systemInstruction: { parts: [{ text: request.system }] },
      generationConfig,
      safetySettings: [
        'HARM_CATEGORY_HARASSMENT',
        'HARM_CATEGORY_HATE_SPEECH',
        'HARM_CATEGORY_SEXUALLY_EXPLICIT',
        'HARM_CATEGORY_DANGEROUS_CONTENT',
      ].map((category) => ({ category, threshold: 'BLOCK_ONLY_HIGH' })),
    };

    let lastError = 'Gemini request failed.';
    let retryable = false;
    let switchedModel = false;

    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        this.activeModel,
      )}:generateContent?key=${encodeURIComponent(this.apiKey)}`;
      try {
        const response = await fetch(url, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(request.timeoutMs ?? DEFAULT_TIMEOUT),
        });

        const payload = (await response.json().catch(() => ({}))) as GeminiApiResponse;

        if (!response.ok) {
          const code = payload.error?.code ?? response.status;
          // A retired or unknown model returns 404 with the replacement named
          // in the message; use it once instead of failing the feature.
          if (response.status === 404 && !switchedModel) {
            // The message mentions the model that failed first and the
            // replacement last, so take the last name that is not the current one.
            const mentioned = [...(payload.error?.message ?? '').matchAll(/models\/([\w.-]+)/g)].map(
              (match) => match[1] ?? '',
            );
            const suggested = mentioned.reverse().find((name) => name && name !== this.activeModel);
            if (suggested && suggested !== this.activeModel) {
              log.warn(
                { from: this.activeModel, to: suggested },
                'Gemini model is not available for this key; retrying with the model Google suggested',
              );
              this.activeModel = suggested;
              switchedModel = true;
              continue;
            }
          }
          retryable = RETRYABLE_STATUS.has(response.status) || code === 429;
          lastError =
            response.status === 429
              ? 'Gemini quota exhausted (rate limit). Try again shortly.'
              : `Gemini error ${response.status}: ${payload.error?.message ?? response.statusText}`;
          if (retryable && attempt < MAX_ATTEMPTS - 1) {
            await sleep(backoffDelay(attempt));
            continue;
          }
          log.warn(
            { label: request.label, status: response.status, code, error: lastError },
            'Gemini request rejected',
          );
          return { ok: false, error: lastError, retryable };
        }

        if (payload.promptFeedback?.blockReason) {
          return { ok: false, error: `Gemini blocked the request (${payload.promptFeedback.blockReason}).`, retryable: false };
        }

        const text = payload.candidates?.[0]?.content?.parts?.map((part) => part.text ?? '').join('') ?? '';
        if (!text.trim()) {
          return { ok: false, error: 'Gemini returned an empty response.', retryable: false };
        }
        return { ok: true, data: text.trim() };
      } catch (error) {
        const timedOut = error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError');
        retryable = true;
        lastError = timedOut ? 'Gemini request timed out.' : 'Could not reach Gemini.';
        if (attempt < MAX_ATTEMPTS - 1) {
          await sleep(backoffDelay(attempt));
          continue;
        }
        log.warn({ err: error, label: request.label }, 'Gemini request failed');
      }
    }

    return { ok: false, error: lastError, retryable };
  }
}

function stripCodeFence(text: string): string {
  const trimmed = text.trim();
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  return fenced?.[1] ?? trimmed;
}
