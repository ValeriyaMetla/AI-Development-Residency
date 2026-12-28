-- ADR-0057 — Project authored Skills into the standards graph (trigger-based, strict floor).
--
-- An authored Skill lives in skill_definition (ADR-0050) but has NO node in the governance graph
-- (ADR-0047); only the hero was hand-seeded. So graph_skill_grounding() returns empty for an
-- authored Skill, and the pipeline's refuse-on-empty (Closed-RAG, ADR-0014) would BLOCK every
-- authored Skill. This migration projects each per-org authored Skill into the graph from its own
-- category_hints, so it grounds against the real standards. Zero valid categories => zero edges =>
-- empty grounding => refuse-on-empty blocks the run (STRICT, fail-closed).
--
-- WHY A TRIGGER (not app code): the graph tables have a SELECT-only RLS policy and no app write
-- policy ("seeded by privileged migration" — see the graph_node comment). Authored-Skill writes
-- run AS THE SIGNED-IN USER (ADR-0009/0050, no service-role key), so an ordinary write to the graph
-- is denied by RLS. A SECURITY DEFINER trigger is the single privileged writer; it fires no matter
-- which code path writes the Skill, atomically with the write.
--
-- SECURITY (ADR-0057 §5; secure-coding): SECURITY DEFINER + search_path pinned; tenant derived
-- STRICTLY from NEW.org_id (the row the skill_definition insert/update policy already validated as
-- = current_org_id()), never from a session variable; NO dynamic SQL (category_hints is matched by
-- set-membership against existing category nodes, never interpolated); per-org only (system Skills,
-- org_id NULL, keep their curated seed untouched). This is the single writer of per-org skill nodes
-- and their skill_touches_category edges.
--
-- SUPABASE SQL EDITOR: this migration writes privileged graph rows (which have no write policy) and
-- runs the backfill as owner -> pick "Run without RLS".

-- ============================================================================
-- Projection trigger function (the privileged, pinned writer)
-- ============================================================================
create or replace function public.graph_project_authored_skill()
  returns trigger
  language plpgsql
  security definer
  set search_path = public, pg_temp
as $$
declare
  v_skill_node_id uuid;
begin
  -- Per-org authored Skills only. System Skills (org_id NULL = the hero) keep their curated static
  -- seed; never project them here (ADR-0057 §6). Also the catalog CHECK forbids global non-catalog
  -- churn, so this early return is both a scope and a safety guard.
  if NEW.org_id is null then
    return NEW;
  end if;

  -- 1) Upsert the per-org skill node. natural_key = the Skill's lookup key (what the grounding RPC
  --    and the pipeline both resolve by). Idempotent on the per-org partial unique index.
  insert into public.graph_node (node_type, natural_key, label, props, org_id)
  values (
    'skill'::graph_node_type,
    NEW.key,
    NEW.name,
    jsonb_build_object('key', NEW.key, 'is_hero', false),
    NEW.org_id
  )
  on conflict (org_id, node_type, natural_key) where org_id is not null
    do update set label = excluded.label, props = excluded.props
  returning id into v_skill_node_id;

  -- 2) Add skill_touches_category edges for hints that resolve to a REAL global category node.
  --    An unknown hint matches no category node and so binds nothing (silently dropped). The match
  --    is set-membership, never SQL built from the hint text (injection-safe).
  insert into public.graph_edge (edge_type, src_id, dst_id, org_id)
  select 'skill_touches_category'::graph_edge_type, v_skill_node_id, c.id, NEW.org_id
  from public.graph_node c
  where c.node_type = 'category'
    and c.org_id is null
    and c.natural_key = any (NEW.category_hints)
  on conflict (edge_type, src_id, dst_id) do nothing;

  -- 3) Reconcile: remove this Skill's edges whose category is no longer named (incl. all of them
  --    when category_hints is empty -> zero edges -> strict block downstream).
  delete from public.graph_edge e
  using public.graph_node c
  where e.src_id = v_skill_node_id
    and e.edge_type = 'skill_touches_category'
    and e.dst_id = c.id
    and not (c.natural_key = any (NEW.category_hints));

  return NEW;
end;
$$;

comment on function public.graph_project_authored_skill() is
  'ADR-0057: privileged, single writer that projects a per-org authored Skill (skill_definition) into the governance graph as a skill node + skill_touches_category edges from category_hints. Tenant from NEW.org_id; search_path pinned; no dynamic SQL.';

