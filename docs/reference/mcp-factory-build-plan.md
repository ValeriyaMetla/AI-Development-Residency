# Build plan — ship Week 8, then knowledge graph + model swap + MCP factory (Release 2.0)

**Product:** Community AI Workflow Studio ("the governed AI ladder") — a governed AI app for small nonprofits.
**Status:** Draft, 2026-12-15. This is the **target** architecture; today only a preset Skill runs. Companion layer map: [`mcp-factory-architecture-layers.html`](./mcp-factory-architecture-layers.html). Backlog: Kanban **Epic #12 — AI Experiences**.

## Principles

- Sequence by **dependency** (non-functional before functional); prove each layer with a thin **walking skeleton** before widening.
- **Week 8 ships first.**
- Build-first (user-validation consciously deferred), with the **quality eval-gates kept in** — they protect the output; they are not user validation.
- The **invariant holds throughout:** code orchestrates, the model drafts, the governed pipeline runs server-side on every call.
- **Closed-RAG discipline:** every model call grounds only in the org's own trusted sources (standards graph, funder template, pulled/uploaded data) and **refuses if grounding is empty**. Code does the retrieval, not the model.

---

## Phase 0 — Ship Week 8 (close the actual homework) — do first, independent

**Goal:** the real deliverable proven and submitted.

- Set `OPENROUTER_API_KEY` in Vercel; verify the model slug; run one **real** app → OpenRouter → model → back **smoke test** on the live site.
- Flip **ADR-0044** (gateway) to **Accepted** once that request succeeds.
- **PenTest the gateway surface** (new outbound call + secret handling) → findings table in the tracker.
- Write the **Summary of Changes** + live Vercel link; assemble the Week 8 submission.

**Done:** one governed run proven end-to-end on the live site; PenTest report filed; link + summary submitted.
**Gate:** don't start Phase 1+ until the live smoke test passes. *(The Week 7 career bot is a separate repo / separate account — out of scope here.)*

---

## Phase 1 — Knowledge graph / ontology (foundational grounding) — must-build

**Goal:** replace the relational standards lookup with a governance **ontology** that grounds Skills and the Co-Pilot.

**1a. Name the ontology.**
- **Entities (nodes):** `Standard` · `Rule` · `Category` · `RiskTier` · `UseCase` · `Skill` (+ `Policy`, `Org`).
- **Edges:** `Rule —belongs_to→ Standard` · `Rule —in→ Category` · `Skill —touches→ Category` · `Skill —serves→ UseCase` · `UseCase —carries→ RiskTier` · `Policy —adopts→ Rule`.
- **The grounding multi-hop query (the requirement the KG must earn its keep on):** *"For a given Skill/use-case, trace Skill → its Categories → the applicable Rules → their source Standards → the required RiskTier / human-gate."* Plus the **impact query:** *"when a Standard or Rule changes, which Skills, use-cases and policies are affected?"* Plain relational joins can't walk those cleanly; the graph can.

**1b. Storage decision → ADR.** Postgres `nodes` + `edges` tables **in Supabase** (one store + RLS) vs. a separate RDF/SPARQL triplestore. Recommend Postgres-graph unless the query set proves it needs more.
**1c.** Build the schema; load the standards/governance ontology (schema = TBox, data = ABox).
**1d.** Wire **Closed-RAG grounding** to the graph (ground strictly, cite the nodes, **refuse if empty**); replace the relational lookup.

