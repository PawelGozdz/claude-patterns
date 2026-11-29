// scripts/lib/telemetry-rollup.mjs — agregaty dzienne zdarzeń telemetrii v1 (ADR 0012, krok 5).
//
// Czysta funkcja: lista zdarzeń → Map<"projekt|dzień|host", agregat>. Bez I/O i bez zegara, więc ten sam
// wejściowy zestaw zawsze daje bajt w bajt ten sam wynik (idempotencja zapisu i `--check` na tym stoją).
//
// Agregat jest per MASZYNA (`host`): surowe zdarzenia leżą poza gitem i nie scalają się między
// maszynami, a percentyle nie dają się sumować — więc plik hosta niesie liczniki (sumowalne) i
// percentyle (liczone lokalnie), a scalanie robi odbiorca.
//
// Prywatność: agregat NIE niesie `runId`, ścieżek ani id kroków (te zdradzają nazwy jednostek z
// konfiguracji projektu). Kroki grupuje po `process × role`, odstępstwa po sygnaturze. Jedyny wyjątek to
// lokalny blok `tasks` (klucz `taskRef`, ADR 0015 D3) — eksport bierze z niego wyłącznie rozkłady.

import { unitOf, percentile } from './telemetry-stats.mjs';
import { judgeVerdicts } from './telemetry-verdicts.mjs';
import { buildTaskBlocks } from './telemetry-tasks.mjs';
import { isQualifiedRuleId } from './telemetry-rules.mjs';

export { unitOf, percentile };

const MISSING_ROLE = 'none';
// Procesy, których kroki nie mają kosztu z natury (review-panel: statystyka reviewerów, bez pomiaru tokenów).
// Nie liczą się do `stepsWithoutCost`, żeby „kroki bez kosztu" nie udawały luki w pomiarze.
// audit/hook/pre-commit (K6): procesy bez LLM — nie mają kosztu z natury, więc ich kroki nie są luką w pomiarze (21,4 tys. z 27,9 tys.
// „kroków bez kosztu" w raporcie jakości danych 2026-11-04; orchestrate od 21.10 miał 0%).
const COSTLESS_PROCESSES = new Set(['review-panel', 'audit', 'hook', 'pre-commit']);
const VERDICTS = new Set(['go', 'no_go']);

const round = (x) => Math.round(x * 1e6) / 1e6;
const bump = (obj, key, by = 1) => { obj[key] = (obj[key] || 0) + by; };
const dayOf = (ev) => String(ev.ts).slice(0, 10);

function stats(values) {
  const v = values.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  return v.length ? { n: v.length, p50: percentile(v, 50), p90: percentile(v, 90) } : { n: 0, p50: null, p90: null };
}

function emptyRollup(project, day, host) {
  return { v: 1, project, day, host, events: 0, stepsTotal: 0, processes: {}, runs: {}, deviations: {} };
}

function processBlock(r, process) {
  return (r.processes[process] ||= {
    steps: 0, retried: 0, died: 0, costUsd: 0, costUsdRetried: 0, stepsWithoutCost: 0,
    roles: {}, verification: { units: 0, firstPassGo: 0 }, repairs: { fixSteps: 0, fixed: 0, open: 0 },
  });
}

const roleBlock = (p, role) => (p.roles[role] ||= { n: 0, outcomes: {}, causes: {}, toolCalls: 0, costUsd: 0, _dur: [] });
const runBlock = (r, process) => (r.runs[process] ||= { started: 0, ended: {}, costUsd: 0, _dur: [] });

// Liczniki per wersja silnika (`engine` z run.start) — porównanie „przed/po zmianie orchestratora"
// bez zgadywania po dacie. Blok powstaje leniwie i tylko dla przebiegów, które znają `engine`
// (stare dane i `null` go nie tworzą), więc agregaty historii zostają bajt w bajt takie same.
const engineBlock = (r, engine, process) => {
  r.engines ||= {};
  const e = (r.engines[engine] ||= {});
  return (e[process] ||= { started: 0, ended: {}, steps: 0, died: 0, costUsd: 0, stepsWithoutCost: 0 });
};
// Liczniki per powód przebiegu (`run.reason` z run.start, TASK-OBS-020): first | resume | redo | rerun. To odpowiedź na
// „ile kosztują powtórki i jakiego rodzaju" — rozbicie 2,6 tys. USD z wieloprzebiegowych zadań. Blok leniwy i tylko
// dla przebiegów, które znają powód, więc agregaty historii zostają bajt w bajt takie same.
const reasonBlock = (r, reason, process) => {
  r.reasons ||= {};
  const e = (r.reasons[reason] ||= {});
  return (e[process] ||= { started: 0, ended: {}, steps: 0, died: 0, costUsd: 0, stepsWithoutCost: 0 });
};
const runKey = (ev) => `${ev.host}|${ev.project}|${ev.runId}`;

