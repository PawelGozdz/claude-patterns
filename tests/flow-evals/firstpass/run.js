#!/usr/bin/env node
/**
 * tests/flow-evals/firstpass/run.js — eval L1 dla pomiarów TASK-ORC-FIRSTPASS-001 (reguły ast-grep, dep:validate, Semgrep).
 *
 * Zero LLM, zero sieci, bez projektu źródłowego: punktacja idzie na syntetycznych trafieniach, reguły i patch są czytane z repo.
 * Z FIRSTPASS_LIVE=1 i klonem w /opt/projects/_replay/firstpass-api dodatkowo odtwarza pomiar na prawdziwym korpusie
 * (12/12 wykrytych, 0 trafień na czystych plikach) — to wolniejsze i wymaga klona, więc poza bramką pre-commit.
 *
 * Uruchom: node tests/flow-evals/firstpass/run.js
 */

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { pathToFileURL } = require('url');

const REPO = path.resolve(__dirname, '..', '..', '..');
const RULES_DIR = path.join(REPO, 'tests', 'firstpass', 'ast-grep', 'rules');
const PATCH = path.join(REPO, 'tests', 'firstpass', 'juz-ide-api-astgrep.patch');
const MANIFEST = path.join(REPO, 'tests', 'replay', 'seeded-bugs.manifest.json');

let failed = 0;
const check = (name, cond, detail = '') => {
  process.stdout.write(`${cond ? '✅' : '❌'} ${name}${!cond && detail ? ` — ${detail}` : ''}\n`);
  if (!cond) failed++;
};

