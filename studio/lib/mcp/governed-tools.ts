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
 * resolving that from the validated OAuth token is the route's job (ADR-0051 §5) — so this file holds
 * no MCP/HTTP plumbing and is unit-tested directly.
 *
 * WAVE 2 / STEP 1 (walking skeleton): one Skill, the seeded hero `draft_thank_you`, is wired end to
 * end (tool -> pipeline -> result mapping) and proven by tests. Live serving still waits on real token
 * issuance (Step 2) — the route's auth fails closed until then (ADR-0051 §6/§7). Exposing ALL of an
 * org's active Skills needs Lane C's `listActiveSkills` seam and is Step 2.
 */
import { z } from 'zod';
import { runGovernedSkill, type RunResult } from '@/lib/domain/pipeline';

/** The seeded hero Skill exposed as a tool in the Step-1 walking skeleton (shared/system key). */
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
