# ADR-0061: task_run records authored-Skill runs (and tags ephemeral test runs)

- **Status:** Proposed
- **Date:** 2026-12-29
- **Index summary:** task_run can record a run of an authored skill_definition — skill_id becomes
  nullable, a new skill_definition_id FK is added, and a CHECK requires exactly one of the two set —
  plus an is_test flag so D5's logged-ephemeral test runs stay in the audit trail but are excluded
  from Approvals and the Doer run-list. The same change Wave 2 needs to run authored Skills for real.

## Context

Every run is recorded in `task_run`, whose `skill_id` is a **NOT NULL foreign key to the legacy
`skill` table**. Authored Skills live only in the `skill_definition` store (ADR-0050) — only the
grandfathered hero exists in both tables. So `task_run` **cannot record a run of an authored Skill
today**. Two features need it, so it is owned once as the shared data-model change rather than bolted
onto one feature:

- **D5 test-before-submit** (ADR-0056) — run a saved draft through the real governed pipeline, logged.
- **Wave 2** — run _activated_ authored Skills for real.

Separately, a test run must be **logged** for accountability (responsible-AI: log AI use) but must not
look like real work — it stays out of the Approvals queue and the Doer's run list, while remaining in
the audit trail.

`task_run` is a shared, core table (Lane B's only touch is the pipeline run-write through
`lib/data/runs.ts`, which is in this change's scope). This change is costly to reverse, so it is an ADR.

## Decision

1. **A run can reference either Skill table.** `task_run.skill_id` becomes **nullable**; add
   **`skill_definition_id uuid references skill_definition(id)`**; add a **CHECK that exactly one of
   the two is set**. A legacy/active-`skill` run sets `skill_id` (unchanged); an authored-Skill run
   sets `skill_definition_id`.
2. **Tag test runs.** Add **`is_test boolean not null default false`**. A test-before-submit run sets
   `is_test = true`: it runs the full guardrail pipeline and persists output, guardrail checks, and the
   completion event (so it is audited), but the **Approvals and Doer run-list queries exclude
   `is_test = true`**.
3. The RLS and write posture are unchanged: `task_run` still scopes to the caller's org, and writes go
   through the existing path.

## Alternatives considered

- **Keep `skill_id` NOT NULL and dual-write a legacy `skill` row per authored Skill** — rejected: it
  pollutes the legacy table and breaks the store as the single source of a Skill's identity (judge-arch
  Q2).
- **Repoint `task_run` at `skill_definition` only and migrate the hero** — rejected: a far larger blast
  radius on existing runs and consumers; the hero and any legacy `skill` rows still need `skill_id`.
- **A separate `task_run_test` table instead of an `is_test` flag** — rejected: it duplicates the
  run/audit machinery; "one governed door" (ADR-0056) wants the same pipeline and the same audit trail.
- **Truly ephemeral test runs (no persistence at all)** — rejected per ADR-0056 (Option A, logged test)
  and responsible-AI rule 11 (log AI use).

## Consequences

- **Positive:** authored Skills can be run and recorded — this unblocks D5 test-before-submit now _and_
  Wave 2 activation later, in one change. Test runs are fully audited yet invisible to the
  approval/run workflows. The CHECK makes an ambiguous run (both references, or neither) impossible at
  the database.
- **Negative:** the two live consumers of `task_run.skill_id` must both be updated in this same work —
  `studio/lib/data/runs.ts` (the `createTaskRun` write path) and `studio/lib/data/report.ts` (the
  `skill:skill_id(name)` join) — to handle a null `skill_id` (a run keyed on `skill_definition_id`
  instead) and to filter `is_test` where the view is Doer- or approver-facing. A nullable FK plus a
  CHECK is slightly more complex than a single FK.
- **Neutral:** `is_test` defaults false and `skill_definition_id` is nullable and unused until the
  authored-run path writes them, so every existing run and code path is unaffected until that path
  lands. Existing rows all have `skill_id` set, so the CHECK validates against current data without a
  backfill.
