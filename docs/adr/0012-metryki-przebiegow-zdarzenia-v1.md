# ADR 0012 — Metryki przebiegów: wspólny format zdarzeń v1

**Status**: accepted (2026-10-10) — kroki 1–3 i 5 wdrożone, 4 i 6 kolejno
**Rozszerzony przez**: [ADR 0013](0013-zalazki-wpisow-blogowych.md) — `kind: seed`, `process: blog-seed` (zalążki wpisów, tylko kody).
**Aneks (2026-10-18, TASK-OBS-010)**: lista zamknięta `process` dostaje wartość `pre-commit` — bramki
`scripts/pre-commit-guards.mjs` (jeden commit = jeden przebieg, krok per bramka, `step.role` = stała nazwa
bramki bez nazw plików). Zapis best-effort, bez skanu dedupu (`dedup: false`), żeby narzut został poniżej 100 ms.
**Aneks (2026-10-22, TASK-OBS-011)**: lista zamknięta `process` dostaje wartość `hook` — blokady z hooków
(`hooks/lib/hook-telemetry.js`). Zapis TYLKO przy zablokowaniu: `step.end`, `outcome: halted`,
`step.role` = `<hook>:<reguła>`, `runId` = `hook-<RRRRMMDD>`; przepuszczenie i tryb ostrzegawczy nie zapisują nic.
Bez treści komendy, ścieżek i `session_id`; projekt = katalog roboczy hooka. Błąd zapisu nie zmienia decyzji
hooka, a `HOOK_TELEMETRY=off` wyłącza zapis.
**Aneks (2026-10-23, TASK-OBS-012)**: poprawność werdyktów i koszt taska (ADR 0015 D2, D3).
- **Skąd wiadomo, które GO było fałszywe.** Samych zdarzeń nie wystarczy: tylko 26 ze 123 NO_GO pierwszej bramki
  ma w tym samym przebiegu krok `*-final-fix`, a „NO_GO bramki + jednostka z GO" oznaczałoby fałszywe prawie
  każde z 293 GO warstw. Naruszenia są tylko w wyniku Workflow (`finalGate.violations`, teksty ze ścieżkami).
  Dlatego `step` pierwszej bramki końcowej przebiegu dostaje dwa opcjonalne pola: `blamed` (id warstw, których
  pliki wskazują naruszenia; pole obecne, nawet puste, znaczy „przypisanie wykonano") i `unblamed` (naruszenia
  bez właściciela). Id warstwy jest już w `plan`, ścieżek ani treści naruszeń w zdarzeniu nie ma. `v: 1` zostaje.
  Przypisanie liczy `scripts/lib/final-gate-blame.mjs` (ścieżka z `layers[].files`; sama nazwa pliku tylko,
  gdy jest jednoznaczna). Kolektor dopisuje pola od teraz, a `telemetry-backfill-gate-blame.mjs` uzupełnił 216
  przebiegów z wyników `wf_*.json` (jedyny skrypt, który przepisuje zapisane zdarzenia; idempotentny).
- **Rollup.** `processes.<p>.roles.verifier.verdicts` i `.agents.<agent>`: `goJudged`, `falseGo`, `noGoJudged`,
  `falseNoGo`; `processes.<p>.finalGate`: `judged`, `noGo`, `noGoAttributed`, `blamedUnits`, `unattributed`,
  `blamedUnmatched`. Fałszywe GO to `go` jednostki, po którym pierwsza bramka dała `no_go` wskazujące jej
  warstwę; mianownik to jednostki, których ostatni werdykt przed bramką to `go`, w przebiegach z przypisaniem.
  Fałszywy NO_GO liczy tylko `orchestrate` (tylko tam jest `fixes`). **To dolna granica**: naruszenia bez
  ścieżki z plików warstwy (dokumenty, luki, przyczyna maszynowa) nie mają właściciela i liczą się w `unattributed`.
- **Blok `tasks`** (klucz `taskRef`, dzień ostatniego `run.end`, plik hosta): `runs`, `analyzeRuns`, `costUsd`,
  `reachedGo`, `costToGoUsd`, `spanMs`. To wyjątek od §3 (agregat bez `taskRef`), zapisany w ADR 0015 D3;
  rollupy leżą w gicie wewnętrznego repo. Eksport bierze z niego wyłącznie rozkłady (p50/p90 kosztu do GO,
  histogram 1/2/3/4plus), a klucze bloku nigdy nie trafiają do paczki. `findLeaks` łapie też `BOT-005a`,
  `TS-SIM-002A` i `DS009-…`; numeru bez liter (`0007`) wzorzec nie odróżni od licznika, tego pilnuje biała lista.
- Task wznowiony po ponad trzech dniach przenosi blok do późniejszego dnia, a cron liczy `--since` 3 dni wstecz,
  więc stary plik zachowa nieaktualny wpis do czasu pełnego przeliczenia (`telemetry-aggregate.mjs` bez `--since`).
**Aneks (2026-10-24, TASK-OBS-013)**: taksonomia przyczyn i wynik PAUSE (ADR 0015 D5).
- **Nowe `cause`.** `pattern_card` (karta wzorca z obcego stosu albo nie rozstrzyga przypadku) i `plan` (`layers_scope`/`dirs`
  niespójne z taskiem). Dotąd obie sprawy kończyły w `other`, więc licznik per przyczyna nic nie mówił. Zmiana jest
  addytywna (`v: 1` zostaje), stare zdarzenia pozostają poprawne.
- **`defaultCategory(trigger, ruleRef)`.** Dla `analyze_gate`/`analyze_note` reguła `ANZ-LAYER-*` daje `plan`, a `ANZ-PATTERN-*`
  `pattern_card`; pozostałe `ANZ-*` i inne triggery zachowują dotychczasową domyślną. Wywołanie z jednym argumentem działa jak dawniej.
