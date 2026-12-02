# Week 7 Lecture Reference — AI Agent Based App Experiences

> **What this is.** A capture of the Week 7 residency lecture on **AI agent-based app experiences**
> (chatbots and agentic apps), kept so both Claude accounts and every Claude Code chat working on the
> Studio's Week 7 work share the same grounding. Diátaxis type: **Reference** (the lecture's facts and
> method). It is *not* a rule set — anything we decide to *adopt* graduates to an ADR, a skill, or
> [`BUILD-RULEBOOK.md`](../BUILD-RULEBOOK.md).
>
> **Sources.** (1) Screenshots of the Week 7 Figma lecture board, provided by Val (2026-11-30).
> (2) NotebookLM summaries for the class, pasted by Val. (3) Outside sources we read to check the first
> two (2026-12-01). [Part D](#part-d--sources-and-differences) says how far to trust each.
> Internal reference only.
>
> **How to read it.**
> - **Organised around the lecture's own 9 steps** ("How to Make an Agent-Based App"). General slides
>   come first (Part A), each step's material is grouped under that step (Part B), our notes are in
>   Part C, and sources and differences are in Part D. The original board order is in the
>   [Capture log](#capture-log).
> - **Who is speaking:** unlabelled quotes and "board text" = the board (obvious typos tidied) ·
>   **NotebookLM** = the AI-generated summaries · **Outside check** = other sources, named each time ·
>   *(our note)* / *(our description)* = our synthesis, not the lecture.
> - **"Not captured"** = unreadable or cut off in the screenshots.

---

## The 9 steps at a glance (map of this doc)

| # | Step (board title) | Where it's covered |
|---|---|---|
| 1 | Get your requirements straight | [Step 1](#step-1--get-your-requirements-straight) |
| 2 | Determine whether an agent-based app makes sense | [Step 2](#step-2--determine-whether-an-agent-based-app-makes-sense) |
| 3 | Engineer the data properly | [Step 3](#step-3--engineer-the-data-properly) |
| 4 | Create technical architecture | [Step 4](#step-4--create-technical-architecture) |
| 5 | Choose the AI GATEWAY PROVIDER | [Step 5](#step-5--choose-the-ai-gateway-provider) |
| 6 | Choose the right AI Models for the Tasks | [Step 6](#step-6--choose-the-right-ai-models-for-the-tasks) |
| 7 | Refine the prompts to the AI Gateway Provider models | [Steps 7–9](#steps-79--prompts-code-evaluate-refine) — *no dedicated slides* |
| 7 | Code | [Steps 7–9](#steps-79--prompts-code-evaluate-refine) — *no dedicated slides* |
| 8 | Test the experience yourself with AI behavior evaluations | [Steps 7–9](#steps-79--prompts-code-evaluate-refine) — *no dedicated slides* |
| 9 | Refine based on your AI evaluation | [Steps 7–9](#steps-79--prompts-code-evaluate-refine) — *no dedicated slides* |

*(Our notes: (1) The board numbers **two** steps "7" — ten steps numbered 1–9; we kept its numbering.
(2) On the board, every step card's description is still placeholder "Lorem ipsum" text — only the
titles have content. (3) Which slides belong to which step is **our** grouping; the board lays the
slides out one after another without labelling them by step.)*

---

# Part A — The big picture

## A1. This week's focus — the green circles

**Board:** "WE ARE COVERING THE GREEN CIRCLES THIS WEEK" — two circles from the Skills and Practices
Framework are highlighted green:

- **AI User Experience** — in the **User Experience** circle.
- **Data Engineering** — in the **Product Management** circle.

**"Table Reference from Skills and Practices Framework"** (board text):

| Area | What is it? | Examples of Deliverables |
|---|---|---|
| **Data Engineering** | "Architecting and designing the flow, structure, and use of data within technology infrastructure" | Data Model Design · Data Architecture · Data Flow Design · Data Source Design |
| **AI User Experience** | "Designing the flow and end-user experience for people that use AI agents within apps" | Agent Architecture · Conversation Design · Interaction Design |

<details>
<summary>The other (not-green) circles on the board, for context</summary>

- **User Experience:** UX Writing · Information Architecture · Interaction Design · Interface Design ·
  Voice Interface Design · Customer Experience Design · UX Operations · Accessibility · Universal
  Design · Generative Research · Evaluative Research · Conversation Design · Human-computer
  interaction · UX Strategy · Systems Design.
- **Product Management:** Go-To-Market · Requirements · Product Strategy · Data Analysis · Backlog
  Management · Product Operations · Project Management · Quality Engineering · Information Security ·
  User Experience · Customer Segmentation · Business Models · Price Modeling · Technical Architecture ·
  Network Technology · Development Operations · Network Security · QA (Quality Assurance) · Development.

</details>

*(Our note: "Conversation Design" and "Interaction Design" are their own white circles in the UX group
**and** deliverables of the green AI User Experience row — so this week touches them through AI UX.)*

---

## A2. We are here — the milestone map

**Board title:** "We are here." The delivery lifecycle as two milestones that **"Repeat
continuously"**, with each milestone's deliverables underneath. **Week 7** arrows point at three
deliverables (highlighted green).

**Requirements Milestone** — steps (board text):

1. **Epics, Features, Tasks** — "Organize the backlog based on the release vision and scope."
2. **Acceptance Criteria** — "Create details that provide the instructions for delivery in research,
   design, and development."
3. **Refinement** — "Review the documented requirements with teammates and clients to refine details."
4. **Plan** — "Decide when features and tasks will be built toward the release."
5. **UX Research · UX Design · Development · Content** (in parallel) — "Do the research, design,
   content, and development work in parallel."

**Acceptance Testing Milestone** — steps (board text):

6. **User Acceptance** — "Review the work in progress with clients and users to evaluate the result
   and the direction of the release."
7. **QA** — "Test the functionality to ensure it works well and doesn't have bugs."
8. **Feedback Collection** — "Collect feedback from users and from clients related to the release
   features and gather information about changes."

**Deliverables in each milestone** (🟩 = marked **Week 7** on the board):

| Requirements (planning) | Requirements (build work) | Acceptance Testing |
|---|---|---|
| Acceptance Criteria / User Stories | Brand Assets | QA Test Scenarios |
| 🟩 **Task Flows** | Brand Identity (Brand Identity Workshop) | AI Agent Evals |
| Use Case Scenarios / BDD Scenarios | Editorial Style Guide | Evaluative UX Research |
| Backlog | Prototypes (Page Layout Workshop) | PenTest Security Report |
| Architecture Decision Records | Site Map (Site Map Design Workshop) | |
| Database Architecture | 🟩 **Interaction Design** | |
| Software Patterns | Design Annotations | |
| Security Protocol | Low Fidelity Prototypes | |
| 🟩 **Data Engineering** | High Fidelity Prototypes | |
| | Copywriting Documents *(list continues; the rest is not captured)* | |

*(Our notes: (1) The column names "planning" / "build work" are ours — on the board both are headed
"DELIVERABLES IN MILESTONE." (2) **AI Agent Evals** sits under Acceptance Testing but is **not**
marked Week 7.)*

---

## A3. The Different Types of "Agents"

**Board title:** "The Different Types of "Agents"" — subtitle: "(Really, this is just three kids in a
coat pretending to be a grown up)"

> **Board text:** "The word "Agent" is used all over the place now. We synonymously use it for a lot of
> different kinds of AI interactions. Each "Chat" in Claude is "an agent". "Agents" can run locally on
> a computer by themselves. You can integrate an "Agent" into a user experience (a web, desktop, mobile
> app, or even by voice). It's important to understand the anatomy of the agent and the types of Agents
> out there so that you can solve the right problems and solve the problems correctly. You will learn
> how to architect the "grown up in the coat" Agent: Three layers stacked on each other, making up a
> holistic experience for users. Think of it like a "pretend grown up": three kids in a coat, looking
> like an adult, for all intents and purposes they really to come off as an adult, but if you look
> behind the scenes you see a different story: three kids stacked on top of each other. Here are the
> types of Agents you will hear about."

### The "Pretend" Agent — *what we're building in this class*

> **Subtitle:** "Really, this is just three kids in a coat pretending to be a grown up. APIs, screens,
> and data being pulled together to serve a purpose."
>
> **Board text:** "A lot of applications you see that are "Agent-Based" are really this kind of
> "Agent." They do NOT use AI models themselves. They use a Service Layer to send a prompt to a model
> that's running on some data center, and then that model does work, and sends a response back to the
> app, and the app uses it in some way. This is the kind of Agentic App we're going to build!"

A photo of three kids stacked in one coat, with an arrow: **"This is what we're making in this
class."** The kids are labelled top to bottom:

| Kid in the coat | Board label |
|---|---|
| Top (the "face") | "The End-User Experience" |
| Middle | "The AI Models being called through API" |
| Bottom (holding it up) | "The "Brain"; AKA data" |

### The Chat Agent

> **Subtitle:** "An AI model that operates tasks on its own on a continuous basis"
>
> **Board text:** "In Claude or any other LLM app, each time you open a chat you are "starting an
> agent" which is an AI model that does tasks for you based on the instructions you give it. You could
> have many chats open, and so, you would have many "Chat Agents" running. But unlike Autonomous
> agents, they do not do work on their own until you give them permission to do so, and you give them
> instructions to follow."

Illustrated with a screenshot of the Claude app sidebar, arrows from each open chat to the label
**"Chat" Agents**.

*(Our note: this subtitle is identical to the Autonomous Agent's, but the body says the opposite —
chat agents do **not** work on their own. Looks like a copy-paste on the board; we trust the body.)*

### The Autonomous Agent

> **Subtitle:** "An AI model that operates tasks on its own on a continuous basis"
>
> **Board text:** "Autonomous agents operate on their own without you directing them every moment.
> Unlike a Chat GPT or Claude "Chat Agent", the Autonomous Agents live on their own computer (either in
> the cloud or on your own computer) and they have access to whatever they need on that computer. They
> operate on their own, learn on their own, give themselves instructions, and decide on their own."

Illustrated with a film still of a witch sending out a flock of flying creatures, labelled **"You"**
(the witch) and **"Autonomous Agents"** (the flock).

**At a glance** *(our summary of the three panels):*

| Type | Who starts the work? | Where it runs | In this class? |
|---|---|---|---|
| "Pretend" Agent | The app, via its Service Layer, sending a prompt | App + a model in a data center via API | **Yes — this is what we build** |
| Chat Agent | You — give instructions and permission | An LLM app (Claude, ChatGPT) | Context |
| Autonomous Agent | Itself — "give themselves instructions" | Its own computer (cloud or yours) | Context |

> **NotebookLM adds:**
> - **Pretend Agent** — the model "returns structured data (like JSON) back to the application to
>   render the result".
> - **Chat Agent** — "It maintains temporary session memory and executes instructions only when directly
>   prompted by the user". This supports our reading of the repeated subtitle above.
> - **Autonomous Agent** — "It plans tasks, uses tools, evaluates its own progress, and makes decisions
>   with minimal human intervention".

> **Outside check** — [Anthropic, "Building effective agents"](https://www.anthropic.com/engineering/building-effective-agents)
> splits these systems differently: **workflows** run models and tools along "predefined code paths";
> **agents** direct their own process and tool use. Memory is one of the add-ons to a basic model call,
> and the page doesn't say memory alone makes something an agent. *(Our note: so "agent" on this board
> is broader than Anthropic's use. The Pretend Agent can be either one.)*

---

## A4. Here are some demos of Agent-Based Apps I have built

Four agent-based apps the instructor built. Each card has a link preview on the board (URLs
not captured).

**Hat Check Job Decoder** — "Takes a job description, uses a closed data set, and:
1. Determines how well the job posting matches standards
2. Translates the job posting language into plain terms
3. Shows what job seekers should put on their resume that the posting never mentions, or mentions
   that's extra
4. Prepares seekers for the interview"

**Fleety: Tech Fleet's ChatBot** — "Through prompting, Fleety can:
- Review files that users give it
- Recommend plans for cross-functional team work
- Utilize the closed data set and guide people on Tech Fleet training"

**Automated Hand-Off Generator** — "Provide the deliverables files that you did in a project, and
agents will:
- Parse the content
- Extract meaning
- Narrate the content
- Put the results into a format that tells a story
- Makes different versions for Tech Fleet org, the client, and teammates
- Produces slide deck versions for each
- Produces hand-off documents with links"

**IN PROGRESS — ProblemOps Agent and Platform** — "Works with teams autonomously to produce shared
understanding materials in their own Notion or whatever other backlog program they use:
- Vision
- Scope
- Discovery
- Secondary research
- Problem statements
- Problem Checklists
- Acceptance criteria"

*(Our note: Hat Check and Fleety both use a **"closed data set"** — the "Closed RAG" idea in the
glossary below. The Hand-Off Generator is the running example in
[Step 4 → Agent-Based Apps in Action](#agent-based-apps-in-action).)*

---

## A5. AI Agent Glossary

The board's vocabulary, in the board's order (alphabetical). Definitions are board text.

| Term | Definition (as on the board) |
|---|---|
| **Agent-Based App** | An app built around one or more agents: it gives them a goal, tools, and a loop, and wires their decisions into a real user experience. |
| **AI Gateway Provider** | A service that hosts the models your app calls (OpenAI, Anthropic, OpenRouter, Ollama). You send a request to their API and get the response back. |
| **Autonomous Agents** | Agents that run their own loop with little human input - they plan, act, and decide when they're done. More capable, but harder to predict and control. |
| **Chatbot Agents** | Agents you talk to in a chat interface. They hold a conversation, remember context, and can call tools, not just reply with text. |
| **Closed RAG** | RAG limited to a fixed, private set of your own documents - the model pulls only from that trusted source, not the open web. |
| **Data Engineering** | Getting data ready for an agent: collecting, cleaning, chunking, and storing it (often as embeddings) so the app can retrieve and ground answers on it. |
| **JSON** | A simple text format for structured data (keys and values). Agents use it to return answers your code can read, and to describe tool calls. |
| **Knowledge Graph** | A network of facts stored as entities and the relationships between them (e.g., "Ada —wrote→ report"). Agents query it to pull connected, structured knowledge instead of searching plain text. |
| **Ontology** | The formal definition of a domain's concepts and how they relate. It's a data set of the shared vocabulary and rules a knowledge graph follows so data stays consistent and machine-readable. |
| **Ontology RAG** | RAG that retrieves from a structured knowledge graph (defined by an ontology) instead of plain text chunks — so the agent pulls precise, connected facts, even multi-hop, with less hallucination and clearer sources. |
| **Provider** | Whoever serves the model (OpenAI, OpenRouter, Ollama). Many speak the same OpenAI-compatible API, so you can swap them. |
| **RAG (Retrieval-Augmented Generation)** | Fetching the right data and putting it in the prompt so the model answers from your facts instead of guessing. |

*(Our note: the glossary's **"Chatbot Agents"** — hold a conversation, remember context, call tools —
describes the in-app chat we'd build. That's different from A3's **"Chat Agent"**, which is a chat
*you* open in Claude or ChatGPT.)*

---

# Part B — How to Make an Agent-Based App (the 9 steps)

The board's method, as a numbered timeline (titles only — see the [map](#the-9-steps-at-a-glance-map-of-this-doc)).
Each step below gathers the slides that fill it in.

## Step 1 — Get your requirements straight

### CHOOSE THE RIGHT SOLUTION FOR THE RIGHT PROBLEMS

A ten-panel cartoon set in the restaurant world: one customer request, seen by each person along the
way. Captions are board text; picture descriptions are ours.

| # | Caption (board text) | What the picture shows *(our description)* |
|---|---|---|
| 1 | What the customer said they wanted | A simple two-tier cake with one candle |
| 2 | What the waiter heard | A tall four-tier cake |
| 3 | What the chef thought it was | A three-tier green-and-brown cake covered in candles |
| 4 | What the restaurant owners thought they were making | A cherry pie — not a cake at all |
| 5 | What Evil Cake Corporation envisioned | A spooky cake with bats, a potion bottle, and a voodoo doll |
| 6 | The recipe the chef followed to make the cake | An empty plate (no recipe) |
| 7 | How the cake turned out in the end | A lopsided, collapsing cake |
| 8 | How the customer got billed | A pile of gold bars |
| 9 | How the customer was supported | A steaming pie |
| 10 | What would have really solved the problem for the customer | Cupcakes, cheese, a burger, and a beer — not a cake |

*(Our notes: (1) A cake version of the well-known "how the customer explained it / what the customer
really needed" project cartoon — our inference; the board doesn't name it. (2) It reuses the course's
running analogies: the restaurant/kitchen (Weeks 4–5) and the **Evil Cake** company (Week 6). (3)
Panel 10 is the point for agents: the real need may not be what anyone asked for.)*

### Always Set Your Requirements Fundamentals Before Making Agent-Based Apps

> **What's happening right now that you need to change?**
> "The problems happening in the world determine the focus and the direction about whether you even
> need an agent-based app at all."
>
> **What outcomes are you trying to achieve?**
> "The outcomes determine the focus and the direction about whether you even need an agent-based app
> at all."
>
> **What's the definition of done?**
> "What must be true in the release that gets shipped? This will determine whether you go with an
> agent-based app or not, because that agent-based app might be way more complex than other
> solutions."

*(Our note: these are the Week 4 **Language of Change** questions adapted for agents — see
[week-4 §1](week-4-technical-architecture.md#1-the-big-idea--architecture-is-problem-solving). Week 4's
third question, "How do we know we will have succeeded?", becomes "definition of done"; its fourth,
"What are we going to commit to first?", isn't on this slide.)*

---

## Step 2 — Determine whether an agent-based app makes sense

### YOU SHOULD NOT BE ALWAYS BUILDING AGENT-BASED APPS!

**DON'T BUILD AI AGENTS IN YOUR APP WHEN**

- ❌ You need the same result all of the time ("Non-Deterministic")
- ❌ You have a formula or fixed rules to follow
- ❌ The task is a known, fixed sequence of steps (a workflow)
- ❌ A wrong, inaccurate, or unpredictable answer would be costly or unsafe
- ❌ Speed and low cost matter more than flexibility

**BUILD AI AGENTS IN YOUR APP WHEN**

- ✅ The **model must decide** the next step each time
- ✅ The **model must choose** which tools or actions to use, and when
- ✅ The app must **manipulate files or images**
- ✅ There are **no pre-determined rules** to follow
- ✅ The app must reason over **messy or ambiguous data** to reach an answer

*(Board wording and bold as on the board.)*

*(Our note: the first ❌'s label reads backwards — needing "the same result all of the time" is
**deterministic**. The point seems to be: agents are **non-deterministic**, so don't use one when you
need deterministic output. The NotebookLM summary agrees: "You require exact, identical outputs every
single time". We keep the board's wording; the instructor hasn't confirmed it.)*

> **NotebookLM differs** on these lists. We follow the board:
>
> | Topic | Board | NotebookLM |
> |---|---|---|
> | Risk bar | "costly or unsafe" | "severe safety or financial risks" — a higher bar before ruling an agent out |
> | Fixed rules | Two reasons: a formula or rules, and "a known, fixed sequence of steps (a workflow)" | Merged: "a known, fixed mathematical formula or fixed rule sequence" |
> | Creative content | Not on the build list | Adds "generating complex creative content" |
> | Files/images; no pre-determined rules | Both on the build list | Both missing |

> **Outside check** — [Anthropic](https://www.anthropic.com/engineering/building-effective-agents)
> agrees with the board: use the simplest solution and add complexity only when needed. Agentic systems
> "often trade latency and cost for better task performance", and agents suit open-ended problems where
> the steps can't be predicted or hardcoded.

---

## Step 3 — Engineer the data properly

### Agent-Based App Data Engineering

**What data an agent can use** (board text):

| Data type | Board text |
|---|---|
| **Plain text** | "Notes from you, URL content" |
| **Text Documents** | "TXT or MD documents" |
| **JSON Schema** | "Javascript Object Notation schema are structured data sets that are used in a lot of different types of technology. APIs are one of them!" |
| **CSV Tables** | "Agents can read Comma Separated Value data easily" |
| **Vector Databases** | "Vector Databases are databases that hold the numeric "meaning" of text. Agents can use them to find the most relevant chunks." |
| **Knowledge Graphs** | "A Knowledge Graph shows the entities plus their relationships to other entities." |

**How agents read data** (board text):

> **The kinds of data structures Agents can read** — "Agents don't read a database the way code does —
> they read the TEXT you put in their prompt. The job is shaping data into forms an agent can use:
> • Plain text/docs (great for RAG). • Structured records (JSON — e.g., one O*NET occupation + its
> tasks/skills). • Tables (CSV/SQL rows — exact lookups). • Vectors/embeddings (text "meaning" — find
> relevant chunks). • Knowledge graphs (entities + relationships — multi-hop facts). Store data however
> fits, then convert the relevant slice to clean text at query time."

> **Building knowledge graphs** — "A knowledge graph turns data into NODES (entities — Occupation,
> Skill, Task) and EDGES (labeled relationships — "Nurse —requires→ Patient Care"). To build one:
> 1) Define your entity types and relationships (your ontology). 2) Extract nodes/edges — O*NET is
> already graph-shaped (Occupations link to Skills, Knowledge, Tasks, Education). 3) Give each node a
> stable id + properties; de-duplicate so "SQL" is one node. 4) Store it (graph DB, or Supabase nodes +
> edges tables). Now the agent walks connections instead of scanning text."

> **When do agents read the data when using an AI Gateway Provider?** — "The model (behind OpenRouter)
> never touches your database directly. The sequence: 1) User asks → hits YOUR backend. 2) Backend
> RETRIEVES the relevant data (vector search, SQL, or graph traversal). 3) Backend builds a prompt =
> instructions + retrieved data + question. 4) Prompt goes to the gateway; the model reads the data ONLY
> as text in the prompt. 5) Answer returns; backend sends it to the user. So data is read at QUERY TIME,
> by YOUR code — the provider sees only what you send, and keys stay server-side."

> **What happened to SQL?** — "SQL didn't go anywhere — it's still how you store and fetch structured
> data. What changed is the LAST step: instead of showing SQL rows to the user, you retrieve them and
> let the model explain them in plain language. Use each tool for its strength: • SQL/tables — exact
> lookups and filters. • Vector search — find relevant chunks by meaning. • Graph queries — connected,
> multi-hop questions ("jobs sharing skills with X"). A real app uses SQL AND vectors AND (sometimes) a
> graph. SQL is the backbone; the model is the friendly front end."

**Anatomy of Knowledge Graphs** (board text):

| Part | Board text |
|---|---|
| **Part 1 — Nodes (Entities)** | "The "things" in your data — an Occupation, a Skill, a Task. Each node has a type and properties (title, code, description). In O*NET, "Registered Nurse" is a node." |
| **Part 2 — Edges (Relationships)** | "The labeled, directed connections between nodes — "Registered Nurse —requires→ Patient Care." Edges are the verbs; they make a graph more than a list." |
| **Part 3 — Properties & IDs** | "Extra facts stored on nodes and edges (a skill's importance level, an occupation's code), plus a stable id for each so the same thing is never duplicated." |
| **Part 4 — Ontology (the Schema)** | "The rulebook — which entity types and relationships are allowed and how they fit together. Keeps the graph consistent and machine-readable, so an agent (or a reasoner) can trust the connections." |

**What it looks like — "Example: a career knowledge graph"** (board text):

```
[Registered Nurse] —requires→ [Patient Care Skill]
[Registered Nurse] —requires→ [Communication Skill]
[Registered Nurse] —typically_needs→ [Associate's Degree]
[Home Health Aide] —requires→ [Patient Care Skill]
```

"Both Nurse and Home Health Aide connect to "Patient Care," so an agent can answer "what other jobs use
the same skills as a nurse?" by hopping across that shared node — something plain-text search can't
do."

A linked card: "Here's a knowledge graph I worked on for an upcoming app: The ProblemOps Agent" *(link
not captured)*.

> **NotebookLM adds:**
> - **Why not vectors alone** — vector databases search "based purely on semantic text similarity, which
>   often struggles with complex, interconnected questions".
> - **A softer claim** — multi-hop is something "plain-text vector search cannot easily perform" (the
>   board: "can't do").
> - **Fewer hallucinations, its reason** — the model "receives explicit, vetted facts from the graph
>   rather than generating text from memory".
> - **The slice** — the backend pulls out "the relevant sub-graph (nodes and edges)" and turns it into
>   text for the prompt.
> - **SQL** — also handles "numerical aggregations".

> **Outside check** — the [GraphRAG paper](https://arxiv.org/abs/2404.16130) (abstract only) reports
> "substantial improvements" over conventional RAG in the "comprehensiveness and diversity" of answers to
> questions about a whole text collection. The abstract makes **no** claim about fewer hallucinations, so
> treat that point, and the glossary's "less hallucination", as the lecture sources' claim. *(Our note:
> the model still writes the answer, so output checks stay.)*

---

## Step 4 — Create technical architecture

### How the Agent Works

A circle diagram with **"AI Agent"** in the centre and five labelled inputs, each with an arrow
pointing **into** the agent:

- **Guidance** "(Data, memory)"
- **Reasoning**
- **Tools** "(Connected to other things)"
- **Action**
- **Response**

*(Our note: the board has no text beyond these labels, so no explanation is added here.)*

### Agent-Based Apps at the Software Layers

Five layers in a row, joined by two-way arrows (↔). Board text:

| Layer | Board text |
|---|---|
| **Presentation Layer** | "The user interacts with the Agent-based app in this layer: the voice interactions or screens" |
| **Service Layer** | "The agent-based app communicates with your app in this layer through API calls" |
| **Domain Layer** | "The app's business logic makes the rules, communicates, and processes the data at this layer." |
| **Data Source Layer** | "The app's business logic communicates with the actual data at this layer." |
| **Data Layer** | "The place that holds the data, it gets requested and retrieved from the data source layer" |

A dashed note under the **Data Layer**: **"JSON File" (On the web server) NOT SQL Data!** — same text
as the JSON File box in the next diagram.

*(Our note: the same five layers as the Week 4 layer model — see
[week-4 §4](week-4-technical-architecture.md#4-layers-of-software-architecture). Here the **Service
Layer** is where the model call happens.)*

> **NotebookLM adds and differs:** the Service Layer also "checks user permissions". It lists four layers,
> not five: the Data Source Layer "Manages persistent storage, databases, and structured retrieval
> components".

### Agent-Based Apps at the Network Layers

Three tiers joined by two-way arrows: **Client ↔ Web Server ↔ Database Server**. The **Database
Server** box is **crossed out with a red X**. Two dashed boxes hang off the **Web Server**, each with a
two-way arrow.

| Box | Board text |
|---|---|
| **Client** | "The place where the user interacts with your experience" |
| **Web Server** | "The layer that communicates with Agent providers who host agents and take requests from apps" |
| **Database Server** ❌ | "The data for an agent-based app may not be on the database itself! But it may be." |
| ↳ **"AI Gateway Provider" API Call** | "The server that hosts the AI model somewhere in some data center. Your app requests and receives responses from this server. It's the same as using an AI chat bot in your computer, except your web server is making the calls to it." |
| ↳ **"JSON File" (On the web server)** | "The data your application, or the AI agent provider, utilizes may need to be structured in a different way than a database in a server. Most applications structure the data that AI providers use in JSON, which looks like a bunch of brackets and text. Data can be passed faster this way." |

*(Our note: we read the red X as "the database is optional for the agent's data" — matching the box's
own "may not be… But it may be." The board doesn't explain the X. Step 3's sequence adds the reason:
the **model** never touches the database; only your backend does. The NotebookLM summary doesn't mention
the X or a JSON file as the app's data store; it has context fetched "via SQL or vector search". The
instructor hasn't confirmed our reading.)*

### Agent-Based Apps in Action

> **Board subtitle:** "Here's how an agent-based app comes together to perform actions, from the
> perspective of the network layers"

One request's 8-step journey, using the Hand-Off Generator demo. Steps 1, 2 and 8 are on the user's
computer; steps 3–7 sit inside a large blue circle of clouds and server racks (the internet). Board
text:

| # | Board heading | Board text |
|---|---|---|
| 1 | **YOUR COMPUTER** | "Go to the app, and press a button to perform "Action"" — the user says "Let's generate a hand off!"; the screen shows a "Generate Handoff" button. |
| 2 | **HTTP / API REQUEST** | "Your browser creates a request to perform the action from the web server" |
| 3 | **"The Internet"** | "Your request hops to different web servers across the INTERNET, from one warehouse to the next" |
| 4 | **YOUR WEB SERVER REQUEST** | "Your server receives the request for the handoff() function<br>1. Clean and sanitize<br>2. Collect the data from the HTTP request<br>3. Compile an API call to the AI Gateway Provider<br>4. Send the prompt with the data to the AI Gateway Provider" |
| 5 | **AI GATEWAY PROVIDER REQUEST** | "The AI Gateway Provider receives the request from your server to perform an action with an AI model. Your web server specifies the AI model to use. Your web server provides the JSON data and the prompt for the agent." |
| 6 | **AI GATEWAY RESPONSE / ADDITIONAL REQUESTS** | "The WEB SERVER receives the response from the AI GATEWAY. Do they need to make another call to another AI GATEWAY? MAYBE! You can chain API calls to different AI GATEWAYS. The response from the first call can be used to be sent to the second provider in the second call." |
| 7 | **WEB SERVER RESPONSE TO CLIENT** | "Now that the WEB SERVER has made the calls to AI Gateway Provider, crunched the data, and processed it cleanly, it sends a response back to the CLIENT." |
| 8 | **YOUR COMPUTER: HTTP RESPONSE** | "The browser loads the results of the function all nice and pretty, and you've got your hand off!" — the screen shows a document titled "Handoff for Atypical". |

*(Our descriptions: step 2 also shows a diagram of an HTTP message's structure, credited to MDN's
"HTTP Messages" page, and a browser dev-tools screenshot (its small caption is not captured). Step 3 shows a "WELCOME TO THE INTERNET /
PLEASE FOLLOW ME" meme.)*

### Prompt chaining

The board covers chaining in row 6 above. The NotebookLM summary expands it.

> **NotebookLM — definition:** "the backend system executes a sequence of multiple LLM API calls, taking
> the output or response generated by one prompt and passing it as the input or context into the next
> prompt"

**The steps** *(NotebookLM, condensed by us)*: (1) the person sends a message; (2) the Service Layer sends
Prompt #1, e.g. "extracting intent or isolating raw user data"; (3) the backend extracts what it needs,
often as JSON; (4) that result goes into Prompt #2, #3, …; (5) the server formats the last response and
delivers it.

| Why chain | NotebookLM text |
|---|---|
| **Avoid "Monster Prompts"** | They "frequently break, confuse criteria across dimensions, or skip instructions"; chaining "gives each step a single, highly focused task" |
| **Save tokens** | "Passing full raw transcripts or large datasets into every single LLM call is slow and expensive"; early steps extract only what the next step needs |
| **Mix models** | "a smaller, faster model to categorize user inputs in step 1, and a larger, high-reasoning model for complex synthesis in step 2" |
| **Debug and evaluate** | "inspect the intermediate outputs at each link in the chain to isolate and fix specific failure modes" |

> **Outside check** — [Anthropic](https://www.anthropic.com/engineering/building-effective-agents) lists
> prompt chaining as a **workflow**, for tasks that split into "fixed subtasks". It trades latency for
> accuracy, and code checks ("gates") can sit between steps.
> [OWASP](https://cheatsheetseries.owasp.org/cheatsheets/LLM_Prompt_Injection_Prevention_Cheat_Sheet.html)
> says to "treat model output as untrusted". *(Our note: so check what passes between links. Splitting a
> prompt can save tokens, but more calls can also add cost, waiting and points of failure.)*

---

## Step 5 — Choose the AI GATEWAY PROVIDER

### AI Gateway Providers

> **Board text:** "There are many companies that dedicate themselves to providing "on-demand" AI agents
> that you can use prompt-by-prompt. This provides way more flexibility for app builders to pick the
> right AI models for the right task, and combine different models for different tasks together. You
> usually pay per prompt with these providers."

Example providers shown as link cards: **AnythingLLM** (anythingllm.com) · **Ollama** (ollama.com) ·
**OpenRouter** (openrouter.ai) · **LiteLLM** (litellm.ai) · **LM Studio** (lmstudio.ai) · **Free LLM
API** *(link not captured)*.

> **Outside check** — these are different kinds of tool, and the glossary's "hosts the models" doesn't
> fit all of them:
>
> | Tool | What it is |
> |---|---|
> | [OpenRouter](https://openrouter.ai/docs/quickstart) | Hosted gateway: many models "through a single API endpoint" |
> | [LiteLLM](https://docs.litellm.ai/docs/) | Open-source library and self-hosted proxy that calls other providers |
> | [Ollama](https://ollama.com) | Runs models "locally or in the cloud" |
> | [LM Studio](https://lmstudio.ai/docs/app) | Runs models locally |
> | [AnythingLLM](https://docs.anythingllm.com/) | App that connects to local and cloud providers (read from its docs homepage) |
> | Free LLM API | Not checked (link not captured) |

### Service Layer for Agent-Based Apps

> **Board text:** "Your app needs the API key from the AI Gateway Provider. This gets stored on the
> Secrets repository on Supabase."

A diagram: **"Your Web Server"** → **"API Key"** (green arrow) → **"AI Gateway Provider Server"**.

> **Outside check** — [Supabase's secrets page](https://supabase.com/docs/guides/functions/secrets) is about
> secrets read by Supabase **Edge Functions**. An app server on Vercel uses
> [Vercel environment variables](https://vercel.com/docs/environment-variables), which are "encrypted at
> rest"; variables prefixed `NEXT_PUBLIC_` end up in the browser bundle, so never prefix a key that way.

---

## Step 6 — Choose the right AI Models for the Tasks

### Look at the Benchmarks

> **Board text:** "Different AI models are trained for different types of tasks. Look at Benchmarks to
> get a gist of which models are good for the task you want to do. This is based on the requirements
> you want to deliver. You would not want to use a narrative-based model for image generation: you want
> to use a model that's trained for image generation."

Shown: a link card for **Artificial Analysis** (artificialanalysis.ai) and its **"Engineering
Index"** bar chart ("Higher is better") ranking about 30 models.

*(Our note: we deliberately did **not** copy the chart's scores or ranking — the labels are too small
to read reliably and rankings go stale fast. Check the live site.)*

### You Be the Judge

> **Board text:** "You, the human, are the best judge of how well a model does. You, the human, should
> define whether a model meets the criteria. Not a benchmark! Build it, test it, and refine it based on
> the prompting. Compare the same result with different models to see how they generate results
> differently."

*(Our note: this slide also leads into Steps 8–9 — testing with AI behavior evaluations and refining.)*

### Different models for different steps

The NotebookLM example (smaller model to categorize, larger to synthesize) is under
[Prompt chaining](#prompt-chaining).

> **Outside check** — [Anthropic](https://www.anthropic.com/engineering/building-effective-agents)
> describes **routing** the same way: easy questions to a smaller model, hard ones to a more capable one.
> It works when the categories are distinct and the sorting is accurate.
> [Claude prompt caching](https://platform.claude.com/docs/en/build-with-claude/prompt-caching.md) can cut
> the cost of text resent every turn, but a prompt below a model-specific minimum length isn't cached
> (read from search results; check the current page when designing).

---

## Steps 7–9 — Prompts, code, evaluate, refine

The board has **no dedicated slides** for these steps beyond their titles on the timeline:

- 7 — Refine the prompts to the AI Gateway Provider models
- 7 — Code
- 8 — Test the experience yourself with AI behavior evaluations
- 9 — Refine based on your AI evaluation

The closest board content: "You Be the Judge" (Step 6), "chain API calls" and "Clean and sanitize"
([Agent-Based Apps in Action](#agent-based-apps-in-action), steps 6 and 4), and the **AI Agent Evals**
deliverable on the milestone map (A2). The NotebookLM summary fills in the evals part.

### Evaluating agent performance (evals)

> **NotebookLM:** "Because agent outputs are stochastic, quality assurance relies on Evals—systematic
> testing suites that measure application quality over time"

| Practice | NotebookLM text |
|---|---|
| **Trace Logging** | "Capturing the complete sequence of user messages, tool calls, retrieved documents, and LLM outputs for a single interaction" |
| **Error Discovery & Analysis** | "Reviewing traces to identify failure modes (such as hallucinated facts or missed tool calls)" |
| **LLM-as-a-Judge** | "Using tightly-scoped, binary evaluator prompts (`Pass` / `Fail`) to automatically audit outputs against specific quality rubrics" |

> **Outside check:**
>
> | Topic | [Anthropic, "Demystifying evals for AI agents"](https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents) | [Husain & Shankar, evals FAQ](https://hamel.dev/blog/posts/evals-faq/) |
> |---|---|---|
> | Traces | Read transcripts from many trials to know whether graders work | A trace is the complete record from one query to the final response |
> | Error analysis | Not a named step; turn failures into tasks | "Error analysis is the most important activity in evals"; don't write the rubric before reviewing examples |
> | Pass/Fail | Scoring can be binary, weighted or hybrid | Binary labels first |
> | Judges | A separate judge per dimension, calibrated with human experts | A separate judge per failure type *(from a summary of the page)*, checked against human labels |
> | How many to start | "20-50 simple tasks drawn from real failures is a great start" | Review at least 100 traces, annotating the first 30 yourself |
> | Multi-turn | Often needs a second model to play the user; score several dimensions | Judge the whole conversation, then find the first failure *(partly from a summary of the page)* |

*(Our note: the two start numbers count different things — test tasks vs. traces read for error analysis.)*

---

# Part C — Our notes *(our synthesis, not the lecture)*

> How this lecture connects to the Studio app (`studio/`). Everything here is **ours**. Items marked
> ✅ are already true in the app; items marked 🚩 are **candidates** for the Week 7 work — nothing
> here is decided until it lands in an ADR.

### Already aligned ✅

- **We already build the "Pretend" Agent (A3).** The Studio is the three-kids-in-a-coat type: screens
  + Claude called through an API + our data. It is not an autonomous agent, and in Anthropic's terms
  today's Skill run is a coded workflow: code sets the order of every step.
- **"Don't build agents for fixed rules" (Step 2) — we already apply it.** The parts with fixed rules
  are plain code, not AI:
  [ADR-0010](../adr/0010-copilot-risk-tiering.md) (Co-Pilot risk-tiering is deterministic Domain code)
  and [ADR-0014](../adr/0014-policy-rule-check.md) (policy rule-check is deterministic code, "not an
  LLM judge"). The model drafts, critiques (ADR-0015) and explains the Co-Pilot's verdict.
- **"Chain API calls" (Step 4, Agents in Action step 6) — we already do.** A Skill run makes two Claude
  calls ([ADR-0015](../adr/0015-self-critique-pass.md)): the draft, then a "Challenger" call that returns
  a verdict and, if needed, the corrected draft in the same reply. It resembles Anthropic's
  evaluator-optimizer pattern, limited to one pass.
- **"Clean and sanitize" before the model call (Agents in Action step 4).** The pipelines redact detected
  personal details before text reaches Claude; in a Skill run the person can deliberately keep a category,
  and that choice is audited. [ADR-0032](../adr/0032-policy-text-as-data-and-reviewed-imports.md) covers
  policy text: sent to the AI as marked data, with command-like rules flagged (our prompt-injection
  defence, Week 6).
- **AI use is rate-limited.** [ADR-0030](../adr/0030-ai-requests-rate-limited-by-protected-function.md)
  counts each **user action** once before any Claude call: one Co-Pilot assessment = 1, one Skill run = 1,
  though a Skill run makes two Claude calls.
- **"Keys stay server-side" (Step 3, Step 5).** The Claude key is read only from the server
  environment and never reaches the browser — see the header comment in
  [`studio/lib/data/claude.ts`](../../studio/lib/data/claude.ts).
- **"You Be the Judge" (Step 6).** A human makes the call on flagged output:
  [ADR-0020](../adr/0020-human-approval-gate.md) (human-approval gate).

### Where we differ from the slides (deliberately) ↔

- **Where the key is stored.** The slide (Step 5) says the AI provider key goes in Supabase's Secrets
  store. Ours lives in the **server environment on Vercel**, where our Claude calls run; Supabase's
  secrets page is about its own Edge Functions. Same goal — the key never reaches the browser. No change
  needed.
- **Which layer makes the model call.** The slide (Step 4, Software Layers) and the NotebookLM summary put
  the model call in the **Service Layer**. In our app every Claude call goes through **one Data-Source
  module**, `studio/lib/data/claude.ts`, and the architecture check (`arch-gate`) blocks the Claude library
  anywhere else ([ADR-0003](../adr/0003-internal-server-layering.md) layering). Our reading: we treat
  the AI provider as an outside *data source*, like the database. **Any Week 7 ADR should restate this
  in one line**, so a future chat doesn't "fix" it to match the slide.
- **Gateway provider (Step 5).** We call Anthropic directly, not through a multi-model gateway like
  OpenRouter. Using several Claude models doesn't need a gateway; revisit only if we need to mix providers.
  > **Update 2026-12-02 — shipped (reverses this point).** All model calls now route through the
  > OpenRouter gateway ([ADR-0044](../adr/0044-route-model-calls-through-openrouter-gateway.md)); Claude
  > is still the model, so this was a plumbing swap, not a behavior change. We built the seam *before*
  > needing to mix providers so the cheaper-model-per-task step ([ADR-0045](../adr/0045-model-per-task-routing.md))
  > is a config change, not a layering change. This line is kept as the point-in-time Week 7 capture.

### 🚩 Candidates for the Week 7 work (not decided)

- **Chat-style Co-Pilot / multi-turn Skills.** Candidate shape: a **conversational feature inside a coded
  workflow**, not an agent. It fits the glossary's "Chatbot Agents" in part (hold a conversation, remember
  context) but nothing planned so far needs the model to call tools or choose its next step. Keep
  risk-tiering and the rule-check as plain code *outside* the chat; let the chat handle the messy,
  open-ended part. An ADR makes the final call.
- **More messages = more to check.** A chat sends many more user messages to Claude, so redaction, policy
  text as data (ADR-0032) and the rate limit (ADR-0030) need to cover every turn, and the ADR must say how
  a turn counts. [OWASP](https://cheatsheetseries.owasp.org/cheatsheets/LLM_Prompt_Injection_Prevention_Cheat_Sheet.html)
  lists "Attacks spanning multiple interactions or persisting across sessions", so also check the
  conversation as a whole, and check permissions on every turn.
- **Skill library as files.** Keeping Skill definitions as files stays a candidate on its own merits. The
  "JSON File (on the web server), NOT SQL Data!" note (Step 4) is about agent **data**, so it supports the
  idea only indirectly.
- **Data for the agent (Step 3).** Today Skill runs add **every** active policy rule to the prompt as a
  marked data block (`studio/lib/domain/policy-context.ts`); the Co-Pilot's prompt has no rule text. Nothing
  is searched or retrieved, so this is a policy-grounded prompt, not RAG. Vectors or a knowledge graph are
  **not** needed yet (YAGNI). Revisit if a feature needs connected, multi-hop questions that plain SQL
  can't answer well; node and edge tables in Supabase (Step 3) would avoid a separate graph database.
- **Evaluation from the start (Steps 8–9, "You Be the Judge").** Candidate order: collect traces (personal
  details redacted), review them for failures, then write rubrics and Pass/Fail judges, one per dimension,
  checked against human labels. The [`ai-evaluation`](../../.claude/skills/ai-evaluation/SKILL.md) skill
  owns the method: 20–50 cases, scores per dimension, re-run on every prompt change. It doesn't cover trace
  logging or require Pass/Fail. "AI Agent Evals" is also a named deliverable on the milestone map (A2).
- **Model, effort and caching per step (Step 6).** Name them in the design; the
  [`agent-app-design`](../../.claude/skills/agent-app-design/SKILL.md) skill requires it.
- **Responsible-AI check.** Any chat feature also goes through
  [`responsible-ai`](../../.claude/skills/responsible-ai/SKILL.md) (disclosure, human-in-the-loop,
  grounding).

---

# Part D — Sources and differences

| Source | How far to trust it |
|---|---|
| **The board** (Figma screenshots) | The lecture itself. Where sources differ on what the lecture says, we follow it *(our rule)* |
| **NotebookLM, first summary** | AI-generated; Val confirmed the teacher compiled it for the class. Its bracketed citations came without a source list, so claims can't be traced to a slide or recording; we left the numbers out. Cite it as "NotebookLM", not as the teacher's words |
| **NotebookLM, prompt chaining and knowledge graph chunks** | Same, except that their origin is our inference from the matching style; Val hasn't confirmed it |
| **Outside checks** | Read 2026-12-01 to check claims; not part of the lecture. Limits: the Anthropic agents page (Dec 2024) says much of its tooling has changed; the evals FAQ and OWASP page were partly read as summaries; GraphRAG abstract only; AnythingLLM docs homepage only; prompt caching from search results |

**Where NotebookLM differs from the board:** non-determinism label, risk bar, fixed rules, creative
content, and missing items → [Step 2](#step-2--determine-whether-an-agent-based-app-makes-sense); strength
of the multi-hop claim → [Step 3](#step-3--engineer-the-data-properly); number of layers and JSON data →
[Step 4](#step-4--create-technical-architecture).

**Not in the NotebookLM text:** the requirements fundamentals (Step 1), benchmarks and "You Be the Judge"
(Step 6), and the Week 7 deliverables (A1–A2).

**Still unconfirmed by the instructor:** the "Non-Deterministic" label (Step 2), the two steps numbered 7
(map), the repeated Chat Agent subtitle (A3), and the red X on Database Server (Step 4).

**Not captured:** the rest of the Copywriting Documents list (A2); links for the four demos (A4), the
ProblemOps graph (Step 3) and Free LLM API (Step 5); the dev-tools caption (Step 4).

---

## Capture log

- **Batch 1 (2026-11-30):** "WE ARE COVERING THE GREEN CIRCLES THIS WEEK" + Skills and Practices
  Framework table → A1; "The Different Types of "Agents"" (Pretend / Chat / Autonomous) → A3; "We are
  here" milestone map → A2.
- **Batch 2 (2026-11-30):** "Here are some demos of Agent-Based Apps I have built" → A4; "AI Agent
  Glossary" → A5; "YOU SHOULD NOT BE ALWAYS BUILDING AGENT-BASED APPS!" → Step 2.
- **Batch 3 (2026-11-30):** "How to Make an Agent-Based App" (the 9-step timeline) → map + Part B;
  "CHOOSE THE RIGHT SOLUTION FOR THE RIGHT PROBLEMS" → Step 1; "Always Set Your Requirements
  Fundamentals Before Making Agent-Based Apps" → Step 1.
- **Batch 4 (2026-11-30):** "How the Agent Works" + "Agent-Based Apps at the Software Layers" +
  "Agent-Based Apps at the Network Layers" → Step 4.
- **Batch 5 (2026-11-30):** "Agent-Based Apps in Action" → Step 4.
- **Batch 6 (2026-11-30):** "Service Layer for Agent-Based Apps" → Step 5; "AI Gateway Providers" →
  Step 5; "Look at the Benchmarks" + "You Be the Judge" → Step 6; "Agent-Based App Data Engineering"
  (four columns) → Step 3.
- **Board order** = the batch order above (Val confirmed 2026-11-30). This doc regroups the slides
  under the 9 steps for readability.
- **Part C (2026-11-30):** "Our notes" added — our synthesis, checked against the ADR index and
  `studio/lib/data/claude.ts`.
- **NotebookLM (2026-11-30):** first summary (confirmed teacher-compiled), then the prompt chaining and
  knowledge graph chunks (origin inferred). Only additions and differences recorded.
- **Revision (2026-12-01):** NotebookLM material merged into the matching steps, outside checks added,
  Part C corrected against the code and ADRs, Part D reduced to sources and differences.
