---
id: TASK-ORC-VERIFY-SAMPLING-001
title: 'Weryfikator warstwy: co przepuszcza do bramki i weryfikacja na próbce przy zielonych kontrolach'
type: feature
status: in-progress
priority: P2
story_points: 5
created_date: 2026-11-28
updated_date: 2026-11-28
assignee: '@unassigned'
labels: [orchestrate, verifier, cost]
depends_on: [TASK-EVAL-003, TASK-ORC-ENGINE-FIXES-001]
related: [TASK-ENGINE-EFFICIENCY-001, TASK-ORCH-VERIFY-BUDGET-001, TASK-COST-CONTEXT-001]
source: 'program TASK-ENGINE-EFFICIENCY-001, analiza telemetrii 2026-10..11 i przegląd kodu silnika (2026-11-28)'
---

# TASK-ORC-VERIFY-SAMPLING-001: Weryfikator warstwy: co przepuszcza do bramki i weryfikacja na próbce przy zielonych kontrolach

**Stan (2026-11-28): K5 policzone, opcja `verifySample` zaimplementowana i wyłączona domyślnie (ORC-179), pomiar kosztu nie wykonany.**
Fala C programu `TASK-ENGINE-EFFICIENCY-001`. Pomiar z opcją i bez niej wymaga pełnych przebiegów, czyli części 2 `TASK-EVAL-003`, która jest zablokowana.

## Cel

Weryfikator warstwy to 18% kosztu i w pierwszej próbie daje GO 999 razy na 1035, a bramka potem odrzuca 105 z 295 przebiegów. Albo weryfikator sprawdza nie to, co trzeba, albo jest zbędny przy zielonych kontrolach deterministycznych.

## Zakres

