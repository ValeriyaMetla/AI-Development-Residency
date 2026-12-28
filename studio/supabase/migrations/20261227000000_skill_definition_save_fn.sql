-- D5 - Guided Skill Builder: the atomic create-or-replace draft writer (ADR-0056).
--
-- One guarded write door for authoring a GovernedSkill into the normalized store (ADR-0050).
-- D1 blocks ALL client deletes at the RLS layer (no delete policy; the child tables have no
-- update policy) - a deliberate "nothing deletes from the client" safety choice. But editing a
-- draft (ADR-0056) must REPLACE its child rows, which needs deletes. So the replace runs inside
-- this SECURITY DEFINER function, which enforces ownership ITSELF instead of relying on RLS:
--   * acts only within the caller's org (org_id = current_org_id() - auth.uid() is request-scoped,
--     so this resolves to the CALLER's org even under SECURITY DEFINER);
--   * writes/replaces only a DRAFT row - never an active/approved Skill, a system Skill, or
--     another org's (approved Skills stay immutable from the builder; re-versioning is Wave 2);
--   * SET search_path = public (pinned, can't be hijacked);
--   * the payload is a single bound jsonb parameter (never concatenated into SQL).
-- Net: client-side deletes stay blocked everywhere; the controlled draft-replace happens only
-- through this one audited door (secure-coding rules 3 and 15 - least privilege, one owner per
-- check). This mirrors the proven DEFINER-with-org-guard pattern in policy_leader_only.sql.
-- The mandatory-core NOT NULL columns on skill_definition are the server-side backstop to the
-- Domain completeness validator (friendly messages come from code first).
--
-- No RLS is toggled here, so run it normally (NOT the "Run without RLS" path).

create or replace function public.save_skill_definition(
  p_skill jsonb,
  p_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org uuid := public.current_org_id();
  v_id  uuid := p_id;
begin
  if v_org is null then
    raise exception 'save_skill_definition: no current org for the caller';
  end if;

  if v_id is null then
    -- CREATE: a new draft, always owned by the caller's org.
    insert into skill_definition (
      org_id, key, name, description, version, status,
      purpose, instructions, grounding_rule, done_criteria,
      voice_length, must_never_happen, category_hints
    )
    values (
      v_org,
      p_skill ->> 'key',
      p_skill ->> 'name',
      p_skill ->> 'description',
      coalesce(nullif(p_skill ->> 'version', ''), '1.0.0'),
      'draft',
      p_skill ->> 'purpose',
      p_skill ->> 'instructions',
      p_skill ->> 'groundingRule',
      p_skill ->> 'doneCriteria',
      nullif(p_skill ->> 'voiceLength', ''),
      coalesce((select array_agg(v) from jsonb_array_elements_text(coalesce(p_skill -> 'mustNeverHappen', '[]'::jsonb)) as v), '{}'),
      coalesce((select array_agg(v) from jsonb_array_elements_text(coalesce(p_skill -> 'categoryHints', '[]'::jsonb)) as v), '{}')
    )
    returning id into v_id;
  else
    -- REPLACE: only the caller's OWN org and only a DRAFT. Refuses active/approved, system, or
    -- another org's row (the row simply won't match, so NOT FOUND fires).
    update skill_definition set
      key            = p_skill ->> 'key',
      name           = p_skill ->> 'name',
      description    = p_skill ->> 'description',
      version        = coalesce(nullif(p_skill ->> 'version', ''), '1.0.0'),
      purpose        = p_skill ->> 'purpose',
      instructions   = p_skill ->> 'instructions',
      grounding_rule = p_skill ->> 'groundingRule',
      done_criteria  = p_skill ->> 'doneCriteria',
      voice_length   = nullif(p_skill ->> 'voiceLength', ''),
      must_never_happen = coalesce((select array_agg(v) from jsonb_array_elements_text(coalesce(p_skill -> 'mustNeverHappen', '[]'::jsonb)) as v), '{}'),
      category_hints    = coalesce((select array_agg(v) from jsonb_array_elements_text(coalesce(p_skill -> 'categoryHints', '[]'::jsonb)) as v), '{}')
    where id = v_id and org_id = v_org and status = 'draft';

    if not found then
      raise exception 'save_skill_definition: no editable draft % for this org', v_id;
    end if;

    -- Replace the children wholesale (the point of needing a guarded delete).
    delete from skill_input where skill_definition_id = v_id;
    delete from skill_file where skill_definition_id = v_id;
    delete from skill_section where skill_definition_id = v_id;
  end if;

  -- (Re)insert children, preserving author order via WITH ORDINALITY.
  insert into skill_input (skill_definition_id, input_key, label, required, position)
  select v_id, item ->> 'key', item ->> 'label', coalesce((item ->> 'required')::boolean, true), (ord - 1)::int
  from jsonb_array_elements(coalesce(p_skill -> 'inputs', '[]'::jsonb)) with ordinality as t(item, ord);

  insert into skill_section (skill_definition_id, title, position)
  select v_id, title_value, (ord - 1)::int
  from jsonb_array_elements_text(coalesce(p_skill -> 'requiredSections', '[]'::jsonb)) with ordinality as t(title_value, ord);

  -- Declared bundle metadata only (filename/role are display text per ADR-0050); real file upload
  -- with content-type/size checks and a generated storage_path is a later D5 step (secure-coding
  -- rule 9), so storage_path stays null here.
  insert into skill_file (skill_definition_id, filename, role, position)
  select v_id, item ->> 'filename', item ->> 'role', (ord - 1)::int
  from jsonb_array_elements(coalesce(p_skill -> 'bundle', '[]'::jsonb)) with ordinality as t(item, ord);

  return v_id;
end;
$$;

-- Least privilege: only authenticated users may call it; it still guards org + draft internally.
revoke all on function public.save_skill_definition(jsonb, uuid) from public;
grant execute on function public.save_skill_definition(jsonb, uuid) to authenticated;
