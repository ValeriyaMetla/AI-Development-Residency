# ADR-0045: Choose the model per task — a three-bin routing map, enforcement stays deterministic

**Index summary:** Choose the model per task via a three-bin map (no model for deterministic enforcement · cheaper model for low-stakes talk · Claude for self-critique + final governed output); enforcement stays model-independent, cheaper model validated by an eval set next week _(Proposed)_

- **Status:** Proposed
- **Date:** 2026-12-01

## Context

ADR-0044 adopts OpenRouter as the single, swappable AI gateway. That raises the question the
Week 7 lecture's Step 6 insists on: not "which model for the app" but "which model for each
task," because the Studio's model-touching moments differ sharply in stakes and volume. The
course steer is to move low-stakes, high-volume work off Claude to a cheaper provider while
keeping the expensive, careful model where a wrong answer causes real harm.

The governing constraint is the one the whole Studio is built on (ADR-0003, ADR-0010, ADR-0014,
ADR-0015): the model drafts text, but **code and people decide safety**. A cheaper model must
not be allowed to weaken the safety net — so "which model" is answered per task, and the
deterministic enforcement steps must take no model at all.

## Decision

1. **Sort every model-touching moment into three bins.**
   - **No model (deterministic).** Risk-tiering (ADR-0010), the policy rule-check (ADR-0014),
     policy-fit matching, the AI rate-limit gate (ADR-0030), and PII scrubbing (ADR-0032) are
     code, not model calls — and stay that way regardless of gateway or model.
   - **Cheaper model OK (low-stakes, open-ended).** Conversational refinement turns, Co-Pilot
     explanation text, the *first* draft of a thank-you note, and skill-builder phrasing
     suggestions — where a wrong word is cheap to catch and the volume is high.
   - **Keep Claude (high-stakes).** The self-critique / Challenger pass (ADR-0015) and the
     *final* governed output that reaches a person — where a wrong answer is the harm.
2. **Enforcement is model-independent.** Because the safety net lives in the "no model" bin, the
   cheaper-model swap in the "low-stakes" bin cannot disable or soften it. The deterministic
   rule-check still runs last and most-severe-wins (ADR-0015).
3. **Validate before trusting the cheaper model.** The specific cheaper model for the low-stakes
   bin is picked and proven next week with an eval set ("you be the judge" + the `ai-evaluation`
   skill / Epic #12 eval-set card), not chosen by benchmark alone. Until then, per ADR-0044
   sequencing "A," every bin calls Claude through the gateway.

## Alternatives considered

- **One model for the whole app.** Rejected: either overpays (Claude on high-volume low-stakes
  talk) or underprotects (a cheap model on the final governed output) — the cost/stakes mismatch
  Step 6 exists to avoid.
- **Cheaper model everywhere, including the Challenger.** Rejected: guts the self-critique — the
  one place semantic judgment on the governed output matters most (ADR-0015).
- **Pick the cheaper model now by benchmark.** Rejected: quality on *our* tasks is an empirical
  question; choosing without an eval set risks a silent quality regression on governed output.

## Consequences

- **Positive:** cost tracks stakes — the expensive model guards the moment that matters, the
  cheap model does the high-volume talking; the swap is a per-task config change on the ADR-0044
  seam; the deterministic enforcement is provably untouched by the model choice.
- **Negative (accepted):** more than one model in production means more than one behavior to
  watch — the cheaper model can regress on wording, so the eval set becomes a standing regression
  gate, not a one-time check; routing adds a small amount of config to maintain.
- **Neutral / deferred:** the actual cheaper-model identity and its measured quality are next
  week's work (ADR to follow if the choice is costly-to-reverse); this ADR records the routing
  *policy*, which holds whichever specific model wins the eval.
