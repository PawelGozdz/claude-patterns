#!/usr/bin/env node
/**
 * tests/flow-evals/session-usage/run.js — eval L1 hooka session-usage-log (TASK-COST-CONTEXT-001, K6).
 *
 * Zero LLM. Hook odpalany jako proces (tak jak robi to Claude Code) na syntetycznym transkrypcie, z CLAUDE_TELEMETRY_DIR
 * i HOME w katalogu tymczasowym — nic nie ląduje w telemetry/ repo ani w ~/.claude/metrics.
 *
 * Sprawdza: exit 0 zawsze; ostatnia linia per message.id (streaming); przyrost przez offset (niedopisana linia czeka);
 * jedno zdarzenie przy SessionEnd, różnica przy wznowieniu, brak zdarzenia bez nowych danych; zdarzenie ma same liczniki
 * (żadnej treści, ścieżki ani session_id); subagent pominięty; zepsuty transkrypt nie psuje hooka.
 *
 * Uruchom: node tests/flow-evals/session-usage/run.js
 */

const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawnSync } = require('child_process');

const REPO = path.resolve(__dirname, '..', '..', '..');
const HOOK = path.join(REPO, 'hooks', 'session-usage-log.js');
const SECRET = 'TAJNA-TRESC-PROMPTU-123';

function setup() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'session-usage-eval-'));
  return { dir, tel: path.join(dir, 'tel'), home: path.join(dir, 'home'), transcript: path.join(dir, 't.jsonl') };
}

function line(id, model, usage, extra = {}) {
  // bieżący czas: interwał zapisu przy Stop liczy się od początku sesji, więc stała data uzależniałaby testy od zegara
  return JSON.stringify({ type: 'assistant', timestamp: new Date().toISOString(), message: { id, model, content: [{ type: 'text', text: SECRET }], usage, ...extra } }) + '\n';
}
const u = (i, o, cw, cr) => ({ input_tokens: i, output_tokens: o, cache_creation_input_tokens: cw, cache_read_input_tokens: cr });

function runHook(env, payload) {
  const r = spawnSync('node', [HOOK], {
    input: JSON.stringify(payload), encoding: 'utf8',
    env: { ...process.env, CLAUDE_TELEMETRY_DIR: env.tel, HOME: env.home },
  });
  return r;
}

function events(env) {
  if (!fs.existsSync(env.tel)) return [];
  return fs.readdirSync(env.tel).filter((f) => f.endsWith('.jsonl')).flatMap((f) => fs.readFileSync(path.join(env.tel, f), 'utf8').split('\n').filter(Boolean).map(JSON.parse));
}

const payload = (env, name, extra = {}) => ({ hook_event_name: name, session_id: 'sess-1', transcript_path: env.transcript, cwd: '/opt/projects/demo-proj', ...extra });

