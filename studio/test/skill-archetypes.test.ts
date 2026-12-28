import { describe, it, expect } from 'vitest';
import { listArchetypes, blankSkill } from '@/lib/domain/skill-archetypes';
import { validateGovernedSkill } from '@/lib/domain/skill-validation';

describe('listArchetypes', () => {
  it('offers at least three curated starters with unique ids', () => {
    const archetypes = listArchetypes();
    expect(archetypes.length).toBeGreaterThanOrEqual(3);
    const ids = archetypes.map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('every archetype is a complete, valid GovernedSkill', () => {
    const invalid = listArchetypes()
      .map((a) => ({ id: a.id, problems: validateGovernedSkill(a.skill) }))
      .filter((r) => r.problems.length > 0);
    expect(invalid).toEqual([]);
  });

  it('returns independent copies (editing one does not mutate the next read)', () => {
    const first = listArchetypes()[0];
    first.skill.name = 'changed';
    first.skill.inputs.push({ key: 'x', label: 'X', required: true });
    expect(listArchetypes()[0].skill.name).not.toBe('changed');
    expect(listArchetypes()[0].skill.inputs.some((i) => i.key === 'x')).toBe(false);
  });
});

describe('blankSkill', () => {
  it('is intentionally incomplete so the validator guides the author', () => {
    expect(validateGovernedSkill(blankSkill()).length).toBeGreaterThan(0);
  });
});
