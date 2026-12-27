/**
 * Authored-Skill command scanner (Domain layer, ADR-0054 · sibling of ADR-0032's policy scanner).
 * Pure, rule-based, no AI.
 *
 * Runs the shared injection-pattern core (injection-patterns.ts) over EVERY authored free-text field
 * of a Skill, so command-like text an author typed — or an imported Skill file carried — is flagged to
 * the author/reviewer BEFORE the Skill is saved or imported: role tags, [[ ]], "ignore all rules",
 * "end every answer with…". It WARNS; it never blocks (ADR-0054) — an instruction field legitimately
 * contains imperatives, so a person decides. The frame (skill-context.ts) is the run-time layer; this
 * is the human-facing layer, surfaced in the builder/import UI (D5).
 */

import { scanForCommands } from '@/lib/domain/injection-patterns';

/** One authored field that looks command-like, with the field path, its text, and the reasons. */
export type FlaggedSkillField = { field: string; value: string; reasons: string[] };

/**
 * The authored free-text a Skill carries — the subset of the format (ADR-0049) the scanner inspects.
 * Everything here is author-controlled, so every field is in scope (on import, any field can carry a
 * hidden order, not only the ones that reach the model).
 */
export type AuthoredSkillText = {
  instructions?: string;
  doneCriteria?: string;
  groundingRule?: string;
  purpose?: string;
  voiceLength?: string;
  mustNeverHappen?: string[];
  requiredSections?: string[];
  inputs?: { label: string }[];
  bundle?: { filename: string; role: string }[];
};

/** Reasons this one field's text looks like a command to the AI. Empty = nothing found. */
export function scanSkillText(text: string): string[] {
  return scanForCommands(text);
}

/**
 * Every authored field that looks command-like, each with its field path and reasons (in field
 * order). Empty = nothing flagged. Array fields report an index in the path (e.g.
 * `mustNeverHappen[0]`), so the builder/import UI can point the author at the exact entry.
 */
export function flagCommandLikeSkillFields(skill: AuthoredSkillText): FlaggedSkillField[] {
  const flagged: FlaggedSkillField[] = [];
  const check = (field: string, value: string | undefined) => {
    if (!value) return;
    const reasons = scanForCommands(value);
    if (reasons.length > 0) flagged.push({ field, value, reasons });
  };

  check('instructions', skill.instructions);
  check('doneCriteria', skill.doneCriteria);
  check('groundingRule', skill.groundingRule);
  check('purpose', skill.purpose);
  check('voiceLength', skill.voiceLength);
  (skill.mustNeverHappen ?? []).forEach((v, i) => check(`mustNeverHappen[${i}]`, v));
  (skill.requiredSections ?? []).forEach((v, i) => check(`requiredSections[${i}]`, v));
  (skill.inputs ?? []).forEach((inp, i) => check(`inputs[${i}].label`, inp.label));
  (skill.bundle ?? []).forEach((f, i) => {
    check(`bundle[${i}].filename`, f.filename);
    check(`bundle[${i}].role`, f.role);
  });

  return flagged;
}
