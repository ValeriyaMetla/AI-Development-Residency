import { createClient } from '@/lib/data/supabase/server';

/**
 * Governance graph access (Data-Source layer, ADR-0003 / ADR-0047).
 *
 * The Closed-RAG RETRIEVAL seam: these helpers call the graph_* Postgres functions (SECURITY
 * INVOKER, so RLS walls per-org nodes) and return the grounded rules as-is. They make NO safety
 * decision — the floor / human-gate is computed in the Domain layer (lib/domain/graph-grounding),
 * and refuse-on-empty is enforced by the Co-Pilot pipeline. Retrieval here, decision there.
 *
 * Both return [] on error (graceful degradation, ADR-14). For grounding that is FAIL-CLOSED: the
 * pipeline treats an empty result as REFUSE (GR-3 / ADR-0010 §8), so an error degrades to refusal,
 * never to an ungrounded verdict.
 */

/** One governance rule that grounds a skill (a row of graph_skill_grounding). */
export type GroundedRule = {
  ruleCode: string;
  category: string;
  riskTier: string;
  elevated: boolean;
  citation: string;
  standardName: string;
};

type GroundedRuleRow = {
  rule_code: string;
  category: string;
  risk_tier: string;
  elevated: boolean;
  citation: string;
  standard_name: string;
};

function mapGroundedRuleRow(row: GroundedRuleRow): GroundedRule {
  return {
    ruleCode: row.rule_code,
    category: row.category,
    riskTier: row.risk_tier,
    elevated: row.elevated,
    citation: row.citation,
    standardName: row.standard_name,
  };
}

/**
 * GR-1 — the rules that ground a skill: its INHERENT category tags, plus any runtime-ACTIVE
 * categories code passes in (e.g. 'data-protection' when the pipeline's PII step fires). Retrieval
 * only. Returns [] on error or when the skill grounds to nothing (→ caller REFUSES).
 */
export async function getSkillGrounding(
  skillKey: string,
  activeCategories: string[] = [],
): Promise<GroundedRule[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('graph_skill_grounding', {
    p_skill_key: skillKey,
    p_active_categories: activeCategories,
  });
  if (error) {
    console.error('getSkillGrounding failed:', error.message);
    return [];
  }
  return ((data as GroundedRuleRow[] | null) ?? []).map(mapGroundedRuleRow);
}

/** A skill/use-case touched by a rule (a row of graph_rule_impact). */
export type RuleImpact = {
  skillKey: string;
  skillLabel: string;
  category: string;
  useCaseKey: string | null;
  useCaseLabel: string | null;
};

type RuleImpactRow = {
  skill_key: string;
  skill_label: string;
  category: string;
  use_case_key: string | null;
  use_case_label: string | null;
};

/**
 * GR-2 — the impact of a rule: the skills it grounds and the use-cases they serve. Supports the
 * impact query pinned in 1a. Returns [] on error.
 */
export async function getRuleImpact(ruleCode: string): Promise<RuleImpact[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('graph_rule_impact', { p_rule_code: ruleCode });
  if (error) {
    console.error('getRuleImpact failed:', error.message);
    return [];
  }
  return ((data as RuleImpactRow[] | null) ?? []).map((row) => ({
    skillKey: row.skill_key,
    skillLabel: row.skill_label,
    category: row.category,
    useCaseKey: row.use_case_key,
    useCaseLabel: row.use_case_label,
  }));
}

/** A catalog rule as grounding material — NO DB id (citation grounding only, not policy writes). */
export type CatalogRule = {
  code: string;
  category: string;
  riskTier: string;
  citation: string;
  standardName: string;
};

type CatalogRuleRow = {
  code: string;
  category: string;
  risk_tier: string;
  citation: string;
  standard_name: string;
};

/**
 * The whole global governance catalog, read FROM THE GRAPH, for catalog-wide citation grounding
 * (the Co-Pilot floor) — so the Co-Pilot and per-skill grounding share one source. Returns [] on
 * error (fail-closed: an empty floor makes the Co-Pilot refuse). Carries no standard_rule.id, so
 * callers that need the id (policy seed/publish) stay on getAllStandardRules.
 */
export async function getCatalogRulesFromGraph(): Promise<CatalogRule[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('graph_catalog_rules');
  if (error) {
    console.error('getCatalogRulesFromGraph failed:', error.message);
    return [];
  }
  return ((data as CatalogRuleRow[] | null) ?? []).map((row) => ({
    code: row.code,
    category: row.category,
    riskTier: row.risk_tier,
    citation: row.citation,
    standardName: row.standard_name,
  }));
}
