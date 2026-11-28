/**
 * Parsowanie wyjścia `tsc --pretty false` i składanie krótkiego komunikatu dla modelu
 * (`post-edit-typecheck.js`, TASK-ORC-FIRSTPASS-001).
 *
 * Osobny moduł, bo hook ma jedną rolę: uruchomić tsc i oddać wynik. Format linii tsc i
 * limity rozmiaru da się przetestować bez uruchamiania kompilatora.
 *
 * Limity są twarde (MAX_ERRORS, MAX_MESSAGE_CHARS): komunikat idzie do kontekstu modelu
 * przy każdej edycji, która nie przeszła typecheck, więc jego rozmiar to koszt tokenów.
 */

const path = require('path');

const MAX_ERRORS = 5;
const MAX_MESSAGE_CHARS = 200;

// `src/a.ts(12,7): error TS2322: Type 'string' is not assignable to type 'number'.`
// Linie ciągu dalszego (wcięte) nie pasują i są pomijane: pierwsza linia niesie kod i sens błędu.
const TSC_LINE = /^(.+?)\((\d+),(\d+)\): error (TS\d+): (.*)$/;

function parseTscErrors(output) {
  const errors = [];
  for (const line of String(output || '').split(/\r?\n/)) {
    const m = TSC_LINE.exec(line);
    if (!m) continue;
    errors.push({ file: m[1], line: Number(m[2]), col: Number(m[3]), code: m[4], message: m[5].trim() });
  }
  return errors;
}

/** Błędy z danego pliku. Ścieżki tsc są względne do cwd (katalog tsconfig) — porównujemy rozwiązane, nie nazwy. */
function errorsForFile(errors, projectDir, absFile) {
  return errors.filter((e) => path.resolve(projectDir, e.file) === absFile);
}

function clip(text, max) {
  return text.length <= max ? text : `${text.slice(0, max - 1)}…`;
}

/** Komunikat dla modelu albo null, gdy w pliku nie ma błędów. */
function buildContext(fileErrors, relFile) {
  if (fileErrors.length === 0) return null;
  const shown = fileErrors.slice(0, MAX_ERRORS);
  const lines = shown.map((e) => `- ${relFile}:${e.line}:${e.col} ${e.code} ${clip(e.message, MAX_MESSAGE_CHARS)}`);
  const rest = fileErrors.length - shown.length;
  if (rest > 0) lines.push(`… (+${rest} błędów, uruchom \`tsc --noEmit\` ręcznie)`);
  return `[Hook] typecheck: błędy typów w ${relFile} — popraw przed zakończeniem pracy:\n${lines.join('\n')}`;
}

module.exports = { MAX_ERRORS, MAX_MESSAGE_CHARS, parseTscErrors, errorsForFile, buildContext };
