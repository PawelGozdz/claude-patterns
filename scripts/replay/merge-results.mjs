#!/usr/bin/env node
// scripts/replay/merge-results.mjs — scala porcje wyniku części 1 (`replay-result/v1`, kind=seeded-bugs) w jeden plik (TASK-EVAL-003).
//
// Po co: runner zapisuje wynik dopiero na końcu przebiegu, a pełny korpus kosztuje kilkanaście–kilkadziesiąt USD, więc
// uruchamiamy go porcjami (`--cases`), a po każdej można sprawdzić koszt i zatrzymać się. Scalanie jest czyste: nie woła modelu.
//
// Odmawia scalenia wyników z inną wersją silnika, inną flagą, innym korpusem albo z powtórzonym wywołaniem (przypadek×rola×model).
//
// Użycie: node scripts/replay/merge-results.mjs --out <plik> <porcja.json> [<porcja.json> …]

import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { aggregateSeeded, buildResult, validateResult } from '../lib/replay/result.mjs';

const argv = process.argv.slice(2);
const oi = argv.indexOf('--out');
const out = oi >= 0 ? argv[oi + 1] : null;
const inputs = argv.filter((a, i) => !a.startsWith('--') && i !== oi + 1);
// Użycie: … [--allow-engine-drift]
const die = (msg) => { process.stderr.write(`✘ merge-results: ${msg}\n`); process.exit(1); };
if (!out || inputs.length < 1) die('użycie: --out <plik> <porcja.json> [<porcja.json> …]');

const parts = inputs.map((f) => {
  const r = JSON.parse(readFileSync(resolve(f), 'utf8'));
  const errs = validateResult(r);
  if (errs.length) die(`${f}: ${errs.join('; ')}`);
  if (r.kind !== 'seeded-bugs') die(`${f}: kind=${r.kind}, scalam tylko seeded-bugs`);
  return { f, r };
});

const [{ r: first }] = parts;
const sameJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);
// `--allow-engine-drift`: jawna zgoda na scalenie porcji z różnych wersji silnika (np. po scaleniu niepowiązanej zmiany, która nie
// dotyka reguł ani kart). Wersje trafiają do `engine.mergedVersions`; flagi silnika nadal muszą się zgadzać.
const allowDrift = argv.includes('--allow-engine-drift');
for (const { f, r } of parts) {
  if (!allowDrift && r.engine.version !== first.engine.version) die(`${f}: wersja silnika ${r.engine.version} ≠ ${first.engine.version} (świadomy wyjątek: --allow-engine-drift)`);
  if (!sameJson(r.engine.flags, first.engine.flags)) die(`${f}: flagi silnika różnią się od pierwszej porcji`);
  if (r.corpus.id !== first.corpus.id || r.corpus.sha !== first.corpus.sha) die(`${f}: inny korpus`);
}

const seen = new Set();
const runs = [];
for (const { f, r } of parts) {
  for (const run of r.runs) {
    const key = `${run.caseId}|${run.role}|${run.model}`;
    if (seen.has(key)) die(`${f}: powtórzone wywołanie ${key}`);
    seen.add(key);
    runs.push(run);
  }
}

const pairs = [...new Set(parts.flatMap(({ r }) => r.config.pairs))];
const result = buildResult({
  kind: 'seeded-bugs',
  engine: allowDrift ? { ...parts[parts.length - 1].r.engine, mergedVersions: [...new Set(parts.map(({ r }) => r.engine.version))] } : first.engine,
  corpus: { ...first.corpus, sampled: new Set(runs.map((r) => r.caseId)).size },
  config: { ...first.config, pairs, roles: [...new Set(pairs.map((p) => p.split(':')[0]))], models: [...new Set(pairs.map((p) => p.split(':')[1]))],
    merged: parts.map(({ f, r }) => ({ file: f.split('/').pop(), runs: r.runs.length, costUsd: r.cost.totalUsd })) },
  runs, summary: aggregateSeeded(runs),
  createdAt: new Date().toISOString(),
});
writeFileSync(resolve(out), `${JSON.stringify(result, null, 2)}\n`);
process.stdout.write(`✔ ${resolve(out)}\n  ${parts.length} porcji, ${runs.length} wywołań, ${result.corpus.sampled} przypadków, koszt ${result.cost.totalUsd} USD\n`);
