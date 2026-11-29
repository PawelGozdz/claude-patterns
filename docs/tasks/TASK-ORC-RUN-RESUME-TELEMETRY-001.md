---
id: TASK-ORC-RUN-RESUME-TELEMETRY-001
title: 'Telemetria wznowień Workflow: każdy start to segment z własnym run.start i run.end'
type: bugfix
status: in-progress
priority: P1
story_points: 5
created_date: 2026-11-29
updated_date: 2026-11-29
assignee: '@unassigned'
labels: [orchestrate, telemetry, resume]
depends_on: [TASK-OBS-020]
related: [TASK-ORC-RERUN-001, TASK-ENGINE-EFFICIENCY-001]
source: 'pomiar na żywym przebiegu juz-ide-api-5, runId wf_9503e6de-dd6, zadanie TS-API-REACH-KANON-ALIGN-001 (2026-11-28/29)'
---

# TASK-ORC-RUN-RESUME-TELEMETRY-001: telemetria wznowień Workflow

**Stan (2026-11-29): zaimplementowane, eval `telemetry-run-segments` 9/9 (na kodzie sprzed zmiany 0/9), pozostałe evale 46/48 (dwa padają na brakującym module `mcp-server/knowledge-retriever`, niezależnie od zmiany).** Zmiana dotyka tylko claude-patterns. `orchestrate.template.mjs` zostaje bez zmian (zmienia go równolegle inny agent).

## 🎯 Goal

Raport przebiegu api-5 mówił o siedmiu startach Workflow dla jednego zadania, a telemetria miała jedno `run.start` (seq 1) i jedno `run.end`. To `run.end` powstało po pierwszym segmencie (23:43, `ok`, 4,11 USD), chociaż ten segment stanął na zatrzymaniu warstwy. Po finalnym GO (ostatni `step.end` ok. 10:23) nie ma żadnego `run.end`. Koszt i wynik na poziomie przebiegu są więc bezużyteczne, a `TASK-ORC-RERUN-001` (liczenie powtórnych przebiegów) opiera się na tych danych.

## Diagnoza

Zlecenie wskazywało `closeRun` i `sweepStaleRuns` (`telemetry-runs.mjs`) oraz `telemetry-sessions.js`. To nie jest źródło: obsługują proces bez Workflow (`/analyze`), a przebiegi Workflow ich nie dotykają. Hooki `workflow-metrics-postrun.js` i `workflow-metrics-stop.js` tylko odpalają collector. Zdarzenia `run.start` i `run.end` Workflow powstają w `legacyRunToEvents` (`scripts/lib/telemetry-legacy.mjs`), wołanym z `workflow-metrics-collect.mjs`.

Dane z api-5 (`wf_9503e6de-dd6.json` w `~/.claude/projects`, `~/.claude/metrics/workflow-steps.jsonl`, `telemetry/events/2026-11.jsonl`):

- Wznowienie nie tworzy nowego `runId`. Plik `wf_*.json` jest nadpisywany, a każdy start narzędzia dostaje nowe `taskId`. Collector zapisał pięć snapshotów (`taskId` waicg0fl1, wveyeefp9, wdbtxiyun, w3mgietnd, wuvg09h2b; `agentCount` 7, 22, 23, 31, 44). Z siedmiu startów z raportu dwa nie zostawiły snapshotu (nie ustaliłem dlaczego).
- Snapshot zawiera też agentów z cache (`cached: true`, to samo `agentId` co w segmencie, który ich uruchomił), więc koszt snapshotu to koszt świeżych kroków tego segmentu. Suma pięciu snapshotów (45,34 USD) zgadza się z sumą 97 zdarzeń `step.end`.

Przyczyny:

