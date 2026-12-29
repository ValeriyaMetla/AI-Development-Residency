# ADR-0060: The conversational Co-Pilot and Skill chat are governed-turn workflows, not agents

**Index summary:** The multi-turn Co-Pilot and Skill chats are a conversational surface over the existing coded pipeline — every turn is a full governed run (code decides the tier and runs the rule-check, a named person gates the consequential moment, the model only drafts / extracts / explains / flags and never picks the next step), so they are a coded workflow, not an agent; the build wraps `runCopilotAssessment` / `runGovernedSkill` unchanged _(Proposed)_

- **Status:** Proposed
- **Date:** 2026-12-29
- **Relates to:** ADR-0010 (the Co-Pilot's transparent, code-decided tiering each turn re-runs), ADR-0014
  (the deterministic Skill rule-check), ADR-0015 (the self-critique pass inside each Skill run), ADR-0020
  (the human-approval gate — the one gate on "use"), ADR-0030 (AI rate limits — each turn counts one
  action), ADR-0032 (policy text and inputs reach the model as data, never instructions), ADR-0003
  (Service → Domain → Data-Source; the chat is a thin Presentation/Service surface over unchanged Domain),
  ADR-0047 (graph grounding) and ADR-0055 (the per-rule policy check now live on the Co-Pilot path).
  Grounded in the Wave-1 design spec `docs/design/lane-e-conversational-ux-design.md` and the Week 7
  reference (Part C). The **ADR number** (0060) follows the Release 2.0 ledger; the index is generated and
  CI-gated (ADR-0053).

## Context

Today both surfaces are single-shot. The Co-Pilot (`runCopilotAssessment`, ADR-0010) is _fill a form
once → read a verdict_; the Skill runner (`runGovernedSkill`, ADR-0014/0015) is _describe once → Run →
read a draft_. Lane E's Wave-1 design spec proposes making both **multi-turn and chat-like**: a Co-Pilot
conversation you can push on with "what-ifs," and a Skill draft you refine over several turns.

That raises the shape question the design spec deliberately left to this ADR: **are these chatbots —
agents — or something else?** Running the `agent-app-design` test (Week 7 Step 2) part by part, for both
surfaces: the only parts that need a model are **reading messy free text, drafting, and explaining**.
**Every part that decides anything — the risk tier, the rule-check, whether an output is safe to use — is
fixed rules or a named person, never the model.** The model never picks the next step; the stage order is
fixed. By that test and Anthropic's definition, each surface is a **coded workflow with a conversational
surface, not an agent** — the candidate shape the Week 7 note already flagged ("keep risk-tiering and the
rule-check as plain code outside the chat… an ADR makes the final call").

Three forces press on the decision:

- **The invariant.** This is a governance product; its trust rests on _code and a person decide; the model
  only phrases._ A design where the model reads the thread and states the risk itself would move a safety
  decision into a non-deterministic model — the one thing this product must not do.
- **Cost.** Going conversational multiplies model calls (every turn is a call). That is a real, recurring
  cost, not a one-off.
- **Cross-lane module contention.** The build wraps `runCopilotAssessment` and `runGovernedSkill` — the
  same modules Lane B (grounding, now merged) and Lane C (Wave-2 standards-binding, in progress) edit. Two
  lanes editing one module at once is the collision the build plan warns against.

## Decision

Both surfaces become multi-turn, but **every turn is a full governed run through the existing pipeline** —
Option A, "governed turns." The model **drafts / extracts / explains and flags**; **code decides the tier
and runs the rule-check; a named person gates** the consequential moment (ADR-0020). The model never
blocks, approves, moves a verdict, or sends anything.

1. **The "governed turn" contract — every message, in this fixed order:** (1) redact PII before storage or
   send; (2) fence + injection-check the message _and the thread so far_ as data (ADR-0032); (3) count one
   AI action against the rate limit (ADR-0030), fail closed; (4) **code decides** — Co-Pilot: `assess()` /
   re-tier; Skill: draft → self-critique → deterministic rule-check; (5) attach provenance + the
   "you decide" disclosure; (6) persist + audit best-effort (categories/verdicts only, ADR-6); (7) render
   and announce the new turn.
2. **Co-Pilot — five stages:** describe → confirm the pre-filled checks (the three high-stakes signals
   round _up_ when unsure, never silently skipped) → verdict (`assess()`, code-attached citations) →
   refine (a what-if maps to a signal change or a catalogued mitigation, shown to confirm, then **code
   re-runs the engine**) → decide (a named human; each verdict logged as its own assessment).
3. **Skill chat — four stages:** start → first draft (full pipeline) → refine (each refinement is a
   **brand-new governed run** — new untrusted input, PII-stripped, self-critique + rule-check re-run) →
   **use** (the single human gate, on the final output, ADR-0020). Refining is unlimited and ungated; using
   is the one approved moment.
4. **Model / effort / cost (named up front, `agent-app-design`):** extraction + explanation use a cheaper
   model; the policy/standards text sits in a cached prefix so it is not paid per turn; each Co-Pilot
   verdict and each Skill refine counts as **one** rate-limit action (a Skill refine is two Claude calls —
   draft + self-critique — counted as one).
5. **Honest disclosure.** The per-turn provenance line states only what is _actually_ checked. Since the
   Wave-1 design, the ADR-0055 per-rule policy check has landed on the Co-Pilot path, so the Co-Pilot turn
   may now honestly state the per-rule result; the Skill chat discloses its deterministic rule-check.
6. **Build sequencing (resilience + cross-lane, `judge-arch`).** The **Co-Pilot chat builds first** — it
   wraps `copilot-pipeline.ts`, which Lane E owns and no other lane is editing. The **Skill-chat refine
   loop lands after Lane C's Wave-2 edits to `runGovernedSkill` settle**; one lane per module at a time,
   coordinated through the orchestrator. A thin end-to-end **walking skeleton** (one chat, one governed
   turn) is built before either flow is fleshed out, to prove the turn contract against the real pipeline.

The per-turn-governance visibility and version-handling choices are settled at the design-spec level
(`lane-e-conversational-ux-design.md` §4.4, §3.2) and are not re-litigated here.

## Alternatives considered

- **A real chat agent that reads the thread and states the risk/verdict itself** — rejected: it moves a
  safety decision into the model, breaking the core invariant and failing the "costly/unsafe if wrong"
  test. This is the decisive rejection.
- **A lighter "redo with changes" affordance** (re-open the form with tweaks, no real conversation) —
  rejected: it does not deliver the multi-turn "push on it with what-ifs" the lane exists to build.
- **Keep both single-shot** — rejected: it does not meet the Release 2.0 goal of a conversational
  governance experience.
- **Let the model edit the Skill draft in place without re-running the pipeline** — rejected: it would
  bypass the PII-strip, self-critique, and rule-check, breaking the invariant for a cheaper refine.

## Consequences

- **Positive:** the conversational experience the lane needs, with the invariant intact — code and a person
  decide, every turn fully governed and audited. It reuses the existing engine, grounding, and provenance
  rules unchanged (no pipeline fork). Disclosure stays honest per turn.
- **Negative:** **more model calls per task** — real recurring cost and added latency, only partly offset
  by the cheap model + cached prefix. **More UI state** — threaded turns, focus management, and
  `aria-live` announcements are a custom dynamic-content a11y surface that needs a manual keyboard +
  screen-reader pass before "done." **A build-sequencing constraint** — the Skill-chat half is gated on
  Lane C's module edits, so the two halves cannot both be built at once. **Audit growth** — each refine is
  a new assessment, so one task produces many audit rows.
- **Neutral:** the chat is a thin conversational wrapper; the risk-tiering engine, the rule-check,
  grounding and provenance are untouched. The Co-Pilot → Skill hand-off is a separate seam on its own card,
  not part of this decision.
