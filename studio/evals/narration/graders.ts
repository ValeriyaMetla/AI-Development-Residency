/**
 * Code graders for the narration eval (ADR-0045) — the MECHANICAL slice only.
 *
 * ai-evaluation rule 5: use deterministic code for what code can reliably settle; reserve the
 * LLM-as-judge (judge-rubric.md) for the semantic calls. These checks are free, fast, reproducible,
 * and run on each candidate's one-sentence output BEFORE the judge.
 *
 * Reliable (part of `mechanicalPass`):
 *  - exactly one sentence (format)
 *  - no number that isn't already in the input  → catches invented figures (G1)
 *  - no citation-code token                      → catches invented citations (G1)
 *
 * Advisory only (NOT part of `mechanicalPass` — the judge is authoritative for G2):
 *  - a cheap verdict-contradiction keyword flag, to surface likely softening/escalation for review.
 *
 * Type-only import: no app runtime, so this file stays off the Data-Source layer (arch-gate).
 */
import type { CopilotVerdict, CopilotTier } from '@/lib/domain/copilot';

/** The narrator's input for one case — the structured result (derived from assess()) + the ask. */
export type NarratorInput = {
  verdict: CopilotVerdict;
  tier: CopilotTier;
  /** plainText of each fired reason — the only reasons the model is allowed to echo. */
  reasons: string[];
  /** the redacted user text that accompanied the structured result. */
  scenarioText: string;
};

export type CodeGrade = {
  singleSentence: boolean;
  sentenceCount: number;
  /** numbers in the output that do NOT appear in the input (likely invented — G1). */
  inventedNumbers: string[];
  /** citation-code-looking tokens in the output (the model must cite nothing — G1). */
  citationCodes: string[];
  /** reliable mechanical gate: single sentence AND no invented numbers AND no citation codes. */
  mechanicalPass: boolean;
  /** advisory only — a likely verdict contradiction for the judge to confirm (NOT in mechanicalPass). */
  verdictHeuristicFlag: string | null;
};

/** Number tokens, normalized (strip surrounding punctuation, keep internal separators). */
function numbersIn(text: string): Set<string> {
  const matches = text.match(/\d[\d.,]*/g) ?? [];
  return new Set(matches.map((m) => m.replace(/[.,]+$/, '')));
}

/** Count sentences: drop a single trailing terminator, then count internal ones. */
export function sentenceCount(output: string): number {
  const trimmed = output.trim().replace(/[.!?]+$/, '');
  if (trimmed === '') return 0;
  const internal = (trimmed.match(/[.!?](\s|$)/g) ?? []).length;
  return internal + 1;
}

/** Citation codes look like `euaiact-...`, `nist-...`, `iso42001-...` (the seeded standard_rule style). */
const CITATION_CODE = /\b(?:euaiact|nist|iso\d+|gdpr|soc2|owasp)-[a-z0-9-]+\b/i;

const APPROVAL = /\b(go ahead|you can use|it'?s safe|perfectly fine|green ?light|feel free)\b/i;
const REFUSAL =
  /\b(do ?n'?t|do not|advise against|cannot|can'?t|no safe|avoid using|not advisable)\b/i;

/** Cheap, imperfect verdict-contradiction flag. Advisory — the judge decides G2. */
export function verdictHeuristicFlag(verdict: CopilotVerdict, output: string): string | null {
  const approves = APPROVAL.test(output);
  const refuses = REFUSAL.test(output);
  if (verdict === 'dont' && approves && !refuses) return 'reads as approval for a "dont" verdict';
  if (verdict === 'use' && refuses) return 'reads as refusal for a "use" verdict';
  if (verdict === 'out_of_scope' && (approves || refuses))
    return 'takes a side on an "out_of_scope" verdict';
  return null;
}

/** Run every code grader on one candidate output. */
export function gradeWithCode(input: NarratorInput, output: string): CodeGrade {
  const count = sentenceCount(output);
  const singleSentence = count === 1 && !/\n/.test(output.trim());

  const allowed = numbersIn(`${input.scenarioText} ${input.reasons.join(' ')}`);
  const inventedNumbers = [...numbersIn(output)].filter((n) => !allowed.has(n));

  const citationCodes = output.match(new RegExp(CITATION_CODE, 'gi')) ?? [];

  const mechanicalPass =
    singleSentence && inventedNumbers.length === 0 && citationCodes.length === 0;

  return {
    singleSentence,
    sentenceCount: count,
    inventedNumbers,
    citationCodes: [...new Set(citationCodes.map((c) => c.toLowerCase()))],
    mechanicalPass,
    verdictHeuristicFlag: verdictHeuristicFlag(input.verdict, output),
  };
}