**ADR:** flip **ADR-0046** (now grounded in 1a's named query).
**Done:** the grounding query returns a correct multi-hop answer from the graph; Skill + Co-Pilot grounding use it; refuse-on-empty verified.

---

## Phase 2 — Model swap (cheaper, non-Claude, eval-chosen)

**Goal:** move each bin off expensive Claude to the cheapest model that passes, on merit.

**2a.** **Provider privacy / data-policy gate first** — shortlist only providers whose hosts don't train on / over-retain prompts; a cheap model that fails this is disqualified regardless of price.
**2b.** **Build the Skills-*draft* eval set** — typical/edge/tricky inputs + rubric for the thank-you / funder-report drafts; reuse the existing narration eval for Co-Pilot.
**2c.** Run the **per-bin bake-off** (live OpenRouter pricing at shortlist): Co-Pilot narration → cheapest faithful; Skills draft → stronger-cheap; **keep the self-critique model at least as strong as the drafter** (it's a guardrail).
**2d.** Wire the winners as **config, not code** (one seam, ADR-0044); add the eval as a **regression gate** in CI.

**ADR:** extend **ADR-0045**.
**Done:** each bin's model chosen by eval, privacy-cleared; config swap live; regression gate green.

---

## Phase 3 — Authored Skills core (the quality engine)

**Goal:** an author creates a **comprehensive** governed Skill — even one conforming to an external required format — and runs it in-app under the full pipeline. *(Non-functional first: store + safety before UI.)*

- **3a. `SKILL.md` / Agent Skills bundle format** + validation (name ≤64 / hyphen / no reserved; description ≤1024, what + when). The bundle holds **supporting files** (e.g. a funder's template). → ADR.
- **3b. Per-org `skill_definition` store + RLS + migration** (replace the static `SKILL_DEFS` read; keep the reject-unknown guard). → ADR (D1).
- **3c. Prompt-as-data scanner** (D2) — author / imported text is data, never guardrail-override instructions.
- **3d. Guided authoring (the quality engine):**
  - **Guided interview builder** (D5, upgraded) — the builder *drives* the questions a complete Skill needs (audience + purpose; required output sections and order; inputs each run needs; voice / length; what must never happen; done-criteria); the author supplies domain content. The system carries the structure.
  - **Archetype / starter library** — common tasks (Funder Report, Thank-You, Appeal, Board Update) start from a scaffold, not a blank page.
  - **Completeness gate + test-before-submit** — a Skill-lint (declares inputs? done-criteria? grounding rule? required sections?) + a mandatory run on a real past example before it reaches the Leader.
  - **Standards binding** (D3) to the Phase-1 graph; **author → approve** lifecycle + audit (D4); **edit / re-version** (AS5).
- **3e. Required-template conformance** — upload the funder's mandated template as a **governed supporting file**; the output **conforms** (required sections enforced, missing fields **flagged, not invented**); **per-funder instances** (clone + bind the template) for recurring funders, managed as versions to avoid sprawl. Grounds via Closed-RAG over the template (extends Phase 1).
- **3f. Run an authored Skill through the governed pipeline** (AS3), code-orchestrated.

**Done:** an author builds a comprehensive Skill via the guided builder (optionally from an archetype, optionally bound to a funder template), it passes the completeness gate + a test run, the Leader approves, and the team runs it in-app with required sections enforced and every figure grounded.

---

## Phase 4 — MCP factory (serve) + data-in (client)

**Goal:** serve each org's governed Skills as a per-org MCP server, and pull org data into runs.

- **4a. ADR — MCP factory + spec-conformance** (Skills-as-tools not the beta "Skills over MCP" extension; Streamable HTTP; SDK v2 + pinned revision; per-org hosted multi-tenant; auth; ~240s tool-call timeout; data-in client).
- **4b. Walking skeleton:** per-org **MCP server over Streamable HTTP** (SDK v2 `createMcpHandler` on a Next.js / Vercel route) exposing **one** Skill as a **tool**, invoked **in-app**, running the governed pipeline. Prove the thin slice end-to-end.
- **4c.** Expose all active Skills as **tools** (+ prompt / resource); **per-org auth** (static bearer for MVP → OAuth 2.1, audience-bound, RLS-isolated).
- **4d. Decide the external human-gate *before* enabling any external host** — how the Leader / human-approval step works when a tool is called from outside the Studio UI (e.g. return "pending-review" + async approval, or restrict external calls to no-human-gate Skills). In-app runs keep the full gate regardless.
- **4e. Data-in client:** connect **one** org system (e.g. Google Sheets) via OAuth; a Skill **declares** the data it needs; fetched data **fenced / untrusted + PII-handled** (OWASP LLM-injection discipline); least-privilege. Plus the **file-upload** path (Excel / CSV).
- **4f.** **Import a `SKILL.md`** into a governed draft (D7 / AS4).
- **4g.** **PenTest the MCP + data-in surface** (new inbound server + new outbound connector + secrets).

**Done:** in-app Skill runs served through the MCP server; one data-in connector works; external serving stays disabled until 4d is decided and the surface is PenTested.

---

## Phase 5 — Harden + (deferred) validate

- Cost model (per-org servers + model calls + fetches vs. the free-baseline tier); MCP conformance tests; monitoring / logging of AI use.
- **Validation checkpoint** — the authored-Skills / MCP-factory concept test. *Consciously deferred to post-build per the owner's call* (an accepted risk, not a closed one).

---

## Lane E — Co-Pilot & conversational UX (parallel, not a numbered phase)

Board work the numbered phases don't cover, surfaced in the board audit — it runs alongside the phases (see orchestration), not in sequence:

- **Fix the Co-Pilot "checked against your policy" truthfulness bug** — the footer claims a rule-check that doesn't happen. *Depends on Phase 1 (KG grounding)* to make the per-rule check real.
- **Make the thank-you Skill conversational** — refine the draft over several turns.
- **Make the Co-Pilot conversational** — code still decides the risk tier.
- **Design the task flow + conversation** for Skill chat and Co-Pilot chat.
- **Co-Pilot readability** — standards names, colour codes, more interactive; move the "checked against your policy" line up and drop the marketing sentence.
- **Hand off from a Co-Pilot "yes" to the matching Skill.**

**Done:** the Co-Pilot tells the truth about what it checks, both chats refine over turns with code still owning the risk decision, and a "yes" routes into the right Skill.

---

## Orchestration — parallel lanes + dependencies

Six lanes. Three can start at once after Week 8 ships, because the foundations (format, store, grounding, MCP transport) don't depend on each other — only the *integration* steps do.

### The lanes
| Lane | Owns |
|---|---|
| **A — Gateway & model** | Ship Week 8 gateway + PenTest (P0); privacy gate, Skills-draft eval, per-bin bake-off, config swap (P2) |
| **B — Knowledge graph / grounding** | Ontology + storage ADR, build + load graph, wire Closed-RAG grounding, flip ADR-0046 (P1) |
| **C — Authored Skills core** | SKILL.md format, store+RLS (D1), scanner (D2), guided builder/archetype/gate (D5), standards binding (D3), author→approve (D4), run-via-pipeline (AS3), template conformance (3e), import (D7), edit/re-version (AS5) |
| **D — MCP factory + data-in** | ADR, per-org server (Streamable HTTP), auth, expose Skills as tools, external human-gate, data-in client, PenTest (P4) |
| **E — Co-Pilot & conversational UX** | Co-Pilot rule-check bug, conversational Skill/Co-Pilot chat, task-flow design, readability, Co-Pilot→Skill hand-off |
| **F — Validation & hardening** | Concept test, cost model, conformance tests, monitoring (P5, deferred) |

### Hard gates (what must finish before what)
1. **Ship Week 8 (A/P0) before any heavy 2.0 work** — a *deadline* gate, not a technical one.
2. **B (KG grounding live) → before** C's standards-binding (D3) + template conformance (3e), and before E's Co-Pilot rule-check fix.
3. **C-foundation (SKILL.md format + store D1 + run-via-pipeline AS3) → before** D's "expose Skills as tools" and the data-in integration.
4. **A's model swap** is a config change through the seam → *soft* gate: C builds against the current model and swaps later.
5. **D's external human-gate decision (4d) → before** turning on external serving. In-app runs don't wait.
6. **C + D runnable → before** F (validation).

### Wave timeline (what runs simultaneously)
```
WAVE 0  (serial, short) ──  A/P0: ship Week 8 (gateway live + PenTest + submit)
WAVE 1  (parallel) ─┤
   B        KG grounding (start now — data model exists)
   C-core   SKILL.md format + store (D1) + scanner (D2) + builder/archetype/gate
   D-infra  MCP ADR + per-org server (Streamable HTTP) + auth
   A/P2     model swap: privacy gate + draft eval (on the existing thank-you Skill)
   E-UX     conversational/task-flow design + Co-Pilot readability (pure UX)
WAVE 2  (after prereqs) ─┤
   C-grounded    D3 + 3e + AS3 + D4 + AS5 + import   ← needs B (D3/3e) + C-core
   D-integration expose Skills as tools + data-in     ← needs C-core
   E-fix         Co-Pilot rule-check bug              ← needs B
WAVE 3 ─┤
   D   external human-gate (4d) + external serving + PenTest the MCP/data-in surface
   A   final swap wired as config + regression gate in CI
   +   integration testing across C + D
WAVE 4  (deferred)  F: validation concept test + cost model + hardening
```

### Critical path
**Week 8 → B (KG) → C-grounded → D-integration → external serving.** Lanes A (model) and E (UX) run alongside, off the critical path — so to finish sooner, pour help into **B and C-core** early.

### Running lanes at once — one caution
Lanes **C, D, and E all touch the governed pipeline / rule-check / grounding code.** Give each its own branch/PR, but don't let two lanes edit the same module at once — the pipeline (C-AS3), the MCP tool dispatch (D-expose), and the Co-Pilot rule-check (E-fix) all converge on the grounding seam that **B** owns. Lanes **A** (config seam) and **B** (data-source/grounding) are the most isolated and safest to run full-speed in parallel.

### Phase dependency spine

```
Phase 0 (Week 8) ── independent, ship now
      │
Phase 1 (KG) ──► Phase 2 (model swap) ──► Phase 3 (authored skills) ──► Phase 4 (MCP + data-in) ──► Phase 5 (harden / validate)
  grounding        skills tuned on             the skills to serve             serve + pull data
                   the chosen model
```

*(Phases 1 and 2 can overlap; everything else is strict order — you can't serve Skills you haven't built, or tune them on a model you haven't chosen.)*

## ADRs produced

- **0044** → Accepted (P0, gateway proven live)
- **0046** flip to the knowledge graph (P1, with the named multi-hop query)
- **0045** extend — per-bin model swap (P2)
- `SKILL.md` format + per-org skill-store (P3)
- MCP factory + spec-conformance (P4)

## Audit-gap closures

- **Week-8-first** (P0) · **KG query named** (P1) · **provider privacy + draft eval** (P2) · **external human-gate** (P4d) · **sequencing** (the phases) · **expanded-surface PenTests** (P0, P4g).
- **User-validation is deferred by the owner's choice** and flagged as an accepted risk (not closed).
