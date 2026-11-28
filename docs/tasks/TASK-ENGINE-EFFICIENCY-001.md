---
id: TASK-ENGINE-EFFICIENCY-001
title: 'Program usprawnień silnika: mniej powtórek i tokenów przy wyższej jakości pierwszej próby'
type: feature
status: planned
priority: P1
story_points: 21
created_date: 2026-11-28
updated_date: 2026-11-28
assignee: '@unassigned'
labels: [orchestrate, cost, telemetry, evals, feedback, gate, verifier]
depends_on: []
related: [TASK-COST-CONTEXT-001, TASK-ORC-GATE-COST-001, TASK-ORC-LINT-DELEGATION-002, TASK-EVAL-001, TASK-EVAL-002, TASK-ORCH-VERIFY-BUDGET-001]
source: 'analiza telemetrii 2026-10..11 (550 przebiegów /orchestrate, 233 zadania, 5,5 tys. USD) i przegląd kodu silnika, sesja 2026-11-28'
---

# TASK-ENGINE-EFFICIENCY-001: program usprawnień silnika

**Stan (2026-11-28): plan, nic nie zaimplementowane.** To zadanie-parasol: ustala kolejność i pomiar, a większe etapy
dostają własne zadania. Nie zastępuje zadań z `related`, tylko je porządkuje.

## Dlaczego

Dotychczasowe prace kosztowe celowały w małe pozycje (próg sesji, sondy, skracanie kart). Telemetria pokazuje inny rozkład:

| Pozycja | Liczba | Źródło |
|---|---|---|
| Zadania z co najmniej 4 przebiegami | 46 zadań, 2,6 tys. z 4,9 tys. USD | `run.end` per `project+taskRef` |
| Zadanie jednoprzebiegowe i wieloprzebiegowe | 8,5 USD i 36,6 USD średnio | jw. |
| Bramka końcowa | 28% kosztu; Opus 5,00 USD za krok, 34 wywołania narzędzi | `step.end`, rola `gate` |
| Weryfikator warstwy | 18% kosztu; 1. próba 999 GO, 36 NO_GO | `step.end`, rola `verifier` |
| Bramka, 1. runda | 190 GO, 105 NO_GO | jw. |
| Czerwone sondy | typecheck 115 z 505, lint projektu 3 z 472 | `step.checks` od 2026-11-20 |
| Zgłoszenia w skrzynce | 519, z czego 472 jednorazowe, 0 `resolved` | `docs/tasks/_inbox/` |
| `/analyze` | 280 przebiegów, koszt 0 USD w telemetrii | `run.end`, proces `analyze` |

Wartości w USD pochodzą z tabeli cen repo i są zaniżone o ok. 9%. Do porównań w czasie to wystarcza.

## Zasada

Żadna zmiana zachowania silnika nie wchodzi bez pomiaru przed i po. Stąd etap 0 jest pierwszy, mimo że sam niczego nie oszczędza.

## Etapy

### Etap 0. Zestaw zadań do odtwarzania (warunek pozostałych)

Dziś każdą zmianę mierzymy na bieżącej produkcji, bez grupy kontrolnej, i dlatego `gateDelta`, `gateDiff`, katalog pułapek
i delegacja od tygodni czekają na pomiar. `TASK-EVAL-001` (faza 2) i `TASK-EVAL-002` (pkt 3) planują korpusy od września i nie ruszyły.

- [ ] 10–15 zamkniętych zadań juz-ide-api: SHA startu, artefakt analizy, znany dobry wynik (scalony diff, zielone testy).
- [ ] Skrypt odtwarzający przebieg na czystym worktree, z wynikiem: koszt, liczba prób, werdykt bramki, zgodność z diffem wzorcowym na poziomie plików i testów.
- [ ] Koszt jednego pełnego odtworzenia zmierzony i zapisany, żeby dało się zdecydować, jak często go odpalać.

### Etap 1. Powtórne przebiegi

- [ ] `run.start` niesie numer przebiegu zadania i powód (`resume` po zatrzymaniu, `redo` po NO_GO, `rerun` po zmianie człowieka).
- [ ] Rozbicie 2,6 tys. USD na te trzy klasy na danych z 2 tygodni.
- [ ] Wyłącznik pętli NO_GO (E1 z `TASK-ORC-GATE-COST-001`) z ostrzeżenia na blokadę, z progiem ustalonym z tych danych.

### Etap 2. Bramka końcowa

