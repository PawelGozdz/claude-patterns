---
id: TASK-ORC-VERIFIER-COMPLETENESS-001
title: 'Tryb weryfikatora warstwy „tylko kompletność zadania” (verifier_scope), pilot juz-ide-api-5'
type: feature
status: in-progress
priority: P2
story_points: 5
created_date: 2026-11-29
updated_date: 2026-11-29
assignee: '@unassigned'
labels: [orchestrate, verifier, pilot, telemetry]
depends_on: [TASK-ORC-VERIFY-SAMPLING-001, TASK-ORC-LINT-DELEGATION-002, TASK-ORC-DEPVALIDATE-PROBE-001]
related: [TASK-ENGINE-EFFICIENCY-001, TASK-ORC-GATE-COST-001, TASK-EVAL-003]
source: 'decyzja właściciela 2026-11-29 (juz-ide-api-5 jako pilot nowego flow); K5 z TASK-ORC-VERIFY-SAMPLING-001'
---

# TASK-ORC-VERIFIER-COMPLETENESS-001: weryfikator warstwy sprawdza tylko kompletność zadania

**Stan (2026-11-29): opcja zaimplementowana i wyłączona domyślnie (ORC-181), testy zielone, pomiar pilota nie wykonany.**
Włączenie w juz-ide-api-5 robi sesja nadzorująca po scaleniu: ta zmiana nie dotyka żadnego projektu poza claude-patterns.

## 🎯 Goal

Decyzja właściciela z 2026-11-29: w pilocie nowego flow warstwy sprawdza głównie kod, nie model. Typecheck, testy, conformance, lint-ratchet (ast-grep) i `dep:validate` dają wynik deterministyczny. Weryfikator warstwy (LLM) ma w tym układzie sprawdzać wyłącznie to, czego kod sprawdzić nie umie: czy zadanie jest w warstwie zrobione w całości. Jakość kodu zostaje po stronie sond i bramki końcowej, która nie zmienia się wcale (pełne karty, model wg `securitySensitive`).

## Zakres

- [x] Opcja per projekt `verifier_scope: full | completeness` w `project.yml`, trwała na każdym przebiegu, domyślnie `full` (zero zmian bez niej).
- [x] Prompt weryfikatora warstwy w trybie `completeness` bez kart reguł i bez listy reguł, z jawnym zakazem oceny kodu i sześcioma punktami kompletności.
- [x] Interakcje opisane i przetestowane: `delegated_rules` i holdout, `verifySample`, `dep:validate`, bramka końcowa, poprawki implementera.
- [x] Telemetria: `run.start.run.flags.verifierScope`, rozpoznawalne `ruleId` ustaleń kompletności, schemat, biała lista flag, aneks ADR 0012.
- [x] Testy z mutacjami (`orchestrate-script`, `orchestrate-flow`, `orchestrate-prepare`, `materialize-runtime`, `telemetry-events`).
- [ ] Włączenie w juz-ide-api-5 (sesja nadzorująca, po scaleniu).
- [ ] Pomiar pilota i decyzja o utrzymaniu albo wycofaniu (plan niżej).

## Kryteria akceptacji

- [x] Bez opcji i przy każdej wartości innej niż `completeness` prompty, wywołania, modele, klucze schematów i raport są takie same jak przed zmianą. Dowód: 576 wariantów (8 zestawów `checks` warstwy × 4 zestawy `checks` bramki × 6 trybów sondy × 3 opcje) na szablonie z `615ed64` i nowym, po 3 wartości wyłączające (brak, `full`, `garbage`), czyli 1728 porównań, 0 różnic. Kontrola negatywna z `completeness`: 576 z 576 wariantów się różni.
- [x] Zła wartość to twardy błąd: `materialize-runtime` (exit 1), `orchestrate-prepare` dla `runtime.yml` i `--overrides` (exit 3). Dowód: `materialize-runtime` 7 wartości, `orchestrate-prepare` 6 wartości w `--overrides` i 1 w `runtime.yml`.
- [x] Usunięcie wycięcia kart, instrukcji „nie oceniasz kodu”, flagi telemetrii, walidacji albo okablowania czerwieni testy. Dowód: 13 mutacji na prawdziwych plikach, każda zaczerwieniła wskazane zestawy.
- [ ] Z `completeness` w api-5 odsetek NO_GO bramki 1. rundy nie przekracza progu z sekcji „Kryterium wycofania”. Czeka na pomiar.

