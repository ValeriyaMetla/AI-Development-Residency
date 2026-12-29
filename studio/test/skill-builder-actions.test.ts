import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { GovernedSkill } from '@/lib/domain/skill-format';

vi.mock('@/lib/data/supabase/server', () => ({ getCurrentUser: vi.fn() }));
vi.mock('@/lib/data/skills', () => ({ saveSkillDefinition: vi.fn() }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

import { getCurrentUser } from '@/lib/data/supabase/server';
import { saveSkillDefinition } from '@/lib/data/skills';
import { revalidatePath } from 'next/cache';
import { saveSkillDraft } from '@/app/(app)/skills/builder-actions';

function completeSkill(overrides: Partial<GovernedSkill> = {}): GovernedSkill {
  return {
    name: 'thank-you-note',
    description: 'Writes a note.',
    version: '1.0.0',
    bundle: [],
    purpose: 'Thank a supporter.',
    instructions: 'Write a warm note.',
    inputs: [],
    groundingRule: 'Only what the user provides.',
    doneCriteria: 'Warm and sincere.',
    requiredSections: [],
    voiceLength: '',
    mustNeverHappen: [],
    categoryHints: [],
    ...overrides,
  };
}

beforeEach(() => {
  vi.mocked(getCurrentUser).mockReset();
  vi.mocked(saveSkillDefinition).mockReset();
  vi.mocked(revalidatePath).mockReset();
});

describe('saveSkillDraft', () => {
  it('blocks when not signed in and never writes', async () => {
    vi.mocked(getCurrentUser).mockResolvedValue(null as never);
    const r = await saveSkillDraft(completeSkill());
    expect(r.status).toBe('blocked');
    expect(saveSkillDefinition).not.toHaveBeenCalled();
  });

  it('rejects an incomplete Skill server-side and never writes', async () => {
    vi.mocked(getCurrentUser).mockResolvedValue({ id: 'u1' } as never);
    const r = await saveSkillDraft(completeSkill({ instructions: '' }));
    expect(r.status).toBe('invalid');
    if (r.status === 'invalid') {
      expect(r.problems.some((p) => p.field === 'instructions')).toBe(true);
    }
    expect(saveSkillDefinition).not.toHaveBeenCalled();
  });

  it('saves a valid Skill, revalidates, and returns the id', async () => {
    vi.mocked(getCurrentUser).mockResolvedValue({ id: 'u1' } as never);
    vi.mocked(saveSkillDefinition).mockResolvedValue('new-id');
    const r = await saveSkillDraft(completeSkill());
    expect(r).toEqual({ status: 'saved', id: 'new-id' });
    expect(saveSkillDefinition).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'thank-you-note' }),
      undefined,
    );
    expect(revalidatePath).toHaveBeenCalledWith('/skills');
  });

  it('passes a draft id through when editing', async () => {
    vi.mocked(getCurrentUser).mockResolvedValue({ id: 'u1' } as never);
    vi.mocked(saveSkillDefinition).mockResolvedValue('draft-1');
    await saveSkillDraft(completeSkill(), 'draft-1');
    expect(saveSkillDefinition).toHaveBeenCalledWith(expect.anything(), 'draft-1');
  });

  it('surfaces a write failure as blocked, with no revalidate and no silent success', async () => {
    vi.mocked(getCurrentUser).mockResolvedValue({ id: 'u1' } as never);
    vi.mocked(saveSkillDefinition).mockResolvedValue(null);
    const r = await saveSkillDraft(completeSkill());
    expect(r.status).toBe('blocked');
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
