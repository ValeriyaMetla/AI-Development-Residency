# ADR-0053: The ADR index is generated from the files and gated in CI

**Index summary:** The `## Index` in `docs/adr/README.md` is generated from the ADR files — each ADR owns its catalog line via an `**Index summary:**` field — and a zero-dependency CI gate (`adr-index-gate.mjs`) fails the build when the index drifts from the files, ending the cross-branch merge collisions on the one shared list

- **Status:** Accepted
- **Date:** 2026-12-17

## Context

Every ADR appended its one-line catalog entry to the same spot in the `## Index` list in
`docs/adr/README.md`. With several Release-2.0 lanes each adding an ADR on its own branch, every
merge into `main` collided on that one list. During the ADR-0049 merge a "take one side"
resolution silently **dropped the ADR-0047 and ADR-0048 index rows** (the files were intact; only
their rows were lost), and an earlier merge had duplicated the ADR-0046 row. None of this was
caught: `ci.yml`'s `format:check` runs only inside `studio/`, so nothing lints `docs/` and a
broken index shipped green. The index is a hand-maintained projection of the ADR files, so it
drifts from them exactly when many hands touch it at once — the exact moment it needs to hold.

## Decision

The `## Index` section of `docs/adr/README.md` is **generated from the ADR files, never
hand-edited.** Each ADR carries a single `**Index summary:**` line (its catalog text, including any
`_(status)_` suffix) immediately after its H1 title; the ADR is the single source of truth for its
own index row. A zero-dependency Node script, `scripts/adr-index-gate.mjs`, has two modes:

- `generate` — rewrite the `## Index` section as one `- [ADR-NNNN](file) — <summary>` row per ADR
  file, in ascending number order.
- `check` — the CI default: fail (exit 1) when the committed index does not match what the files
  would generate, or when an ADR is missing its `**Index summary:**`, or when two files share a
  number.

A new workflow, `.github/workflows/adr-index-gate.yml`, runs `check` on every push and a self-test
job that proves the gate fails on a tampered fixture (red-to-green). Authors no longer edit the
shared list; they add their ADR file (unique per branch, so no collision) and run `generate`.

## Alternatives considered

- **A lint-only gate that still hand-maintains the list.** Rejected: it would catch a bad merge
  but not prevent it — lanes would still edit the one shared list and still collide.
- **Generate the row text from each ADR's H1 title.** Rejected: the curated index summaries are
  richer than the titles (e.g. ADR-0044's row explains the swappable seam and the deferral to
  ADR-0045), and four ADRs use a prose "Date and status" header with no parseable status line.
  Storing the summary in the ADR is lossless and sidesteps both.
- **A pre-commit hook instead of CI.** Rejected: hooks are local and skippable; `main` needs a
  gate that blocks the merge regardless of who pushes (consistent with ADR-0035).

## Consequences

- The cross-branch collision is designed out: the shared list is never hand-edited, so a merge
  cannot drop or duplicate a row, and CI fails the moment the index and the files disagree.
- Each ADR gains one `**Index summary:**` line (all 49 existing ADRs were seeded from the current
  README, verified byte-identical on regenerate — nothing lost). New ADRs must include the line;
  the gate fails otherwise.
- Editing an ADR's catalog text now means editing that ADR file and running `generate`, not
  hand-editing `README.md`. The `## Index` section must remain the last section of the README (the
  generator rewrites from the heading to end-of-file).
- One more required check on `main`. It is fast and credential-free (Node only), consistent with
  the existing `skills-gate` and `arch-gate`.
