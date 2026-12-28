/**
 * Governed Skills exposed as MCP tools (Service-layer glue, ADR-0051 §1).
 *
 * The per-org MCP server (`studio/app/api/mcp/[orgId]/route.ts`) registers each exposed Skill as an
 * MCP *tool* whose body runs the FULL governed pipeline server-side via `runGovernedSkill`. So every
 * guardrail — active policy, PII strip, risky-use flag, self-critique, the deterministic rule-check,
 * provenance and the human-approval gate — stays on the server, exactly as an in-Studio run (ADR-0051
 * §1/§4). The model only drafts; code and people decide safety (the invariant).
 *
 * This module is the TESTABLE CORE of a tool body: it validates input, calls the Domain pipeline, and
 * shapes the outcome into an MCP tool result. It takes an already-resolved {orgId, userId} identity —
 * resolving that from the validated OAuth token is the route's job (ADR-0051 §5) — so the mapping and
 * glue here hold no HTTP plumbing and are unit-tested directly.
 *
 * WAVE 2 / STEP 2a (catalog): `registerGovernedSkillTools` registers EVERY active Skill in the per-org
 * catalog (`@/lib/data/mcp/catalog`) as its own governed tool, superseding Step 1's single hard-coded
 * hero registration. Each tool body still runs the full pipeline via `runGovernedSkill`, so every
 * guardrail stays server-side (ADR-0051 §1/§4) and the model only drafts (the invariant). Live serving
 * still waits on real token issuance (Step 2b) — the route's auth fails closed until then (§6/§7).
 */
import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/server';
import { runGovernedSkill, type RunResult } from '@/lib/domain/pipeline';
import type { McpSkillCatalogEntry } from '@/lib/data/mcp/catalog';

/** The seeded hero Skill (shared/system key) — now one active entry among the catalog's tools. */
export const HERO_SKILL_KEY = 'draft_thank_you';

/**
 * Max characters accepted in a tool's free-text input. Untrusted input is bounded server-side
 * (secure-coding A05/A10): the pipeline still PII-strips and governs it, but the transport caps size.
 */
export const MAX_TOOL_INPUT_CHARS = 4000;

/** The tool's input schema — validated server-side before anything runs (never trust the caller). */
export const governedSkillInputSchema = z.object({
  userInput: z
    .string()
    .trim()
    .min(1, 'Describe what you need — for example, who to thank and for what.')
    .max(MAX_TOOL_INPUT_CHARS, `Keep it under ${MAX_TOOL_INPUT_CHARS} characters.`),
});

/** Validated tool input. */
export type GovernedSkillToolInput = z.infer<typeof governedSkillInputSchema>;

/**
 * The authenticated identity a tool call runs as, resolved from the validated token (ADR-0051 §5):
 * the org the token is audience-bound to, and the accountable "run-by" identity recorded in the
 * audit trail. Both are required — a tool never runs without them.
 */
export type GovernedToolContext = {
  orgId: string;
  userId: string;
};

/** The MCP tool-result shape we return — a structural subset of the SDK's CallToolResult. */
export type McpToolResult = {
  content: { type: 'text'; text: string }[];
  isError?: boolean;
};

const asText = (t: string): McpToolResult['content'] => [{ type: 'text', text: t }];

/**
 * Map a governed `RunResult` into an MCP tool result. Pure and deterministic, so it is unit-tested
 * against every branch:
 *   - blocked      -> the plain refusal message, returned as a tool ERROR (isError).
 *   - needs_review -> the draft, UNMISTAKABLY marked pending human approval, carrying the review id.
 *                     The human gate (ADR-0020) is NOT bypassed by the MCP path: nothing here is
 *                     "approved"; a person must still approve it in the Studio. Leading with the
 *                     pending-review line mirrors what an in-Studio reviewer sees (responsible-ai).
 *   - completed    -> the output, with the AI-provenance label appended (responsible-ai: disclose AI).
 */
export function toMcpToolResult(result: RunResult): McpToolResult {
  if (result.status === 'blocked') {
    return { content: asText(result.message), isError: true };
  }
  if (result.status === 'needs_review') {
    return {
      content: asText(
        `⏳ DRAFT — pending human review before it may be used (review id: ${result.taskRunId}). ` +
          `A person at your organization must approve it in the Studio. ${result.provenanceLabel}\n\n` +
          result.output,
      ),
    };
  }
  return { content: asText(`${result.output}\n\n— ${result.provenanceLabel}`) };
}

/**
 * Run one governed Skill as a tool and map the result. The testable core of an MCP tool body: it
 * calls the Domain pipeline (every guardrail stays server-side, ADR-0051 §1) and shapes the outcome.
 *
 * Fails closed if the identity is missing — a tool must never run without an authenticated org AND
 * run-by user. No PII "keep" override is accepted from an external caller: all detected PII is
 * stripped by default (secure-coding: least privilege); the deliberate-keep path stays a human,
 * in-Studio choice.
 */
export async function runGovernedSkillTool(
  skillKey: string,
  input: GovernedSkillToolInput,
  ctx: GovernedToolContext,
): Promise<McpToolResult> {
  if (!ctx.orgId || !ctx.userId) {
    return { content: asText('Not authorized.'), isError: true };
  }
  const result = await runGovernedSkill({
    skillKey,
    userInput: input.userInput,
    userId: ctx.userId,
    orgId: ctx.orgId,
  });
  return toMcpToolResult(result);
}

/**
 * The description shown to callers for a governed tool: the Skill's own description, plus a uniform
 * note that the run is fully governed and may need human review (responsible-ai: disclose AI, and set
 * the expectation that output is not auto-approved). Kept here so every registered tool reads the same.
 */
export function governedToolDescription(entry: McpSkillCatalogEntry): string {
  return (
    `${entry.description} Runs through your organization’s full server-side governance pipeline ` +
    `(policy, PII handling, self-critique, rule-check, provenance, audit); the result may require ` +
    `human review in the Studio before it can be used.`
  );
}

/**
 * Register every active Skill in the catalog as a governed MCP tool on this request's server
 * (ADR-0051 §1). The tool NAME is the Skill's stable `key` (what the pipeline looks up); the title and
 * description come from the store. Every tool shares one input schema and one body: resolve the
 * authenticated identity from the VALIDATED token (never the caller's input, §5) and run the full
 * pipeline via `runGovernedSkillTool`, which fails closed without an org AND run-by user. The `server`
 * is typed as just the `registerTool` surface so this stays unit-testable with a fake registrar.
 */
export function registerGovernedSkillTools(
  server: Pick<McpServer, 'registerTool'>,
  skills: McpSkillCatalogEntry[],
): void {
  for (const skill of skills) {
    server.registerTool(
      skill.key,
      {
        title: skill.name,
        description: governedToolDescription(skill),
        inputSchema: governedSkillInputSchema,
      },
      async (args, ctx) => {
        const authInfo = ctx.http?.authInfo;
        const orgId = typeof authInfo?.extra?.orgId === 'string' ? authInfo.extra.orgId : '';
        const userId = typeof authInfo?.extra?.userId === 'string' ? authInfo.extra.userId : '';
        return runGovernedSkillTool(skill.key, args, { orgId, userId });
      },
    );
  }
}
