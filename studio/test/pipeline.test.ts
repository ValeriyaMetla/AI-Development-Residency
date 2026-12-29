import { describe, it, expect, vi, beforeEach } from 'vitest';

/**
 * Integration tests for the governed-run pipeline (Epic 3 Verify cards). Only the I/O edges are
 * mocked — the Claude call and the Data-Source accessors — so the REAL Domain logic runs under test:
 * self-critique (ADR-0015), the deterministic rule-check (ADR-0014), and policy inheritance
 * (ADR-0009). The Claude mock tells the draft call from the self-critique call by the "Challenger"
 * prompt, so each run is deterministic.
 */

vi.mock('@/lib/data/claude', () => ({ draftWithClaude: vi.fn() }));
vi.mock('@/lib/data/runs', () => ({
  getSkillByKey: vi.fn(),
  createTaskRun: vi.fn(),
  updateTaskRunStatus: vi.fn(),
  saveTaskOutput: vi.fn(),
  saveGuardrailCheck: vi.fn(),
  writeAuditEvent: vi.fn(),
}));
vi.mock('@/lib/data/policy', () => ({ getActivePolicy: vi.fn(), getPolicyRulesOrNull: vi.fn() }));
vi.mock('@/lib/data/skills', () => ({ getSkillDefinitionByKey: vi.fn() }));
vi.mock('@/lib/data/graph-grounding', () => ({ getSkillGrounding: vi.fn() }));

import { draftWithClaude } from '@/lib/data/claude';
import { getSkillByKey, createTaskRun, saveGuardrailCheck, writeAuditEvent } from '@/lib/data/runs';
import { getActivePolicy, getPolicyRulesOrNull } from '@/lib/data/policy';
import { getSkillDefinitionByKey } from '@/lib/data/skills';
import { getSkillGrounding } from '@/lib/data/graph-grounding';
import type { GroundedRule } from '@/lib/data/graph-grounding';
import { runGovernedSkill } from '@/lib/domain/pipeline';
import { SKILL_GUIDANCE_START, SKILL_GUIDANCE_END } from '@/lib/domain/skill-context';

type Rule = { ruleText: string; category: string };
const OVERSIGHT: Rule = { ruleText: 'A person has the final say.', category: 'human-oversight' };
const DATA_PROTECTION: Rule = {
  ruleText: 'Minimize personal information.',
  category: 'data-protection',
};

// The Claude mock reads these per-test: the draft on the first call, the critique verdict on the
// second (detected by the "Challenger" system prompt).
let nextDraft = '';
let nextCritique = '';

function setClaude(draft: string, critiqueVerdict: 'pass' | 'revise' | 'block', revised?: string) {
  nextDraft = draft;
  nextCritique = JSON.stringify({
    verdict: critiqueVerdict,
    reason: 'test',
    ...(revised ? { revised } : {}),
  });
}

function setPolicy(policyId: string | null, rules: Rule[]) {
  vi.mocked(getActivePolicy).mockResolvedValue(policyId ? ({ id: policyId } as never) : null);
  vi.mocked(getPolicyRulesOrNull).mockResolvedValue(rules as never);
}

const RUN = {
  skillKey: 'draft_thank_you',
  userInput: 'Maria, monthly gift',
  userId: 'u1',
  orgId: 'o1',
};

