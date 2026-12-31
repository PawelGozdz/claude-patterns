#!/usr/bin/env node
// scripts/workflow-metrics-collect.mjs — collector metryk workflow per-krok (TASK-OBS-002 §1).
// Deterministyczny, zero LLM (D2). Skanuje rekordy przebiegów Workflow ze wszystkich projektów
// (~/.claude/projects/<slug>/<session>/workflows/wf_*.json), łączy je z journalem i transkryptami
// subagentów i emituje po jednej linii per krok + jednej per przebieg do
// ~/.claude/metrics/workflow-steps.jsonl (D1: płaskie JSONL, append-only).
//
// Idempotencja: klucz runId+agentId (kroki) / runId (przebieg). Plik jest append-only, dedup robi
// się przy odczycie (ostatnia linia wygrywa) — patrz recordKey()/dedupeRecords() w lib. Collector
// dodatkowo NIE dopisuje rekordów, których klucz już w pliku jest, więc powtórne uruchomienie
// niczego nie duplikuje.
//
// Outcome (D3, rekonstrukcja regułami):
//   wpis "result" w journalu  → werdykt z treści (result.verdict, np. GO/NO_GO) albo 'ok'
//   "started" bez "result"    → 'silent-death' (agent umarł bez StructuredOutput); w przebiegu killed/failed → 'killed'/'failed'
//                               (agent przerwany razem z przebiegiem, nie cichy zgon — ORC-167)
//   cached:true w progress    → 'cached' (resume z cache — bez kosztu)
//   brak journalu             → 'unknown' + partial:true
//
// Koszt (D4): 4 liczniki usage z transkryptu agenta (jedyne wierne źródło — ~91% kosztu to cache
// read/write, memory workflow-cost-is-context-not-work) × stawki z ~/.claude/metrics/prices.json.
// Gdy transkryptu brak: outputTokens = pole `tokens` z workflowProgress + partial:true.
//
// Snapshot runtime.yml (D5): hash + kopia planu do ~/.claude/metrics/runtime-snapshots/<hash>.yml —
// konformancję liczymy względem planu z momentu przebiegu, nie dzisiejszego.
//
// Użycie:  node scripts/workflow-metrics-collect.mjs [--quiet] [--dry-run]

import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import {
  METRICS_DIR, STEPS_FILE, SNAPSHOTS_DIR, PROJECTS_DIR,
  readJsonl, recordKey, resolveProjectSlug, sha256short,
  readTranscriptUsage, estimateCostUsd, loadPrices,
} from './workflow-metrics-lib.mjs';
import { appendEventsDedup } from './lib/telemetry-events.mjs';
import { sanitizeRunMeta } from './lib/run-meta.mjs';
import { legacyRunToEvents, projectFromSlug } from './lib/telemetry-legacy.mjs';
import { blameFromResult } from './lib/final-gate-blame.mjs';
import { normalizeRuleHits, normalizeRulesChecked, normalizeProbeChecks } from './lib/telemetry-rules.mjs';
import { runGateFields, stepVerdictFields, rescuesByLayer, delegationByLabel, stepDelegationFields } from './lib/telemetry-gate-fields.mjs';
import { segmentInfo } from './lib/telemetry-segments.mjs';

const __dirname = path.dirname(url.fileURLToPath(import.meta.url));
export const DEFAULT_PRICES_PATH = path.join(__dirname, 'workflow-metrics-prices.default.json');