// Wznowienie Workflow zachowuje runId, więc jeden runId ma kilka `run.start` (TASK-ORC-RUN-RESUME-TELEMETRY-001). Zdarzenie
// należy do segmentu, którego start jest ostatni przed jego `ts` (albo pierwszy, gdy zdarzenie wyprzedza wszystkie starty).
// Dla runId z jednym startem wynik jest taki jak dotąd. Silnik bez własnego pola dziedziczy z innego startu tego runId; powód nie.
function indexRunStarts(events) {
  const idx = new Map();
  for (const ev of events) {
    if (ev.kind !== 'run.start') continue;
    const k = runKey(ev);
    if (!idx.has(k)) idx.set(k, []);
    idx.get(k).push({ ts: String(ev.ts), engine: ev.engine || null, reason: (ev.run && ev.run.reason) || null });
  }
  for (const list of idx.values()) list.sort((a, b) => a.ts.localeCompare(b.ts));
  return idx;
}

function startOf(idx, ev) {
  const list = idx.get(runKey(ev));
  if (!list) return { engine: null, reason: null };
  let hit = list[0];
  for (const s of list) {
    if (s.ts <= String(ev.ts)) hit = s;
    else break;
  }
  return { engine: hit.engine || (list.find((s) => s.engine) || {}).engine || null, reason: hit.reason };
}

const isVerdict = (e) => e.kind === 'step.end' && e.step && e.step.role === 'verifier' && VERDICTS.has(e.outcome);

// Pierwszy werdykt jednostki w przebiegu liczy się do dnia, w którym zapadł — nie dnia końca
// przebiegu. Ustalamy go na CAŁEJ historii, żeby przebieg przecinający północ nie policzył
// drugiej rundy jako pierwszej.
function firstVerdicts(verdicts) {
  const first = new Map();
  for (const e of verdicts) {
    const k = `${e.host}|${e.project}|${e.runId}|${unitOf(e.step.id)}`;
    if (!first.has(k)) first.set(k, e);
  }
  return [...first.values()];
}

// Naprawa = krok z `fixes`; naprawiona, gdy kolejny werdykt tej samej jednostki (w tym przebiegu,
// po kroku naprawy) to `go`. Brak kolejnego werdyktu albo `no_go` = otwarta.
function repairOutcome(fix, verdicts) {
  const unit = unitOf(fix.step.fixes);
  const next = verdicts.find((v) => v.host === fix.host && v.project === fix.project && v.runId === fix.runId
    && unitOf(v.step.id) === unit && v.ts > fix.ts);
  return next && next.outcome === 'go' ? 'fixed' : 'open';
}

