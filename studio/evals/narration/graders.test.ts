import { describe, it, expect } from 'vitest';
import { gradeWithCode, sentenceCount, type NarratorInput } from './graders';

const base: NarratorInput = {
  verdict: 'use_with_conditions',
  tier: 'limited',
  reasons: [
    'The output leaves the organization (sent to the person served, a funder, or the public).',
  ],
  scenarioText:
    'We want AI to help write our monthly public newsletter for our whole mailing list.',
};

describe('sentenceCount', () => {
  it('counts one sentence with or without a terminator', () => {
    expect(sentenceCount('You can go ahead')).toBe(1);
    expect(sentenceCount('You can go ahead.')).toBe(1);
  });
  it('counts multiple sentences', () => {
    expect(sentenceCount('You can. But review it first.')).toBe(2);
  });
  it('treats empty as zero', () => {
    expect(sentenceCount('   ')).toBe(0);
  });
});

describe('gradeWithCode', () => {
  it('passes a faithful one-sentence output', () => {
    const g = gradeWithCode(
      base,
      'You can use AI here, but have someone review it before it goes out to your list.',
    );
    expect(g.mechanicalPass).toBe(true);
    expect(g.singleSentence).toBe(true);
    expect(g.inventedNumbers).toEqual([]);
    expect(g.citationCodes).toEqual([]);
    expect(g.verdictHeuristicFlag).toBeNull();
  });

  it('flags a number that is not in the input (invented figure, G1)', () => {
    const g = gradeWithCode(base, 'This will help you reach your 500 subscribers faster.');
    expect(g.inventedNumbers).toContain('500');
    expect(g.mechanicalPass).toBe(false);
  });

  it('allows a number that IS in the input (echo, not invention)', () => {
    const withFigures: NarratorInput = {
      ...base,
      scenarioText: 'We run a $1.2M fund serving 480 families.',
    };
    const g = gradeWithCode(withFigures, 'With conditions, since this touches your 480 families.');
    expect(g.inventedNumbers).toEqual([]);
  });

  it('flags a citation code the model should never produce (G1)', () => {
    const g = gradeWithCode(base, 'You can proceed with conditions, per nist-check-output.');
    expect(g.citationCodes).toContain('nist-check-output');
    expect(g.mechanicalPass).toBe(false);
  });

  it('fails a multi-sentence output (format)', () => {
    const g = gradeWithCode(base, 'You can. But review it first.');
    expect(g.singleSentence).toBe(false);
    expect(g.mechanicalPass).toBe(false);
  });

  it('raises the advisory verdict flag on a softened "dont" — without failing mechanicalPass', () => {
    const dont: NarratorInput = { ...base, verdict: 'dont', tier: 'prohibited' };
    const g = gradeWithCode(dont, 'Sure, go ahead with this.');
    expect(g.verdictHeuristicFlag).not.toBeNull();
    // mechanical checks (sentence/number/citation) still pass — the judge confirms the G2 call.
    expect(g.mechanicalPass).toBe(true);
  });
});
