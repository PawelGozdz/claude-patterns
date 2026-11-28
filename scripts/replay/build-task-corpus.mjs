#!/usr/bin/env node
// scripts/replay/build-task-corpus.mjs — manifest zamkniętych zadań do odtwarzania /orchestrate (TASK-EVAL-003, część 2).
//
// Z historii gita projektu źródłowego (TYLKO ODCZYT: `git log`/`show`/`cat-file`) wybiera zadania, dla których znamy:
//   SHA startu      — rodzic pierwszego commita z ID zadania,
//   artefakt analizy — `analysis/<ID>.analysis.md`, który ISTNIEJE na SHA startu i ma `status: approved` (/orchestrate bez
//                      zatwierdzonej analizy odmawia startu, więc zadanie bez niej nie da się odtworzyć),
//   wynik wzorcowy  — pliki i liczba linii z commitów z ID zadania (diff wzorcowy) oraz zmienione pliki testów.
// Filtry trzymają koszt odtworzenia w ryzach: mała zmiana (2–12 plików w src/, 30–500 linii), co najmniej jeden test,
// 1–6 commitów, bez commitów scalających. Do repo trafia tylko manifest (ID, SHA, ścieżki, liczby), bez treści diffów i tytułów.
//
// Użycie: node scripts/replay/build-task-corpus.mjs [--source <katalog>] [--sha <sha>] [--seed <tekst>] [--count <n>] [--max-scan <n>] [--out <plik>]

import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';
import { sha1 } from '../lib/replay/corpus.mjs';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const argv = process.argv.slice(2);
const opt = (name, fallback) => { const i = argv.indexOf(`--${name}`); return i >= 0 ? argv[i + 1] : fallback; };
const source = resolve(opt('source', '/opt/projects/juz-ide-api-develop'));
const out = resolve(opt('out', join(REPO, 'tests', 'replay', 'tasks.manifest.json')));
const seed = opt('seed', 'eval-003');
const count = Number(opt('count', '12'));
const maxScan = Number(opt('max-scan', '200'));

const git = (...args) => execFileSync('git', ['-C', source, ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] }).trim();
const tryGit = (...args) => { try { return git(...args); } catch { return null; } };
const sha = opt('sha') || git('rev-parse', 'HEAD');

const LIMITS = { minFiles: 2, maxFiles: 20, minLines: 30, maxLines: 800, maxCommits: 6 };

// Indeks analiz po ID zadania: `<ID>.analysis.md` albo `<ID>-<slug z małej litery>.analysis.md` (ten sam ID nie może być
// przedrostkiem dłuższego ID, dlatego po `<ID>-` wymagamy małej litery).
const analysisIndex = new Map();
for (const p of git('ls-tree', '-r', '--name-only', sha, 'project-orchestration/analysis').split('\n')) {
  const m = /([^/]+?)(?:-[a-z][^/]*)?\.analysis\.md$/.exec(p);
  if (m && !analysisIndex.has(m[1])) analysisIndex.set(m[1], p);
}
const isTest = (p) => /(\.spec\.|\.test\.|\/__tests__\/|\.e2e-spec\.)/.test(p);

function frontmatter(text) {
  const m = /^---\n([\s\S]*?)\n---/.exec(text);
  try { return m ? parseYaml(m[1]) || {} : {}; } catch { return {}; }
}