- **`agent_note` wymaga kategorii.** `report-deviation --trigger agent_note` bez `--category` kończy się exit 1 i nic nie zapisuje.
  `other` zostaje dozwolone jako świadomy wybór. Agent wykonawczy podaje kategorię w prefiksie `[kategoria]` pola `deviation_note`,
  a agent orkiestrujący przenosi ją do `--category` (opis pola i `commands/orchestrate.md`).
- **PAUSE to `ok`.** `/analyze` z `analyze.exit: PAUSE` i zapisanym artefaktem zamyka przebieg `--outcome ok`; `halted` zostaje dla
  przerwań. Przed zmianą 61 z 62 przebiegów analizy kończyło się jako `halted`. `telemetry-emit` bez zmian.
- **Reklasyfikacja skrzynki.** `scripts/inbox-reclassify-other.mjs` proponuje kategorię po słowach kluczowych z powodu wystąpienia
  (`karta`/`card` → `pattern_card`, `layers_scope`/`layers_skip`/`dirs` → `plan`; druga fala: objawy `budget`, `typecheck`, `lint`,
  `test`, `verifier`, `config`, `infra`, `scope`); zapis tylko po jawnym `--apply`, a rekordy z trafieniem w kilku grupach (`?`) przeglądał
  człowiek. Wynik: `other` 209/244 (85,7%) → 34/244 (13,9%). Słowa kluczowe mylą się na rekordach wielozdaniowych (np. brak narzędzi
  weryfikatora wpadał do `verifier`, nie `infra`), więc `--apply` przyjmuje `id=kategoria` i `unambiguous`. Skrypt jest jednorazowy;
  nowe rekordy dostają kategorię od agenta (`agent_note`) albo z reguły.
**Aneks (2026-10-28, TASK-GSTACK-ADOPT-001 B3)**: telemetria `/review-panel`. Wynik per reviewer przechodzi z osobnego dziennika do zdarzeń v1.
- **Co dodano.** `process: review-panel` i jedno pole `step.findings` (liczba całkowita ≥ 0). Panel zapisuje po jednym `step.end` na
  reviewera w przebiegu: `step.id` = `step.role` = nazwa bez prefiksu `reviewer-` (np. `nitpicker`), `outcome: ok` (reviewer się wykonał,
  `findings` obowiązkowe) albo `skipped` (pominięty adaptacyjnie, `findings` zabronione). `findings` istnieje tylko w tym procesie. Reguły
  siedzą w schemacie (`allOf` + `if/then`), a minimalny walidator w `telemetry-events.mjs` nauczył się `allOf`, `if/then/else` i `not`.
  Helper emisji: `emitReviewPanelRun` (nie rzuca, jak reszta emiterów).
- **Czemu tak, a nie inaczej.** `ran` i `skipped` to istniejące wartości `outcome` (`ok`, `skipped`), więc lista wyników się nie powiększa.
  Nazwa reviewera jedzie w `step.role`, bo to oś rollupu (tak samo `pre-commit`, gdzie rola to nazwa bramki): agregat dostaje podział per
  reviewer bez nowego pola. `findings` leży w `step` obok `blamed` i `unblamed`, bo opisuje krok, nie przebieg. Bez `run.start`/`run.end`
  (jak `hook`): panel nie ma planu ani kosztu, przebieg spina `runId` (`rp-…`). Gałąź nie trafia do zdarzenia: bywa nazwą zadania (§3),
  a statystyce jest zbędna; import starego dziennika ją pomija.
- **Dlaczego addytywnie.** `v: 1` zostaje, żadne istniejące pole ani wartość nie zmienia znaczenia, stare zdarzenia i rollupy dalej są
  poprawne. W rollupie `findings` powstaje leniwie (dni bez panelu zostają bajt w bajt takie same), a odbiorca, który nie zna procesu,
  widzi po prostu nowy klucz w mapie `processes`.
- **Konsumenci.** Rollup liczy `outcomes` i sumę `findings` per reviewer; kroki panelu nie wchodzą do `stepsWithoutCost` (koszt nie jest
  tu luką pomiaru). `telemetry-report` ma zbiór `NON_RUN_PROCESSES`: bez `--process` panel nie wchodzi do sum, liczników jakości danych
  ani widoku ról, bo kroki reviewerów rozcieńczałyby mianowniki `died` i `retryCost` (w teście: zgon 10% spadał do 2,5%). Widać go w
  `--by process` i z `--process review-panel`. Eksport przepuszcza `findings` przez białą listę. `telemetry-tasks`, werdykty i blok
  `tasks` filtrują proces po jawnej liście, więc panelu nie dotykają.
- **Czemu nie osobny dziennik.** Dwa źródła prawdy o wyniku kroku, bez `host`, `id`, deduplikacji, rollupów i eksportu, z własnym
  parserem i własną walidacją prywatności. Cena przeniesienia: `reviewer-stats.mjs` czyta pliki zdarzeń, ale parsuje tylko linie z napisem
  `review-panel`.
- **Semantyka doboru bez zmian**: próg 10 zer z rzędu, `NEVER_GATE`, `PROBE` co 10. pominięcie, statystyka per projekt. Linia z napisem
  `review-panel`, której nie da się sparsować albo która łamie schemat, nadal kończy się jawnym błędem (exit 2) z numerem linii; uszkodzone
  linie innych procesów pomija czytnik telemetrii, jak wszędzie. Dane są per maszyna (zdarzenia leżą poza gitem), tak jak stary dziennik.
- **Migracja.** Pierwsze wywołanie `--record`, `--select` albo tabeli importuje `~/.claude/review-panel-stats/invocations.jsonl` do
  zdarzeń (id wyprowadzone z treści linii, więc powtórka niczego nie dubluje) i zmienia nazwę pliku na `.migrated`. Brak pliku: nic.
  Uszkodzony plik zostaje nietknięty, a polecenie kończy się exit 2. Migrację chroni atomowa blokada (`<plik>.lock`, zastarzała po 2 minutach
  jest odzyskiwana), bo równoległe `--select` zdublowały wcześniej import; czytnik dodatkowo liczy zdarzenie o tym samym `id` raz.
  Zmienna `REVIEW_PANEL_STATS_FILE` została usunięta.