1. **Deduplikacja po id.** `run.start` i `run.end` mają id `deterministicId(runId::start|end)`. Każdy kolejny segment tego samego `runId` dostaje to samo id i `appendEventsDedup` go odrzuca. Zostały zdarzenia pierwszego snapshotu.
2. **Wynik `ok` mimo zatrzymania.** `runOutcome` rozpoznaje zatrzymanie po `run.escalatedAt`, którego skrypt nie ustawia. `endedAtOf` i `haltLayer` znają `ESCALATE_AND_HALT`, ale nie `BLOCKED_BY_PRIOR`. Skrypt kończy zatrzymanie warstwy zwykłym `return report` (status `completed`), więc segment bez werdyktu bramki wychodzi jako `ok`.
3. **Odświeżanie tylko przy wzroście `agentCount`.** `isStaleRunSnapshot` pomija snapshot, który nie ma więcej agentów niż poprzedni. Wznowienie z mniejszą liczbą wywołań zniknęłoby z danych.
4. **Brak `taskRef` w segmencie bez wyniku.** Segment ubity (`status: killed`) nie ma `result`, więc `taskRef` jest null, a 31 z 97 jego kroków poszło bez `taskRef` (suma kosztu zadania po `taskRef` je gubi).
5. **Skutek dla `run.seq` i `reason`.** `readRunHistory` widzi `run.end ok` pierwszego segmentu, więc `prepare` przed wznowieniem klasyfikuje `rerun` zamiast `resume`. W snapshotach 2, 3 i 5 `runMeta` to `seq 2, reason rerun`. Poza tym historia liczy `runId`, nie starty.
6. **`telemetry-tasks`.** `runs` liczy różne `runId`, więc wieloetapowe wznowienie to jeden przebieg. Kroki bez `taskRef` w ogóle nie wchodzą do kosztu zadania.

Znane i nie zmieniane: `ts` zdarzenia `step.end` to czas startu kroku, nie końca (koniec = `ts + m.durationMs`). Czytniki bucketują po `ts`, więc zmiana semantyki przesunęłaby historię.

## Projekt zmiany

Segment = jeden start narzędzia Workflow = jeden snapshot `wf_*.json`, rozpoznawany po `taskId`.

**Zdarzenia (schemat v1, zmiana addytywna):**

- Segment 1 ma id i pola jak dotąd (`runId::start`, `runId::end`), więc istniejące dane i migracja się nie rozjeżdżają. Segment n ≥ 2 dostaje `runId::start#n` i `runId::end#n`.
- `run.start.run.segment` (nowe pole, liczba ≥ 1, emitowane od segmentu 2; brak pola = segment 1).
- Dla n ≥ 2 `run.reason` i `run.seq` liczy się z poprzednich segmentów: `classifyRun` na ich wynikach (`resume` po zatrzymaniu, ubiciu lub braku końca, `redo` po `no_go`, `rerun` po `ok`), `seq` = `seq` segmentu 1 (albo 1) + n − 1. Wartość z `result.runMeta` snapshotu nie jest wiarygodna: `prepare` liczył ją z błędnej historii.
- `run.end` segmentu: `killed` i `failed` ze statusu, `halted` przy zatrzymaniu warstwy (`ESCALATE_AND_HALT`, `BLOCKED_BY_PRIOR`, `escalatedAt`) z `cause`, `no_go` przy werdykcie bramki NO_GO, `ok` tylko gdy segment kończy GO bramki końcowej (albo przebieg bez slotu bramki skończył wszystkie warstwy). `m.costUsd` = koszt kroków tego segmentu, `m.durationMs` i `m.toolCalls` z jego snapshotu.
- `cause` przy `halted`: `BLOCKED_BY_PRIOR` daje `other`, `ESCALATE_AND_HALT` z `cause: code` daje `verifier`, z `cause: machine` daje `other` (bez treści powodu, jak reszta telemetrii).
- `taskRef` i `engine` dziedziczą z innych segmentów tego `runId`, gdy snapshot ich nie ma. Dotyczy `run.start`, `run.end` i wszystkich `step.end` segmentu.

**Collector:**

