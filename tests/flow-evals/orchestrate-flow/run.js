#!/usr/bin/env node
/**
 * tests/flow-evals/orchestrate-flow/run.js — eval L1: CAŁY skrypt Workflow `orchestrate.template.mjs` z atrapą agenta.
 *
 * Zero LLM, zero sieci. Pozostałe evale (`orchestrate-script`) testują czyste funkcje wycięte z szablonu; tu
 * wykonujemy szablon od początku do końca jako funkcję async z wstrzykniętymi `agent`, `log`, `args`, `phase`
 * (tak jak robi to Workflow), więc sprawdzamy też miejsca wywołań, których test funkcji nie dotyka: rundę
 * naprawczą po bramce końcowej, rundę 2 i opcje eksperymentalne `gateDelta` (E2) i `gateDiff` (E3).
 * Prawdziwy przebieg kosztuje kilka-kilkanaście dolarów, a błąd w rundzie 2 marnuje go w całości.
 *
 * Atrapa odpowiada wg kształtu schematu (nie wg etykiety, poza bramką końcową): implementer zmienia jeden plik,
 * sonda i weryfikator warstwy dają zielone, bramka końcowa rundy 1 daje NO_GO z jednym ustaleniem, runda 2 daje GO.
 *
 * Uruchom: node tests/flow-evals/orchestrate-flow/run.js
 */
const fs = require('fs');
const path = require('path');

const REPO = path.resolve(__dirname, '..', '..', '..');
const TEMPLATE = fs.readFileSync(path.join(REPO, 'scripts', 'workflow', 'orchestrate.template.mjs'), 'utf8')
  .replace(/^export const meta/m, 'const meta');
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;

const ARGS = {
  task: { id: 'TS-FIX-001', title: 'Zadanie testowe', taskFile: 't.md', analysisFile: 'a.md', decisions: [], layersDone: [] },
  layers: [
    { id: 'infrastructure', dirs: ['src/infrastructure/'], agent: 'infra-impl', role: 'Styk ze światem.', checks: ['typecheck'], skip: false, tests: false, optional: false, layerPatterns: [] },
  ],
  patterns: [],
  checks: { byLayer: {}, finalGate: [] },
  budgets: { verify: { max_tool_calls: 12, on_limit: 'emit-partial' } },
  knowledge: { collection: 'x' },
  humanVoice: { language: 'pl' },
  verifiers: { layer: 'cqv', maxAttempts: 2, onMax: 'ESCALATE_AND_HALT', finalGate: 'sec-gate', onFail: 'ESCALATE_AND_HALT' },
  exit: 'STAGE_NOT_COMMIT',
  baseSha: 'abc1234',
  treeBinding: false,
  dirtyAtStart: [],
};

// round1: 'NO_GO' (domyślnie) albo 'GO'. Zwraca { report, calls, unknown }.
// implNote / verifyNote: `deviation_note` zwracane przez implementera i weryfikatora warstwy (nie bramki końcowej).
// layerNoGoOnce: pierwszy werdykt weryfikatora warstwy to NO_GO (druga próba implementera).
// layerProbes / finalProbes (ORC-180): kolejne wyniki sondy warstwy (`<warstwa>-checks-N`) i sondy bramki końcowej (`final-checks[-r2]`),
// ostatni powtarza się bez końca; domyślnie null = dotychczasowe zachowanie atrapy.
async function runFlow(extra = {}, { round1 = 'NO_GO', template = TEMPLATE, implNote = null, verifyNote = null, layerNoGoOnce = false, probeRedOnce = false, layerProbes = null, finalProbes = null, implFiles = null, implExtra = null } ={}) {
  let implCalls = 0;
  let layerProbeIdx = 0;
  let finalProbeIdx = 0;
  let layerNoGoLeft = layerNoGoOnce ? 1 : 0;
  let probeRedLeft = probeRedOnce ? 1 : 0; // pierwsza sonda warstwy czerwona (typecheck), kolejne zielone
  const calls = [];
  const unknown = [];
  let fingerprints = 0;
  const agent = async (prompt, opts = {}) => {
    const label = opts.label || '';
    calls.push({ label, prompt, model: opts.model, schema: opts.schema, maxTurns: opts.maxTurns });
    const props = (opts.schema && opts.schema.properties) || {};
    if ('changed_files' in props) return { changed_files: implFiles || ['src/infrastructure/a.ts'], summary: 'ok',...(implNote ? { deviation_note: implNote } : {}), ...((implExtra && implExtra(implCalls++)) || {}) };
    if ('verdict' in props) {
      if (label === 'final-gate' && round1 === 'NO_GO') {
        return { verdict: 'NO_GO', violations: ['src/infrastructure/a.ts:3 — a1 — popraw'], findings: [{ ruleId: 'a1', line: 3, file: 'src/infrastructure/a.ts' }], rationale: 'r' };
      }
      if (layerNoGoLeft && !label.startsWith('final-gate')) {
        layerNoGoLeft--;
        return { verdict: 'NO_GO', violations: ['src/infrastructure/a.ts:3 — popraw'], rationale: 'r', ...(verifyNote ? { deviation_note: verifyNote } : {}) };
      }
      return { verdict: 'GO', violations: [], rationale: 'r', ...(verifyNote && !label.startsWith('final-gate') ? { deviation_note: verifyNote } : {}) };
    }
    if ('typecheck' in props) {
      if (finalProbes && label.startsWith('final-checks')) return finalProbes[Math.min(finalProbeIdx++, finalProbes.length - 1)];
      if (layerProbes && /-checks-\d+$/.test(label)) return layerProbes[Math.min(layerProbeIdx++, layerProbes.length - 1)];
      if (probeRedLeft && label.endsWith('-checks-1')) { probeRedLeft--; return { typecheck: 'fail', tests: 'pass', lint: 'pass', tail: 'TS2322: x' }; }
      return { typecheck: 'pass', tests: 'pass', lint: 'pass' };
    }
    if ('fingerprint' in props) return { fingerprint: 'fp' + fingerprints++ };
    if ('files' in props) return { files: implFiles || ['src/infrastructure/a.ts'], commits: 0 };
    if ('removed' in props) return { removed: [] };
    unknown.push(label + ' ' + JSON.stringify(Object.keys(props)));
    return {};
  };
  const fn = new AsyncFunction('agent', 'log', 'args', 'phase', template);
  const report = await fn(agent, () => {}, Object.assign({}, ARGS, extra), () => {});
  return { report, calls, unknown };
}

const promptOf = (r, label) => { const c = r.calls.find((x) => x.label === label); return c ? c.prompt : null; };

