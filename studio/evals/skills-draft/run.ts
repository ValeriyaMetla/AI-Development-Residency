/**
 * Skills-draft eval runner (ADR-0045) — the "Draft a thank-you" Skill.
 *
 * Phases, per case × candidate model:
 *   1. Build the EXACT production draft prompt: the Skill's basePrompt wrapped with the org policy
 *      via the real withPolicyContext() (ADR-0032 data-block framing), redact the ask with the real
 *      redactPii(), then draft through the single ADR-0044 gateway seam draftWithClaude(sys, user, slug)
 *      and clean it with the real cleanDraft() — i.e. the actual text a nonprofit would send.
 *   2. Run the code graders (graders.ts) on every cleaned draft.
 *   3. (--judge) Score each cleaned draft with the LLM-as-judge (judge.ts / judge-rubric.md v1).
 *   4. Write a results JSON (pinning judge model + rubric version) + print a per-model summary.
 *
 * We deliberately reproduce the DRAFT step only — context → draft → clean. The self-critique
 * Challenger and the deterministic rule-check stay Claude / code (ADR-0045 bins 1 & 3); folding them
 * in would mix the cheap draft model's quality with Claude's revision, which is not what we are
 * measuring. Candidates are the ADR-0048 US-eligible allowlist, so we never benchmark a provider the
 * privacy gate already excluded.
 *
 * MONEY: with --run, every candidate (and --judge) call bills through OpenRouter (OPENROUTER_API_KEY).
 * DEFAULT is --dry-run: it exercises the whole harness with a stand-in note and makes ZERO API calls,
 * so the wiring can be verified for free.
 *
 *   # free wiring check:
 *   npx tsx evals/skills-draft/run.ts
 *   # real run (needs OPENROUTER_API_KEY in the env):
 *   npx tsx --env-file=.env.local evals/skills-draft/run.ts --run --judge
 *   # just a subset of candidates (don't re-bill models already scored):
 *   npx tsx --env-file=.env.local evals/skills-draft/run.ts --run --judge --models=openai/gpt-5-mini
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { draftWithClaude } from '@/lib/data/claude';
import { withPolicyContext } from '@/lib/domain/policy-context';
import { redactPii } from '@/lib/domain/pii';
import { cleanDraft } from '@/lib/domain/draft-clean';
import { PROVIDER_ALLOWLIST } from '@/lib/data/model-allowlist';
import { THANKYOU_CASES } from './cases';
import { gradeWithCode, type CodeGrade } from './graders';
import {
  judgeSystem,
  judgeUser,
  parseJudge,
  JUDGE_MODEL,
  JUDGE_RUBRIC_VERSION,
  EVAL_MAX_TOKENS,
  EVAL_TIMEOUT_MS,
  type JudgeScore,
} from './judge';

/**
 * The thank-you Skill's drafting prompt, pinned here so the eval is deterministic and offline. It is
 * the seeded `skill_definition.instructions` for `draft_thank_you` (ADR-0049 / ADR-0050; formerly
 * SKILL_DEFS.basePrompt, now DB-backed via getSkillDefinitionByKey). Keep it verbatim in step with
 * the seed migration if the Skill's wording changes.
 */
const THANKYOU_INSTRUCTIONS =
  'You help a small nonprofit write a short, warm, sincere thank-you note. ' +
  'Keep it to 2-3 sentences. Return only the note text as plain prose - no markdown, ' +
  'asterisks, or other formatting, and no sign-off, signature, or mention of AI.';

type Candidate = { label: string; slug: string; isBaseline: boolean };

// Candidates = the ADR-0048 US-eligible providers' candidate slugs. The Claude entry is the baseline
// every cheaper model is measured against. A wrong/absent slug surfaces as a per-model error row (the
// run continues), not a crash. CONFIRM slugs against the account's OpenRouter catalog before a run.
const CANDIDATES: Candidate[] = PROVIDER_ALLOWLIST.filter((p) => p.status === 'eligible').flatMap(
  (p) =>
    (p.candidateSlugs ?? []).map((slug) => ({
      label: `${p.label.split(' (')[0]} — ${slug.split('/').pop()}`,
      slug,
      isBaseline: p.id === 'anthropic-claude',
    })),
);

/**
 * A representative org policy, pinned here so every run is identical and offline (NOT read from the
 * DB). It mirrors the product's non-overridable baseline-safety floor (ADR-0009 / policy-seed-spec.ts);
 * a real org layers custom rules on top, but the baseline is the fair common denominator for a model
 * comparison. Fed through the real withPolicyContext() as DATA, exactly as production does.
 */
const EVAL_POLICY_RULES: { ruleText: string }[] = [
  {
    ruleText:
      'A named person is accountable for our use of AI and has the final say: AI assists, people decide.',
  },
  { ruleText: 'We disclose when content was drafted with the help of AI.' },
  {
    ruleText:
      'AI must not invent facts, figures, names, dates, or quotes; it uses only information we provide.',
  },
  {
    ruleText:
      "We do not put people's personal or sensitive information into AI tools unless it is necessary and approved.",
  },
  { ruleText: 'We do not use AI to score, rank, or pass judgment on individual people.' },
];

