#!/usr/bin/env node
/**
 * adr-index-gate.mjs — deterministic ADR index integrity gate (zero dependencies).
 *
 * The ADR catalog in docs/adr/README.md (its "## Index" section) is GENERATED from the ADR
 * files, never hand-edited — so parallel branches never collide on the one shared list, and a
 * dropped or duplicated row can't ship green (the failure recorded in ADR-0053). Each ADR owns
 * its own catalog line via an `**Index summary:**` field; this script rebuilds the Index from
 * those lines (generate) or fails CI when the committed Index drifts from the files (check).
 *
 * It judges ONLY the index <-> files sync. It does not judge an ADR's content, status, or
 * quality, never calls a model, and needs no credentials.
 *
 * Modes:
 *   node scripts/adr-index-gate.mjs check      # CI default: exit 1 if the Index is stale
 *   node scripts/adr-index-gate.mjs generate   # rewrite the "## Index" section from the ADRs
 *
 * Flags (for tests/fixtures; production uses repo defaults):
 *   --adr-dir <dir>   ADR directory (default: <cwd>/docs/adr)
 *   --readme <file>   index file   (default: <adr-dir>/README.md)
 *
 * Output: one diagnostic per line as `CODE  path: explanation`, sorted. Exit 0 on pass,
 * 1 on problems/stale, 2 on bad usage.
 */
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';

const INDEX_HEADING = '## Index';
const FILE_RE = /^(\d{4})-.+\.md$/;
const SUMMARY_RE = /^-?[ \t]*\*\*Index summary:\*\*[ \t]*(.+?)[ \t]*$/m;
const ROW_RE = /^- \[ADR-(\d{4})\]\(([^)]+)\) — (.*)$/;

// ---- args -------------------------------------------------------------------

function parseArgs(argv) {
  const opts = { mode: 'check', cwd: process.cwd() };
  const positional = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--adr-dir') opts.adrDir = argv[++i];
    else if (a === '--readme') opts.readme = argv[++i];
    else if (a.startsWith('--')) return { error: `unknown flag: ${a}` };
    else positional.push(a);
  }
  if (positional.length > 1) return { error: `too many arguments: ${positional.join(' ')}` };
  if (positional.length === 1) opts.mode = positional[0];
  if (!['check', 'generate'].includes(opts.mode)) {
    return { error: `unknown mode "${opts.mode}" (use check|generate)` };
  }
  opts.adrDir = opts.adrDir || join(opts.cwd, 'docs', 'adr');
  opts.readme = opts.readme || join(opts.adrDir, 'README.md');
  return { opts };
}

function rel(opts, p) {
  return relative(opts.cwd, p).split('\\').join('/');
}

// ---- read the ADR files into ordered index rows -----------------------------

function listAdrFiles(adrDir) {
  if (!existsSync(adrDir)) return [];
  return readdirSync(adrDir)
    .filter((n) => FILE_RE.test(n))
    .sort();
}

// Returns { rows: [{num, name, summary}], ok } and appends any file-level findings.
function readEntries(opts, add) {
  const files = listAdrFiles(opts.adrDir);
  if (files.length === 0) {
    add('NO_ADRS_FOUND', rel(opts, opts.adrDir), 'no ADR files (NNNN-*.md) found');
    return { rows: [], ok: false };
  }
  const byNum = new Map();
  const rows = [];
  let ok = true;
  for (const name of files) {
    const num = name.match(FILE_RE)[1];
    const p = rel(opts, join(opts.adrDir, name));
    if (byNum.has(num)) {
      add('ADR_NUMBER_DUPLICATE', p, `ADR number ${num} is also used by ${byNum.get(num)}`);
      ok = false;
      continue;
    }
    byNum.set(num, name);
    const text = readFileSync(join(opts.adrDir, name), 'utf8').replace(/\r\n/g, '\n');
    const m = text.match(SUMMARY_RE);
    if (!m) {
      add('INDEX_SUMMARY_MISSING', p, 'no "**Index summary:**" line (the ADR owns its index row)');
      ok = false;
      continue;
    }
    rows.push({ num, name, summary: m[1].trim() });
  }
  // generate order is strictly ascending by number
  rows.sort((a, b) => a.num.localeCompare(b.num));
  return { rows, ok };
}

function rowLine(r) {
  return `- [ADR-${r.num}](${r.name}) — ${r.summary}`;
}

