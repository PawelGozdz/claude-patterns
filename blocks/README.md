# `blocks/` — jednostki kompozycji stacku (ADR 0008)

**Status: wdrożone (ADR 0008, 2026-08-12).** Stary tor — `/analyze-ddd`,
`/orchestrate-ddd`, `presets/`, `patterns/_stack-defaults/` — jest usunięty; to jedyny
tor, jaki dziś istnieje. `stack_blocks:` w `project.yml` → `scripts/materialize-runtime.mjs`
(wołany przez `setup-project.sh`) skleja te pliki w `<projekt>/.claude/config/runtime.yml`
→ silniki `/analyze` i `/orchestrate` czytają wyłącznie ten wynik. Który projekt ma dziś
jaki skład i czy jego `runtime.yml` jest aktualny względem centrali — `node
scripts/audit-projects.mjs` (fleet audit), nie ten plik.

Projekt deklaruje skład jedną linią w `project.yml`:

```yaml
stack_blocks: [nestjs, ddd, kysely]          # alias `ddd` = pełny zestaw ddd/*
stack_blocks: [nestjs, zod, typeorm]         # projekt bez DDD (np. sso)
stack_blocks: [nestjs, ddd/core, kysely]     # granularnie, bez cqrs/events/acl
stack_blocks: [nestjs, ./moj-blok]           # `./` = blok lokalny z .claude/blocks/
```

## Schemat bloku

```yaml
name: <nazwa>                # płaska (nestjs) lub namespace (ddd/core)
axis: framework|architecture|persistence|validation|security|process|ui  # jedna oś na blok
requires: []                 # zależności; brak = twardy błąd materializacji

patterns:                    # półka 1 i 2 (patrz niżej)
  always: [<ścieżka>.md]     # doklejane do KAŻDEGO taska — trzymaj malutkie
  triggers:
    - keywords: [<słowo>]
      include: [<ścieżka>.md]

overlay:                     # co setup symlinkuje do .claude/ projektu
  agents: []                 # katalogi z agents/
  patterns: []               # katalogi z patterns/
  rules: []                  # katalogi z rules/
  hooks: []                  # hooki do settings.json

env: {}                      # zmienne środowiskowe per projekt

params:                      # parametry wypełniane przez projekt (project.yml → block_params)
  <nazwa>:
    type: path|path[]|string|string[]   # path/path[] = walidowane i rozwijane przy materializacji
    required: true|false                # brak wymaganego = twardy błąd setupu
    default: <wartość>
    doc: "<do czego to służy>"          # trafia do komunikatu błędu
# W treści bloku odwołujesz się przez ${nazwa}. Podstawienie całej wartości
# (`corpus: "${canon}"`) wstawia listę; wewnątrz zdania interpoluje się tekstowo.

analyze:                     # sloty panelu /analyze
  panel:
    - { stage: <id>, agent: "<agent>", when: "<regex>", advisory: true,
        model: opus|sonnet|haiku, effort: max|medium|low, blocking: true }
    # model/effort nadpisują frontmatter agenta — jedyny sposób, żeby podnieść model
    # agentowi spoza repo (ecc:*). Polityka domyślna: zbieranie → haiku, przygotowanie
    # materiału i implementacja → sonnet, OCENA i synteza → opus.
  exit: PAUSE|CONTINUE       # PAUSE = twarda bramka approval (wnosi ddd/core)

orchestrate:                 # sloty /orchestrate
  layers:
    # checks: skrypty repo odpalane przez verify tej warstwy PRZED czytaniem kodu;
    #         werdykt z kodu wyjścia, brak skryptu = pominięty + zaraportowany.
    #         wpis `shadow:<skrypt>` (bez spacji) to kontrola w trybie cienia (ORC-156): biegnie jak zwykły check, ale
    #         wynik idzie do `shadowLint` i telemetrii (`step.checks`), nie do `lint`, i nie cofa warstwy do implementera.
    # optional + create_when: warstwa warunkowa. create_when to REGEX (bez rozróżniania wielkości liter),
    # liczony przez orchestrate-prepare po haystacku: wartości frontmattera + treść taska i analizy. Alternatywy
    # przez "|"; zdanie prozą nie trafia nigdy (prepare ostrzega, ORC-113).
    - { id: <id>, dirs: [<dir>/], agent: "<agent>",
        checks: ["<npm-script>"], optional: true, create_when: "<słowo1|słowo2|\\bfraza\\b>" }
  inner_loop: { verify: "<agent>", max_attempts: N, on_max: ESCALATE_AND_HALT }
  final_gate: { agent: "<agent>", on_fail: ESCALATE_AND_HALT }
  exit: STAGE_NOT_COMMIT

budgets:                     # limity wykonania (OQ3: przy konflikcie wygrywa niższy)
  <slot>: { max_tool_calls: N, on_limit: emit-partial }
```

