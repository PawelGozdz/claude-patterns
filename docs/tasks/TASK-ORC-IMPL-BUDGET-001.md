---
id: TASK-ORC-IMPL-BUDGET-001
title: 'Budżet implementera skalowany rozmiarem warstwy i diagnostyka czerwonego typechecku sondy'
type: feature
status: in-progress
priority: P2
story_points: 5
created_date: 2026-11-29
updated_date: 2026-11-29
assignee: '@unassigned'
labels: [orchestrate, implementer, budget, probe, telemetry]
depends_on: []
related: [TASK-ORC-DEPVALIDATE-PROBE-001, TASK-ORC-VERIFIER-COMPLETENESS-001]
source: 'telemetria listopada 2026: 23 z 1115 kroków implementera jako died (68 USD); sondy typecheck czerwone w 67% (api-5, 11-28) i 50% (api-2, 11-29) bez treści błędów w telemetrii'
---

# TASK-ORC-IMPL-BUDGET-001: Budżet implementera i diagnostyka typechecku sondy

**Stan (2026-11-29): A i B zaimplementowane i przetestowane na atrapie agenta (ORC-182), niescalone. C sprawdzone i tylko opisane. Żywy przebieg `/orchestrate` nie był uruchamiany, więc nie wiadomo, czy zmiana A zmniejsza liczbę kroków `died`.**

## Cel

**A.** Implementer miał stałe 40 wywołań narzędzi, a weryfikator i bramka od ORC-085 rosną z liczbą plików. W listopadzie 23 z 1115 kroków implementera skończyło cichym zgonem bez wyniku (razem 68 USD, średnio 3 USD za krok). W api-5 (TS-API-REACH-KANON-ALIGN-001) dwa takie kroki padły na dokładnie 40 wywołaniach (6,5 USD). Prompt mówił „~40 tur", więc agent mierzył w sam limit.

**B.** W sondach warstw api-5 i api-2 typecheck padał w 67% (11-28) i 50% (11-29) wobec 0-14% wcześniej. Telemetria nie miała treści ani listy plików, więc nie dało się ustalić, czy to błędy w plikach warstwy, czy skutek niedokończonych kolejnych warstw.

**C.** Sprawdzić, czy `ts` zdarzenia `step.end` oznacza start kroku zamiast końca.

## Zakres

- [x] A: `implBudget`, `scopeFileCount`, stałe `IMPL_*` w CORE szablonu; ten sam limit w `maxTurns` kroku i w prompcie; trzy miejsca wywołania (pętla warstwy, `doc-fixes`, `final-fix`).
- [x] A: prompt z twardym limitem, progiem ostrzegawczym przy 80% i mocniejszym poleceniem oddania wyniku częściowego.
- [x] B: `typecheckErrors` i `typecheckFiles` w `step.checks` (kod, schemat, aneks ADR 0012).
- [x] C: sprawdzone, zmiana nie jest jednoliniowa (sekcja niżej), bez zmian w kodzie.
- [x] Testy z mutacjami szablonu, rozmiar szablonu, wpisy w CHANGELOG, historii reguł i DECISIONS-LOG.
- [ ] Pomiar na żywych przebiegach: liczba `died` i koszt kroków implementera po zmianie. Nie wykonany.

## Kryteria akceptacji

- [x] Zakres z 30 plikami wymienionymi z nazwy daje `maxTurns` 80 i ten sam limit w prompcie, zakres z samych katalogów 40, jawne `budgets.implement` wygrywa także ponad sufit. Dowód: `orchestrate-flow`, `implementer-budget-scales-with-layer-files-and-prompt-carries-the-same-limit`.
- [x] Druga próba po 25 zmienionych plikach dostaje 70, nie 40. Dowód: `implementer-retry-budget-uses-files-changed-in-the-previous-attempt`.
- [x] Usunięcie którejkolwiek z siedmiu części z szablonu czerwieni scenariusz. Dowód: `removing-any-implementer-budget-piece-from-the-template-turns-a-scenario-red`.
- [x] Czerwony typecheck niesie listę plików (do 20) i liczbę błędów bez treści błędów, zielony i `skipped` nie dostają pól, wynik sprzed zmiany ma ten sam kształt. Dowód: `telemetry-events`, `typecheck-diagnostics-appear-only-on-a-red-typecheck-and-carry-paths-and-count-without-error-text`.
- [x] Ścieżki nie trafiają do rollupu. Dowód: `telemetry-rollups`, `typecheck-files-never-reach-the-rollup`.

## A: skąd te liczby

| Dana (telemetria, listopad 2026) | Wartość |
|---|---|
| Kroki implementera | 1115, z czego 23 `died` (2,1%) |
| Koszt kroków `died` | 68 USD, średnio ok. 3 USD |
| api-5, TS-API-REACH-KANON-ALIGN-001 | 2 kroki `died` na dokładnie 40 wywołaniach, 6,5 USD |
| Udane implementery | p50 11, p90 41, max 280 wywołań |

