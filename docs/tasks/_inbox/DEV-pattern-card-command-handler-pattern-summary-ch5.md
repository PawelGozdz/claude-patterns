---
id: DEV-pattern-card-command-handler-pattern-summary-ch5
status: proposed
trigger: agent_note
category: pattern_card
sources:
  - orchestrate
rule_ref: null
card: command-handler-pattern_summary
rule_id: CH5
affected_file: apps/api/src/contexts/evaluation/application/commands/run-evaluation/handler.ts
first_seen: 2026-12-07
last_seen: 2026-12-31
occurrences: 2
projects:
  - marketing-hub
  - juz-ide-api-7
---

# DEV-pattern-card-command-handler-pattern-summary-ch5

## Occurrences

- 2026-12-31 juz-ide-api-7 (TS-MOD-REPORTER-OUTCOME-001) run `wf_c9ef4c36-d09` warstwa `final-gate` — Karta command-handler (CH5/N3) obejmuje tylko application/commands, a żadna karta przebiegu nie mówi, jak handler zdarzenia domenowego ma zgłosić porażkę; implementer dopisał w tym przebiegu trzy komentarze THROW-EXCEPTION w event-handlers. Uznałem throw za zgodny, bo odrzucenie cofa transakcję rozstrzygnięcia (potwierdzone testem L2).
- 2026-12-07 marketing-hub (TS-MH-041) run `wf_853ce436-c00` warstwa `application:eval-check-app` — Karta zakazuje throw w całym pliku handlera, a nie opisuje throw BusinessLogicFailureException w prepare() z konwencji bazowego handlera; hook DDD purity zgłasza kod sprzed zadania
