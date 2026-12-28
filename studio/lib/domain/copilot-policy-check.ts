import type { PolicyRule, ActivePolicyRulesResult } from '@/lib/data/policy';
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

/**
 * The per-rule check folded for the pipeline + UI (ADR-0055 task 4). `status` tells the three cases
 * apart HONESTLY — 'checked' (the org's active-policy rules were read and classified), 'none' (the
 * org set no active policy), and 'unavailable' (the rules read FAILED: fail-closed, and never to be
 * shown as "all clear"). `applied` and `uncategorized` carry the rules themselves so the UI can name
 * them; `escalated` is true when an applied rule was mandatory and forced the verdict to needs-review.
 */
export type PolicyCheckResult = {
  status: 'checked' | 'none' | 'unavailable';
  applied: RuleApplication[];
  uncategorized: RuleApplication[];
  escalated: boolean;
};

/**
 * True when any APPLICABLE rule is mandatory — the deterministic trigger that escalates the verdict
 * to needs-review (ADR-0055 §5). Uncategorized rules never escalate (they aren't "applicable"); they
 * are surfaced for a human to see instead. A pure fold over the task-3 results.
 */
export function policyForcesReview(applications: RuleApplication[]): boolean {
  return applications.some((a) => a.status === 'applies' && a.mandatory);
}

/**
 * Fold the fail-closed active-policy rules read + the run's active categories into the pipeline/UI
 * summary (ADR-0055 task 4). 'none' and 'unavailable' carry no rules (honest empties — a failed read
 * is NOT silently "no rules"); 'rules' classifies them, buckets applied + uncategorized, and sets
 * `escalated`. Pure — no DB, no model, no verdict move of its own.
 */
export function summarizePolicyCheck(
  result: ActivePolicyRulesResult,
  activeCategories: string[],
): PolicyCheckResult {
  if (result.kind === 'none') {
    return { status: 'none', applied: [], uncategorized: [], escalated: false };
  }
  if (result.kind === 'unavailable') {
    return { status: 'unavailable', applied: [], uncategorized: [], escalated: false };
  }
  const applications = checkPolicyRules(result.rules, activeCategories);
  return {
    status: 'checked',
    applied: applications.filter((a) => a.status === 'applies'),
    uncategorized: applications.filter((a) => a.status === 'uncategorized'),
    escalated: policyForcesReview(applications),
  };
}
