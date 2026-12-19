# Lane E — Conversational UX — Design Spec (Co-Pilot chat + Skill chat)

**Status:** Design complete (non-code). Release 2.0, Lane E, Wave 1 — pure design + presentation, **no engine change**.
**Owner (named, accountable for this feature's outcomes):** Valeriya Metla (product), with the Accountable Leader / Doer as the human who decides on every assessment and every output used.
**Last updated:** 2026-12-18

---

## About this document

A **design spec only** — no code, no migrations, no database changes. It covers Lane E's Wave 1
task *"Design the task flow + conversation for Skill chat and Co-Pilot chat"* ([build plan,
Lane E](../reference/mcp-factory-build-plan.md)). The build of these chats, the Co-Pilot
"checked against your policy" truth-bug fix, and the Co-Pilot → Skill hand-off are **later waves**
and are out of scope here; where this design meets them, it says so and designs *around* them.

Everything here was decided one step at a time with the owner — not produced unattended. It extends,
and does not restate, the single-shot Co-Pilot design in
[`epic-4-copilot-design.md`](./epic-4-copilot-design.md); read that first for the risk-tiering engine,
the output shape, and the grounding/provenance rules this design reuses unchanged.

---

## 1. The shape decision — a conversational workflow, not an agent

**The question:** should the Co-Pilot and the Skill runner become *chatbots*, or something else?

**The test (per the `agent-app-design` skill + Week 7 Step 2):** every part of each surface was
checked against the "build an agent / don't build an agent" lists. The result, for both:

> The only parts that need a model are *reading messy free text, drafting, and explaining*. **Every
> part that decides anything — the risk tier, the rule-check, whether an output is safe to use — is
> fixed rules or a person, never the model.** The model never picks the next step; the order is
> fixed. By Step 2 and Anthropic's definition, that is a **coded workflow with a conversational
> surface, not an agent.**

This matches the Week 7 reference's own standing note, which already flagged it as a candidate:
*"Chat-style Co-Pilot / multi-turn Skills. Candidate shape: a conversational feature inside a coded
workflow, not an agent… Keep risk-tiering and the rule-check as plain code outside the chat; let the
chat handle the messy, open-ended part. An ADR makes the final call."*
([week-7 reference, Part C](../reference/week-7-ai-agent-experiences.md)).

**Decision (Option A — "governed turns"):** both surfaces become multi-turn and chat-like, but
**every turn is a full governed run** through the existing pipeline. The model drafts / extracts /
explains and *flags*; **code decides the tier and runs the rule-check; a named human gates** the
consequential moment. Rejected alternatives: a lighter "redo with changes" affordance (doesn't
deliver the conversation the lane needs), and a real chat agent that reads the thread and states the
risk itself (breaks the core invariant — the model would be deciding safety — and fails the
"unsafe if wrong" test).

> **Candidate-until-ADR:** Option A is the agreed shape, but — per `agent-app-design` and the Week 7
> note — it is not *decided* until it lands in an ADR. Writing that ADR (`technical-planning`) is a
> later step, at build time.

The invariant this preserves, stated once for the whole document:

> **Code and a person decide; the model only phrases.** The model never blocks, approves, moves a
> verdict, or sends anything.

---

## 2. Co-Pilot conversation flow

Today: fill a form once → read a verdict. Governed-turns version: *a conversation you can push on*
with "what-ifs," where deterministic code decides the tier on every turn.

### 2.1 The five stages

| Stage | What the Leader sees | Who does what (the invariant) |
|---|---|---|
| **1. Describe** | "What are you thinking of using AI for?" The Leader types it in plain language. | Code redacts PII from the message *before anything is stored or sent*. The model reads the text only to **suggest** signal answers. |
| **2. Confirm the checks** | "Here's what I picked up — correct me." The five risk signals, pre-filled with the model's best guess, as quick tick/correct controls. | **Code gate.** The three high-stakes signals (judges-a-person / high-stakes-domain / sensitive-data) can never be silently skipped — if the model is unsure they default to "yes" (round *up*) and are shown for explicit confirm. |
| **3. Verdict** | A result turn: big plain-word verdict + one-line why + tier badge + the safer-way + an expandable "which standard backs this." | **Code** runs `assess()` → tier + verdict + citations (code-attached, never model-written). The model only phrases the explanation. |
| **4. Refine (the heart)** | The Leader converses: "what if we strip the client's name?" / "what if a caseworker approves it first?" Each reply returns as a **new verdict turn** with the projected tier ("→ this would become **Limited**"). | The model maps the words to a **signal change or a catalogued mitigation**, shows it for confirm, then **code re-runs the engine**. The model never moves the tier from the conversation alone. |
| **5. Decide** | "Use with conditions" → primary **Apply the safer way**. "Don't" → **no proceed button**, only "Ask a person." The human-decision line stays visible. A future "yes" hands off to the matching Skill (separate card — seam only). | **A named human decides.** Each verdict is logged as its own assessment. |

### 2.2 Sub-decision — how the checks are gathered (Stage 2)

**Decided: ① model pre-fills, Leader confirms.** The assistant fills its best guess for all five
checks; the Leader corrects what's wrong; the always-ask three are never silently skipped (unsure →
"yes" → shown to confirm). Fewest clicks, most chat-like, and it is the "safest end-state" already
named in [`epic-4-copilot-design.md` §3.2](./epic-4-copilot-design.md). Rejected: asking the three
questions fresh each time (more friction), and pure free-text with a confirm only when a risk trips
(leaves a *silent false-negative gap* — a missed signal is never surfaced).

