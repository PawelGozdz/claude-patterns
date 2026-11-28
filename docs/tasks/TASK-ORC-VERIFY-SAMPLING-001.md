---
id: TASK-ORC-VERIFY-SAMPLING-001
title: 'Weryfikator warstwy: co przepuszcza do bramki i weryfikacja na próbce przy zielonych kontrolach'
type: feature
status: planned
priority: P2
story_points: 5
created_date: 2026-11-28
updated_date: 2026-11-28
assignee: '@unassigned'
labels: [orchestrate, verifier, cost]
depends_on: [TASK-EVAL-003, TASK-ORC-ENGINE-FIXES-001]
related: [TASK-ENGINE-EFFICIENCY-001, TASK-ORCH-VERIFY-BUDGET-001, TASK-COST-CONTEXT-001]
source: 'program TASK-ENGINE-EFFICIENCY-001, analiza telemetrii 2026-10..11 i przegląd kodu silnika (2026-11-28)'
---

# TASK-ORC-VERIFY-SAMPLING-001: Weryfikator warstwy: co przepuszcza do bramki i weryfikacja na próbce przy zielonych kontrolach

**Stan (2026-11-28): plan.** Fala C programu `TASK-ENGINE-EFFICIENCY-001`.

## Cel

Weryfikator warstwy to 18% kosztu i w pierwszej próbie daje GO 999 razy na 1035, a bramka potem odrzuca 105 z 295 przebiegów. Albo weryfikator sprawdza nie to, co trzeba, albo jest zbędny przy zielonych kontrolach deterministycznych.

## Zakres

- [ ] K5: lista reguł z NO_GO bramki po GO weryfikatora, z podziałem na sprawdzalne kodem, widoczne w jednej warstwie i widoczne dopiero między warstwami.
- [ ] Reguły widoczne w jednej warstwie: poprawić prompt weryfikatora albo przenieść do lintu.
- [ ] Opcja `verifySample` (domyślnie wyłączona): przy zielonych sondach weryfikator idzie na deterministycznie losowanej części warstw, reszta przechodzi od razu do następnej warstwy.
- [ ] Pomiar na zestawie pełnych przebiegów: koszt i liczba NO_GO bramki z opcją i bez.

## Kryteria akceptacji

- [ ] Lista K5 istnieje i każda reguła ma przypisaną klasę — dowód: tabela w zadaniu.
- [ ] Z `verifySample` liczba NO_GO bramki na zestawie nie rośnie o więcej niż 1 — dowód: plik wyniku.
