# Telemetria i audyt — jak uruchamiać i jak weryfikować

Krótka instrukcja operacyjna. Uzasadnienia i format zdarzeń: [ADR 0012](adr/0012-metryki-przebiegow-zdarzenia-v1.md),
higiena raportowania: [ADR 0011](adr/0011-raportowanie-dryfu-i-telemetria-floty.md).

## Skąd biorą się dane

| Źródło | Co zapisuje | Gdzie |
|---|---|---|
| Hook `workflow-metrics-postrun` + `workflow-metrics-stop` | kroki i przebiegi `/orchestrate` (Workflow startuje w tle, więc `stop` domyka zbiór po zakończeniu) | `~/.claude/metrics/workflow-steps.jsonl` |
| Collector (ten sam, uruchamiany przez hooki) | zdarzenia v1 | `telemetry/events/*.jsonl` (poza gitem) |
| `/analyze` | `telemetry-emit.mjs run-start` / `run-end`; krok panelu zapisuje `m.costUsd`, tokeny, `m.turns` i `m.firstTurnTokens`, a `run.end` niesie ich sumę (bez zmierzonego kroku pole nie istnieje) | to samo |
| Hook `session-usage-log` | `process: session`: koszt sesji interaktywnej; `taskRef` z gałęzi (`feature/TASK-X-001`) albo z otwartego przebiegu, bez niego pole nie istnieje | to samo |
| Cron 07:30 pon–pt | `scripts/cron/audit-daily.sh` → audyt floty | `~/.claude/metrics/audit-daily.log` |
| Cron 08:15 pon (opcjonalny) | `scripts/cron/osv-scan.sh` → skan zależności (`osv-scanner`) | `~/.claude/metrics/osv-scan.log` |
| Hooki blokujące (9: `block-root-grep`, `block-subagent-commit`, `pre-workflow-lint`, `check-delegation`, …) | `process: hook`: jedno zdarzenie przy zablokowaniu, `step.role` = `<hook>:<reguła>` (np. `pre-workflow-lint:WL3`); przepuszczenia i ostrzeżenia nie zapisują nic; wyłączenie `HOOK_TELEMETRY=off` | `telemetry/events/*.jsonl` |
| `scripts/pre-commit-guards.mjs` | `process: pre-commit`: krok per bramka (`step.role` = stała nazwa, np. `eval-hooks`), odsetek porażek per bramka w agregacie | `telemetry/events/*.jsonl` |
| `/review-panel` (przez `scripts/reviewer-stats.mjs --record`) | `process: review-panel`: jedno zdarzenie na reviewera w przebiegu (`step.id` = `step.role` = nazwa reviewera, `ok` + `step.findings` albo `skipped`); z tych zdarzeń `--select` liczy, kogo pominąć | `telemetry/events/*.jsonl` |

## Codzienne komendy

```bash
node scripts/workflow-metrics-collect.mjs        # ręczny zbiór (idempotentny) — gdy podejrzewasz, że hook coś pominął
node scripts/flow-top.mjs grant-flow           # przebieg Workflow na żywo: postęp planu, NO-GO naprawione/otwarte, koszt, średnia 30 dni (--once, --json, --run wf_…)
node scripts/workflow-metrics-report.mjs         # przegląd kosztów per krok; --by task|model|day|project, --top 10, --regression
node scripts/telemetry-aggregate.mjs --since 2026-10-01   # agregaty dzienne do telemetry/rollups/ (--check nic nie zapisuje)
node scripts/telemetry-freshness.mjs --verbose   # czy pomiar nie stanął
node scripts/telemetry-report.mjs --engine <hash>   # raport tylko z rollupów: okno 7 dni przed i po silniku (first-pass, fałszywe GO, NO_GO bramki, koszt powtórek, zgon, gęstość odstępstw); szum < 20%
node scripts/telemetry-report.mjs --by reason       # koszt wg powodu przebiegu (first, resume, redo, rerun): przebiegi, kroki, koszt, koszt na przebieg, udział; tylko przebiegi z polem `run` (od TASK-OBS-020)
node scripts/telemetry-report.mjs --data-quality    # jakość danych: udział `other` w cause, kroki bez kosztu, przebiegi bez engine i bez taskRef (widoki: --by engine|process|role|project|week; --md plik, --json)
node scripts/telemetry-report.mjs --claims          # czy reguły i poprawki ze skrzynki zrobiły to, co deklarują (`claim`): werdykt confirmed|no_effect|regressed|insufficient_data; --write-status zapisuje zmianę statusu rekordu
node scripts/telemetry-report.mjs --weekly          # raport tygodniowy do telemetry/reports/<RRRR>-W<ww>.md (4 sekcje) + statusy claimów
npm run telemetry:weekly                        # to samo ręcznie, z agregatem dziennym przed raportem i logiem na terminalu (bez crona); `npm run telemetry:weekly:dry` tylko wypisuje raport, nic nie zapisuje
node scripts/telemetry-export.mjs --check      # paczka agregatów dla serwera zespołu: walidacja (bez --check: JSON na stdout, --out plik); niczego nie wysyła
node scripts/reviewer-stats.mjs [--project <nazwa>] [--json]   # statystyka reviewerów /review-panel ze zdarzeń telemetrii (decyzja RUN/SKIP/PROBE); `--check-config` sprawdza podpięcie; bez `--process review-panel` panel nie wchodzi do sum w `telemetry-report`
node scripts/audit-projects.mjs --all --report   # audyt floty; --report przekazuje błędy do docs/tasks/_inbox/
node scripts/report-deviation.mjs --list         # skrzynka odstępstw, triage
```

