---
id: TASK-ORC-ENGINE-FIXES-001
title: 'Naprawy silnika: podwójne karty u implementera, pełne karty przy poprawce, gubione notatki i pola bez konsumenta'
type: feature
status: planned
priority: P1
story_points: 3
created_date: 2026-11-28
updated_date: 2026-11-28
assignee: '@unassigned'
labels: [orchestrate, cost, bugfix]
depends_on: [TASK-ORC-LINT-DELEGATION-002]
related: [TASK-ENGINE-EFFICIENCY-001]
source: 'program TASK-ENGINE-EFFICIENCY-001, analiza telemetrii 2026-10..11 i przegląd kodu silnika (2026-11-28)'
---

# TASK-ORC-ENGINE-FIXES-001: Naprawy silnika: podwójne karty u implementera, pełne karty przy poprawce, gubione notatki i pola bez konsumenta

**Stan (2026-11-28): plan.** Fala B programu `TASK-ENGINE-EFFICIENCY-001`.

## Cel

Cztery usterki znane z przeglądu kodu 2026-11-28, niepotwierdzone testem. Każda dostaje najpierw test, który ją pokazuje. Zadanie czeka na scalenie ORC-175, bo dotyka tego samego pliku szablonu.

## Zakres

- [ ] Karty reguł u implementera dwa razy: prompt (`buildImplPrompt`) i hook `inject-implementer-rule-cards.js`. Zostaje jedno źródło.
- [ ] Przy poprawce implementer dostaje tylko karty reguł z ustaleń, a nie komplet.
- [ ] `deviationNote` implementera nie jest nadpisywany notatką weryfikatora; obie są zachowane.
- [ ] Pola `gap` i `notes` z `IMPL_SCHEMA`: podłączyć do skrzynki albo usunąć ze schematu i promptu.

## Kryteria akceptacji

- [ ] Każda usterka ma test czerwony przed poprawką i zielony po — dowód: `orchestrate-script`, `orchestrate-flow`.
- [ ] Rozmiar pierwszej tury implementera spada — dowód: `m.firstTurnTokens` przed i po (wymaga TASK-OBS-020).
