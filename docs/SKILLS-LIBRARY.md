# AI Development — Skills Library

A **living library** of every Claude skill used across the Tech Fleet AI Development
Residency: the full content ("script") of each built skill, plus planned skills mapped
to the weeks that need them. This is the single source of truth for what skills exist,
what they contain, and what's coming next.

> The skill files in `.claude/skills/<name>/SKILL.md` are the **source of truth** — they
> are what Claude loads (and are synced to `~/.claude/skills/` for account-wide use). This
> document is the standard + index that mirrors them for reading, planning, and review.
> **If the two ever disagree, the files win.** When you change a skill, edit every place in one
> commit — the file, its `CLAUDE.md` line, this catalog's **full** entry (heading, `SKILL.md`
> link, description, cross-links, and the counts), and any neighbor-boundary edit — so the repo is
> always consistent. The sync gate runs on every push, so nothing about the catalog may lag.

---

- **Folders are flat.** Each skill is `.claude/skills/<name>/SKILL.md`. There are no
  category subfolders — the categories below are an *organizing index*, not directories.
- **Naming:** `lowercase-hyphen`, descriptive, matches the folder name.
- **Status legend:** ✅ built · 🔨 in progress · ⬜ planned

> This section is the **single source of truth** for how a skill is shaped and built.
> Other docs (such as the Week 1 Coding Challenge README) link here instead of repeating it.

### Skill template (canonical)

Every `SKILL.md` opens with **YAML frontmatter** — fenced by `---` above and below — holding
`name` (kebab-case, matches the folder name) and `description`. **Forbidden** anywhere in
frontmatter: angle brackets `< >`, and names starting with `claude` or `anthropic` (both
silently break upload). **Required** `metadata:` field: `version:` (semantic, e.g. `1.0`;
bump the major on a breaking rewrite, the minor on an additive change) — every `SKILL.md`
carries one. Other optional frontmatter fields: `metadata:` extras (e.g. `author`),
`allowed-tools:`, and `license:`.

The body then has the same six core parts, in order (plus an optional seventh):

1. **description** — keyword-rich; what it does *first*, then "Use when…" + triggers; third
   person; ≤1024 chars. This is the *primary* trigger. Claude tends to **under-trigger**
   skills, so make the description a little **"pushy"** — name concrete contexts and phrases
   (e.g. "…use whenever the user mentions X, Y, or Z, even if they don't say 'skill'").
2. **intent** — labeled with a `## Intent` heading right after the H1: 1–3 sentences stating
   what the skill enforces and the source it's grounded in.
3. **numbered rules** — grounded in an authoritative source.
4. **checklist** — "before calling it done".
5. **"when unsure"** — a guardrail for ambiguous cases.
6. **"based on"** — the sources it cites.
7. **examples** *(optional)* — one good/bad pair for skills where the rules need judgment
   (e.g. `ux-usability`, `clean-code`); skip for mechanical skills.

### Authoring principles (canonical)

