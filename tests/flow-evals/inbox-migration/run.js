#!/usr/bin/env node
/**
 * tests/flow-evals/inbox-migration/run.js — eval L1 jednorazowej migracji sygnatur skrzynki (TASK-FEEDBACK-LOOP-001).
 *
 * DLACZEGO: migracja scala rekordy i usuwa pliki, więc musi być przewidywalna: ścisłe wydobycie pól, zakres tylko
 * `proposed`, brak ruszania rekordów z claimem albo cytowanych w repo, dry-run bez zapisu, idempotencja.
 * Skrzynka syntetyczna w katalogu tymczasowym; prawdziwa skrzynka nie jest dotykana.
 *
 * Kontrakty:
 *   1. wydobycie: karta+reguła albo pełna ścieżka; niejednoznaczne (dwie ścieżki, dwie reguły) = brak pól
 *   2. dwa rekordy o tej samej sygnaturze → jeden (occurrences, projects, first/last_seen, previous_ids, wystąpienia)
 *   3. zakres: dismissed/promoted, rekord z claimem i rekord cytowany poza skrzynką zostają bez zmian
 *   4. dry-run nic nie zapisuje; --write scala; drugi przebieg niczego nie zmienia
 *   5. rename pojedynczego rekordu tylko z --rename
 *   6. kolizja z istniejącym id o innym statusie: grupa pominięta
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { pathToFileURL } = require('url');

const REPO = path.resolve(__dirname, '..', '..', '..');
const CLI = path.join(REPO, 'scripts', 'migrate-inbox-signatures.mjs');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'eval-inbox-migration-'));
const eq = (got, want, what) => (JSON.stringify(got) === JSON.stringify(want) ? null : `${what}: ${JSON.stringify(got)}, oczekiwano ${JSON.stringify(want)}`);

function fresh(name) {
  const dir = path.join(tmp, name);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}
function record(dir, id, { fm = {}, text = 'opis' , date = '2026-03-01', project = 'demo' } = {}) {
  const o = { id, status: 'proposed', trigger: 'agent_note', category: 'plan', sources: ['orchestrate'], rule_ref: null, first_seen: date, last_seen: date, occurrences: 1, projects: [project], ...fm };
  const yaml = Object.entries(o).map(([k, v]) => (Array.isArray(v) ? `${k}:\n${v.map((x) => `  - ${x}`).join('\n')}` : `${k}: ${v === null ? 'null' : v}`)).join('\n');
  fs.writeFileSync(path.join(dir, `${id}.md`), `---\n${yaml}\n---\n\n# ${id}\n\n## Occurrences\n\n- ${date} ${project} — ${text}\n`);
}
// `--repo-root` na pusty katalog: id z fixture'ów (też z tego pliku) nie mogą wyglądać na cytowane w repo.
const EMPTY_ROOT = fs.mkdirSync(path.join(tmp, '_empty-root'), { recursive: true }) || path.join(tmp, '_empty-root');
const run = (dir, ...extra) => spawnSync(process.execPath, [CLI, '--inbox', dir, '--repo-root', EMPTY_ROOT, ...extra], { encoding: 'utf8' });
const ls = (dir) => fs.readdirSync(dir).filter((f) => f.endsWith('.md')).sort();
const SAME = 'Plik src/app/main.py nie pasuje do warstwy';

const tests = [
  {
    name: 'extract-fields-is-strict',
    async run({ mig }) {
      const ex = (text, fm = {}) => mig.extractFields(fm, `# x\n\n## Occurrences\n\n- 2026-03-01 demo (T-1) run \`wf_1\` warstwa \`domain\` — ${text}\n`);
      let e = eq(ex('Karta aig-invariants.md nie mówi o INV-A8 nic'), { card: 'aig-invariants', ruleId: 'INV-A8', file: null }, 'karta + reguła');
      e = e || eq(ex('Problem w src/app/main.py:10 przy starcie'), { card: null, ruleId: null, file: 'src/app/main.py' }, 'jedna ścieżka (bez :linia)');
      e = e || eq(ex('Dwa pliki: src/a/x.ts oraz src/b/y.ts'), { card: null, ruleId: null, file: null }, 'dwie ścieżki = niejednoznaczne');
      e = e || eq(ex('Karty a-b.md i c-d.md oraz A1'), { card: null, ruleId: null, file: null }, 'dwie karty = niejednoznaczne');
      e = e || eq(ex('sama proza bez niczego'), { card: null, ruleId: null, file: null }, 'proza bez pól');
      return e || eq(ex('cokolwiek', { rule_id: 'CS12', card: 'x' }), { card: 'x', ruleId: 'CS12', file: null }, 'pola z frontmattera mają pierwszeństwo');
    },
  },
  {
    name: 'merge-combines-records-with-the-same-signature',
    async run({ mig }) {
      const dir = fresh('merge');
      record(dir, 'DEV-agent_note-a', { text: SAME, date: '2026-03-02', project: 'p1', fm: { occurrences: 2, last_seen: '2026-03-05' } });
      record(dir, 'DEV-agent_note-b', { text: `${SAME}, inaczej opisane`, date: '2026-03-01', project: 'p2' });
      record(dir, 'DEV-agent_note-c', { text: 'Zupełnie inny problem w src/other/z.ts', date: '2026-03-03' });
      const { plan } = mig.planMigration({ dir });
      if (plan.length !== 2 || plan.filter((g) => g.kind === 'merge').length !== 1) return `plan: ${JSON.stringify(plan.map((g) => [g.kind, g.signatureId]))}`;
      const merged = mig.mergedRecord(plan.find((g) => g.kind === 'merge'));
      let e = eq(merged.id, 'DEV-plan-src-app-main-py', 'id po scaleniu');
      e = e || eq([merged.fm.occurrences, merged.fm.first_seen, merged.fm.last_seen, merged.fm.projects.sort(), merged.fm.previous_ids], [3, '2026-03-01', '2026-03-05', ['p1', 'p2'], ['DEV-agent_note-b', 'DEV-agent_note-a']], 'pola scalone');
      e = e || eq(merged.fm.affected_file, 'src/app/main.py', 'pole affected_file');
      const lines = merged.body.split('\n').filter((l) => l.startsWith('- '));
      return e || eq(lines.length, 2, 'wystąpienia z obu rekordów zachowane');
    },
  },
  {
    name: 'scope-excludes-closed-claimed-and-referenced-records',
    async run({ mig }) {
      const dir = fresh('scope');
      record(dir, 'DEV-open-1', { text: SAME });
      record(dir, 'DEV-open-2', { text: SAME });
      record(dir, 'DEV-dismissed', { text: SAME, fm: { status: 'dismissed' } });
      record(dir, 'DEV-promoted', { text: SAME, fm: { status: 'promoted' } });
      record(dir, 'DEV-claimed', { text: SAME, fm: { claim: '{ metric: died }' } });
      record(dir, 'DEV-cited', { text: SAME });
      record(dir, 'DEV-engine', { text: SAME, fm: { rule_ref: 'ORC-153' } });
      const { plan, skipped } = mig.planMigration({ dir, referenced: new Set(['DEV-cited']) });
      let e = eq(plan.flatMap((g) => g.members.map((m) => m.id)).sort(), ['DEV-open-1', 'DEV-open-2'], 'członkowie planu');
      return e || eq([skipped.notProposed, skipped.claim, skipped.referenced, skipped.noFields], [2, 1, 1, 1], 'liczniki pominięć');
    },
  },
  {
    name: 'cli-dry-run-writes-nothing-write-merges-and-second-run-is-noop',
    async run() {
      const dir = fresh('cli');
      record(dir, 'DEV-agent_note-a', { text: SAME, date: '2026-03-02' });
      record(dir, 'DEV-agent_note-b', { text: `${SAME} — inaczej`, date: '2026-03-01' });
      const before = ls(dir);
      const dry = run(dir);
      if (dry.status !== 0 || !/Przed: 2 rekordów, jednorazowych 2 \(100%\)/.test(dry.stdout) || !/scalenia 1/.test(dry.stdout)) return `dry-run: ${dry.stdout}${dry.stderr}`;
      let e = eq(ls(dir), before, 'dry-run zmienił skrzynkę');
      const w = run(dir, '--write');
      if (w.status !== 0) return `write: exit ${w.status} ${w.stderr}`;
      e = e || eq(ls(dir), ['DEV-plan-src-app-main-py.md', 'index.json'].filter((f) => f.endsWith('.md')), 'pliki po scaleniu');
      if (!/Po: 1 rekordów, jednorazowych 0 \(0%\)/.test(w.stdout)) return `liczby po: ${w.stdout}`;
      if (!fs.existsSync(path.join(dir, 'index.json'))) return 'brak index.json po zapisie';
      const snapshot = fs.readFileSync(path.join(dir, 'DEV-plan-src-app-main-py.md'), 'utf8');
      const again = run(dir, '--write');
      return e || (again.status === 0 && fs.readFileSync(path.join(dir, 'DEV-plan-src-app-main-py.md'), 'utf8') === snapshot && /scalenia 0/.test(again.stdout) ? null : `drugi przebieg coś zmienił: ${again.stdout}`);
    },
  },
  {
    name: 'rename-of-single-record-needs-the-rename-flag',
    async run() {
      const dir = fresh('rename');
      record(dir, 'DEV-agent_note-solo', { text: SAME });
      run(dir, '--write');
      let e = eq(ls(dir), ['DEV-agent_note-solo.md'], '--write bez --rename zmienił nazwę');
      run(dir, '--write', '--rename');
      e = e || eq(ls(dir), ['DEV-plan-src-app-main-py.md'], '--rename nie zmienił nazwy');
      const t = fs.readFileSync(path.join(dir, 'DEV-plan-src-app-main-py.md'), 'utf8');
      return e || (/^previous_ids:\n  - DEV-agent_note-solo$/m.test(t) && /^id: DEV-plan-src-app-main-py$/m.test(t) ? null : `rekord po rename bez previous_ids/id:\n${t}`);
    },
  },
  {
    name: 'collision-with-existing-record-of-other-status-skips-the-group',
    async run({ mig }) {
      const dir = fresh('collision');
      record(dir, 'DEV-plan-src-app-main-py', { text: 'zamknięty wcześniej', fm: { status: 'dismissed' } });
      record(dir, 'DEV-agent_note-a', { text: SAME });
      record(dir, 'DEV-agent_note-b', { text: SAME });
      const { plan, collisions } = mig.planMigration({ dir });
      return plan.length === 0 && collisions.length === 1 && collisions[0].status === 'dismissed' ? null : `plan=${plan.length}, kolizje=${JSON.stringify(collisions)}`;
    },
  },
];

(async () => {
  const mig = await import(pathToFileURL(path.join(REPO, 'scripts', 'lib', 'inbox-migrate.mjs')).href);
  let failed = 0;
  for (const t of tests) {
    let msg;
    try { msg = await t.run({ mig }); } catch (err) { msg = `wyjątek: ${err && err.stack ? err.stack : err}`; }
    if (msg) { failed++; console.log(`  ❌ ${t.name}\n     ${msg}`); } else console.log(`  ✅ ${t.name}`);
  }
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(`\n${tests.length - failed}/${tests.length} passed`);
  process.exit(failed ? 1 : 0);
})();
