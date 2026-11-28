// scripts/lib/inbox-claims.mjs — claimy ze skrzynki i rule-history oraz zmiana statusu rekordu po werdykcie
// (TASK-OBS-017, ADR 0015 D6).
//
// Czytanie: rekord skrzynki z polem `claim` (obiekt YAML) i wpisy rule-history z linią `**Claim:**`.
// Zapis: wyłącznie linie `status:` i towarzyszące pola daty. Rekordy bywają edytowane ręcznie w triage
// (bloki `>` w `resolution:`), więc NIE przepisujemy frontmattera przez YAML.stringify — zmieniamy tekst.
// Skrypt nigdy nie commituje ani nie staguje: zmianę statusu commituje człowiek.
//
// TASK-FEEDBACK-LOOP-001 dokłada dwie drogi zmiany statusu poza claimem:
//   - `Fixes: DEV-…` w commicie (trailer) → `resolved` (proposed|promoted), z `resolved_by: commit <sha>`;
//   - jednorazowe `proposed` bez ruchu przez 30 dni → `expired` (skrzynka nie ma gnić po cichu, a rekord
//     z jednym wystąpieniem nie jest sygnałem, tylko szumem; nowe wystąpienie go otwiera ponownie).

import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { INBOX_DIR, readInboxEntries } from './inbox.mjs';
import { normalizeClaim, parseRuleHistory, validateClaim } from './telemetry-claims.mjs';

/** [{ source: 'inbox'|'rule-history', id, file, status, claim, errors }]; rekord z błędnym claimem trafia z `errors`. */
export function collectClaims({ inboxDir = INBOX_DIR, historyText = '' } = {}) {
  const out = [];
  for (const row of readInboxEntries(inboxDir)) {
    if (!row.claim) continue;
    const errors = validateClaim(row.claim);
    out.push({
      source: 'inbox', id: row.id || row.file.replace(/\.md$/, ''), file: row.file, status: row.status || null,
      claim: errors.length ? row.claim : normalizeClaim(row.claim), errors,
    });
  }
  for (const r of parseRuleHistory(historyText)) {
    if (r.claim) out.push({ source: 'rule-history', id: r.id, file: null, status: null, claim: r.claim, errors: r.claimErrors });
  }
  return out;
}

/**
 * Jaką zmianę statusu uzasadnia werdykt. Tylko rekordy skrzynki z poprawnym claimem i tylko gdy werdykt jest
 * zaufany (`result.trusted`: w oknie „po" dość przebiegów szło pod claimowanym haszem):
 *   confirmed + promoted            → resolved
 *   regressed + promoted|resolved   → proposed (reopen jak w report-deviation)
 */
export function statusChangeFor(entry, result) {
  if (entry.source !== 'inbox' || entry.errors.length || !result.trusted) return null;
  if (result.verdict === 'confirmed' && entry.status === 'promoted') return { to: 'resolved' };
  if (result.verdict === 'regressed' && (entry.status === 'promoted' || entry.status === 'resolved')) return { to: 'proposed', reopen: true };
  return null;
}

const OWN_FIELDS = /^(resolved_at|resolved_by|expired_at|reopened_at|reopened_from_status):.*\r?\n?/gm;

/** Zapisuje zmianę statusu w pliku rekordu. Zwraca { changed, from, to }. `change.fields` zastępuje domyślne pola daty. */
export function applyStatusChange(entry, change, today, inboxDir = INBOX_DIR) {
  const file = join(inboxDir, entry.file);
  const raw = readFileSync(file, 'utf8');
  const m = raw.match(/^(---\r?\n)([\s\S]*?)(\r?\n---)/);
  if (!m || !/^status:/m.test(m[2])) return { changed: false, from: entry.status, to: entry.status };
  const from = (m[2].match(/^status:\s*(\S+)/m) || [])[1];
  let extra;
  if (change.fields) extra = Object.entries(change.fields).map(([k, v]) => `${k}: ${v}`);
  else if (change.reopen) extra = [`reopened_at: ${today}`, `reopened_from_status: ${from}`];
  else extra = [`resolved_at: ${today}`, 'resolved_by: telemetry-report'];
  let head = m[2].replace(OWN_FIELDS, '');
  if (change.fields && change.fields.fixed_by) head = head.replace(/^fixed_by:.*\r?\n?/m, '');
  head = head.replace(/^status:.*$/m, ['status: ' + change.to, ...extra].join('\n'));
  writeFileSync(file, raw.replace(m[0], `${m[1]}${head}${m[3]}`));
  return { changed: true, from, to: change.to };
}

