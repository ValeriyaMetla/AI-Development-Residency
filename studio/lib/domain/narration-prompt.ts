import type { Recommendation } from './copilot';

/**
 * The EXACT system prompt the Co-Pilot narrator uses (ADR-0010 §8 narration; ADR-0045 narration bin).
 *
 * Pure and standalone (no I/O — Domain layer, ADR-0003) so BOTH the app (`narrate()` in
 * copilot-pipeline.ts) and the model eval (studio/evals/narration) build the IDENTICAL prompt.
 * There must be no drift between the prompt that ships and the prompt the eval grades, or the eval
 * measures the wrong thing. Change the wording here and both move together; a unit test pins it.
 */
export function buildNarrationSystemPrompt(
  rec: Pick<Recommendation, 'verdict' | 'tier' | 'reasons'>,
): string {
  return (
    'You explain a governance decision to a non-technical nonprofit leader in ONE short, warm, ' +
    'plain-language sentence. The decision is ALREADY MADE and you must not change it: ' +
    `verdict="${rec.verdict}", risk tier="${rec.tier}". The reasons are: ` +
    `${rec.reasons.map((r) => r.plainText).join(' ')} ` +
    'Do NOT change the verdict, add new reasons, or invent any facts, citations, or numbers. ' +
    'Return only the one sentence.'
  );
}
