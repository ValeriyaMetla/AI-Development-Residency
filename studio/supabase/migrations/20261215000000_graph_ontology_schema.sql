-- Phase 1 / 1c — Governance ontology: property-graph schema (ADR-0047, supersedes ADR-0046).
--
-- Stores the governance ontology as a PROPERTY GRAPH inside Supabase: two generic tables,
-- `graph_node` and `graph_edge`, holding the node types and edge types named in 1a. This is the
-- SHAPE only (the TBox); the ontology DATA (the ABox) is loaded by a later seed migration, which
-- projects today's `standard` / `standard_rule` into graph nodes + edges (the existing relational
-- tables stay the seed source; grounding is repointed to the graph in 1d).
--
-- Access model (reuses the proven patterns from 20261112010000_rls_policies.sql):
--   * GLOBAL CATALOG nodes/edges (standard, rule, category, risk_tier) carry org_id = NULL and are
--     readable by any authenticated user — the shared safety floor, same pattern as `skill`/`standard`.
--   * PER-ORG nodes/edges (skill/use_case/policy when authored by an org) carry org_id and are
--     readable only within that org, via current_org_id().
--   * NO write policy for the app: like the standards catalog, the graph is populated by privileged
--     seed migrations (which bypass RLS). Per-org authoring writes arrive with Phase 3 (Lane C).
--
-- Invariant (ADR-0010 / ADR-0047): risk_tier nodes carry the required FLOOR + human-gate; the
-- Co-Pilot's EU-ladder VERDICT stays deterministic Domain code. The graph supplies the floor; code
-- decides the verdict. Nothing here moves a safety decision into data.
--
-- ADRs: 0047 (this store), 0003 (DB only via Data-Source), 0008/0009 (seed source), 0010 (tier by
-- code), 0013 (Supabase + RLS), 0023 (migrations in repo).

-- ============================================================================
-- Enums (fixed node/edge vocabularies)
-- ============================================================================
-- `org` is NOT a node type: tenancy is the org_id column + RLS, and no query walks to an Org node,
-- so an explicit Org node would duplicate the `org` table for no traversal. (1a design refinement.)
create type graph_node_type as enum (
  'standard',
  'rule',
  'category',
  'risk_tier',
  'skill',
  'use_case',
  'policy'
);

-- Edge types name both endpoints so an edge is unambiguous and mis-wiring is self-evident.
create type graph_edge_type as enum (
  'skill_touches_category',
  'skill_serves_use_case',
  'rule_in_category',
  'rule_belongs_to_standard',
  'rule_requires_tier',
  'policy_adopts_rule'
);

-- ============================================================================
-- graph_node — the "things" (TBox types above; ABox rows loaded by the seed)
-- ============================================================================
create table graph_node (
  id uuid primary key default gen_random_uuid(),
  node_type graph_node_type not null,
  -- Stable business key within its type + tenancy (e.g. rule code 'nist-human-oversight',
  -- category 'human-oversight', skill key 'draft_thank_you'). Lets the seed be idempotent and
  -- lets edges be wired by key before ids are known.
  natural_key text not null,
  label text not null,
  -- Type-specific attributes, kept off the generic columns:
  --   standard  : { framework, version }      rule      : { rule_text, citation }
  --   risk_tier : { rank, requires_human_gate } category : {}
  --   skill     : { key, is_hero }             use_case  : { description }   policy : { version, status }
  props jsonb not null default '{}'::jsonb,
  -- NULL = global catalog (shared by all orgs); set = owned by one org (per-org, RLS-scoped).
  org_id uuid references org (id) on delete cascade,
  created_at timestamptz not null default now(),
  -- The shared safety catalog may NEVER be org-scoped (protects the universal floor). Skills,
  -- use-cases and policies may be global presets (NULL) or per-org (set).
  constraint graph_node_catalog_is_global
    check (node_type not in ('standard', 'rule', 'category', 'risk_tier') or org_id is null)
);
comment on table graph_node is
  'A node in the governance ontology (ADR-0047). org_id NULL = global catalog; set = per-org. Seeded by privileged migration; no app write policy.';
-- One identity per (type, key) in the global catalog, and per (org, type, key) for per-org nodes.
create unique index graph_node_global_key_uq
  on graph_node (node_type, natural_key) where org_id is null;
create unique index graph_node_org_key_uq
  on graph_node (org_id, node_type, natural_key) where org_id is not null;
create index graph_node_type_idx on graph_node (node_type);
create index graph_node_org_id_idx on graph_node (org_id);

-- ============================================================================
-- graph_edge — the "links" (directed, src -> dst)
-- ============================================================================
create table graph_edge (
  id uuid primary key default gen_random_uuid(),
  edge_type graph_edge_type not null,
  src_id uuid not null references graph_node (id) on delete cascade,
  dst_id uuid not null references graph_node (id) on delete cascade,
  -- NULL = global edge (between two catalog nodes); set = per-org edge (equals the per-org endpoint's
  -- org). Carried on the edge so RLS needs no join.
  org_id uuid references org (id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint graph_edge_no_self_loop check (src_id <> dst_id)
);
comment on table graph_edge is
  'A directed edge (src -> dst) in the governance ontology (ADR-0047). Endpoint-type correctness is enforced by the privileged seed (the only writer); a validation trigger can be added if per-org authoring ever writes edges (Phase 3).';
create unique index graph_edge_triple_uq on graph_edge (edge_type, src_id, dst_id);
-- Traversal both directions, filtered by edge type (GR-1 walks src->dst; GR-2 walks dst->src).
create index graph_edge_src_type_idx on graph_edge (src_id, edge_type);
create index graph_edge_dst_type_idx on graph_edge (dst_id, edge_type);
create index graph_edge_org_id_idx on graph_edge (org_id);

-- ============================================================================
-- Default-deny RLS — enable now; read policies below; NO write policy (seed-only writer)
-- ============================================================================
alter table graph_node enable row level security;
alter table graph_edge enable row level security;

-- Read a node if it is global (org_id NULL) or belongs to your org.
drop policy if exists "graph_node_select_global_or_org" on public.graph_node;
create policy "graph_node_select_global_or_org"
  on public.graph_node for select
  to authenticated
  using (org_id is null or org_id = public.current_org_id());

-- Same rule for edges.
drop policy if exists "graph_edge_select_global_or_org" on public.graph_edge;
create policy "graph_edge_select_global_or_org"
  on public.graph_edge for select
  to authenticated
  using (org_id is null or org_id = public.current_org_id());