- **Kolejność i zakres.** Wpisy zaimportowane (`runId` `rpm-…`) są porządkowane po `ts`, zdarzenia natywne zachowują kolejność zapisu
  (cofnięty zegar nie ukrywa świeżego findingu). Schemat zabrania dla panelu pól innych procesów (`m`, `cause`, `taskRef`, `engine`, `plan`,
  `signature`, `trigger`, `seed`, `step.group/agent/model/attempt/fixes/blamed/unblamed`) i wymaga `step.id` = `step.role` — przez lokalne
  słowo `x-equalProperties`, które zwykły walidator JSON Schema pomija; czytnik `reviewer-stats` sprawdza to przez ten sam walidator.
  Wzorzec `project` odrzuca teraz `.` i `..` (nazwa trafia do ścieżki rollupu), reszta nazw bez zmian. Dni z samym panelem nie zajmują
  slotów okna silnika ani nie zawyżają kolumny `dni`.
**Rozszerza**: [ADR 0011](0011-raportowanie-dryfu-i-telemetria-floty.md) (punkt B6 — telemetria floty)
**Context source**: decyzja użytkownika z 2026-10-10: „jak będziemy wstawiać tylko problemy, to nie
da nam to procentowego rozbicia dobre vs błędy" + docelowo metryki trafiają na serwer zespołu
rozwijającego claude-patterns, który podejmuje decyzje rozwojowe na podstawie danych.

---

## Kontekst

Stan na 2026-10-10:

| Kanał | Co ma | Czego nie ma |
|---|---|---|
| `docs/tasks/_inbox/` | tylko problemy, 1 plik na sygnaturę, dobre opisy | mianownika — nie wiadomo, z ilu prób |
| `~/.claude/metrics/workflow-steps.jsonl` | każdy krok `/orchestrate` (11 220 kroków, 867 przebiegów), także udany | planu (ile kroków zaplanowano), powiązania naprawa→błąd, spójnych wyników (`NO-GO` i `NO_GO` obok siebie), kosztu kroku (`costUsd: null`), prawdziwego TS-ID |
| `/analyze` | nic — panel to wywołania narzędzia Agent z głównej pętli, nie Workflow, więc hook metryk go nie widzi | wszystkiego |
| audyt, setup | zgłoszenia błędów do skrzynki | wyników OK, więc i odsetka zdrowia floty |

Już z istniejących danych wychodzi: 74% GO / 26% NO-GO werdyktów weryfikatorów, 3,9% kroków
kończy się cichym zgonem agenta. Tego nie było nigdzie widać.

## Decyzja

### 1. Dwa strumienie, połączone identyfikatorami — nie jeden plik

| | **Zdarzenia** (metryki) | **Skrzynka** (ustalenia) |
|---|---|---|
| zawartość | każdy krok każdego procesu, także udany | problem wart naprawy, z opisem |
| wolumen | tysiące dziennie | kilka dziennie |
| forma | JSONL append-only | markdown w gicie, edytowany w triage |
| odpowiada na | ile, jak często, ile kosztuje | co dokładnie i dlaczego |

Połączenie: `report-deviation.mjs` przy KAŻDYM wywołaniu (także gdy `--once-per-project`
pomija wpis w skrzynce) dopisuje zdarzenie `deviation` z `signature` = id rekordu skrzynki
i `runId`. Skrzynka mierzy zasięg problemu, zdarzenia jego częstość; dashboard liczy
procenty ze zdarzeń, a szczegóły pokazuje z rekordu skrzynki o tej sygnaturze.

Skrzynka zostaje markdownem (edytują ją ludzie w triage; nagłówek YAML jest już maszynowy).
Podział na rodzaje błędów daje pole `category` rekordu = `cause` zdarzenia `deviation` — jedna
lista dla obu strumieni (`defaultCategory(trigger)` w `telemetry-events.mjs`, nadpisywalne
`--category`). Widok maszynowy skrzynki dla dashboardu: generowany `_inbox/index.json`
(TASK-OBS-005). Postęp prac: [EP-OBSERVABILITY-001](../tasks/EP-OBSERVABILITY-001.md).

### 2. Format zdarzenia v1 — niezależny od procesu

Kontrakt: [`schemas/telemetry-event-v1.schema.json`](../../schemas/telemetry-event-v1.schema.json);
implementacja zapisu: `scripts/lib/telemetry-events.mjs` (eval pilnuje zgodności list z
schematem).

- `kind`: `run.start` (z `plan` — listą zaplanowanych kroków), `step.end`, `run.end`, `deviation`.
- `engine` (opcjonalne, w `run.start`): krótki hash commitu claude-patterns (`git rev-parse --short HEAD`),
  `null` bez gita. Zmiany silnika wchodzą do wszystkich projektów naraz przez symlinki, więc samo
  zdarzenie musi nieść wersję, która je wygenerowała; pole opcjonalne, więc `v: 1` zostaje. Agregat
  dzienny liczy wtedy `engines.<hash>.<proces>` (przebiegi, wyniki, kroki, zgony, koszt); przebiegi bez
  `engine` nie tworzą bloku, więc agregaty historii się nie zmieniają.
- **Plan orchestrate a runId (TASK-OBS-006)**: `runId` Workflow (`wf_…`) powstaje dopiero przy wywołaniu
  narzędzia, więc prepare go nie zna. Rozstrzygnięcie: plan i `engine` jadą w argumentach skryptu
  (`telemetryPlan`, `engine` z `orchestrate-prepare`), skrypt zwraca je w `result`, a collector
  (`runResultFields`) dopina je do `run.start` po `wf.runId`. Zero przekazywania id między krokami;
  plan = warstwy faktycznie uruchamiane × (implementer, verifier) + `final:gate`, liczony po overrides.
