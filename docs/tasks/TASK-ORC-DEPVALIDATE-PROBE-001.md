---
id: TASK-ORC-DEPVALIDATE-PROBE-001
title: 'Osobne pole wyniku sondy dla dep:validate w silniku /orchestrate'
type: feature
status: in-progress
priority: P2
story_points: 3
created_date: 2026-11-29
updated_date: 2026-11-29
assignee: '@unassigned'
labels: [orchestrate, probe, dep-cruiser]
depends_on: []
related: [TASK-ORC-FIRSTPASS-001, TASK-ORC-LINT-DELEGATION-001]
source: 'ryzyko zapisane w DECISIONS-LOG 2026-11-29 (blok dep-cruiser, TASK-ORC-DEPCRUISE-BLOCK-001 bez własnego pliku zadania) i w nagłówku blocks/dep-cruiser.yml'
---

# TASK-ORC-DEPVALIDATE-PROBE-001: Osobne pole wyniku sondy dla dep:validate

**Stan (2026-11-29): zaimplementowane i przetestowane na atrapie modelu sondy (ORC-180), niescalone. Żywy przebieg `/orchestrate` nie był uruchamiany. Blok `dep-cruiser` nadal nieaktywny w każdym `project.yml`.**

## Cel

Blok `dep-cruiser` dopisuje `dep:validate` do `checks:` warstw `*:domain`, `*:app` i bramki końcowej. Silnik miał własne pola wyniku sondy dla `conformance` i `projectLint`, ale nie dla tej kontroli. Pole wybierał więc model sondy według tego, co komenda robi. Zadanie sprawdza, co się wtedy dzieje, i daje kontroli własne pole bez zmiany zachowania dla projektów bez niej.

## Zakres

- [x] Odtworzenie: co silnik robi z `checks: [dep:validate]` (sekcja niżej, z liniami kodu).
- [x] Pole `depValidate` i `depValidateReport` w `CHECKS_SCHEMA`, rozpoznanie po nazwie skryptu w prompcie sondy, czerwone cofa warstwę do implementera, raport trafia do poprawki.
- [x] Bramka końcowa: czerwone pole zamienia GO na NO_GO jak `projectLint`.
- [x] `skipped` i brak pola: ostrzeżenie warstwy (ORC-017) i ślepota sondy bramki (ORC-116).
- [x] Telemetria: `step.checks.depValidate` (biała lista, schemat, aneks ADR 0012).
- [x] Testy z mutacjami i porównanie ze stanem bazowym.
- [ ] Pomiar na żywym przebiegu: czy model sondy trzyma się mapowania. Nie wykonany.

## Kryteria akceptacji

- [x] Czerwone `dep:validate` w sondzie warstwy cofa warstwę do implementera i raport trafia do jego poprawki. Dowód: `orchestrate-flow`, przypadek `dep-validate-red-sends-the-layer-back-to-the-implementer-with-the-verbatim-report`.
- [x] Projekt bez `dep:validate` w `checks` dostaje te same prompty, wywołania i raport. Dowód: 576 przebiegów szablonu z `33730a8` i nowego, 0 różnic; kontrola negatywna 72 z 72 różni się.
- [x] Usunięcie nowego pola z szablonu czerwieni test. Dowód: osiem mutacji w `orchestrate-flow` i pięć na prawdziwym pliku (sekcja Dowód).

## Odtworzenie: co dziś robi silnik z `checks: [dep:validate]`

Stan bazowy `33730a8`, plik `scripts/workflow/orchestrate.template.mjs`, o ile nie napisano inaczej. Odtworzenie to uruchomienie tego szablonu z atrapą modelu sondy (trzy odpowiedzi, które model mógł dać), bez LLM.

**1. Sonda uruchamia skrypt generycznie.** `prepare` nie zna tej kontroli: `scripts/orchestrate-prepare.mjs` (linie 1135-1165) podaje konfigurację tylko dla `conformance`, `projectLint` i `scopedTests`, a `checks` przechodzą bez obróbki. W `buildProbePrompt` (653) tylko `conformance`, testy i `lint-ratchet` zamieniają się na komendę dosłowną (655), więc `dep:validate` zostaje nazwą skryptu. Powstaje `_chk dep:validate > /tmp/check-<warstwa>-N.log 2>&1; echo "EXIT:$?"` (691, 728), z osobnym logiem (ORC-094) i bez czytania logu przy EXIT:0 (ORC-015).

**2. Pola nie wskazuje nikt.** Mapowanie wyników (819-838) zna `lint`, `typecheck`/`tsc`/`mypy`/`build`, `test`, `conformance`, `scoped-tests`. Nazwa `dep:validate` nie zawiera żadnej z tych fraz, więc trafia na zdanie o komendach nierozpoznanych (827-829): „komenda, która się wykonała, dostaje pole wg tego, co robi (linter → `lint`, kontrola typów → `typecheck`)". Wybór należy do modelu sondy, nie do kodu.