- Rekord `run` w `workflow-steps.jsonl` dostaje `startedAt` (z `wf.startTime`) i `haltStatus`. Stare rekordy ich nie mają i czytają się jak dotąd.
- `isStaleRunSnapshot` uznaje snapshot za nowy także wtedy, gdy `taskId` różni się od zapisanego.
- Numer segmentu = pozycja `taskId` wśród rekordów `run` tego `runId` (kolejność pierwszego zapisu).

**Czytniki:**

- `readRunHistory` paruje starty z końcami po czasie (koniec należy do ostatniego startu sprzed niego) i zwraca jeden wpis na segment. Dzięki temu po zatrzymanym segmencie `prepare` daje `resume`, a po GO `rerun`.
- Rollup przypisuje zdarzenie do segmentu (ostatni `run.start` tego `runId` z `ts` ≤ `ts` zdarzenia), więc koszt wznowienia ląduje w bloku `reasons.resume`, a nie w powodzie ostatniego startu. Dla przebiegu z jednym startem wynik jest identyczny jak przed zmianą.
- `telemetry-tasks`: `runs` liczy starty (para `runId` i segment), a kroki bez `taskRef` dostają go z innych zdarzeń tego `runId`. Dla starych danych bez segmentów `runs` się nie zmienia.

## Zakres

- [x] Diagnoza na danych api-5 i w kodzie (sekcja wyżej).
- [x] `scripts/lib/telemetry-segments.mjs`: numer segmentu, dziedziczenie `taskRef` i `engine`, wynik i przyczyna segmentu.
- [x] `telemetry-legacy.mjs`, `telemetry-gate-fields.mjs`, `workflow-metrics-collect.mjs`: zdarzenia segmentów, `BLOCKED_BY_PRIOR`, `haltStatus`, `isStaleRunSnapshot`.
- [x] Schemat (`run.segment`), `run-meta.mjs` (`sanitizeRunMeta`, `readRunHistory`), `telemetry-rollup.mjs`, `telemetry-tasks.mjs`.
- [x] Test `tests/flow-evals/telemetry-run-segments/run.js`: przypadek siedmiu startów na zdarzeniach syntetycznych, zgodność wsteczna starych zdarzeń.
- [x] CHANGELOG i aneks ADR 0012 o polu `run.segment`.

## Kryteria akceptacji

- [x] Siedem startów jednego `runId` daje siedem `run.start` i siedem `run.end`, z `run.segment` 2..7 (segment 1 bez pola) i rosnącym `run.seq`.
- [x] Segment zatrzymany na `BLOCKED_BY_PRIOR` ma `run.end` `halted`, a tylko segment kończący GO bramki ma `ok`.
- [x] Koszt `run.end` każdego segmentu to suma kosztu jego świeżych kroków, a suma po segmentach równa się kosztowi wszystkich `step.end`.
- [x] Każde `step.end` ma `taskRef`, jeśli jakikolwiek segment tego `runId` go znał.
- [x] Po zatrzymanym segmencie `classifyRun` nad `readRunHistory` daje `resume`, po segmencie GO `rerun`.
- [x] Zdarzenia sprzed zmiany (bez `segment`) dają w rollupach, raportach i `telemetry-tasks` te same liczby co przed zmianą (test porównawczy).

## Poza zakresem i niepewne

- Zdarzenia pięciu segmentów api-5 już leżą w `2026-11.jsonl` (append-only, `run.end` pierwszego z `ok`). Nie dopisuję backfillu: nowy kod dotyczy kolejnych przebiegów. Gdyby to zadanie miało naprawić historię api-5, potrzebny jest osobny skrypt z decyzją właściciela.
- Dwa starty z siedmiu bez snapshotu: collector widzi tylko stan pliku w chwili zbioru. Odzyskanie ich z `journal.jsonl` to osobna praca; numer segmentu liczy snapshoty, więc przy zgubionych startach jest dolnym oszacowaniem.
- Migracja historii (`telemetry-migrate-legacy.mjs`) czyta jeden rekord `run` na `runId`, więc nadal tworzy jeden segment. Zostawiam bez zmian.
