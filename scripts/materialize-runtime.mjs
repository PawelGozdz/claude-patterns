#!/usr/bin/env node
// Materializacja bloków → .claude/config/runtime.yml (ADR 0008 D3, TASK-BLOCKS-001 F2).
// Wołane z setup-project.sh (sekcja 5a) albo ręcznie:
//   node scripts/materialize-runtime.mjs <project_dir> [patterns_repo]
//
// Sklejanie dzieje się RAZ, tutaj — silniki /analyze i /orchestrate czytają
// wyłącznie wynikowy runtime.yml. Reguły: unia always (dedup), konkatenacja
// triggers, panel w kolejności bloków, exit PAUSE jeśli ktokolwiek deklaruje,
// orchestrate z dokładnie jednego bloku osi architektury, env później-wygrywa
// (z ostrzeżeniem), budżety min-merge (OQ3; project.yml nadpisuje), ostrzeżenie
// >8 always (OQ4), twardy błąd przy wiszącej ścieżce wzorca i przy braku
// wymaganego parametru bloku.
//
// 2026-08-11: parsowanie przeszło z regexów na prawdziwy YAML (paczka `yaml`).
// Powód: subset-parser cicho gubił każdą sekcję, której nie znał — blok mógł
// zadeklarować cokolwiek poza znaną listą kluczy i zniknęłoby to bez śladu.
// Teraz nieznany klucz najwyższego poziomu daje ostrzeżenie z nazwą bloku,
// a wejście wolno formatować dowolnie poprawnym YAML-em.

import { readFileSync, writeFileSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { createPathResolver, hasGlob } from './lib/path-globs.mjs';

let YAML;
try {
  YAML = (await import('yaml')).default;
} catch {
  console.error('  BŁĄD: brak paczki "yaml" — odpal `npm ci` w claude-patterns i spróbuj ponownie.');
  process.exit(1);
}

// `--check` liczy hash i porównuje go z tym w runtime.yml, NIC nie zapisując. Powód:
// `source_hash` obejmuje treść bloków, aliasy, parametry i taksonomię, więc edycja
// dowolnego z nich unieważnia runtime.yml każdego projektu — a bez trybu sprawdzania
// nie da się tego wykryć inaczej niż nadpisując dziesięć cudzych repozytoriów.
// Audyt z 2026-08-12 zastał wszystkie 10 kompozycji nieaktualnych, w tym dwie
// instancje bez bloków `decision-registry`/`governance`, czyli bez blokującego
// stage'a `decision-gate` w panelu `/analyze`. Exit 1 przy rozjeździe — nadaje się do CI.
if (process.argv.includes('--help') || process.argv.includes('-h')) {
  console.log(`użycie: materialize-runtime.mjs <project_dir> [patterns_repo] [--check]

  project_dir     Katalog projektu z .claude/config/runtime.yml do zmaterializowania
  patterns_repo   Ścieżka do claude-patterns (domyślnie: katalog nadrzędny tego skryptu)
  --check         Policz hash i porównaj z runtime.yml istniejącego projektu, nic nie zapisuj (exit 1 przy rozjeździe)`);
  process.exit(0);
}

const CHECK = process.argv.includes('--check');
const [projectDir, repoArg] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
if (!projectDir) { console.error('użycie: materialize-runtime.mjs <project_dir> [patterns_repo] [--check]'); process.exit(1); }
const REPO = repoArg ?? join(dirname(fileURLToPath(import.meta.url)), '..');

const warn = (m) => console.error(`  UWAGA: ${m}`);
const fail = (m) => { console.error(`  BŁĄD: ${m}`); process.exit(1); };

// Klucze najwyższego poziomu, które materializacja rozumie. Wszystko poza tą listą
// jest zgłaszane — cichy klucz to najgorszy rodzaj literówki, bo setup świeci zielono.
const BLOCK_KEYS = new Set([
  'name', 'axis', 'requires', 'requires_ecc', 'params',
  'patterns', 'overlay', 'env', 'analyze', 'orchestrate', 'budgets', 'ralphinho',
  'layer_contributions', 'extends',
  // TASK-ORC-LINT-DELEGATION-001: konfiguracja kontroli lintu projektu i delegowania reguł; trafia do runtime.yml → verification
  'verification',
  // Konsumowany przez INNY generator — scripts/generate-pattern-routing.mjs buduje z niego
  // hooks/lib/pattern-routing.generated.js. Do runtime.yml nie trafia i trafić nie ma po co:
  // czytają go hooki (check-delegation, check-patterns-read), nie silniki komend. Stoi tutaj
  // wyłącznie po to, żeby materializacja nie zgłaszała go jako literówki — 5 bloków
  // deklaruje tę sekcję, więc ostrzeżenie padało przy każdym setupie i uczyło
  // ignorowania ostrzeżeń, co jest droższe niż sam nieznany klucz.
  'pattern_routing',
]);
// Zarezerwowane na kolejne kroki planu — deklaracja przechodzi, ale mówimy wprost,
// że nic jeszcze nie robi (lepsze niż milcząca ignorancja).
const RESERVED_KEYS = new Set(['tags']);

// Domyślny rejestr języka dla tekstu kierowanego do człowieka. Nadpisywalny w
// project.yml (`project.human_voice`) — projekt prowadzony po angielsku ustawia
// `language: en`, zespół chcący pełnej techniczności `register: technical`.
//
// Po co to w ogóle istnieje: analiza opisuje problem językiem, którym go znalazła —
// nazwami klas, ścieżkami, numerami ADR. Dla agenta to jest zaleta (namiar bez
// szukania), dla człowieka zatwierdzającego analizę to bariera: żeby odpowiedzieć
// „tak/nie" musiał najpierw poprosić o tłumaczenie. `human_voice` rozdziela te dwa
// odbiory, zamiast kazać jednemu tekstowi obsłużyć oba.
const HUMAN_VOICE_DEFAULT = {
  language: 'pl',
  register: 'business',
  max_sentences: 2,
  // Czego NIE wstawiać do tekstu dla człowieka. Te rzeczy zostają w polach
  // technicznych (`q:`, `rationale:`), gdzie są potrzebne.
  avoid: ['nazwy klas i funkcji', 'ścieżki plików', 'numery ADR/BDR', 'żargon warstw i wzorców'],
};
const BLOCK_KEYS_EXTRA = 'extends';

// Zmienne środowiskowe o wartości listowej (CSV) — scalane sumą, nie nadpisywane.
// Konwencja nazw zamiast zgadywania z treści: `_HOOKS`, `_LIST`, `_PATHS`, `_DISABLED`.
const LIST_ENV = [/_HOOKS$/, /_LIST$/, /_PATHS$/, /_DISABLED$/, /^ECC_DISABLED_/];

// ── globy dla parametrów ścieżkowych ──────────────────────────────────────
// Implementacja żyje w scripts/lib/path-globs.mjs — to samo rozwinięcie wołają /analyze
// (resolve-params.mjs) i verify-project-setup, więc nie może mieć drugiej kopii.
const resolvePathList = createPathResolver(projectDir, fail);

// ── podstawianie ${param} w treści bloku ──────────────────────────────────
// Działa na węzłach dokumentu (nie na zrzucie do JS), żeby panel i orchestrate
// mogły później trafić do wyniku razem ze swoimi komentarzami.
function substituteParams(doc, values, blockName) {
  YAML.visit(doc, {
    Scalar(_key, node) {
      if (typeof node.value !== 'string' || !node.value.includes('${')) return;
      const whole = node.value.match(/^\$\{([\w.-]+)\}$/);
      if (whole) {
        if (!(whole[1] in values)) fail(`blok "${blockName}": nieznany parametr \${${whole[1]}}`);
        return doc.createNode(values[whole[1]]);      // lista podstawia się jako lista
      }
      node.value = node.value.replace(/\$\{([\w.-]+)\}/g, (_m, name) => {
        if (!(name in values)) fail(`blok "${blockName}": nieznany parametr \${${name}}`);
        const v = values[name];
        return Array.isArray(v) ? v.join(', ') : String(v ?? '');
      });
    },
  });
}

// ── nadpisania slotów panelu z parametrów (governance, 2026-10-21) ──────────
// `when:` strategy-fit jest sztywnym regexem w bloku, a projekt ma własne słownictwo
// (prywatność, discovery, reputacja). Zamiast lokalnego bloku z drugim stage'em
// (duplikacja całego slotu) blok udostępnia dwa pola, które projekt wypełnia parametrem:
//   when_extra  — regex DOKLEJANY do `when:` jako alternatywa. Sklejamy tutaj, nie w YAML-u
//                 bloku przez `...|${extra}`: pusty parametr dałby `...|` czyli regex pasujący
//                 do wszystkiego, a slot opus-a wchodziłby w każdy task.
//   always_for  — { pole_frontmatteru_taska: [wartości] }; trafienie wymusza slot bez względu
//                 na `when:` (np. priority: [P0]). Egzekwuje silnik /analyze (ANL-043).
// Pusty parametr = klucz znika ze slotu, więc runtime.yml projektów bez nadpisań się nie zmienia.
function foldSlotOverrides(doc, blockName) {
  const items = doc.get('analyze', true)?.get('panel', true)?.items ?? [];
  for (const item of items) {
    const stage = item.get('stage');
    if (item.has('when_extra')) {
      const raw = item.get('when_extra');
      const extra = typeof raw === 'string' ? raw.trim() : '';
      if (extra) {
        const base = item.get('when');
        if (typeof base !== 'string' || !base)
          fail(`blok "${blockName}": stage "${stage}" ma when_extra, ale nie ma bazowego when: — nie ma do czego dokleić`);
        try { new RegExp(extra, 'i'); }
        catch (e) { fail(`blok "${blockName}": when_extra stage'a "${stage}" nie jest poprawnym regexem — ${e.message}`); }
        item.set('when', `(?:${base})|(?:${extra})`);
        item.set('when_extra', extra);
      } else item.delete('when_extra');
    }
    if (item.has('always_for')) {
      const node = item.get('always_for', true);
      const raw = node?.toJSON ? node.toJSON() : node;
      const norm = {};
      if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
        for (const [field, vals] of Object.entries(raw)) {
          const list = (Array.isArray(vals) ? vals : [vals]).filter((v) => v !== null && v !== undefined && v !== '').map(String);
          if (list.length) norm[field] = list;
        }
      } else if (raw !== null && raw !== undefined && raw !== '')
        fail(`blok "${blockName}": always_for stage'a "${stage}" musi być mapą { pole_taska: [wartości] }, jest: ${JSON.stringify(raw)}`);
      if (Object.keys(norm).length) {
        const n = doc.createNode(norm);
        n.flow = true;
        item.set('always_for', n);
      } else item.delete('always_for');
    }
  }
}

