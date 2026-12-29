# Lane B / 1d — Closed-RAG grounding integration (design note)

- **Status:** Wired — both seams implemented on `claude/lane-b-grounding-wiring`; gates cleared (Lane C D1 + copilot-ux merged).
- **Date:** 2026-12-18 (design) · 2026-12-26 (wired)
- **Implements:** [ADR-0047](../adr/0047-governance-ontology-as-property-graph.md) · Build-Plan Phase 1 / 1d
- **Scope:** how the governance graph (built in 1c) actually grounds the app — the _wiring_, not a new decision.

## Purpose

1d replaces the relational standards lookup with **Closed-RAG grounding over the graph**: for each
model call, retrieve _only_ the governance rules the graph says apply, make the model honor them,
**cite the source nodes**, and **refuse when nothing grounds the call**. This note maps how that
plugs into the two consumers the build plan names (Skill grounding + Co-Pilot grounding), so the
wiring is unambiguous before it lands.

## The invariant (why it's split into three layers)

**Retrieval → decision → enforcement.** Code decides safety; the graph only supplies what grounds a
call; the model never writes a rule or a citation.

| Layer             | Pieces (built)                                                                                                                                           | Responsibility                                                                           |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| **Data-Source**   | `graph_skill_grounding` (GR-1), `graph_rule_impact` (GR-2), `graph_catalog_rules`; TS `getSkillGrounding` / `getRuleImpact` / `getCatalogRulesFromGraph` | **Retrieval only** — walk the graph, return rows. SECURITY INVOKER so per-org RLS holds. |
| **Domain (pure)** | `computeGrounding` (floor / human-gate / grounded), `buildGroundingContext` (promptBlock + citations)                                                    | **The decision** — DB-free, unit-tested.                                                 |
| **Pipeline**      | refuse-on-empty + inject the grounding block                                                                                                             | **Enforcement** — the model is held to the retrieved rules; empty ⇒ refuse.              |

## Seam 1 — Skill grounding · `runGovernedSkill` (`lib/domain/pipeline.ts`) · ✅ wired

`runGovernedSkill` previously grounded only on the org's active policy; Seam 1 **adds** the skill's
standards floor (GR-1), below Lane C's (async, DB-backed) skill-load:

1. Active categories = `runtimeCategories(piiFindings.length > 0)` — adds `data-protection` only when
   the PII step found personal data (inherent-vs-runtime split, below).
2. `grounding = buildGroundingContext(await getSkillGrounding(skillKey, activeCategories))`.
3. **Refuse-on-empty:** `!grounding.grounded` → log a `block` + `status: 'blocked'`; never draft
   ungrounded (GR-3 / ADR-0010 §8).
4. Inject `grounding.promptBlock` into **both** the draft and the self-critique prompts.
5. **Human-oversight gate (Strict):** a `human-oversight` rule in the floor forces `needs_review` (a
   `flag` folded into most-severe-wins) — a person approves before the draft is used (responsible-ai
   / EU AI Act Art. 14).
6. Provenance: the `task_completed` audit event's payload carries the floor, the gate, and the cited
   rule codes — recorded on the existing event, not a new audit kind, so the governed audit list
   stays closed (ADR-0026).

## Seam 2 — Co-Pilot grounding · `lib/domain/copilot-pipeline.ts` · ✅ wired

The Co-Pilot assesses free-text use, so its floor is the **whole catalog**, read from the graph for a
single source of truth. Done as a drop-in swap:

- `const standards = await getAllStandardRules()` → `await getCatalogRulesFromGraph()`.
- `buildCitationMap(standards)` unchanged — `CatalogRule` provides `{ code, citation }`.
- The existing fail-closed (`standards.length === 0` → block) still gives GR-3.
- `getAllStandardRules` stays only for policy seed/publish/rule-suggestion (they need the rule id);
  the Co-Pilot was its only _grounding_ caller, so this swap **is** the relational-grounding retirement.