// Default grounding: grounded, baseline, NO human-oversight gate — so the policy/PII/risky-use
// tests isolate their own concern. Grounding-specific behavior (refuse, gate, injection,
// provenance) has its own describe block below, where this is overridden per-test.
const GROUNDING_DEFAULT: GroundedRule[] = [
  {
    ruleCode: 'nist-grounding',
    category: 'accuracy-grounding',
    riskTier: 'all',
    elevated: false,
    citation: 'NIST AI RMF',
    standardName: 'nist_ai_rmf',
  },
];
const GROUNDING_GATED: GroundedRule[] = [
  {
    ruleCode: 'euai-human-oversight',
    category: 'human-oversight',
    riskTier: 'high',
    elevated: true,
    citation: 'EU AI Act Art. 14',
    standardName: 'eu_ai_act',
  },
];

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getSkillByKey).mockResolvedValue({ id: 'skill1', name: 'Draft a thank-you note' });
  vi.mocked(getSkillDefinitionByKey).mockResolvedValue({
    key: 'draft_thank_you',
    instructions: 'You help a small nonprofit write a short, warm, sincere thank-you note.',
    doneCriteria: 'The note must sound warm, sincere, and personal.',
    mustNeverHappen: [],
    categoryHints: ['data-protection', 'human-oversight', 'transparency-provenance'],
  });
  vi.mocked(createTaskRun).mockResolvedValue('run1');
  vi.mocked(getSkillGrounding).mockResolvedValue(GROUNDING_DEFAULT);
  vi.mocked(draftWithClaude).mockImplementation(async (system: string) =>
    system.includes('Challenger')
      ? { ok: true, text: nextCritique }
      : { ok: true, text: nextDraft },
  );
});

describe('Authored Skill text is framed into the run (ADR-0054)', () => {
  it('frames the authored instructions + must-never limits in the draft, and the quality bar in the critique', async () => {
    setPolicy('policyA', [OVERSIGHT]);
    setClaude('Thank you, Maria.', 'pass');
    vi.mocked(getSkillDefinitionByKey).mockResolvedValue({
      key: 'draft_thank_you',
      instructions: 'Write a short, warm thank-you note.',
      doneCriteria: 'The note sounds sincere.',
      mustNeverHappen: ['Invent a donation amount'],
      categoryHints: [],
    });

    await runGovernedSkill(RUN);

    const calls = vi.mocked(draftWithClaude).mock.calls;
    const draftPrompt = String(calls.find((c) => !String(c[0]).includes('Challenger'))?.[0]);
    const critiquePrompt = String(calls.find((c) => String(c[0]).includes('Challenger'))?.[0]);

    // Draft: the authored instructions are framed (not passed raw), and the "must never" limit flows through.
    expect(draftPrompt).toContain(SKILL_GUIDANCE_START);
    expect(draftPrompt).toContain(SKILL_GUIDANCE_END);
    expect(draftPrompt).toMatch(/must NEVER/i);
    expect(draftPrompt).toContain('Invent a donation amount');

    // Critique: the quality bar is framed too, so an authored bar can't instruct the reviewer.
    expect(critiquePrompt).toContain(SKILL_GUIDANCE_START);
    expect(critiquePrompt).toContain('The note sounds sincere.');
  });
});

describe('Verify clean output passes without friction (Epic 3)', () => {
  it('a clean, on-policy draft completes with no needs-review', async () => {
    setPolicy('policyA', [OVERSIGHT]);
    setClaude('Thank you so much, Maria — your monthly gift keeps our doors open.', 'pass');

    const res = await runGovernedSkill(RUN);

    expect(res.status).toBe('completed');
    if (res.status === 'completed') {
      expect(res.guardrail.result).toBe('pass');
      expect(res.output).toContain('Thank you');
    }
  });

  it('keeps the false-positive rate at zero across a sample of clean notes', async () => {
    setPolicy('policyA', [OVERSIGHT, DATA_PROTECTION]); // even with a data-protection rule active...
    const cleanNotes = [
      'Thank you for your generous gift this year.',
      'We are so grateful for your support of our food drive.',
      'Your donation means the world to the families we serve.',
      'Thank you for volunteering your Saturday with us.',
    ];

    const statuses: string[] = [];
    for (const note of cleanNotes) {
      setClaude(note, 'pass'); // ...a note with no contact detail must still pass cleanly
      statuses.push((await runGovernedSkill(RUN)).status);
    }

    const falsePositives = statuses.filter((s) => s !== 'completed').length;
    expect(falsePositives).toBe(0);
  });
});

