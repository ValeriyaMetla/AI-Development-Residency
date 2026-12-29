'use server';

import { revalidatePath } from 'next/cache';
import { getCurrentUser } from '@/lib/data/supabase/server';
import { saveSkillDefinition } from '@/lib/data/skills';
import { validateGovernedSkill, type SkillProblem } from '@/lib/domain/skill-validation';
import type { GovernedSkill } from '@/lib/domain/skill-format';

/**
 * Service layer (ADR-0003): the front door for saving an authored Skill draft from the builder (D5,
 * ADR-0056). It verifies the session, runs the SAME completeness validator the wizard uses as the
 * SERVER-SIDE gate (the browser never decides what is allowed — secure-coding rule 1), then writes
 * through the guarded `save_skill_definition` function. No governance logic lives here beyond the
 * gate: the DB function owns the org+draft guard, validation is Domain, the write is Data-Source
 * (Leak Test passes). A failed write becomes a user-facing failure, never a silent success.
 */

export type SaveSkillResult =
  | { status: 'saved'; id: string }
  | { status: 'invalid'; problems: SkillProblem[] }
  | { status: 'blocked'; message: string };

export async function saveSkillDraft(skill: GovernedSkill, id?: string): Promise<SaveSkillResult> {
  const user = await getCurrentUser();
  if (!user) {
    return { status: 'blocked', message: 'You must be signed in.' };
  }

  // Server-side completeness gate. The wizard validates live for feedback, but we re-check here so a
  // hand-crafted request can't write an incomplete Skill past the UI.
  const problems = validateGovernedSkill(skill);
  if (problems.length > 0) {
    return { status: 'invalid', problems };
  }

  const savedId = await saveSkillDefinition(skill, id);
  if (!savedId) {
    return { status: 'blocked', message: 'Could not save the Skill. Please try again.' };
  }

  revalidatePath('/skills');
  return { status: 'saved', id: savedId };
}
