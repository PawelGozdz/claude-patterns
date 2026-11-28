---
id: TASK-ORC-GATE-MODEL-001
title: 'Bramka końcowa: diff w prompcie i decyzja o modelu na podstawie wykrywalności'
type: feature
status: in-progress
priority: P1
story_points: 5
created_date: 2026-11-28
updated_date: 2026-11-28
assignee: '@unassigned'
labels: [orchestrate, gate, cost, model]
depends_on: [TASK-EVAL-003, TASK-ORC-LINT-DELEGATION-002]
related: [TASK-ENGINE-EFFICIENCY-001, TASK-ORC-GATE-COST-001]
source: 'program TASK-ENGINE-EFFICIENCY-001, analiza telemetrii 2026-10..11 i przegląd kodu silnika (2026-11-28)'
---

# TASK-ORC-GATE-MODEL-001: Bramka końcowa: diff w prompcie i decyzja o modelu na podstawie wykrywalności

**Stan (2026-11-28): wariant A przyjęty i zapisany w `docs/DECISIONS-LOG.md`; wybór modelu (`modelFor`) bez zmian, poprawiony tylko regex `securitySensitive` (ORC-178). Kryterium 3 czeka na rollup ok. 2026-12-12; `gateDiff` bez pomiaru.** Fala B programu `TASK-ENGINE-EFFICIENCY-001`.

## Cel

Bramka to 28% kosztu przebiegów. Po ORC-097 średnia bramka końcowa na Opusie kosztuje 5,06 USD i robi 34,8 wywołań narzędzi, na Sonnecie 1,99 USD i 19,4.

Telemetria 2026-10 i 2026-11 (do 28.11) pokazuje 451 bramek końcowych, z czego 279 na Opusie. Z tych 279 aż 67 pochodzi sprzed ORC-097 (2026-10-07), kiedy bramka dziedziczyła model sesji. Po ORC-097 Opus trafia tylko tam, gdzie `modelFor` widzi `securitySensitive` (analiza ma niepusty `threat_model`) albo projekt ustawił `final_gate.model`. W 9 sprawdzonych konfiguracjach api (develop, 1..8) override'u nie ma.

Zadanie trafia do tego trybu przez etap `threat-model` w `/analyze`. Wyzwalają go słowa z `when:` bloku `nestjs` (`auth`, `session`, `token`, `login`, `pii`, w juz-ide-api także `blokad|blokow|stalk`), więc słowa działają na analizę, a nie wprost na bramkę. Liczby per powód są w `docs/DECISIONS-LOG.md`, wpis z 2026-11-28.

## Decyzja właściciela (2026-11-28)

Wariant A: Sonnet jest domyślnym modelem bramki końcowej, a Opus (model sesji) zostaje dla zadań `securitySensitive`. Wariant B (Sonnet wszędzie) odrzucony: nie implementujemy go i nie dodajemy wyzwalacza po ścieżkach plików w miejsce `securitySensitive`.

## Zakres

- [x] Potwierdzić źródło bramek na Opusie — dowód: wpis 2026-11-28 w `docs/DECISIONS-LOG.md` (451 bramek końcowych, 279 na Opusie; 67 sprzed ORC-097, 212 po; 0 override'ów w 9 konfiguracjach api; 62 z 81 zadań Opus z analizą miało etap `threat-model` w planie).
- [x] Na korpusie wstrzykniętych błędów: wykrycia i fałszywe alarmy Opusa i Sonneta w roli bramki — dowód: `tests/replay/results/seeded-bugs-full.json` (TASK-EVAL-003): Sonnet 35/36, Opus 34/36, fałszywe alarmy 2/10 i 1/10.
- [ ] `gateDiff` na zestawie pełnych przebiegów: koszt, wywołania narzędzi, zgodność werdyktu — niewykonane: potrzebuje części 2 `TASK-EVAL-003` (pełne odtwarzanie `/orchestrate`), która jest poza zakresem.
- [x] Reguła decyzji — rozstrzygnięta: próg 1 wykrycia na 20 jest formalnie spełniony (0,56 na 20), ale przedział różnicy (−12 do +6,6 pp) go nie wyklucza, więc właściciel wybrał wariant A; dowód: wpis w `docs/DECISIONS-LOG.md`.

## Odrzucone decyzją właściciela

- Zawężenie wyzwalacza zadań wrażliwych do ścieżek plików uwierzytelniania i danych osobowych w miejsce `securitySensitive` (wariant B).
- Sonnet jako model bramki także dla zadań wrażliwych.

## Otwarte po pomiarze

- Regex `securitySensitive` dopasowywał cały napis, więc `nie dotyczy`, `n/a — nie dotyczy`, `brak — …`, `not applicable`, `[]` i `{}` dawały `true`. Po zgodzie właściciela odczytałem linię `threat_model:` w analizach Opus bez etapu w planie, w zakresie zgody (api-develop, api-1..8): 7 z 19 zadań, **7 z 7 ma realny link do TM, 0 form pustych**, więc na produkcji dziura się nie ujawniła w tej próbce. Pozostałych 12 analiz (ai-gateway, ai-os-bot, iam, api-test) leży poza zgodą i nie było czytane. Poprawka mimo to wdrożona (ORC-178, `hasThreatModel()`, 11 linii, 23 nowe przypadki evalu, 129/129): jej skutek na tych 12 jest nieznany.
- Odczyt reszty analiz (12) wymaga osobnej zgody właściciela.
- Telemetria nie zapisuje powodu wyboru modelu bramki. Pole w `run.start` pasuje do etapu 8 programu `TASK-ENGINE-EFFICIENCY-001`.

## Kryteria akceptacji

- [x] Tabela wykryć obu modeli istnieje — dowód: `tests/replay/results/seeded-bugs-full.json` oraz tabela w `TASK-EVAL-003` („Wykrycie per reguła”).
- [x] Decyzja o modelu jest zapisana w `docs/DECISIONS-LOG.md` z liczbami — dowód: wpis z 2026-11-28.
- [ ] Decyzja o `gateDiff` jest zapisana — czeka na pomiar na pełnych przebiegach.
- [ ] Średni koszt bramki spada bez spadku wykryć — dowód: rollup z 2 tygodni po zmianie (ok. 2026-12-12). Uwaga: wariant A nie zmienia wyboru modelu, a ORC-178 przesuwa na Sonneta tylko zadania z markerem braku w `threat_model` (w 7 przeczytanych analizach zero), więc rollup pokaże głównie stan bieżący. Baza z ostatnich 14 dni do 28.11: 111 bramek końcowych, Opus 28%, 3,17 USD na bramkę. Udział Opusa zależy od mieszanki zadań (57% w oknie po ORC-097), więc sam spadek kosztu nie wystarczy za dowód.
