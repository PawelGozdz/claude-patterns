#!/usr/bin/env node
/**
 * Stop + SessionEnd hook: session-usage-log — koszt sesji INTERAKTYWNYCH jako osobny proces `session` (TASK-COST-CONTEXT-001, K6).
 *
 * Do tej pory telemetria znała koszt tylko kroków orkiestracji; sesje interaktywne to ok. 39% rachunku i nie było ich
 * w żadnym raporcie. Hook zapisuje WYŁĄCZNIE liczniki z `usage` (tokensIn/Out, cacheRead/Write), model i costUsd —
 * nigdy treść, ścieżki ani session_id (runId to skrót id sesji).
 *
 *  - Stop (co turę, w tle): czyta tylko bajty dopisane do transkryptu od ostatniego razu (hooks/lib/session-usage.js)
 *    i odkłada sumy w telemetry/sessions/usage/<skrót>.json. Żadnego czytania całego transkryptu.
 *  - SessionEnd: dociąga ostatni przyrost i zapisuje zdarzenie `step.end` (process=session) z różnicą względem
 *    poprzedniego zapisu — wznowiona sesja nie liczy się podwójnie. Stop robi to samo nie częściej niż co godzinę
 *    (SESSION_USAGE_FLUSH_MS), bo długie sesje tmux często nie dostają SessionEnd. Suma zdarzeń o tym samym runId = koszt sesji.
 *  - Stan jest chroniony blokadą pliku (Stop i SessionEnd biegną asynchronicznie).
 *
 * costUsd: z lokalnego cennika (scripts/workflow-metrics-lib.mjs, ten sam co dla kroków orkiestracji); model spoza
 * cennika = costUsd null, nie zgadnięta liczba.
 *
 * Kontrakt hooków: przepisz stdin na stdout, ZAWSZE exit 0, nigdy nie blokuj. Subagenci pomijani (ich koszt liczy
 * subagent-stop-cost-log i collector).
 */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { readStdinJsonWithRaw, isSubagent } = require('./lib/utils');
const usage = require('./lib/session-usage');
const { sessionTaskRef } = require('./lib/session-task-ref');

const HARD_TIMEOUT_MS = 4000;
const SAFE_PROJECT = /^[A-Za-z0-9._-]{1,80}$/;

function repoRoot() {
  return path.resolve(path.dirname(fs.realpathSync(__filename)), '..');
}

// Przy CLAUDE_TELEMETRY_DIR (testy) stan ląduje obok zdarzeń w katalogu tymczasowym, nigdy w repo.
function stateDir() {
  const base = process.env.CLAUDE_TELEMETRY_DIR ? path.join(process.env.CLAUDE_TELEMETRY_DIR, 'sessions') : path.join(repoRoot(), 'telemetry', 'sessions');
  return path.join(base, 'usage');
}

const sessionKey = (id) => crypto.createHash('sha256').update(String(id)).digest('hex').slice(0, 12);

function loadState(file) {
  try {
    const s = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (s && typeof s.offset === 'number' && s.models && s.flushed) return s;
  } catch { /* brak albo zepsuty plik = nowy stan */ }
  return usage.emptyState();
}

function saveState(file, state) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + '.' + process.pid + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(state));
  fs.renameSync(tmp, file);
}

async function emit(delta, key, cwd) {
  const libDir = path.join(repoRoot(), 'scripts');
  const events = await import(pathToFileURL(path.join(libDir, 'lib', 'telemetry-events.mjs')).href);
  const metrics = await import(pathToFileURL(path.join(libDir, 'workflow-metrics-lib.mjs')).href);
  const prices = metrics.loadPrices({ defaultPricesPath: path.join(libDir, 'workflow-metrics-prices.default.json') });

  const total = { in: 0, out: 0, cw: 0, cr: 0 };
  let cost = 0;
  let priced = true;
  let dominant = null;
  let dominantOut = -1;
  for (const [model, d] of Object.entries(delta.models)) {
    total.in += d.in; total.out += d.out; total.cw += d.cw; total.cr += d.cr;
    const c = metrics.estimateCostUsd({ inputTokens: d.in, outputTokens: d.out, cacheWriteTokens: d.cw, cacheReadTokens: d.cr }, model, prices);
    if (c === null) priced = false; else cost += c;
    if (d.out > dominantOut) { dominantOut = d.out; dominant = model; }
  }
  let project = events.projectName(cwd);
  if (!SAFE_PROJECT.test(project)) project = 'unknown';
  // TASK-OBS-020: zadanie z gałęzi albo z otwartego przebiegu; nie do ustalenia = pole pominięte.
  const taskRef = sessionTaskRef(cwd);
  const res = events.appendEvent({
    kind: 'step.end', process: 'session', project, runId: `session-${key}`,
    ...(taskRef ? { taskRef } : {}),
    step: { id: 'session', role: 'session', model: dominant },
    outcome: 'ok',
    m: { tokensIn: total.in, tokensOut: total.out, cacheRead: total.cr, cacheWrite: total.cw, costUsd: priced ? +cost.toFixed(6) : null },
  });
  return res.ok;
}

