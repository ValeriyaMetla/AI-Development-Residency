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
 * WAVE 1 is PLUMBING ONLY: the server advertises an EMPTY tool list. Registering each org's
 * Skills as tools is Wave 2 and is gated on Lane C's `skill_definition` store (NFR-D9); this file
 * does not touch the Skill registry or the pipeline.
 */
import { createMcpHandler, withMcpAuth } from 'mcp-handler';
import type { AuthInfo } from '@modelcontextprotocol/server';
import { verifyMcpAccessToken, parseOrgIdFromMcpPath } from '@/lib/data/mcp/verify-token';

// A governed run makes several bounded model calls (ADR-0044: ~30s each). ADR-0051 flagged that
// the real ceiling must be checked against our Vercel plan's function limit — kept modest here
// because the Wave-1 scaffold serves no tools yet.
export const maxDuration = 60;

// The MCP server definition. Wave 2 registers each active Skill as a tool HERE, read from Lane C's
// per-org `skill_definition` store; each tool body calls `runGovernedSkill`, so PII-strip,
// self-critique, the deterministic rule-check and the human gate all stay server-side (ADR-0051
// §1/§4). Until then the server exposes an empty tool list — it stands up but serves nothing.
const mcpHandler = createMcpHandler((server) => {
  void server; // no tools in Wave 1
});

/**
 * OAuth 2.1 resource-server verification (ADR-0051 §6). `mcp-handler` passes the request and the
 * bearer token; we parse the path to learn which org's audience the token must carry, then let the
 * Data-Source verifier decide — returning the auth info only for a token validly bound to that org.
 * Wave 1 fails closed (no Authorization Server configured), so this returns `undefined` for every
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

const authedHandler = withMcpAuth(mcpHandler, verifyToken, {
  required: true,
  resourceMetadataPath: '/.well-known/oauth-protected-resource',
});

export { authedHandler as GET, authedHandler as POST };