- [ ] Wyjaśnić, dlaczego 237 z 409 bramek poszło na Opusie. Hipoteza: `threat_model_when_extra` i bazowe `when:` bloku `nestjs` łapią większość zadań.
- [ ] `gateDiff` (gotowe, nieuruchomione) na zestawie z etapu 0: koszt, liczba wywołań narzędzi, zgodność werdyktu.
- [ ] Decyzja właściciela o polityce „Opus ocenia" dla bramki na podstawie tych wyników.

### Etap 3. Weryfikator warstwy

- [ ] K5: lista reguł, które bramka łapie po GO weryfikatora, z podziałem na sprawdzalne kodem i wymagające oceny.
- [ ] Wariant „weryfikator na próbce przy zielonych kontrolach" na zestawie z etapu 0, z grupą kontrolną jak w delegacji.

### Etap 4. Jakość pierwszej próby

- [ ] Ustalić, dlaczego typecheck jest czerwony w 23% sond, skoro projekt ma hook `post-edit-typecheck.js` i `file-check` z lintem po zapisie.
- [ ] Wtyczka `typescript-lsp` na jednej instancji: liczba drugich prób implementera przed i po.
- [ ] `dep:validate` (dependency-cruiser już jest w juz-ide-api) jako kontrola sondy, jeśli jeszcze nią nie jest.

### Etap 5. Naprawy silnika (po scaleniu ORC-175)

Znane z przeglądu kodu, niepotwierdzone testem. Każda dostaje test czerwony przed poprawką.

- [ ] Karty reguł trafiają do implementera dwa razy: z promptu i z `hooks/inject-implementer-rule-cards.js`.
- [ ] Przy poprawce idzie komplet kart zamiast kart, których dotyczą ustalenia.
- [ ] `deviationNote` implementera jest nadpisywany notatką weryfikatora.
- [ ] Pola `gap` i `notes` z `IMPL_SCHEMA` nie mają konsumenta.

### Etap 6. Stały prefiks kroków

- [ ] `omitClaudeMd: true` oraz `disallowedTools: Skill, mcp__*` w definicjach agentów workflow, którym to nie jest potrzebne (pokrywa K2 i K3 z `TASK-COST-CONTEXT-001`).
- [ ] `maxTurns` dla implementera: górne 10% kroków to 33% kosztu roli.
- [ ] Pomiar rozmiaru pierwszej tury per rola przed i po (wymaga pola z etapu 8).

### Etap 7. Pętla feedbacku

- [ ] `deviation_note` jako pola schematu: kategoria (enum), karta i reguła, plik. Sygnatura zgłoszenia z pól, nie z prozy.
- [ ] Zamykanie zgłoszenia znacznikiem w commicie (`Fixes: DEV-…`), wygaszanie jednorazowych `proposed` po 30 dniach.
- [ ] Cotygodniowy przegląd: najczęstsze reguły z NO_GO jako kandydaci na regułę lintu i usunięcie z karty.

### Etap 8. Telemetria

- [ ] Koszt `/analyze` w zdarzeniach.
- [ ] `taskRef` w zdarzeniach `session`.
- [ ] Liczba tur i rozmiar pierwszej tury w `step.end`; flagi eksperymentów (`gateDelta`, `gateDiff`, tryb delegacji bramki) w `run.start`.
- [ ] Ocena natywnego eksportu OpenTelemetry Claude Code jako źródła kosztu zamiast parsowania transkryptów.

### Etap 9. Wykonawca kroku: Claude Code, skrypt albo model lokalny

Krok workflow ma dziś jednego wykonawcę: agenta Claude Code. Etap dodaje do slotu w bloku pole `executor`
(`claude-code` domyślnie, `script`, `local-llm`), żeby proste prace nie płaciły prefiksu agenta.

- [ ] `script`: sondy i hasz drzewa bez LLM (K1 z `TASK-COST-CONTEXT-001`, zablokowane błędem cwd w `tools/probe/run.mjs`).
- [ ] `local-llm`: wywołanie HTTP do lokalnego serwera zgodnego z API czatu, z wymuszonym schematem wyniku i powrotem do `claude-code` przy błędzie albo wyniku poza schematem. Kandydaci: klasyfikacja i łączenie zgłoszeń ze skrzynki, rubryka retro z `TASK-EVAL-002`, mapowanie wyniku komend na pola.
- [ ] Ewaluatory: framework kontroli sędziów już jest (`tests/flow-evals/judge-controls`); sędzia dostaje zestaw z etapu 0 i musi przejść kontrole, zanim jego ocena zostanie użyta do decyzji.

