import type { GroundedRule } from '@/lib/data/graph-grounding';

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
