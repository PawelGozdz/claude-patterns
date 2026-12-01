#!/usr/bin/env node
/**
 * tests/flow-evals/telemetry-events/run.js — eval L1 dla zdarzeń telemetrii v1 (ADR 0012).
 *
 * DLACZEGO (2026-10-10): skrzynka `_inbox` zna tylko problemy, więc nie da się z niej
 * policzyć, jaki odsetek pracy to błędy. Zdarzenia v1 są mianownikiem — i docelowo
 * kontraktem wysyłki na serwer, więc ich format i prywatność muszą być pilnowane testem,
 * a nie dobrą wolą wołających.
 *
 * Wszystko w katalogu tymczasowym (CLAUDE_TELEMETRY_DIR): prawdziwe dane nie są dotykane.
 * Kontrakty:
 *   1. historyczne wyniki (NO-GO i NO_GO, silent-death, …) normalizują się do listy v1
 *   2. poprawne zdarzenie trafia do <dir>/<RRRR-MM>.jsonl z id (UUID) i host (pseudonim)
 *   3. pole spoza schematu (np. `reason`, `prompt`) jest odrzucane — prywatność u źródła
 *   4. CLI: run-start zwraca runId i zapisuje plan; nieznany outcome = exit 1
 *   5. report-deviation zapisuje `deviation` bez treści powodu
 *   6. konwersja starych rekordów: rola/runda/`fixes` z etykiety, proces kanoniczny vs ręczny,
 *      wynik przebiegu z werdyktu bramki końcowej, zapis idempotentny
 *   7. process `review-panel` (aneks TASK-GSTACK-ADOPT-001): poprawne zdarzenia przechodzą, a złamanie którejkolwiek
 *      reguły (findings przy ok obowiązkowe, przy skipped zabronione, outcome tylko ok|skipped, step.findings tylko
 *      w review-panel, nazwa reviewera, pole spoza schematu) jest odrzucane; dotychczasowe procesy bez zmian
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const REPO = path.resolve(__dirname, '..', '..', '..');
const LIB = path.join(REPO, 'scripts', 'lib', 'telemetry-events.mjs');
const CLI = path.join(REPO, 'scripts', 'telemetry-emit.mjs');
const REPORT = path.join(REPO, 'scripts', 'report-deviation.mjs');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'eval-telemetry-'));
process.env.CLAUDE_TELEMETRY_DIR = dir;

const cli = (...args) => spawnSync(process.execPath, [CLI, ...args], {
  encoding: 'utf8', env: { ...process.env, CLAUDE_TELEMETRY_DIR: dir },
});
const allEvents = (t) => t.readEvents(t.eventsFileFor(new Date().toISOString()));

const tests = [
  {
    name: 'legacy-outcomes-normalize-to-v1',
    run(t) {
      // Wszystkie wartości obecne w workflow-steps.jsonl na 2026-10-10 + statusy przebiegów.
      const expected = {
        'NO-GO': 'no_go', NO_GO: 'no_go', GO: 'go', GO_WITH_CONDITIONS: 'go', ok: 'ok',
        'silent-death': 'died', cached: 'cached', 'not-started': 'skipped',
        completed: 'ok', killed: 'killed', failed: 'failed',
      };
      for (const [raw, want] of Object.entries(expected)) {
        const got = t.normalizeOutcome(raw);
        if (got !== want) return `${raw} → ${got}, oczekiwano ${want}`;
        if (!t.OUTCOMES.includes(got)) return `${got} spoza schematu`;
      }
      if (t.normalizeOutcome('banana') !== 'unknown') return 'nieznana wartość nie daje unknown';
      return null;
    },
  },
  {
    name: 'valid-event-appended-with-id-and-host',
    run(t) {
      const res = t.appendEvent({
        kind: 'step.end', process: 'orchestrate', project: 'demo', runId: 'wf_test-1',
        step: { id: 'engine:impl#1', group: 'engine', role: 'implementer', attempt: 1 },
        outcome: 'go', m: { toolCalls: 7, durationMs: 1200, costUsd: 0.12 },
      });
      if (!res.ok) return 'odrzucone: ' + res.error;
      const evs = allEvents(t);
      const ev = evs[evs.length - 1];
      if (!/^[0-9a-f-]{36}$/.test(ev.id)) return 'brak UUID';
      if (!/^[0-9a-f]{12}$/.test(ev.host)) return 'brak pseudonimu hosta';
      if (ev.host.includes(os.hostname())) return 'host zdradza nazwę maszyny';
      if (t.validateEvent(ev).length) return 'zapisane zdarzenie niezgodne ze schematem';
      return null;
    },
  },
  {
    name: 'fields-outside-schema-rejected',
    run(t) {
      for (const extra of [{ reason: 'skan 10.0.0.5 nie przeszedł' }, { prompt: 'x' }]) {
        const res = t.appendEvent({ kind: 'deviation', process: 'analyze', project: 'demo', runId: 'r1', ...extra });
        if (res.ok) return `pole ${Object.keys(extra)[0]} przeszło do zdarzenia`;
      }
      const bad = t.appendEvent({ kind: 'step.end', process: 'orchestrate', project: 'demo', runId: 'r1', outcome: 'NO-GO' });
      if (bad.ok) return 'nieznormalizowany outcome przeszedł walidację';
      return null;
    },
  },
  {
    name: 'cli-run-start-plan-and-usage-errors',
    run(t) {
      const start = cli('run-start', '--process', 'analyze', '--project', '/opt/projects/demo',
        '--task', 'TS-005', '--plan', 'research:panel:architect,questions:panel:analyst');
      if (start.status !== 0) return 'run-start exit ' + start.status + ': ' + start.stderr;
      const runId = start.stdout.trim();
      if (!/^analyze-/.test(runId)) return 'run-start nie wypisał runId: ' + runId;
      const ev = allEvents(t).find((e) => e.runId === runId && e.kind === 'run.start');
      if (!ev) return 'brak zdarzenia run.start';
      if (ev.project !== 'demo') return 'project nie jest nazwą katalogu: ' + ev.project;
      if (!ev.plan || ev.plan.length !== 2 || ev.plan[0].role !== 'architect') return 'plan niezapisany';

      const step = cli('step', '--process', 'analyze', '--project', 'demo', '--run-id', runId,
        '--step-id', 'research', '--outcome', 'NO_GO', '--cause', 'verifier', '--tool-calls', '4');
      if (step.status !== 0) return 'step exit ' + step.status + ': ' + step.stderr;
      const st = allEvents(t).find((e) => e.runId === runId && e.kind === 'step.end');
      if (!st || st.outcome !== 'no_go' || st.m.toolCalls !== 4) return 'step źle zapisany';

      if (cli('step', '--process', 'analyze', '--project', 'demo', '--run-id', runId,
        '--step-id', 'x', '--outcome', 'banana').status !== 1) return 'nieznany outcome nie dał exit 1';
      if (cli('run-end', '--process', 'nope', '--project', 'demo', '--run-id', runId,
        '--outcome', 'ok').status !== 1) return 'proces spoza listy nie dał exit 1';
      return null;
    },
  },
  {
    name: 'legacy-canonical-run-roles-rounds-and-fix-link',
    run(t, L) {
      // Kształt etykiet kanonicznego skryptu z 2026-10: <warstwa>:<jednostka>-<rola>[-<runda>].
      const at = (s) => `2026-10-01T10:00:${String(s).padStart(2, '0')}.000Z`;
      const step = (agentId, label, outcome, s) => ({ type: 'step', runId: 'wf_canon-1', agentId, label, outcome,
        ts: at(s), workflowName: 'orchestrate', agentType: 'x-implementer', model: 'claude-sonnet-5', attempt: 1,
        toolCalls: 3, durationMs: 1000.4, inputTokens: 1, outputTokens: 2, cacheReadTokens: 3, cacheWriteTokens: 4, costUsd: 0.1 });
      const steps = [
        step('a1', 'domain:rules-impl', 'ok', 1), step('a2', 'domain:rules-diff-gate-1', 'ok', 2),
        step('a3', 'domain:rules-checks-1', 'ok', 3), step('a4', 'domain:rules-verify', 'NO-GO', 4),
        step('a5', 'domain:rules-impl', 'ok', 5), step('a6', 'domain:rules-diff-gate-2', 'ok', 6),
        step('a7', 'domain:rules-verify', 'GO', 7), step('a8', 'final-gate', 'silent-death', 8),
      ];
      const run = { type: 'run', runId: 'wf_canon-1', workflowName: 'orchestrate', ts: at(0), status: 'completed',
        escalatedAt: 'final-gate', totalToolCalls: 24, durationMs: 9000, costUsd: 0.8 };
      const evs = L.legacyRunToEvents({ steps, run, project: 'demo' });
      const bad = evs.map((f) => t.validateEvent(t.buildEvent(f))).find((e) => e.length);
      if (bad) return 'zdarzenie niezgodne ze schematem: ' + bad.join('; ');
      if (evs[0].kind !== 'run.start' || evs[evs.length - 1].kind !== 'run.end') return 'brak run.start/run.end';
      if (evs[evs.length - 1].outcome !== 'halted') return 'przebieg z escalatedAt nie jest halted';
      const byAgent = Object.fromEntries(evs.filter((e) => e.kind === 'step.end').map((e, i) => [steps[i].agentId, e]));
      const v1 = byAgent.a4; const fix = byAgent.a5; const v2 = byAgent.a7;
      if (v1.step.role !== 'verifier' || v1.outcome !== 'no_go' || v1.cause !== 'verifier') return 'werdykt NO-GO źle sklasyfikowany: ' + JSON.stringify(v1.step);
      if (fix.step.role !== 'implementer' || fix.step.attempt !== 2) return 'druga runda impl bez attempt=2';
      if (fix.step.fixes !== v1.step.id) return `naprawa nie wskazuje werdyktu: ${fix.step.fixes} ≠ ${v1.step.id}`;
      if (byAgent.a6.step.role !== 'probe' || byAgent.a6.step.attempt !== 2) return 'sonda rundy 2 źle sparsowana';
      if (v2.step.id === v1.step.id) return 'dwa werdykty mają to samo step.id';
      if (byAgent.a8.step.role !== 'gate' || byAgent.a8.outcome !== 'died' || byAgent.a8.cause !== 'silent') return 'cichy zgon bramki źle sklasyfikowany';
      if (byAgent.a1.m.durationMs !== 1000) return 'durationMs nie jest liczbą całkowitą';
      return null;
    },
  },
  {
    name: 'legacy-run-start-carries-plan-and-engine',
    run(t, L) {
      const step = { type: 'step', runId: 'wf_plan-1', agentId: 'p1', label: 'domain:x-impl', outcome: 'ok', ts: '2026-10-10T10:00:01.000Z', workflowName: 'orchestrate' };
      const plan = [{ id: 'domain:implementer', group: 'domain', role: 'implementer' }, { id: 'final:gate', group: 'final', role: 'gate' }];
      const run = { type: 'run', runId: 'wf_plan-1', workflowName: 'orchestrate', ts: '2026-10-10T10:05:00.000Z', status: 'completed', plan, engine: '1a99827' };
      const start = L.legacyRunToEvents({ steps: [step], run, project: 'demo' })[0];
      const bad = t.validateEvent(t.buildEvent(start));
      if (bad.length) return 'run.start niezgodny ze schematem: ' + bad.join('; ');
      if (start.engine !== '1a99827' || JSON.stringify(start.plan) !== JSON.stringify(plan)) return 'run.start bez planu/engine: ' + JSON.stringify(start);
      const old = L.legacyRunToEvents({ steps: [step], run: { ...run, plan: null, engine: null }, project: 'demo' })[0];
      if ('plan' in old || 'engine' in old) return 'stary rekord bez planu dostał puste pola: ' + JSON.stringify(old);
      return null;
    },
  },
  {
    name: 'legacy-adhoc-workflow-process-taskref-and-zero-round',
    run(t, L) {
      const steps = [{ type: 'step', runId: 'wf_adhoc-1', agentId: 'b1', label: 'fix-typecheck-0', outcome: 'ok',
        ts: '2026-09-01T10:00:00.000Z', workflowName: 'ts-sec-097-domain' }];
      const evs = L.legacyRunToEvents({ steps, run: null, project: 'demo' });
      const st = evs.find((e) => e.kind === 'step.end');
      if (evs[0].process !== 'workflow') return 'ręczny skrypt nie jest procesem workflow';
      if (evs[0].taskRef !== 'TS-SEC-097') return 'taskRef z nazwy: ' + evs[0].taskRef;
      if (st.step.role !== 'fixer' || st.step.attempt !== 1) return 'runda -0 / rola fixer: ' + JSON.stringify(st.step);
      if (t.validateEvent(t.buildEvent(st)).length) return 'zdarzenie niezgodne ze schematem';
      if (L.taskRefFromWorkflowName('orchestrate') !== null) return 'kanoniczna nazwa dała taskRef';
      return null;
    },
  },
  {
    name: 'canonical-run-outcome-follows-final-gate-verdict',
    run(t, L) {
      // Kanoniczny skrypt zawsze kończy się `completed` — bez werdyktu bramki 420/420 przebiegów
      // wyglądało na udane (2026-10-10).
      const step = { type: 'step', runId: 'wf_fg-1', agentId: 'd1', label: 'final-gate', outcome: 'GO',
        ts: '2026-10-02T10:00:00.000Z', workflowName: 'orchestrate' };
      const run = (extra) => ({ type: 'run', runId: 'wf_fg-1', workflowName: 'orchestrate',
        ts: '2026-10-02T09:00:00.000Z', status: 'completed', escalatedAt: null, ...extra });
      const end = (r, steps = [step]) => L.legacyRunToEvents({ steps, run: r, project: 'demo' }).pop();
      if (end(run({ finalVerdict: 'NO_GO', taskRef: 'TS-005' })).outcome !== 'no_go') return 'NO_GO bramki nie dał run.end no_go';
      if (end(run({ finalVerdict: 'NO_GO', taskRef: 'TS-005' })).taskRef !== 'TS-005') return 'taskRef z result.taskId pominięty';
      if (end(run({ finalVerdict: 'GO' })).outcome !== 'ok') return 'GO bramki nie dał ok';
      if (end(run({}), [{ ...step, outcome: 'NO_GO' }]).outcome !== 'no_go') return 'bez finalVerdict nie użyto kroku bramki';
      if (end(run({ status: 'killed' })).outcome !== 'killed') return 'killed nadpisany werdyktem';
      return null;
    },
  },
  {
    name: 'deviation-project-resolves-config-name-to-instance-directory',
    run(t) {
      const cases = [
        [['juz-ide-api', '/opt/projects/juz-ide-api-7'], 'juz-ide-api-7'],
        [['juz-ide', '/opt/projects/juz-ide-api-8'], 'juz-ide-api-8'],
        [['juz-ide-api-7', '/opt/projects/juz-ide-api-7'], 'juz-ide-api-7'],
        [['juz-ide-api', '/opt/projects/juz-ide-api-7/src'], 'juz-ide-api'],
        [['marketing-hub', '/opt/projects/grant-flow'], 'marketing-hub'],
        [['/opt/projects/claude-patterns', '/opt/projects/juz-ide-api-1'], 'claude-patterns'],
        [['juz-ide-api', '/opt/projects/juz-ide-apix'], 'juz-ide-api'],
      ];
      for (const [[arg, cwd], want] of cases) {
        const got = t.instanceProjectName(arg, cwd);
        if (got !== want) return `instanceProjectName(${arg}, ${cwd}) = ${got}, oczekiwano ${want}`;
      }
      return null;
    },
  },
  {
    // 2026-12-01: 11/11 no_go z 30.11 bez przyczyny w zdarzeniach, choć kolektor ją liczył.
    name: 'run-end-carries-gate-cause-without-finding-text',
    run(t, L) {
      const step = { type: 'step', runId: 'wf_gc-1', agentId: 'g1', label: 'final:gate', outcome: 'GO',
        ts: '2026-12-01T10:00:00.000Z', workflowName: 'orchestrate' };
      const run = { type: 'run', runId: 'wf_gc-1', workflowName: 'orchestrate', ts: '2026-12-01T09:00:00.000Z', status: 'completed',
        taskRef: 'TS-GC-001', finalVerdict: 'NO_GO', finalCause: 'machine', round1Verdict: 'NO_GO', finalOverrides: ['unverified-scope@2', 'zle nazwy', 'x'.repeat(50) + '@1'],
        finalRuleIds: ['new', 'testing-pyramid:tp4'], gateBlame: { units: [], unblamed: 2 }, finalNotes: 'treść ustalenia, której nie wolno wynieść' };
      const evs = L.legacyRunToEvents({ steps: [step], run, project: 'demo' });
      const end = evs.find((e) => e.kind === 'run.end');
      const want = { cause: 'machine', round1: 'no_go', overrides: ['unverified-scope@2'], unblamed: 2, ruleIds: ['new', 'testing-pyramid:tp4'] };
      if (JSON.stringify(end.gate) !== JSON.stringify(want)) return 'gate: ' + JSON.stringify(end.gate);
      const bad = evs.map((f) => t.validateEvent(t.buildEvent(f))).find((e) => e.length);
      if (bad) return 'niezgodne ze schematem: ' + bad.join('; ');
      const none = L.legacyRunToEvents({ steps: [step], run: { ...run, finalCause: undefined, round1Verdict: undefined, finalOverrides: undefined, finalRuleIds: undefined, gateBlame: undefined }, project: 'demo' }).find((e) => e.kind === 'run.end');
      if ('gate' in none) return 'bez danych bramki zdarzenie nie powinno mieć pola gate: ' + JSON.stringify(none.gate);
      const leaked = JSON.stringify(evs).includes('treść ustalenia');
      return leaked ? 'treść ustalenia wyciekła do zdarzenia' : null;
    },
  },
  {
    // 2026-12-01: dwa kolektory kończące ten sam przebieg naraz dopisały ten sam blok (api-1 wf_8cb86ee2, 77 zdarzeń ×2).
    name: 'concurrent-collectors-write-each-event-once',
    async run(t, L) {
      const { spawn } = require('child_process');
      const d2 = fs.mkdtempSync(path.join(os.tmpdir(), 'eval-telemetry-race-'));
      const steps = [];
      for (let i = 0; i < 150; i++) {
        steps.push({ type: 'step', runId: 'wf_race-1', agentId: 'r' + i, label: 'web:x-impl', outcome: 'ok',
          ts: new Date(Date.UTC(2026, 7, 16, 10, 0, 0, i)).toISOString(), workflowName: 'orchestrate' });
      }
      const script = `
        const { appendEventsDedup } = await import(${JSON.stringify('file://' + LIB)});
        const { legacyRunToEvents } = await import(${JSON.stringify('file://' + path.join(REPO, 'scripts', 'lib', 'telemetry-legacy.mjs'))});
        const steps = ${JSON.stringify(steps)};
        const r = appendEventsDedup(legacyRunToEvents({ steps, run: null, project: 'demo' }));
        process.stdout.write(JSON.stringify(r));`;
      const procs = Array.from({ length: 6 }, () => new Promise((resolve) => {
        const c = spawn(process.execPath, ['--input-type=module', '-e', script], { env: { ...process.env, CLAUDE_TELEMETRY_DIR: d2 } });
        let out = ''; c.stdout.on('data', (b) => { out += b; }); c.on('close', () => resolve(out));
      }));
      const outs = await Promise.all(procs);
      const lines = fs.readFileSync(path.join(d2, '2026-08.jsonl'), 'utf8').split('\n').filter(Boolean);
      const ids = lines.map((l) => JSON.parse(l).id);
      const dup = ids.length - new Set(ids).size;
      const lockLeft = fs.existsSync(path.join(d2, '.append.lock'));
      fs.rmSync(d2, { recursive: true, force: true });
      if (dup) return dup + ' zdublowanych zdarzeń przy 6 równoległych zapisach (zapisano ' + ids.length + '): ' + outs.join(' ').slice(0, 200);
      const want = L.legacyRunToEvents({ steps, run: null, project: 'demo' }).length;
      if (ids.length !== want) return 'zapisano ' + ids.length + ' zamiast ' + want;
      if (lockLeft) return 'zamek zostal po zapisie';
      return null;
    },
  },
  {
    name: 'dedup-append-is-idempotent',
    run(t, L) {
      const steps = [{ type: 'step', runId: 'wf_dedup-1', agentId: 'c1', label: 'web:x-impl', outcome: 'ok',
        ts: '2026-08-15T10:00:00.000Z', workflowName: 'orchestrate' }];
      const evs = L.legacyRunToEvents({ steps, run: null, project: 'demo' });
      const first = t.appendEventsDedup(evs);
      const again = t.appendEventsDedup(L.legacyRunToEvents({ steps, run: null, project: 'demo' }));
      if (first.written !== evs.length) return 'pierwszy zapis: ' + JSON.stringify(first);
      if (again.written !== 0 || again.skipped !== evs.length) return 'powtórka zdublowała: ' + JSON.stringify(again);
      if (!fs.existsSync(path.join(dir, '2026-08.jsonl'))) return 'zdarzenie nie trafiło do pliku swojego miesiąca';
      return null;
    },
  },
  {
    name: 'report-deviation-emits-event-without-reason',
    run() {
      // Statycznie: report-deviation pisze do prawdziwej skrzynki repo, więc nie odpalamy go
      // w evalu — sprawdzamy, że emituje zdarzenie i że NIE przekazuje do niego powodu.
      const src = fs.readFileSync(REPORT, 'utf8');
      const fn = src.match(/function emitDeviationEvent[\s\S]*?\n}\n/);
      if (!fn) return 'brak emitDeviationEvent';
      if (/reason/.test(fn[0].replace(/\/\/.*$/gm, ''))) return 'zdarzenie deviation niesie treść powodu';
      if (!/emitDeviationEvent\(args, record\)/.test(src)) return 'main nie emituje zdarzenia';
      if (!/bez nowego wystąpienia`\);\n\s*return \{ id, category/.test(src)) return 'gałąź --once-per-project nie zwraca rekordu (zdarzenie by przepadło)';
      if (!/cause: CAUSES\.includes\(category\)/.test(fn[0])) return 'zdarzenie deviation bez kategorii (cause)';
      return null;
    },
  },
  {
    name: 'inbox-category-shares-cause-vocabulary',
    run(t) {
      // Podział „jakie błędy" ma być jeden dla skrzynki i metryk — kategoria ze skrzynki
      // musi być wartością `cause` ze schematu.
      for (const trig of ['halt', 'blocked_by_prior', 'no_go', 'workflow_lint', 'agent_note', 'analyze_gate', 'analyze_note', 'setup_drift', 'nowy_trigger']) {
        const c = t.defaultCategory(trig);
        if (!t.CAUSES.includes(c)) return `${trig} → ${c} spoza listy cause`;
      }
      if (t.defaultCategory('setup_drift') !== 'config' || t.defaultCategory('no_go') !== 'verifier') return 'mapowanie triggerów zmienione';
      // wyłącznik pętli NO-GO (ORC-157): oba triggery mapują na `verifier`, nie na domyślne `other`
      if (t.defaultCategory('repeat_no_go') !== 'verifier' || t.defaultCategory('repeat_no_go_blocked') !== 'verifier') return 'trigger wyłącznika pętli nie mapuje na verifier';
      const src = fs.readFileSync(REPORT, 'utf8');
      if (!/category: args\.category \|\| defaultCategory\(args\.trigger, args\.rule\)/.test(src)) return 'nowy rekord skrzynki bez pola category';
      if (!/fm\.category = fm\.category \|\|/.test(src)) return 'istniejąca kategoria (np. z triage) bywa nadpisywana';
      return null;
    },
  },
  {
    name: 'cause-has-pattern-card-and-plan',
    run(t) {
      // ADR 0015 D5: dwie przyczyny, które dotąd lądowały w `other`.
      for (const c of ['pattern_card', 'plan']) {
        if (!t.CAUSES.includes(c)) return `cause bez ${c}`;
        const errs = t.validateEvent(t.buildEvent({
          kind: 'deviation', process: 'orchestrate', project: 'p', runId: 'r-1', cause: c,
        }));
        if (errs.length) return `zdarzenie z cause=${c} odrzucone: ${errs.join('; ')}`;
      }
      return null;
    },
  },
  {
    name: 'analyze-rules-map-to-plan-and-pattern-card',
    run(t) {
      const want = [
        ['analyze_note', 'ANZ-LAYER-MISMATCH', 'plan'],
        ['analyze_note', 'ANZ-PATTERN-MISMATCH', 'pattern_card'],
        ['analyze_gate', 'ANZ-LAYER-MISMATCH', 'plan'],
        ['analyze_gate', 'ANZ-AGENT-MISSING', 'config'], // reguła nie o warstwach — zostaje domyślna triggera
        ['analyze_note', null, 'other'],
        ['halt', 'ANZ-LAYER-MISMATCH', 'other'], // ANZ-* liczy się tylko dla triggerów analizy
        ['agent_note', 'ANZ-PATTERN-MISMATCH', 'other'],
      ];
      for (const [trig, rule, exp] of want) {
        const got = t.defaultCategory(trig, rule);
        if (got !== exp) return `defaultCategory(${trig}, ${rule}) = ${got}, oczekiwano ${exp}`;
      }
      if (t.defaultCategory('analyze_gate') !== 'config') return 'wywołanie z jednym argumentem zmieniło wynik';
      return null;
    },
  },
  {
    name: 'agent-note-without-category-is-usage-error',
    run() {
      // Odmowa następuje przed zapisem, więc prawdziwa skrzynka nie jest dotykana.
      const base = ['--project', 'eval-agent-note', '--trigger', 'agent_note', '--reason', 'eval: notatka bez kategorii'];
      const run = (extra) => spawnSync(process.execPath, [REPORT, ...base, ...extra], {
        encoding: 'utf8', env: { ...process.env, CLAUDE_TELEMETRY_DIR: dir },
      });
      const bare = run([]);
      if (bare.status !== 1) return `agent_note bez --category: exit ${bare.status}, oczekiwano 1`;
      if (!/wymaga --category/.test(bare.stderr) || !/pattern_card/.test(bare.stderr)) return `komunikat bez listy kategorii: ${bare.stderr.trim()}`;
      const bad = run(['--category', 'nie_ma_takiej']);
      if (bad.status !== 1) return `nieznana kategoria: exit ${bad.status}, oczekiwano 1`;
      const src = fs.readFileSync(REPORT, 'utf8');
      if (!/args\.trigger === 'agent_note' && !args\.category/.test(src)) return 'brak sprawdzenia agent_note w main';
      return null;
    },
  },
  {
    name: 'review-panel-valid-events-pass-and-old-processes-kept',
    run(t) {
      for (const old of ['orchestrate', 'workflow', 'analyze', 'audit', 'setup', 'blog-seed', 'pre-commit', 'hook']) {
        if (!t.PROCESSES.includes(old)) return `schemat stracił process ${old} (zmiana ma być addytywna)`;
      }
      if (!t.PROCESSES.includes('review-panel')) return 'schemat nie zna process review-panel';
      const base = { kind: 'step.end', process: 'review-panel', project: 'demo', runId: 'rp-test-1' };
      const good = [
        { ...base, step: { id: 'eagle', role: 'eagle', findings: 3 }, outcome: 'ok' },
        { ...base, step: { id: 'nitpicker', role: 'nitpicker', findings: 0 }, outcome: 'ok' },
        { ...base, step: { id: 'newbie', role: 'newbie' }, outcome: 'skipped' },
      ];
      for (const g of good) {
        const errs = t.validateEvent(t.buildEvent(g));
        if (errs.length) return `poprawne zdarzenie odrzucone: ${errs.join('; ')} ${JSON.stringify(g)}`;
      }
      // zdarzenia innych procesów (bez step.findings) walidują się jak dotąd
      const orch = t.validateEvent(t.buildEvent({ kind: 'step.end', process: 'orchestrate', project: 'demo', runId: 'wf_1', step: { id: 'a:impl', role: 'implementer', blamed: ['a'], unblamed: 0 }, outcome: 'go' }));
      if (orch.length) return `orchestrate step.end przestał przechodzić: ${orch.join('; ')}`;
      return null;
    },
  },
  {
    name: 'review-panel-malformed-events-rejected',
    run(t) {
      const base = { kind: 'step.end', process: 'review-panel', project: 'demo', runId: 'rp-test-1' };
      const okStep = { id: 'eagle', role: 'eagle', findings: 1 };
      const bad = {
        'ok bez findings': { ...base, step: { id: 'eagle', role: 'eagle' }, outcome: 'ok' },
        'skipped z findings': { ...base, step: { id: 'eagle', role: 'eagle', findings: 0 }, outcome: 'skipped' },
        'outcome go': { ...base, step: okStep, outcome: 'go' },
        'outcome failed': { ...base, step: okStep, outcome: 'failed' },
        'brak outcome': { ...base, step: okStep },
        'brak step': { ...base, outcome: 'skipped' },
        'kind run.end': { ...base, kind: 'run.end', step: okStep, outcome: 'ok' },
        'findings ujemne': { ...base, step: { ...okStep, findings: -1 }, outcome: 'ok' },
        'findings ułamek': { ...base, step: { ...okStep, findings: 0.5 }, outcome: 'ok' },
        'findings napis': { ...base, step: { ...okStep, findings: '3' }, outcome: 'ok' },
        'findings null': { ...base, step: { ...okStep, findings: null }, outcome: 'ok' },
        'nazwa z wielkiej litery': { ...base, step: { id: 'Eagle', role: 'Eagle', findings: 1 }, outcome: 'ok' },
        'nazwa ze ścieżką': { ...base, step: { id: 'a/b', role: 'a/b', findings: 1 }, outcome: 'ok' },
        'brak role': { ...base, step: { id: 'eagle', findings: 1 }, outcome: 'ok' },
        'pole spoza schematu (branch)': { ...base, branch: 'feature/x', step: okStep, outcome: 'ok' },
        'pole spoza schematu w step': { ...base, step: { ...okStep, text: 'finding' }, outcome: 'ok' },
        'step.id ≠ step.role': { ...base, step: { id: 'eagle', role: 'newbie', findings: 1 }, outcome: 'ok' },
        'm.costUsd': { ...base, step: okStep, outcome: 'ok', m: { costUsd: 0.1 } },
        'cause': { ...base, step: okStep, outcome: 'ok', cause: 'other' },
        'cause null': { ...base, step: okStep, outcome: 'ok', cause: null },
        'taskRef': { ...base, step: okStep, outcome: 'ok', taskRef: 'TS-001' },
        'step.fixes': { ...base, step: { ...okStep, fixes: 'x' }, outcome: 'ok' },
        'step.attempt': { ...base, step: { ...okStep, attempt: 2 }, outcome: 'ok' },
        'step.agent': { ...base, step: { ...okStep, agent: 'reviewer-eagle' }, outcome: 'ok' },
        'findings w orchestrate': { kind: 'step.end', process: 'orchestrate', project: 'demo', runId: 'wf_1', step: { id: 'a', role: 'implementer', findings: 2 }, outcome: 'ok' },
        'findings w hook': { kind: 'step.end', process: 'hook', project: 'demo', runId: 'hook-1', step: { id: 'x', role: 'x', findings: 0 }, outcome: 'halted' },
      };
      for (const [name, fields] of Object.entries(bad)) {
        const errs = t.validateEvent(t.buildEvent(fields));
        if (!errs.length) return `zdarzenie „${name}" przeszło walidację`;
      }
      return null;
    },
  },
  {
    name: 'review-panel-emit-helper-writes-and-never-throws',
    run(t) {
      const res = t.emitReviewPanelRun({ project: 'demo-rp', entries: [
        { reviewer: 'eagle', outcome: 'ran', findings: 2 }, { reviewer: 'newbie', outcome: 'skipped' }] });
      if (res.error || res.written !== 2 || res.rejected.length) return 'zapis: ' + JSON.stringify(res);
      const evs = allEvents(t).filter((e) => e.runId === res.runId);
      if (evs.length !== 2 || !evs.every((e) => t.validateEvent(e).length === 0)) return 'zapisane zdarzenia niezgodne ze schematem';
      if (evs[0].step.findings !== 2 || evs[0].outcome !== 'ok' || evs[1].outcome !== 'skipped' || 'findings' in evs[1].step) return 'ran/skipped źle odwzorowane';
      for (const entries of [
        [{ reviewer: 'Zły', outcome: 'ran', findings: 1 }], [{ reviewer: 'eagle', outcome: 'ran' }],
        [{ reviewer: 'eagle', outcome: 'ran', findings: -1 }], [{ reviewer: 'eagle', outcome: 'maybe' }],
      ]) {
        const r = t.emitReviewPanelRun({ project: 'demo-rp', entries });
        if (!r.error || r.written !== 0) return `złe wejście ${JSON.stringify(entries)} nie dało błędu bez rzucania: ${JSON.stringify(r)}`;
      }
      // deterministyczne id (migracja) + dedup = idempotencja
      const entry = { reviewer: 'ops', outcome: 'ran', findings: 0, id: t.deterministicId('rp-test|ops') };
      const first = t.emitReviewPanelRun({ project: 'demo-rp', ts: '2026-08-01T00:00:00.000Z', runId: 'rpm-test', entries: [entry] }, { dedup: true });
      const again = t.emitReviewPanelRun({ project: 'demo-rp', ts: '2026-08-01T00:00:00.000Z', runId: 'rpm-test', entries: [entry] }, { dedup: true });
      if (first.written !== 1 || again.written !== 0 || again.skipped !== 1) return 'powtórny zapis z tym samym id zdublował: ' + JSON.stringify([first, again]);
      return null;
    },
  },
  {
    name: 'project-name-cannot-be-dot-or-dotdot',
    run(t) {
      // Nazwa projektu trafia do ścieżki rollupu: „.” i „..” wyprowadziłyby plik poza katalog.
      const mk = (project) => t.validateEvent(t.buildEvent({ kind: 'step.end', process: 'orchestrate', project, runId: 'r1', outcome: 'ok', step: { id: 'a' } }));
      for (const bad of ['.', '..']) if (!mk(bad).length) return `project "${bad}" przeszedł walidację`;
      for (const good of ['_claude-patterns', 'a.b', '.hidden', '...', 'aegis-flow', 'x..y']) {
        const e = mk(good);
        if (e.length) return `project "${good}" odrzucony: ${e.join('; ')}`;
      }
      const agg = fs.readFileSync(path.join(REPO, 'scripts', 'telemetry-aggregate.mjs'), 'utf8');
      if (!/SAFE_NAME = \/\^\(\?!\\\.\{1,2\}\$\)/.test(agg)) return 'telemetry-aggregate nie odrzuca „.” i „..” w nazwie projektu';
      return null;
    },
  },
  {
    name: 'validator-supports-conditionals',
    run(t) {
      // Konstrukcje dodane do minimalnego walidatora: allOf, if/then/else, not, required bez properties.
      const schema = {
        type: 'object',
        allOf: [
          { if: { required: ['a'], properties: { a: { const: 1 } } }, then: { required: ['b'] }, else: { not: { required: ['b'] } } },
        ],
      };
      const v = (x) => t.validateWith(schema, x).length === 0;
      if (!v({ a: 1, b: 2 })) return 'if prawdziwe, then spełnione — odrzucone';
      if (v({ a: 1 })) return 'if prawdziwe, then niespełnione — przyjęte';
      if (!v({ a: 2 })) return 'if fałszywe, else spełnione — odrzucone';
      if (v({ a: 2, b: 1 })) return 'if fałszywe, else (not required) niespełnione — przyjęte';
      const eqSchema = { type: 'object', 'x-equalProperties': ['id', 'role'] };
      if (t.validateWith(eqSchema, { id: 'a', role: 'a' }).length || t.validateWith(eqSchema, { id: 'a' }).length) return 'x-equalProperties odrzuca poprawne';
      if (!t.validateWith(eqSchema, { id: 'a', role: 'b' }).length) return 'x-equalProperties przepuszcza różne wartości';
      return null;
    },
  },
  {
    name: 'rule-ids-normalize-and-signature',
    run(t, L, R) {
      // TASK-OBS-018: identyfikatory reguł z werdyktów — jedno miejsce normalizacji i odcisk ustaleń.
      const id = R.normalizeRuleId;
      const cases = {
        A1: 'a1', feedback_Foo_bar: 'foo-bar', 'feedback_baseCommandHandler_silentfail.md': 'basecommandhandler-silentfail',
        'ANL-021': 'anl-021', new: 'new', project_rate_limit_failopen: 'rate-limit-failopen',
        // E3 (TASK-ORC-LINT-DELEGATION-001): ID z kartą `<karta>#<ID>` → `<karta>:<id>`; stary format nadal przechodzi.
        'command-handler#N1': 'command-handler:n1', 'command-handler-pattern_summary#CH12': 'command-handler:ch12',
        'patterns/application/command-handler-pattern_summary.md#N1': 'command-handler:n1',
        'Command_Handler_Queue_Port_summary#N2': 'command-handler-queue-port:n2',
        // karta o nazwie z prefiksem pamięci nie traci go (prefiks dotyczy tylko wpisów pamięci bramki)
        'project-board#A1': 'project-board:a1',
        // EVAL-003: karta nazwana ścieżką wzorca (bez `_summary`) to ta sama reguła co jej `_summary` (dwa zapisy = dwie karty w ruleHits)
        'query-handler-pattern#QH2': 'query-handler:qh2', 'patterns/cqrs/query-handler-pattern.md#QH2': 'query-handler:qh2',
        'query-handler-pattern_summary#QH2': 'query-handler:qh2',
      };
      for (const [raw, want] of Object.entries(cases)) if (id(raw) !== want) return `normalizeRuleId(${raw}) = ${id(raw)}, oczekiwano ${want}`;
      for (const bad of ['brak obsługi błędu w handlerze', '', '   ', undefined, null, 42, 'a'.repeat(65), '-zly', '#N1', 'karta#', 'karta# ', 'a'.repeat(62) + '#n1', 'karta#brak obsługi']) {
        if (id(bad) !== null) return `normalizeRuleId(${JSON.stringify(bad)}) nie dało null`;
      }
      if (!R.isQualifiedRuleId('command-handler:n1') || R.isQualifiedRuleId('n1') || R.isQualifiedRuleId('new') || R.isQualifiedRuleId(null)) return 'isQualifiedRuleId';
      if (R.normalizeRuleHits([{ ruleId: 'command-handler#N1', line: 4 }])[0].ruleId !== 'command-handler:n1') return 'normalizeRuleHits nie przepisuje ID z kartą';
      if (R.normalizeRuleHits(undefined) !== null || R.normalizeRuleHits('x') !== null) return 'brak tablicy findings musi dać null (nie raportował)';
      if (JSON.stringify(R.normalizeRuleHits([])) !== '[]') return 'pusta tablica musi zostać [] (raportował, zero ustaleń)';
      // Niepasujący wpis nie znika (liczba ustaleń ma być prawdziwa), tylko staje się `new` — bez wolnego tekstu.
      const hits = R.normalizeRuleHits(['A1', { ruleId: 'x-y', line: 3 }, { ruleId: 'Free text!', line: 0 }, 42, null, { ruleId: 'a1', line: 7.5 }]);
      const want = [{ ruleId: 'a1' }, { ruleId: 'x-y', line: 3 }, { ruleId: 'new' }, { ruleId: 'new' }, { ruleId: 'new' }, { ruleId: 'a1' }];
      if (JSON.stringify(hits) !== JSON.stringify(want)) return 'normalizeRuleHits: ' + JSON.stringify(hits);
      if (R.normalizeRuleHits(Array.from({ length: 80 }, () => 'a1')).length !== R.MAX_RULE_HITS) return 'brak limitu liczby ustaleń';
      if (R.normalizeRulesChecked(7) !== 7 || R.normalizeRulesChecked(-1) !== null || R.normalizeRulesChecked('7') !== null) return 'normalizeRulesChecked';
      // Odcisk: kolejność i duplikaty bez znaczenia, `new` pomijane, brak znanych identyfikatorów = brak odcisku.
      const sig = R.ruleSignature;
      const h = (...ids) => ids.map((ruleId) => ({ ruleId }));
      if (sig(h('a1', 'b2')) !== sig(h('b2', 'a1', 'a1'))) return 'odcisk zależy od kolejności lub duplikatów';
      if (sig(h('a1', 'b2')) === sig(h('a1', 'b3'))) return 'różne zbiory dały ten sam odcisk';
      if (sig(h('a1', 'new', 'new')) !== sig(h('a1'))) return '`new` nie jest pomijane w odcisku';
      if (sig([]) !== null || sig(h('new', 'new')) !== null || sig(undefined) !== null) return 'brak znanych identyfikatorów musi dać null';
      if (!/^[0-9a-f]{12}$/.test(sig(h('a1')))) return 'odcisk to nie 12 znaków hex';
      return null;
    },
  },
  {
    name: 'delegation-fields-only-in-verifier-and-gate-steps-with-closed-values',
    run(t) {
      // TASK-ORC-LINT-DELEGATION-001 (E2a) i -002 (E2b): tryb delegacji, reguły z listy i licznik przecieku — kroki weryfikatora i bramki.
      const mk = (step) => t.buildEvent({ kind: 'step.end', process: 'orchestrate', project: 'demo', runId: 'wf_dl', outcome: 'go', step });
      const good = {
        'on z regułami i lintMisses': { id: 'a:u:verifier#1', role: 'verifier', delegation: 'on', delegatedRules: ['command-handler:ch5'], lintMisses: 0 },
        'holdout': { id: 'a:u:verifier#1', role: 'verifier', delegation: 'holdout', delegatedRules: ['command-handler:ch5'], lintMisses: 2 },
        'fallback bez reguł': { id: 'a:u:verifier#1', role: 'verifier', delegation: 'fallback' },
        'bramka końcowa (E2b)': { id: 'final:final:gate#1', role: 'gate', delegation: 'on', delegatedRules: ['command-handler:ch5'], lintMisses: 1 },
      };
      for (const [name, step] of Object.entries(good)) {
        const e = t.validateEvent(mk(step));
        if (e.length) return `„${name}" odrzucone: ${e.join('; ')}`;
      }
      const bad = {
        'delegation w implementerze': { id: 'x', role: 'implementer', delegation: 'on' },
        'delegatedRules w sondzie bramki': { id: 'x', role: 'probe', delegatedRules: ['a:b'] },
        'lintMisses w sondzie': { id: 'x', role: 'probe', lintMisses: 1 },
        'delegation bez roli': { id: 'x', delegation: 'on' },
        'zły tryb': { id: 'x', role: 'verifier', delegation: 'all' },
        'reguła z wolnym tekstem': { id: 'x', role: 'verifier', delegation: 'on', delegatedRules: ['karta#CH5'] },
        'lintMisses ujemne': { id: 'x', role: 'verifier', delegation: 'on', lintMisses: -1 },
        'ponad 50 reguł': { id: 'x', role: 'verifier', delegation: 'on', delegatedRules: Array.from({ length: 51 }, (_, i) => 'k:r' + i) },
      };
      for (const [name, step] of Object.entries(bad)) if (!t.validateEvent(mk(step)).length) return `„${name}" przeszło walidację`;
      return null;
    },
  },
  {
    name: 'rule-hits-only-in-verifier-and-gate-steps',
    run(t) {
      const mk = (step) => t.buildEvent({ kind: 'step.end', process: 'orchestrate', project: 'demo', runId: 'wf_rh', outcome: 'no_go', step });
      const good = {
        'verifier z ustaleniami': { id: 'domain:u:verifier#1', role: 'verifier', ruleHits: [{ ruleId: 'a1', line: 12 }, { ruleId: 'new' }], rulesChecked: 7 },
        'gate z pustą listą': { id: 'final:final:gate#1', role: 'gate', ruleHits: [] },
        'verifier ze ścieżką pliku (lokalne zdarzenie, TASK-OBS-019)': { id: 'domain:u:verifier#1', role: 'verifier', ruleHits: [{ ruleId: 'a1', line: 12, file: 'src/contexts/auth/application/commands/x/handler.ts' }, { ruleId: 'new', file: 'apps/api/src/(auth)/[id]/page.ts' }] },
        'verifier bez pól (stare zdarzenie)': { id: 'domain:u:verifier#1', role: 'verifier' },
        'implementer bez pól': { id: 'domain:u:implementer#1', role: 'implementer' },
      };
      for (const [name, step] of Object.entries(good)) {
        const e = t.validateEvent(mk(step));
        if (e.length) return `„${name}" odrzucone: ${e.join('; ')}`;
      }
      const bad = {
        'ruleHits w implementerze': { id: 'x', role: 'implementer', ruleHits: [] },
        'rulesChecked w sondzie': { id: 'x', role: 'probe', rulesChecked: 3 },
        'ruleHits bez roli': { id: 'x', ruleHits: [] },
        'ruleHits z rolą null': { id: 'x', role: null, ruleHits: [] },
        'ruleId wielkimi literami': { id: 'x', role: 'verifier', ruleHits: [{ ruleId: 'A1' }] },
        'ruleId z wolnym tekstem': { id: 'x', role: 'verifier', ruleHits: [{ ruleId: 'brak obsługi błędu' }] },
        'file bezwzględny': { id: 'x', role: 'verifier', ruleHits: [{ ruleId: 'a1', file: '/etc/passwd' }] },
        'file z .. na początku': { id: 'x', role: 'verifier', ruleHits: [{ ruleId: 'a1', file: '../secret.ts' }] },
        'file z .. w środku': { id: 'x', role: 'verifier', ruleHits: [{ ruleId: 'a1', file: 'src/../../secret.ts' }] },
        'file z .. na końcu': { id: 'x', role: 'verifier', ruleHits: [{ ruleId: 'a1', file: 'src/..' }] },
        'file z backslashem': { id: 'x', role: 'verifier', ruleHits: [{ ruleId: 'a1', file: 'src\\a.ts' }] },
        'file pusty': { id: 'x', role: 'verifier', ruleHits: [{ ruleId: 'a1', file: '' }] },
        'file ze znakiem sterującym': { id: 'x', role: 'verifier', ruleHits: [{ ruleId: 'a1', file: 'src/a\u0000.ts' }] },
        'file dłuższy niż 200 znaków': { id: 'x', role: 'verifier', ruleHits: [{ ruleId: 'a1', file: 'src/' + 'a'.repeat(197) }] },
        'file nie jest napisem': { id: 'x', role: 'verifier', ruleHits: [{ ruleId: 'a1', file: 42 }] },
        'pole spoza schematu w ustaleniu': { id: 'x', role: 'verifier', ruleHits: [{ ruleId: 'a1', text: 'treść ustalenia' }] },
        'line = 0': { id: 'x', role: 'verifier', ruleHits: [{ ruleId: 'a1', line: 0 }] },
        'ponad 50 ustaleń': { id: 'x', role: 'verifier', ruleHits: Array.from({ length: 51 }, () => ({ ruleId: 'a1' })) },
        'rulesChecked ujemne': { id: 'x', role: 'verifier', rulesChecked: -1 },
      };
      for (const [name, step] of Object.entries(bad)) if (!t.validateEvent(mk(step)).length) return `„${name}" przeszło walidację`;
      // review-panel liczy findings jako liczbę i nie przyjmuje ruleHits.
      const rp = t.buildEvent({ kind: 'step.end', process: 'review-panel', project: 'demo', runId: 'rp-1', outcome: 'ok', step: { id: 'eagle', role: 'eagle', findings: 1, ruleHits: [] } });
      if (!t.validateEvent(rp).length) return 'ruleHits w review-panel przeszło walidację';
      return null;
    },
  },
  {
    name: 'rule-hits-file-keeps-relative-posix-paths-only',
    run(t, L) {
      // TASK-OBS-019: `file` przechodzi normalizację w konwerterze. Poprawna względna ścieżka zostaje (`./` obcięte),
      // niepewna (bezwzględna, `..`, backslash, nie napis, za długa) znika, a samo ustalenie zostaje: liczba ma być prawdziwa.
      const step = { type: 'step', runId: 'wf_rh-file', agentId: 'v1', label: 'domain:rules-verify', outcome: 'NO-GO', ts: '2026-11-11T10:00:01.000Z',
        workflowName: 'orchestrate', agentType: 'x-agent', model: 'claude-sonnet-5-5', attempt: 1, toolCalls: 1, durationMs: 1,
        inputTokens: 1, outputTokens: 1, cacheReadTokens: 1, cacheWriteTokens: 1, costUsd: 0.1,
        ruleHits: [
          { ruleId: 'a1', line: 4, file: 'src/a/b.ts' },
          { ruleId: 'a2', file: './src/c.ts' },
          { ruleId: 'a3', file: '/etc/passwd' },
          { ruleId: 'a4', file: '../x.ts' },
          { ruleId: 'a5', file: 'src\\a.ts' },
          { ruleId: 'a6', file: 42 },
          { ruleId: 'a7', file: 'src/' + 'a'.repeat(200) },
          { ruleId: 'a8', file: '  src/d.ts  ' },
        ] };
      const [ev] = L.legacyRunToEvents({ steps: [step], run: null, project: 'demo' }).filter((e) => e.kind === 'step.end');
      const err = t.validateEvent(t.buildEvent(ev));
      if (err.length) return 'zdarzenie niezgodne ze schematem: ' + err.join('; ');
      const got = JSON.stringify(ev.step.ruleHits);
      const want = JSON.stringify([
        { ruleId: 'a1', line: 4, file: 'src/a/b.ts' }, { ruleId: 'a2', file: 'src/c.ts' }, { ruleId: 'a3' }, { ruleId: 'a4' },
        { ruleId: 'a5' }, { ruleId: 'a6' }, { ruleId: 'a7' }, { ruleId: 'a8', file: 'src/d.ts' },
      ]);
      return got === want ? null : `ruleHits:\n  ${got}\noczekiwano\n  ${want}`;
    },
  },
  {
    name: 'legacy-converter-carries-rule-hits-for-verdict-steps-only',
    run(t, L) {
      const at = (s) => `2026-11-10T10:00:${String(s).padStart(2, '0')}.000Z`;
      const step = (agentId, label, outcome, s, extra = {}) => ({ type: 'step', runId: 'wf_rh-1', agentId, label, outcome, ts: at(s),
        workflowName: 'orchestrate', agentType: 'x-agent', model: 'claude-sonnet-5-5', attempt: 1, toolCalls: 3, durationMs: 1000,
        inputTokens: 1, outputTokens: 2, cacheReadTokens: 3, cacheWriteTokens: 4, costUsd: 0.1, ...extra });
      const hits = [{ ruleId: 'a1', line: 4 }, { ruleId: 'Wolny tekst!' }];
      const steps = [
        step('i1', 'domain:rules-impl', 'ok', 1, { ruleHits: hits }), // implementer: pole ignorowane
        step('v1', 'domain:rules-verify', 'NO-GO', 2, { ruleHits: hits, rulesChecked: 9 }),
        step('v2', 'domain:rules-verify', 'GO', 3, { ruleHits: [] }),
        step('v3', 'domain:rules-verify', 'GO', 4), // weryfikator, który nie raportował strukturalnie
        step('p1', 'final-checks', 'ok', 5, { agentType: null, ruleHits: hits }), // sonda: pole ignorowane
        step('g1', 'final-gate', 'NO-GO', 6, { ruleHits: [{ ruleId: 'onfailed-requires-onworkerevent' }], rulesChecked: 3 }),
      ];
      const evs = L.legacyRunToEvents({ steps, run: null, project: 'demo' }).filter((e) => e.kind === 'step.end');
      const bad = evs.map((f) => t.validateEvent(t.buildEvent(f))).find((e) => e.length);
      if (bad) return 'zdarzenie niezgodne ze schematem: ' + bad.join('; ');
      const by = Object.fromEntries(evs.map((e, i) => [steps[i].agentId, e]));
      if ('ruleHits' in by.i1.step || 'ruleHits' in by.p1.step) return 'implementer lub sonda dostały ruleHits';
      const want = JSON.stringify([{ ruleId: 'a1', line: 4 }, { ruleId: 'new' }]);
      if (JSON.stringify(by.v1.step.ruleHits) !== want || by.v1.step.rulesChecked !== 9) return 'weryfikator: ' + JSON.stringify(by.v1.step);
      if (!Array.isArray(by.v2.step.ruleHits) || by.v2.step.ruleHits.length !== 0) return 'pusta lista ustaleń zgubiona';
      if ('ruleHits' in by.v3.step || 'rulesChecked' in by.v3.step) return 'brak raportu zamienił się w pole';
      if (by.g1.step.role !== 'gate' || by.g1.step.ruleHits[0].ruleId !== 'onfailed-requires-onworkerevent' || by.g1.step.rulesChecked !== 3) return 'bramka: ' + JSON.stringify(by.g1.step);
      return null;
    },
  },
  {
    // ORC-180: czerwone `dep:validate` zapisuje się pod własną nazwą, a nie jako `lint`/`typecheck` albo cisza
    name: 'probe-checks-carry-dep-validate-through-the-whitelist-and-the-schema',
    run(t, L, R) {
      const norm = R.normalizeProbeChecks({ typecheck: 'pass', tests: 'pass', depValidate: 'fail', depValidateReport: 'error x: a → b' });
      if (JSON.stringify(norm) !== JSON.stringify({ typecheck: 'pass', tests: 'pass', depValidate: 'fail' })) return 'normalizeProbeChecks gubi depValidate albo przepuszcza raport: ' + JSON.stringify(norm);
      if (R.normalizeProbeChecks({ depValidate: 'green' }) !== null) return 'wartość spoza pass|fail|skipped przeszła przez normalizeProbeChecks';
      const mk = (checks) => t.buildEvent({ kind: 'step.end', process: 'orchestrate', project: 'demo', runId: 'wf_dv', outcome: 'ok', step: { id: 'domain:u:probe#1', role: 'probe', checks } });
      const ok = t.validateEvent(mk({ typecheck: 'pass', tests: 'pass', depValidate: 'fail' }));
      if (ok.length) return 'checks.depValidate odrzucone przez schemat: ' + ok.join('; ');
      if (!t.validateEvent(mk({ depValidate: 'green' })).length) return 'schemat przyjął depValidate spoza pass|fail|skipped';
      return null;
    },
  },
  {
    name: 'probe-checks-only-in-probe-steps-and-pair-with-verifier-by-unit-and-attempt',
    run(t, L) {
      // TASK-OBS-018: wynik sondy w zdarzeniu (inaczej `ok` jest nieodróżnialne od zielonego) i parowanie z werdyktem.
      const mk = (step) => t.buildEvent({ kind: 'step.end', process: 'orchestrate', project: 'demo', runId: 'wf_pc', outcome: 'ok', step });
      const checks = { typecheck: 'pass', tests: 'pass', lint: 'fail', conformance: 'skipped', projectLint: 'fail', shadowLint: 'fail' };
      const e = t.validateEvent(mk({ id: 'domain:u:probe#1', role: 'probe', checks }));
      if (e.length) return 'poprawny checks w sondzie odrzucony: ' + e.join('; ');
      const bad = {
        'checks w weryfikatorze': { id: 'x', role: 'verifier', checks },
        'checks bez roli': { id: 'x', checks },
        'wartość spoza pass|fail|skipped': { id: 'x', role: 'probe', checks: { lint: 'green' } },
        'nieznane pole kontroli': { id: 'x', role: 'probe', checks: { coverage: 'pass' } },
      };
      for (const [name, step] of Object.entries(bad)) if (!t.validateEvent(mk(step)).length) return `„${name}" przeszło walidację`;
      // Parowanie z konwertera: ten sam group + unit + attempt (id różni się tylko rolą).
      const at = (s) => `2026-11-10T11:00:${String(s).padStart(2, '0')}.000Z`;
      const rec = (agentId, label, outcome, s, extra = {}) => ({ type: 'step', runId: 'wf_pc-1', agentId, label, outcome, ts: at(s),
        workflowName: 'orchestrate', agentType: 'x-agent', model: 'claude-sonnet-5-5', attempt: 1, toolCalls: 1, durationMs: 1,
        inputTokens: 1, outputTokens: 1, cacheReadTokens: 1, cacheWriteTokens: 1, costUsd: 0.1, ...extra });
      const steps = [
        rec('i1', 'domain:rules-impl', 'ok', 1),
        rec('p1', 'domain:rules-checks-1', 'ok', 2, { agentType: 'x-probe', checks, ruleHits: [{ ruleId: 'a1' }] }),
        rec('v1', 'domain:rules-verify', 'NO-GO', 3, { ruleHits: [{ ruleId: 'a1', line: 4 }] }),
      ];
      const evs = L.legacyRunToEvents({ steps, run: null, project: 'demo' }).filter((x) => x.kind === 'step.end');
      const bad2 = evs.map((f) => t.validateEvent(t.buildEvent(f))).find((x) => x.length);
      if (bad2) return 'zdarzenie niezgodne ze schematem: ' + bad2.join('; ');
      const probe = evs.find((x) => x.step.role === 'probe'); const ver = evs.find((x) => x.step.role === 'verifier');
      if (JSON.stringify(probe.step.checks) !== JSON.stringify(checks)) return 'sonda: ' + JSON.stringify(probe.step);
      if ('ruleHits' in probe.step) return 'sonda dostała ruleHits';
      if ('checks' in ver.step || 'checks' in evs.find((x) => x.step.role === 'implementer').step) return 'checks poza sondą';
      if (probe.step.id.replace(':probe#', ':verifier#') !== ver.step.id) return `sonda i weryfikator nie parują się po id: ${probe.step.id} / ${ver.step.id}`;
      if (probe.step.attempt !== ver.step.attempt) return 'inna próba sondy i weryfikatora';
      if (!(probe.step.checks.lint === 'fail' && ver.step.ruleHits[0].ruleId === 'a1')) return 'nie da się odtworzyć pary: czerwona sonda + flagowana reguła';
      return null;
    },
  },
  {
    name: 'run-field-only-in-run-start-with-closed-values',
    // TASK-OBS-020: addytywne pole `run` (numer, powód, flagi) — stare zdarzenia bez niego muszą nadal przechodzić.
    run(t) {
      const base = { kind: 'run.start', process: 'orchestrate', project: 'demo', runId: 'wf_x', taskRef: 'TS-X-001' };
      const ok = (f) => t.validateEvent(t.buildEvent({ ...base, ...f }));
      const flags = { gateDelta: true, gateDiff: false, gateR2Model: 'sonnet', delegation: 'on', delegationHoldout: 0.3 };
      if (ok({}).length) return 'stary run.start bez `run` odrzucony: ' + ok({}).join('; ');
      for (const reason of ['first', 'resume', 'redo', 'rerun']) {
        const e = ok({ run: { seq: 2, reason, flags } });
        if (e.length) return `run.reason=${reason} odrzucone: ${e.join('; ')}`;
      }
      if (ok({ run: { seq: 1 } }).length || ok({ run: { reason: 'first' } }).length || ok({ run: { flags: { gateDiff: true } } }).length) return 'częściowy `run` odrzucony';
      const bad = {
        'powód spoza listy': { run: { seq: 1, reason: 'retry' } },
        'seq 0': { run: { seq: 0, reason: 'first' } },
        'seq ułamkowy': { run: { seq: 1.5 } },
        'nieznana flaga': { run: { flags: { gateMagic: true } } },
        'gateR2Model spoza listy': { run: { flags: { gateR2Model: 'opus' } } },
        'delegation spoza listy': { run: { flags: { delegation: 'holdout' } } },
        'holdout > 0.5': { run: { flags: { delegationHoldout: 0.9 } } },
        'pole spoza schematu w run': { run: { seq: 1, taskRef: 'TS-X-001' } },
      };
      for (const [name, f] of Object.entries(bad)) if (!ok(f).length) return `„${name}" przeszło walidację`;
      // `run` wolno tylko w run.start
      const run = { seq: 1, reason: 'first' };
      const step = { kind: 'step.end', process: 'orchestrate', project: 'demo', runId: 'wf_x', outcome: 'ok', step: { id: 'a' }, run };
      if (!t.validateEvent(t.buildEvent(step)).length) return '`run` w step.end przeszło walidację';
      if (!t.validateEvent(t.buildEvent({ kind: 'run.end', process: 'orchestrate', project: 'demo', runId: 'wf_x', outcome: 'ok', run })).length) return '`run` w run.end przeszło walidację';
      return null;
    },
  },
  {
    name: 'metrics-turns-and-first-turn-tokens-are-optional-non-negative-integers',
    run(t) {
      const mk = (m) => t.buildEvent({ kind: 'step.end', process: 'orchestrate', project: 'demo', runId: 'wf_x', outcome: 'ok', step: { id: 'a' }, m });
      if (t.validateEvent(mk({ toolCalls: 3, costUsd: 0.1 })).length) return 'stare `m` bez turns odrzucone';
      if (t.validateEvent(mk({ turns: 12, firstTurnTokens: 28000 })).length) return 'poprawne turns/firstTurnTokens odrzucone';
      if (t.validateEvent(mk({ turns: null, firstTurnTokens: null })).length) return 'null odrzucony (jak reszta pól m)';
      for (const m of [{ turns: -1 }, { turns: 1.5 }, { firstTurnTokens: -5 }, { firstTurnTokens: 'dużo' }]) {
        if (!t.validateEvent(mk(m)).length) return `m=${JSON.stringify(m)} przeszło walidację`;
      }
      return null;
    },
  },
  {
    name: 'legacy-converter-carries-run-meta-turns-and-first-turn-and-leaves-old-records-unchanged',
    run(t, L) {
      const run = { type: 'run', runId: 'wf_rm-1', ts: '2026-11-28T10:00:00.000Z', workflowName: 'orchestrate', taskRef: 'TS-RM-001', status: 'completed', finalVerdict: 'GO', costUsd: 1, totalToolCalls: 2, durationMs: 9 };
      const rec = (extra = {}) => ({ type: 'step', runId: 'wf_rm-1', agentId: 'a1', label: 'domain:rules-impl', outcome: 'ok', ts: '2026-11-28T10:00:01.000Z',
        workflowName: 'orchestrate', agentType: 'x', model: 'claude-sonnet-5-5', attempt: 1, toolCalls: 1, durationMs: 1,
        inputTokens: 1, outputTokens: 1, cacheReadTokens: 1, cacheWriteTokens: 1, costUsd: 0.1, ...extra });
      const meta = { seq: 3, reason: 'redo', flags: { gateDelta: true, gateDiff: false, gateR2Model: 'auto', delegation: 'off' }, secret: 'x' };
      const withNew = L.legacyRunToEvents({ steps: [rec({ turns: 14, firstTurnTokens: 31000 })], run: { ...run, runMeta: meta }, project: 'demo' });
      const bad = withNew.map((f) => t.validateEvent(t.buildEvent(f))).find((e) => e.length);
      if (bad) return 'zdarzenie niezgodne ze schematem: ' + bad.join('; ');
      const start = withNew.find((e) => e.kind === 'run.start');
      const want = { seq: 3, reason: 'redo', flags: { gateDelta: true, gateDiff: false, gateR2Model: 'auto', delegation: 'off' } };
      if (JSON.stringify(start.run) !== JSON.stringify(want)) return `run.start.run: ${JSON.stringify(start.run)} (pole spoza schematu musi odpaść)`;
      const step = withNew.find((e) => e.kind === 'step.end');
      if (step.m.turns !== 14 || step.m.firstTurnTokens !== 31000) return `m: ${JSON.stringify(step.m)}`;
      // Stare rekordy: zdarzenia identyczne jak przed zmianą (brak kluczy, nie null).
      const old = L.legacyRunToEvents({ steps: [rec()], run, project: 'demo' });
      if ('run' in old.find((e) => e.kind === 'run.start')) return 'stary przebieg dostał `run`';
      const om = old.find((e) => e.kind === 'step.end').m;
      if ('turns' in om || 'firstTurnTokens' in om) return `stary krok dostał pola: ${JSON.stringify(om)}`;
      // Śmieci w runMeta nie psują run.start.
      const junk = L.legacyRunToEvents({ steps: [rec()], run: { ...run, runMeta: { seq: 'a', reason: 'x', flags: 5 } }, project: 'demo' });
      if ('run' in junk.find((e) => e.kind === 'run.start')) return 'śmieciowy runMeta trafił do zdarzenia';
      return null;
    },
  },
  {
    name: 'run-reason-first-resume-redo-rerun-from-history-and-layers-done',
    run(t, L, R, RM) {
      const at = (n) => `2026-11-2${n}T10:00:00.000Z`;
      const cases = [
        ['brak historii', { prior: [], layersDone: [] }, { seq: 1, reason: 'first' }],
        ['brak historii, layers_done niepuste', { prior: [], layersDone: ['domain'] }, { seq: 2, reason: 'resume' }],
        ['poprzedni NO_GO', { prior: [{ runId: 'a', ts: at(1), outcome: 'no_go' }] }, { seq: 2, reason: 'redo' }],
        ['poprzedni zatrzymany', { prior: [{ runId: 'a', ts: at(1), outcome: 'halted' }] }, { seq: 2, reason: 'resume' }],
        ['poprzedni zabity', { prior: [{ runId: 'a', ts: at(1), outcome: 'killed' }] }, { seq: 2, reason: 'resume' }],
        ['poprzedni bez run.end', { prior: [{ runId: 'a', ts: at(1), outcome: null }] }, { seq: 2, reason: 'resume' }],
        ['poprzedni ok', { prior: [{ runId: 'a', ts: at(1), outcome: 'ok' }] }, { seq: 2, reason: 'rerun' }],
        ['decyduje NAJNOWSZY przebieg', { prior: [{ runId: 'b', ts: at(3), outcome: 'ok' }, { runId: 'a', ts: at(1), outcome: 'no_go' }] }, { seq: 3, reason: 'rerun' }],
        ['layers_done nie nadpisuje historii', { prior: [{ runId: 'a', ts: at(1), outcome: 'no_go' }], layersDone: ['domain'] }, { seq: 2, reason: 'redo' }],
      ];
      for (const [name, input, want] of cases) {
        const got = RM.classifyRun(input);
        if (got.seq !== want.seq || got.reason !== want.reason) return `${name}: ${JSON.stringify(got)}, oczekiwano ${JSON.stringify(want)}`;
        if (!RM.RUN_REASONS.includes(got.reason)) return `${name}: powód spoza listy`;
      }
      return null;
    },
  },
  {
    name: 'run-history-reads-only-this-task-project-and-process-from-event-files',
    run(t, L, R, RM) {
      const d = fs.mkdtempSync(path.join(os.tmpdir(), 'eval-run-history-'));
      const ev = (o) => JSON.stringify({ v: 1, id: 'x', host: 'h', process: 'orchestrate', project: 'api-1', taskRef: 'TS-A-001', ...o });
      fs.writeFileSync(path.join(d, '2026-10.jsonl'), [
        ev({ kind: 'run.start', runId: 'r1', ts: '2026-10-30T10:00:00.000Z' }),
        ev({ kind: 'run.end', runId: 'r1', ts: '2026-10-30T11:00:00.000Z', outcome: 'no_go' }),
      ].join('\n') + '\n');
      fs.writeFileSync(path.join(d, '2026-11.jsonl'), [
        ev({ kind: 'run.start', runId: 'r2', ts: '2026-11-02T10:00:00.000Z' }),
        ev({ kind: 'run.end', runId: 'r2', ts: '2026-11-02T11:00:00.000Z', outcome: 'NO-GO' }),
        ev({ kind: 'run.start', runId: 'r3', ts: '2026-11-03T10:00:00.000Z' }),
        ev({ kind: 'step.end', runId: 'r3', ts: '2026-11-03T10:30:00.000Z', outcome: 'ok', step: { id: 's' } }),
        ev({ kind: 'run.start', runId: 'other-task', ts: '2026-11-04T10:00:00.000Z', taskRef: 'TS-B-001' }),
        ev({ kind: 'run.start', runId: 'other-project', ts: '2026-11-04T10:00:00.000Z', project: 'api-2' }),
        ev({ kind: 'run.start', runId: 'analyze-1', ts: '2026-11-04T10:00:00.000Z', process: 'analyze' }),
        'to nie jest json "taskRef":"TS-A-001"',
      ].join('\n') + '\n');
      const hist = RM.readRunHistory({ project: 'api-1', taskRef: 'TS-A-001', dir: d });
      const ids = hist.map((h) => h.runId).sort().join(',');
      if (ids !== 'r1,r2,r3') return `historia: ${ids}, oczekiwano r1,r2,r3 (inne zadanie, projekt, proces i śmieci odpadają)`;
      const by = Object.fromEntries(hist.map((h) => [h.runId, h.outcome]));
      if (by.r1 !== 'no_go' || by.r2 !== 'no_go' || by.r3 !== null) return `wyniki: ${JSON.stringify(by)} (NO-GO ma się znormalizować, brak run.end = null)`;
      const got = RM.classifyRun({ prior: hist });
      if (got.seq !== 4 || got.reason !== 'resume') return `klasyfikacja: ${JSON.stringify(got)} (najnowszy r3 nie ma run.end → resume)`;
      const noSelf = RM.readRunHistory({ project: 'api-1', taskRef: 'TS-A-001', dir: d, excludeRunId: 'r3' }).length;
      if (noSelf !== 2) return `excludeRunId: ${noSelf}`;
      if (RM.readRunHistory({ project: 'api-1', taskRef: 'TS-A-001', dir: path.join(d, 'nie-ma') }).length) return 'brak katalogu ma dać pustą historię';
      fs.rmSync(d, { recursive: true, force: true });
      return null;
    },
  },
  {
    name: 'run-flags-reflect-final-options-and-sanitize-drops-everything-else',
    run(t, L, R, RM) {
      const f = RM.buildRunFlags({ gateDelta: true, gateDiff: false, gateR2Model: 'sonnet', delegation: { rules: ['karta#N1'], holdout: 0.3, leanDrop: ['x'] } });
      if (JSON.stringify(f) !== JSON.stringify({ gateDelta: true, gateDiff: false, gateR2Model: 'sonnet', delegation: 'on', delegationHoldout: 0.3 })) return 'flagi włączone: ' + JSON.stringify(f);
      if (JSON.stringify(f).includes('karta#N1') || JSON.stringify(f).includes('leanDrop')) return 'flagi niosą konfigurację projektu (reguły)';
      const off = RM.buildRunFlags({});
      if (JSON.stringify(off) !== JSON.stringify({ gateDelta: false, gateDiff: false, gateR2Model: 'auto', delegation: 'off' })) return 'flagi domyślne: ' + JSON.stringify(off);
      const weird = RM.buildRunFlags({ gateDelta: 'yes', gateR2Model: 'opus', delegation: { rules: [] } });
      if (weird.gateDelta !== false || weird.gateR2Model !== 'auto' || weird.delegation !== 'off') return 'wartości spoza kontraktu nie spadły do domyślnych: ' + JSON.stringify(weird);
      const meta = RM.buildRunMeta({ out: { task: { layersDone: [] }, gateDelta: true }, project: 'p', taskRef: 'T', history: [{ runId: 'a', ts: '2026-11-01T00:00:00.000Z', outcome: 'no_go' }] });
      if (meta.seq !== 2 || meta.reason !== 'redo' || meta.flags.gateDelta !== true) return 'buildRunMeta: ' + JSON.stringify(meta);
      const metaErrors = t.validateEvent(t.buildEvent({ kind: 'run.start', process: 'orchestrate', project: 'p', runId: 'wf_1', run: meta }));
      if (metaErrors.length) return 'meta z prepare nie przechodzi schematu: ' + metaErrors.join('; ');
      if (RM.sanitizeRunMeta(null) !== null || RM.sanitizeRunMeta('x') !== null || RM.sanitizeRunMeta([]) !== null || RM.sanitizeRunMeta({}) !== null) return 'sanitize nie zwraca null dla śmieci';
      const s = RM.sanitizeRunMeta({ seq: 2, reason: 'redo', flags: { gateDelta: 1, gateR2Model: 'sonnet', evil: true }, evil: 1 });
      if (JSON.stringify(s) !== JSON.stringify({ seq: 2, reason: 'redo', flags: { gateR2Model: 'sonnet' } })) return 'sanitize: ' + JSON.stringify(s);
      return null;
    },
  },
  {
    // TASK-ORC-VERIFY-SAMPLING-001 (ORC-179): `run.start` odróżnia warstwę pominiętą przez próbkowanie od zweryfikowanej:
    // flaga `flags.verifySample` (opcja włączona) i `run.verifySkipped` (id pominiętych warstw). Bez opcji zdarzenia bez zmian.
    name: 'verify-sample-flag-and-skipped-layers-reach-run-start-and-are-absent-without-the-option',
    run(t, L, R, RM) {
      const base = { kind: 'run.start', process: 'orchestrate', project: 'demo', runId: 'wf_vs', taskRef: 'TS-X-001' };
      const ok = (run) => t.validateEvent(t.buildEvent({ ...base, run }));
      if (ok({ flags: { verifySample: 0.3 }, verifySkipped: ['application:producer'] }).length) return 'poprawna flaga i lista odrzucone: ' + ok({ flags: { verifySample: 0.3 }, verifySkipped: ['a'] }).join('; ');
      if (ok({ verifySkipped: [] }).length) return 'pusta lista pominiętych (próbkowanie włączone, nic nie pominięto) odrzucona';
      const bad = {
        'verifySample = 0': { flags: { verifySample: 0 } },
        'verifySample = 1': { flags: { verifySample: 1 } },
        'verifySample > 1': { flags: { verifySample: 1.5 } },
        'verifySample tekstem': { flags: { verifySample: '0.3' } },
        'verifySkipped nie tablicą': { verifySkipped: 'a' },
        'verifySkipped z liczbą': { verifySkipped: [1] },
        'verifySkipped > 64': { verifySkipped: Array.from({ length: 65 }, (_, i) => 'l' + i) },
      };
      for (const [name, run] of Object.entries(bad)) if (!ok(run).length) return `„${name}" przeszło walidację`;
      if (!t.validateEvent(t.buildEvent({ ...base, verifySkipped: ['a'] })).length) return '`verifySkipped` poza obiektem `run` przeszło walidację';
      // prepare → flagi: tylko przy włączonej opcji (stare flagi bajt w bajt)
      const off = RM.buildRunFlags({ verifySample: null });
      if (JSON.stringify(off) !== JSON.stringify({ gateDelta: false, gateDiff: false, gateR2Model: 'auto', delegation: 'off' })) return 'flagi bez opcji zmieniły kształt: ' + JSON.stringify(off);
      for (const v of [0, 1, -1, 2, 'x', NaN]) if ('verifySample' in RM.buildRunFlags({ verifySample: v })) return `buildRunFlags przepuścił ${JSON.stringify(v)}`;
      if (RM.buildRunFlags({ verifySample: 0.5 }).verifySample !== 0.5) return 'buildRunFlags zgubił poprawną wartość';
      // sanitize: ważne zostaje (z deduplikacją i odrzuceniem śmieci), pusta lista też, brak pola = brak klucza
      const s = RM.sanitizeRunMeta({ flags: { verifySample: 0.5 }, verifySkipped: ['a:b', 'a:b', 'x y', 5, '', 'c'] });
      if (JSON.stringify(s) !== JSON.stringify({ flags: { verifySample: 0.5 }, verifySkipped: ['a:b', 'c'] })) return 'sanitize: ' + JSON.stringify(s);
      const empty = RM.sanitizeRunMeta({ verifySkipped: [] });
      if (JSON.stringify(empty) !== JSON.stringify({ verifySkipped: [] })) return 'pusta lista pominiętych zgubiona: ' + JSON.stringify(empty);
      if ('verifySkipped' in (RM.sanitizeRunMeta({ seq: 1, verifySkipped: 'a' }) || {})) return 'nietablicowe verifySkipped przeszło sanitize';
      if (RM.sanitizeRunMeta({ flags: { verifySample: 2 } }) !== null) return 'flaga spoza (0, 1) przeszła sanitize';
      // konwerter: run.start dostaje pola, a przebieg bez nich zdarzenie bez klucza
      const run = { type: 'run', runId: 'wf_vs-1', ts: '2026-11-29T10:00:00.000Z', workflowName: 'orchestrate', taskRef: 'TS-VS-001', status: 'completed', finalVerdict: 'GO', costUsd: 1, totalToolCalls: 2, durationMs: 9 };
      const step = { type: 'step', runId: 'wf_vs-1', agentId: 'a1', label: 'domain:rules-impl', outcome: 'ok', ts: '2026-11-29T10:00:01.000Z', workflowName: 'orchestrate', agentType: 'x', model: 'claude-sonnet-5-5', attempt: 1, toolCalls: 1, durationMs: 1, inputTokens: 1, outputTokens: 1, cacheReadTokens: 1, cacheWriteTokens: 1, costUsd: 0.1 };
      const meta = { seq: 1, reason: 'first', flags: { gateDelta: false, gateDiff: false, gateR2Model: 'auto', delegation: 'off', verifySample: 0.4 }, verifySkipped: ['domain:rules'] };
      const evs = L.legacyRunToEvents({ steps: [step], run: { ...run, runMeta: meta }, project: 'demo' });
      const bad2 = evs.map((f) => t.validateEvent(t.buildEvent(f))).find((e) => e.length);
      if (bad2) return 'zdarzenie niezgodne ze schematem: ' + bad2.join('; ');
      const start = evs.find((e) => e.kind === 'run.start');
      if (start.run.flags.verifySample !== 0.4 || JSON.stringify(start.run.verifySkipped) !== JSON.stringify(['domain:rules'])) return 'run.start.run: ' + JSON.stringify(start.run);
      const plain = L.legacyRunToEvents({ steps: [step], run: { ...run, runMeta: { seq: 1, reason: 'first', flags: { gateDelta: false } } }, project: 'demo' }).find((e) => e.kind === 'run.start');
      if ('verifySkipped' in plain.run || 'verifySample' in plain.run.flags) return 'przebieg bez próbkowania dostał pola próbkowania: ' + JSON.stringify(plain.run);
      return null;
    },
  },
  {
    // TASK-ORC-VERIFIER-COMPLETENESS-001 (ORC-181): `run.start.run.flags.verifierScope` rozdziela kohortę pilota od reszty; emitowane tylko w trybie
    // `completeness` (brak pola = pełny zakres), a ustalenia kompletności mają `ruleId` z prefiksem `completeness-` (bez dwukropka: nie „karta:reguła”).
    name: 'verifier-scope-flag-reaches-run-start-only-in-completeness-mode-and-completeness-rule-ids-stay-recognizable',
    run(t, L, R, RM) {
      const base = { kind: 'run.start', process: 'orchestrate', project: 'demo', runId: 'wf_vsc', taskRef: 'TS-X-001' };
      const ok = (flags) => t.validateEvent(t.buildEvent({ ...base, run: { flags } }));
      for (const v of ['completeness', 'full']) if (ok({ verifierScope: v }).length) return `poprawna flaga ${v} odrzucona: ${ok({ verifierScope: v }).join('; ')}`;
      for (const v of ['Completeness', 'kompletnosc', '', true, 1, null]) if (!ok({ verifierScope: v }).length) return `flaga ${JSON.stringify(v)} przeszła walidację`;
      if (!ok({ verifierScopes: 'completeness' }).length) return 'literówka w nazwie flagi przeszła walidację (additionalProperties)';
      // prepare → flagi: tylko `completeness` (stare flagi bajt w bajt przy braku i `full`)
      const legacy = JSON.stringify({ gateDelta: false, gateDiff: false, gateR2Model: 'auto', delegation: 'off' });
      for (const o of [{}, { verifierScope: 'full' }, { verifierScope: undefined }, { verifierScope: 'Completeness' }, { verifierScope: true }, { verifierScope: 'tak' }]) {
        if (JSON.stringify(RM.buildRunFlags(o)) !== legacy) return `flagi dla ${JSON.stringify(o)} zmieniły kształt: ${JSON.stringify(RM.buildRunFlags(o))}`;
      }
      if (RM.buildRunFlags({ verifierScope: 'completeness' }).verifierScope !== 'completeness') return 'buildRunFlags zgubił tryb completeness';
      if (JSON.stringify(RM.buildRunFlags({ verifierScope: 'completeness', verifySample: 0.5 })) !== JSON.stringify({ ...JSON.parse(legacy), verifySample: 0.5, verifierScope: 'completeness' })) return 'tryb completeness i verifySample nie składają się niezależnie';
      // sanitize: znana wartość zostaje, śmieć odpada bez psucia reszty flag
      const s = RM.sanitizeRunMeta({ seq: 1, reason: 'first', flags: { gateDelta: false, verifierScope: 'completeness' } });
      if (JSON.stringify(s) !== JSON.stringify({ seq: 1, reason: 'first', flags: { gateDelta: false, verifierScope: 'completeness' } })) return 'sanitize: ' + JSON.stringify(s);
      if (RM.sanitizeRunMeta({ flags: { verifierScope: 'x' } }) !== null) return 'zła wartość flagi przeszła sanitize';
      if ('verifierScope' in (RM.sanitizeRunMeta({ flags: { gateDelta: true, verifierScope: 'x' } }).flags || {})) return 'zła wartość flagi została obok poprawnych';
      // konwerter: run.start dostaje flagę, a przebieg bez niej zdarzenie bez klucza
      const run = { type: 'run', runId: 'wf_vsc-1', ts: '2026-11-29T10:00:00.000Z', workflowName: 'orchestrate', taskRef: 'TS-VSC-001', status: 'completed', finalVerdict: 'GO', costUsd: 1, totalToolCalls: 2, durationMs: 9 };
      const step = { type: 'step', runId: 'wf_vsc-1', agentId: 'a1', label: 'domain:rules-impl', outcome: 'ok', ts: '2026-11-29T10:00:01.000Z', workflowName: 'orchestrate', agentType: 'x', model: 'claude-sonnet-5-5', attempt: 1, toolCalls: 1, costUsd: 0.1, durationMs: 5 };
      const meta = { seq: 1, reason: 'first', flags: { gateDelta: false, gateDiff: false, gateR2Model: 'auto', delegation: 'off', verifierScope: 'completeness' } };
      const evs = L.legacyRunToEvents({ steps: [step], run: { ...run, runMeta: meta }, project: 'demo' });
      const bad = evs.map((f) => t.validateEvent(t.buildEvent(f))).find((e) => e.length);
      if (bad) return 'zdarzenie niezgodne ze schematem: ' + bad.join('; ');
      if (evs.find((e) => e.kind === 'run.start').run.flags.verifierScope !== 'completeness') return 'run.start.run.flags bez verifierScope';
      const plain = L.legacyRunToEvents({ steps: [step], run: { ...run, runMeta: { seq: 1, reason: 'first', flags: { gateDelta: false } } }, project: 'demo' }).find((e) => e.kind === 'run.start');
      if ('verifierScope' in plain.run.flags) return 'przebieg bez trybu dostał flagę: ' + JSON.stringify(plain.run.flags);
      // ustalenia kompletności: zamknięty zbiór `ruleId` przechodzi normalizację bez zmian i nie liczy się jako „karta:reguła”
      const ids = ['completeness-unit', 'completeness-criteria', 'completeness-decision', 'completeness-scope', 'completeness-tests'];
      const hits = R.normalizeRuleHits(ids.map((ruleId, i) => ({ ruleId, line: i + 1, file: 'src/a.ts' })));
      if (JSON.stringify(hits.map((h) => h.ruleId)) !== JSON.stringify(ids)) return 'normalizeRuleHits zmienił ruleId kompletności: ' + JSON.stringify(hits);
      if (ids.some((id) => !R.SAFE_RULE_ID.test(id) || R.isQualifiedRuleId(id))) return 'ruleId kompletności nie przechodzi SAFE_RULE_ID albo liczy się jako karta:reguła';
      return null;
    },
  },
  // ── ORC-182: diagnostyka czerwonego typechecku sondy (pliki z błędami i liczba błędów, bez treści) ──────────────────
  {
    name: 'typecheck-diagnostics-appear-only-on-a-red-typecheck-and-carry-paths-and-count-without-error-text',
    run(t, L, R) {
      const tsErrors = [
        "src/domain/a.ts(3,5): error TS2322: Type 'string' is not assignable to type 'number'.",
        'src/domain/a.ts(9,1): error TS2304: Cannot find name tajny_klucz.',
        'src/application/b.ts:12:7 - error TS2339: Property x does not exist.',
        'error TS6053: File x not found.',
      ].join('\n');
      const red = R.normalizeProbeChecks({ typecheck: 'fail', tests: 'pass', tsErrors });
      if (red.typecheckErrors !== 4) return 'liczba błędów: ' + JSON.stringify(red);
      if (JSON.stringify(red.typecheckFiles) !== JSON.stringify(['src/domain/a.ts', 'src/application/b.ts'])) return 'pliki (unikalne, kolejność pierwszego wystąpienia): ' + JSON.stringify(red.typecheckFiles);
      if (/TS2322|tajny_klucz|assignable/.test(JSON.stringify(red))) return 'treść błędu trafiła do zdarzenia';
      for (const typecheck of ['pass', 'skipped']) {
        const c = R.normalizeProbeChecks({ typecheck, tests: 'pass', tsErrors });
        if ('typecheckErrors' in c || 'typecheckFiles' in c) return 'diagnostyka przy typecheck=' + typecheck;
      }
      // zgodność wsteczna: wynik sprzed zmiany i czerwony bez tsErrors/tail
      if (JSON.stringify(R.normalizeProbeChecks({ typecheck: 'pass', tests: 'pass', depValidate: 'fail' })) !== JSON.stringify({ typecheck: 'pass', tests: 'pass', depValidate: 'fail' })) return 'wynik zielony zmienił kształt';
      const blind = R.normalizeProbeChecks({ typecheck: 'fail', tests: 'pass' });
      if (blind.typecheckErrors !== 0 || blind.typecheckFiles.length !== 0) return 'czerwony bez linii błędów: ' + JSON.stringify(blind);
      // `tail` zastępuje puste `tsErrors`, jak w silniku
      const viaTail = R.normalizeProbeChecks({ typecheck: 'fail', tests: 'pass', tsErrors: '', tail: 'src/x.ts(1,1): error TS1005: y' });
      if (viaTail.typecheckErrors !== 1 || viaTail.typecheckFiles[0] !== 'src/x.ts') return 'tail nie zastąpił pustego tsErrors: ' + JSON.stringify(viaTail);
      // limit 20 plików, liczba błędów nie jest obcinana do 20
      const many = Array.from({ length: 30 }, (_, i) => `src/m/f${i}.ts(1,1): error TS1: x`).join('\n');
      const cap = R.normalizeProbeChecks({ typecheck: 'fail', tests: 'pass', tsErrors: many });
      if (cap.typecheckFiles.length !== 20 || cap.typecheckErrors !== 30 || R.MAX_TYPECHECK_FILES !== 20) return 'limit plików: ' + cap.typecheckFiles.length + ', błędów ' + cap.typecheckErrors;
      // ścieżki bezwzględne i z `..` nie wchodzą do zdarzenia, a liczba błędów zostaje prawdziwa
      const bad = R.normalizeProbeChecks({ typecheck: 'fail', tests: 'pass', tsErrors: '/home/u/x.ts(1,1): error TS1: a\n../y.ts(1,1): error TS1: b\nsrc/ok.ts(1,1): error TS1: c' });
      if (JSON.stringify(bad.typecheckFiles) !== JSON.stringify(['src/ok.ts']) || bad.typecheckErrors !== 3) return 'ścieżki bezwzględne/z .. : ' + JSON.stringify(bad);
      // drugie przejście przez normalizację (konwerter starszych zdarzeń) niczego nie zmienia
      if (JSON.stringify(R.normalizeProbeChecks(red)) !== JSON.stringify(red)) return 'normalizacja nie jest idempotentna: ' + JSON.stringify(R.normalizeProbeChecks(red));
      // schemat: pola przechodzą, zła postać jest odrzucana, zdarzenie bez pól nadal poprawne
      const mk = (checks) => t.buildEvent({ kind: 'step.end', process: 'orchestrate', project: 'demo', runId: 'wf_tc', outcome: 'no_go', step: { id: 'domain:u:probe#1', role: 'probe', checks } });
      const ok = t.validateEvent(mk(red));
      if (ok.length) return 'schemat odrzucił diagnostykę: ' + ok.join('; ');
      if (t.validateEvent(mk({ typecheck: 'pass', tests: 'pass' })).length) return 'schemat odrzucił wynik bez diagnostyki';
      if (!t.validateEvent(mk({ typecheck: 'fail', typecheckFiles: Array.from({ length: 21 }, (_, i) => 'a' + i + '.ts') })).length) return 'schemat przyjął 21 plików';
      if (!t.validateEvent(mk({ typecheck: 'fail', typecheckErrors: -1 })).length) return 'schemat przyjął ujemną liczbę błędów';
      if (!t.validateEvent(mk({ typecheck: 'fail', typecheckFiles: ['a.ts'], tsErrors: 'x' })).length) return 'schemat przyjął surowe tsErrors';
      return null;
    },
  },
  {
    // parser jest kopią `typecheckErrorPaths` z szablonu: te same wejścia muszą dawać te same liczby i ścieżki
    name: 'typecheck-diagnostics-parse-like-the-engine',
    run(t, L, R, RM, ENGINE) {
      const samples = [
        "src/a.ts(3,5): error TS2322: x\nsrc/b.tsx:4:1 - error TS2304: y\nFound 2 errors in 2 files.",
        'engine/a.py:12: error: Incompatible types\nengine/a.py:13: note: see\nb.pyi:4:9 - error: zły',
        '  error • Undefined name x • lib/a.dart:12:5 • undefined_identifier\n  info • coś • lib/b.dart:1:1 • x',
        'error: Cannot find implementation or library stub\nnic tu nie ma',
        '',
        'src/m.mts(1,2): error TS1: a\nsrc/c.cts(3,4): error TS2: b',
      ];
      for (const text of samples) {
        const want = ENGINE.typecheckErrorPaths(text);
        const got = R.typecheckDiagnostics({ typecheck: 'fail', tsErrors: text });
        const wantFiles = [...new Set(want.paths)].slice(0, 20);
        if (got.typecheckErrors !== want.total || JSON.stringify(got.typecheckFiles) !== JSON.stringify(wantFiles)) {
          return 'rozbieżność z silnikiem dla ' + JSON.stringify(text.slice(0, 60)) + ': ' + JSON.stringify(got) + ' vs ' + JSON.stringify({ total: want.total, paths: wantFiles });
        }
      }
      return null;
    },
  },
];

(async () => {
  const t = await import(LIB);
  const L = await import(path.join(REPO, 'scripts', 'lib', 'telemetry-legacy.mjs'));
  const R = await import(path.join(REPO, 'scripts', 'lib', 'telemetry-rules.mjs'));
  const RM = await import(path.join(REPO, 'scripts', 'lib', 'run-meta.mjs'));
  const ENGINE = (await import(path.join(REPO, 'scripts', 'workflow', 'orchestrate-core.mjs'))).default;
  let failed = 0;
  for (const test of tests) {
    let err;
    try { err = await test.run(t, L, R, RM, ENGINE); } catch (e) { err = 'wyjątek: ' + (e && e.stack || e); }
    console.log(`  ${err ? '❌' : '✅'} ${test.name}${err ? ' — ' + err : ''}`);
    if (err) failed++;
  }
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(`\n${tests.length - failed}/${tests.length} passed`);
  process.exit(failed ? 1 : 0);
})();