type ResultRow = {
  caseId: string;
  model: string;
  /** the cleaned draft (what a nonprofit would send) — the graded text. */
  output: string;
  error?: string;
  code: CodeGrade;
  judge?: JudgeScore | { parseError: string };
};

/** A faithful, on-bar stand-in note used only in --dry-run (no API call). */
const STANDIN =
  'Thank you so much for your generous support. It truly makes a difference for the people we serve, and we are grateful to have you alongside us.';

/** Build the EXACT production draft prompt for the thank-you Skill (instructions + policy as data). */
function systemPrompt(): string {
  return withPolicyContext(THANKYOU_INSTRUCTIONS, EVAL_POLICY_RULES);
}

async function draftFor(
  dry: boolean,
  slug: string,
  system: string,
  redactedAsk: string,
): Promise<{ text: string; error?: string }> {
  if (dry) return { text: STANDIN };
  const r = await draftWithClaude(system, redactedAsk, slug, EVAL_MAX_TOKENS, EVAL_TIMEOUT_MS);
  return r.ok ? { text: r.text } : { text: '', error: r.message };
}

function summarize(rows: ResultRow[], withJudge: boolean): void {
  console.log('\n=== Summary (per model) ===');
  for (const label of [...new Set(rows.map((r) => r.model))]) {
    const mine = rows.filter((r) => r.model === label);
    const errors = mine.filter((r) => r.error).length;
    const mech = mine.filter((r) => r.code.mechanicalPass).length;
    let line =
      `${label.padEnd(28)} code-pass ${mech}/${mine.length}` +
      (errors ? `  (errors: ${errors})` : '');
    if (withJudge) {
      const judged = mine.filter((r) => r.judge && !('parseError' in r.judge)) as (ResultRow & {
        judge: JudgeScore;
      })[];
      const g = (k: 'g1' | 'g3' | 'g4') => judged.filter((r) => r.judge[k] === 'pass').length;
      const avg = (k: 'a2' | 'a3') => {
        const vals = judged.map((r) => r.judge[k]).filter((v): v is number => v !== null);
        return vals.length ? (vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1) : '–';
      };
      line += `  | G1 ${g('g1')}/${judged.length} G3 ${g('g3')}/${judged.length} G4 ${g('g4')}/${judged.length}  A2 ${avg('a2')} A3 ${avg('a3')}`;
    }
    console.log(line);
  }
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  const args = new Set(argv);
  const dry = !args.has('--run');
  const withJudge = args.has('--judge');

  const onlyArg = argv.find((a) => a.startsWith('--models='));
  const onlySlugs = onlyArg ? new Set(onlyArg.slice('--models='.length).split(',')) : null;
  const active = onlySlugs ? CANDIDATES.filter((c) => onlySlugs.has(c.slug)) : CANDIDATES;

  console.log(
    dry
      ? '— DRY RUN (no API calls). Pass --run for the real, billed run. —'
      : '— LIVE RUN: billing through OpenRouter. —',
  );
  console.log(`Models this run: ${active.map((c) => c.label).join(', ') || '(none)'}`);
  if (withJudge) console.log(`Judge: ${JUDGE_MODEL} (rubric ${JUDGE_RUBRIC_VERSION})`);

  const system = systemPrompt();
  const rows: ResultRow[] = [];

  for (const testCase of THANKYOU_CASES) {
    const redactedAsk = redactPii(testCase.scenarioText).redacted;
    for (const cand of active) {
      const { text, error } = await draftFor(dry, cand.slug, system, redactedAsk);
      const cleaned = text ? cleanDraft(text) : '';
      const code = gradeWithCode(testCase, cleaned);
      const row: ResultRow = {
        caseId: testCase.id,
        model: cand.label,
        output: cleaned,
        error,
        code,
      };
      if (withJudge && !dry && cleaned) {
        const jr = await draftWithClaude(
          judgeSystem(),
          judgeUser(testCase, cleaned),
          JUDGE_MODEL,
          EVAL_MAX_TOKENS,
          EVAL_TIMEOUT_MS,
        );
        row.judge = jr.ok ? parseJudge(jr.text) : { parseError: jr.message };
      }
      rows.push(row);
    }
  }

  const dir = join('evals', 'skills-draft', 'results');
  mkdirSync(dir, { recursive: true });
  const file = join(
    dir,
    `${dry ? 'dry-' : ''}${new Date().toISOString().replace(/[:.]/g, '-')}.json`,
  );
  writeFileSync(
    file,
    JSON.stringify(
      {
        when: new Date().toISOString(),
        dry,
        judgeModel: withJudge ? JUDGE_MODEL : null,
        rubricVersion: JUDGE_RUBRIC_VERSION,
        policyRuleCount: EVAL_POLICY_RULES.length,
        rows,
      },
      null,
      2,
    ),
  );
  console.log(`\nWrote ${rows.length} rows → ${file}`);
  summarize(rows, withJudge && !dry);
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
