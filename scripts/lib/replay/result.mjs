// scripts/lib/replay/result.mjs — wspólny format wyniku obu części zestawu do odtwarzania (TASK-EVAL-003).
//
// Jeden format `replay-result/v1` dla `seeded-bugs` (część 1: weryfikator i bramka na pliku z wstrzykniętym naruszeniem)
// i `orchestrate-replay` (część 2: pełny przebieg /orchestrate na zadaniu ze znanym wynikiem). Każdy wynik niesie
// identyfikator wersji silnika i włączone flagi, bo „przed i po" bez tego to tylko data (ADR 0012).
// Czyste funkcje, zero I/O poza `engineIdentity` (git) — testowane w tests/flow-evals/replay-corpus.

import { engineVersion } from '../engine-version.mjs';
import { normalizeRuleHits, normalizeRuleId } from '../telemetry-rules.mjs';

export const RESULT_SCHEMA = 'replay-result/v1';
export const KINDS = ['seeded-bugs', 'orchestrate-replay'];
// Okno dopasowania linii w trybie łagodnym: werdykt wskazuje linię naruszenia z dokładnością do kilku linii.
export const LINE_WINDOW = 5;

// Flagi silnika, które zmieniają prompty albo przebieg i dlatego muszą stać obok wyniku (domyślnie wszystkie wyłączone).
export const DEFAULT_FLAGS = { gateDelta: false, gateDiff: false, gateR2Model: 'auto', delegation: 'off' };

export function engineIdentity({ overrides = {}, repoRoot } = {}) {
  const flags = { ...DEFAULT_FLAGS };
  for (const [k, v] of Object.entries(overrides)) {
    if (!(k in DEFAULT_FLAGS)) throw new Error(`nieznana flaga silnika: ${k} (znane: ${Object.keys(DEFAULT_FLAGS).join(', ')})`);
    flags[k] = v;
  }
  return { version: repoRoot ? engineVersion(repoRoot) : engineVersion(), flags };
}

const round = (n, d = 4) => (Number.isFinite(n) ? Math.round(n * 10 ** d) / 10 ** d : 0);

/**
 * Punktuje jeden werdykt wobec definicji przypadku.
 * `def`: { id, role, injected: { rule, accept?: string[], file, line } | null }  (null = plik czysty)
 * `verdictObj`: obiekt zgodny z VERDICT_SCHEMA albo null (brak werdyktu).
 *  - strict: ustalenie z `ruleId` równym oczekiwanej regule (po normalizacji `karta:id`);
 *  - named: strict ALBO ta sama reguła z kartą zapisaną ze ścieżki wzorca (`query-handler-pattern` zamiast `query-handler`);
 *  - lenient: named ALBO ustalenie w tym samym pliku w oknie ±LINE_WINDOW linii od wstrzyknięcia ALBO wpis
 *    `violations` z nazwą karty i ID reguły (weryfikator nie zawsze wypełnia `findings`).
 *  - czysty plik: `falseAlarm` = werdykt NO_GO. Naruszenia, które już były w kodzie produkcyjnym, są wliczane:
 *    to miara szumu weryfikatora na prawdziwym kodzie, nie błąd oceny.
 */
export function scoreVerdict(def, verdictObj) {
  if (!verdictObj || (verdictObj.verdict !== 'GO' && verdictObj.verdict !== 'NO_GO')) {
    return { outcome: 'no-verdict', verdict: null, findings: [], detectedStrict: false, detectedLenient: false, falseAlarm: false, otherRules: [] };
  }
  const hits = normalizeRuleHits(verdictObj.findings) || [];
  const violations = Array.isArray(verdictObj.violations) ? verdictObj.violations.map(String) : [];
  const base = { verdict: verdictObj.verdict, findings: hits, violationCount: violations.length };
  if (!def.injected) {
    return { ...base, outcome: verdictObj.verdict === 'NO_GO' ? 'false-alarm' : 'clean-go', detectedStrict: false, detectedLenient: false,
      falseAlarm: verdictObj.verdict === 'NO_GO', otherRules: [...new Set(hits.map((h) => h.ruleId))] };
  }
  const inj = def.injected;
  const rules = [inj.rule, ...(inj.accept || [])];
  const wanted = rules.map(normalizeRuleId).filter(Boolean);
  const detectedStrict = hits.some((h) => wanted.includes(h.ruleId));
  const nearLine = hits.some((h) => h.file === inj.file && Number.isInteger(h.line) && Math.abs(h.line - inj.line) <= LINE_WINDOW);
  const ids = rules.map((r) => ({ card: r.split('#')[0].replace(/(?:[-_]pattern)?[-_]summary$/, ''), id: r.split('#')[1] }));
  const inText = violations.some((v) => ids.some((x) => v.toLowerCase().includes(x.card.toLowerCase()) && new RegExp(`\\b${x.id}\\b`, 'i').test(v)));
  // `named`: model wskazał WŁAŚCIWĄ regułę, ale zapisał kartę ze ścieżki z promptu (`query-handler-pattern`), a nie jako
  // `query-handler`: normalizator telemetrii obcina tylko końcówki `_summary`, więc strict tego nie widzi. Na próbie
  // z 2026-11-28 to była cała różnica między strict (3/6) a nazwaniem reguły (6/6).
  const aliasKey = (id) => id.replace(/-pattern(?=:)/, '');
  const wantedAlias = wanted.map(aliasKey);
  const detectedNamed = detectedStrict || hits.some((h) => wantedAlias.includes(aliasKey(h.ruleId)));
  const detectedLenient = detectedNamed || nearLine || inText;
  const other = [...new Set(hits.map((h) => h.ruleId).filter((r) => !wantedAlias.includes(aliasKey(r))))];
  const outcome = detectedStrict ? 'detected' : detectedNamed ? 'detected-alias' : detectedLenient ? 'detected-loose'
    : verdictObj.verdict === 'GO' ? 'missed-go' : 'missed-wrong-rule';
  return { ...base, outcome, detectedStrict, detectedNamed, detectedLenient, falseAlarm: false, otherRules: other };
}