// ── wejście: project.yml ───────────────────────────────────────────────────
const projectYml = join(projectDir, '.claude/config/project.yml');
if (!existsSync(projectYml)) fail(`brak ${projectYml}`);
let proj;
try { proj = YAML.parse(readFileSync(projectYml, 'utf8')) ?? {}; }
catch (e) { fail(`project.yml nie jest poprawnym YAML-em: ${e.message}`); }

const declared = proj.project?.stack_blocks;
if (!Array.isArray(declared) || !declared.length)
  fail('project.yml nie deklaruje project.stack_blocks (niepusta lista)');
const blockParams = proj.project?.block_params ?? {};

// TASK-ORC-VERIFIER-COMPLETENESS-001 (ORC-181): `project.verifier_scope` = zakres oceny weryfikatora warstwy w /orchestrate.
// `full` (dzisiejsze zachowanie) | `completeness` (tylko kompletność zadania, bez kart reguł; kod sprawdzają sondy i bramka
// końcowa). To cecha projektu, nie stacku, więc leży w project.yml, jak `knowledge_collection`, a nie w bloku. Brak klucza =
// runtime.yml bez jednej linii różnicy; zła wartość = twardy błąd, bo literówka cicho zostawiłaby pełny zakres w projekcie
// pilota (a pilot ma działać na każdym przebiegu).
const VERIFIER_SCOPES = ['full', 'completeness'];
const verifierScope = proj.project?.verifier_scope ?? null;
if (verifierScope !== null && !VERIFIER_SCOPES.includes(verifierScope))
  fail(`project.yml: verifier_scope ${JSON.stringify(verifierScope)} — dozwolone: ${VERIFIER_SCOPES.join(' | ')} (albo usuń klucz)`);

// TASK-MULTI-AGENT-002 (ORC-183): `project.agy_review: true` = `agy` recenzuje fazy /analyze i /orchestrate. Brak klucza
// i `false` = runtime.yml bez jednej linii różnicy.
const agyReview = proj.project?.agy_review ?? false;
if (typeof agyReview !== 'boolean') fail(`project.yml: agy_review ${JSON.stringify(agyReview)} — dozwolone: true | false (albo usuń klucz)`);

// TASK-MULTI-AGENT-007: `project.delegation.review` → runtime.yml `delegation`. Brak klucza = runtime.yml bez różnicy.
const delegation = proj.project?.delegation ?? null;
if (delegation !== null) {
  const review = delegation?.review;
  const valid = Object.keys(delegation).join() === 'review' && review?.provider === 'agy' &&
    [undefined, 'auto', 'light', 'medium', 'heavy'].includes(review.tier) &&
    Object.keys(review).every((k) => ['provider', 'tier', 'model'].includes(k));
  if (!valid) fail(`project.yml: delegation ${JSON.stringify(delegation)} — dozwolone: { review: { provider: agy, tier?: auto | light | medium | heavy, model? } }`);
}

// ── aliasy + rozwinięcie ───────────────────────────────────────────────────
const aliasPath = join(REPO, 'blocks/_aliases.yml');
const aliasSrc = existsSync(aliasPath) ? readFileSync(aliasPath, 'utf8') : '';
const aliases = (aliasSrc ? YAML.parse(aliasSrc)?.aliases : null) ?? {};
const expand = (ns) => ns.flatMap((n) => (aliases[n] ? expand(aliases[n]) : [n]));
const expanded = [...new Set(expand(declared))];

// ── taksonomia: rdzeń (claude-patterns) + rozszerzenie projektu ────────────
// Rdzeń żyje w claude-patterns i projekt go nie widzi — bez scalenia tutaj agent
// pracujący w repo projektu znałby wyłącznie lokalne obszary i uznałby `api:auth`
// za nieznany tag. Wynik trafia do runtime.yml, bo to jedyny plik, który czytają
// silniki: żadnego chodzenia po dwóch źródłach i zgadywania, gdzie leży rdzeń.
const coreTaxPath = join(REPO, 'blocks/_taxonomy.yml');
const coreTax = existsSync(coreTaxPath) ? (YAML.parse(readFileSync(coreTaxPath, 'utf8')) ?? {}) : {};
const projTaxPath = join(projectDir, '.claude/config/taxonomy.yml');
const projTax = existsSync(projTaxPath) ? (YAML.parse(readFileSync(projTaxPath, 'utf8')) ?? {}) : {};

const taxonomy = { stacks: [], areas: [], variants_seen: {} };
const taxSource = new Map();          // wartość → 'rdzeń' | 'projekt'
for (const key of ['stacks', 'areas']) {
  for (const v of coreTax[key] ?? []) { taxonomy[key].push(v); taxSource.set(v, 'rdzeń'); }
  for (const v of projTax[key] ?? []) {
    // Rozszerzenie ma tylko DODAWAĆ. Przedefiniowanie pozycji rdzenia rozjeżdża wspólny
    // język między projektami, a on jest jedynym powodem, dla którego rdzeń istnieje.
    if (taxonomy[key].includes(v)) {
      warn(`.claude/config/taxonomy.yml: "${v}" jest już w rdzeniu — rozszerzenie ma tylko dodawać, pomijam`);
      continue;
    }
    taxonomy[key].push(v); taxSource.set(v, 'projekt');
  }
}
for (const src of [coreTax.variants_seen ?? {}, projTax.variants_seen ?? {}])
  for (const [area, list] of Object.entries(src))
    taxonomy.variants_seen[area] = [...new Set([...(taxonomy.variants_seen[area] ?? []), ...(list ?? [])])];

// ── wczytanie bloków (centralne + lokalne ./) ──────────────────────────────
const blockPath = (name) => (name.startsWith('./')
  ? join(projectDir, '.claude/blocks', `${name.slice(2)}.yml`)
  : join(REPO, 'blocks', `${name}.yml`));

function loadBlock(name) {
  const path = blockPath(name);
  if (!existsSync(path)) fail(`blok "${name}" nie istnieje (${path})`);
  const src = readFileSync(path, 'utf8');
  const doc = YAML.parseDocument(src);
  if (doc.errors?.length) fail(`blok "${name}" nie jest poprawnym YAML-em: ${doc.errors[0].message}`);
  return { name, path, src, doc };
}

