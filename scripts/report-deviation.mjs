#!/usr/bin/env node
// scripts/report-deviation.mjs — zapis odstępstw od zasad /orchestrate do docs/tasks/_inbox/.
// (ORC-066, docs/decisions/orchestrate-rule-history.md#orc-066)
//
// Powód istnienia: dotąd jedynym kanałem "satelita → claude-patterns" dla ESCALATE_AND_HALT /
// BLOCKED_BY_PRIOR / NO_GO bramki końcowej / naruszeń workflow-lint / adnotacji agenta był
// człowiek, ręcznie kopiujący fragment feedbacku do nowego docs/tasks/TASK-ORCH-*.md. Ten
// skrypt to automatyzuje: wywołuje go agent orkiestrujący /orchestrate (Krok 5,
// commands/orchestrate.md), best-effort, po zwrocie `report` z Workflow() albo po exit 4
// kroku `orchestrate-prepare.mjs --emit-script`.
//
// Użycie:
//   node scripts/report-deviation.mjs --project <nazwa> \
//        --trigger <halt|blocked_by_prior|no_go|workflow_lint|agent_note> \
//        --reason "<tekst>" [--rule <ORC-062|WL17>] [--task <TASK-ID>] [--run-id <id>] [--layer <id>]
//        [--source <orchestrate|analyze|audit|setup>] [--once-per-project]
//        [--category <typecheck|test|lint|verifier|scope|config|infra|silent|budget|pattern_card|plan|other>]
//        [--card <karta>] [--rule-id <id reguły karty>] [--file <ścieżka>]
//
// Sygnatura z pól (TASK-FEEDBACK-LOOP-001): `--rule-id` (z `--card`) albo `--file` razem z kategorią wyznaczają
// plik zgłoszenia — `category-card-ruleId` albo `category-plik` — zamiast pierwszych 50 znaków `--reason`.
// Dwie notatki o tej samej regule/pliku, opisane innymi słowami, to jeden rekord z licznikiem. Kolejność i
// reguły: scripts/lib/inbox-signature.mjs. Bez tych pól sygnatura jest jak dawniej (`--rule` albo trigger+reason).
//
// `category` (2026-10-10, ADR 0012): ta sama lista co `cause` w zdarzeniach telemetrii, więc
// podział na rodzaje błędów jest identyczny w skrzynce i na dashboardzie. Domyślna z triggera
// (defaultCategory, dla ANZ-* także z reguły); raz ustawiona w rekordzie (także ręcznie w triage)
// nie jest nadpisywana.
// `--trigger agent_note` WYMAGA `--category` (2026-10-24, ADR 0015 D5): bez niej 97 ze 106 notatek
// agentów lądowało jako `other`, a liczniki per przyczyna nic nie mówiły. `other` zostaje dozwolone,
// ale ma być świadomym wyborem agenta, nie domyślną.
//
// Źródła (2026-10-10): do tej daty skrzynkę karmił WYŁĄCZNIE /orchestrate, więc błędy
// konfiguracji, które degradują po cichu (pominięty blokujący stage panelu, plik poza
// gitem, wzorzec w obcym języku), nigdy tu nie trafiały — refaktor claude-patterns
// z 2026-10-10 znalazł 15 takich problemów, z których skrzynka znała jeden. Teraz piszą
// też /analyze (analyze_gate, analyze_note) i audyt floty (setup_drift, `--source audit`).
// `--once-per-project`: dla źródeł cyklicznych (codzienny audyt) — otwarty rekord, który
// już zna ten projekt, NIE dostaje kolejnego wystąpienia (licznik ma mierzyć zasięg
// problemu, nie liczbę przebiegów crona). Zamknięty rekord nadal jest reopen'owany.
//   node scripts/report-deviation.mjs --list
//
// Jeden plik na SYGNATURĘ (rule_ref jeśli podany, inaczej slug trigger+reason), nie na
// zdarzenie — powtarzający się problem staje się licznikiem częstości (`occurrences`,
// `projects[]`), a nie stosem duplikatów. Świadomie bez locka na współbieżny zapis z
// dwóch terminali naraz — akceptowalne dla best-effort telemetrii niskiej częstotliwości.
//
// Skrypt NIGDY nie commituje ani nie staguje. Nowy/reopened wpis (status: proposed) zostaje
// nietrackowany — to CELOWE: `git status` w claude-patterns ma pokazywać nietriage'owane
// zgłoszenia jako `??`, a zestagowane (`A`/`M`) jako te, które człowiek/agent już przejrzał
// i rozstrzygnął (dismissed/promoted). Do 2026-09-27 skrypt sam robił `git add` na każdym
// zapisie (także reopen), więc `git status` nie odróżniał nowego od przetriage'owanego —
// wszystko wyglądało jednakowo zestagowane. Triage (promote do docs/tasks/TASK-ORCH-NNN.md
// albo status: dismissed) robi człowiek — i to on/ona (albo agent w jego imieniu) staguje
// plik, edytując `status:`, patrz docs/tasks/_inbox/README.md.
//
// Wyjście (exit code): 0 = zapisano, 1 = błąd użycia lub błąd zapisu. Wołający (Krok 5
// w commands/orchestrate.md) traktuje niezerowy exit jako niebłokujący — dopisuje uwagę
// do treści HALT i jedzie dalej, nie przerywa przebiegu /orchestrate z tego powodu.

