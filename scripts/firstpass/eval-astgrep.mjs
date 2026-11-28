#!/usr/bin/env node
// scripts/firstpass/eval-astgrep.mjs — reguły ast-grep na korpusie wstrzykniętych błędów (TASK-ORC-FIRSTPASS-001).
//
// Bez modelu i bez kosztu. Odtwarza każdy przypadek z tests/replay/seeded-bugs.manifest.json z obiektów gita klonu
// (tylko `git show`), zapisuje plik przed i po mutacji do katalogu tymczasowego, uruchamia `ast-grep scan` i liczy:
// wykrycia wstrzyknięć, trafienia na czystych plikach, trafienia na plikach przed mutacją, trafienia na całym src/ klonu
// (z czasem przebiegu). Klon ma być lokalnym klonem projektu źródłowego (nie samym projektem).
//
// Użycie: node scripts/firstpass/eval-astgrep.mjs --source /opt/projects/_replay/firstpass-api [--out wynik.json]
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gitShow, loadManifest, materializeCase } from '../lib/replay/corpus.mjs';
import {
  buildRuleMap, cardRulesOf, parseHits, ruleIdOf, scoreCleanCase, scoreInjectedCase, summarize,
} from '../lib/firstpass/astgrep-score.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, '..', '..');
const args = process.argv.slice(2);
const opt = (name, dflt) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : dflt; };

const source = resolve(opt('--source', '/opt/projects/_replay/firstpass-api'));
const rulesRoot = resolve(opt('--rules', join(REPO, 'tests/firstpass/ast-grep')));
const manifestFile = resolve(opt('--manifest', join(REPO, 'tests/replay/seeded-bugs.manifest.json')));
const out = opt('--out', null);
const bin = opt('--bin', join(source, 'node_modules/.bin/ast-grep'));

const manifest = loadManifest(manifestFile);
const sha = manifest.source.sha;

const ruleFiles = readdirSync(join(rulesRoot, 'rules')).filter((f) => f.endsWith('.yml'));
const rules = ruleFiles.map((f) => {
  const text = readFileSync(join(rulesRoot, 'rules', f), 'utf8');
  return { file: f, id: ruleIdOf(text), cardRules: cardRulesOf(text) };
});
const ruleMap = buildRuleMap(rules);

function scan(cwd, paths = []) {
  const t0 = process.hrtime.bigint();
  const r = spawnSync(bin, ['scan', '--config', join(rulesRoot, 'sgconfig.yml'), '--json=stream', ...paths],
    { cwd, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  const ms = Number((process.hrtime.bigint() - t0) / 1_000_000n);
  if (r.status !== 0 && r.status !== 1) throw new Error(`ast-grep zwrócił ${r.status}: ${(r.stderr || '').slice(0, 300)}`);
  return { hits: parseHits(r.stdout), ms };
}

function writeAt(root, rel, content) {
  const p = join(root, rel);
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, content);
}

const work = mkdtempSync(join(tmpdir(), 'firstpass-astgrep-'));
const injectedScores = []; const cleanScores = []; const baseScores = []; const perCaseMs = [];
try {
  for (const def of manifest.cases) {
    const m = materializeCase(def, (file) => gitShow(source, sha, file));
    const baseDir = join(work, def.id, 'base'); const mutDir = join(work, def.id, 'mut');
    writeAt(baseDir, def.file, m.base); writeAt(mutDir, def.file, m.content);
    const base = scan(baseDir); const mut = def.injected ? scan(mutDir) : base;
    perCaseMs.push(base.ms, ...(def.injected ? [mut.ms] : []));
    if (def.injected) {
      injectedScores.push(scoreInjectedCase(def, { baseHits: base.hits, mutatedHits: mut.hits }, ruleMap));
      baseScores.push(scoreCleanCase(def, base.hits));
    } else {
      cleanScores.push(scoreCleanCase(def, base.hits));
    }
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}

// Cały src/ klonu: liczba trafień per reguła i czas jednego przebiegu.
const whole = scan(source, ['src']);
const perRule = {};
for (const h of whole.hits) (perRule[h.ruleId] ||= []).push(`${h.file}:${h.line}`);

const result = {
  schema: 'firstpass-astgrep/v1',
  sourceSha: sha,
  tool: spawnSync(bin, ['--version'], { encoding: 'utf8' }).stdout.trim(),
  rules: rules.map((r) => ({ id: r.id, cardRules: r.cardRules })),
  summary: summarize(injectedScores, cleanScores, baseScores),
  injected: injectedScores,
  clean: cleanScores,
  base: baseScores,
  wholeSrc: {
    ms: whole.ms,
    hitsPerRule: Object.fromEntries(Object.entries(perRule).map(([k, v]) => [k, v.length])),
    samples: Object.fromEntries(Object.entries(perRule).map(([k, v]) => [k, v.slice(0, 15)])),
  },
  perCaseMsMedian: perCaseMs.sort((a, b) => a - b)[Math.floor(perCaseMs.length / 2)],
};
const text = `${JSON.stringify(result, null, 2)}\n`;
if (out) writeFileSync(resolve(out), text); else process.stdout.write(text);
