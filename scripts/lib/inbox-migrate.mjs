// scripts/lib/inbox-migrate.mjs — jednorazowa migracja sygnatur rekordów skrzynki (TASK-FEEDBACK-LOOP-001).
//
// Stare rekordy mają sygnaturę z prozy (`trigger-<slug powodu>`) i nie mają pól `card`/`rule_id`/`affected_file`.
// Migracja próbuje je odzyskać Z PROZY `## Occurrences`, liczy sygnaturę z pól (inbox-signature.mjs) i scala rekordy,
// które mają teraz tę samą sygnaturę. Wydobycie jest ŚCISŁE (pełna ścieżka z `/` i rozszerzeniem albo karta `*.md`
// razem z identyfikatorem reguły): zła sygnatura scala niepowiązane problemy, brak sygnatury zostawia rekord w spokoju.
//
// Zakres (świadomie wąski):
//   - tylko `proposed` — `dismissed`/`promoted`/`resolved` to decyzje człowieka, a ich id są cytowane w taskach;
//   - tylko rekordy bez `claim` (claim jest przypięty do id) i bez odwołań do id poza skrzynką (docs, skrypty, testy);
//   - scalanie wyłącznie rekordów o tej samej sygnaturze (ten sam status siłą rzeczy: tylko `proposed`).
// Rekord scalony zostaje pod id z sygnatury; `previous_ids` w frontmatterze nazywa pliki, z których powstał.

import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { fieldSignature, normalizeFile } from './inbox-signature.mjs';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const YAML = createRequire(import.meta.url)(join(REPO_ROOT, 'node_modules', 'yaml'));

const PATH_RE = /(?:[\w@.-]+\/)+[\w@.-]+\.(?:ts|tsx|js|mjs|cjs|md|ya?ml|json|py|sql|sh)\b/g;
const CARD_RE = /\b([a-z][a-z0-9]*(?:-[a-z0-9]+)+)\.md\b/g; // karty mają myślnik w nazwie: aig-invariants.md
const RULE_RE = /\b(?:INV-[A-Z]\d{1,3}|[A-Z]{1,4}\d{1,3})(?![\w-])/g;
const NOT_CARDS = new Set(['claude-local', 'task-template']);

/** Same wystąpienia (bez prefiksu `- data projekt (task) run … — `) z treści rekordu. */
export function occurrenceTexts(body) {
  const section = String(body).split(/^## Occurrences\s*$/m)[1] || '';
  return section.split('\n').filter((l) => l.startsWith('- ')).map((l) => l.replace(/^- \S+ .*? — /, ''));
}

/**
 * Pola sygnatury odzyskane z rekordu. Pola już zapisane w frontmatterze mają pierwszeństwo.
 * Zwraca { card, ruleId, file } (null dla nieznanych); `card`+`ruleId` tylko razem, bo karta bez reguły nic nie wyróżnia.
 */
export function extractFields(fm, body) {
  const out = { card: fm.card || null, ruleId: fm.rule_id || null, file: fm.affected_file || null };
  if (out.ruleId || out.file) return out;
  const text = occurrenceTexts(body).join(' ');
  const cards = [...new Set([...text.matchAll(CARD_RE)].map((m) => m[1]))].filter((c) => !NOT_CARDS.has(c));
  const rules = [...new Set(text.match(RULE_RE) || [])];
  if (cards.length === 1 && rules.length === 1) return { card: cards[0], ruleId: rules[0], file: null };
  const paths = [...new Set((text.match(PATH_RE) || []).map(normalizeFile))];
  if (paths.length === 1 && cards.length === 0) return { card: null, ruleId: null, file: paths[0] };
  return out;
}

function parseRecord(dir, file) {
  const raw = readFileSync(join(dir, file), 'utf8');
  const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  if (!m) return null;
  let fm;
  try { fm = YAML.parse(m[1]) || {}; } catch { return null; }
  return { file, id: fm.id || file.replace(/\.md$/, ''), fm, body: m[2] };
}

/** Id `DEV-…` cytowane poza skrzynką: docs/, scripts/, tests/, commands/, agents/, blocks/, templates/, rules/. */
export function referencedIds(repoRoot = REPO_ROOT) {
  const ids = new Set();
  const skip = new Set(['node_modules', '.git', '_inbox']);
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      if (skip.has(name)) continue;
      const p = join(dir, name);
      const st = statSync(p);
      if (st.isDirectory()) walk(p);
      else if (/\.(md|mjs|js|json|ya?ml|sh)$/.test(name) && st.size < 4_000_000) {
        for (const x of readFileSync(p, 'utf8').match(/DEV-[A-Za-z0-9_.-]+/g) || []) ids.add(x.replace(/[.,;:]+$/, ''));
      }
    }
  };
  for (const d of ['docs', 'scripts', 'tests', 'commands', 'agents', 'blocks', 'templates', 'rules', 'skills', 'hooks']) {
    const p = join(repoRoot, d);
    if (existsSync(p)) walk(p);
  }
  return ids;
}

