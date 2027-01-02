#!/usr/bin/env node
/**
 * tests/flow-evals/orchestrate-prepare/run.js — eval L1 (D7) dla scripts/orchestrate-prepare.mjs.
 *
 * Zero LLM. Każdy przypadek buduje kompletny mini-projekt w katalogu tymczasowym
 * (runtime.yml + artefakt analizy + plik taska + drzewko wzorców), odpala skrypt
 * i sprawdza kod wyjścia oraz kształt JSON-a.
 *
 * Wzorce fixture'ów leżą w `.claude/knowledge/patterns/` mini-projektu, więc eval nie
 * zależy od aktualnej zawartości `patterns/` w claude-patterns — zmiana korpusu wzorców
 * nie może fałszywie zaczerwienić tego evala.
 *
 * Uruchom: node tests/flow-evals/orchestrate-prepare/run.js
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const REPO = path.resolve(__dirname, '..', '..', '..');
const SCRIPT = path.join(REPO, 'scripts', 'orchestrate-prepare.mjs');

// ── budowa mini-projektu ─────────────────────────────────────────────────────────
function write(root, rel, content) {
  const p = path.join(root, rel);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, content);
}

const RUNTIME_DDD = `schema_version: 1
materialized_at: "2026-09-07T00:00:00.000Z"
source_hash: "deadbeef1234"
stack_blocks: [nestjs, ddd/core]

patterns:
  always:
    - cross-layer/conventions-pattern.md
  triggers:
    - keywords: [aggregate, value object]
      include:
        - domain/fixture-nocard-pattern.md
    - keywords: [postgis, spatial]
      include:
        - infrastructure/geo-spatial-query-pattern.md

analyze:
  exit: PAUSE

orchestrate:
  layers:
    - {id: domain, dirs: [domain/], agent: "domain-application-implementer", role: "Model domenowy.", checks: ["typecheck"]}
    - {id: testing, dirs: [__tests__/], agent: "test-implementer", tests: true, checks: ["typecheck", "test"]}
  inner_loop: {verify: "code-quality-verifier", max_attempts: 3, on_max: ESCALATE_AND_HALT}
  final_gate: {agent: "security-e2e-verifier", on_fail: ESCALATE_AND_HALT}
  exit: STAGE_NOT_COMMIT

knowledge:
  collection: code_fixture

human_voice:
  language: pl
  register: business
  max_sentences: 2
  avoid: [nazwy klas]

budgets:
  verify: {max_tool_calls: 15, on_limit: emit-partial}
`;

// Projekt bez bloku procesowego: brak sekcji `orchestrate:` → jedna warstwa generyczna.
const RUNTIME_FLAT = `schema_version: 1
source_hash: "cafe00001111"
stack_blocks: [node]

patterns:
  always:
    - cross-layer/conventions-pattern.md

analyze:
  exit: CONTINUE
`;

const CARD = '# Karta: konwencje\n\n## Reguły\n- nazwy w camelCase\n';
const FULL_PATTERN = '# Pattern: Aggregate\n\n## What This Is\nAgregat jako granica spójności.\n';
const GEO_PATTERN = '# Pattern: Geo\n\n## What This Is\nZapytania przestrzenne.\n';

function makeProject(opts) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'orch-prep-'));
  if (opts.runtime !== null) write(root, '.claude/config/runtime.yml', opts.runtime ?? RUNTIME_DDD);

  // wzorce: conventions ma kartę, aggregate NIE ma (świadomie — przypadek „pełny wzorzec")
  write(root, '.claude/knowledge/patterns/cross-layer/conventions-pattern.md', '# Pattern: Conventions\n\n## What\nx\n');
  write(root, '.claude/knowledge/patterns/cross-layer/conventions-pattern_summary.md', CARD);
  write(root, '.claude/knowledge/patterns/domain/fixture-nocard-pattern.md', FULL_PATTERN);
  write(root, '.claude/knowledge/patterns/infrastructure/geo-spatial-query-pattern.md', GEO_PATTERN);
  write(root, '.claude/knowledge/patterns/infrastructure/geo-spatial-query-pattern_summary.md', '# Karta: geo\n\n## Reguły\n- ST_DWithin\n');

  if (opts.analysis !== null) write(root, `project-orchestration/analysis/${opts.taskId}.analysis.md`, opts.analysis);
  if (opts.task !== null) write(root, `project-orchestration/tasks/${opts.taskId}-slug.md`, opts.task);
  return root;
}

// `threatModel`: surowy zapis YAML wartości (np. `"n/a — nie dotyczy"`, `[]`); `undefined` = pole nieobecne.
function analysisFm({ status = 'approved', answer = "'tak'", layersDone = null, patterns = ['domain/fixture-nocard-pattern.md'], threatModel }) {
  return `---
task: TS-FIX-001
status: ${status}
${layersDone ? `layers_done: [${layersDone.join(', ')}]\n` : ''}${threatModel === undefined ? '' : `threat_model: ${threatModel}\n`}open_questions:
  - id: Q1
    ask: "Czy robimy X?"
    q: "X?"
    answer: ${answer}

decisions:
  - id: D1
    topic: "temat"
    choice: "wybór"
    means: "znaczenie"
    rationale: "uzasadnienie"

patterns:
${patterns.map((p) => `  - ${p}`).join('\n')}
---

# Analiza

## Synteza
Treść analizy.
`;
}

function taskFile(body) {
  return `---
id: TS-FIX-001
title: "Zadanie testowe"
type: implementation
labels: [backend]
---

# Zadanie

${body}
`;
}

// Telemetria zawsze w katalogu tymczasowym: prepare czyta zdarzenia (wyłącznik pętli, ORC-157) i potrafi je
// zapisać, więc bez izolacji eval czytałby prawdziwe dane maszyny, a przypadek „zablokowałbym" je zaśmiecał.
const EMPTY_TEL = fs.mkdtempSync(path.join(os.tmpdir(), 'orch-prep-tel-empty-'));
let CURRENT_TEL = EMPTY_TEL;

// ORC-166: domyślnie wskazujemy NIEISTNIEJĄCY plik eksperymentów, żeby prawdziwa konfiguracja z config/ nie wpływała na testy.
const NO_EXPERIMENTS = path.join(os.tmpdir(), 'orch-prep-no-experiments.json');

function run(root, taskId, extra = [], env = {}) {
  const r = spawnSync('node', [SCRIPT, taskId, '--project', root, '--json', ...extra], {
    encoding: 'utf8', env: { ...process.env, CLAUDE_TELEMETRY_DIR: CURRENT_TEL, ORC_EXPERIMENTS_FILE: NO_EXPERIMENTS, ...env },
  });
  let json = null;
  try { json = JSON.parse(r.stdout); } catch { /* wyjście nie-JSON przy błędach — celowo */ }
  return { code: r.status, json, stderr: r.stderr, stdout: r.stdout };
}

// ── przypadki ────────────────────────────────────────────────────────────────────
const CASES = [];

CASES.push({
  name: 'approved-trigger-matched-card-injected',
  build: () => makeProject({
    taskId: 'TS-FIX-001',
    analysis: analysisFm({}),
    task: taskFile('Dodaj nowy aggregate do modelu domenowego.'),
  }),
  check(r) {
    if (r.code !== 0) return `oczekiwano exit 0, było ${r.code} (${r.stderr.trim()})`;
    const paths = r.json.patterns.map((p) => p.path);
    if (!paths.includes('cross-layer/conventions-pattern.md')) return 'brak wzorca z always';
    if (!paths.includes('domain/fixture-nocard-pattern.md')) return 'trigger "aggregate" nie dopasowany';
    if (paths.includes('infrastructure/geo-spatial-query-pattern.md')) return 'trigger "postgis" dopasowany mimo braku keywordu w tasku';
    const conv = r.json.patterns.find((p) => p.path === 'cross-layer/conventions-pattern.md');
    if (!conv.card) return 'karta conventions nie została wybrana';
    if (!conv.content.includes('camelCase')) return 'treść karty nie została wstrzyknięta';
    const agg = r.json.patterns.find((p) => p.path === 'domain/fixture-nocard-pattern.md');
    if (agg.card) return 'aggregate nie ma karty, a zgłoszony jako karta';
    if (!agg.content.includes('granica spójności')) return 'treść pełnego wzorca nie została wstrzyknięta';
    if (!r.json.warnings.some((w) => w.includes('nie ma karty'))) return 'brak ostrzeżenia o braku karty';
    if (!agg.matchedKeywords.includes('aggregate')) return 'brak śladu, KTÓRY keyword trafił';
    return null;
  },
});

CASES.push({
  name: 'awaiting-human-exit-2',
  build: () => makeProject({
    taskId: 'TS-FIX-001',
    analysis: analysisFm({ status: 'awaiting-human' }),
    task: taskFile('Cokolwiek.'),
  }),
  check(r) {
    if (r.code !== 2) return `oczekiwano exit 2, było ${r.code}`;
    if (!/status artefaktu = "awaiting-human"/.test(r.stderr)) return 'stderr nie wymienia powodu (status)';
    return null;
  },
});

CASES.push({
  name: 'null-answer-exit-2',
  build: () => makeProject({
    taskId: 'TS-FIX-001',
    analysis: analysisFm({ answer: 'null' }),
    task: taskFile('Cokolwiek.'),
  }),
  check(r) {
    if (r.code !== 2) return `oczekiwano exit 2, było ${r.code}`;
    if (!/open_questions bez odpowiedzi: Q1/.test(r.stderr)) return 'stderr nie wymienia niezapełnionego pytania';
    return null;
  },
});

// ORC-102: frontmatter z błędem składni YAML (`\`` w ciągu w cudzysłowach) nie może po cichu gubić
// units[]/decisions[]/minor_fixes — start ma stanąć z komunikatem, nie z planem bez jednostek.
CASES.push({
  name: 'broken-frontmatter-yaml-exit-2',
  build: () => makeProject({
    taskId: 'TS-FIX-001',
    analysis: '---\nstatus: approved\nunits:\n  - { id: docs, layer: domain, dirs: ["a.md"], reason: "kod \\`x\\` w cudzysłowie" }\n---\n\n# Analiza\n',
    task: taskFile('Cokolwiek.'),
  }),
  check(r) {
    if (r.code !== 2) return `oczekiwano exit 2, było ${r.code}`;
    if (!/nie parsuje się jako YAML/.test(r.stderr)) return 'stderr nie mówi, że frontmatter nie parsuje się: ' + r.stderr.slice(0, 200);
    if (!/units\[\]/.test(r.stderr)) return 'stderr nie wymienia pól, które zostałyby pominięte';
    return null;
  },
});

CASES.push({
  name: 'pause-without-analysis-exit-2',
  build: () => makeProject({ taskId: 'TS-FIX-001', analysis: null, task: taskFile('x') }),
  check(r) {
    if (r.code !== 2) return `oczekiwano exit 2, było ${r.code}`;
    if (!/analyze.exit: PAUSE/.test(r.stderr)) return 'stderr nie tłumaczy, że bramkę wnosi PAUSE';
    return null;
  },
});

CASES.push({
  name: 'missing-runtime-exit-3',
  build: () => makeProject({ taskId: 'TS-FIX-001', runtime: null, analysis: analysisFm({}), task: taskFile('x') }),
  check(r) {
    if (r.code !== 3) return `oczekiwano exit 3, było ${r.code}`;
    if (!/ADR 0008/.test(r.stderr)) return 'stderr nie odsyła do kompozycji bloków';
    return null;
  },
});

CASES.push({
  name: 'flat-project-generic-layer',
  build: () => makeProject({
    taskId: 'TS-FIX-001', runtime: RUNTIME_FLAT,
    analysis: null,
    task: taskFile('Płaski serwis bez warstw.'),
  }),
  check(r) {
    if (r.code !== 0) return `oczekiwano exit 0, było ${r.code} (${r.stderr.trim()})`;
    if (r.json.layers.length !== 1 || r.json.layers[0].id !== 'implementation') return 'brak fallbacku na jedną warstwę generyczną';
    if (r.json.verifiers.layer !== null) return 'verifier warstwy powinien być pusty (brak slotu)';
    if (r.json.exit !== 'STAGE_NOT_COMMIT') return 'domyślne wyjście powinno zostać STAGE_NOT_COMMIT';
    return null;
  },
});

CASES.push({
  name: 'layers-done-marks-skip',
  build: () => makeProject({
    taskId: 'TS-FIX-001',
    analysis: analysisFm({ layersDone: ['domain'] }),
    task: taskFile('Dodaj aggregate.'),
  }),
  check(r) {
    if (r.code !== 0) return `oczekiwano exit 0, było ${r.code} (${r.stderr.trim()})`;
    const domain = r.json.layers.find((l) => l.id === 'domain');
    if (!domain.skip) return 'warstwa z layers_done nie jest oznaczona jako pominięta';
    const testing = r.json.layers.find((l) => l.id === 'testing');
    if (testing.skip) return 'warstwa spoza layers_done oznaczona jako pominięta';
    // checks bramki końcowej = suma checks warstw, które FAKTYCZNIE wejdą
    if (JSON.stringify(r.json.checks.finalGate.sort()) !== JSON.stringify(['test', 'typecheck'])) {
      return `checks.finalGate = ${JSON.stringify(r.json.checks.finalGate)}, oczekiwano sumy z warstw uruchamianych`;
    }
    return null;
  },
});

CASES.push({
  name: 'script-path-and-runtime-hash-present',
  build: () => makeProject({
    taskId: 'TS-FIX-001',
    analysis: analysisFm({}),
    task: taskFile('Dodaj aggregate.'),
  }),
  check(r) {
    if (r.code !== 0) return `oczekiwano exit 0, było ${r.code}`;
    if (!fs.existsSync(r.json.scriptPath)) return `scriptPath wskazuje nieistniejący plik: ${r.json.scriptPath}`;
    if (r.json.runtimeHash.source !== 'deadbeef1234') return 'source_hash nie przepisany z runtime.yml';
    if (!/^[0-9a-f]{12}$/.test(r.json.runtimeHash.file)) return 'brak skrótu treści runtime.yml';
    if (!r.json.knowledge.collection) return 'brak knowledge.collection';
    if (r.json.humanVoice.language !== 'pl') return 'brak human_voice';
    if (!r.json.budgets.verify) return 'brak budżetów';
    return null;
  },
});

// ── TS-MH-005 (marketing-hub): formy, które analiza wyraża, a prepare gubił ──────
const withFm = (extra) => analysisFm({}).split('\n---\n\n# Analiza').join('\n' + extra + '\n---\n\n# Analiza');
const RUNTIME_GATE_CHECKS = RUNTIME_DDD.split(
  'final_gate: {agent: "security-e2e-verifier", on_fail: ESCALATE_AND_HALT}').join(
  'final_gate: {agent: "security-e2e-verifier", on_fail: ESCALATE_AND_HALT, checks: ["test", "lint:check"]}');

