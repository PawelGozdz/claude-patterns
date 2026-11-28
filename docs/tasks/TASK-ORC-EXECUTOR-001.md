---
id: TASK-ORC-EXECUTOR-001
title: 'Wykonawca kroku: Claude Code, skrypt albo model lokalny'
type: feature
status: planned
priority: P3
story_points: 8
created_date: 2026-11-28
updated_date: 2026-11-28
assignee: '@unassigned'
labels: [orchestrate, blocks, local-llm, evals]
depends_on: [TASK-EVAL-003, TASK-FEEDBACK-LOOP-001]
related: [TASK-ENGINE-EFFICIENCY-001, TASK-COST-CONTEXT-001, TASK-EVAL-002]
source: 'program TASK-ENGINE-EFFICIENCY-001, analiza telemetrii 2026-10..11 i przegląd kodu silnika (2026-11-28)'
---

# TASK-ORC-EXECUTOR-001: Wykonawca kroku: Claude Code, skrypt albo model lokalny

**Stan (2026-11-28): plan.** Fala D programu `TASK-ENGINE-EFFICIENCY-001`.

## Cel

Każdy krok workflow jest dziś agentem Claude Code i płaci jego stały prefiks, także gdy robi `git status`. Slot w bloku dostaje pole `executor`: `claude-code` (domyślnie), `script`, `local-llm`.

## Zakres

- [ ] `script`: sondy, hasz drzewa i odcisk bez LLM (K1 z `TASK-COST-CONTEXT-001`; wymaga naprawy błędu cwd w `tools/probe/run.mjs`).
- [ ] `local-llm`: wywołanie HTTP do lokalnego serwera, wymuszony schemat wyniku, limit czasu, powrót do `claude-code` przy błędzie albo wyniku poza schematem; adres i model w `block_params`, domyślnie wyłączone.
- [ ] Pierwsze zastosowania modelu lokalnego: łączenie zgłoszeń ze skrzynki i rubryka retro z `TASK-EVAL-002` (pkt 2).
- [ ] Sędzia-ewaluator: każdy nowy wykonawca przechodzi kontrole z `tests/flow-evals/judge-controls` na korpusie, zanim jego wynik wpłynie na przebieg.
- [ ] Telemetria: `step.executor` i osobny licznik powrotów do Claude Code.

## Kryteria akceptacji

- [ ] Przebieg z sondami jako `script` jest krótszy, a werdykty zgodne — dowód: zestaw pełnych przebiegów przed i po.
- [ ] Model lokalny przechodzi kontrole sędziów albo zostaje wyłączony — dowód: wynik `judge-controls --judge`.
- [ ] Projekt bez wpisu działa bez zmian — dowód: `materialize-runtime` i `orchestrate-flow` zielone.
