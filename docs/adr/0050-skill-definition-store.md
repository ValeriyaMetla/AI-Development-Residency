# ADR-0050: The per-org Skill store — one `skill_definition` table (nullable `org_id` for system Skills) + three child tables, org-scoped RLS, lifecycle modeled, hero grandfathered

**Index summary:** The per-org Skill store: one `skill_definition` table (nullable `org_id` for shared system Skills) + three child tables, org-scoped RLS, lifecycle modeled (status + one active version), hero grandfathered; replaces the in-code `SKILL_DEFS` read (Lane C / D1) _(Proposed)_

- **Status:** Proposed
- **Date:** 2026-12-17
- **Relates to:** ADR-0049 (the Skill format this store persists), ADR-0009 (the org-owned `policy`
  tenancy pattern this follows), ADR-0003 (Service → Domain → Data-Source; the DB read lives in
  Data-Source), ADR-0007 (writes as the signed-in user, no service-role key), ADR-0023 (no feature
  disables a safety step — the reject-unknown guard is preserved). The `skill_definition` **ADR
  number** was assigned by the Release 2.0 orchestrator (0050).

## Context

Today a Skill's behavior is hard-coded in `SKILL_DEFS` (`lib/domain/skills.ts`), read by the
pipeline via `getSkillDef()`; the global `skill` table (`20261110000000_phase0_core_schema.sql`)
holds only identity (`id`/`key`/`name`/`type`/`is_hero`) and is the FK target for
`task_run.skill_id`. Release 2.0 needs nonprofits to **author their own Skills**, stored per-org.
ADR-0049 defined the *format* (a `GovernedSkill`); this ADR decides where it *lives* and how the
pipeline reads it, replacing the static registry while keeping the deterministic reject-unknown
guard.

Forces in tension:
- **Multi-tenancy** — an org's Skills must be invisible and unwritable to other orgs — vs. the
  Studio's own **shared system Skills** (the hero, later the archetypes) that every org can run.
