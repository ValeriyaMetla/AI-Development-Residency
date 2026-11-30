# Week 7 Lecture Reference — AI Agent Based App Experiences

> **What this is.** A capture of the Week 7 residency lecture on **AI agent-based app experiences**
> (chatbots and agentic apps), kept so both Claude accounts and every Claude Code chat working on the
> Studio's Week 7 work share the same grounding. Diátaxis type: **Reference** (the lecture's facts and
> method). It is *not* a rule set — anything we decide to *adopt* graduates to an ADR, a skill, or
> [`BUILD-RULEBOOK.md`](../BUILD-RULEBOOK.md).
>
> **Source.** Captured 2026-11-30 from screenshots of the Week 7 Figma lecture board, provided by Val.
> Internal reference only.
>
> **How to read it.**
> - **Organised around the lecture's own 9 steps** ("How to Make an Agent-Based App"). General slides
>   come first (Part A), each step's slides are grouped under that step (Part B), and our notes come
>   last (Part C). The original board order is kept in the [Capture log](#capture-log).
> - **Quotation marks / "board text" = the board's words.** Obvious typos were tidied; wording is
>   otherwise unchanged. Anything marked *(our note)* or *(our description)* is our synthesis, not the
>   lecture.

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
| | Copywriting Documents *(list continues past the screenshot)* | |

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

---

## A4. Here are some demos of Agent-Based Apps I have built

Four agent-based apps the instructor built. Each card has a link preview on the board (URLs too small
to read).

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
need deterministic output.)*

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
too small to read)*.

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
the **model** never touches the database; only your backend does.)*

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
"HTTP Messages" page, and a browser dev-tools screenshot whose small caption appears to say press F12
and open the **Network** tab to see requests and responses. Step 3 shows a "WELCOME TO THE INTERNET /
PLEASE FOLLOW ME" meme.)*

---

## Step 5 — Choose the AI GATEWAY PROVIDER

### AI Gateway Providers

> **Board text:** "There are many companies that dedicate themselves to providing "on-demand" AI agents
> that you can use prompt-by-prompt. This provides way more flexibility for app builders to pick the
> right AI models for the right task, and combine different models for different tasks together. You
> usually pay per prompt with these providers."

Example providers shown as link cards: **AnythingLLM** (anythingllm.com) · **Ollama** (ollama.com) ·
**OpenRouter** (openrouter.ai) · **LiteLLM** (litellm.ai) · **LM Studio** (lmstudio.ai) · **Free LLM
API** *(link too small to read)*.

### Service Layer for Agent-Based Apps

> **Board text:** "Your app needs the API key from the AI Gateway Provider. This gets stored on the
> Secrets repository on Supabase."

A diagram: **"Your Web Server"** → **"API Key"** (green arrow) → **"AI Gateway Provider Server"**.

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

---

## Steps 7–9 — Prompts, code, evaluate, refine

The board has **no dedicated slides** for these steps beyond their titles on the timeline:

- 7 — Refine the prompts to the AI Gateway Provider models
- 7 — Code
- 8 — Test the experience yourself with AI behavior evaluations
- 9 — Refine based on your AI evaluation

