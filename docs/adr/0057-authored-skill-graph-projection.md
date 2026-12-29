# ADR-0057: Project authored Skills into the standards graph (trigger-based, strict floor)

- **Status:** Proposed
- **Date:** 2026-12-27
- **Index summary:** A privileged DB trigger projects each authored Skill into the governance graph (a per-org `skill` node + `skill_touches_category` edges from its `category_hints`), so authored Skills ground against the real standards; zero valid categories → empty grounding → refuse-on-empty blocks the run (strict, fail-closed). _(Proposed)_

> Relates to ADR-0047 (governance graph store + grounding), ADR-0050 (`skill_definition` store), ADR-0049 (authored-Skill format), ADR-0009 (org tenancy / write-as-signed-in-user), ADR-0003 (DB only via the Data-Source layer), ADR-0010 (risk-tier), ADR-0014 (refuse-on-empty / Closed-RAG). Number follows the Release 2.0 ledger; the ADR index is generated and CI-gated (ADR-0053).

## Context

ADR-0047 made the governance graph the grounding source: `graph_skill_grounding(p_skill_key, p_active_categories)` walks a `skill` node → `skill_touches_category` → category → rules → standard/risk_tier, and the pipeline **refuses on empty grounding** (Closed-RAG, ADR-0014). Today only the **hero** Skill has a `skill` node (hand-seeded, global, in `20261215020000_graph_ontology_seed_hero_skill.sql`).

ADR-0050 then introduced the per-org **`skill_definition`** store — the real home of authored Skills — carrying `category_hints text[]`, documented there as **display-only** ("was `SkillDef.relevantCategories`"). The pipeline already resolves authored Skills by `key` and calls grounding with that key.

The gap: **an authored Skill has no `skill` node**, so `graph_skill_grounding` returns empty for it, and refuse-on-empty would **block every authored Skill**. The authoring subsystem (the Guided Skill Builder, ADR-0056) can create Skills that cannot run. `category_hints` is the author's own statement of which governed categories the Skill touches — exactly the binding the graph needs — but nothing elevates it from display into the graph.

Two hard constraints from the existing schema shape the solution:

1. **`graph_node` / `graph_edge` have a SELECT-only RLS policy — no app write policy** (they are "seeded by privileged migration" only; the `graph_node` comment says so explicitly). An ordinary authenticated write to the graph is denied by RLS.
2. Authored-Skill writes run **as the signed-in user** (ADR-0009/0050; no service-role key). So whatever projects into the graph must carry its own privilege and must derive the tenant from trusted data, not from a spoofable session value.

The graph only _supplies what grounds a Skill_ (retrieval). It must not become a place that _decides safety_ — code (the pipeline) still owns refuse-on-empty and the human gate. This ADR keeps that invariant.

## Decision

1. **A Postgres trigger projects each authored Skill into the graph.** On `INSERT` and on `UPDATE OF category_hints, key, name` of `skill_definition`, a trigger reconciles the Skill's graph projection so the derived graph always matches the authored source.

2. **Project a `skill` node keyed by `skill_definition.key`.** Upsert a `graph_node` of `node_type = 'skill'`, `natural_key = NEW.key`, `label = NEW.name`, `props = {key, is_hero:false}`, `org_id = NEW.org_id`, idempotent on the existing `(org_id, node_type, natural_key)` partial unique index. `natural_key = key` is required — the grounding RPC and the pipeline both resolve by that same key.

3. **Reconcile `skill_touches_category` edges set-based against real category nodes.** The Skill node links to exactly the **global** category nodes whose `natural_key` is a member of `NEW.category_hints`:
   - edges for categories in `category_hints` that resolve to a real category node are inserted (idempotent on the edge triple unique index),
   - edges no longer named are deleted,
   - a hint that matches **no** category node **binds nothing** — it is silently dropped (not an error).

   The match is a set-membership (`natural_key = any(NEW.category_hints)`), **never** SQL built from the hint text — so it is injection-safe, and "unknown hint → no edge" is the same mechanism as the strict floor below.

4. **Zero valid categories → strict block (fail-closed).** If a Skill resolves to zero category edges (empty or all-unknown `category_hints`), its grounding is empty and the **existing refuse-on-empty guard blocks the run** — no baseline floor, no default rules. This keeps refuse-on-empty a true guard and forces authors to declare what their Skill touches. The _generic_ refuse message stands for now; a tailored author-facing message ("tag this Skill with at least one governed category to activate it") is a **seam handed to the Guided Skill Builder / Co-Pilot lane**, not owned here (Lane B owns data/graph, not builder UI copy).