const asDate = (v) => (v instanceof Date ? v.toISOString().slice(0, 10) : String(v ?? ''));

/** Statystyka udziału zgłoszeń jednorazowych (occurrences ≤ 1) — ta sama miara przed i po migracji. */
export function oneOffStats(rows) {
  const total = rows.length;
  const once = rows.filter((r) => !(Number(r.occurrences) > 1)).length;
  return { total, once, onceShare: total ? Math.round((once / total) * 1000) / 10 : 0 };
}

/**
 * Plan migracji: [{ signatureId, members: [rekord…], fields, reason }] oraz pominięcia z powodem.
 * Nie zapisuje niczego.
 */
export function planMigration({ dir, referenced = new Set() }) {
  const records = readdirSync(dir).filter((f) => f.endsWith('.md') && f !== 'README.md').sort().map((f) => parseRecord(dir, f)).filter(Boolean);
  const skipped = { notProposed: 0, claim: 0, referenced: 0, noFields: 0 };
  const groups = new Map();
  for (const r of records) {
    if (r.fm.status !== 'proposed') { skipped.notProposed++; continue; }
    if (r.fm.claim) { skipped.claim++; continue; }
    if (referenced.has(r.id)) { skipped.referenced++; continue; }
    if (r.fm.rule_ref) { skipped.noFields++; continue; } // reguła silnika wygrywa w sygnaturze: id zostaje dawne
    const fields = extractFields(r.fm, r.body);
    const sig = fieldSignature({ category: r.fm.category, card: fields.card, ruleId: fields.ruleId, file: fields.file });
    if (!sig) { skipped.noFields++; continue; }
    const id = `DEV-${sig}`;
    (groups.get(id) || groups.set(id, { signatureId: id, members: [], fields }).get(id)).members.push(r);
  }
  const plan = [];
  const collisions = [];
  for (const g of groups.values()) {
    const target = records.find((r) => r.id === g.signatureId);
    if (target && !g.members.includes(target)) { collisions.push({ id: g.signatureId, members: g.members.map((m) => m.id), status: target.fm.status }); continue; }
    if (g.members.length === 1 && g.members[0].id === g.signatureId) continue; // już pod właściwym id
    plan.push({ ...g, kind: g.members.length > 1 ? 'merge' : 'rename' });
  }
  return { plan, skipped, collisions, records };
}

/** Rekord docelowy po scaleniu/zmianie nazwy: { id, fm, body }. Czysta funkcja (nic nie mutuje). */
export function mergedRecord(group) {
  const members = [...group.members].sort((a, b) => asDate(a.fm.first_seen).localeCompare(asDate(b.fm.first_seen)) || a.id.localeCompare(b.id));
  const first = members[0];
  const lines = members.flatMap((m) => (String(m.body).split(/^## Occurrences\s*$/m)[1] || '').split('\n').filter((l) => l.startsWith('- ')));
  lines.sort((a, b) => b.slice(2, 12).localeCompare(a.slice(2, 12)));
  const union = (key) => Array.from(new Set(members.flatMap((m) => (Array.isArray(m.fm[key]) ? m.fm[key] : []))));
  const dates = (key) => members.map((m) => asDate(m.fm[key])).filter(Boolean).sort();
  const fm = {
    ...first.fm,
    id: group.signatureId,
    sources: union('sources').length ? union('sources') : first.fm.sources,
    ...(group.fields.card ? { card: group.fields.card } : {}),
    ...(group.fields.ruleId ? { rule_id: group.fields.ruleId } : {}),
    ...(group.fields.file ? { affected_file: group.fields.file } : {}),
    first_seen: dates('first_seen')[0] || first.fm.first_seen,
    last_seen: dates('last_seen').at(-1) || first.fm.last_seen,
    occurrences: members.reduce((s, m) => s + (Number(m.fm.occurrences) || 0), 0),
    projects: union('projects'),
    previous_ids: members.map((m) => m.id),
  };
  const body = `# ${group.signatureId}\n\n## Occurrences\n\n${lines.join('\n')}\n`;
  return { id: group.signatureId, fm, body };
}

export const serializeRecord = ({ fm, body }) => `---\n${YAML.stringify(fm).trimEnd()}\n---\n\n${body.replace(/^\n+/, '')}`;