// Buduje rekordy dla JEDNEGO przebiegu. Czyste I/O na podanych ścieżkach — testowalne na fixture'ach.
//   wfPath            — plik wf_*.json
//   runDir            — katalog z journal.jsonl + agent-<id>.jsonl (<session>/subagents/workflows/<runId>)
//   fallbackAgentsDir — <session>/subagents (starsze przebiegi trzymały transkrypty płasko)
export function collectRun({ wfPath, wf: wfParsed, runDir, fallbackAgentsDir, prices, project, sessionId, runtimeYmlHash }) {
  let wf = wfParsed;
  if (!wf) {
    // wf_*.json bywa w połowie zapisu albo trwale uszkodzony — jeden zły plik nie może
    // wywalić całej kolekcji (wymóg: przeżyj uszkodzone wejście).
    try { wf = JSON.parse(fs.readFileSync(wfPath, 'utf8')); }
    catch (e) {
      console.error(`[workflow-metrics] pomijam nieczytelny ${wfPath}: ${e.message}`);
      return null;
    }
  }
  const journalPath = runDir ? path.join(runDir, 'journal.jsonl') : null;
  const journal = journalPath && fs.existsSync(journalPath) ? readJsonl(journalPath) : null;

  const startedAgents = new Set();
  const resultByAgent = new Map();
  for (const e of journal || []) {
    if (e.type === 'started' && e.agentId) startedAgents.add(e.agentId);
    if (e.type === 'result' && e.agentId) resultByAgent.set(e.agentId, e.result);
  }

  const logs = Array.isArray(wf.logs) ? wf.logs : [];
  const logReason = (label) => {
    const line = logs.find((l) => typeof l === 'string' && l.startsWith(`${label}:`));
    return line ? line.slice(label.length + 1).trim() : null;
  };

  const agents = (wf.workflowProgress || []).filter((p) => p.type === 'workflow_agent');
  const steps = [];
  // ORC-167: powód cichej śmierci z `result.askErrors` (journal go nie niesie) i ślad ratunku (`result.silentRescues`).
  const resultObj = wf.result && typeof wf.result === 'object' ? wf.result : {};
  const askErrorByLabel = new Map();
  for (const e of Array.isArray(resultObj.askErrors) ? resultObj.askErrors : []) {
    if (e && typeof e.label === 'string' && typeof e.message === 'string' && !askErrorByLabel.has(e.label)) askErrorByLabel.set(e.label, e.message);
  }
  const rescueQueue = rescuesByLayer(resultObj);
  // E2a: tryb delegacji reguł do lintu per krok weryfikatora warstwy (wpisy w kolejności wywołań, łączone po etykiecie).
  const delegationQueue = delegationByLabel(resultObj);
  const runAborted = wf.status === 'killed' || wf.status === 'failed' ? wf.status : null;

  for (const a of agents) {
    // agentId pochodzi z treści JSON (nie z readdirSync) — walidacja charsetu zanim trafi do ścieżki
    const safeAgentId = /^[A-Za-z0-9_-]+$/.test(a.agentId ?? '') ? a.agentId : null;
    const transcriptCandidates = safeAgentId ? [
      runDir ? path.join(runDir, `agent-${safeAgentId}.jsonl`) : null,
      fallbackAgentsDir ? path.join(fallbackAgentsDir, `agent-${safeAgentId}.jsonl`) : null,
    ].filter(Boolean) : [];
    const transcriptPath = transcriptCandidates.find((p) => fs.existsSync(p)) || null;
    // Jeden odczyt transkryptu daje licznik tokenów, liczbę tur i rozmiar pierwszej tury (TASK-OBS-020).
    const transcript = a.cached ? null : readTranscriptUsage(transcriptPath);
    const usage = transcript ? transcript.usage : null;

    let outcome; let reason = null; let rescue = null;
    if (a.cached) {
      outcome = 'cached';
    } else if (resultByAgent.has(a.agentId)) {
      const r = resultByAgent.get(a.agentId);
      outcome = (r && typeof r === 'object' && typeof r.verdict === 'string') ? r.verdict : 'ok';
      if (r && typeof r === 'object' && typeof r.reason === 'string') reason = r.reason;
    } else if (journal && startedAgents.has(a.agentId) && runAborted) {
      outcome = runAborted; // przerwany razem z przebiegiem — nie ma czego ratować ani czego liczyć jako cichy zgon
      reason = `run-${runAborted}`;
    } else if (journal && startedAgents.has(a.agentId)) {
      outcome = 'silent-death';
      reason = logReason(a.label) ?? shortReason(askErrorByLabel.get(a.label));
      if (typeof a.label === 'string' && a.label.endsWith('-impl')) {
        const next = (rescueQueue.get(a.label.slice(0, -5)) || []).shift();
        if (next) rescue = { files: next.files, attempt: next.attempt };
      }
    } else if (journal) {
      // agent jest w progress, ale journal go nie widział — przerwany przed startem
      outcome = 'not-started';
      reason = logReason(a.label);
    } else {
      outcome = 'unknown';
    }

    // TASK-OBS-018: ustalenia werdyktu jako identyfikatory reguł (VERDICT_SCHEMA.findings / rules_checked).
    // Normalizacja tu, żeby surowy workflow-steps.jsonl nie niósł wolnego tekstu; rolę sprawdza dopiero konwerter.
    const verdictResult = resultByAgent.get(a.agentId);
    const verdictObj = verdictResult && typeof verdictResult === 'object' ? verdictResult : null;
    const ruleHits = verdictObj ? normalizeRuleHits(verdictObj.findings) : null;
    const rulesChecked = verdictObj ? normalizeRulesChecked(verdictObj.rules_checked) : null;
    // Wynik sondy (CHECKS_SCHEMA): pass|fail|skipped per kontrola; bez tego sonda jest w zdarzeniu nieodróżnialna od zielonej.
    const checks = verdictObj ? normalizeProbeChecks(verdictObj) : null;
    // ORC-167: NO_GO bez powodu w rekordzie — identyfikatory reguł (`ruleIds`, `violationCount`) zamiast pustego `reason`.
    const verdictFields = stepVerdictFields(verdictObj);
    if (outcome === 'NO_GO' && reason === null && !verdictFields.ruleIds) reason = verdictFields.violationCount ? 'violations-without-rule-id' : 'no-findings';

    // E2b: wpisy bramki mają etykiety jej wywołań (`final-gate`, `-r2`, `-retry`, `-restale`); sondy `final-checks` ich nie dostają.
    const dq = typeof a.label === 'string' && (a.label.endsWith('-verify') || a.label.startsWith('final-gate')) ? delegationQueue.get(a.label) : null;
    const delegationFields = dq && dq.length ? stepDelegationFields(dq.shift(), ruleHits) : {};

    const partial = !a.cached && !usage;
    const costUsd = a.cached ? 0 : estimateCostUsd(usage, a.model, prices);

    steps.push({
      type: 'step',
      ts: a.startedAt ? new Date(a.startedAt).toISOString() : wf.timestamp,
      project, sessionId,
      runId: wf.runId,
      taskId: wf.taskId ?? null,
      workflowName: wf.workflowName ?? null,
      agentId: a.agentId,
      phase: a.phaseTitle ?? null,
      label: a.label ?? null,
      agentType: a.agentType ?? null,
      model: a.model ?? null,
      attempt: a.attempt ?? null,
      outputTokens: usage ? usage.outputTokens : (a.cached ? 0 : a.tokens ?? null),
      inputTokens: usage ? usage.inputTokens : null,
      cacheReadTokens: usage ? usage.cacheReadTokens : null,
      cacheWriteTokens: usage ? usage.cacheWriteTokens : null,
      reportedTokens: a.tokens ?? null, // licznik z workflowProgress (inna miara niż outputTokens)
      toolCalls: a.toolCalls ?? null,
      durationMs: a.durationMs ?? null,
      ...(transcript && transcript.turns > 0 ? { turns: transcript.turns, firstTurnTokens: transcript.firstTurnTokens } : {}),
      outcome, reason,
      ...(ruleHits ? { ruleHits } : {}),
      ...externalReviewFields(wf, a.label),
      ...verdictFields,
      ...(rescue ? { rescue } : {}),
      ...(rulesChecked !== null ? { rulesChecked } : {}),
      ...(checks ? { checks } : {}),
      ...delegationFields,
      resumedFrom: wf.resumeFromRunId ?? null,
      costUsd,
      runtimeYmlHash: runtimeYmlHash ?? null,
      ...(partial ? { partial: true } : {}),
    });
  }

  const costKnown = steps.filter((s) => Number.isFinite(s.costUsd));
  const run = {
    type: 'run',
    ts: wf.timestamp,
    project, sessionId,
    runId: wf.runId,
    taskId: wf.taskId ?? null,
    workflowName: wf.workflowName ?? null,
    status: wf.status ?? null,
    // Start tego uruchomienia narzędzia (wznowienie nadpisuje plik tym samym runId i nowym taskId): z niego `run.start` segmentu.
    ...(Number.isFinite(wf.startTime) ? { startedAt: new Date(wf.startTime).toISOString() } : {}),
    escalatedAt: wf.result?.escalatedAt ?? null,
    agentCount: wf.agentCount ?? agents.length,
    totalTokens: wf.totalTokens ?? null,
    totalToolCalls: wf.totalToolCalls ?? null,
    durationMs: wf.durationMs ?? null,
    resumedFrom: wf.resumeFromRunId ?? null,
    costUsd: costKnown.length ? +costKnown.reduce((s, x) => s + x.costUsd, 0).toFixed(6) : null,
    costCoverage: agents.length ? +(costKnown.length / agents.length).toFixed(2) : null,
    runtimeYmlHash: runtimeYmlHash ?? null,
    ...runResultFields(wf),
  };

  return { steps, run };
}

