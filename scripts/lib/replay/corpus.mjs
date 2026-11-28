// scripts/lib/replay/corpus.mjs — odczyt/zapis manifestu korpusu i odtwarzanie przypadku z SHA projektu źródłowego (TASK-EVAL-003).
//
// Manifest trzyma ścieżki, operatory i skróty, nigdy treść cudzych plików. Przypadek odtwarza się z obiektów gita
// projektu źródłowego (`git show <sha>:<plik>`, tylko odczyt), a zgodność z manifestem pilnują dwa skróty:
// `baseHash` (plik przed mutacją) i `mutatedHash` (po). Rozjazd = SHA albo operator się zmienił, wynik byłby nieporównywalny.

import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { applyMutation } from './mutations.mjs';

export const MANIFEST_SCHEMA = 'replay-seeded-corpus/v1';

export const sha1 = (text) => createHash('sha1').update(text).digest('hex');

/** Treść pliku z commita projektu źródłowego (tylko odczyt: `git show`). */
export function gitShow(sourceDir, sha, file) {
  return execFileSync('git', ['-C', sourceDir, 'show', `${sha}:${file}`], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
}

export function loadManifest(file) {
  const m = JSON.parse(readFileSync(file, 'utf8'));
  if (m.schema !== MANIFEST_SCHEMA) throw new Error(`manifest ${file}: schema=${m.schema}, oczekiwano ${MANIFEST_SCHEMA}`);
  return m;
}

export function writeManifest(file, manifest) {
  writeFileSync(file, `${JSON.stringify(manifest, null, 2)}\n`);
}

/**
 * Mała próba do uruchomień na modelu: `injected` przypadków z wstrzykniętym błędem (najpierw po jednym na każdą
 * regułę i rodzaj pliku, potem kolejne) i `clean` czystych. Deterministyczna: ta sama próba przy każdym uruchomieniu.
 */
export function selectSample(manifest, { injected = 6, clean = 2 } = {}) {
  const inj = manifest.cases.filter((c) => c.injected);
  const seenRules = new Set();
  const byKind = new Map();
  const rest = [];
  for (const c of inj) {
    if (seenRules.has(c.injected.rule)) { rest.push(c); continue; }
    seenRules.add(c.injected.rule);
    if (!byKind.has(c.kind)) byKind.set(c.kind, []);
    byKind.get(c.kind).push(c);
  }
  // Rotacja po rodzajach plików: mała próba ma objąć różne karty, nie sześć reguł jednego handlera.
  const first = [];
  for (let i = 0; first.length < seenRules.size; i++) {
    for (const list of byKind.values()) if (list[i]) first.push(list[i]);
  }
  const ordered = [...first, ...rest].slice(0, injected);
  const cleanPick = manifest.cases.filter((c) => !c.injected).slice(0, clean);
  return [...ordered, ...cleanPick];
}

/**
 * Odtwarza przypadek: zwraca `{ base, content, line }` (content = plik po mutacji; dla czystego = base).
 * Rzuca, gdy treść z gita nie zgadza się ze skrótami manifestu albo mutacja już się nie stosuje.
 */
export function materializeCase(def, readBase) {
  const base = readBase(def.file);
  if (sha1(base) !== def.baseHash) throw new Error(`${def.id}: skrót pliku ${def.file} różni się od manifestu (inny SHA źródła?)`);
  if (!def.injected) return { base, content: base, line: null };
  const r = applyMutation(def.operator, base, def.params || {});
  if (!r) throw new Error(`${def.id}: operator ${def.operator} nie stosuje się do ${def.file}`);
  if (sha1(r.content) !== def.mutatedHash) throw new Error(`${def.id}: skrót po mutacji różni się od manifestu`);
  if (r.line !== def.injected.line) throw new Error(`${def.id}: linia wstrzyknięcia ${r.line} ≠ manifest ${def.injected.line}`);
  return { base, content: r.content, line: r.line };
}
