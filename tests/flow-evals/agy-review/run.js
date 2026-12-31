#!/usr/bin/env node
/**
 * tests/flow-evals/agy-review/run.js — recenzja faz przez `agy` (ORC-183), na atrapie `agy` i atrapie agenta.
 *
 * Zero LLM, zero sieci. Sprawdza skrypt `scripts/agy-review.mjs`, krok w szablonie Workflow i włączanie w `prepare`.
 *
 * Uruchom:                node tests/flow-evals/agy-review/run.js
 * Porównanie z rewizją:   AGY_BASELINE_REF=7a43bcf node tests/flow-evals/agy-review/run.js
 *   (dodatkowy przypadek: przy wyłączonej opcji wywołania agentów i raport identyczne jak w szablonie z tej rewizji)
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');

const REPO = path.resolve(__dirname, '..', '..', '..');
const SCRIPT = path.join(REPO, 'scripts', 'agy-review.mjs');
const TEMPLATE_REL = 'scripts/workflow/orchestrate.template.mjs';
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
const loadable = (src) => src.replace(/^export const meta/m, 'const meta');
const TEMPLATE = loadable(fs.readFileSync(path.join(REPO, TEMPLATE_REL), 'utf8'));

// Hook pre-commit ustawia zmienne gita; repozytoria testowe mają być od nich niezależne.
for (const k of ['GIT_INDEX_FILE', 'GIT_DIR', 'GIT_WORK_TREE', 'GIT_PREFIX', 'GIT_OBJECT_DIRECTORY']) delete process.env[k];

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-eval-'));
const write = (root, rel, content) => {
  fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
  fs.writeFileSync(path.join(root, rel), content);
};
const git = (root, ...a) => execFileSync('git', ['-C', root, ...a], { encoding: 'utf8' });

// ── atrapa agy: zachowanie z FAKE_MODE; zapisuje, co widziała w katalogu roboczym ──────────
const FAKE = path.join(TMP, 'agy');
fs.writeFileSync(FAKE, `#!${process.execPath}
const fs = require('fs'), path = require('path');
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : [path.relative(process.cwd(), path.join(d, e.name))]);
const argv = process.argv.slice(2);
fs.appendFileSync(process.env.FAKE_LOG, JSON.stringify({ argv, cwd: process.cwd(), files: walk(process.cwd()).sort() }) + '\\n');
const ok = (response) => process.stdout.write(JSON.stringify({ status: 'SUCCESS', response, usage: { total_tokens: 42 } }));
const review = JSON.stringify({ findings: [{ file: 'src/a.ts', line: 1, severity: 'high', claim: 'zly warunek', evidence: 'linia 1' }], summary: 's' });
const fail = (error) => { process.stdout.write(JSON.stringify({ status: 'ERROR', error })); process.exit(1); };
const mode = process.env.FAKE_MODE || 'ok';
if (mode === 'ok') ok('\\u0060\\u0060\\u0060json\\n' + review + '\\n\\u0060\\u0060\\u0060');
else if (mode === 'auth') fail('You are not logged in');
else if (mode === 'limit') fail('RESOURCE_EXHAUSTED: quota exceeded');
else if (mode === 'empty') ok('');
else if (mode === 'badjson') ok('wyglada dobrze');
else if (mode === 'garbage') process.stdout.write('nie json');
else if (mode === 'hang') setTimeout(() => {}, 60000);
else if (mode === 'slow') setTimeout(() => ok(review), 2500);
`, { mode: 0o755 });

let seq = 0;
function project() {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(TMP, 'p-')));
  write(root, 'src/a.ts', 'export const a = 1;\n');
  write(root, 'src/lib.ts', 'export const lib = 1;\n');
  write(root, '.env', 'SECRET=tracked\n');
  write(root, 'certs/server.key', 'KEY\n');
  write(root, '.gitignore', 'ignored.ts\n');
  fs.symlinkSync('/etc/hostname', path.join(root, 'link'));
  git(root, 'init', '-q');
  git(root, 'add', '-A');
  git(root, '-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-qm', 'init');
  write(root, 'src/a.ts', 'export const a = 2; // ' + (++seq) + '\n');
  write(root, 'src/new.ts', 'export const fresh = true;\n');
  write(root, 'src/unlisted.ts', 'export const other = true;\n');
  write(root, '.env.local', 'SECRET=untracked\n');
  write(root, 'ignored.ts', 'x\n');
  return root;
}

function review(root, { mode = 'ok', extra = [], files = ['src/a.ts'], bin = FAKE, tmp } = {}) {
  const dir = tmp || fs.mkdtempSync(path.join(TMP, 't-'));
  const log = path.join(dir, 'fake.log');
  const res = spawnSync(process.execPath, [SCRIPT, '--project', root, ...files.flatMap((f) => ['--file', f]), ...extra], {
    encoding: 'utf8', env: { ...process.env, HERDR_ENV: '', AGY_REVIEW_LOG: path.join(dir, 'log.jsonl'), TMPDIR: dir, AGY_BIN: bin, FAKE_MODE: mode, FAKE_LOG: log },
  });
  let out = null;
  try { out = JSON.parse(res.stdout); } catch { /* sprawdza przypadek */ }
  const calls = fs.existsSync(log) ? fs.readFileSync(log, 'utf8').trim().split('\n').map(JSON.parse) : [];
  return { code: res.status, out, calls, dir, stderr: res.stderr };
}

