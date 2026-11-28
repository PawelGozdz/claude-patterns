#!/usr/bin/env node
// scripts/replay/build-seeded-corpus.mjs — buduje manifest korpusu wstrzykniętych błędów (TASK-EVAL-003, część 1).
//
// Z commita projektu źródłowego (domyślnie juz-ide-api-develop, TYLKO ODCZYT: `git ls-tree`/`git show`) wybiera
// deterministycznie pliki, wstrzykuje w każdy jedno naruszenie reguły z karty (operatory: lib/replay/mutations.mjs)
// i dokłada czyste pliki. Do repo trafia wyłącznie manifest: ścieżki, operatory, skróty i numery linii.
//
// Użycie:
//   node scripts/replay/build-seeded-corpus.mjs [--source <katalog>] [--sha <sha>] [--seed <tekst>] [--clean <n>] [--out <plik>]
//   node scripts/replay/build-seeded-corpus.mjs --check [--source <katalog>]   # odtwarza każdy przypadek i porównuje skróty

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyMutation } from '../lib/replay/mutations.mjs';
import { KINDS, CARD_FILE, cardNamesFor, contextOf } from '../lib/replay/corpus-profiles.mjs';
import { MANIFEST_SCHEMA, sha1, gitShow, loadManifest, writeManifest, materializeCase } from '../lib/replay/corpus.mjs';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const DEFAULT_OUT = join(REPO, 'tests', 'replay', 'seeded-bugs.manifest.json');
const MIN_LINES = 25;
const MAX_LINES = 450; // koszt weryfikatora rośnie z wielkością pliku; korpus ma być tani

const argv = process.argv.slice(2);
const opt = (name, fallback) => { const i = argv.indexOf(`--${name}`); return i >= 0 ? argv[i + 1] : fallback; };
const source = resolve(opt('source', '/opt/projects/juz-ide-api-develop'));
const out = resolve(opt('out', DEFAULT_OUT));
const fail = (msg) => { process.stderr.write(`✘ build-seeded-corpus: ${msg}\n`); process.exit(1); };