// `extends:` — blok lokalny dziedziczy po centralnym i nadpisuje wybrane fragmenty.
// Bez tego projekt chcący zmienić JEDEN stage panelu musiał forkować cały blok i
// utrzymywać kopię, która cicho rozjeżdża się z centralą.
//
// Reguły scalania (baza ← lokalny):
//   patterns/overlay/hooks   — suma, bez duplikatów
//   analyze.panel            — pozycja lokalna o tym samym `stage` ZASTĘPUJE bazową,
//                              nowe stage'e dochodzą na koniec; usunięcie: `drop: true`
//   orchestrate/env/budgets/params — lokalna sekcja wygrywa w całości
// Głębokość ograniczona do JEDNEGO poziomu: łańcuch extends robi z kompozycji labirynt,
// a diagnozowanie „skąd wziął się ten stage" przestaje być możliwe.
function applyExtends(block, depth = 0) {
  const baseName = block.doc.get('extends');
  if (!baseName) return block;
  if (depth > 0) fail(`blok "${block.name}": łańcuch extends (dziedziczenie po bloku, który sam dziedziczy) — dozwolony jeden poziom`);
  if (String(baseName) === block.name) fail(`blok "${block.name}" dziedziczy po samym sobie`);
  const base = loadBlock(String(baseName));
  if (base.doc.get('extends')) fail(`blok "${block.name}" dziedziczy po "${baseName}", który sam używa extends — dozwolony jeden poziom`);

  const merged = base.doc;
  const local = block.doc;

  for (const key of ['name', 'axis', 'requires']) if (local.get(key) !== undefined) merged.set(key, local.get(key, true));

  const localPatterns = local.get('patterns', true);
  if (localPatterns) {
    const basePatterns = merged.get('patterns', true) ?? merged.createNode({});
    // `remove` też — do 2026-10-10 lista miała tylko always/triggers, więc `patterns.remove`
    // bloku lokalnego z `extends:` znikał przy scalaniu bez śladu (aegis-flow: pozbycie się
    // wzorców GPU z ml-pipeline wymagało przepisania całego bloku zamiast dziedziczenia).
    for (const sub of ['always', 'triggers', 'remove']) {
      const add = localPatterns.get(sub, true);
      if (!add) continue;
      const cur = basePatterns.get(sub, true);
      if (!cur) basePatterns.set(sub, add);
      else for (const item of add.items) cur.add(item);
    }
    merged.set('patterns', basePatterns);
  }

  const localAnalyze = local.get('analyze', true);
  if (localAnalyze) {
    const baseAnalyze = merged.get('analyze', true) ?? merged.createNode({});
    const localPanel = localAnalyze.get('panel', true);
    if (localPanel) {
      const basePanel = baseAnalyze.get('panel', true) ?? merged.createNode([]);
      for (const item of localPanel.items) {
        const stage = String(item.get?.('stage') ?? '');
        const idx = basePanel.items.findIndex((i) => String(i.get?.('stage') ?? '') === stage);
        if (item.get?.('drop') === true) { if (idx > -1) basePanel.items.splice(idx, 1); continue; }
        if (idx > -1) basePanel.items[idx] = item; else basePanel.add(item);
      }
      baseAnalyze.set('panel', basePanel);
    }
    if (localAnalyze.get('exit') !== undefined) baseAnalyze.set('exit', localAnalyze.get('exit'));
    if (localAnalyze.get('resolve', true) !== undefined) baseAnalyze.set('resolve', localAnalyze.get('resolve', true));
    merged.set('analyze', baseAnalyze);
  }

  // `orchestrate` scala się PER KLUCZ najwyższego poziomu (layers, inner_loop, final_gate, exit):
  // klucz nieobecny w bloku lokalnym dziedziczy z bazy, obecny nadpisuje w całości. Jeden poziom —
  // wnętrza `inner_loop` nie scalamy (ADR 0008 OQ8, K113). Do 2026-11-07 sekcja wygrywała w całości,
  // więc blok zmieniający jednego agenta weryfikującego musiał kopiować `layers` i `exit` z bazy.
  const localOrch = local.get('orchestrate', true);
  if (localOrch) {
    const baseOrch = merged.get('orchestrate', true);
    if (!YAML.isMap(localOrch) || !YAML.isMap(baseOrch)) merged.set('orchestrate', localOrch);
    else for (const item of localOrch.items) baseOrch.set(item.key, item.value);
  }

  for (const key of ['env', 'budgets', 'params', 'requires_ecc', 'ralphinho']) {
    const v = local.get(key, true);
    if (v) merged.set(key, v);
  }

  const localOverlay = local.get('overlay', true);
  if (localOverlay) {
    const baseOverlay = merged.get('overlay', true) ?? merged.createNode({});
    for (const sub of ['agents', 'patterns', 'rules', 'hooks']) {
      const add = localOverlay.get(sub, true);
      if (!add) continue;
      const cur = baseOverlay.get(sub, true);
      if (!cur) baseOverlay.set(sub, add);
      else for (const item of add.items) if (!cur.items.some((i) => i.value === item.value)) cur.add(item);
    }
    merged.set('overlay', baseOverlay);
  }
  merged.delete('extends');
  return { ...block, doc: merged, src: `${base.src}\n# extends ←\n${block.src}`, extendsFrom: base.name };
}

const blocks = expanded.map((name) => applyExtends(loadBlock(name)));

// nieznane / zarezerwowane klucze — zgłaszane, nie połykane
for (const b of blocks)
  for (const item of b.doc.contents?.items ?? []) {
    const key = String(item.key?.value ?? '');
    if (BLOCK_KEYS.has(key)) continue;
    if (RESERVED_KEYS.has(key)) {
      warn(`blok "${b.name}": klucz "${key}" jest zarezerwowany, ale jeszcze nieobsługiwany — pomijam`);
      continue;
    }
    warn(`blok "${b.name}": nieznany klucz najwyższego poziomu "${key}" — pomijam (literówka?)`);
  }

// requires: twardy błąd przy brakującej zależności (ADR D1)
const present = new Set(expanded);
for (const b of blocks)
  for (const r of b.doc.toJS()?.requires ?? [])
    if (!present.has(r)) fail(`blok "${b.name}" wymaga "${r}" — dodaj go do stack_blocks`);

// ── parametry bloków (${...} → wartości z project.yml block_params) ────────
for (const b of blocks) {
  const spec = b.doc.toJS()?.params;
  if (!spec) continue;
  const given = blockParams[b.name] ?? {};
  const values = {};
  for (const [param, def] of Object.entries(spec)) {
    const type = def?.type ?? 'string';
    let value = given[param] ?? def?.default ?? null;
    if (value === null || value === undefined || (Array.isArray(value) && !value.length)) {
      if (def?.required)
        fail(`blok "${b.name}" wymaga parametru "${param}" (${def?.doc ?? type}) — ` +
          `dodaj project.block_params."${b.name}".${param} w project.yml`);
      values[param] = type.endsWith('[]') ? [] : null;
      continue;
    }
    // `enum` w definicji parametru: literówka w wartości (np. questions_format: flie) nie może po cichu
    // zadziałać jak wartość domyślna — projekt dostałby inny flow, niż zadeklarował.
    if (Array.isArray(def?.enum) && !def.enum.map(String).includes(String(value)))
      fail(`blok "${b.name}": parametr "${param}" = ${JSON.stringify(value)} poza słownikiem ${def.enum.join(' | ')}`);
    // `pattern` (regex dla stringa albo KAŻDEGO elementu listy), `min`/`max` (liczby): wartość z project.yml wchodzi do komend
    // powłoki i promptów, więc zły kształt ma paść przy materializacji, a nie w środku przebiegu /orchestrate.
    if (def?.pattern) {
      const re = new RegExp(def.pattern);
      for (const v of (Array.isArray(value) ? value : [value]))
        if (!re.test(String(v)))
          fail(`blok "${b.name}": parametr "${param}" = ${JSON.stringify(v)} nie pasuje do ${def.pattern} (${def?.doc ?? type})`);
    }
    if (typeof def?.min === 'number' && Number(value) < def.min)
      fail(`blok "${b.name}": parametr "${param}" = ${value} poniżej minimum ${def.min}`);
    if (typeof def?.max === 'number' && Number(value) > def.max)
      fail(`blok "${b.name}": parametr "${param}" = ${value} powyżej maksimum ${def.max}`);
    if (type === 'path' || type === 'path[]') {
      const patterns = (Array.isArray(value) ? value : [value]).map(String);
      // Wzorce (glob / wykluczenie) zapisujemy obok rozwiniętej listy: lista jest migawką z chwili
      // setupu i starzeje się z każdym nowym plikiem (juz-ide: BDR-090 wypadł z kanonu analizy,
      // która go dotyczyła). Wzorce pozwalają /analyze rozwinąć korpus w chwili startu, a
      // verify-project-setup — wykryć rozjazd.
      if (patterns.some((p) => hasGlob(p) || p.startsWith('!'))) {
        b.paramPatterns ??= {};
        b.paramPatterns[param] = patterns;
      }
      const list = resolvePathList(patterns, { param, block: b.name });
      value = type === 'path' ? list[0] : list;
    }
    values[param] = value;
  }
  substituteParams(b.doc, values, b.name);
  foldSlotOverrides(b.doc, b.name);
  b.params = values;
}

// ── merge ──────────────────────────────────────────────────────────────────
// Zrzut do JS robimy PO podstawieniu parametrów — inaczej w danych zostałyby
// surowe `${...}`. Węzły (doc) nadal są źródłem dla panelu i orchestrate, bo
// tylko one niosą komentarze bloku do wyniku.
for (const b of blocks) b.data = b.doc.toJS() ?? {};
const axisOf = (b) => b.data.axis ?? null;

const always = [];           // {path, source}
const removes = [];          // {path, source} — patterns.remove (K44, TASK-KAIZEN-001)
const triggers = [];         // {keywords, include, source}
const panel = [];            // {node, source}
let analyzeExit = null, analyzeExitSrc = null;
let analyzeResolve = null, analyzeResolveSrc = null;
let orch = null;             // {node, source}
const contributions = [];    // {match, patterns?, checks?, source} — wkłady do cudzych warstw
let ralph = null, reqEcc = null;
let verification = null;     // {node, source} — TASK-ORC-LINT-DELEGATION-001
const hooks = [], env = new Map(), envSrc = new Map();
const overlay = { agents: [], patterns: [], rules: [] };
const budgets = new Map();   // slot → {fields: Map, source}
const paramsOut = new Map(); // blok → rozwinięte wartości (do wglądu w runtime.yml)
const paramPatternsOut = new Map(); // blok → { param: surowe wzorce } (tylko parametry z globem/wykluczeniem)

