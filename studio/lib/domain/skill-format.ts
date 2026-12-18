/**
 * The authored-Skill format (Domain layer) — the in-code contract for a GovernedSkill, mirroring the
 * `skill_definition` store (ADR-0050) and the format decision (ADR-0049). A GovernedSkill is the
 * portable Agent-Skills layer (name / description / version / bundle) PLUS the structured governance
 * body the Studio runs it under.
 *
 * Author-supplied fields can only ADD safety, never remove it: the risk tier, the guardrail
 * pipeline, and grounding stay code-owned (ADR-0010/0042/0043), so an authored Skill can tighten how
 * it behaves but can't switch off a guardrail. This type is the full shape the builder (D5) reads and
 * writes; the run path reads only the behavior subset it needs (`SkillBehavior` in lib/data/skills.ts).
 */

/** A file attached to a Skill's portable bundle (e.g. a funder's report template). */
export type SkillBundleFile = {
  filename: string;
  /** What the file is for, e.g. 'template' or 'reference'. */
  role: string;
};

/** One input the Skill collects from the Doer at run time. */
export type SkillInput = {
  key: string;
  label: string;
  required: boolean;
};

export type GovernedSkill = {
  // --- Portable Agent-Skills layer ---
  name: string;
  description: string;
  version: string;
  bundle: SkillBundleFile[];
  // --- Governance body: mandatory core ---
  purpose: string;
  /** The base drafting prompt; the pipeline folds the org's active policy into it at run time. */
  instructions: string;
  inputs: SkillInput[];
  /** How this Skill must ground its output in the org's trusted sources (binds to policy now). */
  groundingRule: string;
  /** The self-critique quality bar — what a finished, acceptable output looks like. */
  doneCriteria: string;
  // --- Governance body: optional ---
  requiredSections?: string[];
  voiceLength?: string;
  mustNeverHappen?: string[];
  /** Display-only policy categories, for surfacing the applicable rules in-context. */
  categoryHints?: string[];
};
