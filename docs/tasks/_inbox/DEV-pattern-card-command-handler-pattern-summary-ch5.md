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
last_seen: 2026-12-07
occurrences: 1
projects:
  - marketing-hub
---

# DEV-pattern-card-command-handler-pattern-summary-ch5

## Occurrences

- 2026-12-07 marketing-hub (TS-MH-041) run `wf_853ce436-c00` warstwa `application:eval-check-app` — Karta zakazuje throw w całym pliku handlera, a nie opisuje throw BusinessLogicFailureException w prepare() z konwencji bazowego handlera; hook DDD purity zgłasza kod sprzed zadania
