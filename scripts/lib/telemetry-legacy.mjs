// scripts/lib/telemetry-legacy.mjs — rekordy workflow-steps.jsonl → zdarzenia v1 (ADR 0012, krok 2).
//
// Jeden konwerter dla dwóch wołających: collectora (nowe przebiegi) i migracji historii
// (`scripts/telemetry-migrate-legacy.mjs`), żeby stare i nowe dane miały identyczną semantykę.
//
// Co odtwarzamy z etykiety, bo w rekordzie tego nie ma (dane z 2026-10-10):
// - `attempt` w starym rekordzie jest bezużyteczny (5068 z 5101 kroków kanonicznych = 1);
//   numer rundy siedzi w etykiecie: `<warstwa>:<jednostka>-<rola>[-<runda>]`, np.
//   `testing:repro-test-diff-gate-2`. Kolejny `-impl` tej samej jednostki = kolejna runda.
// - `fixes`: implementer w rundzie > 1 naprawia to, co zwrócił poprzedni werdykt jednostki
//   (NO_GO albo GO z drobnymi poprawkami) — wskazujemy id tego werdyktu; agregat sam
//   rozstrzyga „naprawione / otwarte" po wyniku kolejnego werdyktu.
// - proces: kanoniczny skrypt ma `workflowName === 'orchestrate'`; wszystko inne to ręcznie
//   pisany skrypt Workflow (`workflow`) — dla zespołu claude-patterns to osobna metryka.

import path from 'node:path';
import { normalizeOutcome, deterministicId } from './telemetry-events.mjs';
import { firstFinalGates } from './final-gate-blame.mjs';
import { normalizeRuleHits, normalizeRulesChecked, normalizeProbeChecks, normalizeStepDelegation } from './telemetry-rules.mjs';
import { resolveProjectSlug } from '../workflow-metrics-lib.mjs';
import { sanitizeRunMeta, classifyRun } from './run-meta.mjs';
import { segmentInfo, segmentEventKey, haltCauseOf, isLayerHalt } from './telemetry-segments.mjs';

// Slug '-opt-projects-juz-ide-api-1' → 'juz-ide-api-1'. Najpierw prawdziwy katalog (slug jest
// niejednoznaczny), a gdy projekt już nie istnieje na dysku — odcięcie znanego prefiksu.
export function projectFromSlug(slug, cache = new Map()) {
  if (!cache.has(slug)) {
    const dir = resolveProjectSlug(slug);
    cache.set(slug, dir ? path.basename(dir) : String(slug).replace(/^-opt-projects-/, '').replace(/^-+/, ''));
  }
  return cache.get(slug);
}

const CANONICAL = /^([^:]+):(.+?)-(impl|diff-gate|diff-probe|checks|verify-noop|verify|tree-probe)(?:-(\d+))?$/;
const FINAL = /^final-(gate|tree-probe|checks|diff-probe)(?:-(\d+))?$/;

const ROLE_OF = {
  impl: 'implementer', 'diff-gate': 'probe', 'diff-probe': 'probe', checks: 'probe',
  'tree-probe': 'probe', verify: 'verifier', 'verify-noop': 'verifier', gate: 'gate',
};

// Ręczne skrypty Workflow nazywają kroki dowolnie — rola tylko po słowie kluczowym.
const KEYWORD_ROLES = [
  [/final-gate|(^|[-:_])gate($|[-:_\d])/i, 'gate'],
  [/verif|review/i, 'verifier'],
  [/(^|[-:_])fix/i, 'fixer'],
  [/typecheck|git-status|probe|fingerprint|checks?($|[-:_\d])/i, 'probe'],
  [/impl/i, 'implementer'],
];

export function parseStepLabel(label) {
  const s = String(label || '');
  // Przed CANONICAL i słowami kluczowymi: „review” w etykiecie zaliczałoby recenzję zewnętrzną do weryfikatora.
  const ext = s.match(/^(.+)-agy-review-(\d+)$/);
  if (ext) return { group: ext[1], unit: 'agy-review', role: 'external-review', round: Number(ext[2]), canonical: true };
  let m = s.match(CANONICAL);
  if (m) return { group: m[1], unit: m[2], role: ROLE_OF[m[3]], round: m[4] ? Number(m[4]) : null, canonical: true };
  m = s.match(FINAL);
  if (m) return { group: 'final', unit: 'final', role: ROLE_OF[m[1]] || 'probe', round: m[2] ? Number(m[2]) : null, canonical: true };
  const hit = KEYWORD_ROLES.find(([re]) => re.test(s));
  const r = s.match(/-(\d+)$/);
  return {
    group: s.includes(':') ? s.split(':')[0] : null,
    unit: s || '(bez etykiety)',
    role: hit ? hit[1] : null,
    round: r ? Number(r[1]) : null,
    canonical: false,
  };
}

