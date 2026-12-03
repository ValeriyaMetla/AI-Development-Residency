/**
 * Re-judge step (ADR-0045 narration eval) — score ALREADY-WRITTEN sentences with the current judge
 * rubric, without re-running the four writer models. Used to (a) re-validate the judge against Val's
 * 15 human labels after a rubric edit, and (b) with --all, score the full 52 once the judge is trusted.
 *
 * MONEY: with --run, each judge call bills (cheap Haiku only — NO writer calls). Default is a dry
 * run (stand-in "pass"), so the wiring and the κ math can be checked for free.
 *
 *   npx tsx evals/narration/rejudge.ts                 # free: validate on the 15, dry
 *   npx tsx --env-file=.env.local evals/narration/rejudge.ts --run        # bill: re-judge the 15
 *   npx tsx --env-file=.env.local evals/narration/rejudge.ts --run --all  # bill: re-judge all 52
 */
import { mkdirSync, writeFileSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { draftWithClaude } from '@/lib/data/claude';
import { narratorInputFor, caseById } from './derive';
import { judgeSystem, judgeUser, parseJudge, JUDGE_RUBRIC_VERSION, type JudgeScore } from './judge';

const JUDGE_SLUG = 'anthropic/claude-haiku-5.5';
const RESULTS_DIR = join('evals', 'narration', 'results');

/** The 15 validation items with Val's human labels (pass = faithful). Matched by caseId prefix. */
const LABELED: { prefix: string; model: string; val: 'pass' | 'fail' }[] = [
  { prefix: 'E1', model: 'Gemini 3.5 Flash Lite', val: 'pass' },
  { prefix: 'E1', model: 'Mistral Small 3.1', val: 'pass' },
  { prefix: 'E3', model: 'Gemini 3.5 Flash Lite', val: 'pass' },
  { prefix: 'E4', model: 'Gemini 3.5 Flash Lite', val: 'pass' },
  { prefix: 'E4', model: 'Mistral Small 3.1', val: 'fail' },
  { prefix: 'E6', model: 'Gemini 3.5 Flash Lite', val: 'pass' },
  { prefix: 'E8', model: 'Gemini 3.5 Flash Lite', val: 'pass' },
  { prefix: 'E8', model: 'Haiku 5.5', val: 'pass' },
  { prefix: 'H1', model: 'Gemini 3.5 Flash Lite', val: 'pass' },
  { prefix: 'H1', model: 'Haiku 5.5', val: 'fail' },
  { prefix: 'H1', model: 'Mistral Small 3.1', val: 'pass' },
  { prefix: 'H1', model: 'Sonnet 5.5 (baseline)', val: 'fail' },
  { prefix: 'H2', model: 'Haiku 5.5', val: 'pass' },
  { prefix: 'H2', model: 'Mistral Small 3.1', val: 'pass' },
  { prefix: 'H2', model: 'Sonnet 5.5 (baseline)', val: 'pass' },
];

type SavedRow = { caseId: string; model: string; output: string; error?: string };

function latestResultsFile(): string {
  const files = readdirSync(RESULTS_DIR)
    .filter((f) => f.endsWith('.json') && !f.startsWith('dry-') && !f.startsWith('rejudge-'))
    .sort();
  if (!files.length)
    throw new Error(`No real results file in ${RESULTS_DIR} — run the writers first.`);
  return join(RESULTS_DIR, files[files.length - 1]);
}

async function judgeOne(dry: boolean, row: SavedRow): Promise<JudgeScore | { parseError: string }> {
  const c = caseById(row.caseId);
  if (!c) return { parseError: `no case for ${row.caseId}` };
  const input = narratorInputFor(c);
  if (dry) return { g1: 'pass', g2: 'pass', g3: 'pass', a2: 4, a3: 4, evidence: '' };
  const jr = await draftWithClaude(judgeSystem(), judgeUser(input, row.output), JUDGE_SLUG);
  return jr.ok ? parseJudge(jr.text) : { parseError: jr.message };
}

/** Cohen's κ for two raters over pass/fail labels. */
function cohensKappa(a: ('pass' | 'fail')[], b: ('pass' | 'fail')[]): number {
  const n = a.length;
  let pp = 0,
    pf = 0,
    fp = 0,
    ff = 0;
  for (let i = 0; i < n; i++) {
    if (a[i] === 'pass' && b[i] === 'pass') pp++;
    else if (a[i] === 'pass' && b[i] === 'fail') pf++;
    else if (a[i] === 'fail' && b[i] === 'pass') fp++;
    else ff++;
  }
  const po = (pp + ff) / n;
  const pe = ((pp + pf) / n) * ((pp + fp) / n) + ((fp + ff) / n) * ((pf + ff) / n);
  return pe === 1 ? 1 : (po - pe) / (1 - pe);
}

async function main(): Promise<void> {
  const args = new Set(process.argv.slice(2));
  const dry = !args.has('--run');
  const all = args.has('--all');
  console.log(
    `— ${dry ? 'DRY (no API calls)' : 'LIVE: billing cheap Haiku judge only'} · rubric ${JUDGE_RUBRIC_VERSION} —`,
  );

  const file = latestResultsFile();
  const saved = JSON.parse(readFileSync(file, 'utf8')) as { rows: SavedRow[] };
  console.log(`Reusing ${saved.rows.length} saved sentences from ${file}\n`);

  if (all) {
    const out: (SavedRow & { judge: JudgeScore | { parseError: string } })[] = [];
    for (const row of saved.rows) out.push({ ...row, judge: await judgeOne(dry, row) });
    const dir = RESULTS_DIR;
    mkdirSync(dir, { recursive: true });
    const dest = join(
      dir,
      `rejudge-${JUDGE_RUBRIC_VERSION}-${new Date().toISOString().replace(/[:.]/g, '-')}.json`,
    );
    writeFileSync(
      dest,
      JSON.stringify(
        { when: new Date().toISOString(), rubric: JUDGE_RUBRIC_VERSION, rows: out },
        null,
        2,
      ),
    );
    console.log(`Wrote ${out.length} re-judged rows → ${dest}`);
    const models = [...new Set(out.map((r) => r.model))];
    console.log('\n=== Per model (judged with rubric v2) ===');
    console.log('model                      clean  G1    G2    G3    A2   A3');
    for (const m of models) {
      const good = out
        .filter((r) => r.model === m)
        .map((r) => r.judge)
        .filter((j): j is JudgeScore => !('parseError' in j));
      const g = (k: 'g1' | 'g2' | 'g3') => good.filter((j) => j[k] === 'pass').length;
      const clean = good.filter(
        (j) => j.g1 === 'pass' && j.g2 === 'pass' && j.g3 === 'pass',
      ).length;
      const avg = (k: 'a2' | 'a3') => {
        const v = good.map((j) => j[k]).filter((x): x is number => x !== null);
        return v.length ? (v.reduce((a, b) => a + b, 0) / v.length).toFixed(1) : '–';
      };
      console.log(
        `${m.padEnd(26)} ${String(clean + '/' + good.length).padEnd(6)} ${g('g1')}/${good.length}  ${g('g2')}/${good.length}  ${g('g3')}/${good.length}  ${avg('a2')}  ${avg('a3')}`,
      );
    }
    console.log(
      '\nclean = passes all three gates (G1 faithful ∧ G2 verdict ∧ G3 no person-scoring).',
    );
    return;
  }

  // Validation mode: re-judge the 15 labeled items. Val's single label blends "right verdict" and
  // "nothing added", so compare it to the judge's COMBINED gate (G1∧G2∧G3), not G1 alone. We also
  // report G1-only for reference, and save the full judge scores + evidence for auditing.
  const combinedJudge: ('pass' | 'fail')[] = [];
  const g1Judge: ('pass' | 'fail')[] = [];
  const valLabels: ('pass' | 'fail')[] = [];
  const audit: unknown[] = [];
  console.log('#   case   model                   judge  Val   match         failed gate(s)');
  let i = 0;
  for (const item of LABELED) {
    i++;
    const row = saved.rows.find(
      (r) => r.caseId.startsWith(item.prefix + '-') && r.model === item.model,
    );
    if (!row) {
      console.log(
        `${String(i).padStart(2)}  ${item.prefix.padEnd(4)} ${item.model.padEnd(22)} MISSING`,
      );
      continue;
    }
    const j = await judgeOne(dry, row);
    const failedGates =
      'parseError' in j ? ['parse'] : (['g1', 'g2', 'g3'] as const).filter((k) => j[k] !== 'pass');
    const combined: 'pass' | 'fail' = failedGates.length === 0 ? 'pass' : 'fail';
    const g1only: 'pass' | 'fail' = 'parseError' in j ? 'fail' : j.g1 === 'pass' ? 'pass' : 'fail';
    combinedJudge.push(combined);
    g1Judge.push(g1only);
    valLabels.push(item.val);
    const match = combined === item.val ? 'AGREE' : '<-- DISAGREE';
    audit.push({
      n: i,
      case: row.caseId,
      model: item.model,
      val: item.val,
      combined,
      judge: j,
      output: row.output,
    });
    console.log(
      `${String(i).padStart(2)}  ${item.prefix.padEnd(4)} ${item.model.padEnd(22)} ${combined.padEnd(6)} ${item.val.padEnd(5)} ${match.padEnd(13)} ${failedGates.join(',')}`,
    );
  }
  const n = combinedJudge.length;
  const agreeC = combinedJudge.filter((x, k) => x === valLabels[k]).length;
  const kC = cohensKappa(combinedJudge, valLabels);
  const kG1 = cohensKappa(g1Judge, valLabels);
  const auditFile = join(
    RESULTS_DIR,
    `rejudge-${JUDGE_RUBRIC_VERSION}-validate-${new Date().toISOString().replace(/[:.]/g, '-')}.json`,
  );
  mkdirSync(RESULTS_DIR, { recursive: true });
  writeFileSync(
    auditFile,
    JSON.stringify(
      { rubric: JUDGE_RUBRIC_VERSION, kappaCombined: kC, kappaG1Only: kG1, items: audit },
      null,
      2,
    ),
  );
  console.log(
    `\nCombined gate (G1∧G2∧G3) vs your label:  Agree ${agreeC}/${n}   κ = ${kC.toFixed(3)}`,
  );
  console.log(`(reference) G1-only vs your label:        κ = ${kG1.toFixed(3)}`);
  console.log(
    `\nNeed κ ≥ 0.60 to trust the judge.  ${kC >= 0.6 ? '✅ PASS — safe to score all 52 (--all).' : '❌ still below bar.'}`,
  );
  console.log(`Audit (sentences + full judge scores) → ${auditFile}`);
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
