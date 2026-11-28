#!/usr/bin/env node
/**
 * tests/flow-evals/workflow-metrics/run.js — evale L1 systemu metryk workflow (TASK-OBS-002 §6).
 * Uruchamiaj przy każdej zmianie collectora/raportu/konformancji:
 *   node tests/flow-evals/workflow-metrics/run.js
 *
 * E1 collector-golden  — PRAWDZIWE, zarchiwizowane fixture'y przebiegu wf_379c0a41-ff2
 *                        (TS-TOKEN-TOPUP-001/A2, 2026-08-14: 2× silent-death implementera).
 *                        Collector musi wyprodukować DOKŁADNIE oczekiwane rekordy — regresyjna
 *                        kotwica formatu i parsera transkryptów (dedup usage po message.id).
 * E2 budget-regression — spreparowane rekordy 2 runów: wzrost >50% kosztu i utrata wyniku dają
 *                        REGRESSION; szum <20% NIE alarmuje.
 * E3 conformance       — plan zgodny → OK; pominięty verify + agent spoza slotu → DEVIATIONS.
 *
 * Fixtures cenowe: fixtures/prices.json to ZAMROŻONA kopia — celowo niezależna od
 * scripts/workflow-metrics-prices.default.json, żeby aktualizacja cennika nie psuła goldenów.
 */

const path = require('path');
const FIX = path.join(__dirname, 'fixtures');

let failed = 0;
const check = (name, cond, detail = '') => {
  if (cond) process.stdout.write(`  ✅ ${name}\n`);
  else { failed++; process.stdout.write(`  ❌ ${name}${detail ? ` — ${detail}` : ''}\n`); }
};