import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { appendEvent, projectName, instanceProjectName, defaultCategory, CAUSES } from './lib/telemetry-events.mjs';
import { INBOX_DIR, readInboxEntries } from './lib/inbox.mjs';
import { computeSignature, signatureFields } from './lib/inbox-signature.mjs';

const require_ = createRequire(import.meta.url);
const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const YAML = require_(join(REPO_ROOT, 'node_modules', 'yaml'));

const EXIT = { OK: 0, USAGE: 1, WRITE: 1 };
const TRIGGERS = ['halt', 'blocked_by_prior', 'no_go', 'workflow_lint', 'agent_note',
  'analyze_gate', 'analyze_note', 'setup_drift'];
const SOURCES = ['orchestrate', 'analyze', 'audit', 'setup'];

function die(code, msg) {
  process.stderr.write(`✘ report-deviation: ${msg}\n`);
  process.exit(code);
}

function parseArgs(argv) {
  const out = {
    project: null, trigger: null, rule: null, reason: null,
    task: null, runId: null, layer: null, list: false,
    source: 'orchestrate', oncePerProject: false, category: null,
    card: null, ruleId: null, file: null,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--list') out.list = true;
    else if (a === '--project') out.project = argv[++i] ?? '';
    else if (a === '--trigger') out.trigger = argv[++i] ?? '';
    else if (a === '--rule') out.rule = argv[++i] ?? '';
    else if (a === '--reason') out.reason = argv[++i] ?? '';
    else if (a === '--task') out.task = argv[++i] ?? '';
    else if (a === '--run-id') out.runId = argv[++i] ?? '';
    else if (a === '--layer') out.layer = argv[++i] ?? '';
    else if (a === '--source') out.source = argv[++i] ?? '';
    else if (a === '--once-per-project') out.oncePerProject = true;
    else if (a === '--category') out.category = argv[++i] ?? '';
    else if (a === '--card') out.card = argv[++i] ?? '';
    else if (a === '--rule-id') out.ruleId = argv[++i] ?? '';
    else if (a === '--file') out.file = argv[++i] ?? '';
    else die(EXIT.USAGE, `nieznany przełącznik: ${a}`);
  }
  return out;
}

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function listInbox() {
  const rows = readInboxEntries();
  if (!rows.length) {
    console.log('docs/tasks/_inbox/ jest puste.');
    return;
  }
  rows.sort((a, b) => (b.occurrences || 0) - (a.occurrences || 0)
    || String(b.last_seen || '').localeCompare(String(a.last_seen || '')));
  console.log(`${rows.length} pozycji w docs/tasks/_inbox/ (sortowane wg occurrences):\n`);
  for (const r of rows) {
    const projects = Array.isArray(r.projects) ? r.projects.join(',') : '';
    console.log(`  ${String(r.occurrences ?? '?').padStart(3)}x  ${r.id || r.file}  `
      + `[${r.trigger || '?'}/${r.category || defaultCategory(r.trigger, r.rule_ref)}]  last_seen=${r.last_seen || '?'}  status=${r.status || '?'}  `
      + `projects=${projects}`);
  }
}

