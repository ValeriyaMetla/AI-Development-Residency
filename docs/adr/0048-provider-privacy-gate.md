# ADR-0048: Screen model providers with a privacy gate — US-origin, no-train, US-resident — enforced by a vetted allowlist over a ZDR/no-train routing floor

**Index summary:** Screen model providers with a privacy gate (US-origin + no-train + US data residency), enforced by an app-owned vetted allowlist over a ZDR/no-train routing floor; defense-in-depth after the Nov 2026 OpenRouter provider incident; eligibility only, the model is still chosen by the Wave 3 eval _(Proposed)_

- **Status:** Proposed
- **Date:** 2026-12-15
- **Relates to:** ADR-0044 (OpenRouter gateway), ADR-0045 (model-per-task routing),
  ADR-0032 (policy/user text as governed data), ADR-0023 (no plan state disables a safety step),
  ADR-0010 / ADR-0014 / ADR-0015 (code and people decide safety, not the model)

## Context

ADR-0044 made the model a swappable config choice behind one Data-Source seam; ADR-0045 said the
low-stakes bin (Co-Pilot narration, first drafts) may move to a cheaper, non-Claude model, chosen
next by an eval set rather than by benchmark. Before price or quality is measured, a prior question
must be answered: **which providers are even eligible to receive a nonprofit's prompts** — prompts
that can carry donor and client personal data this project governs as sensitive (ADR-0032). A cheap
model from a provider that trains on, over-retains, or off-shores that data is disqualified
regardless of price.

Two facts shape the gate:

1. **The gateway's own privacy promise can fail in practice.** In November 2026, security firm
   Dragos seeded ~2M canary prompts and found prompt theft and zero-data-retention (ZDR) failures at
   inference hosts reached through OpenRouter; on 2026-11-22 OpenRouter cut ties with three providers
   (Novita, Phala, Together) and removed 125 endpoints from ZDR eligibility. _(Source: secondary
   reporting, 2026-11; confirm against OpenRouter's own incident page before relying on specifics.)_
   So a routing-layer "no-train" toggle is a floor, not a guarantee.
2. **Owner constraint: US only, strict.** The eligible set is limited to providers that are
   US-origin (the model's maker) **and** served by a US-based company **and** process/store data in
   the US — the line that is simplest to defend to a nonprofit's board and avoids a non-US model on
   a US server.

The governing invariant is unchanged: code and people decide safety; the model only drafts
(ADR-0010/0014/0015). This gate is a screen, not the model choice — passing it is necessary, not
sufficient; the eval + live-price bake-off (Wave 3) still decides the winner.

## Decision

1. **A provider is eligible only if it clears all six criteria:**
   - **P1 — No training on our prompts/outputs, by default** (not dependent on a toggle we must set).
   - **P2 — Bounded, disclosed retention** (short; any abuse-monitoring copy also time-bounded).
   - **P3 — US data residency** (prompts processed and stored in the US).
   - **P4 — Evidence is the provider's own terms / DPA**, cited and dated — not marketing copy.
   - **P5 — The gateway hop (OpenRouter) also passes**, and after Nov 2026 its no-train/ZDR toggle
     is treated as a floor, never as sole proof.
   - **P6 — US origin + US company** (the model's maker and the serving company are both US-based).

2. **Enforce defense-in-depth — three layers, so no single failure exposes client data:**
   - **Layer 1 (code floor):** every gateway call sends `data_collection: "deny"` + `zdr: true`,
     and the account-level training opt-out is set, so routing cannot reach a training/retaining
     endpoint by default.
   - **Layer 2 (app-owned allowlist):** the gateway may call **only** endpoints recorded as
     `eligible` in `studio/lib/data/model-allowlist.ts` — an independent check that does not rely on
     the gateway's toggle (precisely because that toggle failed in November).
   - **Layer 3 (accountable first party):** prefer a first-party US provider with its own DPA for
     the model that actually ships.

3. **The allowlist is reviewed data, wired later.** The allowlist file lands now as the governance
   record; the gateway is wired to read it in Wave 3 alongside the model swap, so the live gateway
   is untouched this wave. Until then every bin still calls Claude (ADR-0044 sequencing "A").

4. **Verdicts are preliminary until confirmed against primary terms.** Each eligible entry carries
   `verification: "preliminary"` and open items; none is marked `confirmed` until its DPA/terms are
   read directly. Clearing the gate admits a provider to the bake-off — it does not select it.

## The US-strict shortlist (preliminary)

**Eligible to screen further:**

- **OpenAI** (GPT family) — US. No training on API data by default since 2023-03-01; 30-day abuse
  retention; ZDR available on approval.
- **Google Gemini** (paid/billing-enabled tier, Contributor Tier **off**) — US. Paid-tier inputs not
  used to train by default; open flags: human reviewers may read paid inputs; Contributor Tier opts
  back in.
- **Meta Llama via a US host** (DeepInfra / Fireworks / Together) — US-origin open-weight. Host must
  show US datacenter + ZDR-default + no-train. **Together was named in the Nov 2026 incident** →
  prefer DeepInfra/Fireworks or confirm remediation; Fireworks opt-in status to confirm.
- **Anthropic / Claude** — US. Baseline reference ("cheaper than" is measured against it); stays the
  model for high-stakes steps regardless (ADR-0045).

**Excluded by these rules:**

- **Mistral** — EU company (fails P6). Recorded as a deliberate trade: Mistral was the cleanest
  candidate on privacy (EU no-train + ZDR), but the US-origin rule outranks that.
- **DeepSeek, Alibaba Qwen** — China origin and residency (fail P3 + P6), even if the open weights
  were served by a US host; the model's origin, not only the server, must be US.

## Alternatives considered

- **Routing toggle only (no allowlist).** Rejected: the Nov 2026 incident shows a bad host can
  violate the toggle silently; a governed product holding client data needs an independent check.
- **First-party commercial only (drop open-weight).** Rejected for now: Meta Llama on a US host keeps
  a cheap, US-origin open-weight path, so the broad scope costs little safety.
- **US data-residency only (any model origin).** Rejected by the owner: harder to defend than
  US-origin, and admits a non-US model on a US server.
- **Keep Mistral despite EU origin.** Rejected: fails P6; the trade is recorded, not hidden.
- **Pick the cheaper model now by price/benchmark.** Rejected: ADR-0045 — quality on _our_ tasks is
  proven by an eval set, not assumed.

## Consequences

- **Positive:** client prompts only ever reach US-origin, US-resident, no-train, bounded-retention
  providers; the allowlist survives a repeat of the November failure; the model swap stays a config
  change, not a layering change (ADR-0044); the gate composes with the eval as its S1 screen
  (ai-evaluation); exclusions are recorded so a future session can't silently re-add a failing
  provider.
- **Negative (accepted):** we lose Mistral (cleanest on privacy) and the cheapest China-origin
  open-weight tier, so the eligible floor price may be higher than the theoretical cheapest; the
  allowlist is one more artifact to keep in step with OpenRouter's endpoint changes; confirming each
  provider's DPA is ongoing work; a strict US-residency requirement may exclude endpoints offered
  only in non-US regions.
- **Neutral / deferred:** the winning model, its measured quality, and live price are the Wave 3
  bake-off; wiring the gateway to read the allowlist is Wave 3; per-provider DPA confirmation is
  tracked as open items on each allowlist entry.