async function main() {
  const { collectRun } = await import('../../../scripts/workflow-metrics-collect.mjs');
  const { buildRegressionReport, buildSessionsReport } = await import('../../../scripts/workflow-metrics-report.mjs');
  const { checkConformance, parsePlan, unitKey, parseLabel } = await import('../../../scripts/workflow-conformance.mjs');
  const { estimateCostUsd } = await import('../../../scripts/workflow-metrics-lib.mjs');
  const YAML = (await import('yaml')).default;
  const fs = require('fs');

  // ── E1: collector-golden na realnych fixture'ach ─────────────────────────────
  process.stdout.write('E1 collector-golden (wf_379c0a41-ff2)\n');
  const prices = JSON.parse(fs.readFileSync(path.join(FIX, 'prices.json'), 'utf8'));
  const runDir = path.join(FIX, 'wf_379c0a41-ff2');
  const { steps, run } = collectRun({
    wfPath: path.join(runDir, 'wf_379c0a41-ff2.json'),
    runDir,
    prices,
    project: '-opt-projects-juz-ide-api-1',
    sessionId: '6284f48f-e640-462b-8edd-6f8a0d2e51a6',
    runtimeYmlHash: 'fixturehash1',
  });

  check('2 kroki', steps.length === 2, `got ${steps.length}`);
  const s1 = steps.find((s) => s.agentId === 'a2c33965e5813f482');
  const s2 = steps.find((s) => s.agentId === 'acde630999990897c');
  check('oba kroki silent-death', s1?.outcome === 'silent-death' && s2?.outcome === 'silent-death',
    `got ${s1?.outcome}/${s2?.outcome}`);
  check('reason z logów workflow', /StructuredOutput/.test(s1?.reason ?? '') && /StructuredOutput/.test(s2?.reason ?? ''));
  // 4 liczniki z transkryptu (dedup: ostatnia linia usage per message.id) — kotwica parsera
  const u1 = { inputTokens: 80, outputTokens: 36694, cacheWriteTokens: 129354, cacheReadTokens: 3670819 };
  const u2 = { inputTokens: 80, outputTokens: 23253, cacheWriteTokens: 94740, cacheReadTokens: 3191150 };
  for (const [k, v] of Object.entries(u1)) check(`A2-impl-1.${k} = ${v}`, s1?.[k] === v, `got ${s1?.[k]}`);
  for (const [k, v] of Object.entries(u2)) check(`A2-impl-2.${k} = ${v}`, s2?.[k] === v, `got ${s2?.[k]}`);
  // koszt z 4 liczników × cennik sonnet-5 (intro): dokładna wartość, nie przybliżenie
  check('A2-impl-1.costUsd = 1.424649', s1?.costUsd === 1.424649, `got ${s1?.costUsd}`);
  check('A2-impl-2.costUsd = 1.10777', s2?.costUsd === 1.10777, `got ${s2?.costUsd}`);
  check('ts kroku = startedAt z workflowProgress', new Date(s1?.ts).getTime() === 1786745782230, `got ${s1?.ts}`);
  check('metadane kroku', s1?.label === 'A2-impl-1' && s1?.phase === 'Infrastructure'
    && s1?.agentType === 'infrastructure-implementer' && s1?.model === 'claude-sonnet-5'
    && s1?.toolCalls === 58 && s1?.reportedTokens === 129373);
  check('rekord run: status/escalatedAt', run.status === 'completed' && run.escalatedAt === 'A2');
  check('rekord run: koszt = suma kroków', run.costUsd === 2.532419, `got ${run.costUsd}`);
  check('rekord run: totalTokens/toolCalls z wf', run.totalTokens === 239167 && run.totalToolCalls === 121 && run.agentCount === 2);

  // odporność na uszkodzone wejście (regresja po review 2026-08-15):
  // wf_*.json w połowie zapisu → collectRun zwraca null zamiast wywalić proces
  const corrupted = collectRun({ wfPath: path.join(FIX, 'corrupted-wf.json'), runDir: null, prices });
  check('uszkodzony wf.json → null (nie crash)', corrupted === null, `got ${JSON.stringify(corrupted)}`);
  // niekompletny wpis cennika → null zamiast NaN zatruwającego sumy
  const usage = { inputTokens: 100, outputTokens: 100, cacheWriteTokens: 0, cacheReadTokens: 0 };
  check('niepełny cennik → null (nie NaN)',
    estimateCostUsd(usage, 'x-model', { models: { 'x-model': { input: 2, output: 10 } } }) === null);

  // ORC-097: model bez własnego wpisu (podwersja, sufiks kontekstu) liczony SZACUNKIEM po rodzinie
  const fam = { models: { 'claude-opus-5': { input: 5, output: 25, cacheWrite5m: 6.25, cacheRead: 0.5 } } };
  const famUsage = { inputTokens: 0, outputTokens: 1e6, cacheWriteTokens: 0, cacheReadTokens: 0 };
  check('estimateCostUsd falls back to the model family (opus-5-5, [1m])',
    estimateCostUsd(famUsage, 'claude-opus-5-5', fam) === 25 &&
    estimateCostUsd(famUsage, 'claude-opus-5-5[1m]', fam) === 25 &&
    estimateCostUsd(famUsage, 'claude-unknown-9', fam) === null);

  // ── E2: budget-regression na spreparowanym workflow-steps ────────────────────
  process.stdout.write('\nE2 budget-regression\n');
  const mkStep = (runId, label, costUsd, outcome) => ({
    type: 'step', runId, taskId: 'T1', label, costUsd, outcome, ts: null,
    outputTokens: 0, durationMs: 0,
  });
  const runs2 = [
    { type: 'run', runId: 'wf_r1', ts: '2026-08-01T10:00:00Z' },
    { type: 'run', runId: 'wf_r2', ts: '2026-08-02T10:00:00Z' },
  ];
  const steps2 = [
    // wzrost kosztu +60% tego samego labela → REGRESSION
    mkStep('wf_r1', 'impl:domain', 1.0, 'ok'), mkStep('wf_r2', 'impl:domain', 1.6, 'ok'),
    // utrata wyniku (ok → silent-death) → REGRESSION
    mkStep('wf_r1', 'impl:infra', 0.5, 'ok'), mkStep('wf_r2', 'impl:infra', 0.5, 'silent-death'),
    // szum +10% → BRAK alarmu
    mkStep('wf_r1', 'verify:domain', 1.0, 'GO'), mkStep('wf_r2', 'verify:domain', 1.1, 'GO'),
  ];
  const rows = buildRegressionReport(steps2, runs2);
  const rowFor = (label) => rows.find((r) => r.key === `T1::${label}`);
  check('wzrost +60% → REGRESSION', rowFor('impl:domain')?.flag === 'REGRESSION',
    `got ${JSON.stringify(rowFor('impl:domain'))}`);
  check('ok → silent-death → REGRESSION', rowFor('impl:infra')?.flag === 'REGRESSION',
    `got ${JSON.stringify(rowFor('impl:infra'))}`);
  check('szum +10% → cisza', rowFor('verify:domain') === undefined,
    `got ${JSON.stringify(rowFor('verify:domain'))}`);
  check('delta policzona', rowFor('impl:domain')?.deltaPct === 60);

  // ── E4: --sessions — delta KUMULATYWNYCH wpisów ECC costs.jsonl ─────────────
  process.stdout.write('\nE4 sessions-delta\n');
  const ce = (session_id, timestamp, cost, extra = {}) => ({
    session_id, timestamp, estimated_cost_usd: cost, model: 'claude-sonnet-5',
    transcript_path: '/home/x/.claude/projects/-opt-projects-demo/t.jsonl', ...extra,
  });
  const costEntries = [
    // sesja A: kumulatywnie 1.0 → 3.0 tego samego dnia → dzień liczy 3.0 (nie 4.0)
    ce('sesA', '2026-08-14T10:00:00Z', 1.0), ce('sesA', '2026-08-14T11:00:00Z', 3.0),
    // sesja B przez północ: dzień1 last 2.0, dzień2 last 5.0 → 2.0 + 3.0 (delta, nie 5.0)
    ce('sesB', '2026-08-14T23:00:00Z', 2.0), ce('sesB', '2026-08-15T01:00:00Z', 5.0),
  ];
  const sr = buildSessionsReport(costEntries, {});
  const day14 = sr.days.find((d) => d.day === '2026-08-14');
  const day15 = sr.days.find((d) => d.day === '2026-08-15');
  check('kumulatywne wpisy → ostatni per dzień (3.0+2.0)', day14?.sessionUsd === 5.0, `got ${day14?.sessionUsd}`);
  check('sesja przez północ → delta, nie suma (5.0-2.0)', day15?.sessionUsd === 3.0, `got ${day15?.sessionUsd}`);
  const srSince = buildSessionsReport(costEntries, { since: '2026-08-15' });
  check('--since tnie dni, ale delta liczona od pełnej historii sesji',
    srSince.days.length === 1 && srSince.days[0].sessionUsd === 3.0, JSON.stringify(srSince.days));
  check('per projekt zsumowany', sr.projects[0]?.project === '-opt-projects-demo' && sr.projects[0]?.usd === 8.0,
    JSON.stringify(sr.projects));

  // ── E3: conformance (plan zgodny → OK; braki → DEVIATIONS z poprawną listą) ─
  process.stdout.write('\nE3 conformance\n');
  const plan = parsePlan(fs.readFileSync(path.join(FIX, 'runtime-plan.yml'), 'utf8'), YAML);
  check('plan sparsowany', plan?.verify === 'quality-verifier' && plan?.finalGate === 'final-verifier'
    && plan?.layers.length === 2 && plan?.maxAttempts === 3);

  const st = (label, agentType, outcome, ts) => ({ type: 'step', label, agentType, outcome, ts });
  const goodRun = [
    st('impl:domain', 'domain-impl', 'ok', '2026-08-01T10:00:00Z'),
    st('verify:domain', 'quality-verifier', 'GO', '2026-08-01T10:10:00Z'),
    st('impl:infra', 'infra-impl', 'ok', '2026-08-01T10:20:00Z'),
    st('verify:infra', 'quality-verifier', 'GO', '2026-08-01T10:30:00Z'),
    st('final-gate', 'final-verifier', 'GO', '2026-08-01T10:40:00Z'),
  ];
  const good = checkConformance(goodRun, { escalatedAt: null }, plan);
  check('przebieg zgodny → OK', good.conformance === 'OK', JSON.stringify(good.deviations));

  const badRun = [
    st('impl:domain', 'domain-impl', 'ok', '2026-08-01T10:00:00Z'),
    // brak verify:domain — pominięty cykl weryfikacji warstwy
    st('impl:infra', 'rogue-agent', 'ok', '2026-08-01T10:20:00Z'), // agent spoza slotów
    st('verify:infra', 'quality-verifier', 'GO', '2026-08-01T10:30:00Z'),
    st('final-gate', 'final-verifier', 'GO', '2026-08-01T10:40:00Z'),
  ];
  const bad = checkConformance(badRun, { escalatedAt: null }, plan);
  const badCodes = bad.deviations.map((d) => d.code).sort();
  check('przebieg z brakami → DEVIATIONS(2)', bad.conformance === 'DEVIATIONS(2)', bad.conformance);
  check('lista: AGENT_OUTSIDE_SLOTS + MISSING_VERIFY',
    JSON.stringify(badCodes) === JSON.stringify(['AGENT_OUTSIDE_SLOTS', 'MISSING_VERIFY']),
    JSON.stringify(badCodes));
  check('MISSING_VERIFY wskazuje jednostkę domain',
    bad.deviations.some((d) => d.code === 'MISSING_VERIFY' && d.detail.includes("'domain'")));

  // parser labeli — obie konwencje mapują impl i verify na tę samą jednostkę
  check("unitKey: 'impl:U1:a1' i 'verify:U1:a1' → ta sama jednostka", unitKey('impl:U1:a1') === unitKey('verify:U1:a1'));
  check("unitKey: 'A2-impl-1' i 'A2-verify-existing-3' → 'A2'", unitKey('A2-impl-1') === 'A2' && unitKey('A2-verify-existing-3') === 'A2');
  check("unitKey: 'domain:typecheck' → 'domain' (jednostka-pierwsza)", unitKey('domain:typecheck') === 'domain');
  // rola musi być PEŁNYM segmentem — 'gateway' (⊃gate) / 'runtime' (⊃run) to jednostki, nie role
  check("parseLabel: 'gateway:impl' → unit 'gateway', rola 'impl'",
    JSON.stringify(parseLabel('gateway:impl')) === JSON.stringify({ role: 'impl', unit: 'gateway' }),
    JSON.stringify(parseLabel('gateway:impl')));
  check("parseLabel: 'git-status:U1' → rola 'git-status', unit 'U1'",
    JSON.stringify(parseLabel('git-status:U1')) === JSON.stringify({ role: 'git-status', unit: 'U1' }),
    JSON.stringify(parseLabel('git-status:U1')));

  // ── E5: ustalenia werdyktu jako identyfikatory reguł (TASK-OBS-018) ───────────
  process.stdout.write('\nE5 ruleHits z journala werdyktu\n');
  {
    const os = require('os');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'eval-wm-rules-'));
    const agent = (agentId, label, agentType) => ({ type: 'workflow_agent', agentId, label, agentType, model: 'claude-sonnet-5-5',
      attempt: 1, startedAt: 1786745782230, toolCalls: 4, durationMs: 1000, tokens: 10 });
    const wf = { runId: 'wf_rules-1', timestamp: '2026-11-10T10:00:00.000Z', workflowName: 'orchestrate', taskId: 't1', logs: [],
      workflowProgress: [
        agent('v1', 'domain:u-verify', 'code-quality-verifier'), agent('v2', 'domain:u-verify', 'code-quality-verifier'),
        agent('v3', 'app:u-verify', 'code-quality-verifier'), agent('i1', 'domain:u-impl', 'domain-application-implementer'),
        agent('p1', 'domain:u-checks-1', 'x-probe'),
      ] };
    const journal = [
      { type: 'started', agentId: 'v1' },
      { type: 'result', agentId: 'v1', result: { verdict: 'NO_GO', violations: ['x'], findings: [{ ruleId: 'A1', line: 5 }, 'Wolny tekst z błędem', { ruleId: 'cr7', line: 0 }], rules_checked: 8 } },
      { type: 'started', agentId: 'v2' }, { type: 'result', agentId: 'v2', result: { verdict: 'GO', findings: [], rules_checked: 5 } },
      { type: 'started', agentId: 'v3' }, { type: 'result', agentId: 'v3', result: { verdict: 'GO' } },
      { type: 'started', agentId: 'i1' }, { type: 'result', agentId: 'i1', result: { summary: 'ok', findings: [{ ruleId: 'A1' }] } },
      { type: 'started', agentId: 'p1' },
      { type: 'result', agentId: 'p1', result: { typecheck: 'pass', tests: 'pass', lint: 'fail', shadowLint: 'fail', tail: 'x', bogus: 'pass' } },
    ];
    fs.writeFileSync(path.join(dir, 'journal.jsonl'), journal.map((e) => JSON.stringify(e)).join('\n') + '\n');
    const out = collectRun({ wf, runDir: dir, prices, project: '-opt-projects-demo', sessionId: 's1', runtimeYmlHash: null });
    const by = Object.fromEntries(((out && out.steps) || []).map((s) => [s.agentId, s]));
    check('v1: ruleHits znormalizowane, wolny tekst → new',
      JSON.stringify(by.v1?.ruleHits) === JSON.stringify([{ ruleId: 'a1', line: 5 }, { ruleId: 'new' }, { ruleId: 'cr7' }]), JSON.stringify(by.v1?.ruleHits));
    check('v1: rulesChecked = 8, werdykt nadal z result.verdict', by.v1?.rulesChecked === 8 && by.v1?.outcome === 'NO_GO', `${by.v1?.rulesChecked}/${by.v1?.outcome}`);
    check('v2: pusta lista zostaje [] (raportował, zero ustaleń)', Array.isArray(by.v2?.ruleHits) && by.v2.ruleHits.length === 0 && by.v2.rulesChecked === 5);
    check('v3: brak findings w wyniku → brak pola', by.v3 && !('ruleHits' in by.v3) && !('rulesChecked' in by.v3));
    check('i1: kolektor zapisuje pole także dla implementera (rolę odfiltrowuje konwerter)', Array.isArray(by.i1?.ruleHits));
    check('p1: wynik sondy per kontrola (tylko znane pola i wartości)',
      JSON.stringify(by.p1?.checks) === JSON.stringify({ typecheck: 'pass', tests: 'pass', lint: 'fail', shadowLint: 'fail' }), JSON.stringify(by.p1?.checks));
    check('werdykty nie dostają checks', !('checks' in (by.v1 || {})) && !('checks' in (by.v3 || {})));
    fs.rmSync(dir, { recursive: true, force: true });
  }

  // ── E7: delegowanie reguł do lintu (TASK-ORC-LINT-DELEGATION-001, E2a) ─────────
  process.stdout.write('\nE7 tryb delegacji reguł per krok weryfikatora warstwy\n');
  {
    const os = require('os');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'eval-wm-deleg-'));
    const agent = (agentId, label, agentType) => ({ type: 'workflow_agent', agentId, label, agentType, model: 'claude-sonnet-5-5',
      attempt: 1, startedAt: 1786745782230, toolCalls: 4, durationMs: 1000, tokens: 10 });
    const wf = { runId: 'wf_deleg-1', timestamp: '2026-11-20T10:00:00.000Z', workflowName: 'orchestrate', taskId: 't1', logs: [],
      result: { delegation: [
        { label: 'application-verify', attempt: 1, mode: 'on', rules: ['command-handler-pattern_summary#CH5', 'zły wpis bez kratki'] },
        { label: 'application-verify', attempt: 2, mode: 'fallback', rules: ['command-handler-pattern_summary#CH5'] },
        { label: 'domain-verify', attempt: 1, mode: 'holdout', rules: ['command-handler-pattern_summary#CH5'] },
        { label: 'x-verify', attempt: 1, mode: 'bogus', rules: [] },
      ] },
      workflowProgress: [
        agent('v1', 'application-verify', 'code-quality-verifier'), agent('v2', 'application-verify', 'code-quality-verifier'),
        agent('v3', 'domain-verify', 'code-quality-verifier'), agent('v4', 'infrastructure-verify', 'code-quality-verifier'),
        agent('n1', 'application-verify-noop', 'code-quality-verifier'),
      ] };
    const journal = [
      { type: 'started', agentId: 'v1' }, { type: 'result', agentId: 'v1', result: { verdict: 'NO_GO', violations: ['x'], findings: [{ ruleId: 'command-handler-pattern_summary#CH5', line: 3 }, { ruleId: 'x-pattern_summary#N1' }] } },
      { type: 'started', agentId: 'v2' }, { type: 'result', agentId: 'v2', result: { verdict: 'GO', findings: [{ ruleId: 'command-handler-pattern_summary#CH5' }] } },
      { type: 'started', agentId: 'v3' }, { type: 'result', agentId: 'v3', result: { verdict: 'GO' } },
      { type: 'started', agentId: 'v4' }, { type: 'result', agentId: 'v4', result: { verdict: 'GO', findings: [] } },
      { type: 'started', agentId: 'n1' }, { type: 'result', agentId: 'n1', result: { verdict: 'GO' } },
    ];
    fs.writeFileSync(path.join(dir, 'journal.jsonl'), journal.map((e) => JSON.stringify(e)).join('\n') + '\n');
    const out = collectRun({ wf, runDir: dir, prices, project: '-opt-projects-demo', sessionId: 's1', runtimeYmlHash: null });
    const by = Object.fromEntries(((out && out.steps) || []).map((s) => [s.agentId, s]));
    check('v1 (1. wpis etykiety): tryb on, reguła znormalizowana do karta:id, zły wpis odpada',
      by.v1?.delegation === 'on' && JSON.stringify(by.v1?.delegatedRules) === JSON.stringify(['command-handler:ch5']), JSON.stringify([by.v1?.delegation, by.v1?.delegatedRules]));
    check('v1: lintMisses = 1 (ustalenie z regułą z listy; druga karta się nie liczy)', by.v1?.lintMisses === 1, String(by.v1?.lintMisses));
    check('v2 (2. wpis tej samej etykiety): fallback, bez delegatedRules i lintMisses',
      by.v2?.delegation === 'fallback' && !('delegatedRules' in by.v2) && !('lintMisses' in by.v2), JSON.stringify([by.v2?.delegation, by.v2?.delegatedRules, by.v2?.lintMisses]));
    check('v3: holdout bez ruleHits → lintMisses nieznane (brak pola), reguły są', by.v3?.delegation === 'holdout' && Array.isArray(by.v3?.delegatedRules) && !('lintMisses' in by.v3));
    check('v4 (negatyw): warstwa bez wpisu delegacji → brak pól', !('delegation' in (by.v4 || {})) && !('delegatedRules' in (by.v4 || {})));
    check('n1 (negatyw): krok verify-noop nie bierze wpisu', !('delegation' in (by.n1 || {})));
    fs.rmSync(dir, { recursive: true, force: true });
  }

  // ── E6: powody werdyktów w rekordach (ORC-167) ───────────────────────────────
  process.stdout.write('\nE6 powody NO_GO, przyczyna bramki, ratunek po cichej śmierci\n');
  {
    const os = require('os');
    const { isStaleRunSnapshot, runResultFields } = await import('../../../scripts/workflow-metrics-collect.mjs');
    const { runGateFields, ruleIdsOf, endedAtOf } = await import('../../../scripts/lib/telemetry-gate-fields.mjs');
    const mk = (id) => ({ type: 'workflow_agent', agentId: id, label: id, agentType: 'x', model: 'claude-sonnet-5-5', attempt: 1, startedAt: 1786745782230, toolCalls: 2, durationMs: 10, tokens: 1 });
    const collect = (wf, journal) => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'eval-wm-e6-'));
      fs.writeFileSync(path.join(dir, 'journal.jsonl'), journal.map((e) => JSON.stringify(e)).join('\n') + '\n');
      const out = collectRun({ wf, runDir: dir, prices, project: '-opt-projects-demo', sessionId: 's', runtimeYmlHash: null });
      fs.rmSync(dir, { recursive: true, force: true });
      return out;
    };
    const wfBase = { runId: 'wf_e6', timestamp: '2026-11-14T10:00:00.000Z', workflowName: 'orchestrate', logs: [] };

    // kroki NO_GO: reguły albo kod braku powodu
    {
      const wf = { ...wfBase, status: 'completed', workflowProgress: [mk('g1'), mk('g2'), mk('g3'), mk('g4')] };
      const j = [
        { type: 'started', agentId: 'g1' }, { type: 'result', agentId: 'g1', result: { verdict: 'NO_GO', violations: ['a', 'b'], findings: [{ ruleId: 'ch5' }, { ruleId: 'CH5' }, 'Wolny tekst z błędem', { ruleId: 'de3' }] } },
        { type: 'started', agentId: 'g2' }, { type: 'result', agentId: 'g2', result: { verdict: 'NO_GO', violations: ['a'] } },
        { type: 'started', agentId: 'g3' }, { type: 'result', agentId: 'g3', result: { verdict: 'NO_GO' } },
        { type: 'started', agentId: 'g4' }, { type: 'result', agentId: 'g4', result: { verdict: 'GO', violations: [], findings: [] } },
      ];
      const by = Object.fromEntries(collect(wf, j).steps.map((s) => [s.agentId, s]));
      check('g1: ruleIds unikalne, wolny tekst → new', JSON.stringify(by.g1.ruleIds) === JSON.stringify(['ch5', 'new', 'de3']), JSON.stringify(by.g1.ruleIds));
      check('g1: violationCount = 2, reason pozostaje null (są identyfikatory)', by.g1.violationCount === 2 && by.g1.reason === null);
      check('g2: NO_GO z violations bez findings → reason violations-without-rule-id', by.g2.reason === 'violations-without-rule-id' && !('ruleIds' in by.g2), by.g2.reason);
      check('g3: NO_GO bez niczego → reason no-findings', by.g3.reason === 'no-findings');
      check('g4 (negatyw): GO bez ustaleń nie dostaje ruleIds ani reason', !('ruleIds' in by.g4) && by.g4.reason === null && by.g4.violationCount === 0);
    }

    // cichy zgon: powód z askErrors, ratunek, przebieg killed
    {
      const wf = { ...wfBase, status: 'completed', workflowProgress: [mk('u-impl'), mk('w-impl'), mk('v-impl')],
        result: { askErrors: [{ label: 'u-impl', message: 'agent({schema}): subagent completed without calling StructuredOutput' }],
          silentRescues: [{ layer: 'u', attempt: 1, files: 13 }, { layer: 'w', attempt: 1, files: 0 }] } };
      const j = [{ type: 'started', agentId: 'u-impl' }, { type: 'started', agentId: 'w-impl' }, { type: 'started', agentId: 'v-impl' }];
      const by = Object.fromEntries(collect(wf, j).steps.map((s) => [s.agentId, s]));
      check('u-impl: silent-death z powodem z askErrors', by['u-impl'].outcome === 'silent-death' && /StructuredOutput/.test(by['u-impl'].reason), by['u-impl'].reason);
      check('u-impl: rescue = 13 plików', by['u-impl'].rescue?.files === 13 && by['u-impl'].rescue?.attempt === 1, JSON.stringify(by['u-impl'].rescue));
      check('w-impl: rescue z 0 plików (sonda nie znalazła pracy) jest widoczny', by['w-impl'].rescue?.files === 0);
      check('v-impl (negatyw): brak wpisu ratunku → brak pola rescue', !('rescue' in by['v-impl']) && by['v-impl'].reason === null);
      const killed = collect({ ...wf, status: 'killed' }, j).steps;
      check('przebieg killed: kroki bez wyniku to killed, nie silent-death', killed.every((s) => s.outcome === 'killed' && s.reason === 'run-killed' && !('rescue' in s)), JSON.stringify(killed.map((s) => s.outcome)));
    }

    // rekord run: przyczyna, reguły, gałąź maszynowa, delta, miejsce zatrzymania
    {
      const res = {
        finalGate: { verdict: 'NO_GO', cause: 'machine', findings: [{ ruleId: 'sep2' }, { ruleId: 'd3' }], violations: ['x'] },
        finalGateRound1: { verdict: 'NO_GO', cause: 'code', findings: [{ ruleId: 'ch5' }] },
        finalGateOverrides: ['conformance@1', 'unverified-scope@2', 'zły kod z wolnym tekstem'],
        finalGateDelta: { files: 3, ruleIds: ['ch5'] },
      };
      const f = runGateFields(res);
      check('run: finalCause=machine, finalRuleIds, round1*', f.finalCause === 'machine' && JSON.stringify(f.finalRuleIds) === JSON.stringify(['sep2', 'd3'])
        && f.round1Verdict === 'NO_GO' && f.round1Cause === 'code' && JSON.stringify(f.round1RuleIds) === JSON.stringify(['ch5']), JSON.stringify(f));
      check('run: finalOverrides przepuszcza tylko kody gałąź@runda', JSON.stringify(f.finalOverrides) === JSON.stringify(['conformance@1', 'unverified-scope@2']), JSON.stringify(f.finalOverrides));
      check('run: gateDelta=true, endedAt=final-gate', f.gateDelta === true && f.endedAt === 'final-gate');
      const g = runGateFields({ finalGate: { verdict: 'GO' } });
      check('run (negatyw): GO bez rundy 2 → bez przyczyny, bez delty, bez nadpisań',
        g.finalCause === null && g.finalOverrides === null && g.gateDelta === false && g.round1Verdict === null && g.haltLayer === null, JSON.stringify(g));
      const h = runResultFields({ result: { finalGate: null, layers: [{ id: 'domain:a', status: 'GO' }, { id: 'testing:b', status: 'ESCALATE_AND_HALT', cause: 'code' }, { id: 'x', status: 'BLOCKED_BY_PRIOR' }] } });
      check('run: halt na warstwie → finalVerdict null, endedAt=layer, haltLayer/haltCause', h.finalVerdict === null && h.endedAt === 'layer' && h.haltLayer === 'testing:b' && h.haltCause === 'code', JSON.stringify(h));
      check('endedAt: brak wyniku skryptu → no-result', endedAtOf(undefined) === 'no-result' && endedAtOf({ layers: [] }) === 'complete');
      check('ruleIdsOf: brak pola → null, [] → []', ruleIdsOf(undefined) === null && JSON.stringify(ruleIdsOf([])) === '[]');
      // ORC-179: warstwy pominięte przez próbkowanie weryfikatora (`result.verifySample.skipped`) → `runMeta.verifySkipped`
      const vs = runResultFields({ result: { runMeta: { seq: 1, reason: 'first', flags: { gateDelta: false, verifySample: 0.3 } }, verifySample: { rate: 0.3, skipped: ['domain:a', 'domain:a', 'x y'], sampledIn: ['testing:b'] } } }).runMeta;
      check('próbkowanie: runMeta niesie flagę i unikalne, poprawne id pominiętych warstw', vs && vs.flags.verifySample === 0.3 && JSON.stringify(vs.verifySkipped) === JSON.stringify(['domain:a']), JSON.stringify(vs));
      const vsEmpty = runResultFields({ result: { verifySample: { rate: 0.3, skipped: [], sampledIn: ['a'] } } }).runMeta;
      check('próbkowanie: nic nie pominięto → pusta lista (włączone, ale bez pominięć), nie brak pola', vsEmpty && Array.isArray(vsEmpty.verifySkipped) && vsEmpty.verifySkipped.length === 0, JSON.stringify(vsEmpty));
      const vsOff = runResultFields({ result: { runMeta: { seq: 2, reason: 'redo', flags: { gateDelta: true } } } }).runMeta;
      check('próbkowanie (negatyw): bez `result.verifySample` runMeta bez pola verifySkipped', vsOff && !('verifySkipped' in vsOff) && vsOff.seq === 2, JSON.stringify(vsOff));
      check('próbkowanie (negatyw): bez runMeta i bez próbkowania runMeta = null jak dotąd', runResultFields({ result: {} }).runMeta === null);
    }

    // nieaktualny snapshot (wznowienie pod tym samym runId)
    check('snapshot: więcej agentów niż w zapisanym rekordzie → nieaktualny', isStaleRunSnapshot({ agentCount: 9 }, { agentCount: 27 }) === true);
    check('snapshot (negatyw): tyle samo agentów → aktualny', isStaleRunSnapshot({ agentCount: 9 }, { agentCount: 9 }) === false);
    check('snapshot (negatyw): brak zapisanego rekordu → false', isStaleRunSnapshot(undefined, { agentCount: 3 }) === false);
  }

  // ── E8: numer i powód przebiegu, tury i prefiks pierwszej tury (TASK-OBS-020) ─────
  process.stdout.write('\nE8 run.runMeta w rekordzie przebiegu, turns/firstTurnTokens w krokach i w zdarzeniach v1\n');
  {
    const os = require('os');
    const { legacyRunToEvents } = await import('../../../scripts/lib/telemetry-legacy.mjs');
    const { validateEvent, buildEvent } = await import('../../../scripts/lib/telemetry-events.mjs');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'eval-wm-obs020-'));
    const agent = (agentId, label) => ({ type: 'workflow_agent', agentId, label, agentType: 'x-agent', model: 'claude-sonnet-5-5',
      attempt: 1, startedAt: 1786745782230, toolCalls: 2, durationMs: 1000, tokens: 10 });
    // transkrypt: id m1 występuje w DWÓCH liniach (streaming) i liczy się jako jedna tura; pierwsza tura = 100 + 50 + 500
    const tl = (id, usage) => JSON.stringify({ type: 'assistant', timestamp: '2026-11-28T10:00:00.000Z', message: { id, model: 'claude-sonnet-5-5', content: [{ type: 'text', text: 'x' }], usage } });
    fs.writeFileSync(path.join(dir, 'agent-i1.jsonl'), [
      tl('m1', { input_tokens: 100, output_tokens: 1, cache_creation_input_tokens: 50, cache_read_input_tokens: 500 }),
      tl('m1', { input_tokens: 100, output_tokens: 9, cache_creation_input_tokens: 50, cache_read_input_tokens: 500 }),
      tl('m2', { input_tokens: 7, output_tokens: 3, cache_creation_input_tokens: 0, cache_read_input_tokens: 700 }),
      tl('m3', { input_tokens: 8, output_tokens: 3, cache_creation_input_tokens: 0, cache_read_input_tokens: 900 }),
    ].join('\n') + '\n');
    const meta = { seq: 2, reason: 'redo', flags: { gateDelta: true, gateDiff: false, gateR2Model: 'auto', delegation: 'off' }, prompt: 'tajne' };
    const mkWf = (result) => ({ runId: 'wf_obs020-1', timestamp: '2026-11-28T10:00:00.000Z', workflowName: 'orchestrate', taskId: 't1', logs: [],
      status: 'completed', result, workflowProgress: [agent('i1', 'domain:rules-impl'), agent('i2', 'domain:other-impl')] });
    const journal = [{ type: 'started', agentId: 'i1' }, { type: 'result', agentId: 'i1', result: { summary: 'ok' } }, { type: 'started', agentId: 'i2' }, { type: 'result', agentId: 'i2', result: { summary: 'ok' } }];
    fs.writeFileSync(path.join(dir, 'journal.jsonl'), journal.map((e) => JSON.stringify(e)).join('\n') + '\n');
    const out = collectRun({ wf: mkWf({ taskId: 'TS-OBS-001', runMeta: meta }), runDir: dir, prices, project: '-opt-projects-demo', sessionId: 's1', runtimeYmlHash: null });
    const by = Object.fromEntries(out.steps.map((x) => [x.agentId, x]));
    check('i1: turns = 3 (streaming liczy jedną turę), firstTurnTokens = 650', by.i1?.turns === 3 && by.i1?.firstTurnTokens === 650, JSON.stringify([by.i1?.turns, by.i1?.firstTurnTokens]));
    check('i2 (negatyw): bez transkryptu brak pól turns/firstTurnTokens', by.i2 && !('turns' in by.i2) && !('firstTurnTokens' in by.i2));
    check('rekord run niesie runMeta bez pól spoza kontraktu',
      JSON.stringify(out.run.runMeta) === JSON.stringify({ seq: 2, reason: 'redo', flags: meta.flags }), JSON.stringify(out.run.runMeta));
    const old = collectRun({ wf: mkWf({ taskId: 'TS-OBS-001' }), runDir: dir, prices, project: '-opt-projects-demo', sessionId: 's1', runtimeYmlHash: null });
    check('negatyw: przebieg bez runMeta → null (stary kształt)', old.run.runMeta === null);
    const junk = collectRun({ wf: mkWf({ taskId: 'TS-OBS-001', runMeta: { seq: 'x', reason: 'zły', flags: [] } }), runDir: dir, prices, project: '-opt-projects-demo', sessionId: 's1', runtimeYmlHash: null });
    check('negatyw: śmieciowy runMeta → null', junk.run.runMeta === null);
    const evs = legacyRunToEvents({ steps: out.steps, run: out.run, project: 'demo' });
    const bad = evs.map((f) => validateEvent(buildEvent(f))).find((e) => e.length);
    check('zdarzenia v1 z nowymi polami przechodzą schemat', !bad, bad ? bad.join('; ') : '');
    const start = evs.find((e) => e.kind === 'run.start');
    check('run.start.run = numer, powód i flagi', start?.run?.seq === 2 && start.run.reason === 'redo' && start.run.flags.gateDelta === true, JSON.stringify(start?.run));
    const st = evs.find((e) => e.kind === 'step.end' && e.m.turns !== undefined);
    check('step.end.m.turns i firstTurnTokens', st?.m.turns === 3 && st.m.firstTurnTokens === 650, JSON.stringify(st?.m));
    const oldEvs = legacyRunToEvents({ steps: old.steps, run: old.run, project: 'demo' });
    check('negatyw: stary przebieg daje run.start bez `run`', !('run' in oldEvs.find((e) => e.kind === 'run.start')));
    fs.rmSync(dir, { recursive: true, force: true });
  }

  process.stdout.write(`\n${failed ? `❌ ${failed} FAILED` : '✅ all passed'}\n`);
  process.exit(failed ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