const cases = [
  {
    name: 'streaming-last-line-per-id-and-offset-increment',
    run() {
      const e = setup();
      try {
        fs.writeFileSync(e.transcript, line('m1', 'claude-sonnet-5-5', u(1, 10, 100, 1000)) + line('m1', 'claude-sonnet-5-5', u(1, 50, 100, 1000)) + line('m2', 'claude-sonnet-5-5', u(2, 20, 0, 2000)));
        // niedopisana linia na końcu: nie może wejść do sum, dopóki nie dostanie '\n'
        fs.appendFileSync(e.transcript, line('m3', 'claude-sonnet-5-5', u(5, 5, 5, 5)).slice(0, 60));
        let r = runHook(e, payload(e, 'Stop'));
        if (r.status !== 0) return 'Stop exit ' + r.status;
        fs.appendFileSync(e.transcript, line('m3', 'claude-sonnet-5-5', u(5, 5, 5, 5)).slice(60));
        r = runHook(e, payload(e, 'SessionEnd'));
        if (r.status !== 0) return 'SessionEnd exit ' + r.status;
        const ev = events(e);
        if (ev.length !== 1) return 'oczekiwano 1 zdarzenia, jest ' + ev.length;
        const m = ev[0].m;
        // m1 (ostatnia linia): out 50; m2: out 20; m3: out 5
        if (m.tokensIn !== 8 || m.tokensOut !== 75 || m.cacheWrite !== 105 || m.cacheRead !== 3005) return 'liczniki: ' + JSON.stringify(m);
        if (ev[0].process !== 'session' || ev[0].step.role !== 'session' || ev[0].step.model !== 'claude-sonnet-5-5') return 'kształt: ' + JSON.stringify(ev[0]);
        return null;
      } finally { fs.rmSync(e.dir, { recursive: true, force: true }); }
    },
  },
  {
    name: 'event-has-counters-only-no-content-no-session-id',
    run() {
      const e = setup();
      try {
        fs.writeFileSync(e.transcript, line('m1', 'claude-opus-5-5', u(1, 2, 3, 4)));
        runHook(e, payload(e, 'SessionEnd'));
        const raw = fs.readdirSync(e.tel).filter((f) => f.endsWith('.jsonl')).map((f) => fs.readFileSync(path.join(e.tel, f), 'utf8')).join('');
        if (raw.includes(SECRET)) return 'treść wiadomości w zdarzeniu';
        if (raw.includes('sess-1') || raw.includes(e.transcript) || raw.includes('/opt/projects/demo-proj')) return 'session_id, ścieżka transkryptu albo cwd w zdarzeniu';
        if (!/"project":"demo-proj"/.test(raw)) return 'project = basename cwd';
        return null;
      } finally { fs.rmSync(e.dir, { recursive: true, force: true }); }
    },
  },
  {
    name: 'resume-emits-only-the-delta-and-no-data-no-event',
    run() {
      const e = setup();
      try {
        fs.writeFileSync(e.transcript, line('m1', 'claude-sonnet-5-5', u(1, 10, 0, 0)));
        runHook(e, payload(e, 'SessionEnd'));
        runHook(e, payload(e, 'SessionEnd')); // bez nowych danych
        if (events(e).length !== 1) return 'drugi SessionEnd bez danych nie może pisać zdarzenia';
        fs.appendFileSync(e.transcript, line('m2', 'claude-sonnet-5-5', u(3, 30, 0, 0)));
        runHook(e, payload(e, 'SessionEnd'));
        const ev = events(e);
        if (ev.length !== 2 || ev[1].m.tokensOut !== 30 || ev[1].m.tokensIn !== 3) return 'wznowienie ma wnieść tylko różnicę: ' + JSON.stringify(ev.map((x) => x.m));
        return null;
      } finally { fs.rmSync(e.dir, { recursive: true, force: true }); }
    },
  },
  {
    name: 'single-line-longer-than-read-limit-does-not-freeze-the-counter',
    run() {
      const e = setup();
      try {
        const usage = require(path.join(REPO, 'hooks', 'lib', 'session-usage.js'));
        const st = usage.emptyState();
        // jedna linia dłuższa niż limit odczytu (4 KB w teście), potem normalna wiadomość
        fs.writeFileSync(e.transcript, JSON.stringify({ type: 'user', pad: 'x'.repeat(10000) }) + '\n' + line('m1', 'claude-sonnet-5-5', u(1, 10, 0, 0)));
        for (let i = 0; i < 10; i++) { const r = usage.readIncrement(e.transcript, st, 4096); if (!r.more) break; }
        const d = usage.takeDelta(st);
        if (!d.models['claude-sonnet-5-5'] || d.models['claude-sonnet-5-5'].out !== 10) return 'licznik zatrzymał się na długiej linii: ' + JSON.stringify(d);
        return null;
      } finally { fs.rmSync(e.dir, { recursive: true, force: true }); }
    },
  },
  {
    name: 'stop-flushes-the-delta-after-the-interval-and-resume-is-not-double-counted',
    run() {
      const e = setup();
      try {
        fs.writeFileSync(e.transcript, line('m1', 'claude-sonnet-5-5', u(1, 10, 0, 0)));
        const env = { ...process.env, CLAUDE_TELEMETRY_DIR: e.tel, HOME: e.home, SESSION_USAGE_FLUSH_MS: '1' };
        const run = (name) => spawnSync('node', [HOOK], { input: JSON.stringify(payload(e, name)), encoding: 'utf8', env });
        // interwał 1 ms: pierwszy Stop od razu zapisuje przyrost (sesja trwa dłużej niż interwał)
        if (run('Stop').status !== 0) return 'Stop exit != 0';
        if (events(e).length !== 1 || events(e)[0].m.tokensOut !== 10) return 'Stop po interwale ma zapisać różnicę: ' + JSON.stringify(events(e).map((x) => x.m));
        run('SessionEnd'); // bez nowych danych nie dubluje
        if (events(e).length !== 1) return 'SessionEnd bez nowych danych zdublował zdarzenie';
        fs.appendFileSync(e.transcript, line('m2', 'claude-sonnet-5-5', u(2, 5, 0, 0)));
        run('SessionEnd');
        const ev = events(e);
        const sum = ev.reduce((s, x) => s + x.m.tokensOut, 0);
        if (ev.length !== 2 || sum !== 15) return 'suma po runId ma dać 15 tokenów wyjściowych w 2 zdarzeniach: ' + JSON.stringify(ev.map((x) => x.m));
        return null;
      } finally { fs.rmSync(e.dir, { recursive: true, force: true }); }
    },
  },
  {
    name: 'default-interval-keeps-one-event-per-session-end',
    run() {
      const e = setup();
      try {
        fs.writeFileSync(e.transcript, line('m1', 'claude-sonnet-5-5', u(1, 10, 0, 0)));
        // Stop świeżej sesji (domyślny interwał 1 h): żadnego zdarzenia, dopiero SessionEnd
        runHook(e, payload(e, 'Stop'));
        if (events(e).length !== 0) return 'Stop świeżej sesji nie może pisać zdarzenia';
        runHook(e, payload(e, 'SessionEnd'));
        return events(e).length === 1 ? null : 'SessionEnd ma zapisać jedno zdarzenie, jest ' + events(e).length;
      } finally { fs.rmSync(e.dir, { recursive: true, force: true }); }
    },
  },
  {
    name: 'concurrent-stop-and-session-end-do-not-double-count',
    run() {
      const e = setup();
      try {
        fs.writeFileSync(e.transcript, line('m1', 'claude-sonnet-5-5', u(1, 10, 0, 0)));
        const stop = path.join(e.dir, 'stop.json');
        const end = path.join(e.dir, 'end.json');
        fs.writeFileSync(stop, JSON.stringify(payload(e, 'Stop')));
        fs.writeFileSync(end, JSON.stringify(payload(e, 'SessionEnd')));
        const env = { ...process.env, CLAUDE_TELEMETRY_DIR: e.tel, HOME: e.home, SESSION_USAGE_FLUSH_MS: '1' };
        // dwa procesy naraz na tym samym stanie: blokada ma je uszeregować
        spawnSync('sh', ['-c', `node "${HOOK}" < "${stop}" > /dev/null & node "${HOOK}" < "${end}" > /dev/null & wait`], { env });
        runHook(e, payload(e, 'SessionEnd')); // wznowienie bez nowych danych
        const sum = events(e).reduce((s, x) => s + x.m.tokensOut, 0);
        return sum === 10 ? null : 'suma tokensOut ' + sum + ', oczekiwano 10 (zdarzeń: ' + events(e).length + ')';
      } finally { fs.rmSync(e.dir, { recursive: true, force: true }); }
    },
  },
  {
    name: 'unknown-model-gives-null-cost-not-a-guess',
    run() {
      const e = setup();
      try {
        fs.writeFileSync(e.transcript, line('m1', 'totally-unknown-model', u(1, 10, 0, 0)));
        runHook(e, payload(e, 'SessionEnd'));
        const ev = events(e);
        if (ev.length !== 1 || ev[0].m.costUsd !== null || ev[0].m.tokensOut !== 10) return JSON.stringify(ev.map((x) => x.m));
        return null;
      } finally { fs.rmSync(e.dir, { recursive: true, force: true }); }
    },
  },
  {
    name: 'subagent-synthetic-and-broken-input-never-fail',
    run() {
      const e = setup();
      try {
        fs.writeFileSync(e.transcript, line('m1', '<synthetic>', u(0, 0, 0, 0)) + 'to nie jest json\n' + line('m2', 'claude-sonnet-5-5', u(1, 1, 1, 1)));
        let r = runHook(e, payload(e, 'SessionEnd', { agent_id: 'abc' }));
        if (r.status !== 0 || events(e).length) return 'subagent ma być pominięty';
        r = runHook(e, { hook_event_name: 'SessionEnd', session_id: 's2', transcript_path: '/nie/ma/takiego.jsonl', cwd: '/x' });
        if (r.status !== 0) return 'brak transkryptu: exit ' + r.status;
        r = spawnSync('node', [HOOK], { input: 'nie-json', encoding: 'utf8', env: { ...process.env, CLAUDE_TELEMETRY_DIR: e.tel, HOME: e.home } });
        if (r.status !== 0) return 'zepsuty stdin: exit ' + r.status;
        r = runHook(e, payload(e, 'SessionEnd'));
        const ev = events(e);
        if (r.status !== 0 || ev.length !== 1 || ev[0].m.tokensOut !== 1) return 'synthetic ma być pominięty, a śmieciowa linia nie psuje reszty: ' + JSON.stringify(ev.map((x) => x.m));
        return null;
      } finally { fs.rmSync(e.dir, { recursive: true, force: true }); }
    },
  },
  {
    // TASK-OBS-020: zdarzenie `session` wie, którego zadania dotyczy sesja: gałąź > otwarty przebieg > nic.
    name: 'session-event-carries-task-ref-from-branch-then-open-run-else-nothing',
    run() {
      const e = setup();
      try {
        const emit = (cwd, sid) => {
          fs.writeFileSync(e.transcript, line('m1', 'claude-sonnet-5-5', u(1, 10, 100, 1000)));
          const r = runHook(e, { hook_event_name: 'SessionEnd', session_id: sid, transcript_path: e.transcript, cwd });
          if (r.status !== 0) throw new Error('exit ' + r.status);
          return events(e).filter((x) => x.runId.startsWith('session-')).pop();
        };
        const proj = (name, head) => {
          const d = path.join(e.dir, name);
          fs.mkdirSync(path.join(d, '.git'), { recursive: true });
          fs.writeFileSync(path.join(d, '.git', 'HEAD'), head);
          return d;
        };
        // 1) gałąź z identyfikatorem (sufiks po numerze odpada)
        let ev = emit(proj('on-branch', 'ref: refs/heads/feature/TASK-COST-CONTEXT-001-k6\n'), 's1');
        if (ev.taskRef !== 'TASK-COST-CONTEXT-001') return 'gałąź z sufiksem: ' + ev.taskRef;
        // 2) worktree: `.git` jest plikiem wskazującym katalog z HEAD
        const wt = path.join(e.dir, 'wt'); const real = path.join(e.dir, 'real-gitdir');
        fs.mkdirSync(wt, { recursive: true }); fs.mkdirSync(real, { recursive: true });
        fs.writeFileSync(path.join(real, 'HEAD'), 'ref: refs/heads/feature/TASK-OBS-020\n');
        fs.writeFileSync(path.join(wt, '.git'), `gitdir: ${real}\n`);
        ev = emit(wt, 's2');
        if (ev.taskRef !== 'TASK-OBS-020') return 'worktree: ' + ev.taskRef;
        // podkatalog repo też działa
        fs.mkdirSync(path.join(wt, 'sub', 'dir'), { recursive: true });
        if (emit(path.join(wt, 'sub', 'dir'), 's2b').taskRef !== 'TASK-OBS-020') return 'podkatalog repo bez taskRef';
        // 3) gałąź bez identyfikatora i brak przebiegu: pole nie istnieje (nie null, nie zgadnięte)
        for (const [name, head] of [['develop', 'ref: refs/heads/develop\n'], ['detached', '0123456789abcdef0123456789abcdef01234567\n']]) {
          ev = emit(proj(name, head), 's-' + name);
          if ('taskRef' in ev) return `${name}: zgadnięty taskRef ${ev.taskRef}`;
        }
        ev = emit(path.join(e.dir, 'no-git-at-all'), 's-nogit');
        if ('taskRef' in ev) return 'bez gita: zgadnięty taskRef';
        // 4) otwarty przebieg (stan telemetrii) uzupełnia gałąź bez identyfikatora; sama gałąź wygrywa z przebiegiem
        const cwd = proj('with-run', 'ref: refs/heads/develop\n');
        fs.mkdirSync(path.join(e.tel, 'sessions', 'runs'), { recursive: true });
        fs.writeFileSync(path.join(e.tel, 'sessions', 'runs', 'analyze-1.json'), JSON.stringify({ runId: 'analyze-1', process: 'analyze', project: 'with-run', projectPath: cwd, taskRef: 'TS-FX-001', startedAt: new Date().toISOString() }));
        ev = emit(cwd, 's-run');
        if (ev.taskRef !== 'TS-FX-001') return 'otwarty przebieg: ' + ev.taskRef;
        fs.writeFileSync(path.join(cwd, '.git', 'HEAD'), 'ref: refs/heads/feature/TASK-OBS-020\n');
        if (emit(cwd, 's-run2').taskRef !== 'TASK-OBS-020') return 'gałąź nie wygrała z przebiegiem';
        return null;
      } catch (err) { return 'wyjątek: ' + err.message; } finally { fs.rmSync(e.dir, { recursive: true, force: true }); }
    },
  },
];

let failed = 0;
for (const t of cases) {
  let err;
  try { err = t.run(); } catch (e) { err = 'wyjątek: ' + e.message; }
  if (err) { failed++; process.stdout.write(`  ❌ ${t.name} — ${err}\n`); }
  else process.stdout.write(`  ✅ ${t.name}\n`);
}
process.stdout.write(`\n${cases.length - failed}/${cases.length} passed\n`);
process.exit(failed ? 1 : 0);