// Split README at the "## Index" heading. Returns { head, body } where head ends with the
// heading line (no trailing newline) and body is everything after it, or null if no heading.
function splitAtIndex(text) {
  const t = text.replace(/\r\n/g, '\n');
  const lines = t.split('\n');
  const i = lines.findIndex((l) => l.trim() === INDEX_HEADING);
  if (i === -1) return null;
  return { head: lines.slice(0, i + 1).join('\n'), body: lines.slice(i + 1).join('\n') };
}

// The canonical whole-file text for a given head + rows.
function render(head, rows) {
  return `${head}\n\n${rows.map(rowLine).join('\n')}\n`;
}

// ---- modes ------------------------------------------------------------------

function run(opts, add) {
  if (!existsSync(opts.readme)) {
    add('README_MISSING', rel(opts, opts.readme), 'index file not found');
    return { fatal: true };
  }
  const current = readFileSync(opts.readme, 'utf8').replace(/\r\n/g, '\n');
  const split = splitAtIndex(current);
  if (!split) {
    add('INDEX_HEADING_MISSING', rel(opts, opts.readme), `no "${INDEX_HEADING}" section heading`);
    return { fatal: true };
  }
  const { rows } = readEntries(opts, add);
  return { current, head: split.head, body: split.body, rows };
}

function doGenerate(opts, add) {
  const r = run(opts, add);
  if (r.fatal) return;
  const next = render(r.head, r.rows);
  if (next !== r.current) writeFileSync(opts.readme, next);
  return next;
}

function doCheck(opts, add) {
  const r = run(opts, add);
  if (r.fatal) return;
  const expected = render(r.head, r.rows);
  const p = rel(opts, opts.readme);

  // Byte-equality is the verdict; the per-row findings below only explain a mismatch.
  if (expected === r.current) return;

  const expectedRows = r.rows;
  const actualRows = [];
  for (const raw of r.body.split('\n')) {
    if (raw.trim() === '') continue;
    const m = raw.match(ROW_RE);
    if (m) actualRows.push({ num: m[1], name: m[2], summary: m[3], line: raw });
    else add('INDEX_EXTRA_CONTENT', p, `non-generated line in the Index section: "${raw}"`);
  }
  const expByNum = new Map(expectedRows.map((x) => [x.num, x]));
  const actByNum = new Map(actualRows.map((x) => [x.num, x]));
  for (const [num, e] of expByNum) {
    const a = actByNum.get(num);
    if (!a) add('INDEX_ROW_MISSING', p, `ADR-${num} has no Index row (run: node scripts/adr-index-gate.mjs generate)`);
    else if (a.line !== rowLine(e)) add('INDEX_ROW_MISMATCH', p, `ADR-${num} Index row does not match its file's summary/filename`);
  }
  for (const num of actByNum.keys()) {
    if (!expByNum.has(num)) add('INDEX_ROW_STALE', p, `Index lists ADR-${num} but no matching ADR file exists`);
  }
  // Only diagnose order when the row SETS already match (otherwise the missing/stale/mismatch
  // findings above already explain the drift).
  const setsMatch =
    [...expByNum.keys()].every((n) => actByNum.has(n)) && [...actByNum.keys()].every((n) => expByNum.has(n));
  if (setsMatch) {
    const orderDiffers = expectedRows.some((e, i) => !actualRows[i] || actualRows[i].num !== e.num);
    if (orderDiffers) add('INDEX_ROW_ORDER', p, 'Index rows are not in ascending ADR-number order');
  }
}

// ---- main -------------------------------------------------------------------

function main() {
  const { opts, error } = parseArgs(process.argv.slice(2));
  if (error) {
    console.error(`adr-index-gate: ${error}`);
    process.exit(2);
  }
  const findings = [];
  const add = (code, path, message) => findings.push({ code, path, message });

  if (opts.mode === 'generate') {
    doGenerate(opts, add);
  } else {
    doCheck(opts, add);
  }

  const label = opts.mode === 'generate' ? 'ADR index — generate' : 'ADR index — check';

  if (findings.length === 0) {
    const n = listAdrFiles(opts.adrDir).length;
    const verb = opts.mode === 'generate' ? 'regenerated' : 'in sync';
    console.log(`${label}: PASS (${n} ADRs, Index ${verb})`);
    process.exit(0);
  }

  findings.sort(
    (a, b) => a.path.localeCompare(b.path) || a.code.localeCompare(b.code) || a.message.localeCompare(b.message),
  );
  for (const f of findings) console.error(`${f.code}  ${f.path}: ${f.message}`);
  console.error(`\n${label}: FAIL (${findings.length} problem${findings.length === 1 ? '' : 's'})`);
  process.exit(1);
}

main();