## Wynik

### Nazwa i miejsce opcji

Nazwa: `verifier_scope` w `project.yml` i `runtime.yml`, `verifierScope` w `args`, raporcie i telemetrii. Wartości `full` (dzisiejsze zachowanie) i `completeness`.

Miejsce: klucz `project.verifier_scope`, czyli ten sam tor co `project.knowledge_collection` i `project.human_voice`. Materializator przenosi go do klucza najwyższego poziomu `runtime.yml`, `orchestrate-prepare` czyta go stamtąd, szablon dostaje `a.verifierScope`. Porównałem trzy istniejące wzorce:

| Wzorzec | Dlaczego nie |
|---|---|
| `final_gate.model` | Leży w sekcji `orchestrate` bloku stackowego, więc wartość jest wspólna dla wszystkich projektów składu. Ustawienie jej per projekt wymaga lokalnego bloku z `extends` (osobny plik i wpis w `stack_blocks` w każdym projekcie) dla jednego przełącznika. |
| `block_params` bloku `lint-delegation` | Wymaga nowego bloku (schemat, wiersz w `blocks/README.md`, walidator `validate-blocks`, wpis w `stack_blocks` plus `block_params`, czyli dwa miejsca w `project.yml` dla jednej wartości). To decyzja projektu o procesie weryfikacji, nie wkład stacku. |
| `--overrides` i `config/orchestrate-experiments.json` | Pierwszy nie jest trwały. Drugi leży w claude-patterns, nie w projekcie, a właściciel wskazał `project.yml`. `--overrides {"verifierScope": ...}` działa dodatkowo, na jeden przebieg, w obie strony. |

Najmniejsza zmiana: cztery miejsca w `materialize-runtime.mjs`, trzy w `orchestrate-prepare.mjs` (plus jedna linia w `run-meta.mjs`), brak nowego bloku, schematu bloku i rejestru w CI.

Łańcuch: `project.yml` → `materialize-runtime` (walidacja, wpis do `runtime.yml`, wkład do `inputs_hash`) → `orchestrate-prepare` (walidacja, `args.verifierScope`, flaga `runMeta.flags`) → szablon. Zmiana klucza zmienia `inputs_hash`, więc audyt widzi rozjazd `runtime.yml`. Bez klucza `runtime.yml` i hash są takie same jak przed zmianą (test porównuje `runtime.yml` z kluczem `null` i bez klucza).

Walidacja: `materialize-runtime` kończy się błędem (exit 1) dla wszystkiego poza `full` i `completeness`, także dla `Completeness`, pustego napisu, `true`, liczby i listy. `orchestrate-prepare` robi to samo dla `runtime.yml` (ręcznie edytowany plik) i dla `--overrides`, z exit 3. Szablon traktuje tylko dokładne `completeness` jako tryb, a resztę jako `full`: to druga linia obrony, nie sposób konfiguracji.

### Prompt w trybie completeness

`buildVerifierPrompt` ma wczesną gałąź przed doborem kart. Zostają dane o stanie: zakres warstwy (`scopeBlock`), fakty z sondy (`checks.*`, zakaz powtarzania typechecku i testów), lista zmienionych i usuniętych plików, pliki brudne przed startem, przypomnienie o `unverified_scope` i twardy limit wywołań. Wypadają karty reguł, blok delegacji, `CARD_PRECEDENCE`, `MINOR_REMINDER` i zdanie „oceń zgodność zmiany z regułami powyżej”. Dochodzi sekcja trybu (funkcja `completenessBlock`):