CASES.push({
  name: 'final-gate-checks-survive-skipped-testing-layer',
  build: () => makeProject({
    taskId: 'TS-FIX-001', runtime: RUNTIME_GATE_CHECKS,
    analysis: withFm('layers_skip:\n  - { id: testing, reason: "task nie dotyka testów" }'),
    task: taskFile('Dodaj aggregate.'),
  }),
  check(r) {
    if (r.code !== 0) return `oczekiwano exit 0, było ${r.code} (${r.stderr.trim()})`;
    const fg = r.json.checks.finalGate;
    if (!fg.includes('test')) return 'final_gate.checks z bloku zgubione przy pominiętej warstwie testing: ' + fg.join(',');
    if (!fg.includes('typecheck')) return 'checks warstw, które weszły, zgubione';
    if (fg[0] !== 'test') return 'final_gate.checks nie idą pierwsze';
    return null;
  },
});

const RUNTIME_CONFORMANCE = RUNTIME_GATE_CHECKS.replace(
  'checks: ["typecheck"]}', 'checks: ["typecheck", "conformance"]}').replace(
  'checks: ["test", "lint:check"]}', 'checks: ["test", "conformance"]}');

CASES.push({
  name: 'conformance-stays-a-bare-id-and-prepare-only-supplies-the-tool-path',
  // ORC-140: komendę składa template (zakres warstwy / SHA / pliki cudze znane dopiero tam), nie prepare
  build: () => makeProject({ taskId: 'TS-FIX-001', runtime: RUNTIME_CONFORMANCE, analysis: withFm(''), task: taskFile('Dodaj aggregate.') }),
  check(r) {
    if (r.code !== 0) return `oczekiwano exit 0, było ${r.code} (${r.stderr.trim()})`;
    const dom = r.json.layers.find((l) => l.id === 'domain');
    if (!dom.checks.includes('conformance') || dom.checks.some((c) => /check\.mjs/.test(c))) return 'wpis conformance rozwinięty w prepare: ' + dom.checks.join(' | ');
    if (!r.json.checks.finalGate.includes('conformance')) return 'conformance z final_gate.checks zgubione: ' + r.json.checks.finalGate.join(',');
    const tool = r.json.conformance && r.json.conformance.tool;
    if (!tool || !/\/tools\/conformance\/check\.mjs$/.test(tool) || !require('fs').existsSync(tool)) return 'brak/zła ścieżka narzędzia w out.conformance.tool: ' + tool;
    return null;
  },
});

const RUNTIME_LINT_RATCHET = RUNTIME_CONFORMANCE.replace(/conformance/g, 'lint-ratchet') +
  '\nverification:\n  lint_ratchet: { script: "lint:ddd:ratchet", files_match: "^(src|test)/.*\\\\.ts$" }\n';

CASES.push({
  name: 'lint-ratchet-stays-a-bare-id-and-prepare-supplies-tool-script-and-file-match',
  // TASK-ORC-LINT-DELEGATION-001: jak conformance: komendę składa template; prepare podaje narzędzie (z położenia TEGO repo)
  // i konfigurację projektu z runtime.yml → verification.lint_ratchet
  build: () => makeProject({ taskId: 'TS-FIX-001', runtime: RUNTIME_LINT_RATCHET, analysis: withFm(''), task: taskFile('Dodaj aggregate.') }),
  check(r) {
    if (r.code !== 0) return `oczekiwano exit 0, było ${r.code} (${r.stderr.trim()})`;
    const dom = r.json.layers.find((l) => l.id === 'domain');
    if (!dom.checks.includes('lint-ratchet') || dom.checks.some((c) => /run\.mjs/.test(c))) return 'wpis lint-ratchet rozwinięty w prepare: ' + dom.checks.join(' | ');
    if (!r.json.checks.finalGate.includes('lint-ratchet')) return 'lint-ratchet z final_gate.checks zgubione: ' + r.json.checks.finalGate.join(',');
    const pl = r.json.projectLint || {};
    if (!pl.tool || !/\/tools\/lint-ratchet\/run\.mjs$/.test(pl.tool) || !require('fs').existsSync(pl.tool)) return 'brak/zła ścieżka narzędzia w projectLint.tool: ' + pl.tool;
    if (pl.script !== 'lint:ddd:ratchet') return 'script z runtime.yml nie dotarł do projectLint: ' + JSON.stringify(pl);
    if (pl.filesMatch !== '^(src|test)/.*\\.ts$') return 'files_match nie dotarł jako filesMatch: ' + JSON.stringify(pl);
    return null;
  },
});

CASES.push({
  name: 'project-without-verification-section-gets-only-the-tool-path',
  // bez `verification:` w runtime.yml: żadnego skryptu ani regexu (komenda lint-ratchet skończy się głośnym `skipped`)
  build: () => makeProject({ taskId: 'TS-FIX-001', runtime: RUNTIME_CONFORMANCE, analysis: withFm(''), task: taskFile('Dodaj aggregate.') }),
  check(r) {
    if (r.code !== 0) return `oczekiwano exit 0, było ${r.code} (${r.stderr.trim()})`;
    const pl = r.json.projectLint || {};
    if (Object.keys(pl).join(',') !== 'tool') return 'projektowi bez verification doszły pola: ' + JSON.stringify(pl);
    return null;
  },
});

// TASK-ORC-LINT-DELEGATION-001 (E2a): lista reguł delegowanych do lintu jest walidowana względem WCZYTANYCH kart
const RUNTIME_DELEGATION = RUNTIME_LINT_RATCHET +
  '  delegated_rules: ["conventions-pattern_summary#CV1", "conventions-pattern_summary#NIEMA", "brak-karty_summary#X1", "zly-format"]\n  holdout: 0.3\n';

CASES.push({
  name: 'delegated-rules-pass-only-when-the-card-is-loaded-and-contains-the-id',
  build: () => {
    const root = makeProject({ taskId: 'TS-FIX-001', runtime: RUNTIME_DELEGATION, analysis: withFm(''), task: taskFile('Dodaj aggregate.') });
    write(root, '.claude/knowledge/patterns/cross-layer/conventions-pattern_summary.md', '# Karta: konwencje\n\n## Reguły\n- **CV1** — nazwy w camelCase\n');
    return root;
  },
  check(r) {
    if (r.code !== 0) return `oczekiwano exit 0, było ${r.code} (${r.stderr.trim()})`;
    const d = r.json.delegation;
    if (!d || d.rules.join() !== 'conventions-pattern_summary#CV1') return 'lista po walidacji: ' + JSON.stringify(d);
    if (d.holdout !== 0.3) return 'holdout nie dotarł: ' + d.holdout;
    const w = r.json.warnings.join('\n');
    for (const want of ['NIEMA', 'brak-karty_summary', 'zly-format']) if (!w.includes(want)) return `brak ostrzeżenia o regule „${want}”: ${w}`;
    return null;
  },
});

CASES.push({
  name: 'project-without-delegated-rules-gets-no-delegation-field',
  build: () => makeProject({ taskId: 'TS-FIX-001', runtime: RUNTIME_LINT_RATCHET, analysis: withFm(''), task: taskFile('Dodaj aggregate.') }),
  check(r) {
    if (r.code !== 0) return `oczekiwano exit 0, było ${r.code} (${r.stderr.trim()})`;
    if ('delegation' in r.json) return 'projekt bez delegated_rules dostał pole delegation: ' + JSON.stringify(r.json.delegation);
    return null;
  },
});

// ORC-142: pakiet zadań
const unitsYaml =(n, ctxCount) => 'units:\n' + Array.from({ length: n }, (_, i) => `  - { id: u${i}, layer: domain, dirs: [src/contexts/c${i % ctxCount}/domain/${i}/] }`).join('\n');
const bundleCase = (name, extra, task, check) => CASES.push({
  name,
  build: () => makeProject({ taskId: 'TS-FIX-001', analysis: withFm(extra), task: taskFile(task) }),
  check,
});
bundleCase('bundle-two-signals-stop-the-run-exit-2', unitsYaml(21, 5), 'Dodaj aggregate.', (r) => {
  if (r.code !== 2) return `oczekiwano exit 2, było ${r.code} (${r.stderr.trim().slice(0, 160)})`;
  if (!/PAKIET/.test(r.stderr) || !/bundle_ack/.test(r.stderr)) return 'komunikat bez nazwy problemu i wyjścia (bundle_ack): ' + r.stderr;
  return null;
});
bundleCase('bundle-ack-lets-it-through-with-a-warning', unitsYaml(21, 5) + '\nbundle_ack: "jeden PR, wspólna migracja"', 'Dodaj aggregate.', (r) => {
  if (r.code !== 0) return `oczekiwano exit 0 z bundle_ack, było ${r.code} (${r.stderr.trim().slice(0, 160)})`;
  if (!r.json.warnings.some((w) => /bundle_ack/.test(w))) return 'brak ostrzeżenia o zaakceptowanym pakiecie';
  return null;
});
bundleCase('bundle-one-signal-only-warns', unitsYaml(21, 2), 'Dodaj aggregate.', (r) => {
  if (r.code !== 0) return `oczekiwano exit 0, było ${r.code}`;
  if (!r.json.warnings.some((w) => /rozmiar zadania/.test(w) && /dużo jednostek/.test(w))) return 'brak ostrzeżenia o jednym sygnale: ' + JSON.stringify(r.json.warnings);
  return null;
});
bundleCase('bundle-pr-mentions-alone-never-stop', '', 'PR1 schema, PR2 api, PR3 ui, PR4 docs.', (r) => {
  if (r.code !== 0) return `samo „PRn" zatrzymało start: exit ${r.code}`;
  if (!r.json.warnings.some((w) => /kilka PR-ów/.test(w))) return 'brak ostrzeżenia o wielu PR-ach';
  return null;
});
bundleCase('bundle-pr-mentions-plus-one-real-signal-stop', unitsYaml(21, 2), 'PR1 schema, PR2 api, PR3 ui.', (r) => {
  if (r.code !== 2) return `PRn + dużo jednostek powinno zatrzymać, było exit ${r.code}`;
  return null;
});

bundleCase('bundle-ack-with-wrong-type-is-explained-not-ignored', unitsYaml(21, 5) + '\nbundle_ack: true', 'Dodaj aggregate.', (r) => {
  if (r.code !== 2) return `bundle_ack: true nie powinno być zgodą: exit ${r.code}`;
  if (!/musi być napisem z powodem/.test(r.stderr)) return 'komunikat nie tłumaczy, czemu bundle_ack nie zadziałał: ' + r.stderr;
  return null;
});
bundleCase('bundle-non-array-units-fail-in-the-analysis-gate-not-with-a-crash', 'units: "to nie jest lista"', 'Dodaj aggregate.', (r) => {
  if (r.code !== 2) return `units jako napis: exit ${r.code}, oczekiwano 2 z bramki analizy`;
  if (/TypeError|at .*\.mjs:\d+/.test(r.stderr)) return 'nieobsłużony wyjątek zamiast komunikatu: ' + r.stderr.slice(0, 200);
  return null;
});
// ANL-049/050: decyzja sprzeczna z kartą albo z fałszywą przesłanką wymaga sparowanego, zatwierdzonego pytania
const flagged = (decisionExtra, questions, check, name) => CASES.push({
  name,
  build: () => {
    const fm = analysisFm({});
    const withDecision = fm.replace('    rationale: "uzasadnienie"\n', '    rationale: "uzasadnienie"\n' + decisionExtra);
    const withQuestions = withDecision.replace("    answer: 'tak'\n", "    answer: 'tak'\n" + questions);
    return makeProject({ taskId: 'TS-FIX-001', analysis: withQuestions, task: taskFile('Dodaj aggregate.') });
  },
  check,
});
const PAIRED = (answer, opts = '["Zatwierdzam wyjątek od CH5: callback blokady wymaga wyjątku (recommended)", "Zmieniamy podejście: Result.fail w callbacku"]') =>
  `  - id: Q2\n    ask: "Decyzja łamie regułę CH5. Zatwierdzasz wyjątek?"\n    q: "wyjątek od CH5"\n    decision: D1\n    options: ${opts}\n    answer: ${answer}\n`;
flagged('    card_conflict: [CH5]\n', '', (r) => {
  if (r.code !== 2) return `decyzja sprzeczna z kartą bez pytania powinna zatrzymać: exit ${r.code}`;
  if (!/nie ma pytania z `decision: D1`/.test(r.stderr)) return 'komunikat bez wskazania brakującego pytania: ' + r.stderr;
  return null;
}, 'card-conflict-without-paired-question-stops');
flagged('    card_conflict: [CH5]\n', PAIRED('"Zatwierdzam wyjątek od CH5: callback blokady wymaga wyjątku"'), (r) => {
  if (r.code !== 0) return `zatwierdzony wyjątek powinien przejść: exit ${r.code} (${r.stderr.trim().slice(0, 200)})`;
  return null;
}, 'card-conflict-with-approving-answer-passes');
flagged('    card_conflict: [CH5]\n', PAIRED('"Zmieniamy podejście: Result.fail w callbacku"'), (r) => {
  if (r.code !== 2) return `odpowiedź „zmieniamy podejście" przy nadal oznaczonej decyzji powinna zatrzymać: exit ${r.code}`;
  if (!/nie zatwierdza wyjątku/.test(r.stderr) || !/zdejmij flagę/.test(r.stderr)) return 'komunikat bez wskazówki, co zrobić: ' + r.stderr;
  return null;
}, 'card-conflict-answered-change-approach-stops-until-flag-removed');
flagged('    card_conflict: [CH5]\n', PAIRED('"tak"'), (r) => {
  if (r.code !== 2 || !/nie jest żadną z options/.test(r.stderr)) return `odpowiedź spoza options powinna zatrzymać: exit ${r.code} ${r.stderr.slice(0, 160)}`;
  return null;
}, 'answer-outside-options-stops');
flagged('    card_conflict: [CH5]\n', PAIRED('null'), (r) => {
  if (r.code !== 2 || !/open_questions bez odpowiedzi/.test(r.stderr)) return `pytanie bez odpowiedzi powinno zatrzymać istniejącą bramką: exit ${r.code}`;
  return null;
}, 'paired-question-without-answer-stops-via-existing-gate');
flagged('    premise_failed: true\n', PAIRED('"Zatwierdzam wyjątek od CH5: callback blokady wymaga wyjątku"'), (r) => {
  if (r.code !== 0) return `premise_failed z zatwierdzeniem powinno przejść: exit ${r.code}`;
  return null;
}, 'premise-failed-with-approving-answer-passes');
flagged('    premise_failed: true\n', '', (r) => {
  if (r.code !== 2 || !/przesłanka decyzji nie potwierdziła się/.test(r.stderr)) return `premise_failed bez pytania powinno zatrzymać: exit ${r.code}`;
  return null;
}, 'premise-failed-without-paired-question-stops');
flagged('    premises: [{ claim: "handler nie pisze do bazy", evidence: "h.ts:94", holds: true }]\n', '', (r) => {
  if (r.code !== 0) return `przesłanki z holds: true bez flagi nie mogą blokować: exit ${r.code}`;
  return null;
}, 'verified-premises-without-flags-do-not-block');

