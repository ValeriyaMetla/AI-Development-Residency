-- Phase 1 / 1d — Graph-backed catalog read (ADR-0047).
--
-- Returns the whole GLOBAL governance catalog FROM THE GRAPH (not the relational standard_rule
-- table), for catalog-wide citation grounding — the Co-Pilot's floor. This lets the Co-Pilot and the
-- per-skill grounding share ONE source of truth (the graph), rather than the Co-Pilot reading the
-- table while skills read the graph.
--
-- Retrieval only; no safety decision here. Does NOT return standard_rule.id — callers that need the
-- id to write policy_rule.standard_rule_id (policy seed/publish) stay on the relational helper.
--
-- Security (secure-coding): SECURITY INVOKER (RLS applies; catalog is org_id IS NULL, readable by
-- any authenticated user), pinned search_path, STABLE, EXECUTE revoked from public + granted to
-- authenticated. Matches the repo's .rpc() pattern.

create or replace function public.graph_catalog_rules()
returns table (
  code text,
  category text,
  risk_tier text,
  citation text,
  standard_name text
)
language sql
stable
security invoker
set search_path = public
as $$
  select distinct
    r.natural_key as code,
    cat.natural_key as category,
    t.natural_key as risk_tier,
    (r.props->>'citation') as citation,
    s.natural_key as standard_name
  from graph_node r
  join graph_edge e_rc on e_rc.src_id = r.id and e_rc.edge_type = 'rule_in_category'
  join graph_node cat  on cat.id = e_rc.dst_id and cat.node_type = 'category'
  join graph_edge e_rt on e_rt.src_id = r.id and e_rt.edge_type = 'rule_requires_tier'
  join graph_node t    on t.id = e_rt.dst_id and t.node_type = 'risk_tier'
  join graph_edge e_rs on e_rs.src_id = r.id and e_rs.edge_type = 'rule_belongs_to_standard'
  join graph_node s    on s.id = e_rs.dst_id and s.node_type = 'standard'
  where r.node_type = 'rule' and r.org_id is null
  order by r.natural_key;
$$;

revoke all on function public.graph_catalog_rules() from public;
grant execute on function public.graph_catalog_rules() to authenticated;