- nagłówek i pierwszeństwo nad listą kontroli, regułami, checklistą wyjścia i zasadami VETO z definicji agenta;
- „NIE OCENIASZ KODU” z listą rzeczy poza zakresem (jakość, wzorce DDD i CQRS, styl, nazwy, obsługa błędów, bezpieczeństwo implementacji, granice warstw, piramida testów) i wskazaniem, kto je sprawdza (sondy i bramka z pełnymi kartami);
- wyjaśnienie, że brak kart jest zamierzony (pusta lista wzorców nie jest błędem wywołującego);
- spec (kryteria akceptacji), analiza, decyzje z `decisions[]` i drobne poprawki z analizy; te dwie listy tylko gdy niepuste, drobne poprawki także tylko przy `autoFixMinor`. Dotychczasowy prompt weryfikatora nie niósł ich w ogóle;
- sześć punktów: (1) jednostki i pliki z zakresu warstwy dostarczone, (2) kryteria akceptacji odzwierciedlone, (3) decyzje odzwierciedlone, (4) drobne poprawki zrobione, (5) brak zmian poza zakresem, (6) testy zaplanowane istnieją (obecność, nie jakość);
- werdykt: GO przy spełnionych punktach 1, 2, 3, 5 i 6; punkt 4 nigdy nie blokuje; „kod zły, ale kompletny, to GO”.

Drobne poprawki z analizy idą do `minor_findings`, nie do `violations`: istniejący mechanizm ORC-091 zleca je implementerowi od razu, bez pełnej rundy implement i verify. Pozostałe naruszenia idą do `violations` i do `findings` z `ruleId` z zamkniętego zbioru: `completeness-unit`, `completeness-criteria`, `completeness-decision`, `completeness-scope`, `completeness-tests`.

Schemat werdyktu (GO i NO_GO, `violations`, `unverified_scope`) i cała pętla warstwy (ponowienia, `reverify` z ORC-074, ORC-117, ORC-139, ORC-084, ORC-086) są bez zmian. Dowód: test przepływu z NO_GO po pierwszej próbie daje te same wywołania co tryb `full`, a prompt poprawki implementera jest bajt w bajt taki sam.

### Sloty weryfikatorów i definicje agentów

Definicji agentów nie zmieniałem. Co czytałem:

- `inner_loop.verify` w `ddd/layers` to `code-quality-verifier`. Jego definicja jest szeroka i sprzeczna z trybem w czterech miejscach: „Verify EVERY rule by ID”, „If `{PATTERNS}` is empty or missing, STOP and report it”, „AUTOMATIC VETO” gdy brak ID reguł w raporcie implementera oraz VETO za piramidę testów i brak testów. Prompt trybu przejmuje pierwszeństwo wprost i tłumaczy pustą listę wzorców, ale to zdanie w prompcie, nie gwarancja. Czy agent o takiej definicji zastosuje się do niego, pokaże dopiero żywy przebieg, więc pilot mierzy przeciek (plan niżej).
- `security-e2e-verifier` to slot `final_gate.agent` (`ddd/layers`, `monorepo-layers`), nie slot warstwy. Tryb go nie dotyka: `buildFinalGatePrompt`, karty bramki, delegacja bramki i model bramki są bez zmian (test porównuje prompty bramki w trzech wariantach delegacji).
- Tryb dotyczy każdego agenta wołanego przez `buildVerifierPrompt`: slotu `inner_loop.verify` i nadpisań `layers[].verify` (np. `refine-quality-verifier`, `content-reviewer`). Agentów `ecc:typescript-reviewer` i `ecc:code-reviewer` z innych bloków nie czytałem (leżą w pluginie ECC). Ich definicja z natury każe recenzować kod, więc ryzyko przecieku jest tam większe niż przy `code-quality-verifier`.
- Wywołanie `verify-noop` (twierdzenie implementera, że warstwa nie wymaga zmian) jest bez zmian: nie ma kart i już mówi „nie oceniasz kodu, oceniasz twierdzenie”.

### Interakcje

- `delegated_rules` i holdout: weryfikator warstwy w trybie `completeness` nie dostaje kart ani listy, więc nie ma czego delegować. `delegationFor` zwraca `off`: brak wpisu w `report.delegation`, brak pól delegacji w kroku weryfikatora, brak liczenia holdoutu na krokach warstw. Bez błędów i bez dublowania. Delegacja bramki końcowej (`gateDelegationFor`) i jej holdout działają jak dotąd, a `prepare` ostrzega, że przy `lint-delegation` delegacja dotyczy teraz tylko bramki. W rollupie `roles.verifier.delegation` kohorta pilota nie ma więc wpisów kroków warstw, tylko bramkę.
- `verifySample` (ORC-179): decyzja zapada przed budową promptu i nie zależy od trybu (test porównuje decyzje dla trzech warstw). Warstwa pominięta przez próbkowanie nie dostaje też weryfikatora kompletności. Przy obu opcjach naraz rośnie więc szansa, że brak jednostki wyjdzie dopiero w bramce końcowej, dlatego w pilocie `verifySample` powinno zostać wyłączone.
- `dep:validate` (ORC-180): bez zmian. Fakt `checks.depValidate` dochodzi do promptu trybu tak jak do pełnego, a czerwony wynik cofa warstwę do implementera przed weryfikatorem.
- Poprawki implementera (`cardsForFix`): bez zmian, zgodnie ze zleceniem. To jednak otwarta luka, opisana w sekcji ryzyk.