// Powód z komunikatu błędu agenta: jedna linia, ucięta (komunikat bywa długi i może cytować fragmenty kodu).
function shortReason(msg) {
  if (typeof msg !== 'string' || !msg.trim()) return null;
  return msg.replace(/\s+/g, ' ').trim().slice(0, 160);
}

// Zapisany rekord `run` jest nieaktualny, gdy plik przebiegu ma od tamtej pory więcej agentów (wznowienie w miejscu)
// albo inne `taskId` (nowy start narzędzia: wznowienie z mniejszą liczbą wywołań też jest nowym segmentem).
export function isStaleRunSnapshot(prevRun, wf) {
  if (!prevRun || !wf) return false;
  if (typeof prevRun.taskId === 'string' && typeof wf.taskId === 'string' && prevRun.taskId !== wf.taskId) return true;
  const was = Number(prevRun.agentCount);
  const now = Number.isFinite(Number(wf.agentCount)) ? Number(wf.agentCount) : (wf.workflowProgress || []).filter((p) => p.type === 'workflow_agent').length;
  return Number.isFinite(was) && now > was;
}

// Plan z wyniku skryptu → lista {id, group?, role?}; śmieci odrzucone, żeby `run.start` przeszedł schemat.
export function sanitizePlan(raw) {
  if (!Array.isArray(raw)) return null;
  const items = raw
    .filter((x) => x && typeof x.id === 'string' && x.id)
    .map((x) => ({
      id: x.id,
      ...(typeof x.group === 'string' && x.group ? { group: x.group } : {}),
      ...(typeof x.role === 'string' && x.role ? { role: x.role } : {}),
    }));
  return items.length ? items : null;
}