Ograniczenie: Haiku to dziś 2% kosztu, więc model lokalny nie jest dźwignią oszczędności. Jego wartość to przepustowość
i praca bez limitów konta. Nie nadaje się do kroków z narzędziami ani z dużym kontekstem.

## Kolejność i zależności (plan finalny, 2026-11-28)

| Fala | Zadanie | SP | Czeka na |
|---|---|---|---|
| A | `TASK-OBS-020` | 5 | brak |
| A | `TASK-EVAL-003` | 8 | brak |
| A | `TASK-FEEDBACK-LOOP-001` | 5 | brak |
| B | `TASK-ORC-ENGINE-FIXES-001` | 3 | `TASK-ORC-LINT-DELEGATION-002` |
| B | `TASK-ORC-RERUN-001` | 5 | `TASK-OBS-020` |
| B | `TASK-ORC-GATE-MODEL-001` | 5 | `TASK-EVAL-003`, `TASK-ORC-LINT-DELEGATION-002` |
| C | `TASK-ORC-VERIFY-SAMPLING-001` | 5 | `TASK-EVAL-003`, `TASK-ORC-ENGINE-FIXES-001` |
| C | `TASK-ORC-FIRSTPASS-001` | 5 | `TASK-EVAL-003` |
| C | `TASK-COST-CONTEXT-001` (K2, K3: stały prefiks; etap 6) | — | `TASK-OBS-020` |
| D | `TASK-ORC-EXECUTOR-001` | 8 | `TASK-EVAL-003`, `TASK-FEEDBACK-LOOP-001` |

- **Fala A** rusza od razu i nie dotyka szablonu silnika. Daje pomiar, bez którego reszta jest hipotezą.
- **Fala B** czeka na scalenie ORC-175 (ten sam plik `orchestrate.template.mjs`) i na dane z fali A.
- **Fala C** to zmiany zachowania, każda z wynikiem przed i po na zestawie z `TASK-EVAL-003`.
- **Fala D** to nowa zdolność, nie oszczędność.

**Zaległe zadania ewaluacyjne.** `TASK-EVAL-001` faza 2: korpus wstrzykniętych błędów przechodzi do `TASK-EVAL-003` i idzie jako pierwszy; korpus dla implementerów, oznaczone karty i odtwarzanie `/analyze` zostają na później. `TASK-EVAL-002`: pkt 1 (sygnały deterministyczne) wchodzi do `TASK-ORC-RERUN-001`, pkt 3 (zestaw wzorcowy) do `TASK-EVAL-003`, a pkt 2 (retro po przebiegu) czeka na `TASK-FEEDBACK-LOOP-001`, bo dokładałby notatki do skrzynki, która ich dziś nie zamyka.

**K7 z `TASK-COST-CONTEXT-001` jest nieaktualne:** `effort: medium` to już wartość domyślna modeli 5.5.

## Kryteria akceptacji

- [ ] Zestaw do odtwarzania istnieje i jeden pełny przebieg ma znany koszt — dowód: wynik skryptu w repo.
- [ ] Udział kosztu przebiegów klasy `redo` jest znany i ma próg blokady — dowód: raport z `telemetry-report`.
- [ ] Każda zmiana zachowania z etapów 2–6 ma zapisany wynik przed i po na zestawie — dowód: tabela w zadaniu etapu.
- [ ] Skrzynka: udział zgłoszeń jednorazowych poniżej 50%, co najmniej jedno zamknięte znacznikiem z commita — dowód: `report-deviation --list`.

## Nie w zakresie

- Próg kosztu sesji interaktywnej (zamknięte: 30 USD, pomiar ok. 2026-12-11).
- Zmiana zestawu reguł DDD i treści kart poza przenoszeniem reguł do lintu.
- Wdrożenie zewnętrznej platformy obserwowalności; etap 8 kończy się oceną.

## Otwarte pytania

1. Czy polityka „Opus ocenia" obejmuje bramkę końcową bezwarunkowo, czy zależy od wyniku etapu 2?
2. Jaki koszt jednego odtworzenia zestawu jest akceptowalny i jak często ma być odpalany?
3. Czy model lokalny ma działać na tej samej maszynie co instancje, i jaki sprzęt jest dostępny?
