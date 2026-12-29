/**
 * Command-like rule scanner (Domain layer, ADR-0032 point 2 · PenTest F-20 · SR-05). Pure, rule-based,
 * no AI.
 *
 * Policy rule text is passed to the AI as data (policy-context.ts), but that is formatting, not
 * enforcement. This scanner is the human-facing layer: it flags rule text that reads like an
 * instruction to the AI — role tags, hidden-instruction brackets, "ignore the rules", "end every answer
 * with…" — so an Accountable Leader sees it BEFORE an imported or edited policy goes live.
 *
 * The patterns live in the shared core (injection-patterns.ts), which the authored-Skill scanner
 * (skill-injection-scan.ts, ADR-0054) also runs, so the policy and Skill checks can't drift
 * (secure-coding rule 15). It WARNS; it never blocks — a list of patterns misses phrasings not on it
 * and can occasionally flag an honest rule (ADR-0032 Consequences); a person decides. Tune the list in
 * injection-patterns.ts; the rule-level behavior is covered by test/policy-injection-scan.test.ts.
 */

import { scanForCommands } from '@/lib/domain/injection-patterns';

/** Plain-language reasons this rule text looks like a command to the AI. Empty = nothing found. */
export function scanRuleText(ruleText: string): string[] {
  return scanForCommands(ruleText);
}

export type FlaggedRule = { ruleText: string; reasons: string[] };

/** Only the rules that look command-like, each with its reasons (in the order given). */
export function flagCommandLikeRules(rules: { ruleText: string }[]): FlaggedRule[] {
  return rules
    .map((r) => ({ ruleText: r.ruleText, reasons: scanRuleText(r.ruleText) }))
    .filter((r) => r.reasons.length > 0);
}