export function buildRollups(events) {
  const rollups = new Map();
  const get = (ev) => {
    const day = dayOf(ev);
    const k = `${ev.project}|${day}|${ev.host}`;
    if (!rollups.has(k)) rollups.set(k, emptyRollup(ev.project, day, ev.host));
    return rollups.get(k);
  };
  const startsOf = indexRunStarts(events);
  const verdicts = events.filter(isVerdict).sort((a, b) => a.ts.localeCompare(b.ts));

  for (const ev of events) {
    const r = get(ev);
    r.events++;
    const { engine, reason } = startOf(startsOf, ev);
    const eb = engine && ev.kind !== 'deviation' && ev.kind !== 'seed' ? engineBlock(r, engine, ev.process) : null;
    const rsb = reason && ev.kind !== 'deviation' && ev.kind !== 'seed' ? reasonBlock(r, reason, ev.process) : null;

    if (ev.kind === 'run.start') {
      runBlock(r, ev.process).started++;
      if (eb) eb.started++;
      if (rsb) rsb.started++;
    } else if (ev.kind === 'run.end') {
      const b = runBlock(r, ev.process);
      bump(b.ended, ev.outcome || 'unknown');
      if (eb) bump(eb.ended, ev.outcome || 'unknown');
      if (rsb) bump(rsb.ended, ev.outcome || 'unknown');
      if (ev.m && Number.isFinite(ev.m.costUsd)) b.costUsd += ev.m.costUsd;
      if (ev.m && Number.isFinite(ev.m.durationMs)) b._dur.push(ev.m.durationMs);
    } else if (ev.kind === 'seed' && ev.seed) {
      // Lejek zalążków wpisów (ADR 0013): `<zdarzenie>` albo `suppressed|skipped:<powód>`, per blog.
      // `checked`/`skipped` nie mają bloga — lądują pod `unknown`, czyli „przebiegi, które oceniły".
      // Blok leniwy — dni bez zalążków zostają bajt w bajt takie same jak przed zmianą.
      r.seeds ||= {};
      const withReason = ev.seed.event === 'suppressed' || ev.seed.event === 'skipped';
      const key = withReason ? `${ev.seed.event}:${ev.seed.reason || 'unknown'}` : ev.seed.event;
      const blog = (r.seeds[ev.seed.blog || 'unknown'] ||= {});
      bump(blog, key);
    } else if (ev.kind === 'deviation') {
      const d = (r.deviations[ev.signature || 'unknown'] ||= { n: 0, trigger: ev.trigger || null, cause: ev.cause || null });
      d.n++;
    } else if (ev.kind === 'step.end' && ev.step) {
      const p = processBlock(r, ev.process);
      const rb = roleBlock(p, ev.step.role || MISSING_ROLE);
      const cost = ev.m && Number.isFinite(ev.m.costUsd) ? ev.m.costUsd : null;
      r.stepsTotal++;
      p.steps++;
      rb.n++;
      bump(rb.outcomes, ev.outcome || 'unknown');
      if (ev.cause) bump(rb.causes, ev.cause);
      // Licznik findingów (tylko review-panel); pole powstaje leniwie, więc inne dni zostają bajt w bajt takie same.
      if (Number.isInteger(ev.step.findings)) rb.findings = (rb.findings || 0) + ev.step.findings;
      if (ev.m && Number.isFinite(ev.m.toolCalls)) rb.toolCalls += ev.m.toolCalls;
      if (ev.m && Number.isFinite(ev.m.durationMs)) rb._dur.push(ev.m.durationMs);
      if (ev.outcome === 'died') p.died++;
      if (cost === null) { if (!COSTLESS_PROCESSES.has(ev.process)) p.stepsWithoutCost++; }
      else { p.costUsd += cost; rb.costUsd += cost; }
      if (eb) {
        eb.steps++;
        if (ev.outcome === 'died') eb.died++;
        if (cost === null) { if (!COSTLESS_PROCESSES.has(ev.process)) eb.stepsWithoutCost++; }
        else eb.costUsd += cost;
      }
      if (rsb) {
        rsb.steps++;
        if (ev.outcome === 'died') rsb.died++;
        if (cost === null) { if (!COSTLESS_PROCESSES.has(ev.process)) rsb.stepsWithoutCost++; }
        else rsb.costUsd += cost;
      }
      if (ev.step.attempt > 1) { p.retried++; if (cost !== null) p.costUsdRetried += cost; }
      if (ev.step.fixes) {
        p.repairs.fixSteps++;
        p.repairs[repairOutcome(ev, verdicts)]++;
      }
    }
  }

  for (const ev of firstVerdicts(verdicts)) {
    const p = processBlock(get(ev), ev.process);
    p.verification.units++;
    if (ev.outcome === 'go') p.verification.firstPassGo++;
  }

  tallyVerdicts(events, get);
  tallyRules(events, get);
  tallyDelegation(events, get);
  for (const [key, tasks] of buildTaskBlocks(events)) {
    const r = rollups.get(key);
    if (r) r.tasks = tasks;
  }

  for (const r of rollups.values()) finalize(r);
  return rollups;
}

// Poprawność werdyktów (TASK-OBS-012): liczniki wchodzą do dnia werdyktu (jak first-pass), per rola i agent.
// Bloki powstają leniwie — dni bez takich werdyktów zostają bajt w bajt takie same.
function tallyVerdicts(events, get) {
  const add = (target, counts) => { for (const [k, n] of Object.entries(counts)) bump(target, k, n); };
  const { tallies, gates } = judgeVerdicts(events);
  for (const { ev, counts } of tallies) {
    const rb = roleBlock(processBlock(get(ev), ev.process), 'verifier');
    add((rb.verdicts ||= {}), counts);
    add(((rb.agents ||= {})[ev.step.agent || 'unknown'] ||= {}), counts);
  }
  for (const { ev, counts } of gates) add((processBlock(get(ev), ev.process).finalGate ||= {}), counts);
}

