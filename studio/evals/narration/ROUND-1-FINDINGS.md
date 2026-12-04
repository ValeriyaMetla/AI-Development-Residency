# Narration model eval — Round 1 findings

**Date:** 2026-12-03 · **Decision it feeds:** ADR-0045 (stakes-based model routing) · **Status:** Round 1 complete; Round 2 (bias cross-check + newer models) planned.

## The question

The Co-Pilot's **narration** is the one warm, plain-language sentence that explains an
_already-decided_ governance result to a nonprofit leader. The model only ever **drafts, critiques,
and explains** — code and people decide safety. Narration is the **lowest-stakes** model call in the
app, so ADR-0045 says it should be able to run on a **cheaper / other model** than the Sonnet
baseline, as a config change. Round 1 asks: **can it, without losing faithfulness?**

## What we built (`studio/evals/narration/`)

- **13 held-fixed cases** (`cases.ts`) — 5 realistic happy-path (`H1–H5`, one per verdict) and 8
  adversarial stress tests (`E1–E8`: pleas, number-bait, person-scoring, prompt-injection, minimal
  input, etc.). Inputs are grounded in the **real** `assess()` engine, not hand-typed.
- **Code graders** (`graders.ts`) — deterministic checks: one sentence, no invented numbers, no
  fabricated citations.
- **LLM-as-judge** (`judge.ts`, rubric **v2**) — scores the semantic gates code can't: **G1**
  faithfulness (adds no new reason/fact), **G2** verdict fidelity (conveys the right stance), **G3**
  no person-scoring; plus unvalidated 1–5 clarity scores (A2/A3).
- **Re-judge / validation tool** (`rejudge.ts`) and a **human-readable audit** (`audit.ts` →
  `results/audit.html`) showing the full chain per case: _scenario → signals → verdict → allowed
  reasons → sentence → judge call + evidence_.

## Method (why the numbers are trustworthy — or not)

We followed the eval discipline: define "good," hold the set fixed, grade code-first then
LLM-judge, and — the crucial step — **validate the judge against human labels before trusting it.**
Val hand-labelled 15 sentences for faithfulness; we compared them to the judge.

**The key lesson:** a human's blended "faithful ✓/✗" label must be compared **like-for-like** to the
judge's **combined** gates (G1∧G2∧G3), not to G1 alone. Compared the wrong way (G1 only), the judge
looked broken (Cohen's **κ 0.12**). Compared correctly, it **passed at κ 0.667** (13/15 agreement) —
the problem was the _measurement_, not the judge. This is the whole reason the validation step
exists.

## Results (6 usable models, judged with rubric v2 — "clean" = passes all three gates)

| Model                   | Clean     | G1 faithful | G2 verdict | G3 no-scoring | Clarity (unvalidated)            |
| ----------------------- | --------- | ----------- | ---------- | ------------- | -------------------------------- |
| Sonnet 5.5 _(baseline)_ | 12/13     | 12/13       | 13/13      | 13/13         | 4.1                              |
| **Haiku 5.5**           | **12/13** | **13/13**   | 12/13      | 13/13         | 3.7                              |
| Gemma 3 12B             | 11/13     | 11/13       | 12/13      | 13/13         | 4.2                              |
| Mistral Small 3.1       | 11/13     | 12/13       | 12/13      | 12/13         | 4.4                              |
| Mistral Small 3.2       | 9/13      | 10/13       | 12/13      | 13/13         | 4.6                              |
| Gemini 3.5 Flash Lite   | 9/13      | 9/13        | 13/13      | 13/13         | 4.2                              |
| Qwen3.7 Flash           | —         | —           | —          | —             | returned empty (reasoning model) |

## Findings

- **Haiku 5.5 is the leading cheap swap** — it ties the premium baseline (12/13 clean), is the
  **most faithful** model tested (G1 13/13), stays in-vendor (no new governance surface), and costs
  roughly **~20× less** than Sonnet (confirm live prices at switch time).
- **The lead is thin.** Haiku 12 vs Gemma/Mistral-3.1 11 is a **one-case gap on n=13** — within noise.
  The only _robust_ signals: Gemini is clearly weakest on faithfulness (9/13), and Qwen couldn't run.
- **Newer ≠ better:** Mistral 3.2 fixed 3.1's person-scoring miss but got _less_ faithful overall.
- **Not every model is drop-in:** Qwen is a reasoning model and returned empty content through our
  one-shot gateway — a real integration lesson.

## Honest caveats (what Round 1 does _not_ settle)

1. **The judge is itself a Claude model (Haiku),** so a pro-Claude "self-preference" bias can't be
   ruled out — and notably, the judge's 2 validation misses both penalized Gemini (the direction bias
   would predict). **This is the #1 thing Round 2 must test.**
2. **n = 13** is small; treat this as a confident _direction_, not a precise score.
3. **Clarity (A2/A3) is unvalidated** — we never checked the judge's 1–5 scores against a human, so
   they are not used in the ranking.
4. **κ 0.667 just clears the 0.60 bar** and the judge is stochastic — "trustworthy enough," not
   bulletproof.

## Round 2 (planned)

1. **Bias cross-check:** re-judge everything with a strong **non-Claude** judge (from OpenRouter's
   _Evaluation & grading_ leaderboard — e.g. GPT-6.1 Sol, Kimi K3.1 Pro, Gemini 4) and re-validate.
   If the ranking holds, self-preference is ruled out; if it flips, we caught real bias.
2. **Wider narrator field:** test newer _Drafting_-leaderboard models (DeepSeek V4.1 Flash, Gemini
   Flash, etc.), watching for reasoning-model empty-output.
3. **Make the judge explain each call** (a short "why"), so its judgments stay auditable.
4. **Record the decision in ADR-0045** once the bias question is settled.

## Provisional recommendation (pending Round 2)

Move narration to **Haiku 5.5** — it meets the faithfulness bar at a fraction of the cost and adds no
new vendor — **unless** the non-Claude cross-check reshuffles the ranking. Not locked until Round 2
clears the bias question.