Wszystkie sekcje opcjonalne — blok bez `analyze:` nie dotyka panelu.

## Trzy półki doboru wzorców (OQ4)

1. **`patterns.always`** — twardy rdzeń, wczytywany w 100% tasków. Tylko to, czego
   pominięcie jest groźne (security, konwencje). Materializacja ostrzega przy >8
   pozycjach sumarycznie — sygnał, żeby coś zdegradować na półkę 2 lub 3.
2. **`patterns.triggers`** — deterministyczne doczytki po słowach-kluczach.
3. **MCP `retrieve_patterns`** — cała reszta, dobierana semantycznie per task
   (sekcje ✅/❌ we wzorcach + tagi bloków z D5).

Agenta-proxy decydującego per task NIE budujemy — rozstrzygnięte w OQ4 ADR 0008.

## Osie (`axis:`)

Każdy blok deklaruje dokładnie jedną oś — `framework`, `architecture`, `persistence`,
`validation`, `security`, `process` lub `ui` (od ADR 0010: reguły wyglądu ekranów). Oś odpowiada na pytanie „co ten blok reprezentuje
w składzie projektu", niezależnie od tego, co konkretnie wnosi (wzorce, agentów, warstwy).

Warstwy orchestracji (`orchestrate.layers`) należą wyłącznie do osi `architecture` —
to architektura projektu (układ katalogów, granice modułów) decyduje o tym, jak dzieli
się praca implementacyjna, nie framework czy warstwa persystencji. Reguła jest
**egzekwowana przy materializacji** (`scripts/materialize-runtime.mjs`), nie jest
konwencją do zapamiętania: blok spoza osi `architecture`, który deklaruje `layers`,
przerywa materializację twardym błędem. Nadal obowiązuje wcześniejsza zasada — dokładnie
jeden blok w całym składzie może wnieść `orchestrate.layers`.

`axis: architecture` nie zobowiązuje bloku do deklarowania warstw — `ddd/cqrs`,
`ddd/events`, `ddd/acl` i `nx-monorepo` są blokami osi architektury bez `layers`;
warstwy wnosi tylko ten jeden blok w składzie, który je faktycznie definiuje.

## `layer_contributions:` — wzbogacenie CUDZEJ warstwy

Warstwy wnosi wyłącznie oś `architecture`, więc blok walidacji czy persystencji nie
miał jak dołożyć swojego wzorca ani bramki do warstwy aplikacji. Miał dwie drogi: przejąć
całą oś architektury (blokując wymianę architektury pod sobą) albo zrezygnować. Wkłady
rozwiązują to bez naruszania zasady „jeden blok wnosi warstwy".

Warstwa deklaruje, czym jest — przez `tags:`; blok spoza osi celuje w nią przez `match:`:

```yaml
# blocks/ddd/layers.yml (oś architektury) — warstwa mówi, czym jest
layers:
  - { id: application, dirs: [application/], agent: "domain-application-implementer",
      tags: ["api:app"],
      role: "Przypadki użycia: handlery komend i zapytań orkiestrujące domenę." }

# blocks/zod.yml (oś walidacji) — wkład celuje po tagu
layer_contributions:
  - match: "*:app"
    patterns: [infrastructure/controller-schema-pattern.md]
    checks: ["validate:schemas"]
```

Wynik w `runtime.yml` — warstwa `application` dostaje `patterns` i `checks` ze śladem
pochodzenia:

```yaml
- { id: application, ..., patterns: [infrastructure/controller-schema-pattern.md] } # +zod
```

**Reguły:**

- `match` ma format `<stack|*>:<obszar|*>[:<wariant|*>]`. Gwiazdka zastępuje **cały
  segment** — `ap*` nie działa celowo, bo dopasowanie po fragmencie to dokładnie ten
  błąd, przez który regex `auth` łapał `author`.
- `match` krótszy niż tag trafia w jego prefiks: `*:app` trafia w `api:app` i w
  `data:app:ingestion`. Odwrotnie nie — `*:app:async` nie trafi w `api:app`.