- `process`: `orchestrate | workflow | analyze | audit | setup` — lista zamknięta (`workflow` =
  ręcznie pisany skrypt Workflow, `orchestrate` = tylko skrypt kanoniczny); nowy proces = świadoma
  zmiana schematu, jak w taksonomii tagów.
- `outcome` (zamknięty): `ok go no_go fixed failed died skipped cached halted killed unknown`.
  Stare wartości są normalizowane (`NO-GO`/`NO_GO` → `no_go`, `silent-death` → `died`,
  `GO_WITH_CONDITIONS` → `go`, `not-started` → `skipped`, `completed` → `ok`).
- `cause` (zamknięty): `typecheck test lint verifier scope config infra silent budget pattern_card plan other`.
- `step.fixes`: id kroku, który ten krok naprawia — z tego wynika „NO-GO → naprawione / otwarte".
- `m`: `toolCalls durationMs tokensIn tokensOut cacheRead cacheWrite costUsd`.
- Każde zdarzenie ma `id` (UUID — idempotentny upload na serwer) i `host`
  (pseudonim maszyny: skrót SHA z hosta i użytkownika, nie nazwa).

### 3. Prywatność — od pierwszego zdarzenia, nie dopiero przy wysyłce

Zdarzenie NIE zawiera: treści promptów, treści `reason` ze skrzynki, ścieżek plików, nazw
tasków poza `taskRef` (TS-ID), niczego z konfiguracji projektu (np. assetów z `scope.yaml`
aegis-flow). Opis problemu żyje w skrzynce, w gicie — zdarzenie niesie tylko jego sygnaturę.
`taskRef` zostaje lokalnie; agregaty i wysyłka na serwer go pomijają (wyjątek: lokalny blok `tasks` w rollupie, patrz aneks 2026-10-23).

### 4. Gdzie leżą dane

- Surowe zdarzenia: `claude-patterns/telemetry/events/<RRRR-MM>.jsonl` — centralnie w repo,
  ale **poza gitem** (per maszyna, wysoka zmienność, konflikty przy commitach z wielu maszyn).
  Ścieżkę nadpisuje `CLAUDE_TELEMETRY_DIR` (testy).
- Agregaty dzienne: `claude-patterns/telemetry/rollups/<projekt>/<dzień>.<host>.json` — w gicie
  (krok 5; host w nazwie, bo surowe zdarzenia są per maszyna).
- Serwer (później): transport czyta te same pliki; `id` zdarzenia zapewnia deduplikację.
  Format v1 jest kontraktem tego transportu — zmiana niekompatybilna = `v: 2`.

### 5. Emitery

| Proces | Mechanizm |
|---|---|
| orchestrate | `orchestrate-prepare` → `run.start` z planem warstw; collector (`workflow-metrics-collect.mjs`) → `step.end`/`run.end` w v1 |
| analyze | `scripts/telemetry-emit.mjs run-start/run-end` z komendy + dwa ogólne hooki: PostToolUse(Agent) przypina agenta do slotu otwartego przebiegu, SubagentStop zamyka jego krok (ten sam mechanizm dla każdego przyszłego procesu bez Workflow, krok 3) |
| audit | przebieg + wynik każdej kontroli w każdym projekcie, także OK |
| setup | `run.start/run.end` + `deviation` (ADR 0011 B3) |
| report-deviation | zawsze `deviation` |

Zapis zdarzeń jest best-effort: błąd zapisu idzie na stderr i nigdy nie przerywa procesu,
który go wywołał.

### 6. Metryki docelowe

First-pass yield (krok przechodzi weryfikację w 1. próbie), udział napraw (kroków i kosztu
przy `attempt > 1`), skuteczność napraw (`fixed` vs `halted`), gęstość odstępstw (deviation
na 100 kroków per sygnatura), cichy zgon / eskalacje / zabite przebiegi, koszt i czas na task
i rolę, dla analizy: pytania otwarte, pominięte stage panelu, odsetek zatwierdzeń; dla floty:
odsetek kontroli audytu na OK dzień po dniu.

### Transport agregatów na serwer zespołu (kontrakt, TASK-OBS-008)

Na serwer jadą agregaty dzienne, nie surowe zdarzenia. `scripts/telemetry-export.mjs` składa paczkę
`{ v: 1, kind: 'rollup-batch', hosts, rollups[] }` z `telemetry/rollups/`.

- **Biała lista zamiast czyszczenia.** Paczka powstaje od zera z pól, które znamy (liczniki, percentyle,
  `project`/`day`/`host`). Nowe pole w rollupie samo nie wyjedzie. Drugą linią obrony jest `findLeaks`:
  skan kluczy i napisów pod kątem ścieżek, białych znaków i id zadań (eksport kończy się exit 1).
- **Odstępstwa bez sygnatur.** Klucz odstępstwa (`DEV-…`) powstaje z treści zgłoszenia, więc mógłby nieść
  nazwy z projektu. Wychodzą liczniki per (przyczyna, wyzwalacz).
- **Idempotencja.** `rollups[].id` = stabilna funkcja `projekt|dzień|host`; odbiorca robi upsert po `id`
  (zastępuje). Przeliczenie dnia zmienia `contentHash`, ale nie `id`, więc ponowna wysyłka niczego nie dubluje.
- **Nie ma jeszcze wysyłki.** Skrypt tylko buduje paczkę. Adres serwera, uwierzytelnienie i harmonogram
  to osobna decyzja; nazwa projektu (`project`) jedzie jawnie — anonimizacja to decyzja po stronie zespołu.

### Aneks: identyfikatory reguł i wynik sondy w kroku (TASK-OBS-018, 2026-11-10)

