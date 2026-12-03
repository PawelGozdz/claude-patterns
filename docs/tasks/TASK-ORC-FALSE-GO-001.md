---
id: TASK-ORC-FALSE-GO-001
title: 'Fałszywe GO po wyczerpanym budżecie implementera i dwa fałszywe halty na odroczeniu typechecku'
type: bugfix
status: in-progress
priority: P1
story_points: 3
created_date: 2026-12-03
updated_date: 2026-12-03
assignee: '@unassigned'
labels: [orchestrate, verifier, typecheck, deferral]
depends_on: [TASK-ORC-FEEDBACK-FIX-001, TASK-ORC-IMPL-BUDGET-001]
related: [TASK-ORC-VERIFIER-COMPLETENESS-001]
source: 'telemetria 2026-12-01 09:00 .. 2026-12-03 10:46 (silnik 4975f5c, 9 segmentów w api-1/2/3/5/6/8) i raporty przebiegów w .claude/run-state instancji'
---

# TASK-ORC-FALSE-GO-001

## 🎯 Goal

Warstwa nie dostaje GO, gdy implementer przerwał pracę w połowie zakresu. Przebieg nie staje na błędach, których warstwa kodu naprawić nie może.

## Diagnoza (dane i raporty agentów)

Od 2.12 22:33 silnik 4975f5c zamknął 2 z 8 tasków (api-8, api-3 po trzech segmentach). 9 segmentów kosztowało 81 USD. Cztery taski stanęły na warstwie application albo przed nią.

1. **Fałszywe GO (potwierdzone dwoma raportami agentów, mechanizm niezmierzony).**
   - api-2, `domain:consent-domain` (3.12): implementer miał 44 wywołania narzędzi i zapisał 2 z ok. 9 plików. Weryfikator zrobił 6 wywołań w 30 s i dał GO dwa razy. Warstwa application nie kompilowała się bez domeny i przebieg stanął na `BLOCKED_BY_PRIOR`.
   - api-1 (1.12, notatka z inboxu): application dostało GO przy brakujących plikach (komenda i dwa handlery). Tej notatki nie da się powiązać z segmentem w telemetrii (`runId` z notatki to zatrzymany przebieg z 30.11).
   - Skala: 26 z 255 implementerów ma ≥40 wywołań narzędzi, wartości skupiają się na 40–42. W 19 z tych 26 przypadków następny weryfikator dał GO po 5–13 wywołaniach (14–35 s). To sygnał do sprawdzenia, nie dowód: ręcznie zweryfikowano tylko api-2.
   - Mechanizm: `IMPL_SCHEMA` nie miał pola „nie skończyłem”, a wyczerpany budżet szedł tylko do `deviation_note` (skrzynka), więc nie wpływał na werdykt. Tryb `completeness` (ORC-181) nie był ustawiony w żadnym segmencie od 1.12.
2. **Fałszywy halt na odroczeniu typechecku (api-1).** Sonda wpisała do `tsErrors` parafrazę, a `typecheckErrorPaths(probe.tsErrors || probe.tail)` nie sięgnęło do `tail`. Sześć błędów w późniejszych warstwach wyszło jako „1 błąd bez ścieżki”, odroczenie ORC-082 odpadło, a warstwa stanęła na `BLOCKED_BY_PRIOR` (30 USD w dwóch segmentach). Diagnoza halt-diagnostician, zgodna z kodem.
3. **Fałszywy halt na specu (api-5).** Spec leżał wprost w `dirs` jednostki application (analiza wpisała go tam, bo handler zmienił konstruktor), a ta sama ścieżka jest też w jednostce testowej. Implementer application nie pisze testów (rola: „Tests → @test-implementer”), więc błąd wracał do niego w każdej próbie, weryfikator dał GO trzy razy, a przebieg skończył się halt-em (6 USD, kod poprawny). Raport agenta twierdził, że spec nie należy do jednostki application. Analiza w artefakcie pokazuje coś przeciwnego.

Nie ruszone: limit 40 tur w agentach i `DEFAULTS.implTurns`. To świadoma decyzja (duży zakres dzieli się na `units[]`).

## Zmiany

- `scripts/workflow/orchestrate.template.mjs`:
  - `IMPL_SCHEMA.unfinished` (lista plików, faktograficzna), prompt implementera każe ją wypełnić przy ostrzeżeniu o budżecie;
  - `budgetHitOf`, `unfinishedFixText`, `budgetVerifierNote` (CORE);
  - pętla warstwy: niepusta `unfinished` cofa próbę do implementera bez weryfikatora, po ostatniej próbie `ESCALATE_AND_HALT` z `cause: budget`; sama notatka `deviation_note` z kategorią `budget` dopisuje do promptu weryfikatora polecenie sprawdzenia kompletności (`completeness-unit`, `completeness-criteria`);
  - `probeTypecheckErrors`: `tsErrors` ma pierwszeństwo, `tail` tylko gdy z `tsErrors` nie wychodzi kompletna lista, a `tail` zgadza się z `typecheckErrors` sondy;
  - `testFileOfLaterTestingLayer`: plik testowy pokryty przez późniejszą warstwę `tests: true` jest odroczony także wtedy, gdy zakres bieżącej warstwy wymienia go z nazwy (tylko typecheck, testy uruchomieniowe bez zmian);
  - `statusLine` rozpoznaje `budget`.
- `scripts/lib/telemetry-gate-fields.mjs`, `scripts/lib/telemetry-segments.mjs`: `run.end.cause = budget` dla takiego haltu (schemat już dopuszcza wartość).

## Instancje juz-ide-api

Bez zmian w instancjach. Skrypt silnika emituje `orchestrate-prepare` z claude-patterns przy każdym przebiegu, agenty są symlinkami, a wszystkie 10 `runtime.yml` ma warstwę testową z `tests: true`. Zmiana działa po scaleniu do `develop`.

## Testy

`orchestrate-script` 201/201, `orchestrate-flow` 46/46 (w tym mutacje usuwające każdy element bramki), `telemetry-run-segments` 10/10, plus `telemetry-events`, `workflow-metrics`, `workflow-lint`, `prompt-structure`, `governance`, `tree-hash-binding`, `inbox-signature` bez regresji. Przypadek api-5 odtworzony na prawdziwym zakresie jednostek: przed zmianą spec nie był odroczony, po zmianie jest.

## Do zmierzenia po wdrożeniu

- Ile razy `unfinished` albo notatka `budget` zadziałały i czy następny weryfikator zgłosił `completeness-*` (`run.end.cause = budget`, `step.ruleHits`).
- Czy implementery faktycznie wypełniają `unfinished` (jeśli rzadko, zostaje tylko ścieżka z notatką).
- Czy odroczenie specu zwiększa liczbę czerwonych typechecków wykrytych dopiero w warstwie testowej.
- api-1: przyczyna haltu w testing:l1-l2 po wznowieniu i api-6: przyczyna haltu po 5 minutach (telemetria jej nie zapisuje).
