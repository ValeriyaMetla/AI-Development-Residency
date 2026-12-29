# ADR-0059: Authenticate the Wave-2 MCP server with Supabase-Auth JWTs — resource-server validation + RLS org-binding — deferring a dedicated external Authorization Server to 4d

- **Status:** Proposed
- **Date:** 2026-12-29
- **Refines:** ADR-0051 §6 (the token-issuance mechanism, for Wave 2 only)
- **Index summary:** Wave-2 MCP auth — validate a Supabase-Auth-issued JWT as an OAuth 2.1
  resource server (JWKS / issuer / expiry), bind the org via the authenticated user + an
  RLS-backed membership check (refining ADR-0051 §6's per-org audience for Wave 2 only), build the
  RLS-scoped Supabase client from that same token so Step-2a's catalog + the governed pipeline run
  under the caller's org, and record the run-by `userId` in the audit trail. First-party only; a
  dedicated external Authorization Server (authorization-code + PKCE) is deferred to build-plan 4d,
  when only the token issuer swaps and validation/RLS-binding/audit carry over. External serving
  stays closed (ADR-0051 §7). _(Proposed)_

## Context

ADR-0051 decided the per-org MCP server is an OAuth 2.1 **Resource Server** accepting audience-bound
per-org access tokens (§6), and left one thing explicitly open — its own Consequences (Neutral):
_"Whether the Authorization Server is Supabase Auth or a dedicated AS is a build-time choice, not
locked here."_ This ADR locks that choice for Wave 2.

The verification seam already exists and **fails closed**: `verifyMcpAccessToken`
(`studio/lib/data/mcp/verify-token.ts`, Data-Source) returns null until an issuer / JWKS are
configured. Wave-2 Step 2a wired the whole tool catalog (every active Skill registered as a governed
tool) but is **dormant for the same reason** — the catalog read and the pipeline need an
authenticated, org-scoped Supabase identity that the MCP (token) context does not yet supply.

What is true in Wave 2 narrows the problem:

- **The only caller is first-party.** External serving is governance-gated off until the 4d
  human-gate decision (ADR-0051 §7). The Wave-2 caller is the Studio acting for a signed-in user who
  already holds a Supabase session.
- **We already run a hardened identity provider.** Supabase Auth issues signed JWTs, and every
  tenant table is already behind RLS keyed to the signed-in user.

Forces in tension:

- **Reuse the identity we have vs. build the external-grade Authorization Server now.** A dedicated
  AS (authorization-code + PKCE) is what _external_ MCP clients will need — but there are none until
  4d, and standing up a public auth surface _before_ the governance gate that controls it risks both
  rework and an exposed surface.
- **ADR-0051 §6's literal "per-org _audience-bound_ token" vs. what a Supabase JWT carries.** A
  vanilla Supabase JWT authenticates the _user_ (`sub`), with `aud = authenticated` — it carries
  **no** per-org audience; org membership lives in a table enforced by RLS. Honoring §6 _literally_
  needs custom claims or a dedicated AS; honoring its _intent_ (per-org isolation, fail-closed) is
  achievable today via the authenticated user + RLS.
- **The durable half vs. the swappable half.** Resource-server validation (signature / issuer /
  expiry) and the org→RLS bridge are issuer-agnostic and last; only the token _issuer_ and the
  external handshake change at 4d.

## Decision

1. **Wave-2 MCP tokens are Supabase-Auth-issued JWTs for the first-party caller.**
   `verifyMcpAccessToken` validates the JWT as a resource server — signature, issuer, and expiry —
   via the existing `MCP_OAUTH_ISSUER` / `MCP_OAUTH_JWKS_URL` config seam. A missing, malformed,
   wrong-issuer, or expired token fails closed (contract unchanged). _To pin at build time: whether
   our Supabase project verifies via asymmetric JWKS or a shared JWT secret — the validation method
   follows our Supabase configuration._

2. **Bind the org via the authenticated user + RLS, not a per-org `aud` claim — refining ADR-0051
   §6 for Wave 2.** Verification resolves the user (`sub`) and confirms, through an RLS-backed
   membership check, that the user belongs to the path's `expectedOrgId`; otherwise it rejects.
   Per-org isolation is enforced by RLS under the resolved user — §6's _intent_ (no cross-tenant
   access, fail closed) without a custom audience. The per-org-audience model returns with the
   dedicated AS at 4d.

3. **The same token constructs the RLS-scoped Supabase client.** A new Data-Source helper builds a
   request-scoped Supabase client authenticated with the caller's JWT, so Step 2a's catalog read and
   the governed pipeline run under that user's RLS context — resolving the dormancy. `createClient()`
   (cookie-based) stays for the browser; the token-based client is MCP-only.

4. **Record the accountable run-by identity.** Verification returns the user id (`sub`) alongside the
   org; the route stamps both into the token's `extra` (`orgId` + `userId`), so `runGovernedSkillTool`
   runs with a real accountable identity and the audit trail names a person (responsible-AI). This
   fills the `extra.userId` gap Step 2a left.