// Pola z `result` kanonicznego skryptu (2026-10-10). `wf.taskId` to losowy identyfikator
// narzędzia Workflow, nie TS-ID — prawdziwy task siedzi w `result.taskId` (350/417 przebiegów).
// Kanoniczny skrypt nie kończy się HALT-em na poziomie przebiegu (409/417 to `STAGE_NOT_COMMIT`),
// a `result.escalatedAt` nie istnieje — o tym, czy praca przeszła, mówi werdykt bramki końcowej.
// TASK-MULTI-AGENT-007: krok `<warstwa>-agy-review-<próba>` uruchamia zewnętrzny model; dostawcę, model i tokeny
// niesie wynik przebiegu (`report.agyReview`), nie agent-pośrednik (haiku), który tylko woła skrypt.
export function externalReviewFields(wf, label) {
  const m = String(label || '').match(/^(.+)-agy-review-(\d+)$/);
  const entry = m && (wf?.result?.agyReview?.layers ?? []).find((e) => e.layer === m[1] && e.attempt === Number(m[2]));
  if (!entry) return {};
  const count = (v) => (Number.isInteger(v) ? v : null);
  const text = (v) => (typeof v === 'string' ? v.slice(0, 80) : null);
  return {
    external: {
      provider: text(entry.provider) ?? 'agy', model: text(entry.model), tier: text(entry.tier), tierReason: text(entry.tierReason),
      status: entry.status === 'reviewed' ? 'reviewed' : 'skipped', reason: text(entry.reason),
      findings: Array.isArray(entry.findings) ? entry.findings.length : 0,
      confirmed: count(entry.confirmed), rejected: count(entry.rejected), durationSeconds: count(entry.durationSeconds),
      tokensIn: count(entry.usage?.input_tokens), tokensOut: count(entry.usage?.output_tokens), tokensTotal: count(entry.usage?.total_tokens),
    },
  };
}

