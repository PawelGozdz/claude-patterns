// scripts/lib/replay/orchestrate-score.mjs — punktacja odtworzonego przebiegu /orchestrate (TASK-EVAL-003, część 2).
//
// Czyste funkcje, bez I/O:
//  - compareToGolden: zgodność zbioru zmienionych plików i plików testów z diffem wzorcowym (poziom plików, nie linii:
//    dwa poprawne rozwiązania tego samego zadania różnią się treścią, ale rzadko zestawem plików);
//  - summarizeEvents: z zdarzeń telemetrii odtwarzania (CLAUDE_TELEMETRY_DIR przekierowany na katalog odtwarzania)
//    liczba przebiegów, kroków i prób per rola oraz werdykty bramki.

const uniq = (xs) => [...new Set(xs)];
const ratio = (a, b) => (b === 0 ? null : Math.round((a / b) * 1000) / 1000);
const isTestPath = (p) => /(\.spec\.|\.test\.|\/__tests__\/|\.e2e-spec\.)/.test(p);

/**
 * @param {string[]} golden   pliki z diffu wzorcowego (src/…)
 * @param {string[]} actual   pliki zmienione przez odtworzony przebieg (względem SHA startu)
 * Plik dopisany przez przebieg poza wzorcem to `extra` (nie błąd sam w sobie: precision go liczy, recall nie).
 */
export function compareToGolden(golden, actual) {
  const g = uniq(golden);
  const a = uniq(actual).filter((p) => p.startsWith('src/'));
  const hit = g.filter((p) => a.includes(p));
  const gt = g.filter(isTestPath);
  const at = a.filter(isTestPath);
  const hitTests = gt.filter((p) => at.includes(p));
  const union = uniq([...g, ...a]).length;
  return {
    files: { golden: g.length, actual: a.length, hit: hit.length, recall: ratio(hit.length, g.length), precision: ratio(hit.length, a.length),
      jaccard: ratio(hit.length, union), missing: g.filter((p) => !a.includes(p)), extra: a.filter((p) => !g.includes(p)) },
    tests: { golden: gt.length, actual: at.length, hit: hitTests.length, recall: ratio(hitTests.length, gt.length),
      missing: gt.filter((p) => !at.includes(p)), extra: at.filter((p) => !gt.includes(p)) },
  };
}

/**
 * Wynik odtworzenia: `failed` (CLI zgłosiło błąd), `not-started` (CLI „ok", ale bez zdarzeń telemetrii i bez zmian w plikach:
 * silnik nie ruszył, np. zablokowany zapis znacznika `.claude/run-state/`), `completed` w pozostałych przypadkach.
 */
export function classifyReplay({ ok, telemetryRuns, changedFiles }) {
  if (!ok) return 'failed';
  return telemetryRuns === 0 && changedFiles === 0 ? 'not-started' : 'completed';
}

/**
 * Podsumowanie zdarzeń `orchestrate` jednego odtwarzania. Zdarzenia: { kind, outcome, runId, taskRef, step?: {role, attempt, id}, usage? }.
 * `finalGate`: werdykty kroków z rolą `gate` w kolejności zdarzeń (go / no_go); `attemptsMax` per rola = najwyższy numer próby.
 */
export function summarizeEvents(events, taskRef) {
  const mine = (events || []).filter((e) => e && e.process === 'orchestrate' && (!taskRef || String(e.taskRef || '').toUpperCase() === taskRef.toUpperCase()));
  const steps = mine.filter((e) => e.kind === 'step.end');
  const byRole = {};
  for (const s of steps) {
    const role = (s.step && s.step.role) || 'unknown';
    const b = byRole[role] || (byRole[role] = { steps: 0, attemptsMax: 0, outcomes: {} });
    b.steps++;
    b.attemptsMax = Math.max(b.attemptsMax, Number((s.step && s.step.attempt) || 1));
    b.outcomes[s.outcome] = (b.outcomes[s.outcome] || 0) + 1;
  }
  const ends = mine.filter((e) => e.kind === 'run.end');
  const gate = steps.filter((s) => s.step && s.step.role === 'gate').map((s) => s.outcome);
  const cost = steps.reduce((sum, s) => sum + (s.usage && typeof s.usage.costUsd === 'number' ? s.usage.costUsd : 0), 0);
  return {
    runs: uniq(mine.map((e) => e.runId).filter(Boolean)).length,
    steps: steps.length,
    byRole,
    finalOutcome: ends.length ? ends[ends.length - 1].outcome : null,
    finalGate: gate,
    costUsdTelemetry: Math.round(cost * 10000) / 10000,
  };
}
