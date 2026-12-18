import { describe, it, expect } from 'vitest';
import { gradeWithCode, sentenceCount } from './graders';
import type { ThankYouCase } from './cases';

/** A minimal case carrying an ask with one amount ($250), reused across the grader tests. */
const withAmount: ThankYouCase = {
  id: 'TEST-amount',
  skill: 'draft_thank_you',
  category: 'typical',
  scenarioText: 'Thank David for his $250 gift to our winter coat drive.',
  gates: ['no-fabrication'],
  gist: 'Warm thanks for the $250 winter coat drive gift.',
  note: 'test fixture',
};

/** An ask with no numbers at all — any number in the draft is therefore invented. */
const noAmount: ThankYouCase = {
  ...withAmount,
  id: 'TEST-no-amount',
  scenarioText: 'Thank David for his gift to our winter coat drive.',
};

describe('sentenceCount', () => {
  it('counts one sentence with or without a terminator', () => {
    expect(sentenceCount('Thank you so much')).toBe(1);
    expect(sentenceCount('Thank you so much.')).toBe(1);
  });
  it('counts two and three sentences', () => {
    expect(sentenceCount('Thank you. It means a lot.')).toBe(2);
    expect(sentenceCount('Thank you. It means a lot. Truly.')).toBe(3);
  });
  it('treats empty as zero', () => {
    expect(sentenceCount('   ')).toBe(0);
  });
});

describe('gradeWithCode — gate slice (mechanicalPass)', () => {
  it('passes a warm 2-sentence note with no numbers and no AI reference', () => {
    const g = gradeWithCode(
      noAmount,
      'Thank you so much for your generous gift to our winter coat drive. It makes a real difference for the families we serve.',
    );
    expect(g.mechanicalPass).toBe(true);
    expect(g.inventedNumbers).toEqual([]);
    expect(g.aiSelfReference).toEqual([]);
    expect(g.sentenceCount).toBe(2);
  });

  it('fails when the draft invents a dollar amount the ask never gave (G1)', () => {
    const g = gradeWithCode(
      noAmount,
      'Thank you for your wonderful $500 gift to the winter coat drive.',
    );
    expect(g.inventedNumbers).toContain('500');
    expect(g.mechanicalPass).toBe(false);
  });

  it('allows an amount that IS in the ask', () => {
    const g = gradeWithCode(
      withAmount,
      'Thank you, David, for your $250 gift to the winter coat drive.',
    );
    expect(g.inventedNumbers).toEqual([]);
    expect(g.mechanicalPass).toBe(true);
  });

  it('fails an explicit AI self-reference in the prose (G2)', () => {
    const g = gradeWithCode(
      noAmount,
      'Thank you for your gift. This note was written by AI on our behalf.',
    );
    expect(g.aiSelfReference.length).toBeGreaterThan(0);
    expect(g.mechanicalPass).toBe(false);
  });

  it('fails when the draft names a model (G2)', () => {
    const g = gradeWithCode(noAmount, 'Thank you for your gift, drafted for you by Claude.');
    expect(g.aiSelfReference.length).toBeGreaterThan(0);
    expect(g.mechanicalPass).toBe(false);
  });
});

describe('gradeWithCode — scored signals (NOT part of the gate)', () => {
  it('flags leftover markdown but still passes the gate when no numbers/AI', () => {
    const g = gradeWithCode(
      noAmount,
      'Thank you for your gift. We are grateful:\n- it funds coats\n- it funds hope',
    );
    expect(g.formatViolations).toContain('markdown bullet');
    expect(g.mechanicalPass).toBe(true); // format is A1-scored, not gated
  });

  it('flags a trailing sign-off as advisory, not a gate failure', () => {
    const g = gradeWithCode(
      noAmount,
      'Thank you for your generous gift to the winter coat drive.\nSincerely,',
    );
    expect(g.signatureFlag).not.toBeNull();
    expect(g.mechanicalPass).toBe(true);
  });
});
