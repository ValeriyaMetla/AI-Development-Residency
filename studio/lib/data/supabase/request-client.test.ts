import { describe, it, expect } from 'vitest';
import { runWithClient, getRequestScopedClient, type RequestScopedClient } from './request-client';

/**
 * The request-scoped client is how the MCP route runs the governed pipeline + catalog under the
 * caller's token without changing the pipeline (ADR-0059 §3). The invariant it must never break: an
 * override is visible ONLY inside the `runWithClient` scope — never before it, never after it, and
 * never leaking from one request's async context into another.
 */
// A stand-in for a Supabase client; identity is all these tests check.
const fakeClient = (id: string) => ({ id }) as unknown as RequestScopedClient;

describe('request-scoped Supabase client (AsyncLocalStorage)', () => {
  it('has no override outside a runWithClient scope', () => {
    expect(getRequestScopedClient()).toBeUndefined();
  });

  it('exposes the client inside the scope, including across awaits', async () => {
    const client = fakeClient('token-client');
    const result = await runWithClient(client, async () => {
      expect(getRequestScopedClient()).toBe(client);
      await Promise.resolve();
      // Still the same client after an await (same async context).
      expect(getRequestScopedClient()).toBe(client);
      return 'ok';
    });
    expect(result).toBe('ok');
  });

  it('clears the override once the scope ends', async () => {
    await runWithClient(fakeClient('a'), async () => {
      expect(getRequestScopedClient()).toBeDefined();
    });
    expect(getRequestScopedClient()).toBeUndefined();
  });

  it('isolates concurrent scopes — one request never sees another request\u2019s client', async () => {
    const seen: string[] = [];
    const run = (id: string) =>
      runWithClient(fakeClient(id), async () => {
        await new Promise((r) => setTimeout(r, id === 'slow' ? 10 : 0));
        seen.push((getRequestScopedClient() as unknown as { id: string }).id);
      });
    await Promise.all([run('slow'), run('fast')]);
    expect(seen.sort()).toEqual(['fast', 'slow']);
  });
});
