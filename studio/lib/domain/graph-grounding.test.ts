import { describe, it, expect } from 'vitest';
import { computeFloor, computeHumanGate, computeGrounding } from './graph-grounding';
import type { GroundedRule } from '@/lib/data/graph-grounding';

/** Build a GroundedRule with sensible defaults; override only what the case cares about. */
function rule(partial: Partial<GroundedRule> = {}): GroundedRule {
  return {
    ruleCode: 'r',
    category: 'transparency-provenance',
    riskTier: 'all',
    elevated: false,
    citation: 'cite',
    standardName: 'nist_ai_rmf',
    ...partial,
  };
}

describe('computeFloor', () => {
  it('is baseline when no rule is elevated', () => {
    expect(computeFloor([rule(), rule({ riskTier: 'all' })])).toBe('baseline');
  });

  it('is elevated when any rule is elevated (high / sensitive)', () => {
    expect(computeFloor([rule(), rule({ elevated: true, riskTier: 'high' })])).toBe('elevated');
  });

  it('is baseline for an empty rule set', () => {
    expect(computeFloor([])).toBe('baseline');
  });
});

describe('computeHumanGate', () => {
  it('requires a gate when a human-oversight rule is present', () => {
    expect(computeHumanGate([rule({ category: 'human-oversight' })])).toBe(true);
  });

  it('does not require a gate without a human-oversight rule', () => {
    expect(computeHumanGate([rule({ category: 'accountability-logging' })])).toBe(false);
  });

  it('does not require a gate for an empty rule set', () => {
    expect(computeHumanGate([])).toBe(false);
  });
});

describe('computeGrounding', () => {
  it('grounds the thank-you floor: grounded, elevated, human gate required', () => {
    const rules = [
      rule({
        ruleCode: 'euaiact-human-override',
        category: 'human-oversight',
        elevated: true,
        riskTier: 'high',
      }),
      rule({ ruleCode: 'iso42001-records', category: 'transparency-provenance' }),
    ];
    const g = computeGrounding(rules);
    expect(g.grounded).toBe(true);
    expect(g.floor).toBe('elevated');
    expect(g.humanGateRequired).toBe(true);
    expect(g.rules).toHaveLength(2);
  });

  it('REFUSES (not grounded) when nothing grounds the skill — GR-3', () => {
    const g = computeGrounding([]);
    expect(g.grounded).toBe(false);
    expect(g.floor).toBe('baseline');
    expect(g.humanGateRequired).toBe(false);
    expect(g.rules).toHaveLength(0);
  });
});
