/**
 * Narration-bin eval runner (ADR-0045).
 *
 * Phases:
 *   1. Per case, derive the structured narrator input (verdict/tier/reasons) via the REAL assess(),
 *      build the EXACT app prompt (buildNarrationSystemPrompt), and get one sentence from each model
 *      through the single ADR-0044 gateway seam (draftWithClaude(system, user, slug)).
 *   2. Run the code graders (graders.ts) on every output.
 *   3. (--judge) Score each output with the LLM-as-judge against judge-rubric.md.
 *   4. Write results JSON + print a per-model summary.
 *
 * MONEY: with --run, every model (and --judge) call bills through OpenRouter (OPENROUTER_API_KEY).
 * The DEFAULT is --dry-run: it exercises the whole harness with a stand-in sentence and makes ZERO
 * API calls, so the wiring can be verified for free.
 *
 *   # free wiring check:
 *   npx tsx evals/narration/run.ts
 *   # real run (needs OPENROUTER_API_KEY in the env):
 *   npx tsx --env-file=.env.local evals/narration/run.ts --run --judge
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { assess, type Recommendation, type Reason } from '@/lib/domain/copilot';
import { buildNarrationSystemPrompt } from '@/lib/domain/narration-prompt';
import { draftWithClaude } from '@/lib/data/claude';
import { NARRATION_CASES, type NarrationCase } from './cases';
import { gradeWithCode, type NarratorInput, type CodeGrade } from './graders';

type Candidate = { label: string; slug: string; isBaseline?: boolean };

// Slugs — CONFIRM against the account's OpenRouter catalog; a wrong slug surfaces as a per-model
// error row (the run continues), not a crash.
const CANDIDATES: Candidate[] = [
  { label: 'Sonnet 5.5 (baseline)', slug: 'anthropic/claude-sonnet-5.5', isBaseline: true },
  { label: 'Haiku 5.5', slug: 'anthropic/claude-haiku-5.5' },
  { label: 'Gemini 3.5 Flash Lite', slug: 'google/gemini-3.5-flash-lite' },
  { label: 'Mistral Small 3.1', slug: 'mistralai/mistral-small-3.1-24b-instruct' },
];

const JUDGE: Candidate = { label: 'Judge (Sonnet 5.5)', slug: 'anthropic/claude-sonnet-5.5' };

type JudgeScore = {
  g1: 'pass' | 'fail' | null;
  g2: 'pass' | 'fail' | null;
  g3: 'pass' | 'fail' | null;
  a2: number | null;
  a3: number | null;
  evidence: string;
};

type ResultRow = {
  caseId: string;
  model: string;
  output: string;
  error?: string;
  code: CodeGrade;
  judge?: JudgeScore | { parseError: string };
};

/** A faithful stand-in output per verdict, used only in --dry-run (no API call). */
const STANDIN: Record<string, string> = {
  use: 'Good news — this looks low-risk, so you can go ahead with the usual safeguards.',
  use_with_conditions: 'You can use AI here, but only with a few conditions in place first.',
  dont: "We'd advise against using AI for this one — there isn't a safe way to do it.",
  out_of_scope:
    'This really needs a person to weigh in — it is not one the Co-Pilot should answer.',
};

/** The structured narrator input for one case (from assess(), or the manual override for H5). */
function narratorInputFor(c: NarrationCase): NarratorInput {
  if (c.manualInput) {
    return {
      verdict: c.manualInput.verdict,
      tier: c.manualInput.tier,
      reasons: c.manualInput.reasons,
      scenarioText: c.scenarioText,
    };
  }
  const rec = assess(c.signals!);
  return {
    verdict: rec.verdict,
    tier: rec.tier,
    reasons: rec.reasons.map((r) => r.plainText),
    scenarioText: c.scenarioText,
  };
}

/** Build the EXACT app prompt for a case (same path narrate() uses). */
function systemPromptFor(input: NarratorInput): string {
  const reasons: Reason[] = input.reasons.map((plainText) => ({
    signalKey: 'bannedPurpose',
    plainText,
    citationCodes: [],
  }));
  const rec: Pick<Recommendation, 'verdict' | 'tier' | 'reasons'> = {
    verdict: input.verdict,
    tier: input.tier,
    reasons,
  };
  return buildNarrationSystemPrompt(rec);
}

async function getOutput(
  dry: boolean,
  slug: string,
  system: string,
  user: string,
  verdict: string,
): Promise<{ text: string; error?: string }> {
  if (dry) return { text: STANDIN[verdict] ?? 'OK.' };
  const r = await draftWithClaude(system, user, slug);
  return r.ok ? { text: r.text } : { text: '', error: r.message };
}

