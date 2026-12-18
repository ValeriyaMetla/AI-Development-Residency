// Self-tests for adr-index-gate.mjs — prove the gate PASSES a clean index and FAILS on each
// way the index can drift from the files (red-to-green). Zero dependencies; run with:
//   node --test scripts/adr-index-gate.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const GATE = fileURLToPath(new URL('./adr-index-gate.mjs', import.meta.url));

function run(args) {
  try {
    const stdout = execFileSync(process.execPath, [GATE, ...args], { encoding: 'utf8' });
    return { code: 0, stdout, stderr: '' };
  } catch (e) {
    return { code: e.status ?? 1, stdout: String(e.stdout ?? ''), stderr: String(e.stderr ?? '') };
  }
}

function fixture(files) {
  const root = mkdtempSync(join(tmpdir(), 'adrgate-'));
  const adrDir = join(root, 'docs', 'adr');
  mkdirSync(adrDir, { recursive: true });
  for (const [name, body] of Object.entries(files)) writeFileSync(join(adrDir, name), body);
  const readme = join(adrDir, 'README.md');
  writeFileSync(readme, '# ADRs\n\n## Index\n');
  return { root, adrDir, readme, check: () => run(['check', '--adr-dir', adrDir, '--readme', readme]), gen: () => run(['generate', '--adr-dir', adrDir, '--readme', readme]) };
}

const adr = (num, title, summary) =>
  `# ADR-${num}: ${title}\n\n**Index summary:** ${summary}\n\n- **Status:** Accepted\n- **Date:** 2026-01-01\n\n## Context\nx\n`;

test('generate then check passes on a clean set', () => {
  const f = fixture({ '0001-a.md': adr('0001', 'A', 'First'), '0002-b.md': adr('0002', 'B', 'Second') });
  assert.equal(f.gen().code, 0);
  const readme = readFileSync(f.readme, 'utf8');
  assert.match(readme, /- \[ADR-0001\]\(0001-a\.md\) — First/);
  assert.match(readme, /- \[ADR-0002\]\(0002-b\.md\) — Second/);
  assert.equal(f.check().code, 0);
  rmSync(f.root, { recursive: true, force: true });
});

test('check FAILS when a row is dropped from the index (the real incident)', () => {
  const f = fixture({ '0001-a.md': adr('0001', 'A', 'First'), '0002-b.md': adr('0002', 'B', 'Second') });
  f.gen();
  writeFileSync(f.readme, readFileSync(f.readme, 'utf8').split('\n').filter((l) => !l.includes('ADR-0002')).join('\n'));
  const c = f.check();
  assert.equal(c.code, 1);
  assert.match(c.stderr, /INDEX_ROW_MISSING/);
  rmSync(f.root, { recursive: true, force: true });
});

test('check FAILS when an ADR has no Index summary', () => {
  const f = fixture({
    '0001-a.md': adr('0001', 'A', 'First'),
    '0002-b.md': '# ADR-0002: B\n\n- **Status:** Accepted\n\n## Context\nx\n',
  });
  f.gen();
  const c = f.check();
  assert.equal(c.code, 1);
  assert.match(c.stderr, /INDEX_SUMMARY_MISSING/);
  rmSync(f.root, { recursive: true, force: true });
});

test('check FAILS on a duplicate ADR number', () => {
  const f = fixture({ '0001-a.md': adr('0001', 'A', 'First'), '0001-dup.md': adr('0001', 'Dup', 'Dup') });
  const c = f.check();
  assert.equal(c.code, 1);
  assert.match(c.stderr, /ADR_NUMBER_DUPLICATE/);
  rmSync(f.root, { recursive: true, force: true });
});

test('generate repairs a stale index (red then green)', () => {
  const f = fixture({ '0001-a.md': adr('0001', 'A', 'First'), '0002-b.md': adr('0002', 'B', 'Second') });
  f.gen();
  writeFileSync(f.readme, '# ADRs\n\n## Index\n\n- [ADR-0001](0001-a.md) — WRONG\n');
  assert.equal(f.check().code, 1);
  assert.equal(f.gen().code, 0);
  assert.equal(f.check().code, 0);
  rmSync(f.root, { recursive: true, force: true });
});
