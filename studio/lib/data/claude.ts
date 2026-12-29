/**
 * Model-gateway access (Data-Source layer, ADR-0003 / ADR-0044).
 *
 * Every model call goes through OpenRouter's OpenAI-compatible Chat Completions API — one
 * swappable seam (ADR-0044). The key (OPENROUTER_API_KEY) and the model slug (OPENROUTER_MODEL)
 * are read from the server env; neither is ever exposed to the browser (ADR-0010), and the call
 * is server-side only. This slice keeps Claude as the model (sequencing "A"); routing a cheaper
 * model per task is a config change next week (ADR-0045), not a code change.
 *
 * arch-gate bans the gateway markers (openrouter.ai, OPENROUTER_API_KEY) and the Anthropic SDK in
 * app/ and lib/domain, so every model call stays in this one module.
 */
const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';

/**
 * The model slug is configuration, not code (ADR-0045 — the model is swappable). It defaults to
 * the Claude Sonnet slug but is overridden by OPENROUTER_MODEL with no code change.
 * NOTE: confirm the exact slug against OpenRouter's live catalog in your account before relying on
 * the default — OpenRouter namespaces models (e.g. "anthropic/claude-sonnet-5.5") and the suffix
 * can vary; a wrong slug is a one-line env fix, not a redeploy of this file.
 */
export const DEFAULT_MODEL = 'anthropic/claude-sonnet-5.5';
function modelSlug(): string {
  return process.env.OPENROUTER_MODEL?.trim() || DEFAULT_MODEL;
}

/**
 * The call is bounded (PenTest F-15 / SR-19): each attempt stops after a timeout (AbortSignal), with
 * at most 2 retries on a transient upstream failure, so a hung request can't tie up a serverless
 * function; and the returned text is capped at 6,000 characters before any caller stores or shows
 * it. A timeout or network error becomes the clean tagged error below — never a throw.
 *
 * App callers always use CLAUDE_TIMEOUT_MS (30s). The eval harness may opt into a longer per-attempt
 * timeout — reasoning models (e.g. GPT-5 mini/nano) can think past 30s on a short task and otherwise
 * abort with no draft — but every call stays hard-capped at MAX_TIMEOUT_MS_CEILING, so the F-15/SR-19
 * resource bound (a request can't hang unboundedly) holds regardless of what a caller requests.
 */
export const CLAUDE_TIMEOUT_MS = 30_000;
export const MAX_TIMEOUT_MS_CEILING = 120_000;
export const CLAUDE_MAX_RETRIES = 2;
export const MAX_AI_TEXT_CHARS = 6_000;

/** Resolve a caller's requested per-attempt timeout to a safe value within the F-15/SR-19 bound. */
function clampTimeout(requested?: number): number {
  if (requested === undefined || !Number.isFinite(requested) || requested < 1) {
    return CLAUDE_TIMEOUT_MS;
  }
  return Math.min(Math.floor(requested), MAX_TIMEOUT_MS_CEILING);
}

/**
 * Output-token bound (PenTest F-15 / SR-19). App callers always use DEFAULT_MAX_OUTPUT_TOKENS, so
 * the production ceiling is unchanged. The eval harness may opt into more headroom — reasoning
 * models (e.g. GPT-5 mini/nano) otherwise spend the whole budget on hidden reasoning and return an
 * EMPTY draft, and the judge's JSON gets truncated — but every call stays hard-capped at
 * MAX_OUTPUT_TOKENS_CEILING, so the resource bound holds regardless of what a caller requests. The
 * returned text is still capped at MAX_AI_TEXT_CHARS on top of this.
 */
export const DEFAULT_MAX_OUTPUT_TOKENS = 1024;
export const MAX_OUTPUT_TOKENS_CEILING = 8192;

/** Resolve a caller's requested output-token limit to a safe value within the F-15/SR-19 bound. */
function clampOutputTokens(requested?: number): number {
  if (requested === undefined || !Number.isFinite(requested) || requested < 1) {
    return DEFAULT_MAX_OUTPUT_TOKENS;
  }
  return Math.min(Math.floor(requested), MAX_OUTPUT_TOKENS_CEILING);
}

