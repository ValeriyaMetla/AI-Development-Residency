import { describe, it, expect } from 'vitest';
import {
  copilotThreadReducer,
  emptyThread,
  type CopilotThread,
  type CopilotTurn,
} from '@/app/(app)/copilot/copilot-thread';
import type { CopilotAssessmentResult } from '@/lib/domain/copilot-pipeline';
import type { SignalInput } from '@/lib/domain/copilot';

const NONE = {
  bannedPurpose: false,
  judgesPerson: false,
  highStakesDomain: false,
  sensitiveData: false,
  outputLeavesOrg: false,
} as unknown as SignalInput;

// The reducer never inspects the result, so minimal fixtures are enough.
const verdictResult = {
  status: 'completed',
  assessmentId: 'a1',
  recommendation: {} as never,
  piiNotice: null,
} as CopilotAssessmentResult;
const blockedResult = { status: 'blocked', message: 'nope' } as CopilotAssessmentResult;

const turn = (id: string, over: Partial<CopilotTurn> = {}): CopilotTurn => ({
  id,
  prompt: 'use AI for X',
  signals: NONE,
  result: verdictResult,
  ...over,
});

describe('copilotThreadReducer — the Co-Pilot chat thread (ADR-0060 skeleton)', () => {
  it('the empty thread has no turns and is not pending', () => {
    expect(emptyThread).toEqual({ turns: [], pending: false });
  });

  it('turn_start sets pending without adding a turn', () => {
    const s = copilotThreadReducer(emptyThread, { type: 'turn_start' });
    expect(s.pending).toBe(true);
    expect(s.turns).toEqual([]);
  });

  it('turn_result appends the turn and clears pending', () => {
    const started = copilotThreadReducer(emptyThread, { type: 'turn_start' });
    const s = copilotThreadReducer(started, { type: 'turn_result', turn: turn('t1') });
    expect(s.pending).toBe(false);
    expect(s.turns.map((t) => t.id)).toEqual(['t1']);
  });

  it('prior turns are preserved in order across turns (the thread is the memory)', () => {
    let s: CopilotThread = emptyThread;
    for (const id of ['t1', 't2', 't3']) {
      s = copilotThreadReducer(s, { type: 'turn_start' });
      s = copilotThreadReducer(s, { type: 'turn_result', turn: turn(id) });
    }
    expect(s.turns.map((t) => t.id)).toEqual(['t1', 't2', 't3']);
    expect(s.pending).toBe(false);
  });

  it('a blocked result is still recorded as a turn (not dropped)', () => {
    const s = copilotThreadReducer(emptyThread, {
      type: 'turn_result',
      turn: turn('t1', { result: blockedResult }),
    });
    expect(s.turns).toHaveLength(1);
    expect(s.turns[0].result.status).toBe('blocked');
  });

  it('turn_failed clears pending but keeps every prior turn', () => {
    const withTurn = copilotThreadReducer(emptyThread, {
      type: 'turn_result',
      turn: turn('t1'),
    });
    const started = copilotThreadReducer(withTurn, { type: 'turn_start' });
    const s = copilotThreadReducer(started, { type: 'turn_failed' });
    expect(s.pending).toBe(false);
    expect(s.turns.map((t) => t.id)).toEqual(['t1']);
  });

  it('reset returns the empty thread', () => {
    const withTurn = copilotThreadReducer(emptyThread, {
      type: 'turn_result',
      turn: turn('t1'),
    });
    expect(copilotThreadReducer(withTurn, { type: 'reset' })).toEqual(emptyThread);
  });

  it('does not mutate the input state', () => {
    const before = copilotThreadReducer(emptyThread, { type: 'turn_result', turn: turn('t1') });
    const snapshot = before.turns.slice();
    copilotThreadReducer(before, { type: 'turn_result', turn: turn('t2') });
    expect(before.turns).toEqual(snapshot);
  });
});
