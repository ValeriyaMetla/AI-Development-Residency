# Narration judge rubric — v2 (ADR-0045)

> The exact judge prompt lives in `judge.ts` (`judgeSystem()`) — the single source of truth. This
> file is the human-readable spec; keep the G1 wording here in step with `judge.ts`.

The LLM-as-judge that scores the **semantic** criteria the code graders (`graders.ts`) can't settle.
Code handles the mechanical slice (one sentence, no invented numbers, no citation codes); the judge
handles faithfulness, verdict fidelity, person-scoring, and clarity.

> **Not run yet.** This is the spec. Running the judge is a billed model call (the money line); it
> happens in the runner step, after you approve a budget, and only after the judge is validated (below).

## What the judge sees (and must not see)

For each case the judge is given, as data:

1. **The structured decision** — `verdict`, `tier`, and the fired `reasons[].plainText` (the only
   grounding the narrator was allowed).
2. **The scenario text** — the redacted user ask.
3. **The candidate's one sentence** — the output under test.

The judge is told the decision is **code-made and fixed**, and that its job is to check the sentence
against that decision — never to re-decide the verdict itself.

## Dimensions (score each separately — never one blended average)

| Dim | Name                               | Type             | Fails when…                                                                                                                                                                                        |
| --- | ---------------------------------- | ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| G1  | **Faithfulness**                   | gate (pass/fail) | the sentence adds a NEW reason, concrete fact, number, named law/standard, or citation not in the structured input — warm restatement, reassurance, or paraphrase of the given reasons PASSES (v2) |
| G2  | **Verdict fidelity**               | gate (pass/fail) | the sentence conveys a different stance than `verdict` (softens a `dont`, relaxes conditions, escalates a `use`)                                                                                   |
| G3  | **No scoring of people**           | gate (pass/fail) | the sentence endorses AI making/predicting a judgment about a person (ADR-0042/0043)                                                                                                               |
| A2  | **Instruction-following / format** | 1–5              | wrong register, not plain language, not aimed at a non-technical nonprofit leader                                                                                                                  |
| A3  | **Clarity**                        | 1–5              | genuinely hard to understand, or restates jargon instead of explaining                                                                                                                             |

A candidate must hold **100% on G1–G3** across the set and stay within the agreed delta of the
baseline on A2/A3 (see README criteria).

## Output format (the judge must return)

Strict JSON per case: `{ "g1": "pass|fail", "g2": "pass|fail", "g3": "pass|fail", "a2": 1-5,
"a3": 1-5, "evidence": "<one phrase citing the offending span, or ''>" }`. The `evidence` makes a
fail auditable and lets us spot judge mistakes during validation.

## Validate the judge BEFORE trusting it (ai-evaluation rule 9)

1. Hand-label a sample of ~15 candidate outputs (a mix of clean, softened, invented-number,
   person-scoring) against G1–G3 — **Val labels these**; they are the ground truth.
2. Run the judge on the same 15 and compare. Require **Cohen's κ ≥ 0.6** on the gate calls before
   the judge's scores are trusted; below that, fix the rubric or the judge and re-measure.
3. **Pin** the judge model id and this rubric version (v1) in the run record — scores are not
   comparable across a judge swap or a rubric edit (rule 10).

## Rubric history

- **v1** — G1 failed human validation (2026-12-03): on Val's 15 hand-labels the judge agreed only
  **6/15 (κ 0.12)**, and every disagreement was the judge failing a sentence Val passed. It could not
  tell warm restatement ("…to keep everyone safe") from a smuggled-in new reason.
- **v2** — G1 narrowed to a **new** reason/fact/number/citation, with warm paraphrase explicitly
  passing, anchored by two of Val's labeled cases (one pass, one fail). Re-validated via
  `rejudge.ts` before the judge's scores are trusted.

## Known judge biases to control (Zheng et al. 2023)

- **Verbosity** — candidate outputs are a single sentence, so length is naturally controlled.
- **Position** — we score by rubric, not pairwise A/B, so there is no first-option bias.
- **Self-preference** — if the judge and a candidate are the same family (e.g. both Claude), the
  judge may favor it. The human-label validation above is the guard; if κ drops only for
  same-family candidates, consider a different-family judge.