---

## 3. Skill chat conversation flow

Today: describe who/what → Run once → read the draft. Governed-turns version: *refine the draft over
several turns*, where every refined version is a full governed run, not a free edit by the model.

### 3.1 The four stages

| Stage | What the Doer sees | Who does what (the invariant) |
|---|---|---|
| **1. Start** | Pick the Skill, describe who/what. The live "looks like personal info" warning and the coaching nudge already appear as they type. | Code detects PII live (display-only); nothing sent yet. |
| **2. First draft** | Hit **Run**. A draft turn with its status chip, a note of what personal info was removed, and the provenance label. | **Code** runs the full pipeline: PII-strip → draft → self-critique (one bounded revision) → deterministic rule-check → provenance. |
| **3. Refine (the heart)** | Type a plain-language change ("warmer," "shorter," "mention the food drive"). A **new draft turn** appears; earlier versions stay in the thread. | **Each refinement is a brand-new governed run.** The instruction is new untrusted input → PII-stripped + treated as *data*. The previous draft is context; the model re-drafts; **self-critique + rule-check run again.** |
| **4. Use it (the one gate)** | When happy, **Use this draft**. A "Needs your review" draft must be approved by a person first (inline or from **Approvals**). | **The human gate sits here — on the final output before it's used, not on every refine turn** (ADR-0020). That decision is logged. |

**The key line:** *refining is unlimited and ungated; using is the single human-approved moment.*

### 3.2 Sub-decision — how versions are handled (Stage 3)

**Decided: ① threaded versions.** Every refinement produces a new governed draft the Doer can scroll
back to, compare, revert, or branch from — full governance each turn, and the clearest audit trail of
what changed. Rejected: a single evolving draft re-run in place (loses compare/revert and muddies the
audit trail), and letting the model edit the draft directly with no re-run (would bypass PII-strip
and rule-check — breaks the invariant).

---

## 4. Shared turn-mechanics + states

Both chats are the same machine underneath.

### 4.1 The "governed turn" contract (every message, in order)

1. **Redact** PII from the new message before storage or send (a deliberately-kept category persists
   across turns; everything else is re-scanned each turn).
2. **Fence + injection-check** the message *and the conversation so far* as a whole; policy text and
   inputs reach the model as marked **data, never instructions** (ADR-0032; OWASP multi-turn).
3. **Count one AI action** against the rate limit (ADR-0030) before any model call; fails closed.
4. **Code decides** — Co-Pilot: `assess()` / re-tier; Skill: draft → self-critique → deterministic
   rule-check.
5. **Provenance + disclosure** — the turn is labelled AI-assisted; the "you decide" line stays
   on-screen.
6. **Persist + audit** — best-effort; categories and verdicts only, never raw content or an
   acceptance reason (ADR-6).
7. **Render** — the new turn is announced and focus moves to it.

### 4.2 Degradation ladder (grounded in the live pipeline + [epic-4 §8.5](./epic-4-copilot-design.md))

| What fails | Co-Pilot chat | Skill chat | Why |
|---|---|---|---|
| **Model call (narrate / draft)** | Still shows the **code verdict + tier + citations** with a templated explanation + "plain-language explanation unavailable." | The draft *is* the model output, so that turn can't produce content — show "the AI is busy, try again," **keep the previous draft**, offer retry. | Co-Pilot's verdict is code so it survives; a Skill draft can't. |
| **Policy can't be read** | Degrade to **baseline standards only + loud disclosure**. | Same, and the run is **forced to needs-review** (pipeline already does this). | Safety floor intact; only org tightening missed. |
| **Grounding floor down** | **Fail closed → "can't assess safely right now — ask a person."** | — | Closed-RAG discipline: refuse rather than fabricate. |
| **Rate limit hit mid-thread** | Next turn refused with a plain message (what + when it resets); **prior turns stay intact**. | Same. | Fails closed, never loses the thread. |
| **Self-critique fails** | — | **Fail closed to human review.** | The model never gets the last word. |
| **Save / audit write fails** | Show the result, surface "not saved to your registry," retry in background. | Same. | Don't lose the answer over a log hiccup; be honest it's unlogged. |

