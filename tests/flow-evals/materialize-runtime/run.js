#!/usr/bin/env node
/**
 * tests/flow-evals/materialize-runtime/run.js — eval L1 dla scripts/materialize-runtime.mjs.
 *
 * DLACZEGO: materializacja to 900 linii, przez które przechodzi KAŻDA konfiguracja
 * każdego projektu satelitarnego, i do K104 (TASK-KAIZEN-002) nie miała ani jednego
 * testu. Cichy regres tutaj nie objawia się wyjątkiem — objawia się projektem, który
 * po prostu przestaje mieć w panelu blokujący stage albo gubi połowę wzorców.
 *
 * Co robi: dla każdego fixture'u kompozycji materializuje runtime.yml w katalogu
 * tymczasowym i porównuje go — po sparsowaniu YAML-a — ze złotym plikiem
 * `fixtures/<nazwa>.expected.yml`. Sprawdza też, że powstał `installed.yml`
 * z `contract_version`.
 *
 * POLA NIESTABILNE, pomijane w porównaniu:
 *   - materialized_at  — znacznik czasu, inny w każdym przebiegu
 *   - inputs_hash      — jak source_hash, bez źródła generatora (rozróżnienie w audycie)
 *   - source_hash      — hash treści bloków; zmienia się przy KAŻDEJ edycji dowolnego
 *                        bloku, więc porównywanie go zamieniłoby ten eval w przypominajkę
 *                        o odświeżeniu goldenów, a nie w test zachowania
 *
 * Aktualizacja goldenów po ŚWIADOMEJ zmianie kompozycji:
 *   node tests/flow-evals/materialize-runtime/run.js --update
 * i PRZECZYTAJ diff przed commitem — golden przyjęty bez czytania nie testuje niczego.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const YAML = require('yaml');

const REPO = path.resolve(__dirname, '..', '..', '..');
const FIXTURES = path.join(__dirname, 'fixtures');
const MATERIALIZE = path.join(REPO, 'scripts', 'materialize-runtime.mjs');
const UPDATE = process.argv.includes('--update');

const UNSTABLE_KEYS = ['materialized_at', 'source_hash', 'inputs_hash'];

function stripUnstable(obj) {
  const out = { ...obj };
  for (const k of UNSTABLE_KEYS) delete out[k];
  return out;
}

/** Materializuje jeden fixture. Zwraca { runtimeText, runtime, installed, stdout }. */
function materialize(projectYmlPath) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'eval-materialize-'));
  const cfg = path.join(dir, '.claude', 'config');
  fs.mkdirSync(cfg, { recursive: true });
  fs.copyFileSync(projectYmlPath, path.join(cfg, 'project.yml'));
  // Bloki lokalne fixture'u (`./nazwa` w stack_blocks) leżą w `<fixture>.blocks/` obok project.yml
  // i trafiają do `.claude/blocks/` katalogu tymczasowego (K113: extends + orchestrate per klucz).
  const localBlocks = projectYmlPath.replace(/\.project\.yml$/, '.blocks');
  if (fs.existsSync(localBlocks)) {
    const blocksDir = path.join(dir, '.claude', 'blocks');
    fs.mkdirSync(blocksDir, { recursive: true });
    for (const f of fs.readdirSync(localBlocks)) fs.copyFileSync(path.join(localBlocks, f), path.join(blocksDir, f));
  }

  const res = spawnSync('node', [MATERIALIZE, dir, REPO], { encoding: 'utf8' });
  if (res.status !== 0) {
    return { error: `materialize-runtime.mjs exit ${res.status}: ${(res.stderr || res.stdout || '').trim().split('\n').slice(-3).join(' | ')}`, dir };
  }

  const runtimePath = path.join(cfg, 'runtime.yml');
  const installedPath = path.join(cfg, 'installed.yml');
  if (!fs.existsSync(runtimePath)) return { error: 'brak .claude/config/runtime.yml po materializacji', dir };

  const runtimeText = fs.readFileSync(runtimePath, 'utf8');
  const installed = fs.existsSync(installedPath) ? YAML.parse(fs.readFileSync(installedPath, 'utf8')) : null;
  return { runtimeText, runtime: YAML.parse(runtimeText), installed, dir, stderr: (res.stderr || '').trim() };
}

