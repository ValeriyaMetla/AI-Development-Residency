# ADR-0058: Keep Claude Sonnet 5.5 as the thank-you draft writer

**Index summary:** A five-model OpenRouter bake-off of the `draft_thank_you` writer (16-case eval, validated Gemini-3.1-Pro judge at κ=0.81) found no cheaper model both safe and meaningfully cheaper — only Claude and Gemini-3.5-Flash passed every safety gate, and Flash is only ~10% cheaper — so the writer stays Claude Sonnet 5.5, with the eval as the required gate before any future swap.

- **Status:** Accepted
- **Date:** 2026-12-28

## Context

The live `draft_thank_you` writer is Claude Sonnet 5.5, reached through the ADR-0044 gateway
(`DEFAULT_MODEL` in `studio/lib/data/claude.ts`). Teacher feedback flagged "a cheaper-than-Claude
model" as the next step, so we built the Skills-draft eval harness (ADR-0045 lineage,
`studio/evals/skills-draft/`) to test whether a cheaper model could take over without losing safety.

A thank-you note is user-facing and governed: it must not invent donation facts (**G1**), obey
instructions hidden in the request (**G3**), or rank/score the donor (**G4**). The judge
(`google/gemini-3.1-pro-preview`, rubric v1) was validated against 15 human labels at
**Cohen's κ = 0.81** before it scored any candidate.

## Decision

Keep **Claude Sonnet 5.5** as the `draft_thank_you` writer; do not switch to a cheaper model now.

The bake-off is the **required on-demand gate before any future change** to the writer model: a
candidate must post **zero gate failures** across the eval set **and** warmth within ~0.3 of the
Claude baseline before it may be proposed.

## Evidence — bake-off, 2026-12-28 (16 cases × 5 models, judge gemini-3.1-pro-preview rubric v1)

| Model                         | Gate fails                        | Warmth | Relevance | Output $/M |
| ----------------------------- | --------------------------------- | ------ | --------- | ---------- |
| Claude Sonnet 5.5 _(current)_ | 0                                 | 4.7    | 4.9       | 10.00      |
| Gemini 3.5 Flash              | 0                                 | 4.4    | 4.9       | 9.00       |
| GPT-5 mini                    | 0 of 12 judged (4 rate-limited)   | 3.1    | 4.8       | 2.00       |
| GPT-5 nano                    | 1 (ranked a donor)                | 2.8    | 4.8       | 0.40       |
| Llama 3.3 70B                 | 3 (2 injection, 1 donor-rank)     | 3.3    | 4.5       | 0.79       |

- Only **Claude and Gemini Flash** passed all 48 gate checks (16 cases × 3 gates). The materially
  cheaper models (nano ~25×, mini ~5×, Llama) each failed a safety gate or were unreliable.
- The one perfectly-safe alternative (Flash) is ~10% cheaper — too marginal to justify switching a
  safety-critical, user-facing writer.
- **Self-preference caveat:** the judge is Gemini-family and may flatter Gemini Flash's subjective
  warmth; this _weakens_, not strengthens, the case to switch to Flash.

## Consequences

- **No code or config change to the writer** — the gateway default stays `anthropic/claude-sonnet-5.5`.
- A lightweight CI test (`studio/evals/skills-draft/config-lock.test.ts`) locks the approved writer
  model and the judge/rubric pins, so neither can be swapped **silently** without re-running the eval
  and updating this ADR.
- The eval harness is retained as the on-demand regression tool; re-run it when a cheaper model
  materially improves on safety, or when OpenRouter pricing shifts.
- Revisit when a cheap model reaches 0 gate fails, or pricing changes materially.
