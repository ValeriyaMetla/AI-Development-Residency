import { describe, it, expect } from 'vitest';
import { BUILDER_STEPS, problemsForStep } from '@/lib/domain/skill-builder-steps';
import type { SkillProblem } from '@/lib/domain/skill-validation';

describe('BUILDER_STEPS', () => {
  it('ends with a review step and has unique ids', () => {
    const ids = BUILDER_STEPS.map((s) => s.id);
    expect(ids[ids.length - 1]).toBe('review');
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('covers every mandatory-core field across its steps', () => {
    const covered = new Set(BUILDER_STEPS.flatMap((s) => s.fields));
    for (const f of [
      'name',
      'description',
      'purpose',
      'instructions',
      'groundingRule',
      'doneCriteria',
    ]) {
      expect(covered.has(f)).toBe(true);
    }
  });
});

describe('problemsForStep', () => {
  const problems: SkillProblem[] = [
    { field: 'name', message: 'n' },
    { field: 'instructions', message: 'i' },
    { field: 'inputs[0]', message: 'in' },
    { field: 'doneCriteria', message: 'd' },
  ];

  it('routes each problem to the step that owns its field', () => {
    expect(problemsForStep('basics', problems).map((p) => p.field)).toEqual(['name']);
    expect(problemsForStep('instructions', problems).map((p) => p.field)).toEqual(['instructions']);
    expect(problemsForStep('inputs', problems).map((p) => p.field)).toEqual(['inputs[0]']);
    expect(problemsForStep('quality', problems).map((p) => p.field)).toEqual(['doneCriteria']);
  });

  it('shows everything still outstanding on the review step', () => {
    expect(problemsForStep('review', problems)).toHaveLength(4);
  });

  it('returns nothing for an unknown step', () => {
    expect(problemsForStep('nope' as never, problems)).toEqual([]);
  });
});
