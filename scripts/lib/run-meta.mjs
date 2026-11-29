// scripts/lib/run-meta.mjs — numer i powód przebiegu /orchestrate oraz flagi eksperymentów (TASK-OBS-020).
//
// Trzy pytania, na które zdarzenia nie odpowiadały: czy to pierwszy przebieg zadania, czy jego wznowienie,
// ponowienie po NO_GO albo ponowne uruchomienie po zmianie człowieka — i z jakimi opcjami silnika szedł.
// `orchestrate-prepare` składa blok `runMeta` (wchodzi do args skryptu, skrypt oddaje go w `result`), kolektor
// przenosi go do `run.start.run`. Schemat: `schemas/telemetry-event-v1.schema.json`, pole `run` (addytywne, v: 1).
//
// Historia pochodzi z zdarzeń TEJ maszyny (`telemetry/events/*.jsonl`, poza gitem). Kolektor zapisuje `run.start`
// dopiero po zakończeniu przebiegu, więc przebieg jeszcze trwający nie liczy się do `seq`. Zdarzeń z innej maszyny
// nie widać: wtedy `seq` bywa zaniżony, a wiedza o wznowieniu opiera się na `layers_done` (patrz classifyRun).
//
// Czyste funkcje + jedno wejście z I/O (readRunHistory). Nic tu nie rzuca: telemetria nie może zatrzymać przebiegu.

import fs from 'node:fs';
import path from 'node:path';
import { eventsDir, normalizeOutcome } from './telemetry-events.mjs';

export const RUN_REASONS = ['first', 'resume', 'redo', 'rerun'];

// ORC-179: `verifySample` ma sens tylko jako liczba z przedziału otwartego (0, 1): tyle samo rozumie szablon (`verifySampleRate`).
export const isSampleRate = (v) => typeof v === 'number' && Number.isFinite(v) && v > 0 && v < 1;
// Id warstwy w `run.verifySkipped`: ten sam kształt co id kroków i `blamed` (bez ścieżek i treści), do 64 sztuk.
const LAYER_ID_RE = /^[A-Za-z0-9:_.-]{1,80}$/;
const MAX_SKIPPED = 64;

// Wynik poprzedniego przebiegu → powód następnego. Brak `run.end` (przebieg przerwany, zdarzenie nie dotarło) = wznowienie:
// nikt nie zamknął poprzedniej pracy, więc następny przebieg ją kontynuuje.
const INTERRUPTED = new Set(['halted', 'killed', 'failed', 'died', 'unknown']);

/**
 * prior: [{ runId, ts, outcome|null }] — poprzednie przebiegi zadania w projekcie (dowolna kolejność).
 * layersDone: `layers_done` z analizy (checkpoint wznowienia).
 * Zwraca { seq, reason }.
 *
 *   brak historii, layers_done puste      → first, seq 1
 *   brak historii, layers_done niepuste   → resume, seq 2 (praca już była, a zdarzeń tej maszyny nie ma: dolne oszacowanie)
 *   ostatni przebieg zakończony no_go     → redo
 *   ostatni przerwany lub bez końca       → resume
 *   ostatni zakończony inaczej (ok/go/…)  → rerun
 * „Ostatni" = najnowszy `ts` startu.
 */
export function classifyRun({ prior = [], layersDone = [] } = {}) {
  if (!prior.length) {
    return layersDone.length ? { seq: 2, reason: 'resume' } : { seq: 1, reason: 'first' };
  }
  const last = [...prior].sort((a, b) => String(a.ts).localeCompare(String(b.ts))).at(-1);
  const seq = prior.length + 1;
  if (last.outcome === 'no_go') return { seq, reason: 'redo' };
  if (last.outcome === null || last.outcome === undefined || INTERRUPTED.has(last.outcome)) return { seq, reason: 'resume' };
  return { seq, reason: 'rerun' };
}

/**
 * Poprzednie przebiegi `orchestrate` zadania w projekcie ze zdarzeń v1 (`run.start` + `run.end`).
 * Linie bez `"taskRef":"<id>"` są odrzucane przed parsowaniem: katalog zdarzeń rośnie o miesiąc jsonl, a prepare
 * odpala się na każdym starcie, więc nie parsujemy dziesiątków tysięcy zdarzeń kroków.
 * `excludeRunId` — przebieg, który właśnie powstaje (przy powtórnym prepare tego samego przebiegu nie liczy się sam ze sobą).
 */
export function readRunHistory({ project, taskRef, dir = eventsDir(), excludeRunId = null } = {}) {
  if (!project || !taskRef) return [];
  let files;
  try { files = fs.readdirSync(dir).filter((f) => f.endsWith('.jsonl')).sort(); } catch { return []; }
  const needle = `"taskRef":${JSON.stringify(String(taskRef))}`;
  const starts = new Map(); // runId → [ts startów] (wznowienie Workflow to kolejne starty tego samego runId)
  const ends = new Map(); // runId → [{ ts, outcome }] w kolejności zapisu
  for (const f of files) {
    let text;
    try { text = fs.readFileSync(path.join(dir, f), 'utf8'); } catch { continue; }
    for (const line of text.split('\n')) {
      if (!line.includes(needle)) continue;
      let ev;
      try { ev = JSON.parse(line); } catch { continue; }
      if (!ev || ev.process !== 'orchestrate' || ev.project !== project || ev.taskRef !== taskRef) continue;
      if (ev.runId === excludeRunId) continue;
      if (ev.kind === 'run.start') pushTo(starts, ev.runId, ev.ts);
      else if (ev.kind === 'run.end') pushTo(ends, ev.runId, { ts: ev.ts, outcome: normalizeOutcome(ev.outcome) });
    }
  }
  const out = [];
  for (const [runId, startList] of starts) {
    const sorted = [...startList].sort();
    const endList = ends.get(runId) || [];
    sorted.forEach((ts, i) => {
      // Jeden start: koniec to ostatni run.end tego runId w kolejności zapisu (jak przed segmentami). Kilka startów: koniec segmentu to
      // ostatni run.end po jego starcie i przed startem następnego; run.end nie niesie numeru segmentu, więc parujemy po czasie.
      const next = sorted[i + 1];
      const last = sorted.length === 1
        ? endList.at(-1)
        : endList.filter((e) => e.ts >= ts && (next === undefined || e.ts < next)).sort((a, b) => String(a.ts).localeCompare(String(b.ts))).at(-1);
      out.push({ runId, ts, outcome: last ? last.outcome : null });
    });
  }
  return out;
}