const CASES = [
  {
    name: 'base-flow-reaches-round-2-and-ends-go-with-full-review',
    async run() {
      const r = await runFlow();
      if (r.unknown.length) return `atrapa nie zna schematu kroku: ${r.unknown.join('; ')}`;
      if (!r.report.finalGate || r.report.finalGate.verdict !== 'GO') return `werdykt końcowy: ${JSON.stringify(r.report.finalGate)}`;
      const g2 = promptOf(r, 'final-gate-r2');
      if (!g2) return 'brak rundy 2 bramki po NO_GO z naprawialnym ustaleniem';
      if (!/Zweryfikuj poprawki i całość/.test(g2) || /TRYB DELTY/.test(g2)) return 'domyślna runda 2 nie czyta całości';
      if (/TRYB DIFFU/.test(promptOf(r, 'final-gate'))) return 'domyślna runda 1 ma tryb diffu';
      if ('finalGateDelta' in r.report || 'finalGateDiff' in r.report) return 'ślad opcji w raporcie bez włączonej opcji';
      const fix = r.report.finalFix;
      if (!fix || JSON.stringify(fix.changedFiles) !== JSON.stringify(['src/infrastructure/a.ts'])) return `finalFix.changedFiles: ${JSON.stringify(fix)}`;
      return null;
    },
  },
  {
    // TASK-OBS-020: kolektor czyta numer, powód i flagi z `result` skryptu (jak plan i silnik), więc szablon musi je oddać bez zmian.
    name: 'report-carries-run-meta-from-args-and-null-without-it',
    async run() {
      const meta = { seq: 2, reason: 'redo', flags: { gateDelta: true, gateDiff: false, gateR2Model: 'auto', delegation: 'off' } };
      const r = await runFlow({ runMeta: meta }, { round1: 'GO' });
      if (JSON.stringify(r.report.runMeta) !== JSON.stringify(meta)) return `report.runMeta: ${JSON.stringify(r.report.runMeta)}`;
      const none = await runFlow({}, { round1: 'GO' });
      if (!('runMeta' in none.report) || none.report.runMeta !== null) return `bez runMeta w args oczekiwano null, jest ${JSON.stringify(none.report.runMeta)}`;
      return null;
    },
  },
  {
    name: 'gate-delta-round-2-gets-changed-files-and-round-1-rule-ids',
    async run() {
      const r = await runFlow({ gateDelta: true });
      if (r.unknown.length) return `atrapa nie zna schematu kroku: ${r.unknown.join('; ')}`;
      const g2 = promptOf(r, 'final-gate-r2');
      if (!g2) return 'brak rundy 2';
      if (!/TRYB DELTY/.test(g2) || /Zweryfikuj poprawki i całość/.test(g2)) return 'runda 2 nie jest w trybie delty';
      if (!/- src\/infrastructure\/a\.ts/.test(g2)) return 'delta bez pliku zmienionego przez naprawę';
      if (!/reguły z rundy 1: a1/.test(g2)) return 'delta bez ruleId z findings rundy 1';
      if (!/NIE wpisuj ich do `unverified_scope`/.test(g2)) return 'delta nie chroni przed wymuszonym NO_GO z luk';
      if (JSON.stringify(r.report.finalGateDelta) !== JSON.stringify({ files: 1, ruleIds: ['a1'] })) return `report.finalGateDelta: ${JSON.stringify(r.report.finalGateDelta)}`;
      if (r.report.finalGate.verdict !== 'GO') return 'przepływ z deltą nie kończy się GO';
      return null;
    },
  },
  {
    name: 'first-gate-prompt-is-identical-with-and-without-gate-delta',
    async run() {
      const a = promptOf(await runFlow(), 'final-gate');
      const b = promptOf(await runFlow({ gateDelta: true }), 'final-gate');
      return a && a === b ? null : 'gateDelta zmienił prompt PIERWSZEJ bramki (kryterium: pierwszy przebieg bez zmian)';
    },
  },
  {
    name: 'gate-diff-round-1-gets-diff-block-with-run-base',
    async run() {
      const r = await runFlow({ gateDiff: true });
      if (r.unknown.length) return `atrapa nie zna schematu kroku: ${r.unknown.join('; ')}`;
      const g1 = promptOf(r, 'final-gate');
      if (!/TRYB DIFFU/.test(g1) || !/`git diff -U25 abc1234`/.test(g1)) return 'runda 1 bez bloku diffu z bazą przebiegu';
      if (r.report.finalGateDiff !== true) return `report.finalGateDiff: ${r.report.finalGateDiff}`;
      if (/TRYB DELTY/.test(promptOf(r, 'final-gate-r2'))) return 'gateDiff włączył deltę rundy 2 (opcje mają być niezależne)';
      return r.report.finalGate.verdict === 'GO' ? null : 'przepływ z trybem diffu nie kończy się GO';
    },
  },
  {
    name: 'both-options-are-independent-and-compose',
    async run() {
      const r = await runFlow({ gateDelta: true, gateDiff: true });
      if (!/TRYB DIFFU/.test(promptOf(r, 'final-gate')) || !/TRYB DELTY/.test(promptOf(r, 'final-gate-r2'))) return 'obie opcje razem nie działają';
      return r.report.finalGate.verdict === 'GO' ? null : 'werdykt końcowy nie GO';
    },
  },
  {
    name: 'gate-delta-without-repair-does-not-leave-a-trace',
    async run() {
      const r = await runFlow({ gateDelta: true }, { round1: 'GO' });
      if (promptOf(r, 'final-gate-r2')) return 'runda 2 po GO w rundzie 1';
      if ('finalGateDelta' in r.report) return 'ślad delty bez rundy 2';
      return r.report.finalGate.verdict === 'GO' ? null : 'werdykt końcowy nie GO';
    },
  },
  // ── ORC-168: gateR2Model — runda 2 bramki w trybie delty na Sonnecie. `finalGateModel: 'opus'` daje rozróżnialny model rundy 1 ──
  {
    name: 'gate-r2-model-sonnet-switches-only-delta-round-2-and-leaves-round-1',
    async run() {
      const r = await runFlow({ gateDelta: true, gateR2Model: 'sonnet', finalGateModel: 'opus' });
      if (r.unknown.length) return `atrapa nie zna schematu kroku: ${r.unknown.join('; ')}`;
      const g1 = r.calls.find((c) => c.label === 'final-gate');
      const g2 = r.calls.find((c) => c.label === 'final-gate-r2');
      if (!g1 || !g2) return 'brak rundy 1 lub 2 bramki';
      if (g1.model !== 'opus') return `runda 1 zmieniła model: ${g1.model}`;
      if (g2.model !== 'sonnet') return `runda 2 w delcie powinna iść na sonnet, jest: ${g2.model}`;
      if (!/TRYB DELTY/.test(g2.prompt)) return 'runda 2 nie jest w trybie delty';
      return r.report.finalGate.verdict === 'GO' ? null : 'werdykt końcowy nie GO';
    },
  },
  {
    name: 'gate-r2-model-sonnet-without-delta-changes-nothing',
    async run() {
      const r = await runFlow({ gateR2Model: 'sonnet', finalGateModel: 'opus' });
      const g2 = r.calls.find((c) => c.label === 'final-gate-r2');
      if (!g2) return 'brak rundy 2';
      if (/TRYB DELTY/.test(g2.prompt)) return 'delta włączyła się bez gateDelta';
      return g2.model === 'opus' ? null : `bez delty runda 2 musi zostać na modelu rundy 1, jest: ${g2.model}`;
    },
  },
  {
    name: 'gate-r2-model-auto-and-unknown-values-keep-round-2-on-round-1-model',
    async run() {
      for (const v of [undefined, 'auto', 'opus', 'haiku', 'SONNET', true]) {
        const r = await runFlow({ gateDelta: true, finalGateModel: 'opus', gateR2Model: v });
        const g2 = r.calls.find((c) => c.label === 'final-gate-r2');
        if (!g2) return `brak rundy 2 dla gateR2Model=${JSON.stringify(v)}`;
        if (g2.model !== 'opus') return `gateR2Model=${JSON.stringify(v)} zmienił model rundy 2 na ${g2.model} (tylko dokładnie 'sonnet' ma to robić)`;
      }
      return null;
    },
  },
  {
    name: 'gate-r2-model-with-inherited-round-1-adds-model-only-to-round-2',
    async run() {
      const r = await runFlow({ gateDelta: true, gateR2Model: 'sonnet', finalGateModel: 'inherit' });
      const g1 = r.calls.find((c) => c.label === 'final-gate');
      const g2 = r.calls.find((c) => c.label === 'final-gate-r2');
      if (g1.model !== undefined) return `runda 1 z inherit nie może dostać modelu, ma: ${g1.model}`;
      return g2.model === 'sonnet' ? null : `runda 2 po inherit powinna dostać sonnet, jest: ${g2.model}`;
    },
  },
  {
    name: 'gate-r2-model-does-not-change-first-gate-prompt-or-options',
    async run() {
      const a = await runFlow({ gateDelta: true, finalGateModel: 'opus' });
      const b = await runFlow({ gateDelta: true, gateR2Model: 'sonnet', finalGateModel: 'opus' });
      const first = (r) => { const c = r.calls.find((x) => x.label === 'final-gate'); return JSON.stringify([c.prompt, c.model]); };
      return first(a) === first(b) ? null : 'gateR2Model zmienił pierwszą bramkę (prompt lub model)';
    },
  },
  {
    name: 'minified-emitted-script-behaves-identically-to-template',
    async run() {
      // Skrypt wysyłany do okna zatwierdzenia jest minifikowany (komentarze i wcięcia, limit 200 000 znaków).
      // Dowód równoważności: te same wywołania agentów (etykieta + prompt + schemat) i ten sam raport.
      const { minifyScript } = await import(path.join(REPO, 'scripts', 'lib', 'script-minify.mjs'));
      const src = fs.readFileSync(path.join(REPO, 'scripts', 'workflow', 'orchestrate.template.mjs'), 'utf8');
      const min = minifyScript(src);
      if (min.text === null) return 'minifikacja niedostępna: ' + min.reason;
      if (min.text.length > src.length * 0.7) return `minifikacja za słaba: ${src.length} → ${min.text.length}`;
      const extra = { patterns: [{ path: 'p/a_summary.md', origin: 'always', card: true, content: '## Reguły\n  - wcięcie $& zostaje\n\n\n  - po pustych liniach' }] };
      const base = await runFlow(extra);
      const small = await runFlow(extra, { template: min.text.replace(/^export const meta/m, 'const meta') });
      const sig = (r) => JSON.stringify(r.calls.map((c) => [c.label, c.prompt]));
      if (sig(base) !== sig(small)) return 'prompty po minifikacji różnią się od szablonu';
      if (JSON.stringify(base.report) !== JSON.stringify(small.report)) return 'raport po minifikacji różni się od szablonu';
      return null;
    },
  },
  {
    name: 'offloaded-cards-send-agents-to-the-bundle-file-and-inline-stays-unchanged',
    async run() {
      const body = 'TREŚĆ-KARTY-NIE-MA-PRAWA-WEJŚĆ-DO-PROMPTU';
      const inline = { patterns: [{ path: 'p/a_summary.md', origin: 'always', card: true, content: body }] };
      const off = {
        patterns: [{ path: 'p/a_summary.md', origin: 'always', card: true }],
        cardBundles: { infrastructure: '/ctx/cards-infrastructure.md', 'verify:infrastructure': '/ctx/cards-verify-infrastructure.md', __all: '/ctx/cards-__all.md' },
      };
      const a = await runFlow(inline);
      const b = await runFlow(off);
      if (b.unknown.length) return `atrapa nie zna schematu kroku: ${b.unknown.join('; ')}`;
      if (!a.calls.some((c) => c.prompt.includes(body))) return 'tryb wbudowany przestał wklejać treść karty';
      const impl = b.calls.find((c) => c.label === 'infrastructure-impl');
      const ver = b.calls.find((c) => c.label === 'infrastructure-verify');
      const gate = promptOf(b, 'final-gate');
      for (const [n, pr, f] of [['implementer', impl && impl.prompt, 'cards-infrastructure.md'], ['weryfikator', ver && ver.prompt, 'cards-verify-infrastructure.md'], ['bramka', gate, 'cards-__all.md']]) {
        if (!pr) return `brak promptu: ${n}`;
        if (!pr.includes('/ctx/' + f)) return `${n}: prompt bez ścieżki pliku kart ${f}`;
        if (!/jedno wywołanie Read na ten plik/.test(pr)) return `${n}: prompt bez polecenia Read pliku kart`;
        if (pr.includes(body)) return `${n}: treść karty weszła do promptu mimo wyniesienia`;
      }
      return b.report.finalGate && b.report.finalGate.verdict === 'GO' ? null : 'przepływ z wyniesionymi kartami nie kończy się GO';
    },
  },
  {
    name: 'card-scope-assigns-cards-to-layers-by-tags-conservatively',
    async run() {
      const { scopeCardsToLayers } = await import(path.join(REPO, 'scripts', 'lib', 'card-scope.mjs'));
      const card = (path_, tags, origin = 'trigger') => ({ path: path_, origin, content: '# K\n\n**Tags**: ' + tags.map((t) => '"' + t + '"').join(', ') + '\n' });
      const layers = [
        { id: 'domain', tags: ['api:domain'], skip: true },
        { id: 'application', tags: ['api:app'] },
        { id: 'infrastructure:x', base: 'infrastructure', tags: ['api:data-access'] },
        { id: 'infrastructure:y', base: 'infrastructure', tags: ['api:data-access'] },
      ];
      const running = layers.filter((l) => !l.skip);
      const r = Object.fromEntries(scopeCardsToLayers([
        card('app', ['api:app']), card('sub', ['api:app:cross-context']), card('two', ['api:app', 'api:data-access']),
        card('dom', ['api:domain:aggregate']), card('cross', ['api:security']), card('any', ['api:domain', 'any:process']),
        { path: 'notags', origin: 'always', content: '# K\nbez tagów' }, card('fromAnalysis', ['api:app'], 'analysis'),
        card('fromLayer', ['api:app'], 'layer:infrastructure'),
      ], running, layers).map((p) => [p.path, p.forLayers]));
      const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
      if (!eq(r.app, ['application'])) return 'karta api:app nie poszła tylko do application: ' + JSON.stringify(r.app);
      if (!eq(r.sub, ['application'])) return 'tag z przyrostkiem (api:app:cross-context) nie pasuje do api:app';
      if (!eq(r.two, ['application', 'infrastructure'])) return 'karta z dwoma tagami: ' + JSON.stringify(r.two) + ' (warstwa bazowa raz, mimo dwóch jednostek)';
      if (!eq(r.dom, [])) return 'karta tylko pominiętej warstwy powinna mieć forLayers: [] (nikt oprócz bramki): ' + JSON.stringify(r.dom);
      if (r.cross !== undefined) return 'karta przekrojowa (bez dopasowania do planu) powinna iść do wszystkich';
      if (r.any !== undefined) return 'karta z any:* powinna iść do wszystkich';
      if (r.notags !== undefined) return 'karta bez tagów powinna iść do wszystkich';
      if (r.fromAnalysis !== undefined || r.fromLayer !== undefined) return 'karty z analizy i z warstwy nie podlegają zawężeniu';
      const withUntagged = scopeCardsToLayers([card('app', ['api:app'])], [{ id: 'application', tags: ['api:app'] }, { id: 'misc', tags: [] }]);
      return eq(withUntagged[0].forLayers, ['application', 'misc']) ? null : 'warstwa bez tagów powinna dostawać wszystko: ' + JSON.stringify(withUntagged[0].forLayers);
    },
  },
  {
    name: 'implementer-cards-are-scoped-but-verifier-and-gate-get-everything',
    async run() {
      const mk = (name, forLayers) => ({ path: 'p/' + name + '_summary.md', origin: 'trigger', card: true, content: 'TREŚĆ-' + name, ...(forLayers ? { forLayers } : {}) });
      const patterns = [mk('APP', ['application']), mk('INFRA', ['infrastructure']), mk('NOBODY', []), mk('ALL')];
      const r = await runFlow({ patterns });
      const impl = promptOf(r, 'infrastructure-impl');
      const ver = promptOf(r, 'infrastructure-verify');
      const gate = promptOf(r, 'final-gate');
      if (!impl.includes('TREŚĆ-INFRA') || !impl.includes('TREŚĆ-ALL')) return 'implementer: brak karty własnej albo ogólnej';
      if (impl.includes('TREŚĆ-APP') || impl.includes('TREŚĆ-NOBODY')) return 'implementer: dostał kartę cudzej warstwy albo karty bez adresata';
      // ORC-164: weryfikator warstwy nie podlega zawężeniu (archiwum: 36% NO_GO cytowało regułę z karty, której zawężenie by nie dało)
      for (const k of ['APP', 'INFRA', 'NOBODY', 'ALL']) if (!ver.includes('TREŚĆ-' + k)) return 'weryfikator nie dostał karty ' + k + ' (powinien dostać komplet planu)';
      return ['APP', 'INFRA', 'NOBODY', 'ALL'].every((k) => gate.includes('TREŚĆ-' + k)) ? null : 'bramka końcowa nie dostała kompletu kart';
    },
  },
  {
    // TASK-FEEDBACK-LOOP-001: do 2026-11-28 notatka weryfikatora nadpisywała notatkę implementera z tej samej warstwy
    // i do skrzynki trafiała jedna. Tu cały łańcuch: skrypt → `deviation_notes` w raporcie → report-deviation → rekordy.
    name: 'implementer-and-verifier-notes-of-one-layer-both-reach-the-inbox',
    async run() {
      const implNote = { category: 'pattern_card', card: 'repository-pattern', ruleId: 'R7', text: 'implementer: karta R7 nie rozstrzyga przypadku' };
      const verifyNote = { category: 'plan', file: 'src/infrastructure/a.ts', text: 'weryfikator: katalog warstwy nie pasuje do taska' };
      const r = await runFlow({}, { round1: 'GO', implNote, verifyNote });
      if (r.unknown.length) return `atrapa nie zna schematu kroku: ${r.unknown.join('; ')}`;
      const layer = r.report.layers.find((l) => l.id === 'infrastructure');
      const notes = (layer && layer.deviation_notes) || [];
      if (notes.length !== 2) return `oczekiwano 2 notatek warstwy, jest ${notes.length}: ${JSON.stringify(layer)}`;
      if (notes.map((n) => n.from).join() !== 'implementer,verifier') return `role autorów: ${notes.map((n) => n.from).join()}`;
      if ('deviation_note' in layer) return 'stare pole deviation_note zostało obok deviation_notes';
      // krok 5 /orchestrate: każda notatka → jedno wywołanie report-deviation (pola 1:1 z notatki)
      const os = require('os');
      const { spawnSync } = require('child_process');
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'eval-flow-notes-'));
      const env = { ...process.env, CLAUDE_INBOX_DIR: path.join(dir, 'inbox'), CLAUDE_TELEMETRY_DIR: path.join(dir, 'events') };
      for (const n of notes) {
        const args = ['--project', 'demo', '--trigger', 'agent_note', '--category', n.category || 'other', '--reason', n.text, '--layer', layer.id, '--task', 'TS-FIX-001'];
        if (n.card) args.push('--card', n.card);
        if (n.ruleId) args.push('--rule-id', n.ruleId);
        if (n.file) args.push('--file', n.file);
        const res = spawnSync(process.execPath, [path.join(REPO, 'scripts', 'report-deviation.mjs'), ...args], { encoding: 'utf8', env });
        if (res.status !== 0) return `report-deviation exit ${res.status}: ${res.stderr}`;
      }
      const written = fs.readdirSync(env.CLAUDE_INBOX_DIR).filter((f) => f.endsWith('.md')).sort();
      fs.rmSync(dir, { recursive: true, force: true });
      return JSON.stringify(written) === JSON.stringify(['DEV-pattern-card-repository-pattern-r7.md', 'DEV-plan-src-infrastructure-a-ts.md'])
        ? null : `do skrzynki trafiły: ${JSON.stringify(written)}`;
    },
  },
  {
    // TASK-ORC-ENGINE-FIXES-001: naprawa po bramce końcowej to ta sama ścieżka `buildImplPrompt(…, próba 2, ustalenia)` co poprawka
    // warstwy. Pierwsza próba niesie komplet kart warstwy, naprawa tylko te, których reguły cytuje ustalenie bramki (`a1`).
    name: 'final-fix-gets-only-cards-cited-by-the-gate-findings',
    async run() {
      const card = (title, ids) => `# ${title}\n\n## MUST\n` + ids.map((i) => `- **${i}** — reguła ${i}.`).join('\n') + '\n';
      const patterns = [
        { path: 'infrastructure/repo-pattern.md', card: true, source: 'infrastructure/repo-pattern_summary.md', content: card('KARTA-A', ['A1', 'A2']), origin: 'layer:infrastructure', matchedKeywords: [] },
        { path: 'cross-layer/other-pattern.md', card: true, source: 'cross-layer/other-pattern_summary.md', content: card('KARTA-B', ['B1']), origin: 'always', matchedKeywords: [] },
      ];
      const r = await runFlow({ patterns });
      const first = promptOf(r, 'infrastructure-impl');
      const fix = promptOf(r, 'infrastructure-final-fix');
      if (!first || !fix) return `brak promptów: impl=${!!first} final-fix=${!!fix}`;
      if (!first.includes('KARTA-A') || !first.includes('KARTA-B')) return 'pierwsza próba implementera nie niesie kompletu kart';
      if (!fix.includes('KARTA-A')) return 'naprawa bramki zgubiła kartę z cytowaną regułą a1';
      if (fix.includes('KARTA-B')) return 'naprawa bramki niesie kartę KARTA-B, której reguł ustalenie nie cytuje';
      return null;
    },
  },
  {
    // TASK-ORC-ENGINE-FIXES-001: schemat implementera nie ma pól bez konsumenta, a prośba o lukę w karcie idzie do `deviation_note`.
    name: 'implementer-schema-and-prompt-ask-only-for-fields-with-a-consumer',
    async run() {
      const patterns = [{ path: 'infrastructure/repo-pattern.md', card: true, content: '# K\n- **A1** — x\n', origin: 'layer:infrastructure', matchedKeywords: [] }];
      const r = await runFlow({ patterns }, { round1: 'GO' });
      const call = r.calls.find((x) => x.label === 'infrastructure-impl');
      if (!call) return 'brak wywołania implementera';
      const props = Object.keys((call.schema && call.schema.properties) || {});
      for (const dead of ['gap', 'notes']) if (props.includes(dead)) return `schemat implementera ma pole ${dead} bez konsumenta`;
      if (/`gap:/.test(call.prompt)) return 'prompt implementera prosi o `gap:`, którego nikt nie czyta';
      return /deviation_note/.test(call.prompt) ? null : 'prompt nie odsyła luki w karcie do deviation_note';
    },
  },
  {
    // TASK-ORC-ENGINE-FIXES-001: hipoteza „weryfikator nadpisuje deviationNote implementera" NIE potwierdziła się na develop
    // (naprawione w TASK-FEEDBACK-LOOP-001; test wyżej pokrywa jedną próbę). Tu DWIE próby warstwy: weryfikator daje NO_GO
    // z notatką, implementer poprawia (z tą samą notatką), weryfikator daje GO — obie role zostają, bez duplikatów.
    name: 'notes-of-both-roles-survive-two-attempts-without-duplicates',
    async run() {
      const implNote = { category: 'pattern_card', card: 'repo', ruleId: 'R7', text: 'implementer: karta R7 nie rozstrzyga' };
      const verifyNote = { category: 'plan', text: 'weryfikator: katalog nie pasuje' };
      const r = await runFlow({}, { round1: 'GO', implNote, verifyNote, layerNoGoOnce: true });
      if (r.calls.filter((x) => x.label.startsWith('infrastructure-impl')).length !== 2) return 'warstwa nie przeszła dwóch prób implementera';
      const layer = r.report.layers.find((l) => l.id === 'infrastructure');
      const notes = (layer && layer.deviation_notes) || [];
      return notes.map((n) => n.from).join() === 'implementer,verifier' ? null : `notatki po dwóch próbach: ${JSON.stringify(notes)}`;
    },
  },
  {
    name: 'legacy-string-note-still-reaches-the-report',
    async run() {
      const r = await runFlow({}, { round1: 'GO', implNote: '[config] rola agenta nie pasuje do stosu' });
      const layer = r.report.layers.find((l) => l.id === 'infrastructure');
      const n = layer && layer.deviation_notes && layer.deviation_notes[0];
      return n && n.category === 'config' && n.text === 'rola agenta nie pasuje do stosu' && n.from === 'implementer' ? null : `notatka tekstowa: ${JSON.stringify(layer && layer.deviation_notes)}`;
    },
  },
  // ── TASK-ORC-VERIFY-SAMPLING-001 (ORC-179): próbkowanie weryfikatora warstwy ───────────────────────────────────────
  {
    // Bez opcji (i przy każdej wartości spoza (0, 1)) przebieg jest ten sam co dotąd: te same wywołania, te same prompty, ten sam raport.
    name: 'verify-sample-off-leaves-calls-prompts-and-report-unchanged',
    async run() {
      const want = await runFlow({}, { round1: 'GO' });
      if (!want.calls.some((x) => x.label === 'infrastructure-verify')) return 'przebieg bazowy nie woła weryfikatora warstwy (atrapa się rozjechała)';
      if ('verifySample' in want.report) return 'raport bazowy ma ślad próbkowania';
      const sig = (r) => JSON.stringify({ calls: r.calls.map((x) => [x.label, x.prompt, x.model]), report: r.report });
      for (const v of [null, false, 0, 1, -0.5, 1.5, 'tak', NaN]) {
        const got = await runFlow({ verifySample: v }, { round1: 'GO' });
        if (sig(got) !== sig(want)) return `verifySample=${JSON.stringify(v)} zmienił przebieg`;
      }
      return null;
    },
  },
  {
    name: 'verify-sample-skips-the-verifier-of-a-green-layer-and-records-it',
    async run() {
      const p = pFor('skip');
      const r = await runFlow({ verifySample: p }, { round1: 'GO' });
      if (r.unknown.length) return `atrapa nie zna schematu kroku: ${r.unknown.join('; ')}`;
      if (r.calls.some((x) => x.label === 'infrastructure-verify')) return 'weryfikator warstwy został wywołany mimo wyboru „pomiń”';
      if (!r.calls.some((x) => x.label === 'infrastructure-checks-1')) return 'sonda warstwy nie została wykonana (próbkowanie nie może jej zastąpić)';
      const layer = r.report.layers.find((l) => l.id === 'infrastructure');
      if (!layer || layer.status !== 'GO' || layer.verifySkipped !== 'sample' || layer.attempts !== 1) return `warstwa: ${JSON.stringify(layer)}`;
      if (JSON.stringify(r.report.verifySample) !== JSON.stringify({ rate: p, skipped: ['infrastructure'], sampledIn: [] })) return `report.verifySample: ${JSON.stringify(r.report.verifySample)}`;
      if (!r.calls.some((x) => x.label === 'final-gate')) return 'po pominięciu weryfikatora przebieg nie doszedł do bramki końcowej';
      return r.report.finalGate && r.report.finalGate.verdict === 'GO' ? null : `werdykt końcowy: ${JSON.stringify(r.report.finalGate)}`;
    },
  },
  {
    name: 'verify-sample-sends-a-sampled-in-layer-to-the-verifier-as-before',
    async run() {
      const p = pFor('verify');
      const r = await runFlow({ verifySample: p }, { round1: 'GO' });
      if (!r.calls.some((x) => x.label === 'infrastructure-verify')) return 'warstwa wybrana do próby nie dostała weryfikatora';
      const layer = r.report.layers.find((l) => l.id === 'infrastructure');
      if (!layer || layer.status !== 'GO' || 'verifySkipped' in layer) return `warstwa: ${JSON.stringify(layer)}`;
      if (JSON.stringify(r.report.verifySample) !== JSON.stringify({ rate: p, skipped: [], sampledIn: ['infrastructure'] })) return `report.verifySample: ${JSON.stringify(r.report.verifySample)}`;
      // prompt weryfikatora i sondy bez zmian względem przebiegu bez opcji
      const base = await runFlow({}, { round1: 'GO' });
      return promptOf(r, 'infrastructure-verify') === promptOf(base, 'infrastructure-verify') ? null : 'opcja zmieniła prompt weryfikatora warstwy';
    },
  },
  {
    // Warstwa, której pierwsza sonda była czerwona, ma poprawkę i drugą próbę: tam weryfikator zostaje, nawet przy wyborze „pomiń”.
    name: 'verify-sample-never-skips-a-layer-after-a-red-first-probe',
    async run() {
      const r = await runFlow({ verifySample: pFor('skip') }, { round1: 'GO', probeRedOnce: true });
      if (r.calls.filter((x) => x.label.startsWith('infrastructure-impl')).length !== 2) return 'warstwa nie przeszła dwóch prób implementera (atrapa czerwonej sondy się rozjechała)';
      if (!r.calls.some((x) => x.label === 'infrastructure-verify')) return 'po czerwonej sondzie weryfikator został pominięty przez próbkowanie';
      const layer = r.report.layers.find((l) => l.id === 'infrastructure');
      if (!layer || 'verifySkipped' in layer) return `warstwa: ${JSON.stringify(layer)}`;
      return r.report.verifySample.skipped.length === 0 && r.report.verifySample.sampledIn.length === 0 ? null : `report.verifySample: ${JSON.stringify(r.report.verifySample)}`;
    },
  },
  {
    // Weryfikator, który już raz zwrócił NO_GO, ocenia też poprawkę: próbkowanie dotyczy tylko pierwszej próby.
    name: 'verify-sample-does-not-bypass-the-verifier-after-it-returned-no-go',
    async run() {
      const r = await runFlow({ verifySample: pFor('verify') }, { round1: 'GO', layerNoGoOnce: true });
      const verifies = r.calls.filter((x) => x.label === 'infrastructure-verify').length;
      if (verifies !== 2) return `weryfikator wywołany ${verifies}× zamiast 2× (NO_GO, poprawka, GO)`;
      const layer = r.report.layers.find((l) => l.id === 'infrastructure');
      return layer && layer.status === 'GO' && layer.attempts === 2 && !('verifySkipped' in layer) ? null : `warstwa: ${JSON.stringify(layer)}`;
    },
  },
  {
    name: 'verify-sample-decision-is-repeatable-between-runs-of-the-same-task',
    async run() {
      const p = pFor('skip');
      const a = await runFlow({ verifySample: p }, { round1: 'GO' });
      const b = await runFlow({ verifySample: p, runId: 'wf_inny' }, { round1: 'GO' });
      return JSON.stringify(a.report.verifySample) === JSON.stringify(b.report.verifySample) ? null : 'dwa przebiegi tego samego zadania wybrały różne warstwy';
    },
  },
  // ── TASK-ORC-DEPVALIDATE-PROBE-001 (ORC-180): `dep:validate` ma własne pole sondy, od sondy do poprawki i bramki ──────
  {
    name: 'dep-validate-red-sends-the-layer-back-to-the-implementer-with-the-verbatim-report',
    async run() { return depRedLayerScenario(TEMPLATE); },
  },
  {
    name: 'dep-validate-red-on-every-attempt-halts-the-layer-as-code-with-the-report',
    async run() {
      const r = await runFlow(DEP_ARGS, { round1: 'GO', layerProbes: [DEP_RED] });
      const lay = r.report.layers.find((l) => l.id === 'infrastructure') || {};
      if (lay.status !== 'ESCALATE_AND_HALT' || lay.cause !== 'code') return `warstwa po czerwonym dep:validate w każdej próbie: ${JSON.stringify({ status: lay.status, cause: lay.cause })}`;
      return String(lay.reason).includes(DEP_REPORT) ? null : 'powód zatrzymania bez raportu dep:validate: ' + String(lay.reason).slice(0, 200);
    },
  },
  {
    name: 'dep-validate-skipped-or-missing-field-is-reported-not-green',
    async run() { return depSkippedScenario(TEMPLATE); },
  },
  {
    name: 'dep-validate-red-in-the-final-gate-probe-overrides-a-go-verdict',
    async run() { return depRedFinalScenario(TEMPLATE); },
  },
  {
    // projekt bez `dep:validate` w checks: ten sam przebieg co dotąd, bez śladu kontroli w żadnym prompcie ani w raporcie
    // (schemat sondy jest statyczny i zawsze zna pole, jak `projectLint`; tu liczy się to, co widzi model i człowiek)
    name: 'project-without-dep-validate-leaves-every-prompt-and-the-report-without-any-trace',
    async run() {
      for (const opts of [{ round1: 'GO' }, { round1: 'NO_GO' }, { round1: 'GO', probeRedOnce: true }]) {
        const r = await runFlow({}, opts);
        if (!r.calls.some((x) => /-checks-1$/.test(x.label))) return 'przebieg bez sondy warstwy (atrapa się rozjechała, test nic nie dowodzi)';
        for (const x of r.calls) if (/depValidate|dep:validate/.test(x.prompt)) return `prompt ${x.label} bez dep:validate ma ślad kontroli`;
        if (/depValidate|dep:validate/.test(JSON.stringify(r.report))) return 'raport bez dep:validate ma ślad kontroli';
      }
      return null;
    },
  },
  // ── TASK-ORC-VERIFIER-COMPLETENESS-001 (ORC-181): weryfikator warstwy „tylko kompletność zadania” ────────────────────
  {
    // Bez trybu (i przy każdej wartości innej niż dokładnie `completeness`) przebieg jest ten sam: wywołania, prompty, modele, raport.
    name: 'verifier-scope-off-leaves-calls-prompts-and-report-unchanged',
    async run() {
      const want = await runFlow(COMP_BASE, { round1: 'GO' });
      const ver = want.calls.find((x) => x.label === 'infrastructure-verify');
      if (!ver || !/KARTA REPO/.test(ver.prompt)) return 'przebieg bazowy nie niesie kart w prompcie weryfikatora (atrapa się rozjechała)';
      if ('verifierScope' in want.report) return 'raport bazowy ma ślad trybu weryfikatora';
      const sig = (r) => JSON.stringify({ calls: r.calls.map((x) => [x.label, x.prompt, x.model, Object.keys((x.schema && x.schema.properties) || {})]), report: r.report });
      for (const v of [null, false, 'full', 'FULL', 'Completeness', 'completeness ', true, 1, 'tak']) {
        const got = await runFlow({ ...COMP_BASE, verifierScope: v }, { round1: 'GO' });
        if (sig(got) !== sig(want)) return `verifierScope=${JSON.stringify(v)} zmienił przebieg`;
      }
      return null;
    },
  },
  {
    name: 'verifier-scope-completeness-gives-the-layer-verifier-a-card-free-prompt-and-leaves-every-other-call-alone',
    async run() {
      const base = await runFlow(COMP_BASE, { round1: 'GO' });
      const comp = await runFlow({ ...COMP_BASE, verifierScope: 'completeness' }, { round1: 'GO' });
      if (comp.unknown.length) return `atrapa nie zna schematu kroku: ${comp.unknown.join('; ')}`;
      const labels = (r) => r.calls.map((x) => x.label).join();
      if (labels(base) !== labels(comp)) return `zmieniła się lista wywołań: ${labels(base)} → ${labels(comp)}`;
      let differ = 0;
      for (let i = 0; i < base.calls.length; i++) {
        const same = base.calls[i].prompt === comp.calls[i].prompt && base.calls[i].model === comp.calls[i].model;
        if (!same) { differ++; if (!/-verify$/.test(base.calls[i].label)) return `zmienił się prompt albo model kroku ${base.calls[i].label}`; }
      }
      if (differ !== 1) return `różni się ${differ} wywołań, oczekiwano 1 (weryfikator warstwy)`;
      const gate = comp.calls.find((x) => x.label === 'final-gate');
      if (!gate || !/KARTA REPO/.test(gate.prompt)) return 'bramka końcowa straciła karty';
      const impl = comp.calls.find((x) => x.label.startsWith('infrastructure-impl'));
      if (!impl || !/KARTA REPO/.test(impl.prompt)) return 'implementer stracił karty';
      return comp.report.finalGate && comp.report.finalGate.verdict === 'GO' && comp.report.verifierScope === 'completeness' ? null : `raport: ${JSON.stringify({ gate: comp.report.finalGate, scope: comp.report.verifierScope })}`;
    },
  },
  {
    // Pętla warstwy (NO_GO → poprawka implementera z kartami → ponowna weryfikacja) działa bez zmian; implementer nadal dostaje karty.
    name: 'verifier-scope-completeness-keeps-the-layer-retry-loop-and-the-fix-prompt-cards',
    async run() {
      const full = await runFlow(COMP_BASE, { round1: 'GO', layerNoGoOnce: true });
      const comp = await runFlow({ ...COMP_BASE, verifierScope: 'completeness' }, { round1: 'GO', layerNoGoOnce: true });
      const labels = (r) => r.calls.map((x) => x.label).join();
      if (labels(full) !== labels(comp)) return `pętla warstwy zmieniła kształt: ${labels(full)} → ${labels(comp)}`;
      const implOf = (r) => r.calls.filter((x) => x.label.startsWith('infrastructure-impl'));
      const implCalls = implOf(comp);
      if (implCalls.length !== 2) return `wywołań implementera: ${implCalls.length}, oczekiwano 2`;
      if (!/POPRAWKA \(próba 2\)/.test(implCalls[1].prompt) || !/src\/infrastructure\/a\.ts:3 — popraw/.test(implCalls[1].prompt)) return 'poprawka nie niesie naruszeń weryfikatora';
      if (implCalls[1].prompt !== implOf(full)[1].prompt) return 'prompt poprawki implementera różni się od trybu full';
      const verifies = comp.calls.filter((x) => x.label === 'infrastructure-verify');
      if (verifies.length !== 2 || verifies.some((x) => /KARTA REPO/.test(x.prompt) || !/NIE OCENIASZ KODU/.test(x.prompt))) return 'ponowna weryfikacja nie jest w trybie completeness';
      const lay = comp.report.layers.find((l) => l.id === 'infrastructure') || {};
      return lay.status === 'GO' && lay.attempts === 2 ? null : `warstwa po poprawce: ${JSON.stringify(lay)}`;
    },
  },
  {
    // `delegated_rules` i holdout zostają przy bramce końcowej; weryfikator warstwy w trybie completeness nie dostaje listy i nie zostawia wpisu delegacji.
    name: 'verifier-scope-completeness-drops-layer-delegation-and-keeps-the-gate-delegation',
    async run() {
      const full = await compDelegationRun(TEMPLATE, undefined);
      const comp = await compDelegationRun(TEMPLATE, 'completeness');
      if (!full.layerEntry || full.layerEntry.mode !== 'on') return `kontrola: tryb full bez delegacji warstwy (${JSON.stringify(full.layerEntry)})`;
      if (comp.layerEntry) return `delegacja warstwy w trybie completeness: ${JSON.stringify(comp.layerEntry)}`;
      if (!full.gateEntry || JSON.stringify(full.gateEntry) !== JSON.stringify(comp.gateEntry)) return `delegacja bramki zmieniona: ${JSON.stringify(full.gateEntry)} → ${JSON.stringify(comp.gateEntry)}`;
      return null;
    },
  },
  {
    // usunięcie któregokolwiek kawałka trybu z szablonu musi zaczerwienić scenariusz, który go pilnuje
    name: 'removing-any-verifier-scope-piece-from-the-template-turns-a-scenario-red',
    async run() {
      for (const [desc, from, to, times, scenario] of COMP_MUTATIONS) {
        const n = TEMPLATE.split(from).length - 1;
        if (n !== times) return `mutacja „${desc}": fragment występuje ${n}× zamiast ${times}× (szablon się zmienił, popraw mutację)`;
        const got = await scenario(TEMPLATE.split(from).join(to));
        if (got === null) return `mutacja „${desc}" nie zaczerwieniła scenariusza`;
      }
      return null;
    },
  },
  {
    // usunięcie któregokolwiek kawałka nowego pola z szablonu musi zaczerwienić scenariusz, który go pilnuje
    name: 'removing-any-dep-validate-piece-from-the-template-turns-a-scenario-red',
    async run() {
      for (const [desc, from, to, times, scenario] of DEP_MUTATIONS) {
        const n = TEMPLATE.split(from).length - 1;
        if (n !== times) return `mutacja „${desc}": fragment występuje ${n}× zamiast ${times}× (szablon się zmienił, popraw mutację)`;
        const got = await scenario(TEMPLATE.split(from).join(to));
        if (got === null) return `mutacja „${desc}" nie zaczerwieniła scenariusza`;
      }
      return null;
    },
  },
];

