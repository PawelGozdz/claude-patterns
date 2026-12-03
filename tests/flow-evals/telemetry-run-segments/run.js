#!/usr/bin/env node
/**
 * tests/flow-evals/telemetry-run-segments/run.js — eval L1 dla telemetrii wznowień Workflow
 * (TASK-ORC-RUN-RESUME-TELEMETRY-001).
 *
 * DLACZEGO (2026-11-29): przebieg api-5 (`wf_9503e6de-dd6`) miał siedem startów Workflow, a telemetria jedno
 * `run.start` i jedno `run.end`, w dodatku `ok` po segmencie zatrzymanym na BLOCKED_BY_PRIOR. Wznowienie zachowuje
 * runId i nadpisuje `wf_*.json`, a id zdarzeń wynikało z samego runId, więc kolejne starty ginęły w deduplikacji.
 *
 * Wszystko syntetyczne (projekt `demo-seg`, task TS-SEG-001), w katalogach tymczasowych (CLAUDE_TELEMETRY_DIR, HOME).
 * Kontrakty:
 *   1. siedem startów jednego runId → siedem run.start i siedem run.end, segment 2..7, rosnące seq, powód z wyniku poprzedniego
 *   2. wynik segmentu: zatrzymanie warstwy = halted z przyczyną, killed, no_go, ok tylko przy GO bramki końcowej
 *   3. koszt run.end = koszt świeżych kroków segmentu; suma po segmentach = suma po krokach; cache nie dubluje kroków
 *   4. taskRef i engine dziedziczone po innych segmentach (segment ubity nie ma `result`)
 *   5. readRunHistory: jeden wpis na start, a po zatrzymanym segmencie prepare dostaje resume, po GO rerun
 *   6. rollup przypisuje koszt do powodu segmentu; blok tasks liczy starty i kroki bez taskRef
 *   7. zgodność wsteczna: bez `siblings` id i pola jak przed zmianą, stare zdarzenia liczą się tak samo
 *   8. collector end-to-end na fałszywym HOME: trzy snapshoty jednego runId (w tym z mniejszą liczbą agentów)
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const REPO = path.resolve(__dirname, '..', '..', '..');
const lib = (f) => path.join(REPO, 'scripts', 'lib', f);
const COLLECT = path.join(REPO, 'scripts', 'workflow-metrics-collect.mjs');

const eventsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'eval-segments-'));
process.env.CLAUDE_TELEMETRY_DIR = eventsDir;

const RUN = 'wf_seven-1';
const TASK = 'TS-SEG-001';
const PROJECT = 'demo-seg';
const MODEL = 'claude-sonnet-5-5';
const T0 = Date.UTC(2026, 10, 28, 10, 0, 0);
const at = (min) => new Date(T0 + min * 60000).toISOString();
const round6 = (n) => Math.round(n * 1e6) / 1e6;

// Siedem startów jak w api-5: zatrzymania, ubicia, NO_GO bramki i finalne GO. `fresh` = [agentId, koszt]; `cached` = agenci z poprzednich segmentów.
const SEGMENTS = [
  { id: 't1', halt: { status: 'BLOCKED_BY_PRIOR', layer: 'domain' }, runMeta: { seq: 1, reason: 'first', flags: { gateDelta: true } }, taskRef: TASK, engine: 'af52213', fresh: [['a1', 1.0], ['a2', 0.5]], want: { outcome: 'halted', cause: 'other', reason: 'first' } },
  { id: 't2', halt: { status: 'ESCALATE_AND_HALT', layer: 'application', cause: 'code' }, runMeta: { seq: 2, reason: 'rerun' }, taskRef: TASK, engine: 'af52213', fresh: [['a3', 2.0]], want: { outcome: 'halted', cause: 'verifier', reason: 'resume' } },
  { id: 't3', status: 'killed', runMeta: null, taskRef: null, engine: null, fresh: [['a4', 0.7]], want: { outcome: 'killed', reason: 'resume' } },
  { id: 't4', halt: { status: 'BLOCKED_BY_PRIOR', layer: 'infrastructure' }, runMeta: null, taskRef: TASK, engine: 'af52213', fresh: [['a5', 0.4]], want: { outcome: 'halted', cause: 'other', reason: 'resume' } },
  { id: 't5', finalVerdict: 'NO_GO', runMeta: null, taskRef: TASK, engine: 'af52213', fresh: [['a6', 3.0]], want: { outcome: 'no_go', reason: 'resume' } },
  { id: 't6', status: 'killed', runMeta: null, taskRef: null, engine: null, fresh: [['a7', 1.2]], want: { outcome: 'killed', reason: 'redo' } },
  { id: 't7', finalVerdict: 'GO', runMeta: null, taskRef: TASK, engine: 'af52213', fresh: [['a8', 2.5]], want: { outcome: 'ok', reason: 'resume' } },
];

const stepRec = (agentId, outcome, cost, tsIso) => ({
  type: 'step', runId: RUN, agentId, label: `domain:u-${agentId}-impl`, outcome, ts: tsIso, workflowName: 'orchestrate',
  agentType: 'x-implementer', model: MODEL, attempt: 1, toolCalls: 3, durationMs: 1000, costUsd: cost,
});

// Snapshoty tak, jak zapisałby je collector: rekord `run` + rekordy `step` (agenci z cache z kosztem 0 i starym ts).
function buildSnapshots() {
  const stepTs = new Map();
  const seen = [];
  return SEGMENTS.map((seg, k) => {
    const start = k * 10;
    const fresh = seg.fresh.map(([id, cost], i) => { stepTs.set(id, at(start + 1 + i)); return stepRec(id, 'ok', cost, stepTs.get(id)); });
    const cached = seen.map((id) => stepRec(id, 'cached', 0, stepTs.get(id)));
    seg.fresh.forEach(([id]) => seen.push(id));
    const run = {
      type: 'run', runId: RUN, taskId: seg.id, workflowName: 'orchestrate', ts: at(start + 8), startedAt: at(start),
      status: seg.status || 'completed', escalatedAt: null,
      totalToolCalls: 999, // wf.totalToolCalls obejmuje agentów z cache — nie może trafić do run.end
      durationMs: 480000, costUsd: round6(seg.fresh.reduce((s, [, c]) => s + c, 0)),
      taskRef: seg.taskRef, engine: seg.engine, runMeta: seg.runMeta, plan: null,
      finalVerdict: seg.finalVerdict || null,
      endedAt: seg.finalVerdict ? 'final-gate' : (seg.halt ? 'layer' : 'complete'),
      haltLayer: seg.halt ? seg.halt.layer : null, haltCause: seg.halt && seg.halt.cause ? seg.halt.cause : null,
      haltStatus: seg.halt ? seg.halt.status : null,
    };
    return { seg, run, steps: [...cached, ...fresh] };
  });
}

// Zdarzenia siedmiu segmentów zapisane przez appendEventsDedup, kolejno jak kolejne zbiory collectora.
let shared = null;
function sevenStarts(ctx) {
  if (shared) return shared;
  const { t, L } = ctx;
  const siblings = [];
  const rejected = [];
  const snaps = buildSnapshots();
  for (const s of snaps) {
    const fields = L.legacyRunToEvents({ steps: s.steps, run: s.run, project: PROJECT, siblings: [...siblings] });
    const res = t.appendEventsDedup(fields);
    rejected.push(...res.rejected);
    siblings.push(s.run);
  }
  const events = t.readEvents(t.eventsFileFor(at(0))).filter((e) => e.runId === RUN);
  shared = { events, rejected, snaps };
  return shared;
}

const kinds = (events, kind) => events.filter((e) => e.kind === kind).sort((a, b) => a.ts.localeCompare(b.ts));

const tests = [
  {
    name: 'seven-starts-give-seven-run-starts-and-ends',
    run(ctx) {
      const { events, rejected } = sevenStarts(ctx);
      if (rejected.length) return 'schemat odrzucił: ' + JSON.stringify(rejected[0]);
      const starts = kinds(events, 'run.start');
      const ends = kinds(events, 'run.end');
      if (starts.length !== 7 || ends.length !== 7) return `starty ${starts.length}, końce ${ends.length}, oczekiwano 7 i 7`;
      if ('segment' in (starts[0].run || {})) return 'segment 1 nie powinien mieć pola segment (brak = 1)';
      const segs = starts.slice(1).map((s) => s.run && s.run.segment);
      if (JSON.stringify(segs) !== '[2,3,4,5,6,7]') return 'segmenty: ' + JSON.stringify(segs);
      const seqs = starts.map((s) => s.run && s.run.seq);
      if (JSON.stringify(seqs) !== '[1,2,3,4,5,6,7]') return 'seq: ' + JSON.stringify(seqs);
      const reasons = starts.map((s) => s.run && s.run.reason);
      const want = SEGMENTS.map((s) => s.want.reason);
      if (JSON.stringify(reasons) !== JSON.stringify(want)) return `powody ${JSON.stringify(reasons)}, oczekiwano ${JSON.stringify(want)} (runMeta snapshotu t2 miał błędne rerun)`;
      if (new Set(events.map((e) => e.id)).size !== events.length) return 'zdublowane id zdarzeń';
      return null;
    },
  },
  {
    name: 'segment-outcome-halted-killed-no-go-ok',
    run(ctx) {
      const ends = kinds(sevenStarts(ctx).events, 'run.end');
      for (let i = 0; i < 7; i++) {
        const w = SEGMENTS[i].want;
        if (ends[i].outcome !== w.outcome) return `segment ${i + 1}: ${ends[i].outcome}, oczekiwano ${w.outcome}`;
        if ((ends[i].cause || null) !== (w.cause || null)) return `segment ${i + 1}: cause ${ends[i].cause}, oczekiwano ${w.cause || null}`;
      }
      const oks = ends.filter((e) => e.outcome === 'ok').length;
      if (oks !== 1) return `ok ma mieć tylko segment kończący GO bramki, jest ${oks}`;
      return null;
    },
  },
  {
    name: 'segment-cost-comes-from-its-fresh-steps-and-cache-does-not-duplicate',
    run(ctx) {
      const { events } = sevenStarts(ctx);
      const ends = kinds(events, 'run.end');
      const want = SEGMENTS.map((s) => round6(s.fresh.reduce((sum, [, c]) => sum + c, 0)));
      const got = ends.map((e) => e.m.costUsd);
      if (JSON.stringify(got) !== JSON.stringify(want)) return `koszty segmentów ${JSON.stringify(got)}, oczekiwano ${JSON.stringify(want)}`;
      const steps = events.filter((e) => e.kind === 'step.end');
      if (steps.length !== 8) return `kroków ${steps.length}, oczekiwano 8 (agenci z cache nie mogą dublować zdarzeń)`;
      if (steps.some((e) => e.outcome === 'cached')) return 'krok z cache wszedł do zdarzeń';
      const stepSum = round6(steps.reduce((s, e) => s + e.m.costUsd, 0));
      const endSum = round6(got.reduce((s, c) => s + c, 0));
      if (stepSum !== endSum) return `suma kroków ${stepSum} ≠ suma run.end ${endSum}`;
      // toolCalls: segment z cache liczy tylko świeże kroki (3 na krok), nie wf.totalToolCalls (999)
      if (ends.slice(1).some((e) => e.m.toolCalls !== 3)) return 'toolCalls segmentu z cache: ' + JSON.stringify(ends.map((e) => e.m.toolCalls));
      return null;
    },
  },
  {
    name: 'killed-segment-inherits-taskref-and-engine',
    run(ctx) {
      const { events } = sevenStarts(ctx);
      const missing = events.filter((e) => !e.taskRef);
      if (missing.length) return `${missing.length} zdarzeń bez taskRef: ${missing.map((e) => `${e.kind}/${e.step ? e.step.id : ''}`).join(', ')}`;
      const start3 = kinds(events, 'run.start')[2];
      if (start3.engine !== 'af52213') return 'segment ubity bez silnika: ' + JSON.stringify(start3.engine);
      if (!start3.run || start3.run.flags?.gateDelta !== true) return 'flagi nie odziedziczone: ' + JSON.stringify(start3.run);
      return null;
    },
  },
  {
    name: 'run-history-gives-one-entry-per-start-and-resume-after-halt',
    run(ctx) {
      const { RM, t, L } = ctx;
      sevenStarts(ctx);
      const hist = RM.readRunHistory({ project: PROJECT, taskRef: TASK });
      const outcomes = hist.map((h) => h.outcome);
      const want = SEGMENTS.map((s) => s.want.outcome);
      if (JSON.stringify(outcomes) !== JSON.stringify(want)) return `historia ${JSON.stringify(outcomes)}, oczekiwano ${JSON.stringify(want)}`;
      // Stan po pierwszym segmencie (zatrzymanym): prepare ma dać resume, nie rerun (błąd z api-5).
      const dir2 = fs.mkdtempSync(path.join(os.tmpdir(), 'eval-segments-hist-'));
      const snaps = buildSnapshots();
      const fields = L.legacyRunToEvents({ steps: snaps[0].steps, run: snaps[0].run, project: PROJECT, siblings: [] });
      const prev = process.env.CLAUDE_TELEMETRY_DIR;
      process.env.CLAUDE_TELEMETRY_DIR = dir2;
      try { t.appendEventsDedup(fields); } finally { process.env.CLAUDE_TELEMETRY_DIR = prev; }
      const after1 = RM.classifyRun({ prior: RM.readRunHistory({ project: PROJECT, taskRef: TASK, dir: dir2 }) });
      fs.rmSync(dir2, { recursive: true, force: true });
      if (after1.reason !== 'resume' || after1.seq !== 2) return 'po zatrzymanym segmencie: ' + JSON.stringify(after1);
      const afterAll = RM.classifyRun({ prior: hist });
      if (afterAll.reason !== 'rerun' || afterAll.seq !== 8) return 'po segmencie GO: ' + JSON.stringify(afterAll);
      return null;
    },
  },
  {
    name: 'rollup-attributes-cost-to-segment-reason-and-tasks-count-starts',
    run(ctx) {
      const { events } = sevenStarts(ctx);
      const { R, TK } = ctx;
      const [day] = [...R.buildRollups(events).values()];
      const byReason = (reason) => day.reasons[reason].orchestrate;
      const sum = (ids) => round6(SEGMENTS.filter((s) => ids.includes(s.id)).reduce((a, s) => a + s.fresh.reduce((x, [, c]) => x + c, 0), 0));
      if (byReason('first').started !== 1 || byReason('resume').started !== 5 || byReason('redo').started !== 1) return 'starty wg powodu: ' + JSON.stringify(day.reasons);
      const cost = (r) => round6(byReason(r).costUsd);
      if (cost('first') !== sum(['t1']) || cost('resume') !== sum(['t2', 't3', 't4', 't5', 't7']) || cost('redo') !== sum(['t6'])) {
        return `koszt wg powodu first/resume/redo: ${cost('first')}/${cost('resume')}/${cost('redo')}`;
      }
      const eng = day.engines.af52213.orchestrate;
      if (eng.started !== 7) return 'silnik dziedziczony przez segmenty ubite: started ' + eng.started;
      const [blocks] = [...TK.buildTaskBlocks(events).values()];
      const rec = blocks[TASK];
      if (!rec || rec.runs !== 7) return 'blok tasks: runs ' + (rec && rec.runs) + ', oczekiwano 7 startów';
      const total = round6(SEGMENTS.reduce((a, s) => a + s.fresh.reduce((x, [, c]) => x + c, 0), 0));
      if (rec.costUsd !== total || rec.stepsWithoutCost !== 0) return `blok tasks: koszt ${rec.costUsd} (oczekiwano ${total}), bez kosztu ${rec.stepsWithoutCost}`;
      return null;
    },
  },
  {
    name: 'single-start-run-is-unchanged-ids-fields-and-old-events-count-as-before',
    run(ctx) {
      const { L, TK, R, t } = ctx;
      const snap = buildSnapshots()[0];
      const plain = L.legacyRunToEvents({ steps: snap.steps, run: snap.run, project: PROJECT });
      const withEmpty = L.legacyRunToEvents({ steps: snap.steps, run: snap.run, project: PROJECT, siblings: [] });
      if (JSON.stringify(plain) !== JSON.stringify(withEmpty)) return 'pusta lista siblings zmienia wynik';
      const start = plain.find((e) => e.kind === 'run.start');
      const end = plain.find((e) => e.kind === 'run.end');
      if (start.id !== t.deterministicId(`${RUN}::start`) || end.id !== t.deterministicId(`${RUN}::end`)) return 'segment 1 zmienił id (zdublowałby dane już zapisane)';
      if (start.run && 'segment' in start.run) return 'segment 1 dostał pole segment';
      // Stare zdarzenia (bez `segment`, jeden start na runId; krok weryfikatora bez taskRef): liczone jak dotąd.
      const old = [
        { v: 1, id: 'x', host: 'h', ts: at(0), kind: 'run.start', process: 'orchestrate', project: PROJECT, runId: 'r1', taskRef: TASK },
        { v: 1, id: 'y', host: 'h', ts: at(1), kind: 'step.end', process: 'orchestrate', project: PROJECT, runId: 'r1', outcome: 'ok', step: { id: 's', role: 'verifier' }, m: { costUsd: 1 } },
        { v: 1, id: 'z', host: 'h', ts: at(9), kind: 'run.end', process: 'orchestrate', project: PROJECT, runId: 'r1', taskRef: TASK, outcome: 'ok', m: { costUsd: 1 } },
        { v: 1, id: 'w', host: 'h', ts: at(20), kind: 'run.start', process: 'orchestrate', project: PROJECT, runId: 'r2', taskRef: TASK },
      ];
      const rec = [...TK.buildTaskBlocks(old).values()][0][TASK];
      if (rec.runs !== 2) return 'stare dane: runs ' + rec.runs;
      if (rec.costUsd !== 1) return 'krok bez taskRef (ten sam runId) nie wszedł do kosztu zadania: ' + rec.costUsd;
      const day = [...R.buildRollups(old).values()][0];
      if (day.orchestrate && day.orchestrate.runs && day.orchestrate.runs.started !== 2) return 'rollup starów: ' + JSON.stringify(day.orchestrate);
      return null;
    },
  },
  {
    name: 'blocked-by-prior-is-a-layer-halt-and-new-taskid-marks-stale-snapshot',
    run(ctx) {
      const { G, C } = ctx;
      if (G.endedAtOf({ layers: [{ id: 'domain', status: 'BLOCKED_BY_PRIOR' }] }) !== 'layer') return 'BLOCKED_BY_PRIOR nie kończy się na warstwie';
      const f = G.runGateFields({ layers: [{ id: 'domain', status: 'BLOCKED_BY_PRIOR' }] });
      if (f.haltLayer !== 'domain' || f.haltStatus !== 'BLOCKED_BY_PRIOR') return 'runGateFields: ' + JSON.stringify(f);
      if (G.runGateFields({ layers: [{ id: 'a', status: 'GO' }] }).haltStatus !== null) return 'przebieg bez zatrzymania ma haltStatus';
      if (!C.isStaleRunSnapshot({ taskId: 't1', agentCount: 9 }, { taskId: 't2', agentCount: 5 })) return 'nowy taskId z mniejszą liczbą agentów powinien być nowym segmentem';
      if (C.isStaleRunSnapshot({ taskId: 't1', agentCount: 9 }, { taskId: 't1', agentCount: 9 })) return 'ten sam start uznany za nowy';
      if (C.isStaleRunSnapshot({ agentCount: 9 }, { taskId: 't2', agentCount: 5 })) return 'rekord sprzed zmiany (bez taskId) ma zachować stare kryterium';
      return null;
    },
  },
  // 2026-12-03: niedokończone pliki implementera po wszystkich próbach to `budget`, nie `other`
  {
    name: 'halt-on-unfinished-implementer-files-is-budget-and-not-other',
    run(ctx) {
      const { G, S } = ctx;
      const halted = (status, cause) => ({ layers: [{ id: 'domain:x', status, cause }] });
      const f = G.runGateFields(halted('ESCALATE_AND_HALT', 'budget'));
      if (f.haltCause !== 'budget') return 'runGateFields gubi przyczynę budget: ' + JSON.stringify(f);
      if (S.haltCauseOf(f) !== 'budget') return 'haltCauseOf: ' + S.haltCauseOf(f);
      if (S.haltCauseOf({ haltStatus: 'BLOCKED_BY_PRIOR', haltCause: 'budget' }) !== 'other') return 'blokada poprzednikiem nie może być budget';
      if (S.haltCauseOf(G.runGateFields(halted('ESCALATE_AND_HALT', 'code'))) !== 'verifier') return 'code przestało dawać verifier';
      if (S.haltCauseOf(G.runGateFields(halted('ESCALATE_AND_HALT', 'machine'))) !== 'other') return 'machine przestało dawać other';
      return null;
    },
  },
  {
    name: 'collector-end-to-end-three-snapshots-of-one-run-id',
    run(ctx) {
      const { t } = ctx;
      const home = fs.mkdtempSync(path.join(os.tmpdir(), 'eval-segments-home-'));
      const evDir = fs.mkdtempSync(path.join(os.tmpdir(), 'eval-segments-ev-'));
      const slugDir = path.join(home, '.claude', 'projects', '-opt-projects-zz-seg-eval', 'sess1');
      const wfDir = path.join(slugDir, 'workflows');
      const runDir = path.join(slugDir, 'subagents', 'workflows', 'wf_e2e-1');
      fs.mkdirSync(wfDir, { recursive: true });
      fs.mkdirSync(runDir, { recursive: true });
      const tl = JSON.stringify({ type: 'assistant', timestamp: at(0), message: { id: 'm1', model: MODEL, content: [{ type: 'text', text: 'x' }], usage: { input_tokens: 100000, output_tokens: 0, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 } } });
      const fresh = ['e1', 'e2', 'e3', 'e4'];
      for (const id of fresh) fs.writeFileSync(path.join(runDir, `agent-${id}.jsonl`), tl + '\n');
      fs.writeFileSync(path.join(runDir, 'journal.jsonl'), fresh.flatMap((id) => [{ type: 'started', agentId: id }, { type: 'result', agentId: id, result: { summary: 'ok' } }]).map((e) => JSON.stringify(e)).join('\n') + '\n');
      const agent = (id, k, cached) => ({ type: 'workflow_agent', agentId: id, label: `domain:u-${id}-impl`, phaseTitle: 'Warstwy', model: MODEL, attempt: 1,
        startedAt: T0 + k * 600000 + 1000, toolCalls: 3, durationMs: 1000, tokens: 10, ...(cached ? { cached: true } : {}) });
      const wf = (taskId, k, status, agents, result) => ({ runId: 'wf_e2e-1', timestamp: at(k * 10 + 8), taskId, workflowName: 'orchestrate', status,
        startTime: T0 + k * 600000, durationMs: 480000, totalToolCalls: 50, agentCount: agents.length, logs: [], result, workflowProgress: agents });
      const collect = () => spawnSync(process.execPath, [COLLECT, '--quiet'], { encoding: 'utf8', env: { ...process.env, HOME: home, CLAUDE_TELEMETRY_DIR: evDir } });
      const write = (obj) => fs.writeFileSync(path.join(wfDir, 'wf_e2e-1.json'), JSON.stringify(obj));
      const runMeta = { seq: 1, reason: 'first', flags: { gateDelta: true } };
      const snaps = [
        wf('s1', 0, 'completed', [agent('e1', 0), agent('e2', 0)], { taskId: 'TS-E2E-001', engine: 'af52213', runMeta, layers: [{ id: 'domain', status: 'BLOCKED_BY_PRIOR', reason: 'x' }] }),
        wf('s2', 1, 'killed', [agent('e1', 0, true), agent('e2', 0, true), agent('e3', 1)], undefined),
        // trzeci start ma MNIEJ agentów niż drugi: bez rozpoznania nowego taskId zostałby pominięty
        wf('s3', 2, 'completed', [agent('e1', 0, true), agent('e4', 2)], { taskId: 'TS-E2E-001', engine: 'af52213', runMeta: { seq: 2, reason: 'rerun' }, finalGate: { verdict: 'GO' }, layers: [{ id: 'domain', status: 'GO' }] }),
      ];
      let err = null;
      for (const s of snaps) {
        write(s);
        const r = collect();
        if (r.status !== 0) { err = 'collector zakończył się kodem ' + r.status + ': ' + r.stderr; break; }
      }
      let events = [];
      if (!err) {
        const file = path.join(evDir, `${at(0).slice(0, 7)}.jsonl`);
        const before = t.readEvents(file).length;
        const again = collect(); // powtórka bez zmian niczego nie dopisuje
        events = t.readEvents(file).filter((e) => e.runId === 'wf_e2e-1');
        if (again.status !== 0 || t.readEvents(file).length !== before) err = 'powtórny zbiór dopisał zdarzenia';
      }
      let one = null;
      if (!err) {
        const starts = kinds(events, 'run.start');
        const ends = kinds(events, 'run.end');
        if (starts.length !== 3 || ends.length !== 3) one = `starty ${starts.length}, końce ${ends.length}, oczekiwano 3 i 3`;
        else if (JSON.stringify(ends.map((e) => e.outcome)) !== '["halted","killed","ok"]') one = 'wyniki: ' + JSON.stringify(ends.map((e) => e.outcome));
        else if (JSON.stringify(starts.map((s) => s.run && s.run.reason)) !== '["first","resume","resume"]') one = 'powody: ' + JSON.stringify(starts.map((s) => s.run));
        else if (JSON.stringify(starts.map((s) => s.run && s.run.seq)) !== '[1,2,3]') one = 'seq: ' + JSON.stringify(starts.map((s) => s.run && s.run.seq));
        else if (events.some((e) => !e.taskRef)) one = 'zdarzenie bez taskRef: ' + JSON.stringify(events.find((e) => !e.taskRef));
        else if (events.filter((e) => e.kind === 'step.end').length !== 4) one = 'kroków ' + events.filter((e) => e.kind === 'step.end').length + ', oczekiwano 4';
        else {
          const stepSum = round6(events.filter((e) => e.kind === 'step.end').reduce((s, e) => s + (e.m.costUsd || 0), 0));
          const endSum = round6(ends.reduce((s, e) => s + (e.m.costUsd || 0), 0));
          if (!(stepSum > 0) || stepSum !== endSum) one = `koszt kroków ${stepSum} ≠ koszt run.end ${endSum}`;
        }
      }
      fs.rmSync(home, { recursive: true, force: true });
      fs.rmSync(evDir, { recursive: true, force: true });
      return err || one;
    },
  },
];

(async () => {
  const t = await import(lib('telemetry-events.mjs'));
  const ctx = {
    t,
    L: await import(lib('telemetry-legacy.mjs')),
    RM: await import(lib('run-meta.mjs')),
    G: await import(lib('telemetry-gate-fields.mjs')),
    S: await import(lib('telemetry-segments.mjs')),
    R: await import(lib('telemetry-rollup.mjs')),
    TK: await import(lib('telemetry-tasks.mjs')),
    C: await import(COLLECT),
  };
  let failed = 0;
  for (const test of tests) {
    let err;
    try { err = test.run(ctx); } catch (e) { err = 'wyjątek: ' + (e && e.stack || e); }
    console.log(`  ${err ? '❌' : '✅'} ${test.name}${err ? ' — ' + err : ''}`);
    if (err) failed++;
  }
  fs.rmSync(eventsDir, { recursive: true, force: true });
  console.log(`\n${tests.length - failed}/${tests.length} passed`);
  process.exit(failed ? 1 : 0);
})();