The closest lecture content: "You Be the Judge" (Step 6), "chain API calls" and "Clean and sanitize"
([Agent-Based Apps in Action](#agent-based-apps-in-action), steps 4 and 6), and the **AI Agent Evals**
deliverable on the milestone map (A2).

---

# Part C — Our notes *(our synthesis, not the lecture)*

> How this lecture connects to the Studio app (`studio/`). Everything here is **ours**. Items marked
> ✅ are already true in the app; items marked 🚩 are **candidates** for the Week 7 work — nothing
> here is decided until it lands in an ADR.

### Already aligned ✅

- **We already build the "Pretend" Agent (A3).** The Studio is the three-kids-in-a-coat type: screens
  + Claude called through an API + our data. It is not an autonomous agent.
- **"Don't build agents for fixed rules" (Step 2) — we already apply it.** The parts with fixed rules
  are plain code, not AI:
  [ADR-0010](../adr/0010-copilot-risk-tiering.md) (Co-Pilot risk-tiering is deterministic Domain code)
  and [ADR-0014](../adr/0014-policy-rule-check.md) (policy rule-check is deterministic code, "not an
  LLM judge"). The AI only does the open-ended drafting.
- **"Chain API calls" (Step 4, Agents in Action step 6) — we already do.**
  [ADR-0015](../adr/0015-self-critique-pass.md): a model-based "Challenger" pass reviews the first
  draft and can trigger one bounded re-draft.
- **"Clean and sanitize" before the model call (Agents in Action step 4).**
  [ADR-0032](../adr/0032-policy-text-as-data-and-reviewed-imports.md) sends policy text to the AI as
  marked data and flags command-like rules (our prompt-injection defence, Week 6).
  [ADR-0030](../adr/0030-ai-requests-rate-limited-by-protected-function.md) rate-limits AI requests.
- **"Keys stay server-side" (Step 3, Step 5).** The Claude key is read only from the server
  environment and never reaches the browser — see the header comment in
  [`studio/lib/data/claude.ts`](../../studio/lib/data/claude.ts).
- **"You Be the Judge" (Step 6).** A human makes the call on flagged output:
  [ADR-0020](../adr/0020-human-approval-gate.md) (human-approval gate).

### Where we differ from the slides (deliberately) ↔

- **Where the key is stored.** The slide (Step 5) says the AI provider key goes in Supabase's Secrets
  store. Ours lives in the **server environment on Vercel**. Same goal — the key never reaches the
  browser — different storage spot. No change needed.
- **Which layer makes the model call.** The slide (Step 4, Software Layers) puts the model call in the
  **Service Layer**. In our app every Claude call goes through **one Data-Source module**,
  `studio/lib/data/claude.ts`, and the architecture check (`arch-gate`) blocks the Claude library
  anywhere else ([ADR-0003](../adr/0003-internal-server-layering.md) layering). Our reading: we treat
  the AI provider as an outside *data source*, like the database. **Any Week 7 ADR should restate this
  in one line**, so a future chat doesn't "fix" it to match the slide.
- **Gateway provider (Step 5).** We call Anthropic directly, not through a multi-model gateway like
  OpenRouter. Fine for one model; revisit only if we need to mix models.

### 🚩 Candidates for the Week 7 work (not decided)

- **Chat-style Co-Pilot / multi-turn Skills.** The glossary's "Chatbot Agents" (hold a conversation,
  remember context, call tools) is the target shape. Step 2's lists are the test: keep risk-tiering
  and the rule-check as plain code *outside* the chat; let the chat handle the messy, open-ended part.
- **More messages = more to check.** A chat sends many more user messages to Claude, so "Clean and
  sanitize" (ADR-0032) and the rate limit (ADR-0030) need to cover every turn, not just one request.
- **Skill library as files.** The "JSON File (on the web server), NOT SQL Data!" note (Step 4) backs
  keeping skill definitions as files rather than database rows.
- **Data for the agent (Step 3).** Today we pass org policy text straight into the prompt — closest to
  the board's "Closed RAG" idea. Vectors or a knowledge graph are **not** needed yet (YAGNI); note it
  only if retrieval becomes a real problem.
- **Evaluation from the start (Steps 8–9, "You Be the Judge").** The board leaves these steps empty;
  the [`ai-evaluation`](../../.claude/skills/ai-evaluation/SKILL.md) skill fills the gap — a small
  eval set + rubric, re-run on every prompt change. "AI Agent Evals" is also a named deliverable on
  the milestone map (A2).
- **Responsible-AI check.** Any chat feature also goes through
  [`responsible-ai`](../../.claude/skills/responsible-ai/SKILL.md) (disclosure, human-in-the-loop,
  grounding).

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
