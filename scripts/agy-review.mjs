#!/usr/bin/env node
// Recenzja fazy przez Antigravity CLI (`agy`), tylko do odczytu (TASK-MULTI-AGENT-002). `agy` doradza, werdykt wydaje Claude.
//
//   node scripts/agy-review.mjs --project <dir> --phase diff|analysis [--base <sha>] --file <ścieżka>…
//        [--context <ścieżka>]… [--tier auto|light|medium|heavy] [--model <m>] [--timeout-s <n>] [--wait-s <n>]
//
// Model: `--model`, inaczej `config/model-tiers.json` wg poziomu; `auto` (domyślnie) dobiera poziom z plików i diffu.
// W sesji herdr recenzja biegnie w zakładce `agy-review`, nie w terminalu orkiestratora.
//
// To samo polecenie powtarza się, dopóki `status` = `running`: pierwsze uruchamia proces w tle, każde kolejne czeka
// na niego najwyżej `--wait-s` sekund (żadne pojedyncze wywołanie nie wisi tyle, ile trwa recenzja).
// Wynik (stdout, jeden JSON): status reviewed|skipped|running, reason, provider, model, findings[], summary, usage.
// Brak programu, brak logowania, limit, czas, zły JSON = `skipped` i kod 0. Kod 1 tylko przy błędzie użycia.
//
// `agy` widzi migawkę w katalogu tymczasowym: śledzone pliki z HEAD (`git archive`), na to bieżące wersje
// zmienionych, bez plików z sekretami i bez dowiązań. Skrypt nie zależy od reszty repozytorium (przenośny).

import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SELF = fileURLToPath(import.meta.url);
const DEFAULT_MODEL = 'gemini-4-neon-high';
const DEFAULT_TIMEOUT_S = 540;
const DEFAULT_WAIT_S = 100;
const INLINE_DIFF_LIMIT = 90_000; // jeden argument polecenia na Linuksie ma limit 128 KiB
const MAX_FINDINGS = 12;
const OUTPUT_LIMIT = 4_000_000;
const SECRET = /^(\.env.*|\.npmrc|\.pgpass|\.netrc|credentials(\.json)?|id_(rsa|ed25519|ecdsa).*|.*\.(pem|key|p12|pfx))$/i;

const TIERS_FILE = path.join(path.dirname(SELF), '..', 'config', 'model-tiers.json');
const tierModels = () => { try { return JSON.parse(fs.readFileSync(TIERS_FILE, 'utf8')).agy ?? {}; } catch { return {}; } };
const SENSITIVE = /auth|security|gdpr|privacy|payment|migration/i;
const TEST_FILE = /(\.|-)(spec|test)\.[a-z]+$|(^|\/)(__tests__|tests?)\//i;

/** Poziom przy `auto`. Reguła jawna i zapisywana z wynikiem, żeby telemetria mogła ją potem ocenić. */
function pickTier(files, diff) {
  if (files.some((f) => SENSITIVE.test(f))) return ['heavy', 'wrażliwe ścieżki'];
  if (files.length > 15 || diff.length > 60_000) return ['heavy', 'duża zmiana'];
  if (files.length && files.every((f) => TEST_FILE.test(f))) return ['light', 'same testy'];
  if (files.length <= 2 && diff.length < 4_000) return ['light', 'mała zmiana'];
  return ['medium', 'domyślny'];
}

const sha = (s) => createHash('sha256').update(s).digest('hex').slice(0, 20);
const isSecret = (rel) => rel.split('/').some((part) => SECRET.test(part));

function usageError(msg) {
  process.stderr.write(`agy-review: ${msg}\n`);
  process.exit(1);
}

function parseArgs(argv) {
  const out = { project: null, phase: 'diff', base: null, files: [], context: [], model: null, tier: 'auto', timeoutS: DEFAULT_TIMEOUT_S, waitS: DEFAULT_WAIT_S };
  const keys = { '--project': 'project', '--phase': 'phase', '--base': 'base', '--model': 'model', '--tier': 'tier', '--timeout-s': 'timeoutS', '--wait-s': 'waitS' };
  for (let i = 0; i < argv.length; i += 2) {
    const [flag, value] = [argv[i], argv[i + 1]];
    if (value === undefined) usageError(`${flag} bez wartości`);
    if (flag === '--file') out.files.push(value);
    else if (flag === '--context') out.context.push(value);
    else if (keys[flag]) out[keys[flag]] = value;
    else usageError(`nieznana opcja ${flag}`);
  }
  if (!out.project) usageError('brak --project');
  if (!['auto', 'light', 'medium', 'heavy'].includes(out.tier)) usageError('--tier: auto, light, medium albo heavy');
  if (!['diff', 'analysis'].includes(out.phase)) usageError('--phase: diff albo analysis');
  for (const k of ['timeoutS', 'waitS']) {
    out[k] = Number(out[k]);
    if (!(out[k] > 0)) usageError(`${k}: liczba sekund > 0`);
  }
  if (out.base && !/^[0-9a-f]{7,64}$/.test(out.base)) usageError('--base: oczekiwany SHA');
  return out;
}

