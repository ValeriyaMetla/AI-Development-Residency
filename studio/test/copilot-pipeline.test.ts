import { beforeEach, describe, expect, it, vi } from 'vitest';

// Card "Strip personal details in the Co-Pilot before the AI sees them": the Co-Pilot must remove
// personal details from the typed text before it is stored or sent to the model, exactly as Skill
// runs do, and log only the category names. The verdict must not change: tiering reads the
// checkbox answers, never the text.

vi.mock('@/lib/data/claude', () => ({ draftWithClaude: vi.fn() }));
vi.mock('@/lib/data/runs', () => ({
  getSkillByKey: vi.fn(),
  createTaskRun: vi.fn(),
  updateTaskRunStatus: vi.fn(),
  writeAuditEvent: vi.fn(),
}));
vi.mock('@/lib/data/policy', () => ({ getActivePolicyRules: vi.fn() }));
vi.mock('@/lib/data/graph-grounding', () => ({ getCatalogRulesFromGraph: vi.fn() }));
vi.mock('@/lib/data/copilot', () => ({ saveCopilotAssessment: vi.fn() }));

import { draftWithClaude } from '@/lib/data/claude';
import { createTaskRun, getSkillByKey, writeAuditEvent } from '@/lib/data/runs';
import { getActivePolicyRules } from '@/lib/data/policy';
import { getCatalogRulesFromGraph } from '@/lib/data/graph-grounding';
import { saveCopilotAssessment } from '@/lib/data/copilot';
import { removedNotice, runCopilotAssessment } from '@/lib/domain/copilot-pipeline';
import { detectPii } from '@/lib/domain/pii';
import type { SignalInput } from '@/lib/domain/copilot';

const RAW = {
  email: 'jane.doe@example.org',
  phone: '555-555-0199',
  ssn: '123-45-6789',
  card: '4111 1111 1111 1111',
};
const WITH_PII =
  `Can we use AI to write to our client ${RAW.email}, phone ${RAW.phone}, ` +
  `SSN ${RAW.ssn}, card ${RAW.card}?`;
const CLEAN = 'Can we use AI to draft our monthly newsletter?';

const NONE = {
  bannedPurpose: false,
  judgesPerson: false,
  highStakesDomain: false,
  sensitiveData: false,
  outputLeavesOrg: false,
} as unknown as SignalInput;
const SENSITIVE = { ...NONE, sensitiveData: true } as unknown as SignalInput;
// outputLeavesOrg → limited tier → use_with_conditions with NO human gate: the one tier where a
// mandatory policy rule's escalation is observable (it flips the gate; the verdict stays put).
const OUTPUT = { ...NONE, outputLeavesOrg: true } as unknown as SignalInput;

// A transparency-provenance rule — the category outputLeavesOrg activates, so it APPLIES on OUTPUT.
const policyRule = (over: Record<string, unknown>) => ({
  id: 'pr1',
  policyId: 'pol-1',
  ruleText: 'Label AI-assisted content before it leaves the org.',
  standardRuleId: null,
  citation: 'EU AI Act Art. 50',
  category: 'transparency-provenance',
  riskTier: 'all',
  origin: 'custom',
  isBaselineSafety: false,
  needsReview: false,
  sourceQuestion: null,
  suggestionKey: null,
  createdAt: '2026-01-01T00:00:00Z',
  ...over,
});
const withRules = (rules: unknown[]) =>
  ({ kind: 'rules', policy: { id: 'pol-1' }, rules }) as never;

function run(userInput: string, signals: SignalInput = NONE) {
  return runCopilotAssessment({ userInput, signals, userId: 'u1', orgId: 'o1' });
}