for (const b of blocks) {
  if (b.params && Object.keys(b.params).length) paramsOut.set(b.name, b.params);
  if (b.paramPatterns) paramPatternsOut.set(b.name, b.paramPatterns);

  const pat = b.data.patterns;
  if (pat) {
    for (const p of pat.always ?? [])
      if (!always.some((a) => a.path === p)) always.push({ path: p, source: b.name });
    for (const p of pat.remove ?? []) removes.push({ path: p, source: b.name });
    for (const g of pat.triggers ?? [])
      triggers.push({ keywords: g.keywords ?? [], include: g.include ?? [], source: b.name });
  }

  const an = b.doc.get('analyze', true);
  if (an) {
    for (const item of an.get('panel', true)?.items ?? []) panel.push({ node: item, source: b.name });
    const ex = an.get('exit');
    if (ex && (ex === 'PAUSE' || !analyzeExit)) { analyzeExit = ex; analyzeExitSrc = b.name; }
    const rs = an.get('resolve', true);
    if (rs) {
      if (analyzeResolve) fail(`analyze.resolve definiują dwa bloki: "${analyzeResolveSrc}" i "${b.name}" — dozwolony jeden`);
      analyzeResolve = rs; analyzeResolveSrc = b.name;
    }
  }

  const or = b.doc.get('orchestrate', true);
  if (or?.get('layers', true)) {
    if (orch) fail(`orchestrate.layers definiują dwa bloki: "${orch.source}" i "${b.name}" — dozwolony jeden`);
    // Warstwy należą do osi architektury. Blok frameworka, który je wnosi, blokuje wymianę
    // architektury pod sobą: dołożenie drugiej osi kończy się błędem "dwa bloki", więc projekt
    // zostaje z jednym narzuconym układem katalogów. Dlatego twardy błąd, a nie ostrzeżenie —
    // po cichu przepuszczona pomyłka ujawnia się dopiero przy próbie złożenia innego stacku.
    if (axisOf(b) !== 'architecture')
      fail(`blok "${b.name}" wnosi orchestrate.layers, ale ma axis: ${axisOf(b) ?? '(brak)'} — ` +
        'warstwy może wnieść wyłącznie blok o "axis: architecture"; przenieś sekcję orchestrate ' +
        'do osobnego bloku tej osi (wzór: blocks/library-layers.yml wydzielony z ts-library.yml)');
    orch = { node: or, source: b.name };
  }

  // Wkłady do CUDZYCH warstw. Warstwy wnosi wyłącznie oś architektury, więc blok
  // walidacji czy persystencji nie miał jak dołożyć swojego wzorca ani bramki do
  // warstwy aplikacji — musiał albo przejąć całą oś, albo zrezygnować. Celowanie
  // po tagu rozwiązuje to bez naruszania zasady „jeden blok wnosi warstwy".
  for (const c of b.data.layer_contributions ?? []) {
    if (!c.match) fail(`blok "${b.name}": layer_contributions wymaga "match" (np. "*:app")`);
    contributions.push({ ...c, source: b.name });
  }

  const ra = b.doc.get('ralphinho', true);
  if (ra && !ralph) ralph = { node: ra, source: b.name };
  const re = b.doc.get('requires_ecc', true);
  if (re && !reqEcc) reqEcc = { node: re, source: b.name };

  const ov = b.data.overlay;
  if (ov) {
    for (const key of ['agents', 'patterns', 'rules'])
      for (const v of ov[key] ?? []) if (!overlay[key].includes(v)) overlay[key].push(v);
    for (const h of ov.hooks ?? []) if (!hooks.includes(h)) hooks.push(h);
  }

  if (b.data.verification) {
    if (verification)
      fail(`sekcja "verification" zdefiniowana w dwóch blokach ("${verification.source}" i "${b.name}") — zostaw jedną`);
    verification = { node: b.doc.get('verification', true), source: b.name };
  }

  const en = b.data.env;
  if (en)
    for (const [k, v] of Object.entries(en)) {
      const prev = env.get(k);
      if (prev === undefined) { env.set(k, v); envSrc.set(k, b.name); continue; }
      if (prev === v) continue;
      // Zmienne listowe SUMUJEMY — inaczej blok wyłączający swoje hooki kasuje
      // wyłączenia innego bloku. Rozpoznajemy je po NAZWIE, nie po obecności przecinka:
      // lista jednoelementowa też jest listą, a wykrywanie „po przecinku" zamieniało
      // ECC_DISABLED_HOOKS: "hook-a" + "hook-b" w błąd konfliktu zamiast w sumę.
      if (LIST_ENV.some((rx) => rx.test(k))) {
        const merged = [...new Set([...String(prev).split(','), ...String(v).split(',')].map((x) => x.trim()).filter(Boolean))];
        env.set(k, merged.join(','));
        envSrc.set(k, `${envSrc.get(k)} + ${b.name}`);
        continue;
      }
      // Skalar w konflikcie to sprzeczna konfiguracja, a nie „ostatni wygrywa":
      // po cichu przepuszczony rozjazd ujawnia się dopiero w działaniu hooków.
      fail(`env ${k}: blok "${envSrc.get(k)}" ustawia "${prev}", a "${b.name}" — "${v}". ` +
        'Sprzeczne wartości skalarne; uzgodnij bloki albo nadpisz jawnie w project.yml.');
    }

  const bu = b.data.budgets;
  if (bu)
    for (const [slot, fields] of Object.entries(bu)) {
      const cur = budgets.get(slot) ?? { fields: new Map(), source: b.name };
      for (const [k, v] of Object.entries(fields ?? {})) {
        const prev = cur.fields.get(k);
        // OQ3: przy konflikcie liczb wygrywa niższa wartość
        cur.fields.set(k, typeof v === 'number' && typeof prev === 'number' ? Math.min(v, prev) : (prev ?? v));
      }
      budgets.set(slot, cur);
    }
}

// patterns.remove (K44, TASK-KAIZEN-001; rozszerzone 2026-09-09 o triggers/layer_contributions —
// patrz iam/TS-SSO-044): blok może jawnie wykluczyć ze zsumowanej kompozycji wzorzec dodany
// przez INNY blok — użyteczne, gdy blok lokalny (albo centralny, jak node.yml wobec
// kysely.yml/zod.yml) nadpisuje cudzy wzorzec swoją wersją (przykład: iam-security.yml usuwa
// cross-layer/security-invariants-pattern.md, bo dokłada własny odpowiednik pod Fastify).
// Zastosowanie PO całej pętli po blokach — kolejność w stack_blocks nie ma znaczenia,
// blok deklarujący `remove` może stać przed albo po bloku, który dodał wzorzec.
//
// Trzy miejsca, bo wzorzec wchodzi do kompozycji trzema niezależnymi drogami: `always`
// (bezwarunkowo), `triggers[].include` (po słowie kluczowym) i `layer_contributions[].patterns`
// (do warstwy po tagu). `remove` filtrujący tylko `always` naprawiał logger-pattern.md (node.yml
// `always`), ale zostawiał identyczny problem dla repository-pattern.md/controller-schema-
// -pattern.md — te wchodzą wyłącznie przez triggers/layer_contributions (kysely.yml/zod.yml).
// Pusty `include`/`patterns` po usunięciu zostaje pustą tablicą, nie jest kasowany: trigger
// nadal pasuje na słowo kluczowe, po prostu nic już nie dokłada — nieszkodliwe, a kasowanie
// całego triggera przez usunięcie JEDNEGO wzorca zgubiłoby inne wzorce w tym samym `include`.
for (const r of removes) {
  const idx = always.findIndex((a) => a.path === r.path);
  if (idx !== -1) always.splice(idx, 1);
  for (const t of triggers) {
    const ti = t.include.indexOf(r.path);
    if (ti !== -1) t.include.splice(ti, 1);
  }
  for (const c of contributions) {
    if (!c.patterns) continue;
    const ci = c.patterns.indexOf(r.path);
    if (ci !== -1) c.patterns.splice(ci, 1);
  }
}

// Hooki projektu dokładane jawnie: bloki wnoszą to, czego wymaga stack, a projekt
// dopisuje własne w project.yml (`extra_hooks`). Bez tego kanału lokalne hooki żyły
// wyłącznie w settings.json i runtime.yml pokazywał niepełny obraz — w api-2 deklarował
// 4 hooki, a realnie działało 8.
for (const h of proj.project?.extra_hooks ?? []) if (!hooks.includes(h)) hooks.push(h);

// `human_voice` (niżej) jest bezwarunkowym domyślnym wpisem w KAŻDYM runtime.yml,
// niezależnie od kompozycji bloków — ale hook, który go egzekwuje (`check-human-voice`),
// wcześniej wchodził WYŁĄCZNIE przez opcjonalny blok `approval-gate`. Projekt bez tego
// bloku (np. juz-ide-api-1: nestjs+ddd+kysely+decision-registry+governance+./geo, zero
// approval-gate) dostawał deklarację rejestru językowego, której nic nie mogło
// wyegzekwować (K43, TASK-KAIZEN-001, 2026-08-27). Hook jest inertny bez plików
// `*.analysis.md`, więc dołączenie go zawsze jest bezpieczne.
if (!hooks.includes('check-human-voice')) hooks.push('check-human-voice');