flagged('    card_conflict: "CH5"\n', '', (r) => {
  if (r.code !== 2 || !/musi być listą ID reguł/.test(r.stderr)) return `card_conflict jako napis powinno zatrzymać: exit ${r.code} ${r.stderr.slice(0, 160)}`;
  return null;
}, 'malformed-card-conflict-is-an-error-not-a-silent-skip');
flagged('    premise_failed: "true"\n', '', (r) => {
  if (r.code !== 2 || !/premise_failed. musi być true\/false/.test(r.stderr)) return `premise_failed jako napis powinno zatrzymać: exit ${r.code}`;
  return null;
}, 'malformed-premise-failed-is-an-error-not-a-silent-skip');
flagged('    card_conflict: []\n', '', (r) => {
  if (r.code !== 0) return `pusta lista card_conflict = brak sprzeczności, nie może blokować: exit ${r.code}`;
  return null;
}, 'empty-card-conflict-list-means-no-conflict');
flagged('    premises: [{ claim: "handler nie pisze do bazy", evidence: "h.ts:94", holds: false }]\n', '', (r) => {
  if (r.code !== 2 || !/przesłanka decyzji nie potwierdziła się/.test(r.stderr)) return `holds: false bez premise_failed powinno oznaczyć decyzję: exit ${r.code}`;
  return null;
}, 'false-premise-flags-the-decision-even-without-premise-failed');
flagged('    card_conflict: [CH5]\n', "  - id: Q2\n    ask: \"Zatwierdzasz?\"\n    q: \"x\"\n    decision: D1\n    answer: \"Zatwierdzam wyjątek od CH5: powód\"\n", (r) => {
  if (r.code !== 2 || !/musi mieć `options`/.test(r.stderr)) return `odpowiedź swobodnym tekstem bez options nie jest zgodą: exit ${r.code}`;
  return null;
}, 'paired-question-without-options-is-not-an-approval-channel');
flagged('    card_conflict: [CH5]\n', PAIRED('"Zatwierdzam wyjątek od CH9: inna reguła"', '["Zatwierdzam wyjątek od CH9: inna reguła (recommended)", "Zmieniamy podejście: Result.fail"]'), (r) => {
  if (r.code !== 2 || !/nie wymienia reguł: CH5/.test(r.stderr)) return `zgoda na inną regułę nie może pokryć CH5: exit ${r.code} ${r.stderr.slice(0, 160)}`;
  return null;
}, 'approval-must-name-the-conflicting-rule');
flagged('    card_conflict: [CH5]\n', PAIRED('"Zatwierdzam wyjątek od CH5: callback blokady wymaga wyjątku"').replace('decision: D1', 'decision: d1'), (r) => {
  if (r.code !== 0) return `dopasowanie pary nie powinno zależeć od wielkości liter: exit ${r.code} ${r.stderr.slice(0, 160)}`;
  return null;
}, 'pairing-is-case-insensitive');

CASES.push({
  name: 'units-expand-into-sub-layers',
  build: () => makeProject({
    taskId: 'TS-FIX-001',
    analysis: withFm('layers_done: ["domain:audience"]\nunits:\n  - { id: audience, layer: domain, dirs: [contexts/audience/] }\n  - { id: campaigns, layer: domain, dirs: [contexts/campaigns/], checks: ["lint:check"], role: "Kampanie" }'),
    task: taskFile('Dodaj aggregate.'),
  }),
  check(r) {
    if (r.code !== 0) return `oczekiwano exit 0, było ${r.code} (${r.stderr.trim()})`;
    const ids = r.json.layers.map((l) => l.id);
    if (JSON.stringify(ids) !== JSON.stringify(['domain:audience', 'domain:campaigns', 'testing'])) return 'kolejność/rozwinięcie jednostek: ' + ids.join(',');
    const [a, c] = r.json.layers;
    if (!a.skip) return 'layers_done z id pod-warstwy nie zadziałał';
    if (c.skip) return 'pod-warstwa bez checkpointu pominięta';
    if (c.base !== 'domain') return 'pod-warstwa bez base (karty warstwy bazowej)';
    if (JSON.stringify(c.scope.dirs) !== '["contexts/campaigns/"]') return 'zakres jednostki nie trafił do scope';
    if (JSON.stringify(c.checks) !== '["lint:check"]' || c.role !== 'Kampanie') return 'checks/rola jednostki zignorowane';
    return null;
  },
});

// ORC-148: `units[].repair: true` z analizy musi dojść do warstwy w wyjściu prepare (ORC-111 czytał
// pole w szablonie, ale expandUnits go nie kopiował — jednostka naprawcza dostawała ESCALATE z ORC-035).
CASES.push({
  name: 'units-repair-flag-reaches-the-layer',
  build: () => {
    const root = makeProject({
      taskId: 'TS-FIX-001',
      analysis: withFm('units:\n  - { id: gen, layer: domain, dirs: [contexts/gen/], repair: true }\n  - { id: other, layer: domain, dirs: [contexts/other/] }'),
      task: taskFile('Dodaj aggregate.'),
    });
    write(root, 'repair.json', JSON.stringify({ layers: { 'domain:other': { repair: true } } }));
    return root;
  },
  check(r, root) {
    if (r.code !== 0) return `oczekiwano exit 0, było ${r.code} (${r.stderr.trim()})`;
    const by = Object.fromEntries(r.json.layers.map((l) => [l.id, l]));
    if (by['domain:gen'].repair !== true) return 'repair:true jednostki nie trafił do warstwy';
    if (by['domain:other'].repair !== false || by.testing.repair !== false) return 'warstwy bez repair mają mieć repair:false';
    const ov = run(root, 'TS-FIX-001', ['--overrides', path.join(root, 'repair.json')]);
    if (ov.code !== 0) return '`--overrides layers.<id>.repair` odrzucone: ' + ov.stderr.trim();
    if (ov.json.layers.find((l) => l.id === 'domain:other').repair !== true) return 'nadpisanie repair nie zadziałało';
    return null;
  },
});

CASES.push({
  name: 'units-invalid-entry-exit-2',
  build: () => makeProject({
    taskId: 'TS-FIX-001',
    analysis: withFm('units:\n  - { id: audience, layer: infra, dirs: [contexts/audience/] }\n  - { id: x, layer: domain }'),
    task: taskFile('Cokolwiek.'),
  }),
  check(r) {
    if (r.code !== 2) return `oczekiwano exit 2, było ${r.code}`;
    if (!/units\[audience\]: `layer` "infra" nie istnieje/.test(r.stderr)) return 'brak powodu: nieznana warstwa';
    if (!/units\[x\]: brak `dirs`/.test(r.stderr)) return 'brak powodu: jednostka bez dirs';
    return null;
  },
});

CASES.push({
  name: 'units-bare-missing-dir-warns',
  build: () => makeProject({
    taskId: 'TS-FIX-001',
    analysis: withFm('units:\n  - { id: docs, layer: domain, dirs: [CLAUDE-LOCAL.md, contexts/nowy-plik.ts] }'),
    task: taskFile('Dodaj aggregate.'),
  }),
  check(r) {
    if (r.code !== 0) return `oczekiwano exit 0, było ${r.code} (${r.stderr.trim()})`;
    const hits = r.json.warnings.filter((w) => /dirs/.test(w) && /brak takiego pliku w korzeniu repo/.test(w));
    if (hits.length !== 1) return `oczekiwano 1 ostrzeżenia o nazwie bez katalogu, było ${hits.length}`;
    if (!/units\[docs\].*"CLAUDE-LOCAL\.md".*\.claude\/config\/CLAUDE-LOCAL\.md/.test(hits[0])) return 'ostrzeżenie bez nazwy pliku albo podpowiedzi ścieżki';
    return null;
  },
});

CASES.push({
  name: 'units-env-file-in-dirs-warns',
  build: () => makeProject({
    taskId: 'TS-FIX-001',
    analysis: withFm('units:\n  - { id: wiring, layer: domain, dirs: [apps/api/.env.example, contexts/nowy-plik.ts] }'),
    task: taskFile('Dodaj aggregate.'),
  }),
  check(r) {
    if (r.code !== 0) return `oczekiwano exit 0, było ${r.code} (${r.stderr.trim()})`;
    const hits = r.json.warnings.filter((w) => /dirs/.test(w) && /poza zasięgiem agentów/.test(w));
    if (hits.length !== 1) return `oczekiwano 1 ostrzeżenia o pliku .env*, było ${hits.length}`;
    if (!/units\[wiring\].*"apps\/api\/\.env\.example"/.test(hits[0])) return 'ostrzeżenie bez nazwy jednostki albo ścieżki pliku';
    return null;
  },
});

// ORC-154 / ANL-062: konfiguracja chroniona hookiem config-protection w `dirs` = ostrzeżenie (nie błąd); tsconfig i zwykłe pliki nie.
CASES.push({
  name: 'units-config-protected-file-in-dirs-warns',
  build: () => makeProject({
    taskId: 'TS-FIX-001',
    analysis: withFm('units:\n  - { id: wiring, layer: domain, dirs: [apps/web/.eslintrc.json, eslint.config.mjs, .prettierrc, tsconfig.json, contexts/nowy-plik.ts] }'),
    task: taskFile('Dodaj aggregate.'),
  }),
  check(r) {
    if (r.code !== 0) return `oczekiwano exit 0, było ${r.code} (${r.stderr.trim()})`;
    const hits = r.json.warnings.filter((w) => /config-protection/.test(w));
    if (hits.length !== 3) return `oczekiwano 3 ostrzeżeń (.eslintrc.json, eslint.config.mjs, .prettierrc), było ${hits.length}`;
    if (!/units\[wiring\].*"apps\/web\/\.eslintrc\.json"/.test(hits[0]) || !/ANL-062/.test(hits[0])) return 'ostrzeżenie bez jednostki, ścieżki albo ANL-062';
    if (r.json.warnings.some((w) => /tsconfig\.json/.test(w) && /config-protection/.test(w))) return 'tsconfig nie jest chroniony hookiem';
    return null;
  },
});

CASES.push({
  name: 'patterns-exclude-drops-false-trigger-hit',
  build: () => makeProject({
    taskId: 'TS-FIX-001',
    analysis: withFm('patterns_exclude: [domain/fixture-nocard-pattern.md, domain/literowka-pattern.md]').split('  - domain/fixture-nocard-pattern.md\n').join(''),
    task: taskFile('Dodaj nowy aggregate.'),
  }),
  check(r) {
    if (r.code !== 0) return `oczekiwano exit 0, było ${r.code} (${r.stderr.trim()})`;
    if (r.json.patterns.some((p) => p.path === 'domain/fixture-nocard-pattern.md')) return 'wzorzec z patterns_exclude nadal w doborze';
    if (!r.json.warnings.some((w) => /patterns_exclude: "domain\/literowka-pattern.md"/.test(w))) return 'brak ostrzeżenia o wpisie, który nic nie wykluczył';
    return null;
  },
});

CASES.push({
  name: 'overrides-merge-and-reject-unknown-key',
  build: () => {
    const root = makeProject({ taskId: 'TS-FIX-001', analysis: analysisFm({}), task: taskFile('Dodaj aggregate.') });
    write(root, 'ok.json', JSON.stringify({ budgets: { implement: { max_turns: 60 } }, layers: { testing: { checks: ['test:l1'] } } }));
    write(root, 'bad.json', JSON.stringify({ budgts: {} }));
    write(root, 'badlayer.json', JSON.stringify({ layers: { nope: { checks: [] } } }));
    return root;
  },
  check(r, root) {
    const ok = run(root, 'TS-FIX-001', ['--overrides', path.join(root, 'ok.json')]);
    if (ok.code !== 0) return 'poprawne nadpisanie odrzucone: ' + ok.stderr.trim();
    if (ok.json.budgets.implement.max_turns !== 60 || !ok.json.budgets.verify) return 'budżety nie scalone głęboko';
    if (JSON.stringify(ok.json.layers.find((l) => l.id === 'testing').checks) !== '["test:l1"]') return 'nadpisanie warstwy po id nie zadziałało';
    const bad = run(root, 'TS-FIX-001', ['--overrides', path.join(root, 'bad.json')]);
    if (bad.code !== 1 || !/nieznany klucz `budgts`/.test(bad.stderr)) return 'literówka w nadpisaniu przeszła: ' + bad.code;
    const bl = run(root, 'TS-FIX-001', ['--overrides', path.join(root, 'badlayer.json')]);
    if (bl.code !== 1 || !/layers.nope/.test(bl.stderr)) return 'nieznana warstwa w nadpisaniu przeszła';
    return null;
  },
});