5. **The projection is a privileged, pinned, tenant-safe `SECURITY DEFINER` trigger function.** Because the graph has no app write policy, the trigger function is owned by the migration owner and bypasses RLS to write the graph. It is constrained so that privilege cannot be abused:
   - **tenant derived strictly from `NEW.org_id`** (the row the `skill_definition` insert/update policy already validated as `= current_org_id()`), never from a session variable;
   - `search_path` pinned to `public, pg_temp`;
   - no dynamic SQL; a fixed, minimal body;
   - it is the **single writer** of per-org `skill` nodes and their `skill_touches_category` edges (one owner per check).

6. **Scope the trigger to per-org authored Skills (`org_id IS NOT NULL`).** System Skills (the hero, `org_id IS NULL`) keep their hand-curated static seed untouched, so this change has zero blast radius on the live hero grounding. The trigger returns early for a system Skill.

## Alternatives considered

- **App-layer projection in the Data-Source layer (TypeScript)** — rejected: it hooks the Skill-write path the builder lane owns (collision), and any write path that forgets to call it silently un-grounds a Skill. The trigger fires no matter who writes the row, atomically with the write.
- **On-read with no persisted node** (compute grounding from `category_hints` at query time, no graph node) — rejected: keeps authored Skills out of the graph, so `graph_rule_impact` and any catalog reasoning can't see them; duplicates the walk the RPC already does.
- **Baseline floor for zero categories** (never-empty: fall back to a default rule set) — rejected: it masks mis-tagging, lets an under-declared Skill run on rules it never named, and hollows out refuse-on-empty. Strict block is the safety-positive choice.
- **Add a narrow INSERT/UPDATE RLS policy on the graph tables** so an ordinary user write succeeds instead of `SECURITY DEFINER` — rejected: widens the graph's write surface for every authenticated user and breaks the "seeded by privileged path only" property; a single pinned definer function is a smaller, auditable boundary.

## Consequences

- **Positive:** authored Skills ground against the real standards automatically on save — no manual seeding; refuse-on-empty stays a meaningful guard; projection is atomic and collision-free with the builder lane's write path; the graph gains authored Skills for impact/catalog reasoning; the privileged surface is one small, pinned function.
- **Negative (safety-positive behavior change):** an authored Skill with no valid category is **blocked, not run on a default** — authors must tag it. This is intended fail-closed behavior, but it is a visible gate the builder UX must explain (the seam in Decision §4).
- **Negative:** projection logic lives in SQL (a `SECURITY DEFINER` trigger), which is less visible than TS and demands careful review of `search_path` and tenant derivation. A bug here is a tenancy risk. Because the repo has no SQL test harness in CI, the trigger is verified by a scripted live run in Supabase (shipped in the migration as a commented `VERIFY` block), not by an automated gate — this is called out honestly, not hidden.
- **Neutral:** `category_hints` graduates from display-only (ADR-0050) to a grounding binding — a semantic change this ADR records (ADR-0050 stays immutable; this is the forward record).
- **Neutral:** the hero remains seeded statically; two projection paths exist (curated global seed + per-org trigger) by deliberate scope choice (§6).

## Implementation plan (INVEST tasks — Lane B)

1. **Trigger migration** — `graph_project_authored_skill()` `SECURITY DEFINER`, `search_path` pinned, + trigger on `skill_definition` (INSERT, UPDATE OF category_hints/key/name; returns early when `org_id IS NULL`). Done = upsert node + reconcile edges, set-based.
2. **Backfill** — one-time set-based projection of existing per-org authored Skills in the same migration (idempotent), so Skills authored before the trigger also ground.
3. **Security requirements (testable):** (a) a Skill authored by org A projects nodes/edges with `org_id = A` only; (b) no cross-tenant node/edge is ever written; (c) an unknown `category_hint` creates no edge; (d) `search_path` is pinned; (e) no dynamic SQL. Each a pass/fail check in the `VERIFY` block.
4. **Verification** — a commented `VERIFY` block in the migration proving: insert → node + edges; update shrinking hints → edges removed; all-unknown hints → zero edges; and that `graph_skill_grounding` returns rules for a tagged authored Skill and empty for an untagged one (→ pipeline refuses, strict).
5. **Docs** — add the projection to the Lane B 1d grounding-integration note.

Owner: Lane B. The tailored zero-category author message (§4 seam) is handed to the Guided Skill Builder / Co-Pilot lane.
