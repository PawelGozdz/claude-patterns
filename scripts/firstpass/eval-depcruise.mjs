#!/usr/bin/env node
// scripts/firstpass/eval-depcruise.mjs — czy `dep:validate` (dependency-cruiser) łapie wstrzyknięcia z korpusu (TASK-ORC-FIRSTPASS-001).
//
// Dla każdego przypadku z wstrzykniętym importem (operatory cross-context-import i domain-imports-infra) podmienia plik
// w KLONIE na wersję po mutacji, uruchamia dependency-cruiser w trybie JSON, zlicza naruszenia o severity=error
// i przywraca plik z gita. Klon musi być lokalnym klonem, nie projektem źródłowym; skrypt przerywa, gdy src/ klonu
// ma niezacommitowane zmiany.
//
// Użycie: node scripts/firstpass/eval-depcruise.mjs --source /opt/projects/_replay/firstpass-api [--out wynik.json]
import { writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gitShow, loadManifest, materializeCase } from '../lib/replay/corpus.mjs';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const source = resolve(opt('--source', '/opt/projects/_replay/firstpass-api'));
const out = opt('--out', null);
const OPERATORS = new Set(['cross-context-import', 'domain-imports-infra']);

const manifest = loadManifest(join(REPO, 'tests/replay/seeded-bugs.manifest.json'));
const sha = manifest.source.sha;

function cruise() {
  const t0 = Date.now();
  const r = spawnSync('node_modules/.bin/dependency-cruiser',
    ['src', '--config', '.dependency-cruiser.js', '--output-type', 'json'],
    { cwd: source, encoding: 'utf8', maxBuffer: 512 * 1024 * 1024, env: { ...process.env, NODE_OPTIONS: '--max-old-space-size=8192' } });
  const ms = Date.now() - t0;
  const summary = JSON.parse(r.stdout).summary;
  return { ms, errors: summary.error, byRule: summary.violations.filter((v) => v.rule.severity === 'error').map((v) => `${v.rule.name}@${v.from}`) };
}

const status = spawnSync('git', ['-C', source, 'status', '--porcelain', '--', 'src'], { encoding: 'utf8' }).stdout.trim();
if (status) throw new Error(`klon ma niezacommitowane zmiany w src/ — przerywam, żeby ich nie zgubić:\n${status}`);

const baseline = cruise();
const rows = [];
for (const def of manifest.cases.filter((c) => c.injected && OPERATORS.has(c.operator))) {
  const m = materializeCase(def, (f) => gitShow(source, sha, f));
  writeFileSync(join(source, def.file), m.content);
  try {
    const r = cruise();
    const added = r.byRule.filter((v) => v.endsWith(`@${def.file}`));
    rows.push({ id: def.id, operator: def.operator, rule: def.injected.rule, errors: r.errors, errorsInFile: added.length, caught: added.length > 0, ms: r.ms });
  } finally {
    spawnSync('git', ['-C', source, 'checkout', '--', def.file]);
  }
}
const result = {
  schema: 'firstpass-depcruise/v1', sourceSha: sha, baseline: { errors: baseline.errors, ms: baseline.ms },
  cases: rows, caught: rows.filter((r) => r.caught).length, total: rows.length,
};
const text = `${JSON.stringify(result, null, 2)}\n`;
if (out) writeFileSync(resolve(out), text); else process.stdout.write(text);