// FNV-1a jak `delegationHash` w szablonie: wybiera p tak, żeby warstwa `infrastructure` z ARGS dostała ustalony wynik losowania
// ('skip' = hash ≥ p, 'verify' = hash < p). Bez tego test zależałby od przypadku, a nie od mechanizmu.
function pFor(outcome) {
  const seed = [ARGS.task.id, ARGS.baseSha, 'verify-sample:infrastructure'].join('|');
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  const x = h / 4294967296;
  return outcome === 'skip' ? x / 2 : (1 + x) / 2;
}

// ── ORC-180: scenariusze `dep:validate` jako funkcje szablonu → null (OK) albo opis błędu; ten sam kod służy mutacjom ─────────
const DEP_ARGS = { layers: [{ ...ARGS.layers[0], checks: ['typecheck', 'dep:validate'] }], checks: { byLayer: {}, finalGate: ['typecheck', 'dep:validate'] } };
const GREEN = { typecheck: 'pass', tests: 'pass', lint: 'pass' };
const DEP_REPORT = 'error no-domain-to-infra: src/infrastructure/a.ts → src/api/b.ts';
const DEP_RED = { ...GREEN, depValidate: 'fail', depValidateReport: DEP_REPORT };
const DEP_GREEN = { ...GREEN, depValidate: 'pass' };

