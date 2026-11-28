---
id: TASK-OBS-020
title: 'Telemetria: numer i powód przebiegu, koszt /analyze, taskRef sesji, tury i rozmiar pierwszej tury, flagi eksperymentów'
type: feature
status: in-progress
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

**Stan (2026-11-28): zaimplementowane na gałęzi `feature/TASK-OBS-020`, czeka na scalenie i dwa dowody z danych produkcyjnych** (rollup z dnia po wdrożeniu, archiwum zdarzeń). Fala A programu `TASK-ENGINE-EFFICIENCY-001`.

## Cel

Pięć pytań z analizy 2026-11-28 nie ma dziś odpowiedzi w zdarzeniach: czy przebieg to wznowienie czy ponowienie, ile kosztuje `/analyze` (280 przebiegów, 0 USD), którego zadania dotyczy sesja interaktywna, jak duży jest stały prefiks kroku i który eksperyment był włączony. Zmiana jest addytywna, `v: 1`.

## Zakres

- [x] `run.start`: `run.seq` (który przebieg zadania w projekcie) i `run.reason` (`first`, `resume`, `redo`, `rerun`), liczone w `orchestrate-prepare` z historii zdarzeń i stanu `layers_done`.
- [x] `run.start`: `run.flags` z włączonymi opcjami (`gateDelta`, `gateDiff`, `gateR2Model`, tryb delegacji).
- [x] Koszt kroków i przebiegu `/analyze` (`m.costUsd`, tokeny) tą samą drogą co w `/orchestrate`.
- [x] `session`: `taskRef` z nazwy gałęzi albo z pliku stanu przebiegu, puste gdy nie da się ustalić.
- [x] `step.end`: `m.turns` i `m.firstTurnTokens` (wejście + cache pierwszej tury) z transkryptu kroku.
- [x] Raport: widok kosztu wg `run.reason` w `telemetry-report`.

## Kryteria akceptacji

- [x] Zdarzenia z nowego przebiegu mają wszystkie pola — dowód: `tests/flow-evals/telemetry-events` (31/31) z nowymi przypadkami, plus `workflow-metrics` E8, `orchestrate-prepare` (7 przypadków `run-meta-*`), `orchestrate-flow`, `telemetry-sessions`, `session-usage`; wszystkie zielone.
- [ ] `/analyze` ma koszt większy od zera w rollupie — dowód: rollup z dnia po wdrożeniu.
- [ ] Stare zdarzenia nadal przechodzą schemat — dowód: `telemetry-events` na archiwum.

## Zrobione i niezrobione (2026-11-28)

- Odstępstwo od planu fali: tablica `report` w `scripts/workflow/orchestrate.template.mjs` dostała jedno pole (`runMeta: a.runMeta || null`). Bez tego kolektor, który czyta tylko `result` skryptu, nie ma skąd wziąć numeru, powodu i flag. ORC-175 jest już scalone, więc konfliktu z zadaniem B nie ma; test `orchestrate-flow` pilnuje przepuszczenia.
- `run.reason`: `no_go` poprzedniego przebiegu → `redo`; zatrzymany, zabity, zgon albo brak `run.end` → `resume`; zakończony bez zarzutu → `rerun`; brak historii przy niepustym `layers_done` → `resume` (`seq` 2, dolne oszacowanie). Historia to zdarzenia tej maszyny.
- Niezweryfikowane na danych produkcyjnych (nie ma ich w tym worktree, a główne repo jest poza zakresem): kryterium „`/analyze` ma koszt większy od zera w rollupie" (wymaga dnia po wdrożeniu i `node scripts/telemetry-aggregate.mjs`) oraz „stare zdarzenia przechodzą schemat na archiwum" (wymaga `telemetry/events/` z maszyny; przypadki testowe pokrywają stary kształt run.start, step.end i `m`).
- Poza zakresem tego zadania: agregaty `turns` i `firstTurnTokens` w rollupie per rola (pomiar przed i po z etapu 6 programu) — pola leżą w surowych zdarzeniach.
