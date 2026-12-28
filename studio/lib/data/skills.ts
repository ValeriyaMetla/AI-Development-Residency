import { createClient } from '@/lib/data/supabase/server';
import type { GovernedSkill } from '@/lib/domain/skill-format';

/**
 * Data-Source for authored-Skill definitions (store ADR-0050, format ADR-0049). All
 * `skill_definition` reads and writes live here; the Domain and Service layers call these, never the
 * Supabase client directly (ADR-0003). Everything runs under the user's JWT, so RLS applies: a caller
 * sees the shared system Skills (`org_id IS NULL`) plus their own org's. This replaces the in-code
 * `SKILL_DEFS` registry (lib/domain/skills.ts) as the source of a Skill's governed behavior.
 */

/** The behavior the governed-run pipeline needs from a Skill definition. */
export type SkillBehavior = {
  key: string;
  /** The base drafting prompt (the Skill's `instructions`). */
  instructions: string;
  /** The self-critique quality bar (the Skill's `done_criteria`). */
  doneCriteria: string;
  /** Hard "must never" constraints, framed into the run prompt as explicit limits (ADR-0054). */
  mustNeverHappen: string[];
  /** Display-only policy categories, for surfacing the applicable rules in-context. */
  categoryHints: string[];
};

type SkillBehaviorRow = {
  key: string;
  instructions: string;
  done_criteria: string;
  must_never_happen: string[] | null;
  category_hints: string[] | null;
};

/**
 * Load the ACTIVE behavior for a Skill key, scoped by RLS to the shared system Skills plus the
 * caller's own org. If an org has its own active Skill under the same key, it wins over the shared
 * one (`org_id` nulls last). Returns null when there is no such active Skill, or on a read error —
 * the pipeline treats null as an unknown Skill and blocks (the reject-unknown guard, ADR-0023).
 */
export async function getSkillDefinitionByKey(key: string): Promise<SkillBehavior | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('skill_definition')
    .select('key, instructions, done_criteria, must_never_happen, category_hints')
    .eq('key', key)
    .eq('status', 'active')
    // Own-org row before the shared system row, so an org override wins over the shared default.
    .order('org_id', { ascending: true, nullsFirst: false })
    .limit(1)
    .maybeSingle();
  if (error) {
    console.error('getSkillDefinitionByKey failed:', error.message);
    return null;
  }
  if (!data) return null;
  const row = data as SkillBehaviorRow;
  return {
    key: row.key,
    instructions: row.instructions,
    doneCriteria: row.done_criteria,
    mustNeverHappen: row.must_never_happen ?? [],
    categoryHints: row.category_hints ?? [],
  };
}

/**
 * The active Skills' category hints, keyed by Skill key, for the runner's "rules that apply here"
 * panel (display-only, Epic 3). RLS scopes this to the shared system Skills plus the caller's own
 * org; an org's own row wins over the shared one. Returns {} on error (the panel then shows nothing).
 */
export async function getSkillCategories(): Promise<Record<string, string[]>> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('skill_definition')
    .select('key, category_hints, org_id')
    .eq('status', 'active')
    .order('org_id', { ascending: true, nullsFirst: false });
  if (error) {
    console.error('getSkillCategories failed:', error.message);
    return {};
  }
  const byKey: Record<string, string[]> = {};
  for (const row of (data ?? []) as { key: string; category_hints: string[] | null }[]) {
    // Own-org rows come first (nulls last), so the first write per key wins; don't let the shared
    // system row overwrite an org's own categories.
    if (!(row.key in byKey)) byKey[row.key] = row.category_hints ?? [];
  }
  return byKey;
}

/**
 * Save (create or replace) a DRAFT Skill for the caller's org, through the guarded
 * `save_skill_definition` function (ADR-0056). The function is SECURITY DEFINER but enforces
 * own-org + draft ITSELF, so a caller can only write their own draft and can never touch an
 * active/approved, system, or other org's Skill. Pass `id` to replace an existing draft; omit it to
 * create a new one. The authored Skill's kebab-case `name` doubles as its lookup `key` (ADR-0049/0050).
 * Returns the saved row id, or null on error — the Service layer turns null into a user-facing failure
 * (fail safe, secure-coding rule 13), never a silent success.
 */
export async function saveSkillDefinition(
  skill: GovernedSkill,
  id?: string,
): Promise<string | null> {
  const supabase = await createClient();
  const payload = {
    key: skill.name,
    name: skill.name,
    description: skill.description,
    version: skill.version,
    purpose: skill.purpose,
    instructions: skill.instructions,
    groundingRule: skill.groundingRule,
    doneCriteria: skill.doneCriteria,
    voiceLength: skill.voiceLength ?? null,
    mustNeverHappen: skill.mustNeverHappen ?? [],
    categoryHints: skill.categoryHints ?? [],
    inputs: skill.inputs,
    requiredSections: skill.requiredSections ?? [],
    bundle: skill.bundle,
  };
  const { data, error } = await supabase.rpc('save_skill_definition', {
    p_skill: payload,
    p_id: id ?? null,
  });
  if (error) {
    console.error('saveSkillDefinition failed:', error.message);
    return null;
  }
  return (data as string) ?? null;
}
