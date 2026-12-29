-- ADR-0061: task_run records authored-Skill runs, and tags ephemeral test runs.
--
-- task_run.skill_id is a NOT NULL FK to the legacy `skill` table, but authored Skills live only in
-- skill_definition (ADR-0050), so a run of an authored Skill cannot be recorded today. Make a run
-- reference EITHER table (exactly one), and add an is_test flag for D5's logged-ephemeral test runs
-- (ADR-0056) — fully audited, but excluded from Approvals and the Doer run-list. This is the same
-- reconciliation Wave 2 needs to run authored Skills for real.
--
-- Additive + safe on existing data: every current row has skill_id set and skill_definition_id null,
-- so the "exactly one" CHECK validates without a backfill. Run in the Supabase SQL Editor with
-- "Run without RLS".

alter table task_run
  alter column skill_id drop not null;

alter table task_run
  add column skill_definition_id uuid references skill_definition (id);

alter table task_run
  add column is_test boolean not null default false;

-- A run references exactly one Skill source: the legacy `skill` (real runs today) XOR an authored
-- `skill_definition` (authored test runs now, real runs in Wave 2) — never both, never neither.
alter table task_run
  add constraint task_run_exactly_one_skill_ref
  check ((skill_id is not null) <> (skill_definition_id is not null));

create index task_run_skill_definition_id_idx on task_run (skill_definition_id);

comment on column task_run.skill_definition_id is
  'Set when the run is of an authored Skill (skill_definition, ADR-0050/0061); skill_id is null then. Exactly one of (skill_id, skill_definition_id) is set.';
comment on column task_run.is_test is
  'A test-before-submit run (ADR-0056/0061): fully logged for audit, but excluded from Approvals and the Doer run-list.';