// ORC-109: `checks.byLayer` to widok pomocniczy wyjścia prepare — sonda go nie czyta, więc nadpisanie
// było ciche i nieskuteczne (aegis-flow TS-019: wznowienie odtworzyło starą czerwoną sondę z cache).
CASES.push({
  name: 'overrides-reject-derived-checks-by-layer',
  build: () => {
    const root = makeProject({ taskId: 'TS-FIX-001', analysis: analysisFm({}), task: taskFile('Dodaj aggregate.') });
    write(root, 'bylayer.json', JSON.stringify({ checks: { byLayer: { testing: ['test:l1'] } } }));
    write(root, 'gate.json', JSON.stringify({ checks: { finalGate: ['test:l1'] } }));
    return root;
  },
  check(r, root) {
    const bad = run(root, 'TS-FIX-001', ['--overrides', path.join(root, 'bylayer.json')]);
    if (bad.code !== 1 || !/layers\.<id>\.checks|layers: \{/.test(bad.stderr)) return 'checks.byLayer przeszło bez ostrzeżenia: ' + bad.code + ' ' + bad.stderr.trim();
    const gate = run(root, 'TS-FIX-001', ['--overrides', path.join(root, 'gate.json')]);
    if (gate.code !== 0) return 'checks.finalGate przestało być przyjmowane: ' + gate.stderr.trim();
    return null;
  },
});

// `$'`, `$&` i `$1` to wzorce zastępcze String.replace — na nich ręczna kopia szablonu gubiła args.
const DOLLAR_CARD = "- echo $'a b' i $& oraz $1";

CASES.push({
  name: 'emit-script-embeds-args-verbatim-and-passes-lint',
  build: () => {
    const root = makeProject({ taskId: 'TS-FIX-001', analysis: analysisFm({}), task: taskFile('Dodaj aggregate.') });
    write(root, '.claude/knowledge/patterns/cross-layer/conventions-pattern_summary.md', '# Karta\n\n## Reguły\n' + DOLLAR_CARD + '\n');
    return root;
  },
  check(r, root) {
    const target = path.join(root, 'out', 'wf.mjs');
    const e = run(root, 'TS-FIX-001', ['--emit-script', target]);
    if (e.code !== 0) return 'emisja nie powiodła się: ' + e.stderr.trim();
    if (e.json.scriptPath !== target || !e.json.argsEmbedded) return 'scriptPath nie wskazuje wyemitowanego pliku';
    const src = fs.readFileSync(target, 'utf8');
    if (src.indexOf('const a = args || {}') !== -1) return 'linia args nie podmieniona';
    if (src.indexOf(JSON.stringify(DOLLAR_CARD).slice(1, -1)) === -1) return 'treść karty zniekształcona przy wbudowaniu ($\' / $& / $1)';
    const lint = spawnSync('node', [path.join(REPO, 'hooks', 'workflow-lint.js'), target], { encoding: 'utf8' });
    if (lint.status !== 0) return 'wyemitowany skrypt nie przechodzi workflow-lint: ' + lint.stdout.slice(-300);
    return null;
  },
});

// Limit okna „Run a dynamic workflow?" to 200 000 znaków skryptu (Claude Code 2.1.322): dłuższy skrypt
// = „approval is unavailable" i zejście do trybu ręcznego. Karty reguł idą do plików, gdy się nie mieszczą.
const BIG_CARD = '# Karta: duża\n\n## Reguły\n' + '- reguła numer %N% — zawsze stosuj kamel-case w nazwach.\n'.repeat(3000);

CASES.push({
  name: 'emit-script-fits-approval-window-by-moving-cards-to-files',
  build: () => {
    const root = makeProject({ taskId: 'TS-FIX-001', analysis: analysisFm({}), task: taskFile('Dodaj aggregate.') });
    write(root, '.claude/knowledge/patterns/cross-layer/conventions-pattern_summary.md', BIG_CARD);
    return root;
  },
  check(r, root) {
    const target = path.join(root, 'out', 'TS-FIX-001.workflow.mjs');
    const e = run(root, 'TS-FIX-001', ['--emit-script', target]);
    if (e.code !== 0) return 'emisja nie powiodła się: ' + e.stderr.trim().slice(0, 300);
    const src = fs.readFileSync(target, 'utf8');
    if (src.length > 200000) return `skrypt ${src.length} znaków > limit okna 200000`;
    const longest = Math.max(...src.split('\n').map((l) => l.length));
    if (longest > 4000) return `linia ${longest} znaków > 4000: okno obetnie ją i odrzuci skrypt (ORC-165)`;
    if (e.json.scriptChars !== src.length) return `scriptChars ${e.json.scriptChars} ≠ ${src.length}`;
    if (JSON.stringify(e.json.offloaded) !== '["patterns"]') return 'oczekiwano wyniesienia samych kart: ' + JSON.stringify(e.json.offloaded);
    if (src.includes('reguła numer')) return 'treść karty została w skrypcie mimo wyniesienia';
    const ctx = path.join(root, 'out', 'TS-FIX-001.context');
    const all = fs.readdirSync(ctx).filter((f) => /^cards-__all(\.part\d+)?\.md$/.test(f));
    const text = all.map((f) => fs.readFileSync(path.join(ctx, f), 'utf8')).join('');
    if (!text.includes('reguła numer')) return 'brak pliku z kartami albo bez treści: ' + ctx;
    if (!src.includes('cardBundles') || all.some((f) => !src.includes(f)) || !src.includes('cards-verify-')) return 'args bez cardBundles (implementer, weryfikator, bramka)';
    if (!e.json.warnings.some((w) => /wyniesiono patterns/.test(w))) return 'brak ostrzeżenia o wyniesieniu kart';
    return null;
  },
});

CASES.push({
  name: 'emit-script-small-task-keeps-cards-inline',
  build: () => makeProject({ taskId: 'TS-FIX-001', analysis: analysisFm({}), task: taskFile('Dodaj aggregate.') }),
  check(r, root) {
    const target = path.join(root, 'out', 'wf.mjs');
    const e = run(root, 'TS-FIX-001', ['--emit-script', target]);
    if (e.code !== 0) return 'emisja nie powiodła się: ' + e.stderr.trim().slice(0, 300);
    if (JSON.stringify(e.json.offloaded) !== '[]') return 'mały przebieg wyniósł karty: ' + JSON.stringify(e.json.offloaded);
    if (!fs.readFileSync(target, 'utf8').includes('nazwy w camelCase')) return 'karta nie jest wbudowana w skrypt';
    if (fs.existsSync(path.join(root, 'out', 'wf.context'))) return 'powstał katalog z kartami bez potrzeby';
    return null;
  },
});

CASES.push({
  name: 'emit-script-refuses-when-nothing-fits-approval-window',
  build: () => makeProject({
    taskId: 'TS-FIX-001',
    analysis: analysisFm({}).replace('choice: "wybór"', 'choice: "' + 'długa decyzja '.repeat(20000) + '"'),
    task: taskFile('Dodaj aggregate.'),
  }),
  check(r, root) {
    const target = path.join(root, 'out', 'wf.mjs');
    const e = run(root, 'TS-FIX-001', ['--emit-script', target]);
    if (e.code !== 6) return `oczekiwano exit 6 (SIZE), było ${e.code}: ${e.stderr.trim().slice(0, 200)}`;
    if (!/limit okna zatwierdzenia/.test(e.stderr)) return 'komunikat bez przyczyny: ' + e.stderr.slice(0, 200);
    if (fs.existsSync(target)) return 'powstał skrypt, którego okno nie pokaże';
    return null;
  },
});

// ORC-165: okno zatwierdzenia obcina każdą linię > 4096 znaków („… [+N graphemes]") i wtedy odrzuca CAŁY skrypt, choć ma < 200 000 znaków
// (incydent 2026-11-11: TS-OBS-ERRORS-001, 179 638 znaków, args w jednej linii 69 838). Karta wbudowana (mieści się w limicie) musi iść łańcuchem krótkich linii.
const MID_CARD = '# Karta: średnia\n\n## Reguły\n' + '- reguła numer %N% — zawsze stosuj kamel-case w nazwach, „cudzysłów” i zażółć gęślą jaźń.\n'.repeat(500);

CASES.push({
  name: 'emit-script-inline-card-has-no-line-over-4000-and-script-still-runs',
  build: () => {
    const root = makeProject({ taskId: 'TS-FIX-001', analysis: analysisFm({}), task: taskFile('Dodaj aggregate.') });
    write(root, '.claude/knowledge/patterns/cross-layer/conventions-pattern_summary.md', MID_CARD);
    return root;
  },
  async check(r, root) {
    const target = path.join(root, 'out', 'wf.mjs');
    const e = run(root, 'TS-FIX-001', ['--emit-script', target]);
    if (e.code !== 0) return 'emisja nie powiodła się: ' + e.stderr.trim().slice(0, 300);
    if (JSON.stringify(e.json.offloaded) !== '[]') return 'karta ~40 tys. zn. powinna zostać wbudowana, wyniesiono: ' + JSON.stringify(e.json.offloaded);
    const src = fs.readFileSync(target, 'utf8');
    const longest = Math.max(...src.split('\n').map((l) => l.length));
    if (longest > 4000) return `najdłuższa linia ${longest} znaków > 4000 (okno obetnie ją i odrzuci skrypt)`;
    if (!src.includes('reguła numer %N%')) return 'treść karty zgubiona przy zawijaniu';
    // Skrypt ma się wykonać z atrapą agenta i widzieć kartę dosłownie w prompcie implementera (round-trip literału).
    const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
    const prompts = [];
    const agent = async (prompt, opts = {}) => {
      prompts.push(prompt);
      const p = (opts.schema && opts.schema.properties) || {};
      if ('changed_files' in p) return { changed_files: ['src/a.ts'], summary: 'ok' };
      if ('verdict' in p) return { verdict: 'GO', violations: [], rationale: 'r' };
      if ('typecheck' in p) return { typecheck: 'pass', tests: 'pass', lint: 'pass' };
      if ('fingerprint' in p) return { fingerprint: 'fp' };
      if ('files' in p) return { files: ['src/a.ts'], commits: 0 };
      if ('removed' in p) return { removed: [] };
      return {};
    };
    const report = await new AsyncFunction('agent', 'log', 'args', 'phase', src.replace(/^export const meta/m, 'const meta'))(agent, () => {}, undefined, () => {});
    if (!report || report.taskId !== 'TS-FIX-001') return 'skrypt wykonany z atrapą nie zwrócił raportu zadania: ' + JSON.stringify(report).slice(0, 120);
    if (!prompts.some((p) => p.includes('- reguła numer %N% — zawsze stosuj kamel-case w nazwach, „cudzysłów” i zażółć gęślą jaźń.\n'.repeat(500)))) return 'prompt agenta nie niesie karty dosłownie (round-trip literału zepsuty)';
    return null;
  },
});

CASES.push({
  name: 'git-base-and-dirty-at-start-recorded',
  build: () => {
    const root = makeProject({ taskId: 'TS-FIX-001', analysis: analysisFm({}), task: taskFile('Dodaj aggregate.') });
    spawnSync('bash', ['-c', 'git init -q && git config user.email t@t && git config user.name t && git add -A && git commit -qm init && echo x > notes.md'], { cwd: root });
    return root;
  },
  check(r) {
    if (r.code !== 0) return `oczekiwano exit 0, było ${r.code}`;
    if (!/^[0-9a-f]{40}$/.test(r.json.baseSha || '')) return 'brak baseSha: ' + r.json.baseSha;
    if (JSON.stringify(r.json.dirtyAtStart) !== '["notes.md"]') return 'dirtyAtStart: ' + JSON.stringify(r.json.dirtyAtStart);
    return null;
  },
});

// ORC-130: dużo plików brudnych przed startem (praca samego taska) = ostrzeżenie z obejściem;
// override zeruje listę i ostrzeżenie znika
CASES.push({
  name: 'many-dirty-files-warn-with-override-hint',
  build: () => {
    const root = makeProject({ taskId: 'TS-FIX-001', analysis: analysisFm({}), task: taskFile('Dodaj aggregate.') });
    spawnSync('bash', ['-c', 'git init -q && git config user.email t@t && git config user.name t && git add -A && git commit -qm init && for i in $(seq 1 25); do echo x > work-$i.md; done'], { cwd: root });
    return root;
  },
  check(r, root) {
    if (r.code !== 0) return `oczekiwano exit 0, było ${r.code}`;
    const w = r.json.warnings.find((x) => /plików brudnych przed startem/.test(x));
    if (!w) return 'brak ostrzeżenia o brudnych plikach: ' + JSON.stringify(r.json.warnings);
    if (!/25 plików/.test(w) || !/"dirtyAtStart": \[\]/.test(w)) return 'ostrzeżenie bez liczby lub obejścia: ' + w;
    const ov = path.join(root, 'ov.json');
    fs.writeFileSync(ov, JSON.stringify({ dirtyAtStart: [] }));
    const z = run(root, 'TS-FIX-001', ['--overrides', ov]);
    if (z.code !== 0) return 'override dirtyAtStart nieprzyjęty: ' + z.stderr.trim();
    if (z.json.dirtyAtStart.length !== 0) return 'override nie wyzerował listy';
    if (z.json.warnings.some((x) => /plików brudnych przed startem/.test(x))) return 'ostrzeżenie po wyzerowaniu';
    return null;
  },
});

// ORC-132: kolejny prepare na tym samym HEAD liczy jako cudze tylko pliki brudne przy PIERWSZYM prepare;
// praca dodana po nim (wznowienie po halcie) jest pracą taska. Commit (nowy HEAD) zaczyna liczenie od nowa.
CASES.push({
  name: 'rerun-prepare-keeps-only-first-run-dirty-files-as-foreign',
  build: () => {
    const root = makeProject({ taskId: 'TS-FIX-001', analysis: analysisFm({}), task: taskFile('Dodaj aggregate.') });
    spawnSync('bash', ['-c', 'git init -q && git config user.email t@t && git config user.name t && git add -A && git commit -qm init && echo x > owner.md'], { cwd: root });
    return root;
  },
  check(r, root) {
    if (r.code !== 0) return `oczekiwano exit 0, było ${r.code}`;
    if (JSON.stringify(r.json.dirtyAtStart) !== '["owner.md"]') return 'pierwszy prepare: ' + JSON.stringify(r.json.dirtyAtStart);
    if (!fs.existsSync(path.join(root, '.claude', 'run-state', 'TS-FIX-001.dirty-baseline.json'))) return 'brak pliku baseline';
    spawnSync('bash', ['-c', 'echo y > task-work.ts'], { cwd: root });
    const again = run(root, 'TS-FIX-001', []);
    if (again.code !== 0) return `drugi prepare: exit ${again.code}`;
    if (JSON.stringify(again.json.dirtyAtStart) !== '["owner.md"]') return 'praca taska policzona jako cudza: ' + JSON.stringify(again.json.dirtyAtStart);
    if (!again.json.warnings.some((w) => /1 z 2 brudnych plików uznano za pracę poprzednich prób/.test(w))) return 'brak ostrzeżenia o wznowieniu: ' + JSON.stringify(again.json.warnings);
    spawnSync('bash', ['-c', 'git add -A && git commit -qm next && echo z > later.md'], { cwd: root });
    const fresh = run(root, 'TS-FIX-001', []);
    if (JSON.stringify(fresh.json.dirtyAtStart) !== '["later.md"]') return 'nowy HEAD nie zaczął liczenia od nowa: ' + JSON.stringify(fresh.json.dirtyAtStart);
    return null;
  },
});

// ORC-147: commit człowieka z ID taska w opisie = ostrzeżenie, że baza bramki końcowej (HEAD) go nie obejmie;
// baza i lista brudnych plików zostają bez zmian.
CASES.push({
  name: 'task-commit-in-history-warns-that-final-gate-base-is-head',
  build: () => {
    const root = makeProject({ taskId: 'TS-FIX-001', analysis: analysisFm({}), task: taskFile('Dodaj aggregate.') });
    spawnSync('bash', ['-c', 'git init -q && git config user.email t@t && git config user.name t && git add -A && git commit -qm init && echo a > a.ts && git add a.ts && git commit -qm "feat(x): pierwsza część (TS-FIX-001)"'], { cwd: root });
    return root;
  },
  check(r, root) {
    if (r.code !== 0) return `oczekiwano exit 0, było ${r.code}`;
    const w = r.json.warnings.find((x) => /ORC-147/.test(x));
    if (!w) return 'brak ostrzeżenia o commicie taska: ' + JSON.stringify(r.json.warnings);
    if (!/1 commit\(ów\) z TS-FIX-001/.test(w) || !/git diff --name-only [0-9a-f]+\^ HEAD/.test(w)) return 'ostrzeżenie bez liczby i polecenia: ' + w;
    const head = spawnSync('git', ['-C', root, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).stdout.trim();
    if (r.json.baseSha !== head) return 'baza musi zostać HEAD: ' + r.json.baseSha;
    return null;
  },
});

// ORC-113: create_when to regex; opis prozą nie trafia i dostaje ostrzeżenie
CASES.push({
  name: 'create-when-regex-hits-and-prose-warns',
  build: () => makeProject({
    taskId: 'TS-FIX-001',
    runtime: RUNTIME_DDD.replace('  inner_loop', [
      '    - {id: site, dirs: [src/pages/], agent: "a", optional: true, create_when: "task zmienia kod strony: komponenty, layouty"}',
      '    - {id: web, dirs: [apps/web/], agent: "a", optional: true, create_when: "komponent|layout"}',
      '  inner_loop',
    ].join('\n')),
    analysis: analysisFm({}),
    task: taskFile('Dodaj komponent strony.'),
  }),
  check(r) {
    if (r.code !== 0) return `oczekiwano exit 0, było ${r.code}`;
    if (r.json.createWhenHits.web !== true) return 'regex komponent|layout nie trafił: ' + JSON.stringify(r.json.createWhenHits);
    if (r.json.createWhenHits.site !== false) return 'opis prozą trafił';
    if (!r.json.warnings.some((w) => /create_when warstwy site: wygląda na opis prozą/.test(w))) return 'brak ostrzeżenia o opisie prozą: ' + JSON.stringify(r.json.warnings);
    if (r.json.warnings.some((w) => /create_when warstwy web/.test(w))) return 'ostrzeżenie dla poprawnego regexu';
    return null;
  },
});

CASES.push({
  name: 'telemetry-plan-and-engine-in-output',
  build: () => makeProject({ taskId: 'TS-FIX-001', analysis: analysisFm({}), task: taskFile('Dodaj aggregate.') }),
  check(r) {
    if (r.code !== 0) return `oczekiwano exit 0, było ${r.code}`;
    const plan = r.json.telemetryPlan;
    if (!Array.isArray(plan) || !plan.length) return 'brak telemetryPlan: ' + JSON.stringify(plan);
    const running = r.json.layers.filter((l) => !l.skip && !(l.optional && !r.json.createWhenHits[l.id]));
    for (const l of running) {
      if (!plan.some((p) => p.id === `${l.id}:implementer` && p.group === l.id && p.role === 'implementer')) return `plan bez implementera warstwy ${l.id}`;
    }
    if (plan.some((p) => r.json.layers.some((l) => l.skip && p.group === l.id))) return 'plan zawiera warstwę pominiętą (skip)';
    const gate = plan.filter((p) => p.role === 'gate');
    if (Boolean(r.json.verifiers.finalGate) !== (gate.length === 1)) return 'bramka końcowa w planie niezgodna z verifiers.finalGate';
    if (r.json.engine !== null && !/^[0-9a-f]{7,40}$/.test(r.json.engine)) return 'engine nie jest hashem: ' + r.json.engine;
    return null;
  },
});

// process.exit() zaraz po stdout.write ucinał JSON w potoku na 64 KB (TS-MH-005: ~190 KB args).
CASES.push({
  name: 'large-json-output-not-truncated-in-pipe',
  build: () => {
    const root = makeProject({ taskId: 'TS-FIX-001', analysis: analysisFm({}), task: taskFile('Dodaj aggregate.') });
    write(root, '.claude/knowledge/patterns/cross-layer/conventions-pattern_summary.md', '# Karta\n\n## Reguły\n' + '- reguła numer x\n'.repeat(12000));
    return root;
  },
  check(r) {
    if (r.code !== 0) return 'exit ' + r.code;
    if (!r.json) return 'JSON ucięty w potoku (' + r.stdout.length + ' B)';
    if (r.stdout.length < 150000) return 'fixture za mały, test niczego nie dowodzi: ' + r.stdout.length;
    return null;
  },
});

// ANZ-PATTERN-MISMATCH: karty z tagami spoza przestrzeni uruchamianych warstw nie wchodzą do doboru z always/triggerów
const RUNTIME_API_WEB = RUNTIME_DDD
  .split('    - cross-layer/conventions-pattern.md\n').join('    - cross-layer/conventions-pattern.md\n    - infrastructure/repo-fixture-pattern.md\n    - cross-layer/any-fixture-pattern.md\n')
  .split('    - {id: domain, dirs: [domain/], agent: "domain-application-implementer", role: "Model domenowy.", checks: ["typecheck"]}\n')
  .join('    - {id: domain, dirs: [domain/], agent: "domain-application-implementer", tags: ["api:domain"], role: "Model domenowy.", checks: ["typecheck"]}\n' +
        '    - {id: web, dirs: [apps/web/], agent: "refine-implementer", tags: ["web:ui"], role: "Panel.", checks: ["typecheck"]}\n');
const buildApiWeb = (analysis) => {
  const root = makeProject({ taskId: 'TS-FIX-001', runtime: RUNTIME_API_WEB, analysis, task: taskFile('Dodaj ekran panelu.') });
  const kn = '.claude/knowledge/patterns/';
  write(root, kn + 'infrastructure/repo-fixture-pattern.md', '# Pattern: Repo\n\n## What\nx\n');
  write(root, kn + 'infrastructure/repo-fixture-pattern_summary.md', '# Karta: repo\n\n**Tags**: "api:data-access"\n\n## Reguły\n- x\n');
  write(root, kn + 'cross-layer/any-fixture-pattern.md', '# Pattern: Any\n\n## What\nx\n');
  write(root, kn + 'cross-layer/any-fixture-pattern_summary.md', '# Karta: any\n\n**Tags**: "api:domain", "any:process"\n\n## Reguły\n- x\n');
  return root;
};

CASES.push({
  name: 'pattern-tag-namespace-outside-running-layers-dropped',
  build: () => buildApiWeb(withFm('layers_skip:\n  - { id: domain, reason: "task czysto web" }')),
  check(r) {
    if (r.code !== 0) return `oczekiwano exit 0, było ${r.code} (${r.stderr.trim()})`;
    const paths = r.json.patterns.map((p) => p.path);
    if (paths.includes('infrastructure/repo-fixture-pattern.md')) return 'karta api:* została w doborze task-u czysto web';
    if (!paths.includes('cross-layer/any-fixture-pattern.md')) return 'karta z any:* wypadła';
    if (!paths.includes('cross-layer/conventions-pattern.md')) return 'karta bez tagów wypadła';
    if (!r.json.warnings.some((w) => /wzorce pominięte: tagi poza przestrzeniami/.test(w) && /repo-fixture/.test(w))) return 'brak ostrzeżenia o pominiętych wzorcach';
    return null;
  },
});

CASES.push({
  name: 'pattern-tag-namespace-kept-when-api-layer-runs',
  build: () => buildApiWeb(withFm('')),
  check(r) {
    if (r.code !== 0) return `oczekiwano exit 0, było ${r.code} (${r.stderr.trim()})`;
    if (!r.json.patterns.some((p) => p.path === 'infrastructure/repo-fixture-pattern.md')) return 'karta api:* wypadła mimo uruchamianej warstwy api';
    if (r.json.warnings.some((w) => /wzorce pominięte: tagi poza/.test(w))) return 'ostrzeżenie o pominięciu bez powodu';
    return null;
  },
});

CASES.push({
  name: 'pattern-tag-namespace-analysis-listed-pattern-survives',
  build: () => {
    const a = withFm('layers_skip:\n  - { id: domain, reason: "task czysto web" }')
      .split('  - domain/fixture-nocard-pattern.md').join('  - domain/fixture-nocard-pattern.md\n  - infrastructure/repo-fixture-pattern.md');
    return buildApiWeb(a);
  },
  check(r) {
    if (r.code !== 0) return `oczekiwano exit 0, było ${r.code} (${r.stderr.trim()})`;
    if (!r.json.patterns.some((p) => p.path === 'infrastructure/repo-fixture-pattern.md')) return 'wzorzec wskazany wprost w patterns[] analizy został odrzucony';
    return null;
  },
});

// TASK-ORCH-CARDS-STACK-MISMATCH-001: karty warstwy pominiętej w analizie nie idą do przebiegu (bramka końcowa
// dostaje wszystkie wzorce), karty warstwy zamkniętej wcześniej (layers_done) zostają.
const buildLayerCards = (analysis) => {
  const runtime = RUNTIME_API_WEB.replace('tags: ["web:ui"],', 'tags: ["web:ui"], patterns: ["web/web-layer-fixture-pattern.md"],');
  const root = makeProject({ taskId: 'TS-FIX-001', runtime, analysis, task: taskFile('Dodaj ekran panelu.') });
  const kn = '.claude/knowledge/patterns/';
  write(root, kn + 'web/web-layer-fixture-pattern.md', '# Pattern: Web\n\n## What\nx\n');
  write(root, kn + 'web/web-layer-fixture-pattern_summary.md', '# Karta: web\n\n**Tags**: "web:ui"\n\n## Reguły\n- x\n');
  return root;
};
const WEB_CARD = 'web/web-layer-fixture-pattern.md';

CASES.push({
  name: 'layer-cards-of-layers-skip-layer-not-loaded',
  build: () => buildLayerCards(withFm('layers_skip:\n  - { id: web, reason: "task bez panelu" }')),
  check(r) {
    if (r.code !== 0) return `oczekiwano exit 0, było ${r.code} (${r.stderr.trim()})`;
    if (r.json.patterns.some((p) => p.path === WEB_CARD)) return 'karta pominiętej warstwy web trafiła do wzorców przebiegu';
    return null;
  },
});

CASES.push({
  name: 'layer-cards-loaded-when-layer-runs',
  build: () => buildLayerCards(withFm('')),
  check(r) {
    if (r.code !== 0) return `oczekiwano exit 0, było ${r.code} (${r.stderr.trim()})`;
    const card = r.json.patterns.find((p) => p.path === WEB_CARD);
    if (!card || card.origin !== 'layer:web') return 'karta uruchamianej warstwy web nie weszła z origin layer:web: ' + JSON.stringify(card && card.origin);
    return null;
  },
});

CASES.push({
  name: 'layer-cards-kept-for-layers-done-in-previous-run',
  build: () => buildLayerCards(withFm('layers_done: [web]')),
  check(r) {
    if (r.code !== 0) return `oczekiwano exit 0, było ${r.code} (${r.stderr.trim()})`;
    if (!r.json.patterns.some((p) => p.path === WEB_CARD)) return 'karta warstwy z layers_done wypadła — bramka końcowa ocenia też jej pliki';
    return null;
  },
});

// ORC-121: analiza dopisuje checks do bramki końcowej (final_checks)
CASES.push({
  name: 'analysis-final-checks-join-final-gate',
  build: () => makeProject({
    taskId: 'TS-FIX-001',
    analysis: withFm('final_checks: [test:l3, test:gateway, test]'),
    task: taskFile('Dodaj nowy aggregate.'),
  }),
  check(r) {
    if (r.code !== 0) return `oczekiwano exit 0, było ${r.code} (${r.stderr.trim()})`;
    const fg = r.json.checks.finalGate;
    if (!fg.includes('test:l3') || !fg.includes('test:gateway')) return 'final_checks nie trafiły do checks.finalGate: ' + JSON.stringify(fg);
    if (fg.filter((c) => c === 'test').length !== 1) return 'duplikat checks w bramce końcowej: ' + JSON.stringify(fg);
    return null;
  },
});

CASES.push({
  name: 'analysis-final-checks-must-be-list-of-strings',
  build: () => makeProject({
    taskId: 'TS-FIX-001',
    analysis: withFm('final_checks: "test:l3"'),
    task: taskFile('Dodaj nowy aggregate.'),
  }),
  check(r) {
    if (r.code === 0) return 'final_checks jako string przeszło bramkę';
    if (!/final_checks: musi być listą/.test(r.stderr)) return 'brak komunikatu bramki o final_checks: ' + r.stderr.trim();
    return null;
  },
});

// ORC-129: wszystkie warstwy w layers_skip → ostrzeżenie, że silnik nie ma czego wykonać
CASES.push({
  name: 'all-layers-skipped-warns-task-without-code',
  build: () => makeProject({
    taskId: 'TS-FIX-001',
    analysis: withFm('layers_skip:\n  - { id: domain, reason: "task dokumentacyjny" }\n  - { id: testing, reason: "task dokumentacyjny" }'),
    task: taskFile('Uzupełnij dokumentację.'),
  }),
  check(r) {
    if (r.code !== 0) return `oczekiwano exit 0, było ${r.code} (${r.stderr.trim()})`;
    if (!(r.json.warnings || []).some((x) => /żadna warstwa nie jest uruchamiana/.test(x))) return 'brak ostrzeżenia o zadaniu bez warstw: ' + JSON.stringify(r.json.warnings);
    return null;
  },
});

// ORC-128 przy zawężeniu: gruby `dirs` warstwy nie czyni „posiadanym" pliku spoza zawężonego zakresu
CASES.push({
  name: 'decision-file-outside-narrowed-scope-warns',
  build: () => {
    const root = makeProject({
      taskId: 'TS-FIX-001',
      analysis: analysisFm({})
        .replace('rationale: "uzasadnienie"', 'rationale: "zmiana w domain/b/y.ts oraz domain/a/x.ts"')
        .replace(/^---\n/, '---\nlayers_scope:\n  - id: domain\n    dirs: ["domain/a/"]\n    reason: "tylko a"\n'),
      task: taskFile('Dodaj nowy aggregate.'),
    });
    write(root, 'domain/a/x.ts', 'export {}\n');
    write(root, 'domain/b/y.ts', 'export {}\n');
    return root;
  },
  check(r) {
    if (r.code !== 0) return `oczekiwano exit 0, było ${r.code} (${r.stderr.trim()})`;
    const w = (r.json.warnings || []).find((x) => /bez właściciela/.test(x));
    if (!w) return 'brak ostrzeżenia o pliku spoza zawężonego zakresu';
    if (!/domain\/b\/y\.ts/.test(w) || /domain\/a\/x\.ts/.test(w)) return 'zła lista sierot: ' + w;
    return null;
  },
});

// ORC-128: plik kodu wskazany w decyzji, bez właściciela w zakresie warstw → ostrzeżenie; z właścicielem → cisza
CASES.push({
  name: 'decision-file-without-layer-owner-warns',
  build: () => {
    const root = makeProject({
      taskId: 'TS-FIX-001',
      analysis: analysisFm({}).replace('rationale: "uzasadnienie"', 'rationale: "zmiana w src/app/orphan/handler.ts oraz domain/x.ts"'),
      task: taskFile('Dodaj nowy aggregate.'),
    });
    write(root, 'src/app/orphan/handler.ts', 'export {}\n');
    write(root, 'domain/x.ts', 'export {}\n');
    return root;
  },
  check(r) {
    if (r.code !== 0) return `oczekiwano exit 0, było ${r.code} (${r.stderr.trim()})`;
    const w = (r.json.warnings || []).find((x) => /bez właściciela/.test(x));
    if (!w) return 'brak ostrzeżenia o pliku bez właściciela';
    if (!/src\/app\/orphan\/handler\.ts/.test(w)) return 'ostrzeżenie nie wskazuje pliku: ' + w;
    if (/domain\/x\.ts/.test(w)) return 'plik z dirs warstwy zgłoszony jako sierota: ' + w;
    return null;
  },
});

// ANL-060 (ADR 0017): `answered_by: auto` przechodzi bramkę tylko na pytaniu, które spełnia warunki auto-akceptacji;
// cytatu prepare nie weryfikuje po raz drugi (numery linii przesuwa utrwalenie decyzji), sprawdza kształt evidence.
const RUNTIME_AUTO = (autoAccept) => RUNTIME_DDD.replace('analyze:\n  exit: PAUSE',
  `params:\n  decision-registry:\n    adr_dir: docs/adr\n    bdr_dir: docs/decisions\n    questions_format: none\n\nanalyze:\n  exit: PAUSE\n  resolve: { max_questions: 12, batch_size: 10, auto_accept: ${autoAccept} }`);
function autoAnalysis(over = '') {
  return `---
task: TS-FIX-001
status: approved
open_questions:
  - id: Q1
    ask: "Czy zostajemy przy obecnym wzorcu?"
    rec: "Rekomendacja: tak (zgodne z ADR-0007)."
    basis: precedent
    evidence:
      - { kind: precedent, source: "docs/adr/0007-x.md:3", quote: "wzorzec obowiązuje w całym projekcie" }
    q: "kontekst"
    domain: tech
    class: TASTE
    door_type: two-way
    options: ["Tak (recommended)", "Nie"]
    answer: "Tak"
    answered_by: auto
${over}
decisions:
  - id: D1
    topic: "temat"
    choice: "wybór"
    means: "znaczenie"
    rationale: "uzasadnienie"

patterns:
  - domain/fixture-nocard-pattern.md
---

# Analiza
`;
}
const autoCase = (name, runtime, analysis, check) => CASES.push({
  name, build: () => makeProject({ taskId: 'TS-FIX-001', runtime, analysis, task: taskFile('Cokolwiek.') }), check,
});
autoCase('auto-answer-eligible-passes', RUNTIME_AUTO(true), autoAnalysis(), (r) => (r.code === 0 ? null : `uprawnione auto-przyjęcie powinno przejść: exit ${r.code} (${r.stderr.trim().slice(0, 200)})`));
autoCase('auto-answer-not-two-way-stops', RUNTIME_AUTO(true), autoAnalysis('').replace('door_type: two-way', 'door_type: one-way'), (r) =>
  (r.code === 2 && /answered_by: auto bez uprawnień \(ANL-060\).*one-way/.test(r.stderr) ? null : `one-way z auto powinno zatrzymać: exit ${r.code} ${r.stderr.slice(0, 200)}`));
autoCase('auto-answer-product-domain-stops', RUNTIME_AUTO(true), autoAnalysis('').replace('domain: tech', 'domain: product'), (r) =>
  (r.code === 2 && /domena inna niż tech/.test(r.stderr) ? null : `produkt z auto powinien zatrzymać: exit ${r.code} ${r.stderr.slice(0, 200)}`));
autoCase('auto-answer-without-evidence-stops', RUNTIME_AUTO(true), autoAnalysis('').replace(/    evidence:\n      - \{[^\n]*\}\n/, ''), (r) =>
  (r.code === 2 && /źródło niezweryfikowane/.test(r.stderr) ? null : `auto bez evidence powinno zatrzymać: exit ${r.code} ${r.stderr.slice(0, 200)}`));
autoCase('auto-answer-not-the-recommended-option-stops', RUNTIME_AUTO(true), autoAnalysis('').replace('answer: "Tak"', 'answer: "Nie"'), (r) =>
  (r.code === 2 && /answer = opcja \(recommended\)/.test(r.stderr) ? null : `auto z inną odpowiedzią powinno zatrzymać: exit ${r.code} ${r.stderr.slice(0, 200)}`));
autoCase('auto-answer-disabled-by-flag-stops', RUNTIME_AUTO(false), autoAnalysis(), (r) =>
  (r.code === 2 && /auto_accept wyłączone/.test(r.stderr) ? null : `auto przy auto_accept: false powinno zatrzymać: exit ${r.code} ${r.stderr.slice(0, 200)}`));
autoCase('auto-answer-without-decision-registry-stops', RUNTIME_DDD, autoAnalysis(), (r) =>
  (r.code === 2 && /auto_accept wyłączone/.test(r.stderr) ? null : `auto w projekcie bez decision-registry powinno zatrzymać: exit ${r.code} ${r.stderr.slice(0, 200)}`));
autoCase('auto-answer-unknown-answered-by-stops', RUNTIME_AUTO(true), autoAnalysis('').replace('answered_by: auto', 'answered_by: bot'), (r) =>
  (r.code === 2 && /poza słownikiem auto\|human/.test(r.stderr) ? null : `nieznane answered_by powinno zatrzymać: exit ${r.code} ${r.stderr.slice(0, 200)}`));
autoCase('human-answer-marker-passes', RUNTIME_DDD, autoAnalysis('').replace('answered_by: auto', 'answered_by: human'), (r) =>
  (r.code === 0 ? null : `answered_by: human to zwykła odpowiedź: exit ${r.code} ${r.stderr.slice(0, 200)}`));

// ── delta rundy 2 bramki końcowej (ORC-160, TASK-ORC-GATE-COST-001 E2): opcja jest, domyślnie wyłączona ──────────
CASES.push({
  name: 'gate-delta-option-is-off-by-default-and-switchable-by-overrides',
  build: () => makeProject({ taskId: 'TS-FIX-001', analysis: analysisFm({}), task: taskFile('Cokolwiek.') }),
  check(r, root) {
    if (r.code !== 0) return `exit ${r.code} (${r.stderr.trim().slice(0, 160)})`;
    if (r.json.gateDelta !== false) return `domyślnie gateDelta powinno być false, jest ${JSON.stringify(r.json.gateDelta)}`;
    const ov = path.join(root, 'ov-gate-delta.json');
    fs.writeFileSync(ov, JSON.stringify({ gateDelta: true }));
    const on = run(root, 'TS-FIX-001', ['--overrides', ov]);
    if (on.code !== 0 || on.json.gateDelta !== true) return `--overrides {"gateDelta":true} nie włączyło opcji: exit ${on.code} ${on.stderr.slice(0, 160)}`;
    fs.writeFileSync(ov, JSON.stringify({ gateDeltaa: true }));
    const typo = run(root, 'TS-FIX-001', ['--overrides', ov]);
    return typo.code === 1 && /nieznany klucz/.test(typo.stderr) ? null : `literówka w kluczu powinna dać exit 1: exit ${typo.code}`;
  },
});
// ORC-161 (E3): tryb diffu bramki: tak samo opcja, domyślnie wyłączona, niezależna od gateDelta
CASES.push({
  name: 'gate-diff-option-is-off-by-default-and-independent-of-gate-delta',
  build: () => makeProject({ taskId: 'TS-FIX-001', analysis: analysisFm({}), task: taskFile('Cokolwiek.') }),
  check(r, root) {
    if (r.code !== 0) return `exit ${r.code} (${r.stderr.trim().slice(0, 160)})`;
    if (r.json.gateDiff !== false) return `domyślnie gateDiff powinno być false, jest ${JSON.stringify(r.json.gateDiff)}`;
    const ov = path.join(root, 'ov-gate-diff.json');
    fs.writeFileSync(ov, JSON.stringify({ gateDiff: true }));
    const on = run(root, 'TS-FIX-001', ['--overrides', ov]);
    if (on.code !== 0 || on.json.gateDiff !== true) return `--overrides {"gateDiff":true} nie włączyło opcji: exit ${on.code} ${on.stderr.slice(0, 160)}`;
    return on.json.gateDelta === false ? null : 'gateDiff włączył gateDelta (opcje mają być niezależne)';
  },
});
// ORC-179 (TASK-ORC-VERIFY-SAMPLING-001): próbkowanie weryfikatora warstwy; domyślnie wyłączone (null), --overrides jak gateDelta/gateDiff
CASES.push({
  name: 'verify-sample-option-is-null-by-default-and-switchable-by-overrides',
  build: () => makeProject({ taskId: 'TS-FIX-001', analysis: analysisFm({}), task: taskFile('Cokolwiek.') }),
  check(r, root) {
    if (r.code !== 0) return `exit ${r.code} (${r.stderr.trim().slice(0, 160)})`;
    if (r.json.verifySample !== null) return `domyślnie verifySample powinno być null, jest ${JSON.stringify(r.json.verifySample)}`;
    if (r.json.warnings.some((w) => /verifySample/.test(w))) return 'ostrzeżenie o verifySample bez włączonej opcji';
    if ('verifySample' in (r.json.runMeta.flags || {})) return 'runMeta.flags niesie verifySample bez włączonej opcji: ' + JSON.stringify(r.json.runMeta.flags);
    const ov = path.join(root, 'ov-verify-sample.json');
    fs.writeFileSync(ov, JSON.stringify({ verifySample: 0.4 }));
    const on = run(root, 'TS-FIX-001', ['--overrides', ov]);
    if (on.code !== 0 || on.json.verifySample !== 0.4) return `--overrides {"verifySample":0.4} nie włączyło opcji: exit ${on.code} ${on.stderr.slice(0, 160)}`;
    if (!on.json.warnings.some((w) => /verifySample 0\.4.*60%/.test(w))) return 'brak ostrzeżenia o włączonym eksperymencie z udziałem pominięć: ' + on.json.warnings.join(' | ').slice(0, 300);
    if (on.json.runMeta.flags.verifySample !== 0.4) return 'runMeta.flags bez verifySample przy włączonej opcji: ' + JSON.stringify(on.json.runMeta.flags);
    if (on.json.gateDelta !== false || on.json.gateDiff !== false) return 'verifySample włączył opcje bramki (opcje mają być niezależne)';
    fs.writeFileSync(ov, JSON.stringify({ verifySampel: 0.4 }));
    const typo = run(root, 'TS-FIX-001', ['--overrides', ov]);
    return typo.code === 1 && /nieznany klucz/.test(typo.stderr) ? null : `literówka w kluczu powinna dać exit 1: exit ${typo.code}`;
  },
});
CASES.push({
  name: 'verify-sample-out-of-range-values-are-reset-to-null-with-a-warning',
  build: () => makeProject({ taskId: 'TS-FIX-001', analysis: analysisFm({}), task: taskFile('Cokolwiek.') }),
  check(r, root) {
    if (r.code !== 0) return `exit ${r.code} (${r.stderr.trim().slice(0, 160)})`;
    const ov = path.join(root, 'ov-verify-sample-bad.json');
    for (const v of [0, 1, 1.5, -0.2, 'połowa', true]) {
      fs.writeFileSync(ov, JSON.stringify({ verifySample: v }));
      const bad = run(root, 'TS-FIX-001', ['--overrides', ov]);
      if (bad.code !== 0) return `wartość ${JSON.stringify(v)} zatrzymała przebieg: exit ${bad.code}`;
      if (bad.json.verifySample !== null) return `wartość ${JSON.stringify(v)} nie została wyłączona, jest ${JSON.stringify(bad.json.verifySample)}`;
      if (!bad.json.warnings.some((w) => /verifySample .*poza przedziałem \(0, 1\)/.test(w))) return `brak ostrzeżenia dla ${JSON.stringify(v)}`;
      if ('verifySample' in (bad.json.runMeta.flags || {})) return `runMeta niesie wyłączoną opcję (${JSON.stringify(v)})`;
    }
    fs.writeFileSync(ov, JSON.stringify({ verifySample: null }));
    const off = run(root, 'TS-FIX-001', ['--overrides', ov]);
    return off.code === 0 && off.json.verifySample === null && !off.json.warnings.some((w) => /verifySample/.test(w)) ? null : 'jawne null nie wyłącza opcji po cichu';
  },
});

// ORC-181 (TASK-ORC-VERIFIER-COMPLETENESS-001): zakres oceny weryfikatora warstwy; trwale z runtime.yml (`verifier_scope`), nie tylko z --overrides
CASES.push({
  name: 'verifier-scope-is-full-by-default-and-leaves-flags-and-warnings-untouched',
  build: () => makeProject({ taskId: 'TS-FIX-001', analysis: analysisFm({}), task: taskFile('Cokolwiek.') }),
  check(r) {
    if (r.code !== 0) return `exit ${r.code} (${r.stderr.trim().slice(0, 160)})`;
    if (r.json.verifierScope !== 'full') return `domyślnie verifierScope powinno być "full", jest ${JSON.stringify(r.json.verifierScope)}`;
    if (r.json.warnings.some((w) => /verifier_scope/.test(w))) return 'ostrzeżenie o verifier_scope bez włączonego trybu';
    if ('verifierScope' in (r.json.runMeta.flags || {})) return 'runMeta.flags niesie verifierScope bez włączonego trybu: ' + JSON.stringify(r.json.runMeta.flags);
    return null;
  },
});
CASES.push({
  name: 'verifier-scope-completeness-comes-from-runtime-yml-every-run-and-reaches-the-run-flags',
  build: () => makeProject({ taskId: 'TS-FIX-001', runtime: RUNTIME_DDD + '\nverifier_scope: completeness\n', analysis: analysisFm({}), task: taskFile('Cokolwiek.') }),
  check(r, root) {
    if (r.code !== 0) return `exit ${r.code} (${r.stderr.trim().slice(0, 160)})`;
    if (r.json.verifierScope !== 'completeness') return `verifierScope z runtime.yml: ${JSON.stringify(r.json.verifierScope)} (bez --overrides)`;
    if (r.json.runMeta.flags.verifierScope !== 'completeness') return 'runMeta.flags bez verifierScope: ' + JSON.stringify(r.json.runMeta.flags);
    if (!r.json.warnings.some((w) => /verifier_scope: completeness.*TYLKO kompletność.*bramka końcowa z pełnymi kartami/.test(w))) return 'brak ostrzeżenia o trybie: ' + r.json.warnings.join(' | ').slice(0, 300);
    if (r.json.warnings.some((w) => /lint-delegation/.test(w))) return 'ostrzeżenie o delegacji w projekcie bez delegated_rules';
    // pozostałe opcje i karty bez zmian: tryb nie rusza `patterns[]` (kartami zarządza szablon, bramka dostaje komplet)
    const base = run(makeProject({ taskId: 'TS-FIX-001', analysis: analysisFm({}), task: taskFile('Cokolwiek.') }), 'TS-FIX-001');
    if (JSON.stringify(base.json.patterns) !== JSON.stringify(r.json.patterns)) return 'tryb completeness zmienił listę wzorców w args';
    if (r.json.verifySample !== null || r.json.gateDelta !== false || r.json.finalGateModel !== base.json.finalGateModel) return 'tryb completeness zmienił inne opcje';
    // `--overrides` zmienia tryb na jeden przebieg w obie strony
    const ov = path.join(root, 'ov-verifier-scope.json');
    fs.writeFileSync(ov, JSON.stringify({ verifierScope: 'full' }));
    const off = run(root, 'TS-FIX-001', ['--overrides', ov]);
    if (off.code !== 0 || off.json.verifierScope !== 'full' || 'verifierScope' in (off.json.runMeta.flags || {})) return `--overrides {"verifierScope":"full"} nie wyłączyło trybu: ${JSON.stringify({ code: off.code, scope: off.json && off.json.verifierScope })}`;
    const nul = (() => { fs.writeFileSync(ov, JSON.stringify({ verifierScope: null })); return run(root, 'TS-FIX-001', ['--overrides', ov]); })();
    return nul.code === 0 && nul.json.verifierScope === 'full' ? null : 'jawne null w overrides nie daje trybu full';
  },
});
CASES.push({
  name: 'verifier-scope-on-via-overrides-for-one-run-and-unknown-values-are-hard-errors',
  build: () => makeProject({ taskId: 'TS-FIX-001', analysis: analysisFm({}), task: taskFile('Cokolwiek.') }),
  check(r, root) {
    if (r.code !== 0) return `exit ${r.code} (${r.stderr.trim().slice(0, 160)})`;
    const ov = path.join(root, 'ov-verifier-scope.json');
    fs.writeFileSync(ov, JSON.stringify({ verifierScope: 'completeness' }));
    const on = run(root, 'TS-FIX-001', ['--overrides', ov]);
    if (on.code !== 0 || on.json.verifierScope !== 'completeness' || on.json.runMeta.flags.verifierScope !== 'completeness') return `--overrides {"verifierScope":"completeness"} nie włączyło trybu: exit ${on.code}`;
    for (const v of ['kompletnosc', 'Completeness', '', true, 1, []]) {
      fs.writeFileSync(ov, JSON.stringify({ verifierScope: v }));
      const bad = run(root, 'TS-FIX-001', ['--overrides', ov]);
      if (bad.code !== 3 || !/--overrides verifierScope: .*dozwolone: full \| completeness/.test(bad.stderr)) return `wartość ${JSON.stringify(v)} w overrides powinna dać exit 3 z listą dozwolonych: exit ${bad.code} ${bad.stderr.slice(0, 160)}`;
    }
    fs.writeFileSync(ov, JSON.stringify({ verifierScop: 'completeness' }));
    const typo = run(root, 'TS-FIX-001', ['--overrides', ov]);
    return typo.code === 1 && /nieznany klucz/.test(typo.stderr) ? null : `literówka w kluczu powinna dać exit 1: exit ${typo.code}`;
  },
});
CASES.push({
  name: 'verifier-scope-unknown-value-in-runtime-yml-is-a-hard-error',
  build: () => makeProject({ taskId: 'TS-FIX-001', runtime: RUNTIME_DDD + '\nverifier_scope: kompletnosc\n', analysis: analysisFm({}), task: taskFile('Cokolwiek.') }),
  check(r) {
    return r.code === 3 && /runtime\.yml verifier_scope: "kompletnosc".*dozwolone: full \| completeness/.test(r.stderr)
      ? null : `zła wartość w runtime.yml powinna dać exit 3: exit ${r.code} ${r.stderr.slice(0, 200)}`;
  },
});
CASES.push({
  name: 'verifier-scope-completeness-with-lint-delegation-warns-that-delegation-is-now-gate-only',
  build: () => {
    const root = makeProject({ taskId: 'TS-FIX-001', runtime: RUNTIME_DELEGATION + 'verifier_scope: completeness\n', analysis: withFm(''), task: taskFile('Dodaj aggregate.') });
    write(root, '.claude/knowledge/patterns/cross-layer/conventions-pattern_summary.md', '# Karta: konwencje\n\n## Reguły\n- **CV1** — nazwy w camelCase\n');
    return root;
  },
  check(r) {
    if (r.code !== 0) return `exit ${r.code} (${r.stderr.trim().slice(0, 160)})`;
    if (!r.json.delegation || r.json.delegation.rules.join() !== 'conventions-pattern_summary#CV1') return 'lista delegowanych reguł zniknęła z args (bramka końcowa jej potrzebuje): ' + JSON.stringify(r.json.delegation);
    if (!r.json.warnings.some((w) => /verifier_scope: completeness \+ lint-delegation.*tylko bramki końcowej/.test(w))) return 'brak ostrzeżenia o delegacji tylko w bramce: ' + r.json.warnings.join(' | ').slice(0, 300);
    return r.json.runMeta.flags.delegation === 'on' && r.json.runMeta.flags.verifierScope === 'completeness' ? null : 'flagi: ' + JSON.stringify(r.json.runMeta.flags);
  },
});

// ── ORC-178: `securitySensitive` z wartości `threat_model` ───────────────────────────
// Regex sprzed ORC-178 dopasowywał CAŁY napis, więc `nie dotyczy` i `n/a — nie dotyczy` liczyły się jako
// „jest threat model" i bramka końcowa szła na Opusie. Realny link do TM zostaje wrażliwy.
const TM_EMPTY_FORMS = [
  ['null', 'null'], ['pusty-napis', '""'], ['tylda', '~'], ['pusta-lista', '[]'], ['pusty-obiekt', '{}'],
  ['false', 'false'], ['none-wielkie-litery', '"None"'], ['n-a', '"N/A"'], ['brak', '"brak"'],
  ['nie-dotyczy', '"nie dotyczy"'], ['not-applicable', '"not applicable"'], ['myslnik', '"-"'],
  ['n-a-z-opisem', '"n/a — nie dotyczy"'], ['brak-z-opisem', '"brak — zadanie bez powierzchni ataku"'],
  ['nie-dotyczy-z-dwukropkiem', '"nie dotyczy: narzędzie lokalne"'], ['spacje-i-wielkie-litery', '"  Not Applicable  "'],
  ['lista-z-pustym', '["n/a"]'],
];
const TM_REAL_VALUES = [
  ['sciezka-do-tm', 'docs/security/threat-models/TM-TS-FIX-001.md'],
  ['url', '"https://example.test/security/tm/TS-FIX-001"'],
  ['lista-linkow', '[docs/security/threat-models/TM-A.md, docs/security/threat-models/TM-B.md]'],
  ['brak-jako-prefiks-slowa', '"braking-system/TM-1.md"'],
  ['none-jako-prefiks-slowa', '"nonexistent-guard/TM-2.md"'],
];
function tmCase(name, threatModel, expected) {
  CASES.push({
    name: `threat-model-${name}-gives-security-sensitive-${expected}`,
    build: () => makeProject({ taskId: 'TS-FIX-001', analysis: analysisFm({ threatModel }), task: taskFile('Cokolwiek.') }),
    check(r) {
      if (r.code !== 0) return `exit ${r.code} (${r.stderr.trim().slice(0, 160)})`;
      return r.json.task.securitySensitive === expected ? null : `threat_model=${threatModel}: securitySensitive=${JSON.stringify(r.json.task.securitySensitive)}, oczekiwano ${expected}`;
    },
  });
}
for (const [n, v] of TM_EMPTY_FORMS) tmCase(`empty-${n}`, v, false);
for (const [n, v] of TM_REAL_VALUES) tmCase(`real-${n}`, v, true);
tmCase('field-absent', undefined, false);

// ── wyłącznik pętli NO-GO (ORC-157): zdarzenia syntetyczne ──────────────────────────
// Na dzień pisania żadne prawdziwe zdarzenie nie ma `step.ruleHits` (TASK-OBS-018 dopiero zaczyna zbierać dane),
// więc kryterium sprawdzamy na zdarzeniach zbudowanych tu, w kształcie zapisu kolektora.
let evSeq = 0;
function gateRun({ runId, ts, taskRef = 'TS-FIX-001', outcome = 'no_go', hits, stepId = 'final:final:gate#1', group = 'final', extra = [] }) {
  const base = { v: 1, host: 'h', project: 'fixture', process: 'orchestrate', runId, taskRef };
  const step = { id: stepId, group, role: 'gate', agent: 'security-e2e-verifier', attempt: 1, ...(hits ? { ruleHits: hits } : {}) };
  const t = (n) => ts.replace(/:\d\d\./, `:${String(10 + n).padStart(2, '0')}.`);
  return [
    { ...base, id: `e${++evSeq}`, ts, kind: 'run.start' },
    { ...base, id: `e${++evSeq}`, ts: t(1), kind: 'step.end', step, outcome },
    ...extra.map((x, i) => ({ ...base, id: `e${++evSeq}`, ts: t(2 + i), kind: 'step.end', step: x.step, outcome: x.outcome })),
    { ...base, id: `e${++evSeq}`, ts: t(30), kind: 'run.end', outcome },
  ];
}
const H = (...ids) => ids.map((ruleId) => ({ ruleId }));
const T = (day) => `2026-11-${String(day).padStart(2, '0')}T10:00:00.000Z`;

function loopCase(name, { events, args = [], taskId = 'TS-FIX-001', check }) {
  CASES.push({
    name: `loop-${name}`, events, args,
    build: () => makeProject({ taskId: 'TS-FIX-001', analysis: analysisFm({}), task: taskFile('Cokolwiek.') }),
    check,
  });
}
const readDeviations = (tel) => fs.readdirSync(tel).filter((f) => f.endsWith('.jsonl'))
  .flatMap((f) => fs.readFileSync(path.join(tel, f), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)))
  .filter((e) => e.kind === 'deviation');
const loopWarning = (r) => (r.json ? r.json.warnings.find((w) => /wyłącznik pętli/.test(w)) : undefined);
const twice = (a, b, rest = {}) => [...gateRun({ runId: 'r1', ts: T(1), hits: a, ...rest }), ...gateRun({ runId: 'r2', ts: T(2), hits: b, ...rest })];

loopCase('same-fingerprint-twice-warns-and-records', {
  events: twice(H('onfailed-requires-onworkerevent', 'a1'), H('a1', 'onfailed-requires-onworkerevent')),
  check(r, root, tel) {
    if (r.code !== 0) return `tryb ostrzegawczy nie może zatrzymać: exit ${r.code} ${r.stderr.slice(0, 200)}`;
    const w = loopWarning(r);
    if (!w || !/zablokowałbym/.test(w)) return `brak ostrzeżenia „zablokowałbym": ${JSON.stringify(r.json && r.json.warnings).slice(0, 200)}`;
    if (!/a1, onfailed-requires-onworkerevent/.test(w)) return `ostrzeżenie nie podaje wspólnych ruleId: ${w.slice(0, 200)}`;
    const dev = readDeviations(tel);
    if (dev.length !== 1) return `oczekiwano 1 zdarzenia deviation, jest ${dev.length}`;
    const d = dev[0];
    if (d.trigger !== 'repeat_no_go' || d.cause !== 'verifier' || d.taskRef !== 'TS-FIX-001' || !/^repeat-no-go\.[0-9a-f]{12}$/.test(d.signature)) return `zły kształt zdarzenia: ${JSON.stringify(d)}`;
    run(root, 'TS-FIX-001');
    return readDeviations(tel).length === 1 ? null : 'powtórny prepare tej samej pary zdublował zdarzenie';
  },
});
loopCase('block-flag-stops-with-exit-5', {
  events: twice(H('a1', 'b2'), H('b2', 'a1')), args: ['--block-repeat'],
  check(r, root, tel) {
    if (r.code !== 5) return `oczekiwano exit 5, było ${r.code} (${r.stderr.slice(0, 200)})`;
    if (!/a1, b2/.test(r.stderr) || !/--allow-repeat/.test(r.stderr)) return `komunikat bez ruleId albo wyjścia: ${r.stderr.slice(0, 300)}`;
    const dev = readDeviations(tel);
    return dev.length === 1 && dev[0].trigger === 'repeat_no_go_blocked' ? null : `zdarzenie blokady: ${JSON.stringify(dev)}`;
  },
});
loopCase('allow-repeat-overrides-block', {
  events: twice(H('a1'), H('a1')), args: ['--block-repeat', '--allow-repeat'],
  check(r) {
    if (r.code !== 0) return `--allow-repeat powinno przepuścić: exit ${r.code} ${r.stderr.slice(0, 200)}`;
    const w = loopWarning(r);
    return w && /pominięty \(--allow-repeat\)/.test(w) ? null : `brak uwagi o pominiętej blokadzie: ${w}`;
  },
});
loopCase('different-fingerprints-pass', {
  events: twice(H('a1'), H('b2')), args: ['--block-repeat'],
  check(r, root, tel) {
    if (r.code !== 0 || loopWarning(r)) return `różne odciski nie mogą zatrzymywać ani ostrzegać: exit ${r.code} ${loopWarning(r)}`;
    return readDeviations(tel).length === 0 ? null : 'zapisano deviation mimo różnych odcisków';
  },
});
loopCase('null-fingerprint-never-stops', {
  // same `new` (nieznane ustalenia), puste ruleHits i brak raportu: żaden nie daje odcisku
  events: [...gateRun({ runId: 'r1', ts: T(1), hits: H('new', 'new') }), ...gateRun({ runId: 'r2', ts: T(2), hits: H('new', 'new') })],
  args: ['--block-repeat'],
  check(r, root, tel) {
    if (r.code !== 0 || loopWarning(r)) return `odcisk null nie może zatrzymywać: exit ${r.code} ${loopWarning(r)}`;
    return readDeviations(tel).length === 0 ? null : 'zapisano deviation przy odcisku null';
  },
});
loopCase('no-report-never-stops', {
  events: twice(undefined, undefined), args: ['--block-repeat'],
  check: (r) => (r.code === 0 && !loopWarning(r) ? null : `brak raportu ustaleń nie może zatrzymywać: exit ${r.code} ${loopWarning(r)}`),
});
loopCase('other-task-ref-ignored', {
  events: [...gateRun({ runId: 'r1', ts: T(1), taskRef: 'TS-OTHER-001', hits: H('a1') }), ...gateRun({ runId: 'r2', ts: T(2), taskRef: 'TS-OTHER-001', hits: H('a1') })],
  args: ['--block-repeat'],
  check: (r) => (r.code === 0 && !loopWarning(r) ? null : `cudze zdarzenia taskRef: exit ${r.code} ${loopWarning(r)}`),
});
loopCase('task-ref-compared-case-insensitively', {
  events: twice(H('a1'), H('a1'), { taskRef: 'ts-fix-001' }), args: ['--block-repeat'],
  check: (r) => (r.code === 5 ? null : `taskRef małymi literami powinien pasować: exit ${r.code}`),
});
loopCase('only-the-last-two-runs-count', {
  // NO-GO(a1), NO-GO(a1), GO: ostatnie dwa = NO-GO, GO, więc brak powtórki
  events: [...gateRun({ runId: 'r1', ts: T(1), hits: H('a1') }), ...gateRun({ runId: 'r2', ts: T(2), hits: H('a1') }), ...gateRun({ runId: 'r3', ts: T(3), outcome: 'go', hits: H() })],
  args: ['--block-repeat'],
  check: (r) => (r.code === 0 && !loopWarning(r) ? null : `GO w ostatnim runie powinno zdjąć blokadę: exit ${r.code} ${loopWarning(r)}`),
});
loopCase('older-repeat-does-not-count-after-a-different-no-go', {
  // a1, a1, b2: ostatnie dwa mają różne odciski
  events: [...gateRun({ runId: 'r1', ts: T(1), hits: H('a1') }), ...gateRun({ runId: 'r2', ts: T(2), hits: H('a1') }), ...gateRun({ runId: 'r3', ts: T(3), hits: H('b2') })],
  args: ['--block-repeat'],
  check: (r) => (r.code === 0 && !loopWarning(r) ? null : `ostatnia para ma różne odciski: exit ${r.code} ${loopWarning(r)}`),
});
loopCase('last-gate-in-run-decides-and-fix-gates-do-not', {
  // r2: bramka #1 NO-GO(a1), potem bramka #2 NO-GO(a1) i bramka poprawki final-fix (GO), która nie rozstrzyga
  events: [
    ...gateRun({ runId: 'r1', ts: T(1), hits: H('a1') }),
    ...gateRun({ runId: 'r2', ts: T(2), hits: H('a1'), extra: [{ step: { id: 'final-fix-fp-infrastructure:gate-fix', group: 'final-fix-fp-infrastructure', role: 'gate' }, outcome: 'go' }] }),
  ],
  args: ['--block-repeat'],
  check: (r) => (r.code === 5 ? null : `bramka poprawki (final-fix) nie może zdejmować NO-GO: exit ${r.code}`),
});
loopCase('legacy-final-gate-id-counts', {
  events: twice(H('a1'), H('a1'), { stepId: 'final-gate-r2', group: null }), args: ['--block-repeat'],
  check: (r) => (r.code === 5 ? null : `starsze id final-gate-r2 powinno liczyć się jako bramka końcowa: exit ${r.code}`),
});
loopCase('only-one-earlier-run-passes', {
  events: gateRun({ runId: 'r1', ts: T(1), hits: H('a1') }), args: ['--block-repeat'],
  check: (r) => (r.code === 0 && !loopWarning(r) ? null : `jeden wcześniejszy run: exit ${r.code} ${loopWarning(r)}`),
});

// ── ORC-166: eksperymenty per projekt z pliku w claude-patterns ─────────────────────
function expFile(content) {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'orch-prep-exp-')), 'experiments.json');
  fs.writeFileSync(f, JSON.stringify(content));
  return f;
}
const expProject = () => makeProject({ taskId: 'TS-FIX-001', analysis: analysisFm({}), task: taskFile('Dodaj aggregate.') });

