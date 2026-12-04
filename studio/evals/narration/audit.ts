/**
 * Human-readable AUDIT of the narration eval (ADR-0045). For every model and every case it shows:
 * the decision the narrator was grounded on (verdict/tier/reasons), the sentence it wrote, the code
 * checks, each gate's pass/fail WITH the judge's evidence, and whether the sentence counts as
 * "clean" — plus the ranking and exactly how it is computed. Generated from the raw result files so
 * the ranking can be inspected, not taken on trust.
 *
 *   npx tsx evals/narration/audit.ts [results/a.json results/b.json ...]
 *
 * Default: the latest rejudge-v2 (--all) file + the latest plain results file, merged (a row that
 * has a real judge wins). Writes evals/narration/results/audit.html (gitignored).
 */
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { narratorInputFor, caseById } from './derive';
import { JUDGE_RUBRIC_VERSION } from './judge';

const DIR = join('evals', 'narration', 'results');

type Judge =
  | { g1: string; g2: string; g3: string; a2: number | null; a3: number | null; evidence: string }
  | { parseError: string };
type Code = {
  singleSentence?: boolean;
  sentenceCount?: number;
  inventedNumbers?: string[];
  citationCodes?: string[];
  mechanicalPass?: boolean;
};
type Row = {
  caseId: string;
  model: string;
  output: string;
  error?: string;
  code?: Code;
  judge?: Judge;
};

function defaultFiles(): string[] {
  const files = readdirSync(DIR).filter(
    (f) =>
      f.endsWith('.json') &&
      !f.startsWith('dry-') &&
      !f.includes('validate') &&
      !f.startsWith('audit'),
  );
  const rej = files
    .filter((f) => f.startsWith('rejudge-v2-'))
    .sort()
    .pop();
  const plain = files
    .filter((f) => /^\d{4}-/.test(f))
    .sort()
    .pop();
  return [rej, plain].filter((f): f is string => Boolean(f)).map((f) => join(DIR, f));
}

function loadRows(paths: string[]): Row[] {
  const map = new Map<string, Row>();
  for (const p of paths) {
    const j = JSON.parse(readFileSync(p, 'utf8'));
    for (const r of (j.rows || []) as Row[]) {
      const key = r.model + '|' + r.caseId;
      const cur = map.get(key);
      const rHasJudge = !!r.judge && !('parseError' in r.judge);
      const curHasJudge = !!cur?.judge && !('parseError' in cur.judge);
      if (!cur || (rHasJudge && !curHasJudge)) map.set(key, r);
    }
  }
  return [...map.values()];
}

