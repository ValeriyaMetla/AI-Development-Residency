import type { PolicyRule } from '@/lib/data/policy';
import { SIGNAL_CATEGORIES } from '@/lib/domain/copilot';

/**
 * The per-rule policy check — the SAFETY DECISION, Domain layer (ADR-0055 task 3).
 *
 * Pure functions that fold an org's active-policy rules against the governance categories a run
 * activated (from `copilotActiveCategories`) into a per-rule result: which rules APPLY, which are
 * not applicable, and which fall outside what the check can reason about. No DB and no model —
 * deterministic, unit-testable in isolation. This keeps the ADR-0010 invariant: code decides which
 * rules apply; the model never does. The verdict escalation that reads these results (task 4) stays
 * code-owned too; this file only classifies rules, it never moves a tier.
 */

/**
 * Every category some Co-Pilot signal can activate — the union of SIGNAL_CATEGORIES. These are the
 * ONLY categories the per-rule check can reason about: a run's active categories are always drawn
 * from this set, so a rule in any other category (a custom free-text category per ADR-0008, a blank
 * one, or a seeded category no signal maps to) can never be matched and is flagged "uncategorized —
 * not individually checked" rather than silently passed over. Derived, so it never drifts from the map.
 */
export const CHECKABLE_CATEGORIES: readonly string[] = [
  ...new Set(Object.values(SIGNAL_CATEGORIES).flat()),
].sort();

/** Risk tiers that make a rule mandatory on their own (ADR-0055 §5): the elevated tiers. */
export const ELEVATED_RISK_TIERS: readonly string[] = ['high', 'sensitive', 'prohibited'];

export type RuleApplicationStatus = 'applies' | 'not-applicable' | 'uncategorized';

/**
 * One policy rule's result against a run. `mandatory` is carried here (not recomputed downstream) so
 * the verdict-escalation helper (task 4) is a pure fold over these results. `uncategorized` rules are
 * always present in the output — never dropped — so the UI can surface "not individually checked."
 */
export type RuleApplication = {
  ruleId: string;
  status: RuleApplicationStatus;
  /** True when this rule gates the verdict if it applies (ADR-0055 §5): needs-review, baseline-safety, or an elevated tier. */
  mandatory: boolean;
  category: string;
  ruleText: string;
  citation: string | null;
};

/**
 * A rule is mandatory when the org marked it needs-review, flagged it baseline-safety, or set it to
 * an elevated risk tier. Mandatory + applicable is what escalates the verdict in task 4; this is the
 * deterministic test for the "mandatory" half, read straight from the org's own fields (data, not
 * a model judgment).
 */
export function isMandatoryRule(rule: PolicyRule): boolean {
  return rule.needsReview || rule.isBaselineSafety || ELEVATED_RISK_TIERS.includes(rule.riskTier);
}

/**
 * Classify each active-policy rule against the categories this run activated (ADR-0055 task 3).
 *
 *  - `applies`         — the rule's category is among the run's active categories.
 *  - `not-applicable`  — a category the check CAN reason about (in CHECKABLE_CATEGORIES) that this
 *                        run did not activate: genuinely checked and cleared.
 *  - `uncategorized`   — a category outside CHECKABLE_CATEGORIES (custom, blank, or never signal-mapped):
 *                        the check can't reason about it, so it is flagged, never silently dropped.
 *
 * Every input rule yields exactly one result, in input order. Pure: no DB, no model, no verdict move.
 */
export function checkPolicyRules(
  rules: PolicyRule[],
  activeCategories: string[],
): RuleApplication[] {
  const active = new Set(activeCategories);
  const checkable = new Set(CHECKABLE_CATEGORIES);
  return rules.map((rule) => {
    let status: RuleApplicationStatus;
    if (!checkable.has(rule.category)) status = 'uncategorized';
    else if (active.has(rule.category)) status = 'applies';
    else status = 'not-applicable';
    return {
      ruleId: rule.id,
      status,
      mandatory: isMandatoryRule(rule),
      category: rule.category,
      ruleText: rule.ruleText,
      citation: rule.citation,
    };
  });
}
