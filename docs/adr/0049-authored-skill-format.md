# ADR-0049: Authored governed Skills use a superset of the Agent Skills `SKILL.md` format — portable frontmatter + a structured governance body, with author fields that only *add* safety

**Index summary:** Authored governed Skills use a superset of the Agent Skills `SKILL.md` format: portable frontmatter + a structured governance body, with author fields that only add safety (Lane C / Phase 3; store+RLS is ADR-0050) _(Proposed)_

- **Status:** Proposed
- **Date:** 2026-12-16
- **Relates to:** ADR-0003 (Domain-layer placement), ADR-0023 (no plan/feature can disable a safety
  step), ADR-0032 (policy text as marked data; the scanner + reviewed-import pattern this reuses for
  authored text), ADR-0010 / ADR-0042 / ADR-0043 (risk tiering and no-scoring stay code-owned),
  ADR-0046 (relational-first grounding; the `groundingRule` field's source widens to the graph
  if/when ADR-0046 is flipped). The per-org **store / RLS / migration** is a separate decision
  (card D1, ADR-0050).

## Context

Today a Skill is hard-coded. `lib/domain/skills.ts` holds `SKILL_DEFS` — one entry
(`draft_thank_you`) with three fields: `basePrompt`, `critiqueCriteria`, `relevantCategories`. The
DB `skill` table (`20261110000000_phase0_core_schema.sql`) is a **global** catalog
(`id` / `key` / `name` / `type` / `is_hero`) with no org owner, readable but not writable by app
users (seeded by a privileged migration). Adding or tuning a Skill is a code change plus a migration.

Release 2.0's goal is that **nonprofits author their own governed Skills** ("the MCP factory"),
stored per-org and run through the governed pipeline. That requires a defined **format**: the thing
the per-org store persists (D1), the prompt-as-data scanner guards (D2), the guided builder produces
(D5), and the completeness gate checks (D5). The locked product direction is a **Claude-style
`SKILL.md`, importable/exportable.**

Forces in tension:

- **Portability vs. governability.** A portable Skill wants a plain `SKILL.md` (name, description,
  free-text instructions). Governance wants *structured, machine-checkable* fields — otherwise the
  completeness gate can't verify "declares its inputs? its done-criteria?" and required-section
  enforcement (3e) is impossible. You can't lint prose.
- **Author freedom vs. the invariant.** Code decides safety; the model only drafts. An authored
  Skill is **untrusted content** (`secure-coding` rule 10) and must not be able to lower its own
  guardrails.
- **Simple vs. structured Skills under one format.** A thank-you note has no required sections; a
  Funder Report does. One format must fit both without forcing empty structure on the simple case.
- **Closed-RAG discipline.** Every model call grounds only in the org's trusted sources and
  **refuses if grounding is empty** — so a Skill must *declare* what it grounds in.

## Decision

An authored governed Skill (DB `type = 'skill'`; the Co-Pilot is not authored) is **one object =
a portable Agent Skills layer + a structured governance body**, validated by a pure Domain function,
under the principle that **author fields can only add safety, never remove it.**

### 1. Portable layer (standard `SKILL.md` frontmatter + bundle)

- **`name`** — kebab-case (`^[a-z0-9]+(-[a-z0-9]+)*$`), ≤64 chars, must not start with
  `claude`/`anthropic`, no angle brackets. It **is** the Skill's identifier, **unique per org**.
  *(Anthropic Agent Skills spec, via `skill-authoring` rule 1 — honoring it verbatim is what keeps
  our Skills real, importable `SKILL.md`.)*
- **`description`** — ≤1024 chars; answers *what it does* and *when to use it*. Validated for length
  + non-empty; the **two parts are captured as two plain-language prompts in the builder**, not
  parsed out of prose (an honest limit — see Consequences).
- **`version`** — semantic version string for `SKILL.md` fidelity. The re-versioning **behavior**
  (how an edit bumps it, immutability) is AS5 / Wave 2, out of scope here.
- **bundle** — a **manifest** of supporting files, each with a `filename` and a declared `role`
  (e.g. `funder-template`). The format only carries the manifest; **safely accepting** files (real
  content-type check, size cap, generated storage names, never trusting the uploaded filename —
  `secure-coding` rule 9) is enforced at the store/service layer and decided in the D1 store ADR.

### 2. Governance body (structured, machine-checkable)

**Mandatory for every Skill:**