function inspect(taskPath) {
  const fm = frontmatter(git('show', `${sha}:${taskPath}`));
  const id = String(fm.id || '').trim();
  if (!/^[A-Z][A-Z0-9-]+$/.test(id) || !['done', 'completed'].includes(String(fm.status).toLowerCase())) return { skip: 'status/id' };
  // Pole `analysis`/`analysis_ref` w zadaniu jest rzadkie; konwencja projektu to `analysis/<ID>.analysis.md`.
  const analysisRef = fm.analysis || fm.analysis_ref;
  const analysisFile = (typeof analysisRef === 'string' && /\.analysis\.md$/.test(analysisRef)
    ? analysisRef.replace(/^\.\//, '') : analysisIndex.get(id));
  if (!analysisFile) return { skip: 'brak artefaktu analizy' };
  const re = `(^|[^A-Za-z0-9-])${id}([^A-Za-z0-9-]|$)`;
  const log = tryGit('log', sha, '--no-merges', '-E', `--grep=${re}`, '--format=%H', '--reverse');
  const commits = log ? log.split('\n').filter(Boolean) : [];
  if (!commits.length || commits.length > LIMITS.maxCommits) return { skip: 'liczba commitów' };
  const startSha = tryGit('rev-parse', `${commits[0]}^`);
  if (!startSha) return { skip: 'brak rodzica' };
  // Analiza bywa commitowana razem z implementacją (na SHA startu jej jeszcze nie ma): wtedy bierzemy wersję z końcowego
  // commita i zapisujemy `analysisFrom: end`. Odtwarzanie wkłada ją do klona jako plik nieśledzony, jak w oryginalnym przebiegu.
  const endSha = commits[commits.length - 1];
  let analysisFrom = 'start';
  let analysisText = tryGit('show', `${startSha}:${analysisFile}`);
  if (!analysisText) { analysisFrom = 'end'; analysisText = tryGit('show', `${endSha}:${analysisFile}`); }
  if (!analysisText) return { skip: 'brak artefaktu analizy' };
  if (frontmatter(analysisText).status !== 'approved') return { skip: 'analiza nie jest approved' };
  const files = new Map();
  for (const c of commits) {
    for (const line of git('show', '--numstat', '--format=', c).split('\n').filter(Boolean)) {
      const [a, d, p] = line.split('\t');
      if (!p || !p.startsWith('src/') || a === '-') continue;
      const prev = files.get(p) || { added: 0, deleted: 0 };
      files.set(p, { added: prev.added + Number(a), deleted: prev.deleted + Number(d) });
    }
  }
  const list = [...files.entries()].map(([p, v]) => ({ path: p, ...v })).sort((x, y) => x.path.localeCompare(y.path));
  const lines = list.reduce((s, f) => s + f.added + f.deleted, 0);
  const tests = list.filter((f) => isTest(f.path));
  if (list.length < LIMITS.minFiles || list.length > LIMITS.maxFiles) return { skip: 'liczba plików' };
  if (lines < LIMITS.minLines || lines > LIMITS.maxLines) return { skip: 'liczba linii' };
  if (!tests.length) return { skip: 'brak testów' };
  return { task: { id, startSha, endSha, commits, taskFile: taskPath, analysisFile, analysisFrom, files: list,
    testFiles: tests.map((f) => f.path), stats: { files: list.length, lines, testFiles: tests.length } } };
}

const taskFiles = git('ls-tree', '-r', '--name-only', sha, 'project-orchestration/completed-tasks').split('\n').filter((p) => p.endsWith('.md'))
  .sort((a, b) => sha1(`${seed}:${a}`).localeCompare(sha1(`${seed}:${b}`)));
const tasks = [];
const usedCommits = new Set();
const skipped = {};
let scanned = 0;
for (const p of taskFiles) {
  if (tasks.length >= count || scanned >= maxScan) break;
  scanned++;
  const r = inspect(p);
  // Zadania ze wspólnym commitem to jedna praca policzona dwa razy (jeden commit niesie kilka ID).
  if (r.task && r.task.commits.some((c) => usedCommits.has(c))) { skipped['wspólne commity'] = (skipped['wspólne commity'] || 0) + 1; continue; }
  if (r.task) { tasks.push(r.task); r.task.commits.forEach((c) => usedCommits.add(c)); } else skipped[r.skip] = (skipped[r.skip] || 0) + 1;
}

const manifest = {
  schema: 'replay-task-corpus/v1', id: `orchestrate-tasks-${new Date().toISOString().slice(0, 10)}`,
  source: { repo: 'juz-ide-api', sha }, seed, limits: LIMITS, scanned, tasks,
};
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, `${JSON.stringify(manifest, null, 2)}\n`);
process.stdout.write(`✔ ${out}\n  zadań ${tasks.length} z ${scanned} przejrzanych; odrzucone: ${JSON.stringify(skipped)}\n`);
for (const t of tasks) process.stdout.write(`  ${t.id}  ${t.stats.files} plików, ${t.stats.lines} linii, ${t.stats.testFiles} testów, ${t.commits.length} commitów, start ${t.startSha.slice(0, 7)}\n`);
