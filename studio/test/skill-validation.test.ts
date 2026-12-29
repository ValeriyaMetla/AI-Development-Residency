import { describe, it, expect } from 'vitest';
import { validateGovernedSkill, isGovernedSkillComplete } from '@/lib/domain/skill-validation';
import { blankSkill } from '@/lib/domain/skill-archetypes';
import type { GovernedSkill } from '@/lib/domain/skill-format';

function completeSkill(overrides: Partial<GovernedSkill> = {}): GovernedSkill {
  return {
    name: 'thank-you-note',
    description: 'Writes a short thank-you note.',
    version: '1.0.0',
    bundle: [],
    purpose: 'Help a nonprofit thank a supporter.',
    instructions: 'Write a short, warm thank-you note.',
    inputs: [{ key: 'about', label: 'Who and what for?', required: true }],
    groundingRule: 'Only what the user provides.',
    doneCriteria: 'Warm, sincere, specific.',
    requiredSections: [],
    voiceLength: '',
    mustNeverHappen: [],
    categoryHints: [],
    ...overrides,
  };
}

describe('validateGovernedSkill', () => {
  it('passes a complete Skill', () => {
    expect(validateGovernedSkill(completeSkill())).toEqual([]);
    expect(isGovernedSkillComplete(completeSkill())).toBe(true);
  });

  it('flags every missing mandatory-core field on a blank Skill', () => {
    const fields = validateGovernedSkill(blankSkill()).map((p) => p.field);
    for (const f of [
      'name',
      'description',
      'purpose',
      'instructions',
      'groundingRule',
      'doneCriteria',
    ]) {
      expect(fields).toContain(f);
    }
    expect(isGovernedSkillComplete(blankSkill())).toBe(false);
  });

  it('rejects a non-kebab-case name', () => {
    const problems = validateGovernedSkill(completeSkill({ name: 'Thank You' }));
    expect(problems.some((p) => p.field === 'name')).toBe(true);
  });

  it('flags a duplicate input key', () => {
    const problems = validateGovernedSkill(
      completeSkill({
        inputs: [
          { key: 'a', label: 'One', required: true },
          { key: 'a', label: 'Two', required: false },
        ],
      }),
    );
    expect(problems.some((p) => p.field === 'inputs[1]')).toBe(true);
  });

  it('flags an input with a non-kebab key and no label', () => {
    const problems = validateGovernedSkill(
      completeSkill({ inputs: [{ key: 'Bad Key', label: '', required: true }] }),
    );
    expect(problems.filter((p) => p.field === 'inputs[0]').length).toBeGreaterThanOrEqual(2);
  });

  it('rejects a malformed version but accepts 1.0.0', () => {
    expect(
      validateGovernedSkill(completeSkill({ version: 'v1' })).some((p) => p.field === 'version'),
    ).toBe(true);
    expect(
      validateGovernedSkill(completeSkill({ version: '1.0.0' })).some((p) => p.field === 'version'),
    ).toBe(false);
  });
});