CASES.push({
  name: 'experiments-file-enables-gate-delta-for-matching-project',
  build: expProject,
  env: (root) => ({ ORC_EXPERIMENTS_FILE: expFile({ [path.basename(root)]: { gateDelta: true } }) }),
  check(r) {
    if (r.code !== 0) return `exit ${r.code}: ${r.stderr.trim().slice(0, 200)}`;
    if (r.json.gateDelta !== true) return 'gateDelta powinno być true, jest ' + r.json.gateDelta;
    if (r.json.gateDiff !== false) return 'gateDiff nie powinno się zmienić';
    if (!r.json.experiments || r.json.experiments.gateDelta !== true) return 'brak śladu out.experiments';
    if (!r.json.warnings.some((w) => w.includes('eksperyment włączony'))) return 'brak ostrzeżenia o włączonym eksperymencie';
    return null;
  },
});

CASES.push({
  name: 'experiments-file-entry-for-other-project-changes-nothing',
  build: expProject,
  env: () => ({ ORC_EXPERIMENTS_FILE: expFile({ 'inny-projekt': { gateDelta: true } }) }),
  check(r) {
    if (r.code !== 0) return `exit ${r.code}`;
    if (r.json.gateDelta !== false || 'experiments' in r.json) return 'wpis cudzego projektu nie może wpływać na ten';
    if (r.json.warnings.some((w) => w.includes('eksperyment'))) return 'niepotrzebne ostrzeżenie o eksperymencie';
    return null;
  },
});

