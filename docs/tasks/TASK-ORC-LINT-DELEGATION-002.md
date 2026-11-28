---
id: TASK-ORC-LINT-DELEGATION-002
title: 'Delegowanie reguł w bramce końcowej (E2b) i wycinanie reguł delegowanych z kart w promptach weryfikatorów'
type: feature
status: in-progress
priority: P2
story_points: 8
created_date: 2026-11-26
updated_date: 2026-11-26
assignee: '@unassigned'
labels: [orchestrate, verifier, gate, lint, cost, telemetry]
depends_on: [TASK-ORC-LINT-DELEGATION-001]
related: [TASK-ORC-GATE-COST-001, TASK-OBS-018, TASK-OBS-019]
source: 'konsultacja cp-przepiecie (2026-11-23..26) z orkiestratorem juz-ide-api; telemetria od 2026-11-14 (92 bramki, 445 kroków warstw)'
---

# TASK-ORC-LINT-DELEGATION-002: reguły sprawdzone przez lint nie wchodzą do promptu weryfikatora

**Stan (2026-11-27): zaimplementowane w drzewie roboczym, niezacommitowane. Pilot: juz-ide-api-5 (13 reguł, holdout 30%).**
Analiza ręczna (`docs/tasks/analysis/TASK-ORC-LINT-DELEGATION-002.analysis.md`, `approved`; Q1: skrót, Q2: 30%, Q3: najwyżej 1 `lint_miss` na 30 bramek).

**Wynik pomiaru na prawdziwych kartach (zadanie api-5, 19 kart, 86 tys. znaków):** 10 delegowanych reguł skraca karty o 756 znaków, a blok
delegacji kosztuje więcej, więc prompt trybu `on` wychodzi minimalnie DŁUŻSZY niż pełny. Delegowanie wszystkich 58 reguł z `LINT_COVERAGE`
(bez safe-error i CH1) skróciłoby karty o ok. 12% (ok. 10 tys. znaków; 1 karta wypada w całości). Karty nie są główną dźwignią kosztu:
wartość pilota to porównanie NO_GO i `lint_miss` w `on` vs `holdout`, a oszczędność tokenów wyjdzie z rollupu, nie z założenia.

## 🎯 Goal

ORC-174 (zadanie -001) dopisuje do promptu weryfikatora listę „nie sprawdzaj tych reguł", ale **karty zostają w całości**.
Weryfikator nadal czyta tekst reguł, które sprawdził już lint, więc koszt kroku prawie się nie zmienia. Chcemy, żeby reguły
delegowane **nie trafiały do promptu**, i żeby to samo działało w bramce końcowej, która kosztuje najwięcej.

## Dane wyjściowe (telemetria juz-ide-api, od 2026-11-14)

| Krok | Liczba | NO_GO | Tokeny śr. | Czas |
|---|---|---|---|---|
| bramka końcowa | 92 | 21 (22,8%) | ok. 230 tys. | ok. 505 s |
| weryfikator warstwy | 445 | 24 (5,4%) | ok. 104 tys. | ok. 24 s |

