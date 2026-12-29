/**
 * The builder wizard's step model (Domain layer) — pure data + a pure routing helper, kept out of the
 * .tsx so the wizard's logic is testable in the node test environment (ADR-0056, ADR-0003). The
 * Presentation component renders from this; it holds no logic of its own.
 *
 * One field-group per step so a non-technical author faces a little at a time (ux-usability), and each
 * completeness problem is shown on the step where it can be fixed.
 */

import type { SkillProblem } from '@/lib/domain/skill-validation';

export type BuilderStepId = 'basics' | 'instructions' | 'inputs' | 'quality' | 'limits' | 'review';

export type BuilderStep = {
  id: BuilderStepId;
  title: string;
  /** Short guidance shown under the step title. */
  blurb: string;
  /** The GovernedSkill fields this step owns, for routing validation problems to the right step. */
  fields: string[];
};

export const BUILDER_STEPS: readonly BuilderStep[] = [
  {
    id: 'basics',
    title: 'Basics',
    blurb: 'Name the Skill and say, in a line, what it does and when to use it.',
    fields: ['name', 'description', 'purpose', 'version'],
  },
  {
    id: 'instructions',
    title: 'What it does',
    blurb: 'Write the instructions the Skill follows when it drafts.',
    fields: ['instructions'],
  },
  {
    id: 'inputs',
    title: 'What it asks for',
    blurb: 'The questions the Skill asks the person each time they use it.',
    fields: ['inputs'],
  },
  {
    id: 'quality',
    title: 'Grounding & quality',
    blurb: 'What the Skill may base its output on, and what a good result looks like.',
    fields: ['groundingRule', 'doneCriteria'],
  },
  {
    id: 'limits',
    title: 'Limits & voice',
    blurb: 'Optional: hard limits, the voice to use, and required sections.',
    fields: ['mustNeverHappen', 'voiceLength', 'requiredSections', 'categoryHints'],
  },
  {
    id: 'review',
    title: 'Review & save',
    blurb: 'Check everything, then save it as a draft.',
    fields: [],
  },
];

/** 'inputs[0]' -> 'inputs', so an indexed problem routes to the field-group step that owns it. */
function fieldRoot(field: string): string {
  return field.replace(/\[\d+\]$/, '');
}

/**
 * The completeness problems that belong to a given step, so the wizard can show each problem where the
 * author can fix it. The final 'review' step surfaces everything still outstanding, so nothing is missed
 * before saving.
 */
export function problemsForStep(stepId: BuilderStepId, problems: SkillProblem[]): SkillProblem[] {
  const step = BUILDER_STEPS.find((s) => s.id === stepId);
  if (!step) return [];
  if (step.id === 'review') return problems;
  return problems.filter((p) => step.fields.includes(fieldRoot(p.field)));
}