- Stack i obszar są walidowane wobec `blocks/_taxonomy.yml`. Literówka w `api:aplication`
  przerywa materializację, zamiast po cichu nic nie trafiać.
- Scalanie to **unia** z tym, co warstwa ma już u siebie — wkład niczego nie nadpisuje.
- Blok, z którego **żaden** wkład nie trafił, dostaje ostrzeżenie z listą dostępnych
  tagów. Pojedynczy nietrafiony `match` jest cichy: blok nie wie, z jaką osią zostanie
  złożony, więc deklarowanie wariantów (`*:app` i `*:api-surface`) jest poprawne.
- Warstwa **bez** `tags:` jest nieosiągalna dla wkładów. To dopuszczalne, ale świadome —
  jeśli piszesz nową oś architektury, otaguj warstwy.

`role:` nie ma związku z celowaniem — to jedno zdanie dla implementera, wstawiane do
jego promptu przez `/orchestrate` (sekcja 1a). `id: implementation` nie mówi agentowi
niczego o tym, czego się od niego oczekuje.

## `extends:` — lokalny wariant bloku centralnego

Blok lokalny (`.claude/blocks/*.yml`) może dziedziczyć po centralnym i zmienić tylko to,
co go różni. Bez tego projekt chcący wyłączyć jeden stage panelu musiał forkować cały
blok i utrzymywać kopię, która po cichu rozjeżdża się z centralą.

```yaml
# .claude/blocks/nestjs-lite.yml
name: ./nestjs-lite
extends: nestjs
analyze:
  panel:
    - { stage: threat-model, drop: true }                      # usuń odziedziczony stage
    - { stage: tech-analysis, agent: "ecc:code-architect" }    # nadpisz po `stage`
    - { stage: perf-check, agent: "ecc:performance-optimizer", when: "perf" }  # dodaj nowy
```

Reguły scalania (baza ← lokalny):

| Sekcja | Zachowanie |
|---|---|
| `patterns.*`, `overlay.*`, `hooks` | suma, bez duplikatów |
| `patterns.remove` | lista ścieżek usuwanych z CAŁEJ kompozycji (z `always`, `triggers[].include` i `layer_contributions[].patterns`), także tych wniesionych przez blok bazowy — tak wycina się odziedziczone wzorce, których projekt nie chce (np. GPU z `ml-pipeline`). Pusty po usunięciu trigger zostaje, ale nic nie dokłada. Działa w `extends` od 2026-10-10; wcześniej `remove` bloku dziedziczącego był po cichu gubiony |
| `analyze.panel` | pozycja o tym samym `stage` zastępuje bazową; nowe dochodzą na koniec; `drop: true` usuwa |
| `analyze.exit` | lokalny wygrywa, gdy podany |
| `orchestrate`, `env`, `budgets`, `params`, `requires_ecc`, `ralphinho` | lokalna sekcja wygrywa w całości |

**Jeden poziom dziedziczenia.** Blok dziedziczący po bloku, który sam używa `extends`,
przerywa materializację. Łańcuch zamieniłby kompozycję w labirynt, w którym pytanie
„skąd wziął się ten stage" przestaje mieć tanią odpowiedź — a `# source:` w `runtime.yml`
wskazywałby wyłącznie ostatnie ogniwo.

## Blok opisujący użycie biblioteki a repo, które ją buduje

`ddd/core` nie jest generycznym blokiem „DDD w ogóle" — jego wzorce mają 68 odwołań do
`@vytches/ddd` i zakładają jej klasy bazowe. Blok deklaruje to jawnie w parametrach
(`ddd_library`, `ddd_library_min_version`), a weryfikator projektu sprawdza, czy ta
biblioteka faktycznie jest w `package.json`.

Stąd reguła, która obowiązuje szerzej niż ten jeden przypadek: **repozytorium, które
BUDUJE bibliotekę, nie bierze bloku opisującego jej UŻYCIE.** `vytches-ddd` zostaje na
`[ts-library, library-layers, nx-monorepo]` i nie dokłada `ddd/core`, bo wzorce mówiące
„rozszerz `AggregateRoot` z `@vytches/ddd`" są instrukcją dla konsumenta, nie dla autora.
Wzięcie ich tam byłoby założeniem samego siebie.

Nie rozdzielamy przy tym „pojęć DDD" od biblioteki: rozbicie oznaczałoby przepisanie 68
miejsc pod hipotezę użycia kiedyś innego frameworka. Obowiązuje ta sama reguła co przy
wzorcach — uniwersalne dopiero po drugim realnym użyciu.