### Telemetria

- `run.start.run.flags.verifierScope` (`completeness`), tylko w tym trybie. Brak pola oznacza pełny zakres: projekty bez opcji i przebiegi sprzed zmiany mają flagi bajt w bajt jak dotąd. Zmiany: `buildRunFlags` i `sanitizeRunMeta` (to ona jest białą listą flag, `scripts/lib/run-meta.mjs`), schemat zdarzeń (`enum: [full, completeness]`, addytywnie, `v` zostaje 1), aneks ADR 0012, `scripts/WORKFLOW-METRICS.md`. Kolektor nie wymagał zmian: flagi przechodzą przez `sanitizeRunMeta`.
- Raport przebiegu ma `report.verifierScope: 'completeness'` tylko w tym trybie.
- Ustalenia kompletności mają `ruleId` z prefiksem `completeness-` (bez dwukropka, więc rollup jakości kart nie liczy ich jako „karta:reguła”). To one rozpoznają w `step.ruleHits` NO_GO z powodu kompletności. Pole `cause` kroku weryfikatora zostaje `verifier`: enum jest zamknięty, a w danych K5 nie niosło informacji (121 z 121).
- Wskaźnik przecieku oceny kodu do weryfikatora: ustalenie kroku weryfikatora w kohorcie `completeness` z `ruleId` spoza `completeness-*`, albo `rules_checked` różne od 6.

### Dowód

`orchestrate-script` 194 (9 nowych), `orchestrate-flow` 38 (5 nowych, w tym 8 mutacji szablonu w pamięci), `orchestrate-prepare` 137 (6 nowych, w tym cały łańcuch `project.yml` → `materialize-runtime` → `prepare` w obie strony), `materialize-runtime` 35 (14 nowych), `telemetry-events` 34 (1 nowy). Sąsiednie zestawy bez zmian i zielone: `workflow-lint` 26, `prompt-structure` 120, `workflow-metrics`, `telemetry-rollups` 23, `telemetry-export` 12, `telemetry-report` 25.

Mutacje na prawdziwych plikach (skrypt podmienia fragment, odpala zestawy, przywraca oryginał; sumy kontrolne po przywróceniu zgodne) zaczerwieniły wszystkie wskazane zestawy:

- wycięcie gałęzi trybu z buildera, usunięcie „NIE OCENIASZ KODU”, usunięcie pierwszeństwa nad definicją agenta, delegacja warstwy żywa w trybie, brak śladu w raporcie: `orchestrate-script` i `orchestrate-flow`;
- `buildRunFlags` bez flagi, `sanitizeRunMeta` gubiący flagę, brak pola w schemacie: `telemetry-events` (pierwsza mutacja także `orchestrate-prepare`);
- brak walidacji i brak odczytu z `runtime.yml` w `prepare`: `orchestrate-prepare`;
- brak walidacji, brak wpisu do `runtime.yml` i brak wkładu do `inputs_hash` w materializatorze: `materialize-runtime` (brak wpisu także `orchestrate-prepare`).

Pierwsze podejście pokazało lukę we własnym teście: bez testu całego łańcucha usunięcie wpisu do `runtime.yml` nie czerwieniło `orchestrate-prepare`, bo zestaw podaje `runtime.yml` ręcznie. Dopisałem ten test.

Rozmiar szablonu: 234 715 → 242 580 bajtów (+7,9 KB surowo). Wpływu na limit okna zatwierdzenia skryptu (200 tys. po minifikacji, api-5 miało 158 tys.) nie mierzyłem na prawdziwym projekcie; szacunek to kilka tysięcy znaków więcej.

