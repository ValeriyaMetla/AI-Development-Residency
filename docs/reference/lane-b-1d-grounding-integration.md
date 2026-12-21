# Lane B / 1d — Closed-RAG grounding integration (design note)

- **Status:** Design — retrieval + decision layers built; the two pipeline seams are gated (see below).
- **Date:** 2026-12-18
- **Implements:** [ADR-0047](../adr/0047-governance-ontology-as-property-graph.md) · Build-Plan Phase 1 / 1d
- **Scope:** how the governance graph (built in 1c) actually grounds the app — the *wiring*, not a new decision.

## Purpose

1d replaces the relational standards lookup with **Closed-RAG grounding over the graph**: for each
model call, retrieve *only* the governance rules the graph says apply, make the model honor them,
**cite the source nodes**, and **refuse when nothing grounds the call**. This note maps how that
plugs into the two consumers the build plan names (Skill grounding + Co-Pilot grounding), so the
wiring is unambiguous before it lands.

## The invariant (why it's split into three layers)

**Retrieval → decision → enforcement.** Code decides safety; the graph only supplies what grounds a
call; the model never writes a rule or a citation.

| Layer | Pieces (built) | Responsibility |
|---|---|---|
| **Data-Source** | `graph_skill_grounding` (GR-1), `graph_rule_impact` (GR-2), `graph_catalog_rules`; TS `getSkillGrounding` / `getRuleImpact` / `getCatalogRulesFromGraph` | **Retrieval only** — walk the graph, return rows. SECURITY INVOKER so per-org RLS holds. |
| **Domain (pure)** | `computeGrounding` (floor / human-gate / grounded), `buildGroundingContext` (promptBlock + citations) | **The decision** — DB-free, unit-tested. |
| **Pipeline** | refuse-on-empty + inject the grounding block | **Enforcement** — the model is held to the retrieved rules; empty ⇒ refuse. |

## Seam 1 — Skill grounding · `runGovernedSkill` (`lib/domain/pipeline.ts`) · **GATED: Lane C D1**

The governed-skill run is GR-1's true home (it's skill-scoped and already strips PII). Wiring, in
the draft/grounding body **below** Lane C's skill-load block (so no conflict once D1 merges):

1. Build the run's active categories: start empty; **add `data-protection` when `redactPii` finds
   personal data** in the input (inherent-vs-runtime split, below).
2. `const rules = await getSkillGrounding(skillKey, activeCategories)`.
3. `const grounding = buildGroundingContext(rules)`.
4. **If `!grounding.grounded` → REFUSE** (`status: 'blocked'`, "can't do this safely — ask a person"),
   never draft ungrounded (GR-3 / ADR-0010 §8).
5. Else inject `grounding.promptBlock` into the draft prompt (and the self-critique prompt), and
   record `grounding.citations` on the run for provenance.

## Seam 2 — Co-Pilot grounding · `lib/domain/copilot-pipeline.ts` · **GATED: copilot-ux lane**

The Co-Pilot assesses free-text use, so its floor is the **whole catalog**, read from the graph for a
single source of truth. A drop-in swap:

- `const standards = await getAllStandardRules()` → `await getCatalogRulesFromGraph()`.
- `buildCitationMap(standards)` is unchanged — `CatalogRule` provides `{ code, citation }`.
- The existing fail-closed (`standards.length === 0` → block) already gives GR-3.

> **Not** tagging the `governance_copilot` skill for GR-1: that would wrongly *narrow* the Co-Pilot
> to one skill's categories. Catalog-wide is the correct design here, not a shortcut.

## `data-protection`: inherent vs runtime

A skill's **inherent** categories are static graph tags (e.g. the thank-you skill always needs
disclosure, logging, human-oversight, accuracy-grounding). `data-protection` is **input-conditional**
— it applies only when the input carries personal data. So it is *not* a static tag: code adds it to
`activeCategories` at run time when the PII step fires, and GR-1's `p_active_categories` unions its
rules in. This keeps the safety call in code and avoids blanket-flagging a nameless template as
sensitive.

## Refuse-on-empty (GR-3) — fail-closed

Every retrieval helper returns `[]` on error *or* on a genuinely empty grounding. For grounding that
is the safe behavior: empty ⇒ `grounded: false` ⇒ the pipeline refuses. An outage degrades to a
refusal, never to an ungrounded verdict.

## Verification

- **Graph queries (done, live):** GR-1 = 11 rules (elevated, human-gate); +`data-protection` > 11;
  unknown skill = 0 (refuse); GR-2 = 1; `graph_catalog_rules` = 16.
- **Pure logic (CI, Node 22):** `graph-grounding.test.ts` — floor/gate, context block, and GR-3
  refuse. (vitest can't run on the laptop's Node 20.11.)
- **Pending (needs the gated wiring):** a live pipeline test that an untagged skill → refuse, and that
  a grounded run carries the promptBlock + citations.

## Done-criteria mapping (Build-Plan line 62)

| Criterion | State |
|---|---|
| Grounding query returns a correct multi-hop answer from the graph | ✅ done |
| Skill + Co-Pilot grounding **use** it | ⏳ pending the two gated seams above |
| Refuse-on-empty verified | ✅ at the query level; live verify pending the wiring |

## Status

- **Built + committed (branch):** GR-1/GR-2/catalog functions, TS retrieval, pure decision +
  `buildGroundingContext`, tests.
- **Gated:** Seam 1 on Lane C's D1 PR merge; Seam 2 on the copilot-ux lane. Branch from `main` after
  those land, and the edits apply cleanly.
