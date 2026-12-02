import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// ADR-0003 Data-Source boundary + ADR-0044 (OpenRouter gateway) + PenTest F-15 / SR-19:
// draftWithClaude must call the gateway bounded — a per-attempt 30s timeout, at most 2 retries on a
// transient upstream failure, a clean tagged error (never a throw), the 6,000-char cap, and the
// refusal contract. These are Unit tests (BDD R15): global fetch is mocked, no network.

import {
  draftWithClaude,
  CLAUDE_TIMEOUT_MS,
  CLAUDE_MAX_RETRIES,
  MAX_AI_TEXT_CHARS,
} from '@/lib/data/claude';

const fetchMock = vi.fn();

// An OpenAI-shaped chat-completions response body (the gateway's interface).
const okResponse = (content: string, finish_reason = 'stop') =>
  new Response(JSON.stringify({ choices: [{ finish_reason, message: { content } }] }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });

const statusResponse = (status: number) =>
  new Response(JSON.stringify({ error: { message: `upstream ${status}` } }), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

describe('draftWithClaude is bounded over the gateway (F-15 / SR-19)', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    process.env.OPENROUTER_API_KEY = 'test-key';
    delete process.env.OPENROUTER_MODEL;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('uses a 30s per-attempt timeout and retries at most twice on a 5xx', async () => {
    fetchMock.mockResolvedValue(statusResponse(503));
    const result = await draftWithClaude('system', 'input');
    expect(result).toEqual({
      ok: false,
      reason: 'error',
      message: expect.stringContaining('503'),
    });
    // initial attempt + at most CLAUDE_MAX_RETRIES retries
    expect(fetchMock).toHaveBeenCalledTimes(CLAUDE_MAX_RETRIES + 1);
    // every attempt carries an abort signal (the 30s timeout)
    expect(fetchMock.mock.calls[0][1]).toEqual(
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    expect(CLAUDE_TIMEOUT_MS).toBe(30_000);
    expect(CLAUDE_MAX_RETRIES).toBeLessThanOrEqual(2);
  });

  it('turns a timeout / network error into a clean tagged error, never a throw', async () => {
    fetchMock.mockRejectedValue(new DOMException('The operation timed out.', 'TimeoutError'));
    const result = await draftWithClaude('system', 'input');
    expect(result).toEqual({
      ok: false,
      reason: 'error',
      message: expect.stringContaining('Model gateway error'),
    });
  });

  it('returns a clean error (and makes no call) when the API key is missing', async () => {
    delete process.env.OPENROUTER_API_KEY;
    const result = await draftWithClaude('system', 'input');
    expect(result).toEqual({
      ok: false,
      reason: 'error',
      message: expect.stringContaining('OPENROUTER_API_KEY'),
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('caps returned AI text at 6,000 characters before it is returned', async () => {
    fetchMock.mockResolvedValue(okResponse('x'.repeat(7_000)));
    const result = await draftWithClaude('system', 'input');
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.text.length).toBe(MAX_AI_TEXT_CHARS);
      expect(MAX_AI_TEXT_CHARS).toBe(6_000);
    }
  });

  it('leaves text under the cap untouched', async () => {
    fetchMock.mockResolvedValue(okResponse('a short answer'));
    const result = await draftWithClaude('system', 'input');
    expect(result).toEqual({ ok: true, text: 'a short answer' });
  });

  it('reports a content / safety filter as reason "refused" (regression)', async () => {
    fetchMock.mockResolvedValue(okResponse('', 'content_filter'));
    const result = await draftWithClaude('system', 'input');
    expect(result).toEqual({ ok: false, reason: 'refused', message: expect.any(String) });
  });
});
