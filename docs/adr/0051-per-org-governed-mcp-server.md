# ADR-0051: Serve each org's Skills as tools on a per-org governed MCP server, executed server-side through the existing pipeline

**Index summary:** Serve each org's Skills as tools on a per-org governed MCP server (Streamable HTTP), run server-side through the existing governed pipeline — not the beta "Skills over MCP" extension; OAuth 2.1 per-org + audience-bound from the start; endpoint=Service / dispatch=Domain / outbound=Data-Source (Leak Test); external serving stays disabled until the 4d external human-gate (NFR-S8/S10/SEC12) _(Proposed)_

- **Status:** Proposed
- **Date:** 2026-12-18

## Context

Today the Studio runs its one preset Skill only from inside its own browser UI (`runGovernedSkill` in `studio/lib/domain/pipeline.ts`, triggered by a click). Release 2.0's fourth value line — _"your org's AI, served as your own service"_ — requires each nonprofit's Skills to be reachable as that org's **own governed MCP service**, so staff (and later other tools) can invoke them, while every call still passes the governed pipeline (load policy → PII-strip → draft → self-critique → rule-check → provenance → **human gate** → audit).

This is an **MCP factory**: the Studio is MCP host, client, and server in one system (per the layer map in `docs/reference/mcp-factory-architecture-layers.html`), serving a _per-org_ server. The governing constraint is **the invariant** — _code orchestrates and decides safety; the model only drafts, critiques, explains_ — which means the guardrails must stay **server-side**. The MCP ecosystem also offers a beta **"Skills over MCP"** extension that ships a Skill's definition to the _caller_ to execute; that is the opposite of what we need, because it moves Skill logic (and the chance to bypass guardrails) to the client.

Forces in tension:

- **Reach / interoperability** (serve Skills as standard MCP tools) **vs. keeping every guardrail server-side** (the invariant).
- **A thin, shippable Wave-1 slice vs. building the real external-grade auth once.** We resolve this toward the robust option (Decision 6): OAuth 2.1 now, so there is no throwaway auth to migrate and no second auth code path when external serving is later enabled.
- **Long-running governed runs** (multiple model calls per run) **vs.** the hosting platform's serverless function time limits (Vercel, ADR-0012).
- **Per-org isolation** on a single multi-tenant deployment **vs.** the simplicity of one shared endpoint.

Lane dependencies: wiring tools to the _per-org Skill store_ is owned by **Lane C** (`skill_definition`, NFR-D9) and is **not built yet**; and **external** serving is gated on the external human-gate decision (build-plan **4d**, NFR-S10). So this ADR decides the **shape**; the Wave-1 scaffold is plumbing only.

## Decision

1. **Expose each active Skill as an MCP _tool_, executed server-side through the existing pipeline — not the beta "Skills over MCP" extension.** A tool handler's body _is_ a call to `runGovernedSkill`; the Skill's prompt/logic never leaves the server. (Invariant; responsible-AI human-in-the-loop.)

2. **Transport: Streamable HTTP**, via the MCP SDK v2 handler (`createMcpHandler`) mounted on a Next.js App-Router route on Vercel. **Pin the SDK major version and the MCP protocol revision** (supply-chain hygiene). The tool-call budget aligns to the governed run's model-call budget (ADR-0044: 30s/call × a bounded number of calls); the **actual serverless function time limit is a consequence to verify against our Vercel plan**, not a number invented here.

3. **Layer placement obeys the Leak Test (ADR-0003).** The **MCP endpoint is the Service layer** — the trust boundary that authenticates, resolves the org, sanitizes input, and enforces tenancy _before_ any business logic. **Tool dispatch is the Domain layer** (the pipeline). **Every outbound call** (OpenRouter, the data-in client, Supabase) **stays in the Data-Source layer.** No MCP-server or MCP-client import appears above Data-Source (NFR-S8; to be enforced by `arch-gate` in Wave 3).

4. **The invariant is binding: a tool call is a governed run.** No tool path may skip PII-strip, self-critique, the deterministic rule-check, provenance, the human gate, or audit. Enforcement lives in code, not in the tool description the model sees.

5. **Per-org addressing with the token as the source of truth.** The server is addressed per org at `/api/mcp/[orgId]`, **but org identity is taken from the validated access token's audience/claims, not the path** — the path must match the token's org or the request is rejected. Tenant data stays behind Supabase RLS under the resolved org context. A client never supplies its own org id as trusted input.

6. **Auth: OAuth 2.1, per-org and audience-bound, from the start.** The MCP server acts as an **OAuth 2.1 Resource Server** per the MCP authorization spec: it accepts only **audience-bound access tokens** scoped to a single org, and on every request validates signature, issuer, expiry, and that the audience is _this_ org's MCP resource — rejecting a missing, expired, wrong-audience, or wrong-org token (NFR-SEC12). Tokens are issued by a designated **Authorization Server using the Authorization Code flow with PKCE**; least-privilege scopes, short-lived access tokens, and refresh/rotation apply. **No access token or client secret is ever shipped to the browser.**

   _Rationale (robust-over-lean):_ building the real auth foundation once makes the server external-ready the moment the 4d human-gate decision lands — no migration from a throwaway bearer and no second auth path — at the accepted cost of more Wave-1 auth work for a surface whose external callers are still gated off (Decision 7).

   _To pin at build time:_ the exact MCP authorization-spec revision and its referenced RFCs (resource indicators / protected-resource metadata) are **pinned against the SDK v2 version we adopt** (ties to Decision 2); the SDK-current revision is the source of truth over anything stated from memory here.

