# ADR-0047: Store the governance ontology as a property graph (`graph_node` + `graph_edge`) in Supabase

**Index summary:** Store the governance ontology as a property graph (`graph_node` + `graph_edge`) in Supabase: the two named queries (GR-1 grounding walk, GR-2 impact fan-out) justify a graph; one store + reused RLS, floor in graph / verdict in code (supersedes ADR-0046) _(Proposed)_

- **Status:** Proposed
- **Date:** 2026-12-15
- **Supersedes:** ADR-0046

## Context

The Studio's governance data is a graph of relationships — Skill → Category → Rule →
Standard → RiskTier, plus Policy → Rule. ADR-0046 (Proposed) deliberately kept these
relational and said a knowledge graph should be adopted *only when a real multi-hop
requirement appears, tested against requirements* (YAGNI).

Lane B's Wave 1 named that requirement. Two queries are now pinned as the grounding
seam's definition of done (Phase 1 / 1a):

- **GR-1 (grounding):** for a Skill or UseCase, walk `Skill → Category → Rule → Standard /
  RiskTier` to return the applicable cited rules and the required floor.
- **GR-2 (impact):** for a changed Standard or Rule, return every affected Skill, UseCase
  and Policy in one traversal.

GR-1 is a reusable fixed multi-hop walk; GR-2 is a fan-out across four relationship types.
Both are awkward and repetitive as ad-hoc relational joins or recursive SQL rebuilt per
question. This decision records how the ontology is stored, under the existing constraints:
one store with a narrow access surface (ADR-0003), Supabase + default-deny RLS (ADR-0013),
the standards and policy models (ADR-0008, ADR-0009), the Co-Pilot's tier-by-code rule
(ADR-0010), and the invariant that code — never data or the model — decides safety.

## Decision

We will store the governance ontology as a **property graph inside Supabase**: two tables,
`graph_node` (id, `node_type`, natural key, label, `props` jsonb, nullable `org_id`) and
`graph_edge` (id, `edge_type`, `src_id`, `dst_id`, nullable `org_id`), holding the eight
node types and six edge types named in 1a.

- **Tenancy + RLS reuse:** global-catalog nodes/edges (`Standard`, `Rule`, `Category`,
  `RiskTier`) carry no `org_id` and are read-only to all authenticated users (the existing
  standards-catalog pattern). Per-org nodes/edges (`Skill`, `UseCase`, `Policy`, `Org`)
  carry `org_id` and reuse the per-org default-deny RLS. No new access model.
- **Queries live in Data-Source:** GR-1 and GR-2 run as bounded traversals in a graph
  module in the Data-Source layer — the only layer that touches the DB (ADR-0003 Leak Test).
- **Floor vs. verdict (invariant):** `RiskTier` nodes hold the required *floor*
  (`all` / `high` / `sensitive`) and a human-gate attribute. The Co-Pilot's EU-ladder
  *verdict* (`minimal`/`limited`/`high`/`prohibited`) stays deterministic Domain code
  (ADR-0010): the graph supplies the floor, code decides the verdict.
- **Closed-RAG:** grounding refuses when a traversal returns zero rules (GR-3); every
  citation resolves to a real node and is never model-authored (GR-4).
- **Migration path (1c/1d):** the existing `standard` / `standard_rule` (and `skill` /
  `policy`) tables remain the seed source; 1c projects them into the graph, and 1d switches
  grounding to read the graph behind a compatibility path so current consumers
  (`copilot-pipeline`, `policy-seed`, `policy-publish`, `rule-suggestion-service`) keep
  working until repointed.

## Alternatives considered

- **Relational graph — keep the typed tables and add join tables + a query layer.** Rejected:
  it meets GR-1/GR-2 but blurs whether a graph was built at all (a weak basis for superseding
  ADR-0046), and needs a new join table per new relationship type; the generic node/edge model
  is cleaner, matches the build plan, and makes the schema (TBox) vs. data (ABox) split crisp.
- **A separate RDF/SPARQL triplestore.** Rejected: the named queries are bounded and
  fixed-shape, so a triplestore's arbitrary-depth / runtime-shape power goes unused. It adds a
  second data store, a second access path (widening the surface ADR-0003 keeps narrow), a
  second RLS/security model, plus sync and cost. Growth in orgs/skills/presets is a *volume*
  concern Postgres handles with indexes + RLS — not a reason for a triplestore.
- **Keep relational only (ADR-0046 unchanged).** Rejected: the real multi-hop requirement
  ADR-0046 was waiting for has arrived and is named (GR-1/GR-2).

## Consequences

- **Positive:** one store, reused RLS, narrow surface (ADR-0003 / ADR-0013 preserved); an
  honest, first-class knowledge graph for the deliverable; GR-1/GR-2 run as bounded
  traversals; the safety invariant holds (floor in graph, verdict in code — ADR-0010);
  extensible for Phase-3 authored Skills (new node/edge *types* are new rows, not new tables);
  refuse-on-empty and no-fabrication enforced at a single seam.
- **Negative (the point):** generic node/edge tables give up column-level typing — mitigated
  by a `node_type`/`edge_type` CHECK, the `props` jsonb, and a code-level mapper in
  Data-Source. Variable-depth traversal in SQL is clumsy — but ours are fixed-depth, so this
  only bites if a future open-ended query appears, which would itself be a new superseding ADR.
  A migration + consumer repoint is required (the "replace the relational lookup" scope),
  carrying churn risk on a seam other lanes read — mitigated by the seed-and-shim path (1c/1d)
  and single-lane ownership of the seam.
- **Neutral:** the rule-floor vocabulary (`all`/`high`/`sensitive`) stays deliberately
  distinct from the Co-Pilot EU-ladder verdict; the `standard` / `standard_rule` tables may
  remain as the global catalog's seed source rather than being dropped (settled in 1c); this
  decision reopens only on a genuinely open-ended or variable-depth requirement — the door
  ADR-0046 kept open.