- Z 47 NO_GO: 28 cytuje decyzje zadania (D#/BDR/BR), 25 nie ma ID reguły z kart, tylko 2 mają wyłącznie reguły mechaniczne.
  Lint zastąpi więc ok. 4% blokad; zysk to głównie **krótszy prompt**, nie rezygnacja z agenta.
- Hook pokazuje wynik lintu implementerowi przed weryfikatorem, więc porównanie lint ↔ agent z cienia jest wypaczone; o przecieku
  rozstrzyga holdout, nie cień.

## Zakres

- **E2b. Delegowanie w bramce końcowej.** `buildFinalGatePrompt` dostaje to samo co weryfikator warstwy: lista reguł, tryby
  `on|holdout|fallback`, `[lint_miss]`. Holdout deterministyczny (hash zadania + SHA startu + `final`). Telemetria `gate.delegation`,
  `gate.delegatedRules`, `gate.lintMisses` (addytywnie, `v: 1`, aneks do ADR 0012). Kontrola `lint-ratchet` w bramce jest już w bloku.
- **F1. Filtrowanie kart na poziomie reguły.** W trybie `on` karty w prompcie weryfikatora warstwy i bramki nie zawierają linii
  `**ID**` reguł z `delegated_rules` (karty mają mechaniczny format `- **ID** — treść`). Karta bez pozostałych reguł wypada w całości.
  Tryby `holdout` i `fallback` dostają pełne karty, czyli prompt identyczny jak dziś.
- **F2. Bezpiecznik.** Wycinana jest tylko reguła z `delegated_rules`, zwalidowana przez prepare (karta i ID istnieją). Prepare
  ostrzega, gdy po wycięciu zostaje karta z samym nagłówkiem. Reguły CH1/CH9/SEP1 nie trafiają na listę, dopóki karty nie są poprawione.
- **Poza zakresem:** karty implementera (zostają pełne, implementer pisze kod); nowe reguły lintu, `LINT_COVERAGE` i próg
  `error`/`warn` (juz-ide-api, FINAL-001); decyzja o rezygnacji z agenta (po pomiarze, wpis właściciela).

## Kryteria akceptacji

- [x] Projekt bez bloku `lint-delegation`: `runtime.yml` i prompty bez zmian poza hashami (test `orchestrate-script`).
- [x] Tryb `on`: w prompcie warstwy i bramki reguły delegowane tylko jako skrót `[lint]`; reszta kart bez zmian bajt w bajt (test na 86 kartach).
- [x] Tryby `holdout`/`fallback`/`off`: prompt identyczny jak przed zmianą (test).
- [x] Reguła z `delegated_rules` spoza wczytanych kart albo bez ID w karcie: ostrzeżenie prepare, nie jest wycinana (istniejące od ORC-174; potwierdzone na api-5).
- [x] Bramka: holdout deterministyczny, odsetek z parametru bloku (domyślnie 0,2, limit 0,5; api-5: 0,3), `[lint_miss]` liczone osobno.
- [x] Telemetria bramki w rollupie i eksporcie przez whitelisty; schemat, aneks ADR 0012, rule-history (ORC-175), `CHANGELOG`, `DECISIONS-LOG`.
- [x] Rozmiar skryptu po zmianie mieści się w oknie zatwierdzenia (123 tys. po minifikacji szablonu; skrypt api-5 z args 158 tys. z 200 tys.).
- [ ] Po scaleniu: `audit-projects` → `materialize-runtime` → `verify-project-setup`, wynik pusty (instancje juz-ide-api zmaterializowane 2026-11-27 na stanie roboczym, do powtórzenia po commicie).

## Pilot i pomiar (juz-ide-api-5)

1. Warunek wstępny po stronie juz-ide-api: FINAL-001 zamknięte, `LINT_COVERAGE` z mapą `karta#ID` i flagą `full|partial`,
   `delegated_rules` wygenerowane tylko z reguł `full` na `error`.
2. Włączyć `lint-delegation` w `project.yml` **api-5**, holdout 30% (propozycja; liczbę ustala właściciel).
3. Pomiar `on` vs `holdout` w tym samym oknie: tokeny i czas kroków, NO_GO, `lint_miss`. Przy ok. 9 bramkach dziennie
   30 bramek w trybie `on` to ok. 5–6 dni. Proponowany próg przeciekowy: ≤ 1 `lint_miss` w bramce (do decyzji właściciela).
4. Dopiero po pomiarze: reszta instancji, potem zawężony weryfikator jako domyślny (osobny wpis właściciela, BDR-201).

## Ryzyka

- Po wycięciu reguły agent nie zgłosi jej jako `lint_miss`; przeciek widać tylko w holdoucie. Stąd holdout obowiązkowy.
- Oszczędność jest hipotezą: kontekst jest cache'owany (91% rachunku to cache read/write), więc krótsze karty mogą dać mniej niż
  próg ≥30% z ADR-0144. Decyduje pomiar, nie założenie.
- Reguły pokryte lintem częściowo zostają w promptach w całości (granulacja delegacji to cała reguła `karta#ID`).