function pushTo(map, key, value) {
  if (!map.has(key)) map.set(key, []);
  map.get(key).push(value);
}

/**
 * Flagi eksperymentów z końcowego stanu `out` prepare (po config/orchestrate-experiments.json i --overrides).
 * Tylko wartości opcji silnika — delegacja jako tryb i ułamek holdout, bez listy reguł (to konfiguracja projektu).
 */
export function buildRunFlags(out) {
  const o = out || {};
  const flags = {
    gateDelta: o.gateDelta === true,
    gateDiff: o.gateDiff === true,
    gateR2Model: o.gateR2Model === 'sonnet' ? 'sonnet' : 'auto',
    delegation: o.delegation && Array.isArray(o.delegation.rules) && o.delegation.rules.length ? 'on' : 'off',
  };
  if (flags.delegation === 'on' && typeof o.delegation.holdout === 'number' && o.delegation.holdout >= 0 && o.delegation.holdout <= 0.5) {
    flags.delegationHoldout = o.delegation.holdout;
  }
  // ORC-179: tylko przy włączonej opcji; bez niej flagi bajt w bajt jak przed zmianą.
  if (isSampleRate(o.verifySample)) flags.verifySample = o.verifySample;
  // ORC-181: tylko przy trybie `completeness`; brak pola = pełny zakres weryfikatora (przebiegi sprzed zmiany i projekty bez opcji
  // mają flagi bajt w bajt jak dotąd). To pole rozdziela kohortę pilota od reszty w rollupach.
  if (o.verifierScope === 'completeness') flags.verifierScope = 'completeness';
  return flags;
}

/** Składa `runMeta` dla prepare. `history` wstrzykiwalne w testach; domyślnie czytane z dysku. */
export function buildRunMeta({ out, project, taskRef, history }) {
  let prior = history;
  if (!prior) {
    try { prior = readRunHistory({ project, taskRef }); } catch { prior = []; }
  }
  const layersDone = Array.isArray(out && out.task && out.task.layersDone) ? out.task.layersDone : [];
  const { seq, reason } = classifyRun({ prior, layersDone });
  return { seq, reason, flags: buildRunFlags(out) };
}

/**
 * Wejście z `result.runMeta` (kolektor) → pole `run` zdarzenia albo null. Wszystko spoza schematu odpada,
 * a błędna wartość pojedynczego pola nie psuje reszty: zdarzenie z niepoprawnym `run` zostałoby odrzucone w całości.
 */
export function sanitizeRunMeta(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out = {};
  if (Number.isInteger(raw.seq) && raw.seq >= 1) out.seq = raw.seq;
  if (RUN_REASONS.includes(raw.reason)) out.reason = raw.reason;
  // TASK-ORC-RUN-RESUME-TELEMETRY-001: numer startu Workflow w ramach runId; nadaje go kolektor, nie skrypt (segment 1 bez pola).
  if (Number.isInteger(raw.segment) && raw.segment >= 2) out.segment = raw.segment;
  const f = raw.flags;
  if (f && typeof f === 'object' && !Array.isArray(f)) {
    const flags = {};
    if (typeof f.gateDelta === 'boolean') flags.gateDelta = f.gateDelta;
    if (typeof f.gateDiff === 'boolean') flags.gateDiff = f.gateDiff;
    if (f.gateR2Model === 'auto' || f.gateR2Model === 'sonnet') flags.gateR2Model = f.gateR2Model;
    if (f.delegation === 'off' || f.delegation === 'on') flags.delegation = f.delegation;
    if (typeof f.delegationHoldout === 'number' && f.delegationHoldout >= 0 && f.delegationHoldout <= 0.5) flags.delegationHoldout = f.delegationHoldout;
    if (isSampleRate(f.verifySample)) flags.verifySample = f.verifySample;
    if (f.verifierScope === 'full' || f.verifierScope === 'completeness') flags.verifierScope = f.verifierScope;
    if (Object.keys(flags).length) out.flags = flags;
  }
  // ORC-179: warstwy, w których weryfikator pominęło próbkowanie (`result.verifySample.skipped`). Pole obecne tylko przy włączonym
  // próbkowaniu (puste = żadna warstwa nie została pominięta); brak pola = próbkowanie wyłączone albo przebieg sprzed zmiany.
  if (Array.isArray(raw.verifySkipped)) {
    out.verifySkipped = [...new Set(raw.verifySkipped.filter((x) => typeof x === 'string' && LAYER_ID_RE.test(x)))].slice(0, MAX_SKIPPED);
  }
  return Object.keys(out).length ? out : null;
}