- **Build it properly now** (owner's call) vs. churning the shared run-spine other lanes are editing.
- **Running authored Skills is Wave 2** (AS3), so the store must not require `task_run` changes yet.
- **One convention** (kebab-case ids, ADR-0049) vs. the one pre-existing hero with an underscore id
  wired through the seed, the UI, the pipeline, and ~5 tests.

## Decision

A new org-owned **`skill_definition`** table plus three child tables, under org-scoped RLS, modeled
on `policy` (ADR-0009).

1. **One table, nullable `org_id` (D1-1).** `org_id IS NULL` = a Studio **system** Skill shared
   with every org; non-null = an org's own. **Read** = shared-or-own
   (`org_id IS NULL OR org_id = current_org_id()`); **write** = own-only
   (`org_id = current_org_id()`), so an org can neither write a system row nor touch another org's.
   One authoritative owner per Skill (no duplicate stores).
2. **Normalized lists → three child tables (D1-2 / D1-2b).** `skill_input`, `skill_file`,
   `skill_section` — the structured/ordered lists that are used item-by-item — each org-scoped
   **via its parent** (the `policy_rule` → `policy` pattern). The two bare word-lists
   (`must_never_happen`, `category_hints`) are `text[]` columns on the parent, not throwaway
   single-string tables. Scalar format fields are columns.
3. **Identity grandfathered; `task_run` untouched (D1-3).** The global `skill` table stays the
   run-target identity; `task_run` is not changed this wave (running authored Skills is Wave 2).
   `skill_definition.key` is the stable lookup id, sharing its string with `skill.key`; the hero
   keeps `draft_thank_you`. Kebab-case `name` (ADR-0049) governs **newly authored** Skills. **No FK
   to `skill`** yet — authored Skills get their identity row in Wave 2, so link-by-key now.
4. **Lifecycle modeled now (D1-4).** `status` enum `draft`/`active`/`archived`, with **one active
   version per Skill per scope** enforced by partial unique indexes (system on `key`; org on
   `(org_id, key)`). The hero seeds `active`; builder Skills start `draft`. The *transitions*
   (approve = D4, re-version = AS5) are Wave 2 — the columns + invariant exist now so Wave 2 adds
   behavior, not a live-data migration.
5. **Least privilege, as the signed-in user.** `SELECT`/`INSERT`/`UPDATE` on `skill_definition`
   (no `DELETE`); child tables `SELECT`/`INSERT` only (edit/re-version is AS5). System rows are
   seeded by a privileged migration; no service-role key in app code (ADR-0007/0009).
6. **The code seam (its own follow-step, coordinated).** `getSkillDef` moves from an in-memory
   registry read to a **Data-Source** read (`lib/data`) of `skill_definition` by `key` + scope;
   `lib/domain/pipeline.ts` awaits it. The deterministic **reject-unknown guard stays** (an unknown
   key → blocked, ADR-0023). This is the one spot touching the shared pipeline seam, so it lands in
   a separate change after the migration, coordinated through the orchestrator.
7. **Migration-before-code ordering.** The migration (tables + hero seed) runs in Supabase first
   ("Run without RLS"); the code that reads the new table merges after, so `main` is never broken.

## Alternatives considered

- **Two tables (`system_skill` + `org_skill_definition`)** — rejected: duplicate shape, two read
  paths and two RLS sets to keep in sync, for no gain over a nullable `org_id`.
- **Absorb identity into `skill_definition` and repoint `task_run.skill_id` now** — rejected for this
  wave: churns the shared `task_run`/pipeline seam other lanes are editing, and running authored
  Skills is Wave 2 (YAGNI + collision risk); repoint cleanly in AS3.
- **Keep the list fields as JSONB on the row** — rejected by the owner in favour of normalized child
  tables, to build a schema that grows into cross-Skill queries and per-item rules rather than a
  sealed blob.
- **Rename the hero to `draft-thank-you` everywhere** — considered and recommended for one clean
  convention (safe for history since `task_run` couples by uuid), but the owner chose to grandfather
  it to avoid touching the global `skill` row and `skill-runner.tsx` (a Lane E file) this wave. The
  rename stays available later as a data-only UPDATE migration.
- **Store Skills flat, add status/version later** — rejected: the retrofit the owner wants to avoid;
  modeling the lifecycle now is the proven `policy` pattern.
- **FK `skill_definition.skill_id → skill` now** — rejected: authored Skills have no identity row
  until Wave 2, so the FK would be null for them; link-by-key now, add the FK with AS3.

## Consequences

- **Positive:** strict per-org isolation via RLS with a shared-system tier; one authoritative owner
  per Skill; reuses a reviewed, RLS-tested pattern (ADR-0009); orgs write as themselves (no
  service-role key); the lifecycle + one-active invariant are ready for D4/AS5 with no future
  live-data migration; `task_run` and the run-spine are untouched, so no collision with the other
  lanes this wave.
- **Negative (accepted):** the hero carries a legacy underscore id among kebab-case ids — a single
  documented exception, revisitable as a data-only rename. The grounding rule binds to the active
  policy in Wave 1; its source widens to the standards graph at D3 with no schema change. Normalized
  children mean multi-table loads/writes for one Skill (the deliberate price of the owner's choice).
  The `key`↔`skill.key` link is by string, not FK, until Wave 2 gives authored Skills identity rows.
- **Neutral:** the hero's `purpose`/`description`/`grounding_rule` are newly written for the format's
  mandatory fields (not carried from existing source) and need owner review; `instructions` and
  `done_criteria` are carried over verbatim (em-dash ASCII-normalized). The code seam + the pure
  `validateSkillFormat`/`GovernedSkill` type land in the follow-up change (tested there); an ERD
  refresh is a pending Week-4-style deliverable when this lands.
