# The Community AI Workflow Studio — agentic system design

*A single map of the whole system: where the model runs, where it doesn't, and why. Cites the
ADRs for each decision rather than restating them.*

> Status: living reference, first drafted 2026-12-02. The architecture it describes is built and
> merged to `main`; the two unproven pieces (a live gateway request, and the Week-8 model/provider
> pick) are called out in §9.

## Contents

1. [What it is, and the one invariant](#1-what-it-is-and-the-one-invariant)
2. [The system shape — tiers, layers, and the single model seam](#2-the-system-shape--tiers-layers-and-the-single-model-seam)
3. [What kind of agent it is — a coded workflow](#3-what-kind-of-agent-it-is--a-coded-workflow-not-an-autonomous-agent)
4. [The model-touch map — every place a model runs](#4-the-model-touch-map--every-place-a-model-runs)
5. [The deterministic spine — the guardrails that run without a model](#5-the-deterministic-spine--the-guardrails-that-run-without-a-model)
6. [The gateway — one swappable seam](#6-the-gateway--one-swappable-seam)
7. [Model-per-task routing — by stakes, not by vendor](#7-model-per-task-routing--by-stakes-not-by-vendor-decided-in-week-8)
8. [Data grounding — policy as marked data, relational store, no RAG (yet)](#8-data-grounding--policy-as-marked-data-relational-store-no-rag-yet)
9. [Open / next — what closes the loop](#9-open--next--what-closes-the-loop)

---

## 1. What it is, and the one invariant

The Studio is a **governance app for small nonprofits** that helps a team use AI responsibly. It is
not a chatbot and not an autonomous agent — it's a set of **coded workflows** that call a model at a
few fixed points, with deterministic code and a named human around every one of those points.

Everything in this document hangs off a single invariant:

> **The model drafts, critiques, and explains. Code and people decide safety.**

Concretely, that means the model is allowed to *generate language* — a draft thank-you note, a
self-critique of its own draft, a plain-English narration of a verdict — and it is **never** the
thing that decides:

- **what risk tier** a task is (deterministic Co-Pilot code — ADR-0010),
- **whether a draft passes policy** (a category-driven rule-check, not an LLM judge — ADR-0014),
- **whether a flagged run is approved** (one human's recorded decision through one protected
  database step — ADR-0028),
- **whether AI may be used on a person at all** (the no-scoring-of-people promise; AI may support a
  human-run prioritization but never make the determination — ADR-0042 / ADR-0043).

Why the invariant is the center of the design, not a footnote: it's what makes the app safe *even
when the model is wrong or manipulated*. A prompt-injection attack that fully controls the model's
output still can't lower a risk tier, approve its own run, or disable a guardrail — because none of
those paths run through the model. The model's worst case is a bad *draft*, which a human reviews.
This is the property the rest of the system is built to preserve, and it's the lens for every
change, including swapping the model provider or picking a cheaper model.

---

## 2. The system shape — tiers, layers, and the single model seam

The Studio runs on three **physical tiers**, with one hard trust boundary:

1. **Browser (pure view).** Renders screens; holds no governance logic and no secrets. It can be
   fully compromised and still change nothing it isn't allowed to.
2. **Vercel server — the trust boundary.** Every decision that matters happens here: policy load,
   the model call, provenance stamping, audit writes. This is the only place that holds the model
   key and talks to the database with privilege. (Next.js App Router on Vercel — ADR-0011,
   ADR-0012.)
3. **Supabase.** Postgres + Auth + **default-deny row-level security**, isolated per organization.
   The database — not the app — stamps identity and time on audit entries, and the only write paths
   into sensitive tables are protected `SECURITY DEFINER` functions (ADR-0013; e.g.
   `review_task_run`, `claim_ai_request`, `activate_policy`, `write_audit_event`).

Inside the Vercel tier, server code follows a **one-way internal layering** (ADR-0003):

```
Presentation  →  Service  →  Domain  →  Data-Source
  (screens)     (requests)   (rules)    (DB + model)
```

The rule that keeps it honest is the **Leak Test**: no layer reaches past the next one, and **only
the Data-Source layer** touches Supabase or the model provider. Governance logic never lives in the
UI; the UI only shows what the layers below decided. `scripts/arch-gate.mjs` enforces this in CI — a
diff that imports the database client or the model gateway from a screen fails the build.

**Where the model lives — the one seam.** Every model call in the entire app goes through a
**single module**, `studio/lib/data/claude.ts`, in the Data-Source layer. This is a deliberate
choice: the app treats the **model provider as an external data source** — like the database —
rather than as a Service-layer capability (which is where the Week-7 lecture draws it). One seam
means the provider, the key handling, the timeout/retry contract, and the model slug all have
exactly one home. `arch-gate` bans the gateway's markers (`openrouter.ai`, `OPENROUTER_API_KEY`) and
the model SDK anywhere in `app/` or `lib/domain`, so no model call can ever leak out of that one
module.

Why this matters for what's next: because there's **one seam**, moving from Anthropic-direct to
OpenRouter (§6) and later routing a different model per task (§7) are changes to *this one file and
its config* — not surgery across the app. The invariant from §1 holds because the layers above the
seam are the deterministic guardrails (§5), and they don't change when the model behind the seam
does.

---

## 3. What kind of agent it is — a coded workflow, not an autonomous agent

It's tempting to call anything that calls an LLM an "agent." The Week-7 lecture gives it a sharper
name: most of what people ship is a **"Pretend Agent"** (the three-kids-in-a-coat) — **screens + a
model behind an API + your own data**, wired together by ordinary code. It *looks* like an agent to
a user, but nothing about it is autonomous.

Anthropic's own distinction is the one that matters here:

- A **workflow** is a system where **code sets the steps** — the sequence of model calls and tool
  uses is written in advance and runs the same way every time.
- An **agent** is a system where **the model directs its own steps** — it decides, at runtime, what
  to do next and when it's done.

**The Studio is a workflow, deliberately.** Every path is a fixed sequence written in code: a
Governed Skill run always goes draft → self-critique → deterministic rule-check → provenance →
persist, in that order, every time (§4); the Co-Pilot always goes deterministic tiering → verdict →
*optional* narration. The model never chooses the order, never decides it's finished, never picks
which guardrail to run or skip.

This is the **agent-or-plain-code test** answered on purpose: you reach for a real agent only when
the task genuinely needs open-ended, dynamic decision-making that you can't enumerate ahead of time.
The Studio's tasks *can* be enumerated — draft this, critique that, check it against these rules — so
they stay coded. Making them agentic would add nondeterminism and risk for no benefit the task needs
(YAGNI).

Why it's built this way comes straight back to §1's invariant: **an autonomous agent would, by
definition, be the thing deciding what happens next — and in this app the thing deciding safety must
be code and people, never the model.** Keeping it a coded workflow is what lets us say the model's
worst case is a bad draft. The model is a powerful *component inside* the system; it is not the
system's controller.

(This also sets the boundary for §7: choosing a different model per task is a swap of a component at
a fixed point in a fixed sequence — it doesn't make the system any more "agentic," and it can't,
because the sequence is code.)

---

## 4. The model-touch map — every place a model runs

Across the whole app there are exactly **three model calls**, all through the one seam
(`draftWithClaude` in `studio/lib/data/claude.ts`). They live in two flows that run the model in
**opposite positions**:

**Flow A — the Governed Skill run** (`studio/lib/domain/pipeline.ts`): *draft, then check.* Code runs
first and last; the model only drafts in the middle.

1. **Load the active policy** (read fresh every run, so an edit propagates with no redeploy) —
   deterministic
2. **Strip personal details** (`redactPii`, before anything is stored or sent; the raw value never
   leaves the server) — deterministic
3. **Flag risky use** (scans the task intent for a decision-about-a-person / high-stakes pattern) —
   deterministic
4. **Draft the output** — **model call #1**, on the redacted input, grounded in the policy-as-data
5. **Self-critique** — **model call #2**, the Challenger pass (ADR-0015): the model reviews its own
   draft, may make *one* bounded revision, and **fails closed to human review** on any error
6. **Rule-check against policy** — deterministic, category-driven (ADR-0014); this is the backstop,
   and **the model never gets the last word**
7. **Human review if flagged** (or if the policy load failed, ADR-0027) — a person, via one
   protected decision (ADR-0028)
8. **Provenance + save + audit** — deterministic

**Flow B — the Governance Co-Pilot** (`studio/lib/domain/copilot-pipeline.ts`): *decide, then
narrate.* The order is **inverted** — code decides the verdict first, the model only explains it.

1. **Strip personal details** — deterministic
2. **Tier + verdict** — **decided here, by code**, from the user's checkbox signals, *never the free
   text* (ADR-0010); fails closed if the standards floor is missing
3. **Resolve citations** — deterministic, from the real standards library (no fabricated sources)
4. **Narrate the verdict** — **model call #3**, and the *only* model call in this flow; it explains
   an already-decided result, and falls back to a templated sentence if the model is unavailable
5. **Human decision if required** → **Save + audit** — deterministic

The shape to notice: in **both** flows, every box that *decides something about safety* is a
deterministic (code) or human box — the model boxes only ever produce language. That's §1's
invariant, drawn:

```mermaid
flowchart TB
  subgraph A["Governed Skill run — draft, then check"]
    direction TB
    A1["Load active policy"] --> A2["Strip personal details"] --> A3["Flag risky use"]
    A3 --> A4["Draft the output"]:::model
    A4 --> A5["Self-critique draft"]:::model
    A5 --> A6["Rule-check vs policy"]
    A6 --> A7["Human review if flagged"]:::human
    A7 --> A8["Provenance, save, audit"]
  end
  subgraph B["Governance Co-Pilot — decide, then narrate"]
    direction TB
    B1["Strip personal details"] --> B2["Tier + verdict (code decides)"]
    B2 --> B3["Resolve citations"]
    B3 --> B4["Narrate the verdict"]:::model
    B4 --> B5["Human decision if needed"]:::human
    B5 --> B6["Save, audit"]
  end
  classDef model fill:#F0997B,stroke:#993C1D,color:#4A1B0C;
  classDef human fill:#5DCAA5,stroke:#0F6E56,color:#04342C;
```

*Legend: coral = a model call; teal = a human step; unmarked = deterministic code.*

---

## 5. The deterministic spine — the guardrails that run without a model

If §4 shows where the model *does* run, this is the larger part of the system where it deliberately
**doesn't**. Every safety decision is code or a person. This is the spine that makes the invariant
(§1) true in practice — a fully-compromised model can't touch any of it, because none of these paths
call the model.

They fall into four groups:

**A. Before the model sees anything (input guardrails)**

- **Strip personal details** — `redactPii` runs before any draft, narration, or storage; only the
  redacted text goes to the model and into the record, and only the *categories* removed are logged,
  never the values (ADR-0006).
- **Policy-as-data, not instructions** — policy text reaches the model inside a clearly-marked data
  block, and command-like rules in it are flagged so an imported policy can't quietly redefine the
  safety rules (ADR-0032; `policy-injection-scan`).

**B. Who decides (the verdict and the check)**

- **Risk tiering + verdict** — the Co-Pilot's tier and go/don't verdict are computed from the user's
  checkbox signals, never the free text (ADR-0010).
- **Policy rule-check** — the governed draft is checked against the active policy by category-driven
  code, not an LLM judge (ADR-0014). The model's self-critique is a *quality* pass in front of this;
  this is the backstop.
- **Risky-use flagging** — a pattern scan routes decisions-about-a-person and high-stakes intents to
  the human gate (never blocks silently).
- **No scoring of people** — AI is never used to score, rank, or predict the determination about a
  person; it may support a human-run, explicitly-governed prioritization, but the determination is a
  person's (ADR-0042 / ADR-0043).

**C. Who may act, and what's recorded (protected writes + audit)**

- **One protected write path** — sensitive changes happen only through `SECURITY DEFINER` database
  functions: `review_task_run` (a run's decision, made once; can't approve a "don't" — ADR-0028 /
  ADR-0036), `activate_policy` (leader-only, all-or-nothing — ADR-0031), `claim_ai_request` (rate
  limit — ADR-0030), `write_audit_event` (ADR-0039).
- **The database stamps the audit** — identity and time are set by Postgres, not the app; entries
  are append-only and corrections are additive annotations, never edits (ADR-0021, ADR-0039).

**D. Fail closed, every time**

- Policy rules can't be read → run **degrades to baseline, discloses it, forces human review**
  (ADR-0027).
- Self-critique errors or won't parse → **human review** (ADR-0014/0015).
- Standards library missing → the Co-Pilot **blocks** rather than emit an ungrounded verdict
  (ADR-0010).
- Rate-limit counter unsure → **refuses** (ADR-0030).
- Session hardening underneath it all: 24h / 1h-idle expiry, HttpOnly+Secure cookie, strict CSP,
  sign-in lockout (ADR-0033).

The through-line: **the model can only ever produce a draft or an explanation that a deterministic
check and a named human stand between and the stored, audited outcome.** Swapping the provider (§6)
or the model (§7) changes the thing inside the coral boxes of §4's map — it changes nothing in this
section.

---

## 6. The gateway — one swappable seam

The gateway is the change this week (the Week-8 "Integrate Apps Together" challenge, done now): the
single seam from §2 — `studio/lib/data/claude.ts` — now calls **OpenRouter's OpenAI-compatible Chat
Completions API** instead of a single provider directly. OpenRouter is a **router across ~all the
major providers**, so the seam is **provider- and model-neutral by construction**: the model is a
config string, and switching provider *or* model is a config change, not a code change (ADR-0044).
It is wired model-first with the current model behind it, and behavior is preserved: same contract
into the pipelines, same `DraftResult`, different thing on the wire.

**What the seam guarantees — unchanged by any swap:**

- **The key never leaves the server.** `OPENROUTER_API_KEY` is read from server env; nothing exposes
  it to the browser, and `arch-gate` bans the gateway's markers (`openrouter.ai`,
  `OPENROUTER_API_KEY`) and the model SDK anywhere in `app/` or `lib/domain`, so every model call
  stays in this one file.
- **The model is configuration, not code.** The slug is read from `OPENROUTER_MODEL` with **no code
  change** — which is exactly what makes §7's per-task routing a config swap, not a rewrite.
- **The call is bounded** (PenTest F-15 / SR-19): each attempt aborts after **30s**, at most **2
  retries** and only on transient upstream failures (429 / 5xx), and the returned text is capped at
  **6,000 characters** before any caller stores or shows it.
- **It never throws.** A timeout, a network error, an HTTP error, or an OpenRouter error-object-on-
  200 all become a clean tagged `{ ok: false }`; a content/safety filter maps to the same
  `'refused'` contract the self-critique path already handles by failing closed to human review.

**Why a gateway at all** (and why it earns its place, not YAGNI-violating): one seam already existed,
so putting a provider-neutral gateway there costs almost nothing and buys the ability to (a) switch
providers without touching the pipelines, (b) route a different model per task, and (c) centralize
key handling, timeouts, and retries in exactly one place. The swappability *is* the feature — it's
what §7 depends on.

**Current state — merged, but not yet proven.** Honesty matters here:

- ✅ **Merged to `main`** (PR #182); the seam on `main` calls OpenRouter today.
- ⚠️ **ADR-0044 is still "Proposed"**, not Accepted.
- ⚠️ The default slug is **UNVERIFIED** against OpenRouter's live catalog — a wrong slug is a
  one-line env fix, but it hasn't been confirmed.
- ⚠️ Tests **mock `fetch`**, so there has been **no live smoke test** — not one real request has
  gone provider → model → back through this seam.
- ⚠️ `OPENROUTER_API_KEY` still needs to be set in Vercel.

So the code is in place and the contract is preserved, but "the gateway works end-to-end" is
**unverified** until the slug is confirmed, the key is set, and one real request succeeds. That
verification is listed in §9.

---

## 7. Model-per-task routing — by stakes, not by vendor (decided in Week 8)

With the seam now provider- and model-neutral (§6), the design question is *not* "which vendor" —
it's **how much should ride on a model at each point**. That's a property of the task, decided once,
and it's stable no matter which provider or model we pick later. The answer is a three-bin map, keyed
to §4's model-touch map:

| Bin | What runs here | Which §4 steps | Why the stakes sit here |
|---|---|---|---|
| **No model** | Deterministic enforcement | All of §5's spine — tiering, verdict, rule-check, PII, rate-limit, audit | Safety is never a model's call; there is nothing to route |
| **High-stakes generation** | The model's words *are* the deliverable | **Draft** (call #1) + **self-critique** (call #2) | The output a person may use, and its safety-quality challenge — quality here is the product |
| **Low-stakes narration** | The model only explains a decision code already made | Co-Pilot **narration** (call #3) | If it's weak the verdict is unaffected and a human still decides — so a smaller/cheaper model is defensible |

The dividing line is the invariant once more: **a model's stakes equal how much depends on its
words.** This classification is what's fixed. *Which* provider and model fills each bin is
deliberately **not** fixed here.

**What's settled now (Week 7):** the seam is neutral, and **every bin runs on the current model**
(whatever `OPENROUTER_MODEL` is set to). The *mechanism* — route by bin — can ship before any second
model is chosen.

**What's deferred to Week 8:** picking a provider + model **per bin**, especially a cheaper/simpler
one for the low-stakes narration bin. That pick is made by evaluation, not preference, on four axes —
**instruction-following fidelity, grounding/faithfulness to our data, data governance, and context
length** — plus cost, with a small eval set scoring two or three candidates against the current model
as the baseline. Adopt a candidate only if it holds; because every bin is config, a regression is a
one-line rollback (ADR-0045).

The outcome: the architecture commits to *where* model-stakes are high or low, and stays uncommitted
on *who* supplies the model — which is exactly the swappability §6 is built for.

---

## 8. Data grounding — policy as marked data, relational store, no RAG (yet)

How does the model know the org's rules? Not by training, not by a vector search — by **being handed
the relevant data, clearly marked, at call time.**

**Policy reaches the model as marked data, never as instructions** (ADR-0032). On a governed run, the
active policy's rules are folded into the prompt inside a clearly-delimited data block, and any
command-like text in a rule is flagged rather than obeyed — so an imported or edited policy can't
quietly redefine the safety rules (this is the prompt-injection containment from §5, at the grounding
layer). The model treats policy as *facts to honor*, and the deterministic rule-check (§4/§5) remains
the authority on whether it did.

**It is not RAG.** There's no embedding store and no retrieval step — the governed run already knows
which policy applies (the org's active one, read fresh each run), so it loads that directly.
Retrieval machinery would add a moving part and a failure mode for no benefit the current flows need.

**The store is relational, and stays that way — for now** (ADR-0046). The governance data *is*
graph-shaped in meaning — Skill → Rule → Standard → UseCase → RiskTier — and the course raised
"shouldn't every product have a knowledge graph?" The decision, tested against requirements (YAGNI,
the teacher's own framing): the current queries are **shallow, fixed joins**, which relational tables
in Supabase handle cleanly (ADR-0013, ADR-0008, ADR-0009). A knowledge graph earns its cost only on a
**real multi-hop requirement** — a query traversing an arbitrary number of relationship hops (e.g.
"trace every rule affected by a standard change across all policies and use-cases"), or an ontology
users extend at runtime. None of those exists today, so adopting one now would add a second store and
a second access path (widening the surface §2 keeps narrow) for no present gain. The door is left
open: a future multi-hop need would be a new superseding ADR, not a rewrite of today's schema.

The through-line with the rest of the system: grounding is **data handed in under deterministic
control**, not retrieved autonomously and not model-memorized — same shape as everything else, the
model gets facts, code decides what they mean.

---

## 9. Open / next — what closes the loop

The architecture above is real and merged; a few concrete steps finish it. Grouped by when.

**A. Close out the gateway (Week 7) — flips ADR-0044 from Proposed to Accepted**

1. **Confirm the model slug** against OpenRouter's live catalog in the account (the default is
   currently **UNVERIFIED**; a wrong slug is a one-line `OPENROUTER_MODEL` fix).
2. **Set `OPENROUTER_API_KEY`** in Vercel (server env, never client).
3. **Run one live smoke test** — a single real governed run through the seam, so an actual request
   goes app → OpenRouter → model → back. Tests today mock `fetch`, so this is the first end-to-end
   proof.
4. **Then mark ADR-0044 Accepted** and update the handover log (currently stale — it still reads "PR
   awaits merge").

**B. Model/provider decision (Week 8)**

5. **Shortlist** two or three candidates across providers (the §6 landscape) for the **low-stakes
   narration bin** (§7).
6. **Build a small eval set** of real Co-Pilot inputs with known verdicts.
7. **Score** each candidate on the four axes — instruction-following fidelity, grounding/faithfulness
   to our data, data governance, context length — plus cost, against the current model as baseline.
8. **Implement bin-routing** in the seam (map task/tier → model slug; still config, still one module)
   and adopt a candidate only if the eval holds (ADR-0045 moves toward validated; a regression is a
   one-line rollback).

**C. Hygiene / debt (whenever)**

9. **PenTest the new gateway surface** — it's a new outbound call with a new secret; threat-model the
   key handling, the OpenRouter error paths, and the resilience bounds, and record findings as usual.
10. **Clear stale docs** — `architecture.md`, the Week-7 "Part C" notes, and `release-1b-handover.md`
    still say "we call Anthropic directly, no gateway" (now wrong); several docs call self-critique
    "stubbed" (it's built, ADR-0015); "9 standards rules" is now 16 (ADR-0042/0043); and the ADR
    index README is missing entries for **ADR-0034** and **ADR-0037** (the files exist).

**Status line for the whole system:** the architecture is in place and provider-neutral; what's
*unproven* is one live request (A3) and the Week-8 model pick (B). Everything else in this document is
built and merged.
