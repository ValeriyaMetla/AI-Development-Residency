# ADR-0046: Keep the relational schema; adopt a knowledge graph only on a real multi-hop need

**Index summary:** Keep the relational Supabase schema as the source of truth for the governance relationships; adopt a knowledge graph only on a real multi-hop requirement (YAGNI, tested against requirements) _(Superseded by ADR-0047)_

- **Status:** Superseded by ADR-0047
- **Date:** 2026-12-01

> **Superseded 2026-12-15 by [ADR-0047](0047-governance-ontology-as-property-graph.md).** This
> ADR deferred the knowledge graph until a real multi-hop requirement appeared, tested against
> requirements (YAGNI). That requirement has now been named — the GR-1 grounding walk
> (`Skill → Category → Rule → Standard / RiskTier`) and the GR-2 impact fan-out — so the graph
> is adopted in ADR-0047. The reasoning below stands as the record of why the graph was
> *correctly* deferred until the requirement existed.

## Context

The Studio's governance data forms a natural graph of relationships —
Skill → Rule → Standard → UseCase → RiskTier — and the course raised the idea that "every
product should have a knowledge graph / ontology." The existing app already stores these
relationships as relational tables in Supabase (ADR-0013), with the standards library and policy
models defined relationally (ADR-0008, ADR-0009) and all access server-side through the
Data-Source layer (ADR-0003).

The decision this ADR records: do the governance relationships need a knowledge-graph store now,
or does the relational schema still fit? The teacher's own framing is the test — the choice
"should come from requirements; do I even need to build it?" (YAGNI). A knowledge graph earns
its cost when queries are genuinely multi-hop and the shape is open-ended; a fixed, shallow set
of joins does not need one.

## Decision

1. **Keep the relational Supabase schema** as the single source of truth for the governance
   relationships (ADR-0013, ADR-0008, ADR-0009). The current queries are shallow, fixed joins —
   well within what relational tables handle clearly.
2. **Adopt a knowledge graph only when a real multi-hop requirement appears** — a query that must
   traverse an arbitrary number of relationship hops, or an ontology whose shape users extend at
   runtime. Test any such need against requirements before building, not by default.
3. **No data migration or new store now.** This is a "don't build it yet" decision; it changes no
   schema and adds no dependency.

## Alternatives considered

- **Adopt a knowledge graph now.** Rejected: no current requirement needs multi-hop traversal or
  a runtime-extensible ontology; it would add a second data store, a second access path (widening
  the surface ADR-0003 keeps narrow), and migration cost for no present gain.
- **Rule it out permanently.** Rejected: the governance relationships are genuinely graph-shaped,
  so a future multi-hop requirement (e.g. "trace every rule affected by a standard change across
  policies and use-cases") could justify one. This ADR keeps that door open, gated on a real need.

## Consequences

- **Positive:** no new store, migration, or dependency; the single-source-of-truth and
  server-side-only access (ADR-0003, ADR-0013) are preserved; the decision is grounded in a
  requirement test, not a default, matching the teacher's "comes from requirements" steer.
- **Negative (accepted):** if a multi-hop requirement does arrive, modeling it on relational
  tables first and migrating later costs more than having started graph-native — a bet that the
  requirement is unlikely enough to be worth deferring.
- **Neutral:** the relationships remain graph-*shaped* in meaning while stored relationally;
  adopting a graph later would be a new superseding ADR, not an edit of this one.