CASES.push({
  name: 'explicit-overrides-win-over-experiments-file',
  build: expProject,
  env: (root) => ({ ORC_EXPERIMENTS_FILE: expFile({ [path.basename(root)]: { gateDelta: true } }) }),
  args: () => {
    const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'orch-prep-ov-')), 'ov.json');
    fs.writeFileSync(f, JSON.stringify({ gateDelta: false }));
    return ['--overrides', f];
  },
  check(r) {
    if (r.code !== 0) return `exit ${r.code}: ${r.stderr.trim().slice(0, 200)}`;
    if (r.json.gateDelta !== false) return '--overrides {"gateDelta":false} musi wyłączyć eksperyment z pliku, jest ' + r.json.gateDelta;
    return null;
  },
});

CASES.push({
  name: 'experiments-file-bad-entries-warn-but-do-not-block',
  build: expProject,
  env: (root) => ({ ORC_EXPERIMENTS_FILE: expFile({ [path.basename(root)]: { gateDelta: 'tak', gateDelat: true, gateDiff: true } }) }),
  check(r) {
    if (r.code !== 0) return `literówka w pliku eksperymentów nie może blokować przebiegu, exit ${r.code}`;
    if (r.json.gateDelta !== false) return 'wartość nie-boolowska nie może włączyć opcji';
    if (r.json.gateDiff !== true) return 'poprawny wpis obok błędnych powinien zadziałać';
    const w = r.json.warnings.join('\n');
    if (!w.includes('gateDelat') || !w.includes('`gateDelta` musi być true/false')) return 'brak ostrzeżeń o błędnych wpisach: ' + w.slice(0, 300);
    return null;
  },
});

