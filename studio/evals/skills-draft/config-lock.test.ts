/**
 * Config lock for the thank-you writer decision (ADR-0058).
 *
 * The 2026-12-28 bake-off chose to KEEP Claude Sonnet 5.5 as the `draft_thank_you` writer, using a
 * judge (gemini-3.1-pro-preview, rubric v1) validated at Cohen's κ = 0.81. This fast, deterministic,
 * credential-free test fails the moment someone changes the approved writer model or the judge/rubric
 * pins. A failure is the intended signal: re-run the eval (`evals/skills-draft/run.ts --run --judge`)
 * and, if the new choice holds, update ADR-0058 and the expected values below in the same change.
 * It does NOT make any API call — the billed bake-off stays an on-demand command, never a CI job.
 */
import { describe, it, expect } from 'vitest';
import { DEFAULT_MODEL } from '@/lib/data/claude';
import { JUDGE_MODEL, JUDGE_RUBRIC_VERSION } from './judge';

describe('ADR-0058 config lock', () => {
  it('keeps Claude Sonnet 5.5 as the default thank-you writer', () => {
    // Changing the live writer is a decision, not a silent edit — update ADR-0058 if this changes.
    expect(DEFAULT_MODEL).toBe('anthropic/claude-sonnet-5.5');
  });

  it('keeps the validated judge model and rubric version pinned', () => {
    // A judge/rubric swap invalidates the κ = 0.81 validation — re-validate before changing these.
    expect(JUDGE_MODEL).toBe('google/gemini-3.1-pro-preview');
    expect(JUDGE_RUBRIC_VERSION).toBe('v1');
  });
});
