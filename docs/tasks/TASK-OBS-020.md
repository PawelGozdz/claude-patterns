---
id: TASK-OBS-020
title: 'Telemetria: numer i powód przebiegu, koszt /analyze, taskRef sesji, tury i rozmiar pierwszej tury, flagi eksperymentów'
type: feature
status: planned
priority: P1
story_points: 5
created_date: 2026-11-28
updated_date: 2026-11-28
assignee: '@unassigned'
labels: [telemetry, orchestrate, analyze, cost]
depends_on: []
related: [TASK-ENGINE-EFFICIENCY-001]
source: 'program TASK-ENGINE-EFFICIENCY-001, analiza telemetrii 2026-10..11 i przegląd kodu silnika (2026-11-28)'
---

# TASK-OBS-020: Telemetria: numer i powód przebiegu, koszt /analyze, taskRef sesji, tury i rozmiar pierwszej tury, flagi eksperymentów

**Stan (2026-11-28): plan.** Fala A programu `TASK-ENGINE-EFFICIENCY-001`.

## Cel

Pięć pytań z analizy 2026-11-28 nie ma dziś odpowiedzi w zdarzeniach: czy przebieg to wznowienie czy ponowienie, ile kosztuje `/analyze` (280 przebiegów, 0 USD), którego zadania dotyczy sesja interaktywna, jak duży jest stały prefiks kroku i który eksperyment był włączony. Zmiana jest addytywna, `v: 1`.

## Zakres

- [ ] `run.start`: `run.seq` (który przebieg zadania w projekcie) i `run.reason` (`first`, `resume`, `redo`, `rerun`), liczone w `orchestrate-prepare` z historii zdarzeń i stanu `layers_done`.
- [ ] `run.start`: `run.flags` z włączonymi opcjami (`gateDelta`, `gateDiff`, `gateR2Model`, tryb delegacji).
- [ ] Koszt kroków i przebiegu `/analyze` (`m.costUsd`, tokeny) tą samą drogą co w `/orchestrate`.
- [ ] `session`: `taskRef` z nazwy gałęzi albo z pliku stanu przebiegu, puste gdy nie da się ustalić.
- [ ] `step.end`: `m.turns` i `m.firstTurnTokens` (wejście + cache pierwszej tury) z transkryptu kroku.
- [ ] Raport: widok kosztu wg `run.reason` w `telemetry-report`.

## Kryteria akceptacji

- [ ] Zdarzenia z nowego przebiegu mają wszystkie pola — dowód: `tests/flow-evals/telemetry-events` z nowymi przypadkami, zielony.
- [ ] `/analyze` ma koszt większy od zera w rollupie — dowód: rollup z dnia po wdrożeniu.
- [ ] Stare zdarzenia nadal przechodzą schemat — dowód: `telemetry-events` na archiwum.