- [x] K5: lista reguł z NO_GO bramki po GO weryfikatora, z podziałem na sprawdzalne kodem, widoczne w jednej warstwie i widoczne dopiero między warstwami (tabela niżej).
- [ ] Reguły widoczne w jednej warstwie: poprawić prompt weryfikatora albo przenieść do lintu. Nie wykonane: te reguły mają w telemetrii po jednym wystąpieniu, a kandydaci do lintu są wskazani niżej (sekcja „Co z tym zrobić").
- [x] Opcja `verifySample` (domyślnie wyłączona): przy zielonych sondach weryfikator idzie na deterministycznie losowanej części warstw, reszta przechodzi od razu do następnej warstwy. Dowód: `tests/flow-evals/orchestrate-script` (180), `orchestrate-flow` (27), `orchestrate-prepare` (108), `telemetry-events` (32), `workflow-metrics`.
- [ ] Pomiar na zestawie pełnych przebiegów: koszt i liczba NO_GO bramki z opcją i bez. Nie wykonany, plan niżej.

## Kryteria akceptacji

- [x] Lista K5 istnieje i każda reguła ma przypisaną klasę — dowód: tabela w tym zadaniu, liczby odtwarza `node scripts/gate-after-verifier-report.mjs --dir telemetry/events --months 2026-10,2026-11`.
- [ ] Z `verifySample` liczba NO_GO bramki na zestawie nie rośnie o więcej niż 1 — dowód: plik wyniku. Czeka na pomiar.

## Wynik

### K5: co bramka końcowa odrzuca po GO weryfikatorów

**Źródło.** Zdarzenia `step.end` procesu `orchestrate`, rola `gate`, kroki bramki końcowej (`step.id` zaczyna się od `final`), wynik `no_go`; pliki `telemetry/events/2026-10.jsonl` i `2026-11.jsonl` do 28.11 (tylko odczyt). Pola: `step.ruleHits[].ruleId`, `step.blamed`, `step.unblamed`, `outcome`, `runId`.

**Dlaczego „po GO weryfikatora" jest z konstrukcji.** Bramka końcowa startuje, gdy każda warstwa zamknęła się na GO albo GO_WITH_GAPS. Każdy jej NO_GO dotyczy więc kodu, który weryfikator warstwy wcześniej przepuścił. Sprawdzenie na danych: dla 74 NO_GO 1. rundy z niepustym `blamed` (101 wskazanych warstw) znalazłem krok weryfikatora dla 77 warstw, dopasowując po prefiksie `step.id`, a jego ostatni wynik był GO w każdym z 77 przypadków. Dla 24 warstw nie znalazłem kroku weryfikatora w zdarzeniach; przyczyny nie ustalałem.

**Co zdarzenia niosą, a czego nie.**

| Pytanie | Liczba | Uwaga |
|---|---|---|
| Kroki bramki końcowej | 460 | w tym 164 `no_go` w 124 przebiegach |
| NO_GO z polem `ruleHits` | 36 (31 przebiegów) | pole istnieje od 2026-11-11 (TASK-OBS-018); każdy NO_GO od tej daty je ma (36 z 36), wcześniejsze 128 nie mają identyfikatorów reguł (część ma przypisanie do warstw, patrz niżej) |
| Niepuste `ruleHits` | 35 | w 21 z nich same `new` (ustalenie bez znanej reguły), więc tylko 14 NO_GO wskazuje znaną regułę |
| Pole `cause` | 121 z 121 NO_GO 1. rundy ma wartość `verifier` | pole nie niesie powodu |
| Tekst powodu NO_GO | brak w zdarzeniach | z założenia: telemetria nie zapisuje treści ustaleń |
| Przypisanie reguły do warstwy | brak | `ruleHits[].file` jest tylko w lokalnych zdarzeniach, a `blamed` to lista warstw całego kroku |

**Przypisanie do warstw (`blamed`/`unblamed`), wszystkie 164 NO_GO.** To zastępcza miara „widoczne w jednej warstwie", liczona na kroku, a nie na regule. `blamed` zapisuje tylko pierwszy krok bramki w przebiegu (TASK-OBS-012), więc „brak pola" obejmuje też rundy 2+ i zdarzenia sprzed zmiany.

| Przypisanie | Kroki |
|---|---|
| 1 warstwa, 0 nieprzypisanych | 29 |
| 2 i więcej warstw, 0 nieprzypisanych | 14 |
| warstwy plus nieprzypisane (dokument, luka, przyczyna maszynowa) | 31 |
| same nieprzypisane | 46 |
| brak pola `blamed` | 44 |

**Reguły z NO_GO bramki (21 identyfikatorów, 51 par krok i reguła).** Kolumna „kroki / przebiegi" liczy kroki bramki i przebiegi, w których identyfikator wystąpił. Treść reguły pochodzi z kart w `patterns/` tego repo (identyfikator jednoznaczny) albo z klasyfikacji wpisów pamięci bramki w `TASK-ORC-GATE-COST-001` (E4, krok 1).

| ruleId | kroki / przebiegi | Reguła | Klasa | Uzasadnienie |
|---|---|---|---|---|
| `de3` | 2 / 2 | nowy kod błędu domeny ma wpis w mapperze (`domain-errors`) | sprawdzalna kodem | porównanie enuma z mapperem jest deterministyczne, ale dotyczy dwóch plików (domena i infrastruktura), więc to check międzyplikowy, nie reguła ciała pliku |
| `command-handler:ch5` | 1 / 1 | `throw` w pliku handlera | sprawdzalna kodem | reguła `CH-NO-THROW` już jest w `tools/conformance/rules.json`; nie wiadomo, czy projekt miał ją w `checks:` tej warstwy (cudzych konfiguracji nie czytałem) |
| `aggregate:a5` | 1 / 1 | metody agregatu nie rzucają | sprawdzalna kodem | detektor `throw` istnieje (używa go `CH-NO-THROW`), brakuje wpisu dla plików agregatów |
| `vo3` | 1 / 1 | VO tworzone przez `static create` zwracające `Result` | sprawdzalna kodem | sygnatura metody w AST |
| `safe-error-propagation:n2`, `safe-error-propagation-pattern:n2` | 1 + 1 / 2 | `Result.fail(new X(error.message))` | sprawdzalna kodem | wzorzec składniowy; to ten sam identyfikator zapisany dwiema nazwami karty, czyli normalizacja `ruleId` nie scala wariantu z `-pattern` |
| `specification-policy:sp10` | 1 / 1 | specyfikacja ma niezależny test jednostkowy | sprawdzalna kodem | para plików; specyfikacja leży w domenie, a test w warstwie testów, więc weryfikator domeny go nie zobaczy, a kod tak |
| `testing-pyramid:tp5` | 1 / 1 | marker testu przy nowej regule w `BUSINESS_RULES` | sprawdzalna kodem | porównanie YAML z testami, międzyplikowe |
| `safe-error-propagation:sep1` | 1 / 1 | repozytorium zwraca generyczny komunikat | widoczna w jednej warstwie | infrastruktura; ocena, co jest nazwą tabeli w `message`, jest częściowo semantyczna |
| `sep2` | 1 / 1 | handler loguje surowy błąd przed zwrotem generycznego | widoczna w jednej warstwie | aplikacja; kolejność wywołań w jednej metodzie |
| `acl-registry:n6` | 1 / 1 | połknięcie błędu ACL bez klasyfikacji infra i domena | widoczna w jednej warstwie | ocena semantyczna w jednym miejscu |
| `docs-decisions-unowned-by-code-layers` | 1 / 1 | artefakt wymagany decyzją nie powstał (E4 #11) | widoczna dopiero między warstwami | dokument leży poza `layers_scope` warstw kodu |
| `failclosed-field-never-populated` | 1 / 1 | pole fail-closed nigdy nie jest wypełniane (E4 #16) | widoczna dopiero między warstwami | producent i konsument w różnych warstwach, testy zielone |
| `revived-dead-path-meets-new-state` | 1 / 1 | wskrzeszona martwa ścieżka trafia na nowy stan (E4 #31) | widoczna dopiero między warstwami (niepewne) | E4 oznaczył to jako metodę przeglądu rundy 2 z granicą do klasy B |
| `removal-leaves-refs-outside-code-gates` | 1 / 1 | usunięcie zostawia odwołania poza bramkami kodu | widoczna dopiero między warstwami (z nazwy) | wpisu o tej nazwie nie ma w klasyfikacji E4; najbliższy jest #33 (`route_removal_leaves_test_tooling_refs`), więc klasa wynika z nazwy, nie z odczytu treści |
| `n4` | 1 / 1 | identyfikator występuje w ponad dwudziestu kartach | nie do przypisania | bez prefiksu karty nie wiadomo, o którą regułę chodzi |
| `d2`, `d3`, `d7`, `d12` | 2 / 2, 1 / 1, 2 / 2, 1 / 1 | w kartach `patterns/` tego repo nie ma takich identyfikatorów | nie do przypisania | wyglądają na numery decyzji z kart projektowych (`patterns-local`); ich odczyt to cudze repozytorium, poza zakresem tej tury |
| `new` | 28 / 24 | ustalenie bez znanego identyfikatora | nie do przypisania | 42 trafienia z plikiem, podzielone po rozszerzeniu: 24 kod, 11 testy, 1 SQL, 6 inne |

**Podsumowanie klas (pary krok i reguła, razem 51).**

| Klasa | Pary | Udział |
|---|---|---|
| sprawdzalna kodem | 9 | 18% |
| widoczna w jednej warstwie | 3 | 6% |
| widoczna dopiero między warstwami | 4 | 8% |
| nie do przypisania (znany identyfikator bez karty albo wieloznaczny) | 7 | 14% |
| `new` (bez identyfikatora) | 28 | 55% |

**Ograniczenia.** Próba jest mała: 36 NO_GO z 17 dni, po jednym wystąpieniu na większość reguł. Krok weryfikatora prawie nie raportuje trafień (30 niepustych `ruleHits` na 643 kroki z tym polem), więc zerowa zgodność reguł bramki z regułami weryfikatora w tym samym przebiegu (0 z 51) nie dowodzi, że weryfikator reguły przeoczył. Mogło jej zabraknąć w karcie, mógł ją sprawdzić i nie zgłosić, albo reguła dotyczy innej warstwy. Odróżnić tych przypadków z dzisiejszych zdarzeń się nie da.

**Minimalne pola, które zamieniłyby K5 w liczbę rozstrzygającą (propozycja, nie zaimplementowane).**
1. `ruleHits[].layer` w lokalnych zdarzeniach bramki, wyliczane tą samą funkcją plik → warstwa co `blamed` (jak `file`, tylko lokalnie). Daje przypisanie reguły do warstwy zamiast listy warstw całego kroku.
2. Lista nazw kart w prompcie weryfikatora (`step.cards`, nazwy bez treści, do 30). Pozwala odróżnić „reguły nie było w kartach weryfikatora" od „weryfikator ją widział i przepuścił".

Bez tych dwóch pól dalsze liczenie K5 będzie tylko dokładniejsze, nie rozstrzygające.

### Co z tym zrobić (pkt 2 zakresu)

Decyzja: w tej turze nie zmieniam promptu weryfikatora ani reguł lintu. Powód jest liczbowy: reguły widoczne w jednej warstwie mają w telemetrii po jednym wystąpieniu (3 pary), a zmiana promptu weryfikatora dotyka każdego przebiegu i każdej warstwy. Przy takiej próbie nie odróżnię efektu od szumu.

Kandydaci do lintu, do podjęcia po dwóch tygodniach danych z polem `ruleHits` (propozycja progu: co najmniej 3 wystąpienia w co najmniej 3 przebiegach):
- `ch5`: reguła `CH-NO-THROW` istnieje, więc sprawdzić, czy wszystkie projekty mają `conformance` w `checks:` warstwy aplikacji; to konfiguracja, nie kod silnika.
- `a5`: wpis w `tools/conformance/rules.json` z istniejącym detektorem `throw` dla plików agregatów; wymaga pomiaru fałszywych trafień na prawdziwym kodzie (cudze repozytorium, więc zgoda właściciela).
- `n2` (`Result.fail(new X(error.message))`) i `vo3` (sygnatura `static create`): potrzebują nowych detektorów w `body-detectors.mjs`.
- `de3`, `sp10`, `tp5`: sprawdzenia międzyplikowe, więc zgodnie z ustaleniem z `TASK-ORC-GATE-COST-001` (E4, krok 3) należą do projektu, nie do `tools/conformance`.

### Opcja `verifySample` (ORC-179)

Opcja jest domyślnie wyłączona. Bez niej prompty, wywołania agentów, raport i zdarzenia są takie same jak przed zmianą (testy porównują całe wywołania i raport, także dla wartości spoza zakresu).

- **Włączenie.** `--overrides {"verifySample": 0.5}`. Wartość to udział warstw, które weryfikujemy, liczba z przedziału otwartego (0, 1). Wartość spoza przedziału (0, 1, tekst, `true`) wyłącza opcję i daje ostrzeżenie w `warnings[]`, więc 0 nigdy nie znaczy „nie weryfikuj niczego". Do pliku `config/orchestrate-experiments.json` opcja nie weszła: ten mechanizm zna tylko wartości logiczne i wyliczenia, a eksperyment na jednej instancji można zrobić przez `--overrides`.
- **Kwalifikacja warstwy.** Próbkowanie dotyczy wyłącznie pierwszej próby po zwykłej implementacji (nie poprawki, nie wznowienia po cichej śmierci), niepustego zakresu plików i sondy w pełni zielonej: każde pole to `pass`, brak pola albo `skipped` dla kontroli, której warstwa nie deklaruje; `fail`, `deferred` i `skipped` albo brak dla kontroli zadeklarowanej (ślepa sonda) wykluczają, a typecheck albo testy muszą mieć co najmniej jeden `pass`. Warstwa po czerwonej sondzie albo po NO_GO weryfikatora jest zawsze weryfikowana: tam weryfikator ma największą szansę coś znaleźć.
- **Losowanie.** Ten sam mechanizm co holdout delegacji (`delegationHash`, FNV-1a z `zadanie|SHA startu|zakres`), z solą `verify-sample:` przed id warstwy. Bez soli ziarno byłoby identyczne jak w delegacji, więc warstwy z holdoutu byłyby dokładnie warstwami weryfikowanymi (test niezależności to sprawdza). `runId` nie wchodzi do ziarna, więc wznowienie i ponowny przebieg tego samego zadania na tym samym SHA wybiorą te same warstwy.
- **Efekt.** Warstwa pominięta zamyka się jako `GO` z polem `verifySkipped: 'sample'` w `report.layers[]`. Nie dostaje `treeHash` (nikt nie wydał werdyktu, który dałoby się związać z drzewem). Sonda, bramka końcowa i reszta warstw działają jak zawsze.
- **Telemetria.** `run.start.run.flags.verifySample` (liczba z (0, 1), tylko przy włączonej opcji) i `run.start.run.verifySkipped` (id pominiętych warstw, pole obecne, nawet puste, tylko przy włączonym próbkowaniu). Warstwa zweryfikowana to warstwa z krokiem `verifier` w `step.end`; warstwa z `verifySkipped` kroku nie ma. Warstwa bez kroku i bez wpisu w `verifySkipped` zatrzymała się wcześniej (czerwona sonda, halt). Raport przebiegu ma dodatkowo `report.verifySample = { rate, skipped, sampledIn }`: `sampledIn` to warstwy zakwalifikowane, które los skierował do weryfikatora, więc faktyczny udział próby to `skipped / (skipped + sampledIn)`. Zmiany: schemat (`run.flags.verifySample`, `run.verifySkipped`), `buildRunFlags`/`sanitizeRunMeta`, `runResultFields` w kolektorze, walidator schematu zna teraz `exclusiveMinimum`/`exclusiveMaximum`.
- **Testy.** Rozkład i deterministyczność losowania (1000 identyfikatorów, udział w granicach, brak wpływu `runId`, inne zadanie daje inny podział), niezależność od podziału holdoutu, 16 przypadków niekwalifikujących i 2 kwalifikujące, położenie wywołania w pętli, przepływ z atrapą agenta (pominięcie, próba, czerwona sonda, NO_GO po próbie, powtarzalność), opcja wyłączona bez zmian, `prepare` (wartość domyślna, `--overrides`, wartości spoza zakresu, literówka), schemat i konwerter zdarzeń, kolektor. Sześć mutacji szablonu (bez warunku pierwszej próby, odwrócony próg, bez warunku trybu, bez soli, ślad w raporcie bez opcji, sonda zawsze zielona) zaczerwieniło właściwe przypadki; szablon przywrócono i porównano z kopią.

**Górna granica oszczędności (telemetria 2026-11, koszt z tabeli cen repo, zaniżony o ok. 9%).** Koszt kroków weryfikatora w 1. próbie to 9,9% kosztu wszystkich kroków (201 z 2038 USD), a nie 18% (tyle wynosi cały weryfikator, razem z próbami 2+, których opcja nie dotyka). Pierwsza próba kończy się GO w 95,1% przypadków (445 kroków). Sondę w pełni zieloną w 1. próbie ma najwyżej 67,5% warstw (501 z 742 sond; przybliżenie: `skipped` liczone jako zielone, więc to granica górna). Przy udziale weryfikowanych 0,5 oszczędność nie przekroczy więc ok. 3,3% kosztu przebiegu (0,099 × 0,675 × 0,5), przy 0,3 ok. 4,7%. To rachunek na dzisiejszej mieszance zadań, nie pomiar. W zamian wycinamy sprawdzenie, które w 1. próbie znajduje błąd w 4,9% kroków (ok. 22 z 445).

### Plan pomiaru (nie wykonany)

Pomiar wymaga części 2 `TASK-EVAL-003` (odtwarzanie pełnych przebiegów na 10 do 15 zamkniętych zadaniach juz-ide-api), która jest zablokowana. Nie uruchamiałem żadnego płatnego przebiegu ani odtwarzania.
1. Dwa ramiona na tym samym zestawie, z tym samym SHA startu i artefaktem analizy: `verifySample` wyłączone oraz `--overrides {"verifySample": 0.5}`. Ramię z opcją powtórzyć co najmniej trzy razy, bo bez powtórzeń nie da się oddzielić efektu od szumu przebiegu.
2. Metryki z odtworzenia (nie z produkcji): koszt przebiegu i koszt kroków `verifier`, liczba kroków `verifier` (z `step.end`), `run.start.run.verifySkipped` i `report.verifySample`, liczba NO_GO pierwszej bramki oraz identyfikatory reguł z `node scripts/gate-after-verifier-report.mjs`.
3. Kryterium z zadania: NO_GO bramki z opcją nie rośnie o więcej niż 1 na zestawie. Zestaw 10 do 15 zadań wykryje tylko duży wzrost (przy 35% NO_GO 1. rundy różnica o jeden to szum), więc wynik ma wartość tylko razem z listą reguł, które bramka znalazła w warstwach pominiętych.
4. Wcześniej zmierzyć koszt jednego pełnego odtworzenia (kryterium etapu 0 programu), żeby wiedzieć, ile ramion i powtórzeń się mieści.

### Obserwacje poboczne

- FNV-1a z holdoutu delegacji grupuje wyniki, gdy identyfikatory różnią się tylko ostatnim znakiem: dla `layer-0` do `layer-999` udział „weryfikowanych" przy p = 0,1 wyniósł 21,6% zamiast 10%. Prawdziwe identyfikatory warstw (`application:producer`) różnią się na całej długości, więc w produkcji problem jest mniejszy, ale dotyczy też holdoutu. Mechanizmu nie zmieniałem, bo przesunąłby przydział w trwającym pilotażu delegacji.
- Pole `cause` kroku bramki ma wartość `verifier` w 121 z 121 NO_GO 1. rundy, więc dziś nie służy do niczego.
- Równolegle, w worktree `_claude-patterns-gate-model`, jest niezacommitowany claim ORC-178 (`securitySensitive`) i zmiany w `scripts/orchestrate-prepare.mjs`. Dlatego ta praca zajmuje ORC-179. Zmiany w `prepare` leżą w innych miejscach pliku, ale przy scalaniu możliwy jest konflikt.
