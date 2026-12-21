---
id: DEV-orc-116
status: proposed
trigger: agent_note
category: config
sources:
  - orchestrate
rule_ref: ORC-116
first_seen: 2026-12-13
last_seen: 2026-12-13
occurrences: 1
projects:
  - juz-ide-api-2
---

# DEV-orc-116

## Occurrences

- 2026-12-13 juz-ide-api-2 (TS-MOD-QUEUE-BLIND-DECISIONS-001) run `wf_9f3680ca-64c` — checks.finalGate zawiera lint-ratchet, a projekt nie ma takiego skryptu w package.json (jest lint:ddd:ratchet), więc sonda zawsze zgłasza lint=skipped.