-- Least privilege: the trigger mechanism runs this regardless of the invoker's EXECUTE grant, so
-- revoke the ambient PUBLIC execute (no one should call it directly).
revoke all on function public.graph_project_authored_skill() from public;

-- ============================================================================
-- Trigger: fire when the Skill's identity, name, or category binding changes.
-- ============================================================================
drop trigger if exists skill_definition_graph_projection on public.skill_definition;
create trigger skill_definition_graph_projection
  after insert or update of category_hints, key, name on public.skill_definition
  for each row
  execute function public.graph_project_authored_skill();

-- ============================================================================
-- Backfill: project per-org authored Skills that already exist (idempotent). Set-based, insert-only
-- (never-projected Skills have no stale edges to reconcile). Runs as owner, bypassing RLS.
-- ============================================================================
insert into public.graph_node (node_type, natural_key, label, props, org_id)
select 'skill'::graph_node_type, sd.key, sd.name,
       jsonb_build_object('key', sd.key, 'is_hero', false), sd.org_id
from public.skill_definition sd
where sd.org_id is not null
on conflict (org_id, node_type, natural_key) where org_id is not null
  do update set label = excluded.label, props = excluded.props;

insert into public.graph_edge (edge_type, src_id, dst_id, org_id)
select 'skill_touches_category'::graph_edge_type, sn.id, c.id, sd.org_id
from public.skill_definition sd
join public.graph_node sn
  on sn.node_type = 'skill' and sn.org_id = sd.org_id and sn.natural_key = sd.key
join public.graph_node c
  on c.node_type = 'category' and c.org_id is null and c.natural_key = any (sd.category_hints)
where sd.org_id is not null
on conflict (edge_type, src_id, dst_id) do nothing;

-- ============================================================================
-- VERIFY (manual; NOT executed by this migration and NOT run in CI — the repo has no SQL test
-- harness, so authored-Skill projection is verified by this scripted live run in the SQL editor).
-- Run inside a transaction you ROLLBACK so nothing is left behind.
-- ============================================================================
/*
begin;
  -- Use any real org as the tenant under test.
  insert into public.skill_definition
    (org_id, key, name, description, version, status,
     purpose, instructions, grounding_rule, done_criteria, category_hints)
  select id, 'verify_skill_0057', 'verify-skill-0057', 'verify', '1.0.0', 'active',
         'p', 'i', 'g', 'dc',
         array['data-protection', 'human-oversight', 'not-a-real-category']
  from public.org
  limit 1;

  -- NOTE: the test row is identified by `name` (not `key`) in the steps below, so the secret
  -- scanner's generic-api-key rule doesn't misread `key = '<id>'` as an API key. Keep it `name`.

  -- (a) exactly ONE skill node, scoped to the test org (tenant isolation).
  -- (b) exactly 2 edges: the two valid categories; the unknown hint bound nothing.
  select n.org_id, count(e.id) as edges
  from public.graph_node n
  left join public.graph_edge e
    on e.src_id = n.id and e.edge_type = 'skill_touches_category'
  where n.node_type = 'skill' and n.natural_key = 'verify_skill_0057'
  group by n.org_id;                                   -- expect: 1 row, edges = 2

  -- (c) shrink the hints -> edges reconcile DOWN to 1.
  update public.skill_definition
    set category_hints = array['data-protection']
  where name = 'verify-skill-0057';
  select count(*) as edges_after_shrink
  from public.graph_edge e
  join public.graph_node n on n.id = e.src_id
  where n.natural_key = 'verify_skill_0057'
    and e.edge_type = 'skill_touches_category';         -- expect: 1

  -- (d) empty hints -> ZERO edges -> grounding empty -> pipeline refuses (STRICT floor).
  update public.skill_definition set category_hints = '{}' where name = 'verify-skill-0057';
  select count(*) as edges_when_untagged
  from public.graph_edge e
  join public.graph_node n on n.id = e.src_id
  where n.natural_key = 'verify_skill_0057';            -- expect: 0

  -- (e) grounding returns rules only while tagged (re-tag then call the RPC).
  update public.skill_definition
    set category_hints = array['data-protection', 'human-oversight']
  where name = 'verify-skill-0057';
  select count(*) as grounded_rules
  from public.graph_skill_grounding('verify_skill_0057', array[]::text[]);  -- expect: > 0
rollback;
*/