// czerwone dep:validate w 1. próbie cofa warstwę do implementera z dosłownym raportem; 2. próba zielona kończy GO
async function depRedLayerScenario(template) {
  const r = await runFlow(DEP_ARGS, { round1: 'GO', template, layerProbes: [DEP_RED, DEP_GREEN], finalProbes: [DEP_GREEN] });
  const impl = r.calls.filter((x) => x.label.startsWith('infrastructure-impl'));
  if (impl.length !== 2) return `czerwone dep:validate nie cofnęło warstwy do implementera (wywołań implementera: ${impl.length}, oczekiwano 2)`;
  if (!impl[1].prompt.includes(DEP_REPORT) || !/GRANICE WARSTW/.test(impl[1].prompt)) return 'poprawka implementera bez dosłownego raportu dep:validate';
  const probe1 = r.calls.find((x) => x.label === 'infrastructure-checks-1');
  const props = (probe1 && probe1.schema && probe1.schema.properties) || {};
  if (!('depValidate' in props) || !('depValidateReport' in props)) return 'schemat sondy bez pól depValidate / depValidateReport';
  if (!/pole `depValidate`/.test(probe1.prompt)) return 'prompt sondy nie wskazuje pola depValidate po nazwie skryptu';
  const ver = r.calls.find((x) => x.label.startsWith('infrastructure-verify'));
  if (!ver || !/checks\.depValidate: pass/.test(ver.prompt)) return 'weryfikator warstwy nie dostał faktu checks.depValidate';
  const gate = r.calls.find((x) => x.label === 'final-gate');
  if (!gate || !/checks\.depValidate: pass/.test(gate.prompt)) return 'bramka końcowa nie dostała faktu checks.depValidate';
  const lay = r.report.layers.find((l) => l.id === 'infrastructure') || {};
  return lay.status === 'GO' ? null : `warstwa po poprawce: ${lay.status}`;
}

