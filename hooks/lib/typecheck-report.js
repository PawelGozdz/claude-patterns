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
const MAX_OTHER_ERRORS = 3;
const MAX_KEYS = 400;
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

function relPath(projectDir, file) {
  return path.relative(projectDir, path.resolve(projectDir, file)).split(path.sep).join('/');
}

/** Odcisk błędu bez numeru linii: przesunięcie kodu nie zamienia starego błędu w „nowy". */
function errorKey(projectDir, e) {
  return `${relPath(projectDir, e.file)}|${e.code}|${clip(e.message, 120)}`;
}

function keysOf(projectDir, errors) {
  return errors.slice(0, MAX_KEYS).map((e) => errorKey(projectDir, e));
}

/**
 * Błędy w INNYCH plikach niż edytowany, których nie było w poprzednim kompletnym przebiegu tsc tego korzenia.
 * To klasa, której hook nie widział: edycja konstruktora psuje spec albo wywołującego w pliku obok (TS2554 w
 * `moderation-adapter-errors.http-chain.spec.ts`, api-4 2026-11-30), a agent dostawał ciszę. Bez poprzedniego
 * przebiegu (`prevKeys` nie jest tablicą) nic nie zgłaszamy: nie da się odróżnić nowego błędu od starego długu.
 */
function newErrorsElsewhere(errors, projectDir, absFile, prevKeys) {
  if (!Array.isArray(prevKeys)) return [];
  const prev = new Set(prevKeys);
  return errors.filter((e) => path.resolve(projectDir, e.file) !== absFile && !prev.has(errorKey(projectDir, e)));
}

const fmt = (relFile, e) => `- ${relFile}:${e.line}:${e.col} ${e.code} ${clip(e.message, MAX_MESSAGE_CHARS)}`;

/** Komunikat dla modelu albo null, gdy nie ma czego zgłosić. `others` = wynik newErrorsElsewhere. */
function buildContext(fileErrors, relFile, others = [], projectDir = '.') {
  if (fileErrors.length === 0 && others.length === 0) return null;
  const parts = [];
  if (fileErrors.length) {
    const shown = fileErrors.slice(0, MAX_ERRORS);
    const lines = shown.map((e) => fmt(relFile, e));
    const rest = fileErrors.length - shown.length;
    if (rest > 0) lines.push(`… (+${rest} błędów, uruchom \`tsc --noEmit\` ręcznie)`);
    parts.push(`[Hook] typecheck: błędy typów w ${relFile} — popraw przed zakończeniem pracy:\n${lines.join('\n')}`);
  }
  if (others.length) {
    const shown = others.slice(0, MAX_OTHER_ERRORS);
    const lines = shown.map((e) => fmt(relPath(projectDir, e.file), e));
    const rest = others.length - shown.length;
    if (rest > 0) lines.push(`… (+${rest} kolejnych)`);
    parts.push(`[Hook] typecheck: NOWE błędy w innych plikach (po tej edycji; to zwykle wywołujący albo spec zmienionego kodu) — popraw je albo zgłoś jako poza zakresem:\n${lines.join('\n')}`);
  }
  return parts.join('\n');
}

/** tsc nie zdążył: brak wyniku NIE znaczy „bez błędów". */
function buildTimeoutContext(seconds) {
  return `[Hook] typecheck: tsc nie zakończył się w ${seconds} s (obciążenie maszyny albo duży projekt) — brak wyniku, to NIE znaczy „bez błędów". Przed zakończeniem pracy uruchom typecheck sam, najlepiej zawężony do pakietu/tsconfigu warstwy.`;
}

module.exports = {
  MAX_ERRORS, MAX_OTHER_ERRORS, MAX_MESSAGE_CHARS, parseTscErrors, errorsForFile, errorKey, keysOf,
  newErrorsElsewhere, buildContext, buildTimeoutContext,
};