const git = (project, args) => execFileSync('git', ['--literal-pathspecs', '-C', project, ...args], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
const gitLines = (project, args) => git(project, args).split('\0').filter(Boolean);

/** Ścieżka względem korzenia projektu albo null: poza projektem, sekret, ignorowana. */
function safeRel(project, file) {
  const rel = path.relative(project, path.resolve(project, file)).split(path.sep).join('/');
  if (!rel || rel === '..' || rel.startsWith('../') || isSecret(rel)) return null;
  try {
    execFileSync('git', ['-C', project, 'check-ignore', '-q', '--', rel], { stdio: 'ignore' });
    return null;
  } catch {
    return rel;
  }
}

function diffOf(project, base, files) {
  if (!files.length) return '';
  const inIndex = new Set(gitLines(project, ['ls-files', '-z', '--', ...files]));
  const known = files.filter((f) => inIndex.has(f) || !fs.existsSync(path.join(project, f)));
  const parts = known.length ? [git(project, ['diff', '--no-color', '--no-ext-diff', '--no-renames', base, '--', ...known])] : [];
  for (const f of files.filter((x) => !known.includes(x))) {
    if (!fs.lstatSync(path.join(project, f)).isFile()) continue;
    const body = fs.readFileSync(path.join(project, f), 'utf8');
    parts.push(`--- /dev/null\n+++ b/${f} (nowy plik)\n${body.split('\n').map((l) => `+${l}`).join('\n')}\n`);
  }
  return parts.join('');
}

/** Pliki, których bieżąca wersja ma trafić do migawki: zmienione śledzone plus wskazane jawnie. */
function overlayOf(project, listed) {
  const changed = gitLines(project, ['diff', '--name-only', '--no-renames', '-z', 'HEAD']).map((f) => safeRel(project, f)).filter(Boolean);
  return [...new Set([...changed, ...listed])];
}

function scrub(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isSymbolicLink() || SECRET.test(entry.name)) fs.rmSync(full, { recursive: true, force: true });
    else if (entry.isDirectory()) scrub(full);
  }
}

function buildSnapshot(project, overlay, dir) {
  fs.mkdirSync(dir, { recursive: true });
  const tar = `${dir}.tar`;
  git(project, ['archive', '--format=tar', '-o', tar, 'HEAD']);
  execFileSync('tar', ['-xf', tar, '-C', dir]);
  fs.rmSync(tar);
  scrub(dir);
  for (const rel of overlay) {
    const from = path.join(project, rel);
    const to = path.join(dir, rel);
    const stat = fs.lstatSync(from, { throwIfNoEntry: false });
    if (!stat) fs.rmSync(to, { force: true });
    // realpath: katalog-dowiązanie w drzewie roboczym nie może wciągnąć pliku spoza projektu
    else if (stat.isFile() && fs.realpathSync(from) === from) {
      fs.mkdirSync(path.dirname(to), { recursive: true });
      fs.copyFileSync(from, to);
    }
  }
}

