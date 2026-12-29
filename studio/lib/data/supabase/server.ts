import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import type { User } from '@supabase/supabase-js';
import {
  IS_PRODUCTION,
  SESSION_LAST_ACTIVE_COOKIE,
  SESSION_STARTED_COOKIE,
  authCookieOptions,
} from '@/lib/data/supabase/cookie-options';
import { getRequestScopedClient } from '@/lib/data/supabase/request-client';

/**
 * Server-side Supabase client (Data-Source layer, ADR-0003).
 *
 * Uses the user's session cookies, so queries run under that user's JWT and
 * Row-Level Security applies (ADR-12). Never uses the service-role key.
 *
 * When a request-scoped client is active (an MCP request that wrapped its handling in
 * `runWithClient`, ADR-0059 §3), this returns that token-scoped client instead — so the governed
 * pipeline and the tool catalog run under the MCP caller's RLS identity without any pipeline change.
 * Outside that scope (the normal web app) the cookie-based client is built exactly as before.
 */
export async function createClient() {
  const override = getRequestScopedClient();
  if (override) return override;

  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      // HttpOnly + Secure (on the live site) + SameSite=Lax for the auth cookies (ADR-0033 point 2).
      cookieOptions: authCookieOptions(IS_PRODUCTION),
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // Called from a Server Component, which cannot set cookies.
            // Safe to ignore: the middleware refreshes the session cookies.
          }
        },
      },
    },
  );
}

/**
 * A Supabase client authenticated by an OAuth bearer access token instead of session cookies
 * (Data-Source, ADR-0059 §3). Used by the per-org MCP server: the token rides in the `Authorization`
 * header, so PostgREST reads run under that token's RLS identity, and `supabase.auth.getUser(token)`
 * validates the token against our Supabase project. Uses the publishable anon key only — never the
 * service-role key — so RLS is never bypassed. No cookies are read or written in this context.
 */
export function createClientWithToken(accessToken: string) {
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      global: { headers: { Authorization: `Bearer ${accessToken}` } },
      cookies: {
        getAll() {
          return [];
        },
        setAll() {
          // No cookies in the MCP (token) context — nothing to persist.
        },
      },
    },
  );
}

/**
 * The exact server-side Supabase client type both factories return. Derived from the real
 * `createClientWithToken` call so it matches `createClient()`'s precise type — used by the
 * request-scoped override (ADR-0059 §3) so routing through it never widens the client type.
 */
export type SupabaseServerClient = ReturnType<typeof createClientWithToken>;

/**
 * The currently authenticated user, validated against Supabase (not just read
 * from the cookie). Returns null when signed out. Lives in the Data-Source layer
 * so presentation (pages) never touches the Supabase client directly (ADR-0003).
 */
export async function getCurrentUser(): Promise<User | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
}

/**
 * Clear the session-timeout markers (ADR-0033 point 1), so the next request starts a fresh clock. Called
 * at sign-in, sign-up and sign-out: a new session must never inherit an old session's start time.
 */
export async function resetSessionMarkers(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_STARTED_COOKIE);
  cookieStore.delete(SESSION_LAST_ACTIVE_COOKIE);
}