// ── atrapa agenta dla szablonu Workflow ─────────────────────────────────────────
const ARGS = {
  task: { id: 'TS-FIX-001', project: '/p', title: 't', taskFile: 't.md', analysisFile: 'a.md', decisions: [], layersDone: [] },
  layers: [{ id: 'infrastructure', dirs: ['src/'], agent: 'impl', role: 'r', checks: ['typecheck'], skip: false, tests: false, optional: false, layerPatterns: [] }],
  patterns: [], checks: { byLayer: {}, finalGate: [] }, budgets: {}, knowledge: {}, humanVoice: { language: 'pl' },
  verifiers: { layer: 'cqv', maxAttempts: 3, finalGate: 'gate' }, exit: 'STAGE_NOT_COMMIT', baseSha: 'abc1234', treeBinding: false, dirtyAtStart: [],
};
const ON = { agyReview: { tool: '/opt/x/agy-review.mjs' } };
const REVIEWED = { status: 'reviewed', model: 'm', usage: { total_tokens: 1 }, findings: [{ n: 1, file: 'src/a.ts', line: 3, severity: 'high', claim: 'zly warunek' }] };

async function flow(extra, { agy = REVIEWED, verdicts = [], template = TEMPLATE } = {}) {
  const calls = [];
  const queue = [...verdicts];
  const agent = async (prompt, opts = {}) => {
    calls.push({ label: opts.label, prompt, opts });
    const props = (opts.schema && opts.schema.properties) || {};
    if ('changed_files' in props) return { changed_files: ['src/a.ts'], summary: 'ok' };
    if ('verdict' in props) return (opts.label !== 'final-gate' && queue.shift()) || { verdict: 'GO', violations: [] };
    if ('status' in props) return agy;
    if ('typecheck' in props) return { typecheck: 'pass', tests: 'pass' };
    if ('files' in props) return { files: ['src/a.ts'], commits: 0 };
    return {};
  };
  const report = await new AsyncFunction('agent', 'log', 'args', 'phase', template)(agent, () => {}, { ...ARGS, ...extra }, () => {});
  return { report, calls };
}
const call = (r, label) => r.calls.find((c) => c.label === label);
const trace = (r) => JSON.stringify({ calls: r.calls, report: r.report });