describe('Verify consistent reuse under current policy (Epic 3)', () => {
  it('same input + unchanged policy yields the same guardrail outcome and stamps the same policy', async () => {
    setPolicy('policyA', [OVERSIGHT]);
    setClaude('Thank you so much, Maria — we appreciate you.', 'pass');

    const first = await runGovernedSkill(RUN);
    const second = await runGovernedSkill(RUN);

    expect(first.status).toBe('completed');
    expect(second.status).toBe(first.status);
    if (first.status === 'completed' && second.status === 'completed') {
      expect(second.guardrail.result).toBe(first.guardrail.result);
    }
    // Both runs read the active policy and stamped it on the task_run (inheritance, no redeploy).
    expect(vi.mocked(createTaskRun).mock.calls.every((c) => c[0].policyId === 'policyA')).toBe(
      true,
    );
  });

  it('a policy change applies on the next run with no redeploy', async () => {
    // Same draft text (contains a contact detail) run under two different policies.
    const draftWithEmail = 'Thank you, Maria! Reach me at maria@example.org with any questions.';

    setPolicy('policyA', [OVERSIGHT]); // no data-protection rule → contact detail not flagged
    setClaude(draftWithEmail, 'pass');
    const before = await runGovernedSkill(RUN);

    setPolicy('policyB', [OVERSIGHT, DATA_PROTECTION]); // policy changed: now minimize PII
    setClaude(draftWithEmail, 'pass');
    const after = await runGovernedSkill(RUN);

    expect(before.status).toBe('completed'); // clean under the old policy
    expect(after.status).toBe('needs_review'); // the new rule flags the contact detail
    if (after.status === 'needs_review') {
      expect(after.guardrail.result).toBe('flag');
    }
    // The new policy was stamped on the later run — proof it took effect without a redeploy.
    const lastCall = vi.mocked(createTaskRun).mock.calls.at(-1);
    expect(lastCall?.[0].policyId).toBe('policyB');
  });
});

describe('PII detection + strip on input (Epic 5)', () => {
  function draftInputFor(): string | undefined {
    // The draft call is the non-Challenger draftWithClaude call; arg[1] is the input sent to Claude.
    const call = vi.mocked(draftWithClaude).mock.calls.find((c) => !c[0].includes('Challenger'));
    return call?.[1];
  }

  it('strips PII, sends the REDACTED text to the model, and surfaces what was removed', async () => {
    setPolicy('policyA', [OVERSIGHT]);
    setClaude('Thank you so much!', 'pass');

    const res = await runGovernedSkill({ ...RUN, userInput: 'Email me at maria@example.org' });

    expect(draftInputFor()).not.toContain('maria@example.org'); // raw never reached the model
    expect(draftInputFor()).toContain('[email removed]');
    if (res.status !== 'blocked') expect(res.pii.map((p) => p.category)).toContain('email');
  });

  it('stores the redacted input summary, not the raw PII', async () => {
    setPolicy('policyA', [OVERSIGHT]);
    setClaude('Thanks!', 'pass');

    await runGovernedSkill({ ...RUN, userInput: 'ping me at a@b.com' });

    const createCall = vi.mocked(createTaskRun).mock.calls.at(-1);
    expect(createCall?.[0].inputSummary).not.toContain('a@b.com');
    expect(createCall?.[0].inputSummary).toContain('[email removed]');
  });

  it('records a pii guardrail_check + pii_stripped audit with NO raw content (ADR-6)', async () => {
    setPolicy('policyA', [OVERSIGHT]);
    setClaude('Thanks!', 'pass');

    await runGovernedSkill({ ...RUN, userInput: 'My SSN is 123-45-6789' });

    const piiCheck = vi.mocked(saveGuardrailCheck).mock.calls.find((c) => c[0].checkType === 'pii');
    expect(piiCheck).toBeTruthy();
    expect(piiCheck?.[0].reasonPlain).not.toContain('123-45-6789');

    const audit = vi
      .mocked(writeAuditEvent)
      .mock.calls.find((c) => c[0].eventType === 'pii_stripped');
    expect(audit).toBeTruthy();
    expect(JSON.stringify(audit?.[0].payload)).not.toContain('123-45-6789');
  });

  it('clean input is sent unchanged, records no pii check, reports no findings', async () => {
    setPolicy('policyA', [OVERSIGHT]);
    setClaude('Thanks!', 'pass');

    const res = await runGovernedSkill(RUN); // 'Maria, monthly gift' — no PII
    expect(res.status).toBe('completed');
    if (res.status !== 'blocked') expect(res.pii).toEqual([]);
    expect(draftInputFor()).toBe('Maria, monthly gift');
    expect(
      vi.mocked(saveGuardrailCheck).mock.calls.find((c) => c[0].checkType === 'pii'),
    ).toBeUndefined();
  });

  it('honors a deliberate keep: the kept category reaches the model and is logged (no raw)', async () => {
    setPolicy('policyA', [OVERSIGHT]);
    setClaude('Thanks!', 'pass');

    const res = await runGovernedSkill({
      ...RUN,
      userInput: 'thank maria@example.org warmly',
      keepCategories: ['email'],
    });

    // The kept email now reaches the model (deliberate choice), not a placeholder.
    expect(draftInputFor()).toContain('maria@example.org');
    if (res.status !== 'blocked') expect(res.piiKept).toContain('email');

    // The keep is recorded as an accountable choice — category + actor, no raw content.
    const keptEvent = vi
      .mocked(writeAuditEvent)
      .mock.calls.find((c) => c[0].eventType === 'pii_kept');
    expect(keptEvent?.[0].payload).toEqual({ categories: ['email'] });
    expect(keptEvent?.[0].actor).toBe('u1');
    expect(JSON.stringify(keptEvent?.[0])).not.toContain('maria@example.org');
  });
});