## Rationale z danych K5 i ryzyko

Dane z `TASK-ORC-VERIFY-SAMPLING-001`: po GO weryfikatora bramka końcowa odrzuciła 121 razy w 1. rundzie (164 NO_GO kroków bramki ogółem). Klasy reguł liczone są na 51 parach krok i reguła z 36 NO_GO, które mają `ruleHits` (od 2026-11-11): 9 sprawdzalnych kodem, 3 widoczne w jednej warstwie, 4 widoczne dopiero między warstwami, 7 bez możliwości przypisania i 28 bez znanej reguły. Mianowniki są różne (121 to NO_GO, 51 to pary), więc te liczby nie sumują się do siebie. Weryfikator warstwy w 1. próbie daje GO w 95,1% kroków (445), a cokolwiek znajduje w 4,9% (ok. 22 z 445). Jego koszt w 1. próbie to 9,9% kosztu kroków (201 z 2038 USD), 18% razem z próbami 2 i dalszymi.

Argumenty za trybem: reguły sprawdzalne kodem (9 z 51) i tak łapią sondy, a weryfikator rzadko zgłasza trafienia (30 niepustych `ruleHits` na 643 kroki z tym polem), więc jego dzisiejszy wkład w jakość kodu jest słabo widoczny. Skala kart: zadanie api-5 z 19 kartami niosło 86 tys. znaków kart w każdym prompcie weryfikatora, które w trybie `completeness` znikają.

Ryzyko główne: reguły, które dziś weryfikator łapie w warstwie, w trybie `completeness` wypłyną dopiero w bramce końcowej. Dotyczy to 3 reguł widocznych w jednej warstwie (`sep1`, `sep2`, `n6`, każda z pojedynczym wystąpieniem) oraz przypadków, których nie umiemy sklasyfikować (28 `new` i 7 bez przypisania). Skutek to więcej NO_GO bramki, a bramka jest najdroższym krokiem: według zlecenia właściciela runda bramki kosztuje 1,99 do 5,06 USD (liczby ze zlecenia, nie liczyłem ich w tej turze), a każda runda naprawcza dokłada implementera i drugą bramkę. Oszczędność po stronie weryfikatora warstwy nie jest zmierzona, więc bilans netto jest nieznany. Dlatego opcja wchodzi wyłączona i z kryterium wycofania.

Ryzyko drugie, znalezione przy pisaniu testów: poprawka po NO_GO kompletności dostaje mniej kart, niż powinna. `cardsForFix` zostawia karty, których reguły cytuje ustalenie, a ustalenie `completeness-*` nie cytuje żadnej. Sprawdzenie na przykładzie: z trzech kart zostały dwie (pełny wzorzec i karta bez numerów reguł), a karta z numerami reguł wypadła, z dopiskiem „Karty pominięte w poprawce”. Poprawka „brakuje jednostki” to pisanie nowego kodu, więc implementer pisze go bez tych kart, a bramka końcowa dopiero potem je egzekwuje. Zlecenie kazało zostawić `cardsForFix` bez zmian, więc tego nie ruszałem. Propozycja na kolejny krok (osobny wpis, po zgodzie właściciela): w trybie `completeness` poprawka z ustaleniami `completeness-*` zachowuje pełny komplet kart warstwy.

Ryzyko trzecie: w kohorcie pilota weryfikator nie zgłosi `[lint_miss]` (nie ma listy reguł), więc przeciek lintu widać tylko w bramce, gdzie holdout 30% zostaje.

## Plan pomiaru pilota (api-5 kontra reszta)

Żadnego płatnego przebiegu ani odtwarzania nie uruchamiałem. Pomiar idzie z produkcyjnej telemetrii po włączeniu w api-5.

Kohorty: pilot to przebiegi z `run.start.run.flags.verifierScope = completeness` (api-5). Porównania: (a) api-5 przed i po włączeniu, (b) reszta floty w tym samym oknie (pełny zakres). Obie są obserwacyjne, nie losowane: api-5 ma też holdout lint-delegation 30% i inną mieszankę zadań, więc zbiór jest szumny. Czystsze ramię kontrolne dałoby `--overrides {"verifierScope": "full"}` na części zadań api-5 (np. wg parzystości numeru zadania), ale to uderza w wymóg „pilot na każdym przebiegu”, więc decyzja należy do właściciela.