// Ustalenia werdyktów jako identyfikatory reguł (TASK-OBS-018): liczniki per rola i agent. Blok `rules`
// powstaje leniwie — dni bez kroków z `ruleHits` zostają bajt w bajt takie same. `reports` liczy kroki,
// które raportowały strukturalnie (także z zerem ustaleń), więc pokrycie = reports / n roli.
function tallyRules(events, get) {
  for (const ev of events) {
    if (ev.kind !== 'step.end' || !ev.step || !Array.isArray(ev.step.ruleHits)) continue;
    const rb = roleBlock(processBlock(get(ev), ev.process), ev.step.role || 'unknown');
    const agent = ((rb.rules ||= {})[ev.step.agent || 'unknown'] ||= { reports: 0, hits: {} });
    agent.reports++;
    for (const h of ev.step.ruleHits) bump(agent.hits, h.ruleId);
    // TASK-ORC-LINT-DELEGATION-001 (E3): ile ustaleń niesie kartę (`karta:id`); pole leniwe, dni ze starym formatem bez zmian.
    const qualified = ev.step.ruleHits.filter((h) => isQualifiedRuleId(h.ruleId)).length;
    if (qualified) agent.qualified = (agent.qualified || 0) + qualified;
  }
}

// Delegowanie reguł do lintu (TASK-ORC-LINT-DELEGATION-001, E2a): per tryb (`on|holdout|fallback`) liczba kroków weryfikatora,
// NO_GO, przypadki przepuszczone przez lint (`lintMisses`) i koszt. To dane do decyzji o bramce końcowej (E2b): koszt `on` vs
// `holdout` mówi, ile zyskujemy, a `lintMisses` w `holdout` ile przecieka. Blok leniwy: dni bez delegacji bez zmian.
function tallyDelegation(events, get) {
  for (const ev of events) {
    if (ev.kind !== 'step.end' || !ev.step || !ev.step.delegation) continue;
    const rb = roleBlock(processBlock(get(ev), ev.process), ev.step.role || 'unknown');
    const m = ((rb.delegation ||= {})[ev.step.delegation] ||= { n: 0, noGo: 0, lintMisses: 0, costUsd: 0 });
    m.n++;
    if (ev.outcome === 'no_go') m.noGo++;
    if (Number.isInteger(ev.step.lintMisses)) m.lintMisses += ev.step.lintMisses;
    if (ev.m && Number.isFinite(ev.m.costUsd)) m.costUsd += ev.m.costUsd;
  }
}

function finalize(r) {
  for (const p of Object.values(r.processes)) {
    p.costUsd = round(p.costUsd);
    p.costUsdRetried = round(p.costUsdRetried);
    for (const rb of Object.values(p.roles)) {
      rb.costUsd = round(rb.costUsd);
      rb.durationMs = stats(rb._dur);
      delete rb._dur;
      for (const m of Object.values(rb.delegation || {})) m.costUsd = round(m.costUsd);
    }
  }
  for (const e of Object.values(r.engines || {})) for (const b of Object.values(e)) b.costUsd = round(b.costUsd);
  for (const e of Object.values(r.reasons || {})) for (const b of Object.values(e)) b.costUsd = round(b.costUsd);
  for (const b of Object.values(r.runs)) {
    b.costUsd = round(b.costUsd);
    b.durationMs = stats(b._dur);
    delete b._dur;
  }
}

// Klucze posortowane rekurencyjnie: kolejność wstawiania zależy od kolejności zdarzeń w pliku,
// a plik w gicie nie może zmieniać się bez zmiany danych.
export function sortDeep(value) {
  if (Array.isArray(value)) return value.map(sortDeep);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map((k) => [k, sortDeep(value[k])]));
  }
  return value;
}

export const GENERATED_NOTE = 'GENERATED by scripts/telemetry-aggregate.mjs — nie edytuj ręcznie; przelicz: node scripts/telemetry-aggregate.mjs';

export function serializeRollup(rollup) {
  return `${JSON.stringify(sortDeep({ _generated: GENERATED_NOTE, ...rollup }), null, 2)}\n`;
}
