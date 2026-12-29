/**
 * MCP server OAuth 2.1 resource-server token verification (Data-Source layer, ADR-0003 / ADR-0051).
 *
 * The per-org governed MCP server (`studio/app/api/mcp/[orgId]/route.ts`) is an OAuth 2.1 Resource
 * Server (ADR-0051 §6): it accepts only audience-bound access tokens scoped to a single org, and
 * validates signature, issuer, expiry and audience on every request. This module owns that
 * verification — it is the only place that will reach the external Authorization Server / JWKS
 * (the Leak Test, ADR-0003), so the route handler stays a thin trust boundary.
 *
 * WAVE 2 (ADR-0059) wires the real check for the FIRST-PARTY caller: the bearer is a Supabase-Auth
 * JWT, validated via `supabase.auth.getUser(token)` against our Supabase project, and the org is
 * bound by the user's own `profile.org_id` under RLS (not a per-org audience claim — ADR-0059 §2
 * refines ADR-0051 §6 for Wave 2). It still FAILS CLOSED when the config seam is unset (the enable
 * gate — a secure default so the endpoint serves no one until ops configures it), on an invalid
 * token, or on an org mismatch. A dedicated external Authorization Server (JWKS / per-org audience)
 * is deferred to build-plan 4d; only the token issuer swaps then (ADR-0059 §5).
 */
import { createClientWithToken } from '@/lib/data/supabase/server';

/** A verified token's identity, already matched to the org in the request path. */
export type McpAuthResult = {
  /** The org this caller is bound to (equals the path's org, or verification fails). */
  orgId: string;
  /** The accountable Supabase user the token authenticates — the run-by identity for the audit trail. */
  userId: string;
  /** OAuth scopes granted to the token (least-privilege; reserved for the Wave-3 / 4d AS). */
  scopes: string[];
  /** The OAuth client the token was issued to — recorded for audit/provenance. */
  clientId: string;
};

/** Resource-server configuration, read only from the server environment (never the client). */
export type McpOAuthConfig = {
  issuer: string;
  jwksUrl: string;
  /** The audience value a token must carry to be accepted: this org's MCP resource identifier. */
  audienceFor: (orgId: string) => string;
};

/**
 * Parse the org id from an MCP request path (`/api/mcp/<orgId>` or `/api/mcp/<orgId>/...`).
 * Returns null when the path is not an MCP route or carries no org segment — a null org makes
 * verification fail closed in the caller. Pure and deterministic, so it is unit-tested directly.
 */
export function parseOrgIdFromMcpPath(pathname: string): string | null {
  const match = pathname.match(/^\/api\/mcp\/([^/]+)(?:\/.*)?$/);
  if (!match) return null;
  const orgId = decodeURIComponent(match[1]).trim();
  return orgId.length > 0 ? orgId : null;
}

/**
 * Load the resource-server config from the server environment, or null when it is not fully
 * configured. Wave 1 leaves these env vars unset, so this returns null and verification fails
 * closed. All three are required — a partially configured server must not accept tokens.
 */
export function loadMcpOAuthConfig(
  env: Record<string, string | undefined> = process.env,
): McpOAuthConfig | null {
  const issuer = env.MCP_OAUTH_ISSUER?.trim();
  const jwksUrl = env.MCP_OAUTH_JWKS_URL?.trim();
  const audiencePrefix = env.MCP_OAUTH_AUDIENCE_PREFIX?.trim();
  if (!issuer || !jwksUrl || !audiencePrefix) return null;
  return {
    issuer,
    jwksUrl,
    audienceFor: (orgId: string) => `${audiencePrefix}${orgId}`,
  };
}

/**
 * Verify an incoming bearer token for the org parsed from the request path (ADR-0059).
 *
 * Returns the auth result only when the token is a valid Supabase-Auth JWT AND the authenticated
 * user belongs to `expectedOrgId`; returns null (reject) otherwise. The org is bound by the user's
 * own `profile.org_id` read under RLS, never trusted from the path — the path only says which org
 * the caller must belong to.
 *
 * Fails closed when the config seam is unset (the enable gate — a secure default, so MCP serving is
 * off until ops configures it), on a missing token/org, on an invalid token, or on an org mismatch.
 */
export async function verifyMcpAccessToken(
  token: string,
  expectedOrgId: string,
  config: McpOAuthConfig | null = loadMcpOAuthConfig(),
): Promise<McpAuthResult | null> {
  // Fail closed on a missing token, an unknown org, or MCP serving not enabled (config seam unset).
  if (!token || !expectedOrgId || !config) return null;

  // The one external hop, kept in this layer by the Leak Test (ADR-0003): validate the bearer as a
  // Supabase-Auth JWT. getUser checks it against our Supabase project (signature, expiry, issuer).
  const supabase = createClientWithToken(token);
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser(token);
  if (userError || !user) return null;

  // Org binding (ADR-0059 §2): the user's own profile row — read under their RLS — must carry the
  // org in the request path. A user aimed at another org's path fails closed here.
  const { data: profile, error: profileError } = await supabase
    .from('profile')
    .select('org_id')
    .maybeSingle();
  if (profileError || !profile || profile.org_id !== expectedOrgId) return null;

  // Bound to this org via user + RLS; the accountable run-by identity is the Supabase user.
  return { orgId: expectedOrgId, userId: user.id, clientId: user.id, scopes: [] };
}
