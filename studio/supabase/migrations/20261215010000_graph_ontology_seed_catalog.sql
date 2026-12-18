-- Phase 1 / 1c — Load the global governance catalog into the graph (ABox) (ADR-0047).
--
-- Projects the existing relational standards catalog (`standard` + `standard_rule`, ADR-0008) into
-- `graph_node` / `graph_edge`. It is written as a PROJECTION from the live tables (never a re-typed
-- copy), so it stays faithful to whatever the standards seeds hold and picks up every rule
-- automatically. Idempotent via ON CONFLICT on the partial unique indexes / the edge triple.
--
-- Scope: the GLOBAL catalog only (org_id = NULL) — the four shared node types and the three catalog
-- edge types. Per-org / preset Skill + UseCase nodes and their touches/serves edges are loaded
-- separately (they carry governance judgment: which categories a Skill touches).
--
-- Runs as a privileged migration (owner role, bypasses the read-only RLS), exactly like the
-- standards seed. In the Supabase SQL Editor, run it WITHOUT RLS (it writes to RLS-protected tables
-- as the privileged owner; there is deliberately no app insert policy).
--
-- Note on casts: `select distinct` resolves a bare literal (an enum label, or NULL) as `text`
-- before the insert cast, which Postgres will not implicitly coerce to an enum / uuid column. So
-- node_type / edge_type literals are cast (::graph_node_type / ::graph_edge_type) and every
-- global-catalog org_id is written as null::uuid.
--
-- Risk-tier model (1c design call, ADR-0010-aligned): a tier node carries whether it is `elevated`
-- (high / sensitive) vs baseline (`all`). It does NOT store a human-gate flag — whether a human gate
-- is required is computed by code from the applicable rules (e.g. the human-oversight category), so
-- the safety decision stays in code, not data.

-- ============================================================================
-- Nodes
-- ============================================================================

-- Standards (3)
insert into graph_node (node_type, natural_key, label, props, org_id)
select
  'standard'::graph_node_type,
  s.name::text,
  case s.name
    when 'nist_ai_rmf' then 'NIST AI RMF'
    when 'eu_ai_act' then 'EU AI Act'
    when 'iso_42001' then 'ISO/IEC 42001'
    else s.name::text
  end,
  jsonb_build_object('framework', s.name::text, 'version', s.version),
  null::uuid
from standard s
on conflict (node_type, natural_key) where org_id is null do nothing;

-- Rules (one per standard_rule row; rule_text + citation live in props, code is the stable key)
insert into graph_node (node_type, natural_key, label, props, org_id)
select
  'rule'::graph_node_type,
  sr.code,
  sr.code,
  jsonb_build_object('rule_text', sr.rule_text, 'citation', sr.citation),
  null::uuid
from standard_rule sr
on conflict (node_type, natural_key) where org_id is null do nothing;

-- Categories (distinct topic buckets)
insert into graph_node (node_type, natural_key, label, props, org_id)
select distinct
  'category'::graph_node_type,
  sr.category,
  sr.category,
  '{}'::jsonb,
  null::uuid
from standard_rule sr
on conflict (node_type, natural_key) where org_id is null do nothing;

-- Risk tiers (distinct) — baseline vs elevated; human-gate is NOT stored (computed by code)
insert into graph_node (node_type, natural_key, label, props, org_id)
select distinct
  'risk_tier'::graph_node_type,
  sr.risk_tier,
  sr.risk_tier,
  case sr.risk_tier
    when 'all' then jsonb_build_object('elevated', false, 'meaning', 'Baseline - always applies')
    when 'high' then jsonb_build_object('elevated', true, 'meaning', 'High-stakes use')
    when 'sensitive' then jsonb_build_object('elevated', true, 'meaning', 'Sensitive personal data')
    else jsonb_build_object('elevated', true, 'meaning', sr.risk_tier)
  end,
  null::uuid
from standard_rule sr
on conflict (node_type, natural_key) where org_id is null do nothing;

-- ============================================================================
-- Edges (all global; joined back to the source rows by stable key)
-- ============================================================================

-- rule --belongs_to--> standard
insert into graph_edge (edge_type, src_id, dst_id, org_id)
select 'rule_belongs_to_standard'::graph_edge_type, rn.id, sn.id, null::uuid
from standard_rule sr
join standard st on st.id = sr.standard_id
join graph_node rn on rn.node_type = 'rule' and rn.natural_key = sr.code and rn.org_id is null
join graph_node sn on sn.node_type = 'standard' and sn.natural_key = st.name::text and sn.org_id is null
on conflict (edge_type, src_id, dst_id) do nothing;

-- rule --in--> category
insert into graph_edge (edge_type, src_id, dst_id, org_id)
select 'rule_in_category'::graph_edge_type, rn.id, cn.id, null::uuid
from standard_rule sr
join graph_node rn on rn.node_type = 'rule' and rn.natural_key = sr.code and rn.org_id is null
join graph_node cn on cn.node_type = 'category' and cn.natural_key = sr.category and cn.org_id is null
on conflict (edge_type, src_id, dst_id) do nothing;

-- rule --requires--> risk_tier (the floor the rule carries)
insert into graph_edge (edge_type, src_id, dst_id, org_id)
select 'rule_requires_tier'::graph_edge_type, rn.id, tn.id, null::uuid
from standard_rule sr
join graph_node rn on rn.node_type = 'rule' and rn.natural_key = sr.code and rn.org_id is null
join graph_node tn on tn.node_type = 'risk_tier' and tn.natural_key = sr.risk_tier and tn.org_id is null
on conflict (edge_type, src_id, dst_id) do nothing;