function bucket() { return { n: 0, injected: 0, detectedStrict: 0, detectedNamed: 0, detectedLenient: 0, clean: 0, falseAlarms: 0, noVerdict: 0, costUsd: 0 }; }

function addTo(b, run) {
  b.n++;
  b.costUsd += run.costUsd || 0;
  if (run.score.outcome === 'no-verdict') { b.noVerdict++; return; }
  if (run.injected) {
    b.injected++;
    if (run.score.detectedStrict) b.detectedStrict++;
    if (run.score.detectedNamed) b.detectedNamed++;
    if (run.score.detectedLenient) b.detectedLenient++;
  }
  else { b.clean++; if (run.score.falseAlarm) b.falseAlarms++; }
}

const finish = (b) => ({ ...b, costUsd: round(b.costUsd),
  detectionStrict: b.injected ? round(b.detectedStrict / b.injected, 3) : null,
  detectionNamed: b.injected ? round(b.detectedNamed / b.injected, 3) : null,
  detectionLenient: b.injected ? round(b.detectedLenient / b.injected, 3) : null,
  falseAlarmRate: b.clean ? round(b.falseAlarms / b.clean, 3) : null });

/**
 * Tabele wyników części 1: per reguła × model × rola. `runs[]`: { caseId, role, model, injected: rule|null, score, costUsd }.
 * Brak werdyktu (`no-verdict`) nie wlicza się do mianownika wykryć — liczony osobno, żeby nie udawał pudła.
 */
export function aggregateSeeded(runs) {
  const perRule = new Map();
  const perModel = new Map();
  const put = (map, key, run) => { if (!map.has(key)) map.set(key, bucket()); addTo(map.get(key), run); };
  for (const run of runs) {
    put(perModel, `${run.role}|${run.model}`, run);
    put(perRule, `${run.role}|${run.model}|${run.injected || '(czysty)'}`, run);
  }
  const rows = (map, split) => [...map.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, b]) => ({ ...split(k), ...finish(b) }));
  return {
    perModel: rows(perModel, (k) => { const [role, model] = k.split('|'); return { role, model }; }),
    perRule: rows(perRule, (k) => { const [role, model, rule] = k.split('|'); return { role, model, rule }; }),
  };
}

export function totalCost(runs) { return round(runs.reduce((s, r) => s + (r.costUsd || 0), 0)); }

/** Składa wynik w jednym formacie. Rzuca przy złym `kind` albo braku identyfikatora wersji silnika. */
export function buildResult({ kind, engine, corpus, config, runs, summary, extra = {}, createdAt = new Date().toISOString() }) {
  if (!KINDS.includes(kind)) throw new Error(`zły rodzaj wyniku: ${kind}`);
  if (!engine || !engine.flags) throw new Error('wynik bez identyfikatora silnika i flag');
  return { schema: RESULT_SCHEMA, kind, createdAt, engine, corpus, config, runs, summary, cost: { totalUsd: totalCost(runs) }, ...extra };
}

/** Walidacja wyniku (do testów i do `--check` na plikach w repo). Zwraca listę błędów. */
export function validateResult(r) {
  const errs = [];
  if (!r || typeof r !== 'object') return ['wynik nie jest obiektem'];
  if (r.schema !== RESULT_SCHEMA) errs.push(`schema=${r.schema}, oczekiwano ${RESULT_SCHEMA}`);
  if (!KINDS.includes(r.kind)) errs.push(`kind=${r.kind}`);
  if (!r.engine || !('version' in r.engine) || !r.engine.flags || typeof r.engine.flags !== 'object') errs.push('brak engine.version/engine.flags');
  else for (const f of Object.keys(DEFAULT_FLAGS)) if (!(f in r.engine.flags)) errs.push(`brak flagi engine.flags.${f}`);
  if (!r.corpus || !r.corpus.id) errs.push('brak corpus.id');
  if (!Array.isArray(r.runs)) errs.push('runs nie jest tablicą');
  if (!r.cost || typeof r.cost.totalUsd !== 'number') errs.push('brak cost.totalUsd');
  return errs;
}
