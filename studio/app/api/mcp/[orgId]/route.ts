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
 * WAVE 2 / STEP 1 (walking skeleton): the server now registers ONE governed Skill — the seeded hero
 * `draft_thank_you` — as an MCP tool whose body runs the full pipeline via `runGovernedSkill`
 * (`@/lib/mcp/governed-tools`). It is wired and unit-tested end to end, but the route's auth still
 * FAILS CLOSED, so no live caller is served until real token issuance (Step 2). Exposing ALL of an
 * org's active Skills needs Lane C's `listActiveSkills` seam and is Step 2. This file still does not
 * touch the pipeline itself — the tool body calls the existing Domain entry point.
 */
import { createMcpHandler, withMcpAuth } from 'mcp-handler';
import type { AuthInfo } from '@modelcontextprotocol/server';
import { verifyMcpAccessToken, parseOrgIdFromMcpPath } from '@/lib/data/mcp/verify-token';
import {
  HERO_SKILL_KEY,
  governedSkillInputSchema,
  runGovernedSkillTool,
} from '@/lib/mcp/governed-tools';

// A governed run makes several bounded model calls (ADR-0044: ~30s each). ADR-0051 flagged that
// the real ceiling must be checked against our Vercel plan's function limit — kept modest here
// because the Wave-1 scaffold serves no tools yet.
export const maxDuration = 60;

// The MCP server definition. STEP 1 registers the hero Skill as a tool; each tool body calls
// `runGovernedSkill`, so PII-strip, self-critique, the deterministic rule-check and the human gate
// all stay server-side (ADR-0051 §1/§4). Step 2 will register every ACTIVE Skill from Lane C's
// per-org `skill_definition` store (via a `listActiveSkills` seam) in this same block.
const mcpHandler = createMcpHandler((server) => {
  server.registerTool(
    HERO_SKILL_KEY,
    {
      title: 'Draft a thank-you note',
      description:
        'Draft a short, warm, sincere thank-you note to a supporter, governed by your ' +
        'organization’s active policy. The draft runs through the full server-side pipeline ' +
        '(policy, PII handling, self-critique, rule-check, provenance, audit) and may require ' +
        'human review in the Studio before it can be used.',
      inputSchema: governedSkillInputSchema,
    },
    async (args, ctx) => {
      // Identity comes from the VALIDATED token, never the caller's input (ADR-0051 §5). Wave-2
      // token issuance stamps the org and the accountable run-by user into the token's `extra`;
      // both are required, so a token missing either fails closed in `runGovernedSkillTool`.
      const authInfo = ctx.http?.authInfo;
      const orgId = typeof authInfo?.extra?.orgId === 'string' ? authInfo.extra.orgId : '';
      const userId = typeof authInfo?.extra?.userId === 'string' ? authInfo.extra.userId : '';
      return runGovernedSkillTool(HERO_SKILL_KEY, args, { orgId, userId });
    },
  );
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