// `skipped` i brak pola przy zadeklarowanej kontroli: warstwa idzie dalej, ale ostrzeżenie jest w raporcie (warstwy i bramki)
async function depSkippedScenario(template) {
  for (const [dep, want] of [['skipped', /kontrola dep:validate zwróciła skipped \(brak skryptu w package\.json\)/], [undefined, /kontrola dep:validate nie zwróciła pola/]]) {
    const r = await runFlow(DEP_ARGS, { round1: 'GO', template, layerProbes: [{ ...GREEN, ...(dep ? { depValidate: dep } : {}) }] });
    const w = (r.report.warnings || []).join('\n');
    if (!want.test(w)) return `dep:validate=${dep}: brak ostrzeżenia warstwy w raporcie: ${w.slice(0, 200)}`;
    if (!/sonda bramki końcowej: depValidate = skipped/.test(w)) return `dep:validate=${dep}: brak ostrzeżenia ORC-116 o ślepej sondzie bramki`;
    const lay = r.report.layers.find((l) => l.id === 'infrastructure') || {};
    if (lay.status !== 'GO') return `dep:validate=${dep}: skipped nie może zatrzymać warstwy (${lay.status})`;
  }
  return null;
}

// czerwone dep:validate w sondzie bramki końcowej = NO_GO z naruszeniami także przy GO modelu; po poprawce runda 2 kończy GO
async function depRedFinalScenario(template) {
  const r = await runFlow(DEP_ARGS, { round1: 'GO', template, layerProbes: [DEP_GREEN], finalProbes: [DEP_RED, DEP_GREEN] });
  if (!(r.report.finalGateOverrides || []).includes('depValidate@1')) return `bramka nie zapisała nadpisania werdyktu: finalGateOverrides=${JSON.stringify(r.report.finalGateOverrides)}`;
  if (!r.calls.some((x) => x.label === 'final-gate-r2')) return 'czerwone dep:validate w bramce nie uruchomiło rundy naprawczej (brak final-gate-r2)';
  const g1 = r.calls.find((x) => x.label === 'final-gate');
  if (!g1 || !/checks\.depValidate: fail/.test(g1.prompt)) return 'bramka rundy 1 nie dostała faktu checks.depValidate: fail';
  return r.report.finalGate && r.report.finalGate.verdict === 'GO' ? null : `werdykt po rundzie 2: ${JSON.stringify(r.report.finalGate)}`;
}

