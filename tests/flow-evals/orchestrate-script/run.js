#!/usr/bin/env node
/**
 * tests/flow-evals/orchestrate-script/run.js — eval L1 (D7) dla kanonicznego skryptu
 * Workflow `scripts/workflow/orchestrate.template.mjs`.
 *
 * Zero LLM, zero uruchomienia Workflow. Testujemy CORE — czyste funkcje wycięte z tego
 * samego pliku, który realnie wykonuje przebieg (`scripts/workflow/orchestrate-core.mjs`),
 * karmione fixture'ami w kształcie wyjścia `orchestrate-prepare.mjs`.
 *
 * Uruchom: node tests/flow-evals/orchestrate-script/run.js
 */

const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawnSync } = require('child_process');

const REPO = path.resolve(__dirname, '..', '..', '..');
const CORE = path.join(REPO, 'scripts', 'workflow', 'orchestrate-core.mjs');
const TEMPLATE = path.join(REPO, 'scripts', 'workflow', 'orchestrate.template.mjs');

// Karty jak z prepare (`source` = plik karty `*_summary.md`) — do przypadków delegowania reguł do lintu (E2a).
const DELEGATION_PATTERNS = [
  { path: 'application/command-handler-pattern.md', card: true, source: 'application/command-handler-pattern_summary.md', content: 'KARTA HANDLER: **CH5** — Result, nigdy throw', origin: 'always', matchedKeywords: [] },
];

// ── fixture w kształcie args (wyjście orchestrate-prepare.mjs) ───────────────────
const ARGS = {
  task: {
    id: 'TS-FIX-001',
    title: 'Zadanie testowe',
    taskFile: 'project-orchestration/tasks/TS-FIX-001.md',
    analysisFile: 'project-orchestration/analysis/TS-FIX-001.analysis.md',
    decisions: [{ id: 'D1', topic: 'temat', choice: 'wybór A' }],
    layersDone: ['domain'],
  },
  layers: [
    { id: 'domain', dirs: ['src/domain/'], agent: 'domain-application-implementer', role: 'Model domenowy.', checks: ['typecheck'], skip: true, skipReason: 'GO z poprzedniego przebiegu (layers_done)', tests: false, optional: false, layerPatterns: [] },
    { id: 'infrastructure', dirs: ['src/infrastructure/'], agent: 'infrastructure-implementer', role: 'Styk ze światem.', checks: ['typecheck', 'lint'], skip: false, tests: false, optional: false, layerPatterns: ['infrastructure/repository-pattern.md'] },
    { id: 'api-surface', dirs: ['src/api/'], agent: 'infrastructure-implementer', checks: [], skip: false, tests: false, optional: true, createWhen: 'zmiana rusza publiczne wejścia', layerPatterns: [] },
    { id: 'testing', dirs: ['src/__tests__/'], agent: 'test-implementer', checks: ['test'], skip: false, tests: true, optional: false, layerPatterns: [] },
  ],
  patterns: [
    { path: 'cross-layer/conventions-pattern.md', card: true, content: 'KARTA KONWENCJE: camelCase', origin: 'always', matchedKeywords: [] },
    { path: 'infrastructure/repository-pattern.md', card: true, content: 'KARTA REPOZYTORIUM: jeden agregat', origin: 'layer:infrastructure', matchedKeywords: [] },
    { path: 'testing/testing-pyramid-pattern.md', card: false, content: 'PELNY WZORZEC PIRAMIDA', origin: 'trigger', matchedKeywords: ['test'] },
  ],
  checks: { byLayer: {}, finalGate: ['typecheck', 'lint', 'test'] },
  budgets: { verify: { max_tool_calls: 12, on_limit: 'emit-partial' } },
  knowledge: { collection: 'code_fixture' },
  humanVoice: { language: 'pl' },
  verifiers: { layer: 'code-quality-verifier', maxAttempts: 3, onMax: 'ESCALATE_AND_HALT', finalGate: 'security-e2e-verifier', onFail: 'ESCALATE_AND_HALT' },
  exit: 'STAGE_NOT_COMMIT',
};

const L = Object.fromEntries(ARGS.layers.map((l) => [l.id, l]));

// ── TASK-ORC-LINT-DELEGATION-002: karty okrojone w trybie `on` (F1) i delegowanie w bramce końcowej (E2b) ───────────
const LEAN_CARD = [
  '# Karta próbna', '', '**Tags**: "x"', '', '## MUST',
  '- **A1** — extends `Base<string>` — zawsze, bez wyjątków i bez tłumaczenia dlaczego, bo ta reguła jest bardzo długa i ma ciąg dalszy.',
  '  Ciąg dalszy reguły A1 w drugiej linii.',
  '  ```ts', '  class Przyklad {}', '', '  const druga = 1;', '  ```',
  '- **A2** — krótka reguła zostaje.',
  '', '## MUST NOT',
  '- **N1** — ❌ `throw` w agregacie.', '',
  '| Symptom | Reguła |', '|---|---|',
  '| throw w ciele | N1 |', '| async w metodzie | A2 |', '| i jedno, i drugie | N1, A1 |', '',
].join('\n');
const LEAN_PATTERNS = [
  { path: 'domain/probe-pattern.md', card: true, source: 'domain/probe-pattern_summary.md', content: LEAN_CARD, origin: 'always', matchedKeywords: [] },
  { path: 'cross-layer/only-lint-pattern.md', card: true, source: 'cross-layer/only-lint-pattern_summary.md', content: '# Karta w całości do lintu\n\n## MUST\n- **X1** — pierwsza.\n- **X2** — druga.\n', origin: 'always', matchedKeywords: [] },
  { path: 'application/untouched-pattern.md', card: true, source: 'application/untouched-pattern_summary.md', content: '# Bez delegacji\n\n- **U1** — zostaje.\n', origin: 'always', matchedKeywords: [] },
];
const LEAN_RULES = ['probe-pattern_summary#A1', 'probe-pattern_summary#N1', 'only-lint-pattern_summary#X1', 'only-lint-pattern_summary#X2'];
const lintProbe = { typecheck: 'pass', tests: 'pass', projectLint: 'pass' };

