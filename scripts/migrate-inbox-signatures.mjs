#!/usr/bin/env node
// scripts/migrate-inbox-signatures.mjs — jednorazowa migracja sygnatur skrzynki (TASK-FEEDBACK-LOOP-001).
//
// Przelicza sygnatury rekordów `proposed` z pól odzyskanych z prozy i scala rekordy o tej samej sygnaturze
// (reguły i zakres: scripts/lib/inbox-migrate.mjs). Bez --write tylko pokazuje plan i liczby przed/po.
// Niczego nie commituje ani nie staguje; z --write odtwarza też index.json.
//
// `--write` wykonuje wyłącznie SCALENIA (≥ 2 rekordy o tej samej sygnaturze). Zmiana nazwy pojedynczego rekordu na
// sygnaturę z pól (`--rename`) jest osobną opcją: wydobycie pól z prozy bywa błędne, a rename bez scalenia niczego
// nie poprawia w liczbach (2026-11-28: 0 scaleń i 13 renamów na 526 rekordach, w tym kilka wyraźnie błędnych).
//
// Użycie: node scripts/migrate-inbox-signatures.mjs [--write] [--rename] [--inbox <katalog>] [--repo-root <katalog>] [--list]
// `--repo-root` wskazuje drzewo, w którym szukamy cytowań id `DEV-…` (domyślnie to repo); eval podaje pusty katalog.

import { writeFileSync, unlinkSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { INBOX_DIR, INDEX_FILE, buildIndex, readInboxEntries, serializeIndex } from './lib/inbox.mjs';
import { mergedRecord, oneOffStats, planMigration, referencedIds, serializeRecord } from './lib/inbox-migrate.mjs';

const args = process.argv.slice(2);
const write = args.includes('--write');
const list = args.includes('--list');
const rename = args.includes('--rename');
const optValue = (flag) => (args.indexOf(flag) !== -1 ? resolve(args[args.indexOf(flag) + 1] || '') : null);
const dir = optValue('--inbox') || INBOX_DIR;
const repoRoot = optValue('--repo-root') || undefined;
const values = new Set(['--inbox', '--repo-root'].filter((f) => args.includes(f)).map((f) => args[args.indexOf(f) + 1]));
for (const a of args) if (!['--write', '--list', '--rename', '--inbox', '--repo-root'].includes(a) && !values.has(a)) { process.stderr.write(`✘ migrate-inbox-signatures: nieznany przełącznik: ${a}\n`); process.exit(1); }

const before = oneOffStats(readInboxEntries(dir));
const { plan, skipped, collisions } = planMigration({ dir, referenced: referencedIds(repoRoot) });
const merges = plan.filter((g) => g.kind === 'merge');
const renames = plan.filter((g) => g.kind === 'rename');

console.log(`Przed: ${before.total} rekordów, jednorazowych ${before.once} (${before.onceShare}%).`);
console.log(`Plan: scalenia ${merges.length} (${merges.reduce((s, g) => s + g.members.length, 0)} rekordów → ${merges.length}), zmiany nazwy ${renames.length}${rename ? '' : ' (bez --rename nie zapisywane)'}.`);
console.log(`Pominięte: nie-proposed ${skipped.notProposed}, z claimem ${skipped.claim}, cytowane poza skrzynką ${skipped.referenced}, bez odzyskanych pól albo z regułą silnika ${skipped.noFields}, kolizje z istniejącym id ${collisions.length}.`);
if (list) {
  for (const g of plan) console.log(`  ${g.kind === 'merge' ? 'merge ' : 'rename'} ${g.signatureId}  ← ${g.members.map((m) => m.id).join(', ')}`);
  for (const c of collisions) console.log(`  kolizja ${c.id} (status ${c.status}) ← ${c.members.join(', ')}`);
}

if (!write) {
  console.log('\nBez zapisu. Dodaj --write, żeby zastosować (niczego nie commituje).');
  process.exit(0);
}
for (const g of rename ? plan : merges) {
  const rec = mergedRecord(g);
  writeFileSync(join(dir, `${rec.id}.md`), serializeRecord(rec));
  for (const m of g.members) if (m.id !== rec.id) unlinkSync(join(dir, m.file));
}
const rows = readInboxEntries(dir);
writeFileSync(join(dir, INDEX_FILE), serializeIndex(buildIndex(rows)));
const after = oneOffStats(rows);
console.log(`\nPo: ${after.total} rekordów, jednorazowych ${after.once} (${after.onceShare}%). Odtworzono ${INDEX_FILE}.`);
