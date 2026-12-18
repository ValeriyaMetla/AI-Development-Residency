-- Phase 1 / 1c — Tag the hero Skill into the graph (per-skill ABox) (ADR-0047).
--
-- Adds the "Draft a thank-you note" Skill and a "Thank a donor" UseCase to the graph, plus the
-- skill's grounding edges. This is the per-skill ABox that makes the GR-1 grounding query return a
-- real multi-hop answer.
--
-- GROUNDING DECISION (recorded here per responsible-ai rule 2 — write the costly rules down):
--   Categories a Skill touches come in two kinds:
--     * INHERENT — always true of the skill regardless of input. For a thank-you draft:
--         human-oversight, accountability-logging, transparency-provenance, accuracy-grounding
--         (a thank-you always needs review, logging, AI disclosure, and grounded gift-facts).
--       These are the STATIC skill_touches_category edges below (Option A).
--     * INPUT-CONDITIONAL — true only for a given run's input. `data-protection` applies only when
--       the input actually carries personal data (a real donor name / details). It is therefore
--       NOT a static tag: the governed pipeline's PII step detects personal data at runtime and
--       CODE adds `data-protection` to the run's active categories; the grounding query then
--       includes its rules. This keeps the safety decision in code (the invariant) and avoids
--       blanket-flagging a nameless template as sensitive.
--
-- The hero skill is a GLOBAL preset (skill table has no org_id), so its nodes/edges are global
-- (org_id = NULL). Per-org authored skills (Phase 3) will carry org_id.
--
-- Runs as a privileged migration (owner role). In the Supabase SQL Editor, run WITHOUT RLS.
-- Casts: enum literals -> ::graph_node_type / ::graph_edge_type; global org_id -> null::uuid.

-- ============================================================================
-- Nodes
-- ============================================================================

-- Skill node (projected from the existing global skill catalog row)
insert into graph_node (node_type, natural_key, label, props, org_id)
select
  'skill'::graph_node_type,
  sk.key,
  sk.name,
  jsonb_build_object('key', sk.key, 'is_hero', sk.is_hero),
  null::uuid
from skill sk
where sk.key = 'draft_thank_you'
on conflict (node_type, natural_key) where org_id is null do nothing;

-- UseCase node (a global preset use-case the skill serves)
insert into graph_node (node_type, natural_key, label, props, org_id)
select
  'use_case'::graph_node_type,
  'thank_a_donor',
  'Thank a donor',
  jsonb_build_object('description', 'Write a short, warm thank-you to a donor for a specific gift.'),
  null::uuid
on conflict (node_type, natural_key) where org_id is null do nothing;

-- ============================================================================
-- Edges
-- ============================================================================

-- skill --touches--> category  (the 4 INHERENT categories; data-protection is runtime-only)
insert into graph_edge (edge_type, src_id, dst_id, org_id)
select 'skill_touches_category'::graph_edge_type, sn.id, cn.id, null::uuid
from graph_node sn
join graph_node cn
  on cn.node_type = 'category'
  and cn.org_id is null
  and cn.natural_key in (
    'human-oversight',
    'accountability-logging',
    'transparency-provenance',
    'accuracy-grounding'
  )
where sn.node_type = 'skill' and sn.natural_key = 'draft_thank_you' and sn.org_id is null
on conflict (edge_type, src_id, dst_id) do nothing;

-- skill --serves--> use_case
insert into graph_edge (edge_type, src_id, dst_id, org_id)
select 'skill_serves_use_case'::graph_edge_type, sn.id, un.id, null::uuid
from graph_node sn
join graph_node un on un.node_type = 'use_case' and un.natural_key = 'thank_a_donor' and un.org_id is null
where sn.node_type = 'skill' and sn.natural_key = 'draft_thank_you' and sn.org_id is null
on conflict (edge_type, src_id, dst_id) do nothing;