5. **A dedicated external Authorization Server (authorization-code + PKCE for third-party MCP
   clients) is deferred to build-plan 4d.** When external serving is turned on, only the token
   _issuer_ and the client handshake change; resource-server validation (1), the org→RLS binding
   (2–3), and the audit identity (4) carry forward. This ADR does not build, expose, or configure any
   externally reachable Authorization Server.

6. **Scope boundary.** This ADR decides Wave-2 auth only. It does not change the pipeline, the Skill
   store, or Step 2a's registration logic; it implements the marked Wave-2 steps in `verify-token.ts`,
   adds the token-scoped Data-Source client, and populates `extra.userId`. External serving stays
   closed (ADR-0051 §7).

## Alternatives considered

- **Stand up the dedicated external Authorization Server now (Option B)** — rejected (YAGNI +
  governance sequencing): no external callers exist until 4d, and standing up a public auth surface
  _before_ the 4d human-gate that governs it risks both rework and an exposed surface. Deferred, not
  dropped — it returns at 4d, reusing this ADR's validation, RLS binding, and audit identity.
- **Mint a custom per-org `aud` claim on Supabase tokens now** (a custom access-token hook so the JWT
  literally satisfies ADR-0051 §6) — rejected for Wave 2: token-claim customization is complexity
  that only pays off with external clients; RLS already gives per-org isolation for the first-party
  user. Revisit with B.
- **A service-role (admin-key) Supabase client scoped by org in code** — rejected: it bypasses RLS
  and moves tenant isolation into hand-written `WHERE` clauses, where one missed filter is a
  cross-tenant leak (against secure-coding A01 and ADR-0003). The token-scoped **RLS** client keeps
  isolation in the database.
- **Reuse the cookie-based `createClient()` for the MCP context** — rejected: the MCP caller
  authenticates by bearer token, not a session cookie, so the cookie client has no identity and
  returns empty under RLS — which _is_ Step 2a's current dormancy. A token-scoped client is required.
- **Trust the path's `[orgId]` and skip the membership check** — rejected: that trusts
  client-supplied identity; a user could aim at another org's path. The RLS-backed membership check
  (Decision 2) makes a wrong-org path fail closed.
- **Do nothing in Wave 2 (stay fully fail-closed)** — rejected: it leaves Step 2a permanently
  dormant and never proves the first-party governed MCP path end to end.

## Consequences

**Positive**

- Step 2a **comes alive** for the first-party caller: the catalog read and the governed pipeline run
  under a real org-scoped identity — the governed MCP path proven end to end.
- **Reuses hardened infrastructure** (Supabase Auth + RLS): no new public auth surface and no new
  secret to protect in Wave 2.
- Tenant isolation stays **in the database (RLS)**, not in app code — defense in depth, one place to
  get right.
- The audit trail **names an accountable person** (`userId` from `sub`) — responsible-AI, and it
  fills the Step-2a gap.
- The durable half — resource-server validation + the org→RLS bridge + the audit identity — is
  **issuer-agnostic**, so the A→B upgrade is mostly additive.

**Negative (accepted)**

- **First-party only:** an external / third-party MCP client cannot authenticate in Wave 2 (by
  design — external serving is off until 4d). A near-term external need would require B, which this
  ADR does not deliver.
- **Refines ADR-0051 §6:** Wave 2 does _not_ use a per-org audience-bound token; org-binding is via
  user + RLS. A reader must not treat §6's literal audience model as live in Wave 2.
- One **RLS-scoped membership read** on the auth path per verification (small, cacheable).
- **Couples** Wave-2 MCP identity to Supabase Auth specifically — acceptable (we already depend on
  it), but a coupling.
- The token-validation method depends on our Supabase JWT setup (**JWKS vs shared secret**) — a
  build-time detail to pin.

**Neutral**

- **The A→B upgrade path (only if 4d opens external serving — possibly never):** stand up / designate
  the external Authorization Server (new infra), point `MCP_OAUTH_ISSUER` / `MCP_OAUTH_JWKS_URL` /
  `MCP_OAUTH_AUDIENCE_PREFIX` at it, add the per-org audience check, and add a translation from an
  external (non-user) token to a scoped DB identity (token exchange or a per-org constrained
  identity). The route, catalog, pipeline, audit, and resource-server validation **carry over
  unchanged** — this ADR is the foundation of B, not a detour.
- **Connecting a nonprofit's own system (e.g., a case management system) to USE its data is NOT this
  ADR and NOT B** — that is the data-in connector (ADR-0052), outbound, under first-party auth. B is
  only for an outside system _calling_ our governed Skills.
- `extra.userId` is now populated, so any later code reading the token's identity has both org and
  user.
- Token / audit hygiene (never store tokens or fetched content in `audit_event.payload`; NFR-D10) is
  inherited from ADR-0051 / ADR-0052 — cross-reference, not re-decided.
