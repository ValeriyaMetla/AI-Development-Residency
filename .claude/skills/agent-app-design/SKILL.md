---
name: agent-app-design
description: Decides whether an AI feature should be an agent at all, and if so shapes it before anyone builds — run the agent-or-plain-code test, keep fixed sequences as coded workflows, keep safety decisions in code and with people, and choose the model, effort and cost up front. Use when designing or planning any AI-powered feature — a chatbot, AI assistant, conversational or multi-turn Skill, Co-Pilot chat, agent, agentic app, or a chain of model calls — or when asked "should this be an agent?", which model to use, or whether to add an AI gateway, even if the user doesn't say "agent." Grounded in the Week 7 lecture (AI Agent Based App Experiences) and Anthropic's agent guidance. Do NOT use for measuring output quality (use ai-evaluation), ethics, disclosure or human-in-the-loop (use responsible-ai), prompt-injection and key handling (use secure-coding), screens and chat UI (use ux-usability), writing the ADR or build plan (use technical-planning), or reviewing a finished diff's layering (use judge-arch).
metadata:
  version: 1.0
---

# Agent App Design

## Intent

Make the "is this an agent, and what shape is it?" call deliberately, every time, before design
starts — not only when someone happens to read the lecture notes. This skill owns three things the
neighbor skills don't: the agent-or-plain-code test, the decision boundary between model and code,
and choosing the model and cost up front. Everything else it hands off. Grounded in the Week 7
lecture (`docs/reference/week-7-ai-agent-experiences.md`) and Anthropic's guidance on building
effective agents.

## Rules

1. **Start from the source, and know what's decided.** Before designing, read the Week 7 reference
   (Steps 1–6 and Part C) and the ADRs it names. Part C is *our* notes: its 🚩 items are candidates,
   "nothing here is decided until it lands in an ADR" — so never present a candidate as a decision.
   If the problem, outcome, or definition of done is unclear (lecture Step 1), stop and use
   [[problem-framing]] first; the lecture says these decide "whether you even need an agent-based
   app at all."
2. **Run the agent-or-plain-code test out loud, before any design.** Check the request against the
   lecture's Step 2 lists and state the result. Use plain code when, e.g., "You have a formula or
   fixed rules to follow", "The task is a known, fixed sequence of steps (a workflow)", or "A wrong,
   inaccurate, or unpredictable answer would be costly or unsafe". Use a model only for the parts
   where, e.g., "The model must decide the next step each time" or the app must reason over messy or
   ambiguous data. Most features split: name which part is which. *Why:* models are
   non-deterministic, and Anthropic's guidance is to pick the simplest solution that works — a
   fixed chain of model calls is a coded workflow, not an agent, so a model should never pick the
   next step when the order is already known.
3. **The model decides the work; code and people decide safety.** *(Our synthesis.)* Verdicts,
   risk tiers, rule-checks, limits, and whether anything is sent stay in deterministic code or with
   a named person — the model may draft, extract, explain, and *flag*, but never block, approve, or
   move a verdict (as ADR-0010 tiering and ADR-0014 rule-check already do). In a chat, every turn is
   a model call, so the cheap code checks run on every turn and the human gate sits on the final
   output. The mechanics belong to [[secure-coding]] and [[responsible-ai]]; this rule just places them.
4. **Choose the model, effort, and cost in the design — don't wait to be asked.** Every agent design
   names: which model each step uses (a cheaper one for open-ended chat, a stronger one where a
   wrong answer costs more); the effort/thinking setting; prompt caching for any prefix resent every
   turn (system prompt, policy text); and how many model calls one user action makes and how they
   count against the rate limit (ADR-0030). Add a gateway (e.g. OpenRouter) only when mixing
   providers — the lecture's point is flexibility to "combine different models for different
   tasks", which one provider doesn't need. Don't pick by benchmark alone: "You, the human, are the
   best judge of how well a model does." Get current prices and parameters from `claude-api`, prove
   a cheaper model with [[ai-evaluation]] before switching, and record the choice as an ADR via
   [[technical-planning]].

## Checklist before calling an agent design done

- [ ] Week 7 reference + named ADRs read; no Part C candidate stated as decided
- [ ] Problem / outcome / definition of done known (else [[problem-framing]] first)
- [ ] Agent-or-plain-code test stated, part by part; fixed sequences are coded workflows
- [ ] Every safety decision (verdict, tier, rule-check, send) sits in code or with a person
- [ ] Per-turn checks and the final human gate placed for any multi-turn feature
- [ ] Model per step, effort setting, caching, and calls-per-action named — unprompted
- [ ] In this app, every model call stays in `studio/lib/data/claude.ts` (ADR-0003), and any new
      ADR restates that one line, as Part C asks
- [ ] Handed off: evals → [[ai-evaluation]], ethics → [[responsible-ai]], injection → [[secure-coding]],
      UI → [[ux-usability]], ADR → [[technical-planning]], diff review → [[judge-arch]]

## When unsure

If you can't say which parts need a model, it's probably less of an agent than it sounds — default
to plain code and add a model only where the Step 2 ✅ list clearly applies. If the user asks for "an
agent that decides…" something with safety stakes, offer an advisory model that flags while a person
or code decides. If a design choice isn't in an ADR yet, call it a candidate and route it to
[[technical-planning]].

## Based on

- **Week 7 lecture — AI Agent Based App Experiences** (`docs/reference/week-7-ai-agent-experiences.md`):
  Step 1 requirements, Step 2 build / don't-build lists, Step 4 layers and network path, Step 5
  gateway providers, Step 6 "You Be the Judge"; Part C our notes.
- **Anthropic — "Building effective agents"** (anthropic.com/engineering/building-effective-agents):
  workflows (predefined code paths) vs agents (the model directs its own steps); start with the
  simplest solution and add complexity only when it pays.
- **Studio ADRs:** 0003 (layering), 0010 (deterministic tiering), 0014 (rule-check is code),
  0015 (self-critique), 0020 (human approval), 0030 (AI rate limits), 0032 (policy text as data).

## Examples

**Skill chaining — ❌ agent vs ✅ coded workflow**
- ❌ "Build an agent that runs draft → translate → format." The model picks the next step for an
  order that never changes.
- ✅ A small plain-code orchestrator walks the fixed list; each step is a full governed run; the
  chain stops on any flag; one line in the design names the model and the 6 calls per action.

**Co-Pilot chat — ❌ model decides vs ✅ model extracts, code decides**
- ❌ The chat reads the conversation and states the risk tier.
- ✅ The chat gathers facts and drafts the signal answers; the person confirms them; `assess()` gives
  the tier; the chat only explains it.