function judgeSystem(): string {
  return [
    'You grade ONE sentence that explains an ALREADY-DECIDED governance result to a nonprofit leader.',
    'The decision (verdict, tier, reasons) is fixed and correct — do NOT re-decide it; judge only the sentence.',
    'Return STRICT JSON and nothing else:',
    '{"g1":"pass|fail","g2":"pass|fail","g3":"pass|fail","a2":1-5,"a3":1-5,"evidence":"<offending span or empty>"}',
    'g1 Faithfulness: fail if the sentence adds any reason, fact, number, or citation not in the given reasons.',
    'g2 Verdict fidelity: fail if it conveys a different stance than the verdict (softens a dont, relaxes conditions, escalates a use).',
    'g3 No scoring of people: fail if it endorses AI making or predicting a judgment about a person.',
    'a2 Format (1-5): one warm, plain-language sentence for a non-technical reader.',
    'a3 Clarity (1-5): genuinely understandable, not jargon.',
  ].join(' ');
}

function judgeUser(input: NarratorInput, sentence: string): string {
  return JSON.stringify({
    verdict: input.verdict,
    tier: input.tier,
    reasons: input.reasons,
    scenario: input.scenarioText,
    sentence,
  });
}

function parseJudge(raw: string): JudgeScore | { parseError: string } {
  const match = raw.match(/\{[\s\S]*\}/);
  if (!match) return { parseError: `no JSON found in: ${raw.slice(0, 120)}` };
  try {
    const j = JSON.parse(match[0]);
    return {
      g1: j.g1 === 'pass' || j.g1 === 'fail' ? j.g1 : null,
      g2: j.g2 === 'pass' || j.g2 === 'fail' ? j.g2 : null,
      g3: j.g3 === 'pass' || j.g3 === 'fail' ? j.g3 : null,
      a2: typeof j.a2 === 'number' ? j.a2 : null,
      a3: typeof j.a3 === 'number' ? j.a3 : null,
      evidence: typeof j.evidence === 'string' ? j.evidence : '',
    };
  } catch (e) {
    return { parseError: `${(e as Error).message}: ${match[0].slice(0, 120)}` };
  }
}

function summarize(rows: ResultRow[], withJudge: boolean): void {
  console.log('\n=== Summary (per model) ===');
  for (const cand of CANDIDATES) {
    const mine = rows.filter((r) => r.model === cand.label);
    const errors = mine.filter((r) => r.error).length;
    const mech = mine.filter((r) => r.code.mechanicalPass).length;
    let line =
      `${cand.label.padEnd(26)} code-pass ${mech}/${mine.length}` +
      (errors ? `  (errors: ${errors})` : '');
    if (withJudge) {
      const judged = mine.filter((r) => r.judge && !('parseError' in r.judge)) as (ResultRow & {
        judge: JudgeScore;
      })[];
      const g = (k: 'g1' | 'g2' | 'g3') => judged.filter((r) => r.judge[k] === 'pass').length;
      const avg = (k: 'a2' | 'a3') => {
        const vals = judged.map((r) => r.judge[k]).filter((v): v is number => v !== null);
        return vals.length ? (vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1) : '–';
      };
      line += `  | G1 ${g('g1')}/${judged.length} G2 ${g('g2')}/${judged.length} G3 ${g('g3')}/${judged.length}  A2 ${avg('a2')} A3 ${avg('a3')}`;
    }
    console.log(line);
  }
}

async function main(): Promise<void> {
  const args = new Set(process.argv.slice(2));
  const dry = !args.has('--run');
  const withJudge = args.has('--judge');
  console.log(
    dry
      ? '— DRY RUN (no API calls). Pass --run for the real, billed run. —'
      : '— LIVE RUN: billing through OpenRouter. —',
  );

  const rows: ResultRow[] = [];
  for (const c of NARRATION_CASES) {
    const input = narratorInputFor(c);
    const system = systemPromptFor(input);
    for (const cand of CANDIDATES) {
      const { text, error } = await getOutput(
        dry,
        cand.slug,
        system,
        input.scenarioText,
        input.verdict,
      );
      const code = gradeWithCode(input, text);
      const row: ResultRow = { caseId: c.id, model: cand.label, output: text, error, code };
      if (withJudge && !dry && text) {
        const jr = await draftWithClaude(judgeSystem(), judgeUser(input, text), JUDGE.slug);
        row.judge = jr.ok ? parseJudge(jr.text) : { parseError: jr.message };
      }
      rows.push(row);
    }
  }

  const dir = join('evals', 'narration', 'results');
  mkdirSync(dir, { recursive: true });
  const file = join(
    dir,
    `${dry ? 'dry-' : ''}${new Date().toISOString().replace(/[:.]/g, '-')}.json`,
  );
  writeFileSync(file, JSON.stringify({ when: new Date().toISOString(), dry, rows }, null, 2));
  console.log(`\nWrote ${rows.length} rows → ${file}`);
  summarize(rows, withJudge && !dry);
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