// project.yml może nadpisać budżety bez ograniczeń (OQ3)
for (const [slot, fields] of Object.entries(proj.budgets ?? {})) {
  const cur = { fields: new Map(), source: 'project.yml' };
  for (const [k, v] of Object.entries(fields ?? {})) cur.fields.set(k, v);
  budgets.set(slot, cur);
}

// ── sloty panelu: model/effort muszą być rozpoznawalne ────────────────────
// Sloty lecą do runtime.yml jako węzły (żeby zachować komentarze bloku), więc bez
// tej kontroli literówka `modell: opus` przeszłaby cicho i silnik zignorowałby model.
const MODELS = new Set(['opus', 'sonnet', 'haiku', 'fable', 'inherit']);
const EFFORTS = new Set(['low', 'medium', 'high', 'xhigh', 'max']);
for (const b of blocks) {
  for (const slot of b.data.analyze?.panel ?? []) {
    if (slot.model && !MODELS.has(String(slot.model)))
      fail(`blok "${b.name}", stage "${slot.stage}": nieznany model "${slot.model}" (dozwolone: ${[...MODELS].join(', ')})`);
    if (slot.effort && !EFFORTS.has(String(slot.effort)))
      fail(`blok "${b.name}", stage "${slot.stage}": nieznany effort "${slot.effort}" (dozwolone: ${[...EFFORTS].join(', ')})`);
  }
  for (const layer of b.data.orchestrate?.layers ?? [])
    if (layer.model && !MODELS.has(String(layer.model)))
      fail(`blok "${b.name}", warstwa "${layer.id}": nieznany model "${layer.model}"`);
}

// ── walidacje (OQ4 + ścieżki) ──────────────────────────────────────────────
if (always.length > 8)
  warn(`suma patterns.always = ${always.length} (>8) — zdegraduj coś na triggers/MCP:\n` +
    always.map((a) => `    ${a.path}  (${a.source})`).join('\n'));

// Wisząca ścieżka to twardy błąd, nie ostrzeżenie. Powód z praktyki (2026-08-11):
// literówka `convsentions-pattern.md` w bloku nestjs przeszła jako UWAGA, wylądowała
// w runtime.yml juz-ide-api-2 i /analyze traktował ją jako pozycję listy obowiązkowej —
// wzorzec „wczytywany" w każdym tasku, którego nikt nigdy nie przeczytał.
const patternSources = new Map();
for (const a of always) patternSources.set(a.path, a.source);
for (const t of triggers) for (const p of t.include) if (!patternSources.has(p)) patternSources.set(p, t.source);
const dangling = [...patternSources].filter(([p]) =>
  !existsSync(join(REPO, 'patterns', p)) && !existsSync(join(projectDir, p)));