- `purpose` — what it does + for whom
- `instructions` — the base drafting prompt *(← today's `basePrompt`)*
- `inputs` — the inputs a run collects (an **empty list means a deliberate "no inputs,"** which the
  builder makes the author confirm)
- `groundingRule` — which trusted sources it may use, and **refuse if empty** (Closed-RAG)
- `doneCriteria` — the quality bar *(← part of today's `critiqueCriteria`)*

**Optional / archetype-driven:**

- `requiredSections` — ordered output headings (powers 3e)
- `voiceLength` — tone + size *(← part of `critiqueCriteria`)*
- `mustNeverHappen` — the author's extra hard "don'ts"
- `categoryHints` — display-only, surfaces relevant policy rules *(← `relevantCategories`, semantics
  unchanged)*

### 3. Author fields add safety, never remove it

- `mustNeverHappen` and `doneCriteria` are **additional** bars the pipeline's self-critique checks.
  They **cannot** disable the org's active policy, the deterministic rule-check, the PII strip, or
  the human-approval gate (ADR-0023: no feature disables a safety step).
- `categoryHints` are **display-only** — they surface relevant rules, they never gate a run. This is
  exactly today's `relevantCategories` semantics (`skills.ts`).
- The **risk classification stays code-derived** (ADR-0010). An authored Skill cannot set its own
  risk tier, skip the human gate, or make the Studio score/rank a person (ADR-0042 / ADR-0043).
- Author content reaches the model as **marked data**, reusing the ADR-0032 pattern; the D2 scanner
  flags command-like author text and warns (never blocks).

### 4. Grounding binds to what exists now, widens later

In Wave 1 `groundingRule` binds to the org's **active policy + any attached template**, refusing on
empty. If/when Lane B's standards graph goes live (D3, Wave 2), the **same field's source widens to
the graph with no format change.** The field is designed now; its target grows later.

### 5. One format fits simple and structured Skills

The mandatory core is deliberately minimal (five fields), so a simple Skill is valid with **no**
required sections or voice rules; structured Skills add the optional fields. The completeness gate
(3d) checks the mandatory core plus any archetype-declared requirements, and — following ADR-0032 —
**warns rather than blocks** on heuristic judgments.

### 6. Validation is a pure Domain function

`validateSkillFormat(skill)` is pure (no AI, no I/O), returns plain-language errors, and is reused by
the store (D1), the builder (D5), and import (Wave 2). It checks: `name`
shape/length/reserved-prefix/no-angle-brackets; `description` length + non-empty; mandatory fields
present and non-empty (trimmed); each `input` has a kebab-case key + non-empty label; bundle entries
well-formed. **Per-org uniqueness of `name`** needs the database, so the store enforces that, not
this pure function.

### 7. Portability (export/import)

Export projects the object **down** to a standard `SKILL.md`: frontmatter (`name`, `description`,
`version`) + the governance body serialized into the document body under clear headings + the bundle
files — so an exported Skill is a valid Agent Skill and re-importable. Import becomes a **reviewed
draft** (the ADR-0032 pattern), built in Wave 2.

### The format as a contract

```ts
// lib/domain/skill-format.ts  (proposed — Domain layer, ADR-0003)

export type SkillBundleFile = { filename: string; role: string };
export type SkillInput = { key: string; label: string; required: boolean };

export type GovernedSkill = {
  // Portable layer (Agent Skills frontmatter + bundle)
  name: string;          // kebab-case, <=64, not claude*/anthropic*, no <>; per-org id
  description: string;   // <=1024; what + when
  version: string;       // semantic; re-versioning behavior is Wave 2 (AS5)
  bundle: SkillBundleFile[];

  // Governance body — mandatory
  purpose: string;
  instructions: string;        // <- basePrompt
  inputs: SkillInput[];        // [] = deliberate "no inputs"
  groundingRule: string;       // trusted sources + refuse-if-empty
  doneCriteria: string;        // <- part of critiqueCriteria

  // Governance body — optional
  requiredSections?: string[]; // ordered; powers 3e
  voiceLength?: string;        // <- part of critiqueCriteria
  mustNeverHappen?: string[];  // add-only extra "don'ts"
  categoryHints?: string[];    // <- relevantCategories (display-only)
};
```

## Alternatives considered

- **Pure `SKILL.md`, governance in prose** — rejected: governance becomes un-checkable; the
  completeness gate and required-section enforcement become impossible; the scanner sees one blob,
  not discrete fields.
- **Two separate artifacts** (portable `SKILL.md` + a separate governance record) — rejected: splits
  the source of truth and adds sync surface for no gain over a superset that already exports down
  (YAGNI, `technical-planning` rule 2).
- **Let authors set a risk tier / mark a Skill "low-risk, skip the gate"** — rejected: breaks the
  invariant and ADR-0023's never-disable-a-safety-step rule; author content is untrusted
  (`secure-coding` rule 10).
- **Enforce full Claude-style description conventions** (third-person, trigger phrasing) on authors —
  rejected: that tuning exists for *model* auto-selection, which the in-app list doesn't use; it's
  jargon to a nonprofit author. Validate *what + when* instead.
- **Make all governance fields mandatory** — rejected: forces empty structure on simple Skills (the
  thank-you has no required sections); the mandatory core is kept minimal.

## Consequences

- **Positive:** one portable *and* governable object with a single source of truth; today's
  `SkillDef` is a strict subset, so the pipeline migrates with minimal change; the scanner,
  completeness gate, and required-section enforcement all have structured fields to work on; faithful
  to the invariant, ADR-0023, Closed-RAG, and the no-scoring promise; exportable/importable per the
  locked direction.
- **Negative (accepted):** the format is richer than a plain `SKILL.md`, so export/import must map
  the governance body to/from the `SKILL.md` body — a serialization contract to maintain. A
  determined injection in author text can still sometimes get through (same residual risk as
  ADR-0032); the D2 scanner + marked-data + self-critique are the layers.
- **Negative (accepted):** validation is *shape*, not *quality* — a weak-but-present description or
  done-criteria passes. Quality is the completeness gate's job (D5), and it warns rather than blocks.
- **Neutral:** no code or migration lands with this ADR — it's the contract the D1/D2/D5 work
  implements; `validateSkillFormat` and the type ship with that code (tested there). The
  global-catalog shape of the `skill` table and the existing hero's underscore `key`
  (`draft_thank_you` → `draft-thank-you`) are reconciled in the D1 store ADR (ADR-0050), not here.