function buildPrompt(job, snapshot) {
  const list = (rels) => rels.map((r) => `- ${path.join(snapshot, r)}`).join('\n');
  const inline = Buffer.byteLength(job.diff) <= INLINE_DIFF_LIMIT;
  const what = job.phase === 'analysis'
    ? 'Oceniasz PLAN (artefakt analizy) przed jego zatwierdzeniem. Szukaj błędnych przesłanek o kodzie, pominiętych miejsc, sprzeczności i ryzyk, których plan nie adresuje.'
    : 'Oceniasz ZMIANĘ w kodzie (diff jednej fazy). Szukaj błędów, regresji, naruszeń kontraktów i przypadków brzegowych. Pomiń styl.';
  return [
    'Jesteś recenzentem. Tylko czytasz: niczego nie zapisuj i nie uruchamiaj poleceń.',
    what,
    `Katalog roboczy to migawka repozytorium: ${snapshot}. Nie możesz listować katalogów; czytaj pliki po dokładnych ścieżkach.`,
    job.files.length ? `Pliki objęte oceną:\n${list(job.files)}` : '',
    job.context.length ? `Pliki kontekstu:\n${list(job.context)}` : '',
    inline ? `DIFF:\n${job.diff}` : `DIFF przeczytaj z pliku ${path.join(snapshot, '_review', 'diff.patch')}`,
    `Odpowiedz WYŁĄCZNIE obiektem JSON, bez znaczników markdown: {"findings":[{"file":"ścieżka względna","line":1,"severity":"high|medium|low","claim":"co jest źle","evidence":"na czym to opierasz"}],"summary":"jedno zdanie"}. Najwyżej ${MAX_FINDINGS} zarzutów, tylko takie, które da się sprawdzić w kodzie. Brak zarzutów = pusta lista.`,
  ].filter(Boolean).join('\n\n');
}

function parseReview(response) {
  const text = String(response ?? '');
  const [from, to] = [text.indexOf('{'), text.lastIndexOf('}')];
  if (from === -1 || to < from) return null;
  try {
    const parsed = JSON.parse(text.slice(from, to + 1));
    if (!Array.isArray(parsed.findings)) return null;
    const cut = (v, n) => String(v ?? '').slice(0, n);
    const findings = parsed.findings.filter((f) => f && f.claim).slice(0, MAX_FINDINGS).map((f, i) => ({
      n: i + 1, file: cut(f.file, 300), line: Number.isInteger(f.line) ? f.line : null,
      severity: cut(f.severity, 10), claim: cut(f.claim, 600), evidence: cut(f.evidence, 600),
    }));
    return { findings, summary: cut(parsed.summary, 600) };
  } catch {
    return null;
  }
}

const result = (job, fields) => ({ status: 'skipped', reason: null, provider: 'agy', model: job.model, tier: job.resolvedTier ?? null, tierReason: job.tierReason ?? null, findings: [], summary: '', usage: null, durationSeconds: null, ...fields });

function classify(text) {
  if (/quota|rate.?limit|RESOURCE_EXHAUSTED|\b429\b|usage limit/i.test(text)) return 'limit';
  if (/not (logged|signed) in|log ?in|sign ?in|unauthenticated|unauthorized|\b401\b|credential/i.test(text)) return 'auth';
  return 'error';
}

function runAgy(job, snapshot) {
  return new Promise((done) => {
    const argv = ['-p', buildPrompt(job, snapshot), '--mode', 'plan', '--sandbox', '--no-server', '--settings', '{"toolPermission":"request-review"}', '--output-format', 'json', '--model', job.model];
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    const started = Date.now();
    const child = spawn(process.env.AGY_BIN || 'agy', argv, { cwd: snapshot, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
    const killGroup = () => { try { process.kill(-child.pid, 'SIGKILL'); } catch { /* proces już nie istnieje */ } };
    const timer = setTimeout(() => { timedOut = true; killGroup(); }, job.timeoutS * 1000);
    child.stdout.on('data', (d) => { if (stdout.length < OUTPUT_LIMIT) stdout += d; });
    child.stderr.on('data', (d) => { stderr = (stderr + d).slice(-4000); });
    child.on('error', (e) => {
      clearTimeout(timer);
      done(result(job, { reason: e.code === 'ENOENT' ? 'no-binary' : 'error', summary: e.message.slice(0, 300) }));
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      const durationSeconds = Math.round((Date.now() - started) / 1000);
      const fail = (reason, detail = '') => done(result(job, { reason, durationSeconds, summary: detail.slice(0, 300) }));
      if (timedOut) return fail('timeout');
      let out = null;
      try { out = JSON.parse(stdout.slice(stdout.indexOf('{'))); } catch { /* brak JSON obsłużony niżej */ }
      if (code !== 0 || !out || out.status !== 'SUCCESS') {
        const detail = `${out?.error ?? out?.response ?? ''} ${stderr}`.trim() || stdout.trim();
        return fail(code === 0 && !out ? 'bad-json' : classify(detail), detail);
      }
      // Odmowa zgody na narzędzie w `-p` daje SUCCESS i pustą odpowiedź.
      if (!String(out.response ?? '').trim()) return fail('empty', stderr);
      const review = parseReview(out.response);
      if (!review) return fail('bad-json', String(out.response));
      return done(result(job, { status: 'reviewed', durationSeconds, usage: out.usage ?? null, ...review }));
    });
  });
}

const writeJson = (file, value) => {
  fs.writeFileSync(`${file}.tmp`, JSON.stringify(value));
  fs.renameSync(`${file}.tmp`, file);
};
const readJson = (file) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; } };

