import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { GovernedSkill } from '@/lib/domain/skill-format';

// Mock the Supabase server client: record the rpc call and resolve to whatever mockResult() returns.
const mockResult = vi.fn();
const calls: [string, unknown[]][] = [];

vi.mock('@/lib/data/supabase/server', () => {
  const rpc = (...args: unknown[]) => {
    calls.push(['rpc', args]);
    return Promise.resolve(mockResult());
  };
  return { createClient: () => Promise.resolve({ rpc }) };
});

import { saveSkillDefinition } from '@/lib/data/skills';

function skill(overrides: Partial<GovernedSkill> = {}): GovernedSkill {
  return {
    name: 'thank-you-note',
    description: 'd',
    version: '1.0.0',
    bundle: [],
    purpose: 'p',
    instructions: 'i',
    inputs: [],
    groundingRule: 'g',
    doneCriteria: 'c',
    requiredSections: [],
    voiceLength: '',
    mustNeverHappen: [],
    categoryHints: [],
    ...overrides,
  };
}

beforeEach(() => {
  calls.length = 0;
  mockResult.mockReset();
});

describe('saveSkillDefinition', () => {
  it('creates: calls save_skill_definition with the kebab name as key and a null id, returns the id', async () => {
    mockResult.mockReturnValue({ data: 'new-id', error: null });
    const id = await saveSkillDefinition(skill());
    expect(id).toBe('new-id');

    const rpcCall = calls.find(([m]) => m === 'rpc');
    expect(rpcCall).toBeDefined();
    const [, args] = rpcCall!;
    expect(args[0]).toBe('save_skill_definition');
    const params = args[1] as { p_skill: { key: string; name: string }; p_id: string | null };
    expect(params.p_skill.key).toBe('thank-you-note');
    expect(params.p_skill.name).toBe('thank-you-note');
    expect(params.p_id).toBeNull();
  });

  it('replaces: passes the draft id through as p_id', async () => {
    mockResult.mockReturnValue({ data: 'draft-1', error: null });
    await saveSkillDefinition(skill(), 'draft-1');
    const [, args] = calls.find(([m]) => m === 'rpc')!;
    const params = args[1] as { p_id: string | null };
    expect(params.p_id).toBe('draft-1');
  });

  it('returns null (fail safe) and logs on a database error', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    mockResult.mockReturnValue({ data: null, error: { message: 'boom' } });
    const id = await saveSkillDefinition(skill());
    expect(id).toBeNull();
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });
});
