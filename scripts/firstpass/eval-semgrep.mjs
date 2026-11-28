#!/usr/bin/env node
// scripts/firstpass/eval-semgrep.mjs — gotowe zestawy Semgrepa (p/typescript, p/nodejs) na korpusie wstrzykniętych błędów (TASK-ORC-FIRSTPASS-001).
//
// Odtwarza pliki po mutacji do katalogu tymczasowego (po jednym podkatalogu na przypadek), skanuje je raz i liczy trafienia
// per przypadek. Pytanie: czy ogólne reguły bezpieczeństwa dla Node/TypeScript łapią cokolwiek z reguł DDD z kart.
// Telemetria wyłączona (--metrics=off); reguły pobierane z rejestru po nazwie zestawu, kod nie opuszcza maszyny.
//
// Użycie: node scripts/firstpass/eval-semgrep.mjs --source /opt/projects/_replay/firstpass-api --semgrep <ścieżka> [--out wynik.json]
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gitShow, loadManifest, materializeCase } from '../lib/replay/corpus.mjs';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const source = resolve(opt('--source', '/opt/projects/_replay/firstpass-api'));
const semgrep = opt('--semgrep', 'semgrep');
const out = opt('--out', null);
const CONFIGS = ['p/typescript', 'p/nodejs'];

const manifest = loadManifest(join(REPO, 'tests/replay/seeded-bugs.manifest.json'));
const sha = manifest.source.sha;

function scanTree(dir) {
  const t0 = Date.now();
  const r = spawnSync(semgrep, ['scan', ...CONFIGS.flatMap((c) => ['--config', c]), '--metrics=off', '--disable-version-check', '--json', '--quiet', dir],
    { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, env: { ...process.env, EIO_BACKEND: 'posix' } });
  const j = JSON.parse(r.stdout);
  return { ms: Date.now() - t0, results: j.results, errors: j.errors.length, scanned: j.paths.scanned.length };
}

const work = mkdtempSync(join(tmpdir(), 'firstpass-semgrep-'));
let mutated; let base;
try {
  for (const side of ['base', 'mut']) {
    for (const def of manifest.cases) {
      const m = materializeCase(def, (f) => gitShow(source, sha, f));
      const p = join(work, side, def.id, def.file);
      mkdirSync(dirname(p), { recursive: true });
      writeFileSync(p, side === 'base' ? m.base : m.content);
    }
  }
  mutated = scanTree(join(work, 'mut'));
  base = scanTree(join(work, 'base'));
} finally {
  rmSync(work, { recursive: true, force: true });
}

const perCase = (res) => {
  const by = {};
  for (const r of res.results) { const id = r.path.split('/').find((s) => /^SB-/.test(s)); (by[id] ||= []).push(r.check_id.split('.').pop()); }
  return by;
};
const injectedIds = manifest.cases.filter((c) => c.injected).map((c) => c.id);
const mutHits = perCase(mutated); const baseHits = perCase(base);
const result = {
  schema: 'firstpass-semgrep/v1', sourceSha: sha, configs: CONFIGS,
  mutated: { scanned: mutated.scanned, hits: mutated.results.length, errors: mutated.errors, ms: mutated.ms },
  base: { scanned: base.scanned, hits: base.results.length, errors: base.errors, ms: base.ms },
  injectedCaught: injectedIds.filter((id) => (mutHits[id] || []).length > (baseHits[id] || []).length).length,
  injectedTotal: injectedIds.length,
  hitsOnMutated: mutHits, hitsOnBase: baseHits,
};
const text = `${JSON.stringify(result, null, 2)}\n`;
if (out) writeFileSync(resolve(out), text); else process.stdout.write(text);
