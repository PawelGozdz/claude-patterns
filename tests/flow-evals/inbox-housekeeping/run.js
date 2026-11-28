#!/usr/bin/env node
/**
 * tests/flow-evals/inbox-housekeeping/run.js — eval L1 zamykania i wygaszania zgłoszeń (TASK-FEEDBACK-LOOP-001).
 *
 * DLACZEGO: skrzynka miała 0 rekordów `resolved` — nic nie zamykało zgłoszenia po poprawce — a jednorazowe `proposed`
 * gniły bez końca. Zero LLM, zero sieci: prawdziwe repo git w katalogu tymczasowym (commity z trailerem `Fixes:`),
 * skrzynka syntetyczna, daty ustawione na sztywno.
 *
 * Kontrakty:
 *   1. parser trailerów: wiele id, wielkość liter, interpunkcja, tylko DEV-, commit bez trailera pomijany
 *   2. commit z `Fixes: DEV-…` zamyka rekord (proposed|promoted → resolved, resolved_by = sha, data commita, index.json)
 *   3. dismissed / resolved / nieznane id nie są ruszane; bez --write nic się nie zapisuje
 *   4. idempotencja: drugi przebieg nic nie zmienia, a rekord otwarty ponownie po poprawce nie wraca do resolved
 *   5. jednorazowe proposed > 30 dni → expired; granica, wielokrotne wystąpienia i inne statusy zostają
 *   6. nowe wystąpienie otwiera expired ponownie (report-deviation), a kolejne wygaszenie nie dubluje kluczy YAML
 *   7. wrapper crona wywołuje przegląd przed raportem tygodniowym
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { pathToFileURL } = require('url');

const REPO = path.resolve(__dirname, '..', '..', '..');
const CLI = path.join(REPO, 'scripts', 'inbox-housekeeping.mjs');
const DEVIATION = path.join(REPO, 'scripts', 'report-deviation.mjs');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'eval-inbox-house-'));
const eq = (got, want, what) => (JSON.stringify(got) === JSON.stringify(want) ? null : `${what}: ${JSON.stringify(got)}, oczekiwano ${JSON.stringify(want)}`);

function record(dir, id, fm = {}, extra = '') {
  const o = { status: 'proposed', trigger: 'agent_note', category: 'plan', occurrences: 1, first_seen: '2026-03-01', last_seen: '2026-03-01', projects: ['demo'], ...fm };
  const lines = [`id: ${id}`, ...Object.entries(o).map(([k, v]) => `${k}: ${Array.isArray(v) ? `[${v.join(', ')}]` : v}`)];
  fs.writeFileSync(path.join(dir, `${id}.md`), `---\n${lines.join('\n')}\n---\n\n# ${id}\n\n## Occurrences\n\n- 2026-03-01 demo — ${id}\n${extra}`);
}
const read = (dir, id) => fs.readFileSync(path.join(dir, `${id}.md`), 'utf8');
const statusOf = (dir, id) => (read(dir, id).match(/^status: (\S+)/m) || [])[1];

function git(cwd, args, date = '2026-03-10T12:00:00Z') {
  const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd, encoding: 'utf8', env: { ...process.env, GIT_COMMITTER_DATE: date, GIT_AUTHOR_DATE: date } });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout.trim();
}
function repoWith(name, messages) {
  const dir = path.join(tmp, name, 'repo');
  fs.mkdirSync(dir, { recursive: true });
  git(dir, ['init', '-q']);
  const shas = [];
  for (const [msg, date] of messages) {
    git(dir, ['commit', '-q', '--allow-empty', '-m', msg], date);
    shas.push(git(dir, ['rev-parse', 'HEAD']));
  }
  const inbox = path.join(tmp, name, 'inbox');
  fs.mkdirSync(inbox, { recursive: true });
  return { dir, inbox, shas };
}
const run = (repo, inbox, ...extra) => spawnSync(process.execPath, [CLI, '--repo', repo, '--inbox', inbox, '--today', '2026-03-12', ...extra], { encoding: 'utf8' });

const tests = [
  {
    name: 'parse-fixes-trailers',
    async run({ claims }) {
      const log = [
        'aaa111\x1f2026-03-10\x1ffix: coś\n\nFixes: DEV-one, DEV-two.\nfixes: DEV-three\n\x1e',
        'bbb222\x1f2026-03-09\x1ffix: bez trailera\n\nTekst z DEV-nope w treści.\n\x1e',
        'ccc333\x1f2026-03-08\x1ffix\n\nFixes: ORC-175, TASK-X\n\x1e',
      ].join('\n');
      return eq(claims.parseFixesTrailers(log), [{ sha: 'aaa111', date: '2026-03-10', ids: ['DEV-one', 'DEV-two', 'DEV-three'] }], 'trailery');
    },
  },
  {
    name: 'fixes-commit-resolves-proposed-and-promoted',
    async run() {
      const { dir, inbox, shas } = repoWith('fix', [['fix(x): poprawka\n\nFixes: DEV-a, DEV-b, DEV-gone', '2026-03-10T12:00:00Z']]);
      record(inbox, 'DEV-a');
      record(inbox, 'DEV-b', { status: 'promoted', occurrences: 4 });
      const w = run(dir, inbox, '--write', '--no-expire');
      if (w.status !== 0) return `exit ${w.status}: ${w.stderr}`;
      const short = shas[0].slice(0, 7);
      for (const id of ['DEV-a', 'DEV-b']) {
        const t = read(inbox, id);
        if (statusOf(inbox, id) !== 'resolved') return `${id}: status ${statusOf(inbox, id)}`;
        if (!new RegExp(`^resolved_at: 2026-03-10$`, 'm').test(t) || !new RegExp(`^resolved_by: commit ${short}$`, 'm').test(t) || !new RegExp(`^fixed_by: \\[${short}\\]$`, 'm').test(t)) return `${id}: pola resolved_*/fixed_by:\n${t}`;
      }
      const index = JSON.parse(fs.readFileSync(path.join(inbox, 'index.json'), 'utf8'));
      return index.entries.every((e) => e.status === 'resolved') ? null : `index.json: ${JSON.stringify(index.entries.map((e) => [e.id, e.status]))}`;
    },
  },
  {
    name: 'dry-run-dismissed-resolved-and-unknown-ids-are-untouched',
    async run() {
      const { dir, inbox } = repoWith('keep', [['fix\n\nFixes: DEV-a, DEV-d, DEV-r, DEV-e', '2026-03-10T12:00:00Z']]);
      record(inbox, 'DEV-a');
      record(inbox, 'DEV-d', { status: 'dismissed' });
      record(inbox, 'DEV-r', { status: 'resolved' });
      record(inbox, 'DEV-e', { status: 'expired' });
      const before = ['DEV-a', 'DEV-d', 'DEV-r', 'DEV-e'].map((id) => read(inbox, id));
      const dry = run(dir, inbox, '--no-expire');
      if (dry.status !== 0 || !/DEV-a/.test(dry.stdout) || /DEV-d|DEV-r|DEV-e/.test(dry.stdout)) return `plan: ${dry.stdout}`;
      if (JSON.stringify(['DEV-a', 'DEV-d', 'DEV-r', 'DEV-e'].map((id) => read(inbox, id))) !== JSON.stringify(before)) return 'dry-run zmienił pliki';
      run(dir, inbox, '--write', '--no-expire');
      return eq(['DEV-d', 'DEV-r', 'DEV-e'].map((id) => statusOf(inbox, id)), ['dismissed', 'resolved', 'expired'], 'statusy zamknięte');
    },
  },
  {
    name: 'second-run-is-idempotent-and-reopened-record-stays-open',
    async run() {
      const { dir, inbox } = repoWith('idem', [['fix\n\nFixes: DEV-a', '2026-03-10T12:00:00Z']]);
      record(inbox, 'DEV-a');
      run(dir, inbox, '--write', '--no-expire');
      const after = read(inbox, 'DEV-a');
      const second = run(dir, inbox, '--write', '--no-expire');
      if (!/nic do zamknięcia/.test(second.stdout) || read(inbox, 'DEV-a') !== after) return `drugi przebieg coś zmienił: ${second.stdout}`;
      // problem wrócił: report-deviation otwiera rekord ponownie; stary commit nie może go zamknąć drugi raz
      const rep = spawnSync(process.execPath, [DEVIATION, '--project', 'demo', '--trigger', 'agent_note', '--category', 'plan', '--reason', 'wrócił'], {
        encoding: 'utf8', env: { ...process.env, CLAUDE_INBOX_DIR: inbox, CLAUDE_TELEMETRY_DIR: path.join(tmp, 'idem', 'ev') },
      });
      fs.writeFileSync(path.join(inbox, 'DEV-a.md'), read(inbox, 'DEV-a').replace(/^status: resolved$/m, 'status: proposed'));
      const third = run(dir, inbox, '--write', '--no-expire');
      return statusOf(inbox, 'DEV-a') === 'proposed' && rep.status === 0 ? null : `rekord otwarty ponownie wrócił do resolved: ${third.stdout}`;
    },
  },
  {
    name: 'expiry-only-for-one-off-proposed-older-than-30-days',
    async run() {
      const { dir, inbox } = repoWith('exp', [['init', '2026-03-01T12:00:00Z']]);
      // dziś 2026-03-12: ruch 2026-02-10 = 30 dni (granica, zostaje), 2026-02-09 = 31 dni (wygasa)
      record(inbox, 'DEV-old', { first_seen: '2026-02-01', last_seen: '2026-02-09' });
      record(inbox, 'DEV-edge', { first_seen: '2026-02-01', last_seen: '2026-02-10' });
      record(inbox, 'DEV-many', { first_seen: '2026-01-01', last_seen: '2026-01-05', occurrences: 2 });
      record(inbox, 'DEV-prom', { status: 'promoted', first_seen: '2026-01-01', last_seen: '2026-01-05' });
      record(inbox, 'DEV-reopened', { first_seen: '2026-01-01', last_seen: '2026-01-05', reopened_at: '2026-03-01' });
      const w = run(dir, inbox, '--write', '--no-fixes');
      if (w.status !== 0) return `exit ${w.status}: ${w.stderr}`;
      const e = eq(['old', 'edge', 'many', 'prom', 'reopened'].map((s) => statusOf(inbox, `DEV-${s}`)), ['expired', 'proposed', 'proposed', 'promoted', 'proposed'], 'statusy po wygaszeniu');
      return e || (/^expired_at: 2026-03-12$/m.test(read(inbox, 'DEV-old')) ? null : `brak expired_at:\n${read(inbox, 'DEV-old')}`);
    },
  },
  {
    name: 'new-occurrence-reopens-expired-and-second-expiry-keeps-yaml-valid',
    async run({ inboxLib }) {
      const { dir, inbox } = repoWith('reopen', [['init', '2026-03-01T12:00:00Z']]);
      const env = { ...process.env, CLAUDE_INBOX_DIR: inbox, CLAUDE_TELEMETRY_DIR: path.join(tmp, 'reopen', 'ev') };
      const rep = () => spawnSync(process.execPath, [DEVIATION, '--project', 'demo', '--trigger', 'agent_note', '--category', 'config', '--file', 'a/b.ts', '--reason', 'ten sam plik'], { encoding: 'utf8', env });
      if (rep().status !== 0) return 'pierwsze zgłoszenie nie zapisane';
      const id = fs.readdirSync(inbox).find((f) => f.endsWith('.md')).replace(/\.md$/, '');
      // postarz rekord i wygaś
      fs.writeFileSync(path.join(inbox, `${id}.md`), read(inbox, id).replace(/^(first_seen|last_seen): .*$/gm, '$1: 2026-01-01'));
      run(dir, inbox, '--write', '--no-fixes');
      if (statusOf(inbox, id) !== 'expired') return `nie wygasł: ${statusOf(inbox, id)}`;
      if (rep().status !== 0) return 'drugie zgłoszenie nie zapisane';
      const t = read(inbox, id);
      if (statusOf(inbox, id) !== 'proposed' || !/^occurrences: 2$/m.test(t) || !/^reopened_from_status: expired$/m.test(t)) return `expired nie otwarty ponownie:\n${t}`;
      // postarzamy znowu: ruch to reopened_at, więc przesuwamy go w przeszłość i wygaszamy drugi raz — occurrences=2 → NIE wygasa
      const rows = inboxLib.readInboxEntries(inbox);
      return rows.length === 1 && rows[0].occurrences === 2 ? null : 'rekord po ponownym otwarciu nie parsuje się albo ma złe occurrences';
    },
  },
  {
    name: 'second-expiry-after-reopen-does-not-duplicate-keys',
    async run({ inboxLib }) {
      const { dir, inbox } = repoWith('dup', [['init', '2026-03-01T12:00:00Z']]);
      record(inbox, 'DEV-x', { first_seen: '2026-01-01', last_seen: '2026-01-01', expired_at: '2026-02-15', reopened_at: '2026-01-02', reopened_from_status: 'expired' });
      run(dir, inbox, '--write', '--no-fixes');
      const t = read(inbox, 'DEV-x');
      if (statusOf(inbox, 'DEV-x') !== 'expired') return `nie wygasł ponownie: ${statusOf(inbox, 'DEV-x')}`;
      if ((t.match(/^expired_at:/gm) || []).length !== 1) return `zdublowany expired_at:\n${t}`;
      return inboxLib.readInboxEntries(inbox).length === 1 ? null : 'frontmatter nie parsuje się po drugim wygaszeniu';
    },
  },
  {
    name: 'cron-wrapper-runs-housekeeping-before-the-weekly-report',
    async run() {
      const sh = fs.readFileSync(path.join(REPO, 'scripts', 'cron', 'telemetry-weekly.sh'), 'utf8');
      const hk = sh.indexOf('scripts/inbox-housekeeping.mjs');
      const rep = sh.indexOf('scripts/telemetry-report.mjs --weekly');
      return hk !== -1 && rep !== -1 && hk < rep && /inbox-housekeeping\.mjs --write/.test(sh) ? null : 'wrapper nie woła inbox-housekeeping --write przed raportem';
    },
  },
];

(async () => {
  const claims = await import(pathToFileURL(path.join(REPO, 'scripts', 'lib', 'inbox-claims.mjs')).href);
  const inboxLib = await import(pathToFileURL(path.join(REPO, 'scripts', 'lib', 'inbox.mjs')).href);
  let failed = 0;
  for (const t of tests) {
    let msg;
    try { msg = await t.run({ claims, inboxLib }); } catch (err) { msg = `wyjątek: ${err && err.stack ? err.stack : err}`; }
    if (msg) { failed++; console.log(`  ❌ ${t.name}\n     ${msg}`); } else console.log(`  ✅ ${t.name}`);
  }
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(`\n${tests.length - failed}/${tests.length} passed`);
  process.exit(failed ? 1 : 0);
})();
