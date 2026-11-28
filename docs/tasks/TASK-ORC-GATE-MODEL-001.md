---
id: TASK-ORC-GATE-MODEL-001
title: 'Bramka końcowa: diff w prompcie i decyzja o modelu na podstawie wykrywalności'
type: feature
status: planned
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

**Stan (2026-11-28): plan.** Fala B programu `TASK-ENGINE-EFFICIENCY-001`.

## Cel

Bramka to 28% kosztu. Na Opusie kosztuje 5,00 USD za krok i robi 34 wywołania narzędzi, na Sonnecie 1,86 USD. Opus dostaje 237 z 409 bramek, bo wyzwalacz zadań wrażliwych (`auth`, `session`, `token` i słowa projektu) pasuje do większości zadań. Polityka „Opus ocenia" nie była mierzona.

## Zakres

- [ ] Potwierdzić źródło 237 bramek na Opusie: ile zadań ma `securitySensitive` i z którego słowa.
- [ ] Na korpusie wstrzykniętych błędów: wykrycia i fałszywe alarmy Opusa i Sonneta w roli bramki.
- [ ] `gateDiff` na zestawie pełnych przebiegów: koszt, wywołania narzędzi, zgodność werdyktu.
- [ ] Zawęzić wyzwalacz zadań wrażliwych do zmian w kodzie uwierzytelniania i danych osobowych (po ścieżkach plików, nie po słowach w opisie).
- [ ] Reguła decyzji: Sonnet staje się domyślny także dla zadań wrażliwych, jeśli na korpusie nie traci więcej niż 1 wykrycie na 20 względem Opusa; inaczej Opus zostaje tylko dla zawężonego wyzwalacza.

## Kryteria akceptacji

- [ ] Tabela wykryć obu modeli istnieje — dowód: plik wyniku z TASK-EVAL-003.
- [ ] Decyzja o modelu i o `gateDiff` jest zapisana w `docs/DECISIONS-LOG.md` z liczbami — dowód: wpis.
- [ ] Średni koszt bramki spada bez spadku wykryć — dowód: rollup z 2 tygodni po zmianie.