// ── ORC-168: gateR2Model (runda 2 bramki na Sonnecie, tylko w trybie delty); domyślnie 'auto' ──────────────────────
CASES.push({
  name: 'gate-r2-model-is-auto-by-default-and-switchable-by-overrides',
  build: expProject,
  check(r, root) {
    if (r.code !== 0) return `exit ${r.code} (${r.stderr.trim().slice(0, 160)})`;
    if (r.json.gateR2Model !== 'auto') return `domyślnie gateR2Model powinno być 'auto', jest ${JSON.stringify(r.json.gateR2Model)}`;
    const ov = path.join(root, 'ov-gate-r2.json');
    fs.writeFileSync(ov, JSON.stringify({ gateR2Model: 'sonnet' }));
    const on = run(root, 'TS-FIX-001', ['--overrides', ov]);
    if (on.code !== 0 || on.json.gateR2Model !== 'sonnet') return `--overrides {"gateR2Model":"sonnet"} nie zadziałało: exit ${on.code} ${on.stderr.slice(0, 160)}`;
    if (on.json.gateDelta !== false) return 'gateR2Model włączył gateDelta (opcje mają być niezależne; model działa dopiero z deltą)';
    return null;
  },
});
CASES.push({
  name: 'experiments-file-sets-gate-r2-model-for-matching-project',
  build: expProject,
  env: (root) => ({ ORC_EXPERIMENTS_FILE: expFile({ [path.basename(root)]: { gateDelta: true, gateR2Model: 'sonnet' } }) }),
  check(r, root) {
    if (r.code !== 0) return `exit ${r.code}: ${r.stderr.trim().slice(0, 200)}`;
    if (r.json.gateR2Model !== 'sonnet' || r.json.gateDelta !== true) return `opcje z pliku nie weszły: ${JSON.stringify([r.json.gateDelta, r.json.gateR2Model])}`;
    if (!r.json.experiments || r.json.experiments.gateR2Model !== 'sonnet') return 'brak śladu out.experiments';
    return null;
  },
});
CASES.push({
  name: 'experiments-file-other-project-and-bad-gate-r2-model-values-have-no-effect',
  build: expProject,
  env: (root) => ({ ORC_EXPERIMENTS_FILE: expFile({ 'inny-projekt': { gateR2Model: 'sonnet' }, [path.basename(root)]: { gateR2Model: 'opus' } }) }),
  check(r) {
    if (r.code !== 0) return `zła wartość w pliku eksperymentów nie może blokować przebiegu, exit ${r.code}`;
    if (r.json.gateR2Model !== 'auto') return `wartość spoza auto|sonnet nie może zadziałać, jest ${JSON.stringify(r.json.gateR2Model)}`;
    if ('experiments' in r.json) return 'odrzucony wpis nie powinien zostawiać out.experiments';
    const w = r.json.warnings.join('\n');
    return w.includes('`gateR2Model` musi być jedną z wartości: auto, sonnet') ? null : 'brak ostrzeżenia o złej wartości gateR2Model: ' + w.slice(0, 300);
  },
});

