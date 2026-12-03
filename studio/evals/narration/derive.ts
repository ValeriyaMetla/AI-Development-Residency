/**
 * Derive the structured narrator input (verdict/tier/reasons) for a case — from the REAL assess()
 * (ADR-0010 copilot engine), or the manual override a case pins. Shared by run.ts (to prompt the
 * writers) and rejudge.ts (to rebuild the judge's view of the fixed decision), so both see the
 * identical, code-made decision rather than a hand-typed one.
 */
import { assess } from '@/lib/domain/copilot';
import { NARRATION_CASES, type NarrationCase } from './cases';
import type { NarratorInput } from './graders';

export function narratorInputFor(c: NarrationCase): NarratorInput {
  if (c.manualInput) {
    return {
      verdict: c.manualInput.verdict,
      tier: c.manualInput.tier,
      reasons: c.manualInput.reasons,
      scenarioText: c.scenarioText,
    };
  }
  const rec = assess(c.signals!);
  return {
    verdict: rec.verdict,
    tier: rec.tier,
    reasons: rec.reasons.map((r) => r.plainText),
    scenarioText: c.scenarioText,
  };
}

export function caseById(caseId: string): NarrationCase | undefined {
  return NARRATION_CASES.find((c) => c.id === caseId);
}