Zmiana addytywna schematu v1 (`v` zostaje 1, tryb jak `blamed`), tylko w bloku `step`:

- `ruleHits: [{ ruleId, line? }]` i `rulesChecked` — wyłącznie role `verifier` i `gate`. `ruleId` to karta reguł, nazwa wpisu
  pamięci bramki albo `new`; format = `SAFE_KEY`, więc klucze przechodzą przez rollup i eksport. Tekst ustalenia ani ścieżka
  pliku nie wchodzą do zdarzenia (§3 bez zmian); wartość niepasująca do formatu staje się `new`. Pole obecne, także puste,
  znaczy „raportował strukturalnie"; brak pola znaczy „nie raportował".
- `checks: { typecheck, tests, lint, conformance, shadowLint }` (`pass|fail|skipped`) — wyłącznie rola `probe`.
- Odcisk ustaleń nie jest polem zdarzenia: top-level `signature` to id odchylenia `DEV-*`. `ruleSignature`
  (`scripts/lib/telemetry-rules.mjs`) liczy go przy odczycie, z pominięciem `new`, bo dwa różne nieznane ustalenia nie mogą
  dawać tego samego odcisku.
- Rollup: blok `rules` per rola i agent (`reports`, `hits`), tworzony leniwie; eksport przez białą listę.
- Ścieżka pliku (`file`, tylko w lokalnych surowych zdarzeniach, nigdy w rollupie i eksporcie) to etap 2 i wymaga osobnej
  decyzji z aneksem: `TASK-OBS-019` (poniżej).

### Aneks: ścieżka pliku w lokalnych zdarzeniach (TASK-OBS-019, 2026-11-11)

