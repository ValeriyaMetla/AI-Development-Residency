import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock the Supabase server client, routing each query by table name so one call to
// getDraftSkillForEdit (which reads the parent + three child tables) gets the right data per table.
// Every builder method returns the builder; maybeSingle() and awaiting the chain resolve to the
// table's configured { data, error }.
const resultByTable: Record<string, { data: unknown; error: unknown }> = {};

vi.mock('@/lib/data/supabase/server', () => {
  function makeBuilder(table: string): Record<string, unknown> {
    const result = () => Promise.resolve(resultByTable[table] ?? { data: null, error: null });
    const builder: Record<string, unknown> = {};
    for (const m of ['select', 'eq', 'order', 'limit']) {
      builder[m] = () => builder;
    }
    builder.maybeSingle = () => result();
    builder.single = () => result();
    builder.then = (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) =>
      result().then(resolve, reject);
    return builder;
  }
  return { createClient: () => Promise.resolve({ from: (t: string) => makeBuilder(t) }) };
});

import { getDraftSkillForEdit, listDraftSkills } from '@/lib/data/skills';

const parentRow = {
  id: 'd1',
  name: 'thank-you-note',
  description: 'Writes a thank-you.',
  version: '1.0.0',
  purpose: 'Thank a supporter.',
  instructions: 'Write a warm note.',
  grounding_rule: 'Only what the user provides.',
  done_criteria: 'Warm and sincere.',
  voice_length: null,
  must_never_happen: ['Invent an amount'],
  category_hints: ['communications'],
};

beforeEach(() => {
  for (const k of Object.keys(resultByTable)) delete resultByTable[k];
});

describe('getDraftSkillForEdit', () => {
  it('reassembles the full GovernedSkill from the parent and its three child tables', async () => {
    resultByTable.skill_definition = { data: parentRow, error: null };
    resultByTable.skill_input = {
      data: [{ input_key: 'about-the-supporter', label: 'Who are you thanking?', required: true }],
      error: null,
    };
    resultByTable.skill_file = {
      data: [{ filename: 'template.md', role: 'reference' }],
      error: null,
    };
    resultByTable.skill_section = { data: [{ title: 'What happened' }], error: null };

    const result = await getDraftSkillForEdit('d1');
    expect(result).not.toBeNull();
    expect(result!.id).toBe('d1');
    const skill = result!.skill;
    expect(skill.name).toBe('thank-you-note');
    expect(skill.inputs).toEqual([
      { key: 'about-the-supporter', label: 'Who are you thanking?', required: true },
    ]);
    expect(skill.bundle).toEqual([{ filename: 'template.md', role: 'reference' }]);
    expect(skill.requiredSections).toEqual(['What happened']);
    expect(skill.mustNeverHappen).toEqual(['Invent an amount']);
    // A null optional scalar becomes an empty string the form can edit, not undefined.
    expect(skill.voiceLength).toBe('');
  });

  it('returns null when there is no such draft', async () => {
    resultByTable.skill_definition = { data: null, error: null };
    expect(await getDraftSkillForEdit('missing')).toBeNull();
  });

  it('returns null (fail safe) on a parent read error', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    resultByTable.skill_definition = { data: null, error: { message: 'boom' } };
    expect(await getDraftSkillForEdit('d1')).toBeNull();
    spy.mockRestore();
  });

  it('returns null (fail safe) when a child read errors, rather than a partial Skill', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    resultByTable.skill_definition = { data: parentRow, error: null };
    resultByTable.skill_input = { data: null, error: { message: 'boom' } };
    resultByTable.skill_file = { data: [], error: null };
    resultByTable.skill_section = { data: [], error: null };
    expect(await getDraftSkillForEdit('d1')).toBeNull();
    spy.mockRestore();
  });
});

describe('listDraftSkills', () => {
  it('maps draft rows to summaries', async () => {
    resultByTable.skill_definition = {
      data: [{ id: 'd1', name: 'thank-you-note', description: 'Writes a thank-you.' }],
      error: null,
    };
    expect(await listDraftSkills()).toEqual([
      { id: 'd1', name: 'thank-you-note', description: 'Writes a thank-you.' },
    ]);
  });

  it('returns [] on a read error', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    resultByTable.skill_definition = { data: null, error: { message: 'boom' } };
    expect(await listDraftSkills()).toEqual([]);
    spy.mockRestore();
  });
});