export function runResultFields(wf) {
  const r = wf && typeof wf.result === 'object' && wf.result ? wf.result : {};
  return {
    taskRef: typeof r.taskId === 'string' ? r.taskId : null,
    finalVerdict: r.finalGate && typeof r.finalGate.verdict === 'string' ? r.finalGate.verdict : null,
    // Plan i wersja silnika niesie wynik skryptu (z argumentów `orchestrate-prepare`), więc para
    // runId↔plan powstaje bez przekazywania id z prepare: collector zna `wf.runId` z narzędzia Workflow.
    plan: sanitizePlan(r.telemetryPlan),
    engine: typeof r.engine === 'string' && /^[0-9a-f]{7,40}$/.test(r.engine) ? r.engine : null,
    // TASK-OBS-020: numer i powód przebiegu + flagi eksperymentów (null = przebieg sprzed zmiany).
    // ORC-179: warstwy pominięte przez próbkowanie weryfikatora (`result.verifySample.skipped`) dochodzą do `run.start.run.verifySkipped`.
    runMeta: sanitizeRunMeta(r.verifySample && Array.isArray(r.verifySample.skipped) ? { ...(r.runMeta || {}), verifySkipped: r.verifySample.skipped } : r.runMeta),
    // TASK-OBS-012: które warstwy wskazują naruszenia pierwszej bramki końcowej (null = nie da się ustalić).
    gateBlame: blameFromResult(r),
    // ORC-167: powód werdyktu bramki końcowej (przyczyna, reguły, gałąź maszynowa, delta) i miejsce zatrzymania.
    ...runGateFields(r),
  };
}

// Snapshot runtime.yml projektu: zapis kopii pod hashem, zwrot hasha (D5).
export function snapshotRuntimeYml(projectDir, { dryRun = false } = {}) {
  if (!projectDir) return null;
  const p = path.join(projectDir, '.claude', 'config', 'runtime.yml');
  if (!fs.existsSync(p)) return null;
  const text = fs.readFileSync(p, 'utf8');
  const hash = sha256short(text);
  if (!dryRun) {
    fs.mkdirSync(SNAPSHOTS_DIR, { recursive: true });
    const dest = path.join(SNAPSHOTS_DIR, `${hash}.yml`);
    if (!fs.existsSync(dest)) fs.writeFileSync(dest, text);
  }
  return hash;
}

export function findRunCandidates() {
  const out = [];
  if (!fs.existsSync(PROJECTS_DIR)) return out;
  for (const slug of fs.readdirSync(PROJECTS_DIR)) {
    const slugDir = path.join(PROJECTS_DIR, slug);
    let sessions;
    try { sessions = fs.readdirSync(slugDir); } catch { continue; }
    for (const session of sessions) {
      const wfDir = path.join(slugDir, session, 'workflows');
      let wfFiles;
      try { wfFiles = fs.readdirSync(wfDir); } catch { continue; } // katalog mógł zniknąć w międzyczasie
      for (const f of wfFiles) {
        if (!/^wf_.*\.json$/.test(f)) continue;
        const runId = f.replace(/\.json$/, '');
        const runDir = path.join(slugDir, session, 'subagents', 'workflows', runId);
        out.push({
          slug, session, runId,
          wfPath: path.join(wfDir, f),
          runDir: fs.existsSync(runDir) ? runDir : null,
          fallbackAgentsDir: path.join(slugDir, session, 'subagents'),
        });
      }
    }
  }
  return out;
}

