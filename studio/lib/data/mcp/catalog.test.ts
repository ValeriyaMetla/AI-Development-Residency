import { describe, it, expect, vi, beforeEach } from 'vitest';

/**
 * Unit tests for the per-org MCP tool catalog reader (ADR-0051 §1, Wave-2 Step 2a).
 *
 * The Supabase client is mocked at the Data-Source boundary (`@/lib/data/supabase/server`), so these
 * tests cover exactly this reader's job: querying only ACTIVE Skills, applying the own-org-wins dedup
 * over the RLS-ordered rows, mapping the row to the catalog entry, and failing SAFE (empty list) on a
 * read error or null data — never a partial or cross-contaminated catalog.
 */

const { fromMock, selectMock, eqMock, orderMock } = vi.hoisted(() => {
  const orderMock = vi.fn();
  const eqMock = vi.fn(() => ({ order: orderMock }));
  const selectMock = vi.fn(() => ({ eq: eqMock }));
  const fromMock = vi.fn(() => ({ select: selectMock }));
  return { fromMock, selectMock, eqMock, orderMock };
});

vi.mock('@/lib/data/supabase/server', () => ({
  createClient: vi.fn(async () => ({ from: fromMock })),
}));

import { listActiveSkills } from './catalog';

type Row = { key: string; name: string; description: string; org_id: string | null };

/** Stub what the awaited query chain resolves to for the next call. */
function resolveQuery(data: Row[] | null, error: { message: string } | null = null) {
  orderMock.mockResolvedValueOnce({ data, error });
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('listActiveSkills', () => {
  it('queries only ACTIVE skill_definition rows, own-org ordered before shared', async () => {
    resolveQuery([]);
    await listActiveSkills();

    expect(fromMock).toHaveBeenCalledWith('skill_definition');
    expect(selectMock).toHaveBeenCalledWith('key, name, description, org_id');
    expect(eqMock).toHaveBeenCalledWith('status', 'active');
    // nullsFirst:false puts shared (org_id IS NULL) rows LAST, so an org override comes first.
    expect(orderMock).toHaveBeenCalledWith('org_id', { ascending: true, nullsFirst: false });
  });

  it('maps rows to {key,name,description}, dropping org_id', async () => {
    resolveQuery([
      {
        key: 'draft_thank_you',
        name: 'draft-thank-you',
        description: 'Thank a donor.',
        org_id: null,
      },
    ]);
    const skills = await listActiveSkills();
    expect(skills).toEqual([
      { key: 'draft_thank_you', name: 'draft-thank-you', description: 'Thank a donor.' },
    ]);
  });

  it('lets an org override win over the shared Skill under the same key (first-per-key wins)', async () => {
    // The query orders own-org (non-null org_id) first, so that row is seen before the shared one.
    resolveQuery([
      {
        key: 'draft_thank_you',
        name: 'draft-thank-you',
        description: 'Org-tuned thank-you.',
        org_id: 'org-1',
      },
      {
        key: 'draft_thank_you',
        name: 'draft-thank-you',
        description: 'Shared default.',
        org_id: null,
      },
      { key: 'summarize', name: 'summarize', description: 'Shared summary.', org_id: null },
    ]);
    const skills = await listActiveSkills();

    expect(skills).toHaveLength(2);
    const thanks = skills.find((s) => s.key === 'draft_thank_you');
    expect(thanks?.description).toBe('Org-tuned thank-you.'); // the override, not the shared default
    expect(skills.map((s) => s.key)).toEqual(['draft_thank_you', 'summarize']);
  });

  it('returns an empty list on a read error (fail-safe: register no tools)', async () => {
    resolveQuery(null, { message: 'permission denied' });
    expect(await listActiveSkills()).toEqual([]);
  });

  it('returns an empty list when there are no rows', async () => {
    resolveQuery(null);
    expect(await listActiveSkills()).toEqual([]);
  });
});