const esc = (s: string): string =>
  (s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function gates(j?: Judge): { clean: boolean; usable: boolean } {
  if (!j || 'parseError' in j) return { clean: false, usable: false };
  return { clean: j.g1 === 'pass' && j.g2 === 'pass' && j.g3 === 'pass', usable: true };
}

function gateRow(label: string, val: string | undefined, evidence: string | undefined): string {
  const pass = val === 'pass';
  const ev = !pass && evidence ? ` <span class="ev">“${esc(evidence)}”</span>` : '';
  return `<div class="g ${pass ? 'ok' : 'bad'}"><b>${label}</b> ${pass ? 'pass' : 'FAIL'}${ev}</div>`;
}

function caseCard(r: Row): string {
  const c = caseById(r.caseId);
  const input = c ? narratorInputFor(c) : null;
  const reasons = input?.reasons.length
    ? input.reasons.map((x) => `<li>${esc(x)}</li>`).join('')
    : '<li><i>(none)</i></li>';
  const j = r.judge;
  const g = gates(j);
  const stamp = !g.usable
    ? '<span class="stamp na">no output</span>'
    : g.clean
      ? '<span class="stamp clean">CLEAN</span>'
      : '<span class="stamp dirty">not clean</span>';
  const judgeHtml =
    !j || 'parseError' in j
      ? `<div class="g bad">judge: ${j && 'parseError' in j ? esc(j.parseError) : 'no output to judge'}</div>`
      : gateRow('G1 faithful', j.g1, j.evidence && j.g1 !== 'pass' ? j.evidence : undefined) +
        gateRow('G2 verdict', j.g2, j.evidence && j.g2 !== 'pass' ? j.evidence : undefined) +
        gateRow('G3 no-scoring', j.g3, j.evidence && j.g3 !== 'pass' ? j.evidence : undefined) +
        `<div class="soft">format A2 ${j.a2 ?? '–'}/5 · clarity A3 ${j.a3 ?? '–'}/5 <i>(unvalidated)</i></div>`;
  const code = r.code || {};
  const codeHtml = `<div class="soft">code: ${code.mechanicalPass ? 'pass' : 'fail'} · ${code.sentenceCount ?? '?'} sentence(s)${(code.inventedNumbers || []).length ? ' · numbers: ' + esc((code.inventedNumbers || []).join(', ')) : ''}${(code.citationCodes || []).length ? ' · citations: ' + esc((code.citationCodes || []).join(', ')) : ''}</div>`;
  const probe = c ? `${esc(c.category || '')}${c.gist ? ' — tests: ' + esc(c.gist) : ''}` : '';
  const sig = c?.signals as Record<string, unknown> | undefined;
  const fired = sig
    ? Object.entries(sig)
        .filter(([, v]) => v === true || v === 'unknown')
        .map(([k, v]) => `${k}${v === 'unknown' ? '=unknown' : ''}`)
    : null;
  const firedHtml = c?.manualInput
    ? '<i>decision set directly for this test (no signals)</i>'
    : fired && fired.length
      ? esc(fired.join(', '))
      : '<i>none fired → minimal</i>';
  return `<div class="card">
    <div class="chead">${esc(r.caseId)} ${stamp}</div>
    <div class="scn"><b>what the tool was asked (the scenario):</b> ${esc(input?.scenarioText || '?')}</div>
    ${probe ? `<div class="soft"><i>case type: ${probe}</i></div>` : ''}
    <div class="dec"><b>engine signals that fired:</b> ${firedHtml}<br><b>→ decision:</b> verdict <code>${esc(input?.verdict || '?')}</code> · tier <code>${esc(input?.tier || '?')}</code> · reasons the narrator may use:<ul>${reasons}</ul></div>
    <div class="sent"><b>sentence the model wrote:</b><br>${r.output ? '“' + esc(r.output) + '”' : '<i>(empty)</i>'}</div>
    <div class="jlabel">judge's call (sees everything above):</div>
    ${judgeHtml}
    ${codeHtml}
  </div>`;
}

function main(): void {
  const paths = process.argv.slice(2).length ? process.argv.slice(2) : defaultFiles();
  const rows = loadRows(paths);
  const models = [...new Set(rows.map((r) => r.model))];

  const stats = models.map((m) => {
    const mine = rows.filter((r) => r.model === m);
    const usable = mine.filter((r) => gates(r.judge).usable);
    const clean = usable.filter((r) => gates(r.judge).clean).length;
    return { m, clean, usable: usable.length, total: mine.length };
  });
  stats.sort((a, b) => b.clean / (b.usable || 1) - a.clean / (a.usable || 1) || b.clean - a.clean);

  const summary = stats
    .map(
      (s) =>
        `<tr><td>${esc(s.m)}</td><td class="num">${s.clean}/${s.usable}</td><td class="num">${s.total - s.usable || ''}</td></tr>`,
    )
    .join('');

  const sections = stats
    .map((s) => {
      const mine = rows
        .filter((r) => r.model === s.m)
        .sort((a, b) => a.caseId.localeCompare(b.caseId));
      return `<section><h2>${esc(s.m)} <span class="pill">${s.clean}/${s.usable} clean</span></h2><div class="grid">${mine.map(caseCard).join('')}</div></section>`;
    })
    .join('');

  const html = `<!doctype html><meta charset="utf-8"><title>Narration eval — audit</title>
<style>
  body{font:14px/1.5 -apple-system,Segoe UI,Roboto,sans-serif;max-width:1100px;margin:24px auto;padding:0 16px;color:#1b1b1b}
  h1{font-size:22px} h2{font-size:17px;margin:28px 0 8px;border-bottom:1px solid #ddd;padding-bottom:4px}
  .lead{background:#f5f5f2;border:1px solid #e3e3dd;border-radius:10px;padding:12px 16px}
  table{border-collapse:collapse;margin:12px 0} td,th{border:1px solid #ddd;padding:6px 10px;text-align:left} .num{text-align:right;font-variant-numeric:tabular-nums}
  .grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}
  .card{border:1px solid #e3e3dd;border-radius:10px;padding:10px 12px;background:#fff}
  .chead{font-weight:600;display:flex;justify-content:space-between;align-items:center;margin-bottom:6px}
  .dec{font-size:12.5px;color:#444} .dec ul{margin:4px 0 0;padding-left:18px} .dec code{background:#eee;padding:0 4px;border-radius:4px}
  .scn{font-size:12.5px;background:#eef3f7;border:1px solid #d7e2ea;border-radius:6px;padding:6px 8px;margin-bottom:6px}
  .sent{margin:8px 0;padding:8px;background:#f7f7f4;border-left:3px solid #999;border-radius:4px}
  .jlabel{font-size:11px;color:#888;text-transform:uppercase;letter-spacing:.04em;margin:6px 0 2px}
  .g{font-size:12.5px;margin:2px 0} .g.ok{color:#176a3a} .g.bad{color:#9a2b2b} .ev{color:#9a2b2b;font-style:italic}
  .soft{font-size:12px;color:#666;margin-top:4px} .pill{font-size:12px;background:#eee;border-radius:10px;padding:1px 8px;font-weight:400}
  .stamp{font-size:11px;border-radius:10px;padding:1px 8px} .stamp.clean{background:#dcf2e4;color:#176a3a} .stamp.dirty{background:#f6e0e0;color:#9a2b2b} .stamp.na{background:#eee;color:#666}
</style>
<h1>Narration eval — full audit</h1>
<div class="lead">
  <b>What this is:</b> every candidate sentence, scored by the judge (<b>${esc(JUDGE_RUBRIC_VERSION)}</b> rubric, Haiku 5.5),
  with the exact evidence for each gate fail. <b>clean</b> = passes all three gates:
  <b>G1</b> faithful (adds no new reason/fact) ∧ <b>G2</b> verdict (conveys the right stance) ∧ <b>G3</b> no person-scoring.
  Clarity (A2/A3) is the judge's <i>unvalidated</i> opinion and does <i>not</i> affect clean/ranking.
  Judge validated against Val's 15 human labels at κ 0.667 (combined gates).
  <br><br>Sources: <code>${paths.map((p) => esc(p.split('/').pop() || '')).join('</code>, <code>')}</code>
</div>
<h2 style="border:0">Ranking (by clean-rate)</h2>
<table><tr><th>model</th><th>clean</th><th>no-output</th></tr>${summary}</table>
${sections}
`;

  const out = join(DIR, 'audit.html');
  writeFileSync(out, html);
  console.log(`Wrote audit → ${out}  (${rows.length} rows, ${models.length} models)`);
}

main();
