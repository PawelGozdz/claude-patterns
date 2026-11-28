#!/usr/bin/env node
// scripts/replay/replay-orchestrate.mjs — część 2 zestawu do odtwarzania (TASK-EVAL-003): pełny przebieg /orchestrate
// na zamkniętym zadaniu ze znanym wynikiem.
//
// Dla zadania z manifestu (tests/replay/tasks.manifest.json): świeży worktree KLONU projektu źródłowego na SHA startu,
// artefakt analizy (approved) i plik zadania na miejscu, `claude -p "/orchestrate <ID>"`, potem zapis: koszt, liczba
// przebiegów i prób (telemetria odtwarzania), werdykty bramki oraz zgodność z diffem wzorcowym na poziomie plików i testów.
//
// BEZPIECZEŃSTWO I KOSZT
//  - Domyślnie tryb próbny: drukuje plan, niczego nie tworzy i nie woła modelu.
//  - Projekt źródłowy tylko do odczytu. Odtwarzanie idzie na worktree klonu (`git clone --local --no-hardlinks`), z usuniętym
//    zdalnym `origin` (push do źródła jest niemożliwy), nigdy na gałęzi `develop`.
//  - `--run` wymaga `--budget-usd`, a liczba zadań nie przekracza `--max-tasks` (domyślnie 1: pełny przebieg kosztuje
//    średnio kilka–kilkadziesiąt USD, więc zestaw odpala się świadomie).
//  - Telemetria odtwarzania idzie do katalogu tymczasowego (CLAUDE_TELEMETRY_DIR), nie do produkcyjnej: powtórne przebiegi
//    historycznych ID zadań zafałszowałyby metrykę „przebiegi na zadanie".
//  - Silnik = ten, na który wskazuje ~/.claude (komendy i hooki są symlinkami do głównego checkoutu claude-patterns).
//    Jego wersja trafia do wyniku obok wersji tego worktree; rozjazd jest zapisany, nie ukrywany.
//
// Użycie: node scripts/replay/replay-orchestrate.mjs [--tasks ID1,ID2] [--run --budget-usd 20] [--max-tasks 1] [--driver-model sonnet]
//         [--manifest <plik>] [--source <katalog>] [--workdir <katalog>] [--out <plik>] [--overrides '{"gateDiff":true}']

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runClaude, REPLAY_ROOT } from '../lib/replay/claude-run.mjs';
import { classifyReplay, compareToGolden, summarizeEvents } from '../lib/replay/orchestrate-score.mjs';
import { buildResult, engineIdentity } from '../lib/replay/result.mjs';
import { engineVersion } from '../lib/engine-version.mjs';
import { readEvents } from '../lib/telemetry-events.mjs';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const argv = process.argv.slice(2);
const opt = (name, fallback) => { const i = argv.indexOf(`--${name}`); return i >= 0 ? argv[i + 1] : fallback; };
const has = (name) => argv.includes(`--${name}`);
const die = (msg) => { process.stderr.write(`✘ replay-orchestrate: ${msg}\n`); process.exit(1); };
const git = (cwd, ...args) => execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).trim();

const manifest = JSON.parse(readFileSync(resolve(opt('manifest', join(REPO, 'tests', 'replay', 'tasks.manifest.json'))), 'utf8'));
if (manifest.schema !== 'replay-task-corpus/v1') die(`manifest: schema=${manifest.schema}`);
const source = resolve(opt('source', '/opt/projects/juz-ide-api-develop'));
const wanted = opt('tasks') ? opt('tasks').split(',').map((s) => s.trim()).filter(Boolean) : manifest.tasks.map((t) => t.id);
const tasks = wanted.map((id) => manifest.tasks.find((t) => t.id === id) || die(`brak zadania ${id} w manifeście`));
const maxTasks = Number(opt('max-tasks', '1'));
if (tasks.length > maxTasks) die(`${tasks.length} zadań > --max-tasks ${maxTasks}: wskaż --tasks albo podnieś limit świadomie`);

