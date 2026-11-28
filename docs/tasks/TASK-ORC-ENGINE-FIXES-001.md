---
id: TASK-ORC-ENGINE-FIXES-001
title: 'Naprawy silnika: podwójne karty u implementera, pełne karty przy poprawce, gubione notatki i pola bez konsumenta'
type: feature
status: in_review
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

**Stan (2026-11-28): zaimplementowane na gałęzi `feature/TASK-ORC-ENGINE-FIXES-001`, do przeglądu; bez merge.** Fala B programu `TASK-ENGINE-EFFICIENCY-001`. Zależność ORC-175 scalona. Wpis: ORC-177 w `docs/decisions/orchestrate-rule-history.md`.

## Cel

Cztery usterki znane z przeglądu kodu 2026-11-28, niepotwierdzone testem. Każda dostaje najpierw test, który ją pokazuje. ORC-175 jest scalone, a TASK-OBS-020 i TASK-FEEDBACK-LOOP-001 też (nie cofać ich zmian w szablonie).

## Zakres

- [x] Karty reguł u implementera dwa razy: prompt (`buildImplPrompt`) i hook `inject-implementer-rule-cards.js`. Zostaje jedno źródło. — **potwierdzone i poprawione.** Dowód usterki: transkrypt `wf_a808b957` (juz-ide-api, `infrastructure-implementer`): hook dołożył 25 215 B `additionalContext` do promptu 10 172 znaków; hook odpala się dla agentów Workflow. Źródłem zostaje prompt (zawężony po tagach, z okrojonymi regułami delegowanymi); hook milczy przy świeżym `orchestrating.json` tej samej sesji. Testy: `manual-spawn-rules` (3 czerwone → zielone, 2 kontrolne).
- [x] Przy poprawce implementer dostaje tylko karty reguł z ustaleń, a nie komplet. — **potwierdzone i poprawione** (`cardsForFix`). Testy: `orchestrate-script` (3 czerwone → zielone), `orchestrate-flow` `final-fix-gets-only-cards-cited-by-the-gate-findings`. Pomiar na 24 prawdziwych kartach z `patterns/`: prompt próby 2 z 115 408 do 9 735 znaków, próba 1 praktycznie bez zmiany (116 112 → 116 164; +52 znaki to dłuższa stopka kart z odesłaniem do `deviation_note`).
- [x] `deviationNote` implementera nie jest nadpisywany notatką weryfikatora; obie są zachowane. — **NIE potwierdzone, kod bez zmian.** Naprawione wcześniej w TASK-FEEDBACK-LOOP-001 (ORC-176, `addDeviationNote`). Test z jedną próbą był zielony na develop, dopisany test z dwiema próbami (`notes-of-both-roles-survive-two-attempts-without-duplicates`) też przechodzi na szablonie z `HEAD`.
- [x] Pola `gap` i `notes` z `IMPL_SCHEMA`: podłączyć do skrzynki albo usunąć ze schematu i promptu. — **potwierdzone, usunięte.** Żaden konsument w szablonie, skryptach, hookach ani komendach. Prośba o `gap:` w stopce kart zastąpiona odesłaniem do `deviation_note` (`pattern_card`), czyli do skrzynki, która już działa. Testy: `orchestrate-script` (2 czerwone → zielone), `orchestrate-flow` `implementer-schema-and-prompt-ask-only-for-fields-with-a-consumer`.

## Kryteria akceptacji

- [x] Każda usterka ma test czerwony przed poprawką i zielony po — dowód: `orchestrate-script` (169/174 na szablonie z `HEAD` → 174/174), `orchestrate-flow` (19/21 → 21/21), `manual-spawn-rules` (17/20 → 20/20); usterka `deviationNote` nie została potwierdzona (test zielony przed i po, kod bez zmian).
- [ ] Rozmiar pierwszej tury implementera spada — dowód: `m.firstTurnTokens` przed i po (wymaga TASK-OBS-020). **Niezmierzone na żywo:** wymaga przebiegu `/orchestrate` po synchronizacji silnika. Pomiar zastępczy (offline, bajty, nie tokeny): implementer silnika nie dostaje już ok. 25 KB z hooka (przykład z `wf_a808b957`); poprawka niesie karty z ustaleń zamiast kompletu (syntetycznie 115 408 → 9 735 znaków). Do odhaczenia po pierwszym przebiegu z nowym silnikiem: porównać `m.firstTurnTokens` kroków `*-impl` i `*-final-fix` z rollupu sprzed 2026-11-28.