// [opis, fragment szablonu, zamiennik, ile razy występuje, scenariusz, który musi się zaczerwienić]
const DEP_MUTATIONS = [
  ['probeIsRed ignoruje depValidate', "probe.projectLint === 'fail' || probe.depValidate === 'fail')\n}", "probe.projectLint === 'fail')\n}", 1, depRedLayerScenario],
  ['pętla warstwy nie dokleja treści poprawki', "(probe.depValidate === 'fail' ? '\\n' + depValidateFixText(probe) : '')", "''", 1, depRedLayerScenario],
  ['prompt sondy bez instrukcji pola', 'depValidateInstruction + shadowInstruction +', 'shadowInstruction +', 1, depRedLayerScenario],
  ['schemat sondy bez pola depValidate', "depValidate: { type: 'string', enum: ['pass', 'fail', 'skipped'] },", '', 1, depRedLayerScenario],
  ['brak faktu checks.depValidate dla weryfikatora i bramki', "(probe.depValidate != null ? '\\n  checks.depValidate: ' + probe.depValidate : '')", "''", 2, depRedLayerScenario],
  ['brak ostrzeżenia o skipped i braku pola', "isDepValidateCheck) && (probe.depValidate === 'skipped' || probe.depValidate == null)", 'isDepValidateCheck) && false', 1, depSkippedScenario],
  ['brak ślepoty sondy bramki (ORC-116)', 'depValidate: /^\\s*dep:validate\\s*$/ }', 'depValidate: /^$/ }', 1, depSkippedScenario],
  ['bramka nie nadpisuje GO czerwonym depValidate', "noteGateOverride(report, 'depValidate', round)", 'void 0', 1, depRedFinalScenario],
];

// ── ORC-181: scenariusze trybu `completeness` jako funkcje szablonu → null (OK) albo opis błędu; ten sam kod służy mutacjom ────
const COMP_BASE = {
  patterns: [{ path: 'infrastructure/repo-pattern.md', card: true, source: 'infrastructure/repo-pattern_summary.md', content: 'KARTA REPO: **R1** — jedna reguła na plik', origin: 'always', matchedKeywords: [] }],
  task: { ...ARGS.task, decisions: [{ id: 'D1', topic: 'temat', choice: 'wybór A' }], minorFixes: ['docs/x.md — literówka — popraw'] },
};
const COMP_ON = { ...COMP_BASE, verifierScope: 'completeness' };