// Blokada pliku stanu: Stop i SessionEnd są asynchroniczne i mogą biec naraz; bez niej późniejszy zapis Stop nadpisałby
// stan sprzed `markFlushed` i wznowiona sesja policzyłaby różnicę drugi raz. Nie udało się w ~2 s (lub błąd inny niż
// zajęty plik) = działamy bez blokady jak dotąd: hook nie może blokować ani czekać dłużej niż limit twardy.
async function withLock(file, fn) {
  const lock = file + '.lock';
  fs.mkdirSync(path.dirname(file), { recursive: true });
  let fd = null;
  for (let i = 0; i < 40 && fd === null; i++) {
    try {
      fd = fs.openSync(lock, 'wx');
    } catch (err) {
      if (err.code !== 'EEXIST') break;
      try { if (Date.now() - fs.statSync(lock).mtimeMs > 10000) fs.unlinkSync(lock); } catch { /* zwolniony w międzyczasie */ }
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  }
  try {
    return await fn();
  } finally {
    if (fd !== null) {
      try { fs.closeSync(fd); } catch { /* ignore */ }
      try { fs.unlinkSync(lock); } catch { /* ignore */ }
    }
  }
}

// Sesje tmux trwają tygodniami i często nie dostają SessionEnd, więc Stop też zapisuje różnicę, ale nie częściej niż co
// godzinę. Zdarzenia mają osobne id, a każde niesie tylko przyrost od poprzedniego (suma po runId = koszt sesji).
const FLUSH_INTERVAL_MS = Number(process.env.SESSION_USAGE_FLUSH_MS) > 0 ? Number(process.env.SESSION_USAGE_FLUSH_MS) : 60 * 60 * 1000;

async function flush(state, sid, cwd) {
  const delta = usage.takeDelta(state);
  if (!Object.keys(delta.models).length) return;
  if (await emit(delta, sessionKey(sid), cwd)) {
    usage.markFlushed(state);
    state.lastEmitTs = Date.now();
  }
}

async function work(input) {
  const transcript = input && input.transcript_path;
  const sid = input && input.session_id;
  if (!transcript || !sid || process.env.SESSION_USAGE_TELEMETRY === 'off') return;
  const file = path.join(stateDir(), `${sessionKey(sid)}.json`);
  await withLock(file, async () => {
    const state = loadState(file);
    // Stop dostaje cały przyrost od razu (limit 8 MB na odczyt, reszta przy następnym); SessionEnd dopina do końca.
    const isEnd = input.hook_event_name === 'SessionEnd';
    for (let i = 0; i < (isEnd ? 8 : 1); i++) {
      const r = usage.readIncrement(transcript, state);
      if (!r.more) break;
    }
    // pierwszy odczyt: odliczanie interwału od początku sesji, nie od 1970 (inaczej pierwszy Stop od razu zapisałby zdarzenie)
    if (typeof state.lastEmitTs !== 'number') state.lastEmitTs = state.firstTs !== null ? state.firstTs : Date.now();
    if (isEnd || Date.now() - state.lastEmitTs >= FLUSH_INTERVAL_MS) await flush(state, sid, input.cwd);
    saveState(file, state);
  });
}

async function main() {
  const { raw, parsed: input } = await readStdinJsonWithRaw();
  const timer = setTimeout(() => { process.stdout.write(raw); process.exit(0); }, HARD_TIMEOUT_MS);
  try {
    if (!isSubagent(input)) await work(input);
  } catch (err) {
    console.error('[session-usage-log]', err && err.message ? err.message : err);
  }
  clearTimeout(timer);
  process.stdout.write(raw);
  process.exit(0);
}

main();
