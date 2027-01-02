// scripts/lib/script-offload.mjs — wynosi z args wyemitowanego skryptu Workflow to, co nie musi w nim siedzieć.
//
// Po co: okno „Run a dynamic workflow?" pokazuje skrypt do 200 000 znaków (zob. script-minify.mjs).
// Skrypt Workflow nie ma filesystemu, więc treść kart reguł trzeba było wklejać w args (ORC-044), a to
// 96 KB z 178 KB args w największym przebiegu. Gdy całość się nie mieści, karty idą do plików obok
// skryptu, a prompt agenta każe je wczytać jednym Readem (`renderCards` w szablonie, tryb pliku).
//
// Stopnie (każdy kolejny dopiero, gdy poprzedni nie wystarczył — małe zadania zostają z wbudowaną
// treścią, czyli ze sprawdzoną ścieżką ORC-044):
//   1. `patterns[].content` → pliki `cards-<warstwaBazowa>.md` + `cards-__all.md`,
//   2. `canon.refs[].text` → null (renderCanon już mówi „przeczytaj plik sam, jednym Readem").
// `task.decisions[]` i `layers[]` zostają w skrypcie: silnik czyta je w kodzie, nie tylko w promptach.

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { cardsFor, cardsForVerifier, baseId, leanCards } from '../workflow/orchestrate-core.mjs';

export const OFFLOAD_STEPS = ['patterns', 'canon-refs'];

// Read oddaje najwyżej 25 tys. tokenów na wywołanie. Komplet kart bywał większy (34-37 tys., DEV-budget-context),
// a agent dostawał z niego tylko początek. Limit w znakach z zapasem na numery linii i polski tekst.
export const BUNDLE_MAX_CHARS = 45_000;

const cardText = (p) => '--- ' + p.path + (p.card ? ' (karta reguł)' : ' (PEŁNY wzorzec — karty brak)') + ' ---\n' + p.content + '\n';

// Karta większa niż limit dzielona jest po liniach; mniejsze zostają w całości w jednej części.
function pieces(text, max) {
  if (text.length <= max) return [text];
  const out = [''];
  for (const line of text.split(/(?<=\n)/)) {
    if (out[out.length - 1] && out[out.length - 1].length + line.length > max) out.push('');
    out[out.length - 1] += line;
  }
  return out;
}

export function bundleParts(cards, max = BUNDLE_MAX_CHARS) {
  const parts = [''];
  for (const piece of cards.flatMap((p) => pieces(cardText(p), max))) {
    if (parts[parts.length - 1] && parts[parts.length - 1].length + piece.length > max) parts.push('');
    parts[parts.length - 1] += piece;
  }
  return parts;
}

// Zwraca NOWY obiekt `out` (bez mutacji wejścia) z wyniesionymi kartami; pliki zapisuje w `dir`.
export function offloadPatterns(out, dir) {
  mkdirSync(dir, { recursive: true });
  const bundles = {};
  const write = (key, cards, mapKey = key) => {
    if (!cards.length) return;
    const parts = bundleParts(cards);
    const files = parts.map((text, i) => {
      const file = join(dir, parts.length === 1 ? `cards-${key}.md` : `cards-${key}.part${i + 1}.md`);
      writeFileSync(file, text);
      return file;
    });
    bundles[mapKey] = files.length === 1 ? files[0] : files;
  };
  const keys = [...new Set((out.layers ?? []).map((l) => baseId(l)))];
  for (const key of keys) {
    write(key, cardsFor(out, key));
    write(`verify-${key}`, cardsForVerifier(out, key), `verify:${key}`);
  }
  write('__all', out.patterns ?? []);
  // TASK-ORC-LINT-DELEGATION-002 (D5): tryb `on` zapada w czasie przebiegu, więc obok pełnego pliku powstaje okrojony (`...:lean`:
  // reguły delegowane do lintu jako skróty, karty w całości delegowane pominięte). Skrypt wybiera plik po trybie delegacji kroku.
  // Bez zmian względem pełnego (nic do wycięcia) albo bez kart po filtrze plik nie powstaje; skrypt radzi sobie z oboma przypadkami.
  const rules = out.delegation?.rules ?? [];
  if (rules.length) {
    const writeLean = (name, cards, mapKey) => {
      const lean = leanCards(out, cards, rules);
      if (lean.changed) write(`${name}.lean`, lean.cards, mapKey);
    };
    for (const key of keys) writeLean(`verify-${key}`, cardsForVerifier(out, key), `verify:${key}:lean`);
    writeLean('__all', out.patterns ?? [], '__all:lean');
  }
  return {
    ...out,
    cardBundles: bundles,
    patterns: (out.patterns ?? []).map(({ content: _omit, ...rest }) => rest),
  };
}

export function offloadCanonRefs(out) {
  if (!out.canon?.refs?.length) return out;
  return { ...out, canon: { ...out.canon, refs: out.canon.refs.map((r) => ({ ...r, text: null })) } };
}

export function applyOffload(out, steps, dir) {
  let cur = out;
  if (steps.includes('patterns')) cur = offloadPatterns(cur, dir);
  if (steps.includes('canon-refs')) cur = offloadCanonRefs(cur);
  return cur;
}
