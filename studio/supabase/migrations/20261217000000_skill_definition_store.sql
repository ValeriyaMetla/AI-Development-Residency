-- D1 - Authored-Skills definition store (ADR-0050; the format itself is ADR-0049).
--
-- The per-org home of a Skill's GOVERNED BEHAVIOR, replacing the in-code SKILL_DEFS registry
-- (lib/domain/skills.ts) as the thing the pipeline reads. Follows the policy-seed tenancy pattern
-- (ADR-0009): org-owned, org-scoped RLS via current_org_id(), writes happen AS THE SIGNED-IN USER
-- (no service-role key), and LEAST PRIVILEGE is "only the policies that exist are allowed".
--
-- System vs org Skills: skill_definition.org_id is NULLABLE.
--   org_id IS NULL      -> a Studio SYSTEM Skill, shared with (readable by) every org (the hero).
--   org_id = <an org>   -> that org's own authored Skill.
--   Read  = shared-or-own (your org's Skills + the system ones).
--   Write = own-only (an org can never write a system row or another org's).
--
-- Identity (ADR-0050): the existing GLOBAL `skill` table stays the run-target identity and task_run
-- is UNTOUCHED this wave (running authored Skills is Wave 2 / AS3). `key` here is the stable lookup
-- id the pipeline resolves by; it shares the string with `skill.key`. The hero id 'draft_thank_you'
-- is GRANDFATHERED (kebab-case `name` per ADR-0049 governs newly authored Skills). No FK to `skill`
-- yet: authored Skills get their identity row in Wave 2, so link-by-key now, FK later.
--
-- Lifecycle (ADR-0050): status draft/active/archived with ONE ACTIVE version per Skill per scope,
-- mirroring `policy` (ADR-0009). The transitions (approve = D4, re-version = AS5) are Wave 2 - the
-- columns and the one-active invariant exist now so Wave 2 adds behavior, not a live-data migration.
--
-- Lists: the structured/ordered lists are CHILD TABLES (skill_input, skill_file, skill_section),
-- org-scoped via their parent (the policy_rule pattern). The two bare word-lists (must_never_happen,
-- category_hints) are text[] columns on the parent.
--
-- SUPABASE SQL EDITOR: this migration enables RLS itself -> pick "Run without RLS".

-- ============================================================================
-- Enum
-- ============================================================================
create type skill_definition_status as enum ('draft', 'active', 'archived');

-- ============================================================================
-- Parent table
-- ============================================================================
create table skill_definition (
  id uuid primary key default gen_random_uuid(),
  org_id uuid references org (id) on delete cascade,  -- NULL = system Skill (shared with every org)
  key text not null,                                  -- stable lookup id (pipeline resolves by this)
  name text not null,                                 -- format identifier (kebab-case for authored)
  description text not null,                          -- what + when (ADR-0049)
  version text not null default '1.0.0',              -- semantic; re-version behavior is Wave 2 (AS5)
  status skill_definition_status not null default 'draft',
  -- governance body - mandatory scalars
  purpose text not null,
  instructions text not null,                         -- the base drafting prompt (was SkillDef.basePrompt)
  grounding_rule text not null,                       -- trusted sources + refuse-if-empty (Closed-RAG)
  done_criteria text not null,                        -- the quality bar (was part of SkillDef.critiqueCriteria)
  -- governance body - optional scalar + bare word-lists
  voice_length text,
  must_never_happen text[] not null default '{}',
  category_hints text[] not null default '{}',        -- display-only (was SkillDef.relevantCategories)
  created_at timestamptz not null default now()
);
comment on table skill_definition is
  'Per-org (or system, org_id null) home of a Skill''s governed behavior; replaces the in-code SKILL_DEFS. Format ADR-0049; store ADR-0050.';
create index skill_definition_org_id_idx on skill_definition (org_id);
create index skill_definition_key_idx on skill_definition (key);

-- ONE ACTIVE version per Skill, per scope. Two partial unique indexes because NULL org_id values do
-- not collide in a unique index: system Skills are unique on key alone; org Skills on (org_id, key).
create unique index skill_definition_one_active_system
  on skill_definition (key) where status = 'active' and org_id is null;
create unique index skill_definition_one_active_org
  on skill_definition (org_id, key) where status = 'active' and org_id is not null;

-- ============================================================================
-- Child tables (org-scoped via their parent - the policy_rule pattern)
-- ============================================================================
create table skill_input (
  id uuid primary key default gen_random_uuid(),
  skill_definition_id uuid not null references skill_definition (id) on delete cascade,
  input_key text not null,            -- kebab-case machine key
  label text not null,                -- plain-language prompt shown to the Doer at run time
  required boolean not null default true,
  position int not null default 0,    -- display order
  created_at timestamptz not null default now()
);
comment on table skill_input is 'One input a Skill collects from the Doer each run. ADR-0050.';
create index skill_input_definition_id_idx on skill_input (skill_definition_id);

create table skill_file (
  id uuid primary key default gen_random_uuid(),
  skill_definition_id uuid not null references skill_definition (id) on delete cascade,
  filename text not null,             -- author-declared name (display only; NOT a filesystem path)
  role text not null,                 -- e.g. 'funder-template', 'example', 'reference'
  storage_path text,                  -- generated storage ref; filled only when a file is safely accepted (store layer)
  position int not null default 0,
  created_at timestamptz not null default now()
);
comment on table skill_file is 'One supporting file in a Skill''s bundle. Safe acceptance (content-type, size, generated name) is the store/service layer. ADR-0049/0050.';
create index skill_file_definition_id_idx on skill_file (skill_definition_id);

create table skill_section (
  id uuid primary key default gen_random_uuid(),
  skill_definition_id uuid not null references skill_definition (id) on delete cascade,
  title text not null,                -- a required output section heading
  position int not null default 0,    -- order matters (powers required-section enforcement, 3e)
  created_at timestamptz not null default now()
);
comment on table skill_section is 'One required output section of a Skill, in order. ADR-0050.';
create index skill_section_definition_id_idx on skill_section (skill_definition_id);

-- ============================================================================
-- RLS. Least privilege = only the policies below exist; the authenticated table grant comes from
-- the Step-5 RLS migration's ALTER DEFAULT PRIVILEGES, so these policies are the real per-row gate.
-- No DELETE policy anywhere -> deletes are blocked by RLS. No UPDATE on the child tables in this
-- wave (edit/re-version is AS5); child rows are inserted with their parent.
-- ============================================================================
alter table skill_definition enable row level security;
alter table skill_input enable row level security;
alter table skill_file enable row level security;
alter table skill_section enable row level security;

-- skill_definition: SELECT shared (system) or your own org; INSERT/UPDATE your own org only.
drop policy if exists "skill_definition_select_shared_or_own" on public.skill_definition;
create policy "skill_definition_select_shared_or_own"
  on public.skill_definition for select
  to authenticated
  using (org_id is null or org_id = public.current_org_id());

drop policy if exists "skill_definition_insert_own" on public.skill_definition;
create policy "skill_definition_insert_own"
  on public.skill_definition for insert
  to authenticated
  with check (org_id = public.current_org_id());

drop policy if exists "skill_definition_update_own" on public.skill_definition;
create policy "skill_definition_update_own"
  on public.skill_definition for update
  to authenticated
  using (org_id = public.current_org_id())
  with check (org_id = public.current_org_id());

-- skill_input: read if the parent is readable (shared-or-own); insert only under your own org's parent.
drop policy if exists "skill_input_select" on public.skill_input;
create policy "skill_input_select"
  on public.skill_input for select
  to authenticated
  using (
    exists (
      select 1 from public.skill_definition d
      where d.id = skill_input.skill_definition_id
        and (d.org_id is null or d.org_id = public.current_org_id())
    )
  );

drop policy if exists "skill_input_insert" on public.skill_input;
create policy "skill_input_insert"
  on public.skill_input for insert
  to authenticated
  with check (
    exists (
      select 1 from public.skill_definition d
      where d.id = skill_input.skill_definition_id and d.org_id = public.current_org_id()
    )
  );

-- skill_file: same shape as skill_input.
drop policy if exists "skill_file_select" on public.skill_file;
create policy "skill_file_select"
  on public.skill_file for select
  to authenticated
  using (
    exists (
      select 1 from public.skill_definition d
      where d.id = skill_file.skill_definition_id
        and (d.org_id is null or d.org_id = public.current_org_id())
    )
  );

drop policy if exists "skill_file_insert" on public.skill_file;
create policy "skill_file_insert"
  on public.skill_file for insert
  to authenticated
  with check (
    exists (
      select 1 from public.skill_definition d
      where d.id = skill_file.skill_definition_id and d.org_id = public.current_org_id()
    )
  );

-- skill_section: same shape as skill_input.
drop policy if exists "skill_section_select" on public.skill_section;
create policy "skill_section_select"
  on public.skill_section for select
  to authenticated
  using (
    exists (
      select 1 from public.skill_definition d
      where d.id = skill_section.skill_definition_id
        and (d.org_id is null or d.org_id = public.current_org_id())
    )
  );

drop policy if exists "skill_section_insert" on public.skill_section;
create policy "skill_section_insert"
  on public.skill_section for insert
  to authenticated
  with check (
    exists (
      select 1 from public.skill_definition d
      where d.id = skill_section.skill_definition_id and d.org_id = public.current_org_id()
    )
  );

-- ============================================================================
-- Seed the grandfathered hero as a SYSTEM Skill (org_id null), privileged (this migration runs as
-- owner, bypassing RLS). Behavior is carried over verbatim from lib/domain/skills.ts:
--   instructions  <- SkillDef.basePrompt      (em-dash normalized to a hyphen; behavior-equivalent)
--   done_criteria <- SkillDef.critiqueCriteria
--   category_hints <- SkillDef.relevantCategories
-- purpose / description / grounding_rule are NEW text written for the format's mandatory fields
-- (flagged for review). inputs/files/required-sections: NONE (the hero takes one freeform input and
-- has no required sections), so no child rows. Idempotent via NOT EXISTS on the active system key.
-- ============================================================================
insert into public.skill_definition
  (org_id, key, name, description, version, status, purpose, instructions, grounding_rule, done_criteria, category_hints)
select
  null,
  'draft_thank_you',
  'draft-thank-you',
  'Writes a short, warm, sincere thank-you note to a supporter. Use it to thank a donor or volunteer for a gift or for their help.',
  '1.0.0',
  'active',
  'Help a small nonprofit thank a supporter warmly and sincerely, in the organization''s own voice.',
  'You help a small nonprofit write a short, warm, sincere thank-you note. Keep it to 2-3 sentences. Return only the note text as plain prose - no markdown, asterisks, or other formatting, and no sign-off, signature, or mention of AI.',
  'Ground the note only in what the Doer provides and the organization''s active policy. This Skill adds no outside facts.',
  'The note must sound warm, sincere, and personal - like a real person thanking a supporter. Flag or revise a draft that is cold, stiff, transactional, generic/form-letter, or over-the-top and insincere. A genuinely warm, specific, human note passes.',
  array['data-protection', 'human-oversight', 'transparency-provenance']
where not exists (
  select 1 from public.skill_definition
  where key = 'draft_thank_you' and org_id is null and status = 'active'
);
