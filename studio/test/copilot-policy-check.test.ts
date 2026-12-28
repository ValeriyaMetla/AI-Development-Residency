import { describe, it, expect } from 'vitest';
import {
  checkPolicyRules,
  isMandatoryRule,
  CHECKABLE_CATEGORIES,
  ELEVATED_RISK_TIERS,
} from '@/lib/domain/copilot-policy-check';
import type { PolicyRule } from '@/lib/data/policy';

const baseRule: PolicyRule = {
  id: 'r0',
  policyId: 'p0',
  ruleText: 'A plain-language policy rule.',
  standardRuleId: null,
  citation: 'Some Standard §1',
  category: 'data-protection',
  riskTier: 'all',
  origin: 'custom',
  isBaselineSafety: false,
  needsReview: false,
  sourceQuestion: null,
  suggestionKey: null,
  createdAt: '2026-01-01T00:00:00Z',
};
const rule = (over: Partial<PolicyRule>): PolicyRule => ({ ...baseRule, ...over });

describe('CHECKABLE_CATEGORIES — the categories the check can reason about', () => {
  it('is the de-duplicated, sorted union of the signal→category map', () => {
    // Union of SIGNAL_CATEGORIES values; accountability-logging / accuracy-grounding are seeded
    // governance categories that NO signal maps to, so they are deliberately not checkable.
    expect(CHECKABLE_CATEGORIES).toEqual([
      'data-protection',
      'human-oversight',
      'risk-tiering',
      'transparency-provenance',
    ]);
  });
});

describe('isMandatoryRule — org-marked rules that gate the verdict (ADR-0055 §5)', () => {
  it('is false for an ordinary rule (no flags, non-elevated tier)', () => {
    expect(isMandatoryRule(rule({ riskTier: 'all' }))).toBe(false);
    expect(isMandatoryRule(rule({ riskTier: 'baseline' }))).toBe(false);
  });

  it('is true when needsReview is set', () => {
    expect(isMandatoryRule(rule({ needsReview: true }))).toBe(true);
  });

  it('is true when the rule is baseline-safety', () => {
    expect(isMandatoryRule(rule({ isBaselineSafety: true }))).toBe(true);
  });

  it('is true for every elevated risk tier', () => {
    for (const tier of ELEVATED_RISK_TIERS) {
      expect(isMandatoryRule(rule({ riskTier: tier }))).toBe(true);
    }
  });
});

describe('checkPolicyRules — classify active-policy rules against a run (ADR-0055 task 3)', () => {
  it('applies when the rule category is among the active categories', () => {
    const [res] = checkPolicyRules([rule({ category: 'data-protection' })], ['data-protection']);
    expect(res.status).toBe('applies');
  });

  it('not-applicable for a checkable category the run did not activate', () => {
    const [res] = checkPolicyRules([rule({ category: 'human-oversight' })], ['data-protection']);
    expect(res.status).toBe('not-applicable');
  });

  it('uncategorized for a category outside the checkable set — never dropped', () => {
    const custom = checkPolicyRules(
      [rule({ category: 'internal-brand-voice' })],
      ['data-protection'],
    );
    expect(custom).toHaveLength(1);
    expect(custom[0].status).toBe('uncategorized');

    const blank = checkPolicyRules([rule({ category: '' })], ['data-protection']);
    expect(blank[0].status).toBe('uncategorized');

    // A seeded governance category that no signal maps to is also "not individually checked".
    const seededButUnmapped = checkPolicyRules(
      [rule({ category: 'accountability-logging' })],
      ['data-protection'],
    );
    expect(seededButUnmapped[0].status).toBe('uncategorized');
  });

  it('carries the rule text, citation, id, category, and mandatory flag onto each result', () => {
    const [res] = checkPolicyRules(
      [
        rule({
          id: 'r-42',
          category: 'risk-tiering',
          ruleText: 'Never score a person.',
          citation: 'EU AI Act Art. 5',
          riskTier: 'high',
        }),
      ],
      ['risk-tiering'],
    );
    expect(res).toEqual({
      ruleId: 'r-42',
      status: 'applies',
      mandatory: true,
      category: 'risk-tiering',
      ruleText: 'Never score a person.',
      citation: 'EU AI Act Art. 5',
    });
  });

  it('returns exactly one result per input rule, in input order', () => {
    const results = checkPolicyRules(
      [
        rule({ id: 'a', category: 'data-protection' }),
        rule({ id: 'b', category: 'human-oversight' }),
        rule({ id: 'c', category: 'custom-thing' }),
      ],
      ['data-protection'],
    );
    expect(results.map((r) => r.ruleId)).toEqual(['a', 'b', 'c']);
    expect(results.map((r) => r.status)).toEqual(['applies', 'not-applicable', 'uncategorized']);
  });

  it('empty rule list → empty result (no active policy rules)', () => {
    expect(checkPolicyRules([], ['data-protection'])).toEqual([]);
  });

  it('no active categories → nothing applies (checkable rules are not-applicable)', () => {
    const results = checkPolicyRules(
      [rule({ category: 'data-protection' }), rule({ category: 'human-oversight' })],
      [],
    );
    expect(results.map((r) => r.status)).toEqual(['not-applicable', 'not-applicable']);
  });
});
