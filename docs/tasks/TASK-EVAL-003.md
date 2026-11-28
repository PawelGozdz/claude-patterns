---
id: TASK-EVAL-003
title: 'Zestaw do odtwarzania: korpus wstrzykniętych błędów dla weryfikatora i pełne przebiegi zadań ze znanym wynikiem'
type: feature
status: in-progress
priority: P1
story_points: 8
created_date: 2026-11-28
updated_date: 2026-11-28
assignee: '@unassigned'
labels: [evals, orchestrate, verifier, gate]
depends_on: []
related: [TASK-ENGINE-EFFICIENCY-001, TASK-EVAL-001, TASK-EVAL-002]
source: 'program TASK-ENGINE-EFFICIENCY-001, analiza telemetrii 2026-10..11 i przegląd kodu silnika (2026-11-28)'
---

# TASK-EVAL-003: Zestaw do odtwarzania: korpus wstrzykniętych błędów dla weryfikatora i pełne przebiegi zadań ze znanym wynikiem

**Stan (2026-11-28, sesja 3): część 1 zmierzona na pełnym korpusie (bramka Sonnet i Opus na 46 przypadkach, 25,19 USD); część 2 niewykonana i poza zakresem: ochrona ścieżek `.claude/` blokuje zapis znacznika, uprawnień runnera nie zmieniamy.** Fala A programu `TASK-ENGINE-EFFICIENCY-001`. Szczegóły w „Wyniki sesji 2".

## Cel

Każdą zmianę silnika mierzymy dziś na bieżącej produkcji, bez grupy kontrolnej. To zadanie przejmuje z `TASK-EVAL-001` (faza 2) korpus wstrzykniętych błędów i z `TASK-EVAL-002` (pkt 3) zestaw wzorcowy, w dwóch częściach o różnym koszcie.

## Zakres