// Pola sygnatury zapisane w rekordzie (tylko niepuste) — dzięki nim migracja i triage widzą, po czym rekord się łączy.
function fieldProps(args) {
  const f = signatureFields(args);
  return {
    ...(f.card ? { card: f.card } : {}),
    ...(f.ruleId ? { rule_id: f.ruleId } : {}),
    ...(f.file ? { affected_file: f.file } : {}),
  };
}

function upsert(args) {
  // Sam `rule_ref` to za gruba sygnatura dla reguł-bezpieczników ogólnego przeznaczenia
  // (np. ORC-062/BLOCKED_BY_PRIOR odpala na dowolnej warstwie z dowolnego powodu) — bez
  // `--layer` w sygnaturze różne, niepowiązane przyczyny na różnych warstwach tego samego
  // czy różnych projektów zlewały się w jeden plik (2026-09-26: DEV-orc-062.md pochłonął
  // nowy, inny problem — PII guard w testing:l1-l2 — pod już zamkniętym `status: dismissed`
  // z domain:rules). `--layer`, gdy podany, wchodzi do sygnatury razem z regułą.
  const signature = computeSignature({
    trigger: args.trigger,
    reason: args.reason,
    rule: args.rule,
    layer: args.layer,
    category: args.category || defaultCategory(args.trigger, args.rule),
    card: args.card,
    ruleId: args.ruleId,
    file: args.file,
  });
  const id = `DEV-${signature}`;
  mkdirSync(INBOX_DIR, { recursive: true });
  const target = join(INBOX_DIR, `${id}.md`);
  const today = todayIso();

  const parts = [args.project];
  if (args.task) parts.push(`(${args.task})`);
  if (args.runId) parts.push(`run \`${args.runId}\``);
  if (args.layer) parts.push(`warstwa \`${args.layer}\``);
  const occurrenceLine = `- ${today} ${parts.join(' ')} — ${args.reason}`;

  let fm;
  let body;
  if (existsSync(target)) {
    const raw = readFileSync(target, 'utf8');
    const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
    if (!m) die(EXIT.WRITE, `${target}: uszkodzony frontmatter — popraw ręcznie zanim skrypt dopisze kolejne wystąpienie`);
    fm = YAML.parse(m[1]) || {};
    body = m[2];
    // `resolved` (TASK-OBS-017): raport potwierdził claim reguły. Nowe wystąpienie po tym to sygnał, że
    // problem wrócił, więc reopen działa tak samo jak dla `promoted`.
    const wasClosed = ['dismissed', 'promoted', 'resolved', 'expired'].includes(fm.status);
    if (args.oncePerProject && !wasClosed && (fm.projects || []).includes(args.project)) {
      console.log(`inbox: ${id} już zna ${args.project} (otwarty) — bez nowego wystąpienia`);
      return { id, category: fm.category || args.category || defaultCategory(fm.trigger || args.trigger, fm.rule_ref || args.rule) };
    }
    fm.sources = Array.from(new Set([...(fm.sources || ['orchestrate']), args.source]));
    fm.category = fm.category || args.category || defaultCategory(fm.trigger || args.trigger, fm.rule_ref || args.rule);
    fm.occurrences = (fm.occurrences || 0) + 1;
    fm.last_seen = today;
    fm.projects = Array.from(new Set([...(fm.projects || []), args.project]));
    for (const [key, value] of Object.entries(fieldProps(args))) if (!fm[key]) fm[key] = value;
    if (wasClosed) {
      // Nowe wystąpienie po zamknięciu NIE oznacza automatycznie, że to ten sam, już
      // rozstrzygnięty problem — sygnatura bywa współdzielona przez różne przyczyny
      // (patrz komentarz przy `signature` wyżej). Reopen zamiast cichego dopisania pod
      // zamkniętym statusem — dismissed_reason/resolution zostają jako historia DECYZJI
      // O POPRZEDNIM wystąpieniu, nie jako wyrok na to nowe.
      fm.reopened_at = today;
      fm.reopened_from_status = fm.status;
      fm.status = 'proposed';
      process.stderr.write(`⚠ report-deviation: ${id} był "${fm.reopened_from_status}", nowe wystąpienie go REOPEN'uje do "proposed" — sprawdź, czy to ten sam problem co poprzednio\n`);
    }
    if (!body.includes('## Occurrences')) body += `\n## Occurrences\n\n`;
    body = body.replace(/(## Occurrences\r?\n\r?\n)/, `$1${occurrenceLine}\n`);
  } else {
    fm = {
      id,
      status: 'proposed',
      trigger: args.trigger,
      category: args.category || defaultCategory(args.trigger, args.rule),
      sources: [args.source],
      rule_ref: args.rule || null,
      ...fieldProps(args),
      first_seen: today,
      last_seen: today,
      occurrences: 1,
      projects: [args.project],
    };
    body = `# ${id}\n\n## Occurrences\n\n${occurrenceLine}\n`;
  }

  const out = `---\n${YAML.stringify(fm).trimEnd()}\n---\n\n${body.replace(/^\n+/, '')}`;
  writeFileSync(target, out);

  console.log(`inbox: ${id} occurrences=${fm.occurrences}`);
  return { id, category: fm.category };
}

// Zdarzenie `deviation` (ADR 0012) przy KAŻDYM zgłoszeniu — także gdy --once-per-project
// pominął wpis w skrzynce: skrzynka mierzy zasięg problemu, zdarzenia jego częstość, a
// dashboard liczy z nich odsetek problemów w całej pracy. Celowo BEZ `reason`: opis żyje
// w skrzynce (w gicie), zdarzenie niesie tylko sygnaturę — nic z projektu nie trafi na serwer.
const SAFE_REF = /^[A-Za-z0-9._-]{1,80}$/;

function emitDeviationEvent(args, { id, category }) {
  const fields = {
    kind: 'deviation',
    process: args.source,
    project: projectName(args.project),
    runId: args.runId && /^[A-Za-z0-9._:-]{1,80}$/.test(args.runId)
      ? args.runId
      : `${args.source}-${todayIso().replace(/-/g, '')}`,
    signature: id,
    trigger: args.trigger,
    cause: CAUSES.includes(category) ? category : 'other',
  };
  if (args.task && SAFE_REF.test(args.task)) fields.taskRef = args.task;
  if (args.layer) fields.step = { id: args.layer, group: args.layer };
  const res = appendEvent(fields);
  if (!res.ok) process.stderr.write(`⚠ report-deviation: zdarzenie telemetrii niezapisane (${res.error})\n`);
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.list) {
    listInbox();
    process.exit(EXIT.OK);
  }

  if (!args.project) die(EXIT.USAGE, 'brak --project');
  args.project = instanceProjectName(args.project, process.cwd());
  if (!args.trigger) die(EXIT.USAGE, 'brak --trigger');
  if (!TRIGGERS.includes(args.trigger)) die(EXIT.USAGE, `--trigger musi być jednym z: ${TRIGGERS.join(', ')}`);
  if (!SOURCES.includes(args.source)) die(EXIT.USAGE, `--source musi być jednym z: ${SOURCES.join(', ')}`);
  if (!args.reason) die(EXIT.USAGE, 'brak --reason');

  if (args.category && !CAUSES.includes(args.category)) die(EXIT.USAGE, `--category musi być jednym z: ${CAUSES.join(', ')}`);
  if (args.trigger === 'agent_note' && !args.category) die(EXIT.USAGE, `--trigger agent_note wymaga --category, jednej z: ${CAUSES.join(', ')}`);

  let record;
  try {
    record = upsert(args);
  } catch (e) {
    die(EXIT.WRITE, `nie udało się zapisać: ${e && e.message ? e.message : String(e)}`);
  }
  emitDeviationEvent(args, record);
  process.exit(EXIT.OK);
}

main();
