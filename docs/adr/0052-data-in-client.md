# ADR-0052: The data-in client — pull an org's own data into governed runs through a Data-Source connector abstraction, fenced and PII-handled as untrusted

**Index summary:** Pull an org's own data into governed runs via a Data-Source connector abstraction (OAuth API-connector + MCP-client adapters; Google Sheets first); code retrieves only what a Skill declares and refuses on empty; fetched data fenced + PII-stripped + injection-scanned before any model call; least-privilege per-org OAuth with encrypted server-side tokens, Leader-authorized; plus an Excel/CSV upload path (NFR-SEC10/SEC11/D10/S8) _(Proposed)_

- **Status:** Proposed
- **Date:** 2026-12-18

## Context

Today a Skill can only use an org's own data if staff **paste it into a prompt** — ungoverned "shadow AI" with no PII handling and no provenance. Release 2.0's data-in integration (the graded Week 8 piece) lets a Skill **pull the org's own data** (first case: a donor list in Google Sheets, grounding the thank-you / funder-report Skills) **under governance**: fenced, PII-handled, least-privilege.

Two constraints govern the shape:

- **The invariant + Closed-RAG:** _code does retrieval, not the model_; every model call grounds only in the org's trusted sources and **refuses if grounding is empty**. The data-in client is therefore **plain code** (it fetches what a Skill declares it needs) — not an agent, and the fetched data is a _grounding source_, never a source of instructions.
- **The Leak Test (ADR-0003):** the org's data lives in **external systems** (Sheets now; a CRM or an org-hosted MCP server later), which only the **Data-Source layer** may reach.

Fetched external data is **untrusted** — both an **injection vector** (hidden "ignore your rules" text in a cell) and a **PII vector** (donor names, emails, amounts). The companion serve-side ADR-0051 already set the per-org isolation and token posture for the MCP server; this ADR covers the _outbound_ direction.

Forces in tension:

- **One bespoke Sheets connector** (simplest) **vs. a connector abstraction** that also fits a future org MCP data server (chosen: the abstraction — Decision 1).
- **Live OAuth connection vs. a file upload** — orgs vary; we support **both** (Decision 5).
- **Least-privilege OAuth vs. convenience** — resolved toward minimum read-only scope (Decision 3).
- **Treating fetched data as data vs. the model reading it as instructions** — resolved by a fenced, PII-stripped, scanned ingestion path (Decision 4).

Dependencies: the **grounded** path needs Lane B's knowledge graph and Lane C's per-org Skill store (where a Skill declares its data needs). So this ADR decides the **shape**; the live integration is **Wave 2**, and Wave 1 is this ADR + a bare connector-interface scaffold.

## Decision

1. **A connector abstraction in the Data-Source layer, with two adapter types.** One `DataConnector` interface, implemented by (a) an **OAuth API-connector** adapter — first implementation **Google Sheets (read-only)** — and (b) an **MCP-client** adapter for an org that exposes its own MCP data server. The Sheets adapter is built in Wave 2; the MCP-client adapter is **designed now, built when a real MCP data source appears**. Adding a future source is a new adapter, not a re-architecture. In every case the **model never drives the fetch** (`agent-app-design`: plain code).

