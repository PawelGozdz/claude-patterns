# Replay set (TASK-EVAL-003)

A fixed, versioned set of inputs with a known outcome, so a change to the engine is measured against a control instead of
against whatever production happened to produce that week. Two parts with very different cost.

| Part | What it replays | Cost | Entry point |
|---|---|---|---|
| 1. Seeded bugs | the real layer-verifier and final-gate prompts on one file with one injected rule violation (or a clean file) | cents per call | `scripts/replay/replay-seeded-bugs.mjs` |
| 2. Closed tasks | a full `/orchestrate` run on a closed task, scored against the merged diff | dollars to tens of dollars per task | `scripts/replay/replay-orchestrate.mjs` |

Both write one format, `replay-result/v1` (`scripts/lib/replay/result.mjs`), carrying the engine version and every flag
that changes prompts or flow (`gateDelta`, `gateDiff`, `gateR2Model`, `delegation`).

## Corpus

- `seeded-bugs.manifest.json` — 36 injected cases (14 rules from 8 rule cards) and 10 clean files from juz-ide-api, pinned to one SHA.
  Built by `scripts/replay/build-seeded-corpus.mjs` (deterministic: same SHA and seed give the same manifest).
  The clean set was curated after the build: a single verifier pass on each clean file moved the ones that got NO_GO (real
  pre-existing violations, e.g. SB-C02 `QH8`/`QH9`) to `retired` with the reason and the replacement id. A rebuild with
  `build-seeded-corpus.mjs` regenerates the unscreened set, so re-screen before trusting it. The screened set is selected by a
  verifier GO, so it cannot measure that verifier's false-alarm rate.
- `tasks.manifest.json` — 12 closed juz-ide-api tasks: start SHA, approved analysis, merged files and test files.
  Built by `scripts/replay/build-task-corpus.mjs`.

The manifests hold paths, operator names, hashes and line numbers, never file contents: juz-ide-api is private and this
repository is MIT. A case is rebuilt from the source repo's git objects (`git show <sha>:<file>`); two hashes per case
(`baseHash`, `mutatedHash`) fail loudly if the source or an operator drifts. `build-seeded-corpus.mjs --check` verifies all of them.

## Running

Both runners default to a dry run: they print the plan and call no model.

```bash
# Part 1 — plan only
node scripts/replay/replay-seeded-bugs.mjs
# Part 1 — measured sample (limits are mandatory with --run)
node scripts/replay/replay-seeded-bugs.mjs --run --matrix verifier:sonnet,gate:sonnet,gate:opus \
  --injected 6 --clean 2 --budget-usd 14 --call-budget-usd 2.5
# Part 1 — full corpus in chunks (a run writes its result only at the end, so a chunk keeps the data if you stop)
node scripts/replay/replay-seeded-bugs.mjs --run --cases SB-001,SB-009,SB-C01 --matrix verifier:sonnet,gate:sonnet,gate:opus \
  --budget-usd 7 --call-budget-usd 2.5 --out /tmp/chunk-1.json
node scripts/replay/merge-results.mjs --out tests/replay/results/seeded-bugs-full.json /tmp/chunk-1.json /tmp/chunk-2.json
# Recompute a saved result after a scoring change (no model, no cost)
node scripts/replay/replay-seeded-bugs.mjs --rescore tests/replay/results/seeded-bugs-sample-1.json
# Part 2 — plan only, then one task
node scripts/replay/replay-orchestrate.mjs --tasks TS-ARCH-REQUIRE-USERID-NE-001
node scripts/replay/replay-orchestrate.mjs --tasks TS-ARCH-REQUIRE-USERID-NE-001 --run --budget-usd 20
```

Safety rules built into the runners:

- The source project is read-only. Work happens in a `git clone --local --no-hardlinks` under the temp dir; Part 2 removes the
  clone's `origin` so nothing can be pushed back. Nothing runs on `develop`.
- `--run` needs a budget; one call cannot exceed `--call-budget-usd`; Part 2 refuses more tasks than `--max-tasks` (default 1).
- No `bypassPermissions`. Part 1 allows `Read`, `Grep`, `Glob` only. The clone is not a trusted workspace, so the project's own
  `.claude/agents/` is ignored by the CLI; the runner passes the same agent definition from `agents/stacks/nestjs-ddd/` with `--agents`.
- Part 2 sends telemetry to a temp dir (`CLAUDE_TELEMETRY_DIR`) so replayed historical task IDs do not inflate the production
  "runs per task" metric.

## Reading a result

Part 1 gives a table per rule × model × role: strict detection (the verdict names the injected rule, same normalisation as the
telemetry collector), lenient detection (right line, or the rule named in free text), false alarms on clean files, no-verdict
count (kept out of the denominator) and cost. Part 2 gives cost, run and attempt counts per role, gate verdicts, and file- and
test-level agreement with the merged diff.

Cost measured on 2026-11-28: a gate call costs about 0.175 USD on Sonnet and 0.351 USD on Opus (2x), a verifier call about
0.16 USD. The full 46-case corpus with both gates cost about 24 USD (verifier ran only on 6 cases, about 1 USD); adding the verifier everywhere would be about 31 USD.
Full result: `results/seeded-bugs-full.json` (merged from five chunks with `--allow-engine-drift`; chunk 1 ran on engine
`2e6d8d0`, the rest on `be1f11d`, the prompts differ by one footer wording).

**Part 2 (full `/orchestrate` replay) is blocked and out of scope.** The owner decided not to change the runner's permissions, so
the part-2 acceptance criterion stays undone for this reason. The runner and corpus are kept but unused. Why it is blocked, in headless mode: the first step of `/orchestrate` writes `.claude/run-state/orchestrating.json`, and the harness
protects `.claude/` paths independently of workspace trust. A trusted replay directory loads the project's settings but does not
lift that check; only an explicit `Write(.claude/run-state/*)` allow rule would (not tried, it widens permissions).

Known limits: a "clean" file is only clean of the injected defect, so a NO_GO on it can be a real pre-existing violation;
Part 2 measures the engine installed under `~/.claude` (which points at the main claude-patterns checkout), and records both versions.

Saved results live in `results/`. Compare only results with the same engine version and flags.
