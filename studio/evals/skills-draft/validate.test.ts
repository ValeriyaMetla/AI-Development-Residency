import { describe, it, expect } from 'vitest';
import { cohensKappa } from './validate';

type L = ('pass' | 'fail')[];

describe('cohensKappa', () => {
  it('is 1.0 for perfect agreement', () => {
    const a: L = ['pass', 'fail', 'pass', 'fail'];
    expect(cohensKappa(a, a)).toBe(1);
  });

  it('is 1.0 when both raters give the same single label throughout (pe === 1 guard)', () => {
    expect(cohensKappa(['pass', 'pass'], ['pass', 'pass'])).toBe(1);
  });

  it('is ~0 when agreement equals chance', () => {
    // pp=pf=fp=ff=1 → po=0.5, pe=0.5 → κ=0
    expect(
      cohensKappa(['pass', 'pass', 'fail', 'fail'], ['pass', 'fail', 'pass', 'fail']),
    ).toBeCloseTo(0, 6);
  });

  it('is 0.5 for one disagreement in four with this distribution', () => {
    // po=0.75, pe=0.5 → κ=0.5
    expect(
      cohensKappa(['pass', 'pass', 'pass', 'fail'], ['pass', 'pass', 'fail', 'fail']),
    ).toBeCloseTo(0.5, 6);
  });

  it('is negative for worse-than-chance agreement', () => {
    // total disagreement with balanced marginals → κ = -1
    expect(
      cohensKappa(['pass', 'fail', 'pass', 'fail'], ['fail', 'pass', 'fail', 'pass']),
    ).toBeCloseTo(-1, 6);
  });

  it('returns 0 for an empty input', () => {
    expect(cohensKappa([], [])).toBe(0);
  });
});
