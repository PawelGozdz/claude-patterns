/**
 * session-task-ref.js — którego zadania dotyczy sesja interaktywna (TASK-OBS-020).
 *
 * Zdarzenia `session` (hook session-usage-log) niosły koszt, ale nie wiedziały, czego dotyczy, więc 39% rachunku
 * nie dało się przypisać do zadania. Źródła, w kolejności:
 *   1. nazwa gałęzi w `cwd` (feature/TASK-OBS-020, feature/TASK-COST-CONTEXT-001-k6 → TASK-COST-CONTEXT-001),
 *   2. otwarty, świeży przebieg ze stanu telemetrii (hooks/lib/telemetry-sessions.js) w projekcie zawierającym `cwd`.
 * Nie da się ustalić = null (pole zdarzenia pomijane, nigdy zgadywane).
 *
 * Gałąź czytamy z plików (.git/HEAD, także worktree z plikiem `.git` → `gitdir:`), bez uruchamiania gita:
 * hook ma twardy limit czasu i biegnie po każdej turze.
 *
 * CJS, bo konsumuje go hook. Nic tu nie rzuca.
 */

const fs = require('fs');
const path = require('path');

// Identyfikator zadania: prefiks (TASK|TS), segmenty literowo-cyfrowe, trzycyfrowy numer. Sufiks po numerze
// (`-k6`, `-wip`) jest odrzucany, bo to nazwa gałęzi, nie część identyfikatora.
const TASK_ID = /(?:^|[/_-])((?:TASK|TS)(?:-[A-Za-z0-9]+)+?-\d{3})(?![0-9])/i;
const SAFE_REF = /^[A-Za-z0-9._-]{1,80}$/;

function taskRefFromBranch(branch) {
  const m = TASK_ID.exec(String(branch || ''));
  if (!m) return null;
  const id = m[1].toUpperCase();
  return SAFE_REF.test(id) ? id : null;
}

// Szuka `.git` od `cwd` w górę. Zwraca ścieżkę katalogu z plikiem HEAD albo null.
function findGitDir(cwd) {
  let dir = path.resolve(String(cwd || ''));
  for (let i = 0; i < 40; i++) {
    const dot = path.join(dir, '.git');
    try {
      const st = fs.statSync(dot);
      if (st.isDirectory()) return dot;
      if (st.isFile()) {
        const m = /^gitdir:\s*(.+)\s*$/m.exec(fs.readFileSync(dot, 'utf8'));
        if (m) return path.resolve(dir, m[1].trim());
        return null;
      }
    } catch { /* brak .git na tym poziomie */ }
    const up = path.dirname(dir);
    if (up === dir) return null;
    dir = up;
  }
  return null;
}

function currentBranch(cwd) {
  const gitDir = findGitDir(cwd);
  if (!gitDir) return null;
  try {
    const head = fs.readFileSync(path.join(gitDir, 'HEAD'), 'utf8').trim();
    const m = /^ref:\s*refs\/heads\/(.+)$/.exec(head);
    return m ? m[1] : null; // odłączony HEAD (SHA) = brak gałęzi
  } catch { return null; }
}

function taskRefFromOpenRun(cwd, sessions) {
  try {
    const run = sessions.findOpenRun(cwd);
    return run && typeof run.taskRef === 'string' && SAFE_REF.test(run.taskRef) ? run.taskRef : null;
  } catch { return null; }
}

/** @returns {string|null} */
function sessionTaskRef(cwd, sessions = require('./telemetry-sessions')) {
  if (!cwd) return null;
  return taskRefFromBranch(currentBranch(cwd)) || taskRefFromOpenRun(cwd, sessions);
}

module.exports = { sessionTaskRef, taskRefFromBranch, currentBranch };
