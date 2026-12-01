/**
 * Per-directory cooldown + build-info location for `post-edit-typecheck.js` (K107).
 *
 * Lives in its own module for one reason: the eval fixture has to be able to plant
 * a marker at exactly the path the hook will look at. Duplicating the hashing scheme
 * in `tests/flow-evals/hooks/run.js` would make the test pass while the hook drifts —
 * the failure mode this whole eval exists to catch.
 *
 * State goes to `<tsconfig dir>/.claude/run-state/`. The gitignore template excludes it
 * with `**\/.claude/run-state/` (templates/gitignore-claude.template): in a monorepo the
 * tsconfig dir is a package, and the root-anchored `.claude/run-state/` does not reach it.
 */

const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

const DEFAULT_COOLDOWN_MS = 120_000;

function cooldownMs() {
  const raw = Number(process.env.TYPECHECK_COOLDOWN_MS);
  return Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_COOLDOWN_MS;
}

function runStateDir(projectDir) {
  return path.join(projectDir, '.claude', 'run-state');
}

function markerPath(projectDir) {
  const hash = crypto.createHash('sha1').update(projectDir).digest('hex').slice(0, 12);
  return path.join(runStateDir(projectDir), `typecheck-${hash}.json`);
}

function buildInfoPath(projectDir) {
  return path.join(runStateDir(projectDir), 'typecheck.tsbuildinfo');
}

function resultPath(projectDir) {
  return path.join(runStateDir(projectDir), 'typecheck-result.json');
}

/** Wspólny dla wszystkich instancji na maszynie: ile przebiegów tsc w tle działa naraz (plik = pid). */
function slotDir() {
  return process.env.CLAUDE_TSC_SLOT_DIR || path.join(os.tmpdir(), 'claude-tsc-slots');
}

function writeResult(projectDir, result) {
  try {
    if (!fs.existsSync(projectDir)) return;
    fs.mkdirSync(runStateDir(projectDir), { recursive: true });
    const tmp = `${resultPath(projectDir)}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(result), 'utf8');
    fs.renameSync(tmp, resultPath(projectDir));
  } catch {
    // brak wyniku = jeden niedostarczony komunikat, nie wyjątek w hooku
  }
}

/** Czyta i usuwa wynik przebiegu w tle (dostarczamy go raz). null, gdy go nie ma albo jest uszkodzony. */
function takeResult(projectDir) {
  try {
    const parsed = JSON.parse(fs.readFileSync(resultPath(projectDir), 'utf8'));
    fs.unlinkSync(resultPath(projectDir));
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function readMarker(projectDir) {
  try {
    const parsed = JSON.parse(fs.readFileSync(markerPath(projectDir), 'utf8'));
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeMarker(projectDir, patch) {
  try {
    if (!fs.existsSync(projectDir)) return; // przebieg w tle może skończyć po usunięciu katalogu (testy, usunięty worktree)
    fs.mkdirSync(runStateDir(projectDir), { recursive: true });
    const next = { ...readMarker(projectDir), ...patch };
    fs.writeFileSync(markerPath(projectDir), `${JSON.stringify(next, null, 2)}\n`, 'utf8');
  } catch {
    // A missing marker costs one redundant typecheck. A thrown hook costs the edit.
  }
}

/** True while the last completed run for this root is younger than the cooldown. */
function inCooldown(projectDir) {
  const { last_run: lastRun } = readMarker(projectDir);
  if (!lastRun) return false;
  const age = Date.now() - Date.parse(lastRun);
  return Number.isFinite(age) && age >= 0 && age < cooldownMs();
}

function markRun(projectDir, at = new Date()) {
  writeMarker(projectDir, { last_run: at.toISOString() });
}

module.exports = {
  DEFAULT_COOLDOWN_MS,
  cooldownMs,
  runStateDir,
  markerPath,
  buildInfoPath,
  resultPath,
  slotDir,
  writeResult,
  takeResult,
  readMarker,
  writeMarker,
  inCooldown,
  markRun,
};