## Domyślne zachowanie silników (poza blokami)

- Synteza panelu `/analyze` zawsze kończy się agentem `tech-lead` (szkielet silnika,
  nie slot bloku).
- Brak `.claude/config/runtime.yml` = silniki odmawiają startu.
- Projekt bez żadnego bloku z `orchestrate.layers` dostaje jedną generyczną warstwę
  implement→verify.
- `project.verifier_scope: full | completeness` w `project.yml` (ORC-181) nie jest blokiem ani `block_params`,
  tylko kluczem projektu jak `knowledge_collection`: materializator przenosi go do klucza najwyższego poziomu
  `runtime.yml`. `completeness` = weryfikator warstwy sprawdza wyłącznie kompletność zadania i nie dostaje kart
  reguł (kod sprawdzają sondy i bramka końcowa, która zostaje bez zmian). Brak klucza = `full`; inna wartość to
  twardy błąd materializacji. Szczegóły i kryterium wycofania: `docs/tasks/TASK-ORC-VERIFIER-COMPLETENESS-001.md`.

## Konwencje zapisu

- **Cytuj wartości z dwukropkiem**: `id: "api:tests"`, nie `id: api:tests`. Od przejścia
  na prawdziwy parser (2026-08-11) obowiązują reguły YAML — w zapisie inline `{ id: api:tests }`
  dwukropek bez cudzysłowu bywa czytany jako zagnieżdżony klucz.
- **Nieznany klucz najwyższego poziomu = ostrzeżenie przy materializacji.** Wcześniej
  taka literówka znikała bez śladu; teraz materializacja wypisuje nazwę bloku i klucza.
  Klucze `extends`, `layer_contributions`, `tags` są zarezerwowane — deklaracja przechodzi
  z ostrzeżeniem, ale nic jeszcze nie robi.

## Konwencje ścieżek

- `patterns.*` — względne do `claude-patterns/patterns/` (jak w `_stack-defaults/`).
- Ścieżki są walidowane przy materializacji i przy reseedzie (wiszące odwołanie =
  jawne ostrzeżenie, nie cicha omisja).
- Bloki lokalne (`.claude/blocks/*.yml` w projekcie) używają identycznego schematu;
  ich ścieżki wskazują do wnętrza projektu.

## `overlay:` — od deklaracji bloku do plików projektu

`overlay:` nie jest opisem; to lista rzeczy, które `scripts/setup-project.sh` ma
faktycznie umieścić w projekcie po materializacji `runtime.yml`:

| pole | co się z nim dzieje | kto to robi |
|---|---|---|
| `agents:` | katalogi z `agents/` → symlinki plików w `<projekt>/.claude/agents/` | `setup-project.sh` (`link_overlay_agents`) |
| `patterns:` | katalogi z `patterns/` → symlinki w `<projekt>/.claude/knowledge/patterns/` | `setup-project.sh` |
| `rules:` | katalogi z `rules/` → symlinki w `<projekt>/.claude/rules/` | `setup-project.sh` (`link_overlay_rules`) |
| `hooks:` | wpisy w `<projekt>/.claude/settings.json` | `scripts/sync-runtime-hooks.mjs --apply`, wołany z `setup-project.sh` |

Hooki są jedynym polem, które nie kończy się symlinkiem: hook musi być
zarejestrowany na zdarzeniu (`PreToolUse`, `SubagentStop`, …), a to wpis w
`settings.json`. `sync-runtime-hooks.mjs` dopisuje **wyłącznie brakujące** wpisy,
zostawia istniejące i ich kolejność (settings.json bywa ręcznie dostrojony), a przed
zapisem robi kopię `settings.json.bak`. Uruchamiany osobno przydaje się przy naprawie
pojedynczego projektu:

```bash
node scripts/sync-runtime-hooks.mjs <projekt>            # dry-run: co brakuje
node scripts/sync-runtime-hooks.mjs <projekt> --apply    # dopisz brakujące
```

Braki w tym miejscu wychodzą też z `scripts/verify-project-setup.mjs` (i z
`audit-projects.mjs`, który go woła) jako „hook deklarowany w runtime.yml, ale nie ma
go w settings.json". Warstwa globalna ma swój odpowiednik: `hooks/hooks.json` →
`~/.claude/settings.json` przez `scripts/sync-global-hooks.mjs` (wołany z
`setup-global.sh`, audyt: `--check`).

## Bloki i aliasy

