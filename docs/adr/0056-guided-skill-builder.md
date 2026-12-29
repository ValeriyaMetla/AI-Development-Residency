# ADR-0056: The Guided Skill Builder (D5)

- **Status:** Proposed
- **Date:** 2026-12-27
- **Index summary:** The in-app guided wizard for authoring a governed Skill — an atomic
  create-or-replace draft writer (a SECURITY DEFINER function that guards own-org + draft
  itself, so D1's no-client-deletes posture holds), a pure-Domain completeness validator, a
  curated code-owned archetype set (seam left for org-managed archetypes), and an ephemeral
  test-before-submit that reuses the real governed pipeline.

## Context

D5 is the authoring front end of the authored-Skills subsystem. It builds on the store
(ADR-0050), the `GovernedSkill` format (ADR-0049), and the prompt-as-data scanner + governing
frame (ADR-0054). Its users are nonprofit admins, not developers, so authoring must be guided,
not a raw `SKILL.md` editor.

The project invariant holds: code orchestrates and decides safety; the model only
drafts/critiques. An authored Skill is governed data, and author-supplied fields can only *add*
safety, never remove it (ADR-0049). The completeness validator was deferred from D1 to here.

This wave delivers the thinnest coherent slice: author a Skill -> check it -> try it -> keep it
as a draft. Approving/activating, re-versioning published Skills, importing `SKILL.md`,
org-managed archetypes, and standards-binding are out of scope (Wave 2).

One store constraint shapes the write path: D1 (ADR-0050) deliberately blocks **all** deletes at
the RLS layer (no delete policy; the child tables have no update policy either) — "nothing
deletes from the client." Editing a draft must *replace* its child rows, which needs deletes, so
the replace cannot run as an ordinary RLS-bound client write.

## Decision

1. **Write path — one atomic, guarded create-or-replace.** A Skill saves through a single
   Postgres function, `save_skill_definition(p_skill jsonb, p_id uuid)`, that writes the parent
   `skill_definition` + its child tables in one transaction. Because the replace must delete old
   child rows (which RLS forbids), the function is **SECURITY DEFINER** and enforces ownership
   **itself**: it acts only within the caller's org (`org_id = current_org_id()`) and writes or
   replaces only a **draft** row — never an active/approved Skill or another org's — with
   `search_path` pinned and the payload passed as one bound `jsonb` parameter. Client-side
   deletes stay blocked everywhere else; the controlled replace happens only through this one
   audited door. `NOT NULL` columns on the parent are the server-side backstop to the validator.
   This mirrors the proven DEFINER-with-org-guard pattern in `policy_leader_only.sql`.

2. **Completeness validator — pure Domain, shared.** `validateGovernedSkill(skill)` returns a
   list of plain-language problems. The wizard calls it for live, per-step feedback; the Service
   action calls it as the gate before any write. One rule-set, two callers, no drift.

3. **Archetype library — curated, code-owned, source-agnostic.** A small curated set of
   `GovernedSkill` starter templates (the Skills we already ship plus the most common nonprofit
   tasks) plus a "create your own" blank scaffold, read through one `listArchetypes()` function.
   Picking any one pre-fills the same wizard; the author then edits everything. Org-managed
   archetypes (Wave 2) extend `listArchetypes()` with a second source — likely "reuse an org's
   own Skills as starters" — without touching the wizard.

4. **Interview — a guided step-by-step wizard.** One field-group per step (basics -> what it does
   -> what it asks the user -> grounding + done-criteria -> optional limits -> review & test),
   with per-step completeness checks and the ADR-0054 scanner warning shown inline, non-blocking,
   next to the instructions/limits fields.

5. **Test-before-submit — ephemeral, real pipeline.** "Test" runs the *saved draft* through the
   real governed pipeline (draft -> self-critique -> rule-check) in a preview mode that skips
   persistence and the human send-gate — one governed door, not a second copy — so the author
   sees the true output and which guardrails fire, with nothing recorded or sent.

Layering: the wizard (Presentation) holds no rules — validation lives in Domain, the scanner in
Domain, the write behind a Service action calling the Data-Source. The Leak Test passes.

## Alternatives considered

- **A function running as the signed-in user (SECURITY INVOKER)** — rejected: RLS blocks the
  child-row deletes that draft editing requires, so it cannot do create-or-replace.
- **Open row-level delete/update on the child tables** (keep the writer as the caller) — rejected:
  it widens what the client can do (direct deletes on those tables), drifting from D1's deliberate
  no-delete stance; the guarded function keeps deletes impossible except through one audited door.
- **Table-by-table writes from the app** — rejected: not atomic; a mid-save failure can orphan a
  parent or leave partial children.
- **In-memory dry-run for test** — rejected: adds a second governed pipeline entry that bypasses
  the store and must be kept perfectly in sync (coupling + duplication risk).
- **Archetypes in the database now** — rejected for this wave: a scope expansion (a new "template"
  kind or table, its own RLS, a management UI) for a need better met later; the code-owned set is
  type-checked against the format and can't drift. Seam left for it.
- **Single sectioned form** — rejected: faces a first-time, non-technical author with every field
  at once; the wizard chunks the work.
- **Create-only (no draft editing)** — rejected: a write-once draft is a broken UX; the
  create-or-replace writer makes editing cheap and clean.

## Consequences

- **Positive:** no half-written Skills; D1's "nothing deletes from the client" posture is
  preserved while draft editing still works, through one guarded, auditable write door; one
  validation rule-set feeds both the UI and the write gate; a guided flow suited to non-technical
  authors; an honest test that shows real guardrail behavior without side effects; approved Skills
  stay immutable from the builder (a governance property); the archetype seam keeps the wanted
  org-managed library a small additive follow-up, not a rewrite.
- **Negative:** SECURITY DEFINER is a sharp tool — the function must keep its own org+draft guard
  and pinned `search_path` correct, since it bypasses RLS (mitigated by following the established
  `policy_leader_only` pattern and testing the guard); a new migration and a pipeline preview mode
  are more up-front work than table-by-table writes and a mocked test; the wizard (stepper +
  per-step state) is more UI than a single form; the curated archetype set needs a code deploy to
  change until Wave 2's org-managed archetypes land.
- **Neutral:** archetypes and "create your own" are both just `GovernedSkill` templates behind one
  reader; drafts are editable by any member of the owning org (scoped by the function's org
  guard); D5 stops at a saved draft — the approve/activate lifecycle is D4 (Wave 2).
