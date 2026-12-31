#!/usr/bin/env node
// Generuje konfigurację Antigravity CLI (`agy`) z konfiguracji Claude Code projektu (TASK-MULTI-AGENT-001).
// Źródłem pozostają pliki Claude. Pliki wynikowe są lokalne (.git/info/exclude).
//
//   node scripts/sync-agy-config.mjs <projekt> [--check | --remove]
//
// AGENTS.md ← CLAUDE.md; .agents/rules/ ← .claude/rules/ i ~/.claude/CLAUDE.md;
// .agents/skills/ ← .claude/skills/ jako kopie (agy nie ładuje dowiązanych skilli).

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const MANIFEST = '.agents/.generated.json';
const RULE_LIMIT = 24_000;
// agy ma na stałe reguły budżet 20 tys. tokenów; ponad nim zostawia same odnośniki, także dla AGENTS.md.
const ALWAYS_ON = new Set(['nestjs-ddd/README.md', 'common/coding-style.md', 'api-clients-context.md']);

const [projectArg, flag] = process.argv.slice(2);
if (!projectArg || (flag && !['--check', '--remove'].includes(flag))) {
  process.stderr.write('użycie: sync-agy-config.mjs <projekt> [--check | --remove]\n');
  process.exit(1);
}
const project = path.resolve(projectArg);
const at = (rel) => path.join(project, rel);
const sha = (buf) => createHash('sha256').update(buf).digest('hex').slice(0, 16);

/** Pliki pod katalogiem, z podążaniem za dowiązaniami. */
function walk(dir, prefix = '') {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).sort().flatMap((name) => {
    const full = path.join(dir, name);
    const rel = prefix ? `${prefix}/${name}` : name;
    if (!fs.existsSync(full)) return [];
    return fs.statSync(full).isDirectory() ? walk(full, rel) : [{ full, rel }];
  });
}

/** `paths:` z reguł Claude → `trigger: glob` / `always_on` w agy. */
function toAgyRule(text, onDemand = false) {
  const fm = text.match(/^---\n([\s\S]*?)\n---\n/);
  const body = fm ? text.slice(fm[0].length).replace(/^\n+/, '') : text;
  const block = fm && fm[1].match(/^paths:\n((?:[ \t]*-.*\n?)+)/m);
  if (!block && onDemand) {
    const title = (body.match(/^#\s+(.+)$/m)?.[1] ?? 'Reguła projektu').replace(/"/g, "'");
    return `---\ntrigger: model_decision\ndescription: "${title} — przeczytaj przed pracą, której dotyczy"\n---\n\n${body}`;
  }
  if (!block) return `---\ntrigger: always_on\n---\n\n${body}`;
  const globs = block[1].split('\n')
    .map((l) => l.replace(/^[ \t]*-[ \t]*/, '').replace(/^["']|["']$/g, '').trim())
    .filter(Boolean)
    .flatMap((g) => {
      const braces = g.match(/^(.*)\{([^}]+)\}(.*)$/);
      return braces ? braces[2].split(',').map((x) => braces[1] + x + braces[3]) : [g];
    })
    .map((g) => (g.startsWith('**/') ? g : `**/${g}`));
  return `---\ntrigger: glob\nglobs: "${globs.join(', ')}"\n---\n\n${body}`;
}

function plan() {
  const out = new Map();
  const claudeMd = at('CLAUDE.md');
  if (!fs.existsSync(claudeMd)) throw new Error('brak CLAUDE.md w projekcie');
  out.set('AGENTS.md', fs.readFileSync(claudeMd));
  const globalMd = path.join(os.homedir(), '.claude', 'CLAUDE.md');
  if (fs.existsSync(globalMd)) out.set('.agents/rules/global.md', Buffer.from(toAgyRule(fs.readFileSync(globalMd, 'utf8'))));
  for (const f of walk(at('.claude/rules'))) {
    if (!f.rel.endsWith('.md')) continue;
    out.set(`.agents/rules/${f.rel.replace(/\//g, '-')}`, Buffer.from(toAgyRule(fs.readFileSync(f.full, 'utf8'), !ALWAYS_ON.has(f.rel))));
  }
  for (const f of walk(at('.claude/skills'))) out.set(`.agents/skills/${f.rel}`, fs.readFileSync(f.full));
  return out;
}

const readManifest = () => (fs.existsSync(at(MANIFEST)) ? JSON.parse(fs.readFileSync(at(MANIFEST), 'utf8')) : { files: {} });

function removeGenerated(rels) {
  for (const rel of rels) {
    fs.rmSync(at(rel), { force: true });
    for (let dir = path.dirname(at(rel)); dir !== project && fs.existsSync(dir) && !fs.readdirSync(dir).length; dir = path.dirname(dir)) fs.rmdirSync(dir);
  }
}

function setExclude(present) {
  const rel = execFileSync('git', ['-C', project, 'rev-parse', '--git-path', 'info/exclude'], { encoding: 'utf8' }).trim();
  const file = path.resolve(project, rel);
  const current = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  const stripped = current.replace(/\n?# agy-config begin[\s\S]*?# agy-config end\n?/, '\n').replace(/\n+$/, '\n');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, present ? `${stripped}# agy-config begin\n/AGENTS.md\n/.agents/\n# agy-config end\n` : stripped);
}

// Blokady `.env` dla agy: działa tylko pełna ścieżka (wzorce `**` i `regex:` nie blokują, test 2026-12-30).
// Obejmują też `cat`. `--remove` ich nie zdejmuje.
const SETTINGS = path.join(os.homedir(), '.gemini', 'antigravity-cli', 'settings.json');
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'coverage']);
function envFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return SKIP_DIRS.has(e.name) ? [] : envFiles(full);
    const isEnv = e.name === '.env' || e.name.startsWith('.env.') || e.name.endsWith('.env');
    return isEnv && !/(example|sample|template)$/.test(e.name) ? [full] : [];
  });
}

