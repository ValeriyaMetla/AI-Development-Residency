import { describe, it, expect, vi, beforeEach } from 'vitest';

/**
 * Unit tests for the MCP governed-tool core (ADR-0051 §1, Wave-2 Step 1 walking skeleton).
 *
 * The Domain pipeline is mocked at its single entry point (`runGovernedSkill`), so these tests cover
 * exactly this module's job: validating untrusted input, failing closed without an identity, calling
 * the pipeline with the right parameters, and mapping every RunResult branch into an MCP tool result.
 * They assert the invariant that the MCP path does NOT bypass the human gate: a needs_review result
 * comes back marked pending review, never as an approved answer.
 */

vi.mock('@/lib/domain/pipeline', () => ({ runGovernedSkill: vi.fn() }));

import { runGovernedSkill, type RunResult } from '@/lib/domain/pipeline';
import {
  HERO_SKILL_KEY,
  MAX_TOOL_INPUT_CHARS,
  governedSkillInputSchema,
  runGovernedSkillTool,
  toMcpToolResult,
} from '@/lib/mcp/governed-tools';

const CTX = { orgId: 'org-1', userId: 'user-1' };

// Minimal RunResult builders. toMcpToolResult reads only status/message/taskRunId/output/
// provenanceLabel, so the guardrail/pii fields are filled just enough to satisfy the type.
function completed(output: string, prov = 'AI-generated, reviewed per policy'): RunResult {
  return {
    status: 'completed',
    taskRunId: 'run-123',
    output,
    provenanceLabel: prov,
    guardrail: {} as never,
    pii: [],
    piiKept: [],
  };
}
function needsReview(output: string, taskRunId = 'run-456'): RunResult {
  return {
    status: 'needs_review',
    taskRunId,
    output,
    provenanceLabel: 'AI-generated, pending review',
    guardrail: {} as never,
    pii: [],
    piiKept: [],
  };
}
function blocked(message: string): RunResult {
  return { status: 'blocked', message };
}

beforeEach(() => {
  vi.mocked(runGovernedSkill).mockReset();
});

describe('governedSkillInputSchema', () => {
  it('accepts and trims a valid input', () => {
    const parsed = governedSkillInputSchema.parse({ userInput: '  Thank Dana for a $50 gift  ' });
    expect(parsed.userInput).toBe('Thank Dana for a $50 gift');
  });

  it('rejects empty or whitespace-only input', () => {
    expect(governedSkillInputSchema.safeParse({ userInput: '' }).success).toBe(false);
    expect(governedSkillInputSchema.safeParse({ userInput: '   ' }).success).toBe(false);
  });

  it('rejects input over the size cap (bounds untrusted input)', () => {
    const tooLong = 'a'.repeat(MAX_TOOL_INPUT_CHARS + 1);
    expect(governedSkillInputSchema.safeParse({ userInput: tooLong }).success).toBe(false);
  });
});

describe('toMcpToolResult', () => {
  it('maps completed -> output plus the AI-provenance label, not an error', () => {
    const r = toMcpToolResult(completed('Thank you so much!', 'AI-generated note'));
    expect(r.isError).toBeFalsy();
    expect(r.content[0].text).toContain('Thank you so much!');
    expect(r.content[0].text).toContain('AI-generated note');
  });

  it('maps needs_review -> pending-review marker + review id + draft (human gate not bypassed)', () => {
    const r = toMcpToolResult(needsReview('Draft note body', 'run-789'));
    expect(r.isError).toBeFalsy();
    expect(r.content[0].text).toContain('pending human review');
    expect(r.content[0].text).toContain('run-789');
    expect(r.content[0].text).toContain('Draft note body');
    // The draft must not be presented as approved/usable.
    expect(r.content[0].text).not.toMatch(/approved/i);
  });

  it('maps blocked -> the refusal message as a tool error', () => {
    const r = toMcpToolResult(blocked('Unknown Skill.'));
    expect(r.isError).toBe(true);
    expect(r.content[0].text).toBe('Unknown Skill.');
  });
});

describe('runGovernedSkillTool', () => {
  it('calls the pipeline with the resolved identity and no PII-keep override, then maps', async () => {
    vi.mocked(runGovernedSkill).mockResolvedValue(completed('Thanks!'));
    const r = await runGovernedSkillTool(HERO_SKILL_KEY, { userInput: 'thank a donor' }, CTX);

    expect(runGovernedSkill).toHaveBeenCalledTimes(1);
    expect(runGovernedSkill).toHaveBeenCalledWith({
      skillKey: HERO_SKILL_KEY,
      userInput: 'thank a donor',
      userId: 'user-1',
      orgId: 'org-1',
    });
    expect(r.content[0].text).toContain('Thanks!');
  });

  it('propagates a needs_review result through the mapper', async () => {
    vi.mocked(runGovernedSkill).mockResolvedValue(needsReview('pending draft', 'run-abc'));
    const r = await runGovernedSkillTool(HERO_SKILL_KEY, { userInput: 'x' }, CTX);
    expect(r.content[0].text).toContain('pending human review');
    expect(r.content[0].text).toContain('run-abc');
  });

  it('propagates a blocked result as a tool error', async () => {
    vi.mocked(runGovernedSkill).mockResolvedValue(blocked('Could not start the task.'));
    const r = await runGovernedSkillTool(HERO_SKILL_KEY, { userInput: 'x' }, CTX);
    expect(r.isError).toBe(true);
    expect(r.content[0].text).toBe('Could not start the task.');
  });

  it('fails closed without an org id — the pipeline is never called', async () => {
    const r = await runGovernedSkillTool(
      HERO_SKILL_KEY,
      { userInput: 'x' },
      {
        orgId: '',
        userId: 'user-1',
      },
    );
    expect(r.isError).toBe(true);
    expect(r.content[0].text).toBe('Not authorized.');
    expect(runGovernedSkill).not.toHaveBeenCalled();
  });

  it('fails closed without a run-by user id — the pipeline is never called', async () => {
    const r = await runGovernedSkillTool(
      HERO_SKILL_KEY,
      { userInput: 'x' },
      {
        orgId: 'org-1',
        userId: '',
      },
    );
    expect(r.isError).toBe(true);
    expect(runGovernedSkill).not.toHaveBeenCalled();
  });
});