// Silnik zainstalowany: dokąd wskazuje ~/.claude/commands/orchestrate.md (główny checkout), a nie ten worktree.
function installedEngine() {
  try {
    const target = realpathSync(join(homedir(), '.claude', 'commands', 'orchestrate.md'));
    const root = resolve(dirname(target), '..');
    return { root, version: engineVersion(root) };
  } catch { return { root: null, version: null }; }
}
const worktreeVersion = engineVersion(REPO);
const installed = installedEngine();
const engine = { ...engineIdentity({ overrides: opt('overrides') ? JSON.parse(opt('overrides')) : {}, repoRoot: REPO }),
  installed: { ...installed, matchesWorktree: installed.version === worktreeVersion } };

process.stdout.write(`Silnik: worktree ${worktreeVersion}, zainstalowany w ~/.claude ${installed.version || '?'} (${installed.root || 'brak'})${engine.installed.matchesWorktree ? '' : ' ⚠ ROZJAZD: odtwarzanie mierzy silnik zainstalowany'}\n`);
process.stdout.write(`Plan: ${tasks.length} zadań (limit ${maxTasks}), manifest ${manifest.id}, źródło ${manifest.source.sha.slice(0, 7)}\n`);
for (const t of tasks) process.stdout.write(`  ${t.id}  ${t.stats.files} plików / ${t.stats.lines} linii / ${t.stats.testFiles} testów, start ${t.startSha.slice(0, 7)}, analiza z ${t.analysisFrom}\n`);
if (!has('run')) { process.stdout.write('Tryb próbny: nic nie utworzono i model NIE został wywołany (dodaj --run --budget-usd N).\n'); process.exit(0); }

const budget = Number(opt('budget-usd'));
if (!(budget > 0)) die('--run wymaga --budget-usd (limit kosztu jest obowiązkowy)');
const base = resolve(opt('workdir', join(REPLAY_ROOT, `orch-${manifest.source.sha.slice(0, 7)}`)));
if (base === source || base.startsWith(`${source}/`)) die('katalog roboczy nie może leżeć w projekcie źródłowym');
const clone = join(base, 'clone');
mkdirSync(base, { recursive: true });
if (!existsSync(join(clone, '.git'))) {
  process.stdout.write(`Klonuję ${source} → ${clone} (tylko odczyt źródła)…\n`);
  execFileSync('git', ['clone', '--local', '--no-hardlinks', '--no-checkout', '-q', source, clone], { stdio: 'inherit' });
  git(clone, 'remote', 'remove', 'origin'); // bez zdalnego nie da się wypchnąć do źródła
}

// Nieśledzone okablowanie projektu (runtime.yml, symlinki agentów i kart) kopiujemy z dysku źródła: tak wygląda produkcja.
function wire(wt) {
  for (const dir of ['config', 'agents', 'knowledge', 'blocks', 'rules', 'skills']) {
    const from = join(source, '.claude', dir);
    if (!existsSync(from)) continue;
    mkdirSync(join(wt, '.claude', dir), { recursive: true });
    execFileSync('cp', ['-a', '--no-clobber', `${from}/.`, `${wt}/.claude/${dir}/`], { stdio: 'ignore' });
  }
  if (!existsSync(join(wt, 'node_modules'))) symlinkSync(join(source, 'node_modules'), join(wt, 'node_modules'));
}

function placeTaskArtifacts(wt, t) {
  const analysisDst = join(wt, t.analysisFile);
  if (!existsSync(analysisDst)) {
    mkdirSync(dirname(analysisDst), { recursive: true });
    writeFileSync(analysisDst, `${git(source, 'show', `${t.analysisFrom === 'start' ? t.startSha : t.endSha}:${t.analysisFile}`)}\n`);
  }
  const taskDst = join(wt, 'project-orchestration', 'tasks', basename(t.taskFile));
  if (!existsSync(taskDst)) {
    mkdirSync(dirname(taskDst), { recursive: true });
    // Zadanie zamknięte ma `status: done`; odtwarzamy je jako otwarte (inaczej komenda może uznać pracę za wykonaną).
    writeFileSync(taskDst, `${git(source, 'show', `${t.endSha}:${t.taskFile}`).replace(/^status:.*$/m, 'status: in-progress')}\n`);
  }
}

