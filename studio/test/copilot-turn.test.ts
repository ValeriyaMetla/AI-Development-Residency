import { describe, it, expect, vi, beforeEach } from 'vitest';

/**
 * copilotTurn (ADR-0060) is the single governed-turn contract behind the Co-Pilot: verify session +
 * org → validate untrusted input → claim ONE rate-limit request (only after the input checks, before
 * any Claude call) → run the Domain pipeline. It returns the result PLUS the normalized signals that
 * produced it, so the chat thread records what each turn was based on. These tests pin the contract
 * (the rate-limit gate itself is also covered in ai-actions-rate-limit.test.ts via assessUse).
 */

vi.mock('@/lib/data/supabase/server', () => ({ getCurrentUser: vi.fn() }));
vi.mock('@/lib/data/runs', () => ({ getMyOrgId: vi.fn() }));
vi.mock('@/lib/data/rate-limit', () => ({ claimAiRequest: vi.fn() }));
vi.mock('@/lib/domain/copilot-pipeline', () => ({ runCopilotAssessment: vi.fn() }));

import { getCurrentUser } from '@/lib/data/supabase/server';
import { getMyOrgId } from '@/lib/data/runs';
import { claimAiRequest } from '@/lib/data/rate-limit';
import { runCopilotAssessment } from '@/lib/domain/copilot-pipeline';
import { RATE_LIMIT_MESSAGES } from '@/lib/domain/rate-limit';
import { copilotTurn } from '@/app/(app)/copilot/actions';

const DONE = { status: 'completed', assessmentId: 'a1', recommendation: {} } as never;
const ALL_FALSE = {
  bannedPurpose: false,
  judgesPerson: false,
  highStakesDomain: false,
  sensitiveData: false,
  outputLeavesOrg: false,
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getCurrentUser).mockResolvedValue({ id: 'user1' } as never);
  vi.mocked(getMyOrgId).mockResolvedValue('org1');
  vi.mocked(claimAiRequest).mockResolvedValue('ok');
  vi.mocked(runCopilotAssessment).mockResolvedValue(DONE);
});

describe('copilotTurn — the governed-turn contract', () => {
  it('returns the pipeline result together with the normalized signals', async () => {
    const res = await copilotTurn({
      userInput: 'Summarise our newsletter',
      signals: {},
      noneApply: true,
    });
    expect(res.result).toBe(DONE);
    expect(res.signals).toEqual(ALL_FALSE);
  });

  it('normalizes a partial/loose signal map to all five boolean keys', async () => {
    const res = await copilotTurn({
      userInput: 'Score volunteers',
      signals: { judgesPerson: true, sensitiveData: undefined } as never,
    });
    expect(res.signals).toEqual({ ...ALL_FALSE, judgesPerson: true });
  });

  it('passes the trimmed input, normalized signals, user and org to the pipeline', async () => {
    await copilotTurn({ userInput: '  draft a note  ', signals: { outputLeavesOrg: true } });
    expect(runCopilotAssessment).toHaveBeenCalledWith({
      userInput: 'draft a note',
      signals: { ...ALL_FALSE, outputLeavesOrg: true },
      userId: 'user1',
      orgId: 'org1',
    });
  });

  it('blocks when signed out — with signals echoed, no request claimed, no pipeline call', async () => {
    vi.mocked(getCurrentUser).mockResolvedValue(null as never);
    const res = await copilotTurn({ userInput: 'x', signals: { bannedPurpose: true } });
    expect(res.result).toEqual({ status: 'blocked', message: 'You must be signed in.' });
    expect(res.signals).toEqual({ ...ALL_FALSE, bannedPurpose: true });
    expect(claimAiRequest).not.toHaveBeenCalled();
    expect(runCopilotAssessment).not.toHaveBeenCalled();
  });

  it('blocks when the account has no org', async () => {
    vi.mocked(getMyOrgId).mockResolvedValue(null);
    const res = await copilotTurn({ userInput: 'x', signals: {}, noneApply: true });
    expect(res.result.status).toBe('blocked');
    expect(claimAiRequest).not.toHaveBeenCalled();
  });

  it('does not claim a request on empty, over-long, or unconfirmed input', async () => {
    await copilotTurn({ userInput: '   ', signals: {}, noneApply: true });
    await copilotTurn({ userInput: 'x'.repeat(2001), signals: {}, noneApply: true });
    await copilotTurn({ userInput: 'A real use', signals: {} }); // "none apply" not confirmed
    expect(claimAiRequest).not.toHaveBeenCalled();
    expect(runCopilotAssessment).not.toHaveBeenCalled();
  });

  it('blocks on a rate-limit refusal without calling the pipeline', async () => {
    vi.mocked(claimAiRequest).mockResolvedValue('user_day');
    const res = await copilotTurn({ userInput: 'x', signals: {}, noneApply: true });
    expect(res.result).toEqual({ status: 'blocked', message: RATE_LIMIT_MESSAGES.user_day });
    expect(runCopilotAssessment).not.toHaveBeenCalled();
  });

  it('fails closed when the limit cannot be checked', async () => {
    vi.mocked(claimAiRequest).mockResolvedValue(null);
    const res = await copilotTurn({ userInput: 'x', signals: {}, noneApply: true });
    expect(res.result).toEqual({ status: 'blocked', message: RATE_LIMIT_MESSAGES.unavailable });
    expect(runCopilotAssessment).not.toHaveBeenCalled();
  });
});