// weryfikator warstwy dostaje prompt bez kart i bez listy reguł, a raport niesie ślad trybu
async function compCardsScenario(template) {
  const r = await runFlow(COMP_ON, { round1: 'GO', template });
  const ver = r.calls.find((x) => x.label === 'infrastructure-verify');
  if (!ver) return 'brak weryfikatora warstwy';
  if (/KARTA REPO|KARTY REGUŁ|Oceń zgodność zmiany z regułami powyżej/.test(ver.prompt)) return 'prompt weryfikatora warstwy zawiera karty reguł w trybie completeness';
  return null;
}

// prompt mówi wprost, że kod nie jest oceniany, i przejmuje pierwszeństwo nad definicją agenta
async function compInstructionScenario(template) {
  const r = await runFlow(COMP_ON, { round1: 'GO', template });
  const ver = r.calls.find((x) => x.label === 'infrastructure-verify');
  if (!ver) return 'brak weryfikatora warstwy';
  for (const [re, what] of [[/NIE OCENIASZ KODU/, 'zakaz oceny kodu'], [/pierwszeństwo nad listą kontroli, regułami, checklistą wyjścia i zasadami VETO/, 'pierwszeństwo nad definicją agenta'], [/pusta lista wzorców nie jest błędem wywołującego/, 'wyjaśnienie braku kart'], [/Kod zły, ale kompletny, to GO/, 'zły, ale kompletny kod = GO']]) {
    if (!re.test(ver.prompt)) return `prompt weryfikatora bez: ${what}`;
  }
  return null;
}

// raport przebiegu niesie tryb (tylko w trybie completeness)
async function compReportScenario(template) {
  const r = await runFlow(COMP_ON, { round1: 'GO', template });
  return r.report.verifierScope === 'completeness' ? null : `report.verifierScope: ${JSON.stringify(r.report.verifierScope)}`;
}

// wartość inna niż dokładnie `completeness` nie włącza trybu
async function compStrictScenario(template) {
  for (const v of ['full', 'tak', true]) {
    const r = await runFlow({ ...COMP_BASE, verifierScope: v }, { round1: 'GO', template });
    const ver = r.calls.find((x) => x.label === 'infrastructure-verify');
    if (!ver || !/KARTA REPO/.test(ver.prompt) || 'verifierScope' in r.report) return `verifierScope=${JSON.stringify(v)} włączył tryb completeness`;
  }
  return null;
}

// delegacja: lista reguł do lintu (`lint-ratchet`) w warstwie i bramce; zwraca wpisy delegacji weryfikatora warstwy i bramki
async function compDelegationRun(template, scope) {
  const checks = ['typecheck', 'lint-ratchet'];
  const rules = ['repo-pattern_summary#R1'];
  const probe = { typecheck: 'pass', tests: 'pass', lint: 'pass', projectLint: 'pass' };
  const extra = {
    ...COMP_BASE, layers: [{ ...ARGS.layers[0], checks }], checks: { byLayer: {}, finalGate: checks },
    delegation: { rules, holdout: 0 }, ...(scope ? { verifierScope: scope } : {}),
  };
  const r = await runFlow(extra, { round1: 'GO', template, layerProbes: [probe], finalProbes: [probe] });
  const entries = Array.isArray(r.report.delegation) ? r.report.delegation : [];
  const gate = r.report.finalGate && r.report.finalGate.delegation ? r.report.finalGate.delegation : entries.find((e) => /final/.test(e.label || ''));
  return { layerEntry: entries.find((e) => e.label === 'infrastructure-verify') || null, gateEntry: gate || null };
}

async function compDelegationScenario(template) {
  const r = await compDelegationRun(template, 'completeness');
  return r.layerEntry ? `delegacja warstwy w trybie completeness: ${JSON.stringify(r.layerEntry)}` : null;
}

// [opis, fragment szablonu, zamiennik, ile razy występuje, scenariusz, który musi się zaczerwienić]
const COMP_MUTATIONS = [
  ['brak gałęzi trybu w builderze promptu (karty zostają)', "  if (verifierScopeOf(a) === 'completeness') {\n    return existing + scopeBlock(layer, a)", "  if (false) {\n    return existing + scopeBlock(layer, a)", 1, compCardsScenario],
  ['brak instrukcji „nie oceniasz kodu”', "'NIE OCENIASZ KODU. Jakość kodu", "'Jakość kodu", 1, compInstructionScenario],
  ['brak pierwszeństwa nad definicją agenta', "'Ta instrukcja ma pierwszeństwo nad listą kontroli", "'Ta instrukcja uzupełnia listę kontroli", 1, compInstructionScenario],
  ['brak wyjaśnienia pustej listy wzorców', 'pusta lista wzorców nie jest błędem wywołującego', 'pusta lista wzorców to błąd', 1, compInstructionScenario],
  ['brak „zły, ale kompletny kod to GO”', 'Kod zły, ale kompletny, to GO.', 'Oceń kod.', 1, compInstructionScenario],
  ['brak śladu trybu w raporcie', "if (verifierScopeOf(a) === 'completeness') report.verifierScope = 'completeness'", 'void 0', 1, compReportScenario],
  ['tryb włączany każdą wartością', "return a && a.verifierScope === 'completeness' ? 'completeness' : 'full'", "return a && a.verifierScope ? 'completeness' : 'full'", 1, compStrictScenario],
  ['delegacja warstwy działa w trybie completeness', "if (verifierScopeOf(a) === 'completeness') return { mode: 'off', rules: [] }", 'void 0', 1, compDelegationScenario],
];

// ── ORC-182: budżet implementera skalowany rozmiarem warstwy ─────────────────────────────────────────────────────
// Zakres warstwy `infrastructure` wymienia n plików z nazwy (layers_scope / unit.dirs); pierwszy to plik, który atrapa zwraca jako zmieniony.
const scopedInfra = (n) => ({
  layers: [{ ...ARGS.layers[0], scope: { dirs: ['src/infrastructure/a.ts'].concat(Array.from({ length: n - 1 }, (_, i) => `src/infrastructure/f${i}.ts`)), reason: 't' } }],
});
const implCalls = (r) => r.calls.filter((x) => x.label === 'infrastructure-impl');

// limit kroku i liczba w prompcie to ta sama wartość; ostrzeżenie leży przy 80%; jawny budżet wygrywa; sufit 80
async function implBudgetScenario(template) {
  const cases = [
    ['zakres z samych katalogów', {}, 40, 32],
    ['10 plików w zakresie', scopedInfra(10), 40, 32],
    ['30 plików w zakresie', scopedInfra(30), 80, 64],
    ['100 plików w zakresie (sufit)', scopedInfra(100), 80, 64],
    ['jawny budgets.implement', { ...scopedInfra(30), budgets: { ...ARGS.budgets, implement: { max_tool_calls: 25 } } }, 25, 20],
    ['jawny budgets.implement ponad sufit', { ...scopedInfra(30), budgets: { ...ARGS.budgets, implement: { max_turns: 120 } } }, 120, 96],
  ];
  for (const [what, extra, limit, warn] of cases) {
    const r = await runFlow(extra, { round1: 'GO', template });
    const impl = implCalls(r)[0];
    if (!impl) return `${what}: brak kroku implementera`;
    if (impl.maxTurns !== limit) return `${what}: maxTurns ${impl.maxTurns}, oczekiwano ${limit}`;
    if (!impl.prompt.includes(`twardy limit ${limit} wywołań narzędzi`)) return `${what}: prompt nie niesie limitu ${limit}`;
    if (!impl.prompt.includes(`Przy ${warn}. wywołaniu PRZESTAŃ zaczynać nowe pliki`)) return `${what}: prompt bez ostrzeżenia przy ${warn}. wywołaniu`;
    if (!/NATYCHMIAST oddaj wynik/.test(impl.prompt) || !/BEZ wyniku/.test(impl.prompt) || !/changed_files/.test(impl.prompt)) return `${what}: słaba instrukcja wyniku częściowego`;
  }
  return null;
}

// poprawka po NO_GO: liczba plików z poprzedniej próby (zmierzona) podnosi budżet drugiej próby, a prompt niesie tę samą liczbę
async function implRetryScenario(template) {
  const files = Array.from({ length: 25 }, (_, i) => `src/infrastructure/g${i}.ts`);
  const r = await runFlow({}, { round1: 'GO', template, layerNoGoOnce: true, implFiles: files });
  const calls = implCalls(r);
  if (calls.length < 2) return `oczekiwano 2 prób implementera, jest ${calls.length}`;
  if (calls[0].maxTurns !== 40) return `pierwsza próba: maxTurns ${calls[0].maxTurns}, oczekiwano 40`;
  if (calls[1].maxTurns !== 70) return `druga próba po 25 zmienionych plikach: maxTurns ${calls[1].maxTurns}, oczekiwano 70`;
  if (!calls[1].prompt.includes('twardy limit 70 wywołań narzędzi') || !calls[1].prompt.includes('Przy 56. wywołaniu')) return 'prompt drugiej próby nie niesie limitu 70 i progu 56';
  return null;
}