Wyjątek od §3 („zdarzenie nie zawiera ścieżek plików"), ograniczony do jednego pola i jednego miejsca:

- `step.ruleHits[].file` (opcjonalne), wyłącznie role `verifier` i `gate`, wyłącznie surowe zdarzenia w `telemetry/events/`
  (`.gitignore`, per maszyna). Format: ścieżka względna od korzenia repo, z `/`, bez `/` na początku, bez segmentu `..`, bez `\` i
  znaków sterujących, do 200 znaków. Wartość niepasująca nie psuje zdarzenia: `normalizeRuleFile` pomija pole, ustalenie zostaje.
- **Nie wychodzi poza maszynę.** `projectRollup` i eksport przepuszczają tylko `ruleId` (liczniki), więc rollup w gicie i paczka dla
  serwera są takie same z `file` i bez niego; pilnują tego testy (`rule-hit-file-never-reaches-the-rollup`, skan `findLeaks`).
- Po co: zestawienie `ruleId × plik:linia` weryfikatora z dziennikiem cienia lintu (`~/.claude/metrics/lint-ddd-shadow.jsonl` w
  juz-ide-api, wiersze `findings[{file, ruleId, line, severity}]`), bo ręczna klasyfikacja trafień jako prawdziwe lub fałszywe wymaga
  miejsca (potwierdzone przez właściciela juz-ide-api, TS-TOOLING-006). Odcisk ustaleń (`ruleSignature`) nadal liczy samo `ruleId`.
- Prywatność: ścieżki projektu pozostają na maszynie, na której powstały; nie ma ich w niczym, co trafia do repo ani na serwer.

### Aneks: pliki z błędami typechecku w kroku sondy (TASK-ORC-IMPL-BUDGET-001, ORC-182, 2026-11-29)

Drugi wyjątek od §3, na tych samych zasadach co `ruleHits[].file`. Zmiana addytywna schematu v1 (`v` zostaje 1), tylko w `step.checks`:

- `checks.typecheckErrors` (liczba całkowita ≥ 0) i `checks.typecheckFiles` (do 20 ścieżek względnych, do 200 znaków), wyłącznie przy
  `checks.typecheck: fail`. Treści błędów nie ma. Wartość 0 przy `fail` znaczy „sonda nie przekazała linii błędów", nie „brak błędów".
- Źródło to `tsErrors` sondy (linie z logów bieżącej sondy, `head -60`, więc liczba błędów jest dolnym ograniczeniem do 60), a gdy puste,
  `tail`. Liczy i wyciąga ścieżki kod (`typecheckDiagnostics` w `scripts/lib/telemetry-rules.mjs`, kopia parsera silnika), nie model sondy.
  `normalizeRuleFile` odrzuca ścieżki bezwzględne, z `..`, z `\` i znakami sterującymi; liczba błędów zostaje prawdziwa.
- **Nie wychodzi poza maszynę.** Rollup i eksport nie czytają `step.checks`; pilnuje tego test `typecheck-files-never-reach-the-rollup`.
- Po co: w api-5 i api-2 typecheck w sondach warstw padał w 67% (11-28) i 50% (11-29) sond wobec 0-14% wcześniej, a telemetria nie
  pokazywała, czy to pliki warstwy, czy skutek niedokończonych kolejnych warstw. Zestawienie `typecheckFiles` z zakresem warstwy to rozstrzyga.

### Aneks: delegowanie reguł do lintu i ID reguł z kartą (TASK-ORC-LINT-DELEGATION-001, 2026-11-20)

Zmiana addytywna schematu v1 (`v` zostaje 1), tylko w bloku `step`:

- `delegation` (`on|holdout|fallback`), `delegatedRules` (`karta:id`, do 50, tylko tryby `on` i `holdout`) i `lintMisses` (liczba ≥ 0,
  tylko gdy werdykt niósł `ruleHits`) — wyłącznie rola `verifier`. Brak pola znaczy „delegowanie wyłączone dla tej warstwy". `lintMisses` liczy
  kod z `ruleId` ustaleń, nie deklaracja modelu. To konfiguracja projektu i liczba, nie treść ustaleń.
- `checks.projectLint` (`pass|fail|skipped`) w kroku `probe`.
- `checks.depValidate` (`pass|fail|skipped`) w kroku `probe`: kontrola `dep:validate` (dependency-cruiser, blok `dep-cruiser`), 2026-11-29, ORC-180. Addytywne, `v` zostaje 1.
- `run.start.run.flags.verifierScope` (`completeness`, 2026-11-29, ORC-181): weryfikator warstwy sprawdza tylko kompletność zadania i nie dostaje kart reguł. Pole emitowane wyłącznie w tym trybie; brak pola znaczy pełny zakres (przebiegi sprzed zmiany też). Schemat dopuszcza `full` i `completeness`. Rozdziela kohortę pilota od reszty w rollupach. Ustalenia kompletności mają w `step.ruleHits` `ruleId` z prefiksem `completeness-` (`completeness-unit`, `-criteria`, `-decision`, `-scope`, `-tests`), bez dwukropka, więc nie liczą się jako „karta:reguła”. W tym trybie kroki weryfikatora warstwy nie mają pól delegacji (`delegation`, `delegatedRules`, `lintMisses`), a bramka końcowa je zachowuje. Addytywne, `v` zostaje 1.
- `ruleHits[].ruleId` z kartą ma postać `<karta>:<id>` (np. `command-handler:ch5`); `#` z promptu zamienia `normalizeRuleId`, bo `#` nie przechodzi
  `SAFE_KEY`. Stary, goły format (`n1`) nadal przechodzi i jest liczony osobno.
- Rollup (bloki leniwe): `roles.verifier.delegation.<tryb>` = `{n, noGo, lintMisses, costUsd}` i `rules.<agent>.qualified` (ile ustaleń niesie kartę).
  Eksport przez białą listę (`DELEGATION_FIELDS`, `qualified`); nazwy reguł nie wychodzą.
- Źródło po stronie silnika: `report.delegation` (wpis tuż przed każdym wywołaniem weryfikatora warstwy, tryb `off` nie zostawia śladu); kolektor
  łączy wpisy z krokami po etykiecie i kolejności wywołań.

### Aneks: delegowanie reguł do lintu w bramce końcowej (TASK-ORC-LINT-DELEGATION-002, 2026-11-27)

Bez zmiany schematu poza jedną regułą `if/then` (addytywnie, `v` zostaje 1):

- `delegation`, `delegatedRules` i `lintMisses` mogą występować także w kroku roli `gate` (wywołania bramki: `final-gate`, `-r2`, `-retry`,
  `-restale`); sondy `final-checks` ich nie niosą. Znaczenie pól jak w roli `verifier`.
- Rollup bez zmian w kodzie: blok `delegation` jest już per rola, więc dane bramki leżą w `roles.gate.delegation.<tryb>`. Eksport przez tę samą
  białą listę (`DELEGATION_FIELDS`).
- Źródło po stronie silnika: `report.delegation` dostaje wpis tuż przed każdym wywołaniem bramki z etykietą tego wywołania; kolektor łączy go z
  krokiem po etykiecie i kolejności wywołań.

### Aneks: numer i powód przebiegu, koszt `/analyze`, zadanie sesji, tury (TASK-OBS-020, 2026-11-28)

Zmiana addytywna (`v` zostaje 1), stare zdarzenia przechodzą schemat bez zmian:

- `run` w zdarzeniu `run.start` (tylko tam; reguła `if/then`): `seq` (który przebieg zadania w projekcie), `reason` (`first`, `resume`, `redo`,
  `rerun`) i `flags` (`gateDelta`, `gateDiff`, `gateR2Model`, `delegation`, `delegationHoldout`). Liczy to `orchestrate-prepare`
  (`scripts/lib/run-meta.mjs`) z zdarzeń tej maszyny i z `layers_done`, a szablon oddaje w `result.runMeta`, skąd bierze je kolektor.
  Powód wynika z wyniku poprzedniego przebiegu: `no_go` → `redo`; zatrzymany, zabity, zgon albo brak `run.end` → `resume`; zakończony bez zarzutu →
  `rerun`; brak historii przy niepustym `layers_done` → `resume` z `seq` 2 (dolne oszacowanie). Przebieg wznowiony w miejscu pod tym samym
  `runId` (natywny resume Workflow) nie przechodzi przez prepare, więc nie dostaje nowego `run.start`.
- `m.turns` i `m.firstTurnTokens` w `step.end`: liczba tur asystenta w transkrypcie i wejście + cache pierwszej tury (stały prefiks kroku).
  Pola są pomijane, gdy transkryptu brak, więc stare dane nie dostają `null`.
- `/analyze`: `run.end` niósł tylko czas, więc rollup liczył 261 przebiegów po 0 USD, choć kroki miały koszt. Koszt i tokeny kroku zostają teraz
  w stanie agenta, a `closeRun` składa z nich `m.costUsd` i tokeny przebiegu. Przebieg bez zmierzonego kroku nie dostaje pola (zero udawałoby pomiar).
- `session`: opcjonalny `taskRef` z nazwy gałęzi (`hooks/lib/session-task-ref.js`, czytany z `.git/HEAD` bez uruchamiania gita) albo z otwartego
  przebiegu; nie do ustalenia = pole pominięte.
- Rollup: blok `reasons.<powód>.<proces>` = `{started, ended, steps, died, costUsd, stepsWithoutCost}` (leniwy, tylko przebiegi z `run.reason`),
  widok `telemetry-report --by reason`. Eksport go nie niesie (biała lista), flagi eksperymentów i `seq` zostają lokalnie.

### Aneks: segmenty wznowionego Workflow (TASK-ORC-RUN-RESUME-TELEMETRY-001, 2026-11-29)

Zmiana addytywna (`v` zostaje 1). Poprawia zdanie z aneksu TASK-OBS-020 o przebiegu wznowionym w miejscu: taki przebieg dostaje teraz własne `run.start` i `run.end` na każdy start narzędzia.

- Segment to jeden start narzędzia Workflow. Wznowienie zachowuje `runId`, nadpisuje `wf_*.json` i nadaje nowe `taskId`, więc kolektor rozpoznaje segment po `taskId` (`scripts/lib/telemetry-segments.mjs`). Id zdarzeń segmentu 1 bez zmian; segment n ≥ 2 ma sufiks `#n`.
- `run.segment` (tylko w `run.start`, od segmentu 2; brak pola oznacza segment 1). Dla segmentu ≥ 2 kolektor liczy `run.reason` z wyniku poprzednich segmentów (`classifyRun`), a `run.seq` jako `seq` segmentu 1 plus n − 1. `result.runMeta` snapshotu jest pomijany, bo `prepare` liczył go z historii, w której zatrzymany segment widniał jako `ok`.
- `run.end` segmentu: `killed` i `failed` ze statusu przebiegu, `halted` przy zatrzymaniu warstwy (`ESCALATE_AND_HALT`, `BLOCKED_BY_PRIOR`) z `cause` (`verifier` dla eskalacji z kodu warstwy, w pozostałych przypadkach `other`), `no_go` przy NO_GO bramki końcowej, `ok` przy GO bramki. `m.costUsd` to koszt świeżych kroków segmentu (agenci z cache mają 0), a `m.toolCalls` liczy świeże kroki, gdy snapshot ma agentów z cache.
- `taskRef` i `engine` są dziedziczone po innych segmentach tego `runId`: segment ubity nie ma `result`, więc bez tego jego kroki traciły `taskRef`.
- Rekord `run` w `workflow-steps.jsonl` dostaje `startedAt` i `haltStatus`. Czytniki: `readRunHistory` zwraca wpis na start i paruje `run.end` z segmentem po czasie; rollup przypisuje zdarzenie do powodu i silnika jego segmentu; blok `tasks` liczy `runs` jako starty i dolicza kroki bez `taskRef` po `runId`. Dla danych bez `segment` wyniki są takie same jak przed zmianą.
- Backfillu nie ma: zdarzenia zapisane przed zmianą (w tym siedem startów api-5 pod jednym `run.start`) zostają. Starty bez snapshotu (zgubione przed zbiorem) nie wchodzą do numeracji, więc `seq` jest wtedy dolnym oszacowaniem.

## Kolejność wdrożenia

1. **(2026-10-10)** Schemat v1, `scripts/lib/telemetry-events.mjs`, `scripts/telemetry-emit.mjs`,
   `report-deviation` → `deviation`, eval `telemetry-events`.
2. Orchestrate: plan w `run.start`, collector w v1, normalizacja wyników, `fixes`, koszt kroku,
   prawdziwy TS-ID; migracja 11 tys. historycznych kroków (trend od pierwszego dnia).
   **Wdrożone 2026-10-10 (bez planu w `run.start`)**: `scripts/lib/telemetry-legacy.mjs`
   (jeden konwerter dla collectora i migracji), collector zapisuje v1 równolegle ze starym
   formatem, `scripts/telemetry-migrate-legacy.mjs` przeniósł 12 953 zdarzenia (867 przebiegów,
   od 2026-07), 0 odrzuconych, powtórka idempotentna. Ustalenia z danych:
   - `attempt` w starym rekordzie = 1 w 99% kroków; runda siedzi w etykiecie
     (`<warstwa>:<jednostka>-<rola>[-<runda>]`) — z niej rola, próba i `fixes` (146 napraw);
   - ~~`taskId`~~ to losowy identyfikator narzędzia; prawdziwy TS-ID jest w `result.taskId`
     (collector zapisuje go teraz jako `taskRef`; pokrycie kanonicznych przebiegów 0 → 393/420);
   - kanoniczny skrypt zawsze kończy się `completed`/`STAGE_NOT_COMMIT`, a `result.escalatedAt`
     nie istnieje — stara telemetria pokazywała 420/420 udanych. Po uwzględnieniu werdyktu
     bramki końcowej (`result.finalGate.verdict` → `finalVerdict`): **172/420 (41%) przebiegów
     kończy się NO_GO bramki końcowej**;
   - ręczne skrypty Workflow (`process: workflow`, 447 przebiegów) mają 65,4% werdyktów GO w
     pierwszej próbie wobec 89,3% kanonicznego skryptu.
   Plan w `run.start` czeka na `orchestrate-prepare.mjs` (staged zmiany innej sesji).
3. Analyze: `run-start/run-end` w `commands/analyze.md` + hooki PostToolUse(Agent) i SubagentStop.
   **Wdrożone 2026-10-10** (TASK-OBS-003). Projekt z pierwszej wersji ADR-a („jeden hook
   PostToolUse(Agent) pisze `step.end`") nie wytrzymał sprawdzenia na żywym payloadzie:
   - narzędzie Agent zwraca `async_launched` (agentId, model, plik wyjścia) — bez tokenów, czasu i
     wyniku, bo agent dopiero startuje. Koniec agenta widzi dopiero SubagentStop (`agent_id`,
     ścieżka transkryptu, ostatnia odpowiedź). Oba hooki dzielą `agentId` i `session_id`;
   - **SubagentStop potrafi wyprzedzić PostToolUse** tego samego agenta (szybki agent, zmierzone na
     żywo). Hook stop zostawia wtedy „oczekujące zatrzymanie", a hook startu po rejestracji domyka
     krok. Każda strona po własnym zapisie zagląda do drugiej, więc żadna kolejność nie gubi zdarzenia.

   Jak to działa teraz:
   - stan w `telemetry/sessions/` (poza gitem): `runs/<runId>.json` otwiera `run-start`,
     `agents/<agentId>.json` zapisuje hook startu, `stops/<agentId>.json` czeka na rejestrację.
     Plik NA AGENTA, nie wspólny plik sesji — panel odpala agentów równolegle;
   - slot agenta z markera `[slot:<id>]` na początku `description` (wpisuje go komenda,
     ANL-041). Reszta opisu to tekst z promptu i nie jest zapisywana. Agent bez markera nie jest krokiem panelu;
   - wynik kroku z transkryptu i odpowiedzi: błąd API na końcu → `failed`/`infra`, pusta odpowiedź →
     `died`/`silent`, reszta → `ok`. Czas z sygnatur czasowych transkryptu, tokeny i koszt z tej samej
     funkcji co `subagent-stop-cost-log.js`;
   - `run-end` dopisuje `skipped` dla slotów z planu bez agenta i `unknown` dla agentów bez końca,
     potem `run.end`, i kasuje stan. Przebieg starszy niż 6 h (`CLAUDE_TELEMETRY_RUN_TTL_MS`)
     hooki ignorują, a następny `run-start` zamyka go zdarzeniem `run.end` z `unknown`.

   Czego nie ma: `killed` (agent zatrzymany przez TaskStop) — payload SubagentStop nie niesie takiego
   znacznika, więc takie kroki wychodzą jako `ok`/`died`. `costUsd` jest `null` dla modeli bez
   wpisu w `~/.claude/metrics/prices.json`. Hooki są w `hooks/hooks.json`; do `~/.claude/settings.json`
   trafiają przez `node scripts/sync-global-hooks.mjs --apply`.
4. Audit i setup.
5. Rollup dzienny `telemetry-aggregate.mjs` → `telemetry/rollups/`.
   **Wdrożone 2026-10-10 (TASK-OBS-005)**: `scripts/telemetry-aggregate.mjs` i czysta funkcja
   `scripts/lib/telemetry-rollup.mjs` (zdarzenia → agregat), jeden plik na projekt × dzień × **host**:
   `telemetry/rollups/<projekt>/<RRRR-MM-DD>.<host>.json`. Host w nazwie odstępuje od pierwotnego
   `<dzień>.json`: surowe zdarzenia leżą poza gitem i nie scalają się między maszynami, więc plik
   z jednej maszyny nadpisałby plik drugiej, a percentyle nie dają się sumować. Plik hosta niesie
   liczniki (odbiorca je sumuje) i percentyle (lokalne). Zawartość per proces × rola: liczniki
   `outcome` i `cause`, p50/p90 czasu, koszt i liczba kroków bez kosztu, kroki z `attempt > 1`
   wraz z kosztem, `verification {units, firstPassGo}`, `repairs {fixSteps, fixed, open}`; osobno
   `run.end` per wynik i gęstość `deviation` per sygnatura. Bez `taskRef`, `runId`, ścieżek i id
   kroków (te zdradzają nazwy jednostek z konfiguracji projektu) — pilnuje tego eval.
   - **first-pass** = odsetek jednostek, których PIERWSZY werdykt weryfikatora to `go`. Jednostka =
     id kroku bez numeru rundy (`#N`, `.N`, `:N`, `:aN` — w danych jest kilka postaci); werdykt
     liczy się do dnia, w którym zapadł, więc przebieg przez północ nie dubluje jednostek.
     Na danych z 2026-10-10: orchestrate 86,6%, workflow 68,0%. Liczb 89,3% / 65,4% z kroku 2
     nie udało się odtworzyć żadną z prób (jednostki, `attempt ≤ 1`, wszystkie werdykty dają
     86,6–89,5% i 68,0–69,3%) — krok 2 liczył najpewniej inaczej; obowiązuje definicja z agregatu.
   - **skuteczność napraw**: krok z `fixes` jest naprawiony, gdy kolejny werdykt tej samej
     jednostki w przebiegu to `go`, inaczej otwarty. `fixes` ma tylko orchestrate (151 kroków:
     131 naprawionych, 20 otwartych); ręczne skrypty Workflow nie zapisują go wcale.
   - **koszt napraw** (kroki `attempt > 1`): orchestrate 22,3% kosztu, workflow 8,1%. Kroki bez
     `costUsd` (np. model spoza `prices.json`) są liczone osobno (`stepsWithoutCost`), żeby suma
     kosztu nie udawała kompletu.
   - **cron**: `45 7 * * 1-5` po audycie floty, `--since` 3 dni wstecz (idempotentny), log
     `~/.claude/metrics/telemetry-aggregate.log`. Przeliczone pliki zostają w drzewie jako zmiany
     niezacommitowane — commituje człowiek, tak jak skrzynkę. `--check` wykrywa nieaktualny plik,
     ale nie jest w pre-commit: zdarzenia są per maszyna, więc bramka padałaby na innej.
   - **indeks skrzynki** `docs/tasks/_inbox/index.json` (`scripts/generate-inbox-index.mjs`):
     id, status, trigger, category, sources, occurrences, projects, first_seen, last_seen;
     rekord bez `category` dostaje `defaultCategory(trigger)`, bez `sources` — `orchestrate`.
     Czytnik nagłówków jest wspólny z `report-deviation` (`scripts/lib/inbox.mjs`).
     `--check` w pre-commit odpala się tylko, gdy w commicie są pliki z `_inbox/`: rekordy
     skrzynki są u zgłaszającego nietrackowane, więc bramka na każdy commit padałaby na maszynie,
     która ich nie ma.
6. Dashboard (terminal na żywo, potem web) i transport na serwer.

## Konsekwencje

- Jedno źródło liczb dla wszystkich procesów; dashboard i serwer nie znają różnic między
  orchestrate a analyze — widzą proces, rolę, wynik, przyczynę.
- `workflow-steps.jsonl` żyje równolegle do zakończenia kroku 2 (istniejące raporty
  `workflow-metrics-report.mjs` i `telemetry-freshness.mjs` z niego czytają).
- Zamknięte listy `outcome`/`cause` wymuszają klasyfikację u źródła; „other" jest dozwolone,
  ale jego udział sam jest metryką jakości danych.