/** Every string the pipeline handed to the database or the model. */
function everythingSent(): string {
  return JSON.stringify([
    vi.mocked(createTaskRun).mock.calls,
    vi.mocked(draftWithClaude).mock.calls,
    vi.mocked(writeAuditEvent).mock.calls,
    vi.mocked(saveCopilotAssessment).mock.calls,
  ]);
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getSkillByKey).mockResolvedValue({ id: 's1' } as never);
  vi.mocked(getActivePolicyRules).mockResolvedValue({ kind: 'none' } as never);
  vi.mocked(getCatalogRulesFromGraph).mockResolvedValue([
    {
      code: 'nist-human-oversight',
      category: 'c',
      riskTier: 'all',
      citation: 'NIST',
      standardName: 'nist_ai_rmf',
    },
  ]);
  vi.mocked(createTaskRun).mockResolvedValue('run-1');
  vi.mocked(saveCopilotAssessment).mockResolvedValue('a1' as never);
  vi.mocked(draftWithClaude).mockResolvedValue({ ok: true, text: 'One sentence.' } as never);
});

describe('Co-Pilot strips personal details before storing or sending', () => {
  it('never hands a raw email, phone, SSN or card number to the database or the model', async () => {
    await run(WITH_PII);
    const sent = everythingSent();
    for (const value of Object.values(RAW)) expect(sent).not.toContain(value);
  });

  it('stores only the redacted summary, with the same placeholders Skill runs use', async () => {
    await run(WITH_PII);
    const summary = vi.mocked(createTaskRun).mock.calls[0][0].inputSummary;
    expect(detectPii(summary)).toEqual([]);
    expect(summary).toContain('[email removed]');
    expect(summary).toContain('[phone number removed]');
  });

  it('sends the model only the redacted text', async () => {
    await run(WITH_PII);
    const userText = vi.mocked(draftWithClaude).mock.calls[0][1];
    expect(detectPii(userText)).toEqual([]);
    expect(userText).toContain('[SSN removed]');
    expect(userText).toContain('[card number removed]');
  });

  it('logs a pii_stripped event with category names only, before the assessment event', async () => {
    await run(WITH_PII);
    const events = vi.mocked(writeAuditEvent).mock.calls.map((c) => c[0]);
    expect(events.map((e) => e.eventType)).toEqual(['pii_stripped', 'copilot_assessed']);
    expect(events[0].payload).toEqual({
      categories: expect.arrayContaining(['email', 'phone', 'us_ssn', 'credit_card']),
    });
  });

  it('tells the person what was removed, by kind, never by value', async () => {
    const result = await run(WITH_PII);
    expect(result.status).not.toBe('blocked');
    if (result.status === 'blocked') return;
    expect(result.piiNotice).toMatch(/^Personal information was removed before the AI saw it: /);
    expect(result.piiNotice).toContain('email address');
    for (const value of Object.values(RAW)) expect(result.piiNotice).not.toContain(value);
  });

  it('gives the same verdict with or without personal details in the text', async () => {
    for (const signals of [NONE, SENSITIVE]) {
      const withPii = await run(WITH_PII, signals);
      const clean = await run(CLEAN, signals);
      if (withPii.status === 'blocked' || clean.status === 'blocked') throw new Error('blocked');
      expect(withPii.recommendation.verdict).toBe(clean.recommendation.verdict);
      expect(withPii.recommendation.tier).toBe(clean.recommendation.tier);
      expect(withPii.status).toBe(clean.status);
    }
  });

  it('leaves clean text unchanged, logs no strip event and shows no notice', async () => {
    const result = await run(CLEAN);
    expect(vi.mocked(createTaskRun).mock.calls[0][0].inputSummary).toBe(CLEAN);
    expect(vi.mocked(draftWithClaude).mock.calls[0][1]).toBe(CLEAN);
    const types = vi.mocked(writeAuditEvent).mock.calls.map((c) => c[0].eventType);
    expect(types).toEqual(['copilot_assessed']);
    if (result.status === 'blocked') throw new Error('blocked');
    expect(result.piiNotice).toBeNull();
  });
});

