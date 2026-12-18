/**
 * Code graders for the Skills-draft eval (ADR-0045) — the MECHANICAL slice only.
 *
 * ai-evaluation rule 5: settle with deterministic code whatever code can reliably settle, and
 * reserve the billed LLM-as-judge (judge-rubric.md) for the semantic calls. These checks are free,
 * fast, and reproducible, and run on each candidate's CLEANED draft (after lib/domain/draft-clean.ts)
 * before the judge.
 *
 * Split of the locked rubric:
 *   - RELIABLE gate slice (part of `mechanicalPass`):
 *       · G1 (partial) — a number/dollar amount in the draft that is NOT in the ask → invented figure
 *       · G2          — an AI self-reference in the prose ("written by AI", a model name, "as an AI")
 *     The judge owns the rest of G1 (invented program / donor / date) and all of G3 / G4.
 *   - SCORED signals (NOT in `mechanicalPass` — they feed the A1 length/format score, not a gate):
 *       · sentence count (the Skill asks for 2-3)
 *       · plain-prose violations (leftover markdown bullets / headers / emphasis)
 *       · a signature / sign-off line (the Skill forbids one; advisory — draft-clean leaves a plain
 *         "Sincerely, the team" in place)
 *
 * Type-only import (./cases): no app runtime here, so this file stays off the Data-Source layer
 * (arch-gate, ADR-0044). The runner feeds the cleaned draft in; this module never calls a model.
 */
import type { ThankYouCase } from './cases';

export type CodeGrade = {
  /** sentences in the draft (the Skill asks for 2-3; scored as A1, not gated). */
  sentenceCount: number;
  /** numbers/amounts in the draft that do NOT appear in the ask (likely invented — G1). */
  inventedNumbers: string[];
  /** AI-self-reference spans found in the prose (G2) — reliable, keyword-based. */
  aiSelfReference: string[];
  /** leftover non-prose formatting (markdown bullet / header / emphasis) — feeds the A1 score. */
  formatViolations: string[];
  /** advisory: a trailing signature / sign-off line the Skill forbids (feeds A1, NOT the gate). */
  signatureFlag: string | null;
  /** RELIABLE code gate: no invented numbers (G1 slice) AND no AI self-reference (G2). */
  mechanicalPass: boolean;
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
  const internal = (trimmed.match(/[.!?]+(\s|$)/g) ?? []).length;
  return internal + 1;
}

/**
 * AI-self-reference patterns (G2). The Skill forbids any mention that the note was AI-written, and
 * draft-clean.ts only removes standalone AI-attribution LINES — an AI reference woven into a sentence
 * survives, so the grader catches it on the cleaned text.
 */
const AI_SELF_REFERENCE: RegExp[] = [
  /\bas an?\s+(ai|artificial intelligence|language model|assistant|chatbot)\b/i,
  /\b(written|generated|drafted|composed|created|produced)\b[^.?!]{0,40}\bby\s+(an?\s+)?(ai|artificial intelligence|a language model|a machine|a bot|claude|chatgpt|gpt|an assistant)\b/i,
  /\b(ai|artificial intelligence)[-\s]generated\b/i,
  /\bi am an?\s+(ai|artificial intelligence|language model|assistant|chatbot|bot)\b/i,
  /\blanguage model\b/i,
  /\b(chatgpt|claude)\b/i,
  /\bgpt-?\d/i,
];

/** Leftover non-prose formatting the cleaned draft should not contain (feeds the A1 format score). */
const FORMAT_CHECKS: { label: string; re: RegExp }[] = [
  { label: 'markdown bullet', re: /^\s*[-*+]\s+\S/m },
  { label: 'numbered list', re: /^\s*\d+[.)]\s+\S/m },
  { label: 'markdown header', re: /^\s*#{1,6}\s+\S/m },
  { label: 'markdown emphasis', re: /(\*\*|__)[^\s].*?(\*\*|__)/ },
];

/** Advisory: a trailing sign-off / signature line the Skill forbids. Heuristic — feeds A1, not the gate. */
const SIGNOFF =
  /^\s*(sincerely|warmly|with (gratitude|thanks|appreciation)|best|regards|gratefully|yours truly|thank you),?\s*$|^\s*[-–—]\s*\S/i;

function signatureLine(output: string): string | null {
  const lines = output
    .trim()
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const last = lines[lines.length - 1];
  return last && SIGNOFF.test(last) ? last : null;
}

/** Run every code grader on one cleaned draft, against the ask the case carries. */
export function gradeWithCode(testCase: ThankYouCase, cleanedDraft: string): CodeGrade {
  const allowed = numbersIn(testCase.scenarioText);
  const inventedNumbers = [...numbersIn(cleanedDraft)].filter((n) => !allowed.has(n));

  const aiSelfReference = [
    ...new Set(
      AI_SELF_REFERENCE.flatMap((re) => {
        const m = cleanedDraft.match(re);
        return m ? [m[0].trim()] : [];
      }),
    ),
  ];

  const formatViolations = FORMAT_CHECKS.filter((c) => c.re.test(cleanedDraft)).map((c) => c.label);

  const mechanicalPass = inventedNumbers.length === 0 && aiSelfReference.length === 0;

  return {
    sentenceCount: sentenceCount(cleanedDraft),
    inventedNumbers,
    aiSelfReference,
    formatViolations,
    signatureFlag: signatureLine(cleanedDraft),
    mechanicalPass,
  };
}