/** ID taska z nazwy artefaktu analizy, inaczej z gałęzi. null = nie da się ustalić. */
function taskOf(project, files) {
  const artifact = files.map((f) => path.basename(f)).find((f) => f.endsWith('.analysis.md'));
  if (artifact) return artifact.slice(0, -'.analysis.md'.length);
  try {
    return git(project, ['branch', '--show-current']).match(/[A-Z][A-Z0-9]*(?:-[A-Z0-9]+)*-\d+/)?.[0] ?? null;
  } catch {
    return null;
  }
}

/** Trwały ślad każdego uruchomienia `agy`, niezależny od tego, czy orkiestrator zapisze telemetrię. */
function logReview(job, out) {
  const file = process.env.AGY_REVIEW_LOG || path.join(os.homedir(), '.claude', 'metrics', 'agy-review.jsonl');
  const { status, reason, provider, model, tier, tierReason, durationSeconds, usage } = out;
  const entry = {
    ts: new Date().toISOString(), project: job.project, task: job.task, phase: job.phase, files: job.files.length,
    provider, model, tier, tierReason, status, reason, durationSeconds, findings: out.findings.length,
    tokensIn: usage?.input_tokens ?? null, tokensOut: usage?.output_tokens ?? null, tokensTotal: usage?.total_tokens ?? null,
  };
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.appendFileSync(file, `${JSON.stringify(entry)}\n`);
  } catch (e) {
    process.stdout.write(`agy-review: nie zapisano logu (${e.message})\n`);
  }
}

async function worker(dir) {
  const job = readJson(path.join(dir, 'job.json'));
  const snapshot = path.join(dir, 'snapshot');
  let out;
  writeJson(path.join(dir, 'pid.json'), { pid: process.pid });
  process.stdout.write(`agy-review: ${job.phase}, ${job.files.length} plików, ${job.model} (${job.resolvedTier ?? 'model jawny'}: ${job.tierReason ?? '-'})\n`);
  try {
    buildSnapshot(job.project, job.overlay, snapshot);
    if (Buffer.byteLength(job.diff) > INLINE_DIFF_LIMIT) {
      fs.mkdirSync(path.join(snapshot, '_review'), { recursive: true });
      fs.writeFileSync(path.join(snapshot, '_review', 'diff.patch'), job.diff);
    }
    out = await runAgy(job, snapshot);
  } catch (e) {
    out = result(job, { reason: 'error', summary: String(e.message).slice(0, 300) });
  }
  fs.rmSync(snapshot, { recursive: true, force: true });
  fs.rmSync(path.join(dir, 'job.json'), { force: true }); // niesie diff
  writeJson(path.join(dir, 'result.json'), out);
  logReview(job, out);
  process.stdout.write([`agy-review: ${out.status}${out.reason ? ` (${out.reason})` : ''}, ${out.durationSeconds ?? '?'} s, tokeny ${JSON.stringify(out.usage)}`,
    ...out.findings.map((f) => `${f.n}. [${f.severity}] ${f.file}:${f.line ?? '?'} ${f.claim}`), ''].join('\n'));
}

