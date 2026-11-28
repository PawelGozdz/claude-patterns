// scripts/lib/inbox-signature.mjs — sygnatura zgłoszenia skrzynki liczona z POLÓ, nie z prozy
// (TASK-FEEDBACK-LOOP-001, TASK-ENGINE-EFFICIENCY-001 etap 7).
//
// Dlaczego: do 2026-11-28 sygnatura dla `agent_note` to `trigger-<slug pierwszych 50 znaków reason>`. Dwa
// zgłoszenia o tym samym problemie, napisane innymi słowami, dawały dwa pliki — 472 z 519 zgłoszeń było
// jednorazowych i licznik `occurrences` nic nie mówił. Notatka agenta niesie teraz pola (`category`, `card`,
// `ruleId`, `file`), więc sygnaturę liczymy z nich; proza zostaje w `text` (linia `## Occurrences`).
//
// Kolejność (pierwsze trafienie wygrywa):
//   1. `ruleId`          → `category-card-ruleId` (karta opcjonalna)
//   2. `rule` (ORC/WL/…) → `rule[-layer]` — reguła silnika; dawna sygnatura, rekordy ORC-153 itd. zostają
//   3. `file`            → `category-plik`
//   4. brak pól          → `trigger-<slug powodu>` (dawna sygnatura, bez zmian)

import { createHash } from 'node:crypto';

const MAX_SLUG = 60;

const fold = (s) => String(s).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

export function slugify(s) {
  return fold(s).slice(0, MAX_SLUG) || 'unknown';
}

/** Slug z limitem; dłuższy tekst dostaje skrót całości, żeby dwie długie ścieżki różniące się końcem nie zlały się w jedną. */
export function boundedSlug(s, max = MAX_SLUG) {
  const full = fold(s);
  if (!full) return 'unknown';
  if (full.length <= max) return full;
  const hash = createHash('sha1').update(full).digest('hex').slice(0, 8);
  return `${full.slice(0, max - 9).replace(/-+$/, '')}-${hash}`;
}

/** Ścieżka bez `./`, bez sufiksu `:linia[:kolumna]`, z `/` jako separatorem. Pusta → null. */
export function normalizeFile(f) {
  if (typeof f !== 'string') return null;
  const out = f.trim().replace(/\\/g, '/').replace(/^\.\//, '').replace(/:\d+(?::\d+)?$/, '');
  return out || null;
}

const clean = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);

/** Znormalizowane pola sygnatury (null dla pustych). */
export function signatureFields(o = {}) {
  return {
    category: clean(o.category),
    card: clean(o.card),
    ruleId: clean(o.ruleId),
    file: normalizeFile(o.file),
  };
}

/** Sygnatura z samych pól (kroki 1 i 3 listy powyżej) albo null, gdy pól za mało. */
export function fieldSignature(o = {}) {
  const { category, card, ruleId, file } = signatureFields(o);
  if (!category) return null;
  if (ruleId) return boundedSlug([category, card, ruleId].filter(Boolean).join('-'));
  if (file) return boundedSlug(`${category}-${file}`);
  return null;
}

// Powody, które agenci opisują za każdym razem innymi słowami (PL/EN), a oznaczają tę samą sygnaturę.
const CANONICAL_REASONS = [
  { re: /unverified[_ -]?scope/i, slug: 'unverified-scope' },
];

export function canonicalReasonSlug(reason) {
  const hit = CANONICAL_REASONS.find((c) => c.re.test(String(reason)));
  return hit ? hit.slug : slugify(String(reason).slice(0, 50));
}

/**
 * Pełna sygnatura zgłoszenia (bez prefiksu `DEV-`).
 * @param {{ trigger?: string, reason?: string, rule?: string|null, layer?: string|null,
 *           category?: string|null, card?: string|null, ruleId?: string|null, file?: string|null }} a
 */
export function computeSignature(a) {
  const f = signatureFields(a);
  if (f.category && f.ruleId) return fieldSignature(a);
  if (a.rule) return slugify(a.layer ? `${a.rule}-${a.layer}` : a.rule);
  const byFields = fieldSignature(a);
  if (byFields) return byFields;
  return `${a.trigger}-${canonicalReasonSlug(a.reason ?? '')}`;
}