// ── Fixes: DEV-… w commicie ─────────────────────────────────────────────────────
const FIXES_LINE = /^\s*Fixes:\s*(.+)$/gim;
const DEV_ID = /DEV-[A-Za-z0-9_.-]+/g;

/**
 * Wyjście `git log --format=%H%x1f%cs%x1f%B%x1e` → [{ sha, date, ids }] tylko dla commitów z trailerem `Fixes: DEV-…`
 * (kilka id w jednej linii albo w kilku liniach). Id bez prefiksu `DEV-` nie jest trailerem skrzynki.
 */
export function parseFixesTrailers(logText) {
  const out = [];
  for (const rec of String(logText).split('\x1e')) {
    const [sha, date, ...rest] = rec.replace(/^\s+/, '').split('\x1f');
    if (!sha || !date) continue;
    const ids = new Set();
    for (const line of rest.join('\x1f').matchAll(FIXES_LINE)) for (const id of line[1].match(DEV_ID) || []) ids.add(id.replace(/[.,;]+$/, ''));
    if (ids.size) out.push({ sha: sha.trim(), date: date.trim(), ids: [...ids] });
  }
  return out;
}

/** Commity z trailerem `Fixes:` z historii bieżącej gałęzi repo (`git log --grep`, więc nie czytamy całej historii). */
export function readFixCommits(repoDir) {
  const log = execFileSync('git', ['log', '-i', '-E', '--grep=^Fixes:[[:space:]]*DEV-', '--format=%H%x1f%cs%x1f%B%x1e'], {
    cwd: repoDir, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024,
  });
  return parseFixesTrailers(log);
}

const asFixedBy = (v) => (Array.isArray(v) ? v.map(String) : typeof v === 'string' && v ? [v] : []);

/**
 * Zmiana uzasadniona commitem z `Fixes:`. Tylko `proposed` i `promoted`: `dismissed` to decyzja człowieka (commit jej nie
 * unieważnia), a `resolved`/`expired` są już zamknięte. Commit przetworzony wcześniej (`fixed_by`) nie działa drugi raz,
 * więc rekord otwarty ponownie po poprawce nie wraca do `resolved` przy kolejnym przebiegu.
 */
export function statusChangeForFix(entry, commit) {
  if (entry.status !== 'proposed' && entry.status !== 'promoted') return null;
  const done = asFixedBy(entry.fixed_by);
  if (done.some((sha) => commit.sha.startsWith(sha) || sha.startsWith(commit.sha))) return null;
  const short = commit.sha.slice(0, 7);
  return { to: 'resolved', fields: { resolved_at: commit.date, resolved_by: `commit ${short}`, fixed_by: `[${[...done, short].join(', ')}]` } };
}

/** Rekordy skrzynki z `Fixes:` → [{ id, file, status, commit, change }] (jedna zmiana na rekord: najnowszy commit). */
export function planFixes(rows, commits) {
  const byId = new Map(rows.map((r) => [r.id || String(r.file).replace(/\.md$/, ''), r]));
  const plan = new Map();
  for (const c of [...commits].sort((a, b) => a.date.localeCompare(b.date))) {
    for (const id of c.ids) {
      const row = byId.get(id);
      if (!row || plan.has(id)) continue;
      const change = statusChangeForFix(row, c);
      if (change) plan.set(id, { id, file: row.file, status: row.status, commit: c.sha.slice(0, 7), change });
    }
  }
  return [...plan.values()];
}

// ── wygaszanie jednorazowych ────────────────────────────────────────────────────
export const EXPIRE_AFTER_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;
const asMs = (v) => {
  if (v === undefined || v === null) return null;
  const t = v instanceof Date ? v.getTime() : Date.parse(String(v));
  return Number.isFinite(t) ? t : null;
};

/** `proposed` z jednym wystąpieniem i bez ruchu dłużej niż `days` (ruch = najnowsze z last_seen, reopened_at, first_seen). */
export function planExpiry(rows, now = new Date(), days = EXPIRE_AFTER_DAYS) {
  const out = [];
  for (const r of rows) {
    if (r.status !== 'proposed' || !(Number(r.occurrences) <= 1)) continue;
    const moves = [r.last_seen, r.reopened_at, r.first_seen].map(asMs).filter((t) => t !== null);
    if (!moves.length) continue;
    const age = Math.floor((now.getTime() - Math.max(...moves)) / DAY_MS);
    if (age > days) {
      const today = now.toISOString().slice(0, 10);
      out.push({ id: r.id || String(r.file).replace(/\.md$/, ''), file: r.file, status: r.status, days: age, change: { to: 'expired', fields: { expired_at: today } } });
    }
  }
  return out.sort((a, b) => b.days - a.days || a.id.localeCompare(b.id));
}
