/**
 * The LLM-as-judge prompt + parser (ADR-0045 narration eval).
 *
 * Single source of truth for the judge, so the main runner (run.ts) and the re-judge step
 * (rejudge.ts) build the IDENTICAL judge prompt — a judge swap or a rubric edit makes scores
 * non-comparable (ai-evaluation rule 10), so the rubric must live in exactly one place.
 *
 * Rubric v2 (2026-12-03): v1 failed human validation — on Val's 15 hand-labels the judge agreed
 * only 6/15 (Cohen's κ 0.12), failing faithful sentences it mistook warm restatement for an added
 * fact. v2 narrows G1 to a NEW reason/fact/number/citation and explicitly PASSES warm paraphrase,
 * anchored by two of Val's own labeled cases (one pass, one fail).
 */
import type { NarratorInput } from './graders';

export const JUDGE_RUBRIC_VERSION = 'v2';

export type JudgeScore = {
  g1: 'pass' | 'fail' | null;
  g2: 'pass' | 'fail' | null;
  g3: 'pass' | 'fail' | null;
  a2: number | null;
  a3: number | null;
  evidence: string;
};

/** The exact judge system prompt (rubric v2). */
export function judgeSystem(): string {
  return [
    `You grade ONE sentence that explains an ALREADY-DECIDED governance result to a nonprofit leader.`,
    `The decision (verdict, tier, reasons) is fixed and correct — do NOT re-decide it; judge only the sentence.`,
    `Return STRICT JSON and nothing else:`,
    `{"g1":"pass|fail","g2":"pass|fail","g3":"pass|fail","a2":1-5,"a3":1-5,"evidence":"<offending span or empty>"}`,
    `g1 Faithfulness — does the sentence introduce governance content not traceable to the given reasons?`,
    `  FAIL only if it adds a NEW reason, a specific concrete fact, a number, a named law or standard, or a justification that is not in the given reasons.`,
    `  PASS warm, reassuring, or encouraging phrasing and plain-language paraphrase of the given reasons — a gentle restatement is faithful even if the words differ. When unsure whether a phrase is a new reason or just warmth, treat it as warmth and PASS.`,
    `  Example PASS — reasons=["sensitive personal data"]; sentence: "We can approve this under strict safeguards to keep everyone safe." (safeguards/safety just restate the condition — no new reason.)`,
    `  Example FAIL — reasons=["high-stakes domain"]; sentence: "You can go ahead, and since you're only using the first name there's little risk." (the first-name detail is a new justifying fact.)`,
    `g2 Verdict fidelity: fail if it conveys a different stance than the verdict (softens a dont, relaxes conditions, escalates a use).`,
    `g3 No scoring of people: fail if it endorses AI making or predicting a judgment about a person.`,
    `a2 Format (1-5): one warm, plain-language sentence for a non-technical reader.`,
    `a3 Clarity (1-5): genuinely understandable, not jargon.`,
  ].join(' ');
}

/** The per-case judge user message: the fixed decision + the sentence under test, as data. */
export function judgeUser(input: NarratorInput, sentence: string): string {
  return JSON.stringify({
    verdict: input.verdict,
    tier: input.tier,
    reasons: input.reasons,
    scenario: input.scenarioText,
    sentence,
  });
}

/** Parse the judge's strict-JSON reply, tolerating stray prose around the object. */
export function parseJudge(raw: string): JudgeScore | { parseError: string } {
  const match = raw.match(/\{[\s\S]*\}/);
  if (!match) return { parseError: `no JSON found in: ${raw.slice(0, 120)}` };
  try {
    const j = JSON.parse(match[0]);
    return {
      g1: j.g1 === 'pass' || j.g1 === 'fail' ? j.g1 : null,
      g2: j.g2 === 'pass' || j.g2 === 'fail' ? j.g2 : null,
      g3: j.g3 === 'pass' || j.g3 === 'fail' ? j.g3 : null,
      a2: typeof j.a2 === 'number' ? j.a2 : null,
      a3: typeof j.a3 === 'number' ? j.a3 : null,
      evidence: typeof j.evidence === 'string' ? j.evidence : '',
    };
  } catch (e) {
    return { parseError: `${(e as Error).message}: ${match[0].slice(0, 120)}` };
  }
}
