#!/usr/bin/env node
/**
 * tests/flow-evals/hook-matchers/run.js — matcher hooka `post-edit-typecheck` w szablonach settings
 * (TASK-ORC-FIRSTPASS-001).
 *
 * Dlaczego osobny eval: hook z matcherem `Edit` nie widzi `Write` (nowe pliki) ani `MultiEdit`,
 * a kod hooka jest wtedy w porządku — test hooka (`tests/flow-evals/hooks`) tego nie złapie, bo
 * wywołuje hooka bezpośrednio. Rozjazd siedzi w JSON-ie szablonu, więc sprawdzamy JSON.
 *
 * Dwukierunkowo (reguła testu musi łapać formę, w jakiej błąd występuje): szablony muszą przejść,
 * a syntetyczny szablon z matcherem `Edit` musi zostać odrzucony — inaczej sprawdzacz byłby martwy.
 *
 * Zero LLM, zero sieci. `node tests/flow-evals/hook-matchers/run.js`
 */

const fs = require('fs');
const path = require('path');

const REPO = path.resolve(__dirname, '..', '..', '..');
const SETTINGS_DIR = path.join(REPO, 'templates', 'settings');
const HOOK = 'post-edit-typecheck.js';
const REQUIRED_TOOLS = ['Write', 'Edit', 'MultiEdit'];
// Szablony, w których hook MUSI być zarejestrowany (usunięcie wpisu to też regresja).
const EXPECTED_TEMPLATES = ['nestjs-ddd.json', 'typescript-library.json', 'nextjs-app.json', 'sveltekit.json'];

/** Wpisy PostToolUse rejestrujące hooka. */
function typecheckEntries(settings) {
  const entries = (settings && settings.hooks && settings.hooks.PostToolUse) || [];
  return entries.filter((e) => (e.hooks || []).some((h) => String(h.command || '').includes(HOOK)));
}

/** Lista problemów (pusta = OK) dla jednego szablonu. */
function problemsFor(settings, { mustRegister }) {
  const entries = typecheckEntries(settings);
  if (entries.length === 0) return mustRegister ? [`brak wpisu PostToolUse z ${HOOK}`] : [];
  const problems = [];
  for (const entry of entries) {
    const tools = String(entry.matcher || '').split('|').map((t) => t.trim());
    const missing = REQUIRED_TOOLS.filter((t) => !tools.includes(t));
    if (missing.length > 0 && !tools.includes('*')) {
      problems.push(`matcher "${entry.matcher}" nie obejmuje: ${missing.join(', ')}`);
    }
  }
  return problems;
}

function readTemplate(file) {
  return JSON.parse(fs.readFileSync(path.join(SETTINGS_DIR, file), 'utf8'));
}

const cases = [];

for (const file of EXPECTED_TEMPLATES) {
  cases.push({
    name: `${file}: matcher hooka typecheck obejmuje Write|Edit|MultiEdit`,
    run: () => problemsFor(readTemplate(file), { mustRegister: true }),
  });
}

// Szablon spoza listy, który kiedyś zarejestruje hooka, dostaje te same wymagania.
const others = fs.readdirSync(SETTINGS_DIR).filter((f) => f.endsWith('.json') && !EXPECTED_TEMPLATES.includes(f));
for (const file of others) {
  cases.push({
    name: `${file}: jeśli rejestruje hooka typecheck, to z pełnym matcherem`,
    run: () => problemsFor(readTemplate(file), { mustRegister: false }),
  });
}

// Strona odwrotna: sprawdzacz musi odrzucać stary matcher i brak wpisu.
const synthetic = (matcher) => ({
  hooks: { PostToolUse: [{ matcher, hooks: [{ type: 'command', command: `node "$HOME/.claude/hooks/${HOOK}"` }] }] },
});
cases.push({
  name: 'sprawdzacz odrzuca matcher "Edit" (stan sprzed poprawki)',
  run: () => (problemsFor(synthetic('Edit'), { mustRegister: true }).length > 0 ? [] : ['matcher "Edit" przeszedł']),
});
cases.push({
  name: 'sprawdzacz odrzuca matcher bez MultiEdit',
  run: () => (problemsFor(synthetic('Write|Edit'), { mustRegister: true }).length > 0 ? [] : ['"Write|Edit" przeszedł']),
});
cases.push({
  name: 'sprawdzacz odrzuca brak wpisu hooka',
  run: () => (problemsFor({ hooks: { PostToolUse: [] } }, { mustRegister: true }).length > 0 ? [] : ['brak wpisu przeszedł']),
});
cases.push({
  name: 'sprawdzacz przyjmuje pełny matcher',
  run: () => problemsFor(synthetic('Write|Edit|MultiEdit'), { mustRegister: true }),
});

let failed = 0;
for (const c of cases) {
  let problems;
  try {
    problems = c.run();
  } catch (e) {
    problems = [`wyjątek: ${e.message}`];
  }
  if (problems.length === 0) {
    process.stdout.write(`  ✅ ${c.name}\n`);
  } else {
    failed++;
    process.stdout.write(`  ❌ ${c.name} — ${problems.join('; ')}\n`);
  }
}
process.stdout.write(`\n${cases.length - failed}/${cases.length} passed\n`);
process.exit(failed ? 1 : 0);
