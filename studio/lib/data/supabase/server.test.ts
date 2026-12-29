import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { RequestScopedClient } from './request-client';

/**
 * Data-Source client factory invariants (ADR-0003 / ADR-0059 §3).
 *  - createClientWithToken builds an anon-key client carrying the caller's bearer in the
 *    Authorization header (so PostgREST reads run under that token's RLS) and reads no cookies.
 *  - createClient returns the request-scoped (token) client when one is active, so the MCP route's
 *    governed pipeline runs under the caller's identity; otherwise it builds the normal cookie client.
 * createServerClient and next/headers are mocked — we assert on the arguments, not a live Supabase.
 */
const { createServerClientMock, cookiesMock } = vi.hoisted(() => ({
  createServerClientMock: vi.fn((url: string, key: string, opts: unknown) => ({ url, key, opts })),
  cookiesMock: vi.fn(async () => ({ getAll: () => [], set: () => {} })),
}));

vi.mock('@supabase/ssr', () => ({ createServerClient: createServerClientMock }));
vi.mock('next/headers', () => ({ cookies: cookiesMock }));

import { createClient, createClientWithToken } from './server';
import { runWithClient } from './request-client';

beforeEach(() => {
  vi.clearAllMocks();
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://proj.supabase.co';
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-key';
});

describe('createClientWithToken', () => {
  it('sets the bearer in the Authorization header and reads no cookies', () => {
    createClientWithToken('jwt-abc');
    expect(createServerClientMock).toHaveBeenCalledTimes(1);
    const [url, key, opts] = createServerClientMock.mock.calls[0] as [
      string,
      string,
      { global: { headers: Record<string, string> }; cookies: { getAll: () => unknown[] } },
    ];
    expect(url).toBe('https://proj.supabase.co');
    expect(key).toBe('anon-key');
    expect(opts.global.headers.Authorization).toBe('Bearer jwt-abc');
    expect(opts.cookies.getAll()).toEqual([]);
  });
});

describe('createClient', () => {
  it('returns the request-scoped client when one is active (never touches cookies)', async () => {
    const override = { id: 'token-client' } as unknown as RequestScopedClient;
    await runWithClient(override, async () => {
      expect(await createClient()).toBe(override);
    });
    expect(createServerClientMock).not.toHaveBeenCalled();
    expect(cookiesMock).not.toHaveBeenCalled();
  });

  it('builds the cookie-based client when no override is active', async () => {
    await createClient();
    expect(cookiesMock).toHaveBeenCalledTimes(1);
    expect(createServerClientMock).toHaveBeenCalledTimes(1);
  });
});
