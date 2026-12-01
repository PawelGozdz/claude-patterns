---
id: TASK-ORC-FEEDBACK-FIX-001
title: 'Natychmiastowa informacja zwrotna dla agentów i telemetria przyczyn: hook typecheck, timeout sondy, blokada zapisu, gate w run.end'
type: bugfix
status: in-progress
priority: P1
story_points: 5
created_date: 2026-12-01
updated_date: 2026-12-01
assignee: '@unassigned'
labels: [orchestrate, telemetry, typecheck, hooks]
depends_on: [TASK-ORC-RUN-RESUME-TELEMETRY-001, TASK-ORC-IMPL-BUDGET-001]
related: [TASK-ORC-FIRSTPASS-001]
source: 'analiza telemetrii 2026-11-29 17:30 .. 2026-12-01 09:33 (41 segmentów, 14 tasków)'
---

# TASK-ORC-FEEDBACK-FIX-001

**Stan (2026-12-01): zaimplementowane w worktree, staged, niezacommitowane. Evale: hooks 87/87, telemetry-events 39/39, orchestrate-script 198/198, plus telemetry-run-segments, workflow-metrics, telemetry-gate-blame, telemetry-rollups, telemetry-report, hook-matchers, orchestrate-flow, workflow-lint, hook-telemetry, telemetry-export zielone.**

## 🎯 Goal

Agent ma wiedzieć od razu, że coś jest nie tak, a telemetria ma mówić dlaczego przebieg skończył no_go albo halted. Pomiar z 30.11–1.12 pokazał pięć luk.

## Diagnoza (dane, nie hipotezy)

1. **Hook `post-edit-typecheck` nigdy nie odpowiadał w juz-ide-api.** Pełny `tsc` trwa tam 50 s (zimny) i 45 s (z `--incremental`, host bez obciążenia), a hook miał timeout 30 s. `execFileSync` po timeoucie rzucał, a hook traktował pusty wynik jak „czysto". Cache `typecheck.tsbuildinfo` w api-3 ma datę 2026-11-21.
2. **Hook widział tylko błędy edytowanego pliku.** Zepsute wywołania i specjalne pliki obok (TS2554 w specu spoza zakresu każdej warstwy, api-4; stały błąd w `cancel-local-share/__tests__/handler.spec.ts` w trzech segmentach api-3) nie dochodziły do agenta.
3. **8 z 60 czerwonych typechecków nowej partii miało 0 błędów i 0 plików.** Notatki inbox: limit 600 s sondy przy load ~300 i równoległym `tsc` w innych worktree. Implementer dostawał poprawkę bez treści (api-1 s1: trzy implementery, 1,55 USD, bez efektu).
4. **Duplikaty telemetrii (77 zdarzeń) = wyścig kolektorów.** Blok 76 zdarzeń dopisany tuż po oryginale (gap dokładnie 75 linii), segment api-1 `wf_8cb86ee2`. `existingEventIds()` i dopisanie nie były jedną sekcją krytyczną. Zdublowany `run.end` zawyżył `prior` w `classifyRun`, stąd `seq` 5 po 3 w api-1.
5. **`run.end` no_go bez przyczyny (11/11).** Kolektor liczy `finalCause`, `round1Verdict`, `finalOverrides`, `gateBlame` (`workflow-metrics-collect.mjs:257`), ale konwerter `legacyRunToEvents` ich nie przenosił.
6. `deviation.project` błędny w 14/47: agent wpisuje nazwę z konfiguracji (`juz-ide-api`), a nie katalog instancji.

## Zmiany

- `hooks/post-edit-typecheck.js`, `hooks/lib/typecheck-report.js`, `hooks/lib/typecheck-cooldown.js`: **tryb adaptacyjny** — gdy ostatni `tsc` trwał >15 s (`TYPECHECK_ASYNC_THRESHOLD_MS`; w api 42–45 s, zmierzone), hook startuje `tsc` w tle (`--bg`, nie blokuje agenta: 19 ms) i wynik dostarcza przy następnej edycji; naraz najwyżej 2 przebiegi w tle na maszynę (`TYPECHECK_MAX_PARALLEL`, sloty z pidem w `$TMPDIR/claude-tsc-slots`). Małe projekty zostają synchroniczne. `TYPECHECK_ASYNC=off` wyłącza. Do tego: timeout `TYPECHECK_TIMEOUT_MS` (domyślnie 90 s); timeout to „brak wyniku" z komunikatem do modelu (raz na 10 min), nie „czysto"; raportuje też NOWE błędy w innych plikach (różnica względem poprzedniego kompletnego przebiegu, odcisk bez numeru linii, do 3 sztuk), więc stary dług (np. `database.types.ts`) nie szumi. `templates/settings/*.json`: `"timeout": 100` przy hooku.
- `scripts/lib/telemetry-events.mjs`: `withEventsLock` (`mkdir` jako zamek, przejmowanie po 30 s, 15 s oczekiwania, potem zapis bez zamka) wokół sprawdzenia id i dopisania; `instanceProjectName`.
- `scripts/lib/telemetry-legacy.mjs`, `schemas/telemetry-event-v1.schema.json`: `run.end.gate` = `{cause, round1, overrides, unblamed, ruleIds}`, bez treści ustaleń.
- `scripts/workflow/orchestrate.template.mjs`: `probeTimedOut` + jedno ponowienie sondy warstwy (etykieta `-retry`, bo Workflow cache'uje po etykiecie), po drugim timeoucie `ESCALATE_AND_HALT` z `cause: machine` przez `probeCrashed`, zamiast poprawki bez treści dla implementera.
- `scripts/report-deviation.mjs`: `--project` przechodzi przez `instanceProjectName`.

## Czego ta zmiana NIE robi

- Nie zmienia zachowania silnika dla `unblamed > 0` (8/8 takich segmentów kończyło no_go, 128 USD). Kod ma już obsługę plików spoza warstw (ORC-144), więc przyczyny nie da się ustalić z kodu. Pole `run.end.gate` ma ją pokazać w następnych przebiegach; dopiero wtedy decyzja.
- Nie przyspiesza `tsc` i nie obejmuje sond, które uruchamiają `pnpm typecheck` przez Bash (te nadal mogą się dławić przy dużym load). Wynik z tła dociera przy NASTĘPNEJ edycji, więc ostatnia edycja przed końcem pracy nie dostaje odpowiedzi (tę łapie sonda warstwy). Docelowo serwer języka TypeScript (pilot typescript-lsp, TASK-ORC-FIRSTPASS-001).
- Sonda bramki końcowej (`finalProbe`) nie ma ponowienia przy timeoucie.
- `seq` po opóźnionym zapisie poprzedniego segmentu (api-3: dwa razy 3) nie jest naprawiany; po naprawie duplikatów to jedyna znana przyczyna dziur.

## Do zrobienia po stronie właściciela

- Instancje: `sync` ustawień (nowy `timeout` przy hooku) i `materialize-runtime`; hook jest wspólny przez symlink `~/.claude/hooks`, więc działa od razu.
- Usunięcie zdublowanych 77 zdarzeń z `telemetry/events/2026-11.jsonl` i `2026-12.jsonl` (skrypt dedupe w scratchpadzie sesji, nie zapisywałem do dziennika).