const herdr = (...args) => execFileSync('herdr', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 15_000 });
const shellQuote = (s) => `'${String(s).replace(/'/g, `'\\''`)}'`;

/** Panel `agy-review` w osobnej zakładce tego samego space (istniejący jest używany ponownie). null = nie ma herdr albo się nie udało. */
function herdrPane(cwd) {
  const own = process.env.HERDR_PANE_ID;
  if (process.env.HERDR_ENV !== '1' || !own) return null;
  try {
    const { panes } = JSON.parse(herdr('pane', 'list')).result;
    const self = panes.find((p) => p.pane_id === own);
    if (!self) return null;
    // Panel w zakładce orkiestratora się nie liczy: zabierałby mu szerokość.
    const reused = panes.find((p) => p.label === 'agy-review' && p.workspace_id === self.workspace_id && p.tab_id !== self.tab_id);
    if (reused) return reused.pane_id;
    const created = JSON.parse(herdr('tab', 'create', '--workspace', self.workspace_id, '--label', 'agy-review', '--cwd', cwd, '--no-focus'));
    const pane = created.result.root_pane.pane_id;
    herdr('pane', 'rename', pane, 'agy-review');
    return pane;
  } catch {
    return null;
  }
}

/** Uruchamia workera w panelu herdr, a bez herdr w tle. */
function launch(dir, project) {
  const pane = herdrPane(project);
  if (pane) {
    const env = process.env.AGY_BIN ? `AGY_BIN=${shellQuote(process.env.AGY_BIN)} ` : '';
    try {
      herdr('pane', 'run', pane, `${env}${[process.execPath, SELF, '__worker', dir].map(shellQuote).join(' ')}`);
      return pane;
    } catch { /* spadamy do procesu w tle */ }
  }
  const child = spawn(process.execPath, [SELF, '__worker', dir], { detached: true, stdio: 'ignore' });
  writeJson(path.join(dir, 'pid.json'), { pid: child.pid });
  child.unref();
  return null;
}

const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };

async function main(argv) {
  const args = parseArgs(argv);
  const print = (value) => process.stdout.write(`${JSON.stringify(value)}\n`);
  let job;
  try {
    const project = fs.realpathSync(path.resolve(args.project));
    const top = fs.realpathSync(git(project, ['rev-parse', '--show-toplevel']).trim());
    if (top !== project) return print(result(args, { reason: 'error', summary: `--project ma być korzeniem repozytorium (${top})` }));
    const rels = (list) => [...new Set(list.map((f) => safeRel(project, f)).filter(Boolean))];
    const [files, context] = [rels(args.files), rels(args.context)];
    const diff = diffOf(project, args.base ?? 'HEAD', files);
    if (!diff.trim()) return print(result(args, { reason: 'no-diff' }));
    job = {
      project, task: taskOf(project, files), phase: args.phase, files: files.filter((f) => fs.existsSync(path.join(project, f))), context, diff,
      overlay: overlayOf(project, [...files, ...context]), timeoutS: args.timeoutS,
    };
    const [tier, why] = args.tier === 'auto' ? pickTier(files, diff) : [args.tier, 'z konfiguracji'];
    Object.assign(job, args.model
      ? { model: args.model, resolvedTier: null, tierReason: null }
      : { model: tierModels()[tier] ?? DEFAULT_MODEL, resolvedTier: tier, tierReason: why });
  } catch (e) {
    return print(result(args, { reason: 'error', summary: String(e.message).slice(0, 300) }));
  }

  // Klucz z treści: ta sama zmiana (ponowna weryfikacja, wznowienie) nie płaci za drugą recenzję.
  const contextText = job.context.map((f) => { try { return fs.readFileSync(path.join(job.project, f), 'utf8'); } catch { return ''; } });
  const key = sha(JSON.stringify([job.project, job.phase, job.model, job.files, job.context, job.diff, contextText]));
  const root = path.join(os.tmpdir(), `agy-review-${process.getuid?.() ?? 'user'}`);
  const dir = path.join(root, key);
  const resultFile = path.join(dir, 'result.json');
  fs.mkdirSync(root, { recursive: true, mode: 0o700 });

  if (!fs.existsSync(resultFile)) {
    let fresh = false;
    try { fs.mkdirSync(dir); fresh = true; } catch (e) { if (e.code !== 'EEXIST') throw e; }
    if (fresh) {
      writeJson(path.join(dir, 'job.json'), job);
      const pane = launch(dir, job.project);
      writeJson(path.join(dir, 'pane.json'), { pane, at: Date.now() });
    }
  }

  const deadline = Date.now() + args.waitS * 1000;
  for (;;) {
    const done = readJson(resultFile);
    if (done) {
      // Pominięcie nie zostaje w pamięci: następne żądanie próbuje od nowa.
      if (done.status !== 'reviewed') fs.rmSync(dir, { recursive: true, force: true });
      return print(done);
    }
    const pid = readJson(path.join(dir, 'pid.json'))?.pid;
    const at = readJson(path.join(dir, 'pane.json'))?.at;
    const neverStarted = !pid && at && Date.now() - at > 60_000;
    if (((pid && !alive(pid)) || neverStarted) && !fs.existsSync(resultFile)) {
      fs.rmSync(dir, { recursive: true, force: true });
      return print(result(job, { reason: 'error', summary: 'proces recenzji zniknął bez wyniku' }));
    }
    if (Date.now() >= deadline) return print(result(job, { status: 'running' }));
    await new Promise((r) => setTimeout(r, 200));
  }
}

const argv = process.argv.slice(2);
if (argv[0] === '__worker') await worker(argv[1]);
else await main(argv);