export type DraftResult =
  { ok: true; text: string } | { ok: false; reason: 'refused' | 'error'; message: string };

/**
 * Ask the model for a draft through the gateway. Returns a tagged result so callers degrade
 * gracefully (ADR-0014 / Q4): a safety refusal and an API error are both handled, never thrown
 * past this layer. Bounded per F-15 / SR-19 (see the constants above).
 */
export async function draftWithClaude(
  systemPrompt: string,
  userInput: string,
  /** Optional per-call model slug override (config, ADR-0045). Defaults to OPENROUTER_MODEL /
   *  DEFAULT_MODEL, so app callers are unchanged; the eval harness passes a candidate slug. */
  model?: string,
  /** Optional output-token headroom (eval only). Omitted by app callers → DEFAULT_MAX_OUTPUT_TOKENS,
   *  so the F-15/SR-19 ceiling is unchanged in production; always clamped to MAX_OUTPUT_TOKENS_CEILING. */
  maxTokens?: number,
  /** Optional per-attempt timeout in ms (eval only). Omitted by app callers → CLAUDE_TIMEOUT_MS (30s),
   *  so production is unchanged; always clamped to MAX_TIMEOUT_MS_CEILING. */
  timeoutMs?: number,
): Promise<DraftResult> {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    return {
      ok: false,
      reason: 'error',
      message: 'Model gateway error: OPENROUTER_API_KEY is not set.',
    };
  }

  const body = JSON.stringify({
    model: model?.trim() || modelSlug(),
    max_tokens: clampOutputTokens(maxTokens),
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userInput },
    ],
  });

  // Initial attempt + at most CLAUDE_MAX_RETRIES retries, each with its own timeout (SR-19).
  const perAttemptTimeout = clampTimeout(timeoutMs);
  let lastError = 'Model gateway error: request failed.';
  for (let attempt = 0; attempt <= CLAUDE_MAX_RETRIES; attempt++) {
    try {
      const res = await fetch(OPENROUTER_URL, {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body,
        signal: AbortSignal.timeout(perAttemptTimeout),
      });

      // Retry only transient upstream failures (429 / 5xx); other non-2xx fail cleanly now.
      if (res.status === 429 || res.status >= 500) {
        lastError = `Model gateway error: upstream returned ${res.status}.`;
        continue;
      }
      if (!res.ok) {
        return { ok: false, reason: 'error', message: `Model gateway error: ${res.status}.` };
      }

      const data = await res.json();

      // OpenRouter can report an error object even with HTTP 200.
      if (data?.error) {
        const detail = typeof data.error?.message === 'string' ? data.error.message : 'unknown';
        return { ok: false, reason: 'error', message: `Model gateway error: ${detail}.` };
      }

      const choice = data?.choices?.[0];
      // A content/safety filter maps to the same 'refused' contract as before (ADR-0015 handling).
      if (choice?.finish_reason === 'content_filter') {
        return {
          ok: false,
          reason: 'refused',
          message: 'The AI declined this request on safety grounds.',
        };
      }

      const content = choice?.message?.content;
      const text = typeof content === 'string' ? content.trim() : '';
      // Cap AI text before any caller stores or shows it (SR-19). A trim is safe, not silent: the
      // self-critique path already fails closed to human review (lib/domain/pipeline.ts).
      return { ok: true, text: text.slice(0, MAX_AI_TEXT_CHARS) };
    } catch (error) {
      // A per-attempt timeout (AbortSignal → DOMException) or network error (TypeError) lands here;
      // retry if attempts remain. Read .message defensively — a timeout is not an Error subclass.
      const detail = (error as { message?: unknown })?.message;
      lastError = `Model gateway error: ${typeof detail === 'string' ? detail : 'request failed'}`;
    }
  }
  return { ok: false, reason: 'error', message: lastError };
}
