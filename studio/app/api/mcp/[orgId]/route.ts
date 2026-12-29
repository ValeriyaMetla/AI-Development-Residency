/**
 * Per-org governed MCP server — the Streamable HTTP endpoint (Service boundary, ADR-0051).
 *
 * This route is the per-org MCP server: a Doer's tools reach it over Streamable HTTP, it
 * authenticates and resolves the org, and dispatches to the governed pipeline. Per ADR-0051:
 *   §1  Skills are served as MCP *tools* that execute server-side through `runGovernedSkill` —
 *       so every guardrail stays on the server (not the beta "Skills over MCP" extension).
 *   §3  layering: this endpoint is the trust boundary (Service); the one external hop (OAuth
 *       token validation) lives in the Data-Source layer (`@/lib/data/mcp/verify-token`).
 *   §5  per-org addressing: the org is bound by the VALIDATED user's own membership, never trusted
 *       from the path — the path only says which org the caller must belong to (ADR-0059 §2).
 *   §6  OAuth 2.1 resource-server auth; Wave 2 validates a Supabase-Auth JWT (ADR-0059).
 *   §7  EXTERNAL serving stays DISABLED until the external human-gate decision (build-plan 4d).
 *       Wave 2 serves the FIRST-PARTY caller only — enforced by construction, since the only tokens
 *       accepted are Supabase-Auth JWTs, which exist only for users who signed into the Studio.
 *
 * WAVE 2 / STEP 2b (auth + RLS): the whole exchange runs under the caller's token-scoped Supabase
 * client (ADR-0059 §3), so the per-org catalog read AND every governed-pipeline data access run under
 * that user's RLS — the pipeline itself is untouched (§6). The server registers EVERY active Skill for
 * the caller's org (shared system Skills plus the org's own) as an MCP tool whose body runs the full
 * pipeline via `runGovernedSkill` (`@/lib/mcp/governed-tools` + `@/lib/data/mcp/catalog`). The handler
 * is built PER REQUEST because that tool catalog is per-org and the mcp-handler initializer receives no
 * auth/request context; `withMcpAuth({ required: true })` validates the bearer first, so the catalog
 * read happens only for an authenticated caller (no pre-auth DB load).
 */
import { createMcpHandler, withMcpAuth } from 'mcp-handler';
import type { AuthInfo } from '@modelcontextprotocol/server';
import { verifyMcpAccessToken, parseOrgIdFromMcpPath } from '@/lib/data/mcp/verify-token';
import { createClientWithToken } from '@/lib/data/supabase/server';
import { runWithClient } from '@/lib/data/supabase/request-client';
import { listActiveSkills } from '@/lib/data/mcp/catalog';
import { registerGovernedSkillTools } from '@/lib/mcp/governed-tools';

// A governed run makes several bounded model calls (ADR-0044: ~30s each). ADR-0051 flagged that the
// real ceiling must be checked against our Vercel plan's function limit — kept modest for now.
export const maxDuration = 60;

/**
 * Serve one MCP request. The handler is built HERE, per request, because the tool catalog is per-org
 * and the mcp-handler initializer gets no request/auth context: it is a closure that reads this org's
 * active Skills and registers each as a governed tool. `createMcpHandler` defers the async initializer
 * to invocation, and `withMcpAuth({ required: true })` short-circuits unauthenticated requests before
 * the inner handler runs — so the catalog read happens only for an authenticated caller (no pre-auth
 * DB load). Each tool body calls `runGovernedSkill`, so PII-strip, self-critique, the deterministic
 * rule-check, provenance and the human gate all stay server-side (ADR-0051 §1/§4).
 *
 * The inner handling runs under the caller's token-scoped Supabase client (ADR-0059 §3): `withMcpAuth`
 * validates the bearer first (so we only reach `runUnderToken` for an authenticated caller), then the
 * catalog read and every pipeline data access resolve to that client via `createClient()`, scoping
 * them to the user's RLS context — without changing the pipeline.
 */
async function handleMcpRequest(req: Request): Promise<Response> {
  const mcpHandler = createMcpHandler(async (server) => {
    const skills = await listActiveSkills();
    registerGovernedSkillTools(server, skills);
  });

  const runUnderToken = async (r: Request): Promise<Response> => {
    const bearer = r.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? '';
    if (!bearer) return mcpHandler(r);
    return runWithClient(createClientWithToken(bearer), () => mcpHandler(r));
  };

  const authedHandler = withMcpAuth(runUnderToken, verifyToken, {
    required: true,
    resourceMetadataPath: '/.well-known/oauth-protected-resource',
  });
  return authedHandler(req);
}

/**
 * OAuth 2.1 resource-server verification (ADR-0051 §6 / ADR-0059). `mcp-handler` passes the request
 * and the bearer token; we parse the path to learn which org the caller must belong to, then let the
 * Data-Source verifier decide — returning the auth info only for a valid token whose user belongs to
 * that org. Fails closed (returns `undefined`) when serving is disabled, the token is invalid, or the
 * org does not match. `extra.orgId` / `extra.userId` carry the accountable identity to each tool body.
 */
async function verifyToken(req: Request, bearer?: string): Promise<AuthInfo | undefined> {
  if (!bearer) return undefined;
  const expectedOrgId = parseOrgIdFromMcpPath(new URL(req.url).pathname);
  if (!expectedOrgId) return undefined;

  const result = await verifyMcpAccessToken(bearer, expectedOrgId);
  if (!result) return undefined;

  return {
    token: bearer,
    clientId: result.clientId,
    scopes: result.scopes,
    extra: { orgId: result.orgId, userId: result.userId },
  };
}

export { handleMcpRequest as GET, handleMcpRequest as POST };
