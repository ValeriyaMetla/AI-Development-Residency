/**
 * The GovernedSkill completeness validator (Domain layer) — the "is this Skill ready?" gate for the
 * builder (ADR-0056, deferred from D1/ADR-0050). It is PURE: no UI, no DB, no model. The wizard calls
 * it for live, per-step feedback and the Service action calls it as the go/no-go before any write, so
 * there is ONE rule-set with two callers (no drift). It is the server-side validation of untrusted
 * authored input (secure-coding rule 1); the `NOT NULL` columns on skill_definition are the DB backstop.
 *
 * It checks COMPLETENESS and basic coherence of the mandatory core, in plain language an author can act
 * on. It does NOT scan for command-like text — that is the separate, warn-never-block concern of the
 * ADR-0054 scanner (lib/domain/skill-injection-scan), surfaced inline in the wizard.
 */

import type { GovernedSkill } from '@/lib/domain/skill-format';

/** One completeness problem, keyed by the GovernedSkill field so the wizard can show it on its step. */
export type SkillProblem = {
  field: string;
  message: string;
};

/** Lowercase words joined by single hyphens, e.g. "thank-you-note" (the authored-name shape, ADR-0049). */
const KEBAB = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function isBlank(value: string | undefined | null): boolean {
  return !value || value.trim() === '';
}

/** Returns every completeness problem with the Skill; an empty array means it is ready to save. */
export function validateGovernedSkill(skill: GovernedSkill): SkillProblem[] {
  const problems: SkillProblem[] = [];

  // --- Portable identity ---
  if (isBlank(skill.name)) {
    problems.push({ field: 'name', message: 'Give the Skill a short name.' });
  } else if (!KEBAB.test(skill.name)) {
    problems.push({
      field: 'name',
      message: 'The name should be lowercase words joined by hyphens, like "thank-you-note".',
    });
  }
  if (isBlank(skill.description)) {
    problems.push({
      field: 'description',
      message: 'Add a one-line description of what the Skill does and when to use it.',
    });
  }

  // --- Governance body: mandatory core ---
  if (isBlank(skill.purpose)) {
    problems.push({ field: 'purpose', message: 'Say what this Skill is for, in one sentence.' });
  }
  if (isBlank(skill.instructions)) {
    problems.push({
      field: 'instructions',
      message: 'Write the instructions the Skill should follow when it drafts.',
    });
  }
  if (isBlank(skill.groundingRule)) {
    problems.push({
      field: 'groundingRule',
      message: 'Say what the Skill may base its output on (its trusted sources).',
    });
  }
  if (isBlank(skill.doneCriteria)) {
    problems.push({
      field: 'doneCriteria',
      message: 'Describe what a good, finished result looks like.',
    });
  }

  // --- Version (defaulted elsewhere, but if set it must look like 1.0.0) ---
  if (!isBlank(skill.version) && !/^\d+(?:\.\d+){0,2}$/.test(skill.version.trim())) {
    problems.push({ field: 'version', message: 'Version should look like 1.0.0.' });
  }

  // --- Inputs (optional, but each one must be usable and uniquely keyed) ---
  const seenKeys = new Set<string>();
  skill.inputs.forEach((input, i) => {
    const field = `inputs[${i}]`;
    if (isBlank(input.key)) {
      problems.push({ field, message: `Input ${i + 1} needs a short key.` });
    } else if (!KEBAB.test(input.key)) {
      problems.push({
        field,
        message: `The key "${input.key}" should be lowercase words joined by hyphens.`,
      });
    } else if (seenKeys.has(input.key)) {
      problems.push({
        field,
        message: `Two inputs share the key "${input.key}"; each must be unique.`,
      });
    } else {
      seenKeys.add(input.key);
    }
    if (isBlank(input.label)) {
      problems.push({ field, message: `Input ${i + 1} needs a label the user will read.` });
    }
  });

  // --- Required output sections (optional) ---
  skill.requiredSections?.forEach((title, i) => {
    if (isBlank(title)) {
      problems.push({
        field: `requiredSections[${i}]`,
        message: `Required section ${i + 1} needs a title.`,
      });
    }
  });

  // --- Bundle files (optional) ---
  skill.bundle.forEach((file, i) => {
    if (isBlank(file.filename)) {
      problems.push({ field: `bundle[${i}]`, message: `Attached file ${i + 1} needs a name.` });
    }
    if (isBlank(file.role)) {
      problems.push({
        field: `bundle[${i}]`,
        message: `Say what the file "${file.filename || i + 1}" is for.`,
      });
    }
  });

  return problems;
}

/** Convenience: true when the Skill has no completeness problems. */
export function isGovernedSkillComplete(skill: GovernedSkill): boolean {
  return validateGovernedSkill(skill).length === 0;
}