| blok | oś | wnosi | requires |
|---|---|---|---|
| `nestjs` | framework | konwencje, security, error-handling, logger, testing-pyramid; panel: threat-model + architekt + backend-expert | — |
| `node` | framework | jak `nestjs`, dla czystych serwisów Node/TS bez NestJS (iam, ai-os-bot) | — |
| `flutter` | framework | konwencje, wzorce riverpod/dio/navigation/freezed/testing; panel: threat-model | — |
| `clean-arch` | architektura | Flutter Clean Architecture: agenci (implementer + advisory/VETO verifiers), warstwy domain/application?/data/presentation, bramka PAUSE | — |
| `ddd/core` | architektura | domain-errors, wzorce domenowe, agenci DDD + VETO, bramka PAUSE, warstwy orchestracji; parametry: `ddd_library` (domyślnie `@vytches/ddd`), `ddd_library_min_version` | — |
| `ddd/cqrs` | architektura | wzorce command/query handlerów | `ddd/core` |
| `ddd/events` | architektura | outbox, integration events | `ddd/core` |
| `ddd/acl` | architektura | ACL Registry, komunikacja cross-context | `ddd/core`, `ddd/events` |
| `flat-service` | architektura | płaski serwis bez DDD: 2 warstwy (implementation→testing), verify `ecc:typescript-reviewer`, gate `ecc:security-reviewer` | — |
| `kysely` | persystencja | wzorce infrastruktury persystencji | — |
| `zod` | walidacja | wzorzec schematów wejścia na granicach HTTP/API | — |
| `approval-gate` | proces | twarda bramka PAUSE + hook approval dla projektów bez `ddd/core` | — |
| `file-check` | proces | hook `run-file-check`: po zapisie pliku pasującego do `globs` odpala jednoplikową kontrolę projektu (`command` z `{FILE}`, np. `pnpm lint:ddd:file`) i oddaje błąd agentowi jako `additionalContext`; sukces cichy, zawsze exit 0; parametry: `command`, `globs`, `exclude`, `timeout_s`, `max_output_lines` | — |
| `lint-delegation` | proces | kontrola `lint-ratchet` w sondzie warstw (domain, app, data-access, api-surface, tests) i w `final_gate`: skrypt ratchet projektu (`<runner> <script> [--base <sha>] --files <pliki zmiany>`, tools/lint-ratchet) liczy zakres kodem, wynik w polu sondy `projectLint`, czerwony cofa warstwę do implementera (także wzrost reguł `warn`), `skipped` (brak plików/skryptu, błąd narzędzia) nie jest zielenią; niesie też `verification:` do runtime.yml (reguły delegowane do lintu, `holdout`); parametry: `script`, `files_match`, `delegated_rules`, `holdout`; projekt bez bloku: runtime.yml bez zmian | — |
| `dep-cruiser` | proces | sonda `dep:validate` (dependency-cruiser, skrypt package.json projektu) w warstwach `*:domain` i `*:app` oraz w `final_gate.checks`; werdykt z kodu wyjścia, brak skryptu = `skipped`; własne pole sondy `depValidate` (czerwone cofa warstwę do implementera i zamienia GO bramki na NO_GO, `skipped` trafia do ostrzeżeń, ORC-180); bez parametrów i bez `requires`; bez osi z tagami `api:domain`/`api:app` nic nie wnosi (ostrzeżenie przy materializacji); **nieaktywny**: żaden `project.yml` go nie zawiera, włączenie czeka na poprawkę skryptu w juz-ide-api (dziś 23 264 ostrzeżeń w wyjściu, 11 s) | — |
| `decision-registry` | proces | indeks ADR/BDR (`scripts/index-decisions.mjs`) + stage `decision-gate` (haiku, blocking); parametry: `adr_dir`, `bdr_dir`, `open_questions`, `adr_exclude`, `status_active`, `lookup_order`; rozstrzyganie pytań w `/analyze` (ANL-054..060): `questions_format` (`file`\|`index`\|`none`, domyślnie `none`), `questions_dir`, `resolution_sink` (`tech`, `product`, `canon_edit`, `link_field`), `question_task_link`, `resolve_max_questions`, `resolve_batch_size` (domyślnie 10), `resolve_auto_accept` (domyślnie `true`, ADR 0017) → `analyze.resolve` | — |
| `governance` | proces | kanon produktu/strategii/marki w panelu: `strategy-fit` (opus) + `data-classification`; parametry: `canon` (korpus do przeszukania; globy i `!wykluczenia` rozwijane na żywo przez `/analyze`), `canon_inject` (wklejane zawsze, także do bramki końcowej `/orchestrate`), `classification_rules`, `strategy_fit_when_extra` (regex doklejany do `when:` strategy-fit), `strategy_fit_always_for` (`{pole_taska: [wartości]}` wymusza slot); `strategy_ref`/`canon_ref` w frontmatterze taska → decyzje trafiają do bramki końcowej | — |
| `mobile-security` | bezpieczeństwo mobilne | wzorce mobile-security/platform-channel/offline-first, hook `check-debugprint-guard`, panel: mobile-security-analysis (`flutter-security-verifier`, wąski `when:`) | — |
| `ts-library` | framework | publikowana biblioteka TS: wzorce, panel api-surface-analysis (`library-api-guardian`, advisory), overlay, env — **bez `orchestrate.layers`** (przeniesione do `library-layers`) | — |
| `library-layers` | architektura | `orchestrate.layers` (implementation→testing→api-surface opcjonalna), `inner_loop` verify `ecc:typescript-reviewer`, `final_gate` `library-quality-verifier` | `ts-library` |
| `nx-monorepo` | architektura | granice pakietów i graf zależności w monorepo Nx (bez warstw orchestracji); panel: boundary-analysis (`ecc:architect`, wąski `when:`) | — |
| `monorepo-layers` | architektura | `orchestrate.layers` dla monorepo pnpm `apps/api`+`apps/web`+`packages/contracts` (domain→application→infrastructure→web opcjonalna→testing), `verify` warstwy `web` = `refine-quality-verifier` (VETO); promowane 2026-09-27 z lokalnego szkicu `marketing-hub` (TS-MH-002) — **twardy wymóg struktury apps/api+apps/web** (decyzja architektoniczna udokumentowana w nagłówku pliku, nie sparametryzowana) | `ddd/core` |
| `refine-spa` | framework | panel Vite+React+Refine+AntD za bramą `iam`: wzorce bezpieczeństwa/struktury/providerów/testów (`patterns/refine-spa/`, ⚠ project-specific: marketing-hub), panel `/analyze` (`ecc:architect` + `refine-quality-verifier` advisory), overlay `stacks/refine-spa/`, `pattern_routing`; promowane 2026-09-27, razem z `monorepo-layers` | — |
| `nextjs` | framework | Next.js 16 App Router: wzorce RSC/`use cache`/proxy.ts/Server Actions/auth/style/testy, panel: threat-model + `nextjs-architecture-expert` + `nextjs-quality-verifier` (advisory), overlay `stacks/nextjs-app/` — **bez półki `always`** (brak kart, a karty z `cross-layer/` są nestjsowe) | — |
| `design-system` | ui | skille `design-tokens`/`ui-patterns`/`screen-build`/`visual-check` (+ `/new-screen`), `flutter-theme`, `token-change` (+ `/token-bump`), `design-audit` (+ `/design-audit`), `canvas-backup` (+ `/canvas-backup`); agenty `ui-reviewer`, `pattern-auditor`, `token-drift`; hook `check-ui-tokens` (ESLint z regułami designu po zapisie `.ts`/`.tsx` w `src/`) — ADR 0010, wyjątek cross-stack udokumentowany w pliku bloku (Faza 5B) | — |
| `sveltekit` | framework | SvelteKit 2 na runach Svelte 5: wzorce run/komponentów/routingu/`load()`/testów, panel: threat-model + `sveltekit-architecture-expert` + `sveltekit-quality-verifier` (advisory), overlay `stacks/sveltekit/` — **bez półki `always`** (jw.) | — |

Aliasy: `blocks/_aliases.yml` — 5 zdefiniowanych: `ddd`, `nestjs-ddd`, `flutter-clean-arch`,
`typescript-library` (= `[ts-library, library-layers, nx-monorepo]`), `nextjs-app` (= `[nextjs]`). Spójność kompozycji
dziś pilnują `materialize-runtime.mjs` (błędy twarde: brakujący wymagany parametr, wisząca
ścieżka wzorca, `requires`, dokładnie jeden blok osi architektury) i `node
scripts/audit-projects.mjs` (dryf między projektem a centralą) — `blocks-equivalence-check.mjs`,
który porównywał wynik kompozycji z usuniętymi `presets/`/`_stack-defaults/`, został
usunięty razem z nimi (`af4bcd2`, 2026-08-13).
