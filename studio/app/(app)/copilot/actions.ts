'use server';

import { getCurrentUser } from '@/lib/data/supabase/server';
import { getMyOrgId } from '@/lib/data/runs';
import { claimAiRequest } from '@/lib/data/rate-limit';
import { runCopilotAssessment, type CopilotAssessmentResult } from '@/lib/domain/copilot-pipeline';
import { rateLimitDecision } from '@/lib/domain/rate-limit';
import {
  missingNoneApplyConfirmation,
  type SignalInput,
  type SignalKey,
} from '@/lib/domain/copilot';

/**
 * Service layer (ADR-0003): the front door for the Governance Co-Pilot. Verifies the session + org
 * and validates the untrusted input (secure-coding A04), claims one rate-limit request (ADR-0030),
 * then hands off to the Domain pipeline. No business logic here — the tiering lives in
 * lib/domain/copilot.ts.
 *
 * `copilotTurn` runs ONE governed turn (ADR-0060): the single contract both the conversational
 * surface and the legacy single-shot form go through. `assessUse` is the thin form-facing wrapper.
 */

const SIGNAL_KEYS: SignalKey[] = [
  'bannedPurpose',
  'judgesPerson',
  'highStakesDomain',
  'sensitiveData',
  'outputLeavesOrg',
];

/** Coerce the untrusted signal map into a full SignalInput — every key present, every value a boolean. */
function normalizeSignals(raw: Partial<Record<SignalKey, boolean>>): SignalInput {
  const signals = {} as SignalInput;
  for (const key of SIGNAL_KEYS) signals[key] = raw[key] === true;
  return signals;
}

export type CopilotTurnInput = {
  userInput: string;
  signals: Partial<Record<SignalKey, boolean>>;
  /** The Leader ticked "none of these apply" (required when no risk box is ticked). */
  noneApply?: boolean;
};

/** Backwards-compatible alias for the existing single-shot form input. */
export type AssessInput = CopilotTurnInput;

export type CopilotTurnResponse = {
  /** The normalized signals (all five keys) that produced this turn — echoed so the thread records what drove the verdict. */
  signals: SignalInput;
  /** The governed run's result: a verdict/needs-review recommendation, or a blocked message. */
  result: CopilotAssessmentResult;
};

/**
 * Run ONE governed Co-Pilot turn. `input` is untrusted and fully validated here; a request is only
 * claimed after the input checks pass and before any Claude call, so invalid input and refusals make
 * no Claude call (fails closed). Returns the result together with the normalized signals that
 * produced it, so the chat thread can record what each turn was based on.
 */
export async function copilotTurn(input: CopilotTurnInput): Promise<CopilotTurnResponse> {
  const signals = normalizeSignals(input?.signals ?? {});
  const blocked = (message: string): CopilotTurnResponse => ({
    signals,
    result: { status: 'blocked', message },
  });

  const user = await getCurrentUser();
  if (!user) return blocked('You must be signed in.');

  const orgId = await getMyOrgId();
  if (!orgId) return blocked('No organization found for your account.');

  const userInput = typeof input?.userInput === 'string' ? input.userInput.trim() : '';
  if (!userInput) return blocked('Please describe the use you want advice on.');
  if (userInput.length > 2000) {
    return blocked('Please keep the description under 2000 characters.');
  }

  // Enforced here, not only in the form: a skipped form must never come back as "Go ahead".
  if (missingNoneApplyConfirmation(signals, input?.noneApply)) {
    return blocked('Please tick any question that applies, or confirm that none of them apply.');
  }

  // Rate limit (ADR-0030): claim one request AFTER the input checks (invalid input never uses one
  // up) and BEFORE the pipeline, so a refused request makes no Claude call. Fails closed.
  const limit = rateLimitDecision(await claimAiRequest('copilot'));
  if (!limit.allowed) return blocked(limit.message);

  const result = await runCopilotAssessment({ userInput, signals, userId: user.id, orgId });
  return { signals, result };
}

/**
 * Assess a described AI use (the single-shot Co-Pilot form). One governed turn; returns just the
 * assessment result. The conversational surface (ADR-0060) calls `copilotTurn` directly.
 */
export async function assessUse(input: AssessInput): Promise<CopilotAssessmentResult> {
  return (await copilotTurn(input)).result;
}