**3. Czerwone działa tylko przy jednym wyborze modelu.** `probeIsRed` (618) zna `typecheck`, `tests`, `lint`, `conformance`, `projectLint`. Atrapa A (czerwone wpisane do `lint`): warstwa wraca do implementera, 2 wywołania, ale jako „lint: fail" z `tail` z wszystkich logów warstwy (2811-2816), bez nazwy `dep:validate`. Atrapa B (`skipped` albo brak pola): warstwa kończy GO, `warnings` puste, czerwone wyjście znika. Ostrzeżenia o `skipped` istnieją tylko dla `lint-ratchet` (2747) i `conformance` (2753), a „sonda ślepa" (2771) wymaga `typecheck` i `tests` jednocześnie `skipped`.

**4. Ścieżka `skipped` z ORC-017 jest tylko zdaniem w prompcie** (867: „Skryptu nie ma w package.json → zwróć skipped dla tej pozycji"). Nie ma pola, które by to niosło, ani kodu, który by to zgłosił.

**5. Bramka końcowa nie ma maszynowego nadpisania.** Nadpisanie GO czerwonym wynikiem sondy bramki istnieje tylko dla `conformance` i `projectLint` (3272-3290). Atrapa C (czerwone w `lint` w sondzie bramki, GO od modelu): werdykt końcowy GO, `finalGateOverrides` puste. ORC-116 (`finalProbeSkippedFields`, 1531-1540) dopasowuje nazwy regexami `typecheck|tsc|build`, `test`, `lint`, `conformance`, `lint-ratchet`, więc `dep:validate` nie wywołuje ostrzeżenia nawet przy `skipped`.

**6. Telemetria.** `PROBE_CHECK_FIELDS` (`scripts/lib/telemetry-rules.mjs:148`) to biała lista, a schemat zdarzenia ma `additionalProperties: false`. Wynik `dep:validate` zapisywał się jako `lint` albo wcale.

Skrypty odtworzenia: `repro-base.cjs` (jeden szablon, trzy atrapy) i `compare-versions.cjs` (dwa szablony), oba w scratchpadzie sesji, nie w repo.

## Zmiana

Wzorzec `projectLint`, bez nowego mechanizmu. Szczegóły i uzasadnienie: ORC-180 w `docs/decisions/orchestrate-rule-history.md`, wpis w `docs/DECISIONS-LOG.md` (2026-11-29).

- `CHECKS_SCHEMA`: `depValidate` (`pass|fail|skipped`) i `depValidateReport`, oba opcjonalne.
- `isDepValidateCheck` (dokładna nazwa), `depValidateFixText`, `depValidateViolations`.
- Prompt sondy, tylko przy tej kontroli: pole po nazwie skryptu, zakaz wpisu do innych pól, raport z linii `error` logu, a gdy ich brak, `tail -40`.
- `probeIsRed` i pięć predykatów odroczeń, fakty `checks.depValidate` dla weryfikatora i bramki, `probeFullyGreen`, `finalProbeSkippedFields`, `finalProbeSummary`.
- Pętla warstwy: treść poprawki przy `fail`, ostrzeżenie przy `skipped` lub braku pola. Bramka końcowa: nadpisanie GO, `stageForReview` bez stagingu przy czerwieni.
- Telemetria i dokumentacja: biała lista, schemat, ADR 0012, nagłówek `blocks/dep-cruiser.yml`, wiersz w `blocks/README.md`.

## Dowód

- `orchestrate-script` 185 (było 180), `orchestrate-flow` 33 (było 27), `telemetry-events` 33 (było 32). `orchestrate-prepare`, `workflow-lint`, `prompt-structure`, `tree-hash-binding`, `materialize-runtime` bez zmian i zielone.
- Mutacje na prawdziwym pliku, każda czerwieni oba zestawy: pole ze schematu, instrukcja z promptu sondy, składnik `probeIsRed`, doklejenie raportu do poprawki, nadpisanie bramki. Osobno biała lista telemetrii i schemat zdarzenia czerwienią `telemetry-events`. W `orchestrate-flow` osiem mutacji w pamięci jest stałym przypadkiem testowym.
- Zero zmian bez kontroli: 576 przebiegów (8 zestawów `checks` warstwy × 4 bramki × 6 trybów sondy × 3 opcje) szablonu bazowego i nowego, porównane wywołania (etykieta, prompt, model, klucze schematu) i raport, 0 różnic. Kontrola negatywna z `dep:validate`: 72 z 72 różni się.

## Czego nie zmierzono

- Czy model sondy (Haiku) trzyma się mapowania na żywym przebiegu. Testy używają atrapy.
- Czy wyjście dependency-cruiser ma linie zaczynające się od `error`. Format założony z reportera `err`, `depcruise-eval.json` trzyma tylko liczby. Przy innym formacie raport spada na `tail -40`.
- `tail` sondy (ORC-073) przeszukuje wszystkie logi warstwy, także log `dep:validate`. Dopóki skrypt w api wypisuje 23 264 ostrzeżeń, może je zebrać przy czerwieni innej kontroli. Nie zmieniono tego, to wymóg poprawki skryptu po stronie projektu.
- Czy brak skryptu daje u modelu `skipped`, a nie `fail` (podstawa: `Missing script` w logu npm).

## Dalej

Poprawka skryptu `dep:validate` w api (osobne zadanie po stronie projektu), potem włączenie `dep-cruiser` w `stack_blocks` z materialize-runtime → audit-projects → verify-project-setup i pierwszy przebieg na żywo z odczytem `step.checks.depValidate`. `chore(release)` z bumpem `METADATA.yml` idzie osobno.
