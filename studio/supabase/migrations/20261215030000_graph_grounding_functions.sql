-- Phase 1 / 1d — Graph grounding functions (Closed-RAG retrieval) (ADR-0047).
--
-- The Data-Source retrieval seam for the governance graph. These functions do RETRIEVAL ONLY —
-- they walk the ontology and return the grounded rules. The safety DECISION (the floor and the
-- human-gate) is computed by code in the Domain layer (lib/domain/graph-grounding), and
-- refuse-on-empty is enforced in the Co-Pilot pipeline. This keeps the invariant: code decides
-- safety, the graph only supplies what grounds a skill.
--
-- Security (secure-coding):
--   * SECURITY INVOKER — the selects run as the calling user, so graph_node/graph_edge RLS applies.
--     The global catalog (org_id IS NULL) is readable by any authenticated user; per-org nodes
--     (Phase 3) stay walled to their org via current_org_id(). The function grants no extra reach.
--   * SET search_path = public — pinned, so the function can't be captured by a hijacked path.
--   * Inputs are bound parameters only (never concatenated into SQL).
--   * STABLE, read-only. EXECUTE revoked from PUBLIC and granted to `authenticated` (least privilege).
--
-- Matches the repo's established .rpc() Data-Source pattern (write_audit_event, activate_policy,
-- login_guard, claim_ai_request, …). No DB views are used anywhere in this codebase.

-- ============================================================================
-- GR-1 — Skill grounding (the multi-hop Closed-RAG query)
-- ============================================================================
-- Returns the governance rules that ground a skill: the INHERENT rules reached via the skill's
-- static touches->category edges, UNIONed with the rules of any runtime-ACTIVE categories passed
-- by code (e.g. 'data-protection' when the pipeline's PII step fires). Empty result => the caller
-- must REFUSE (GR-3). Distinct rows; floor/gate are NOT decided here.
create or replace function public.graph_skill_grounding(
  p_skill_key text,
  p_active_categories text[] default '{}'
)
returns table (
  rule_code text,
  category text,
  risk_tier text,
  elevated boolean,
  citation text,
  standard_name text
)
language sql
stable
security invoker
set search_path = public
as $$
  -- Inherent: rules the skill touches via its category tags.
  select distinct
    r.natural_key as rule_code,
    cat.natural_key as category,
    t.natural_key as risk_tier,
    coalesce((t.props->>'elevated')::boolean, false) as elevated,
    (r.props->>'citation') as citation,
    s.natural_key as standard_name
  from graph_node sk
  join graph_edge e_sc on e_sc.src_id = sk.id  and e_sc.edge_type = 'skill_touches_category'
  join graph_node cat  on cat.id = e_sc.dst_id and cat.node_type = 'category'
  join graph_edge e_rc on e_rc.dst_id = cat.id and e_rc.edge_type = 'rule_in_category'
  join graph_node r    on r.id = e_rc.src_id   and r.node_type = 'rule'
  join graph_edge e_rs on e_rs.src_id = r.id    and e_rs.edge_type = 'rule_belongs_to_standard'
  join graph_node s    on s.id = e_rs.dst_id    and s.node_type = 'standard'
  join graph_edge e_rt on e_rt.src_id = r.id    and e_rt.edge_type = 'rule_requires_tier'
  join graph_node t    on t.id = e_rt.dst_id    and t.node_type = 'risk_tier'
  where sk.node_type = 'skill' and sk.natural_key = p_skill_key

  union

  -- Runtime-conditional: rules in any category code activates for this run (e.g. data-protection).
  select distinct
    r.natural_key,
    cat.natural_key,
    t.natural_key,
    coalesce((t.props->>'elevated')::boolean, false),
    (r.props->>'citation'),
    s.natural_key
  from graph_node cat
  join graph_edge e_rc on e_rc.dst_id = cat.id and e_rc.edge_type = 'rule_in_category'
  join graph_node r    on r.id = e_rc.src_id   and r.node_type = 'rule'
  join graph_edge e_rs on e_rs.src_id = r.id    and e_rs.edge_type = 'rule_belongs_to_standard'
  join graph_node s    on s.id = e_rs.dst_id    and s.node_type = 'standard'
  join graph_edge e_rt on e_rt.src_id = r.id    and e_rt.edge_type = 'rule_requires_tier'
  join graph_node t    on t.id = e_rt.dst_id    and t.node_type = 'risk_tier'
  where cat.node_type = 'category' and cat.natural_key = any(p_active_categories);
$$;

revoke all on function public.graph_skill_grounding(text, text[]) from public;
grant execute on function public.graph_skill_grounding(text, text[]) to authenticated;

-- ============================================================================
-- GR-2 — Rule impact (the "what does changing this rule touch?" query)
-- ============================================================================
-- Given a rule, returns the skills grounded by it (skills touching the rule's category) and the
-- use-cases those skills serve. Supports the impact query pinned in 1a. Not yet wired to a caller.
create or replace function public.graph_rule_impact(
  p_rule_code text
)
returns table (
  skill_key text,
  skill_label text,
  category text,
  use_case_key text,
  use_case_label text
)
language sql
stable
security invoker
set search_path = public
as $$
  select distinct
    sk.natural_key as skill_key,
    sk.label as skill_label,
    cat.natural_key as category,
    uc.natural_key as use_case_key,
    uc.label as use_case_label
  from graph_node r
  join graph_edge e_rc on e_rc.src_id = r.id   and e_rc.edge_type = 'rule_in_category'
  join graph_node cat  on cat.id = e_rc.dst_id  and cat.node_type = 'category'
  join graph_edge e_sc on e_sc.dst_id = cat.id and e_sc.edge_type = 'skill_touches_category'
  join graph_node sk   on sk.id = e_sc.src_id   and sk.node_type = 'skill'
  left join graph_edge e_su on e_su.src_id = sk.id and e_su.edge_type = 'skill_serves_use_case'
  left join graph_node uc   on uc.id = e_su.dst_id  and uc.node_type = 'use_case'
  where r.node_type = 'rule' and r.natural_key = p_rule_code;
$$;

revoke all on function public.graph_rule_impact(text) from public;
grant execute on function public.graph_rule_impact(text) to authenticated;
