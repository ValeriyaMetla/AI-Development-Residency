/**
 * MCP server OAuth 2.1 resource-server token verification (Data-Source layer, ADR-0003 / ADR-0051).
 *
 * The per-org governed MCP server (`studio/app/api/mcp/[orgId]/route.ts`) is an OAuth 2.1 Resource
 * Server (ADR-0051 §6): it accepts only audience-bound access tokens scoped to a single org, and
 * validates signature, issuer, expiry and audience on every request. This module owns that
 * verification — it is the only place that will reach the external Authorization Server / JWKS
 * (the Leak Test, ADR-0003), so the route handler stays a thin trust boundary.
 *
 * WAVE 1 (this file) is PLUMBING. The Authorization Server is not configured yet, and external
 * serving stays disabled until the external human-gate decision (ADR-0051 §7 / build-plan 4d). So
 * verification FAILS CLOSED — every token is rejected — until the issuer / JWKS / audience are
 * configured and the real check is wired in Wave 2. That is deliberate, not a stub that silently
 * allows: the endpoint stands up and the auth seam exists, but it trusts no caller.
 */

/** A verified token's identity, already matched to the org in the request path. */
export type McpAuthResult = {
  /** The org this token is audience-bound to (equals the path's org, or verification fails). */
  orgId: string;
  /** OAuth scopes granted to the token (least-privilege; populated at Wave-2 issuance). */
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
 * Verify an incoming bearer token for the org parsed from the request path.
 *
 * Returns the auth result only when the token is valid AND audience-bound to `expectedOrgId`;
 * returns null (reject) otherwise. The org is taken from the validated token's audience, never
 * trusted from the path — the path only says which org's audience the token must carry.
 *
 * WAVE 1: always null, because the Authorization Server is not configured, so the server fails
 * closed and serves no caller (ADR-0051 §6/§7). Wave 2 implements the marked steps.
 */
export async function verifyMcpAccessToken(
  token: string,
  expectedOrgId: string,
  config: McpOAuthConfig | null = loadMcpOAuthConfig(),
): Promise<McpAuthResult | null> {
  // Fail closed on a missing token, an unknown org, or an unconfigured Authorization Server.
  if (!token || !expectedOrgId || !config) return null;

  // WAVE 2 wires the real validation HERE — the one external hop (JWKS), kept in this layer by the
  // Leak Test (ADR-0003):
  //   1. fetch + cache the JWKS from `config.jwksUrl`;
  //   2. verify the JWT signature, issuer (`config.issuer`) and expiry;
  //   3. require audience === `config.audienceFor(expectedOrgId)` (per-org, audience-bound);
  //   4. return { orgId: expectedOrgId, scopes, clientId }, else null.
  // Until then, no token is accepted — the server stands up but serves nothing.
  return null;
}