/** Zwraca brakujące reguły; z `write` dopisuje je do ustawień agy (inne klucze bez zmian). */
function denyEnv(write) {
  if (!fs.existsSync(SETTINGS)) return [];
  const settings = JSON.parse(fs.readFileSync(SETTINGS, 'utf8'));
  const deny = settings.permissions?.deny ?? [];
  const missing = envFiles(project).flatMap((f) => [`read_file(${f})`, `write_file(${f})`]).filter((r) => !deny.includes(r));
  if (write && missing.length) {
    const next = { ...settings, permissions: { ...settings.permissions, deny: [...deny, ...missing] } };
    fs.writeFileSync(SETTINGS, JSON.stringify(next, null, 2) + '\n');
  }
  return missing;
}

const old = readManifest();

if (flag === '--remove') {
  removeGenerated([...Object.keys(old.files), MANIFEST]);
  setExclude(false);
  process.stdout.write(`usunięto ${Object.keys(old.files).length} plików\n`);
  process.exit(0);
}

const next = plan();
const tooBig = [...next].filter(([rel, b]) => (rel === 'AGENTS.md' || rel.startsWith('.agents/rules/')) && b.length > RULE_LIMIT);
const foreign = [...next.keys()].filter((rel) => fs.existsSync(at(rel)) && !old.files[rel]);
if (foreign.length) {
  process.stderr.write(`STOP: te pliki istnieją i nie pochodzą z generatora: ${foreign.slice(0, 5).join(', ')}\n`);
  process.exit(2);
}
const changed = [...next].filter(([rel, b]) => !fs.existsSync(at(rel)) || sha(fs.readFileSync(at(rel))) !== sha(b));
const stale = Object.keys(old.files).filter((rel) => !next.has(rel));
for (const [rel, b] of tooBig) process.stderr.write(`UWAGA: ${rel} ma ${b.length} B, agy obetnie powyżej ${RULE_LIMIT}\n`);

if (flag === '--check') {
  const open = denyEnv(false).length;
  const drift = changed.length || stale.length || open;
  process.stdout.write(drift ? `rozjazd: ${changed.length} do zapisu, ${stale.length} do usunięcia, ${open} brakujących blokad .env\n` : 'aktualne\n');
  process.exit(drift ? 1 : 0);
}

setExclude(true);
removeGenerated(stale);
for (const [rel, b] of changed) {
  fs.mkdirSync(path.dirname(at(rel)), { recursive: true });
  fs.writeFileSync(at(rel), b);
}
fs.mkdirSync(at('.agents'), { recursive: true });
fs.writeFileSync(at(MANIFEST), JSON.stringify({ files: Object.fromEntries([...next].map(([rel, b]) => [rel, sha(b)])) }, null, 2) + '\n');
const added = denyEnv(true);
process.stdout.write(`blokady .env dopisane: ${added.length}\n`);
process.stdout.write(`zapisano ${changed.length}, usunięto ${stale.length}, razem ${next.size} plików\n`);
