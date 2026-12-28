# ADR-0055: Co-Pilot per-rule policy check — make "checked against your policy" true

**Index summary:** The Co-Pilot runs a deterministic, graph-mediated per-rule check of a proposed use against each active policy rule (rule→category→signal), discloses only the rules it actually checked, and escalates to needs-review when an applicable rule is mandatory (needsReview / baseline-safety / elevated tier) — closing the "checked against your policy" truth-bug now that ADR-0047 grounding is live _(Proposed)_

- **Status:** Proposed
- **Date:** 2026-12-27
- **Relates to:** ADR-0010 (the Co-Pilot's transparent, code-decided tiering this extends), ADR-0047
  (the governance property-graph grounding that makes a deterministic per-rule check possible),
  ADR-0042 / ADR-0043 (no scoring, ranking, or predicting outcomes about people), ADR-0026 (the closed
  audit-event list this reuses rather than extends), ADR-0014 (the deterministic rule-check in the Skill
  pipeline — the sibling backstop), ADR-0003 (Service → Domain → Data-Source; the check is pure Domain
  over a Data read). The **ADR number** (0055) follows the Release 2.0 ledger; the index is generated and
  CI-gated (ADR-0053).

## Context

The Governance Co-Pilot (`runCopilotAssessment`, ADR-0010) assesses a _proposed_ AI use from checkbox
**signals**, before any draft exists. Today it:

- reads the org's active policy but only **stamps its id** on the run and sets
  `policyApplied = (a policy exists)`;
- decides the verdict from the **signals + the standards floor** (`assess(signals)` +
  `getCatalogRulesFromGraph`), and **never evaluates the use against the policy's individual rules**.

Yet the UI tells users the use was "checked against your policy" (dashboard copy; `policyApplied: true`).
That **overclaims** — a responsible-AI honesty defect (claiming a check that doesn't run). The code marks
it deferred: _"the per-rule check layer on in Epic 5."_

ADR-0047 (KG grounding, merged) supplies what was missing: policy rules carry a **category**, and the
Co-Pilot's signals map to categories (sensitiveData→data-protection, judgesPerson→human-oversight, …).
So a rule-by-rule check is now possible **deterministically**, without the model judging.

A further force surfaced while reconciling two parallel 0055 drafts: the current tiering engine
(`tierFromSignals`) escalates only **five fixed generic signals** (bannedPurpose, judgesPerson,
highStakesDomain, sensitiveData, outputLeavesOrg). It has **no knowledge of an org's own mandatory
rules** — so a custom always-on rule in a category outside those five (e.g. a transparency or
data-retention mandate) could be _disclosed as applicable yet never gate_, which is incoherent and
unsafe. The `PolicyRule` type already carries the fields to fix this deterministically — `needsReview`,
`isBaselineSafety`, `riskTier` — which drive the escalation in Decision §5.

Forces in tension: honesty (don't overclaim) · user value (a real per-rule view) · the invariant that
**code decides and the model only explains** (ADR-0010) and we **never score or judge the person**
(ADR-0042 / ADR-0043).

## Decision

Add a **deterministic, graph-mediated per-rule policy check** to the Co-Pilot pipeline, in the Domain
layer:

1. **Retrieve** the org's active policy rules, each with its governing **category**, from the graph
   (reuse ADR-0047's Data-Source grounding; add a read if needed — no verdict logic in Data).
2. **Map** the proposed use's signals → the categories they activate (one pure, tested function,
   mirroring `runtimeCategories`).
3. **Check** each policy rule: it **applies** when its category is among the activated ones. Produce a
   per-rule result (`applies` / `not-applicable`) with the rule's plain text + citation — **code only**,
   no model vote, no scoring of the person.
4. **Disclose honestly:** the footer/provenance states exactly what ran — e.g. "Checked against the N of
   your policy rules that apply to this use" (and names them), or "Checked against baseline standards
   only" when there is no policy. Replace the blanket `policyApplied` boolean with the real per-rule
   result surface.
5. **Escalate on a mandatory applicable rule (verdict stays code-owned).** Base tiering stays
   deterministic (`assess`). On top of it: when an **applicable** policy rule is **mandatory** — its
   `needsReview` is true, or it is `isBaselineSafety`, or its `riskTier` is elevated
   (high / sensitive / prohibited) — the assessment **escalates to needs-review**, so a named human must
   clear it before the use proceeds (EU AI Act Art. 14 human oversight). This is a pure, code-owned rule
   over graph-grounded data — the model and the graph never decide it — and it extends oversight to an
   org's _own_ mandatory rules, which the five generic signals miss. Non-mandatory applicable rules add
   **disclosure + context only** and do not change the verdict.

## Alternatives considered

- **B — Honest reduction** (drop the "your policy" claim; cite only the standards floor): fully honest,
  smallest, but discards the per-rule value ADR-0047 now makes cheap. Rejected — it's the Wave-1 stopgap.
- **C — Full text-level rule check at draft time:** only meaningful once the Co-Pilot drafts output;
  duplicates `runGovernedSkill`'s `ruleCheck` and enlarges the Co-Pilot's scope. Rejected — the Co-Pilot
  assesses _before_ drafting; text-level checking belongs to the Skill pipeline.
- **Model-judged per-rule check** (let the LLM decide which rules apply): rejected — violates ADR-0010
  (code decides) and risks fabrication/bias.

## Consequences

- **Positive:** the "checked against your policy" claim becomes **true**; users see which of their rules
  apply and why; ADR-0047's graph becomes visible user value; the honesty defect is closed.
- **Negative:** the Co-Pilot now depends on the graph for policy-rule categories (one more grounding
  read — must **fail closed honestly** if unavailable: "couldn't check your rules — baseline only"); a
  per-rule UI surface is more to build/test than a boolean; every active rule must resolve to a category,
  else it is reported "uncategorized — not individually checked," **never silently dropped**.
- **Safety-positive (behavior change):** base tiering is unchanged, but the verdict now **escalates to
  needs-review when a mandatory org rule applies** (deterministic, code-owned) — closing the gap where a
  mandatory rule outside the five generic signals would be shown but not gated. This is a deliberate
  behavior change, covered by a verdict-escalation test. Lands in Lane E (copilot-ux), Wave 2, gated on
  ADR-0047 (met).

## Implementation plan (Lane E · Wave 2 · INVEST-sized, dependency-ordered)

1. **Data read — active policy rules + their category.** Confirm/extend a Data-Source read returning
   each active rule as `{ ruleText, category, citation, needsReview, isBaselineSafety, riskTier }` (reuse
   the ADR-0047 graph; RLS-safe; fails closed).
2. **Pure fn — signals→categories.** `copilotActiveCategories(signals): string[]` mapping each Co-Pilot
   signal to its governance category. Unit-tested (mirrors `runtimeCategories`).
3. **Pure fn — per-rule check.** `checkPolicyRules(rules, activeCategories): RuleApplication[]` →
   `applies` / `not-applicable` + text + citation; uncategorized → flagged, never dropped. Unit-tested.
4. **Wire into `runCopilotAssessment`.** Call 1–3; attach the per-rule result to `FinalRecommendation`;
   replace the `policyApplied` boolean; fail closed honestly if the rule/category read is unavailable.
   **Escalate the verdict to needs-review when any applicable rule is mandatory** (`needsReview` /
   `isBaselineSafety` / elevated `riskTier`) — a pure helper over the per-rule result; base tiering
   otherwise unchanged.
5. **Honest disclosure copy (UI).** Update the Co-Pilot footer + the "checked against your policy" copy
   to state exactly what was checked (N applicable rules, named; or baseline-only). Apply `ux-usability`
   - `accessibility`; update the landing/FAQ claim tests that assert this copy.
6. **Audit provenance.** Record the per-rule result in the existing assessment/audit payload (reuse
   `copilot_assessed` / the assessment row — **no new audit kind**, keeps ADR-0026's list closed).
7. **Tests.** Unit (2, 3); integration in `copilot-pipeline.test.ts` (applies / not-applicable /
   uncategorized / fail-closed / **mandatory-applicable-rule → needs-review escalation** /
   non-mandatory-applicable → verdict-unchanged); the copy claim tests (5). Full suite + typecheck + lint
   - prettier green.

**Gate:** ADR-0047 (met). **Owner:** Lane E (copilot-ux). **Caution:** touches the Co-Pilot pipeline /
grounding seam — coordinate so no other lane edits `copilot-pipeline.ts` at the same time.