function git(...args) {
  return execFileSync('git', ['-C', source, ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).trim();
}

if (argv.includes('--check')) {
  const manifest = loadManifest(out);
  let bad = 0;
  for (const def of manifest.cases) {
    try { materializeCase(def, (f) => gitShow(source, manifest.source.sha, f)); } catch (e) { bad++; process.stderr.write(`✘ ${e.message}\n`); }
  }
  process.stdout.write(`${bad ? '✘' : '✔'} manifest ${manifest.id}: ${manifest.cases.length - bad}/${manifest.cases.length} przypadków odtwarza się z ${manifest.source.sha.slice(0, 7)}\n`);
  process.exit(bad ? 1 : 0);
}

if (!existsSync(join(source, '.git'))) fail(`${source} nie jest repozytorium git`);
const sha = opt('sha') || git('rev-parse', 'HEAD');
const seed = opt('seed', 'eval-003');
const cleanTarget = Number(opt('clean', '10'));
const order = (file) => sha1(`${seed}:${file}`);

const files = git('ls-tree', '-r', '--name-only', sha, 'src').split('\n').filter(Boolean);
const eligible = (f) => f.endsWith('.ts') && !/(__tests__|\.spec\.|\.test\.|\.guardian\.)/.test(f);
const sizeOk = (text) => { const n = text.split('\n').length; return n >= MIN_LINES && n <= MAX_LINES; };
const read = (f) => gitShow(source, sha, f);

// Cel aliasu `@contexts/<ctx>/<ścieżka bez .ts>`: istniejący plik w INNYM kontekście (cross-context) albo w infrastrukturze tego samego.
const aliasOf = (file) => `@contexts/${file.slice('src/contexts/'.length).replace(/\.ts$/, '')}`;
const foreignTargets = files.filter((f) => /^src\/contexts\/[^/]+\/domain\/.*\.vo\.ts$/.test(f) && eligible(f)).sort((a, b) => order(a).localeCompare(order(b)));
const foreignFor = (file) => foreignTargets.find((t) => contextOf(t) !== contextOf(file));
const infraFor = (file) => files.filter((f) => f.startsWith(`src/contexts/${contextOf(file)}/infrastructure/`) && eligible(f) && !f.includes('/migrations/'))
  .sort((a, b) => order(a).localeCompare(order(b)))[0];

const used = new Set();
const cases = [];
const warnings = [];
let seq = 0;

for (const kind of KINDS) {
  const candidates = files.filter((f) => eligible(f) && kind.match.test(f)).sort((a, b) => order(a).localeCompare(order(b)));
  for (const op of kind.ops) {
    const picked = [];
    const usedContexts = new Set();
    // Dwa przejścia: najpierw różne konteksty, potem dowolne (mało kandydatów = powtórzony kontekst, nie dziura w korpusie).
    for (const pass of [0, 1]) {
      for (const file of candidates) {
        if (picked.length >= kind.perOp) break;
        if (used.has(file) || (pass === 0 && usedContexts.has(contextOf(file)))) continue;
        const base = read(file);
        if (!sizeOk(base)) continue;
        let params = {};
        if (op.needs === 'foreign-context') { const t = foreignFor(file); if (!t) continue; params = { target: aliasOf(t) }; }
        if (op.needs === 'own-infrastructure') { const t = infraFor(file); if (!t) continue; params = { target: aliasOf(t) }; }
        const m = applyMutation(op.operator, base, params);
        if (!m) continue;
        used.add(file);
        usedContexts.add(contextOf(file));
        picked.push({ file, base, params, m });
      }
    }
    if (picked.length < kind.perOp) warnings.push(`${kind.kind}/${op.operator}: tylko ${picked.length} z ${kind.perOp} kandydatów`);
    for (const p of picked) {
      cases.push({
        id: `SB-${String(++seq).padStart(3, '0')}`, kind: kind.kind, file: p.file, operator: op.operator, params: p.params,
        injected: { rule: op.rule, ...(op.accept ? { accept: op.accept } : {}), line: p.m.line },
        baseHash: sha1(p.base), mutatedHash: sha1(p.m.content),
      });
    }
  }
}

// Czyste pliki: koło po rodzajach, żeby fałszywe alarmy dało się liczyć dla każdej karty.
const cleanKinds = ['command-handler', 'query-handler', 'aggregate', 'value-object', 'controller', 'request-schema', 'repository', 'command-handler', 'aggregate', 'controller'];
for (let i = 0; i < cleanTarget; i++) {
  const kind = KINDS.find((k) => k.kind === cleanKinds[i % cleanKinds.length]);
  const file = files.filter((f) => eligible(f) && kind.match.test(f) && !used.has(f)).sort((a, b) => order(a).localeCompare(order(b)))
    .find((f) => sizeOk(read(f)));
  if (!file) { warnings.push(`czysty ${kind.kind}: brak kandydata`); continue; }
  used.add(file);
  cases.push({ id: `SB-C${String(i + 1).padStart(2, '0')}`, kind: kind.kind, file, operator: null, params: {}, injected: null, baseHash: sha1(read(file)), mutatedHash: null });
}

// Karty muszą istnieć w tym repo (juz-ide-api nie ma własnych `_summary.md`).
const profiles = {};
for (const kind of KINDS) {
  const names = cardNamesFor(kind);
  for (const n of names) if (!existsSync(join(REPO, 'patterns', CARD_FILE(n)))) fail(`brak karty patterns/${CARD_FILE(n)}`);
  profiles[kind.kind] = { layer: kind.layer, cards: names.map(CARD_FILE) };
}

const manifest = {
  schema: MANIFEST_SCHEMA,
  id: `seeded-bugs-${new Date().toISOString().slice(0, 10)}`,
  source: { repo: 'juz-ide-api', sha },
  seed,
  note: 'Manifest bez treści plików: korpus odtwarza się z SHA projektu źródłowego (build-seeded-corpus.mjs --check).',
  profiles,
  cases,
};
mkdirSync(dirname(out), { recursive: true });
writeManifest(out, manifest);
const injected = cases.filter((c) => c.injected).length;
process.stdout.write(`✔ ${out}\n  źródło ${sha.slice(0, 7)}, wstrzyknięte ${injected}, czyste ${cases.length - injected}, reguł ${new Set(cases.filter((c) => c.injected).map((c) => c.injected.rule)).size}\n`);
for (const w of warnings) process.stdout.write(`  ⚠ ${w}\n`);