2. **Code retrieves exactly what a Skill declares, and refuses on empty (Closed-RAG + invariant).** A Skill **declares the data it needs**; code fetches **only** that (least privilege at the data level), grounds the run in it, and — per Closed-RAG — **refuses rather than fabricates** when the declared grounding comes back empty (`responsible-ai` anti-fabrication). The declaration lives on the Skill definition (Lane C's `skill_definition`); this ADR decides the model, **wiring is gated on Lane C**.

3. **OAuth, least privilege, per-org token isolation.** Connect via OAuth with the **minimum read-only scope** (for Sheets, a read-only scope narrowed to the specific file where the provider supports it, e.g. `drive.file` over broad `spreadsheets`). Tokens are stored **encrypted at rest, server-side, per-org under RLS**, refreshed/rotated, and **never shipped to the browser** (`secure-coding` 3/7/8; NFR-SEC11). _Open sub-decision to recommend + confirm at build time:_ the encryption mechanism (Supabase Vault vs. a pgcrypto-encrypted column) — pinned to what Supabase supports cleanly, not invented here.

4. **All fetched data is untrusted — fenced + PII-handled before any model call.** Every fetched value passes, in Data-Source, through: (a) the **same `redactPii` strip as user input**; (b) **fencing** that marks it as data clearly separated from instructions (the ADR-0032 policy-as-data discipline); and (c) an **injection scan** (reuse Lane C's prompt-as-data scanner, D2). Only then does it enter the pipeline as grounding — treated as data, **never obeyed** (`secure-coding` 10; `responsible-ai`; NFR-SEC10). This fenced path is **designed here**; wiring it into the pipeline/grounding is **Wave 2, coordinated with Lane B** (which owns the grounding seam) — no edits to grounding code this wave.

5. **File upload (Excel/CSV) is a second source into the same fenced path.** An uploaded file is untrusted input: validated by **actual content type + size** (not extension), parsed **server-side in Data-Source**, then run through the identical PII-strip + fence + scan as a live fetch (`secure-coding` 9). This gives orgs a no-OAuth option.

6. **The Leader authorizes the data connection — recorded and audited.** Creating or authorizing an org data connection is a **Leader-gated, consequential action** (consent for data about people), logged as an audit event (`responsible-ai` consent + logging).

7. **Audit + storage hygiene (NFR-D10).** **Never** store fetched content or OAuth tokens in `audit_event.payload`; audit records the _fact_ of a fetch (source + PII categories handled), never the data or the token. Tokens live only in the encrypted server-side store, never the client bundle.

8. **Layer placement (Leak Test, NFR-S8).** The connector interface, both adapters, file parsing, and the token store all live in **Data-Source**; the Skill's data **declaration** is **Domain**; the Leader consent / OAuth flow is **Service/Presentation**. No connector, MCP-client, or external-fetch import appears above Data-Source (`arch-gate`, Wave 3).

9. **Wave boundary.** This ADR decides the shape. The Wave-1 **scaffold** is the `DataConnector` **interface** + a stub adapter in Data-Source (new files), **no live credentials, not wired to the pipeline**. The live Sheets integration + grounded path is **Wave 2** (needs Lane B's graph + Lane C's declaration). This ADR does **not** edit `studio/lib/domain/pipeline.ts`, `studio/lib/domain/skills.ts`, or grounding code.

## Alternatives considered

- **One bespoke Google Sheets connector, no abstraction** — rejected (robust-over-lean): every future source (a CRM, an org-hosted MCP server) would be a fresh bespoke integration. The interface costs little now and fits the "MCP factory also _consumes_ MCP" vision; we still build only the Sheets adapter in Wave 2.
- **An MCP-client only** — rejected: Google Sheets is a REST/OAuth API, not an MCP server, so an MCP-only client can't reach the first real source. The abstraction carries both.
- **Let the model fetch / decide what data to pull** (tool-calling the data agentically) — rejected: it breaks the invariant (code does retrieval) and lets injected cell text steer _what_ gets pulled. Code reads the Skill's declared needs and fetches only those.
- **Pass fetched data straight into the prompt** (trust it) — rejected: that is the injection + PII vector NFR-SEC10 exists to close. Data is fenced, PII-stripped, and scanned first.
- **Store tokens in app config / send a token to the client / request a broad OAuth scope** — rejected: a client-exposed or over-scoped token is a breach waiting to happen. Per-org, encrypted, server-side, least-privilege only.
- **Upload-only, no live connect** — rejected as the _only_ path: an upload is a stale, manual snapshot; the governed live pull is the point. We keep upload as a **second** path for orgs without OAuth.
- **Skip refuse-on-empty / let the model fill gaps** — rejected: that invites fabrication. Closed-RAG refuses when the declared grounding is empty.

## Consequences

**Positive**

- Orgs ground Skills in their **own data with PII handled and provenance** — it kills the ungoverned paste (the problem this feature targets).
- One abstraction means a future CRM or org MCP server is a **new adapter, not a rebuild**, and the Studio becomes an MCP _consumer_, not just a server.
- Fetched data runs the **same PII-strip + fence + scan as user input** — consistent defense, one owner per check (`secure-coding` 15).
- Tokens **encrypted server-side, per-org, least-privilege** — a stolen client bundle or audit log yields nothing (NFR-SEC11 / D10).
- **Leak Test preserved** → `arch-gate` can enforce it in Wave 3 (NFR-S8).
- The **upload path** gives low-barrier adoption for orgs without OAuth.

**Negative (accepted)**

- The connector abstraction + MCP adapter is **more design surface** than one bespoke Sheets connector, for a second adapter not built until a real MCP source appears (deliberate future-proofing).
- A new **outbound surface + stored OAuth tokens is new attack surface** — must be PenTested before real data flows / external serving (NFR-Q8).
- **Encryption + key management is now ours to operate** (mechanism choice, rotation) — a standing security-ops cost.
- OAuth connectors are **provider-specific** (scopes, refresh, API quotas); each new API-connector adapter carries its own maintenance and rate/quota handling.
- **Dependency on Lane B (grounding) + Lane C (data declaration)** — the live grounded path can't complete until both land, so the Wave-1 scaffold is inert in isolation.
- **PII-stripping may remove the very donor details a thank-you needs** (e.g. the donor's name). Wave 2 must add a **deliberate, governed keep path** (like the pipeline's existing `keepCategories`) so grounding stays useful without leaking — flagged here, decided at build.
- **Parsing arbitrary Excel/CSV server-side is itself a risk surface** (malformed files, zip/formula bombs) → bounded, hardened parsing required (`secure-coding` 9/11).

**Neutral**

- **No behavior change** to existing runs in Wave 1 — the scaffold is additive, with no live credentials.
- The **encryption mechanism** (Supabase Vault vs. pgcrypto column) is a build-time choice, not locked here.
- The first adapter is Sheets, but the interface is **provider-agnostic**, so the choice of first/next source isn't locked by this ADR.
- The **fenced-ingestion wiring point** in the pipeline is coordinated with Lane B's grounding (ADR-0047) — recorded as a cross-reference, not re-decided.
- **Token/audit hygiene (NFR-D10)** is the same posture as ADR-0051's issued MCP tokens — one rule across both the inbound and outbound surfaces.
