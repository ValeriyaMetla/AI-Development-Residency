/**
 * Per-org governed MCP server — the Streamable HTTP endpoint (Service boundary, ADR-0051).
 *
 * This route is the per-org MCP server: a Doer's tools reach it over Streamable HTTP, it
 * authenticates and resolves the org, and dispatches to the governed pipeline. Per ADR-0051:
 *   §1  Skills are served as MCP *tools* that execute server-side through `runGovernedSkill` —
 *       so every guardrail stays on the server (not the beta "Skills over MCP" extension).
 *   §3  layering: this endpoint is the trust boundary (Service); the one external hop (OAuth
 *       token validation / JWKS) lives in the Data-Source layer (`@/lib/data/mcp/verify-token`).
 *   §5  per-org addressing: the org is taken from the VALIDATED token, never trusted from the
 *       path — the path only says which org's audience the token must carry.
 *   §6  OAuth 2.1 resource-server auth, audience-bound per org.
 *   §7  external serving stays DISABLED until the external human-gate decision (build-plan 4d);
 *       Wave-1 auth fails closed, so the endpoint stands up but serves no caller.
 *
 * WAVE 2 / STEP 2a (catalog): the server registers EVERY active Skill for the caller's org — the
 * shared system Skills plus the org's own, RLS-scoped — each as an MCP tool whose body runs the full
 * pipeline via `runGovernedSkill` (`@/lib/mcp/governed-tools` + `@/lib/data/mcp/catalog`). The handler
 * is built PER REQUEST because that tool catalog is per-org and the mcp-handler initializer receives
 * no auth/request context; `withMcpAuth` still FAILS CLOSED (Step 2b owns real token issuance), so the
 * catalog read runs only for an authenticated caller and no live caller is served yet (§6/§7). This
 * file still never touches the pipeline itself — each tool body calls the existing Domain entry point.
 */
import { createMcpHandler, withMcpAuth } from 'mcp-handler';
import type { AuthInfo } from '@modelcontextprotocol/server';
import { verifyMcpAccessToken, parseOrgIdFromMcpPath } from '@/lib/data/mcp/verify-token';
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
 */
async function handleMcpRequest(req: Request): Promise<Response> {
  const mcpHandler = createMcpHandler(async (server) => {
    const skills = await listActiveSkills();
    registerGovernedSkillTools(server, skills);
  });
  const authedHandler = withMcpAuth(mcpHandler, verifyToken, {
    required: true,
    resourceMetadataPath: '/.well-known/oauth-protected-resource',
  });
  return authedHandler(req);
}

/**
 * OAuth 2.1 resource-server verification (ADR-0051 §6). `mcp-handler` passes the request and the
 * bearer token; we parse the path to learn which org's audience the token must carry, then let the
 * Data-Source verifier decide — returning the auth info only for a token validly bound to that org.
 * Wave 2 fails closed (no Authorization Server configured), so this returns `undefined` for every
 * caller and external serving stays disabled (ADR-0051 §7).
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
    extra: { orgId: result.orgId },
  };
}

export { handleMcpRequest as GET, handleMcpRequest as POST };
