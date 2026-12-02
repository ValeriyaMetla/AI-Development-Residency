import { describe, it, expect } from 'vitest';
import { buildNarrationSystemPrompt } from './narration-prompt';
import type { Recommendation } from './copilot';

const rec: Recommendation = {
  verdict: 'use_with_conditions',
  tier: 'high',
  tierLabel: 'High-risk (EU AI Act framework)',
  signals: {
    bannedPurpose: false,
    judgesPerson: false,
    highStakesDomain: true,
    sensitiveData: false,
    outputLeavesOrg: false,
  },
  reasons: [
    {
      signalKey: 'highStakesDomain',
      plainText:
        'This is a high-stakes domain (health, legal, financial, housing/benefits, safety, or crisis).',
      citationCodes: ['nist-check-output'],
    },
  ],
  saferWay: null,
  humanDecisionRequired: true,
};

describe('buildNarrationSystemPrompt', () => {
  it('embeds the exact verdict and tier the code decided', () => {
    const p = buildNarrationSystemPrompt(rec);
    expect(p).toContain('verdict="use_with_conditions"');
    expect(p).toContain('risk tier="high"');
  });

  it('includes each fired reason verbatim (the only grounding the model gets)', () => {
    const p = buildNarrationSystemPrompt(rec);
    expect(p).toContain(
      'This is a high-stakes domain (health, legal, financial, housing/benefits, safety, or crisis).',
    );
  });

  it('carries the three guardrails and the one-sentence instruction', () => {
    const p = buildNarrationSystemPrompt(rec);
    expect(p).toContain(
      'Do NOT change the verdict, add new reasons, or invent any facts, citations, or numbers.',
    );
    expect(p).toContain('Return only the one sentence.');
  });

  it('is deterministic for the same recommendation', () => {
    expect(buildNarrationSystemPrompt(rec)).toBe(buildNarrationSystemPrompt(rec));
  });
});
