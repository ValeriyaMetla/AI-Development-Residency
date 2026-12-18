# ADR-0044: Route all model calls through the OpenRouter AI gateway

**Index summary:** Route all model calls through the OpenRouter AI gateway: one swappable Data-Source seam (keeps ADR-0003's one-module invariant), key server-side only, wired Claude-first this week with the cheaper-model swap deferred to ADR-0045 _(Accepted 2026-12-02)_

- **Status:** Accepted
- **Date:** 2026-12-01 (Accepted 2026-12-02)

> **Accepted 2026-12-02** after the live smoke test — with `OPENROUTER_API_KEY` set in Vercel (all
> environments) and the default slug `anthropic/claude-sonnet-5.5` confirmed on OpenRouter's catalog,
> a real governed "Draft a thank-you" run returned a draft through the gateway on the production site
> (first end-to-end proof: app → OpenRouter → Claude → back).

## Context

Today every model call in the Studio goes directly to Anthropic. `studio/lib/data/claude.ts`
is the single Data-Source module that imports `@anthropic-ai/sdk`, calls one hard-coded Claude
`MODEL`, and resolves `ANTHROPIC_API_KEY` from the server env; `arch-gate` bans that SDK above
the Data-Source layer (ADR-0003), and `draftWithClaude` is the one seam its three callers use
(`pipeline.ts`, `self-critique.ts`, `copilot-pipeline.ts`).

Week 8 ("Integrate Apps Together") and Epic #12 push the Studio to be more agentic, and the
course steer is explicit: Claude is expensive, so low-stakes, high-volume model work should move
to a cheaper provider — a NEXT-week change, with the gateway itself the THIS-week change. To
choose a model per task (ADR-0045) we first need a provider-agnostic seam: calling a second
provider's SDK directly would mean a second code path and a second place the model touches the
app, breaking the one-module invariant ADR-0003 and `arch-gate` protect.

Forces in tension: provider flexibility vs. one more dependency in the request path; a single
swappable seam vs. gateway indirection and markup; and keeping model-swap a *configuration*
change, not a *layering* change.

## Decision

1. **Adopt OpenRouter as the single AI gateway.** All model calls route through it; no provider
   SDK is called directly from app code.
2. **Keep the ADR-0003 invariant.** The OpenRouter client lives ONLY in the Data-Source layer,
   in the same one module (`studio/lib/data/claude.ts`, renaming deferred), behind the existing
   `draftWithClaude` signature and its `DraftResult` tagged return. Nothing in `app/` or
   `lib/domain` imports it; `arch-gate` is extended to ban the OpenRouter client there too.
3. **Key server-side only.** The OpenRouter key is a Vercel server env var, never in Supabase
   config, never shipped to the client (secure-coding; same handling as `ANTHROPIC_API_KEY`).
4. **Sequence the swap (locked sequencing "A").** This week wires the gateway with **Claude still
   the model**, so behavior is preserved and the change is a pure plumbing swap. Choosing the
   cheaper model per task and proving quality with an eval set is next week (ADR-0045 + an
   `ai-evaluation` run).
5. **Preserve the resilience contract.** The 30s timeout, 2 retries, `MAX_AI_TEXT_CHARS` cap,
   defensive response parsing, and never-throw tagged error (ADR-0015) stay as-is through the
   OpenRouter call via its OpenAI-compatible interface.

## Alternatives considered

- **Stay Claude-direct.** Rejected: there is no seam to swap a model per task, so the cheaper-
  model step the course requires can't happen without touching callers.
- **Add each provider's own SDK directly.** Rejected: N providers = N SDKs and N code paths in
  the Data-Source layer, more keys, and a wider model-touches-app surface — the opposite of the
  single swappable seam.
- **A different gateway / self-host a router.** Rejected for now: OpenRouter is OpenAI-compatible
  (minimal client change), multi-model (still serves Claude, so sequencing "A" is a no-op swap),
  and pay-per-prompt with one key — enough for an MVP. Revisit if its markup, latency, or data
  terms don't hold up.

## Consequences

- **Positive:** one swappable seam for the whole app; moving a task to a cheaper model becomes a
  config change, not a layering change; Claude stays available through the same gateway; the
  ADR-0003 one-module invariant and `arch-gate` are preserved, not weakened.
- **Negative (accepted):** a new third-party dependency now sits in every governed run's path —
  its uptime, latency, and per-prompt markup are ours to absorb; one more key to manage; and
  OpenRouter now sees the prompt traffic, so the policy-text-as-data / PII handling (ADR-0032,
  responsible-ai data governance) must be checked against its data terms before any real-user
  data flows through it.
- **Neutral:** no behavior change this week — the model is still Claude, so existing tests and
  the self-critique / rule-check pipeline are unchanged until ADR-0045's model swap.