export function main(argv = process.argv.slice(2)) {
  const quiet = argv.includes('--quiet');
  const dryRun = argv.includes('--dry-run');
  const log = (...a) => { if (!quiet) console.log(...a); };

  const prices = loadPrices({ defaultPricesPath: DEFAULT_PRICES_PATH });
  if (!prices) console.error('[workflow-metrics] brak prices.json i szablonu — koszty będą null');

  // Ten sam runId potrafi leżeć w dwóch sesjach (kopia rekordu) — preferuj tę z journalem.
  const byRunId = new Map();
  for (const c of findRunCandidates()) {
    const prev = byRunId.get(c.runId);
    if (!prev || (!prev.runDir && c.runDir)) byRunId.set(c.runId, c);
  }

  const existingRecords = readJsonl(STEPS_FILE);
  const existingKeys = new Set(existingRecords.map(recordKey));
  const existingRuns = new Map(existingRecords.filter((r) => r.type === 'run').map((r) => [r.runId, r]));
  // Wszystkie zapisane rekordy `run` per runId (wznowienia Workflow dopisują kolejne snapshoty tego samego runId):
  // z nich wynika numer segmentu i wiedza odziedziczona po wcześniejszych startach (taskRef, engine, flagi).
  const runLines = new Map();
  for (const r of existingRecords) {
    if (r.type !== 'run') continue;
    if (!runLines.has(r.runId)) runLines.set(r.runId, []);
    runLines.get(r.runId).push(r);
  }
  const projectDirCache = new Map();
  const projectNameCache = new Map();
  const lines = [];
  // Zdarzenia v1 (ADR 0012) z tych samych rekordów — równolegle do workflow-steps.jsonl, dopóki
  // raporty (workflow-metrics-report, telemetry-freshness) czytają stary format. Historię sprzed
  // wdrożenia przenosi `telemetry-migrate-legacy.mjs`; deterministyczne id chronią przed duplikatami.
  const v1Events = [];
  let skippedRunning = 0; let skippedExisting = 0; let refreshed = 0;

  for (const c of byRunId.values()) {
    // Każdy przebieg w osobnym try/catch — jeden uszkodzony plik nie może zabić całej kolekcji.
    try {
      let wf;
      try { wf = JSON.parse(fs.readFileSync(c.wfPath, 'utf8')); } catch { continue; } // w połowie zapisu / uszkodzony
      if (wf.status === 'running') { skippedRunning++; continue; }
      if (existingKeys.has(`${wf.runId}::run`)) {
        // ORC-167: przebieg wznowiony pod tym samym runId rośnie po zebraniu — stary snapshot (np. 9 agentów, bez werdyktu)
        // zostawałby na zawsze. Nowszy rekord `run` wygrywa przy odczycie (dedupeRecords: ostatnia linia).
        if (!isStaleRunSnapshot(existingRuns.get(wf.runId), wf)) { skippedExisting++; continue; }
        refreshed++;
      }

      if (!projectDirCache.has(c.slug)) projectDirCache.set(c.slug, resolveProjectSlug(c.slug));
      const projectDir = projectDirCache.get(c.slug);
      const runtimeYmlHash = snapshotRuntimeYml(projectDir, { dryRun });

      const collected = collectRun({
        wfPath: c.wfPath, wf, runDir: c.runDir, fallbackAgentsDir: c.fallbackAgentsDir,
        prices, project: c.slug, sessionId: c.session, runtimeYmlHash,
      });
      if (!collected) continue;
      const { steps, run } = collected;
      // Segment bez `result` (ubity) nie zna taskRef ani silnika: uzupełniamy z wcześniejszych startów tego runId.
      const siblings = runLines.get(run.runId) || [];
      const seg = segmentInfo(siblings, run);
      if (!run.taskRef && seg.taskRef) run.taskRef = seg.taskRef;
      if (!run.engine && seg.engine) run.engine = seg.engine;
      for (const s of steps) if (!existingKeys.has(recordKey(s))) lines.push(s);
      lines.push(run);
      v1Events.push(...legacyRunToEvents({ steps, run, project: projectFromSlug(c.slug, projectNameCache), siblings }));
      if (!runLines.has(run.runId)) runLines.set(run.runId, []);
      runLines.get(run.runId).push(run);
      log(`  + ${run.runId} (${run.workflowName ?? '?'}) — ${steps.length} kroków, status ${run.status}, koszt ~$${run.costUsd ?? '?'}`);
    } catch (e) {
      console.error(`[workflow-metrics] pomijam przebieg ${c.runId} (${c.wfPath}): ${e.message}`);
    }
  }

  if (lines.length && !dryRun) {
    fs.mkdirSync(METRICS_DIR, { recursive: true });
    fs.appendFileSync(STEPS_FILE, lines.map((l) => JSON.stringify(l)).join('\n') + '\n');
  }
  log(`[workflow-metrics] dopisano ${lines.length} rekordów (pominięto: ${skippedExisting} już zebranych, ${skippedRunning} w toku; odświeżono nieaktualnych: ${refreshed}) → ${STEPS_FILE}`);
  if (v1Events.length) {
    // Best-effort jak cały collector: błąd zapisu v1 nie może zablokować zapisu starego formatu.
    const v1 = appendEventsDedup(v1Events, { dryRun });
    if (v1.error) console.error(`[workflow-metrics] zdarzenia v1 niezapisane: ${v1.error}`);
    for (const r of v1.rejected) console.error(`[workflow-metrics] zdarzenie v1 odrzucone ${r.id}: ${r.errors.join('; ')}`);
    log(`[workflow-metrics] zdarzenia v1: ${v1.written} zapisanych, ${v1.skipped} już było, ${v1.rejected.length} odrzuconych`);
  }
  return lines.length;
}

if (process.argv[1] && path.resolve(process.argv[1]) === url.fileURLToPath(import.meta.url)) {
  main();
}