(async () => {
  const S = await import(pathToFileURL(path.join(REPO, 'scripts', 'lib', 'firstpass', 'astgrep-score.mjs')).href);

  // --- parseHits ---
  const hits = S.parseHits('{"ruleId":"r1","file":"src/a.ts","range":{"start":{"line":4}}}\n\n{"ruleId":"r2","file":"src/b.ts","range":{"start":{"line":0}}}\n');
  check('parseHits: numeracja linii od 1', hits.length === 2 && hits[0].line === 5 && hits[1].line === 1);
  let threw = false;
  try { S.parseHits('to nie jest json\n'); } catch { threw = true; }
  check('parseHits: nieczytelna linia rzuca (cisza ukryłaby błąd narzędzia)', threw);

  // --- reguły z repo ---
  const files = fs.readdirSync(RULES_DIR).filter((f) => f.endsWith('.yml'));
  check('są dokładnie 3 reguły ast-grep', files.length === 3, files.join(','));
  const manifest = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
  const known = new Set(manifest.cases.filter((c) => c.injected).flatMap((c) => [c.injected.rule, ...(c.injected.accept || [])]));
  const rules = files.map((f) => {
    const text = fs.readFileSync(path.join(RULES_DIR, f), 'utf8');
    return { f, text, id: S.ruleIdOf(text), cards: S.cardRulesOf(text) };
  });
  for (const r of rules) {
    check(`${r.f}: id zgodny z nazwą pliku`, r.f === `${r.id}.yml`, String(r.id));
    check(`${r.f}: card_rule wskazuje regułę z korpusu`, r.cards.length > 0 && r.cards.every((c) => known.has(c)), r.cards.join(','));
    check(`${r.f}: TypeScript, tylko src/, bez testów`, /language: TypeScript/.test(r.text) && /"src\/\*\*\/\*\.ts"/.test(r.text) && /__tests__/.test(r.text));
  }
  const ruleMap = S.buildRuleMap(rules.map((r) => ({ id: r.id, cardRules: r.cards })));

  // --- punktacja ---
  const def = { id: 'X', injected: { rule: 'logger-pattern_summary#N5', accept: [], line: 10 } };
  const id = 'logger-n5-console';
  const caught = S.scoreInjectedCase(def, { baseHits: [], mutatedHits: [{ ruleId: id, line: 10 }] }, ruleMap);
  check('scoreInjectedCase: trafienie w linii wstrzyknięcia', caught.applicable && caught.strict && caught.lenient);
  const near = S.scoreInjectedCase(def, { baseHits: [], mutatedHits: [{ ruleId: id, line: 10 + S.LINE_WINDOW }] }, ruleMap);
  check('scoreInjectedCase: trafienie w oknie LINE_WINDOW liczy się', near.strict);
  const far = S.scoreInjectedCase(def, { baseHits: [], mutatedHits: [{ ruleId: id, line: 10 + S.LINE_WINDOW + 1 }] }, ruleMap);
  check('scoreInjectedCase: trafienie poza oknem to nie strict, ale wzrost to lenient', !far.strict && far.lenient);
  const pre = S.scoreInjectedCase(def, { baseHits: [{ ruleId: id, line: 3 }], mutatedHits: [{ ruleId: id, line: 3 }] }, ruleMap);
  check('scoreInjectedCase: dług sprzed mutacji nie jest wykryciem', !pre.strict && !pre.lenient);
  const other = S.scoreInjectedCase({ id: 'Y', injected: { rule: 'aggregate-pattern_summary#N1', accept: [], line: 1 } }, { baseHits: [], mutatedHits: [] }, ruleMap);
  check('scoreInjectedCase: reguła bez odpowiednika w ast-grep nie jest mierzona', !other.applicable);
  const accepted = S.rulesCovering({ rule: 'command-handler-pattern_summary#N3', accept: ['logger-pattern_summary#N5'] }, ruleMap);
  check('rulesCovering: lista accept też liczy', accepted.includes(id));

  const sum = S.summarize([caught, far, other], [{ hits: [] }, { hits: [{}, {}] }], [{ hits: [] }]);
  check('summarize: liczby i procenty', sum.injected.applicable === 2 && sum.injected.strict === 1 && sum.injected.strictPct === 50
    && sum.injected.lenient === 2 && sum.clean.filesWithHits === 1 && sum.clean.hits === 2 && sum.base.hits === 0);

  // --- patch dla juz-ide-api ---
  const patch = fs.readFileSync(PATCH, 'utf8');
  check('patch: dodaje adapter, ratchet, 3 reguły i test', ['tools/lint-ddd/astgrep.mjs', 'tools/lint-ddd/ratchet.mjs', 'tools/lint-ddd/tests/astgrep-adapter.test.mjs',
    ...rules.map((r) => `tools/lint-ddd/astgrep/rules/${r.f}`)].every((p) => patch.includes(`b/${p}`)));
  check('patch: zależność @ast-grep/cli i skrypt lint:astgrep', /\+\s+"@ast-grep\/cli"/.test(patch) && /\+\s+"lint:astgrep"/.test(patch));
  check('patch: reguły w patchu są takie same jak w tests/firstpass', rules.every((r) => patch.includes(`+id: ${r.id}`)));

  // --- skrypty ewaluacyjne: bez klona nie udają wyniku ---
  for (const s of ['eval-astgrep.mjs', 'eval-depcruise.mjs', 'eval-semgrep.mjs']) {
    const r = spawnSync('node', [path.join(REPO, 'scripts', 'firstpass', s), '--source', '/nonexistent/firstpass-api'], { encoding: 'utf8' });
    check(`${s}: brak klona to błąd, nie pusty wynik`, r.status !== 0);
  }

  // --- pomiar na żywym korpusie (opcjonalnie) ---
  const clone = '/opt/projects/_replay/firstpass-api';
  if (process.env.FIRSTPASS_LIVE === '1' && fs.existsSync(path.join(clone, 'node_modules', '.bin', 'ast-grep'))) {
    const r = spawnSync('node', [path.join(REPO, 'scripts', 'firstpass', 'eval-astgrep.mjs'), '--source', clone], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    const j = JSON.parse(r.stdout);
    check('LIVE: 12/12 wstrzyknięć wykrytych', j.summary.injected.applicable === 12 && j.summary.injected.strict === 12, JSON.stringify(j.summary.injected));
    check('LIVE: 0 trafień na czystych plikach i na plikach przed mutacją', j.summary.clean.hits === 0 && j.summary.base.hits === 0);
  } else {
    process.stdout.write('ℹ️  LIVE pominięty (FIRSTPASS_LIVE=1 i klon wymagane)\n');
  }

  process.stdout.write(failed ? `\n${failed} nieudanych\n` : '\nwszystkie sprawdzenia przeszły\n');
  process.exit(failed ? 1 : 0);
})();