Grounded in [Anthropic's Skill authoring best practices](https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices):

- **Concise is the #1 rule.** The context window is shared — add only what Claude doesn't
  already know. Challenge every line: "does this justify its token cost?"
- **Match degrees of freedom to the task.** Use *high freedom* (prose, principles) when many
  approaches are valid and judgment matters; *low freedom* (exact steps/scripts, "don't
  modify this command") when a task is fragile and must be done one consistent way.
- **Progressive disclosure — split when a skill outgrows one file.** Keep `SKILL.md` under
  ~500 lines. Past that, move detail into a `references/` folder, link to it **one level
  deep** from `SKILL.md`, and add a table of contents to any reference file over ~100 lines.
  Bundle `scripts/` for deterministic work and `assets/` for output templates when useful.
- **No `README.md` inside a skill folder.** All documentation lives in `SKILL.md` or
  `references/`. (Repo- and week-level READMEs are separate and fine.)

### How skills are built (canonical)

1. **Research first.** Find the *authoritative* source (OWASP, Nielsen, WCAG, Anthropic
   docs, Lean Startup, etc.). Judge source quality — prefer primary/standard sources over
   vendor blogs.
2. **Write on the template above.** Keep it concise — only what Claude doesn't already
   know; body well under 500 lines. *Tip: iterate on one hard task until Claude succeeds,
   then extract the winning approach into the skill — faster signal than broad testing.*
3. **Prove it helps (quick eval).** Before calling it done, run 2–3 realistic test prompts
   the skill targets — once *with* the skill and once *without* it (baseline) — and confirm
   the with-skill version is actually better. The skill should fix a *real* gap, not an
   imagined one. Then **test triggering**: run the skill's own trigger phrases plus 1–2
   paraphrases and confirm it loads, and one unrelated prompt and confirm it does *not* — a
   skill that doesn't fire can't help. (To debug triggering, ask Claude *"When would you use
   the X skill?"* — it quotes the description back, exposing what's missing.)
4. **Review gate — draft in chat first.** Produce the full `SKILL.md` as a draft file
   surfaced in chat. **Nothing lands in the repo yet.** Val reviews it (and may do more
   research), then approves.
5. **Install — only after approval. One commit edits every place at once:**
   (1) create `.claude/skills/<name>/SKILL.md`, (2) add a line to [`CLAUDE.md`](../CLAUDE.md),
   (3) add any reciprocal neighbor-boundary edit, and (4) add this library's **full catalog
   entry** — the `### <name> ✅` heading with its canonical `../.claude/skills/<name>/SKILL.md`
   link, the complete description and any `[[cross-links]]`, flip ⬜ to ✅ in the category table,
   and bump the status counts — then re-test triggering (it fires on its own phrases plus a
   paraphrase, and not on an unrelated prompt).
   **Definition of done:** all four, plus the triggering re-test, land in the **same commit** —
   never the file alone, and no deferred catalog sweep. `scripts/skills-gate.mjs` enforces this
   sync on every push, so an incomplete commit reds `main`. The files are the source of truth and
   win on any disagreement.
6. **Commit & push on a dedicated branch** (Val does this hands-on to keep practicing).
   **Install a skill on its own branch cut fresh from `main`, never on an active feature
   branch** — otherwise the skill's files get swept into unrelated feature commits (as happened
   to `responsible-ai` and `ai-evaluation`). **Stage only the skill's own files — never
   `git add .`:**
   ```
   git switch main && git pull
   git switch -c install-<name>-skill
   git add .claude/skills/<name>/SKILL.md docs/SKILLS-LIBRARY.md CLAUDE.md
   git commit -m "Add <name> skill" && git push -u origin install-<name>-skill
   ```
   Then open a PR to `main`. (Every skill change goes via a PR — direct pushes to `main` are
   refused since [ADR-0035](adr/0035-security-checks-block-merges.md), which ended rule D12's
   docs exception. Still stage only the skill's files, never `git add .`.)
   This branch rule governs **installing or changing a skill**. An incidental repo fix that merely
   touches the catalog (e.g. a sync/count correction, or a governance-text edit) is not a skill
   install — it follows the normal workflow (docs straight to `main`, code via PR).

### How the skills relate (governance)

The skills work as a composing team, not a relay race: **no two skills own the same
*decision*, but many skills apply to one *task*.** For any task, one skill is *accountable*
for a concern; others are *consulted* and contribute their slice.

- **Strategy** — `problem-framing` → `mvp-scoping` → `product-specs` → `technical-planning`
  (the problem → the bet → the *what & why* → the *how*); each hands off to the next.
  This is a **dependency** order run **iteratively**, not fixed phases — the authoritative
  full pipeline (incl. discovery → mvp-scoping and backlog → build plan) lives in
  [`CLAUDE.md`](../CLAUDE.md) under "The product-spec pipeline."
- **Discovery & market** — `audience-segmentation` (who), then `market-analysis` →
  `competitive-analysis` → `positioning` — all feed `product-specs`.
- **Build quality** — `ux-usability`, `accessibility`, `documentation`: consulted on any UI
  or writing.
- **Gate** — `secure-coding` (consulted on untrusted data, incl. AI/LLM input and output, and
  on any security requirement) → `testing-code-review` (the final gate before "done").
- **Oversight** — `skill-evaluation` audits whether each skill still earns its seat.

Rules of thumb: one accountable owner per responsibility; skills compose on a task; beware
over-splitting into trivially-small skills; re-evaluate skills as models and standards
change; enable only the skills a task needs, not the whole library — too many enabled at
once degrades context and triggering. (Progressive disclosure already *loads* selectively
per task; this is about not *enabling* dozens globally — a growing-library concern.)

> **Routing:** [`CLAUDE.md`](../CLAUDE.md) implements this selection as **category-aware
> routing** — place the task in one of the six categories below, scan those categories, and
> always check the cross-cutting standards (`secure-coding`, `testing-code-review`,
> `accessibility`, `ux-usability`, `documentation`) regardless of category.

> **Decisions:** significant, costly-to-reverse choices about the skill system are recorded
> as ADRs in [`docs/adr/`](adr/) (e.g. why routing is category-aware). Format: the Nygard
> five-part template defined in the `technical-planning` skill.

**The org chart** — grouped by the six categories, showing the category-aware routing model
(solid = hand-off, the next skill becomes accountable; dashed = consulted / oversight;
thick arrow = flows into):

```mermaid
flowchart TD
    SE["skill-evaluation · ② AI Dev<br/>oversight — audits every skill"]
    SA["skill-authoring · ② AI Dev<br/>shapes HOW a skill is built ✅"]
    AIE["ai-evaluation · ② AI Dev<br/>evaluates AI outputs ✅"]
    AAD["agent-app-design · ② AI Dev<br/>agent or plain code? ✅"]

    subgraph C1["① Product & Planning — the specialist pipeline"]
      direction LR
      PF["problem-framing"] --> MVP["mvp-scoping"]
      AS["audience-segmentation"] --> MA["market-analysis"] --> CA["competitive-analysis"] --> POS["positioning"] --> MVP
      MVP --> PS["product-specs"] --> BD["backlog-decomposition"] --> TP["technical-planning"]
      MVP --> RP["rapid-prototyping"] --> TP
      POS --> PD["pitch-deck"]
      AS -. consults .- PF
    end

    subgraph XC["Always-consult standards — checked on any build, whatever the category"]
      direction LR
      UX["ux-usability · ③"] -. consults .- A11Y["accessibility · ③<br/>WCAG 2.2 AA"]
      DOC["documentation · ④"]
      JA["judge-arch · ④<br/>architecture review"]
      SEC["secure-coding · ⑤<br/>untrusted data · OWASP 2025"] -. flags .-> TCR["testing-code-review · ⑤<br/>final gate"]
      RAI["responsible-ai · ② AI Dev<br/>any AI feature ✅"]
    end

    AID["② AI Development — planned<br/>prompt-engineering · rag-retrieval"]
    C6["⑥ Delivery & Integration — planned (W3–8)<br/>deployment · git-workflow · api-integration · seo-aeo"]

    SE -. oversees .-> C1
    TP ==> XC
    XC ==> C6
    SE -. seats .-> AID
    SA -. pairs with .- SE
    RAI -. defers measurement to .-> AIE
    AAD -. hands evals to .-> AIE

    classDef strat fill:#E1F5EE,stroke:#0F6E56,color:#04342C;
    classDef build fill:#FAECE7,stroke:#993C1D,color:#4A1B0C;
    classDef gate fill:#F1EFE8,stroke:#5F5E5A,color:#2C2C2A;
    classDef over fill:#EEEDFE,stroke:#534AB7,color:#26215C;
    classDef plan fill:#F5F5F3,stroke:#9A9A95,color:#55554F;
    class PF,MVP,PS,TP,BD,RP,AS,MA,CA,POS,PD strat;
    class UX,A11Y,DOC build;
    class SEC,TCR,JA,RAI,AIE,AAD gate;
    class SE,SA over;
    class AID,C6 plan;
```

---

## Status overview

| Category | Skills | Built |
|---|---|---|
| 1. Product & Planning | problem-framing ✅ · mvp-scoping ✅ · product-specs ✅ · technical-planning ✅ · rapid-prototyping ✅ · backlog-decomposition ✅ · audience-segmentation ✅ · market-analysis ✅ · competitive-analysis ✅ · positioning ✅ · pitch-deck ✅ | 11 / 11 |
| 2. AI Development | skill-authoring ✅ · skill-evaluation ✅ · responsible-ai ✅ · ai-evaluation ✅ · agent-app-design ✅ · prompt-engineering ⬜ · rag-retrieval ⬜ | 5 / 7 |
| 3. Design & Experience | ux-usability ✅ · accessibility ✅ | 2 / 2 |
| 4. Code Craft | documentation ✅ · judge-arch ✅ · clean-code ⬜ · error-handling-logging ⬜ | 2 / 4 |
| 5. Security & Testing | secure-coding ✅ · testing-code-review ✅ · ci-cd-pipeline ✅ · security-testing ✅ | 4 / 4 |
| 6. Delivery & Integration | deployment ⬜ · git-workflow ⬜ · api-integration ⬜ · seo-aeo ⬜ | 0 / 4 |

**Total: 24 built · 8 planned**

---

## Residency roadmap (which skill for which week)

| Week | Due | Challenge | Skills |
|---|---|---|---|
| W1 | Oct 19 | GitHub + Skills | the 6 built skills ✅ |
| W2 | Oct 26 | Product Specifications | `problem-framing` ✅ · `mvp-scoping` ✅ · `product-specs` ✅ · `technical-planning` ✅ · `backlog-decomposition` ✅ · `audience-segmentation` ✅ · `market-analysis` ✅ · `competitive-analysis` ✅ · `positioning` ✅ · `pitch-deck` ✅ |
| W3 | Nov 2 | Host a Web App | `rapid-prototyping` ✅ · `deployment` ⬜ · `git-workflow` ⬜ |
| W4 | Nov 9 | AI Chatbot (career coach) | `prompt-engineering` ⬜ · `agent-app-design` ✅ *(built Week 7)* · `ai-evaluation` ✅ · `responsible-ai` ✅ |
| W5 | Nov 16 | PenTest a Codebase | `secure-coding` ✅ · `security-testing` ✅ |
| W6 | Nov 30 | PWA + Microservices | `technical-planning` ✅ · `clean-code` ⬜ · `error-handling-logging` ⬜ |
| W7 | Dec 14 | Integrate Apps | `api-integration` ⬜ |
| W8 | Dec 21 | SEO / AEO Strategy | `seo-aeo` ⬜ |

*(`rag-retrieval` slots in wherever the work needs it — likely around W4. `responsible-ai` ✅ is cross-cutting: it applies to any AI feature, not a single week.)*

---

# The skills

> Each **built** skill links to its `SKILL.md` — the source of truth. Planned skills show intended scope. (This is an index, not a copy, so it cannot drift.)

## 1. Product & Planning

### problem-framing ✅
*Grounded in: Tech Fleet Product Requirements Masterclass + 5 Whys · [`SKILL.md`](../.claude/skills/problem-framing/SKILL.md)*


Discovery before solutions: dig to the ROOT (5 Whys), break the problem into aspects, write a formal problem statement + problem checklist, and convert it to a user story. The new front of the strategy chain — feeds [[mvp-scoping]] and [[product-specs]].

### mvp-scoping ✅
*Grounded in: Lean Startup + user stories + MoSCoW + Tech Fleet Vision/Scope/Roadmap workshop · [`SKILL.md`](../.claude/skills/mvp-scoping/SKILL.md)*


The riskiest-assumption bet → user stories → a MoSCoW cut → stage into **MVP vs MMP** (Risk×Certainty + Effort×Value) → vision board per audience per release → scope-of-outcomes table. Keeps release claims matched to scope; leading vs lagging KPIs. Feeds [[product-specs]], [[technical-planning]], and [[backlog-decomposition]].

### product-specs ✅
*Grounded in: PRD practice + user stories/acceptance criteria · [`SKILL.md`](../.claude/skills/product-specs/SKILL.md)*


The *what & why*: problem-first PRDs, testable user-story requirements, success metrics. Reuses [[mvp-scoping]]; defers the *how* to [[technical-planning]].

### technical-planning ✅
*Grounded in: ADRs (Michael Nygard) + YAGNI + agile build-plan (non-functional before functional) + BDD + INVEST · [`SKILL.md`](../.claude/skills/technical-planning/SKILL.md)*


The *how*, end to end: the simplest stack that fits + ADRs that record all consequences; the **build plan** — sequence the build non-functional-before-functional (tooling → data → architecture → security → DevOps → QA → features) with a dependency spine and a walking skeleton; and the **delivery specs** — non-functional requirements ("shall" + binary pass/fail verification) and task-level technical requirements (acceptance + BDD + API/data-flow + UI). Plans what [[product-specs]] defined; hands the work breakdown to [[backlog-decomposition]]; takes the agent-or-code and model choice from [[agent-app-design]] and records it as an ADR.

### rapid-prototyping ✅
*Grounded in: Throwaway prototyping (Brooks, McConnell) + Wizard-of-Oz for AI + startup prototyping-speed study · [`SKILL.md`](../.claude/skills/rapid-prototyping/SKILL.md)*


The build craft: make a rough working version fast to answer *one* question, then throw it away. Fidelity by the question (low early, high only once a flow is settled or trust is under test), happy path only, reuse components/design systems, fake data/integrations and the AI (Wizard-of-Oz), spend effort on the uncertain part, and rebuild — never promote — for production. Executes what [[mvp-scoping]] scoped; hands a graduating prototype to [[technical-planning]] and [[secure-coding]]; testing it is [[ux-usability]].

### backlog-decomposition ✅
*Grounded in: SAFe epic/feature/story hierarchy + INVEST (Bill Wake) + Scrum refinement + Kanban (Anderson) · [`SKILL.md`](../.claude/skills/backlog-decomposition/SKILL.md)*


Organizes a defined scope into an Epic → Feature → Task hierarchy and a groomed, prioritized backlog / Kanban board. Owns the work-breakdown *structure* (clustering, altitude, granularity, single-home for cross-cutting capabilities, board tags, dependency/risk order); consults [[product-specs]] (feature stories + ACs), [[technical-planning]] (task breakdown + the build sequence / delivery specs), and [[mvp-scoping]] (the MoSCoW cut).

### audience-segmentation ✅
*Grounded in: Tech Fleet Audience Segmentation Workshop · [`SKILL.md`](../.claude/skills/audience-segmentation/SKILL.md)*


*Who* and *which use cases*: segment across four lenses → focus audiences (label + traits) → motivations → situational/life goals → the use-case table (problem aspect → when today → business goal → future scenario), in tight sticky phrasing. Consults [[problem-framing]] (roots, no-solutions); feeds [[mvp-scoping]] and [[product-specs]].

### market-analysis ✅
*Grounded in: Tech Fleet Market Research Workshop + TAM/SAM/SOM · [`SKILL.md`](../.claude/skills/market-analysis/SKILL.md)*


Sizes and shapes the opportunity: market segments (categories, primary vs adjacent) → size (sourced ranges, no invented precision; headline TAM vs the real addressable *intersection*) → opportunity (big enough + not too crowded = whitespace). Consults [[audience-segmentation]] (who); feeds [[competitive-analysis]] and [[product-specs]].

### competitive-analysis ✅
*Grounded in: Tech Fleet Market Research Workshop + competitive-analysis practice · [`SKILL.md`](../.claude/skills/competitive-analysis/SKILL.md)*


Studies who else solves the problem to find the gap: direct/indirect (by *customer overlap*) ranked by product similarity → questions that test differentiation → comparison table → feature grid (provided-vs-DIY lens ✅/⚠️/🚫; table-stakes vs differentiators; only griddable products, non-products become positioning notes) → whitespace. Consults [[market-analysis]]; feeds [[positioning]] and [[product-specs]].

### positioning ✅
*Grounded in: Geoffrey Moore (Crossing the Chasm) + Tech Fleet Market Research Workshop · [`SKILL.md`](../.claude/skills/positioning/SKILL.md)*


One sharp, defensible claim: *For [audience] who [need], [product] is a [category] that [benefit] — unlike [alternative], which [gap].* Reuses audiences + gaps (doesn't re-derive), leads with differentiated *impact* not features, one audience + one benefit, concedes table-stakes. Consults [[audience-segmentation]] and [[competitive-analysis]]; feeds [[product-specs]] and [[pitch-deck]].

### pitch-deck ✅
*Grounded in: Guy Kawasaki 10/20/30 + Sequoia pitch arc + Rockefeller "Digital Storytelling for Social Impact" + Michael Alley assertion-evidence + Richard Mayer multimedia learning · [`SKILL.md`](../.claude/skills/pitch-deck/SKILL.md)*


The communication capstone, in two modes — pick the mode first by asking whether the audience should *decide* or *understand*. **Both modes:** assembles finished deliverables, doesn't re-analyze; one message per slide with a full-sentence takeaway title; core idea as the designed centerpiece, decoration cut; trust shown as mechanisms not adjectives; and **sourcing integrity under compression** (ranges with the firm named, quotes only verbatim, synthesis stated as ours). **Pitch mode:** ~10 slides, problem at magnitude led by the pain, solution mapped to the problem, ends on vision + what to validate next (not a fundraise ask). **Explainer mode** (research-report, lecture, training decks): mirrors the source report's structure, defines terms first, proves each claim with a diagram/table/worked example instead of pasted bullets, keeps security examples to harmless test inputs beside the fix, and ends on a recap + actions. Reuses [[positioning]], [[market-analysis]], [[competitive-analysis]], [[audience-segmentation]], [[mvp-scoping]], [[product-specs]]; consults [[ux-usability]] and [[accessibility]]. *(v1.1 — explainer mode added for the Week 6 research-report deck.)*

---

## 2. AI Development

### skill-evaluation ✅
*Grounded in: Anthropic skill-creator + Skill authoring best practices · [`SKILL.md`](../.claude/skills/skill-evaluation/SKILL.md) · Meta-tooling (not tied to a residency week)*


Proves a skill beats a no-skill baseline — triggering tests, verifiable assertions, and a keep/revise/cut verdict.

### skill-authoring ✅
*Grounded in: Anthropic Skill authoring best practices + the canonical template in SKILLS-LIBRARY.md · [`SKILL.md`](../.claude/skills/skill-authoring/SKILL.md) · Meta-tooling (not tied to a residency week)*


Owns HOW a skill is shaped and built — frontmatter, the six-part body, and the authoring principles (concise first, match degrees of freedom, explain the *why*, progressive disclosure, split past ~500 lines). The authoring half of the meta-tooling pair with [[skill-evaluation]] (which proves it works / triggers / earns its cost).

### prompt-engineering ⬜ *(planned — Week 4, due Nov 9)*
Intended scope: writing effective prompts for the Claude API — clear role/task/context,
output format, few-shot examples, constraints, and testing across inputs.
*Likely grounded in: Anthropic prompt engineering guidance.*

### agent-app-design ✅
*Grounded in: Week 7 lecture — AI Agent Based App Experiences ([`week-7-ai-agent-experiences.md`](reference/week-7-ai-agent-experiences.md)) · Anthropic "Building effective agents" (Dec 2024) · Studio ADRs 0003/0010/0014/0030 · [`SKILL.md`](../.claude/skills/agent-app-design/SKILL.md)*


Decides whether an AI feature should be an agent at all, before design starts: read the Week 7 reference and treat its Part C items as candidates, not decisions; run the lecture's Step 2 **agent-or-plain-code test** out loud, part by part — a known, fixed sequence is a coded **workflow**, not an agent; **the model decides the work, code and people decide safety** (verdicts, tiers, rule-checks, sending); and name the **model, effort, caching, and calls-per-action up front**, adding a gateway only when mixing providers. Replaces the planned `agentic-workflow-design` slot, renamed because the lecture says a fixed sequence of steps (a workflow) is exactly what *not* to build an agent for. Starts from [[problem-framing]] when the problem is unclear; hands evals to [[ai-evaluation]], ethics and human-in-the-loop to [[responsible-ai]], injection to [[secure-coding]], chat UI to [[ux-usability]], the ADR to [[technical-planning]], and diff review to [[judge-arch]].

### rag-retrieval ⬜ *(planned — around Week 4)*
Intended scope: retrieval-augmented generation — chunking, embeddings, grounding answers
in sources, and avoiding hallucination.
*Likely grounded in: RAG best practices.*

### ai-evaluation ✅
*Grounded in: Anthropic eval guidance · LLM-as-a-Judge (Zheng et al. 2023) · G-Eval · RAGAS · HELM · [`SKILL.md`](../.claude/skills/ai-evaluation/SKILL.md)*


Measures whether an LLM's/agent's **outputs** are good (the non-deterministic counterpart to code tests): define measurable success criteria → build a held-fixed eval set (real + edge, no leakage) → grade cheapest-first (code → LLM-as-judge → human) → score **per dimension, not one average** → **validate the judge** vs human labels + pin its model/rubric version + watch position/verbosity/self-preference bias → re-run as a **regression gate**. Includes the three RAG checks (faithfulness, answer relevance, context precision). Owns output-quality measurement that [[responsible-ai]] defers here; distinct from [[skill-evaluation]] (evaluates Skills) and [[testing-code-review]] (deterministic code). Consults [[rag-retrieval]] (building RAG) and [[technical-planning]] (the eval harness as NFR).

### responsible-ai ✅
*Grounded in: NIST AI RMF (+ GenAI Profile) · OECD AI Principles · UNESCO Ethics of AI · EU AI Act · ISO/IEC 42001/23894 · Fairness and ML · Microsoft HAX / Google PAIR · [`SKILL.md`](../.claude/skills/responsible-ai/SKILL.md)*


The responsible-AI gate for any AI-powered feature, organized by NIST's Govern/Map/Measure/Manage: name an accountable human + record costly choices as ADRs; map stakes + prohibited uses (**no scoring/ranking people**); disclose AI involvement; design against fabrication; check bias on real/edge inputs; govern the data sent to a model; keep a **human in the loop** for consequential decisions; log + monitor with an off switch. The accountable owner of the "provenance / trust / guardrails" concern other skills only *name*. Consults [[secure-coding]] (data protection + prompt-injection defenses), [[ai-evaluation]] (output measurement), [[judge-arch]] (guardrail placement), [[accessibility]] (UI access), [[agent-app-design]] (whether it should be an agent, and its model), and [[technical-planning]] (requirements → NFRs/ADRs).

---

## 3. Design & Experience

### ux-usability ✅
*Grounded in: Nielsen's heuristics + enterprise UX · [`SKILL.md`](../.claude/skills/ux-usability/SKILL.md)*


Clear, efficient, role-aware interfaces via Nielsen's heuristics + enterprise UX. Consults [[accessibility]].

### accessibility ✅
*Grounded in: WCAG 2.2 AA / POUR · [`SKILL.md`](../.claude/skills/accessibility/SKILL.md)*


WCAG 2.2 AA / POUR — text alternatives, keyboard operability, contrast, semantic HTML. Consulted on any UI.

---

## 4. Code Craft

### documentation ✅
*Grounded in: Diátaxis + Google/Chromium doc practices · [`SKILL.md`](../.claude/skills/documentation/SKILL.md)*


READMEs, comments, and API docs via Diataxis — comments explain *why*; link, don't duplicate.

### judge-arch ✅
*Grounded in: Fowler's layered architecture + the 4 architecture questions · [`SKILL.md`](../.claude/skills/judge-arch/SKILL.md)*


Architecture review of a diff before done/merge — four questions: right place (layering / Leak Test), who owns the data, what it depends on (coupling), what happens when it breaks (resilience). The generation-time half of the quality sandwich; its back-end is `arch-gate.mjs` in CI. Consulted on any app-code change. Grounded in [[technical-planning]] (ADR-0003); pairs with [[testing-code-review]] and [[secure-coding]].

### clean-code ⬜ *(planned — Week 6, due Nov 30)*
Intended scope: readable, maintainable code — clear naming, small focused functions,
no duplication, consistent structure, and avoiding premature complexity.
*Likely grounded in: Clean Code principles + language style guides.*

### error-handling-logging ⬜ *(planned — Week 6)*
Intended scope: robust failure handling — meaningful errors, graceful degradation,
structured logging, and never swallowing exceptions silently.
*Likely grounded in: production reliability / observability practices.*

---

## 5. Security & Testing

### secure-coding ✅
*Grounded in: OWASP Top 10:2025 + OWASP Cheat Sheet Series (incl. LLM Prompt Injection Prevention) · [`SKILL.md`](../.claude/skills/secure-coding/SKILL.md)*


Secure coding against the OWASP Top 10:2025, built around "never trust the user": server-side access control + least privilege (RLS on every table); the injection family — XSS, prompt, command, SQL injection as one bug (untrusted input run as a command) stopped per layer, including query-builder filter strings; secrets and security logic kept out of the client; secure config, supply-chain hygiene, safe file/path handling, rate limiting; prompt injection treated as direct + indirect, with tool permissions enforced in code outside the model; fail safely and log without leaking; and each threat turned into a plain, testable requirement → acceptance criteria + BDD (attacker path) → a blocking CI check. Consulted on any untrusted data. Defers pentests/threat-model test plans to [[security-testing]], test coverage to [[testing-code-review]], AI ethics/disclosure to [[responsible-ai]]. *(v2.0 — rebuilt for Week 6 Information & Network Security.)*

### testing-code-review ✅
*Grounded in: Testing Pyramid + Google review practices · [`SKILL.md`](../.claude/skills/testing-code-review/SKILL.md)*


Meaningful tests (the pyramid) + rigorous review (Google priorities). The final gate before "done".

### ci-cd-pipeline ✅
*Grounded in: GitHub Actions CI/CD practice · [`SKILL.md`](../.claude/skills/ci-cd-pipeline/SKILL.md)*


Automated CI/CD gate on GitHub Actions — required checks on every push, kept fast and deterministic; script-judgeable checks (architecture, tests, regressions, security/dependency scans, a11y) in CI and human/real-env concerns out; each check traced to the requirement it protects; proven by a red-to-green run.

### security-testing ✅
*Grounded in: OWASP Web Security Testing Guide + OWASP Security Testing Framework + OWASP Top 10:2025 · [`SKILL.md`](../.claude/skills/security-testing/SKILL.md)*


Plans and runs a disciplined security test of an existing codebase: get written authorization and scope *before* testing (the line between a pentest and an attack); test at every phase, not one pass at the end; threat-model in six steps (draw it + mark layer-crossings → assets tied to C/I/A → what could go wrong per layer → rank by likelihood × damage → fix/remove/transfer/accept → re-check); test every software layer × network tier from a per-layer grid with OWASP Testing Guide refs; hunt injection as one family (XSS, SQL, command, prompt injection) typed *and* hidden; fill the audit table before testing then skeptically audit it; record findings by P0–P3 severity → recommendation → BDD (attacker path) → a blocking CI check. This skill *finds* vulnerabilities and runs the test; the defenses it checks for are owned by [[secure-coding]] (which routes pentests and threat-model test plans here). Composes with [[testing-code-review]] and [[ci-cd-pipeline]] (where the blocking checks live).

---

## 6. Delivery & Integration

### deployment ⬜ *(planned — Week 3, due Nov 2)*
Intended scope: getting an app live — hosting, environment variables/config, build steps,
and basic CI so deploys are repeatable.
*Likely grounded in: Twelve-Factor App.*

### git-workflow ⬜ *(planned — Week 3)*
Intended scope: a clean version-control workflow — branches, meaningful commits, pull
requests, `.gitignore` hygiene, and commit ≠ push discipline.
*Likely grounded in: Git flow / trunk-based development basics.*

### api-integration ⬜ *(planned — Week 7, due Dec 14)*
Intended scope: connecting apps and services — consuming REST APIs, handling auth, rate
limits, retries, and failures gracefully.
*Likely grounded in: REST / API integration best practices.*

### seo-aeo ⬜ *(planned — Week 8, due Dec 21)*
Intended scope: making an app discoverable by search engines and answer engines — meta
tags, structured data, performance, and content structured for AI answer extraction.
*Likely grounded in: SEO fundamentals + AEO (answer engine optimization) practices.*
