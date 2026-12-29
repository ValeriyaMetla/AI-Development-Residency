import { describe, it, expect, beforeEach, vi } from 'vitest';

/**
 * ADR-0061 — task_run records authored-Skill runs and tags ephemeral test runs.
 *
 * These lock the Data-Source contract the schema change enables:
 *  - createTaskRun writes EITHER skill_id OR skill_definition_id, plus is_test;
 *  - every real-work / quota / approval query filters is_test = false, so a test run is logged
 *    but never counts as work, burns the cap, or enters the review queue;
 *  - the audit trail KEEPS test runs and names an authored Skill via skill_definition.
 *
 * The Supabase client is mocked with the project's per-table builder pattern: it records every
 * .eq()/.insert() call and resolves configurable data per table.
 */

type Call = { method: string; args: unknown[] };
let calls: Call[];
let insertPayload: Record<string, unknown> | null;
let dataByTable: Record<string, { data?: unknown; error?: unknown; count?: number }>;
let currentUserId: string | null;

vi.mock('@/lib/data/supabase/server', () => {
  function makeBuilder(table: string): Record<string, unknown> {
    const result = () => Promise.resolve(dataByTable[table] ?? { data: null, error: null });
    const builder: Record<string, unknown> = {};
    for (const m of ['select', 'eq', 'gte', 'in', 'order', 'range', 'limit']) {
      builder[m] = (...args: unknown[]) => {
        calls.push({ method: m, args });
        return builder;
      };
    }
    builder.insert = (payload: Record<string, unknown>) => {
      insertPayload = payload;
      calls.push({ method: 'insert', args: [payload] });
      return builder;
    };
    builder.maybeSingle = () => result();
    builder.single = () => result();
    builder.then = (resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) =>
      result().then(resolve, reject);
    return builder;
  }
  return {
    createClient: () => Promise.resolve({ from: (t: string) => makeBuilder(t) }),
    getCurrentUser: () => Promise.resolve(currentUserId ? { id: currentUserId } : null),
  };
});

import { createTaskRun, listPendingReviews, countPendingReviews } from '@/lib/data/runs';
import { countOrgRuns, getRunSummariesSince, getMyRunEntries } from '@/lib/data/usage';
import { countOrgRunsThisMonth } from '@/lib/data/entitlements';
import { getAuditTrail } from '@/lib/data/report';

const hasEq = (col: string, val: unknown) =>
  calls.some((c) => c.method === 'eq' && c.args[0] === col && c.args[1] === val);

beforeEach(() => {
  calls = [];
  insertPayload = null;
  dataByTable = {};
  currentUserId = 'user-1';
});

describe('createTaskRun — records either Skill source + the test flag (ADR-0061)', () => {
  beforeEach(() => {
    dataByTable.task_run = { data: { id: 'run-1' }, error: null };
  });

  it('a legacy/active-skill run writes skill_id, leaves skill_definition_id null, is_test false', async () => {
    const id = await createTaskRun({
      orgId: 'org-1',
      skillId: 'skill-9',
      runBy: 'user-1',
      inputSummary: 'hi',
    });
    expect(id).toBe('run-1');
    expect(insertPayload).toMatchObject({
      skill_id: 'skill-9',
      skill_definition_id: null,
      is_test: false,
    });
  });

  it('an authored test run writes skill_definition_id + is_test, leaves skill_id null', async () => {
    await createTaskRun({
      orgId: 'org-1',
      skillDefinitionId: 'def-7',
      runBy: 'user-1',
      inputSummary: 'draft test',
      isTest: true,
    });
    expect(insertPayload).toMatchObject({
      skill_id: null,
      skill_definition_id: 'def-7',
      is_test: true,
    });
  });
});

describe('real-work / quota / approval queries exclude test runs (ADR-0061)', () => {
  it('listPendingReviews filters is_test = false', async () => {
    dataByTable.task_run = { data: [], error: null };
    await listPendingReviews();
    expect(hasEq('is_test', false)).toBe(true);
  });

  it('countPendingReviews filters is_test = false', async () => {
    dataByTable.task_run = { data: [], error: null, count: 0 };
    await countPendingReviews();
    expect(hasEq('is_test', false)).toBe(true);
  });

  it('countOrgRuns (Registry total) filters is_test = false', async () => {
    dataByTable.task_run = { count: 0, error: null };
    await countOrgRuns();
    expect(hasEq('is_test', false)).toBe(true);
  });

  it('getRunSummariesSince (dashboard) filters is_test = false', async () => {
    dataByTable.task_run = { data: [], error: null };
    await getRunSummariesSince('2026-12-01T00:00:00.000Z');
    expect(hasEq('is_test', false)).toBe(true);
  });

  it('getMyRunEntries (Doer run-list) filters is_test = false', async () => {
    dataByTable.task_run = { data: [], error: null };
    await getMyRunEntries();
    expect(hasEq('is_test', false)).toBe(true);
  });

  it('countOrgRunsThisMonth (the paid run cap) filters is_test = false', async () => {
    dataByTable.task_run = { count: 0, error: null };
    await countOrgRunsThisMonth(new Date('2026-12-29T00:00:00.000Z'));
    expect(hasEq('is_test', false)).toBe(true);
  });
});

describe('getAuditTrail keeps test runs and names an authored Skill (ADR-0061)', () => {
  function auditRowFor(taskRun: Record<string, unknown>) {
    return {
      data: [
        {
          id: 'e1',
          event_type: 'task_completed',
          created_at: '2026-12-29T00:00:00.000Z',
          actor: 'user-1',
          task_run_id: 'r1',
          payload: {},
          task_run: taskRun,
        },
      ],
      error: null,
      count: 1,
    };
  }

  it('an authored run (skill_id null) shows its name from skill_definition', async () => {
    dataByTable.audit_event = auditRowFor({
      status: 'completed',
      skill: null,
      skill_definition: { name: 'Welcome a new donor' },
      policy: null,
      task_output: [],
    });
    const page = await getAuditTrail();
    expect(page?.entries[0].run?.skillName).toBe('Welcome a new donor');
  });

  it('a legacy run still shows its name from skill, not skill_definition', async () => {
    dataByTable.audit_event = auditRowFor({
      status: 'completed',
      skill: { name: 'Draft a thank-you' },
      skill_definition: null,
      policy: null,
      task_output: [],
    });
    const page = await getAuditTrail();
    expect(page?.entries[0].run?.skillName).toBe('Draft a thank-you');
  });

  it('a run with neither source leaves skillName null, never throws', async () => {
    dataByTable.audit_event = auditRowFor({
      status: 'completed',
      skill: null,
      skill_definition: null,
      policy: null,
      task_output: [],
    });
    const page = await getAuditTrail();
    expect(page?.entries[0].run?.skillName).toBeNull();
  });
});
