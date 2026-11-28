#!/usr/bin/env node
// scripts/replay/replay-seeded-bugs.mjs — część 1 zestawu do odtwarzania (TASK-EVAL-003): korpus wstrzykniętych błędów.
//
// Każdy przypadek: klon projektu źródłowego na SHA z manifestu, plik po mutacji (albo czysty), PRAWDZIWY prompt weryfikatora
// warstwy i/lub bramki końcowej (lib/replay/prompts.mjs), wywołanie `claude -p` z agentem projektu, punktacja werdyktu
// (wykrycie reguły, fałszywy alarm na czystym pliku) i koszt. Wynik: replay-result/v1 z wersją silnika i flagami.
//
// DOMYŚLNIE tryb próbny: buduje prompty, drukuje plan i rozmiary, NIE woła modelu. Model rusza dopiero z `--run`.
// Projekt źródłowy jest tylko do odczytu: klon powstaje przez `git clone --local` do katalogu tymczasowego, mutacje
// dotyczą wyłącznie klonu i są cofane po każdym przypadku; gałąź `develop` źródła nie jest dotykana.
//
// Użycie:
//   node scripts/replay/replay-seeded-bugs.mjs                              # plan próby (bez modelu)
//   node scripts/replay/replay-seeded-bugs.mjs --run --models sonnet,opus --roles verifier,gate \
//        --injected 6 --clean 2 --budget-usd 12 --call-budget-usd 2.5
//   opcje: --manifest <plik> --source <katalog> --workdir <katalog klonu> --overrides '{"gateDiff":true}' --out <plik> --all

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadManifest, materializeCase, gitShow, selectSample } from '../lib/replay/corpus.mjs';
import { buildCasePrompt, agentDefinition, AGENTS, ROLES, VERDICT_SCHEMA } from '../lib/replay/prompts.mjs';
import { runClaude, REPLAY_ROOT } from '../lib/replay/claude-run.mjs';
import { aggregateSeeded, buildResult, engineIdentity, scoreVerdict } from '../lib/replay/result.mjs';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const argv = process.argv.slice(2);
const opt = (name, fallback) => { const i = argv.indexOf(`--${name}`); return i >= 0 ? argv[i + 1] : fallback; };
const has = (name) => argv.includes(`--${name}`);
const die = (msg) => { process.stderr.write(`✘ replay-seeded-bugs: ${msg}\n`); process.exit(1); };
const csv = (v) => String(v).split(',').map((s) => s.trim()).filter(Boolean);

const manifest = loadManifest(resolve(opt('manifest', join(REPO, 'tests', 'replay', 'seeded-bugs.manifest.json'))));
const source = resolve(opt('source', '/opt/projects/juz-ide-api-develop'));
// `--matrix verifier:sonnet,gate:sonnet,gate:opus` zastępuje iloczyn --roles × --models (model weryfikatora warstwy jest w
// silniku stały, więc porównanie Sonnet/Opus ma sens głównie dla bramki).
const pairs = opt('matrix')
  ? csv(opt('matrix')).map((p) => p.split(':'))
  : csv(opt('roles', 'verifier')).flatMap((r) => csv(opt('models', 'sonnet')).map((m) => [r, m]));
const roles = [...new Set(pairs.map(([r]) => r))];
const models = [...new Set(pairs.map(([, m]) => m))];
for (const [r, m] of pairs) if (!ROLES.includes(r) || !m) die(`zła para rola:model "${r}:${m}" (role: ${ROLES.join(', ')})`);
const overrides = opt('overrides') ? JSON.parse(opt('overrides')) : {};
const engine = engineIdentity({ overrides, repoRoot: REPO });
// `--cases SB-C11,SB-C12` wybiera przypadki po ID (np. przesiew nowych czystych plików).
const caseIds = opt('cases') ? csv(opt('cases')) : null;
if (caseIds) for (const id of caseIds) if (!manifest.cases.some((c) => c.id === id)) die(`brak przypadku ${id} w manifeście`);
const sample = caseIds ? manifest.cases.filter((c) => caseIds.includes(c.id)) : has('all') ? manifest.cases : selectSample(manifest, { injected: Number(opt('injected', '6')), clean: Number(opt('clean', '2')) });
const readSource = (f) => gitShow(source, manifest.source.sha, f);

// `--rescore <wynik.json>`: przelicza zapisany wynik z zachowanych ustaleń (bez modelu, bez kosztu), gdy zmieni się punktacja.
// Treści `violations` w wyniku nie ma, więc łagodne wykrycie tylko rośnie (OR ze starą wartością), nigdy nie maleje.
if (opt('rescore')) {
  const file = resolve(opt('rescore'));
  const saved = JSON.parse(readFileSync(file, 'utf8'));
  const byId = new Map([...manifest.cases, ...(manifest.retired || [])].map((c) => [c.id, c])); // wycofane czyste pliki też mają wyniki w próbach
  saved.runs = saved.runs.map((r) => {
    const def = byId.get(r.caseId);
    if (!def || !r.score.verdict) return r;
    // Zapisane ID są już po STARYM normalizatorze (`x-pattern:id` z surowego `x-pattern#ID`). Nowy normalizator (e26b0a3) obcina
    // `-pattern` przed `#`, więc ta sama operacja na zapisanej formie (`-pattern` przed `:`) daje wynik identyczny z przebiegiem na nowym kodzie.
    const findings = (r.score.findings || []).map((f) => ({ ...f, ruleId: typeof f.ruleId === 'string' ? f.ruleId.replace(/-pattern(?=:)/, '') : f.ruleId }));
    const fresh = scoreVerdict({ id: def.id, role: r.role, injected: def.injected ? { ...def.injected, file: def.file } : null },
      { verdict: r.score.verdict, findings });
    const lenient = fresh.detectedLenient || r.score.detectedLenient;
    return { ...r, score: { ...r.score, ...fresh, detectedLenient: lenient, violationCount: r.score.violationCount, outcome: fresh.outcome === 'missed-wrong-rule' && lenient ? 'detected-loose' : fresh.outcome } };
  });
  saved.summary = aggregateSeeded(saved.runs);
  saved.rescored = { at: new Date().toISOString(), engine: engine.version, reason: 'ID karty bez -pattern przed `:` (normalizator e26b0a3 zastosowany do zapisanych ustaleń)' };
  writeFileSync(opt('out') ? resolve(opt('out')) : file, `${JSON.stringify(saved, null, 2)}\n`);
  process.stdout.write(`✔ przeliczono ${saved.runs.length} wywołań z ${file}\n`);
  process.exit(0);
}