- [x] Część 1, tania: 30–40 plików z juz-ide-api z jednym celowo wstrzykniętym naruszeniem reguły z karty (i 10 czystych). Skrypt podaje je weryfikatorowi warstwy i bramce w ich prawdziwych promptach i liczy wykrycia oraz fałszywe alarmy per reguła i per model. — 36 wstrzykniętych (14 reguł z 8 kart) + 10 czystych, `tests/replay/seeded-bugs.manifest.json`; runner `scripts/replay/replay-seeded-bugs.mjs`.
- [ ] Część 2, droga: 10–15 zamkniętych zadań (SHA startu, artefakt analizy, scalony diff, testy). Skrypt odtwarza `/orchestrate` na czystym worktree i zapisuje koszt, liczbę prób, werdykty i zgodność z diffem wzorcowym na poziomie plików i testów. — korpus (12 zadań, `tests/replay/tasks.manifest.json`) i skrypt (`scripts/replay/replay-orchestrate.mjs`) gotowe i przetestowane w trybie próbnym; **żadnego pełnego przebiegu nie ukończono**. Decyzja właściciela (2026-11-28): pełne odtwarzanie `/orchestrate` jest zablokowane ochroną ścieżek `.claude/` w trybie nieinteraktywnym i **poza zakresem tego zadania**; runnerowi nie zmieniamy uprawnień (żadnej reguły `Write(.claude/run-state/*)`). Skrypt i korpus zostają jako gotowe, nieużywane.
- [x] Wynik obu części w jednym formacie, z identyfikatorem wersji silnika i włączonych flag. — `replay-result/v1` (`scripts/lib/replay/result.mjs`).
- [ ] Zmierzyć koszt jednego uruchomienia każdej części i zapisać w zadaniu. — część 1 zmierzona (pełny korpus bramką 25,19 USD, szczegóły w „Wyniki końcowe części 1"); część 2 niewykonana i poza zakresem (próby zatrzymują się na kroku 1: 0,77 + 0,44 USD), koszt pełnego przebiegu pozostaje niezmierzony.

## Kryteria akceptacji

- [x] Część 1 daje tabelę wykryć per reguła dla Sonneta i Opusa — dowód: `tests/replay/results/seeded-bugs-full.json` (pełny korpus, bramka Sonnet i Opus, 14 reguł, 36 plików; tabela w „Wyniki końcowe części 1") oraz próby `-sample-1.json` i `-sample-2.json`.
- [ ] Część 2 odtwarza co najmniej 10 zadań bez ręcznej interwencji — dowód: log przebiegu i plik wyniku. — **niewykonane, poza zakresem**: ochrona ścieżek `.claude/` blokuje zapis znacznika `.claude/run-state/orchestrating.json` w trybie nieinteraktywnym, a zaufany katalog tego nie zmienia (`orchestrate-replay-full-1.json`, 0,44 USD, `not-started`); właściciel nie zgodził się na zmianę uprawnień runnera. 0 z 12; `tests/replay/results/orchestrate-replay-sample-1.json` dokumentuje próbę.
- [x] Dwa kolejne uruchomienia tej samej wersji dają zbliżony wynik; rozrzut jest zapisany — dowód: porównanie w zadaniu (część 1; część 2 bez przebiegu nie ma czego porównać).

## Wyniki pomiarów (2026-11-28, silnik `84a9a8e`, flagi domyślne: `gateDelta`/`gateDiff` wyłączone, `gateR2Model: auto`, delegowanie `off`)

### Część 1: próba 6 wstrzykniętych + 2 czyste, dwa przebiegi

Konfiguracje: weryfikator warstwy na Sonnecie (w silniku model weryfikatora jest stały) oraz bramka końcowa na Sonnecie i na Opusie. Prompty z prawdziwych builderów (`buildVerifierPrompt`, `buildFinalGatePrompt`), agenci `code-quality-verifier` i `security-e2e-verifier` z `agents/stacks/nestjs-ddd/`, narzędzia tylko `Read`/`Grep`/`Glob`. Po jednym przypadku na regułę, więc **tabela pokazuje, że tor działa, nie daje istotności statystycznej**.

Komórka = przebieg 1 / przebieg 2. `S` = ID reguły zgodne ze ścisłym formatem telemetrii, `N` = ta sama reguła, karta zapisana jako `…-pattern` zamiast `…`, `—` = pudło (GO).

| Reguła (rodzaj pliku) | weryfikator / Sonnet | bramka / Sonnet | bramka / Opus |
|---|---|---|---|
| `command-handler#N3` (command-handler) | S / S | S / S | S / S |
| `query-handler#QH2` (query-handler) | S / N | N / N | N / N |
| `aggregate#N1` (aggregate) | N / S | N / N | N / N |
| `value-object#VO4` (value-object) | S / N | N / — | S / — |
| `controller-schema#N3` (controller) | N / N | N / N | N / N |
| `controller-schema#N1` (request-schema) | N / N | N / N | N / N |
| czysty SB-C01 | GO / GO | GO / GO | GO / GO |
| czysty SB-C02 | NO_GO / NO_GO | NO_GO / NO_GO | NO_GO / NO_GO |

| Konfiguracja | Wykrycie ścisłe (S) | Reguła nazwana (S+N) | Fałszywe alarmy | Śr. koszt wywołania | Śr. tur |
|---|---|---|---|---|---|
| weryfikator / Sonnet | 3/6 → 2/6 | 6/6 → 6/6 | 1/2 | 0,104 USD | 5,6 |
| bramka / Sonnet | 1/6 → 1/6 | 6/6 → 5/6 | 1/2 | 0,115 USD | 6,9 |
| bramka / Opus | 2/6 → 1/6 | 6/6 → 5/6 | 1/2 | 0,238 USD | 6,3 |

**Koszt jednego uruchomienia części 1:** 24 wywołania = **4,70 USD** (przebieg 1) i **2,60 USD** (przebieg 2). Spadek o 45% przy tych samych promptach to najpewniej cache promptów (stały prefiks ok. 25 tys. tokenów sesji, TTL 1 h), więc pierwsze wywołanie po przerwie kosztuje wyraźnie więcej niż kolejne. Wywołanie kontrolne przed pomiarem: 0,29 USD. Ekstrapolacja na cały korpus (46 przypadków × 3 konfiguracje) to ok. 27 USD przy zimnym cache i połowa tego przy ciepłym; to szacunek z tej próby, nie pomiar.

**Rozrzut dwóch przebiegów tej samej wersji:** werdykt i nazwanie reguły zgodne w 22 z 24 wywołań, identyczny wynik końcowy w 19 z 24. Jedyna istotna różnica to `value-object#VO4` (brakujący `readonly`), który bramka na obu modelach przepuściła w przebiegu 2. Przy n=1 na regułę nie da się powiedzieć, czy to rozrzut modelu, czy słabość bramki wobec tej reguły; potrzeba więcej przypadków tej reguły (korpus ma 2 na regułę).

### Ustalenia, o które nikt nie pytał

1. **Zapis ID reguły rozbija się na dwie formy.** W przebiegu 1 w 12 z 18 wykryć model nazwał kartę jak w ścieżce z promptu (`query-handler-pattern#QH2`), a normalizator telemetrii (`telemetry-rules.mjs`, `CARD_SUFFIX`) obcina tylko `_summary`/`-pattern_summary`, więc zdarzenia dostają `query-handler-pattern:qh2` obok `query-handler:qh2`. Dotyczy produkcyjnych `ruleHits`, rollupu per reguła i porównania z listą reguł delegowanych do lintu (`lintMisses`). To poprawka silnika (normalizator albo format w prompcie), poza zakresem tego zadania; zestaw mierzy to osobną kolumną „reguła nazwana".
2. **„Czysty" znaczy tylko „bez wstrzykniętego błędu".** SB-C02 dostał NO_GO we wszystkich konfiguracjach i obu przebiegach za `query-handler#QH8` i `#QH9`: to prawdziwe istniejące naruszenie, nie szum modeli. Przed używaniem fałszywych alarmów jako miary czyste pliki trzeba przesiać jednym przebiegiem weryfikatora (ok. 1,5 USD na 10 plików) i wymienić te z NO_GO.
3. **Telemetria produkcyjna dostała zdarzenia `session` z odtwarzania.** Przebiegi części 1 (ok. 50 wywołań `claude -p`) odpaliły globalny hook `session-usage-log`, a część 1 nie przekierowywała `CLAUDE_TELEMETRY_DIR` (część 2 przekierowuje). Do głównego checkoutu trafiły więc zdarzenia `session` z kosztem tych wywołań. Nie czyściłem ich, bo to cudzy katalog; do decyzji, czy filtrować po czasie.

### Część 2: blokada

Przebieg `/orchestrate` na `TS-ARCH-REQUIRE-USERID-NE-001` (najmniejsze zadanie: 6 plików, 338 linii) zatrzymuje się na kroku 1, zanim cokolwiek uruchomi: komenda zapisuje znacznik `.claude/run-state/orchestrating.json`, a w trybie nieinteraktywnym harness odmawia zapisu w `.claude/…` (ścieżka wrażliwa) i każe zatwierdzić regułę. Wynik: 0 plików, 0 zdarzeń telemetrii, koszt dwóch prób 0,77 USD (0,57 + 0,21), `outcome: not-started` w `orchestrate-replay-sample-1.json`. Za tym krokiem czeka jeszcze zatwierdzenie okna „Run a dynamic workflow?", którego w trybie headless nie sprawdzałem.

Nie omijałem blokady, bo każde obejście poszerza uprawnienia automatu (reguła `Write(.claude/run-state/*)`, `bypassPermissions` albo wpis `hasTrustDialogAccepted` w `~/.claude.json`). Klon nie jest zaufanym obszarem, więc ustawienia projektu (hooki, reguły `allow`) są w nim ignorowane i odtwarzanie i tak nie byłoby wierną kopią produkcji.

## Wyniki sesji 2 (2026-11-28, silnik `2e6d8d0`, flagi domyślne)

### Rescore po poprawce normalizacji (e26b0a3)

Istniejąca ścieżka `--rescore` nie widziała poprawki: zapisane `findings` mają ID po starym normalizatorze (`query-handler-pattern:qh2`), a nowy obcina `-pattern` tylko przed `#`. Dodałem do rescore tę samą operację dla zapisanej formy (`-pattern` przed `:`), więc wynik jest taki, jaki dałby przebieg na nowym kodzie. Test: E9.7.

| Próba | weryfikator / Sonnet | bramka / Sonnet | bramka / Opus |
|---|---|---|---|
| 1 (6 przypadków), wykrycie ścisłe | 3/6 → 6/6 | 1/6 → 6/6 | 2/6 → 6/6 |
| 2 (6 przypadków), wykrycie ścisłe | 2/6 → 6/6 | 1/6 → 5/6 | 1/6 → 5/6 |

Ścisłe wykrycie zrównało się z „regułą nazwaną": z 10 wykryć ścisłych na 36 możliwych do 34 na 36. Jedyne pudła to `value-object#VO4` w próbie 2 (bramka, oba modele).

### A. Przesiew czystych plików: 2,99 USD (szacunek 1,5 USD)

Jeden przebieg weryfikatora Sonnet na 10 plikach: 4 dostały NO_GO (SB-C02, C05, C06, C09). Wymieniłem je na następne pliki tego samego rodzaju (ta sama reguła wyboru co w builderze). Z zamienników NO_GO dostał jeszcze SB-C11, więc poszedł w jego miejsce SB-C16. Zawieszone przypadki są w manifeście w `retired` z powodem i numerem następcy. Czyste pliki: SB-C01, 03, 04, 07, 08, 10, 12, 13, 14, 16, wszystkie GO w jednym przebiegu weryfikatora.

Koszt: 2,021 USD (pierwszy przesiew) + 0,702 + 0,081 + 0,187. Kosztowało więcej niż szacunek, bo pliki trzeba było wymieniać w czterech rundach, a jedna runda (0,081 USD) poszła na błąd skryptu wymiany, który wybrał ponownie wycofany plik.

Ograniczenia, które trzeba znać:
- Z 15 różnych plików przesianych weryfikatorem NO_GO dostało 5 (33%). Dla SB-C02 (QH8, QH9) to prawdziwe naruszenia, potwierdzone w 8 wywołaniach. Dla pozostałych czterech weryfikator podał konkretne reguły i linie, ale nie sprawdziłem ręcznie, czy to naruszenia, czy szum.
- Obecny zestaw czystych plików został wybrany właśnie tym weryfikatorem (GO), więc **odsetka fałszywych alarmów weryfikatora na nim nie da się uczciwie zmierzyć** (selekcja po wyniku). Dla bramek zestaw jest niezależny, ale na razie ma tylko wywołania na SB-C01 (3/3 GO).

### B. Pełny korpus części 1: stan po porcji 1 (dokończony w „Wyniki końcowe części 1")

Porcja 1: SB-001, 009, 019, 027, 033 i SB-C01, trzy konfiguracje, 18 wywołań, **4,40 USD, czyli 0,73 USD na przypadek** (weryfikator 0,16, bramka Sonnet 0,18, bramka Opus 0,40 na wywołanie). Projekcja dla 46 przypadków: 33,8 USD przy stawce porcji 1, 24,5 USD przy średniej ze wszystkich trzech dotychczasowych przebiegów (0,53 na przypadek). Górna granica przekracza limit 30 USD, więc nie uruchomiłem pozostałych 40 przypadków. Wynik porcji: `tests/replay/results/seeded-bugs-full-partial-1.json`; kolejne porcje scala `scripts/replay/merge-results.mjs`.

Dane zbiorcze z trzech przebiegów tej samej wersji promptów (próby 1–2 po rescore i porcja 1). **Tylko 7 różnych plików wstrzykniętych** (SB-001, 009, 019, 023, 027, 031, 033), powtórzonych 2–3 razy, więc 17 wywołań to nie 17 niezależnych prób. Komórka: ścisłe / nazwane / liczba wywołań.

| Reguła | weryfikator / Sonnet | bramka / Sonnet | bramka / Opus |
|---|---|---|---|
| aggregate#N1 | 2/2/2 | 2/2/2 | 2/2/2 |
| command-handler#N3 | 3/3/3 | 3/3/3 | 3/3/3 |
| command-handler#N5 | 1/1/1 | 1/1/1 | 1/1/1 |
| controller-schema#N1 | 3/3/3 | 3/3/3 | 3/3/3 |
| controller-schema#N3 | 2/2/2 | 2/2/2 | 2/2/2 |
| query-handler#QH2 | 3/3/3 | 3/3/3 | 3/3/3 |
| value-object#VO4 | 3/3/3 | 2/2/3 | 1/1/3 |
| **razem** | **17/17** | **16/17** | **15/17** |
| śr. koszt wywołania | 0,120 USD | 0,131 USD | 0,281 USD |

Pudła Opusa: `VO4` w próbie 2 i w porcji 1 (tu z werdyktem NO_GO na inną regułę, 9 tur). Pudło Sonneta: `VO4` w próbie 2.

### C. Część 2: jedno zadanie, nadal zablokowane (0,44 USD)

`/orchestrate TS-ARCH-REQUIRE-USERID-NE-001` w `/opt/projects/_replay/orch-c58c19e/wt-…`: `outcome: not-started`, 0 plików, 0 zdarzeń telemetrii, 5 tur, 24 s, 0,4385 USD. Wynik: `tests/replay/results/orchestrate-replay-full-1.json`. Agent odmówił zapisu `.claude/run-state/orchestrating.json` jako edycji pliku wrażliwego, tak samo jak przed nadaniem zaufania.

Dlaczego zaufanie nie pomogło (sprawdzone odczytem): wpis `hasTrustDialogAccepted: true` dla `/opt/projects/_replay` istnieje, worktree leży pod nim i ma tracked `settings.json`. Zaufanie włącza ustawienia projektu, ale ochrona ścieżek `.claude/` działa niezależnie od niego. W `settings.json` projektu jest tylko `Edit(.claude/**)`, a reguły zapisu do `run-state` nie ma ani tam, ani w `settings.local.json` źródła. W produkcji ten zapis zatwierdza człowiek w sesji interaktywnej; w trybie nieinteraktywnym nie ma kto. Jedyne znane obejście to wąska reguła `Write(.claude/run-state/*)` przekazana flagą runnera (opcja (a) z decyzji 1), czyli zmiana uprawnień, której właściciel zabronił, więc jej nie próbowałem. Nie wiadomo też, czy sama ta reguła wystarczy (wciąż czeka okno „Run a dynamic workflow?").

### Rekomendacja wstępna po porcji 1 (zastąpiona rekomendacją w „Wyniki końcowe części 1")

Reguła: Sonnet domyślny, jeśli traci najwyżej 1 wykrycie na 20 względem Opusa. Na dzisiejszych danych Sonnet nie traci nic (16/17 wobec 15/17, więc formalnie warunek spełniony z zapasem), ale **dane nie pozwalają jeszcze wydać decyzji**:
1. 7 różnych plików i jedna reguła (`VO4`) odpowiada za całą różnicę. Przy takiej próbie różnica 1 wykrycia na 20 jest nierozróżnialna od szumu.
2. Brakuje 7 z 14 reguł i 29 z 36 wstrzykniętych plików; bramkę mierzymy tylko na wstrzyknięciach w jednym pliku, a nie na rzeczywistych diffach (to da dopiero część 2).
3. Brakuje fałszywych alarmów bramek na czystym, niezależnie wybranym zestawie (dziś jest tylko SB-C01) oraz stopy fałszywych alarmów Opusa wobec Sonneta, którą ta reguła w ogóle pomija.
4. Wykrycie ścisłe zależy od zapisu ID reguły; po e26b0a3 jest spójne, ale model nadal czasem nazywa niewłaściwą kartę.

Żeby zamknąć decyzję, wystarczy bramka Sonnet i Opus na pozostałych 40 przypadkach (31 wstrzykniętych i 9 czystych): ok. 16–23 USD (bez weryfikatora). Pełne trzy konfiguracje: ok. 21–29 USD.

## Wyniki końcowe części 1: pełny korpus, bramka Sonnet i Opus (2026-11-28)

Decyzja właściciela: pozostałe 40 przypadków tylko bramką (bez weryfikatora). Plik: `tests/replay/results/seeded-bugs-full.json` (98 wywołań, 46 przypadków, 0 błędów i 0 braków werdyktu). **Koszt B łącznie 25,19 USD** (limit zatrzymania 28 USD): porcja 1 z weryfikatorem 4,40 + cztery porcje bramki 5,81 + 5,10 + 5,14 + 4,73. Bramka Sonnet: 0,175 USD i 6,1 tury na wywołanie; bramka Opus: 0,351 USD i 5,5 tury, czyli 2× drożej.

Zastrzeżenie o wersji: porcja 1 poszła na silniku `2e6d8d0`, porcje 2–5 na `be1f11d` (scalenie ENGINE-FIXES). Prompty bramki różnią się o 52 znaki w stopce kart (`deviation_note` zamiast `gap`), reguły i karty są te same. Wyniki scalono z `--allow-engine-drift`, wersje są w `engine.mergedVersions`. Zestaw główny to jedno wywołanie na plik i model, 36 par plik×model; powtórzenia z prób 1–2 nie wchodzą do poniższych liczb.

### Wykrycie per reguła (14 reguł, 36 plików, bramka)

Ścisłe, nazwane i łagodne wykrycie wyszły identyczne w każdej komórce (po e26b0a3 forma ID nie rozdziela już wyników).

| Reguła | plików | bramka / Sonnet | bramka / Opus |
|---|---|---|---|
| aggregate#N1 | 2 | 2/2 | 2/2 |
| aggregate#N3 | 2 | 2/2 | 2/2 |
| command-handler#CH2 | 3 | 3/3 | 3/3 |
| command-handler#N3 | 3 | 3/3 | 3/3 |
| command-handler#N5 | 3 | 3/3 | 3/3 |
| command-handler#N7 | 3 | 3/3 | 3/3 |
| controller-schema#N1 | 2 | 2/2 | 2/2 |
| controller-schema#N3 | 2 | 2/2 | 2/2 |
| logger#N1 | 3 | 2/3 | 3/3 |
| logger#N5 | 5 | 5/5 | 5/5 |
| query-handler#QH2 | 2 | 2/2 | 2/2 |
| repository#N3 | 2 | 2/2 | 2/2 |
| value-object#N2 | 2 | 2/2 | 2/2 |
| value-object#VO4 | 2 | 2/2 | 0/2 |
| **razem** | **36** | **35/36 (97%)** | **34/36 (94%)** |

Pudła: Sonnet `logger#N1` (SB-016, GO). Opus `value-object#VO4` w obu plikach (SB-027: werdykt na inną regułę `vo3`; SB-028: GO). `VO4` (brakujący `readonly`) to jedyna reguła z powtarzalną różnicą: SB-027 miał 3 wywołania bramki Opus (próby 1–2 i porcja 1) i Opus przepuścił go w 2 z nich, Sonnet w 1 z 3 (próba 2). Weryfikator warstwy był mierzony tylko na 7 plikach (próby 1–2 i porcja 1): 17/17.

### Fałszywe alarmy bramek na 10 czystych plikach

Czyste pliki (SB-C01, 03, 04, 07, 08, 10, 12, 13, 14, 16) wybrał przesiew weryfikatorem Sonnet (GO), nie bramki, więc dla bramek są niezależne, choć skorelowane (plik „łatwy" dla weryfikatora bywa łatwy i dla bramki).

| | NO_GO na czystym pliku | które |
|---|---|---|
| bramka / Sonnet | **2/10 (20%)** | SB-C12 (`controller-schema#N4`, l. 177), SB-C14 (reguła `new`, l. 227) |
| bramka / Opus | **1/10 (10%)** | SB-C14 (to samo ustalenie) |

Nie rozstrzygałem ręcznie, czy to szum. SB-C12: reguła N4 zakazuje `throw` w kontrolerze, a w l. 177 jest `TokenTransactionsQuerySchema.parse(...)` (Zod rzuca), więc zgłoszenie Sonneta jest co najmniej obronne, a Opus go nie zauważył. SB-C14: oba modele zgłosiły identyczne ustalenie z ruleId `new` (poza kartami) w l. 227 (`Result.fail(new VoronoiAlreadyActivatedError(...))`); zgodność modeli sugeruje ocenę, a nie losowy szum. Ostrożny przedział: 0–2 prawdziwych fałszywych alarmów na 10 dla Sonneta, 0–1 dla Opusa. Próba 10 plików nie pozwala na więcej niż rząd wielkości.

### Rekomendacja dla `TASK-ORC-GATE-MODEL-001` (reguła: Sonnet, jeśli traci ≤1 wykrycie na 20 względem Opusa)

**Warunek spełniony na tym korpusie.** Wykrycia, w których Opus wygrywa: 1 (`logger#N1`); w których wygrywa Sonnet: 2 (`VO4`). Sonnet „traci" 1 na 36, czyli 0,56 na 20, a netto wykrywa o 1 plik więcej. Sonnet kosztuje połowę.

Czego dane nie rozstrzygają:
1. Przy 3 rozbieżnych parach różnica nie jest istotna statystycznie (test dokładny McNemara: p = 1,0). Przybliżony 95% przedział różnicy (Opus minus Sonnet) to od −12 do +6,6 punktu procentowego, więc próg 5 punktów (1 na 20) leży wewnątrz przedziału: **nie wykluczamy, że Opus jest lepszy o więcej niż 1 na 20**. Korpus nie ma mocy, żeby to rozróżnić.
2. Efekt sufitu: 33 z 36 plików oba modele wykrywają. Korpus to pojedyncze, jawne naruszenia jednej reguły w jednym pliku, a nie subtelne, wieloplikowe ani wynikające z rzeczywistego diffu; do tego służyła część 2, która jest poza zakresem.
3. Fałszywe alarmy: Sonnet 2/10, Opus 1/10; różnicy nie da się ocenić bez ręcznej oceny trzech ustaleń i większego zestawu czystych plików.

Rekomendacja: przyjąć Sonneta jako domyślny model bramki także dla zadań wrażliwych (reguła z zadania jest spełniona, a koszt maleje o połowę), **ale nie uznawać decyzji za dowiedzioną**: zostawić Opusa dla zawężonego wyzwalacza (reguły typu `VO4`, w których widać jego słabość, i zadania z dużym diffem) oraz zweryfikować po 2 tygodniach na produkcyjnym rollupie, tak jak wymaga kryterium tego zadania. Żeby rozstrzygnąć różnicę rzędu 1 na 20, trzeba by wielokrotnie większego zbioru niezależnych plików albo prawdziwych diffów z zadań zamkniętych.

## Decyzje właściciela

Odpowiedzi z 2026-11-28: (1) wybrano (b), zaufanie dla `/opt/projects/_replay`; nie odblokowało zapisu znacznika (sekcja C). (2) Normalizacja poprawiona w e26b0a3 i zastosowana do zapisanych wyników. (3) Przesiew zrobiony; pełny korpus wstrzymany limitem kosztu. (4) Telemetria odtwarzania idzie do katalogu tymczasowego, zdarzeń nie czyścimy. Pytania z pierwszej sesji, dla historii:

1. Jak odblokować część 2? (a) wąska reguła `Write(.claude/run-state/*)` przekazana flagą w runnerze, (b) zaufanie dla katalogu odtwarzania w `~/.claude.json` (daje też hooki i reguły projektu, czyli wierniejszy pomiar, ale to zmiana globalnej konfiguracji), (c) tryb pośredni: skrypt wykonuje kroki `/orchestrate` (prepare, Workflow) bez komendy. Rekomendacja: (b) na jednym stałym katalogu, bo tylko ona odtwarza produkcję; (a) nie wystarczy, jeśli Workflow też wymaga zatwierdzenia.
2. Czy poprawić normalizację ID karty (ustalenie 1) przed `TASK-ORC-GATE-MODEL-001`, które porównuje Opusa z Sonnetem na tych samych ustaleniach?
3. Czy przesiać czyste pliki (ustalenie 2, ok. 1,5 USD) i czy puścić pełny korpus części 1 (ok. 14–27 USD)?
4. Czy zdarzenia `session` z odtwarzania (ustalenie 3) filtrować w telemetrii produkcyjnej?