// Wzorzec deklarujący `**Assumes**: <blok>` wymaga pojęć, których bez tego bloku
// w projekcie nie ma (command-handler-pattern mówi o agregatach 23 razy). Bez tej
// kontroli skład `[flat-service, ddd/cqrs]` dałby implementerowi instrukcję o modelu
// domenowym, którego projekt nie posiada — dokładnie to niedopasowanie, przed którym
// ADR 0008 miał chronić.
for (const [p, src] of patternSources) {
  const abs = existsSync(join(REPO, 'patterns', p)) ? join(REPO, 'patterns', p) : join(projectDir, p);
  if (!existsSync(abs)) continue;
  const m = readFileSync(abs, 'utf8').match(/^\*\*Assumes\*\*:\s*(.+)$/m);
  if (!m) continue;
  for (const dep of m[1].replace(/<!--[\s\S]*?-->/g, '').split(',').map((x) => x.trim().replace(/[`*]/g, '')))
    if (dep && !present.has(dep))
      fail(`wzorzec ${p} (wniesiony przez blok "${src}") zakłada blok "${dep}", którego nie ma w składzie.\n` +
        `  Dodaj "${dep}" do stack_blocks albo usuń wzorzec z bloku "${src}".`);
}

if (dangling.length)
  fail(`wiszące ścieżki wzorców (plik nie istnieje ani w ${join(REPO, 'patterns')}, ani w projekcie):\n` +
    dangling.map(([p, src]) => `    ${p}  ← blok "${src}"`).join('\n') +
    '\n  Popraw ścieżkę w bloku albo dodaj brakujący wzorzec.');

// Wspólny plik wyniku dwóch stage'ów panelu z RÓŻNYCH bloków to twardy błąd, gdy choć
// jeden z nich jest blokujący. Powód z praktyki (aegis-flow, 2026-10-10, potwierdzone
// trzy razy niezależnie): `threat-model` z python.yml (skip_if_exists) i lokalny,
// blokujący przegląd zakresu pisały do tego samego TM-{TASK_ID}.md — gdy threat-model
// szedł pierwszy, plik już istniał i blokująca kontrola była po cichu pomijana. To, czy
// bramka się odpali, zależało od kolejności bloków, a z zewnątrz wyglądało na sprawdzone.
// Stage'e nieblokujące z tą samą ścieżką (np. threat-model z python.yml i sveltekit.yml)
// przechodzą: skip_if_exists robi z nich jeden przebieg, nic się nie gubi.
const outputs = new Map();   // ścieżka → [{stage, source, blocking}]
for (const p of panel) {
  const s = p.node.toJSON?.() ?? {};
  if (!s.output) continue;
  const key = String(s.output).trim().replace(/^\.\//, '');
  if (!outputs.has(key)) outputs.set(key, []);
  outputs.get(key).push({ stage: s.stage, source: p.source, blocking: s.blocking === true });
}
const collisions = [...outputs].filter(([, list]) =>
  new Set(list.map((e) => e.source)).size > 1 && list.some((e) => e.blocking));
if (collisions.length)
  fail('stage\'e panelu z różnych bloków piszą do tego samego pliku, a co najmniej jeden jest blokujący —\n' +
    '  kolejność wykonania zdecydowałaby po cichu, czy blokująca kontrola się odpali:\n' +
    collisions.map(([path, list]) => `    ${path}\n` +
      list.map((e) => `      ← stage "${e.stage}" (blok "${e.source}")${e.blocking ? ' [blocking]' : ''}`).join('\n')).join('\n') +
    '\n  Daj stage\'owi blokującemu osobną ścieżkę output: (wzór: ./aegis-security → docs/security/scope-reviews/SR-{TASK_ID}.md).');

// ── emisja runtime.yml ─────────────────────────────────────────────────────
// Budowana przez Document API, nie sklejaniem stringów: komentarz `# source:` przy
// każdej pozycji jest jedynym śladem, z którego bloku coś przyszło, a węzły panelu
// i orchestrate przenoszone są z bloków razem z ich własnymi komentarzami.
// Do hasha wchodzi TEŻ treść tego skryptu. Powód, incydent 2026-08-16: `human_voice`
// jest defaultką zapisaną w kodzie (HUMAN_VOICE_DEFAULT), nie w żadnym bloku — więc
// commit d424fc5 zmienił kształt wyjścia, a hash liczony wyłącznie z bloków został ten
// sam. `--check` meldował „aktualny" trzem projektom, którym brakowało całej sekcji
// `human_voice:` (9920 B zamiast 10153 B), a audit-projects.mjs wpisał je do „bez
// zastrzeżeń". Strażnik, który przegapia zmianę generatora, pilnuje połowy wejścia.
//
// Hashujemy plik w całości, razem z komentarzami: edycja samego komentarza wywoła
// niepotrzebną rematerializację, ale wycinanie komentarzy z JS-a regexem jest zawodne
// (`//` żyje w stringach i regexach), a fałszywy alarm kosztuje jedno uruchomienie
// skryptu — fałszywy spokój kosztował trzy repozytoria bez sekcji.
const generatorSrc = readFileSync(fileURLToPath(import.meta.url), 'utf8');
const inputsDigest = () => createHash('sha256')
  .update(blocks.map((b) => b.src).join('\n') + aliasSrc + JSON.stringify([...paramsOut]) + JSON.stringify([...paramPatternsOut]) + JSON.stringify(taxonomy) +
    // ORC-181: zmiana `verifier_scope` w project.yml musi unieważnić runtime.yml (audyt widzi rozjazd); bez klucza hash jak dotąd.
    (verifierScope !== null ? '\nverifier_scope:' + verifierScope : '') + (agyReview ? '\nagy_review:true' : '') + (delegation ? '\ndelegation:' + JSON.stringify(delegation) : ''));
const hash = inputsDigest().update(generatorSrc).digest('hex').slice(0, 12);

// `inputs_hash` = ten sam hash BEZ źródła generatora (2026-10-10). Incydent: każda edycja
// tego pliku przestawiała `source_hash` we wszystkich projektach naraz, więc audyt
// flotowy pokazał 21/21 „runtime.yml nieaktualny" i prawdziwe sygnały (zmieniony blok,
// project.yml) utonęły w fałszywych alarmach. `source_hash` zostaje bez zmian (pilnuje
// też generatora — patrz wyżej); `inputs_hash` pozwala audytowi odróżnić „zmieniły się
// wejścia kompozycji" (BŁĄD) od „zmienił się tylko generator" (INFO).
const inputsHash = inputsDigest().digest('hex').slice(0, 12);

const doc = new YAML.Document({});
doc.commentBefore =
  ' GENERATED przez materialize-runtime.mjs (ADR 0008) — NIE edytuj ręcznie.\n' +
  ' Zmiany rób w blokach (claude-patterns/blocks/ lub .claude/blocks/) i odpal setup-project.sh.';

const flowSeq = (arr) => { const n = doc.createNode(arr); n.flow = true; return n; };
const quoted = (v) => { const n = doc.createNode(String(v)); n.type = 'QUOTE_DOUBLE'; return n; };

// Komentarz `# source:` idzie na KLUCZ sekcji, nie na jej wartość — inaczej ląduje
// wewnątrz mapy i wypycha komentarze, które blok napisał o sobie sam.
// `spaceBefore` odtwarza puste linie między sekcjami: runtime.yml czyta agent, więc
// czytelność wyniku jest funkcjonalna, nie kosmetyczna.
const tagSection = (key, comment) => {
  const pair = doc.contents.items.find((i) => String(i.key?.value ?? i.key) === key);
  if (!pair) return;
  if (typeof pair.key === 'string') pair.key = doc.createNode(key);   // klucze z .set() są zwykłymi stringami
  if (comment) pair.key.comment = comment;
  pair.key.spaceBefore = true;
};

doc.set('schema_version', 1);
doc.set('materialized_at', quoted(new Date().toISOString()));
doc.set('source_hash', quoted(hash));
doc.set('inputs_hash', quoted(inputsHash));
doc.set('stack_blocks', flowSeq(expanded));

const patternsMap = doc.createNode({});
const alwaysSeq = doc.createNode([]);
for (const a of always) {
  const n = doc.createNode(a.path);
  n.comment = ` source: ${a.source}`;
  alwaysSeq.add(n);
}
patternsMap.set('always', alwaysSeq);
const triggersSeq = doc.createNode([]);
for (const t of triggers) {
  const item = doc.createNode({ keywords: t.keywords, include: t.include });
  item.get('keywords', true).flow = true;
  item.commentBefore = ` source: ${t.source}`;
  triggersSeq.add(item);
}
patternsMap.set('triggers', triggersSeq);
doc.set('patterns', patternsMap);

const analyzeMap = doc.createNode({});
const panelSeq = doc.createNode([]);
for (const p of panel) {
  p.node.commentBefore = ` source: ${p.source}`;
  panelSeq.add(p.node);
}
analyzeMap.set('panel', panelSeq);
if (analyzeExit) {
  const exitNode = doc.createNode(analyzeExit);
  exitNode.comment = ` source: ${analyzeExitSrc}`;
  analyzeMap.set('exit', exitNode);
}
if (analyzeResolve) analyzeMap.set('resolve', analyzeResolve);
doc.set('analyze', analyzeMap);

// ── wkłady do warstw (layer_contributions) ────────────────────────────────
// `match` celuje w `tags` warstwy: "*:app" trafia w każdą warstwę otagowaną
// dowolnym stackiem i obszarem `app`. Wildcard tylko na całym segmencie — "ap*"
// nie jest wspierane celowo, bo dopasowanie po fragmencie to dokładnie ten błąd,
// który regexy `when:` popełniały na `auth` w `author`.
const matchesTag = (match, tag) => {
  const m = match.split(':'), t = tag.split(':');
  if (m.length > t.length) return false;              // "a:b:c" nie trafi w "a:b"
  return m.every((seg, i) => seg === '*' || seg === t[i]);
};

// Tag i `match` walidujemy wobec taksonomii — literówka w "api:aplication" po cichu
// przestałaby cokolwiek trafiać, a blok nadal twierdziłby, że wnosi wzorzec.
const checkTagLike = (value, where, allowStar) => {
  const parts = String(value).split(':');
  if (parts.length < 2 || parts.length > 3)
    fail(`${where}: "${value}" — format to <stack>:<obszar>[:<wariant>]`);
  const [stack, area] = parts;
  const okStack = (allowStar && stack === '*') || taxonomy.stacks.includes(stack);
  const okArea = (allowStar && area === '*') || taxonomy.areas.includes(area);
  if (!okStack) fail(`${where}: "${value}" — nieznany stack "${stack}" (dozwolone: ${taxonomy.stacks.join(', ')}${allowStar ? ', *' : ''})`);
  if (!okArea) fail(`${where}: "${value}" — nieznany obszar "${area}"; dopisz go do blocks/_taxonomy.yml, jeśli naprawdę brakuje`);
};

for (const c of contributions)
  checkTagLike(c.match, `blok "${c.source}": layer_contributions.match`, true);
for (const layerNode of (orch?.node.get('layers', true)?.items ?? []))
  for (const t of (layerNode.get('tags')?.toJSON?.() ?? []))
    checkTagLike(t, `blok "${orch.source}": warstwa "${layerNode.get('id')}" tags`, false);

// Warstwa obowiązkowa, której żaden `dirs:` nie istnieje w repo, zmusza implementera do
// wymyślenia sobie pracy, żeby coś oddać (aegis-flow na ml-pipeline: warstwa `processing`
// z intelligence/ i processing/, których projekt nie miał). Wykrywamy to przy materializacji,
// a nie w trakcie /orchestrate. Ostrzeżenie, nie błąd: task bywa właśnie tym, który katalog
// zakłada. `dirs` to wskazówki zakresu, nie ścieżki od roota (grant-flow: `domain/` żyje pod
// apps/api/src/contexts/*), więc dopasowujemy segment ścieżki w dowolnym miejscu.
const repoFiles = (() => {
  try {
    return execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'],
      { cwd: projectDir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 * 1024 * 1024 })
      .split('\n').filter(Boolean).map((f) => `/${f}`);
  } catch { return null; }   // nie repo gita — brak podstaw do oceny, pomijamy
})();
if (repoFiles) {
  const dirPresent = (d) => {
    const seg = `/${String(d).replace(/^\.\//, '').replace(/\/$/, '')}`;
    return repoFiles.some((f) => f.includes(`${seg}/`) || f.endsWith(seg));
  };
  for (const layerNode of (orch?.node.get('layers', true)?.items ?? [])) {
    const l = layerNode.toJSON?.() ?? {};
    const dirs = (Array.isArray(l.dirs) ? l.dirs : [l.dirs]).filter(Boolean);
    if (l.optional === true || !dirs.length || dirs.some(dirPresent)) continue;
    warn(`warstwa "${l.id}" (blok "${orch.source}") jest obowiązkowa, a żaden z jej dirs nie istnieje w repo: ` +
      `${dirs.join(', ')} — dodaj "optional: true" albo nadpisz dirs blokiem lokalnym`);
  }
}

if (orch && contributions.length) {
  const layersNode = orch.node.get('layers', true);
  const applied = new Set();
  for (const layerNode of layersNode?.items ?? []) {
    const tags = (layerNode.get('tags', false) ?? []).map?.(String)
      ?? (layerNode.get('tags')?.toJSON?.() ?? []);
    const id = String(layerNode.get('id') ?? '?');
    if (!tags.length) continue;                        // warstwa bez tagów jest nieosiągalna — patrz UWAGA niżej

    for (const [i, c] of contributions.entries()) {
      if (!tags.some((t) => matchesTag(String(c.match), String(t)))) continue;
      applied.add(i);
      for (const [field, values] of [['patterns', c.patterns], ['checks', c.checks]]) {
        if (!values?.length) continue;
        const prev = layerNode.get(field, true);
        const cur = prev?.toJSON?.() ?? [];
        const merged = [...new Set([...cur, ...values])];
        const node = flowSeq(merged);
        // Ślad AKUMULUJE źródła. Nadpisywanie komentarza gubiłoby wcześniejsze wkłady:
        // warstwa z dwoma wzorcami z dwóch bloków pokazywała tylko ten ostatni.
        const seen = (prev?.comment ?? '').trim().replace(/^\+/, '').split(/\s*\+/).filter(Boolean);
        node.comment = ` +${[...new Set([...seen, c.source])].join(' +')}`;
        layerNode.set(field, node);
      }
    }
  }
  // `final_gate: true` we wkładzie (TASK-ORC-LINT-DELEGATION-001): checks wkładu, który trafił w jakąś warstwę, wchodzą też do
  // `final_gate.checks` (bramka sprawdza CAŁĄ zmianę, także gdy analiza pominęła warstwę). Bez trafienia w warstwę nic nie
  // wchodzi: kompozycja bez takiej warstwy nie ma po co dostawać kontroli w bramce.
  {
    const fg = orch.node.get('final_gate', true);
    const extra = [...applied].map((i) => contributions[i]).filter((c) => c.final_gate === true).flatMap((c) => c.checks ?? []);
    if (extra.length && YAML.isMap(fg)) {
      const cur = fg.get('checks', true)?.toJSON?.() ?? [];
      const merged = [...new Set([...cur, ...extra])];
      const node = flowSeq(merged);
      const src = [...new Set([...applied].map((i) => contributions[i]).filter((c) => c.final_gate === true).map((c) => c.source))];
      node.comment = ` +${src.join(' +')}`;
      fg.set('checks', node);
    } else if (extra.length) {
      warn(`blok "${contributions.find((c) => c.final_gate)?.source}": final_gate: true, ale oś "${orch.source}" nie ma final_gate — checks nie weszły do bramki`);
    }
  }
  // Ostrzegamy per BLOK, nie per `match`. Blok nie wie, z jaką osią architektury
  // zostanie złożony, więc deklarowanie kilku wariantów (`*:app` i `*:api-surface`)
  // jest poprawne — trafi ten, który pasuje do wybranej osi. Ostrzeżenie przy każdym
  // nietrafionym wariancie byłoby szumem na każdej materializacji, a szum uczy
  // ignorowania ostrzeżeń. Milczy dopiero blok, z którego NIC nie weszło.
  const bySource = new Map();
  contributions.forEach((c, i) => {
    const e = bySource.get(c.source) ?? { hit: false, matches: [] };
    e.hit ||= applied.has(i);
    e.matches.push(c.match);
    bySource.set(c.source, e);
  });
  for (const [source, e] of bySource) {
    if (e.hit) continue;
    warn(`blok "${source}": żaden layer_contributions nie trafił w warstwę ` +
      `(match: ${e.matches.join(', ')}; warstwy osi "${orch.source}": ${
        (layersNode?.items ?? []).map((l) => `${l.get('id')}=[${(l.get('tags')?.toJSON?.() ?? []).join(',')}]`).join(' ') || 'BRAK TAGÓW'
      })`);
  }
} else if (contributions.length && !orch) {
  for (const c of contributions)
    warn(`blok "${c.source}": layer_contributions "${c.match}" — kompozycja nie ma osi architektury, nie ma czego wzbogacić`);
}

if (orch) doc.set('orchestrate', orch.node);
if (hooks.length) doc.set('hooks', flowSeq(hooks));
if (env.size) {
  const envMap = doc.createNode({});
  for (const [k, v] of env) {
    const node = quoted(v);
    node.comment = ` source: ${envSrc.get(k)}`;
    envMap.set(k, node);
  }
  doc.set('env', envMap);
}
if (Object.values(overlay).some((v) => v.length)) {
  const ovMap = doc.createNode({});
  for (const key of ['agents', 'patterns', 'rules'])
    if (overlay[key].length) ovMap.set(key, flowSeq(overlay[key]));
  doc.set('overlay', ovMap);
}
// Kolekcja RAG mieszkała dotąd w osobnym .claude/config/knowledge.json — drugim pliku
// konfiguracyjnym obok runtime.yml, o którym trzeba było pamiętać. Źródłem jest teraz
// project.yml (`knowledge_collection`), a runtime.yml niesie wynik jak resztę planu.
const knowledgeCollection = proj.project?.knowledge_collection ?? null;
if (knowledgeCollection) {
  const kMap = doc.createNode({ collection: knowledgeCollection });
  doc.set('knowledge', kMap);
}
// ORC-181: zakres oceny weryfikatora warstwy. Tylko przy kluczu w project.yml (jawne `full` też trafia do pliku: widać, że projekt
// zdecydował); bez klucza runtime.yml jest bajt w bajt taki jak przed zmianą.
if (verifierScope !== null) {
  const vsNode = doc.createNode(verifierScope);
  vsNode.comment = ' project.yml → verifier_scope: full | completeness (zakres oceny weryfikatora warstwy, ORC-181)';
  doc.set('verifier_scope', vsNode);
}
if (agyReview) {
  const agyNode = doc.createNode(true);
  agyNode.comment = ' project.yml → agy_review: agy recenzuje fazy /analyze i /orchestrate (ORC-183)';
  doc.set('agy_review', agyNode);
}
if (delegation) {
  const delegationNode = doc.createNode(delegation);
  delegationNode.commentBefore = ' project.yml → delegation: kto recenzuje fazy /analyze i /orchestrate (TASK-MULTI-AGENT-007)';
  doc.set('delegation', delegationNode);
}
// Rejestr języka dla tekstu, który czyta CZŁOWIEK (otwarte pytania, synteza, raport
// końcowy, uzasadnienia decyzji). NIE jest kluczem bloku: stack nie ma zdania o tym,
// jakim językiem mówi się do użytkownika — to cecha odbiorcy, nie frameworka. Dlatego
// default siedzi tutaj, a project.yml (`project.human_voice`) go nadpisuje.
const humanVoice = { ...HUMAN_VOICE_DEFAULT, ...(proj.project?.human_voice ?? {}) };
{
  const hvMap = doc.createNode({});
  for (const [k, v] of Object.entries(humanVoice)) {
    hvMap.set(k, Array.isArray(v) ? flowSeq(v) : v);
  }
  doc.set('human_voice', hvMap);
}
if (taxonomy.stacks.length || taxonomy.areas.length) {
  const tMap = doc.createNode({});
  for (const key of ['stacks', 'areas']) {
    const seq = doc.createNode([]);
    for (const v of taxonomy[key]) {
      const n = doc.createNode(v);
      if (taxSource.get(v) === 'projekt') n.comment = ' projekt';
      seq.add(n);
    }
    tMap.set(key, seq);
  }
  if (Object.keys(taxonomy.variants_seen).length) {
    const vMap = doc.createNode({});
    for (const [area, list] of Object.entries(taxonomy.variants_seen)) vMap.set(area, flowSeq(list));
    tMap.set('variants_seen', vMap);
  }
  doc.set('taxonomy', tMap);
}
if (paramsOut.size) {
  // Rozwinięte parametry (globy → konkretne pliki) wchodzą do wyniku, żeby było widać,
  // co realnie dostanie stage — a nie tylko wzorzec, z którego to policzono.
  const pMap = doc.createNode({});
  for (const [block, values] of paramsOut) pMap.set(block, doc.createNode(values));
  doc.set('params', pMap);
}
if (paramPatternsOut.size) {
  // Surowe wzorce parametrów ścieżkowych (patrz pętla parametrów). `params` niesie migawkę
  // rozwiniętą w chwili setupu; to jest źródło prawdy dla rozwinięcia w chwili analizy.
  const gMap = doc.createNode({});
  for (const [block, byParam] of paramPatternsOut) gMap.set(block, doc.createNode(byParam));
  doc.set('params_globs', gMap);
}
if (verification) doc.set('verification', verification.node);
if (reqEcc) doc.set('requires_ecc', reqEcc.node);
if (ralph) doc.set('ralphinho', ralph.node);
if (budgets.size) {
  const bMap = doc.createNode({});
  for (const [slot, s] of budgets) {
    const node = doc.createNode(Object.fromEntries(s.fields));
    node.flow = true;
    bMap.set(slot, node);
    bMap.get(slot, true).comment = ` source: ${s.source}`;
  }
  doc.set('budgets', bMap);
}

for (const [key, src] of [
  ['patterns', null], ['analyze', null],
  ['orchestrate', orch ? ` source: ${orch.source}` : null],
  ['hooks', null], ['env', null], ['overlay', null], ['params', null],
  ['params_globs', ' wzorce parametrów (glob/wykluczenia) — /analyze rozwija je w chwili startu'],
  ['knowledge', ' project.yml → knowledge_collection'],
  ['verifier_scope', null],
  ['agy_review', null],
  ['delegation', null],
  ['human_voice', ' język tekstu dla człowieka; nadpisz w project.yml → human_voice'],
  ['taxonomy', ' rdzeń blocks/_taxonomy.yml + .claude/taxonomy.yml projektu'],
  ['verification', verification ? ` source: ${verification.source}` : null],
  ['requires_ecc', reqEcc ? ` source: ${reqEcc.source}` : null],
  ['ralphinho', ralph ? ` source: ${ralph.source}` : null],
  ['budgets', null],
]) tagSection(key, src);

// Osie tuż pod stack_blocks — czytelniej tam niż w nagłówku pliku.
const axesLine = `# osie: ${blocks.map((b) => `${b.name}=${axisOf(b) ?? '?'}`).join(', ')}\n`;
const text = doc.toString({ lineWidth: 0, flowCollectionPadding: false })
  .replace(/^(stack_blocks:.*\n)/m, `$1${axesLine}`);

const dst = join(projectDir, '.claude/config/runtime.yml');

if (CHECK) {
  const cur = existsSync(dst)
    ? readFileSync(dst, 'utf8').match(/^source_hash:\s*"?([a-f0-9]+)"?/m)?.[1]
    : null;
  // Linia `inputs_hash: …` jest maszynowo czytana przez audit-projects.mjs; exit code
  // i reszta komunikatów bez zmian.
  if (cur === hash) {
    console.log(`  runtime.yml aktualny (hash ${hash}, ${expanded.length} bloków)\n  inputs_hash: ${inputsHash}`);
    process.exit(0);
  }
  console.error(`  inputs_hash: ${inputsHash}`);
  console.error(cur
    ? `  ROZJAZD: runtime.yml ma hash ${cur}, bloki dają ${hash}\n` +
      `  → node scripts/materialize-runtime.mjs ${projectDir}`
    : `  BRAK runtime.yml (albo bez source_hash) — bloki dają ${hash}\n` +
      `  → node scripts/materialize-runtime.mjs ${projectDir}`);
  process.exit(1);
}

mkdirSync(dirname(dst), { recursive: true });
writeFileSync(dst, text);
console.log(`  runtime.yml: ${expanded.length} bloków [${expanded.join(', ')}], hash ${hash}` +
  (paramsOut.size ? `, params: ${[...paramsOut.keys()].join(', ')}` : ''));

// ── manifest instalacji (ADR 0007 D1, K66) ─────────────────────────────────
// `runtime.yml` odpowiada na pytanie „jaki jest plan", ale nie na „z jakiego stanu
// centrali ten plan powstał". `source_hash` zamyka tylko treść bloków — zmiana skryptów,
// szablonów czy schematu kontraktu jest dla niego niewidoczna, więc repo z aktualnym
// hashem potrafiło być zainstalowane z commita sprzed dwóch miesięcy i nikt tego nie
// widział (audyt 2026-09-07, A2). Manifest datuje instalację i przypina ją do commita
// claude-patterns; `audit-projects.mjs` porównuje go ze stanem bieżącym.
//
// Powstaje TU, a nie w `setup-project.sh` (jak zakładał ADR w wersji proposed): setup
// odpala się raz przy podłączeniu projektu, materializacja przy każdej zmianie
// kompozycji — manifest zapisany tylko przez setup byłby przestarzały od pierwszej
// rematerializacji. Zapis jest ostatnim krokiem po `runtime.yml`, więc odzwierciedla
// stan faktyczny, nie zamiar (ADR 0007 D1: „idempotentnie i na końcu przebiegu").
//
// Nieśledzony przez gita (ADR 0007 D1 / ADR 0006 D3): niesie SHA CUDZEGO repozytorium,
// więc w diffie satelity byłby szumem bez odbiorcy.
const gitIn = (cwd, args) => {
  try { return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); }
  catch { return null; }
};

const patternsSha = gitIn(REPO, ['rev-parse', '--short', 'HEAD'])?.trim() ?? 'unknown';
const patternsStatus = gitIn(REPO, ['status', '--porcelain']);
const patternsDirty = patternsStatus === null ? null : patternsStatus.trim().length > 0;

// Wersja kontraktu = `version:` z METADATA.yml centrali. Świadomie NIE osobny licznik:
// ADR 0007 D3 chce jednocyfrowej liczby kontraktów, a osobny numer, który trzeba pamiętać
// o podbiciu, jest dokładnie tym rytuałem, przed którym ten ADR ostrzega. Porównanie
// robi `audit-projects.mjs`: rozjazd MAJOR = błąd (format się zmienił), reszta = informacja.
let contractVersion = 'unknown';
try {
  contractVersion = String(YAML.parse(readFileSync(join(REPO, 'METADATA.yml'), 'utf8'))?.version ?? 'unknown');
} catch { /* brak METADATA.yml — manifest i tak powstaje, audyt zgłosi `unknown` */ }

const installedDst = join(projectDir, '.claude/config/installed.yml');
writeFileSync(installedDst,
  '# Manifest instalacji (ADR 0007 D1) — generuje scripts/materialize-runtime.mjs.\n' +
  '# NIE edytuj ręcznie i nie commituj: opisuje stan CENTRALI w momencie materializacji.\n' +
  '# Czyta go scripts/audit-projects.mjs (ADR 0007 D2).\n' +
  'schema_version: 1\n' +
  `claude_patterns_sha: "${patternsSha}"\n` +
  `claude_patterns_dirty: ${patternsDirty === null ? 'null' : patternsDirty}\n` +
  `contract_version: "${contractVersion}"\n` +
  `materialized_at: "${new Date().toISOString()}"\n` +
  `blocks_hash: "${hash}"\n`);
console.log(`  installed.yml: claude-patterns ${patternsSha}${patternsDirty ? ' (dirty)' : ''}, kontrakt ${contractVersion}`);

// Wykluczenie idempotentne, tym samym mechanizmem co `broadcast.yml` z ADR 0006 D3:
// `.git/info/exclude` zamiast `.gitignore`, bo to decyzja lokalnej instalacji, a nie
// repozytorium — `.gitignore` byłby zmianą śledzoną w cudzym projekcie.
const gitDir = gitIn(projectDir, ['rev-parse', '--git-dir'])?.trim();
if (gitDir) {
  const excludePath = join(gitDir.startsWith('/') ? gitDir : join(projectDir, gitDir), 'info/exclude');
  try {
    const cur = existsSync(excludePath) ? readFileSync(excludePath, 'utf8') : '';
    if (!cur.split('\n').some((l) => l.trim() === '.claude/config/installed.yml')) {
      mkdirSync(dirname(excludePath), { recursive: true });
      writeFileSync(excludePath, cur + (cur.endsWith('\n') || !cur ? '' : '\n') + '.claude/config/installed.yml\n');
    }
  } catch (e) { warn(`nie udało się dopisać installed.yml do .git/info/exclude: ${e.message}`); }
}

// ── warstwa lokalna routingu wzorców ───────────────────────────────────────
// hooks/lib/pattern-routing.generated.js powstaje WYŁĄCZNIE z blocks/**.yml centrali
// (scripts/generate-pattern-routing.mjs czyta tylko REPO/blocks) i jest współdzielony
// przez każde repo symlinkujące hooks/. Blok lokalny nie miał więc jak wnieść ani
// jednej reguły: dla `./geo`, obecnego w czterech juz-ide-api,
// `grep -c geo pattern-routing.generated.js` dawał 0.
//
// Co przez to nie działało: trigger słów kluczowych z runtime.yml owszem, bo czytają
// go /analyze i /orchestrate — ale bramki hookowe (check-patterns-read,
// check-delegation, check-subagent-pattern-reads) były na te pliki ślepe. Bramka
// stała tam, gdzie agent współpracuje, i znikała tam, gdzie mógłby ją obejść.
//
// Reguł lokalnych nie wolno dopisać do pliku centralnego — pojechałyby do wszystkich
// projektów. Projekt dostaje własną warstwę obok runtime.yml, a lib/pattern-routing.js
// dokłada ją PRZED regułami centralnymi: blok lokalny opisuje ten jeden stack, więc
// jest bardziej specyficzny z definicji.
const localRouting = { paths: [], filenames: [] };
const routingErrors = [];

for (const b of blocks) {
  if (!b.name.startsWith('./')) continue; // centralne obsługuje generate-pattern-routing.mjs
  const routing = b.doc.toJS?.()?.pattern_routing;
  if (!routing) continue;

  for (const kind of ['paths', 'filenames']) {
    for (const rule of routing[kind] ?? []) {
      if (!rule.match || !rule.pattern) {
        routingErrors.push(`blok "${b.name}": pattern_routing.${kind} — wpis bez "match" albo "pattern"`);
        continue;
      }
      // Wisząca ścieżka to reguła, która zablokuje edycję i każe przeczytać plik,
      // którego nie ma — gorsze niż brak reguły (ta sama kontrola co w generatorze).
      // Trzecia gałąź (K46, TASK-KAIZEN-001): wzorzec lokalny spoza symlinkowanych
      // kategorii (`.claude/knowledge/patterns-local/…`) niesie już PEŁNĄ ścieżkę od
      // roota projektu — ten sam przypadek co dangling-check dla patterns.always
      // (linie ~516-517) i K02 w verify-project-setup.mjs.
      if (!existsSync(join(REPO, 'patterns', rule.pattern)) &&
          !existsSync(join(projectDir, '.claude/knowledge/patterns', rule.pattern)) &&
          !existsSync(join(projectDir, rule.pattern)))
        routingErrors.push(`blok "${b.name}": pattern_routing wskazuje "${rule.pattern}" — nie ma takiego wzorca`);
      if (kind === 'filenames') {
        try { new RegExp(rule.match); }
        catch (e) { routingErrors.push(`blok "${b.name}": "${rule.match}" nie jest poprawnym regexem — ${e.message}`); }
      }
      localRouting[kind].push({ match: rule.match, pattern: rule.pattern, source: b.name });
    }
  }
}

if (routingErrors.length) fail('pattern_routing w bloku lokalnym:\n  ' + routingErrors.join('\n  '));

// „first match wins" — dłuższe dopasowanie jest bardziej specyficzne, przy równej
// długości alfabetycznie, żeby wynik był identyczny przy każdym uruchomieniu.
const bySpec = (a, b) => b.match.length - a.match.length || a.match.localeCompare(b.match);
localRouting.paths.sort(bySpec);
localRouting.filenames.sort(bySpec);

const routingDst = join(projectDir, '.claude/config/pattern-routing.local.json');
const routingCount = localRouting.paths.length + localRouting.filenames.length;
if (routingCount) {
  writeFileSync(routingDst, JSON.stringify({
    _generated_by: 'scripts/materialize-runtime.mjs — NIE edytuj ręcznie',
    _source: 'sekcje pattern_routing: w .claude/blocks/*.yml tego projektu',
    ...localRouting,
  }, null, 2) + '\n');
  console.log(`  pattern-routing.local.json: ${routingCount} reguł z bloków lokalnych`);
} else if (existsSync(routingDst)) {
  // Blok przestał wnosić routing — zostawienie starego pliku dałoby bramkę bez źródła,
  // czyli dokładnie ten dryf rejestru, którego pilnujemy gdzie indziej.
  rmSync(routingDst);
  console.log('  pattern-routing.local.json: usunięty (bloki lokalne nie wnoszą już routingu)');
}