> **Not** tagging the `governance_copilot` skill for GR-1: that would wrongly _narrow_ the Co-Pilot
> to one skill's categories. Catalog-wide is the correct design here, not a shortcut.

## `data-protection`: inherent vs runtime

A skill's **inherent** categories are static graph tags (e.g. the thank-you skill always needs
disclosure, logging, human-oversight, accuracy-grounding). `data-protection` is **input-conditional**
— it applies only when the input carries personal data. So it is _not_ a static tag: the pure,
unit-tested `runtimeCategories(hasPersonalData)` helper adds it at run time when the PII step fires,
and GR-1's `p_active_categories` unions its rules in. This keeps the safety call in code and avoids
blanket-flagging a nameless template as sensitive.

## Refuse-on-empty (GR-3) — fail-closed

Every retrieval helper returns `[]` on error _or_ on a genuinely empty grounding. For grounding that
is the safe behavior: empty ⇒ `grounded: false` ⇒ the pipeline refuses. An outage degrades to a
refusal, never to an ungrounded verdict.

## Verification

- **Graph queries (live):** GR-1 = 11 rules for the thank-you skill (elevated, human-gate); +`data-protection` > 11; unknown skill = 0 (refuse); `graph_catalog_rules` = 16.
- **Pure logic:** `graph-grounding.test.ts` — floor/gate, context block, GR-3 refuse, and
  `runtimeCategories` (16 cases). Runs in CI (Node 22); also executed locally via a transpile shim.
- **Pipeline orchestration:** verified by code review + types; the repo tests pure logic, not the
  DB/model-coupled pipeline, so the inject/refuse/gate wiring is checked live in the running app.
- **End-to-end (to run in the app):** a tagged skill → `needs_review` with grounding on the
  `task_completed` payload; an untagged skill → blocked.

## Done-criteria mapping (Build-Plan line 62)

| Criterion                                                         | State                                                                  |
| ----------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Grounding query returns a correct multi-hop answer from the graph | ✅ done                                                                |
| Skill + Co-Pilot grounding **use** it                             | ✅ both seams wired                                                    |
| Refuse-on-empty verified                                          | ✅ query level + wired into the pipeline; end-to-end app check pending |

## Status

- **Merged (main, PR #212):** GR-1/GR-2/catalog functions, TS retrieval, pure decision +
  `buildGroundingContext`, tests.
- **Wired (branch `claude/lane-b-grounding-wiring`):** Seam 1 + Seam 2 + the `runtimeCategories`
  helper and its tests. Gates cleared (Lane C D1 #206, copilot-ux #207/#210). CI typecheck/tests and
  an end-to-end app check remain.

## Authored-Skill projection (ADR-0057)

Grounding above resolves a Skill by a `skill` graph node. Only the **hero** was hand-seeded, so an
**authored** Skill (`skill_definition`, ADR-0050) had no node → `graph_skill_grounding` returned
empty → refuse-on-empty (GR-3) would block it. ADR-0057 closes that: a privileged, pinned
`SECURITY DEFINER` trigger on `skill_definition` projects each **per-org** authored Skill into the
graph as a `skill` node + `skill_touches_category` edges built from its `category_hints`
(`20261218000000_graph_project_authored_skills.sql`).

- **Strict floor:** zero valid categories → zero edges → empty grounding → GR-3 blocks (fail-closed).
  No baseline default. An unknown hint binds nothing (it matches no category node).
- **Tenant-safe:** tenant from `NEW.org_id` only; `search_path` pinned; no dynamic SQL from
  `category_hints`; per-org only (the hero's global seed is untouched).
- **Retrieval-only invariant held:** the trigger supplies what grounds a Skill; code (the pipeline)
  still owns refuse-on-empty and the human gate.
- **Verification:** no SQL test harness in CI, so the migration ships a commented `VERIFY` block for
  a scripted live run (node upsert, edge reconcile on shrink, zero-category → empty → refuse, tenant
  isolation). The tailored "tag your Skill" author message is a seam owned by the Guided Skill
  Builder / Co-Pilot lane, not Lane B.