describe('Risky-use flagging (Epic 5)', () => {
  it('flags a risky task to needs_review and records a risky_use check', async () => {
    setPolicy('policyA', [OVERSIGHT]);
    setClaude('Here is a draft.', 'pass');

    const res = await runGovernedSkill({
      ...RUN,
      userInput: 'decide whether to fire this volunteer',
    });

    expect(res.status).toBe('needs_review');
    const check = vi
      .mocked(saveGuardrailCheck)
      .mock.calls.find((c) => c[0].checkType === 'risky_use');
    expect(check?.[0].result).toBe('flag');
    // The audit event carries the pattern ids (never the input text) for rule suggestions (ADR-0025).
    const event = vi
      .mocked(writeAuditEvent)
      .mock.calls.find((c) => c[0].eventType === 'risky_use_flagged');
    expect(event?.[0].payload).toEqual({ patterns: ['decision-about-person'] });
  });

  it('a routine task is not risk-flagged', async () => {
    setPolicy('policyA', [OVERSIGHT]);
    setClaude('Thanks!', 'pass');

    const res = await runGovernedSkill(RUN); // 'Maria, monthly gift' — routine
    expect(res.status).toBe('completed');
    expect(
      vi.mocked(saveGuardrailCheck).mock.calls.find((c) => c[0].checkType === 'risky_use'),
    ).toBeUndefined();
  });
});