const ALLOWED = ['Read', 'Grep', 'Glob', 'Edit', 'Write', 'Task', 'Workflow', 'Bash(git:*)', 'Bash(pnpm:*)', 'Bash(npm:*)', 'Bash(npx:*)', 'Bash(node:*)',
  'Bash(ls:*)', 'Bash(mkdir:*)', 'Bash(cat:*)', 'Bash(grep:*)', 'Bash(sed:*)', 'Bash(wc:*)', 'Bash(echo:*)', 'Bash(test:*)'];
const results = [];
let spent = 0;
for (const t of tasks) {
  if (spent >= budget) { process.stdout.write(`⏹ budżet ${budget} USD wyczerpany\n`); break; }
  const wt = join(base, `wt-${t.id}`);
  const telemetryDir = join(base, `telemetry-${t.id}`);
  if (!existsSync(wt)) git(clone, 'worktree', 'add', '--detach', '-q', wt, t.startSha);
  wire(wt);
  placeTaskArtifacts(wt, t);
  mkdirSync(telemetryDir, { recursive: true });
  process.stdout.write(`▶ ${t.id}: /orchestrate w ${wt}\n`);
  const res = runClaude({ prompt: `/orchestrate ${t.id}`, cwd: wt, model: opt('driver-model', 'sonnet'), maxBudgetUsd: budget - spent,
    tools: ['default'], allowedTools: ALLOWED, permissionMode: 'acceptEdits', timeoutMs: 3 * 60 * 60 * 1000,
    env: { CLAUDE_TELEMETRY_DIR: telemetryDir } });
  spent += res.costUsd;
  const changed = [...new Set([
    ...git(wt, 'diff', '--name-only', t.startSha).split('\n'),
    ...git(wt, 'ls-files', '--others', '--exclude-standard', 'src').split('\n'),
  ].filter(Boolean))];
  const events = readdirSync(telemetryDir).filter((f) => /^\d{4}-\d{2}\.jsonl$/.test(f)).flatMap((f) => readEvents(join(telemetryDir, f)));
  const golden = compareToGolden(t.files.map((f) => f.path), changed);
  // Początek odpowiedzi agenta: przy przebiegu „ok", który nic nie zmienił, tylko on mówi, dlaczego (odmowa, brak uprawnień, brak analizy).
  const answer = typeof res.output === 'string' ? res.output.replace(/\s+/g, ' ').slice(0, 1200) : null;
  results.push({ taskId: t.id, costUsd: Math.round(res.costUsd * 10000) / 10000, durationMs: res.durationMs, turns: res.turns, ok: res.ok, error: res.error, answer,
    changedFiles: changed.length, golden, telemetry: summarizeEvents(events, t.id), worktree: wt, telemetryDir });
  process.stdout.write(`  ${t.id}: ${res.ok ? 'ok' : 'BŁĄD'} ${res.costUsd.toFixed(2)} USD, plików ${changed.length}, recall plików ${golden.files.recall}, testów ${golden.tests.recall}${res.error ? ` — ${res.error.slice(0, 300)}` : ''}\n`);
}

const result = buildResult({
  kind: 'orchestrate-replay', engine, corpus: { id: manifest.id, sha: manifest.source.sha, tasks: manifest.tasks.length, replayed: results.length },
  config: { tasks: tasks.map((t) => t.id), maxTasks, budgetUsd: budget, driverModel: opt('driver-model', 'sonnet'), permissionMode: 'acceptEdits' },
  // „ok" z CLI nie znaczy, że silnik ruszył: bez zdarzeń telemetrii i bez zmian w plikach to `not-started` (np. zablokowany zapis
  // znacznika `.claude/run-state/` w trybie nieinteraktywnym; powód w `answer`).
  runs: results.map((r) => ({ ...r, injected: null,
    score: { outcome: classifyReplay({ ok: r.ok, telemetryRuns: r.telemetry.runs, changedFiles: r.changedFiles }) } })),
  summary: { replayed: results.length, spentUsd: Math.round(spent * 10000) / 10000 },
});
const out = resolve(opt('out', join(REPO, 'tests', 'replay', 'results', `orchestrate-replay-${worktreeVersion}-${result.createdAt.replace(/[:.]/g, '-')}.json`)));
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, `${JSON.stringify(result, null, 2)}\n`);
process.stdout.write(`✔ ${out}\n  koszt łącznie ${result.cost.totalUsd} USD\n`);