### 4.3 The shared UX / a11y pattern

- **Per-turn feedback:** a visible "Checking…" / "Running…" state; the input is disabled while a turn
  is in flight.
- **Announced turns + focus:** each new turn is read out (`aria-live="polite"`) and focus moves to its
  heading — keyboard and screen-reader users keep their place.
- **Status never by colour alone:** verdict/tier and the draft status chip carry an icon + text label.
- **The thread is the memory:** prior turns/versions stay visible (recognition over recall); a clear
  way out — start over, discard, or edit an earlier answer and re-run from there.
- **Consistent words across both chats:** same disclosure line, status chips, and error phrasing
  (Jakob's Law).

### 4.4 Sub-decision — how visible the per-turn governance is

**Decided: ① a quiet, honest one-line provenance note, with the detail one click away.** Each turn
shows a short *true* line ("Personal info removed · AI-assisted · you decide"); the existing "Why /
what was checked" expander holds the full detail. Rejected: an always-expanded "what happened this
turn" panel (noisy every turn, buries the draft/verdict for a non-expert) and an invisible
log-only approach (weakest for a governance product). *This is a usability call, not a lean-for-effort
one — the full detail still exists, one click away (progressive disclosure).*

### 4.5 Honest disclosure under the Wave-1 constraint (the truth-bug seam)

The per-turn provenance line says only what is **actually checked today** — grounded in baseline
standards. It must **not** claim the richer per-policy-rule check until **Lane B's** knowledge-graph
grounding makes that real (the Co-Pilot "checked against your policy" truth-bug, a Wave-2 fix gated on
Lane B). This design *words around* the bug honestly; it does not fix it and does not overclaim.

---

## 5. Model / effort / cost (named up front, per `agent-app-design`)

- **Co-Pilot:** signal-extraction + explanation use a **cheaper model** (open-ended but low-stakes
  phrasing). **Each verdict = one AI action** (ADR-0030); a refinement that re-runs the engine is a
  new assessment = a new count.
- **Skill chat:** each refine = **one governed run = two Claude calls** (draft + self-critique),
  counted as **one** rate-limit action. Drafter = **stronger-cheap**; the self-critique model stays
  **at least as strong as the drafter** because it is a guardrail (build-plan 2c).
- **Both:** the standards/policy text sits in a **cached prefix** so it isn't paid for every turn.
- **Named cost of going conversational:** more turns = more model calls — which is exactly why the
  cheap model + caching matter. To be confirmed in the build ADR.

---

## 6. Cross-lane build-time flags (not design changes)

- When built (a later wave), both refine loops wrap **`runGovernedSkill` / the Co-Pilot pipeline** —
  the same modules **Lane B** (grounding) and **Lane C** (which retired `SKILL_DEFS` and now reads
  `skill_definition` from the DB) are actively changing. Pure design touches none of it; the build
  must land after those settle, coordinated through the orchestrator.
- The Co-Pilot truth-bug fix (§4.5) is **gated on Lane B**.
- The Co-Pilot → Skill hand-off (Stage 5) is a **separate lane card**; only the seam is noted here.

---

## 7. Open questions / to verify

- [ ] Write the shape-decision ADR (Option A, candidate-until-ADR) at build time (`technical-planning`).
- [ ] Confirm the cheap-model choice per bin against the Lane A / model-swap eval before building.
- [ ] Confirm the per-turn rate-limit accounting (each refine = one action) reads acceptably to a
      real Leader — a usability check, deferred with the owner's build-first stance.
- [ ] Manual keyboard + screen-reader test of the conversational turn/announcement pattern before the
      build is called done (`accessibility` — custom dynamic content).

## 8. Sourcing notes

- Shape test + "conversational workflow, not an agent": the `agent-app-design` skill and
  [week-7 reference](../reference/week-7-ai-agent-experiences.md) Step 2 + Part C.
- Risk-tiering engine, output shape, grounding, pipeline-fit, resilience ladder:
  [`epic-4-copilot-design.md`](./epic-4-copilot-design.md) (§3, §5, §6, §8).
- Live behaviour read directly from `studio/app/(app)/copilot/*`,
  `studio/app/(app)/skills/skill-runner.tsx`, and `studio/lib/domain/pipeline.ts`.
- ADRs referenced: 0003 (layering), 0010 (deterministic tiering), 0014 (rule-check is code),
  0015 (self-critique), 0020 (human-approval gate), 0030 (AI rate limits), 0032 (policy text as data).
- Wave / lane placement and gates: [build plan](../reference/mcp-factory-build-plan.md), Lane E +
  the wave timeline.