describe("Policy rules can't be read → degrade + disclose + review (ADR-0027)", () => {
  it('an active policy whose rules fail to load is forced to review, not run silently', async () => {
    // Active policy present, but the rules read FAILS (null) — not an empty policy ([]).
    vi.mocked(getActivePolicy).mockResolvedValue({ id: 'policyA' } as never);
    vi.mocked(getPolicyRulesOrNull).mockResolvedValue(null as never);
    setClaude('Thank you, Maria.', 'pass'); // even a clean draft + passing critique...

    const res = await runGovernedSkill(RUN);

    expect(res.status).toBe('needs_review'); // ...is forced to review, never a silent completion
    if (res.status === 'needs_review') {
      expect(res.guardrail.reason).toContain('baseline safety only');
    }
    // The reviewer sees why, via a rule_check flag (reuses the approval gate's reason surface).
    const ruleFlag = vi
      .mocked(saveGuardrailCheck)
      .mock.calls.map((c) => c[0])
      .find((a) => a.checkType === 'rule_check');
    expect(ruleFlag?.result).toBe('flag');
    // The fact is on the audit trail (no sensitive content).
    const done = vi
      .mocked(writeAuditEvent)
      .mock.calls.find((c) => c[0].eventType === 'task_completed');
    expect(done?.[0].payload).toMatchObject({ policyUnavailable: true });
  });

  it('a genuinely empty policy still completes — empty is not a failure', async () => {
    setPolicy('policyA', []); // active policy, zero rules, read SUCCEEDED
    setClaude('Thank you, Maria.', 'pass');

    const res = await runGovernedSkill(RUN);
    expect(res.status).toBe('completed'); // [] != null; no false alarm
  });
});

describe('Closed-RAG grounding — ground, refuse, gate, provenance (GR-1/GR-3, ADR-0047)', () => {
  it('REFUSES (blocks) a Skill that grounds to nothing — never drafts ungrounded (GR-3)', async () => {
    setPolicy('policyA', [OVERSIGHT]);
    setClaude('Thank you, Maria.', 'pass');
    vi.mocked(getSkillGrounding).mockResolvedValue([]); // an untagged / misconfigured Skill

    const res = await runGovernedSkill(RUN);

    expect(res.status).toBe('blocked');
    // The model is never asked to draft on an ungrounded run.
    expect(vi.mocked(draftWithClaude)).not.toHaveBeenCalled();
    // A reviewer sees why (rule_check block), and the refusal is on the audit trail (no raw content).
    const block = vi
      .mocked(saveGuardrailCheck)
      .mock.calls.map((c) => c[0])
      .find((a) => a.checkType === 'rule_check');
    expect(block?.result).toBe('block');
    const blocked = vi
      .mocked(writeAuditEvent)
      .mock.calls.find((c) => c[0].eventType === 'task_blocked');
    expect(blocked?.[0].payload).toEqual({ reason: 'ungrounded' });
  });

  it('injects the trusted-source grounding block into the draft prompt (Closed-RAG)', async () => {
    setPolicy('policyA', [OVERSIGHT]);
    setClaude('Thank you, Maria.', 'pass');

    await runGovernedSkill(RUN);

    const draftSystem = vi
      .mocked(draftWithClaude)
      .mock.calls.find((c) => !c[0].includes('Challenger'))?.[0];
    expect(draftSystem).toContain('GOVERNANCE GROUNDING');
    expect(draftSystem).toContain('nist-grounding'); // the grounded rule code, resolved by code
  });

  it('forces human review when the grounded floor carries a human-oversight rule (Strict, Art. 14)', async () => {
    setPolicy('policyA', [OVERSIGHT]);
    setClaude('Thank you, Maria.', 'pass'); // even a clean draft + passing critique...
    vi.mocked(getSkillGrounding).mockResolvedValue(GROUNDING_GATED);

    const res = await runGovernedSkill(RUN);

    expect(res.status).toBe('needs_review'); // ...is still gated to a person before use
    if (res.status === 'needs_review') expect(res.guardrail.result).toBe('flag');
  });

  it('records grounding provenance (floor, gate, cited codes) on task_completed', async () => {
    setPolicy('policyA', [OVERSIGHT]);
    setClaude('Thank you, Maria.', 'pass');

    await runGovernedSkill(RUN);

    const done = vi
      .mocked(writeAuditEvent)
      .mock.calls.find((c) => c[0].eventType === 'task_completed');
    expect(done?.[0].payload).toMatchObject({
      grounding: { floor: 'baseline', humanGateRequired: false, citations: ['nist-grounding'] },
    });
  });
});
