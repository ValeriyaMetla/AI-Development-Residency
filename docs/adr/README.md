# Architecture Decision Records (ADRs)

Short records of decisions that are **costly to reverse** — one file per decision — so the
_why_ behind a choice (and the alternatives rejected) survives past any single chat session.
The code and docs show _what_ the project is now; an ADR records _why_, so a future session
doesn't unknowingly undo a deliberate choice.

## Format

Follow the Nygard five-part template defined in the `technical-planning` skill:
**Title** (names the decision, not the problem) · **Status** (Proposed / Accepted /
Deprecated / Superseded) · **Context** · **Decision** · **Alternatives considered** ·
**Consequences** (record ALL of them — the negatives are the rationale a future reader needs).

## Conventions

- **Filename:** `NNNN-short-title.md` (zero-padded number + kebab-case title).
- **Don't rewrite history.** Never edit an accepted ADR to change its decision — write a new
  ADR that supersedes it, and set the old one's status to "Superseded by ADR-NNNN."
- **Skip trivial choices.** Per the `technical-planning` skill, ADRs are for costly-to-reverse
  decisions only. Example: the `metadata.version` normalization across all skills was
  deliberately _not_ recorded as an ADR — it is a trivial, easily-changed convention.

## Index

- [ADR-0001](0001-category-aware-routing.md) — Skill routing is a forced, category-aware check
- [ADR-0002](0002-defer-ci-quality-gate.md) — Defer the CI quality gate to the app-building weeks _(superseded by ADR-0006)_
- [ADR-0003](0003-internal-server-layering.md) — Internal server code follows Service → Domain → Data-Source layers
- [ADR-0004](0004-repository-layout.md) — Repository layout: app in studio/, process docs in docs/, specs in Notion
- [ADR-0005](0005-material-ui.md) — Use Material UI as the UI component library (supersedes Build-Plan ADR-33)
- [ADR-0006](0006-ci-quality-gate.md) — Stand up the CI quality gate: lint · format · types · tests · build · dependency + secret scan (supersedes ADR-0002) _(partly superseded by ADR-0038: dev-advisory policy, Vitest pin)_
- [ADR-0007](0007-signup-provisioning-trigger.md) — Provision org + profile at sign-up via a SECURITY DEFINER trigger
- [ADR-0008](0008-standards-library-data-model.md) — Standards library data model: `standard` + `standard_rule` as a read-only catalog
- [ADR-0009](0009-policy-seed-data-model.md) — Policy-seed data model: org-owned `policy` / `policy_rule` / `policy_seed_response`
- [ADR-0010](0010-copilot-risk-tiering.md) — Governance Co-Pilot: transparent risk-tiering as deterministic Domain code
- [ADR-0011](0011-use-nextjs-with-typescript.md) — Use Next.js (App Router) with TypeScript
- [ADR-0012](0012-host-on-vercel.md) — Host and deploy on Vercel
- [ADR-0013](0013-use-supabase.md) — Use Supabase for database, auth, and row-level security
- [ADR-0014](0014-policy-rule-check.md) — Policy rule-check is deterministic, category-driven code (not an LLM judge)
- [ADR-0015](0015-self-critique-pass.md) — Self-critique is a model-based Challenger pass with a bounded re-draft, behind the deterministic rule-check
- [ADR-0016](0016-week-5-ci-safety-gates.md) — Run CI on every branch, gate-check the Claude Skills (structure + library-sync), and trace checks to Week-2 BDD (extends ADR-0006) _(partly superseded by ADR-0035: branch protection)_
- [ADR-0017](0017-self-host-roboto-font.md) — Self-host the Roboto font via @fontsource instead of next/font/google (removes the flaky build-time Google Fonts fetch)
- [ADR-0018](0018-no-active-policy-baseline-safety.md) — With no active policy, a governed run proceeds on baseline safety (discloses, does not block)
- [ADR-0019](0019-move-toolchain-to-node-22.md) — Move the toolchain and CI to Node 22 (silences the supabase Node-20 warning at the source; off EOL-bound Node 20)
- [ADR-0020](0020-human-approval-gate.md) — Human-approval gate: a flagged run is cleared by an org member's recorded, append-only approve/reject decision
- [ADR-0021](0021-run-correction-flow.md) — Entry correction is an additive, append-only annotation on a run — never an edit of the original record
- [ADR-0022](0022-reviewer-edit-and-provenance.md) — A reviewer may edit a flagged draft; edits append a new output version and provenance reflects human involvement (supersedes ADR-0020's no-edit scope)
- [ADR-0023](0023-free-tier-safety-and-capacity-only-premium.md) — Free = full safety net + oversight tools; premium = capacity only; no plan state can disable a safety step (Epic 8 / Lane D free-tier line + never-disable invariant + cost-payer attribute for future BYOK)
- [ADR-0024](0024-policy-editing-is-versioned.md) — Editing a policy publishes a new version; rules are never mutated in place (baseline rules locked)
- [ADR-0025](0025-rule-suggestions-from-registry.md) — Rule suggestions are deterministic, read from audit metadata, deduped by a recorded leader decision, and accepted as a new policy version
- [ADR-0026](0026-audit-insert-integrity.md) — The database stamps each audit entry's time and identity; app users may add only known kinds of event, as themselves, about their own organization _(partly superseded by ADR-0039: app users lose direct insert)_
- [ADR-0027](0027-policy-load-failure-degrades-and-reviews.md) — When an active policy's rules can't be read, a run degrades to baseline, discloses it, and is forced to human review
- [ADR-0028](0028-review-decision-once-via-protected-function.md) — A run's review decision is made once, through one protected database step; members can no longer set a run's status directly (supersedes ADR-0020's re-review point; PenTest F-01, F-21)
- [ADR-0029](0029-demo-renders-from-sample-data-in-code.md) — The no-login demo renders from fixed sample data in code and never touches the database
- [ADR-0030](0030-ai-requests-rate-limited-by-protected-function.md) — AI requests are rate-limited by one protected database step that counts and records each request, and refuses when unsure (PenTest F-02; the run cap now fails closed)
- [ADR-0031](0031-policy-changes-leader-only-via-protected-functions.md) — Only an Accountable Leader can change an organization's policy, and activation happens in one protected all-or-nothing step (PenTest F-03, F-18; also closes direct rule inserts into the active policy)
- [ADR-0032](0032-policy-text-as-data-and-reviewed-imports.md) — Policy text reaches the AI as marked data, command-like rules are flagged, and an import is a reviewed draft that always keeps the safety rules (PenTest F-20, F-08)
- [ADR-0033](0033-session-limits-cookie-flags-and-security-headers.md) — Sessions end after 24 hours or 1 hour idle (app-side), the session cookie is HttpOnly and Secure, and every response carries a script-strict content security policy and hardening headers (PenTest F-05, F-06, F-09; corrects SR-08/09 to current NIST AAL2)
- [ADR-0034](0034-signups-limited-by-name-constraints-and-ip-counter.md) — Sign-ups are limited by name-length constraints and one protected per-IP counter, refusing before an account is created
- [ADR-0035](0035-security-checks-block-merges.md) — Security checks block merges: static database-permission tests and CodeQL run in CI, a ruleset on `main` requires them (no bypass), and a real-database test job is deferred (PenTest F-17; partly supersedes ADR-0016's "no branch protection")
- [ADR-0036](0036-copilot-dont-assessment-never-approvable.md) — A Co-Pilot assessment that advises against a use can never be approved: `review_task_run` refuses `approved` for a "don't" assessment; "Don't go ahead" still works (changes ADR-0028's review rule only)
- [ADR-0037](0037-failed-logins-throttled-per-account-and-ip.md) — Repeated failed logins are throttled by one protected counter — per account (escalating) and per IP
- [ADR-0038](0038-vitest-4-and-blocking-full-audit.md) — Test tooling moves to Vitest 4, and CI blocks on high or critical advisories in every package, dev tooling included (PenTest F-16; partly supersedes ADR-0006)
- [ADR-0039](0039-audit-write-via-protected-function.md) — Audit events are written only through one protected database step; app users lose all direct insert, and approval events come only from the review step (PenTest F-14; supersedes ADR-0026 points 1–2)
- [ADR-0040](0040-security-events-logged-server-side.md) — Failed sign-ins and refused access are logged as structured server-side security events, with no new table
- [ADR-0041](0041-team-invites-join-existing-org-via-token.md) — Team invites: a leader invites a teammate via a hashed, single-use, email-bound token consumed by the invite-aware sign-up trigger, joining the inviter's org as a `frontline_doer` (new `org_invite` table with deny-all RLS; extends ADR-0007)
- [ADR-0042](0042-no-scoring-of-people.md) — The Studio never uses AI to score, rank, or predict outcomes about people: records the affirmative no-person-scoring product promise (EU AI Act Art. 5 / responsible-AI third rail) and the dedicated `euaiact-no-scoring` catalog row; names the policy-baseline, Co-Pilot (ADR-0010), and review (ADR-0036) enforcement points _(refined by ADR-0043)_
- [ADR-0043](0043-refine-no-scoring-to-human-governed-prioritization.md) — Refines ADR-0042: AI must not make or predict the determination about a person (eligibility, risk, deservingness, who-gets-help), but may support a human-run, explicitly-governed prioritization — aligned to EU AI Act Art. 5 (no social scoring) + Art. 14 (human oversight); the Co-Pilot's existing judgesPerson flag + human-review mitigation already encodes it
- [ADR-0044](0044-route-model-calls-through-openrouter-gateway.md) — Route all model calls through the OpenRouter AI gateway: one swappable Data-Source seam (keeps ADR-0003's one-module invariant), key server-side only, wired Claude-first this week with the cheaper-model swap deferred to ADR-0045 _(Accepted 2026-12-02)_
- [ADR-0045](0045-model-per-task-routing.md) — Choose the model per task via a three-bin map (no model for deterministic enforcement · cheaper model for low-stakes talk · Claude for self-critique + final governed output); enforcement stays model-independent, cheaper model validated by an eval set next week _(Proposed)_
- [ADR-0046](0046-relational-schema-not-knowledge-graph.md) — Keep the relational Supabase schema as the source of truth for the governance relationships; adopt a knowledge graph only on a real multi-hop requirement (YAGNI, tested against requirements) _(Superseded by ADR-0047)_
- [ADR-0047](0047-governance-ontology-as-property-graph.md) — Store the governance ontology as a property graph (`graph_node` + `graph_edge`) in Supabase: the two named queries (GR-1 grounding walk, GR-2 impact fan-out) justify a graph; one store + reused RLS, floor in graph / verdict in code (supersedes ADR-0046) _(Proposed)_
- [ADR-0048](0048-provider-privacy-gate.md) — Screen model providers with a privacy gate (US-origin + no-train + US data residency), enforced by an app-owned vetted allowlist over a ZDR/no-train routing floor; defense-in-depth after the Nov 2026 OpenRouter provider incident; eligibility only, the model is still chosen by the Wave 3 eval _(Proposed)_
- [ADR-0049](0049-authored-skill-format.md) — Authored governed Skills use a superset of the Agent Skills `SKILL.md` format: portable frontmatter + a structured governance body, with author fields that only add safety (Lane C / Phase 3; store+RLS is ADR-0050) _(Proposed)_
- [ADR-0050](0050-skill-definition-store.md) — The per-org Skill store: one `skill_definition` table (nullable `org_id` for shared system Skills) + three child tables, org-scoped RLS, lifecycle modeled (status + one active version), hero grandfathered; replaces the in-code `SKILL_DEFS` read (Lane C / D1) _(Proposed)_
- [ADR-0051](0051-per-org-governed-mcp-server.md) — Serve each org's Skills as tools on a per-org governed MCP server (Streamable HTTP), run server-side through the existing governed pipeline — not the beta "Skills over MCP" extension; OAuth 2.1 per-org + audience-bound from the start; endpoint=Service / dispatch=Domain / outbound=Data-Source (Leak Test); external serving stays disabled until the 4d external human-gate (NFR-S8/S10/SEC12) _(Proposed)_
- [ADR-0052](0052-data-in-client.md) — Pull an org's own data into governed runs via a Data-Source connector abstraction (OAuth API-connector + MCP-client adapters; Google Sheets first); code retrieves only what a Skill declares and refuses on empty; fetched data fenced + PII-stripped + injection-scanned before any model call; least-privilege per-org OAuth with encrypted server-side tokens, Leader-authorized; plus an Excel/CSV upload path (NFR-SEC10/SEC11/D10/S8) _(Proposed)_
- [ADR-0053](0053-adr-index-generated-and-gated.md) — The `## Index` in `docs/adr/README.md` is generated from the ADR files — each ADR owns its catalog line via an `**Index summary:**` field — and a zero-dependency CI gate (`adr-index-gate.mjs`) fails the build when the index drifts from the files, ending the cross-branch merge collisions on the one shared list
- [ADR-0054](0054-authored-skill-text-as-data.md) — Authored/imported Skill text (instructions, done-criteria, must-never) enters every governed run as SUBORDINATE marked data via a governing frame that neutralizes breakouts and appends the Skill's hard limits — never as trusted system orders; a shared injection-pattern core (reused by the ADR-0032 policy scanner) warns on command-like text in every authored field (warn, never block); enforcement stays in code (self-critique + rule-check + human gate), and the scanner's author-facing warning UI is deferred to the builder/import screen D5 (Lane C / D2) _(Proposed)_
- [ADR-0055](0055-copilot-per-rule-policy-check.md) — The Co-Pilot runs a deterministic, graph-mediated per-rule check of a proposed use against each active policy rule (rule→category→signal), discloses only the rules it actually checked, and escalates to needs-review when an applicable rule is mandatory (needsReview / baseline-safety / elevated tier) — closing the "checked against your policy" truth-bug now that ADR-0047 grounding is live _(Proposed)_
- [ADR-0056](0056-guided-skill-builder.md) — The in-app guided wizard for authoring a governed Skill — an atomic
- [ADR-0057](0057-authored-skill-graph-projection.md) — A privileged DB trigger projects each authored Skill into the governance graph (a per-org `skill` node + `skill_touches_category` edges from its `category_hints`), so authored Skills ground against the real standards; zero valid categories → empty grounding → refuse-on-empty blocks the run (strict, fail-closed). _(Proposed)_
- [ADR-0058](0058-keep-claude-thank-you-writer.md) — A five-model OpenRouter bake-off of the `draft_thank_you` writer (16-case eval, validated Gemini-3.1-Pro judge at κ=0.81) found no cheaper model both safe and meaningfully cheaper — only Claude and Gemini-3.5-Flash passed every safety gate, and Flash is only ~10% cheaper — so the writer stays Claude Sonnet 5.5, with the eval as the required gate before any future swap.
- [ADR-0059](0059-wave2-mcp-supabase-jwt-auth.md) — Wave-2 MCP auth — validate a Supabase-Auth-issued JWT as an OAuth 2.1
- [ADR-0060](0060-conversational-governed-turns.md) — The multi-turn Co-Pilot and Skill chats are a conversational surface over the existing coded pipeline — every turn is a full governed run (code decides the tier and runs the rule-check, a named person gates the consequential moment, the model only drafts / extracts / explains / flags and never picks the next step), so they are a coded workflow, not an agent; the build wraps `runCopilotAssessment` / `runGovernedSkill` unchanged _(Proposed)_
- [ADR-0061](0061-task-run-authored-skill-runs.md) — task_run can record a run of an authored skill_definition — skill_id becomes
