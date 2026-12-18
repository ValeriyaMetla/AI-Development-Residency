/**
 * Skill display helpers (Domain layer, ADR-0003). A Skill's governed *behavior* now lives in the
 * per-org `skill_definition` store (ADR-0050) and is read through lib/data/skills.ts — this module
 * holds only the pure, display-only helper that shapes how Skills are surfaced in the UI. The store
 * owns identity and behavior; nothing here gates a run. (The in-code `SKILL_DEFS` registry this file
 * used to hold was retired when the store landed — adding or tuning a Skill is now a data change.)
 */

/**
 * Filter a set of active-policy rules to those whose category is relevant to a Skill, for the
 * in-context guidance panel (Epic 3 "Surface the applicable rule in-context"). Pure and
 * display-only — never gates a run. The Skill's relevant categories are loaded from the store
 * (ADR-0050) and passed in; an empty category list yields [] (nothing to surface).
 */
export function applicableRules<T extends { category: string }>(
  categories: string[],
  rules: T[],
): T[] {
  if (categories.length === 0) return [];
  const relevant = new Set(categories);
  return rules.filter((rule) => relevant.has(rule.category));
}