const planned = sample.length * pairs.length;
process.stdout.write(`Plan: ${sample.length} przypadków (${sample.filter((c) => c.injected).length} wstrzykniętych, ${sample.filter((c) => !c.injected).length} czystych) × [${pairs.map((p) => p.join(':'))}] = ${planned} wywołań\n`);
process.stdout.write(`Silnik: ${engine.version}, flagi ${JSON.stringify(engine.flags)}\n`);
for (const c of sample) {
  const sizes = roles.map((role) => `${role} ${buildCasePrompt(role, c, manifest.profiles[c.kind], { overrides: engine.flags }).length}z`).join(', ');
  process.stdout.write(`  ${c.id} ${c.kind.padEnd(15)} ${c.injected ? c.injected.rule : '(czysty)'}  [${sizes}]\n`);
}
if (!has('run')) { process.stdout.write('Tryb próbny: model NIE został wywołany (dodaj --run).\n'); process.exit(0); }

const budget = Number(opt('budget-usd'));
const callBudget = Number(opt('call-budget-usd'));
if (!(budget > 0) || !(callBudget > 0)) die('--run wymaga --budget-usd i --call-budget-usd (limity kosztu są obowiązkowe)');

// Klon roboczy: osobny katalog tymczasowy, źródło tylko czytane przez `git clone --local`.
const workdir = resolve(opt('workdir', join(REPLAY_ROOT, `seeded-${manifest.source.sha.slice(0, 7)}`)));
if (workdir === source || workdir.startsWith(`${source}/`)) die('katalog roboczy nie może leżeć w projekcie źródłowym');
if (!existsSync(join(workdir, '.git'))) {
  process.stdout.write(`Klonuję ${source} → ${workdir} (tylko odczyt źródła)…\n`);
  // --no-hardlinks: katalog tymczasowy bywa na innym systemie plików niż źródło, a kopia obiektów i tak niczego w źródle nie zmienia.
  execFileSync('git', ['clone', '--local', '--no-hardlinks', '--no-checkout', '-q', source, workdir], { stdio: 'inherit' });
}
execFileSync('git', ['-C', workdir, 'checkout', '-q', '--detach', manifest.source.sha], { stdio: 'inherit' });
execFileSync('git', ['-C', workdir, 'reset', '-q', '--hard', manifest.source.sha]);

const agentDefs = Object.fromEntries(roles.map((r) => [r, agentDefinition(r)]));
const runs = [];
let spent = 0;
outer: for (const def of sample) {
  const m = materializeCase(def, readSource);
  writeFileSync(join(workdir, def.file), m.content);
  try {
    for (const [role, model] of pairs) {
      if (spent >= budget) { process.stdout.write(`⏹ budżet ${budget} USD wyczerpany po ${runs.length} wywołaniach\n`); break outer; }
      const prompt = buildCasePrompt(role, def, manifest.profiles[def.kind], { overrides: engine.flags });
      const res = runClaude({ prompt, cwd: workdir, agentDef: agentDefs[role], model, schema: VERDICT_SCHEMA, maxBudgetUsd: callBudget });
      spent += res.costUsd;
      const score = scoreVerdict({ id: def.id, role, injected: def.injected ? { ...def.injected, file: def.file } : null }, res.output);
      runs.push({ caseId: def.id, kind: def.kind, file: def.file, role, model, injected: def.injected ? def.injected.rule : null,
        costUsd: Math.round(res.costUsd * 10000) / 10000, turns: res.turns, durationMs: res.durationMs, error: res.error, score });
      process.stdout.write(`  ${def.id} ${role}/${model}: ${score.outcome} (${res.costUsd.toFixed(3)} USD, ${res.turns ?? '?'} tur)${res.error ? ` ✘ ${res.error.slice(0, 120)}` : ''}\n`);
    }
  } finally {
    execFileSync('git', ['-C', workdir, 'checkout', '-q', '--', def.file]); // cofnięcie mutacji w klonie
  }
}

const result = buildResult({
  kind: 'seeded-bugs', engine,
  corpus: { id: manifest.id, sha: manifest.source.sha, cases: manifest.cases.length, sampled: sample.length },
  config: { roles, models, pairs: pairs.map((p) => p.join(':')), injected: Number(opt('injected', '6')), clean: Number(opt('clean', '2')), budgetUsd: budget, callBudgetUsd: callBudget, agents: AGENTS },
  runs, summary: aggregateSeeded(runs),
});
const out = resolve(opt('out', join(REPO, 'tests', 'replay', 'results', `seeded-bugs-${engine.version}-${result.createdAt.replace(/[:.]/g, '-')}.json`)));
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, `${JSON.stringify(result, null, 2)}\n`);
process.stdout.write(`✔ ${out}\n  koszt łącznie ${result.cost.totalUsd} USD, wywołań ${runs.length}\n`);