// ── TASK-OBS-020: numer i powód przebiegu, flagi eksperymentów ──────────────────────
// Historia = zdarzenia v1 tej maszyny (run.start + run.end orchestrate dla tego samego project+taskRef).
const priorRun = (root, runId, ts, outcome, o = {}) => {
  const base = { v: 1, host: 'h', project: path.basename(root), process: 'orchestrate', runId, taskRef: o.taskRef || 'TS-FIX-001' };
  return [
    { ...base, id: `p${++evSeq}`, ts, kind: 'run.start' },
    ...(outcome ? [{ ...base, id: `p${++evSeq}`, ts: ts.replace('T10:', 'T11:'), kind: 'run.end', outcome }] : []),
  ];
};
const freshProject = () => makeProject({ taskId: 'TS-FIX-001', analysis: analysisFm({}), task: taskFile('Cokolwiek.') });
const metaCase = (name, extra) => CASES.push({ name: `run-meta-${name}`, build: freshProject, ...extra });

metaCase('first-run-without-history-has-seq-1-and-default-flags', {
  check(r) {
    if (r.code !== 0) return `exit ${r.code}`;
    const m = r.json.runMeta;
    if (!m || m.seq !== 1 || m.reason !== 'first') return 'runMeta: ' + JSON.stringify(m);
    if (JSON.stringify(m.flags) !== JSON.stringify({ gateDelta: false, gateDiff: false, gateR2Model: 'auto', delegation: 'off' })) return 'flagi domyślne: ' + JSON.stringify(m.flags);
    return null;
  },
});
metaCase('after-no-go-is-redo-and-counts-only-this-task', {
  events: (root) => [
    ...priorRun(root, 'r1', T(1), 'no_go'),
    ...priorRun(root, 'r-other-task', T(2), 'no_go', { taskRef: 'TS-OTHER-001' }),
  ],
  check(r) {
    const m = r.json && r.json.runMeta;
    return m && m.seq === 2 && m.reason === 'redo' ? null : 'runMeta: ' + JSON.stringify(m) + ' (przebieg innego zadania nie może się liczyć)';
  },
});
metaCase('after-halt-is-resume', {
  events: (root) => [...priorRun(root, 'r1', T(1), 'no_go'), ...priorRun(root, 'r2', T(2), 'halted')],
  check(r) {
    const m = r.json && r.json.runMeta;
    return m && m.seq === 3 && m.reason === 'resume' ? null : 'po zatrzymaniu: ' + JSON.stringify(m);
  },
});
metaCase('after-clean-run-is-rerun', {
  events: (root) => priorRun(root, 'r1', T(1), 'ok'),
  check(r) {
    const m = r.json && r.json.runMeta;
    return m && m.seq === 2 && m.reason === 'rerun' ? null : 'po czystym przebiegu: ' + JSON.stringify(m);
  },
});
metaCase('layers-done-without-history-means-resume', {
  build: () => makeProject({ taskId: 'TS-FIX-001', analysis: analysisFm({ layersDone: ['domain'] }), task: taskFile('Cokolwiek.') }),
  check(r) {
    const m = r.json && r.json.runMeta;
    return m && m.reason === 'resume' && m.seq >= 2 ? null : 'layers_done bez historii: ' + JSON.stringify(m);
  },
});
metaCase('flags-follow-final-options-from-experiments-file-and-overrides', {
  env: (root) => ({ ORC_EXPERIMENTS_FILE: expFile({ [path.basename(root)]: { gateDelta: true, gateR2Model: 'sonnet' } }) }),
  args: (root) => { fs.writeFileSync(path.join(root, 'ov.json'), JSON.stringify({ gateDiff: true })); return ['--overrides', path.join(root, 'ov.json')]; },
  check(r) {
    const f = r.json && r.json.runMeta && r.json.runMeta.flags;
    if (!f) return 'brak flag: ' + JSON.stringify(r.json && r.json.runMeta);
    return f.gateDelta === true && f.gateDiff === true && f.gateR2Model === 'sonnet' && f.delegation === 'off'
      ? null : 'flagi nie odzwierciedlają końcowego stanu opcji: ' + JSON.stringify(f);
  },
});
metaCase('events-dir-unreadable-does-not-block-the-run', {
  env: () => ({ CLAUDE_TELEMETRY_DIR: path.join(os.tmpdir(), 'orch-prep-no-such-dir', 'x') }),
  check(r) {
    if (r.code !== 0) return `brak katalogu zdarzeń zablokował przebieg: exit ${r.code} ${r.stderr.trim()}`;
    return r.json.runMeta && r.json.runMeta.seq === 1 ? null : 'runMeta: ' + JSON.stringify(r.json.runMeta);
  },
});

// ── bieg ─────────────────────────────────────────────────────────────────────────
// ORC-181: cały łańcuch bez ręcznego runtime.yml: project.yml → materialize-runtime → runtime.yml → prepare, na każdym przebiegu (bez --overrides)
CASES.push({
  name: 'verifier-scope-persists-from-project-yml-through-materialize-runtime-to-prepare-in-both-directions',
  build() {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'orch-prep-chain-'));
    write(root, '.claude/config/project.yml', 'project:\n  name: chain\n  stack_blocks: [node]\n  language: typescript\n  verifier_scope: completeness\n');
    write(root, 'project-orchestration/tasks/TS-FIX-001-slug.md', taskFile('Cokolwiek.'));
    return root;
  },
  check(r, root) {
    const mat = () => spawnSync('node', [path.join(REPO, 'scripts', 'materialize-runtime.mjs'), root, REPO], { encoding: 'utf8' });
    const m1 = mat();
    if (m1.status !== 0) return `materializacja: exit ${m1.status} ${(m1.stderr || m1.stdout).trim().slice(-200)}`;
    const on = run(root, 'TS-FIX-001');
    if (on.code !== 0 || !on.json) return `prepare po materializacji: exit ${on.code} ${on.stderr.slice(0, 200)}`;
    if (on.json.verifierScope !== 'completeness' || on.json.runMeta.flags.verifierScope !== 'completeness') return `tryb nie przeszedł łańcucha: ${JSON.stringify({ scope: on.json.verifierScope, flags: on.json.runMeta.flags })}`;
    write(root, '.claude/config/project.yml', 'project:\n  name: chain\n  stack_blocks: [node]\n  language: typescript\n');
    const m2 = mat();
    if (m2.status !== 0) return `ponowna materializacja: exit ${m2.status}`;
    const off = run(root, 'TS-FIX-001');
    return off.code === 0 && off.json.verifierScope === 'full' && !('verifierScope' in off.json.runMeta.flags)
      ? null : `po usunięciu klucza tryb powinien wrócić do full: ${JSON.stringify({ code: off.code, scope: off.json && off.json.verifierScope })}`;
  },
});

let failed = 0;
(async () => {
for (const c of CASES) {
  let root;
  let tel = null;
  try {
    root = c.build();
    if (c.events) {
      tel = fs.mkdtempSync(path.join(os.tmpdir(), 'orch-prep-tel-'));
      // pliki miesięczne jak w produkcji: zdarzenia z jednego miesiąca w jednym pliku; `events` może zależeć od projektu (nazwa katalogu)
      const evs = typeof c.events === 'function' ? c.events(root) : c.events;
      fs.writeFileSync(path.join(tel, '2026-11.jsonl'), evs.map((e) => JSON.stringify(e)).join('\n') + '\n');
      CURRENT_TEL = tel;
    }
    const cArgs = typeof c.args === 'function' ? c.args(root) : (c.args || []);
    const cEnv = typeof c.env === 'function' ? c.env(root) : (c.env || {});
    const err = await c.check(run(root, 'TS-FIX-001', cArgs, cEnv), root, tel);
    if (err) { failed++; process.stdout.write(`  ❌ ${c.name} — ${err}\n`); }
    else process.stdout.write(`  ✅ ${c.name}\n`);
  } catch (e) {
    failed++;
    process.stdout.write(`  ❌ ${c.name} — wyjątek: ${e.message}\n`);
  } finally {
    CURRENT_TEL = EMPTY_TEL;
    if (tel) fs.rmSync(tel, { recursive: true, force: true });
    if (root) fs.rmSync(root, { recursive: true, force: true });
  }
}
fs.rmSync(EMPTY_TEL, { recursive: true, force: true });
process.stdout.write(`\n${CASES.length - failed}/${CASES.length} passed\n`);
process.exit(failed ? 1 : 0);
})();