7. **External serving stays disabled until the external human-gate ADR (build-plan 4d) is Accepted (NFR-S10).** In Wave 1 the server answers **in-app, code-triggered** runs only, which always carry the full human gate. Serving a Skill to an outside MCP host is out of scope for this ADR and blocked in code until 4d decides how human approval works for a call that originates outside the Studio UI. OAuth 2.1 (Decision 6) makes the server _technically_ external-ready; this decision keeps it _operationally_ closed until the governance question is answered — the two are deliberately separate.

8. **Wave-1 scope boundary.** This ADR decides the shape. The Wave-1 **scaffold** stands up the per-org endpoint, the OAuth 2.1 **resource-server token validation** (plus the protected-resource metadata the spec requires), and tenancy resolution, with an **empty tool list** — new files in the Service/Data-Source layers. Authorization-server issuance and tool-wiring to real Skills are built in Wave 2; **wiring tools is gated on Lane C's `skill_definition` store (NFR-D9)**. This ADR does **not** edit `studio/lib/domain/skills.ts` or `studio/lib/domain/pipeline.ts`.

## Alternatives considered

- **The beta "Skills over MCP" extension** — rejected: it ships a Skill's definition to the caller to execute, moving Skill logic and the chance to bypass guardrails **client-side**, which directly breaks the invariant (code decides safety, server-side). Exposing Skills as ordinary tools keeps execution — and every guardrail — on our server.
- **Static per-org bearer for the MVP, OAuth 2.1 later** — rejected (the robust-over-lean call): it means throwaway auth to migrate and, worse, a _second_ auth code path to build and retire. OAuth 2.1 built once is external-ready the moment 4d lands, with one auth path to secure and test. Accepted cost: more Wave-1 work (see Consequences).
- **One shared endpoint with the org read from the path or request body** — rejected: it trusts client-supplied identity and invites cross-tenant mistakes. Taking the org from the **validated token's audience** (Decisions 5/6) makes a wrong-org or spoofed-path call fail closed.
- **stdio or SSE transport** — rejected: **stdio is local-only** and we are hosted/remote, never local; **SSE** is the superseded remote transport. **Streamable HTTP** is the current remote transport the SDK v2 handler targets.
- **Physically separate per-org deployments** — rejected (YAGNI): operational sprawl and cost for isolation we already get from **audience-bound tokens + Supabase RLS** on one multi-tenant deployment.
- **Open the server to external MCP hosts now** (skip the 4d gate) — rejected: it widens the attack _and_ governance surface before the external human-gate is decided (NFR-S10) and before the surface is PenTested (NFR-Q8, Wave 3).
- **Let the model choose/dispatch tools or receive raw Skill definitions** — rejected: the invariant requires code to orchestrate; the model only drafts/critiques inside the pipeline a tool call invokes.

## Consequences

**Positive**

- Each org gets its **own governed AI service** with guardrails fully server-side — the invariant is preserved, not weakened, by the new surface.
- **One real auth foundation** (OAuth 2.1, per-org, audience-bound): external-ready with **no migration** and no second auth path once 4d is decided.
- The new inbound surface **fits ADR-0003 layering** (endpoint=Service, dispatch=Domain, outbound=Data-Source), so `arch-gate` can enforce the Leak Test in Wave 3 (NFR-S8).
- Tenant isolation rests on **token audience + RLS** — defense in depth.
- A tool call reuses the **exact** governed pipeline — no second, weaker path and no rule-check exemption (aligns with NFR-S9).

**Negative (accepted)**

- **More Wave-1 auth work** than a static bearer — Authorization Server, protected-resource metadata, PKCE, short-lived tokens + rotation — paid up front for a surface whose external callers stay gated off until 4d.
- A **new inbound HTTP surface is new attack surface**; it must be PenTested before any external serving (NFR-Q8).
- **Vercel function time limits** may cap long governed runs invoked over MCP. The tool-call budget must be verified against our plan, and long runs may ultimately need an async "pending" pattern — which also ties into how 4d handles out-of-UI approval.
- **MCP SDK v2 + protocol revision is fast-moving**; pinning it and reviewing on upgrade is now a standing maintenance cost.
- Running tools server-side means the **Studio bears the model/compute cost** of every served call (the per-org cost model is Phase 5, deferred).
- **Dependency on Lane C**: tools can't be wired until `skill_definition` exists (NFR-D9), so the Wave-1 scaffold serves an **empty tool list** and looks inert in isolation until Wave 2.

**Neutral**

- **No behavior change** to existing in-app UI runs in Wave 1 — the scaffold is additive and serves no tools yet.
- Whether the **Authorization Server** is Supabase Auth or a dedicated AS is a build-time choice, not locked here.
- **MCP-token storage + audit hygiene** (never store tokens or fetched content in `audit_event.payload`; tokens encrypted/server-side — **NFR-D10**) is specified in the companion **data-in ADR (ADR-0052)** and applies equally to issued MCP tokens; recorded here as a cross-reference, not re-decided.
- The **per-org URL** (`/api/mcp/[orgId]`) is addressing convenience; identity is always the token, so the path format can change without reopening this ADR.
