import { describe, it, expect } from 'vitest';
import { applicableRules } from '@/lib/domain/skills';

describe('applicableRules (in-context guidance filter)', () => {
  // The thank-you Skill's relevant categories — now loaded from the store (ADR-0050) and passed in,
  // rather than read from an in-code registry. applicableRules is a pure, display-only filter.
  const THANK_YOU_CATEGORIES = ['data-protection', 'human-oversight', 'transparency-provenance'];
  const rules = [
    { ruleText: 'Minimize personal information.', category: 'data-protection', citation: 'NIST' },
    { ruleText: 'A person has the final say.', category: 'human-oversight', citation: null },
    { ruleText: 'Label AI-assisted output.', category: 'transparency-provenance', citation: 'EU' },
    { ruleText: 'Log every AI use.', category: 'accountability-logging', citation: null },
    { ruleText: 'Tier risky uses.', category: 'risk-tiering', citation: null },
  ];

  it('returns only rules in the given relevant categories', () => {
    const got = applicableRules(THANK_YOU_CATEGORIES, rules);
    expect(got.map((r) => r.category)).toEqual([
      'data-protection',
      'human-oversight',
      'transparency-provenance',
    ]);
  });

  it('does not overwhelm — excludes unrelated categories (logging, risk-tiering)', () => {
    const cats = applicableRules(THANK_YOU_CATEGORIES, rules).map((r) => r.category);
    expect(cats).not.toContain('accountability-logging');
    expect(cats).not.toContain('risk-tiering');
  });

  it('preserves citations on the surfaced rules', () => {
    const dp = applicableRules(THANK_YOU_CATEGORIES, rules).find(
      (r) => r.category === 'data-protection',
    );
    expect(dp?.citation).toBe('NIST');
  });

  it('returns [] for no categories and for no rules', () => {
    expect(applicableRules([], rules)).toEqual([]);
    expect(applicableRules(THANK_YOU_CATEGORIES, [])).toEqual([]);
  });
});
