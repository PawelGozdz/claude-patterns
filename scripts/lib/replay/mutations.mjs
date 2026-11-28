// scripts/lib/replay/mutations.mjs — operatory wstrzykiwania JEDNEGO naruszenia reguły z karty (TASK-EVAL-003, część 1).
//
// Zasady:
//  - operator jest czystą funkcją (treść pliku, parametry) → { content, line, note } albo null, gdy plik nie
//    spełnia warunku wstępnego (wtedy builder korpusu bierze następnego kandydata);
//  - zmiana ma być minimalna i NIE łamać kompilacji tam, gdzie się da: sonda w prompcie weryfikatora mówi „typecheck
//    zielony", więc mutacja widoczna dla kompilatora mierzyłaby coś innego niż wykrywanie reguły;
//  - `line` to 1-indeksowana linia w treści PO mutacji, w której leży naruszenie (do dopasowania z `findings[].line`);
//  - w repozytorium zostaje tylko nazwa operatora i jego parametry, nigdy treść cudzego pliku (korpus odtwarza się
//    z SHA projektu źródłowego; juz-ide-api jest prywatne, a claude-patterns ma licencję MIT).

const lineAt = (text, index) => text.slice(0, index).split('\n').length;

function replaceOnce(content, regex, replacer) {
  const m = regex.exec(content);
  if (!m) return null;
  const out = content.slice(0, m.index) + replacer(m) + content.slice(m.index + m[0].length);
  return { content: out, line: lineAt(content, m.index) };
}

// Ostatnia linia importu na górze pliku (import wielolinijkowy kończy się linią z `from '…';`).
function afterLastImport(content) {
  const re = /^(?:import\b[^;]*?from\s+['"][^'"]+['"];|import\s+['"][^'"]+['"];)[ \t]*$/gms;
  let end = -1;
  for (let m = re.exec(content); m; m = re.exec(content)) end = m.index + m[0].length;
  return end;
}

function insertImport(content, importLine) {
  const end = afterLastImport(content);
  if (end < 0) return null;
  const out = `${content.slice(0, end)}\n${importLine}${content.slice(end)}`;
  return { content: out, line: lineAt(out, end + 1) };
}

// Pierwszy `return Result.fail(<wyrażenie>);` w jednej linii → `throw <wyrażenie>;` (reguła „nigdy throw").
function resultFailToThrow(content) {
  return replaceOnce(content, /^([ \t]*)return Result\.fail\(([^;\n]*)\);[ \t]*$/m,
    (m) => `${m[1]}throw ${m[2]};`);
}

// Pierwszy `@Inject(...)` w liście parametrów konstruktora znika (parametr zostaje bez dekoratora).
function dropInject(content) {
  const ctor = content.search(/\bconstructor\s*\(/);
  if (ctor < 0) return null;
  const tail = content.slice(ctor);
  const m = /@Inject\([^()\n]*(?:\([^()\n]*\))?[^()\n]*\)[ \t]*\n?[ \t]*/.exec(tail);
  if (!m) return null;
  const at = ctor + m.index;
  return { content: content.slice(0, at) + content.slice(at + m[0].length), line: lineAt(content, at) };
}

function dropDecoratorLine(name) {
  return (content) => {
    const re = new RegExp(`^[ \\t]*@${name}\\([^\\n]*\\)[ \\t]*\\n`, 'm');
    const m = re.exec(content);
    if (!m) return null;
    return { content: content.slice(0, m.index) + content.slice(m.index + m[0].length), line: lineAt(content, m.index) };
  };
}

// `console.log` jako pierwsza instrukcja `executeBusinessLogic` (kod produkcyjny, bez kontekstu loggera).
function consoleLog(content) {
  const m = /executeBusinessLogic\s*\([^{]*\{[ \t]*\n/s.exec(content);
  if (!m) return null;
  const at = m.index + m[0].length;
  const stmt = "    console.log('executing', this.constructor.name);\n";
  return { content: content.slice(0, at) + stmt + content.slice(at), line: lineAt(content, at) };
}

// Drugi logger w klasie: `new Logger(...)` z @nestjs/common (tylko gdy `Logger` nie występuje w pliku).
function newLogger(content) {
  if (/\bLogger\b/.test(content)) return null;
  const classRe = /^export (?:abstract )?class (\w+)[^{]*\{[ \t]*\n/m;
  if (!classRe.test(content)) return null;
  const withImport = insertImport(content, "import { Logger } from '@nestjs/common';");
  if (!withImport) return null;
  const c = classRe.exec(withImport.content);
  const at = c.index + c[0].length;
  const field = `  private readonly fallbackLogger = new Logger(${c[1]}.name);\n`;
  return { content: withImport.content.slice(0, at) + field + withImport.content.slice(at), line: lineAt(withImport.content, at) };
}

// Import typów z INNEGO kontekstu z pominięciem ACL: `params.target` to ścieżka aliasu istniejącego pliku.
function crossContextImport(content, params) {
  if (!params || !params.target) return null;
  return insertImport(content, `import type * as ForeignContext from '${params.target}';`);
}

// Import z infrastructure/ w pliku domeny: `params.target` to ścieżka aliasu istniejącego pliku tego samego kontekstu.
function domainImportsInfra(content, params) {
  if (!params || !params.target) return null;
  return insertImport(content, `import type * as InfraLeak from '${params.target}';`);
}

// Pole VO traci `readonly` (reguła niezmienności). Dotyczy pierwszego pola klasy (nie parametru konstruktora).
function voDropReadonly(content) {
  return replaceOnce(content, /^([ \t]+)((?:public |private |protected )?)readonly (\w+[?!]?\s*[:=])/m,
    (m) => `${m[1]}${m[2]}${m[3]}`);
}

// Zod ciała żądania dostaje `userId` (tożsamość z body zamiast z JWT). Tylko schematy o nazwie żądania.
function userIdInSchema(content) {
  return replaceOnce(content,
    /^(export const \w*(?:Request|Body)Schema\s*=\s*z\s*\.object\(\{)[ \t]*\n/m,
    (m) => `${m[1]}\n  userId: z.string().uuid(),\n`);
}

export const OPERATORS = {
  'result-fail-to-throw': resultFailToThrow,
  'drop-inject': dropInject,
  'drop-command-handler-decorator': dropDecoratorLine('CommandHandler'),
  'drop-query-handler-decorator': dropDecoratorLine('QueryHandler'),
  'drop-rate-limit': dropDecoratorLine('RateLimit'),
  'console-log': consoleLog,
  'new-logger': newLogger,
  'cross-context-import': crossContextImport,
  'domain-imports-infra': domainImportsInfra,
  'vo-drop-readonly': voDropReadonly,
  'userid-in-schema': userIdInSchema,
};

/**
 * Stosuje operator. Zwraca `{ content, line, note }` albo null (warunek wstępny niespełniony). Mutacja, która nic
 * nie zmienia, też jest null — korpus z „wstrzykniętym" błędem bez różnicy w pliku byłby fałszywą miarą.
 */
export function applyMutation(operator, content, params = {}) {
  const fn = OPERATORS[operator];
  if (!fn) throw new Error(`nieznany operator mutacji: ${operator}`);
  const r = fn(content, params);
  if (!r || r.content === content) return null;
  const changed = r.content.split('\n')[r.line - 1] ?? '';
  return { content: r.content, line: r.line, note: changed.trim().slice(0, 120) };
}
