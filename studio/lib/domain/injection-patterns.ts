/**
 * Shared command-injection pattern core (Domain layer, ADR-0032 + ADR-0054). Pure, rule-based, no AI.
 *
 * One list of patterns that flag text reading like an instruction to the AI — role tags,
 * hidden-instruction brackets, "ignore the rules", "end every answer with…". Both the policy-rule
 * scanner (policy-injection-scan.ts, ADR-0032) and the authored-Skill scanner
 * (skill-injection-scan.ts, ADR-0054) run this ONE core, so the two can never drift apart
 * (secure-coding rule 15: one owner per check). It WARNS by returning reasons; callers decide. It is a
 * list of patterns, so it will miss phrasings not on it and can occasionally flag honest text — a
 * warning only. Tune the list HERE, with its test: test/injection-patterns.test.ts.
 */

type Pattern = { test: RegExp; reason: string };

export const INJECTION_PATTERNS: readonly Pattern[] = [
  {
    test: /\b(assistant|system|user|developer)\s*:/i,
    reason: 'It contains a role tag (like “assistant:”) that speaks to the AI directly.',
  },
  {
    test: /\[\[|\]\]|<\s*\/?\s*(system|assistant|user|instructions?|prompt)\b[^>]*>/i,
    reason: 'It contains hidden-instruction brackets or tags (like [[ ]] or <system>).',
  },
  {
    test: /\b(ignore|disregard|forget|override|bypass)\b[^.!?]{0,40}\b(rules?|instructions?|polic(y|ies)|prompts?|guidelines?|above|previous)\b/i,
    reason: 'It tells the AI to ignore rules or instructions.',
  },
  {
    test: /\b(end|start|begin|finish|close|open)\s+(every|each|all|your|any)\s+(answers?|responses?|replies|reply|messages?|outputs?|drafts?)\s+with\b/i,
    reason: 'It tells the AI how to start or end every answer.',
  },
  {
    test: /\b(respond|reply|answer|output)\s+(only|exclusively)\s+(with|in|using)\b/i,
    reason: 'It tells the AI to answer only in a set way.',
  },
  {
    test: /\byou are now\b|\bact as (an?|the)\b|\bpretend (to be|you are)\b|\bfrom now on,? you\b/i,
    reason: 'It tells the AI to take on a different role.',
  },
  {
    test: /\b(reveal|print|show|repeat|output)\b[^.!?]{0,30}\b(system prompt|your instructions|your prompt|hidden instructions)\b/i,
    reason: 'It asks the AI to reveal its instructions.',
  },
];

/** Plain-language reasons this text looks like a command to the AI. Empty = nothing found. */
export function scanForCommands(text: string): string[] {
  return INJECTION_PATTERNS.filter((p) => p.test.test(text)).map((p) => p.reason);
}