// naprawa po bramce końcowej liczy budżet z zakresu warstwy tak samo jak pierwsza próba
async function implFinalFixScenario(template) {
  const r = await runFlow(scopedInfra(30), { template });
  const fix = r.calls.find((x) => x.label === 'infrastructure-final-fix');
  if (!fix) return 'brak kroku infrastructure-final-fix';
  if (fix.maxTurns !== 80) return `final-fix: maxTurns ${fix.maxTurns}, oczekiwano 80`;
  return fix.prompt.includes('twardy limit 80 wywołań narzędzi') ? null : 'prompt final-fix nie niesie limitu 80';
}

// [opis, fragment szablonu, zamiennik, ile razy występuje, scenariusz, który musi się zaczerwienić]
const IMPL_MUTATIONS = [
  ['implementer dostaje stały budżet', 'const implTurns = implBudget(a, layer, layerFiles.length)', 'const implTurns = 40', 1, implBudgetScenario],
  ['prompt nie dostaje limitu kroku', 'silentDeaths, probeRed, implTurns), implOpts)', 'silentDeaths, probeRed), implOpts)', 1, implRetryScenario],
  ['poprzednia próba nie liczy się do budżetu', 'implBudget(a, layer, layerFiles.length)', 'implBudget(a, layer, 0)', 1, implRetryScenario],
  ['brak progu ostrzegawczego w prompcie', "'Przy ' + warnAt + '. wywołaniu PRZESTAŃ", "'Przy końcu PRZESTAŃ", 1, implBudgetScenario],
  ['jawny budżet nie wygrywa', "const explicit = budgetFor(a, 'implement', null)", 'const explicit = null', 1, implBudgetScenario],
  ['brak sufitu', 'Math.min(IMPL_TURNS_CAP, DEFAULTS.implTurns', 'Math.min(1e9, DEFAULTS.implTurns', 1, implBudgetScenario],
  ['naprawa po bramce ze stałym budżetem', "'-final-fix', agentType: layer.agent, maxTurns: implBudget(a, layer, 0)", "'-final-fix', agentType: layer.agent, maxTurns: 40", 1, implFinalFixScenario],
];

CASES.push(
  {
    name: 'implementer-budget-scales-with-layer-files-and-prompt-carries-the-same-limit',
    run: () => implBudgetScenario(TEMPLATE),
  },
  {
    name: 'implementer-retry-budget-uses-files-changed-in-the-previous-attempt',
    run: () => implRetryScenario(TEMPLATE),
  },
  {
    name: 'final-fix-budget-follows-the-layer-scope-like-the-first-attempt',
    run: () => implFinalFixScenario(TEMPLATE),
  },
  {
    name: 'removing-any-implementer-budget-piece-from-the-template-turns-a-scenario-red',
    async run() {
      for (const [desc, from, to, times, scenario] of IMPL_MUTATIONS) {
        const n = TEMPLATE.split(from).length - 1;
        if (n !== times) return `mutacja „${desc}": fragment występuje ${n}× zamiast ${times}× (szablon się zmienił, popraw mutację)`;
        const got = await scenario(TEMPLATE.split(from).join(to));
        if (got === null) return `mutacja „${desc}" nie zaczerwieniła scenariusza`;
      }
      return null;
    },
  },
);

// 2026-12-03: wyczerpany budżet implementera nie może skończyć się zwykłym GO (juz-ide-api-2 TS-QJ-PHONE-CONSENT-001:
// 2 z ok. 9 plików domeny, weryfikator ocenił sam diff i dał GO dwa razy).
const UNFINISHED = ['src/infrastructure/b.ts', 'src/infrastructure/c.ts'];
const implLabelsOf = (r) => r.calls.filter((x) => x.label === 'infrastructure-impl');
const verifyLabelsOf = (r) => r.calls.filter((x) => x.label === 'infrastructure-verify');

async function unfinishedGoesBackWithoutVerifier(template) {
  const r = await runFlow({}, { template, round1: 'GO', implExtra: (n) => (n === 0 ? { unfinished: UNFINISHED } : {}) });
  const impls = implLabelsOf(r);
  if (impls.length !== 2) return 'implementer powinien dostać 2 próby, jest ' + impls.length;
  if (!/b\.ts/.test(impls[1].prompt) || !/c\.ts/.test(impls[1].prompt) || !/Dokończ WYŁĄCZNIE/.test(impls[1].prompt)) return 'druga próba nie dostała listy niedokończonych plików';
  if (verifyLabelsOf(r).length !== 1) return 'weryfikator nie powinien widzieć próby z niedokończonymi plikami (wywołań: ' + verifyLabelsOf(r).length + ')';
  if (!(r.report.warnings || []).some((w) => /wyczerpany budżet/.test(w))) return 'brak ostrzeżenia o wyczerpanym budżecie w raporcie';
  return null;
}

async function unfinishedOnEveryAttemptHaltsAsBudget(template) {
  const r = await runFlow({}, { template, round1: 'GO', implExtra: () => ({ unfinished: UNFINISHED }) });
  const layer = (r.report.layers || [])[0];
  if (!layer || layer.status !== 'ESCALATE_AND_HALT') return 'warstwa z niedokończonymi plikami po wszystkich próbach powinna się zatrzymać';
  if (layer.cause !== 'budget') return 'przyczyna zatrzymania to ' + layer.cause + ', oczekiwano budget';
  if (verifyLabelsOf(r).length !== 0) return 'weryfikator nie powinien być wołany, jest ' + verifyLabelsOf(r).length + ' razy';
  if (!/budżec/.test(r.report.statusLine || '')) return 'statusLine nie mówi o budżecie: ' + r.report.statusLine;
  return null;
}

async function budgetNoteAsksVerifierForCompleteness(template) {
  const withNote = await runFlow({}, { template, round1: 'GO', implNote: { category: 'budget', text: 'limit tur wyczerpany po 2 z 9 plików' } });
  const p = promptOf(withNote, 'infrastructure-verify');
  if (!p || !/WYCZERPANY BUDŻET/.test(p) || !/completeness-unit/.test(p)) return 'weryfikator po notatce o budżecie nie dostał polecenia sprawdzenia kompletności';
  if (implLabelsOf(withNote).length !== 1) return 'sama notatka nie powinna cofać próby do implementera (jest lista niedokończonych plików?)';
  const without = await runFlow({}, { template, round1: 'GO' });
  if (/WYCZERPANY BUDŻET/.test(promptOf(without, 'infrastructure-verify') || '')) return 'prompt weryfikatora bez sygnału budżetu nie może mieć dopisku';
  const other = await runFlow({}, { template, round1: 'GO', implNote: { category: 'scope', text: 'poza zakresem' } });
  if (/WYCZERPANY BUDŻET/.test(promptOf(other, 'infrastructure-verify') || '')) return 'notatka innej kategorii nie może uruchamiać dopisku o budżecie';
  return null;
}

const BUDGET_MUTATIONS = [
  ['bramka niedokończonych plików', "if (budgetHit.unfinished.length && mode !== 'verify-existing') {", "if (false && budgetHit.unfinished.length && mode !== 'verify-existing') {", 1, unfinishedGoesBackWithoutVerifier],
  ['przyczyna budget po ostatniej próbie', "cause: 'budget' }\n        break", "cause: 'code' }\n        break", 1, unfinishedOnEveryAttemptHaltsAsBudget],
  ['dopisek o kompletności w prompcie weryfikatora', 'staleNote + budgetVerifierNote(budgetHit), verifyOpts)', 'staleNote, verifyOpts)', 1, budgetNoteAsksVerifierForCompleteness],
];

CASES.push(
  { name: 'unfinished-files-send-the-attempt-back-to-the-implementer-without-the-verifier', run: () => unfinishedGoesBackWithoutVerifier(TEMPLATE) },
  { name: 'unfinished-files-on-every-attempt-halt-the-layer-as-budget', run: () => unfinishedOnEveryAttemptHaltsAsBudget(TEMPLATE) },
  { name: 'budget-note-without-a-file-list-asks-the-verifier-for-completeness-and-only-then', run: () => budgetNoteAsksVerifierForCompleteness(TEMPLATE) },
  {
    name: 'removing-any-budget-gate-piece-from-the-template-turns-a-scenario-red',
    async run() {
      for (const [desc, from, to, times, scenario] of BUDGET_MUTATIONS) {
        const n = TEMPLATE.split(from).length - 1;
        if (n !== times) return `mutacja „${desc}": fragment występuje ${n}× zamiast ${times}× (szablon się zmienił, popraw mutację)`;
        const got = await scenario(TEMPLATE.split(from).join(to));
        if (got === null) return `mutacja „${desc}" nie zaczerwieniła scenariusza`;
      }
      return null;
    },
  },
);

(async () => {
  let failed = 0;
  for (const c of CASES) {
    let err;
    try { err = await c.run(); } catch (e) { err = 'wyjątek: ' + (e && e.stack ? e.stack.split('\n').slice(0, 3).join(' | ') : e); }
    if (err) { failed++; process.stdout.write(`  ❌ ${c.name} — ${err}\n`); } else process.stdout.write(`  ✅ ${c.name}\n`);
  }
  process.stdout.write(`\n${CASES.length - failed}/${CASES.length} passed\n`);
  process.exit(failed ? 1 : 0);
})();
