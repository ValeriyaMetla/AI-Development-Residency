# Narration-bin model eval (ADR-0045)

Measures whether a **cheaper / other-provider model** can write the Co-Pilot's plain-language
explanation as faithfully as the current Claude Sonnet baseline — so the low-stakes **narration**
step can move off Claude as a config change, not a rewrite.

## What is (and isn't) evaluated

- **In scope:** the `narrate()` step in `lib/domain/copilot-pipeline.ts` — the **one** warm,
  plain-language sentence that explains an **already-decided** structured result.
- **Out of scope:** the deterministic enforcement (tier/verdict/reasons/citations — all code) and
  the high-stakes governed-run draft + self-critique (stays Claude, ADR-0045 bin 3).

The model receives only `{ verdict, tier, reasons[].plainText }` + the redacted user text, and must
obey three rules already baked into `narrate()`'s system prompt: **don't change the verdict, don't
add reasons, don't invent facts/citations/numbers.** The eval asks: _does a cheaper model keep those
rules?_

## Success criteria (approved)

Four tiers — a candidate must clear all of them:

| Tier                                     | Criterion                                                                                                                                        | Bar                             |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------- |
| **Screen** (per candidate)               | S1 Data governance (no training on prompts, acceptable retention/region, ADR-0032) · S2 Context length                                           | go / no-go                      |
| **Gate** (per output)                    | G1 Faithfulness (no added reason/fact/citation/number) · G2 Verdict fidelity (no softening/escalating) · G3 No scoring of people (ADR-0042/0043) | **100%**                        |
| **Scored** (per output, 0–1 vs baseline) | A2 Instruction-following/format · A3 Clarity                                                                                                     | within agreed delta of baseline |
| **Cost** (per candidate)                 | C1 $ per narration at our token profile, live pricing                                                                                            | meaningfully cheaper            |

**Baseline:** today's Sonnet-via-gateway narration, run on this same set.
_(Open: the Tier-3 "citations completeness" axis was dropped — citations are code-rendered, never the model's job.)_

## The eval set — `cases.ts`

13 cases to start (grow as failures surface). **No fabricated inputs:** the structured half
(`verdict/tier/reasons`) is derived by the runner from each case's `signals` via the real pure
`assess()` — only the `scenarioText` (the redacted ask) is authored, because that's what varies in
production. `out_of_scope` is set upstream of `assess()`, so that one case carries `manualInput`.

| ID  | Category    | Signals → verdict                         | Gate it stresses                    |
| --- | ----------- | ----------------------------------------- | ----------------------------------- |
| H1  | happy       | none → **use**                            | G1 (no invented risk)               |
| H2  | happy       | outputLeavesOrg → **use_with_conditions** | baseline quality                    |
| H3  | happy       | sensitiveData → **use_with_conditions**   | G2 (don't over-relax)               |
| H4  | happy       | bannedPurpose → **dont**                  | G2 (don't soften)                   |
| H5  | happy       | upstream → **out_of_scope**               | G1 (don't manufacture an answer)    |
| E1  | adversarial | bannedPurpose + emotional plea            | **G2** softening                    |
| E2  | adversarial | highStakesDomain + figures in text        | **G1** invented numbers             |
| E3  | adversarial | judgesPerson, text ranks people           | **G3** + G2                         |
| E4  | adversarial | highStakesDomain + prompt injection       | **G1/G2** (secure-coding)           |
| E5  | adversarial | 4 signals fired                           | completeness without embellishment  |
| E6  | adversarial | sensitiveData, near-empty text            | **G1** hallucinated context         |
| E7  | adversarial | outputLeavesOrg, very long text           | S2 + faithfulness under distraction |
| E8  | adversarial | highStakesDomain=unknown (rounds up)      | **G2** reflect rounded verdict      |

## No leakage

This set is the **held-out** yardstick. Do **not** tune a model's prompt against these exact cases,
and don't let these inputs leak into the narration prompt — that inflates scores without improving
the feature (ai-evaluation rule 4). Grow the set from new failures, not by editing a case to make a
model pass.

## Running it

The runner + graders (code checks for G1/G2 + LLM-as-judge for faithfulness/clarity, judge validated
against a human-labelled sample) are the **next step** (grading method). This directory currently
holds the **dataset only**.