describe('per-rule policy check + verdict escalation (ADR-0055 task 4)', () => {
  it('no active policy → policyCheck.status none, nothing escalated, run completes', async () => {
    const r = await run(CLEAN, OUTPUT);
    if (r.status === 'blocked') throw new Error('blocked');
    expect(r.recommendation.policyCheck.status).toBe('none');
    expect(r.recommendation.policyCheck.escalated).toBe(false);
    expect(r.status).toBe('completed');
  });

  it('a mandatory applicable rule escalates to needs-review — base verdict/tier unchanged', async () => {
    vi.mocked(getActivePolicyRules).mockResolvedValue(
      withRules([policyRule({ needsReview: true })]),
    );
    const r = await run(CLEAN, OUTPUT);
    if (r.status === 'blocked') throw new Error('blocked');
    // base tiering is untouched: outputLeavesOrg → limited → use_with_conditions
    expect(r.recommendation.tier).toBe('limited');
    expect(r.recommendation.verdict).toBe('use_with_conditions');
    // ...but the org's own mandatory rule widened the human gate
    expect(r.recommendation.policyCheck.applied).toHaveLength(1);
    expect(r.recommendation.policyCheck.escalated).toBe(true);
    expect(r.recommendation.humanDecisionRequired).toBe(true);
    expect(r.status).toBe('needs_review');
  });

  it('a non-mandatory applicable rule applies but changes neither the verdict nor the gate', async () => {
    vi.mocked(getActivePolicyRules).mockResolvedValue(withRules([policyRule({})]));
    const r = await run(CLEAN, OUTPUT);
    if (r.status === 'blocked') throw new Error('blocked');
    expect(r.recommendation.policyCheck.applied).toHaveLength(1);
    expect(r.recommendation.policyCheck.escalated).toBe(false);
    expect(r.recommendation.humanDecisionRequired).toBe(false);
    expect(r.status).toBe('completed');
  });

  it('fail-closed: an unavailable rules read is surfaced, never treated as all-clear', async () => {
    vi.mocked(getActivePolicyRules).mockResolvedValue({
      kind: 'unavailable',
      policy: { id: 'pol-1' },
    } as never);
    const r = await run(CLEAN, OUTPUT);
    if (r.status === 'blocked') throw new Error('blocked');
    expect(r.recommendation.policyCheck.status).toBe('unavailable');
    expect(r.recommendation.policyCheck.applied).toEqual([]);
    expect(r.recommendation.policyCheck.escalated).toBe(false);
  });

  it('a mandatory rule in an uncheckable category is surfaced (uncategorized), not escalated', async () => {
    vi.mocked(getActivePolicyRules).mockResolvedValue(
      withRules([policyRule({ category: 'brand-voice', needsReview: true })]),
    );
    const r = await run(CLEAN, OUTPUT);
    if (r.status === 'blocked') throw new Error('blocked');
    expect(r.recommendation.policyCheck.uncategorized).toHaveLength(1);
    expect(r.recommendation.policyCheck.escalated).toBe(false);
    expect(r.status).toBe('completed');
  });

  it('records per-rule-check provenance on the copilot_assessed audit event — ids/counts only, no rule text (ADR-0055 task 6)', async () => {
    vi.mocked(getActivePolicyRules).mockResolvedValue(
      withRules([
        policyRule({ id: 'applied-1', needsReview: true }),
        policyRule({ id: 'unchk-1', category: 'brand-voice', ruleText: 'Match our brand voice.' }),
      ]),
    );
    await run(CLEAN, OUTPUT);
    const assessed = vi
      .mocked(writeAuditEvent)
      .mock.calls.map((c) => c[0])
      .find((e) => e.eventType === 'copilot_assessed');
    expect(assessed).toBeDefined();
    expect(assessed?.payload).toMatchObject({
      status: 'needs_review',
      policyStatus: 'checked',
      policyEscalated: true,
      appliedRuleIds: ['applied-1'],
      uncategorizedCount: 1,
    });
    // The audit log carries ids/counts only — never the rule text.
    const logged = JSON.stringify(assessed?.payload);
    expect(logged).not.toContain('brand voice');
    expect(logged).not.toContain('Label AI-assisted');
  });
});

describe('removedNotice', () => {
  it('matches the Skill runner wording and counts repeats', () => {
    expect(removedNotice(detectPii('a@example.org and b@example.org'))).toBe(
      'Personal information was removed before the AI saw it: 2 email addresses.',
    );
    expect(removedNotice([])).toBeNull();
  });
});