Metryki (per przebieg i per zadanie, z `telemetry/events`):

1. Odsetek NO_GO bramki w 1. rundzie (`run.round1Verdict`), baza z K5: 105 z 295 przebiegów (ok. 36%).
2. Liczba rund bramki na zadanie (czy jest `final-gate-r2`, `run.finalCause`).
3. Koszt na zadanie (`run.costUsd`) i koszt kroków `verifier` osobno.
4. `depValidate` pass/fail w krokach `probe` (`step.checks.depValidate`): czy sonda łapie to, co weryfikator miał łapać.
5. `lint_miss` w bramce (`roles.gate.delegation.*.lintMisses`), próg z `TASK-ORC-LINT-DELEGATION-002`: najwyżej 1 na 30 bramek.
6. Rozkład `ruleId` w NO_GO bramki pilota: ile to reguły z kart, które weryfikator pełnego zakresu mógłby złapać (`karta:id`), a ile `new`.
7. Przeciek oceny kodu: odsetek kroków `verifier` pilota z ustaleniem o `ruleId` spoza `completeness-*` albo z `rules_checked` różnym od 6.
8. Odsetek NO_GO weryfikatora warstwy z powodu `completeness-*` (czy tryb w ogóle coś łapie).

Minimalna próba: 15 przebiegów pilota z bramką. Przy bazowym odsetku NO_GO ok. 36% różnica kilku punktów na tej próbie to szum, więc wynik wiąże się z listą reguł z punktu 6, nie z samym odsetkiem.

## Kryterium wycofania

Wycofanie to usunięcie klucza albo `verifier_scope: full` w `project.yml` api-5 i ponowna materializacja, bez zmiany kodu silnika. Propozycja progów (liczby do zatwierdzenia przez właściciela, nie wynikają z danych):

- odsetek NO_GO bramki w 1. rundzie powyżej 50% po co najmniej 15 przebiegach pilota (baza ok. 36%), albo
- średnia liczba rund bramki na zadanie co najmniej 1,5 raza większa niż w oknie bazowym api-5 (60 dni przed włączeniem), albo
- koszt na zadanie o ponad 20% wyższy od mediany z okna bazowego mimo niższego kosztu weryfikatora, albo
- więcej niż 1 `lint_miss` na 30 bramek (próg z LINT-DELEGATION-002), albo
- przeciek oceny kodu (punkt 7) w ponad 20% kroków weryfikatora: wtedy tryb nie robi tego, co deklaruje, i trzeba zmienić prompt albo definicję agenta, a nie czekać na dane o kosztach.

Utrzymanie wymaga spełnienia progów 1 do 3 i 5 jednocześnie.

## Włączenie w api-5 (dla sesji nadzorującej, po scaleniu)

1. W `.claude/config/project.yml` projektu pod `project:` dopisać `verifier_scope: completeness`.
2. `node scripts/materialize-runtime.mjs <projekt>`, potem `verify-project-setup`. W `runtime.yml` pojawia się `verifier_scope: completeness`.
3. Pierwszy `orchestrate-prepare` pokaże ostrzeżenie o trybie (i o delegacji tylko w bramce, jeśli `lint-delegation` jest włączone).
4. Wycofanie: usunąć klucz i powtórzyć krok 2.

## Czego nie zmierzono

- Czy agent o szerokiej definicji (`code-quality-verifier`, a tym bardziej `ecc:*-reviewer`) trzyma się promptu trybu na żywym przebiegu. Testy używają atrapy agenta i sprawdzają treść promptu, nie zachowanie modelu.
- Czy tryb obniża koszt przebiegu i jak zmienia odsetek NO_GO bramki. Górna granica oszczędności po stronie weryfikatora nie została policzona (ORC-179 liczył ją dla próbkowania, nie dla krótszego promptu).
- Wpływ na limit okna zatwierdzenia skryptu na prawdziwym projekcie.
- Liczb 121 i 1,99 do 5,06 USD ze zlecenia nie przeliczałem na zdarzeniach (121 zgadza się z K5; zakres kosztu rundy bramki pochodzi ze zlecenia).