const TS_ID = /^(?:orchestrate-(?:ddd-|blocks-)?)?((?:ts|task)-[a-z]+(?:-[a-z]+)*-\d{3})/i;

export function taskRefFromWorkflowName(name) {
  const m = String(name || '').match(TS_ID);
  return m ? m[1].toUpperCase() : null;
}

export function processOf(workflowName) {
  return workflowName === 'orchestrate' ? 'orchestrate' : 'workflow';
}

function iso(x) {
  const d = new Date(x);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function int(x) {
  return Number.isFinite(x) ? Math.round(x) : null;
}

function causeOf(outcome, role, label) {
  if (outcome === 'died') return 'silent';
  if (outcome !== 'no_go') return null;
  if (/typecheck/i.test(label)) return 'typecheck';
  return role === 'verifier' || role === 'gate' ? 'verifier' : 'other';
}

const SAFE_REF = /^[A-Za-z0-9._-]{1,80}$/;

// Kanoniczny skrypt zawsze kończy się `completed` (STAGE_NOT_COMMIT) — „czy praca przeszła"
// mówi dopiero werdykt bramki końcowej. Bez tego wszystkie 420 przebiegów wyglądało na udane.
// Kolejność źródeł: eskalacja → status inny niż ok → zatrzymanie warstwy → werdykt z result → ostatni krok bramki.
// Zatrzymanie warstwy (ESCALATE_AND_HALT, BLOCKED_BY_PRIOR) skrypt oddaje zwykłym `return report`, więc status to
// `completed`; bez rozpoznania go segment zatrzymany przed bramką wychodził jako `ok` (api-5, 2026-11-28).
function runOutcome(run, events) {
  if (run.escalatedAt) return 'halted';
  const status = normalizeOutcome(run.status);
  if (status !== 'ok') return status;
  if (isLayerHalt(run)) return 'halted';
  const verdict = run.finalVerdict ? normalizeOutcome(run.finalVerdict) : null;
  if (verdict === 'no_go') return 'no_go';
  if (verdict) return status;
  const gates = events.filter((e) => e.kind === 'step.end' && e.step.role === 'gate' && (e.outcome === 'go' || e.outcome === 'no_go'));
  return gates.length && gates[gates.length - 1].outcome === 'no_go' ? 'no_go' : status;
}

// `run.end.gate` (2026-12-01): dlaczego bramka końcowa skończyła tak, a nie inaczej. Kolektor liczył te pola od ORC-083
// (`runGateFields`), ale konwerter ich nie przenosił, więc 11/11 no_go z 30.11 nie miało żadnej przyczyny. Bez treści ustaleń.
const GATE_OVERRIDE = /^[a-z][a-z0-9-]{0,31}@[0-9]{1,2}$/;
export function runGateInfo(run) {
  if (!run || typeof run !== 'object') return null;
  const g = {};
  if (run.finalCause === 'code' || run.finalCause === 'machine') g.cause = run.finalCause;
  const r1 = typeof run.round1Verdict === 'string' ? run.round1Verdict.toLowerCase().replace('-', '_') : null;
  if (r1 === 'go' || r1 === 'no_go') g.round1 = r1;
  if (Array.isArray(run.finalOverrides)) {
    const o = run.finalOverrides.filter((x) => typeof x === 'string' && GATE_OVERRIDE.test(x)).slice(0, 8);
    if (o.length) g.overrides = o;
  }
  if (run.gateBlame && Number.isInteger(run.gateBlame.unblamed) && run.gateBlame.unblamed >= 0) g.unblamed = run.gateBlame.unblamed;
  if (Array.isArray(run.finalRuleIds)) {
    const ids = run.finalRuleIds.filter((x) => typeof x === 'string' && x.length <= 80).slice(0, 12);
    if (ids.length) g.ruleIds = ids;
  }
  return Object.keys(g).length ? g : null;
}

// steps — rekordy 'step' JEDNEGO przebiegu; run — jego rekord 'run' (może brakować);
// project — nazwa katalogu projektu (nie slug). Zwraca listę pól zdarzeń dla appendEventsDedup.
// siblings — wcześniej zapisane rekordy 'run' tego samego runId (wznowienia Workflow: ten sam runId, kolejne starty).
// Bez nich (albo przy jednym starcie) wynik jest taki jak przed TASK-ORC-RUN-RESUME-TELEMETRY-001.
export function legacyRunToEvents({ steps = [], run = null, project, siblings = [] }) {
  const first = run || steps[0];
  if (!first) return [];
  const runId = first.runId;
  const process = processOf(first.workflowName);
  const seg = run ? segmentInfo(siblings, run) : null;
  const n = seg ? seg.n : 1;
  // taskRef segmentu ubitego (bez `result`) bierzemy z innych segmentów tego runId: bez niego jego kroki wypadają z kosztu zadania.
  const taskRef = (run && SAFE_REF.test(run.taskRef || '') ? run.taskRef : null)
    || (seg && seg.taskRef)
    || taskRefFromWorkflowName(first.workflowName);
  const base = { process, project, runId, ...(taskRef ? { taskRef } : {}) };

  const ordered = steps
    .map((s, i) => ({ s, i, ts: iso(s.ts) }))
    .filter((x) => x.ts)
    .sort((a, b) => a.ts.localeCompare(b.ts) || a.i - b.i);

  const units = new Map(); // unitKey → { impl: n, lastVerdictId }
  const usedIds = new Map();
  const events = [];

  for (const { s, i, ts } of ordered) {
    const p = parseStepLabel(s.label);
    const unitKey = `${p.group ?? ''}:${p.unit}`;
    const u = units.get(unitKey) || { impl: 0, lastVerdictId: null };
    let attempt; let fixes = null;
    if (p.role === 'implementer') {
      u.impl += 1;
      attempt = u.impl;
      if (u.impl > 1) fixes = u.lastVerdictId;
    } else {
      attempt = p.round ?? (u.impl || (p.canonical ? 1 : null));
    }
    // Część ręcznych skryptów numeruje rundy od zera (`-0`) — schemat wymaga attempt ≥ 1.
    if (attempt !== null && attempt < 1) attempt = attempt + 1;

    let stepId = p.canonical ? `${unitKey}:${p.role}#${attempt ?? 1}` : String(s.label || `step-${i}`);
    const n = usedIds.get(stepId) || 0;
    usedIds.set(stepId, n + 1);
    if (n) stepId = `${stepId}.${n + 1}`;
    if (p.role === 'verifier' || p.role === 'gate') u.lastVerdictId = stepId;
    units.set(unitKey, u);

    const outcome = normalizeOutcome(s.outcome);
    const cause = causeOf(outcome, p.role, String(s.label || ''));
    // TASK-OBS-018: ustalenia z identyfikatorami reguł niosą wyłącznie kroki werdyktu (verifier, gate). Sondy
    // `final-checks` mają role gate, ale bez findings w wyniku, więc pole dla nich nie powstaje.
    const verdictStep = p.role === 'verifier' || p.role === 'gate';
    const ruleHits = verdictStep ? normalizeRuleHits(s.ruleHits) : null;
    const rulesChecked = verdictStep ? normalizeRulesChecked(s.rulesChecked) : null;
    const checks = p.role === 'probe' ? normalizeProbeChecks(s.checks) : null;
    // E2a/E2b: tryb delegacji reguł do lintu niesie krok weryfikatora warstwy i krok bramki końcowej (sondy mają inną rolę albo brak pól).
    const delegationFields = p.role === 'verifier' || p.role === 'gate' ? normalizeStepDelegation(s) : {};
    events.push({
      id: deterministicId(`${runId}::${s.agentId || `${s.label}#${i}`}`),
      ts, kind: 'step.end', ...base,
      step: {
        id: stepId, group: p.group, role: p.role, agent: s.agentType ?? null,
        model: s.model ?? null, attempt: attempt ?? null, fixes,
        ...(ruleHits ? { ruleHits } : {}),
        ...(rulesChecked !== null ? { rulesChecked } : {}),
        ...(checks ? { checks } : {}),
        ...(s.external ? { external: s.external } : {}),
        ...delegationFields,
      },
      outcome,
      ...(cause ? { cause } : {}),
      m: {
        toolCalls: int(s.toolCalls), durationMs: int(s.durationMs),
        tokensIn: int(s.inputTokens), tokensOut: int(s.outputTokens),
        cacheRead: int(s.cacheReadTokens), cacheWrite: int(s.cacheWriteTokens),
        costUsd: Number.isFinite(s.costUsd) ? s.costUsd : null,
        // TASK-OBS-020: pola tylko gdy kolektor je zmierzył — stare rekordy dają zdarzenia bajt w bajt jak dotąd.
        ...(Number.isInteger(s.turns) ? { turns: s.turns } : {}),
        ...(Number.isInteger(s.firstTurnTokens) ? { firstTurnTokens: s.firstTurnTokens } : {}),
      },
    });
  }

  // TASK-OBS-012: naruszenia pierwszej bramki końcowej → warstwy (id są już w id kroków; bez ścieżek).
  const blame = run && run.gateBlame;
  if (blame && Array.isArray(blame.units)) {
    const gate = firstFinalGates(events).get(runId);
    if (gate) {
      gate.step.blamed = blame.units.filter((u) => typeof u === 'string');
      gate.step.unblamed = Number.isInteger(blame.unblamed) && blame.unblamed >= 0 ? blame.unblamed : 0;
    }
  }

  const runTs = run ? iso(run.ts) : null;
  const stepTs = ordered.map((x) => x.ts);
  // Snapshot wznowienia niesie też agentów z cache (czas startu z poprzedniego segmentu), więc start segmentu n ≥ 2
  // liczymy z `startedAt` (wf.startTime) albo z pierwszego świeżego kroku, nie z najstarszego kroku w pliku.
  const isCached = (x) => normalizeOutcome(x.s.outcome) === 'cached';
  const freshTs = ordered.filter((x) => !isCached(x)).map((x) => x.ts);
  const startedTs = run ? iso(run.startedAt) : null;
  const startTs = [runTs, startedTs, (n > 1 ? freshTs : stepTs)[0]].filter(Boolean).sort()[0];
  if (startTs) {
    const engine = (run && run.engine) || (seg && seg.engine) || null;
    const meta = runMetaOf(run, seg, n);
    events.unshift({
      id: deterministicId(segmentEventKey(runId, 'start', n)), ts: startTs, kind: 'run.start', ...base,
      ...(engine ? { engine } : {}),
      ...(run && Array.isArray(run.plan) && run.plan.length ? { plan: run.plan } : {}),
      ...(meta ? { run: meta } : {}),
    });
  }

  if (run) {
    const endTs = [runTs, stepTs[stepTs.length - 1]].filter(Boolean).sort().pop();
    const outcome = runOutcome(run, events);
    // `wf.totalToolCalls` obejmuje agentów z cache; gdy snapshot ich ma, liczymy wywołania ze świeżych kroków tego segmentu.
    const hasCached = ordered.some(isCached);
    const toolCalls = hasCached
      ? ordered.filter((x) => !isCached(x)).reduce((sum, x) => sum + (Number.isFinite(x.s.toolCalls) ? x.s.toolCalls : 0), 0)
      : int(run.totalToolCalls);
    events.push({
      id: deterministicId(segmentEventKey(runId, 'end', n)),
      ts: endTs, kind: 'run.end', ...base,
      outcome,
      ...(outcome === 'halted' && isLayerHalt(run) ? { cause: haltCauseOf(run) } : {}),
      ...(runGateInfo(run) ? { gate: runGateInfo(run) } : {}),
      m: { toolCalls, durationMs: int(run.durationMs), costUsd: Number.isFinite(run.costUsd) ? run.costUsd : null },
    });
  }
  return events;
}

// Pole `run` zdarzenia run.start. Segment 1: jak dotąd (z `result.runMeta` snapshotu). Segment n ≥ 2: `runMeta` snapshotu nie jest
// wiarygodny (prepare liczył go z historii, w której zatrzymany segment widniał jako `ok`), więc `reason` wynika z wyniku poprzednich
// segmentów (classifyRun), `seq` = seq segmentu 1 + n − 1, a `segment` = n. Flagi z własnego `runMeta`, w razie braku z innego segmentu.
function runMetaOf(run, seg, n) {
  const own = run ? sanitizeRunMeta(run.runMeta) : null;
  if (!seg || n === 1) return own;
  const prior = seg.prev.map((r) => ({ ts: iso(r.ts) || '', outcome: runOutcome(r, []) }));
  const out = { ...(own || {}), reason: classifyRun({ prior }).reason, seq: (seg.seq1 ?? 1) + n - 1, segment: n };
  if (!out.flags && seg.flags) {
    const inherited = sanitizeRunMeta({ flags: seg.flags });
    if (inherited && inherited.flags) out.flags = inherited.flags;
  }
  return out;
}