- Domyślne 40 zostaje. p50 = 11 pokazuje, że większość kroków go nie potrzebuje. Podniesienie dla wszystkich zwiększałoby sufit tam, gdzie nic nie wynika z rozmiaru pracy, a wymagałoby pomiaru, którego nie ma. Test pilnuje `DEFAULTS.implTurns === 40`.
- Do 10 plików bez zmian, potem +2 wywołania na plik. Limit 40 leży prawie na p90 (41), więc warstwa większa niż typowa pada na ścieżce limitu, nie na pracy. Dwa wywołania na plik to założenie (odczyt i zapis), nie pomiar; weryfikator ma 1 na plik od ORC-085.
- Sufit 80 to dwukrotność domyślnej i dwukrotność p90. Krok, który potrzebuje 280 wywołań, jest za duży na jedną warstwę i ma być podzielony (`units[]`), a nie dostać budżet.
- Rozmiar warstwy: Szablon nie ma dostępu do filesystemu. Liczą się pliki wymienione z nazwy w `scope.dirs` (`layers_scope` i `units[].dirs`) oraz pliki zmienione w poprzedniej próbie (wartość zmierzona, wygrywa, gdy większa). Katalog liczy się jako 0: policzenie całego katalogu zawyżałoby budżet warstwy, która dotyka trzech plików.
- Prompt: było „BUDŻET: ~40 tur. Gdy się kończy — NATYCHMIAST oddaj wynik". Jest: twardy limit N wywołań narzędzi, skutek przekroczenia (krok bez wyniku, praca przepada), próg `floor(0,8 N)` jako liczba (32 z 40, 64 z 80), co wpisać w `changed_files` przy wyniku częściowym. Zakaz pętli kompilacji (TS-MH-005) zostaje.

Ryzyko kosztowe: Krok, który i tak by padł, na 80 wywołaniach kosztuje ok. dwa razy tyle (6 USD zamiast 3). Zmiana się opłaca, gdy ponad połowa kroków, które padały na 40, kończy się poniżej 80. Tego nie zmierzono.

## B: dlaczego z `tsErrors`, a nie z nowego pola od Haiku

Sonda już zwraca `tsErrors`: dosłowne linie błędów z logów bieżącej sondy (`head -60`, logi czyszczone przed każdą sondą od ORC-106), a silnik parsuje je w kodzie (`typecheckErrorPaths`, ORC-082). Prośba do Haiku o osobną listę plików i liczbę dublowałaby to polem, które model musiałby policzyć i przepisać, bez możliwości sprawdzenia na żywo. `normalizeProbeChecks` wylicza więc oba pola deterministycznie, tylko przy `typecheck: fail`, z `tsErrors`, a gdy puste, z `tail`. Prompt sondy i `CHECKS_SCHEMA` bez zmian.

- `typecheckErrors` to liczba linii błędów, więc dolne ograniczenie do 60. `0` przy `fail` znaczy „sonda nie przekazała linii błędów".
- Parser w `scripts/lib/telemetry-rules.mjs` to kopia `typecheckErrorPaths` (szablon nie ma `import`). Test porównuje obie na sześciu próbkach (tsc, mypy, pyright, dart, pusty tekst).
- Ścieżki to drugi wyjątek od §3 ADR 0012, na zasadach `ruleHits[].file`: tylko lokalne surowe zdarzenia, `normalizeRuleFile` odrzuca ścieżki bezwzględne i z `..`. Rollup i eksport nie czytają `step.checks`.
- Jak czytać: `typecheckFiles` zestawić z `scope.dirs` i `dirs` warstwy (pliki poza zakresem to skutek innych warstw).

## C: czas `step.end`

`ts` kroku to `a.startedAt` w `scripts/workflow-metrics-collect.mjs:149`, nie coś w szablonie. Czas końca jest do wyliczenia (`startedAt + durationMs`, linia 166), ale to nie jest jednoliniowa poprawka. `telemetry-legacy.mjs` (linia 122) sortuje kroki po `ts` i według tej kolejności numeruje próby i wiąże werdykt z implementerem (`lastVerdictId`), więc zamiana startu na koniec przestawia numerację przy krokach nakładających się w czasie. Plik jest przy tym zmieniany w worktree `_claude-patterns-run-resume`. Zostawione do osobnego zadania z testem kolejności.

## Dowód

- `orchestrate-script` 197 (było 194), `orchestrate-flow` 42 (było 38), `telemetry-events` 36 (było 34), `telemetry-rollups` 24 (było 23). `workflow-lint`, `prompt-structure`, `tree-hash-binding`, `governance` bez zmian i zielone. Pre-commit (ok. 60 bramek) przeszedł dla obu commitów.
- Rozmiar szablonu: 242 580 → 245 803 B (limit Workflow 524 288 B).
- Siedem mutacji szablonu w pamięci, każda czerwieni scenariusz: stały budżet, brak limitu w prompcie, brak liczby plików poprzedniej próby, brak progu ostrzegawczego, jawny budżet nie wygrywa, brak sufitu, stały budżet w `final-fix`.

## Czego nie zmierzono

- Czy zmiana A dotyka tych 23 kroków? Telemetria nie niesie rozmiaru zakresu, więc nie wiadomo, ile z nich miało 11 lub więcej plików wymienionych z nazwy. Warstwy zakreślone katalogami dostają 40 w pierwszej próbie i rosną dopiero w poprawkach (po liczbie zmienionych plików). Efekt może być na pierwszej próbie mały.
- Próg 80% (32 z 40) może skracać pracę części udanych implementerów: p90 = 41, więc więcej niż 10% kroków przekracza 32 wywołania. Skutek (oddanie częściowe, dodatkowa próba) nie jest zmierzony.
- Czy agent trzyma się progu: testy używają atrapy i sprawdzają tekst promptu, nie zachowanie modelu.
- `doc-fixes` używa tej samej funkcji, ale nie ma własnego scenariusza testowego.
- `typecheckErrors` jest ograniczone przez `head -60`, a `grep` w instrukcji łapie też linie `error:` spoza typechecku.

## Dalej

Po kilku żywych przebiegach z `/orchestrate`: policzyć `died` implementera i koszt kroków (przed/po), zestawić `typecheckFiles` z zakresem warstw w api-5 i api-2. Osobno: zadanie na czas końca `step.end` (C). `chore(release)` z bumpem `METADATA.yml` idzie osobno.
