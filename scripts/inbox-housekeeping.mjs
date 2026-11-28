#!/usr/bin/env node
// scripts/inbox-housekeeping.mjs — zamykanie i wygaszanie zgłoszeń skrzynki (TASK-FEEDBACK-LOOP-001).
//
// Dwie rzeczy, które do 2026-11-28 nie działały: skrzynka miała 0 rekordów `resolved` (nic nie zamykało zgłoszenia po
// poprawce), a jednorazowe `proposed` gniły bez końca.
//   1. `Fixes: DEV-<id>` w trailerze commita (historia bieżącej gałęzi repo) → `resolved` dla `proposed`/`promoted`,
//      z `resolved_at` = data commita i `resolved_by: commit <sha>`. Commit przetworzony raz nie działa drugi raz
//      (`fixed_by`), więc rekord otwarty ponownie po poprawce zostaje otwarty.
//   2. `proposed` z jednym wystąpieniem i bez ruchu przez 30 dni → `expired`. Nowe wystąpienie otwiera go ponownie.
//
// Użycie:
//   node scripts/inbox-housekeeping.mjs [--write] [--repo <katalog git>] [--inbox <katalog>] [--today RRRR-MM-DD]
//                                       [--expire-days N] [--no-fixes] [--no-expire]
// Bez --write tylko pokazuje plan (nic nie zapisuje). Skrypt niczego nie commituje ani nie staguje: zmianę statusu
// commituje człowiek. Z --write odtwarza też docs/tasks/_inbox/index.json. Exit: 0 = ok, 1 = błąd użycia.

import { writeFileSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { INBOX_DIR, INDEX_FILE, buildIndex, readInboxEntries, serializeIndex } from './lib/inbox.mjs';
import { EXPIRE_AFTER_DAYS, applyStatusChange, planExpiry, planFixes, readFixCommits } from './lib/inbox-claims.mjs';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function die(msg) {
  process.stderr.write(`✘ inbox-housekeeping: ${msg}\n`);
  process.exit(1);
}

function parseArgs(argv) {
  const o = { write: false, repo: REPO_ROOT, inbox: INBOX_DIR, today: null, expireDays: EXPIRE_AFTER_DAYS, fixes: true, expire: true };
  const value = (i, flag) => {
    if (argv[i + 1] === undefined || argv[i + 1].startsWith('--')) die(`${flag} wymaga wartości`);
    return argv[i + 1];
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--write') o.write = true;
    else if (a === '--no-fixes') o.fixes = false;
    else if (a === '--no-expire') o.expire = false;
    else if (a === '--repo') o.repo = resolve(value(i++, a));
    else if (a === '--inbox') o.inbox = resolve(value(i++, a));
    else if (a === '--today') o.today = value(i++, a);
    else if (a === '--expire-days') o.expireDays = Number(value(i++, a));
    else die(`nieznany przełącznik: ${a}`);
  }
  if (o.today && !/^\d{4}-\d{2}-\d{2}$/.test(o.today)) die('--today wymaga formatu RRRR-MM-DD');
  if (!Number.isInteger(o.expireDays) || o.expireDays < 1) die('--expire-days wymaga liczby całkowitej >= 1');
  return o;
}

function main() {
  const o = parseArgs(process.argv.slice(2));
  const today = o.today || new Date().toISOString().slice(0, 10);
  const rows = readInboxEntries(o.inbox);
  const done = [];

  if (o.fixes) {
    let commits = [];
    try {
      commits = readFixCommits(o.repo);
    } catch (e) {
      die(`git log w ${o.repo}: ${String(e.message).split('\n')[0]}`);
    }
    for (const p of planFixes(rows, commits)) done.push({ kind: 'fixes', ...p, note: `Fixes: w commicie ${p.commit}` });
  }
  if (o.expire) {
    const taken = new Set(done.map((d) => d.id));
    for (const p of planExpiry(rows, new Date(`${today}T12:00:00Z`), o.expireDays)) {
      if (!taken.has(p.id)) done.push({ kind: 'expire', ...p, note: `bez ruchu ${p.days} dni (próg ${o.expireDays})` });
    }
  }

  let written = 0;
  for (const d of done) {
    const line = `  ${d.kind === 'fixes' ? 'resolved' : 'expired '}  ${d.id}  (${d.status} → ${d.change.to}; ${d.note})`;
    if (!o.write) {
      console.log(line);
      continue;
    }
    const res = applyStatusChange({ file: d.file, status: d.status }, d.change, today, o.inbox);
    if (res.changed) written++;
    console.log(`${line}${res.changed ? '' : '  — pominięty: rekord bez pola status'}`);
  }
  if (!done.length) console.log('inbox-housekeeping: nic do zamknięcia ani wygaszenia.');
  else if (!o.write) console.log(`\nPlan: ${done.length} zmian. Zapis: dodaj --write (niczego nie commituje).`);
  else {
    writeFileSync(join(o.inbox, INDEX_FILE), serializeIndex(buildIndex(readInboxEntries(o.inbox))));
    console.log(`\nZapisano ${written} zmian statusu i odtworzono ${INDEX_FILE}. Do zacommitowania przez człowieka.`);
  }
}

main();