// ── przypadki ───────────────────────────────────────────────────────────────────
const CASES = {
  'skrypt: poziom modelu — auto wg zmiany, jawny z --tier i --model': () => {
    const at = (extra, files) => { const o = review(project(), { extra, files }).out; return `${o.tier}:${o.model}`; };
    const got = [at([], ['src/a.ts']), at(['--tier', 'medium']), at(['--model', 'x'])];
    const want = ['light:gemini-4-hydrogen-medium', 'medium:gemini-4-neon-high', 'null:x'];
    const sensitive = project();
    write(sensitive, 'src/auth/guard.ts', 'export const g = 1;\n');
    const o = review(sensitive, { files: ['src/auth/guard.ts'] }).out;
    got.push(`${o.tier}:${o.model}`); want.push('heavy:gemini-4-carbon-high');
    return got.join() === want.join() ? null : got.join();
  },
  'telemetria: krok recenzji niesie dostawcę i model, nie liczy się jako weryfikator': async () => {
    const { parseStepLabel } = await import(path.join(REPO, 'scripts', 'lib', 'telemetry-legacy.mjs'));
    const { externalReviewFields } = await import(path.join(REPO, 'scripts', 'workflow-metrics-collect.mjs'));
    const label = 'infrastructure:feed-agy-review-2';
    const role = parseStepLabel(label);
    if (role.role !== 'external-review' || role.group !== 'infrastructure:feed') return JSON.stringify(role);
    const wf = { result: { agyReview: { layers: [{ layer: 'infrastructure:feed', attempt: 2, provider: 'agy', model: 'm', tier: 'medium', status: 'reviewed', findings: [1, 2], confirmed: 1, rejected: 1, usage: { total_tokens: 7 } }] } } };
    const e = externalReviewFields(wf, label).external;
    return e && e.provider === 'agy' && e.model === 'm' && e.findings === 2 && e.tokensTotal === 7 ? null : JSON.stringify(e);
  },
  'telemetria: polecenie z docs/analyze-agy-review.md przechodzi przez telemetry-emit': () => {
    const doc = fs.readFileSync(path.join(REPO, 'docs', 'analyze-agy-review.md'), 'utf8');
    const block = doc.split('```').find((b) => b.includes('telemetry-emit.mjs step'));
    const values = { '{korzeń}': TMP, '{runId}': 'r1', '{model}': 'm', '{tier}': 'medium', '{status}': 'reviewed', '{n}': '1' };
    const argv = block.slice(block.indexOf('step --process')).replace(/\\\n/g, ' ').trim().split(/\s+/).map((a) => values[a] ?? a);
    const dir = fs.mkdtempSync(path.join(TMP, 'tel-'));
    const res = spawnSync(process.execPath, [path.join(REPO, 'scripts', 'telemetry-emit.mjs'), ...argv], { encoding: 'utf8', env: { ...process.env, CLAUDE_TELEMETRY_DIR: dir } });
    const written = fs.readdirSync(dir).filter((f) => f.endsWith('.jsonl')).map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).join('');
    return res.status === 0 && written.includes('"provider":"agy"') ? null : `${res.status} ${res.stderr} ${written.slice(0, 200)}`;
  },
  'skrypt: sukces — format wyniku, flagi agy, migawka poza repo': () => {
    const root = project();
    const r = review(root);
    const o = r.out;
    if (r.code !== 0 || o.status !== 'reviewed' || o.provider !== 'agy' || o.findings[0].n !== 1 || o.usage.total_tokens !== 42) return `${r.code} ${JSON.stringify(o)} ${r.stderr}`;
    const argv = r.calls[0].argv.join(' ');
    for (const flag of ['--mode plan', '--sandbox', '--no-server', '--output-format json', '"toolPermission":"request-review"', '--model gemini-4-hydrogen-medium']) if (!argv.includes(flag)) return `brak ${flag}`;
    if (r.calls[0].cwd.startsWith(root)) return 'agy uruchomione w repo';
    if (fs.existsSync(r.calls[0].cwd)) return 'migawka nie została usunięta';
    return null;
  },
  'skrypt: każde uruchomienie agy zostawia ślad z modelem i tokenami': () => {
    const r = review(project(), { files: ['src/a.ts'] });
    const lines = fs.readFileSync(path.join(r.dir, 'log.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);
    const e = lines[0];
    const got = [lines.length, e.provider, e.model, e.status, e.tokensTotal, 'task' in e, Boolean(e.project)].join();
    const want = [1, 'agy', r.out.model, 'reviewed', 42, true, true].join();
    return got === want ? null : got;
  },
  'skrypt: migawka bez .env, kluczy, dowiązań i cudzych nieśledzonych plików': () => {
    const r = review(project(), { files: ['src/a.ts', 'src/new.ts', '.env', '.env.local', 'ignored.ts', '../poza.ts'] });
    const want = ['.gitignore', 'src/a.ts', 'src/lib.ts', 'src/new.ts'];
    if (JSON.stringify(r.calls[0].files) !== JSON.stringify(want)) return `pliki: ${r.calls[0].files}`;
    const prompt = r.calls[0].argv[1];
    if (/SECRET=/.test(prompt)) return 'sekret w prompcie';
    if (!/export const fresh/.test(prompt) || !prompt.includes(path.join(r.calls[0].cwd, 'src/a.ts'))) return 'prompt bez nowego pliku albo dokładnej ścieżki';
    return null;
  },
  'skrypt: duży diff idzie plikiem, nie argumentem': () => {
    const root = project();
    write(root, 'src/big.ts', '// x\n'.repeat(40000));
    const r = review(root, { files: ['src/big.ts'] });
    if (r.out.status !== 'reviewed') return JSON.stringify(r.out);
    return r.calls[0].files.includes('_review/diff.patch') && r.calls[0].argv[1].length < 90000 ? null : 'diff w argumencie';
  },
  ...Object.fromEntries([
    ['brak programu', { bin: path.join(TMP, 'nie-ma') }, 'no-binary'], ['brak logowania', { mode: 'auth' }, 'auth'], ['limit', { mode: 'limit' }, 'limit'],
    ['przekroczony czas', { mode: 'hang', extra: ['--timeout-s', '1'] }, 'timeout'], ['SUCCESS z pustą odpowiedzią', { mode: 'empty' }, 'empty'],
    ['zły JSON w odpowiedzi', { mode: 'badjson' }, 'bad-json'], ['zły JSON na wyjściu', { mode: 'garbage' }, 'bad-json'], ['brak zmian', { files: ['src/lib.ts'] }, 'no-diff'],
  ].map(([name, opts, reason]) => [`skrypt: ${name} → skipped ${reason}, kod 0`, () => {
    const r = review(project(), opts);
    return r.code === 0 && r.out && r.out.status === 'skipped' && r.out.reason === reason ? null : `${r.code} ${JSON.stringify(r.out)} ${r.stderr}`;
  }])),
  'skrypt: długa recenzja → running, to samo polecenie dostaje wynik, agy raz': () => {
    const root = project();
    const first = review(root, { mode: 'slow', extra: ['--wait-s', '1'] });
    if (first.out.status !== 'running') return JSON.stringify(first.out);
    const second = review(root, { mode: 'slow', extra: ['--wait-s', '20'], tmp: first.dir });
    const third = review(root, { mode: 'slow', tmp: first.dir });
    if (second.out.status !== 'reviewed' || third.out.status !== 'reviewed') return JSON.stringify([second.out, third.out]);
    return third.calls.length === 1 ? null : `agy wywołane ${third.calls.length} razy`;
  },
  'skrypt: pominięcie nie zostaje w pamięci': () => {
    const root = project();
    const first = review(root, { mode: 'limit' });
    const second = review(root, { tmp: first.dir });
    return second.out.status === 'reviewed' && second.calls.length === 2 ? null : JSON.stringify(second.out);
  },

  'silnik: bez opcji zero śladu (brak opcji, null, false)': async () => {
    const plain = await flow({});
    if (/agy/i.test(trace(plain))) return 'ślad agy bez opcji';
    for (const off of [{ agyReview: null }, { agyReview: false }]) if (trace(await flow(off)) !== trace(plain)) return `różnica dla ${JSON.stringify(off)}`;
    return null;
  },
  'silnik: brak recenzji — weryfikator dostaje dokładnie to co bez opcji, raport to mówi': async () => {
    const off = await flow({});
    for (const agy of [{ status: 'skipped', reason: 'limit' }, { status: 'running' }, null]) {
      const on = await flow(ON, { agy });
      const [x, y] = [call(off, 'infrastructure-verify'), call(on, 'infrastructure-verify')];
      if (x.prompt !== y.prompt || JSON.stringify(x.opts) !== JSON.stringify(y.opts)) return 'weryfikator inny niż bez opcji';
      if (on.report.layers[0].status !== 'GO') return `warstwa: ${on.report.layers[0].status}`;
      if (on.report.agyReview.layers[0].status !== 'skipped') return 'raport bez skipped';
      if (!(on.report.warnings || []).some((w) => /recenzji agy nie było/.test(w))) return 'brak ostrzeżenia';
    }
    return null;
  },
  'silnik: zarzuty idą do weryfikatora; odrzucone nie zmieniają werdyktu': async () => {
    const r = await flow(ON, { verdicts: [{ verdict: 'GO', violations: [], agy_adjudication: [{ n: 1, confirmed: false }] }] });
    const v = call(r, 'infrastructure-verify');
    if (!/1\. src\/a\.ts:3 \[high\] zly warunek/.test(v.prompt) || !/git diff abc1234 -- 'src\/a\.ts'/.test(v.prompt)) return 'brak zarzutów albo diffu w prompcie';
    if (!v.opts.schema.required.includes('agy_adjudication')) return 'schemat bez agy_adjudication';
    if (r.calls.findIndex((c) => c.label === 'infrastructure-agy-review-1') > r.calls.indexOf(v)) return 'recenzja po weryfikatorze';
    const cmd = call(r, 'infrastructure-agy-review-1').prompt;
    if (!cmd.includes("node '/opt/x/agy-review.mjs' --project '/p' --phase diff --base abc1234 --file 'src/a.ts' --context 't.md' --context 'a.md'")) return cmd;
    const e = r.report.agyReview.layers[0];
    return r.report.layers[0].status === 'GO' && e.rejected === 1 && e.confirmed === 0 ? null : JSON.stringify(r.report.layers[0]);
  },
  'silnik: potwierdzony zarzut pominięty w naruszeniach → NO_GO i poprawka': async () => {
    const r = await flow(ON, { verdicts: [{ verdict: 'GO', violations: [], agy_adjudication: [{ n: 1, confirmed: true }] }, { verdict: 'GO', violations: [], agy_adjudication: [{ n: 1, confirmed: false }] }] });
    const impls = r.calls.filter((c) => c.label === 'infrastructure-impl');
    if (impls.length !== 2 || !/zly warunek \[agy#1\]/.test(impls[1].prompt)) return `brak pętli poprawek (${impls.length})`;
    return r.report.layers[0].status === 'GO' && r.report.agyReview.layers.length === 2 ? null : JSON.stringify(r.report.layers[0]);
  },

  'prepare i analyze: opcja tylko na włączenie': () => {
    const root = fs.realpathSync(fs.mkdtempSync(path.join(TMP, 'prep-')));
    const runtime = (extra) => write(root, '.claude/config/runtime.yml', `schema_version: 1\nsource_hash: x\nstack_blocks: [node]\n${extra}orchestrate:\n  layers:\n    - {id: domain, dirs: [src/], agent: impl, role: r, checks: []}\n  inner_loop: {verify: v}\n`);
    write(root, 'project-orchestration/tasks/TS-1.md', '---\nid: TS-1\ntitle: t\n---\nx\n');
    const prepare = (overrides) => {
      const extra = [];
      if (overrides) { write(root, 'o.json', JSON.stringify(overrides)); extra.push('--overrides', path.join(root, 'o.json')); }
      const res = spawnSync(process.execPath, [path.join(REPO, 'scripts', 'orchestrate-prepare.mjs'), 'TS-1', '--project', root, '--json', ...extra], { encoding: 'utf8' });
      if (res.status !== 0) throw new Error(`prepare exit ${res.status}: ${res.stderr}`);
      return JSON.parse(res.stdout);
    };
    runtime('');
    if ('agyReview' in prepare()) return 'klucz bez włączenia';
    const on = prepare({ agyReview: true });
    if (on.agyReview.tool !== SCRIPT) return `override: ${JSON.stringify(on.agyReview)}`;
    runtime('agy_review: true\n');
    if (!prepare().agyReview) return 'runtime.yml agy_review nie włącza';
    if ('agyReview' in prepare({ agyReview: false })) return '--overrides false nie wyłącza';
    runtime('delegation:\n  review: {provider: agy, tier: heavy}\n');
    if (prepare().agyReview?.tier !== 'heavy') return 'delegation.review nie włącza albo gubi tier';
    runtime('delegation:\n  review: {provider: codex}\n');
    if ('agyReview' in prepare()) return 'nieznany dostawca włączył recenzję';
    const analyze = fs.readFileSync(path.join(REPO, 'commands', 'analyze.md'), 'utf8');
    if (!fs.existsSync(path.join(REPO, 'docs', 'analyze-agy-review.md'))) return 'brak docs/analyze-agy-review.md';
    return /Włączone, gdy `runtime\.yml` ma `delegation\.review\.provider: agy`, `agy_review: true` albo wywołanie ma `--agy-review`/.test(analyze) ? null : 'analyze.md bez bramki włączenia';
  },
};

const baselineRef = process.env.AGY_BASELINE_REF;
if (baselineRef) {
  CASES[`silnik: bez opcji identycznie jak w ${baselineRef}`] = async () => {
    const base = loadable(git(REPO, 'show', `${baselineRef}:${TEMPLATE_REL}`));
    const scenarios = [
      [{}, {}], [{}, { verdicts: [{ verdict: 'NO_GO', violations: ['src/a.ts:1 — x'] }] }],
      [{ verifierScope: 'completeness' }, {}], [{ treeBinding: true, autoFixMinor: false }, {}],
    ];
    for (const [extra, opts] of scenarios) {
      if (trace(await flow(extra, opts)) !== trace(await flow(extra, { ...opts, template: base }))) return `różnica: ${JSON.stringify([extra, opts])}`;
    }
    return null;
  };
}

(async () => {
  let failed = 0;
  for (const [name, run] of Object.entries(CASES)) {
    let error;
    try { error = await run(); } catch (e) { error = e.stack || e.message; }
    if (error) failed++;
    console.log(`${error ? '✘' : '✔'} ${name}${error ? '\n    ' + error : ''}`);
  }
  fs.rmSync(TMP, { recursive: true, force: true });
  console.log(`\n${Object.keys(CASES).length - failed}/${Object.keys(CASES).length} PASS`);
  process.exit(failed ? 1 : 0);
})();
