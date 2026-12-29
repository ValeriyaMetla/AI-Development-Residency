import type { CopilotAssessmentResult } from '@/lib/domain/copilot-pipeline';
import type { SignalInput } from '@/lib/domain/copilot';

/**
 * Co-Pilot chat — the thread state (ADR-0060 walking skeleton, Presentation layer).
 *
 * A pure, framework-free model of the conversation: an ordered list of governed-run TURNS plus an
 * in-flight flag. It holds NO business logic — every turn's verdict comes from the Domain pipeline
 * (`runCopilotAssessment` via the `copilotTurn` action); this reducer only records the turns the
 * conversation has produced and whether one is in flight. Keeping it pure keeps the "thread is the
 * memory" behaviour (prior turns always preserved) unit-testable without React.
 */

export type CopilotTurn = {
  /** Stable id assigned by the caller (e.g. crypto.randomUUID()) — the reducer never generates one. */
  id: string;
  /** What the user said to produce this turn: the described use (turn 1) or a refine instruction. */
  prompt: string;
  /** The signals that produced this turn's result — from the form (turn 1) or a refine's change. */
  signals: SignalInput;
  /** The governed run's result for this turn: a verdict/needs-review recommendation, or a blocked message. */
  result: CopilotAssessmentResult;
};

export type CopilotThread = {
  /** Every turn so far, oldest first — never dropped (recognition over recall; "the thread is the memory"). */
  turns: CopilotTurn[];
  /** True while a turn is in flight: the input is disabled and a "Checking…" state shows. */
  pending: boolean;
};

export const emptyThread: CopilotThread = { turns: [], pending: false };

export type CopilotThreadAction =
  | { type: 'turn_start' }
  | { type: 'turn_result'; turn: CopilotTurn }
  | { type: 'turn_failed' }
  | { type: 'reset' };

/**
 * Fold a thread action into the next state. Pure and total. `turn_result` appends (a blocked result
 * is still a real turn — it renders as a blocked turn); `turn_failed` only clears the in-flight flag
 * for an unexpected error, never discarding prior turns.
 */
export function copilotThreadReducer(
  state: CopilotThread,
  action: CopilotThreadAction,
): CopilotThread {
  switch (action.type) {
    case 'turn_start':
      return { ...state, pending: true };
    case 'turn_result':
      return { turns: [...state.turns, action.turn], pending: false };
    case 'turn_failed':
      return { ...state, pending: false };
    case 'reset':
      return emptyThread;
    default: {
      // Exhaustiveness guard: a new action type must be handled above.
      const _never: never = action;
      return _never;
    }
  }
}
