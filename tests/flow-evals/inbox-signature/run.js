#!/usr/bin/env node
/**
 * tests/flow-evals/inbox-signature/run.js — eval L1 pętli feedbacku skrzynki (TASK-FEEDBACK-LOOP-001).
 *
 * DLACZEGO: sygnatura z pierwszych 50 znaków prozy nie łączyła powtórzeń (472 z 519 zgłoszeń jednorazowych),
 * a nic nie zamykało zgłoszenia po poprawce. Zero LLM, zero sieci; CLI woła się w katalogu tymczasowym
 * (CLAUDE_INBOX_DIR, CLAUDE_TELEMETRY_DIR), prawdziwa skrzynka i telemetria nie są dotykane.
 *
 * Kontrakty:
 *   1. sygnatura: ruleId (z kartą) > reguła silnika > plik > trigger+powód; dawne sygnatury bez zmian
 *   2. długa ścieżka dostaje skrót (dwie ścieżki różniące się końcem nie zlewają się)
 *   3. CLI: dwie notatki o tej samej regule, inaczej opisane → jeden rekord z occurrences=2
 *   4. CLI: ta sama kategoria i plik bez reguły → jeden rekord; inna kategoria → osobny
 *   5. CLI: pola zapisane w frontmatterze rekordu
 *   6. szablon: schemat `deviation_note` to obiekt z enumem kategorii zgodnym z CAUSES; wymagane tylko `text`
 *   6b. wiersz skrzynki: `file` to zawsze nazwa pliku rekordu (pole ze ścieżką to `affected_file`)
 *   7. szablon: notatka implementera i weryfikatora z tego samego kroku zostają OBIE (nie nadpisują się)
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { pathToFileURL } = require('url');

const REPO = path.resolve(__dirname, '..', '..', '..');
const CLI = path.join(REPO, 'scripts', 'report-deviation.mjs');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'eval-inbox-signature-'));
const eq = (got, want, what) => (JSON.stringify(got) === JSON.stringify(want) ? null : `${what}: ${JSON.stringify(got)}, oczekiwano ${JSON.stringify(want)}`);

function freshEnv(name) {
  const inbox = path.join(tmp, name, 'inbox');
  fs.mkdirSync(inbox, { recursive: true });
  return { inbox, env: { ...process.env, CLAUDE_INBOX_DIR: inbox, CLAUDE_TELEMETRY_DIR: path.join(tmp, name, 'events') } };
}
function report(env, ...args) {
  return spawnSync(process.execPath, [CLI, '--project', 'demo', '--source', 'orchestrate', ...args], { encoding: 'utf8', env });
}
const records = (inbox) => fs.readdirSync(inbox).filter((f) => /^DEV-.*\.md$/.test(f)).sort();

const tests = [
  {
    name: 'signature-precedence-and-legacy-compat',
    async run({ sig }) {
      const base = { trigger: 'agent_note', reason: 'Karta X nie rozstrzyga przypadku w pliku A' };
      let e = eq(sig.computeSignature({ ...base, category: 'pattern_card', card: 'aig-invariants', ruleId: 'INV-A8' }), 'pattern-card-aig-invariants-inv-a8', 'ruleId z kartą');
      e = e || eq(sig.computeSignature({ ...base, category: 'pattern_card', ruleId: 'CS12' }), 'pattern-card-cs12', 'ruleId bez karty');
      e = e || eq(sig.computeSignature({ ...base, category: 'plan', file: './src/a/b.ts:42' }), 'plan-src-a-b-ts', 'plik bez reguły (./ i :linia odcięte)');
      // reguła silnika wygrywa z plikiem — rekordy ORC-153 itd. zostają pod dawnym id
      e = e || eq(sig.computeSignature({ ...base, category: 'infra', rule: 'ORC-153', file: 'x.ts' }), 'orc-153', 'reguła silnika');
      e = e || eq(sig.computeSignature({ ...base, category: 'infra', rule: 'ORC-062', layer: 'domain' }), 'orc-062-domain', 'reguła silnika z warstwą');
      // bez pól: dokładnie dawna sygnatura (slug pierwszych 50 znaków powodu)
      e = e || eq(sig.computeSignature({ ...base, category: 'plan' }), 'agent_note-karta-x-nie-rozstrzyga-przypadku-w-pliku-a', 'dawna sygnatura bez pól');
      e = e || eq(sig.computeSignature({ trigger: 'no_go', reason: 'wymuszony unverified_scope' }), 'no_go-unverified-scope', 'kanoniczny powód');
      // sama ścieżka bez kategorii nie wystarcza — kategoria jest częścią sygnatury
      return e || eq(sig.computeSignature({ ...base, file: 'a.ts' }), 'agent_note-karta-x-nie-rozstrzyga-przypadku-w-pliku-a', 'plik bez kategorii');
    },
  },
  {
    name: 'long-paths-keep-distinct-signatures',
    async run({ sig }) {
      const dir = 'src/contexts/very-long-bounded-context-name/application/commands/handlers/';
      const a = sig.fieldSignature({ category: 'scope', file: `${dir}create-order.handler.ts` });
      const b = sig.fieldSignature({ category: 'scope', file: `${dir}cancel-order.handler.ts` });
      if (a === b) return 'dwie różne długie ścieżki dały tę samą sygnaturę';
      if (a.length > 60 || b.length > 60) return `sygnatura dłuższa niż 60 znaków: ${a.length}/${b.length}`;
      return a === sig.fieldSignature({ category: 'scope', file: `${dir}create-order.handler.ts` }) ? null : 'sygnatura niedeterministyczna';
    },
  },
  {
    name: 'cli-same-rule-different-prose-is-one-record',
    async run() {
      const { inbox, env } = freshEnv('rule');
      const a = report(env, '--trigger', 'agent_note', '--category', 'pattern_card', '--card', 'aig-invariants', '--rule-id', 'INV-A8', '--reason', 'Karta nie mówi, czy trzeba allowlistować reveal', '--task', 'T-1');
      const b = report(env, '--trigger', 'agent_note', '--category', 'pattern_card', '--card', 'aig-invariants', '--rule-id', 'inv-a8', '--reason', 'INV-A8 przeczy D4 w analizie — inne słowa, ten sam problem', '--task', 'T-2');
      if (a.status !== 0 || b.status !== 0) return `exit ${a.status}/${b.status}: ${a.stderr}${b.stderr}`;
      const files = records(inbox);
      if (files.length !== 1) return `oczekiwano 1 rekordu, jest ${files.length}: ${files.join(', ')}`;
      const text = fs.readFileSync(path.join(inbox, files[0]), 'utf8');
      if (!/^occurrences: 2$/m.test(text)) return `occurrences nie wynosi 2:\n${text}`;
      if (!/^card: aig-invariants$/m.test(text) || !/^rule_id: INV-A8$/m.test(text)) return `pola karty/reguły nie zapisane w frontmatterze:\n${text}`;
      return /allowlistować reveal/.test(text) && /inne słowa/.test(text) ? null : 'proza obu zgłoszeń powinna zostać w ## Occurrences';
    },
  },
  {
    name: 'cli-file-signature-merges-same-category-only',
    async run() {
      const { inbox, env } = freshEnv('file');
      const run = (cat, reason) => report(env, '--trigger', 'agent_note', '--category', cat, '--file', 'src/app/main.py:10', '--reason', reason);
      const results = [run('plan', 'warstwa nie ma pracy'), run('plan', 'katalogi nie istnieją'), run('config', 'rola nie pasuje do stosu')];
      if (results.some((r) => r.status !== 0)) return results.map((r) => r.stderr).join('');
      const files = records(inbox);
      if (files.length !== 2) return `oczekiwano 2 rekordów (plan, config), jest ${files.length}: ${files.join(', ')}`;
      const plan = files.find((f) => /plan/.test(f));
      const text = fs.readFileSync(path.join(inbox, plan), 'utf8');
      return /^occurrences: 2$/m.test(text) && /^affected_file: src\/app\/main\.py$/m.test(text) ? null : `rekord plan bez occurrences=2 i znormalizowanego pliku:\n${text}`;
    },
  },
  {
    name: 'cli-without-fields-keeps-legacy-record-names',
    async run() {
      const { inbox, env } = freshEnv('legacy');
      report(env, '--trigger', 'halt', '--rule', 'ORC-062', '--layer', 'domain', '--reason', 'x');
      report(env, '--trigger', 'agent_note', '--category', 'other', '--reason', 'Opis bez żadnych pól');
      return eq(records(inbox), ['DEV-agent_note-opis-bez-zadnych-pol.md', 'DEV-orc-062-domain.md'], 'nazwy rekordów bez pól');
    },
  },
  {
    // Błąd z pierwszej wersji: klucz `file` we frontmatterze rekordu nadpisywał nazwę pliku rekordu w readInboxEntries.
    name: 'row-file-is-always-the-record-filename',
    async run({ inboxLib }) {
      const { inbox } = freshEnv('rowfile');
      fs.writeFileSync(path.join(inbox, 'DEV-legacy.md'), '---\nid: DEV-legacy\nstatus: proposed\nfile: a/b.ts\naffected_file: c/d.ts\noccurrences: 1\n---\n\n# x\n');
      const rows = inboxLib.readInboxEntries(inbox);
      return eq(rows.map((r) => [r.file, r.affected_file]), [['DEV-legacy.md', 'c/d.ts']], 'wiersz skrzynki');
    },
  },
  {
    name: 'template-deviation-note-is-object-with-category-enum',
    async run({ core, causes }) {
      for (const [name, s] of [['IMPL_SCHEMA', core.IMPL_SCHEMA], ['VERDICT_SCHEMA', core.VERDICT_SCHEMA]]) {
        const n = s.properties.deviation_note;
        if (!n || n.type !== 'object') return `${name}.deviation_note nie jest obiektem`;
        if (JSON.stringify(n.required) !== JSON.stringify(['text'])) return `${name}.deviation_note: wymagane tylko text, jest ${JSON.stringify(n.required)}`;
        for (const k of ['category', 'card', 'ruleId', 'file', 'text']) if (!n.properties[k]) return `${name}.deviation_note bez pola ${k}`;
        if (!/obcego języka/.test(n.description || '')) return `${name}.deviation_note bez opisu przypadków zgłoszenia`;
      }
      const enumVals = core.IMPL_SCHEMA.properties.deviation_note.properties.category.enum;
      return eq([...enumVals].sort(), [...causes].sort(), 'enum kategorii vs CAUSES telemetrii');
    },
  },
  {
    name: 'template-normalizes-legacy-string-and-drops-garbage',
    async run({ core }) {
      let e = eq(core.normalizeDeviationNote('[config] rola nie pasuje'), { category: 'config', text: 'rola nie pasuje' }, 'tekst z prefiksem');
      e = e || eq(core.normalizeDeviationNote('  bez prefiksu  '), { text: 'bez prefiksu' }, 'tekst bez prefiksu');
      e = e || eq(core.normalizeDeviationNote('[nieznana] coś'), { text: '[nieznana] coś' }, 'nieznana kategoria zostaje w tekście');
      e = e || eq(core.normalizeDeviationNote({ text: 't', category: 'zła', card: ' c ', ruleId: '', file: 'f.ts' }), { text: 't', card: 'c', file: 'f.ts' }, 'obiekt: zła kategoria i puste pola odpadają');
      return e || eq([core.normalizeDeviationNote({ category: 'plan' }), core.normalizeDeviationNote(null), core.normalizeDeviationNote(7)], [null, null, null], 'bez text = brak notatki');
    },
  },
  {
    name: 'template-keeps-implementer-and-verifier-notes-from-one-step',
    async run({ core }) {
      let list = [];
      list = core.addDeviationNote(list, 'implementer', { category: 'pattern_card', card: 'x', ruleId: 'A1', text: 'impl' });
      list = core.addDeviationNote(list, 'verifier', { category: 'pattern_card', card: 'x', ruleId: 'A1', text: 'impl' });
      list = core.addDeviationNote(list, 'verifier', { category: 'plan', text: 'ver' });
      const again = core.addDeviationNote(list, 'verifier', { category: 'plan', text: 'ver' });
      let e = eq(list.map((n) => n.from), ['implementer', 'verifier', 'verifier'], 'role autorów');
      e = e || eq(again.length, 3, 'powtórka tej samej notatki nie mnoży wpisów');
      const before = JSON.stringify(list);
      core.addDeviationNote(list, 'gate', { text: 'nowa' });
      e = e || eq(JSON.stringify(list), before, 'lista wejściowa niezmieniona (niemutowalność)');
      let many = [];
      for (let i = 0; i < 20; i++) many = core.addDeviationNote(many, 'implementer', { text: 'n' + i });
      return e || eq(many.length, core.DEVIATION_NOTES_MAX, 'limit liczby notatek');
    },
  },
];

(async () => {
  const sig = await import(pathToFileURL(path.join(REPO, 'scripts', 'lib', 'inbox-signature.mjs')).href);
  const core = await import(pathToFileURL(path.join(REPO, 'scripts', 'workflow', 'orchestrate-core.mjs')).href);
  const events = await import(pathToFileURL(path.join(REPO, 'scripts', 'lib', 'telemetry-events.mjs')).href);
  const inboxLib = await import(pathToFileURL(path.join(REPO, 'scripts', 'lib', 'inbox.mjs')).href);
  const ctx = { sig, core, causes: events.CAUSES, inboxLib };
  let failed = 0;
  for (const t of tests) {
    let msg;
    try { msg = await t.run(ctx); } catch (err) { msg = `wyjątek: ${err && err.stack ? err.stack : err}`; }
    if (msg) { failed++; console.log(`  ❌ ${t.name}\n     ${msg}`); } else console.log(`  ✅ ${t.name}`);
  }
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(`\n${tests.length - failed}/${tests.length} passed`);
  process.exit(failed ? 1 : 0);
})();