## Jak sprawdzić, że wszystko działa

1. **Hooki wpięte:** `node scripts/sync-global-hooks.mjs --check` → „globalne settings.json zgodne". Brak → `--apply`.
2. **Pomiar żyje:** `node scripts/telemetry-freshness.mjs` nie zgłasza „metryki Workflow martwe". Gdy zgłasza, a hook jest wpięty:
   uruchom collector ręcznie (wyżej) — przebieg mógł się skończyć po odpaleniu hooka.
3. **Cron żyje:** `ls -l ~/.claude/metrics/audit-daily.log` — data z ostatniego dnia roboczego, ostatnie linie to podsumowanie
   („N projekt(ów) wymaga uwagi"), nie stos błędu Node. Brak zapisu od ostatniego dnia roboczego 07:30 (+2 h) wykryje `telemetry-freshness`.
4. **Agregaty aktualne:** `node scripts/telemetry-aggregate.mjs --check` (dzisiejszy, wciąż rosnący dzień bywa „nieaktualny" — to normalne).
5. **Przed commitem:** `node scripts/pre-commit-guards.mjs` — 48 bramek stałych (nagłówek „N/48”) plus 2 warunkowe, gdy w indeksie są pliki `blocks/**.yml`, `templates/*-hooks.json`, `templates/settings/*.json` albo `docs/tasks/_inbox/*` (`audit-projects --gate`, `generate-inbox-index --check`); w tym evale telemetrii; wypisuje też zgłoszenia w skrzynce bez ruchu.

## Skan zależności (osv-scanner)

`scripts/cron/osv-scan.sh` skanuje `package-lock.json` z korzenia i z `mcp-server/knowledge-retriever`. Bez zainstalowanego
`osv-scanner` wypisuje komunikat i kończy się kodem 0. Wyjątki od skanu trafiają do `.osv-scanner.toml` i muszą mieć
`ignoreUntil` oraz `reason` (walidacja: `node scripts/osv-ignore-check.mjs`; wyjątek bez daty wygaśnięcia jest błędem).
Wpis do crontaba dodaje użytkownik sam (skrypt niczego nie instaluje): `crontab -e`, a w nim jedna linia

```
15 8 * * 1 /opt/projects/claude-patterns/scripts/cron/osv-scan.sh >> /home/dev/.claude/metrics/osv-scan.log 2>&1
```

Ostatnie linie logu to podsumowanie („brak znanych podatności…” albo lista z `osv-scanner`). Ręcznie: `bash scripts/cron/osv-scan.sh`.

## Częste pułapki

- Blok `tasks` w rollupie ląduje w dniu ostatniego `run.end` taska. Cron liczy `--since` 3 dni wstecz, więc task wznowiony
  po dłuższej przerwie zostawia nieaktualny wpis w starym dniu — raz w tygodniu przelicz całość: `node scripts/telemetry-aggregate.mjs`.
- `step.blamed` (fałszywe GO) dopisuje kolektor. Zdarzenia sprzed 2026-10-23 uzupełnia `node scripts/telemetry-backfill-gate-blame.mjs`
  (idempotentny, czyta `wf_*.json`; przepisuje pliki zdarzeń atomowo, więc zrób kopię `telemetry/events/` przed pierwszym użyciem na nowej maszynie).
- Statystyka reviewerów `/review-panel` leży teraz w `telemetry/events/` checkoutu, z którego działa skrypt (wcześniej w `~/.claude/`); katalog zmienia `CLAUDE_TELEMETRY_DIR`. Świeży klon albo worktree zaczyna bez danych, więc każdy reviewer jest uruchamiany, dopóki nie zbierze własnej historii (bezpieczny kierunek).
- Stary dziennik `/review-panel` (`~/.claude/review-panel-stats/invocations.jsonl`) migruje się sam przy pierwszym `reviewer-stats.mjs --record|--select` i dostaje nazwę `.migrated`. Jeśli plik jest uszkodzony, polecenie kończy się exit 2 i niczego nie rusza: napraw linię wskazaną w błędzie albo usuń plik. Migrację chroni plik blokady `invocations.jsonl.lock` (zastarzały po 2 minutach jest odzyskiwany); równoległe procesy czekają, aż pierwszy skończy. Uszkodzoną linię `review-panel` w `telemetry/events/*.jsonl` też zgłasza exit 2 z numerem linii; po naprawie nie trzeba nic przeliczać.

- `run.start.run` (`seq`, `reason`, `flags`) liczy `orchestrate-prepare` z zdarzeń TEJ maszyny: kolektor zapisuje `run.start` dopiero po końcu przebiegu, więc przebieg w toku się nie liczy, a zdarzenia z innej maszyny są niewidoczne (`seq` bywa wtedy zaniżony; przy niepustym `layers_done` powód to `resume`). Natywne wznowienie Workflow pod tym samym `runId` nie przechodzi przez prepare i nie tworzy nowego `run.start`. Przebiegi sprzed TASK-OBS-020 nie mają pola `run` i nie wchodzą do `--by reason`.
- Cron ma ubogi PATH — dlatego jest wrapper `scripts/cron/audit-daily.sh`, a podprocesy używają `process.execPath`.
- Ten sam plik hooka nie może stać pod dwoma zdarzeniami: `sync-global-hooks` identyfikuje hook po nazwie pliku (stąd osobny `workflow-metrics-stop.js`).
- `--project` w `telemetry-emit.mjs` musi być ścieżką, nie nazwą — hooki dopasowują agentów po katalogu roboczym.
