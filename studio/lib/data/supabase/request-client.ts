import { AsyncLocalStorage } from 'node:async_hooks';
import type { SupabaseServerClient } from '@/lib/data/supabase/server';

/**
 * Request-scoped Supabase client override (Data-Source, ADR-0059 §3).
 *
 * The per-org MCP server authenticates a caller by OAuth bearer token, not a session cookie. To run
 * the governed pipeline AND the tool catalog under that caller's identity WITHOUT changing the
 * pipeline (ADR-0059 §6), the MCP route wraps its handling in `runWithClient(tokenClient, …)`, and
 * `createClient()` returns this client for the duration of that request. Outside such a scope — the
 * normal cookie-authenticated web app — there is no override and `createClient()` behaves exactly as
 * before. The override is confined to the async context `runWithClient` establishes, so one request's
 * client can never leak into another.
 *
 * Typed as `SupabaseServerClient` — the exact type `createClient()` returns — so routing a request
 * through the override never widens the client type at any call site (type-only import; no cycle).
 */
export type RequestScopedClient = SupabaseServerClient;

const store = new AsyncLocalStorage<RequestScopedClient>();

/** Run `fn` with `client` as the client every `createClient()` call returns, for this async scope. */
export function runWithClient<T>(client: RequestScopedClient, fn: () => Promise<T>): Promise<T> {
  return store.run(client, fn);
}

/** The request-scoped client if one is active (an MCP request), else undefined (cookie path). */
export function getRequestScopedClient(): RequestScopedClient | undefined {
  return store.getStore();
}