function leanCases(c) {
  const leanArgs = (extra) => ({ ...ARGS, baseSha: 'abc123', patterns: LEAN_PATTERNS, delegation: { rules: LEAN_RULES, holdout: 0 }, ...extra });
  const gate = (a, delegation) => c.buildFinalGatePrompt(a, ['typecheck', 'lint-ratchet'], ['src/a.ts'], 'tree', [], lintProbe, [], delegation);
  return [
    {
      name: 'lean-card-text-replaces-only-the-delegated-rules-with-one-line-and-keeps-the-rest-byte-for-byte',
      run() {
        const r = c.leanCardText(LEAN_CARD, ['A1', 'N1']);
        if (r.kept !== 1) return 'kept=' + r.kept + ' (zostaje jedna reguła: A2)';
        if (/Ciąg dalszy|class Przyklad|const druga/.test(r.text)) return 'ciąg dalszy albo blok kodu skróconej reguły został w karcie';
        const a1 = r.text.split('\n').filter((l) => l.startsWith('- **A1**'));
        if (a1.length !== 1 || !/\[lint\]$/.test(a1[0])) return 'skrót A1: ' + JSON.stringify(a1);
        if (a1[0].length > 120) return 'skrót za długi: ' + a1[0].length;
        if ((a1[0].match(/`/g) || []).length % 2) return 'skrót z niedomkniętym backtickiem: ' + a1[0];
        if (!r.text.includes('- **A2** — krótka reguła zostaje.')) return 'reguła spoza listy zmieniona';
        if (/throw w ciele|i jedno, i drugie/.test(r.text)) return 'wiersze tabeli z samymi regułami delegowanymi zostały';
        if (!/async w metodzie \| A2/.test(r.text)) return 'wiersz tabeli z regułą niedelegowaną zniknął';
        return null;
      },
    },
    {
      name: 'lean-card-text-without-matching-ids-returns-the-content-untouched',
      run() {
        const r = c.leanCardText(LEAN_CARD, ['ZZ9']);
        if (r.text !== LEAN_CARD || r.cut !== 0) return 'nieistniejące ID zmieniło kartę';
        if (c.leanCardText(LEAN_CARD, []).text !== LEAN_CARD) return 'pusta lista zmieniła kartę';
        if (c.leanCardText(null, ['A1']).text !== null) return 'brak treści nie przeszedł bez zmian';
        return null;
      },
    },
    {
      name: 'lean-card-text-drops-a-table-whose-every-body-row-was-delegated-together-with-its-header',
      run() {
        const t = '## Tabela\n\n| Symptom | Reguła |\n|---|---|\n| a | N1 |\n| b | N2 |\n\nkoniec\n';
        const r = c.leanCardText(t, ['N1', 'N2']);
        if (/Symptom|\|---\|/.test(r.text) || !/koniec/.test(r.text)) return 'tabela bez wierszy zostawiła nagłówek: ' + JSON.stringify(r.text);
        const half = c.leanCardText(t, ['N1']);
        if (!/Symptom/.test(half.text) || /\| a \| N1 \|/.test(half.text) || !/\| b \| N2 \|/.test(half.text)) return 'tabela częściowo delegowana: ' + JSON.stringify(half.text);
        return null;
      },
    },
    {
      name: 'lean-cards-drop-a-card-with-no-rule-left-to-judge-and-leave-other-cards-the-same-objects',
      run() {
        const a = leanArgs();
        const lc = c.leanCards(a, LEAN_PATTERNS, LEAN_RULES);
        const names = lc.cards.map((p) => p.path).join();
        if (names !== 'domain/probe-pattern.md,application/untouched-pattern.md') return 'karty po filtrze: ' + names;
        if (lc.cards[1] !== LEAN_PATTERNS[2]) return 'karta bez reguł delegowanych została przepisana';
        if (!lc.changed) return 'changed=false mimo wycięcia';
        return null;
      },
    },
    {
      name: 'lean-card-text-cuts-exactly-the-delegated-rule-on-every-real-card',
      run() {
        const root = path.join(REPO, 'patterns');
        const files = [];
        (function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (e.name.endsWith('_summary.md')) files.push(p); } })(root);
        if (files.length < 50) return 'za mało kart do testu: ' + files.length;
        let bullets = 0;
        for (const f of files) {
          const text = fs.readFileSync(f, 'utf8');
          const lines = text.split('\n');
          const starts = lines.map((l, i) => { const m = /^- \*\*([A-Za-z0-9][A-Za-z0-9._-]*)\*\*/.exec(l); return m ? [i, m[1]] : null; }).filter(Boolean);
          for (const [i, id] of starts) {
            bullets++;
            const r = c.leanCardText(text, [id]);
            if (!r.cut) return path.basename(f) + ': ID ' + id + ' nie został wycięty';
            const out = r.text.split('\n');
            if (out.filter((l) => l.startsWith('- **' + id + '**')).length !== 1 || !out.some((l) => l.startsWith('- **' + id + '**') && l.endsWith(' [lint]'))) return path.basename(f) + ': ' + id + ' bez jednej linii [lint]';
            // inne reguły bez zmian: ich linie startowe i wcięty ciąg dalszy zostają w karcie dosłownie
            for (const [k, other] of starts) {
              if (other === id) continue;
              let e = k + 1; while (e < lines.length && /^\s+\S/.test(lines[e])) e++;
              if (!r.text.includes(lines.slice(k, e).join('\n'))) return path.basename(f) + ': reguła ' + other + ' zmieniona przy wycinaniu ' + id;
            }
          }
          const all = c.leanCardText(text, starts.map(([, id]) => id));
          if (starts.length && (all.kept !== 0 || all.cut < starts.length)) return path.basename(f) + ': delegowanie wszystkich reguł nie dało kept=0';
        }
        return bullets >= 900 ? null : 'za mało bulletów w kartach: ' + bullets;
      },
    },
    {
      name: 'verifier-prompt-on-shortens-the-cards-while-holdout-fallback-and-off-keep-them-byte-identical',
      run() {
        const layer = { id: 'application', dirs: ['src/application/'], checks: ['typecheck', 'lint-ratchet'] };
        const a = leanArgs();
        const full = c.buildVerifierPrompt({ ...a, delegation: undefined }, layer, lintProbe, ['src/application/a.ts'], 'verify');
        const on = c.delegationFor(a, layer, lintProbe);
        if (on.mode !== 'on') return 'tryb ' + on.mode;
        const p = c.buildVerifierPrompt(a, layer, lintProbe, ['src/application/a.ts'], 'verify', undefined, undefined, undefined, on);
        if (/Ciąg dalszy reguły A1|only-lint-pattern\.md/.test(p)) return 'tryb on zostawił pełny tekst delegowanej reguły albo kartę w całości do lintu';
        if (!/\[lint\]/.test(p) || !/skrócone do jednej linii/.test(p)) return 'brak skrótów [lint] albo opisu w bloku delegacji';
        if (!/- \*\*A2\*\* — krótka reguła zostaje\./.test(p) || !/U1\*\* — zostaje/.test(p)) return 'reguły spoza listy zniknęły';
        if (p.length >= full.length + 700) return 'prompt on nie jest krótszy od pełnego (poza blokiem delegacji)';
        for (const mode of ['holdout', 'fallback', 'off']) {
          const d = { mode, rules: LEAN_RULES };
          const q = c.buildVerifierPrompt(a, layer, lintProbe, ['src/application/a.ts'], 'verify', undefined, undefined, undefined, d);
          if (q !== full) return 'tryb ' + mode + ' zmienił prompt względem pełnego';
        }
        return null;
      },
    },
    {
      name: 'offloaded-cards-use-the-lean-file-in-on-mode-and-fall-back-to-the-full-file-when-it-is-missing',
      run() {
        const slim = LEAN_PATTERNS.map(({ content: _c, ...rest }) => rest);
        const a = leanArgs({ patterns: slim, delegation: { rules: LEAN_RULES, holdout: 0, leanDrop: ['only-lint-pattern_summary'] }, cardBundles: { __all: '/tmp/cards-__all.md', '__all:lean': '/tmp/cards-__all.lean.md' } });
        const on = { mode: 'on', rules: LEAN_RULES };
        const p = gate(a, on);
        if (!p.includes('/tmp/cards-__all.lean.md') || p.includes('cards-__all.md\n')) return 'tryb on nie wskazuje pliku :lean';
        if (/only-lint-pattern\.md/.test(p)) return 'karta w całości do lintu została na liście plików';
        const noLean = gate({ ...a, cardBundles: { __all: '/tmp/cards-__all.md' } }, on);
        if (!noLean.includes('/tmp/cards-__all.md') || /skrócone do jednej linii/.test(noLean)) return 'brak pliku :lean nie wraca do pełnych kart';
        const hold = gate(a, { mode: 'holdout', rules: LEAN_RULES });
        if (!hold.includes('/tmp/cards-__all.md') || hold.includes('.lean.md') || !/only-lint-pattern\.md/.test(hold)) return 'holdout nie dostał pełnego pliku';
        return null;
      },
    },
    {
      name: 'gate-delegation-needs-the-list-the-lint-check-in-finalGate-and-a-pass-or-fail-probe',
      run() {
        const a = leanArgs();
        const fin = ['typecheck', 'lint-ratchet'];
        if (c.gateDelegationFor({ ...a, delegation: undefined }, fin, lintProbe).mode !== 'off') return 'bez listy tryb ≠ off';
        if (c.gateDelegationFor(a, ['typecheck'], lintProbe).mode !== 'off') return 'bramka bez lint-ratchet w checks.finalGate dostała delegację';
        if (c.gateDelegationFor({ ...a, patterns: [] }, fin, lintProbe).mode !== 'off') return 'reguły kart nieobecnych w przebiegu dały tryb ≠ off';
        for (const probe of [null, { ...lintProbe, projectLint: 'skipped' }, { typecheck: 'pass', tests: 'pass' }]) {
          if (c.gateDelegationFor(a, fin, probe).mode !== 'fallback') return 'sonda ' + JSON.stringify(probe) + ' nie dała fallbacku';
        }
        const d = c.gateDelegationFor(a, fin, lintProbe);
        if (d.mode !== 'on' || d.rules.join() !== LEAN_RULES.join()) return 'tryb ' + d.mode + ' ' + JSON.stringify(d.rules);
        if (c.gateDelegationFor(a, fin, { ...lintProbe, projectLint: 'fail' }).mode !== 'on') return 'fail lintu powinien delegować jak pass (violations dopisuje silnik)';
        return null;
      },
    },
    {
      name: 'gate-holdout-is-deterministic-shared-by-all-rounds-and-close-to-the-configured-share',
      run() {
        const fin = ['lint-ratchet'];
        const modeOf = (id, holdout) => c.gateDelegationFor(leanArgs({ task: { ...ARGS.task, id }, delegation: { rules: LEAN_RULES, holdout } }), fin, lintProbe).mode;
        const ids = Array.from({ length: 1000 }, (_, i) => 'TS-GATE-' + i);
        const share = ids.filter((id) => modeOf(id, 0.3) === 'holdout').length / ids.length;
        if (share < 0.25 || share > 0.35) return 'udział holdout bramki ' + share + ' daleko od 0,3';
        if (ids.some((id) => modeOf(id, 0.3) !== modeOf(id, 0.3))) return 'wybór nie jest deterministyczny';
        if (ids.some((id) => modeOf(id, 0) === 'holdout')) return 'holdout 0 nadal losuje grupę kontrolną';
        const wild = ids.filter((id) => modeOf(id, 0.9) === 'holdout').length / ids.length;
        return wild > 0.56 ? 'holdout bramki nie jest obcięty do 0,5: ' + wild : null;
      },
    },
    {
      name: 'final-gate-prompt-gets-list-short-cards-and-lint-miss-in-on-mode-and-stays-identical-otherwise',
      run() {
        const a = leanArgs();
        const plain = c.buildFinalGatePrompt(a, ['typecheck', 'lint-ratchet'], ['src/a.ts'], 'tree', [], lintProbe, []);
        for (const d of [undefined, { mode: 'off', rules: [] }, { mode: 'holdout', rules: LEAN_RULES }, { mode: 'fallback', rules: LEAN_RULES }]) {
          if (gate(a, d) !== plain) return 'tryb ' + (d && d.mode) + ' zmienił prompt bramki';
        }
        const p = gate(a, { mode: 'on', rules: LEAN_RULES });
        if (!/REGUŁY SPRAWDZONE PRZEZ KOD/.test(p) || !/\[lint_miss\]/.test(p) || !/probe-pattern_summary#A1/.test(p)) return 'brak listy reguł albo [lint_miss] w prompcie bramki';
        if (/Ciąg dalszy reguły A1|only-lint-pattern\.md/.test(p)) return 'bramka dostała pełny tekst delegowanej reguły';
        if (!/- \*\*A2\*\* — krótka reguła zostaje\./.test(p)) return 'bramka straciła regułę spoza listy';
        return null;
      },
    },
    {
      name: 'offload-writes-lean-bundles-next-to-the-full-ones-only-when-there-is-something-to-cut',
      run() {
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lean-offload-'));
        const out = { ...ARGS, patterns: LEAN_PATTERNS, delegation: { rules: LEAN_RULES, holdout: 0 } };
        const code = 'import { offloadPatterns } from ' + JSON.stringify(path.join(REPO, 'scripts', 'lib', 'script-offload.mjs')) + ';' +
          'const r = offloadPatterns(JSON.parse(process.argv[1]), process.argv[2]); process.stdout.write(JSON.stringify(r.cardBundles));';
        const run = (o) => spawnSync('node', ['--input-type=module', '-e', code, JSON.stringify(o), dir], { encoding: 'utf8' });
        const res = run(out);
        if (res.status !== 0) return 'offload padł: ' + res.stderr.slice(0, 200);
        const b = JSON.parse(res.stdout);
        if (!b['__all:lean'] || !b['verify:infrastructure:lean']) return 'brak plików :lean: ' + Object.keys(b).join();
        const lean = fs.readFileSync(b['__all:lean'], 'utf8');
        const full = fs.readFileSync(b.__all, 'utf8');
        if (!/\[lint\]/.test(lean) || /Ciąg dalszy reguły A1|only-lint-pattern\.md/.test(lean) || lean.length >= full.length) return 'plik :lean nie jest okrojony';
        if (!/Ciąg dalszy reguły A1/.test(full)) return 'plik pełny został okrojony';
        const none = JSON.parse(run({ ...out, delegation: undefined }).stdout);
        if (Object.keys(none).some((k) => k.endsWith(':lean'))) return 'bez delegacji powstały pliki :lean';
        return null;
      },
    },
    {
      name: 'offload-splits-a-card-bundle-that-one-read-cannot-return-and-the-prompt-names-every-part',
      run() {
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'split-offload-'));
        const big = (name, lines) => ({ path: name, card: true, content: (name + ' linia reguły\n').repeat(lines) });
        const patterns = [big('a/one.md', 900), big('b/two.md', 900), big('c/huge.md', 3500), big('d/small.md', 3)];
        const code = 'import fs from "node:fs"; import { offloadPatterns, BUNDLE_MAX_CHARS } from ' + JSON.stringify(path.join(REPO, 'scripts', 'lib', 'script-offload.mjs')) + ';' +
          'const r = offloadPatterns(JSON.parse(fs.readFileSync(0, "utf8")), process.argv[1]); process.stdout.write(JSON.stringify({ max: BUNDLE_MAX_CHARS, b: r.cardBundles }));';
        const res = spawnSync('node', ['--input-type=module', '-e', code, dir], { encoding: 'utf8', input: JSON.stringify({ ...ARGS, patterns, layers: [] }) });
        if (res.status !== 0) return 'offload padł: ' + res.stderr.slice(0, 200);
        const { max, b } = JSON.parse(res.stdout);
        if (!Array.isArray(b.__all) || b.__all.length < 3) return 'duży komplet nie został podzielony: ' + JSON.stringify(b.__all);
        const texts = b.__all.map((f) => fs.readFileSync(f, 'utf8'));
        if (texts.some((t) => t.length > max)) return 'część większa niż limit';
        const want = patterns.map((q) => '--- ' + q.path + ' (karta reguł) ---\n' + q.content + '\n').join('');
        if (texts.join('') !== want) return 'podział zgubił albo przestawił treść kart';
        const prompt = c.renderCards(patterns.map(({ content, ...rest }) => rest), undefined, b.__all);
        if (b.__all.some((f) => !prompt.includes(f))) return 'prompt nie wymienia wszystkich części';
        if (!prompt.includes('na KAŻDY z ' + b.__all.length + ' plików') || /w jednym pliku/.test(prompt)) return 'prompt nadal każe czytać jeden plik';
        return null;
      },
    },
    {
      name: 'collector-and-converter-attach-gate-delegation-to-final-gate-steps',
      run() {
        const col = fs.readFileSync(path.join(REPO, 'scripts', 'workflow-metrics-collect.mjs'), 'utf8');
        if (!/a\.label\.startsWith\('final-gate'\)/.test(col)) return 'kolektor nie łączy wpisów delegacji z krokami bramki';
        const legacy = fs.readFileSync(path.join(REPO, 'scripts', 'lib', 'telemetry-legacy.mjs'), 'utf8');
        if (!/p\.role === 'verifier' \|\| p\.role === 'gate' \? normalizeStepDelegation/.test(legacy)) return 'konwerter nie przenosi pól delegacji kroku bramki';
        const schema = JSON.parse(fs.readFileSync(path.join(REPO, 'schemas', 'telemetry-event-v1.schema.json'), 'utf8'));
        const rule = JSON.stringify(schema.allOf || []).match(/lintMisses[^]*?"role":\{[^}]*\}/);
        if (!rule || !/"gate"/.test(rule[0])) return 'schemat nie dopuszcza pól delegacji w roli gate';
        return null;
      },
    },
  ];
}

const CASES = (c) => [
  // ── kolejność i pomijanie warstw ───────────────────────────────────────────────
  {
    name: 'layer-plan-honours-layers-done-and-order',
    run() {
      const plan = c.layerPlan(ARGS, { 'api-surface': true });
      const ids = plan.map((p) => p.layer.id);
      if (JSON.stringify(ids) !== JSON.stringify(['domain', 'infrastructure', 'api-surface', 'testing'])) {
        return 'kolejność warstw zmieniona: ' + ids.join(',');
      }
      if (plan[0].run !== false || !/layers_done/.test(plan[0].reason)) return 'warstwa z layers_done nie została pominięta';
      if (plan[1].run !== true) return 'warstwa obowiązkowa pominięta';
      if (plan[2].run !== true) return 'warstwa warunkowa z trafionym create_when pominięta';
      return null;
    },
  },
  {
    name: 'optional-layer-skipped-when-create-when-misses',
    run() {
      const plan = c.layerPlan(ARGS, {});
      const opt = plan.find((p) => p.layer.id === 'api-surface');
      if (opt.run !== false) return 'warstwa warunkowa weszła mimo nietrafionego create_when';
      if (!/create_when/.test(opt.reason)) return 'powód pominięcia nie wymienia create_when';
      return null;
    },
  },

  // ── dobór kart do warstwy ──────────────────────────────────────────────────────
  {
    name: 'layer-cards-first-then-global',
    run() {
      const cards = c.cardsFor(ARGS, 'infrastructure').map((p) => p.path);
      if (cards[0] !== 'infrastructure/repository-pattern.md') return 'wzorzec warstwy nie jest pierwszy: ' + cards.join(',');
      if (!cards.includes('cross-layer/conventions-pattern.md')) return 'brak wzorca globalnego';
      // wzorzec przypisany do INNEJ warstwy nie może wyciec tutaj
      const other = c.cardsFor(ARGS, 'testing').map((p) => p.path);
      if (other.includes('infrastructure/repository-pattern.md')) return 'wzorzec warstwy infrastructure wyciekł do testing';
      return null;
    },
  },
  {
    name: 'cards-injected-into-impl-prompt-and-exploration-closed',
    run() {
      const p = c.buildImplPrompt(ARGS, L.infrastructure, 1, null, 0);
      if (!p.includes('KARTA REPOZYTORIUM')) return 'treść karty nie trafiła do promptu implementera';
      if (!/NIE czytaj pełnych wzorców/.test(p)) return 'brak zamknięcia ścieżki eksploracji';
      if (!p.includes('wybór A')) return 'zatwierdzone decyzje nie trafiły do promptu';
      if (!/ZAKAZ COFANIA/.test(p)) return 'brak zakazu git checkout/restore/stash/reset';
      if (!/src\/infrastructure\//.test(p)) return 'prompt nie niesie zakresu warstwy';
      return null;
    },
  },

  // ── budżety ────────────────────────────────────────────────────────────────────
  {
    name: 'budget-from-args-overrides-default',
    run() {
      if (c.budgetFor(ARGS, 'verify', 99) !== 12) return 'budżet z args zignorowany';
      if (c.budgetFor(ARGS, 'implement', 40) !== 40) return 'brak fallbacku dla slotu bez budżetu';
      if (c.budgetFor({}, 'verify', 15) !== 15) return 'fallback nie działa przy pustych args';
      return null;
    },
  },

  // ── routing modeli ─────────────────────────────────────────────────────────────
  {
    name: 'model-routing-probe-cheap-final-inherits',
    run() {
      const probe = c.modelFor('probe');
      if (probe.model !== 'haiku' || probe.effort !== 'low') return 'sonda nie jest tania: ' + JSON.stringify(probe);
      if (c.modelFor('implement').model !== 'sonnet') return 'implementer poza sonnetem';
      if (c.modelFor('verify').model !== 'sonnet') return 'verify warstwy poza sonnetem';
      // ORC-097: bramka końcowa dziedziczy model sesji TYLKO dla tasków wrażliwych na bezpieczeństwo
      // albo po jawnym final_gate.model: inherit; domyślnie Sonnet (szczegóły: eval final-gate-model-*).
      if (Object.keys(c.modelFor('final', { task: { securitySensitive: true } })).length !== 0) return 'task z threat_model: bramka końcowa ma override zamiast dziedziczyć model sesji';
      if (c.modelFor('final').model !== 'sonnet') return 'domyślna bramka końcowa powinna iść na sonnecie';
      return null;
    },
  },

  // ── prompt weryfikatora ────────────────────────────────────────────────────────
  {
    name: 'verifier-prompt-carries-probe-facts-and-forbids-rerun',
    run() {
      const p = c.buildVerifierPrompt(ARGS, L.infrastructure, { typecheck: 'pass', tests: 'pass' }, ['src/infrastructure/a.ts'], 'implement');
      if (!/typecheck: pass/.test(p)) return 'wynik sondy nie wstrzyknięty jako fakt';
      if (!/NIE uruchamiaj typechecku ani testów ponownie/.test(p)) return 'brak zakazu ponawiania bramek';
      if (!/TWARDY LIMIT: 12/.test(p)) return 'brak twardego limitu z budżetu';
      if (!/wydaj werdykt/i.test(p)) return 'brak frazy wymuszającej werdykt przy wyczerpaniu budżetu';
      if (/git diff\b(?!.*--)/.test(p)) return 'prompt każe zrobić pełny diff';
      // ORC-070 reinforcement (juz-ide-api-1 TS-SEC-112, infrastructure:guards: 3 identyczne
      // rundy GO z unverified_scope wskazującym pliki spoza dirs tej jednostki) ──────────────
      if (!/unverified_scope.*wyłącznie pliki z TWOJEGO WŁASNEGO zakresu/is.test(p)) {
        return 'brak przypomnienia, że unverified_scope to tylko własny zakres warstwy (ORC-070)';
      }
      if (!/ORC-011/.test(p)) return 'przypomnienie o unverified_scope nie odwołuje się do ORC-011';
      // ORC-071: format wpisu (jedna ścieżka, bez prozy) — juz-ide-api-1 TS-SEC-112,
      // infrastructure:shared-infra: goła nazwa pliku w nawiasie nie dopasowała się do filtra.
      if (!/FORMAT:.*jedna ścieżka/is.test(p)) return 'brak twardej instrukcji formatu unverified_scope (ORC-071)';
      return null;
    },
  },
  {
    name: 'verify-existing-mode-marks-tree-as-source-of-truth',
    run() {
      const p = c.buildVerifierPrompt(ARGS, L.infrastructure, null, ['src/infrastructure/a.ts'], 'verify-existing');
      if (!/STAN\s+FAKTYCZNY/.test(p)) return 'tryb verify-existing nie mówi, że ocenia drzewo, nie raport';
      return null;
    },
  },

  {
    name: 'verdict-prompts-ask-for-structured-findings-and-schema-allows-them',
    run() {
      // TASK-OBS-018: oba prompty werdyktu proszą o `findings` (ruleId/line), a schemat je dopuszcza, ale ich nie wymaga.
      const v = c.buildVerifierPrompt(ARGS, L.infrastructure, null, ['src/infrastructure/a.ts'], 'implement');
      const g = c.buildFinalGatePrompt(ARGS, [], ['a.ts'], 'tree', [], null);
      for (const [name, p] of [['weryfikator', v], ['bramka', g]]) {
        if (!/POLE `findings`/.test(p) || !/ruleId: "new"/.test(p) || !/rules_checked/.test(p)) return `prompt ${name} bez instrukcji findings`;
        if (!/obok `violations`, nie zamiast/.test(p)) return `prompt ${name} nie mówi, że findings nie zastępuje violations`;
        // TASK-OBS-019: wpis niesie też `file` (ścieżka względem korzenia repo, bez `..`), potrzebny do zestawienia z lintem
        if (!/\{ruleId, line, file\}/.test(p) || !/bez `\.\.`/.test(p)) return `prompt ${name} nie prosi o file w findings`;
      }
      const props = c.VERDICT_SCHEMA.properties;
      if (!props.findings || props.findings.type !== 'array') return 'schemat bez findings';
      if (!props.rules_checked) return 'schemat bez rules_checked';
      // Schemat luźny celowo: sztywny kształt mógłby odrzucić StructuredOutput (silent-death, bramka ~$5) przez `["A1"]` albo "7".
      const loose = !props.findings.items.type && !props.findings.items.required && !props.rules_checked.type;
      if (!loose) return 'findings/rules_checked mają sztywny typ: zły kształt wpisu mógłby kosztować werdykt';
      if (JSON.stringify(c.VERDICT_SCHEMA.required) !== JSON.stringify(['verdict'])) return 'findings nie może być wymagane';
      return null;
    },
  },
  {
    name: 'findings-do-not-change-the-verdict-decision',
    run() {
      // findings to dane dla telemetrii; decideVerdict patrzy wyłącznie na violations i unverified_scope.
      const f = [{ ruleId: 'a1', line: 3 }];
      const bases = [['GO', { verdict: 'GO' }], ['NO_GO', { verdict: 'NO_GO', violations: ['x'] }],
        ['GO z unverified_scope', { verdict: 'GO', unverified_scope: ['a.spec.ts'] }]];
      for (const [label, base] of bases) {
        for (const [att, max] of [[1, 3], [3, 3]]) {
          const without = JSON.stringify(c.decideVerdict(base, att, max));
          const withF = JSON.stringify(c.decideVerdict({ ...base, findings: f, rules_checked: 7 }, att, max));
          if (without !== withF) return `findings zmieniły decyzję dla ${label} (próba ${att}/${max})`;
        }
      }
      if (c.decideVerdict({ verdict: 'GO', findings: f }, 1, 3).next !== 'go') return 'GO z findings przestało być GO';
      return null;
    },
  },

  {
    name: 'shadow-check-runs-as-script-but-reports-only-to-shadow-field',
    run() {
      // TASK-OBS-018: `shadow:<skrypt>` w checks → skrypt biegnie jak zwykły check, wynik tylko do `shadowLint`.
      if (!c.isShadowCheck('shadow:lint:ddd')) return 'shadow:lint:ddd nierozpoznane';
      for (const bad of ['shadow:', 'shadow:a b', 'lint:ddd', 'Shadow:x', 'xshadow:lint', '']) {
        if (c.isShadowCheck(bad)) return `„${bad}" rozpoznane jako check cienia`;
      }
      const withShadow = c.buildProbePrompt(ARGS, { ...L.infrastructure, checks: ['typecheck', 'shadow:lint:ddd'] });
      if (/(?:_chk|npm run) shadow:/.test(withShadow)) return 'prefiks shadow: trafił do komendy skryptu';
      if (!/(?:_chk|npm run) lint:ddd > \/tmp\/check-infrastructure-2\.log/.test(withShadow)) return 'skrypt cienia nie biegnie jak zwykły check z własnym logiem';
      if ((withShadow.match(/echo "SHADOW EXIT:\$\?"/g) || []).length !== 1 || (withShadow.match(/echo "EXIT:\$\?"/g) || []).length !== 1) return 'znacznik SHADOW tylko przy checku cienia';
      if (!/WYŁĄCZNIE do `shadowLint`/.test(withShadow) || !/NIGDY nie trafia do `lint`, `typecheck` ani `tests`/.test(withShadow)) return 'brak instrukcji mapowania na shadowLint';
      const plain = c.buildProbePrompt(ARGS, { ...L.infrastructure, checks: ['typecheck', 'lint:check'] });
      if (/SHADOW|shadowLint/.test(plain)) return 'prompt bez checku cienia zmienił się';
      // Wynik cienia nie jest czerwienią sondy: nie cofa warstwy do implementera.
      if (c.probeIsRed({ typecheck: 'pass', tests: 'pass', lint: 'pass', shadowLint: 'fail' })) return 'czerwony shadowLint liczy się jako czerwona sonda';
      if (!c.probeIsRed({ typecheck: 'fail', tests: 'pass', shadowLint: 'pass' })) return 'czerwony typecheck przestał być czerwienią';
      const sl = c.CHECKS_SCHEMA.properties.shadowLint;
      if (!sl || JSON.stringify(sl.enum) !== JSON.stringify(['pass', 'fail', 'skipped'])) return 'CHECKS_SCHEMA bez shadowLint';
      if (c.CHECKS_SCHEMA.required.includes('shadowLint')) return 'shadowLint nie może być wymagane';
      return null;
    },
  },

  // ── decyzja GO / FIX / ESCALATE / cicha śmierć ────────────────────────────────
  {
    name: 'verdict-go-fix-escalate-silent',
    run() {
      if (c.decideVerdict({ verdict: 'GO' }, 1, 3).next !== 'go') return 'GO nierozpoznane';
      if (c.decideVerdict({ verdict: 'go' }, 1, 3).next !== 'go') return 'GO małymi literami nierozpoznane';
      const fix = c.decideVerdict({ verdict: 'NO_GO', violations: ['brak walidacji'] }, 1, 3);
      if (fix.next !== 'fix' || !/brak walidacji/.test(fix.reason)) return 'NO_GO nie przechodzi w fix z naruszeniami';
      const esc = c.decideVerdict({ verdict: 'NO_GO', violations: ['x'] }, 3, 3);
      if (esc.next !== 'escalate') return 'ostatnia próba nie eskaluje';
      if (c.decideVerdict(null, 1, 3).next !== 'silent') return 'brak wyniku nie jest odróżniony od NO_GO';
      return null;
    },
  },

  // ── GO z niezweryfikowanym zakresem nie jest czystym GO (marketing-hub TS-MH-010,
  // testing:l1-l2: GO mimo 11 czerwonych testów, weryfikator wyczerpał budżet tur) ────
  {
    name: 'verdict-go-with-unverified-scope-is-not-clean-go',
    run() {
      const retry = c.decideVerdict({ verdict: 'GO', unverified_scope: ['a.spec.ts', 'b.spec.ts'] }, 1, 3);
      // ORC-074: GO+unverified_scope konsumuje próbę, ale przez 'reverify' (świeży budżet
      // TYLKO dla weryfikatora), nie 'fix' (który wraca do implementera na nic-do-naprawienia).
      if (retry.next !== 'reverify') return 'GO z unverified_scope powinien iść w reverify (nie fix, nie czysty GO)';
      if (!/a\.spec\.ts/.test(retry.reason) || !/b\.spec\.ts/.test(retry.reason)) return 'reason nie wymienia niezweryfikowanych ścieżek';
      const exhausted = c.decideVerdict({ verdict: 'GO', unverified_scope: ['a.spec.ts'] }, 3, 3);
      if (exhausted.next !== 'escalate') return 'GO z unverified_scope po wyczerpaniu prób powinien eskalować, nie przejść czysto';
      const clean = c.decideVerdict({ verdict: 'GO', unverified_scope: [] }, 1, 3);
      if (clean.next !== 'go') return 'pusta tablica unverified_scope nie powinna blokować czystego GO';
      return null;
    },
  },

  // ── ORC-070: unverified_scope, który leży wyłącznie w dirs INNEJ warstwy tego samego
  // przebiegu, nie jest luką TEJ warstwy (grant-flow TS-RATE-003, domain:domain: 2/3 pozycji
  // to domain/repositories/ i error-mapper wiring, należące do application/
  // infrastructure-persistence — diagnostyka po fakcie potwierdziła tę warstwę za kompletną) ──
  {
    name: 'verdict-unverified-scope-filters-other-layers-own-scope',
    run() {
      const allLayers = ARGS.layers;
      // pozycja jednoznacznie należąca do warstwy domain — odfiltrowana, GO przechodzi czysto
      const foreign = c.decideVerdict(
        { verdict: 'GO', unverified_scope: ['src/domain/aggregate.ts'] }, 1, 3, L.infrastructure, allLayers,
      );
      if (foreign.next !== 'go') return 'pozycja z dirs innej warstwy powinna zostać odfiltrowana (GO czysty)';
      // pozycja spoza dirs KAŻDEJ warstwy — nieznana, liczona konserwatywnie jako realna luka
      // (ORC-074: GO+unverified_scope idzie w 'reverify', nie 'fix' — patrz test dedykowany)
      const unknown = c.decideVerdict(
        { verdict: 'GO', unverified_scope: ['src/other/random.ts'] }, 1, 3, L.infrastructure, allLayers,
      );
      if (unknown.next !== 'reverify') return 'ścieżka nieprzypisana do żadnej warstwy powinna nadal blokować czysty GO';
      // wolny tekst bez separatora ścieżki — bez zmian, liczony konserwatywnie
      const freeform = c.decideVerdict(
        { verdict: 'GO', unverified_scope: ['pełny re-walk reguł'] }, 1, 3, L.infrastructure, allLayers,
      );
      if (freeform.next !== 'reverify') return 'wolny tekst bez ścieżki nie powinien być cicho odfiltrowany';
      // mieszanka: jedna cudza, jedna własna — własna wystarcza, by zablokować czysty GO
      const mixed = c.decideVerdict(
        { verdict: 'GO', unverified_scope: ['src/domain/aggregate.ts', 'src/infrastructure/repo.ts'] }, 1, 3, L.infrastructure, allLayers,
      );
      if (mixed.next !== 'reverify' || !/src\/infrastructure\/repo\.ts/.test(mixed.reason) || /src\/domain\/aggregate\.ts/.test(mixed.reason)) {
        return 'mieszanka cudza+własna: reason powinien wymieniać tylko własną pozycję';
      }
      // bez `layer` (stare wywołanie) — brak filtra, zachowanie sprzed ORC-070
      const noLayer = c.decideVerdict({ verdict: 'GO', unverified_scope: ['src/domain/aggregate.ts'] }, 1, 3);
      if (noLayer.next !== 'reverify') return 'wywołanie bez layer powinno zachować stare zachowanie (brak filtra)';
      return null;
    },
  },

  // ── ORC-071: weryfikator pisze PROZĄ zamiast czystej ścieżki (juz-ide-api-1 TS-SEC-112,
  // infrastructure:shared-infra: "guards unit files (reputation-threshold.guard.ts, ...) —
  // poza zakresem tej jednostki (shared-infra)" — gołe nazwy plików w nawiasie nie dopasowują
  // się do dirs innej warstwy, więc filtr ścieżkowy ORC-070 sam nie wystarczał) ──────────────
  {
    name: 'verdict-unverified-scope-self-admission',
    run() {
      const allLayers = ARGS.layers;
      const prose = c.decideVerdict(
        { verdict: 'GO', unverified_scope: [
          'guards unit files (reputation-threshold.guard.ts, residence-verification.guard.ts) — poza zakresem tej jednostki (shared-infra)',
        ] }, 1, 3, L.infrastructure, allLayers,
      );
      if (prose.next !== 'go') return 'samo-przyznanie "poza zakresem" w prozie powinno odfiltrować pozycję (GO czysty)';
      const proseEn = c.decideVerdict(
        { verdict: 'GO', unverified_scope: ['helper.ts is out of scope for this unit'] }, 1, 3, L.infrastructure, allLayers,
      );
      if (proseEn.next !== 'go') return 'wariant angielski "out of scope" powinien też zostać odfiltrowany';
      // grant-flow TS-RATE-003, infrastructure:infrastructure-persistence (3. wystąpienie) —
      // "owned by domain unit", nie tylko "owned by another/a different"
      const ownedByNamed = c.decideVerdict(
        { verdict: 'GO', unverified_scope: ['VO files owned by domain unit'] }, 1, 3, L.infrastructure, allLayers,
      );
      if (ownedByNamed.next !== 'go') return '"owned by <nazwa> unit" powinno też zostać odfiltrowane';
      // wolny tekst BEZ samo-przyznania nadal blokuje — nie odfiltrowujemy na wyrost
      // (ORC-074: GO+unverified_scope idzie w 'reverify', nie 'fix')
      const stillBlocks = c.decideVerdict(
        { verdict: 'GO', unverified_scope: ['nie zdążyłem sprawdzić helper.ts'] }, 1, 3, L.infrastructure, allLayers,
      );
      if (stillBlocks.next !== 'reverify') return 'tekst bez frazy "poza zakresem" nie powinien być odfiltrowany';
      return null;
    },
  },

  // ── ORC-076: final gate (jednorazowy, bez retry — NIE woła decideVerdict()) dostaje ten sam
  // filtr self-admission co warstwy, zamiast osobnej, dużo bardziej naiwnej kopii reguły
  // (juz-ide-mobile-app DESIGN-SYSTEM-009: 7 plików niezmienionych sprawdzonych grepem + 8
  // plików testowych celowo pominiętych jako niewysyłane w release — GO z self-admission
  // wymuszał NO_GO na jednorazowej bramce, bez możliwości naprawy) ──────────────────────────
  {
    name: 'final-gate-unverified-scope-self-admission',
    run() {
      const filtered = c.filterSelfAdmittedOutOfScope([
        '7 plików niezmienionych sprawdzonych tylko grepem — poza zakresem tej bramki',
        'test/canvas_d_test.dart is out of scope for this release binary',
        'src/real/gap.ts',
      ]);
      if (filtered.length !== 1 || filtered[0] !== 'src/real/gap.ts') {
        return 'filterSelfAdmittedOutOfScope nie odfiltrował self-admission albo usunął realną lukę: ' + JSON.stringify(filtered);
      }
      return null;
    },
  },

  // ── ORC-079: plik analizy/task tego przebiegu wymieniony w unverified_scope BEZ frazy
  // self-admission (ai-os-bot BOT-005a-tests, 2026-09-29: "plik analizy" nie zawierał żadnej
  // frazy z SELF_ADMITS_OUT_OF_SCOPE, więc ORC-076 go nie złapał) — filtr po ścieżce, nie prozie ─
  {
    name: 'final-gate-filters-own-task-artifacts-by-path',
    run() {
      const task = { analysisFile: 'project-orchestration/analysis/TS-FIX-001.analysis.md', taskFile: 'project-orchestration/tasks/TS-FIX-001.md' };
      const filtered = c.filterOwnTaskArtifacts([
        'project-orchestration/analysis/TS-FIX-001.analysis.md — sam plik analizy',
        'plik taska: project-orchestration/tasks/TS-FIX-001.md',
        'src/real/gap.ts',
      ], task);
      if (filtered.length !== 1 || filtered[0] !== 'src/real/gap.ts') {
        return 'filterOwnTaskArtifacts nie odfiltrował pliku analizy/taska albo usunął realną lukę: ' + JSON.stringify(filtered);
      }
      // task bez analysisFile/taskFile (pola null) nie powinien wywalić się ani nic zjeść
      const noTask = c.filterOwnTaskArtifacts(['src/real/gap.ts'], { analysisFile: null, taskFile: null });
      if (noTask.length !== 1) return 'task bez analysisFile/taskFile nie powinien zmieniać listy';
      return null;
    },
  },

  // ── ORC-080: weryfikator (LLM) nie trzyma się jawnej decyzji człowieka w decisions[]
  // (ai-os-bot BOT-005a-tests, 2026-09-29: D7 jawnie adjudykowało pozycję, final gate i tak
  // zgłosił ją jako unverified) — filtr mechaniczny po id decyzji, nie ufanie że LLM
  // "zastosował" tekst promptu (ta sama lekcja co ORC-071) ────────────────────────────────
  {
    name: 'final-gate-filters-items-adjudicated-by-decision-id',
    run() {
      const decisions = [{ id: 'D7', topic: 'zakres testów dat', choice: 'poza zakresem tej bramki' }];
      const filtered = c.filterAdjudicatedByDecision([
        'D7: treść testów dat pominięta zgodnie z decyzją',
        'zobacz D7 dla uzasadnienia',
        'src/real/gap.ts',
      ], decisions);
      if (filtered.length !== 1 || filtered[0] !== 'src/real/gap.ts') {
        return 'filterAdjudicatedByDecision nie odfiltrował pozycji z id decyzji albo usunął realną lukę: ' + JSON.stringify(filtered);
      }
      // "D71" nie powinno dopasować "D7" (granica słowa, nie samo startsWith)
      const noFalseMatch = c.filterAdjudicatedByDecision(['plik D71-legacy.ts do przeglądu'], decisions);
      if (noFalseMatch.length !== 1) return 'filterAdjudicatedByDecision dopasował "D71" do id "D7" (fałszywe trafienie)';
      const noDecisions = c.filterAdjudicatedByDecision(['src/real/gap.ts'], []);
      if (noDecisions.length !== 1) return 'brak decisions[] nie powinien zmieniać listy';
      return null;
    },
  },

  // ── ORC-082: typecheck czerwony tylko w późniejszych warstwach jest odroczony ──────────
  {
    name: 'typecheck-red-only-in-later-layers-is-deferred',
    run() {
      const layers = [{ id: 'domain', dirs: ['domain/'] }, { id: 'application', dirs: ['application/'] }, { id: 'infrastructure', dirs: ['infrastructure/'] }, { id: 'testing', dirs: ['__tests__/'] }];
      const red = (tail) => ({ typecheck: 'fail', tests: 'skipped', tail });
      const infra = "src/contexts/x/infrastructure/repo.ts(12,3): error TS2420: Class incorrectly implements interface.";
      const own = "src/contexts/x/domain/agg.ts(5,1): error TS2322: Type mismatch.";
      const app = "src/contexts/x/application/h.ts(9,2): error TS2554: Expected 10 arguments.";
      if (!c.typecheckRedIsLaterLayers(red(infra), layers[0], layers)) return 'czerwień tylko w infrastructure nie została odroczona dla domain';
      if (!c.typecheckRedIsLaterLayers(red(app + '\n' + infra), layers[0], layers)) return 'czerwień w application+infrastructure nie została odroczona dla domain';
      if (c.typecheckRedIsLaterLayers(red(own + '\n' + infra), layers[0], layers)) return 'błąd we WŁASNYM zakresie został odroczony';
      if (c.typecheckRedIsLaterLayers(red(app), layers[2], layers)) return 'błąd w WCZEŚNIEJSZEJ warstwie został odroczony';
      if (c.typecheckRedIsLaterLayers(red(infra), layers[3], layers)) return 'ostatnia warstwa nie może odraczać';
      if (c.typecheckRedIsLaterLayers(red(infra + '\nerror TS18003: No inputs were found in config file'), layers[0], layers)) return 'błąd bez ścieżki został odroczony';
      if (c.typecheckRedIsLaterLayers(red('coś nieparsowalnego'), layers[0], layers)) return 'nieparsowalny ogon został odroczony';
      if (c.typecheckRedIsLaterLayers({ typecheck: 'fail', tests: 'fail', tail: infra }, layers[0], layers)) return 'czerwone testy nie mogą być odroczone';
      // uzupełnienie ORC-082: sparafrazowany `tail` + surowe `tsErrors` → odroczone
      const paraphrase = { typecheck: 'fail', tests: 'skipped', tail: 'Missing method foo in infrastructure implementation', tsErrors: infra };
      if (!c.typecheckRedIsLaterLayers(paraphrase, layers[0], layers)) return 'surowe tsErrors nie zostały użyte mimo sparafrazowanego tail';
      if (c.typecheckRedIsLaterLayers({ typecheck: 'fail', tests: 'skipped', tail: 'Missing method foo in infrastructure implementation' }, layers[0], layers)) return 'sparafrazowany tail bez tsErrors został odroczony';
      return null;
    },
  },
  // 2026-12-03 (juz-ide-api-1 TS-NOTIFY-BETA-TYPES-001): `tsErrors` z parafrazą, a pełna lista błędów w `tail`
  {
    name: 'typecheck-deferral-reads-tail-when-ts-errors-is-a-paraphrase',
    run() {
      const layers = [{ id: 'application', dirs: ['application/'] }, { id: 'infrastructure', dirs: ['infrastructure/'] }];
      const lines = [1, 2, 3, 4, 5, 6].map((i) => `src/contexts/x/infrastructure/r${i}.ts(1,1): error TS2554: Expected ${i} arguments.`).join('\n');
      const base = { typecheck: 'fail', tests: 'skipped', tail: lines, typecheckErrors: 6 };
      if (!c.typecheckRedIsLaterLayers({ ...base, tsErrors: 'sześć błędów w push-notifications, error: wszystkie w infrastrukturze' }, layers[0], layers)) return 'parafraza w tsErrors zablokowała odroczenie mimo kompletnej listy w tail';
      if (c.typecheckDeferralMismatch({ ...base, tsErrors: 'parafraza error: x' })) return 'diagnostyka zgłasza rozjazd mimo kompletnej listy w tail';
      if (c.typecheckRedIsLaterLayers({ ...base, typecheckErrors: 9, tsErrors: 'parafraza error: x' }, layers[0], layers)) return 'tail z inną liczbą błędów niż zgłosiła sonda został użyty do odroczenia';
      if (c.typecheckRedIsLaterLayers({ ...base, tsErrors: 'parafraza error: x', tail: 'Missing method in infrastructure' }, layers[0], layers)) return 'sparafrazowany tail został użyty do odroczenia';
      const raw = 'src/contexts/x/application/own.ts(2,2): error TS2322: Type mismatch.';
      if (c.typecheckRedIsLaterLayers({ ...base, tsErrors: raw + ' error: x', tail: raw + '\n' + lines, typecheckErrors: 7 }, layers[0], layers)) return 'błąd we własnym zakresie został odroczony przez tail';
      return null;
    },
  },
  // 2026-12-03 (juz-ide-api-5 TS-GDPR-SP-PROFILE-CONTENT-ERASURE-001): spec wymieniony z nazwy w zakresie warstwy kodu
  {
    name: 'typecheck-deferral-hands-a-spec-to-the-later-testing-layer-that-covers-it',
    run() {
      const spec = 'src/contexts/x/application/sp/event-handlers/__tests__/cascade.handler.spec.ts';
      const code = 'src/contexts/x/application/sp/event-handlers/cascade.handler.ts';
      const layers = [
        { id: 'application', dirs: ['src/contexts/x/application/sp/event-handlers/cascade.handler.ts', spec] },
        { id: 'infrastructure', dirs: ['infrastructure/'] },
        { id: 'testing', tests: true, dirs: ['src/contexts/x/application/sp/event-handlers/__tests__/'] },
      ];
      const red = (...files) => ({ typecheck: 'fail', tests: 'skipped', tail: files.map((f) => `${f}(42,15): error TS2554: Expected 3 arguments, but got 2.`).join('\n') });
      if (!c.typecheckRedIsLaterLayers(red(spec), layers[0], layers)) return 'spec pokryty przez późniejszą warstwę testową nie został odroczony mimo wpisu w zakresie warstwy kodu';
      if (c.typecheckRedIsLaterLayers(red(spec, code), layers[0], layers)) return 'błąd w kodzie warstwy został odroczony razem ze specem';
      if (c.typecheckRedIsLaterLayers(red(spec), layers[2], layers)) return 'sama warstwa testowa nie może odraczać własnego specu';
      const noTesting = layers.slice(0, 2);
      if (c.typecheckRedIsLaterLayers(red(spec), noTesting[0], noTesting)) return 'bez późniejszej warstwy testowej spec został odroczony';
      const uncovered = [layers[0], layers[1], { id: 'testing', tests: true, dirs: ['src/other/__tests__/'] }];
      if (c.typecheckRedIsLaterLayers(red(spec), uncovered[0], uncovered)) return 'spec spoza zakresu warstwy testowej został odroczony';
      return null;
    },
  },
  {
    name: 'budget-hit-reads-unfinished-list-and-budget-category-only',
    run() {
      const h = c.budgetHitOf({ changed_files: ['a'], summary: 's', unfinished: [' b.ts ', '', 'c.ts'], deviation_note: { category: 'budget', text: 'x' } });
      if (h.unfinished.join(',') !== 'b.ts,c.ts' || h.noted !== true) return 'budgetHitOf nie odczytał listy i kategorii: ' + JSON.stringify(h);
      const n = c.budgetHitOf({ changed_files: ['a'], summary: 's', deviation_note: { category: 'scope', text: 'x' } });
      if (n.unfinished.length || n.noted) return 'notatka innej kategorii została uznana za wyczerpany budżet';
      if (c.budgetHitOf(null).noted || c.budgetHitOf({}).unfinished.length) return 'brak wyniku albo pustego wyniku daje sygnał budżetu';
      if (!/b\.ts/.test(c.unfinishedFixText(['b.ts']))) return 'tekst poprawki nie niesie listy plików';
      if (c.budgetVerifierNote({ unfinished: [], noted: false }) !== '') return 'dopisek weryfikatora bez sygnału budżetu nie jest pusty';
      return null;
    },
  },
  {
    name: 'probe-prompt-requests-verbatim-ts-errors',
    run() {
      const p = c.buildProbePrompt(ARGS, { id: 'domain', dirs: ['domain/'], checks: ['typecheck'] });
      if (!/tsErrors/.test(p) || !/error TS\[0-9\]\+/.test(p)) return 'prompt sondy nie żąda surowych linii błędów TS w tsErrors';
      if (!/DOSŁOWNIE/.test(p)) return 'brak żądania dosłowności';
      return null;
    },
  },

  // ── ORC-083: cause code vs machine ─────────────────────────────────────────────────────
  {
    name: 'decide-verdict-tags-cause-code-vs-machine',
    run() {
      const exhausted = c.decideVerdict({ verdict: 'NO_GO', violations: ['x'] }, 3, 3);
      if (exhausted.next !== 'escalate' || exhausted.cause !== 'code') return 'wyczerpane NO_GO powinno mieć cause=code: ' + JSON.stringify(exhausted);
      const unver = c.decideVerdict({ verdict: 'GO', unverified_scope: ['src/a/b.ts'] }, 3, 3);
      if (unver.next !== 'escalate' || unver.cause !== 'machine') return 'GO z unverified_scope po próbach powinno mieć cause=machine: ' + JSON.stringify(unver);
      const silent = c.decideVerdict(null, 1, 3);
      if (silent.next !== 'silent' || silent.cause !== 'machine') return 'brak wyniku powinien mieć cause=machine: ' + JSON.stringify(silent);
      return null;
    },
  },

  // ── ORC-084: GO_WITH_GAPS ──────────────────────────────────────────────────────────────
  {
    name: 'layer-gaps-acceptable-requires-green-probe-and-zero-violations',
    run() {
      const layer = { id: 'web', dirs: ['apps/web/'] };
      const go = { verdict: 'GO', unverified_scope: ['apps/web/src/AuthGate.tsx'] };
      const dec = c.decideVerdict(go, 3, 3, layer, [layer]);
      if (dec.next !== 'escalate' || !dec.gaps || dec.gaps[0] !== 'apps/web/src/AuthGate.tsx') return 'decideVerdict nie zwrócił gaps: ' + JSON.stringify(dec);
      const green = { typecheck: 'pass', tests: 'skipped' };
      if (c.layerGapsAcceptable(dec, go, { typecheck: 'skipped', tests: 'skipped' })) return 'ślepa sonda (wszystko skipped) nie może przejść jako GO_WITH_GAPS (ORC-085)';
      if (!c.layerGapsAcceptable(dec, go, green)) return 'zielona sonda + zero naruszeń powinno przejść jako GO_WITH_GAPS';
      if (c.layerGapsAcceptable(dec, go, { typecheck: 'fail', tests: 'pass' })) return 'czerwony typecheck nie może przejść';
      if (c.layerGapsAcceptable(dec, go, { typecheck: 'pass', tests: 'fail' })) return 'czerwone testy nie mogą przejść';
      if (c.layerGapsAcceptable(dec, go, null)) return 'brak wyniku sondy nie może przejść';
      if (c.layerGapsAcceptable(dec, { verdict: 'GO', violations: ['x'], unverified_scope: ['a/b.ts'] }, green)) return 'naruszenia blokują GO_WITH_GAPS';
      if (c.haltsRun('GO_WITH_GAPS')) return 'GO_WITH_GAPS zatrzymuje przebieg';
      return null;
    },
  },
  // ── ORC-098b: dirs będące plikami i remisy późniejszych warstw ─────────────────────────
  {
    name: 'owner-layer-file-dirs-win-over-directories',
    run() {
      const flat = { id: 'flat', dirs: ['src/'] };
      const unit = { id: 'unit', dirs: ['src/'], scope: { dirs: ['src/wikiIndexer.ts'] } };
      const owner = c.ownerLayerOf('src/wikiIndexer.ts', [flat, unit]);
      if (!owner || owner.id !== 'unit') return 'plik w scope.dirs jednostki powinien wygrać z katalogiem src/: ' + JSON.stringify(owner && owner.id);
      const rel = c.ownerLayerOf('src/wikiIndexer.ts', [flat, { id: 'u', dirs: [], scope: { dirs: ['apps/api/src/wikiIndexer.ts'] } }]);
      if (!rel || rel.id !== 'u') return 'ścieżka względna pakietu z tsc powinna trafić we wpis-plik z prefiksem monorepo';
      if (c.ownerLayerOf('src/other.ts', [{ id: 'x', dirs: [], scope: { dirs: ['src/wikiIndexer.ts'] } }])) return 'inny plik nie może dopasować się do wpisu-pliku';
      return null;
    },
  },
  {
    name: 'typecheck-red-deferred-when-tie-is-only-later-layers',
    run() {
      const cur = { id: 'u4', dirs: ['src/a/'] };
      const u5a = { id: 'u5a', dirs: ['src/wikiIndexer.ts'] };
      const u5b = { id: 'u5b', dirs: ['src/wikiIndexer.ts'] };
      const layers = [cur, u5a, u5b];
      const red = (p) => ({ typecheck: 'fail', tests: 'pass', lint: 'pass', tsErrors: p + "(3,1): error TS2322: x" });
      if (!c.typecheckRedIsLaterLayers(red('src/wikiIndexer.ts'), cur, layers)) return 'remis samych późniejszych warstw powinien odraczać czerwień';
      const withCur = [{ id: 'u4', dirs: ['src/wikiIndexer.ts'] }, u5a, u5b];
      if (c.typecheckRedIsLaterLayers(red('src/wikiIndexer.ts'), withCur[0], withCur)) return 'remis z udziałem bieżącej warstwy nie może odraczać';
      return null;
    },
  },
  // ── ORC-101: drobne poprawki z analizy bez właściciela warstwy ──────────────────────────
  {
    name: 'orphan-minor-fixes-are-those-outside-every-layer-scope',
    run() {
      const layers = [{ id: 'domain', dirs: ['src/domain/'] }, { id: 'infra', dirs: ['src/infrastructure/'] }];
      const fixes = [
        'src/domain/order.ts — nit — zmień nazwę',
        'docs/architecture/architecture.md — opis — dopisz pin',
        'project-orchestration/KANBAN.md — wpis — dodaj TS-X-1',
        '`CLAUDE.md` — data — odśwież',
        'ogólna uwaga bez ścieżki',
        'plik ze spacją.md w nazwie — x — y',
      ];
      const orphans = c.orphanMinorFixes(fixes, layers);
      const want = ['docs/architecture/architecture.md — opis — dopisz pin', 'project-orchestration/KANBAN.md — wpis — dodaj TS-X-1', '`CLAUDE.md` — data — odśwież'];
      if (JSON.stringify(orphans) !== JSON.stringify(want)) return 'sieroty: ' + JSON.stringify(orphans);
      if (c.orphanMinorFixes(fixes, [{ id: 'all', dirs: [] }]).length) return 'bez warstw z dirs nie ma jak wskazać sierot (zachowanie sprzed zmiany)';
      if (c.orphanMinorFixes(undefined, layers).length) return 'brak minor_fixes = brak sierot';
      return null;
    },
  },
  // ── ORC-103: odcisk drzewa po rundzie naprawczej, niestabilne testy, właściciel czerwieni ────
  {
    name: 'fix-claim-without-tree-change-is-detected-only-when-both-fingerprints-known',
    run() {
      const fp = 'a'.repeat(40);
      if (!c.fixLeftTreeUnchanged(fp, fp)) return 'identyczne odciski = drzewo bez zmian';
      if (c.fixLeftTreeUnchanged(fp, 'b'.repeat(40))) return 'różne odciski = zmiana';
      if (c.fixLeftTreeUnchanged(null, fp) || c.fixLeftTreeUnchanged(fp, null) || c.fixLeftTreeUnchanged(null, null)) return 'brak odpowiedzi sondy to „nie wiadomo", nie „bez zmian"';
      if (!/git diff --name-only -z abc123;.*sha1sum.*git status --porcelain/.test(c.treeFingerprintCmd('abc123'))) return 'komenda odcisku: ' + c.treeFingerprintCmd('abc123');
      if (!/git diff --name-only -z HEAD;/.test(c.treeFingerprintCmd(undefined))) return 'bez bazy odcisk względem HEAD';
      return null;
    },
  },
  {
    name: 'tests-flaky-under-load-needs-isolated-rerun-and-complete-file-list',
    run() {
      const base = { typecheck: 'pass', tests: 'fail', lint: 'pass', testFailFiles: ' FAIL  src/shared/a.test.ts > x\n FAIL  src/shared/b.test.ts > y', testFilesFailed: 2, testsRerunPassed: true };
      if (!c.testsFlakyUnderLoad(base)) return 'komplet plików + zielony ponowny bieg = niestabilne';
      if (c.testsFlakyUnderLoad(Object.assign({}, base, { testsRerunPassed: false }))) return 'ponowny bieg czerwony = prawdziwa czerwień';
      if (c.testsFlakyUnderLoad(Object.assign({}, base, { testsRerunPassed: undefined }))) return 'brak ponownego biegu = bez łagodzenia';
      if (c.testsFlakyUnderLoad(Object.assign({}, base, { testFilesFailed: 3 }))) return 'niepełna lista plików = nie wiadomo, co jeszcze padło';
      if (c.testsFlakyUnderLoad(Object.assign({}, base, { typecheck: 'fail' }))) return 'czerwony typecheck nie jest „niestabilnym testem"';
      if (c.testsFlakyUnderLoad(Object.assign({}, base, { tests: 'pass' }))) return 'zielone testy nie wymagają łagodzenia';
      return null;
    },
  },
  {
    name: 'blocked-by-prior-names-earlier-owner-layer-and-layers-done-hint',
    run() {
      const layers = [{ id: 'implementation', dirs: ['src/'] }, { id: 'testing', dirs: ['src/__tests__/'] }];
      const probe = { typecheck: 'pass', tests: 'fail', testFailFiles: ' FAIL  src/mcp/guards.test.ts > x', testFilesFailed: 1 };
      const owners = c.earlierRedOwners(probe, layers[1], layers);
      if (JSON.stringify(owners) !== JSON.stringify(['implementation'])) return 'właściciel: ' + JSON.stringify(owners);
      const b = c.blockedByPrior(layers[1], 'czerwono', 'nic do zrobienia', owners);
      if (!b || b.status !== 'BLOCKED_BY_PRIOR' || !/implementation/.test(b.reason) || !/layers_done/.test(b.reason)) return 'komunikat: ' + (b && b.reason);
      const plain = c.blockedByPrior(layers[1], 'czerwono', 'nic do zrobienia', []);
      if (/layers_done/.test(plain.reason)) return 'bez wcześniejszego właściciela nie ma podpowiedzi o layers_done';
      if (c.blockedByPrior(layers[1], null, 'x', owners) !== null) return 'zielona sonda = brak blokady';
      return null;
    },
  },
  {
    name: 'earlier-red-owners-ignores-own-and-later-layers',
    run() {
      const layers = [{ id: 'domain', dirs: ['src/domain/'] }, { id: 'infra', dirs: ['src/infra/'] }, { id: 'testing', dirs: ['src/__tests__/'] }];
      const own = { tests: 'fail', testFailFiles: ' FAIL  src/infra/x.test.ts', testFilesFailed: 1 };
      if (c.earlierRedOwners(own, layers[1], layers).length) return 'własny plik nie jest cudzym właścicielem';
      const later = { tests: 'fail', testFailFiles: ' FAIL  src/__tests__/x.test.ts', testFilesFailed: 1 };
      if (c.earlierRedOwners(later, layers[1], layers).length) return 'późniejsza warstwa nie jest wcześniejszym właścicielem';
      if (c.earlierRedOwners(null, layers[2], layers).length) return 'brak sondy = brak właściciela';
      const ts = { typecheck: 'fail', tsErrors: 'src/domain/o.ts(3,1): error TS2322: x' };
      if (JSON.stringify(c.earlierRedOwners(ts, layers[2], layers)) !== JSON.stringify(['domain'])) return 'błąd TS w domain';
      return null;
    },
  },
  {
    name: 'noop-claim-with-layer-work-already-in-tree-goes-to-verify-existing',
    run() {
      const layer = { id: 'application:center-resolution', dirs: ['src/app/center/'] };
      const tree = ['src/app/center/a.ts', 'src/app/center/b.ts', 'src/app/other/c.ts'];
      const got = c.noopExistingWork(layer, tree, [], []);
      if (JSON.stringify(got) !== JSON.stringify(['src/app/center/a.ts', 'src/app/center/b.ts'])) return 'pliki warstwy: ' + JSON.stringify(got);
      if (c.noopExistingWork(layer, tree, ['src/app/center/a.ts'], []).length !== 1) return 'brudny przed startem nie jest pracą warstwy';
      if (c.noopExistingWork(layer, tree, [], ['src/app/center/a.ts', 'src/app/center/b.ts']).length) return 'plik zamkniętej warstwy nie jest pracą tej warstwy';
      if (c.noopExistingWork(layer, null, [], []).length) return 'brak sondy drzewa = prawdziwy no-op';
      return null;
    },
  },
  {
    name: 'probe-timeout-is-machine-failure-not-code-red',
    run() {
      const to = { typecheck: 'fail', tests: 'skipped', tail: 'Polecenie nie skończyło się w limicie 600 s (load 300)' };
      if (!c.probeTimedOut(to)) return 'fail bez linii kompilatora i z tekstem o limicie ma być timeoutem';
      const msg = c.probeCrashed(to);
      if (!msg || !/limicie czasu/.test(msg)) return 'po ponowieniu timeout ma dać komunikat awarii maszyny: ' + msg;
      if (c.probeTimedOut(Object.assign({}, to, { tsErrors: 'src/a.ts(3,1): error TS2322: x' }))) return 'błąd TS obok limitu to czerwień kodu';
      if (c.probeTimedOut({ typecheck: 'fail', tests: 'skipped', tail: 'src/a.ts(3,1): error TS2322: x\nnie skończyło się w limicie' })) return 'linia kompilatora w tail to czerwień kodu';
      if (c.probeTimedOut({ typecheck: 'pass', tests: 'fail', tail: 'Test timed out in 5000ms' })) return 'czerwone testy z „timed out" w nazwie nie są timeoutem sondy';
      if (c.probeTimedOut({ typecheck: 'pass', tests: 'pass', tail: 'timed out' })) return 'zielona sonda nie jest timeoutem';
      if (c.probeTimedOut(null)) return 'brak sondy = brak timeoutu';
      return null;
    },
  },
  {
    name: 'probe-crash-oom-is-machine-failure-not-code-red',
    run() {
      const oom = { typecheck: 'fail', tests: 'skipped', tail: 'EXIT:134\nFATAL ERROR: Reached heap limit Allocation failed - JavaScript heap out of memory' };
      const msg = c.probeCrashed(oom);
      if (!msg || !/NODE_OPTIONS/.test(msg)) return 'OOM bez błędów TS ma być awarią maszyny: ' + msg;
      if (c.probeCrashed(Object.assign({}, oom, { tsErrors: 'src/a.ts(3,1): error TS2322: x' }))) return 'błąd TS obok OOM to nadal czerwień kodu';
      if (c.probeCrashed({ typecheck: 'fail', tests: 'pass', tail: 'src/a.ts(3,1): error TS2322: x' })) return 'zwykła czerwień kodu nie jest awarią sondy';
      if (c.probeCrashed({ typecheck: 'pass', tests: 'pass', tail: 'EXIT:137' })) return 'zielona sonda nie jest awarią';
      if (c.probeCrashed(null)) return 'brak sondy = brak awarii';
      return null;
    },
  },
  // ── ORC-104: własność luki po specyficzności, sonda z korzenia repo ──────────────────────
  {
    name: 'unverified-test-files-owned-by-more-specific-layer-are-not-own-gap',
    run() {
      const obs = { id: 'infrastructure:obs-guardian', dirs: ['src/ctx/infrastructure/queues/', 'src/shared/infrastructure/queues/services/__tests__/'] };
      const repro = { id: 'testing:repro-test', dirs: ['src/ctx/infrastructure/queues/__tests__/'] };
      const all = [repro, obs];
      const cudze = 'src/ctx/infrastructure/queues/__tests__/processor.spec.ts';
      const wlasne = 'src/shared/infrastructure/queues/services/__tests__/fan-out.spec.ts';
      const d1 = c.decideVerdict({ verdict: 'GO', unverified_scope: [cudze] }, 1, 3, obs, all);
      if (d1.next !== 'go') return 'spec z dirs dłuższej jednostki testing to cudza robota: ' + JSON.stringify(d1);
      const d2 = c.decideVerdict({ verdict: 'GO', unverified_scope: [cudze, wlasne] }, 1, 3, obs, all);
      if (d2.next !== 'reverify' || d2.gaps.length !== 1 || d2.gaps[0] !== wlasne) return 'własny spec zostaje luką: ' + JSON.stringify(d2);
      const d3 = c.decideVerdict({ verdict: 'GO', unverified_scope: [cudze] }, 1, 3, repro, all);
      if (d3.next !== 'reverify') return 'właściciel nadal ma lukę: ' + JSON.stringify(d3);
      return null;
    },
  },
  {
    name: 'probe-command-anchors-to-repo-root-before-package-lookup',
    run() {
      const p = c.buildProbePrompt(ARGS, { id: 'infrastructure', dirs: ['src/infrastructure/'], checks: ['typecheck'] });
      const i = p.indexOf('git rev-parse --show-toplevel');
      if (i === -1) return 'brak kotwicy korzenia repo w poleceniu sondy';
      if (i > p.indexOf('_pkgdir()')) return 'kotwica musi poprzedzać wyszukiwanie package.json';
      return null;
    },
  },
  // ── ORC-106: padające pliki testów z prefiksem projektu vitest workspace (`FAIL  |api| x.spec.ts`)
  // nie były rozpoznawane (paths=0, więc ani odroczenie, ani rerun ORC-103), a stare logi
  // /tmp/check-<warstwa>-*.log z poprzednich przebiegów zawyżały listę (grant-flow TS-UI-006,
  // DEV-orc-103-testing: 18 ścieżek vs testFilesFailed=1) ──────────────────────────────────
  {
    name: 'test-fail-paths-handles-vitest-workspace-prefix',
    run() {
      const text = [
        ' FAIL  |api| src/a.spec.ts > suite > case',
        ' FAIL  src/b.spec.ts',
        '   FAIL |web| apps/web/c.test.tsx > x',
        ' FAIL  |api| src/a.spec.ts > suite > inny case',
      ].join('\n');
      const got = JSON.stringify(c.testFailPaths(text));
      const want = JSON.stringify(['src/a.spec.ts', 'src/b.spec.ts', 'apps/web/c.test.tsx']);
      if (got !== want) return 'oczekiwano ' + want + ', jest ' + got;
      return null;
    },
  },
  // ── ORC-107: typecheck i testy Pythona (mypy, pyright, pytest) w odroczeniu ORC-082/099 ──
  {
    name: 'typecheck-error-paths-parse-mypy-and-pyright',
    run() {
      const mypy = ['engine/dag_runner.py:12: error: Argument 1 has incompatible type  [arg-type]', 'engine/dag_runner.py:12: note: zobacz', 'engine/audit.py:7:3: error: Missing return  [return]', 'Found 2 errors in 2 files (checked 9 source files)'].join('\n');
      const r = c.typecheckErrorPaths(mypy);
      if (r.total !== 2 || JSON.stringify(r.paths) !== JSON.stringify(['engine/dag_runner.py', 'engine/audit.py'])) return 'mypy: ' + JSON.stringify(r);
      const pyright = '  /w/app/main.py:4:9 - error: "x" is not defined (reportUndefinedVariable)';
      const p = c.typecheckErrorPaths(pyright);
      if (p.total !== 1 || p.paths[0] !== '/w/app/main.py') return 'pyright: ' + JSON.stringify(p);
      const ts = c.typecheckErrorPaths('src/a.ts(1,2): error TS2322: x.');
      if (ts.total !== 1 || ts.paths[0] !== 'src/a.ts') return 'tsc przestał działać: ' + JSON.stringify(ts);
      return null;
    },
  },
  {
    name: 'typecheck-red-python-later-layer-is-deferred',
    run() {
      const layers = [{ id: 'audit', dirs: ['engine/audit/'] }, { id: 'runner', dirs: ['engine/dag_runner.py'] }, { id: 'testing', dirs: ['tests/'] }];
      const red = (tsErrors) => ({ typecheck: 'fail', tests: 'skipped', tsErrors });
      const later = 'engine/dag_runner.py:12: error: Argument 1 has incompatible type  [arg-type]';
      const own = 'engine/audit/decision.py:3: error: Missing return  [return]';
      if (!c.typecheckRedIsLaterLayers(red(later), layers[0], layers)) return 'mypy: błąd w pliku późniejszej warstwy nie został odroczony';
      if (c.typecheckRedIsLaterLayers(red(own + '\n' + later), layers[0], layers)) return 'mypy: błąd we własnym zakresie został odroczony';
      if (c.typecheckRedIsLaterLayers(red(later + '\nerror: Cannot find implementation or library stub'), layers[0], layers)) return 'mypy: błąd bez ścieżki został odroczony';
      return null;
    },
  },
  // ── ORC-112: jednostki tej samej warstwy remisują na grubym dirs — wygrywa zawężenie ──────────
  {
    name: 'unit-scope-breaks-tie-between-units-sharing-coarse-dirs',
    run() {
      const unit = (id, scopeDir) => ({ id: 'application:' + id, base: 'application', dirs: ['application/'], scope: { dirs: [scopeDir], reason: id } });
      const u1 = unit('pr1-auth-app', 'src/contexts/auth/application/commands/login/');
      const u2 = unit('pr4-geo-app', 'src/contexts/geo/application/commands/revoke/');
      const layers = [u1, u2];
      const red = (p) => ({ typecheck: 'fail', tests: 'skipped', tsErrors: p + '(3,5): error TS2339: x' });
      if (!c.typecheckRedIsLaterLayers(red('src/contexts/geo/application/commands/revoke/handler.ts'), u1, layers)) return 'błąd w zakresie późniejszej jednostki nie został odroczony';
      if (c.typecheckRedIsLaterLayers(red('src/contexts/auth/application/commands/login/handler.ts'), u1, layers)) return 'błąd we własnym zakresie został odroczony';
      if (c.typecheckRedIsLaterLayers(red('src/contexts/other/application/x.ts'), u1, layers)) return 'plik spoza zakresów jednostek został odroczony (remis ma zostać)';
      return null;
    },
  },
  // ── ORC-110: dart analyze / flutter analyze ───────────────────────────────────────────────────
  {
    name: 'typecheck-red-dart-analyzer-is-parsed-and-deferred',
    run() {
      const layers = [{ id: 'domain', dirs: ['lib/domain/'] }, { id: 'presentation', dirs: ['lib/presentation/'] }];
      const red = (tsErrors) => ({ typecheck: 'fail', tests: 'skipped', tsErrors });
      const later = "  error • The method 'x' isn't defined for the type 'Y' • lib/presentation/map/basemap.dart:42:7 • undefined_method";
      const own = "  error • Undefined name 'z' • lib/domain/geo.dart:3:5 • undefined_identifier";
      const warn = "warning • Unused import • lib/domain/old.dart:1:8 • unused_import\n   info • Prefer const • lib/domain/old.dart:9:3 • prefer_const_constructors";
      const r = c.typecheckErrorPaths(later + '\n' + warn);
      if (r.total !== 1 || JSON.stringify(r.paths) !== JSON.stringify(['lib/presentation/map/basemap.dart'])) return 'parsowanie: ' + JSON.stringify(r);
      if (!c.typecheckRedIsLaterLayers(red(later + '\n' + warn), layers[0], layers)) return 'dart: błąd w późniejszej warstwie nie został odroczony';
      if (c.typecheckRedIsLaterLayers(red(own + '\n' + later), layers[0], layers)) return 'dart: błąd we własnym zakresie został odroczony';
      return null;
    },
  },
  {
    name: 'pytest-failed-lines-are-deferred-by-test-count',
    run() {
      const text = ['FAILED tests/test_runner.py::test_a - AssertionError', 'FAILED tests/test_runner.py::test_b - KeyError', ' FAIL  src/x.spec.ts'].join('\n');
      const paths = c.testFailPaths(text);
      if (JSON.stringify(paths) !== JSON.stringify(['tests/test_runner.py', 'src/x.spec.ts'])) return 'ścieżki: ' + JSON.stringify(paths);
      const layers = [{ id: 'engine', dirs: ['engine/'] }, { id: 'testing', dirs: ['tests/'] }];
      const py = 'FAILED tests/test_runner.py::test_a - AssertionError\nFAILED tests/test_runner.py::test_b - KeyError';
      // pytest nie podaje liczby plików, tylko „N failed" (testów): liczymy linie FAILED
      if (!c.testsRedIsLaterLayers({ tests: 'fail', typecheck: 'pass', lint: 'pass', testFailFiles: py, testFilesFailed: 2 }, layers[0], layers)) return 'pytest: 2 padłe testy w późniejszej warstwie nie zostały odroczone';
      if (c.testsRedIsLaterLayers({ tests: 'fail', typecheck: 'pass', lint: 'pass', testFailFiles: py, testFilesFailed: 3 }, layers[0], layers)) return 'pytest: lista niepełna względem podsumowania została odroczona';
      return null;
    },
  },
  {
    name: 'probe-prompt-collects-mypy-lines-and-pytest-failed',
    run() {
      const p = c.buildProbePrompt(ARGS, { id: 'infrastructure', dirs: ['src/infrastructure/'], checks: ['typecheck', 'test'] });
      if (p.indexOf('[[:space:]])error:') === -1) return 'tsErrors nie zbiera linii mypy/pyright';
      if (!/FAIL\|FAILED/.test(p)) return 'testFailFiles nie zbiera linii FAILED pytesta';
      if (!/mypy/.test(p)) return 'mapowanie wyników nie zna mypy';
      if (p.indexOf('error[[:space:]]+•') === -1) return 'tsErrors nie zbiera linii dart/flutter analyze';
      return null;
    },
  },
  // ── ORC-108: zagnieżdżony __tests__ w katalogu warstwy — przy remisie segmentu wygrywa warstwa testowa ───────
  {
    name: 'owner-test-layer-wins-segment-tie-for-nested-tests-dir',
    run() {
      const layers = [{ id: 'infrastructure', dirs: ['infrastructure/'] }, { id: 'testing', dirs: ['__tests__/'], tests: true }];
      const o = c.ownerLayerOf('src/contexts/d/infrastructure/repos/__tests__/a.spec.ts', layers);
      if (!o || o.id !== 'testing') return 'spec w infrastructure/**/__tests__ powinien należeć do testing: ' + JSON.stringify(o && o.id);
      const i = c.ownerLayerOf('src/contexts/d/infrastructure/repos/a.repo.ts', layers);
      if (!i || i.id !== 'infrastructure') return 'plik poza __tests__ nadal powinien należeć do infrastructure';
      const rev = c.ownerLayerOf('src/contexts/d/__tests__/infrastructure/a.spec.ts', layers);
      if (!rev || rev.id !== 'testing') return 'plik pod __tests__ zawsze należy do warstwy testowej: ' + JSON.stringify(rev && rev.id);
      const noFlag = c.ownerLayerOf('src/contexts/d/infrastructure/__tests__/a.spec.ts', [layers[0], { id: 'testing', dirs: ['__tests__/'] }]);
      if (!noFlag || noFlag.id !== 'infrastructure') return 'bez tests:true zostaje dotychczasowa reguła długości: ' + JSON.stringify(noFlag && noFlag.id);
      return null;
    },
  },
  {
    name: 'probe-clears-stale-check-logs-before-running-checks',
    run() {
      const p = c.buildProbePrompt(ARGS, { id: 'infrastructure', dirs: ['src/infrastructure/'], checks: ['typecheck', 'lint'] });
      const rm = p.indexOf('rm -f /tmp/check-infrastructure-*.log');
      if (rm === -1) return 'brak czyszczenia starych logów /tmp/check-<warstwa>-*.log przed sprawdzeniami';
      const first = p.indexOf('> /tmp/check-infrastructure-1.log');
      if (first === -1 || rm > first) return 'czyszczenie logów musi poprzedzać pierwsze sprawdzenie';
      const none = c.buildProbePrompt(ARGS, { id: 'bare', dirs: ['src/x/'], checks: [] });
      if (none.includes('rm -f /tmp/check-bare-')) return 'warstwa bez checks nie powinna czyścić logów';
      return null;
    },
  },
  // ── ORC-105: poza repo git `cd "$(git rev-parse …)"` robi `cd ""`, które kończy się sukcesem,
  // więc `|| exit 1` nie zadziałało i sonda biegła w cwd (ai-os-bot BOT-030, DEV-orc-104) ─────
  {
    name: 'probe-root-anchor-fails-outside-git-repo',
    run() {
      const p = c.buildProbePrompt(ARGS, { id: 'infrastructure', dirs: ['src/infrastructure/'], checks: ['typecheck'] });
      if (/cd "\$\(git rev-parse --show-toplevel\)"/.test(p)) return 'cd "$(…)" połyka błąd rev-parse (cd "" = sukces)';
      if (!/_root=\$\(git rev-parse --show-toplevel\) \|\| exit 1\ncd "\$_root" \|\| exit 1/.test(p)) return 'kotwica musi przypisać korzeń z || exit 1, dopiero potem cd';
      return null;
    },
  },
  // ── ORC-100: te same luki po powtórnej weryfikacji nie palą kolejnych prób ───────────────
  {
    name: 'repeated-identical-gaps-settle-as-go-with-gaps-without-more-attempts',
    run() {
      const go = { verdict: 'GO', violations: [], unverified_scope: ['a/x.ts', 'a/y.ts'] };
      const dec = c.decideVerdict(go, 2, 3);
      if (dec.next !== 'reverify' || !Array.isArray(dec.gaps) || dec.gaps.length !== 2) return 'reverify powinien nieść gaps: ' + JSON.stringify(dec);
      const green = { typecheck: 'pass', tests: 'pass' };
      if (!c.repeatedGapsAcceptable(['a/y.ts', 'a/x.ts'], dec, go, green)) return 'ten sam zbiór luk (inna kolejność) + zielona sonda powinien zamknąć warstwę';
      if (c.repeatedGapsAcceptable(null, dec, go, green)) return 'pierwsza runda (brak poprzednich luk) nie może zamykać';
      if (c.repeatedGapsAcceptable(['a/x.ts'], dec, go, green)) return 'inny zbiór luk nie może zamykać';
      if (c.repeatedGapsAcceptable(['a/x.ts', 'a/z.ts'], dec, go, green)) return 'częściowo inny zbiór nie może zamykać';
      if (c.repeatedGapsAcceptable(['a/x.ts', 'a/y.ts'], dec, go, { typecheck: 'skipped', tests: 'skipped' })) return 'ślepa sonda nie jest dowodem';
      if (c.repeatedGapsAcceptable(['a/x.ts', 'a/y.ts'], dec, go, { typecheck: 'fail', tests: 'pass' })) return 'czerwona sonda blokuje';
      if (c.repeatedGapsAcceptable(['a/x.ts', 'a/y.ts'], dec, { verdict: 'GO', violations: ['v'] }, green)) return 'naruszenia blokują';
      return null;
    },
  },
  // ── ORC-099: odroczenie czerwonych testów do późniejszych warstw ────────────────────────
  {
    name: 'tests-red-deferred-only-when-all-failing-files-belong-to-later-layers',
    run() {
      const cur = { id: 'config', dirs: ['src/config/'] };
      const later = { id: 'registry', dirs: ['src/registry/'] };
      const layers = [cur, later];
      const mk = (files, n, extra) => Object.assign({
        typecheck: 'pass', tests: 'fail', lint: 'pass',
        testFailFiles: files.map((f) => ' FAIL  ' + f + ' > suite > case').join('\n'), testFilesFailed: n,
      }, extra || {});
      if (!c.testsRedIsLaterLayers(mk(['src/registry/a.test.ts', 'src/registry/b.test.ts'], 2), cur, layers)) return 'testy padające tylko w późniejszej warstwie powinny być odroczone';
      if (c.testsRedIsLaterLayers(mk(['src/registry/a.test.ts', 'src/config/c.test.ts'], 2), cur, layers)) return 'padający plik we WŁASNEJ warstwie blokuje odroczenie';
      if (c.testsRedIsLaterLayers(mk(['src/registry/a.test.ts'], 2), cur, layers)) return 'lista niepełna (1 z 2 plików) nie może odraczać';
      if (c.testsRedIsLaterLayers(mk(['src/registry/a.test.ts'], undefined), cur, layers)) return 'brak podsumowania runnera nie może odraczać';
      if (c.testsRedIsLaterLayers(mk(['src/registry/a.test.ts'], 1, { typecheck: 'fail' }), cur, layers)) return 'czerwony typecheck blokuje odroczenie testów';
      if (c.testsRedIsLaterLayers(mk(['src/registry/a.test.ts'], 1), later, layers)) return 'ostatnia warstwa nie może odraczać';
      if (c.testsRedIsLaterLayers(mk(['src/elsewhere/x.test.ts'], 1), cur, layers)) return 'plik bez właściciela nie może odraczać';
      return null;
    },
  },
  // ── ORC-098: bramka końcowa — GO z lukami zamiast NO_GO z samego unverified_scope ──────
  {
    name: 'final-gate-gaps-acceptable-needs-green-engine-probe-and-zero-violations',
    run() {
      const gate = { verdict: 'GO', violations: [] };
      const gaps = ['kopie u konsumentów'];
      const green = { typecheck: 'pass', tests: 'pass', lint: 'pass' };
      if (!c.finalGapsAcceptable(gate, gaps, green)) return 'zielona sonda + zero naruszeń + luki powinno przejść jako GO z lukami';
      if (c.finalGapsAcceptable(gate, gaps, null)) return 'brak wyniku sondy nie może obniżać NO_GO';
      if (c.finalGapsAcceptable(gate, gaps, { typecheck: 'skipped', tests: 'skipped' })) return 'ślepa sonda (wszystko skipped) nie jest dowodem';
      if (c.finalGapsAcceptable(gate, gaps, { typecheck: 'pass', tests: 'pass', lint: 'fail' })) return 'czerwony lint nie może przejść';
      if (c.finalGapsAcceptable(gate, gaps, { typecheck: 'pass', tests: 'fail' })) return 'czerwone testy nie mogą przejść';
      if (c.finalGapsAcceptable({ verdict: 'GO', violations: ['a.ts:1 — reguła — x'] }, gaps, green)) return 'własne naruszenia blokują obniżenie';
      if (c.finalGapsAcceptable({ verdict: 'NO_GO', violations: [] }, gaps, green)) return 'NO_GO bramki nie jest GO z lukami';
      if (c.finalGapsAcceptable(gate, [], green)) return 'bez luk nie ma czego obniżać (czyste GO idzie zwykłą ścieżką)';
      return null;
    },
  },
  {
    name: 'final-gate-prompt-passes-probe-facts-and-forbids-rerun',
    run() {
      const probe = { typecheck: 'pass', tests: 'pass', lint: 'pass' };
      const withProbe = c.buildFinalGatePrompt(ARGS, ['typecheck', 'test'], ['a.ts'], 'tree', [], probe);
      if (!/FAKTY Z SONDY/.test(withProbe) || !/checks\.typecheck: pass/.test(withProbe)) return 'prompt bramki nie niesie faktów z sondy';
      if (!/NIE uruchamiaj ich ponownie/.test(withProbe)) return 'brak zakazu ponownego uruchamiania checks';
      if (!/unverified_scope/.test(withProbe)) return 'brak wskazówki, że niesprawdzalne rzeczy idą do unverified_scope';
      const without = c.buildFinalGatePrompt(ARGS, ['typecheck', 'test'], ['a.ts'], 'tree', [], null);
      if (/FAKTY Z SONDY/.test(without) || !/Deterministyczne bramki do wykonania/.test(without)) return 'bez sondy zostaje stara instrukcja (uruchom sam)';
      return null;
    },
  },
  {
    // ORC-152: pierwszy przebieg bramki końcowej ma ten sam termin co ponowienie ORC-087 (werdykt po 70% limitu) i zakres tylko z listy zmian.
    name: 'final-gate-first-pass-verdict-by-70-percent-and-scoped-reads',
    run() {
      const p = c.buildFinalGatePrompt(ARGS, [], ['a.ts'], 'tree', [], null);
      const m = /TWARDY LIMIT: (\d+) wywołań[\s\S]*?NAJPÓŹNIEJ po (\d+) wywołaniach \(70% limitu\)/.exec(p);
      if (!m) return 'pierwszy przebieg bramki nie ma terminu werdyktu po 70% limitu';
      if (Number(m[2]) !== Math.floor(Number(m[1]) * 0.7)) return 'termin to nie 70% limitu: ' + m[2] + ' z ' + m[1];
      if (!/potem tylko wynik/.test(p) || !/unverified_scope/.test(p)) return 'brak „potem tylko wynik” i oddania reszty do unverified_scope';
      if (!/WYŁĄCZNIE pliki z listy zmian/.test(p) || !/bez Glob\/Grep po całym repo/.test(p)) return 'brak zakazu przeczesywania repo (zakres tylko z listy zmian)';
      if (!/bez generowania threat-modelu/.test(p)) return 'brak zakazu generowania threat-modelu w bramce';
      if (!/ZABLOKOWANA EDYCJA przez hook/.test(p) || !/`category: config`/.test(p) || !/NIE obchodź/.test(p)) return 'ORC-154: brak zakazu obchodzenia hooka config-protection i kategorii config w deviation_note';
      return null;
    },
  },
  {
    name: 'final-gate-absorbs-known-layer-gaps',
    run() {
      const known = [{ layer: 'web', items: ['apps/web/src/AuthGate.tsx'] }];
      const r = c.filterKnownLayerGaps(['apps/web/src/AuthGate.tsx', 'src/real/new-gap.ts'], known);
      if (r.kept.length !== 1 || r.kept[0] !== 'src/real/new-gap.ts') return 'nowa luka powinna zostać: ' + JSON.stringify(r);
      if (r.absorbed.length !== 1) return 'znana luka powinna być wchłonięta: ' + JSON.stringify(r);
      const none = c.filterKnownLayerGaps(['x/y.ts'], []);
      if (none.kept.length !== 1 || none.absorbed.length !== 0) return 'brak znanych luk nie zmienia listy';
      return null;
    },
  },

  // ── ORC-085: sonda, budżet ──────────────────────────────────────────────────────────────
  {
    name: 'probe-prompt-falls-back-from-suffixed-script-names',
    run() {
      const layer = { id: 'web', dirs: ['apps/web/'], checks: ['typecheck:web', 'test:web'] };
      const p = c.buildProbePrompt({ task: { id: 'T' } }, layer);
      if (!p.includes('_chk() {')) return 'brak funkcji _chk w prompcie sondy';
      // ORC-149: `test*` nie idzie przez `_chk` (npm run = cała suita), tylko przez tools/scoped-tests; typecheck dalej przez `_chk`
      if (!p.includes('_chk typecheck:web') || p.includes('_chk test:web')) return 'typecheck ma iść przez _chk, a test:web NIE (ORC-149)';
      if (!p.includes('"$sfx" = "$bn"')) return 'brak osłony: sufiks odcinany tylko gdy równa się nazwie katalogu pakietu (lint:check → lint niosłoby --fix)';
      if (p.includes('npm run typecheck:web)')) return 'stare bezpośrednie (cd && npm run <check>) nadal w prompcie';
      return null;
    },
  },
  {
    name: 'scaled-budget-grows-with-files-and-explicit-wins',
    run() {
      if (c.scaledBudget({}, 'verify', 5) !== 15) return 'mała jednostka powinna mieć 15';
      if (c.scaledBudget({}, 'verify', 37) !== 42) return '37 plików → 15+27=42, jest ' + c.scaledBudget({}, 'verify', 37);
      if (c.scaledBudget({}, 'verify', 500) !== 50) return 'cap 50';
      if (c.scaledBudget({ budgets: { verify: { max_tool_calls: 20 } } }, 'verify', 37) !== 20) return 'jawny budżet musi wygrać';
      return null;
    },
  },
  {
    // ORC-182: dane z telemetrii (23 z 1115 kroków `died`, p50 11, p90 41 wywołań) — domyślna wartość zostaje 40, rośnie tylko skalowanie
    name: 'impl-budget-default-stays-40-and-scales-two-calls-per-file-above-ten-to-cap-80',
    run() {
      if (c.DEFAULTS.implTurns !== 40) return 'DEFAULTS.implTurns zmieniono na ' + c.DEFAULTS.implTurns + ' — podnoszenie wartości dla wszystkich kroków wymaga pomiaru, nie tego zadania';
      const files = (n) => Array.from({ length: n }, (_, i) => 'src/x/f' + i + '.ts');
      const L = (n) => ({ id: 'application', dirs: ['src/application/'], scope: { dirs: files(n), reason: 't' } });
      const table = [[0, 40], [10, 40], [11, 42], [20, 60], [30, 80], [31, 80], [100, 80]];
      for (const [n, want] of table) {
        const got = c.implBudget({}, L(n), 0);
        if (got !== want) return n + ' plików w zakresie → ' + want + ', jest ' + got;
      }
      return null;
    },
  },
  {
    name: 'impl-budget-counts-named-files-only-and-prefers-the-measured-count-of-the-previous-attempt',
    run() {
      // katalogi nie mówią o liczbie plików: 50 katalogów to nadal 0 plików, nie 50
      const dirsOnly = { id: 'domain', dirs: Array.from({ length: 50 }, (_, i) => 'src/d' + i + '/') };
      if (c.scopeFileCount(dirsOnly) !== 0 || c.implBudget({}, dirsOnly, 0) !== 40) return 'katalogi liczone jako pliki';
      // przy zawężeniu liczy się `scope.dirs`, nie `dirs` warstwy
      const narrowed = { id: 'domain', dirs: ['src/a.ts', 'src/b.ts'], scope: { dirs: ['src/only.ts'], reason: 't' } };
      if (c.scopeFileCount(narrowed) !== 1) return 'zawężenie zignorowane: ' + c.scopeFileCount(narrowed);
      // pliki poprzedniej próby wygrywają, gdy jest ich więcej niż wymienionych w zakresie; mniejsza liczba nie obniża
      if (c.implBudget({}, dirsOnly, 25) !== 70) return '25 plików poprzedniej próby → 70, jest ' + c.implBudget({}, dirsOnly, 25);
      if (c.implBudget({}, narrowed, 3) !== 40) return 'mała poprzednia próba nie może zmienić budżetu';
      // jawny budżet z runtime.yml wygrywa, także nad sufitem i nad liczbą plików; max_turns jak max_tool_calls
      if (c.implBudget({ budgets: { implement: { max_tool_calls: 25 } } }, dirsOnly, 99) !== 25) return 'jawny max_tool_calls nie wygrał';
      if (c.implBudget({ budgets: { implement: { max_turns: 120 } } }, dirsOnly, 99) !== 120) return 'jawny max_turns ponad sufit nie wygrał';
      if (c.implBudget({ budgets: { implement: { max_tool_calls: 0 } } }, dirsOnly, 0) !== 40) return 'zero w budgets.implement ma być ignorowane jak dotąd (budgetFor)';
      return null;
    },
  },
  {
    name: 'impl-prompt-states-the-hard-limit-warns-at-80-percent-and-demands-a-partial-result',
    run() {
      const warn = (limit) => Math.floor(limit * 0.8);
      for (const limit of [40, 70, 80, 25]) {
        const p = c.buildImplPrompt(ARGS, L.infrastructure, 1, null, 0, null, limit);
        if (!p.includes('twardy limit ' + limit + ' wywołań narzędzi')) return 'brak twardego limitu ' + limit;
        if (!p.includes('Przy ' + warn(limit) + '. wywołaniu PRZESTAŃ zaczynać nowe pliki')) return 'brak progu ' + warn(limit) + ' dla limitu ' + limit;
      }
      const p = c.buildImplPrompt(ARGS, L.infrastructure, 1, null, 0, null, 40);
      for (const [re, what] of [[/BEZ wyniku/, 'skutek przekroczenia (krok bez wyniku)'], [/NATYCHMIAST oddaj wynik/, 'polecenie oddania wyniku'], [/`changed_files` tylko to, co faktycznie zapisałeś/, 'co wpisać w changed_files'], [/Nie uruchamiaj kompilacji ani testów w pętli/, 'zakaz pętli kompilacji (TS-MH-005)']]) {
        if (!re.test(p)) return 'prompt bez: ' + what;
      }
      // bez `turnsLimit` (poprawka po bramce, wywołania starszego kształtu) prompt liczy limit sam, z zakresu warstwy
      if (!c.buildImplPrompt(ARGS, L.infrastructure, 1, null, 0).includes('twardy limit 40 wywołań narzędzi')) return 'brak limitu domyślnego bez turnsLimit';
      return null;
    },
  },

  // ── ORC-086: weryfikator bez wyniku przy zielonej sondzie nie zatrzymuje ─────────────────
  {
    name: 'silent-verifier-gaps-require-green-probe-and-changed-files',
    run() {
      const green = { typecheck: 'pass', tests: 'skipped' };
      if (!c.silentVerifierGapsAcceptable(green, ['a/b.ts'])) return 'zielona sonda + zmiany powinny przejść jako GO_WITH_GAPS';
      if (c.silentVerifierGapsAcceptable(green, [])) return 'brak zmian w zakresie nie może przejść';
      if (c.silentVerifierGapsAcceptable({ typecheck: 'skipped', tests: 'skipped' }, ['a/b.ts'])) return 'ślepa sonda nie może przejść';
      if (c.silentVerifierGapsAcceptable({ typecheck: 'fail', tests: 'pass' }, ['a/b.ts'])) return 'czerwona sonda nie może przejść';
      if (c.silentVerifierGapsAcceptable(null, ['a/b.ts'])) return 'brak sondy nie może przejść';
      return null;
    },
  },

  // ── ORC-087: zakaz commitów, manifesty w zakresie, sonda commitów ───────────────────────
  {
    name: 'impl-prompt-forbids-commits-and-scope-allows-dependency-manifests',
    run() {
      const impl = c.buildImplPrompt(ARGS, L.infrastructure, 1, null, 0);
      if (!/ZAKAZ COMMITOWANIA/.test(impl) || !/git commit/.test(impl)) return 'prompt implementera nie zakazuje commitów';
      const scope = c.scopeBlock(L.infrastructure, ARGS);
      if (!/manifesty zależności/.test(scope) || !/pnpm-lock\.yaml/.test(scope) || !/\.npmrc/.test(scope)) return 'scopeBlock nie dopuszcza manifestów zależności';
      return null;
    },
  },
  {
    name: 'probe-and-tree-hash-anchor-in-project-dir',
    run() {
      const a = { task: { id: 'T', project: '/opt/projects/x' } };
      const p = c.buildProbePrompt(a, { id: 'domain', dirs: ['domain/'], checks: ['typecheck'] });
      if (!p.includes('_root=$(git -C "/opt/projects/x" rev-parse --show-toplevel)')) return 'sonda nie kotwiczy w katalogu projektu';
      if (!c.treeHashCmd([], a).includes('cd "$(git -C "/opt/projects/x" rev-parse --show-toplevel)"')) return 'hash drzewa zależy od cwd agenta';
      if (c.treeHashCmd([], { task: { project: '/a"; rm -rf /"' } }).includes('rm -rf /')) return 'niebezpieczna ścieżka trafiła do powłoki';
      return null;
    },
  },
  {
    name: 'business-rules-markers-belong-to-the-layer-adding-the-rule',
    run() {
      if (!/WYJĄTEK — `BUSINESS_RULES/.test(c.scopeBlock(L.infrastructure, ARGS))) return 'warstwa produkcyjna nie dostaje BUSINESS_RULES w zakresie';
      if (!/ta warstwa ich NIE edytuje/.test(c.scopeBlock({ id: 'testing', dirs: ['__tests__/'], tests: true }, ARGS))) return 'warstwa testowa nie ma zakazu edycji BUSINESS_RULES';
      return null;
    },
  },
  {
    name: 'tree-probe-asks-for-commit-count-since-base',
    run() {
      const p = c.buildTreeProbePrompt('abc123');
      if (!/rev-list --count abc123\.\.HEAD/.test(p) || !/`commits`/.test(p)) return 'sonda drzewa nie pyta o liczbę commitów od bazy';
      if (/rev-list/.test(c.buildTreeProbePrompt(null))) return 'bez bazy sonda nie powinna pytać o commity';
      return null;
    },
  },

  // ── ORC-088: checks jako komendy dosłowne (Flutter) ─────────────────────────────────────
  {
    name: 'probe-runs-literal-check-commands-without-npm',
    run() {
      const layer = { id: 'presentation', dirs: ['presentation/'], checks: ['flutter analyze', 'flutter test'] };
      const p = c.buildProbePrompt({ task: { id: 'T' } }, layer);
      if (!/^flutter analyze > \/tmp\/check-presentation-1\.log/m.test(p)) return 'komenda dosłowna nie jest uruchamiana bezpośrednio: ' + p.slice(0, 300);
      if (/npm run flutter/.test(p) || /_chk flutter/.test(p)) return 'komenda dosłowna nie może iść przez npm/_chk';
      if (!/Mapowanie wyników/.test(p)) return 'brak mapowania wyników komend dosłownych na typecheck/tests';
      const npmOnly = c.buildProbePrompt({ task: { id: 'T' } }, { id: 'web', dirs: ['apps/web/'], checks: ['typecheck'] });
      if (!/`lint`/.test(npmOnly)) return 'mapowanie wyników (z polem lint) powinno być zawsze, gdy są checks (ORC-094)';
      return null;
    },
  },

  // ── ORC-151: linter wskazany z nazwy ma swoje pole (pcu: `ruff check` oddawało skipped) ───
  {
    name: 'probe-maps-named-linters-and-runners-to-their-fields',
    run() {
      const layer = { id: 'modules', dirs: ['core/'], checks: ["git ls-files -m -o --exclude-standard -- core | grep '\\.py$' | xargs -r .venv/bin/ruff check"] };
      const p = c.buildProbePrompt({ task: { id: 'T' } }, layer);
      if (!/`ruff`[^.]*→ `lint`/.test(p)) return 'mapowanie nie nazywa ruff → lint: ' + p.slice(-700);
      if (!/`pytest`[^.]*→ `tests`/.test(p)) return 'mapowanie nie nazywa pytest → tests';
      if (!/nie zamieniaj na `skipped`/.test(p)) return 'brak reguły: wykonana komenda nierozpoznana z nazwy nie jest skipped';
      return null;
    },
  },

  // ── ORC-118: komendy dosłowne nie dziedziczą „brak w package.json → skipped" ────────────
  {
    name: 'probe-literal-only-checks-do-not-mention-package-json-skip',
    run() {
      const py = c.buildProbePrompt({ task: { id: 'T' } }, { id: 'api', dirs: ['app/'], checks: ['make typecheck', 'make lint'] });
      if (/Skryptu nie ma w package\.json/.test(py)) return 'projekt z samymi komendami dosłownymi dostał regułę o package.json: ' + py.slice(-300);
      if (!/nigdy "skipped"/.test(py)) return 'brak reguły: istniejąca komenda z niezerowym EXIT to fail, nie skipped';
      const npm = c.buildProbePrompt({ task: { id: 'T' } }, { id: 'web', dirs: ['apps/web/'], checks: ['typecheck'] });
      if (!/Skryptu nie ma w package\.json/.test(npm)) return 'checks z nazw skryptów stracił regułę o package.json';
      if (/Komendy dosłowne/.test(npm)) return 'checks z nazw skryptów nie powinien dostać reguły o komendach dosłownych';
      const mixed = c.buildProbePrompt({ task: { id: 'T' } }, { id: 'm', dirs: ['x/'], checks: ['lint', 'go vet ./...'] });
      if (!/Skryptu nie ma w package\.json/.test(mixed) || !/Komendy dosłowne/.test(mixed)) return 'mieszane checks powinny mieć obie reguły';
      return null;
    },
  },

  // ── ORC-089: nazwa pliku analizy bez ścieżki też jest artefaktem przebiegu ──────────────
  {
    name: 'own-task-artifacts-filter-matches-bare-file-name',
    run() {
      const task = { analysisFile: 'docs/tasks/analysis/TS-AIG-043.analysis.md', taskFile: 'docs/tasks/TS-AIG-043.md' };
      const out = c.filterOwnTaskArtifacts([
        'TS-AIG-043.analysis.md nieprzeczytany',
        'docs/tasks/analysis/TS-AIG-043.analysis.md',
        'src/usage/real-gap.ts',
      ], task);
      if (out.length !== 1 || out[0] !== 'src/usage/real-gap.ts') return 'nazwa/ścieżka pliku analizy nie została odfiltrowana albo realna luka zniknęła: ' + JSON.stringify(out);
      const short = c.filterOwnTaskArtifacts(['a.md w tle'], { analysisFile: 'x/a.md' });
      if (short.length !== 1) return 'zbyt krótka nazwa (<6 znaków) nie może być filtrem';
      return null;
    },
  },

  // ── ORC-090: odroczenie typechecku w monorepo, pliki brudne przed startem ────────────────
  {
    name: 'typecheck-deferral-handles-package-relative-paths-in-monorepo',
    run() {
      const layers = [
        { id: 'application', dirs: ['apps/api/src/contexts/x/application/'] },
        { id: 'infrastructure', dirs: ['apps/api/src/contexts/x/infrastructure/'] },
        { id: 'testing', dirs: ['__tests__/'], scope: { dirs: ['apps/api/src/contexts/x/__tests__/unit/'] } },
      ];
      const red = (tail) => ({ typecheck: 'fail', tests: 'skipped', tsErrors: tail });
      const infra = 'src/contexts/x/infrastructure/repo.ts(12,3): error TS2420: Class incorrectly implements interface.';
      const own = 'src/contexts/x/application/h.ts(5,1): error TS2322: Type mismatch.';
      const spec = 'src/contexts/x/__tests__/integration/create.spec.ts(9,2): error TS2554: Expected 10 arguments.';
      if (!c.typecheckRedIsLaterLayers(red(infra), layers[0], layers)) return 'ścieżka względna pakietu w późniejszej warstwie (infrastructure) nie została odroczona';
      if (!c.typecheckRedIsLaterLayers(red(infra + '\n' + spec), layers[0], layers)) return 'plik poza zawężeniem, ale w pełnych dirs późniejszej warstwy (testing), nie został odroczony';
      if (c.typecheckRedIsLaterLayers(red(own + '\n' + infra), layers[0], layers)) return 'błąd we własnym zakresie (ścieżka względna) został odroczony';
      if (c.typecheckRedIsLaterLayers(red(own), layers[1], layers)) return 'błąd w WCZEŚNIEJSZEJ warstwie (ścieżka względna) został odroczony';
      return null;
    },
  },
  {
    name: 'stageable-files-exclude-dirty-at-start-unless-layer-changed-them',
    run() {
      const out = c.stageableFiles(['src/a.ts', '.claude/x.md', 'KANBAN.md', 'src/b.ts'], ['.claude/x.md', 'KANBAN.md', 'src/b.ts'], ['src/b.ts']);
      if (JSON.stringify(out) !== JSON.stringify(['src/a.ts', 'src/b.ts'])) return 'brudne przed startem pliki nie zostały wykluczone / zmienione przez warstwę zniknęły: ' + JSON.stringify(out);
      if (c.stageableFiles(['x'], undefined, undefined).length !== 1) return 'brak dirtyAtStart nie zmienia listy';
      return null;
    },
  },

  // ── ORC-091: drobne ustalenia naprawiane od razu ─────────────────────────────────────────
  {
    name: 'minor-findings-collected-grouped-and-formatted',
    run() {
      if (c.collectMinor({ minor_findings: [' a.ts:3 — nit — popraw ', '', 'b.ts'] }).length !== 2) return 'collectMinor nie odfiltrował pustych / nie przycinał';
      if (c.collectMinor(null).length !== 0 || c.collectMinor({}).length !== 0) return 'brak pola minor_findings → pusta lista';
      if (c.collectMinor({ minor_findings: Array.from({ length: 40 }, (_, i) => 'x' + i) }).length !== 25) return 'limit 25 ustaleń';
      const txt = c.formatMinorFix(['a.ts:3 — nit — popraw']);
      if (!/nie blokują/.test(txt) || !/1\. a\.ts:3/.test(txt) || !/deviation_note/.test(txt)) return 'formatMinorFix: brak instrukcji/numeracji: ' + txt;
      const layers = [{ id: 'domain', dirs: ['domain/'] }, { id: 'infrastructure', dirs: ['infrastructure/'] }];
      const g = c.groupFindingsByLayer(['src/x/infrastructure/repo.ts:9 — nit', 'src/x/domain/agg.ts — nit', 'bez ścieżki'], layers, 'domain');
      if (!g.infrastructure || g.infrastructure.length !== 1) return 'ustalenie ze ścieżką infrastructure nie trafiło do infrastructure: ' + JSON.stringify(g);
      if (!g.domain || g.domain.length !== 2) return 'domain powinno mieć ustalenie ze ścieżką + zapasowe: ' + JSON.stringify(g);
      return null;
    },
  },
  {
    name: 'final-fix-orphan-files-get-scope-exception',
    run() {
      const layers = [{ id: 'domain', dirs: ['src/domain/'] }, { id: 'infrastructure', dirs: ['src/infrastructure/'] }];
      const items = [
        '[BLOKUJĄCE] src/compose.ts:40 — brak rejestracji handlera',
        '[DROBNE] src/config.ts — brak pola w schemacie; Math.floor w src/domain/a.ts',
        '[BLOKUJĄCE] src/infrastructure/repo.ts:9 — nit',
        '[DROBNE] apps/api/.env.example — dopisz zmienną',
        '[DROBNE] ../poza/repo.ts i /etc/passwd.ts',
      ];
      const f = c.orphanFindingFiles(items, layers);
      if (JSON.stringify(f) !== JSON.stringify(['src/compose.ts', 'src/config.ts'])) return 'sieroty: ' + JSON.stringify(f);
      if (c.orphanFindingFiles(items, [{ id: 'x', dirs: [] }]).length) return 'bez warstw z dirs nie ma jak wskazać sierot';
      if (c.orphanFindingFiles(undefined, layers).length) return 'brak ustaleń = brak sierot';
      const note = c.orphanFindingNote(f);
      if (!/ORC-144/.test(note) || !/- src\/compose\.ts/.test(note)) return 'notatka bez listy plików: ' + note;
      if (c.orphanFindingNote([]) !== '') return 'pusta lista = pusta notatka';
      return null;
    },
  },
  // ── ORC-145: remis o plik testowy przy tym samym wielosegmentowym dirs ───────
  {
    name: 'owner-test-layer-wins-prefix-tie-for-test-files',
    run() {
      const layers = [
        { id: 'feed', dirs: ['src/app/api/activity-feed/'] },
        { id: 'l2-oracle', dirs: ['src/app/api/activity-feed/'], tests: true },
      ];
      const spec = c.ownerLayerOf('src/app/api/activity-feed/__tests__/feed.integration.spec.ts', layers);
      if (!spec || spec.id !== 'l2-oracle') return 'spec w katalogu obu warstw powinien należeć do testowej: ' + JSON.stringify(spec && spec.id);
      const flat = c.ownerLayerOf('src/app/api/activity-feed/feed.service.spec.ts', layers);
      if (!flat || flat.id !== 'l2-oracle') return '*.spec.ts bez __tests__ też jest testem: ' + JSON.stringify(flat && flat.id);
      const code = c.ownerLayerOf('src/app/api/activity-feed/feed.controller.ts', layers);
      if (code !== null) return 'plik kodu w remisie zostaje bez właściciela: ' + JSON.stringify(code && code.id);
      const noFlag = c.ownerLayerOf('src/app/api/activity-feed/__tests__/a.spec.ts', [layers[0], { id: 'l2-oracle', dirs: ['src/app/api/activity-feed/'] }]);
      if (noFlag !== null) return 'bez tests:true remis zostaje: ' + JSON.stringify(noFlag && noFlag.id);
      const g = c.groupFindingsByLayer(['[BLOKUJĄCE] src/app/api/activity-feed/__tests__/feed.integration.spec.ts:12 — czerwony'], layers, 'feed');
      if (!g['l2-oracle'] || g.feed) return 'poprawka testu po bramce końcowej powinna iść do warstwy testowej: ' + JSON.stringify(g);
      return null;
    },
  },
  // ── ORC-146: no-op z lukami weryfikatora nie kończy halt cause=machine ───────
  {
    name: 'noop-gaps-accepted-on-last-attempt-or-repeat-but-not-with-violations-or-red',
    run() {
      const go = { verdict: 'GO', violations: [] };
      const esc = { next: 'escalate', cause: 'machine', gaps: ['a.ts', 'b.ts'] };
      if (!c.noopGapsAcceptable(null, esc, go, null)) return 'ostatnia próba z lukami i GO bez naruszeń powinna być GO_WITH_GAPS';
      if (c.noopGapsAcceptable(null, esc, { verdict: 'GO', violations: ['x'] }, null)) return 'naruszenia blokują';
      if (c.noopGapsAcceptable(null, esc, { verdict: 'NO_GO', violations: [] }, null)) return 'NO_GO blokuje';
      if (c.noopGapsAcceptable(null, esc, go, 'czerwień z wcześniejszej warstwy')) return 'czerwona sonda blokuje';
      if (c.noopGapsAcceptable(null, { next: 'escalate', gaps: [] }, go, null)) return 'bez luk nie ma czego akceptować';
      const re = { next: 'reverify', gaps: ['b.ts', 'a.ts'] };
      if (c.noopGapsAcceptable(null, re, go, null)) return 'pierwsze reverify nie kończy warstwy';
      if (c.noopGapsAcceptable(['a.ts'], re, go, null)) return 'inny zbiór luk nie jest powtórką';
      if (!c.noopGapsAcceptable(['a.ts', 'b.ts'], re, go, null)) return 'ten sam zbiór luk drugi raz = koniec (ORC-100)';
      return null;
    },
  },
  // ── ORC-099 diagnostyka: rozjazd listy plików z podsumowaniem runnera ───────
  {
    name: 'test-deferral-mismatch-reports-numbers',
    run() {
      const two = ' FAIL  src/a.e2e.spec.ts > S > one\n FAIL  src/a.e2e.spec.ts > S > two\n';
      if (c.testDeferralMismatch({ tests: 'fail', testFailFiles: two, testFilesFailed: 1 }) !== null) return 'dwie linie jednego pliku = 1 plik, zgodne';
      const m = c.testDeferralMismatch({ tests: 'fail', testFailFiles: two, testFilesFailed: 3 });
      if (!m || !/1 plik/.test(m) || !/3/.test(m) || !/src\/a\.e2e\.spec\.ts/.test(m)) return 'brak liczb w opisie rozjazdu: ' + m;
      if (c.testDeferralMismatch({ tests: 'pass', testFailFiles: two, testFilesFailed: 3 }) !== null) return 'zielone testy nie mają rozjazdu';
      if (c.testDeferralMismatch({ tests: 'fail', testFailFiles: two }) !== null) return 'bez liczby z podsumowania nie ma czego porównać';
      return null;
    },
  },
  // ── ORC-082 diagnostyka: sonda nie przekazała błędów tsc ───────────────────
  {
    name: 'typecheck-deferral-mismatch-explains-why-red-is-not-deferred',
    run() {
      const none = c.typecheckDeferralMismatch({ typecheck: 'fail', tsErrors: '', tail: 'EXIT:2' });
      if (!none || !/tsErrors/.test(none)) return 'puste tsErrors bez błędów w tail nie dało opisu: ' + none;
      const err = 'src/a.ts(3,5): error TS2345: x\nsrc/b.ts(1,1): error TS2322: y\n';
      if (c.typecheckDeferralMismatch({ typecheck: 'fail', tsErrors: err }) !== null) return 'komplet błędów ze ścieżkami nie ma rozjazdu';
      if (c.typecheckDeferralMismatch({ typecheck: 'fail', tsErrors: '', tail: err }) !== null) return 'błędy w tail (bez tsErrors) to jeszcze nie rozjazd';
      const part = c.typecheckDeferralMismatch({ typecheck: 'fail', tsErrors: err + 'error TS6053: File not found\n' });
      if (!part || !/2/.test(part) || !/3/.test(part)) return 'błąd bez ścieżki powinien dać liczby 2 z 3: ' + part;
      if (c.typecheckDeferralMismatch({ typecheck: 'pass', tsErrors: '' }) !== null) return 'zielony typecheck nie ma rozjazdu';
      if (c.typecheckDeferralMismatch({ typecheck: 'fail', tests: 'fail', tsErrors: '' }) !== null) return 'czerwone testy obok = nie nasz przypadek';
      return null;
    },
  },
  {
    name: 'verifier-and-final-gate-prompts-offer-minor-findings-and-impl-gets-analysis-minors',
    run() {
      const layer = L.infrastructure;
      const v = c.buildVerifierPrompt(ARGS, layer, { typecheck: 'pass', tests: 'pass' }, ['a.ts'], 'implement');
      if (!/minor_findings/.test(v)) return 'prompt weryfikatora warstwy nie wspomina minor_findings';
      const off = c.buildVerifierPrompt(Object.assign({}, ARGS, { autoFixMinor: false }), layer, { typecheck: 'pass', tests: 'pass' }, ['a.ts'], 'implement');
      if (/minor_findings/.test(off)) return 'autoFixMinor=false powinno wyłączyć blok';
      const f = c.buildFinalGatePrompt(ARGS, [], ['a.ts'], 'tree', []);
      if (!/minor_findings/.test(f)) return 'prompt bramki końcowej nie wspomina minor_findings';
      const withMinors = Object.assign({}, ARGS, { task: Object.assign({}, ARGS.task, { minorFixes: ['README: literówka w nagłówku'] }) });
      const impl = c.buildImplPrompt(withMinors, layer, 1, null, 0, null);
      if (!/DROBNE POPRAWKI Z ANALIZY/.test(impl) || !/literówka/.test(impl)) return 'implementer nie dostał drobnych poprawek z analizy';
      const fixPass = c.buildImplPrompt(withMinors, layer, 2, 'naruszenie X', 0, null);
      if (/DROBNE POPRAWKI Z ANALIZY/.test(fixPass)) return 'przy poprawce nie dokładamy drobnych poprawek z analizy';
      return null;
    },
  },

  // ── ORC-093: właściciel pliku po specyficzności (katch-all w wcześniejszej warstwie) ─────
  {
    name: 'typecheck-deferral-owner-by-specificity-with-catch-all-domain-dirs',
    run() {
      // układ grant-flow: domain ma katch-all apps/api/src/
      const layers = [
        { id: 'domain', dirs: ['apps/api/src/', 'domain/'] },
        { id: 'application', dirs: ['application/'] },
        { id: 'infrastructure', dirs: ['infrastructure/', 'apps/api/src/app/', 'apps/api/src/shared/'] },
        { id: 'testing', dirs: ['__tests__/', 'apps/api/test/'] },
      ];
      const red = (tail) => ({ typecheck: 'fail', tests: 'skipped', tsErrors: tail });
      const err = (p) => p + '(1,1): error TS2322: x.';
      const infraAbs = err('apps/api/src/contexts/t/infrastructure/repo.ts');
      const infraRel = err('src/contexts/t/infrastructure/repo.ts');
      const ctrl = err('apps/api/src/app/api/c.ts');
      const ownApp = err('apps/api/src/contexts/t/application/h.ts');
      const domEventInInfra = err('apps/api/src/contexts/t/infrastructure/persistence/domain-event.ts');
      const spec = err('apps/api/src/contexts/t/__tests__/a.spec.ts');
      if (!c.typecheckRedIsLaterLayers(red(infraAbs), layers[1], layers)) return 'infrastructure (ścieżka z prefiksem) przy katch-all domain nie została odroczona';
      if (!c.typecheckRedIsLaterLayers(red(infraRel), layers[1], layers)) return 'infrastructure (ścieżka względna pakietu) nie została odroczona';
      if (!c.typecheckRedIsLaterLayers(red(ctrl + '\n' + domEventInInfra), layers[1], layers)) return 'kontroler (prefiks apps/api/src/app/) / plik domain-event.ts w infrastructure nie został odroczony';
      if (!c.typecheckRedIsLaterLayers(red(spec), layers[1], layers)) return 'plik w __tests__ (testing) nie został odroczony';
      if (c.typecheckRedIsLaterLayers(red(ownApp), layers[1], layers)) return 'błąd we WŁASNYM zakresie (application) został odroczony';
      if (c.typecheckRedIsLaterLayers(red(ownApp + '\n' + infraAbs), layers[1], layers)) return 'mieszanka własny+późniejszy została odroczona';
      if (c.typecheckRedIsLaterLayers(red(err('apps/api/src/contexts/t/domain/agg.ts')), layers[1], layers)) return 'błąd w WCZEŚNIEJSZEJ warstwie (domain) został odroczony';
      return null;
    },
  },

  // ── ORC-094: osobne logi per check, pole lint, lint nie jest zielenią ────────────────────
  {
    name: 'probe-writes-separate-log-per-check-and-maps-lint-field',
    run() {
      const layer = { id: 'domain', dirs: ['apps/api/src/', 'domain/'], checks: ['typecheck:api', 'lint:check:api'] };
      const p = c.buildProbePrompt({ task: { id: 'T' } }, layer);
      if (!/> \/tmp\/check-domain-1\.log 2>&1; echo "EXIT:\$\?"/.test(p) || !/> \/tmp\/check-domain-2\.log 2>&1; echo "EXIT:\$\?"/.test(p)) return 'każdy check musi mieć własny plik logu (-1.log, -2.log)';
      if (/check-domain\.log/.test(p)) return 'wspólny log check-domain.log nadpisywałby wyniki';
      if (!/check-domain-\*\.log/.test(p)) return 'tsErrors/grep zakresu muszą czytać wszystkie logi (-*.log)';
      if (!/`lint`/.test(p) || !/nigdy z powodu lintu/.test(p)) return 'brak mapowania lintu na własne pole';
      return null;
    },
  },
  {
    name: 'lint-fail-is-red-and-never-green-evidence',
    run() {
      if (c.layerGapsAcceptable({ next: 'escalate', gaps: ['a/b.ts'] }, { verdict: 'GO' }, { typecheck: 'pass', tests: 'pass', lint: 'fail' })) return 'lint fail nie może być zielenią dla GO_WITH_GAPS';
      if (!c.layerGapsAcceptable({ next: 'escalate', gaps: ['a/b.ts'] }, { verdict: 'GO' }, { typecheck: 'pass', tests: 'skipped', lint: 'pass' })) return 'pass + lint pass powinno przejść';
      if (c.typecheckRedIsLaterLayers({ typecheck: 'fail', tests: 'skipped', lint: 'fail', tsErrors: 'src/x/infrastructure/r.ts(1,1): error TS2322: x' }, { id: 'domain', dirs: ['domain/'] }, [{ id: 'domain', dirs: ['domain/'] }, { id: 'infrastructure', dirs: ['infrastructure/'] }])) return 'czerwony lint obok czerwonego typechecku nie może być odroczony';
      return null;
    },
  },

  // ── ORC-095: linia statusu dla człowieka ─────────────────────────────────────────────────
  {
    name: 'status-line-is-short-business-and-has-no-paths',
    run() {
      const ok = c.statusLine({ staged: ['a', 'b', 'c'], gaps: [{}], minorFindings: [], warnings: ['x', 'y'] }, 'ok');
      if (!/^Gotowe do przeglądu: 3 plików w stagingu; niesprawdzone fragmenty: 1; ostrzeżenia w raporcie: 2\.$/.test(ok)) return 'zła linia ok: ' + ok;
      const review = c.statusLine({ staged: ['a'], stageForReview: ['a'] }, 'ok');
      if (!/wymaga uważnego przeglądu/.test(review)) return 'brak flagi przeglądu: ' + review;
      const halt = c.statusLine({}, 'halt', { id: 'domain', cause: 'machine' });
      if (halt !== 'Zatrzymane na etapie „domain": awaria narzędzi, nie kodu.') return 'zła linia halt machine: ' + halt;
      const haltCode = c.statusLine({}, 'halt', { cause: 'code' });
      if (haltCode !== 'Zatrzymane na bramce końcowej: kod nie przechodzi kontroli.') return 'zła linia halt code: ' + haltCode;
      for (const l of [ok, review, halt, haltCode]) if (/[\\/]\w+\.\w+|ORC-|ADR/.test(l) || l.length > 160) return 'linia statusu ma ścieżkę/numer reguły albo jest za długa: ' + l;
      return null;
    },
  },

  // ── ORC-096: nieśledzone pliki testowe liczone mimo wzorca, który nic nie dopasowuje ─────
  {
    name: 'probe-counts-untracked-test-files-even-with-unmatched-pathspec',
    run() {
      const layer = { id: 'u14-tooling', dirs: ['.githooks/', 'package.json', 'scripts/'], checks: [], tests: true };
      const p = c.buildProbePrompt({ task: { id: 'T' } }, layer);
      if (!/git ls-files -o --exclude-standard -z -- .*\| xargs -0 -r git add -N --/.test(p)) return 'przyrost testów musi dodawać nieśledzone pliki przez ls-files -o | xargs git add -N: ' + p.slice(p.indexOf('git ls-files') > -1 ? p.indexOf('git ls-files') : 0, 400);
      if (/ git add -N -- ':\(glob\)/.test(p)) return 'bezpośrednie git add -N -- <wzorce> przerywa w całości przy niedopasowanym wzorcu';
      if (!/git diff HEAD -U0 -- .*\| grep -cE/.test(p)) return 'WL6: git diff HEAD i | grep -cE muszą być w jednej linii';
      return null;
    },
  },

  // ── ORC-097: model i długość wyjścia bramki końcowej ─────────────────────────────────────
  {
    name: 'final-gate-model-defaults-to-sonnet-and-inherits-for-security-tasks',
    run() {
      const j = (x) => JSON.stringify(x);
      if (j(c.modelFor('final')) !== j({ model: 'sonnet' })) return 'domyślnie Sonnet, jest: ' + j(c.modelFor('final'));
      if (j(c.modelFor('final', { task: { securitySensitive: false } })) !== j({ model: 'sonnet' })) return 'task bez threat_model → Sonnet';
      if (j(c.modelFor('final', { task: { securitySensitive: true } })) !== j({})) return 'task z threat_model → model sesji (puste opcje)';
      if (j(c.modelFor('final', { finalGateModel: 'inherit' })) !== j({})) return 'inherit → model sesji';
      if (j(c.modelFor('final', { finalGateModel: 'opus', task: {} })) !== j({ model: 'opus' })) return 'jawne opus → opus';
      if (j(c.modelFor('final', { finalGateModel: 'auto', task: { securitySensitive: true } })) !== j({})) return 'auto zachowuje się jak domyślne';
      if (j(c.modelFor('verify')) !== j({ model: 'sonnet' }) || j(c.modelFor('probe')).indexOf('haiku') === -1) return 'pozostałe role bez zmian';
      return null;
    },
  },
  {
    name: 'final-gate-prompt-limits-output-length',
    run() {
      const f = c.buildFinalGatePrompt(ARGS, [], ['a.ts'], 'tree', []);
      if (!/WYJŚCIE \(limit długości\)/.test(f) || !/najwyżej 5 zdań/.test(f) || !/JEDNA linia/.test(f)) return 'prompt bramki końcowej bez limitu długości wyjścia';
      return null;
    },
  },

  // ── zakres jednostki / warstwy ────────────────────────────────────────────────
  {
    name: 'layer-touches-scopes-diff-to-layer',
    run() {
      if (!c.layerTouches(L.infrastructure, 'src/infrastructure/repo.ts')) return 'plik warstwy nie rozpoznany';
      if (c.layerTouches(L.infrastructure, 'src/domain/aggregate.ts')) return 'cudzy plik zaliczony jako praca tej warstwy';
      if (!c.layerTouches({ dirs: [] }, 'cokolwiek.ts')) return 'warstwa bez dirs powinna obejmować wszystko';
      return null;
    },
  },

  // ── bramka przyrostu (WL15 / §2a′ punkt 5) ────────────────────────────────────
  {
    name: 'delta-gate-fails-on-zero-new-test-blocks',
    run() {
      const fail = c.deltaGateFails(L.testing, { typecheck: 'pass', tests: 'pass', newTestBlocks: 0 }, ['src/__tests__/a.spec.ts']);
      if (!fail) return 'warstwa testowa z zerowym przyrostem przeszła';
      const ok = c.deltaGateFails(L.testing, { typecheck: 'pass', tests: 'pass', newTestBlocks: 4 }, ['src/__tests__/a.spec.ts']);
      if (ok) return 'realny przyrost potraktowany jako naruszenie';
      const notTests = c.deltaGateFails(L.infrastructure, { typecheck: 'pass', tests: 'pass', newTestBlocks: 0 }, ['src/infrastructure/a.ts']);
      if (notTests) return 'bramka przyrostu odpaliła na warstwie nietestowej (legalny refaktor)';
      const noProbe = c.deltaGateFails(L.testing, null, ['src/__tests__/a.spec.ts']);
      if (noProbe) return 'brak sondy potraktowany jako naruszenie przyrostu';
      return null;
    },
  },
  // ORC-116: sonda bramki końcowej pomijająca zadeklarowaną kontrolę jest widoczna
  {
    name: 'final-probe-skipped-declared-check-is-reported',
    run() {
      const checks = ['typecheck', 'typecheck:scripts', 'lint', 'test'];
      const r = c.finalProbeSkippedFields(checks, { typecheck: 'skipped', tests: 'pass', lint: 'pass' });
      if (JSON.stringify(r) !== '["typecheck"]') return 'oczekiwano ["typecheck"], jest ' + JSON.stringify(r);
      if (c.finalProbeSkippedFields(['test'], { typecheck: 'skipped', tests: 'pass' }).length) return 'skipped dla niezadeklarowanej kontroli zgłoszone';
      if (c.finalProbeSkippedFields(checks, null).length) return 'brak sondy zgłoszony jako skipped';
      return null;
    },
  },
  // ORC-121: prompt rundy 2 nie twierdzi, że pominięte przez implementera pozycje zostały poprawione
  {
    name: 'final-round-2-prompt-reports-items-implementer-skipped',
    run() {
      const clean = c.finalRoundExtra(['a.ts: błąd'], []);
      if (/POMINĄŁ/.test(clean)) return 'ostrzeżenie o pominiętych pozycjach bez deviation_note';
      const p = c.finalRoundExtra(['a.ts: błąd', 'KANBAN.md: brak wpisu'], ['testing: KANBAN.md leży poza dirs warstwy']);
      if (!/POMINĄŁ/.test(p) || !/KANBAN\.md leży poza dirs/.test(p)) return 'brak opisu pominiętych pozycji w prompcie rundy 2';
      if (/które implementer poprawił:/.test(p)) return 'prompt nadal twierdzi, że implementer poprawił wszystko';
      return null;
    },
  },
  // TASK-ORC-GATE-COST-001 E2 (ORC-160): runda 2 w trybie delty sprawdza poprawione pozycje i pliki z naprawy; bez opcji tekst się nie zmienia
  {
    name: 'final-round-2-delta-mode-is-opt-in-and-default-text-is-unchanged',
    run() {
      const items = ['a.ts: błąd', 'b.ts: drugi'];
      const skipped = ['testing: KANBAN.md leży poza dirs warstwy'];
      const base = c.finalRoundExtra(items, skipped);
      if (c.finalRoundExtra(items, skipped, null) !== base || c.finalRoundExtra(items, skipped, undefined) !== base) return 'brak delty zmienił tekst rundy 2';
      if (c.finalRoundExtra(items, skipped, { files: [] }) !== base) return 'pusta lista plików delty zmieniła tekst (powinien wrócić pełny przegląd)';
      if (!/Zweryfikuj poprawki i całość/.test(base) || /TRYB DELTY/.test(base)) return 'domyślna runda 2 nie czyta całości';
      const d = c.finalRoundExtra(items, skipped, { files: ['src/a.ts', 'src/b.ts'], ruleIds: ['a1', 'onfailed-requires-onworkerevent'] });
      if (!/TRYB DELTY/.test(d) || !/- src\/a\.ts\n- src\/b\.ts/.test(d)) return 'delta bez listy plików z naprawy';
      if (/Zweryfikuj poprawki i całość/.test(d)) return 'delta nadal każe czytać całość';
      if (!/NIE wpisuj ich do `unverified_scope`/.test(d)) return 'delta nie chroni przed wymuszonym NO_GO z unverified_scope (ORC-123) dla plików poza deltą';
      if (!/reguły z rundy 1: a1, onfailed-requires-onworkerevent/.test(d)) return 'delta bez identyfikatorów reguł z rundy 1';
      if (!/POMINĄŁ/.test(d) || !/1\. a\.ts: błąd/.test(d)) return 'delta zgubiła poprzednie ustalenia albo opis pominiętych pozycji';
      if (!/konsumentów i importerów/.test(d)) return 'delta nie każe sprawdzić konsumentów zmienionych kontraktów';
      // identyfikatory reguł z findings: napis albo { ruleId }, bez `new`, unikalne; zły kształt nie wywala
      const ids = c.findingRuleIds(['A1', { ruleId: 'b2' }, 'new', { ruleId: 'b2' }, 42, null, {}]);
      if (JSON.stringify(ids) !== JSON.stringify(['A1', 'b2'])) return `findingRuleIds: ${JSON.stringify(ids)}`;
      if (c.findingRuleIds(undefined).length || c.findingRuleIds('x').length) return 'findingRuleIds bez tablicy powinno dać []';
      // opcja jest naprawdę użyta przez szablon, a lista plików pochodzi z naprawy
      const src = fs.readFileSync(path.join(REPO, 'scripts', 'workflow', 'orchestrate.template.mjs'), 'utf8');
      if (!/a\.gateDelta === true/.test(src) || !/changedFiles: fixedFiles/.test(src)) return 'szablon nie wiąże opcji gateDelta z plikami naprawy';
      return null;
    },
  },
  // TASK-ORC-GATE-COST-001 E3 (ORC-161): tryb diffu bramki jest opcją; bez niej prompt jest bajt w bajt taki jak dotąd
  {
    name: 'final-gate-diff-mode-is-opt-in-and-default-prompt-is-unchanged',
    run() {
      const args = (extra) => Object.assign({}, ARGS, { baseSha: 'abc1234' }, extra);
      const files = ['src/a.ts', 'src/b.ts'];
      const base = c.buildFinalGatePrompt(args({}), [], files, 'tree', [], null);
      if (/TRYB DIFFU/.test(base)) return 'domyślny prompt bramki ma tryb diffu';
      if (c.buildFinalGatePrompt(args({ gateDiff: false }), [], files, 'tree', [], null) !== base) return 'gateDiff:false zmienił prompt';
      const on = c.buildFinalGatePrompt(args({ gateDiff: true }), [], files, 'tree', [], null);
      if (!/TRYB DIFFU/.test(on)) return 'gateDiff:true nie dodał trybu diffu';
      if (!/JEDNEGO wywołania `git diff -U25 abc1234`/.test(on)) return 'prompt bez polecenia diffu z bazą przebiegu';
      if (!/Pliki NOWE \(nieśledzone\)/.test(on)) return 'prompt nie mówi, że nowych plików nie ma w diffie';
      if (!/`Read` używaj tylko do kontekstu poza nim/.test(on)) return 'prompt nie ogranicza Read do kontekstu poza diffem';
      if (!/Zakres oceny bez zmian/.test(on)) return 'prompt nie mówi, że zakres oceny się nie zmienia';
      // pierwszy fragment prompta (lista plików, limity) bez zmian: tryb tylko DODAJE blok
      const stripped = on.replace(/TRYB DIFFU[^\n]*\n/, '');
      if (stripped !== base) return 'tryb diffu zmienił coś poza dodanym blokiem';
      // brak zmienionych plików: nie ma czego diffować
      if (/TRYB DIFFU/.test(c.buildFinalGatePrompt(args({ gateDiff: true }), [], [], 'tree', [], null))) return 'tryb diffu przy pustej liście zmian';
      // kontrola WL6: wyjątek ma powód i stoi nad miejscem użycia
      const src = fs.readFileSync(path.join(REPO, 'scripts', 'workflow', 'orchestrate.template.mjs'), 'utf8');
      if (!/WL6-EXEMPT: E3, diff pobiera bramka/.test(src)) return 'brak jawnego wyjątku WL6 z powodem w szablonie';
      if (!/a\.gateDiff === true/.test(src)) return 'szablon nie czyta opcji gateDiff';
      return null;
    },
  },
  // ORC-120: `build` w checks.finalGate liczy się jak typecheck (sonda mapuje go na to pole); sonda dostaje wskazówkę o timeoucie
  {
    name: 'final-probe-build-check-maps-to-typecheck-and-probe-warns-about-timeout',
    run() {
      const r = c.finalProbeSkippedFields(['build'], { typecheck: 'skipped', tests: 'skipped' });
      if (JSON.stringify(r) !== '["typecheck"]') return 'build ze skipped nie zgłoszony: ' + JSON.stringify(r);
      if (c.finalProbeSkippedFields(['build'], { typecheck: 'pass', tests: 'skipped' }).length) return 'build z typecheck=pass zgłoszony jako pominięty';
      const p = c.buildProbePrompt({ task: { id: 'T' } }, { id: 'final', checks: ['build'], dirs: [], tests: false });
      if (!/timeout: 600000/.test(p)) return 'brak wskazówki o timeoucie Basha w prompcie sondy';
      if (!/NIE jest "skipped"/.test(p)) return 'brak reguły: przekroczenie czasu to nie skipped';
      return null;
    },
  },
  // ORC-123: NO_GO wymuszone lukami podaje stan sondy; po udanej naprawie sonda biegnie ponownie i ocenia luki jak ORC-098
  {
    name: 'final-gate-forced-no-go-reports-probe-state-and-reprobes-after-fix',
    run() {
      if (!/sonda bez wyniku/.test(c.finalProbeSummary(null))) return 'brak wyniku sondy nie nazwany';
      const red = c.finalProbeSummary({ typecheck: 'pass', tests: 'pass', lint: 'fail' });
      if (!/lint=fail/.test(red) || !/brak zielonego dowodu/.test(red)) return 'czerwony lint nie widoczny w podsumowaniu: ' + red;
      if (!/\(zielona\)/.test(c.finalProbeSummary({ typecheck: 'pass', tests: 'skipped', lint: 'pass' }))) return 'zielona sonda nie nazwana';
      if (/\(zielona\)/.test(c.finalProbeSummary({ typecheck: 'skipped', tests: 'skipped', lint: 'skipped' }))) return 'ślepa sonda uznana za zieloną';
      // luki akceptowane dopiero na zielonej ponownej sondzie
      const gate = { verdict: 'GO', violations: [] };
      if (c.finalGapsAcceptable(gate, ['deploy'], { typecheck: 'pass', tests: 'pass', lint: 'fail' })) return 'czerwona sonda przepuściła luki';
      if (!c.finalGapsAcceptable(gate, ['deploy'], { typecheck: 'pass', tests: 'pass', lint: 'pass' })) return 'zielona sonda nie przepuściła luk';
      const src = fs.readFileSync(path.join(__dirname, '../../../scripts/workflow/orchestrate.template.mjs'), 'utf8');
      if (!/final-checks-after-fix/.test(src) || !/forcedGaps/.test(src)) return 'szablon nie zawiera ponownej sondy po naprawie (ORC-123)';
      return null;
    },
  },
  // ORC-124: pliki brudne przed startem to cudza praca — prompty to mówią, nikt nie każe ich cofać
  {
    name: 'dirty-at-start-files-are-protected-in-verifier-and-implementer-prompts',
    run() {
      const a = Object.assign({}, ARGS, { dirtyAtStart: ['src/core/llm/models.ts'] });
      const layer = a.layers.find((l) => l.id === 'infrastructure');
      const v = c.buildVerifierPrompt(a, layer, null, ['src/infrastructure/a.ts'], 'verify');
      if (!/src\/core\/llm\/models\.ts/.test(v) || !/NIGDY nie zalecaj/.test(v)) return 'weryfikator nie dostał listy brudnych plików z zakazem cofania';
      const i = c.buildImplPrompt(a, layer, 2, '1. cofnij models.ts: git checkout src/core/llm/models.ts', 0, null);
      if (!/src\/core\/llm\/models\.ts/.test(i) || !/nie uchyla zakazu COFANIA/.test(i)) return 'implementer nie dostał ochrony brudnych plików';
      if (/PLIKI BRUDNE/.test(c.buildImplPrompt(ARGS, layer, 1, null, 0, null))) return 'blok brudnych plików bez dirtyAtStart';
      return null;
    },
  },
  // ORC-125: ta sama ścieżka względna i bezwzględna to jeden plik
  {
    name: 'final-file-list-drops-absolute-twin-of-relative-path',
    run() {
      const r = c.finalFileList(['src/a.ts'], ['/opt/projects/x/src/a.ts', '/opt/projects/x/src/b.ts']);
      if (JSON.stringify(r) !== '["src/a.ts","/opt/projects/x/src/b.ts"]') return 'duplikat bezwzględny nie usunięty: ' + JSON.stringify(r);
      return null;
    },
  },
  // ORC-126: odroczona czerwień (pliki późniejszych warstw) jest dowodem, nie jego brakiem
  {
    name: 'deferred-typecheck-counts-as-green-evidence-for-gaps',
    run() {
      if (!c.probeHasGreenEvidence({ typecheck: 'deferred', tests: 'skipped', lint: 'pass' })) return 'deferred + skipped odrzucone jako brak dowodu';
      if (c.probeHasGreenEvidence({ typecheck: 'deferred', tests: 'fail' })) return 'czerwone testy przepuszczone';
      if (c.probeHasGreenEvidence({ typecheck: 'skipped', tests: 'skipped', lint: 'pass' })) return 'ślepa sonda uznana za dowód';
      return null;
    },
  },
  // ORC-131: zero nowych bloków po wcześniejszym dodatnim pomiarze warstwy to sprzeczność pomiaru, nie brak testów
  {
    name: 'delta-gate-ignores-zero-after-earlier-positive-measure',
    run() {
      const probe = { typecheck: 'pass', tests: 'pass', newTestBlocks: 0 };
      const files = ['src/__tests__/a.spec.ts'];
      if (c.deltaGateFails(L.testing, probe, files, 'implement', 111)) return 'zero po 111 złapane bramką przyrostu';
      if (!c.deltaGateFails(L.testing, probe, files, 'implement', 0)) return 'zero bez wcześniejszego pomiaru zwolnione z bramki';
      if (!c.deltaGateFails(L.testing, probe, files, 'implement', undefined)) return 'brak seenBlocks zwolnił bramkę';
      return null;
    },
  },
  // ORC-131: runda naprawcza po bramce końcowej widzi też warstwy z layers_done (właściciele plików produkcyjnych)
  {
    name: 'final-repair-candidates-include-layers-done',
    run() {
      const src = fs.readFileSync(path.join(__dirname, '../../../scripts/workflow/orchestrate.template.mjs'), 'utf8');
      const m = src.match(/const ranLayers = plan\.filter\(\(s\) => ([^)]*\)[^)]*)\)\.map/);
      if (!m || !/layers_done/.test(m[1]) || !/s\.run/.test(m[1])) return 'ranLayers nie obejmuje warstw z layers_done: ' + (m && m[1]);
      return null;
    },
  },
  // ORC-117: drobne ustalenia z rundy GO + unverified_scope nie przepadają przed reverify
  {
    name: 'minor-findings-survive-go-with-unverified-scope',
    run() {
      const v = { minor_findings: ['src/reader.ts:12 — TypeError dla nie-str event — dodaj guard'], unverified_scope: ['testing-pyramid'] };
      if (c.minorPassBeforeReverify(v, undefined, false, 2, 3).length !== 1) return 'drobne ustalenia przepadły przed reverify';
      if (c.minorPassBeforeReverify(v, false, false, 2, 3).length) return 'autoFixMinor=false nie wyłączył przejścia';
      if (c.minorPassBeforeReverify(v, undefined, true, 2, 3).length) return 'drugie przejście naprawcze w tej samej warstwie';
      if (c.minorPassBeforeReverify(v, undefined, false, 1, 3).length !== 1) return 'runda 1 z 3: przejście nie ruszyło';
      if (c.minorPassBeforeReverify(v, undefined, false, 3, 3).length) return 'przejście na ostatniej próbie zjada weryfikację końcową';
      if (c.minorPassBeforeReverify({ unverified_scope: ['x'] }, undefined, false, 1, 3).length) return 'brak minor_findings → pusta lista';
      return null;
    },
  },
  // ORC-115: reverify (verify-existing) nie mierzy przyrostu od nowa
  {
    name: 'delta-gate-skipped-in-verify-existing-mode',
    run() {
      const probe = { typecheck: 'pass', tests: 'pass', newTestBlocks: 0 };
      const files = ['src/__tests__/a.spec.ts'];
      if (c.deltaGateFails(L.testing, probe, files, 'verify-existing')) return 'reverify złapany na zerowym przyroście';
      if (!c.deltaGateFails(L.testing, probe, files, 'implement')) return 'tryb implement zwolniony z bramki przyrostu';
      return null;
    },
  },
  // ORC-111: jednostka naprawcza (units[].repair) nie podlega bramce przyrostu
  {
    name: 'delta-gate-skips-repair-unit',
    run() {
      const probe = { typecheck: 'pass', tests: 'pass', newTestBlocks: 0 };
      const files = ['src/__tests__/a.spec.ts'];
      if (c.deltaGateFails({ ...L.testing, repair: true }, probe, files)) return 'jednostka repair:true złapana na zerowym przyroście';
      if (!c.deltaGateFails({ ...L.testing, repair: false }, probe, files)) return 'repair:false zwolniona z bramki przyrostu';
      return null;
    },
  },

  // ── sonda ─────────────────────────────────────────────────────────────────────
  {
    name: 'probe-prompt-redirects-output-and-counts-blocks',
    run() {
      const p = c.buildProbePrompt(ARGS, L.testing);
      if (!/> \/tmp\/check-testing-1\.log 2>&1; echo "EXIT:\$\?"/.test(p)) return 'wyjście checks nie jest przekierowane poza kontekst';
      if (!/EXIT:0 NIE otwieraj pliku logu/.test(p)) return 'brak zakazu czytania logu przy zielonym wyniku';
      if (!/grep -cE/.test(p)) return 'warstwa testowa bez pomiaru przyrostu bloków';
      if (!/skipped/.test(p)) return 'brak instrukcji dla brakującego skryptu w package.json';
      const infra = c.buildProbePrompt(ARGS, L.infrastructure);
      if (/grep -cE/.test(infra)) return 'pomiar przyrostu testów odpalony na warstwie nietestowej';
      return null;
    },
  },
  // ── ORC-078: Flutter/Dart rozdziela lib/ i test/ BEZ wspólnego segmentu
  // (lib/core/design/x.dart -> test/core/design/x_test.dart) — dirs z prefiksem lib/ (pełna
  // ścieżka od korzenia, jak w --overrides) budowały pathspec, który nigdy nie trafiał w
  // drzewo testów (juz-ide-mobile-app DESIGN-SYSTEM-009, newTestBlocks zawsze 0) ─────────────
  {
    name: 'probe-prompt-flutter-lib-path-variant',
    run() {
      const flutterLayer = { id: 'presentation', dirs: ['lib/core/design/'], checks: [], tests: true };
      const plainLayer = { id: 'presentation-plain', dirs: ['core/design/'], checks: [], tests: true };
      const p = c.buildProbePrompt(ARGS, flutterLayer);
      if (!p.includes(":(glob)**/lib/core/design/**'")) return 'brak oryginalnego wariantu pathspecu z prefiksem lib/';
      if (!p.includes(":(glob)**/core/design/**'")) return 'brak wariantu bez segmentu lib/ — test/ w Flutterze go nie ma';
      // dir bez prefiksu lib/, tego samego kształtu poza tym — nie powinien dostać dodatkowego
      // wariantu (bez regresji dla stacków, gdzie test/ faktycznie lustrzanie odwzorowuje lib/).
      // Liczymy wystąpienia KONKRETNYCH złożonych pathspeców (split-count), nie ogólne
      // ":(glob)**/" — ten wzorzec pojawia się też w przykładzie w treści instrukcji ("x").
      const plain = c.buildProbePrompt(ARGS, plainLayer);
      const countOf = (haystack, needle) => haystack.split(needle).length - 1;
      if (countOf(plain, ":(glob)**/core/design/**'") !== 2) return 'warstwa bez lib/ powinna mieć dokładnie 2 wystąpienia swojego pathspecu (add -N + diff)';
      if (countOf(p, ":(glob)**/lib/core/design/**'") !== 2) return 'wariant z lib/ powinien wystąpić 2 razy (add -N + diff)';
      if (countOf(p, ":(glob)**/core/design/**'") !== 2) return 'wariant bez lib/ powinien wystąpić 2 razy (add -N + diff)';
      return null;
    },
  },
  // ── ORC-105: sonda przyrostu testów jest wielojęzyczna (tabela TEST_LANGS: js/ts, dart,
  // python). aegis-flow TS-005 `testing:red-tests`: `def test_x` nie było liczone, więc
  // newTestBlocks=0 mimo realnych testów RED i fałszywy ESCALATE_AND_HALT ────────────────
  {
    name: 'test-block-regex-counts-python-js-and-dart-blocks',
    run() {
      const re = new RegExp(c.testBlockRegex());
      const yes = [
        '+def test_a():', '+    async def test_b(self):', '+def test_():', '+    def testCamel(self):',
        "+it('a', () => {", "+  test.skip('b', () => {", '+describe.each(', '+  it.only(',
        '+testWidgets(', '+  group(',
      ];
      const no = [
        '+class TestX:', '+# def test_z():', '+def helper():', '+def testing_helper_not_a_test:',
        '+// it(', '+italic(', '+ \tassert it(1)', '-def test_removed():', ' def test_context():',
      ];
      for (const l of yes) if (!re.test(l)) return 'powinno być policzone, a nie jest: ' + l;
      for (const l of no) if (re.test(l)) return 'nie powinno być liczone, a jest: ' + l;
      return null;
    },
  },
  {
    name: 'probe-prompt-counts-python-test-defs-in-one-line',
    run() {
      const p = c.buildProbePrompt(ARGS, { id: 'testing', dirs: ['tests/'], checks: [], tests: true });
      const diffLine = p.split('\n').find((l) => l.includes('git diff HEAD -U0'));
      if (!diffLine) return 'brak linii z git diff HEAD -U0';
      if (!/\| grep -cE/.test(diffLine)) return 'WL6: git diff HEAD i | grep -cE muszą być w jednej linii';
      if (!diffLine.includes('def\\s+test')) return 'liczenie bloków nie zna Pythona (def test_…): ' + diffLine.slice(0, 200);
      if (!diffLine.includes('testWidgets')) return 'regresja: wzorzec Dart zniknął';
      return null;
    },
  },
  {
    name: 'companion-recognises-python-test-files',
    run() {
      const yes = [
        ['engine/scope_match.py', 'engine/test_scope_match.py'],
        ['engine/scope_match.py', 'engine/scope_match_test.py'],
        ['src/a/role.map.ts', 'src/a/role.adapter.spec.ts'],
        ['src/a/role.map.ts', 'src/a/role.test.ts'],
      ];
      const no = [
        ['engine/scope_match.py', 'engine/test_other.py'],
        ['engine/scope_match.py', 'engine/scope_match.py'],
        ['engine/scope_match.py', 'other/test_scope_match.py'],
        ['engine/scope_match', 'engine/test_scope_match.py'],
      ];
      for (const [s, f] of yes) if (!c.isCompanion(s, f)) return 'powinien być plikiem towarzyszącym: ' + f + ' dla ' + s;
      for (const [s, f] of no) if (c.isCompanion(s, f)) return 'nie powinien być plikiem towarzyszącym: ' + f + ' dla ' + s;
      return null;
    },
  },
  {
    name: 'companion-recognises-spec-in-tests-subdir-next-to-the-scope-file',
    // ORC-170: układ juz-ide — `services/x.service.ts` i `services/__tests__/x.service.spec.ts`
    run() {
      const src = 'src/ctx/domain/services/oauth-state.service.ts';
      const yes = [
        'src/ctx/domain/services/__tests__/oauth-state.service.spec.ts',
        'src/ctx/domain/services/__tests__/oauth-state.spec.ts',
        'src/ctx/domain/services/oauth-state.service.spec.ts',
      ];
      const no = [
        'src/ctx/domain/services/__tests__/oauth-state-performance.spec.ts', // inny rdzeń nazwy: nadal do zakresu
        'src/ctx/domain/services/__tests__/other.service.spec.ts',
        'src/ctx/domain/services/__tests__/oauth-state.fixture.ts', // nie test
        'src/ctx/other/services/__tests__/oauth-state.service.spec.ts', // inny katalog
        'src/ctx/domain/services/nested/__tests__/oauth-state.service.spec.ts', // głębszy podkatalog
        'src/ctx/domain/services/__mocks__/oauth-state.service.spec.ts', // nie __tests__
      ];
      for (const f of yes) if (!c.isCompanion(src, f)) return 'powinien być towarzyszem: ' + f;
      for (const f of no) if (c.isCompanion(src, f)) return 'nie powinien być towarzyszem: ' + f;
      return null;
    },
  },
  {
    name: 'deletion-plan-accepts-spec-in-tests-subdir-of-a-file-scope-unit',
    // ORC-170: scope podany PLIKIEM źródła; spec starej klasy w __tests__/ może zniknąć razem z nią, reszta nadal poza zakresem
    run() {
      const layer = { id: 'application', dirs: ['src/ctx/application/ports/', 'src/ctx/domain/services/oauth-state.service.ts'] };
      const plan = c.deletionPlan(layer, [
        'src/ctx/domain/services/oauth-state.service.ts',
        'src/ctx/domain/services/__tests__/oauth-state.service.spec.ts',
        'src/ctx/domain/services/__tests__/secure-token.service.spec.ts',
        'src/ctx/domain/services/__tests__/oauth-state-performance.spec.ts',
      ], []);
      const want = ['src/ctx/domain/services/oauth-state.service.ts', 'src/ctx/domain/services/__tests__/oauth-state.service.spec.ts'];
      if (JSON.stringify(plan.accepted) !== JSON.stringify(want)) return 'accepted: ' + JSON.stringify(plan.accepted);
      if (plan.rejected.length !== 2 || !plan.rejected.every((r) => /poza zakresem/.test(r.reason))) return 'rejected: ' + JSON.stringify(plan.rejected);
      return null;
    },
  },
  {
    name: 'probe-pathspec-for-file-scope-includes-python-companions',
    run() {
      const p = c.buildProbePrompt(ARGS, { id: 'engine-match', dirs: ['engine/scope_match.py'], checks: [], tests: true });
      for (const g of ["scope_match.*.spec.*", "scope_match.*.test.*", "test_scope_match.*", "scope_match_test.*"]) {
        if (!p.includes(":(glob)**/engine/" + g + "'")) return 'brak pathspecu towarzyszącego: ' + g;
      }
      return null;
    },
  },
  // ── marketing-hub TS-MH-006, testing:knowledge (2x z rzędu, ten sam objaw): "ostatnie 40
  // linii" gubiło błąd w zakresie warstwy, gdy log kończył się ostrzeżeniami z shared/ ──────
  {
    name: 'probe-prompt-greps-own-scope-before-tail-fallback',
    run() {
      const p = c.buildProbePrompt(ARGS, L.testing);
      if (!/NAJPIERW `grep -hE '/.test(p)) return 'brak grepa po własnym zakresie przed tail';
      if (!new RegExp('grep -hE \'' + 'src/__tests__/'.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\\\$&') + '\'').test(p)) {
        return 'wzorzec grepa nie zawiera dirs warstwy testowej';
      }
      if (!/dopiero gdy ten grep nic nie znajdzie/i.test(p)) return 'brak fallbacku do pełnego tail, gdy grep pusty';
      const noDirs = c.buildProbePrompt(ARGS, { id: 'whole', dirs: [], checks: ['typecheck'] });
      if (/NAJPIERW `grep -hE '/.test(noDirs)) return 'warstwa bez dirs nie powinna dostać instrukcji grepa (nie ma czego zawężać)';
      if (!/zwróć ostatnie 40 linii w `tail`/.test(noDirs)) return 'warstwa bez dirs powinna zachować prosty fallback do tail';
      return null;
    },
  },
  {
    name: 'probe-prompt-handles-layer-without-checks',
    run() {
      const p = c.buildProbePrompt(ARGS, L['api-surface']);
      if (!/brak checks w runtime.yml/.test(p)) return 'warstwa bez checks nie jest jawnie raportowana';
      return null;
    },
  },
  // ── ORC-016: checks zawężone do pakietu w monorepo (feature-flags TASK-0010: goły
  // `npm run lint` → root `turbo run lint` → build WSZYSTKICH zależności upstream, w tym
  // packages/contracts, uszkodzone 2x w tym samym przebiegu, mimo że warstwa go nie dotykała) ──
  {
    name: 'probe-prompt-scopes-checks-to-package-root-in-monorepo',
    run() {
      const p = c.buildProbePrompt(ARGS, L.infrastructure);
      if (!/_pkgdir\(\)/.test(p)) return 'brak lookupu package.json dla warstwy z dirs';
      // ORC-085: check idzie przez `_chk <nazwa>`, które uruchamia go w `cd "$PKGROOT"`.
      if (!/_chk lint/.test(p) || !/cd "\$PKGROOT" && npm run "\$s"/.test(p)) return 'polecenie checka nie jest scope\'owane przez PKGROOT';
      if (!/PKGROOT wyjdzie jako "\."/.test(p)) return 'brak instrukcji zgłoszenia świadomego pełnego zakresu, gdy nie znaleziono package.json';
      const noDirs = c.buildProbePrompt(ARGS, { id: 'whole', dirs: [], checks: ['typecheck'] });
      if (/_pkgdir\(\)/.test(noDirs)) return 'warstwa bez dirs nie powinna dostać lookupu (nie ma czego zawężać)';
      if (!/^npm run typecheck/m.test(noDirs)) return 'warstwa bez dirs powinna zachować goły npm run';
      return null;
    },
  },

  // ── ślad cichej śmierci przekazany do kolejnej próby ──────────────────────────
  {
    name: 'silent-death-signal-reaches-next-attempt',
    run() {
      const p = c.buildImplPrompt(ARGS, L.infrastructure, 2, 'naruszenie X', 1);
      if (!/BEZ wyniku/.test(p)) return 'kolejna próba nie wie o cichej śmierci poprzedniej';
      if (!/SPRAWDŹ ich stan przed edycją/.test(p)) return 'brak ostrzeżenia o częściowo zmienionym drzewie';
      if (!/naruszenie X/.test(p)) return 'naruszenia z verify nie trafiły do promptu naprawczego';
      return null;
    },
  },

  // ── bramka końcowa ────────────────────────────────────────────────────────────
  {
    name: 'final-gate-prompt-covers-whole-change',
    run() {
      const p = c.buildFinalGatePrompt(ARGS, ARGS.checks.finalGate, ['src/a.ts', 'src/b.ts']);
      if (!/CAŁOŚĆ zmiany/.test(p)) return 'bramka końcowa nie deklaruje zakresu całościowego';
      if (!/typecheck, lint, test/.test(p)) return 'suma checks nie trafiła do bramki końcowej';
      if (!/ZAKAZ COFANIA/.test(p)) return 'bramka końcowa bez zakazu cofania';
      // feature-flags TASK-0010: bramka końcowa nie miała kanału na decyzje człowieka
      // adresujące unverified_scope (2/4 eskalacji ORC-069 tego przebiegu były na final-gate)
      if (!/DECYZJE ZATWIERDZONE PRZEZ CZŁOWIEKA/.test(p)) return 'bramka końcowa nie widzi a.task.decisions';
      if (!/D1 temat: wybór A/.test(p)) return 'decyzja z fixture nie została wyrenderowana w treści';
      const noDecisions = c.buildFinalGatePrompt({ ...ARGS, task: { ...ARGS.task, decisions: [] } }, ARGS.checks.finalGate, ['src/a.ts']);
      if (/DECYZJE ZATWIERDZONE/.test(noDecisions)) return 'brak decyzji powinien pominąć cały akapit, nie renderować pusty';
      return null;
    },
  },

  // ── schematy ──────────────────────────────────────────────────────────────────
  {
    name: 'impl-schema-has-no-self-grading-field',
    run() {
      const props = Object.keys(c.IMPL_SCHEMA.properties);
      const grading = props.filter((k) => /^(verdict|status|passed|success|ok|compliant|quality|score|approved)$/.test(k));
      if (grading.length) return 'schema implementera ocenia własną pracę: ' + grading.join(',');
      if (!props.includes('changed_files')) return 'schema implementera nie zwraca listy zmienionych plików';
      if (!c.VERDICT_SCHEMA.properties.verdict) return 'schema weryfikatora bez pola verdict';
      if (!c.CHECKS_SCHEMA.properties.newTestBlocks) return 'schema sondy bez pomiaru przyrostu';
      // Agent widzi tylko schemat — bez `description` nie wie, kiedy zgłaszać odstępstwo (ADR 0011 B2).
      for (const [name, s] of [['IMPL_SCHEMA', c.IMPL_SCHEMA], ['VERDICT_SCHEMA', c.VERDICT_SCHEMA]]) {
        const d = s.properties.deviation_note && s.properties.deviation_note.description;
        if (!d || !/obcego języka/.test(d) || !/nie ma pracy/.test(d)) return name + '.deviation_note bez opisu przypadków zgłoszenia';
      }
      return null;
    },
  },
  // ── nowe pliki: bramka, diff-sonda i przyrost (TS-AIG-015, TS-MH-003/005) ─────────
  {
    name: 'tree-command-sees-untracked-and-staged-files',
    run() {
      const cmd = c.treeFilesCmd();
      if (!/git diff --name-only HEAD/.test(cmd)) return 'lista plików nie porównuje z HEAD (plik "A" niewidoczny): ' + cmd;
      if (!/git ls-files --others --exclude-standard/.test(cmd)) return 'lista plików bez nieśledzonych: ' + cmd;
      if (!/git diff --name-only abc123/.test(c.treeFilesCmd('abc123'))) return 'baza przebiegu zignorowana';
      if (c.buildDiffProbePrompt('abc123').indexOf(c.treeFilesCmd('abc123')) === -1) return 'diff-sonda używa innego polecenia niż bramka';
      if (/status --short/.test(c.buildDiffProbePrompt())) return 'diff-sonda nadal na git status --short (zwija katalogi)';
      return null;
    },
  },
  {
    name: 'new-files-visible-in-real-git-tree-untracked-A-AM',
    run() {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orch-tree-'));
      const sh = (cmd) => spawnSync('bash', ['-c', cmd], { cwd: dir, encoding: 'utf8' });
      try {
        sh('git init -q && git config user.email t@t && git config user.name t && mkdir -p src/__tests__ && echo x > README && git add README && git commit -qm init');
        fs.writeFileSync(path.join(dir, 'src/__tests__/a.spec.ts'), "describe('a', () => {\n  it('x', () => {})\n  it.each([1])('y', () => {})\n})\n");
        const probe = c.buildProbePrompt(ARGS, L.testing);
        const countLine = probe.split('\n').find((l) => /^\s*git (add -N|ls-files -o)/.test(l));
        if (!countLine) return 'brak polecenia liczącego przyrost';
        const states = [['untracked', ''], ['A', 'git add -A'], ['AM', "echo \"  it('z', () => {})\" >> src/__tests__/a.spec.ts"]];
        for (const [name, prep] of states) {
          if (prep) sh(prep);
          const files = sh(c.treeFilesCmd()).stdout;
          if (!/src\/__tests__\/a\.spec\.ts/.test(files)) return 'stan ' + name + ': bramka nie widzi nowego pliku (' + files.trim() + ')';
          const n = Number(sh(countLine.trim()).stdout.trim());
          if (!(n >= 3)) return 'stan ' + name + ': przyrost bloków = ' + n + ' (oczekiwane >= 3, w tym it.each)';
        }
        return null;
      } finally {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    },
  },

  // ── fałszywe GO: no-op po czerwonej sondzie (TS-MH-005) ───────────────────────────
  {
    name: 'noop-after-red-probe-is-blocked-not-go',
    run() {
      const b = c.blockedByPrior(L.infrastructure, 'typecheck: fail\nsrc/domain/x.ts(3): TS2322', 'POZA ZAKRESEM: src/domain/x.ts:3');
      if (!b || b.status !== 'BLOCKED_BY_PRIOR') return 'no-op po czerwonej sondzie nie jest blokadą: ' + JSON.stringify(b);
      if (!/TS2322/.test(b.reason)) return 'powód blokady nie niesie wyniku sondy';
      if (!c.haltsRun('BLOCKED_BY_PRIOR')) return 'BLOCKED_BY_PRIOR nie zatrzymuje przebiegu';
      if (c.haltsRun('GO')) return 'GO zatrzymuje przebieg';
      if (c.blockedByPrior(L.infrastructure, null, 'nic do zrobienia') !== null) return 'no-op bez czerwieni zablokowany (powinien iść do weryfikatora)';
      const p = c.buildImplPrompt(ARGS, L.infrastructure, 2, 'deterministyczna bramka na czerwono', 0, 'typecheck: fail');
      if (!/CZERWONA SONDA/.test(p) || !/BLOCKED_BY_PRIOR/.test(p)) return 'implementer po czerwieni nie wie, jak zgłosić czerwień spoza zakresu';
      if (/CZERWONA SONDA/.test(c.buildImplPrompt(ARGS, L.infrastructure, 1, null, 0, null))) return 'reguła czerwonej sondy w pierwszej próbie';
      return null;
    },
  },
  {
    name: 'noop-verifier-sees-prior-violations',
    run() {
      const p = c.buildVerifierPrompt(ARGS, L.infrastructure, null, [], 'verify-noop', 'nic do zrobienia', '1. brak mappera X');
      if (!/brak mappera X/.test(p)) return 'weryfikator no-op nie widzi naruszeń z poprzedniej rundy';
      return null;
    },
  },

  // ── bramka końcowa: pliki z drzewa + karty (TS-MH-005) ───────────────────────────
  {
    name: 'final-gate-gets-tree-files-and-cards',
    run() {
      const files = c.finalFileList(['src/infra/a.ts', 'db/migrations/1.sql'], ['src/infra/a.ts', 'src/domain/b.ts']);
      if (JSON.stringify(files) !== JSON.stringify(['src/infra/a.ts', 'db/migrations/1.sql', 'src/domain/b.ts'])) return 'suma drzewo ∪ warstwy niepoprawna: ' + files.join(',');
      const withDirty = Object.assign({}, ARGS, { dirtyAtStart: ['notes.md'] });
      const p = c.buildFinalGatePrompt(withDirty, ['test'], files, 'tree');
      if (!/KARTA REPOZYTORIUM/.test(p) || !/KARTA KONWENCJE/.test(p)) return 'bramka końcowa bez kart wzorców';
      if (!/db\/migrations\/1\.sql/.test(p)) return 'plik z drzewa nie trafił do bramki';
      if (!/BRUDNE JUŻ PRZED startem[\s\S]*notes\.md/.test(p)) return 'brak listy plików brudnych przed startem';
      if (!/sonda drzewa nie zwróciła wyniku/.test(c.buildFinalGatePrompt(ARGS, [], files, 'layers'))) return 'brak ostrzeżenia o liście z raportów warstw';
      return null;
    },
  },

  // ── pliki towarzyszące i pod-warstwy (TS-MH-005) ─────────────────────────────────
  {
    name: 'companion-spec-belongs-to-file-scope',
    run() {
      const layer = { id: 'infrastructure', dirs: ['infrastructure/'], scope: { dirs: ['src/auth/role-permissions.map.ts'], reason: 'r' } };
      if (!c.layerTouches(layer, 'src/auth/role-permissions.adapter.spec.ts')) return 'spec obok pliku z zakresu poza zakresem';
      if (!c.layerTouches(layer, 'apps/api/src/auth/role-permissions.map.spec.ts')) return 'spec w monorepo (prefiks pakietu) poza zakresem';
      if (c.layerTouches(layer, 'src/auth/other.spec.ts')) return 'spec innego pliku zaliczony do zakresu';
      if (c.layerTouches(layer, 'src/billing/role-permissions.adapter.spec.ts')) return 'spec z innego katalogu zaliczony do zakresu';
      if (c.layerTouches(layer, 'src/auth/role-permissions.adapter.ts')) return 'nie-test obok zaliczony do zakresu';
      if (!/role-permissions\.\*\.spec\.\*/.test(c.buildProbePrompt(ARGS, Object.assign({}, layer, { tests: true, checks: [] })))) return 'sonda przyrostu nie liczy specu towarzyszącego';
      return null;
    },
  },
  // ── ORC-075: plik towarzyszący, którego katalog jednostka `tests: true` tego samego
  // przebiegu już pokrywa, to nie luka TEJ warstwy (grant-flow TS-RATE-003,
  // application:application: 3 eskalacje na "brak __tests__/handler.spec.ts", mimo że
  // domain-application-implementer ma zakaz pisania testów i unit 'testing:testing' z tym
  // samym przebiegu już deklaruje dirs pokrywające te same pliki) ─────────────────────────
  {
    name: 'scope-block-defers-companion-test-to-sibling-testing-unit',
    run() {
      const p = c.buildImplPrompt(ARGS, L.infrastructure, 1, null, 0);
      if (!/tests: true.*testing/.test(p) && !/testing.*tests: true/.test(p) && !/\(testing\)/.test(p)) {
        return 'warstwa nietestowa nie widzi odesłania do jednostki testing (tests: true) tego przebiegu';
      }
      if (!/to JEJ praca, nie luka tej warstwy/.test(p)) return 'brak jawnej deferencji pliku towarzyszącego';
      const pTesting = c.buildVerifierPrompt(ARGS, L.testing, null, ['src/__tests__/a.spec.ts'], 'implement');
      if (/to JEJ praca, nie luka tej warstwy/.test(pTesting)) return 'jednostka testing nie powinna dostać deferencji do samej siebie';
      const noSiblings = { task: ARGS.task, layers: [L.infrastructure] };
      const pNoSiblings = c.buildImplPrompt(noSiblings, L.infrastructure, 1, null, 0);
      if (/to JEJ praca, nie luka tej warstwy/.test(pNoSiblings)) return 'bez jednostki tests:true w przebiegu deferencja nie powinna się pojawić';
      return null;
    },
  },
  {
    name: 'unit-sub-layer-gets-base-layer-cards',
    run() {
      const sub = { id: 'infrastructure:audience', base: 'infrastructure', dirs: ['src/infrastructure/'], scope: { dirs: ['contexts/audience/'], reason: 'unit' } };
      if (!/KARTA REPOZYTORIUM/.test(c.buildImplPrompt(ARGS, sub, 1, null, 0))) return 'pod-warstwa nie dostała kart warstwy bazowej';
      if (!/KARTA REPOZYTORIUM/.test(c.buildVerifierPrompt(ARGS, sub, null, ['x'], 'implement'))) return 'weryfikator pod-warstwy bez kart warstwy bazowej';
      return null;
    },
  },

  // ── ORC-137: tail sondy to cytat, nie streszczenie ─────────────────────────────────────
  {
    name: 'probe-prompt-demands-verbatim-tail-with-file-header',
    run() {
      const p = c.buildProbePrompt(ARGS, { id: 'infrastructure', dirs: ['src/infrastructure/'], checks: ['typecheck', 'lint'] });
      if (!/`tail` to CYTAT/.test(p) || !/bez streszczania/.test(p)) return 'prompt sondy nie wymusza dosłownego tail';
      if (!/RAZEM z tą linią nagłówkową/.test(p)) return 'brak polecenia kopiowania linii nagłówkowej pliku (eslint stylish)';
      if (!/nie zgaduj/i.test(p)) return 'brak zakazu zgadywania, do którego pliku należy błąd';
      const bare = c.buildProbePrompt(ARGS, { id: 'bare', dirs: ['src/x/'], checks: [] });
      if (!/CYTAT/.test(bare)) return 'warstwa bez checks też zwraca tail — instrukcja musi być i tam';
      return null;
    },
  },

  // ── ORC-135: usuwanie plików przez implementera bez Bash ───────────────────────────────
  {
    name: 'deletion-plan-accepts-layer-paths-and-rejects-the-rest',
    run() {
      const layer = { id: 'domain', dirs: ['src/domain/'] };
      const plan = c.deletionPlan(layer, [
        'src/domain/block-cache.port.ts',
        './src/domain/block-cache.spec.ts',
        'src/domain/block-cache.port.ts',
        'src/infrastructure/other.ts',
        '/etc/passwd',
        'src/domain/../../secret.ts',
        'src/domain/a b.ts',
        'src/domain/x;rm -rf ~.ts',
        'src/domain/mine.ts',
        '',
      ], ['src/domain/mine.ts']);
      const want = ['src/domain/block-cache.port.ts', 'src/domain/block-cache.spec.ts'];
      if (JSON.stringify(plan.accepted) !== JSON.stringify(want)) return 'accepted: ' + JSON.stringify(plan.accepted);
      const why = Object.fromEntries(plan.rejected.map((r) => [r.path, r.reason]));
      if (!/poza zakresem/.test(why['src/infrastructure/other.ts'] || '')) return 'ścieżka spoza dirs warstwy nie odrzucona: ' + JSON.stringify(why);
      if (!/bezwzględna/.test(why['/etc/passwd'] || '')) return 'ścieżka bezwzględna nie odrzucona';
      if (!/\.\./.test(why['src/domain/../../secret.ts'] || '')) return 'ścieżka z .. nie odrzucona';
      if (!why['src/domain/a b.ts'] || !why['src/domain/x;rm -rf ~.ts']) return 'spacja albo metaznak powłoki nie odrzucone';
      if (!/brudny/.test(why['src/domain/mine.ts'] || '')) return 'plik brudny przed startem (ORC-124) nie odrzucony';
      if (c.deletionPlan(layer, undefined, undefined).accepted.length) return 'brak deleted_files powinien dać pusty plan';
      return null;
    },
  },
  {
    name: 'delete-step-is-one-quoted-git-rm-and-staging-skips-deleted',
    run() {
      const cmd = c.deleteFilesCmd(['src/domain/a.ts', 'src/domain/a.spec.ts']);
      if (!/^git rm -q -f --ignore-unmatch -- 'src\/domain\/a\.ts' 'src\/domain\/a\.spec\.ts'; rm -f -- /.test(cmd)) return 'polecenie: ' + cmd;
      if (!/for f in 'src\/domain\/a\.ts' 'src\/domain\/a\.spec\.ts'; do \[ -e "\$f" \] \|\| echo "\$f"; done$/.test(cmd)) return 'brak pętli weryfikującej: ' + cmd;
      if (!/NIC więcej/.test(c.buildDeletePrompt(['src/domain/a.ts']))) return 'prompt kroku usuwania nie zakazuje dodatkowej pracy';
      const staged = c.stageableFiles(['src/domain/a.ts', 'src/domain/b.ts'], [], ['src/domain/b.ts'], ['src/domain/a.ts']);
      if (JSON.stringify(staged) !== JSON.stringify(['src/domain/b.ts'])) return 'usunięty plik trafił do `git add`: ' + JSON.stringify(staged);
      if (c.stageableFiles(['src/domain/a.ts'], [], [], undefined).length !== 1) return 'bez listy usuniętych staging musi działać jak dotąd';
      return null;
    },
  },
  {
    name: 'implementer-and-verifier-prompts-know-about-deleted-files',
    run() {
      const layer = ARGS.layers[1];
      const impl = c.buildImplPrompt(ARGS, layer, 1, null, 0);
      if (!/deleted_files/.test(impl) || !/export \{\}/.test(impl)) return 'prompt implementera nie opisuje deleted_files i zakazu tombstone';
      if (!/USUNIĘTE PLIKI/.test(c.buildVerifierPrompt(ARGS, layer, null, [], 'implement', undefined, undefined, ['src/infrastructure/a.ts']))) return 'weryfikator nie dostał listy usuniętych';
      if (/USUNIĘTE PLIKI/.test(c.buildVerifierPrompt(ARGS, layer, null, ['x'], 'implement'))) return 'pusta lista usuniętych nie może dodawać akapitu';
      if (!/USUNIĘTE celowo/.test(c.buildFinalGatePrompt(ARGS, [], ['x'], 'tree', [], null, ['src/infrastructure/a.ts']))) return 'bramka końcowa nie dostała listy usuniętych';
      const src = fs.readFileSync(TEMPLATE, 'utf8');
      if (!/const IMPL_SCHEMA = \{[\s\S]*?deleted_files: \{ type: 'array'[\s\S]*?\n\}/.test(src)) return 'IMPL_SCHEMA bez pola deleted_files';
      if (!/await applyDeletions\(layer, impl, String\(attempt\)\)/.test(src)) return 'pętla warstwy nie wywołuje kroku usuwania';
      return null;
    },
  },

  // ── ORC-140: wbudowana kontrola conformance ────────────────────────────────────
  {
    name: 'conformance-command-is-built-by-code-with-scope-sha-and-safe-skips',
    run() {
      const sha = 'a'.repeat(40);
      const args = { ...ARGS, baseSha: sha, conformance: { tool: '/opt/cp/tools/conformance/check.mjs' },
        dirtyAtStart: ['src/a.ts', 'x y.ts', 'a;rm -rf x.ts', '../etc/passwd', '-rf', '/abs/path.ts', 'ok/dir/b.ts'] };
      const cmd = c.conformanceCommand(args, { id: 'application', dirs: ['application/', 'src/ctx/$(id)/', 'app/(group)/[id]/zażółć gęślą/'], checks: ['conformance'] });
      if (!cmd.startsWith('node "/opt/cp/tools/conformance/check.mjs" --changed --ratchet')) return 'zła baza komendy: ' + cmd;
      if (!cmd.includes('--baseline-ref ' + sha)) return 'brak przypiętego SHA startu: ' + cmd;
      if (!cmd.includes("--only 'application/'")) return 'brak zakresu warstwy: ' + cmd;
      if (!cmd.includes("--skip 'src/a.ts'") || !cmd.includes("--skip 'ok/dir/b.ts'")) return 'brak plików brudnych przed startem: ' + cmd;
      if (!cmd.includes("--only 'app/(group)/[id]/zażółć gęślą/'") || !cmd.includes("--skip 'x y.ts'")) return 'ścieżki z nawiasami, spacją i Unicode odrzucone: ' + cmd;
      for (const bad of ['rm -rf', '$(id)', '../etc', "'-rf'", '/abs/path.ts']) if (cmd.includes(bad)) return 'niebezpieczna ścieżka przeszła do powłoki: ' + bad + ' w ' + cmd;
      return null;
    },
  },
  {
    name: 'conformance-command-caps-the-number-of-skips-and-omits-invalid-sha',
    run() {
      const many = Array.from({ length: 200 }, (_, i) => 'src/f' + i + '.ts');
      const cmd = c.conformanceCommand({ ...ARGS, baseSha: 'nie-sha', conformance: { tool: '/opt/cp/check.mjs' }, dirtyAtStart: many }, { id: 'final', dirs: [], checks: ['conformance'] });
      const n = (cmd.match(/--skip /g) || []).length;
      if (n !== 60) return 'skip: ' + n + ', oczekiwano limitu 60';
      if (cmd.includes('--baseline-ref')) return 'niepoprawny SHA trafił do komendy';
      return null;
    },
  },
  {
    name: 'conformance-command-without-tool-path-is-loud-exit-3-not-silent-success',
    run() {
      const cmd = c.conformanceCommand({ ...ARGS }, { id: 'application', dirs: ['application/'], checks: ['conformance'] });
      if (!/exit 3/.test(cmd) || !/a\.conformance\.tool/.test(cmd)) return 'brak głośnego exit 3: ' + cmd;
      return null;
    },
  },

  // ── ORC-149: testy tylko przez tools/scoped-tests (pnpm test:{integration|e2e} <pliki>), nigdy cała suita ─────────────
  {
    name: 'scoped-tests-command-carries-base-sha-and-layer-scope',
    run() {
      const args = { ...ARGS, baseSha: 'c'.repeat(40), scopedTests: { tool: '/opt/cp/tools/scoped-tests/run.mjs' } };
      const cmd = c.scopedTestsCommand(args, { id: 'testing', dirs: ['__tests__/', 'src/$(id)/'], checks: ['test'] });
      if (!cmd.startsWith('node "/opt/cp/tools/scoped-tests/run.mjs"')) return 'zła baza komendy: ' + cmd;
      if (!cmd.includes('--base ' + 'c'.repeat(40))) return 'brak --base z SHA startu';
      if (!cmd.includes("--only '__tests__'") && !cmd.includes("--only '__tests__/'")) return 'brak zakresu warstwy: ' + cmd;
      if (cmd.includes('$(id)')) return 'ścieżka z podstawieniem powłoki weszła do komendy';
      return null;
    },
  },
  {
    name: 'scoped-tests-without-tool-path-is-loud-exit-3-never-full-suite',
    run() {
      const cmd = c.scopedTestsCommand({ ...ARGS }, { id: 'testing', dirs: ['__tests__/'], checks: ['test'] });
      if (!/exit 3/.test(cmd) || !/a\.scopedTests\.tool/.test(cmd)) return 'brak głośnego exit 3: ' + cmd;
      if (/npm run|pnpm test/.test(cmd)) return 'awaryjna ścieżka nie może uruchamiać suity: ' + cmd;
      return null;
    },
  },
  {
    name: 'probe-prompt-never-runs-npm-run-test-and-dedupes-expanded-test-checks',
    run() {
      const args = { ...ARGS, baseSha: 'd'.repeat(40), scopedTests: { tool: '/opt/cp/tools/scoped-tests/run.mjs' } };
      const p = c.buildProbePrompt(args, { id: 'testing', dirs: ['apps/api/__tests__/'], checks: ['typecheck', 'test', 'test:api', 'test:contracts'], tests: true });
      const bezZakazu = p.replace(/NIGDY nie uruchamiaj testów inaczej[^]*?zablokuje\./, '');
      if (/npm run test|_chk test/.test(bezZakazu)) return 'sonda nadal woła npm run test (cała suita)';
      const n = (p.match(/tools\/scoped-tests\/run\.mjs" --base/g) || []).length;
      if (n !== 1) return 'trzy checki test* powinny dać JEDNĄ komendę scoped-tests, jest ' + n;
      if (!/Komenda z `tools\/scoped-tests\/run\.mjs` → pole `tests`/.test(p)) return 'brak mapowania komendy na pole tests';
      if (!/--files <ścieżki z `testFailFiles`>/.test(p)) return 'ponowienie padających plików nie idzie przez narzędzie (--files)';
      return null;
    },
  },
  {
    name: 'probe-prompt-keeps-literal-test-commands-untouched',
    run() {
      const p = c.buildProbePrompt({ ...ARGS, scopedTests: { tool: '/opt/cp/tools/scoped-tests/run.mjs' } }, { id: 'api', dirs: ['app/'], checks: ['make typecheck'], tests: false });
      if (p.includes('run.mjs" --base')) return 'komenda dosłowna bez test* nie powinna dostać komendy scoped-tests';
      return null;
    },
  },
  {
    name: 'probe-prompt-expands-bare-conformance-and-maps-its-own-field',
    run() {
      const args = { ...ARGS, baseSha: 'b'.repeat(40), conformance: { tool: '/opt/cp/tools/conformance/check.mjs' } };
      const p = c.buildProbePrompt(args, { id: 'application', dirs: ['application/'], checks: ['typecheck', 'conformance'], tests: false });
      if (/npm run conformance/.test(p) || /_chk conformance/.test(p)) return 'gołe id conformance poszło jako skrypt package.json';
      if (!p.includes('tools/conformance/check.mjs" --changed --ratchet')) return 'komenda conformance nie trafiła do sondy';
      if (!/pole `conformance`/.test(p) || !/conformanceReport/.test(p)) return 'brak mapowania na własne pole i raportu dosłownego';
      if (!/check-application-2\.log/.test(p)) return 'raport czytany ze złego logu (conformance jest drugą komendą)';
      return null;
    },
  },
  {
    name: 'red-conformance-is-red-in-every-decision-function',
    // test behawioralny strażnika: sonda zielona poza conformance NIGDY nie daje zieleni, odroczenia ani flaky
    run() {
      const probe = { typecheck: 'pass', tests: 'pass', lint: 'pass', conformance: 'fail', conformanceReport: '✗ NEW a.ts:1 [CH-NO-THROW] M.m — throw' };
      if (!c.probeIsRed(probe)) return 'probeIsRed nie widzi conformance';
      if (c.probeHasGreenEvidence(probe)) return 'probeHasGreenEvidence: czerwone conformance policzone jako dowód zieleni';
      const layer = { id: 'application', dirs: ['application/'] };
      const red = { ...probe, typecheck: 'fail', tsErrors: "src/later/x.ts(1,1): error TS2322: x" };
      if (c.typecheckRedIsLaterLayers(red, layer, [layer])) return 'typecheckRedIsLaterLayers odroczył czerwień przy czerwonym conformance';
      const tred = { ...probe, tests: 'fail', testFailFiles: 'FAIL src/later/x.spec.ts', testFilesFailed: 1, testsRerunPassed: true };
      if (c.testsRedIsLaterLayers(tred, layer, [layer])) return 'testsRedIsLaterLayers odroczył czerwień przy czerwonym conformance';
      if (c.testsFlakyUnderLoad(tred)) return 'testsFlakyUnderLoad uznał testy za flaky przy czerwonym conformance';
      if (c.probeCrashed({ ...probe, tail: 'EXIT:137 Killed' }) === null) return 'probeCrashed ignoruje czerwień z conformance';
      return null;
    },
  },
  {
    name: 'no-probe-field-comparison-to-fail-forgets-conformance',
    // test strażnik (statyczny): każda linia kodu porównująca pole sondy (dowolna zmienna) z 'fail' musi też obsługiwać
    // conformance, inaczej dopisanie pola sondy zostanie po cichu pominięte w tym miejscu. Komentarz nie liczy się jako obsługa.
    run() {
      const src = fs.readFileSync(TEMPLATE, 'utf8').split('\n');
      const offenders = [];
      src.forEach((line, i) => {
        const code = line.replace(/\/\/.*$/, '');
        const cmp = /\.(?:typecheck|tests|lint)\s*[!=]==\s*'fail'/.test(code) || /\w\[[^\]]+\]\s*[!=]==\s*'fail'/.test(code) || /\[\s*'fail'\s*[,\]]/.test(code);
        if (cmp && !/conformance/.test(code)) offenders.push((i + 1) + ': ' + line.trim().slice(0, 100));
      });
      return offenders.length ? 'porównania z "fail" bez conformance:\n  ' + offenders.join('\n  ') : null;
    },
  },
  {
    name: 'final-probe-skipped-conformance-is-reported-and-summary-shows-it',
    run() {
      const probe = { typecheck: 'pass', tests: 'pass', conformance: 'skipped' };
      const sk = c.finalProbeSkippedFields(['typecheck', 'test', 'conformance'], probe);
      if (JSON.stringify(sk) !== JSON.stringify(['conformance'])) return 'skipped conformance niezgłoszone: ' + JSON.stringify(sk);
      if (!/conformance=skipped/.test(c.finalProbeSummary(probe))) return 'podsumowanie sondy nie pokazuje conformance';
      return null;
    },
  },
  {
    name: 'conformance-violations-are-parsed-from-the-literal-report',
    run() {
      const probe = { conformance: 'fail', conformanceReport: 'CONFORMANCE REPORT\n  ✗ NEW src/a/handler.ts:12 [CH-NO-THROW] H.run — throw new Error(\'x\')\n      throw in a command handler\n  ○ excepted x' };
      const v = c.conformanceViolations(probe);
      if (v.length !== 1 || !v[0].startsWith('src/a/handler.ts:12 [CH-NO-THROW]')) return 'zły parsing: ' + JSON.stringify(v);
      if (c.conformanceViolations({ conformance: 'fail' }).length !== 1) return 'fail bez raportu musi dać jedno ustalenie awaryjne';
      if (!c.conformanceFixText(probe).includes('Result.fail')) return 'tekst poprawki bez wskazówki Result.fail';
      return null;
    },
  },
  {
    name: 'conformance-scope-reports-what-it-dropped-instead-of-narrowing-silently',
    run() {
      const many = Array.from({ length: 65 }, (_, i) => 'src/f' + i + '.ts');
      const sc = c.conformanceScope({ dirtyAtStart: many.concat(["bad'quote.ts", 'x;y.ts']) }, { id: 'u', dirs: ['ok/dir/', 'bad|dir/', '../up/'] });
      if (JSON.stringify(sc.only) !== JSON.stringify(['ok/dir/'])) return 'only: ' + JSON.stringify(sc.only);
      if (sc.droppedOnly.length !== 2) return 'droppedOnly: ' + JSON.stringify(sc.droppedOnly);
      if (sc.skip.length !== 60 || sc.truncatedSkip !== 5 || sc.droppedSkip.length !== 2) return 'skip=' + sc.skip.length + ' truncated=' + sc.truncatedSkip + ' dropped=' + sc.droppedSkip.length;
      if (c.conformanceBaseShaOk({ baseSha: 'x' }) || !c.conformanceBaseShaOk({ baseSha: 'c'.repeat(40) })) return 'conformanceBaseShaOk';
      return null;
    },
  },
  {
    name: 'missing-conformance-field-counts-as-blind-probe-in-final-gate',
    run() {
      const sk = c.finalProbeSkippedFields(['typecheck', 'conformance'], { typecheck: 'pass', tests: 'pass' });
      if (JSON.stringify(sk) !== JSON.stringify(['conformance'])) return 'brak pola conformance niezgłoszony: ' + JSON.stringify(sk);
      if (c.finalProbeSkippedFields(['typecheck'], { typecheck: 'pass', tests: 'pass' }).length) return 'brak pola zgłoszony, choć conformance nie jest w checks';
      return null;
    },
  },
  {
    name: 'conformance-report-parser-tolerates-prefixes-and-keeps-file-line',
    run() {
      const probe = { conformance: 'fail', conformanceReport: '- ✗ NEW src/a/handler.ts:3 [CH-NO-THROW] H.m — throw\n> ✗ src/b/handler.ts:9 [CH-NO-BULLMQ] H — import\n     ✗ NEW src/c/handler.ts:1 [CONFIG-CHANGED] (config) — zmieniono' };
      const v = c.conformanceViolations(probe);
      if (v.length !== 3 || !v[0].startsWith('src/a/handler.ts:3') || !v[1].startsWith('src/b/handler.ts:9') || !v[2].startsWith('src/c/handler.ts:1')) return 'zły parsing: ' + JSON.stringify(v);
      return null;
    },
  },
  // ── TASK-ORC-LINT-DELEGATION-001 (E1): kontrola `lint-ratchet` ──────────────────────────────────────────
  {
    name: 'lint-ratchet-expands-to-literal-command-with-scope-and-own-report-field',
    run() {
      for (const yes of ['lint-ratchet', ' lint-ratchet ', 'node "/x/tools/lint-ratchet/run.mjs" --script a']) if (!c.isLintRatchetCheck(yes)) return `„${yes}" nierozpoznane`;
      for (const no of ['lint', 'lint:ddd', 'lint:ddd:ratchet', 'shadow:lint-ratchet', 'conformance', '']) if (c.isLintRatchetCheck(no)) return `„${no}" rozpoznane jako lint-ratchet`;
      const sha = 'a'.repeat(40);
      const a = { ...ARGS, baseSha: sha, dirtyAtStart: ['x/dirty.ts'], projectLint: { tool: '/opt/cp/tools/lint-ratchet/run.mjs', script: 'lint:ddd:ratchet', filesMatch: '^(src|test)/.*\\.ts$' } };
      const layer = { id: 'application', dirs: ['src/application/'], checks: ['typecheck', 'lint-ratchet'] };
      const cmd = c.lintRatchetCommand(a, layer);
      const want = `node "/opt/cp/tools/lint-ratchet/run.mjs" --script lint:ddd:ratchet --base ${sha} --match '^(src|test)/.*\\.ts$' --only 'src/application/' --skip 'x/dirty.ts'`;
      if (cmd !== want) return 'komenda: ' + cmd;
      const p = c.buildProbePrompt(a, layer);
      if (!p.includes(want + ' > /tmp/check-application-2.log')) return 'sonda nie dostała komendy dosłownej z własnym logiem';
      if (/npm run lint-ratchet|_chk lint-ratchet/.test(p)) return 'id lint-ratchet poszło jak skrypt package.json';
      if (!/pole `projectLint`/.test(p) || !/NIGDY nie trafia do `lint`, `typecheck`, `tests` ani `conformance`/.test(p) || !/`projectLintReport`/.test(p)) return 'brak instrukcji mapowania na projectLint';
      if (!/head -120 \/tmp\/check-application-2\.log/.test(p)) return 'raport dosłowny nie wskazuje właściwego logu';
      return null;
    },
  },
  {
    name: 'layer-without-lint-ratchet-gets-an-unchanged-probe-prompt',
    run() {
      // projekt bez wpisu działa jak dziś: żadnego śladu nowej kontroli w prompcie sondy
      const a = { ...ARGS, projectLint: { tool: '/opt/cp/tools/lint-ratchet/run.mjs', script: 'lint:ddd:ratchet' } };
      for (const checks of [['typecheck'], ['typecheck', 'lint'], ['typecheck', 'conformance'], ['typecheck', 'test'], []]) {
        const p = c.buildProbePrompt(a, { id: 'application', dirs: ['src/application/'], checks });
        if (/lint-ratchet|projectLint/.test(p)) return 'prompt bez lint-ratchet zawiera jego ślad: ' + JSON.stringify(checks);
      }
      return null;
    },
  },
  // ── TASK-ORC-LINT-DELEGATION-001 (E2a): delegowanie reguł z weryfikatora warstwy do lintu ─────────────────
  {
    name: 'delegation-off-without-list-or-without-lint-ratchet-check-leaves-the-verifier-prompt-untouched',
    run() {
      const layer = { id: 'application', dirs: ['src/application/'], checks: ['typecheck', 'lint-ratchet'] };
      const probe = { typecheck: 'pass', tests: 'pass', projectLint: 'pass' };
      const base = c.buildVerifierPrompt(ARGS, layer, probe, ['src/application/a.ts'], 'verify');
      const none = c.delegationFor(ARGS, layer, probe);
      if (none.mode !== 'off' || none.rules.length) return 'bez listy tryb ≠ off: ' + JSON.stringify(none);
      const withList = { ...ARGS, patterns: DELEGATION_PATTERNS, delegation: { rules: ['command-handler-pattern_summary#CH5'], holdout: 0.2 } };
      const noCheck = c.delegationFor(withList, { ...layer, checks: ['typecheck'] }, probe);
      if (noCheck.mode !== 'off') return 'warstwa bez lint-ratchet w checks dostała tryb ' + noCheck.mode;
      if (c.buildVerifierPrompt(ARGS, layer, probe, ['src/application/a.ts'], 'verify', undefined, undefined, undefined, none) !== base) return 'tryb off zmienia prompt';
      return null;
    },
  },
  {
    name: 'delegation-on-gives-the-verifier-the-list-a-do-not-repeat-instruction-and-the-lint-miss-escape-hatch',
    run() {
      const layer = { id: 'application', dirs: ['src/application/'], checks: ['typecheck', 'lint-ratchet'] };
      const probe = { typecheck: 'pass', tests: 'pass', projectLint: 'pass' };
      const a = { ...ARGS, patterns: DELEGATION_PATTERNS, delegation: { rules: ['command-handler-pattern_summary#CH5'], holdout: 0 } };
      const d = c.delegationFor(a, layer, probe);
      if (d.mode !== 'on' || d.rules.join() !== 'command-handler-pattern_summary#CH5') return 'tryb ' + d.mode + ' ' + JSON.stringify(d.rules);
      const p = c.buildVerifierPrompt(a, layer, probe, ['src/application/a.ts'], 'verify', undefined, undefined, undefined, d);
      if (!/command-handler-pattern_summary#CH5/.test(p)) return 'prompt bez listy reguł';
      if (!/nie powtarzaj/i.test(p) || !/\[lint_miss\]/.test(p)) return 'brak instrukcji „nie powtarzaj" albo znacznika lint_miss';
      if (!/KARTA HANDLER/.test(p)) return 'karty zniknęły z promptu (mają zostać)';
      if (!/blokuje jak każde inne/.test(p)) return 'lint_miss nie jest opisany jako blokujący';
      return null;
    },
  },
  {
    name: 'delegation-falls-back-to-full-scope-when-the-lint-check-was-skipped-or-missing',
    run() {
      const layer = { id: 'application', dirs: ['src/application/'], checks: ['typecheck', 'lint-ratchet'] };
      const a = { ...ARGS, patterns: DELEGATION_PATTERNS, delegation: { rules: ['command-handler-pattern_summary#CH5'], holdout: 0 } };
      for (const probe of [{ typecheck: 'pass', tests: 'pass', projectLint: 'skipped' }, { typecheck: 'pass', tests: 'pass' }, null]) {
        const d = c.delegationFor(a, layer, probe);
        if (d.mode !== 'fallback') return 'probe ' + JSON.stringify(probe) + ' → tryb ' + d.mode;
        const p = c.buildVerifierPrompt(a, layer, probe, ['src/application/a.ts'], 'verify', undefined, undefined, undefined, d);
        if (/SPRAWDZONE PRZEZ KOD|lint_miss/.test(p)) return 'fallback zostawił ślad delegacji w prompcie';
      }
      return null;
    },
  },
  {
    name: 'holdout-is-deterministic-capped-at-half-and-close-to-the-configured-share',
    run() {
      const probe = { typecheck: 'pass', tests: 'pass', projectLint: 'pass' };
      const mk = (holdout) => ({ ...ARGS, baseSha: 'abc123', patterns: DELEGATION_PATTERNS, delegation: { rules: ['command-handler-pattern_summary#CH5'], holdout } });
      const modeOf = (a, id) => c.delegationFor(a, { id, dirs: ['x/'], checks: ['lint-ratchet'] }, probe).mode;
      const ids = Array.from({ length: 1000 }, (_, i) => 'layer-' + i);
      const a20 = mk(0.2);
      const share = ids.filter((id) => modeOf(a20, id) === 'holdout').length / ids.length;
      if (share < 0.15 || share > 0.25) return 'udział holdout ' + share + ' daleko od 0,2';
      if (ids.some((id) => modeOf(a20, id) !== modeOf(a20, id))) return 'wybór nie jest deterministyczny';
      if (ids.some((id) => modeOf(mk(0), id) === 'holdout')) return 'holdout 0 nadal losuje grupę kontrolną';
      const wild = ids.filter((id) => modeOf(mk(0.9), id) === 'holdout').length / ids.length;
      if (wild > 0.56) return 'holdout nie jest obcięty do 0,5: ' + wild;
      return null;
    },
  },
  {
    name: 'delegation-ignores-rules-of-cards-this-verifier-does-not-receive',
    run() {
      const layer = { id: 'application', dirs: ['src/application/'], checks: ['lint-ratchet'] };
      const probe = { typecheck: 'pass', tests: 'pass', projectLint: 'pass' };
      const a = { ...ARGS, patterns: DELEGATION_PATTERNS, delegation: { rules: ['nie-ma-takiej-karty_summary#X1', 'command-handler-pattern_summary#CH5'], holdout: 0 } };
      const d = c.delegationFor(a, layer, probe);
      if (d.rules.join() !== 'command-handler-pattern_summary#CH5') return 'reguła cudzej karty weszła do listy: ' + JSON.stringify(d.rules);
      const only = c.delegationFor({ ...a, delegation: { rules: ['nie-ma-takiej-karty_summary#X1'], holdout: 0 } }, layer, probe);
      return only.mode === 'off' ? null : 'sama reguła nieobecnej karty dała tryb ' + only.mode;
    },
  },
  {
    name: 'layer-loop-records-the-delegation-mode-before-asking-the-verifier',
    run() {
      const src = fs.readFileSync(TEMPLATE, 'utf8');
      if (!/const dele = delegationFor\(a, layer, probe\)/.test(src)) return 'pętla warstwy nie wylicza trybu delegacji';
      if (!/report\.delegation = report\.delegation \|\| \[\]\)\.push\(\{ label: layer\.id \+ '-verify'/.test(src)) return 'tryb nie trafia do report.delegation z etykietą kroku weryfikatora';
      if (!/buildVerifierPrompt\(a, layer, probe, layerFiles, mode, undefined, undefined, layerDeleted, dele\)/.test(src)) return 'weryfikator warstwy nie dostaje trybu delegacji';
      // E2b (TASK-ORC-LINT-DELEGATION-002): bramka liczy własny tryb po sondzie bramki i zapisuje wpis przed KAŻDYM wywołaniem
      if (!/const gateDele = gateDelegationFor\(a, finalChecks, finalProbe\)/.test(src)) return 'pętla bramki nie wylicza trybu delegacji';
      for (const label of ['gateOpts.label', "'final-gate-retry' + (round === 1 ? '' : '-r2')", "'final-gate-restale' + roundTag"]) {
        if (!src.includes('noteGateDele(' + label + ')')) return 'brak wpisu delegacji przed wywołaniem bramki: ' + label;
      }
      if ((src.match(/buildFinalGatePrompt\(a, finalChecks, finalFiles, treeSource, report\.gaps, finalProbe, deletedAll, gateDele\)/g) || []).length !== 3) return 'nie każde z trzech wywołań bramki dostaje tryb delegacji';
      return null;
    },
  },
  ...leanCases(c),
  {
    name: 'lint-ratchet-without-config-or-with-unsafe-values-is-a-loud-skipped',
    run() {
      const layer = { id: 'application', dirs: ['src/application/'], checks: ['lint-ratchet'] };
      for (const [name, a] of [
        ['brak a.projectLint', { ...ARGS }],
        ['brak narzędzia', { ...ARGS, projectLint: { script: 'lint:r' } }],
        ['narzędzie z ..', { ...ARGS, projectLint: { tool: '/x/../y/run.mjs', script: 'lint:r' } }],
        ['brak skryptu', { ...ARGS, projectLint: { tool: '/x/run.mjs' } }],
        ['skrypt ze średnikiem', { ...ARGS, projectLint: { tool: '/x/run.mjs', script: 'lint:r;touch x' } }],
        ['skrypt ze spacją', { ...ARGS, projectLint: { tool: '/x/run.mjs', script: 'lint r' } }],
      ]) {
        const cmd = c.lintRatchetCommand(a, layer);
        if (!/^sh -c '.*exit 3'$/.test(cmd) || /touch/.test(cmd)) return `${name}: ${cmd}`;
      }
      // regex pliku z apostrofem nie trafia do powłoki (komenda wychodzi bez --match, nie z ucieczką)
      const cmd = c.lintRatchetCommand({ ...ARGS, projectLint: { tool: '/x/run.mjs', script: 'lint:r', filesMatch: "a'; touch x; echo '" } }, layer);
      if (/--match/.test(cmd) || /touch/.test(cmd)) return 'niebezpieczny regex wszedł do komendy: ' + cmd;
      return null;
    },
  },
  {
    name: 'red-project-lint-is-red-everywhere-and-skipped-is-not-green',
    run() {
      if (!c.probeIsRed({ typecheck: 'pass', tests: 'pass', projectLint: 'fail' })) return 'czerwony projectLint nie jest czerwienią sondy';
      if (c.probeIsRed({ typecheck: 'pass', tests: 'pass', projectLint: 'skipped' })) return 'skipped nie może być czerwienią';
      if (c.probeIsRed({ typecheck: 'pass', tests: 'pass', projectLint: 'pass' })) return 'pass nie może być czerwienią';
      // odroczenia (ORC-082/099/103) wymagają, żeby poza typecheckiem/testami nic nie było czerwone — projectLint też
      const flaky = { tests: 'fail', typecheck: 'pass', testsRerunPassed: true, testFailFiles: 'FAIL  src/a/x.spec.ts > suite > case', testFilesFailed: 1 };
      if (c.testsFlakyUnderLoad({ ...flaky, projectLint: 'fail' }) !== false) return 'testsFlakyUnderLoad ignoruje czerwony projectLint';
      if (c.testsFlakyUnderLoad(flaky) !== true) return 'fixture testsFlakyUnderLoad nie działa bez projectLint (test nic nie dowodzi)';
      const tc = { typecheck: 'fail', tsErrors: '' };
      if (c.typecheckDeferralMismatch({ ...tc, projectLint: 'fail' }) !== null) return 'typecheckDeferralMismatch ignoruje czerwony projectLint';
      if (typeof c.typecheckDeferralMismatch(tc) !== 'string') return 'fixture typecheckDeferralMismatch nie działa bez projectLint (test nic nie dowodzi)';
      const ts = c.CHECKS_SCHEMA.properties;
      if (JSON.stringify(ts.projectLint.enum) !== JSON.stringify(['pass', 'fail', 'skipped']) || ts.projectLintReport.type !== 'string') return 'CHECKS_SCHEMA bez projectLint';
      if (c.CHECKS_SCHEMA.required.includes('projectLint')) return 'projectLint nie może być wymagane (projekt bez kontroli)';
      return null;
    },
  },
  {
    name: 'project-lint-report-reaches-the-implementer-and-the-gate-verbatim',
    run() {
      const probe = { projectLint: 'fail', projectLintReport: 'REGRESJE (1)\n  src/a.handler.ts  juz/handler-extends-base  0 → 1  (linie: 42)' };
      const fix = c.lintRatchetFixText(probe);
      if (!fix.includes('src/a.handler.ts  juz/handler-extends-base  0 → 1  (linie: 42)') || !/`warn` też blokuje/.test(fix) || !/NIE wyłączaj reguł/.test(fix)) return 'treść poprawki: ' + fix;
      if (!/sonda nie zwróciła raportu/.test(c.lintRatchetFixText({ projectLint: 'fail' }))) return 'brak raportu nie jest nazwany';
      const v = c.lintRatchetViolations(probe);
      if (v.length !== 1 || !v[0].includes('juz/handler-extends-base') || !v[0].startsWith('lint projektu')) return 'violations: ' + JSON.stringify(v);
      if (!/bez raportu/.test(c.lintRatchetViolations({ projectLint: 'fail' })[0])) return 'fail bez raportu musi być nazwany';
      // skipped w sondzie bramki końcowej to ślepota (jak conformance), nie zieleń
      const blind = c.finalProbeSkippedFields(['typecheck', 'lint-ratchet'], { typecheck: 'pass', tests: 'pass', projectLint: 'skipped' });
      if (!blind.includes('projectLint')) return 'projectLint skipped nie jest ślepotą bramki: ' + JSON.stringify(blind);
      const missing = c.finalProbeSkippedFields(['typecheck', 'lint-ratchet'], { typecheck: 'pass', tests: 'pass' });
      if (!missing.includes('projectLint')) return 'brak pola projectLint przy skonfigurowanej kontroli to ślepota';
      return null;
    },
  },
  {
    name: 'final-gate-with-red-conformance-never-stages-for-review',
    // statycznie: pętla nie jest w CORE. Linia stageForReview musi wykluczać czerwone conformance, a nadpisanie werdyktu
    // musi ustawiać cause=code poza nieaktualnym GO (inaczej runda naprawcza ORC-091 się nie uruchomi)
    run() {
      const src = fs.readFileSync(TEMPLATE, 'utf8');
      if (!/if \(!final && !staleFinalReason && !\(finalProbe && \(finalProbe\.conformance === 'fail' \|\| finalProbe\.projectLint === 'fail' \|\| finalProbe\.depValidate === 'fail'\)\)\) report\.stageForReview/.test(src)) return 'stageForReview nie wyklucza czerwonego conformance, projectLint ani depValidate';
      // TASK-ORC-LINT-DELEGATION-001: czerwony projectLint z sondy bramki = NO_GO z naruszeniami i cause=code (runda naprawcza), także przy GO LLM
      const block = src.slice(src.indexOf("finalProbe.projectLint === 'fail') {"), src.indexOf('// ORC-087: brak werdyktu przy wszystkich warstwach GO'));
      if (!/noteGateOverride\(report, 'projectLint', round\)/.test(block) || !/verdict: 'NO_GO'/.test(block) || !/lintRatchetViolations\(finalProbe\)/.test(block) || !/cause = undefined/.test(block)) return 'blok nadpisania werdyktu przez projectLint niepełny';
      if (!/if \(!staleFinalReason\) report\.finalGate\.cause = undefined/.test(src)) return 'nadpisanie werdyktu nie ustawia cause=code';
      return null;
    },
  },
  // ── TASK-ORC-DEPVALIDATE-PROBE-001 (ORC-180): kontrola `dep:validate` ma własne pole sondy ─────────────────────────────
  {
    name: 'dep-validate-is-recognized-by-exact-script-name-and-gets-its-own-probe-field',
    run() {
      for (const yes of ['dep:validate', ' dep:validate ']) if (!c.isDepValidateCheck(yes)) return `„${yes}" nierozpoznane`;
      for (const no of ['dep', 'validate', 'dep:validate:ci', 'shadow:dep:validate', 'npm run dep:validate', 'lint', '']) if (c.isDepValidateCheck(no)) return `„${no}" rozpoznane jako dep:validate`;
      const layer = { id: 'domain', dirs: ['src/domain/'], checks: ['typecheck', 'dep:validate'] };
      const p = c.buildProbePrompt(ARGS, layer);
      // uruchomienie generyczne jak każdy skrypt: własny log, kod wyjścia (ORC-014/015), komendy nie składa silnik
      if (!p.includes('_chk dep:validate > /tmp/check-domain-2.log 2>&1; echo "EXIT:$?"')) return 'sonda nie uruchamia dep:validate generycznie z własnym logiem';
      if (!/Skrypt `dep:validate` → pole `depValidate` \(EXIT:0 = pass, niezerowy = fail, brak skryptu w package\.json = skipped/.test(p)) return 'brak mapowania po nazwie skryptu';
      if (!/NIGDY nie trafia do `lint`, `typecheck`, `tests` ani `conformance`/.test(p)) return 'brak zakazu mieszania z innymi polami';
      if (!/`depValidateReport`/.test(p) || !p.includes("grep -hE '^[[:space:]]*error[[:space:]]' /tmp/check-domain-2.log | head -60") || !p.includes('tail -40 /tmp/check-domain-2.log')) return 'raport dosłowny nie wskazuje właściwego logu (linie error, potem ogon)';
      if (!/Przy EXIT:0 NIE otwieraj pliku logu wcale/.test(p)) return 'ORC-015 (log nieczytany przy EXIT:0) zgubione';
      // bramka końcowa: ta sama ścieżka, bez katalogów warstwy (`npm run`)
      const fin = c.buildProbePrompt(ARGS, { id: 'final', checks: ['typecheck', 'dep:validate'], dirs: [], tests: false });
      if (!fin.includes('npm run dep:validate > /tmp/check-final-2.log') || !fin.includes('`depValidateReport`')) return 'sonda bramki końcowej bez pola depValidate';
      return null;
    },
  },
  {
    name: 'layer-without-dep-validate-gets-a-probe-prompt-without-any-trace-of-the-field',
    run() {
      for (const checks of [['typecheck'], ['typecheck', 'lint'], ['typecheck', 'conformance'], ['typecheck', 'test'], ['typecheck', 'shadow:dep:validate'], ['dep', 'validate'], []]) {
        const p = c.buildProbePrompt(ARGS, { id: 'domain', dirs: ['src/domain/'], checks });
        if (/depValidate/.test(p)) return 'prompt bez dep:validate zawiera ślad pola: ' + JSON.stringify(checks);
      }
      // kontrola cienia dep:validate zostaje w shadowLint, nie dostaje pola blokującego
      const sh = c.buildProbePrompt(ARGS, { id: 'domain', dirs: ['src/domain/'], checks: ['typecheck', 'shadow:dep:validate'] });
      if (!/`shadowLint`/.test(sh)) return 'shadow:dep:validate nie trafia do shadowLint';
      // facty weryfikatora i bramki: bez pola w sondzie ani znaku `depValidate`
      const probe = { typecheck: 'pass', tests: 'pass' };
      if (/depValidate/.test(c.buildVerifierPrompt(ARGS, { id: 'domain', dirs: ['src/domain/'], checks: ['typecheck'] }, probe, ['src/domain/a.ts'], 'verify'))) return 'prompt weryfikatora bez dep:validate ma ślad pola';
      if (/depValidate/.test(c.buildFinalGatePrompt(ARGS, ['typecheck'], ['src/a.ts'], 'tree', [], probe, []))) return 'prompt bramki bez dep:validate ma ślad pola';
      return null;
    },
  },
  {
    name: 'red-dep-validate-is-red-everywhere-and-skipped-is-not-green',
    run() {
      if (!c.probeIsRed({ typecheck: 'pass', tests: 'pass', depValidate: 'fail' })) return 'czerwony depValidate nie jest czerwienią sondy';
      for (const v of ['skipped', 'pass']) if (c.probeIsRed({ typecheck: 'pass', tests: 'pass', depValidate: v })) return `depValidate=${v} nie może być czerwienią`;
      // odroczenia (ORC-082/099/103) wymagają, żeby poza typecheckiem/testami nic nie było czerwone — depValidate też
      const flaky = { tests: 'fail', typecheck: 'pass', testsRerunPassed: true, testFailFiles: 'FAIL  src/a/x.spec.ts > suite > case', testFilesFailed: 1 };
      if (c.testsFlakyUnderLoad({ ...flaky, depValidate: 'fail' }) !== false) return 'testsFlakyUnderLoad ignoruje czerwony depValidate';
      if (c.testsFlakyUnderLoad(flaky) !== true) return 'fixture testsFlakyUnderLoad nie działa bez depValidate (test nic nie dowodzi)';
      const tc = { typecheck: 'fail', tsErrors: '' };
      if (c.typecheckDeferralMismatch({ ...tc, depValidate: 'fail' }) !== null) return 'typecheckDeferralMismatch ignoruje czerwony depValidate';
      if (typeof c.typecheckDeferralMismatch(tc) !== 'string') return 'fixture typecheckDeferralMismatch nie działa bez depValidate (test nic nie dowodzi)';
      const ts = c.CHECKS_SCHEMA.properties;
      if (JSON.stringify(ts.depValidate.enum) !== JSON.stringify(['pass', 'fail', 'skipped']) || ts.depValidateReport.type !== 'string') return 'CHECKS_SCHEMA bez depValidate';
      if (c.CHECKS_SCHEMA.required.includes('depValidate')) return 'depValidate nie może być wymagane (projekt bez kontroli)';
      // próbkowanie weryfikatora (ORC-179): ślepe albo brakujące dep:validate przy zadeklarowanej kontroli wyklucza „w pełni zieloną"
      const withDep = { checks: ['typecheck', 'dep:validate'] };
      if (c.probeFullyGreen(withDep, { typecheck: 'pass', tests: 'pass', depValidate: 'skipped' })) return 'skipped dep:validate nie może dopuszczać próbkowania';
      if (c.probeFullyGreen(withDep, { typecheck: 'pass', tests: 'pass' })) return 'brak pola dep:validate przy zadeklarowanej kontroli to ślepota';
      if (!c.probeFullyGreen(withDep, { typecheck: 'pass', tests: 'pass', depValidate: 'pass' })) return 'zielone dep:validate blokuje próbkowanie';
      if (!c.probeFullyGreen({ checks: ['typecheck'] }, { typecheck: 'pass', tests: 'pass' })) return 'warstwa bez dep:validate zmieniła ocenę próbkowania';
      return null;
    },
  },
  {
    name: 'dep-validate-report-reaches-the-implementer-and-the-gate-verbatim',
    run() {
      const probe = { depValidate: 'fail', depValidateReport: 'error not-in-allowed: src/domain/a.ts → src/infrastructure/b.ts' };
      const fix = c.depValidateFixText(probe);
      if (!fix.includes('error not-in-allowed: src/domain/a.ts → src/infrastructure/b.ts') || !/NIE luzuj konfiguracji dependency-cruiser/.test(fix)) return 'treść poprawki: ' + fix;
      if (!/sonda nie zwróciła raportu/.test(c.depValidateFixText({ depValidate: 'fail' }))) return 'brak raportu nie jest nazwany';
      const v = c.depValidateViolations(probe);
      if (v.length !== 1 || !v[0].includes('src/domain/a.ts → src/infrastructure/b.ts') || !v[0].startsWith('granice warstw (dep:validate)')) return 'violations: ' + JSON.stringify(v);
      if (!/bez raportu/.test(c.depValidateViolations({ depValidate: 'fail' })[0])) return 'fail bez raportu musi być nazwany';
      // fakty dla weryfikatora i bramki
      const layer = { id: 'domain', dirs: ['src/domain/'], checks: ['typecheck', 'dep:validate'] };
      if (!/checks\.depValidate: fail/.test(c.buildVerifierPrompt(ARGS, layer, { typecheck: 'pass', tests: 'pass', depValidate: 'fail' }, ['src/domain/a.ts'], 'verify'))) return 'weryfikator nie dostaje checks.depValidate';
      if (!/checks\.depValidate: pass/.test(c.buildFinalGatePrompt(ARGS, ['typecheck', 'dep:validate'], ['src/a.ts'], 'tree', [], { typecheck: 'pass', tests: 'pass', depValidate: 'pass' }, []))) return 'bramka nie dostaje checks.depValidate';
      // skipped / brak pola w sondzie bramki końcowej to ślepota (ORC-116), nie zieleń
      if (!c.finalProbeSkippedFields(['typecheck', 'dep:validate'], { typecheck: 'pass', tests: 'pass', depValidate: 'skipped' }).includes('depValidate')) return 'depValidate skipped nie jest ślepotą bramki';
      if (!c.finalProbeSkippedFields(['typecheck', 'dep:validate'], { typecheck: 'pass', tests: 'pass' }).includes('depValidate')) return 'brak pola depValidate przy zadeklarowanej kontroli to ślepota';
      // bez tej kontroli w checks.finalGate nic się nie zmienia
      if (c.finalProbeSkippedFields(['typecheck'], { typecheck: 'pass', tests: 'pass' }).includes('depValidate')) return 'bramka bez dep:validate zgłasza ślepotę depValidate';
      if (/depValidate/.test(c.finalProbeSummary({ typecheck: 'pass', tests: 'pass' }))) return 'podsumowanie sondy bez pola ma ślad depValidate';
      if (!/depValidate=fail/.test(c.finalProbeSummary({ typecheck: 'pass', tests: 'pass', depValidate: 'fail' }))) return 'podsumowanie sondy nie pokazuje depValidate';
      return null;
    },
  },
  {
    name: 'dep-validate-is-wired-into-the-layer-loop-and-the-final-gate',
    // statycznie: pętla nie jest w CORE (jak przy conformance i projectLint)
    run() {
      const src = fs.readFileSync(TEMPLATE, 'utf8');
      const block = src.slice(src.indexOf("finalProbe.depValidate === 'fail') {"), src.indexOf('// ORC-087: brak werdyktu przy wszystkich warstwach GO'));
      if (!/noteGateOverride\(report, 'depValidate', round\)/.test(block) || !/verdict: 'NO_GO'/.test(block) || !/depValidateViolations\(finalProbe\)/.test(block) || !/cause = undefined/.test(block)) return 'blok nadpisania werdyktu przez depValidate niepełny';
      if (!/\(probe\.depValidate === 'fail' \? '\\n' \+ depValidateFixText\(probe\) : ''\)/.test(src)) return 'pętla warstwy nie dokleja treści poprawki depValidate';
      if (!/isDepValidateCheck\) && \(probe\.depValidate === 'skipped' \|\| probe\.depValidate == null\)/.test(src)) return 'brak ostrzeżenia o skipped albo braku pola depValidate';
      return null;
    },
  },
  // ── ORC-141: drobne ustalenia nie zmieniają zachowania ──────────────────────────
  {
    name: 'behavior-change-in-minor-findings-moves-to-violations-and-flips-go',
    run() {
      const v = c.reclassifyMinor({ verdict: 'GO', violations: [], minor_findings: ['handler.ts:12 — Zrób throw zamiast Result.fail — popraw', '[zachowanie] a.ts:3 — zmień zwracaną wartość', 'a.ts:5 — literówka w komentarzu — popraw'] });
      if (v.verdict !== 'NO_GO') return 'GO z uwagą o zmianie zachowania nie zmienił się w NO_GO';
      if (v.violations.length !== 2 || v.minor_findings.length !== 1) return 'zły podział: violations=' + v.violations.length + ' minor=' + v.minor_findings.length;
      if (!v.violations.every((x) => /ORC-141/.test(x)) || v.violations.some((x) => /^\[zachowanie\]/.test(x))) return 'znacznik nie został zdjęty albo brak adnotacji: ' + JSON.stringify(v.violations);
      return null;
    },
  },
  {
    name: 'ordinary-nits-stay-minor-the-net-is-narrow',
    // wąska siatka: zwykłe uwagi o nazwach, importach i komentarzach nie mogą zamieniać GO w NO_GO
    run() {
      const nits = ['a.ts:1 — zbędny await przed return — usuń', 'a.ts:2 — zmień kolejność importów — popraw', 'a.ts:3 — nazwa zmiennej commitMessage myląca — zmień', 'a.ts:4 — komentarz o kolejce jest nieaktualny — popraw', 'a.ts:5 — try/catch w komentarzu — usuń', 'a.ts:6 — brak spacji przed klamrą — popraw'];
      const v = c.reclassifyMinor({ verdict: 'GO', violations: [], minor_findings: nits });
      if (v.verdict !== 'GO' || v.minor_findings.length !== nits.length) return 'zwykłe uwagi przeniesione do violations: ' + JSON.stringify(v.violations);
      return null;
    },
  },
  {
    name: 'reclassify-minor-leaves-clean-and-no-go-verdicts-alone',
    run() {
      const clean = { verdict: 'GO', minor_findings: [] };
      if (c.reclassifyMinor(clean) !== clean) return 'czysty werdykt zmieniony';
      const nogo = c.reclassifyMinor({ verdict: 'NO_GO', violations: ['x'], minor_findings: ['rzuć wyjątek'] });
      if (nogo.verdict !== 'NO_GO' || nogo.violations.length !== 2) return 'NO_GO zmieniony niepoprawnie';
      if (c.reclassifyMinor(null) !== null) return 'null';
      return null;
    },
  },
  {
    name: 'verifier-and-final-gate-prompts-carry-the-narrow-minor-definition-and-card-precedence',
    run() {
      const probe = { typecheck: 'pass', tests: 'pass' };
      const v = c.buildVerifierPrompt(ARGS, ARGS.layers[1], probe, ['src/a.ts'], 'implement');
      const g = c.buildFinalGatePrompt(ARGS, ['typecheck'], ['src/a.ts'], 'git', [], probe, []);
      for (const [n, p] of [['weryfikator', v], ['bramka', g]]) {
        if (!/KARTA MA PIERWSZEŃSTWO NAD KOMENTARZEM/.test(p)) return n + ': brak akapitu o pierwszeństwie karty';
        if (!/NIE jest drobiazg/.test(p) || !/\[zachowanie\]/.test(p)) return n + ': brak zawężonej definicji drobnego i znacznika';
        if (/do kilku linii, bez/.test(p)) return n + ': stara definicja drobnego (do kilku linii)';
      }
      const off = c.buildVerifierPrompt({ ...ARGS, autoFixMinor: false }, ARGS.layers[1], probe, ['src/a.ts'], 'implement');
      if (/minor_findings/.test(off) && /KARTA MA/.test(off) === false) return 'przy autoFixMinor=false akapit karty też powinien zostać (dotyczy oceny, nie poprawek)';
      return null;
    },
  },
  {
    name: 'minor-findings-tag-anywhere-wider-net-and-non-string-items',
    run() {
      const mk = (items) => c.reclassifyMinor({ verdict: 'GO', violations: [], minor_findings: items });
      for (const bad of ['a.ts:3 — [zachowanie] zmień zwracaną wartość', 'a.ts:4 — rethrow the error in catch', 'a.ts:5 — wyrzuć wyjątek zamiast zwracać', 'a.ts:6 — zwróć status 409 zamiast 400', 'a.ts:7 — raise an error when empty']) {
        if (mk([bad]).verdict !== 'NO_GO') return 'zmiana zachowania przeszła jako drobiazg: ' + bad;
      }
      const ok = mk(['a.ts:1 — JSDoc @throws nieaktualny — popraw', 'a.ts:2 — raise the log level — zmień']);
      if (ok.verdict !== 'GO' || ok.minor_findings.length !== 2) return 'nit przeniesiony do violations: ' + JSON.stringify(ok);
      const obj = mk([{ text: 'a.ts:9 — [zachowanie] x' }, null, { foo: 'bar' }]);
      if (obj.verdict !== 'NO_GO' || obj.violations.some((v) => /object Object/.test(v))) return 'pozycja obiektowa zgubiona albo „[object Object]": ' + JSON.stringify(obj);
      if (c.collectMinor({ minor_findings: [{ text: 'abc' }, null] }).join('|') !== 'abc') return 'collectMinor psuje pozycje obiektowe i null';
      return null;
    },
  },
  {
    name: 'behavior-net-skips-findings-that-point-only-at-test-paths',
    // ORC-169: `throw` w fixturze/teście to nie zmiana zachowania produkcyjnego (api-3: dwa fałszywe halty przy GO weryfikatora)
    run() {
      const mk = (items) => c.reclassifyMinor({ verdict: 'GO', violations: [], minor_findings: items });
      const fixtureOnly = [
        'src/ctx/domain/__fixtures__/auth.fixture.ts:12 — throw w fixturze — popraw',
        'src/ctx/domain/auth.mother.ts:9 — builder rzuca wyjątek — popraw',
        'src/ctx/__tests__/auth.spec.ts:4 — oczekiwany status 409 — popraw',
        'test/e2e/auth.e2e-spec.ts:7 — rethrow w helperze — popraw',
        'src/ctx/__mocks__/repo.ts:3 — wyrzuć wyjątek w stubie — popraw',
      ];
      const ok = mk(fixtureOnly);
      if (ok.verdict !== 'GO' || ok.minor_findings.length !== fixtureOnly.length || (ok.violations || []).length) return 'uwaga o ścieżkach testowych zeskalowana do NO_GO: ' + JSON.stringify(ok.violations);
      return null;
    },
  },
  {
    name: 'behavior-net-still-escalates-production-mixed-pathless-and-tagged-findings',
    run() {
      const mk = (items) => c.reclassifyMinor({ verdict: 'GO', violations: [], minor_findings: items });
      const bad = [
        'src/ctx/domain/auth.ts:12 — throw w agregacie — popraw', // produkcja
        'src/ctx/domain/auth.ts:12 oraz src/ctx/__tests__/auth.spec.ts:4 — throw w obu — popraw', // mieszane: jedna ścieżka produkcyjna
        'throw w konstruktorze — popraw', // bez ścieżki
        'src/contests/winner.ts:5 — throw przy remisie — popraw', // `contests/` nie jest katalogiem `tests/`
        'src/ctx/__fixtures__/auth.fixture.ts:12 — [zachowanie] zmień zwracaną wartość', // jawny znacznik wygrywa
        'src/ctx/attest.ts:1 — throw — popraw', // `attest.ts` nie jest `*.test.ts`
      ];
      for (const b of bad) {
        if (mk([b]).verdict !== 'NO_GO') return 'zmiana zachowania przeszła jako drobiazg: ' + b;
      }
      return null;
    },
  },
  {
    name: 'blocks-seen-after-takes-the-max-and-ignores-empty-measurements',
    // ORC-171: pomiar z czerwonej próby też liczy się do `seenBlocks`
    run() {
      if (c.blocksSeenAfter(0, { newTestBlocks: 18 }) !== 18) return 'pierwszy pomiar nie zapisany';
      if (c.blocksSeenAfter(18, { newTestBlocks: 0 }) !== 18) return 'zero skasowało wcześniejszy pomiar';
      if (c.blocksSeenAfter(18, { newTestBlocks: 5 }) !== 18) return 'mniejszy pomiar obniżył maksimum';
      if (c.blocksSeenAfter(5, { newTestBlocks: 18 }) !== 18) return 'większy pomiar nie podniósł maksimum';
      if (c.blocksSeenAfter(18, null) !== 18 || c.blocksSeenAfter(undefined, { typecheck: 'fail' }) !== 0) return 'brak sondy albo pola dał zły wynik';
      // zachowanie na czerwono-potem-zielono: pomiar z próby 1 chroni zieloną próbę 2 z zerowym przyrostem
      const seen = c.blocksSeenAfter(0, { typecheck: 'pass', tests: 'fail', newTestBlocks: 18 });
      const zero = { typecheck: 'pass', tests: 'pass', newTestBlocks: 0 };
      if (c.deltaGateFails(L.testing, zero, ['src/__tests__/a.spec.ts'], 'implement', seen)) return 'zielona próba po czerwonej z 18 blokami złapana bramką przyrostu';
      return null;
    },
  },
  {
    name: 'layer-loop-records-blocks-seen-before-the-red-probe-continue',
    // ORC-171: aktualizacja `blocksSeen` PRZED `if (probeIsRed(probe))`; stara linia po sprawdzeniu zniknęła
    run() {
      const src = fs.readFileSync(TEMPLATE, 'utf8');
      const upd = src.indexOf('blocksSeen = blocksSeenAfter(blocksSeen, probe)');
      const red = src.indexOf('    if (probeIsRed(probe)) {\n      violations = ');
      if (upd < 0 || red < 0) return 'brak aktualizacji blocksSeen albo sprawdzenia czerwonej sondy w pętli warstwy';
      if (upd > red) return 'blocksSeen aktualizowany PO sprawdzeniu czerwonej sondy (pomiar z czerwonej próby przepada)';
      if (/blocksSeen = Math\.max\(blocksSeen/.test(src)) return 'została stara aktualizacja po sprawdzeniu czerwieni';
      if (src.split('blocksSeenAfter(blocksSeen, probe)').length !== 2) return 'aktualizacja blocksSeen nie występuje dokładnie raz';
      return null;
    },
  },
  {
    name: 'verify-noop-verdict-also-goes-through-reclassify-minor',
    run() {
      const src = fs.readFileSync(TEMPLATE, 'utf8');
      if (!/noopVerdict = reclassifyMinor\(noopVerdict\)/.test(src)) return 'werdykt verify-noop pomija reclassifyMinor';
      return null;
    },
  },

  // ── TASK-ORC-ENGINE-FIXES-001: poprawka dostaje karty z ustaleń, nie komplet ──────────────────────────────────────────────────
  // Przed zmianą każda próba ≥ 2 niosła pełny zestaw kart warstwy (2-8 KB × liczba kart) mimo listy „plik/linia/reguła".
  ...(() => {
    const idCard = (title, ids) => '# ' + title + '\n\n## MUST\n' + ids.map((i) => '- **' + i + '** — reguła ' + i + ' z karty ' + title + '.').join('\n') + '\n';
    const FIXARGS = {
      ...ARGS,
      patterns: [
        { path: 'infrastructure/repository-pattern.md', card: true, source: 'infrastructure/repository-pattern_summary.md', content: idCard('KARTA-REPO', ['R1', 'R2', 'R12']), origin: 'layer:infrastructure', matchedKeywords: [] },
        { path: 'cross-layer/conventions-pattern.md', card: true, source: 'cross-layer/conventions-pattern_summary.md', content: idCard('KARTA-KONW', ['C1', 'C2']), origin: 'always', matchedKeywords: [] },
        { path: 'cross-layer/errors-pattern.md', card: true, source: 'cross-layer/errors-pattern_summary.md', content: idCard('KARTA-BLEDY', ['E1']), origin: 'always', matchedKeywords: [] },
        { path: 'cross-layer/noid-pattern.md', card: true, source: 'cross-layer/noid-pattern_summary.md', content: '# KARTA-BEZ-ID\n\nSame zasady prozą, bez numerów reguł.\n', origin: 'always', matchedKeywords: [] },
        { path: 'testing/testing-pyramid-pattern.md', card: false, content: 'PELNY-WZORZEC-BEZ-KARTY (R2 w treści)', origin: 'trigger', matchedKeywords: ['test'] },
      ],
    };
    const fix = (viol) => c.buildImplPrompt(FIXARGS, L.infrastructure, 2, viol, 0, null);
    return [
      {
        name: 'fix-pass-gets-only-cards-whose-rules-the-findings-cite',
        run() {
          const p = fix('1. src/infrastructure/a.ts:3 — R2 — repozytorium zwraca encję zamiast modelu');
          if (!p.includes('KARTA-REPO')) return 'karta z cytowaną regułą R2 wypadła z poprawki';
          for (const k of ['KARTA-KONW', 'KARTA-BLEDY']) if (p.includes(k)) return 'poprawka niesie kartę ' + k + ', której reguł ustalenia nie cytują';
          return null;
        },
      },
      {
        name: 'fix-pass-keeps-cards-that-cannot-be-narrowed-by-id',
        run() {
          const p = fix('1. a.ts:3 — R2 — popraw');
          if (!p.includes('KARTA-BEZ-ID')) return 'karta bez numerów reguł wypadła (nie da się ocenić, czy ustalenie jej dotyczy)';
          if (!p.includes('PELNY-WZORZEC-BEZ-KARTY')) return 'pełny wzorzec zastępujący brakującą kartę wypadł z poprawki';
          return null;
        },
      },
      {
        name: 'fix-pass-matches-rule-ids-on-word-boundaries-and-card-names',
        run() {
          // R1 nie jest R12 ani częścią słowa; nazwa karty w ustaleniu też liczy się jako cytat
          const r1 = fix('a.ts:3 — R1 — popraw');
          if (!r1.includes('KARTA-REPO')) return 'R1 nie trafiło w kartę z R1';
          const noR = fix('a.ts:3 — ERROR1 oraz PR12 w opisie, bez cytatu reguły');
          if (noR.includes('KARTA-REPO') || noR.includes('KARTA-KONW')) return 'ERROR1/PR12 trafiły w reguły R1/R12 (brak granicy słowa)';
          const byName = fix('a.ts:3 — konwencja z conventions-pattern nie jest zachowana');
          if (!byName.includes('KARTA-KONW')) return 'nazwa karty w ustaleniu nie wybrała karty';
          const lower = fix('a.ts:3 — e1 — wyjątek zamiast Result');
          return lower.includes('KARTA-BLEDY') ? null : 'ID małymi literami (jak w findings telemetrii) nie wybrało karty';
        },
      },
      {
        name: 'fix-pass-without-any-cited-rule-drops-the-id-cards-and-says-so',
        run() {
          const p = fix('deterministyczna bramka na czerwono (typecheck: fail)');
          for (const k of ['KARTA-REPO', 'KARTA-KONW', 'KARTA-BLEDY']) if (p.includes(k)) return 'poprawka bez cytowanych reguł niesie kartę ' + k;
          if (!/pominięto|pominięte/.test(p)) return 'brak informacji, że karty pominięto (implementer nie wie, czemu ich nie ma)';
          return null;
        },
      },
      {
        name: 'first-attempt-prompt-keeps-the-full-card-set',
        run() {
          const p = c.buildImplPrompt(FIXARGS, L.infrastructure, 1, null, 0, null);
          for (const k of ['KARTA-REPO', 'KARTA-KONW', 'KARTA-BLEDY', 'KARTA-BEZ-ID']) if (!p.includes(k)) return 'pierwsza próba bez karty ' + k;
          return null;
        },
      },
      {
        name: 'fix-pass-in-bundle-mode-is-not-narrowed-the-file-is-one-piece',
        run() {
          const bundled = { ...FIXARGS, patterns: FIXARGS.patterns.map((q) => ({ ...q, content: undefined })), cardBundles: { infrastructure: '/tmp/bundle.md' } };
          const p = c.buildImplPrompt(bundled, L.infrastructure, 2, 'a.ts:3 — R2 — popraw', 0, null);
          return /\/tmp\/bundle\.md/.test(p) && /Karty \(5\)/.test(p) ? null : 'tryb pliku z kartami został zawężony albo zgubił plik';
        },
      },
    ];
  })(),

  // ── TASK-ORC-ENGINE-FIXES-001: prośba o `gap:` w stopce kart nie ma konsumenta ───────────────────────────────────────────────
  {
    name: 'cards-footer-sends-card-gaps-to-deviation-note-not-to-a-dead-field',
    run() {
      const p = c.buildImplPrompt(ARGS, L.infrastructure, 1, null, 0);
      if (/`gap:/.test(p)) return 'stopka kart nadal prosi o pole `gap:` (brak konsumenta, luka ginie w logu przebiegu)';
      if (!/deviation_note/.test(p) || !/pattern_card/.test(p)) return 'stopka kart nie odsyła luki w karcie do deviation_note (kategoria pattern_card)';
      return null;
    },
  },
  {
    name: 'impl-schema-has-no-fields-without-a-consumer',
    run() {
      const src = fs.readFileSync(TEMPLATE, 'utf8');
      const m = /const IMPL_SCHEMA = \{[\s\S]*?\n\}\n/.exec(src);
      if (!m) return 'nie znaleziono IMPL_SCHEMA';
      for (const f of ['notes', 'gap']) if (new RegExp('^\\s+' + f + ':', 'm').test(m[0])) return 'IMPL_SCHEMA nadal ma pole ' + f + ' (nikt go nie czyta)';
      return null;
    },
  },
  ...verifySampleCases(c),
  ...verifierScopeCases(c),
];

// ── TASK-ORC-VERIFY-SAMPLING-001 (ORC-179): próbkowanie weryfikatora warstwy przy w pełni zielonej sondzie ───────────
function verifySampleCases(c) {
  const green = { typecheck: 'pass', tests: 'pass', lint: 'pass' };
  const mkLayer = (id, checks = ['typecheck', 'test', 'lint']) => ({ id, dirs: ['src/x/'], checks });
  const base = (extra = {}) => ({ ...ARGS, baseSha: 'abc123', ...extra });
  const decide = (a, layer, probe = green, over = {}) => c.verifySampleDecision(a, layer, probe, over.files || ['src/x/a.ts'], over.mode || 'implement', over.attempt || 1, over.silentDeaths || 0);
  // Identyfikatory różniące się na całej długości, jak prawdziwe warstwy (`application:producer`, `infrastructure:audit-append`).
  // Numeracja `layer-0..999` skupia FNV-1a (zmienia się tylko ostatni bajt), więc dawałaby udziały przesunięte o kilkanaście punktów
  // procentowych: ta sama własność dotyczy holdoutu delegacji i jest opisana w zadaniu, nie w teście.
  let lcg = 12345;
  const word = () => { let s = ''; for (let k = 0; k < 12; k++) { lcg = (Math.imul(lcg, 1103515245) + 12345) >>> 0; s += 'abcdefghijklmnopqrstuvwxyz0123456789:-'[(lcg >>> 16) % 38]; } return s; };
  const ids = Array.from({ length: 1000 }, () => word());
  return [
    {
      name: 'verify-sample-rate-accepts-only-the-open-interval-0-1',
      run() {
        for (const v of [undefined, null, false, true, 0, 1, -0.1, 1.5, '0.5', NaN, Infinity, [], {}]) {
          if (c.verifySampleRate({ verifySample: v }) !== null) return 'wartość ' + JSON.stringify(v) + ' włączyła próbkowanie';
        }
        if (c.verifySampleRate(null) !== null || c.verifySampleRate({}) !== null) return 'brak argumentów nie wyłącza opcji';
        for (const v of [0.001, 0.3, 0.999]) if (c.verifySampleRate({ verifySample: v }) !== v) return 'poprawna wartość ' + v + ' odrzucona';
        return null;
      },
    },
    {
      name: 'verify-sample-draw-is-deterministic-close-to-the-share-and-ignores-the-run-id',
      run() {
        const a = base({ verifySample: 0.3 });
        const verified = (arg) => ids.filter((id) => decide(arg, mkLayer(id)).skip === false);
        const share = verified(a).length / ids.length;
        if (share < 0.25 || share > 0.35) return 'udział weryfikowanych ' + share + ' daleko od 0,3';
        if (JSON.stringify(verified(a)) !== JSON.stringify(verified(a))) return 'wybór nie jest deterministyczny';
        if (JSON.stringify(verified(a)) !== JSON.stringify(verified({ ...a, runId: 'wf_inny', resumeFromRunId: 'wf_x' }))) return 'runId wpływa na wybór (wznowienie dałoby inną próbę)';
        const other = base({ verifySample: 0.3, task: { ...ARGS.task, id: 'TS-INNE-002' } });
        if (JSON.stringify(verified(a)) === JSON.stringify(verified(other))) return 'inne zadanie dostało identyczny podział warstw (ziarno bez zadania)';
        const wide = ids.filter((id) => decide(base({ verifySample: 0.9 }), mkLayer(id)).skip === false).length / ids.length;
        const narrow = ids.filter((id) => decide(base({ verifySample: 0.1 }), mkLayer(id)).skip === false).length / ids.length;
        return narrow < 0.15 && wide > 0.85 ? null : 'udziały dla 0,1 i 0,9: ' + narrow + ', ' + wide;
      },
    },
    {
      name: 'verify-sample-split-is-independent-of-the-delegation-holdout-split',
      run() {
        // Ten sam hash w obu losowaniach dałby: każda warstwa z holdoutu (hash < 0,3) zawsze weryfikowana (hash < 0,3), czyli wspólnie 30%.
        // Przy niezależnych losowaniach część wspólna to ok. 0,3 × 0,3 = 9%.
        const probe = { typecheck: 'pass', tests: 'pass', projectLint: 'pass' };
        const a = base({ patterns: DELEGATION_PATTERNS, delegation: { rules: ['command-handler-pattern_summary#CH5'], holdout: 0.3 }, verifySample: 0.3 });
        let both = 0;
        for (const id of ids) {
          const layer = mkLayer(id, ['lint-ratchet']);
          const inHoldout = c.delegationFor(a, layer, probe).mode === 'holdout';
          const sampledIn = decide(a, layer, probe).skip === false;
          if (inHoldout && sampledIn) both++;
        }
        const share = both / ids.length;
        return share > 0.04 && share < 0.15 ? null : 'część wspólna holdoutu i próby ' + share + ' (niezależne losowania dają ok. 0,09)';
      },
    },
    {
      name: 'verify-sample-off-gives-no-decision-for-any-layer-and-any-invalid-value',
      run() {
        for (const v of [undefined, null, false, 0, 1, -1, 2, 'tak', NaN]) {
          const a = base(v === undefined ? {} : { verifySample: v });
          for (const id of ids.slice(0, 50)) if (decide(a, mkLayer(id)) !== null) return 'wartość ' + JSON.stringify(v) + ' dała decyzję dla ' + id;
        }
        return null;
      },
    },
    {
      name: 'verify-sample-qualifies-only-first-attempt-after-plain-implementation-with-full-green-probe',
      run() {
        // p tak małe, że niemal każda warstwa jest pominięta, więc `null` może pochodzić wyłącznie z braku kwalifikacji.
        const a = base({ verifySample: 0.0001 });
        const layer = mkLayer('application');
        if (!decide(a, layer) || decide(a, layer).skip !== true) return 'warstwa kwalifikowana nie została pominięta przy p = 0,0001 (zła kalibracja testu?)';
        const no = (name, got) => (got === null ? null : name + ' dostało decyzję ' + JSON.stringify(got));
        const cases = [
          ['druga próba', decide(a, layer, green, { attempt: 2 })],
          ['tryb verify-existing', decide(a, layer, green, { mode: 'verify-existing' })],
          ['po cichej śmierci', decide(a, layer, green, { silentDeaths: 1 })],
          ['pusty zakres', decide(a, layer, green, { files: [] })],
          ['brak sondy', decide(a, layer, null)],
          ['typecheck czerwony', decide(a, layer, { ...green, typecheck: 'fail' })],
          ['testy czerwone', decide(a, layer, { ...green, tests: 'fail' })],
          ['typecheck odroczony', decide(a, layer, { ...green, typecheck: 'deferred' })],
          ['testy odroczone', decide(a, layer, { ...green, tests: 'deferred' })],
          ['lint czerwony', decide(a, layer, { ...green, lint: 'fail' })],
          ['sonda ślepa (same skipped)', decide(a, layer, { typecheck: 'skipped', tests: 'skipped' })],
          ['zadeklarowane testy pominięte', decide(a, mkLayer('application', ['typecheck', 'test']), { typecheck: 'pass', tests: 'skipped' })],
          ['conformance zadeklarowane, brak pola', decide(a, mkLayer('application', ['typecheck', 'conformance']), { typecheck: 'pass', tests: 'pass' })],
          ['lint-ratchet zadeklarowany, skipped', decide(a, mkLayer('application', ['typecheck', 'lint-ratchet']), { typecheck: 'pass', tests: 'pass', projectLint: 'skipped' })],
          ['projectLint czerwony', decide(a, mkLayer('application', ['lint-ratchet']), { typecheck: 'pass', tests: 'pass', projectLint: 'fail' })],
          ['zero `pass` w typecheck i testach', decide(a, layer, { lint: 'pass' })],
        ];
        for (const [name, got] of cases) { const e = no(name, got); if (e) return e; }
        // pozytywy: niezadeklarowana kontrola z `skipped` nie jest ślepą sondą
        const noTests = decide(a, mkLayer('domain', ['typecheck', 'lint']), { typecheck: 'pass', tests: 'skipped', lint: 'pass' });
        if (!noTests || noTests.skip !== true) return 'warstwa bez zadeklarowanych testów (tests: skipped) nie kwalifikuje się do próbkowania';
        const onlyTests = decide(a, mkLayer('testing', ['test']), { tests: 'pass', typecheck: 'skipped' });
        if (!onlyTests) return 'warstwa z samymi testami (typecheck niezadeklarowany) nie kwalifikuje się';
        return null;
      },
    },
    {
      name: 'layer-loop-samples-after-the-verifier-slot-check-and-before-the-verifier-call',
      run() {
        const src = fs.readFileSync(TEMPLATE, 'utf8');
        const at = (re) => { const m = re.exec(src); return m ? m.index : -1; };
        const delta = at(/const deltaFail = deltaGateFails\(/);
        const slot = at(/if \(!verifyAgent\) \{/);
        const sample = at(/const sample = verifySampleDecision\(a, layer, probe, layerFiles, mode, attempt, silentDeaths\)/);
        const ask = at(/verdict = await ask\(buildVerifierPrompt\(/);
        if ([delta, slot, sample, ask].some((i) => i < 0)) return 'nie znaleziono jednego z miejsc: ' + JSON.stringify({ delta, slot, sample, ask });
        if (!(delta < slot && slot < sample && sample < ask)) return 'próbkowanie nie leży między slotem weryfikatora a jego wywołaniem: ' + JSON.stringify({ delta, slot, sample, ask });
        if (!/settled = \{ id: layer\.id, status: 'GO', files: layerFiles, attempts: attempt, verifySkipped: 'sample' \}/.test(src)) return 'pominięta warstwa nie jest oznaczona w settled';
        if (!/if \(verifySampleRate\(a\) !== null\) report\.verifySample = \{ rate: verifySampleRate\(a\), skipped: \[\], sampledIn: \[\] \}/.test(src)) return 'ślad próbkowania w raporcie nie jest warunkowany opcją';
        return null;
      },
    },
  ];
}

// ── TASK-ORC-VERIFIER-COMPLETENESS-001 (ORC-181): weryfikator warstwy „tylko kompletność zadania” ─────────────────────
function verifierScopeCases(c) {
  const layer = { id: 'infrastructure', dirs: ['src/infrastructure/'], checks: ['typecheck', 'lint-ratchet'], role: 'Styk ze światem.' };
  const probe = { typecheck: 'pass', tests: 'pass', projectLint: 'pass' };
  const files = ['src/infrastructure/a.ts', 'src/infrastructure/b.ts'];
  const cardsArgs = (extra = {}) => ({
    ...ARGS, baseSha: 'abc123', patterns: [...ARGS.patterns, ...LEAN_PATTERNS],
    delegation: { rules: LEAN_RULES, holdout: 0 },
    task: { ...ARGS.task, minorFixes: ['docs/x.md — literówka — popraw'] },
    dirtyAtStart: ['docs/cudze.md'], ...extra,
  });
  const verifier = (a, over = {}) => c.buildVerifierPrompt(a, over.layer || layer, 'probe' in over ? over.probe : probe, over.files || files, over.mode || 'implement', undefined, undefined, over.deleted);
  const CARD_MARKERS = [/KARTA KONWENCJE/, /KARTA REPOZYTORIUM/, /PELNY WZORZEC PIRAMIDA/, /=== KARTY REGUŁ/, /Karty \(\d+\) leżą w jednym pliku/, /Masz komplet reguł/, /Karta próbna/, /KARTA MA PIERWSZEŃSTWO/, /Oceń zgodność zmiany z regułami powyżej/, /REGUŁY SPRAWDZONE PRZEZ KOD/];
  return [
    {
      name: 'verifier-scope-of-treats-only-the-exact-value-completeness-as-the-mode',
      run() {
        for (const v of [undefined, null, 'full', 'FULL', 'Completeness', 'completeness ', true, 1, [], {}, 'tak']) {
          if (c.verifierScopeOf({ verifierScope: v }) !== 'full') return 'wartość ' + JSON.stringify(v) + ' włączyła tryb completeness';
        }
        if (c.verifierScopeOf(null) !== 'full' || c.verifierScopeOf({}) !== 'full') return 'brak argumentów nie daje trybu full';
        return c.verifierScopeOf({ verifierScope: 'completeness' }) === 'completeness' ? null : 'completeness nie włącza trybu';
      },
    },
    {
      name: 'completeness-prompt-has-no-rule-cards-and-no-delegation-list-while-full-keeps-them',
      run() {
        const full = verifier(cardsArgs());
        for (const re of [/KARTA KONWENCJE/, /KARTA REPOZYTORIUM/, /=== KARTY REGUŁ/, /KARTA MA PIERWSZEŃSTWO/, /Oceń zgodność zmiany z regułami powyżej/]) {
          if (!re.test(full)) return 'kontrola: prompt trybu full nie ma ' + re + ' (zła kalibracja testu?)';
        }
        for (const v of [undefined, 'full']) {
          const p = verifier(cardsArgs({ verifierScope: v }));
          if (p !== full) return 'verifierScope=' + JSON.stringify(v) + ' zmienił prompt trybu full';
        }
        const dele = c.delegationFor(cardsArgs({ verifierScope: 'completeness' }), layer, probe);
        const p = c.buildVerifierPrompt(cardsArgs({ verifierScope: 'completeness' }), layer, probe, files, 'implement', undefined, undefined, undefined, { mode: 'on', rules: LEAN_RULES });
        for (const re of CARD_MARKERS) if (re.test(p)) return 'prompt completeness zawiera ' + re;
        if (/\[lint\]|probe-pattern_summary#|only-lint-pattern/.test(p)) return 'prompt completeness niesie listę reguł delegowanych albo ich skróty';
        if (dele.mode !== 'off') return 'delegacja weryfikatora w trybie completeness: ' + dele.mode;
        return null;
      },
    },
    {
      name: 'completeness-prompt-states-that-code-is-not-judged-and-overrides-the-agent-definition',
      run() {
        const p = verifier(cardsArgs({ verifierScope: 'completeness' }));
        const need = [
          [/TYLKO KOMPLETNOŚĆ ZADANIA/, 'nagłówek trybu'],
          [/NIE OCENIASZ KODU/, 'zakaz oceny kodu'],
          [/pierwszeństwo nad listą kontroli, regułami, checklistą wyjścia i zasadami VETO z Twojej definicji agenta/, 'pierwszeństwo nad definicją agenta'],
          [/wzorce DDD i CQRS, styl, nazwy, obsługa błędów, bezpieczeństwo implementacji, granice warstw/, 'lista rzeczy poza zakresem'],
          [/nigdy nie są powodem do NO_GO/, 'jakość kodu nie jest powodem NO_GO'],
          [/pusta lista wzorców nie jest błędem wywołującego/, 'wyjaśnienie braku kart (definicje agentów każą STOP przy pustej liście)'],
          [/nie dodawaj go do `violations`, `findings` ani `minor_findings`/, 'błąd kodu poza ustaleniami'],
          [/Kod zły, ale kompletny, to GO/, 'kod zły, ale kompletny = GO'],
        ];
        for (const [re, what] of need) if (!re.test(p)) return 'brak: ' + what;
        return null;
      },
    },
    {
      name: 'completeness-prompt-lists-the-six-completeness-checks-and-the-closed-rule-id-set',
      run() {
        const p = verifier(cardsArgs({ verifierScope: 'completeness' }));
        for (const [n, re] of [[1, /1\. JEDNOSTKI:/], [2, /2\. KRYTERIA AKCEPTACJI/], [3, /3\. DECYZJE/], [4, /4\. DROBNE POPRAWKI/], [5, /5\. ZAKRES:/], [6, /6\. TESTY:/]]) if (!re.test(p)) return 'brak punktu ' + n;
        if (!/Nie oceniasz ich jakości, pokrycia ani asercji/.test(p)) return 'punkt testów nie ogranicza się do obecności';
        // ta sama lista literalnie w tests/flow-evals/telemetry-events: telemetria rozpoznaje te identyfikatory po prefiksie `completeness-`
        const IDS = ['completeness-unit', 'completeness-criteria', 'completeness-decision', 'completeness-scope', 'completeness-tests'];
        if (JSON.stringify(c.COMPLETENESS_RULE_IDS) !== JSON.stringify(IDS)) return 'zbiór ruleId: ' + JSON.stringify(c.COMPLETENESS_RULE_IDS);
        for (const id of c.COMPLETENESS_RULE_IDS) if (!p.includes(id)) return 'prompt nie wymienia ruleId ' + id;
        if (!/`rules_checked` = 6/.test(p)) return 'rules_checked nie jest liczbą punktów';
        return null;
      },
    },
    {
      name: 'completeness-prompt-keeps-state-facts-and-adds-spec-decisions-and-minor-fixes',
      run() {
        const p = verifier(cardsArgs({ verifierScope: 'completeness' }), { deleted: ['src/infrastructure/old.ts'] });
        const need = [
          [/ZAKRES WARSTWY\n {2}id: infrastructure/, 'zakres warstwy'],
          [/checks\.typecheck: pass/, 'fakty z sondy'],
          [/NIE uruchamiaj typechecku ani testów ponownie/, 'zakaz powtarzania sondy'],
          [/ZMIENIONE PLIKI[\s\S]*src\/infrastructure\/a\.ts[\s\S]*src\/infrastructure\/b\.ts/, 'lista zmienionych plików'],
          [/USUNIĘTE PLIKI[\s\S]*src\/infrastructure\/old\.ts/, 'lista usuniętych plików'],
          [/PLIKI BRUDNE JUŻ PRZED STARTEM[\s\S]*docs\/cudze\.md/, 'pliki brudne przed startem'],
          [/Spec \(kryteria akceptacji\): project-orchestration\/tasks\/TS-FIX-001\.md/, 'plik specu'],
          [/Analiza \(zatwierdzona[^)]*\): project-orchestration\/analysis\/TS-FIX-001\.analysis\.md/, 'plik analizy'],
          [/- D1 temat: wybór A/, 'decyzje z analizy'],
          [/DROBNE POPRAWKI Z ANALIZY[\s\S]*1\. docs\/x\.md — literówka — popraw/, 'drobne poprawki z analizy'],
          [/POLE `unverified_scope`/, 'przypomnienie o unverified_scope'],
          [/TWARDY LIMIT: \d+ wywołań narzędzi/, 'twardy limit'],
        ];
        for (const [re, what] of need) if (!re.test(p)) return 'brak: ' + what;
        const noMinor = verifier(cardsArgs({ verifierScope: 'completeness', autoFixMinor: false }));
        if (/DROBNE POPRAWKI Z ANALIZY/.test(noMinor) || !/pomiń ten punkt/.test(noMinor)) return 'przy autoFixMinor=false lista drobnych poprawek nie znika z promptu';
        const none = verifier(cardsArgs({ verifierScope: 'completeness', task: { ...ARGS.task, minorFixes: [], decisions: [] } }));
        if (/DROBNE POPRAWKI Z ANALIZY|DECYZJE ZATWIERDZONE/.test(none)) return 'puste listy decyzji i drobnych poprawek nie powinny dawać sekcji';
        return null;
      },
    },
    {
      name: 'completeness-prompt-works-without-probe-and-in-verify-existing-mode',
      run() {
        const a = cardsArgs({ verifierScope: 'completeness' });
        const none = verifier(a, { probe: null });
        if (!/Sonda nie zwróciła wyniku/.test(none) || !/NIE OCENIASZ KODU/.test(none)) return 'tryb completeness bez sondy';
        const existing = verifier(a, { mode: 'verify-existing' });
        if (!/TRYB: praca leży już w drzewie roboczym/.test(existing) || !/NIE OCENIASZ KODU/.test(existing)) return 'verify-existing w trybie completeness';
        return null;
      },
    },
    {
      name: 'completeness-leaves-noop-claim-gate-implementer-and-fix-prompts-unchanged',
      run() {
        const full = cardsArgs();
        const comp = cardsArgs({ verifierScope: 'completeness' });
        const noop = (a) => c.buildVerifierPrompt(a, layer, null, [], 'verify-noop', 'nic do zrobienia', '1. brak mappera X');
        if (noop(full) !== noop(comp)) return 'prompt twierdzenia no-op (verify-noop) się zmienił';
        const gate = (a, d) => c.buildFinalGatePrompt(a, ['typecheck', 'lint-ratchet'], ['src/a.ts'], 'tree', [], probe, [], d);
        for (const d of [undefined, { mode: 'on', rules: LEAN_RULES }, { mode: 'holdout', rules: LEAN_RULES }]) {
          if (gate(full, d) !== gate(comp, d)) return 'prompt bramki końcowej się zmienił (delegacja ' + (d ? d.mode : 'brak') + ')';
        }
        if (!/KARTA KONWENCJE/.test(gate(comp))) return 'bramka końcowa w trybie completeness straciła pełne karty';
        if (c.buildImplPrompt(full, layer, 1, null, 0, null) !== c.buildImplPrompt(comp, layer, 1, null, 0, null)) return 'prompt implementera się zmienił';
        const viol = 'src/infrastructure/a.ts:3 — completeness-unit — brak mappera';
        if (c.buildImplPrompt(full, layer, 2, viol, 0, null) !== c.buildImplPrompt(comp, layer, 2, viol, 0, null)) return 'prompt poprawki (cardsForFix) się zmienił';
        return null;
      },
    },
    {
      name: 'completeness-turns-off-layer-delegation-only-and-gate-delegation-and-verify-sample-work-as-before',
      run() {
        const full = cardsArgs();
        const comp = cardsArgs({ verifierScope: 'completeness' });
        const lp = { typecheck: 'pass', tests: 'pass', projectLint: 'pass' };
        const l = { id: 'application', dirs: ['src/application/'], checks: ['typecheck', 'lint-ratchet'] };
        if (c.delegationFor(full, l, lp).mode === 'off') return 'kontrola: delegacja warstwy w trybie full jest wyłączona (zła kalibracja testu?)';
        if (c.delegationFor(comp, l, lp).mode !== 'off') return 'delegacja warstwy działa w trybie completeness';
        const g = (a) => JSON.stringify(c.gateDelegationFor(a, ['typecheck', 'lint-ratchet'], lp));
        if (g(full) !== g(comp) || JSON.parse(g(comp)).mode === 'off') return 'delegacja bramki zmieniona: ' + g(comp) + ' vs ' + g(full);
        for (const id of ['application', 'domain', 'application:producer']) {
          const d = (a) => JSON.stringify(c.verifySampleDecision({ ...a, verifySample: 0.5 }, { id, dirs: ['x/'], checks: ['typecheck'] }, { typecheck: 'pass', tests: 'pass' }, ['x/a.ts'], 'implement', 1, 0));
          if (d(full) !== d(comp)) return 'verifySample zmienia decyzję pod trybem completeness dla ' + id;
        }
        return null;
      },
    },
    {
      name: 'layer-loop-wires-the-completeness-branch-before-the-cards-and-marks-the-report',
      run() {
        const src = fs.readFileSync(TEMPLATE, 'utf8');
        const at = (re) => { const m = re.exec(src); return m ? m.index : -1; };
        const branch = at(/if \(verifierScopeOf\(a\) === 'completeness'\) \{\n\s+return existing \+ scopeBlock\(layer, a\)/);
        const cards = at(/const vcards = delegatedCards\(a, cardsForVerifier\(a, baseId\(layer\)\)/);
        if (branch < 0 || cards < 0 || !(branch < cards)) return 'gałąź completeness nie leży przed doborem kart: ' + JSON.stringify({ branch, cards });
        if (!/if \(verifierScopeOf\(a\) === 'completeness'\) report\.verifierScope = 'completeness'/.test(src)) return 'ślad trybu w raporcie nie jest warunkowany trybem';
        if (!/if \(verifierScopeOf\(a\) === 'completeness'\) return \{ mode: 'off', rules: \[\] \}/.test(src)) return 'delegationFor nie wyłącza delegacji w trybie completeness';
        const gate = /function gateDelegationFor\([\s\S]*?\n\}/.exec(src);
        if (!gate || /verifierScopeOf/.test(gate[0])) return 'delegacja bramki końcowej zależy od trybu weryfikatora warstwy';
        return null;
      },
    },
  ];
}

// ── bieg ─────────────────────────────────────────────────────────────────────────
(async () => {
  const core = (await import('file://' + CORE)).default;
  const cases = CASES(core);
  let failed = 0;

  for (const t of cases) {
    let err;
    try { err = t.run(); } catch (e) { err = 'wyjątek: ' + e.message; }
    if (err) { failed++; process.stdout.write(`  ❌ ${t.name} — ${err}\n`); }
    else process.stdout.write(`  ✅ ${t.name}\n`);
  }

  // Bramka regresji kształtu: kanoniczny skrypt MUSI przechodzić workflow-lint bez naruszeń.
  // Ten sam plik jest fixture'em w tests/flow-evals/workflow-lint/run.js — tutaj sprawdzamy
  // go przez realne CLI, żeby złapać też awarię samego narzędzia, nie tylko funkcji lint().
  const lint = spawnSync('node', [path.join(REPO, 'hooks', 'workflow-lint.js'), TEMPLATE], { encoding: 'utf8' });
  // „LINT OK" pojawia się także z licznikiem ostrzeżeń („LINT OK (1 warn)") — kanoniczny
  // skrypt ma być czysty, więc wymagamy braku znaczników WARN/ERROR w wyjściu.
  const clean = lint.status === 0 && /LINT OK/.test(lint.stdout) && !/\[WL\d+\]/.test(lint.stdout);
  if (clean) process.stdout.write('  ✅ canonical-script-passes-workflow-lint\n');
  else { failed++; process.stdout.write(`  ❌ canonical-script-passes-workflow-lint — ${(lint.stdout + lint.stderr).trim()}\n`); }

  const total = cases.length + 1;
  process.stdout.write(`\n${total - failed}/${total} passed\n`);
  process.exit(failed ? 1 : 0);
})();
