import type { GroundedRule } from '@/lib/data/graph-grounding';
import type { Citation } from '@/lib/domain/copilot-grounding';

/**
 * Governance grounding — the SAFETY DECISION (Domain layer, ADR-0047 / ADR-0010).
 *
 * Pure functions that fold the rules RETRIEVED from the graph (lib/data/graph-grounding) into a
 * grounding verdict: the floor, and whether the grounded floor carries a human-oversight
 * requirement. No DB and no model — deterministic code, unit-testable in isolation. This keeps the
 * invariant: code decides safety; the graph only supplies what grounds a skill. Empty grounding =>
 * not grounded => the Co-Pilot pipeline must REFUSE rather than emit a verdict (GR-3, ADR-0010 §8).
 */

/** Categories whose presence means the grounded floor carries a human-review requirement. */
export const HUMAN_GATE_CATEGORIES: readonly string[] = ['human-oversight'];

/** The runtime, input-conditional governance category (vs a skill's static category tags). */
export const DATA_PROTECTION_CATEGORY = 'data-protection';

/**
 * Runtime categories that apply to a specific run's INPUT, not the Skill's static tags. The floor is
 * input-conditional here: `data-protection` applies ONLY when the input actually carries personal
 * data, so the pipeline passes these to GR-1 to union the data-protection rules into the grounding.
 * Keeping this a pure function keeps the "which rules apply" decision testable and out of the model.
 */
export function runtimeCategories(hasPersonalData: boolean): string[] {
  return hasPersonalData ? [DATA_PROTECTION_CATEGORY] : [];
}

export type GroundingFloor = 'baseline' | 'elevated';

export type SkillGrounding = {
  rules: GroundedRule[];
  floor: GroundingFloor;
  humanGateRequired: boolean;
  /** false when nothing grounds the skill — the pipeline REFUSES instead of emitting a verdict. */
  grounded: boolean;
};

/** Elevated when ANY grounded rule sits at an elevated tier (high / sensitive); else baseline. */
export function computeFloor(rules: GroundedRule[]): GroundingFloor {
  return rules.some((r) => r.elevated) ? 'elevated' : 'baseline';
}

/**
 * True when any grounded rule is in a human-oversight category. This is a grounding-derived signal
 * (the floor includes human-oversight rules); it FEEDS the Co-Pilot engine's decision (ADR-0010),
 * it does not replace the engine's own EU AI Act verdict.
 */
export function computeHumanGate(rules: GroundedRule[]): boolean {
  return rules.some((r) => HUMAN_GATE_CATEGORIES.includes(r.category));
}

/** Fold retrieved rules into the grounding verdict. Empty => grounded:false => REFUSE (GR-3). */
export function computeGrounding(rules: GroundedRule[]): SkillGrounding {
  return {
    rules,
    floor: computeFloor(rules),
    humanGateRequired: computeHumanGate(rules),
    grounded: rules.length > 0,
  };
}

/**
 * The Closed-RAG grounding context handed to a governed run (ADR-0047 / Build-Plan 1d). It carries
 * the refuse signal, the floor/gate, the instruction block the model MUST honor, and the
 * node-grounded citations. Pipeline-agnostic on purpose: the pipeline injects `promptBlock` into the
 * draft/critique prompt and records `citations` — this helper only shapes them, so no part of the
 * governed pipeline is coupled here.
 */
export type GroundingContext = {
  /** false => the run REFUSES rather than draft ungrounded (GR-3, ADR-0010 §8). */
  grounded: boolean;
  floor: GroundingFloor;
  humanGateRequired: boolean;
  /** The "ground strictly, don't invent, refuse if you can't satisfy a rule" block. '' when empty. */
  promptBlock: string;
  /** Citations resolved from the graph's rule nodes — the model never writes or edits one. */
  citations: Citation[];
};

/** Rule nodes -> citations (code + source text). The no-fabrication guarantee: resolved by code. */
export function toCitations(rules: GroundedRule[]): Citation[] {
  return rules.map((r) => ({ code: r.ruleCode, text: r.citation, source: 'standard' as const }));
}

/**
 * The trusted-source instruction block for the model (Closed-RAG). Lists ONLY the grounded rules
 * and forbids inventing or citing anything else; empty grounding yields '' (the pipeline refuses).
 */
export function buildGroundingBlock(grounding: SkillGrounding): string {
  if (!grounding.grounded) return '';
  const header = [
    'GOVERNANCE GROUNDING — you MUST honor every rule below. These are the ONLY governance sources',
    'for this task: do not invent rules, and do not cite anything not listed here. If you cannot',
    'satisfy a rule, say so plainly instead of guessing.',
    `Floor: ${grounding.floor}${grounding.humanGateRequired ? ' · a person must review before this is used' : ''}`,
    '',
  ];
  const rules = grounding.rules.map(
    (r) => `- [${r.ruleCode}] (${r.category} · ${r.riskTier}) — ${r.citation}`,
  );
  return [...header, ...rules].join('\n');
}

/** Build the full Closed-RAG grounding context from the rules GR-1 retrieved. */
export function buildGroundingContext(rules: GroundedRule[]): GroundingContext {
  const grounding = computeGrounding(rules);
  return {
    grounded: grounding.grounded,
    floor: grounding.floor,
    humanGateRequired: grounding.humanGateRequired,
    promptBlock: buildGroundingBlock(grounding),
    citations: toCitations(grounding.rules),
  };
}