/** Różnice między dwiema strukturami — ścieżka + obie wartości, pierwsze 8. */
function diff(expected, actual, prefix = '', acc = []) {
  const keys = new Set([...Object.keys(expected || {}), ...Object.keys(actual || {})]);
  for (const k of keys) {
    if (acc.length >= 8) return acc;
    const p = prefix ? `${prefix}.${k}` : k;
    const e = expected?.[k];
    const a = actual?.[k];
    const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
    if (isObj(e) && isObj(a)) { diff(e, a, p, acc); continue; }
    if (JSON.stringify(e) !== JSON.stringify(a)) {
      acc.push(`      ${p}:\n        oczekiwano: ${JSON.stringify(e)}\n        otrzymano:  ${JSON.stringify(a)}`);
    }
  }
  return acc;
}

function main() {
  const cases = fs.readdirSync(FIXTURES)
    .filter((f) => f.endsWith('.project.yml'))
    .map((f) => f.replace(/\.project\.yml$/, ''))
    .sort();

  if (cases.length === 0) {
    process.stdout.write('brak fixture\'ów w tests/flow-evals/materialize-runtime/fixtures/\n');
    process.exit(1);
  }

  let failed = 0;
  let total = cases.length;
  for (const name of cases) {
    const projectYml = path.join(FIXTURES, `${name}.project.yml`);
    const goldenPath = path.join(FIXTURES, `${name}.expected.yml`);
    const r = materialize(projectYml);

    if (r.error) {
      failed++;
      process.stdout.write(`  ❌ ${name} — ${r.error}\n`);
      continue;
    }

    if (UPDATE || !fs.existsSync(goldenPath)) {
      // Golden zapisujemy BEZ pól niestabilnych — inaczej każdy przebieg dawałby
      // diff w gicie i nikt nie odróżniłby prawdziwej zmiany od znacznika czasu.
      const lines = r.runtimeText.split('\n')
        .filter((l) => !UNSTABLE_KEYS.some((k) => l.startsWith(`${k}:`)));
      fs.writeFileSync(goldenPath, lines.join('\n'));
      process.stdout.write(`  ✍️  ${name} — golden zapisany (${lines.length} linii) — PRZECZYTAJ diff\n`);
      continue;
    }

    const expected = stripUnstable(YAML.parse(fs.readFileSync(goldenPath, 'utf8')));
    const actual = stripUnstable(r.runtime);
    const differences = diff(expected, actual);

    const problems = [];
    if (differences.length) problems.push(`runtime.yml odbiega od goldenu:\n${differences.join('\n')}`);
    if (!r.installed) problems.push('brak .claude/config/installed.yml');
    else if (!r.installed.contract_version) problems.push('installed.yml bez contract_version');

    if (problems.length) {
      failed++;
      process.stdout.write(`  ❌ ${name}\n${problems.map((p) => `      ${p}`).join('\n')}\n`);
    } else {
      process.stdout.write(`  ✅ ${name} (${(actual.stack_blocks || []).length} bloków, kontrakt ${r.installed.contract_version})\n`);
    }
  }

  // ── TASK-ORC-LINT-DELEGATION-001: wartości z project.yml wchodzą do komend powłoki i promptów, więc złe mają paść tutaj ──
  const negatives = [
    ['lint-delegation: skrypt z metaznakami powłoki', { script: 'lint;touch x' }, /parametr "script" = "lint;touch x" nie pasuje/],
    ['lint-delegation: brak skryptu', {}, /wymaga parametru "script"/],
    ['lint-delegation: holdout powyżej 0.5', { script: 'lint:r', holdout: 0.9 }, /holdout" = 0.9 powyżej maksimum 0.5/],
    ['lint-delegation: holdout ujemny', { script: 'lint:r', holdout: -0.1 }, /poniżej minimum 0/],
    ['lint-delegation: reguła bez karty (goły ID)', { script: 'lint:r', delegated_rules: ['CH5'] }, /delegated_rules" = "CH5" nie pasuje/],
    ['lint-delegation: apostrof w regexie plików', { script: 'lint:r', files_match: "a'; touch x; echo '" }, /files_match" = .* nie pasuje/],
  ];
  const baseYml = fs.readFileSync(path.join(FIXTURES, 'nestjs-ddd-lint-delegation.project.yml'), 'utf8');
  for (const [name, params, want] of negatives) {
    const doc = YAML.parse(baseYml);
    doc.project.block_params['lint-delegation'] = params;
    const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'eval-materialize-neg-')), 'x.project.yml');
    fs.writeFileSync(tmp, YAML.stringify(doc));
    const r = materialize(tmp);
    total++;
    if (!r.error) { failed++; process.stdout.write(`  ❌ ${name} — materializacja przeszła, a miała paść\n`); continue; }
    if (!want.test(r.error)) { failed++; process.stdout.write(`  ❌ ${name} — zły powód: ${r.error}\n`); continue; }
    process.stdout.write(`  ✅ ${name}\n`);
  }
  // Projekt BEZ bloku: ani śladu nowej kontroli ani sekcji verification (runtime.yml jak przed zmianą)
  {
    const r = materialize(path.join(FIXTURES, 'nestjs-ddd-kysely.project.yml'));
    total++;
    if (r.error || /lint-ratchet|verification:|lint-delegation/.test(r.runtimeText)) {
      failed++;
      process.stdout.write(`  ❌ bez bloku lint-delegation runtime.yml zawiera jego ślad${r.error ? ' (' + r.error + ')' : ''}\n`);
    } else process.stdout.write('  ✅ bez bloku lint-delegation runtime.yml nie zawiera lint-ratchet ani verification\n');
  }

  // ── TASK-ORC-DEPCRUISE-BLOCK-001: blok dep-cruiser wnosi `dep:validate` do domain i application oraz do final_gate ──
  // Golden pilnuje całości; te asercje nazywają, CO ma w nim być, więc `--update` nie przepuści po cichu zmiany zakresu.
  {
    const CHECK = 'dep:validate';
    const checksOf = (runtime, id) => (runtime.orchestrate?.layers ?? []).find((l) => l.id === id)?.checks ?? [];
    const r = materialize(path.join(FIXTURES, 'nestjs-ddd-dep-cruiser.project.yml'));
    const cases = [
      ['dep-cruiser: dep:validate w warstwie domain', () => checksOf(r.runtime, 'domain').includes(CHECK)],
      ['dep-cruiser: dep:validate w warstwie application', () => checksOf(r.runtime, 'application').includes(CHECK)],
      ['dep-cruiser: dep:validate w final_gate.checks', () => (r.runtime.orchestrate?.final_gate?.checks ?? []).includes(CHECK)],
      ['dep-cruiser: infrastructure i testing bez dep:validate', () => !checksOf(r.runtime, 'infrastructure').includes(CHECK) && !checksOf(r.runtime, 'testing').includes(CHECK)],
      ['dep-cruiser: kontrole istniejące zostają (typecheck w domain, test w final_gate)', () => checksOf(r.runtime, 'domain').includes('typecheck') && (r.runtime.orchestrate?.final_gate?.checks ?? []).includes('test')],
    ];
    for (const [name, ok] of cases) {
      total++;
      if (r.error || !ok()) { failed++; process.stdout.write(`  ❌ ${name}${r.error ? ' (' + r.error + ')' : ''}\n`); } else process.stdout.write(`  ✅ ${name}\n`);
    }
    // Projekt BEZ bloku (skład nestjs-ddd-kysely) i skład z samym lint-delegation: ani śladu sondy
    for (const fixture of ['nestjs-ddd-kysely', 'nestjs-ddd-lint-delegation']) {
      const without = materialize(path.join(FIXTURES, `${fixture}.project.yml`));
      total++;
      if (without.error || without.runtimeText.includes(CHECK)) {
        failed++;
        process.stdout.write(`  ❌ bez bloku dep-cruiser (${fixture}) runtime.yml zawiera ${CHECK}${without.error ? ' (' + without.error + ')' : ''}\n`);
      } else process.stdout.write(`  ✅ bez bloku dep-cruiser (${fixture}) runtime.yml nie zawiera ${CHECK}\n`);
    }
  }

  // ── TASK-MULTI-AGENT-007: `project.delegation` → runtime.yml `delegation`.
  {
    const base = YAML.parse(fs.readFileSync(path.join(FIXTURES, 'nestjs-ddd-kysely.project.yml'), 'utf8'));
    const build = (value) => {
      const doc = JSON.parse(JSON.stringify(base));
      if (value !== undefined) doc.project.delegation = value;
      const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'eval-materialize-delegation-')), 'x.project.yml');
      fs.writeFileSync(tmp, YAML.stringify(doc));
      return materialize(tmp);
    };
    const value = { review: { provider: 'agy', tier: 'auto' } };
    const none = build(undefined);
    const on = build(value);
    const cases = [
      ['delegation: bez klucza runtime.yml nie ma śladu', !/^delegation:/m.test(none.runtimeText)],
      ['delegation: klucz trafia do runtime.yml', JSON.stringify(on.runtime?.delegation) === JSON.stringify(value)],
      ['delegation: zmienia inputs_hash', on.runtime?.inputs_hash !== none.runtime.inputs_hash],
      ['delegation: nieznany dostawca to twardy błąd', Boolean(build({ review: { provider: 'codex' } }).error)],
    ];
    for (const [name, ok] of cases) {
      if (!ok) failed++;
      process.stdout.write(`  ${ok ? '✅' : '❌'} ${name}\n`);
    }
  }

  // ── TASK-ORC-VERIFIER-COMPLETENESS-001 (ORC-181): `project.verifier_scope` → runtime.yml `verifier_scope` ──
  // Brak klucza = runtime.yml bez śladu (złote pliki pilnują całości); klucz ustawiony = wartość w pliku i inny `inputs_hash`
  // (zmiana project.yml unieważnia runtime.yml); zła wartość = twardy błąd materializacji, nie cichy `full`.
  {
    const scopeBase = YAML.parse(fs.readFileSync(path.join(FIXTURES, 'nestjs-ddd-kysely.project.yml'), 'utf8'));
    const withScope = (value) => {
      const doc = JSON.parse(JSON.stringify(scopeBase));
      if (value !== undefined) doc.project.verifier_scope = value;
      const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'eval-materialize-scope-')), 'x.project.yml');
      fs.writeFileSync(tmp, YAML.stringify(doc));
      return materialize(tmp);
    };
    const none = withScope(undefined);
    const nul = withScope(null);
    const comp = withScope('completeness');
    const full = withScope('full');
    const rest = (r) => JSON.stringify(Object.fromEntries(Object.entries(stripUnstable(r.runtime)).filter(([k]) => k !== 'verifier_scope')));
    const cases = [
      ['verifier_scope: bez klucza runtime.yml nie ma śladu', () => !/verifier_scope/.test(none.runtimeText)],
      ['verifier_scope: jawne null = brak klucza (runtime.yml i inputs_hash bez różnic)', () => !/verifier_scope/.test(nul.runtimeText) && rest(nul) === rest(none) && nul.runtime.inputs_hash === none.runtime.inputs_hash],
      ['verifier_scope: completeness trafia do runtime.yml', () => comp.runtime.verifier_scope === 'completeness'],
      ['verifier_scope: jawne full też trafia do runtime.yml', () => full.runtime.verifier_scope === 'full'],
      ['verifier_scope: klucz nie zmienia reszty runtime.yml', () => rest(comp) === rest(none) && rest(full) === rest(none)],
      ['verifier_scope: zmiana w project.yml zmienia inputs_hash (audyt widzi rozjazd)', () => new Set([none.runtime.inputs_hash, comp.runtime.inputs_hash, full.runtime.inputs_hash]).size === 3],
      ['verifier_scope: klucz ma komentarz źródła w runtime.yml', () => /^verifier_scope: completeness # project\.yml → verifier_scope/m.test(comp.runtimeText)],
    ];
    for (const [name, ok] of cases) {
      total++;
      const err = [none, nul, comp, full].find((x) => x.error);
      if (err || !ok()) { failed++; process.stdout.write(`  ❌ ${name}${err ? ' (' + err.error + ')' : ''}\n`); } else process.stdout.write(`  ✅ ${name}\n`);
    }
    for (const bad of ['kompletnosc', 'Completeness', 'completeness ', '', true, 1, ['completeness']]) {
      const r = withScope(bad);
      total++;
      const want = /verifier_scope .* dozwolone: full \| completeness/;
      if (!r.error) { failed++; process.stdout.write(`  ❌ verifier_scope: ${JSON.stringify(bad)} — materializacja przeszła, a miała paść\n`); continue; }
      if (!want.test(r.error)) { failed++; process.stdout.write(`  ❌ verifier_scope: ${JSON.stringify(bad)} — zły powód: ${r.error}\n`); continue; }
      process.stdout.write(`  ✅ verifier_scope: ${JSON.stringify(bad)} to twardy błąd materializacji\n`);
    }
  }

  if (UPDATE) {
    process.stdout.write('\ngoldeny zaktualizowane — przejrzyj `git diff` przed commitem\n');
    process.exit(0);
  }
  process.stdout.write(`\n${total - failed}/${total} passed\n`);
  process.exit(failed ? 1 : 0);
}

main();
