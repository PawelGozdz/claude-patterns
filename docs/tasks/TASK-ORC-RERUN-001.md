---
id: TASK-ORC-RERUN-001
title: 'Powtórne przebiegi: rozbicie kosztu na wznowienia i ponowienia, blokada pętli NO_GO'
type: feature
status: planned
priority: P1
story_points: 5
created_date: 2026-11-28
updated_date: 2026-11-28
assignee: '@unassigned'
labels: [orchestrate, cost, gate]
depends_on: [TASK-OBS-020]
related: [TASK-ENGINE-EFFICIENCY-001, TASK-ORC-GATE-COST-001]
source: 'program TASK-ENGINE-EFFICIENCY-001, analiza telemetrii 2026-10..11 i przegląd kodu silnika (2026-11-28)'
---

# TASK-ORC-RERUN-001: Powtórne przebiegi: rozbicie kosztu na wznowienia i ponowienia, blokada pętli NO_GO

**Stan (2026-11-28): plan.** Fala B programu `TASK-ENGINE-EFFICIENCY-001`.

## Cel

46 zadań z co najmniej czterema przebiegami kosztowało 2,6 tys. z 4,9 tys. USD, a 58 z 233 zadań kończy ostatni przebieg na NO_GO. Nie wiadomo, ile z tego to uprawnione wznowienia.

## Zakres

- [ ] Po dwóch tygodniach danych z `run.reason`: rozbicie kosztu na `resume`, `redo` i `rerun` oraz lista zadań z najdroższymi pętlami.
- [ ] Wyłącznik E1 z ostrzeżenia na blokadę, z progiem z tych danych; przy blokadzie przebieg kieruje do `halt-diagnostician`.
- [ ] Sygnał `RETRY_SAME_VIOLATION` z `TASK-EVAL-002` (pkt 1) jako deterministyczna kontrola w tej samej ścieżce.
- [ ] Analiza 10 najdroższych zadań wieloprzebiegowych: czy przyczyną jest wielkość zadania, analiza czy silnik.

## Kryteria akceptacji

- [ ] Udział kosztu klasy `redo` jest znany — dowód: tabela z `telemetry-report`.
- [ ] Trzeci przebieg z tym samym odciskiem NO_GO jest blokowany — dowód: przypadek w `orchestrate-prepare`.
