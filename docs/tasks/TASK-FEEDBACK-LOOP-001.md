---
id: TASK-FEEDBACK-LOOP-001
title: 'Skrzynka zgłoszeń: sygnatura z pól, zamykanie z commita, wygaszanie i przegląd reguł do lintu'
type: feature
status: planned
priority: P2
story_points: 5
created_date: 2026-11-28
updated_date: 2026-11-28
assignee: '@unassigned'
labels: [feedback, inbox, orchestrate, analyze]
depends_on: []
related: [TASK-ENGINE-EFFICIENCY-001]
source: 'program TASK-ENGINE-EFFICIENCY-001, analiza telemetrii 2026-10..11 i przegląd kodu silnika (2026-11-28)'
---

# TASK-FEEDBACK-LOOP-001: Skrzynka zgłoszeń: sygnatura z pól, zamykanie z commita, wygaszanie i przegląd reguł do lintu

**Stan (2026-11-28): plan.** Fala A programu `TASK-ENGINE-EFFICIENCY-001`.

## Cel

Skrzynka ma 519 zgłoszeń, z czego 472 jednorazowe, i żadnego ze statusem `resolved`. Sygnatura liczona z pierwszych 50 znaków prozy nie łączy powtórzeń, a nic nie zamyka zgłoszenia po poprawce.

## Zakres

- [x] `deviation_note` w schematach kroków jako obiekt: `category` (enum), `card`, `ruleId`, `file`, `text`. Wolny tekst zostaje tylko w `text`.
- [x] `report-deviation.mjs`: sygnatura z `category+card+ruleId`, a dla zgłoszeń bez reguły z `category+plik`.
- [ ] Jednorazowa migracja: ponowne policzenie sygnatur istniejących rekordów i scalenie duplikatów.
- [x] Znacznik `Fixes: DEV-…` w commicie ustawia `resolved` (rozszerzenie `inbox-claims.mjs`; wywołanie: `scripts/inbox-housekeeping.mjs`).
- [x] Jednorazowe `proposed` bez ruchu przez 30 dni przechodzą na `expired` (`scripts/inbox-housekeeping.mjs`; na dziś 7 kandydatów, niezapisane).
- [x] `telemetry-report --weekly`: lista 10 najczęstszych reguł z NO_GO jako kandydatów na regułę lintu (piąta sekcja raportu; źródło: `findings` weryfikatora i bramki).

## Kryteria akceptacji

- [ ] Po migracji udział zgłoszeń jednorazowych spada poniżej 50% — dowód: `report-deviation --list` przed i po.
- [x] Commit ze znacznikiem zamyka zgłoszenie — dowód: przypadek w `tests/flow-evals` (`inbox-housekeeping`: `fixes-commit-resolves-proposed-and-promoted`).
- [x] Notatka implementera i weryfikatora z tego samego kroku trafiają do skrzynki obie — dowód: przypadek w `orchestrate-flow` (`implementer-and-verifier-notes-of-one-layer-both-reach-the-inbox`).
