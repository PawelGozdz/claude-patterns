// scripts/lib/telemetry-segments.mjs — segmenty przebiegu Workflow (TASK-ORC-RUN-RESUME-TELEMETRY-001).
//
// Wznowienie Workflow (`resumeFromRunId`) nie dostaje nowego `runId`: narzędzie nadpisuje ten sam `wf_*.json`,
// a każdy start ma własne `taskId`. Collector widzi więc jeden `runId` z kilkoma kolejnymi snapshotami.
// Segment = jeden start narzędzia = jeden snapshot, rozpoznawany po `taskId`. Rekordy `run` bez `taskId`
// (sprzed zmiany) zlewają się w jeden segment, czyli zachowują się jak dotąd.
//
// Czyste funkcje, bez I/O. Wynik segmentu (`outcome`) liczy wołający (telemetry-legacy.mjs), bo zależy od
// kroków przebiegu; tu tylko numeracja, dziedziczenie wiedzy między segmentami i identyfikatory zdarzeń.

const SAFE_REF = /^[A-Za-z0-9._-]{1,80}$/;
const SAFE_ENGINE = /^[0-9a-f]{7,40}$/;

const keyOf = (r) => (r && typeof r.taskId === 'string' && r.taskId ? r.taskId : '(bez taskId)');

/**
 * Rekordy `run` jednego `runId` (kolejność zapisu) → segmenty [{ key, run }] w kolejności pierwszego zapisu.
 * Powtórny rekord tego samego segmentu (odświeżony snapshot) zastępuje wcześniejszy, ale nie zmienia kolejności.
 */
export function segmentsOf(runRecords) {
  const byKey = new Map();
  for (const r of runRecords || []) {
    if (!r || r.type !== 'run') continue;
    byKey.set(keyOf(r), r);
  }
  return [...byKey].map(([key, run]) => ({ key, run }));
}

const firstOf = (list, ok) => list.find((v) => typeof v === 'string' && ok.test(v)) ?? null;

/**
 * Pozycja `run` wśród segmentów tego `runId` i wiedza odziedziczona z pozostałych.
 * siblings — wcześniej zapisane rekordy `run` tego `runId` (mogą zawierać też poprzedni snapshot tego samego segmentu).
 * Zwraca { n, prev, taskRef, engine, seq1, flags }:
 *   n       — numer segmentu (1 = pierwszy start);
 *   prev    — rekordy `run` segmentów przed tym, w kolejności startów;
 *   taskRef, engine — własne pole `run`, a gdy go brak (segment ubity bez `result`) pierwsze znane z innych segmentów;
 *   seq1    — `run.seq` segmentu 1 z `runMeta` (null, gdy nieznany);
 *   flags   — flagi eksperymentów z `runMeta` tego segmentu albo, gdy brak, pierwszego, który je miał.
 */
export function segmentInfo(siblings, run) {
  const segs = segmentsOf(siblings);
  const idx = segs.findIndex((s) => s.key === keyOf(run));
  const before = idx === -1 ? segs : segs.slice(0, idx);
  const known = [run, ...segs.map((s) => s.run)];
  const first = before[0] ? before[0].run : run;
  const seq1 = first && first.runMeta && Number.isInteger(first.runMeta.seq) && first.runMeta.seq >= 1 ? first.runMeta.seq : null;
  const flagsOwner = known.find((r) => r && r.runMeta && r.runMeta.flags && typeof r.runMeta.flags === 'object');
  return {
    n: before.length + 1,
    prev: before.map((s) => s.run),
    taskRef: firstOf(known.map((r) => r && r.taskRef), SAFE_REF),
    engine: firstOf(known.map((r) => r && r.engine), SAFE_ENGINE),
    seq1,
    flags: flagsOwner ? flagsOwner.runMeta.flags : null,
  };
}

/**
 * Id zdarzeń segmentu. Segment 1 zachowuje id sprzed zmiany (`<runId>::start`, `<runId>::end`), więc dane już
 * zapisane i ponowna migracja się nie dublują; segment n ≥ 2 dostaje sufiks `#n`.
 */
export function segmentEventKey(runId, kind, n) {
  return n > 1 ? `${runId}::${kind}#${n}` : `${runId}::${kind}`;
}

/**
 * Przyczyna `run.end` dla przebiegu zatrzymanego na warstwie: blokada poprzednikiem to `other`, eskalacja z kodu
 * warstwy (`cause: code`, werdykt weryfikatora) to `verifier`, eskalacja maszynowa to `other`. Bez treści powodu.
 * 2026-12-03: implementer, który po wszystkich próbach zostawił niedokończone pliki (`cause: budget`), to `budget` —
 * przy `other` taki halt był nie do odróżnienia od blokady poprzednikiem.
 */
export function haltCauseOf(run) {
  if (run && run.haltStatus !== 'BLOCKED_BY_PRIOR' && run.haltCause === 'budget') return 'budget';
  if (run && run.haltStatus !== 'BLOCKED_BY_PRIOR' && run.haltCause === 'code') return 'verifier';
  return 'other';
}

/** Czy rekord `run` mówi o zatrzymaniu na warstwie (nowy `haltStatus`, stary `haltLayer`, `endedAt: layer`). */
export function isLayerHalt(run) {
  return Boolean(run && (run.haltStatus || run.haltLayer || run.endedAt === 'layer'));
}
