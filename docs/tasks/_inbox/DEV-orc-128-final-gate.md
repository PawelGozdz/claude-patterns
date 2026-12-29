---
id: DEV-orc-128-final-gate
status: expired
expired_at: 2026-12-28
trigger: agent_note
category: plan
sources:
  - orchestrate
rule_ref: ORC-128
first_seen: 2026-11-21
last_seen: 2026-11-21
occurrences: 1
projects:
  - juz-ide-api-7
---

# DEV-orc-128-final-gate

## Occurrences

- 2026-11-21 juz-ide-api-7 (TS-TOOLING-LINT-ZERO-AUTHZ-REP-TOKEN-001) run `wf_717f4f0b-dc6` warstwa `final-gate` — Analiza (D7/ANL-053) zakłada, że handler resolve-risk-flag jest jedynym konsumentem usuwanego eksportu OperatorIdRequiredError; konsumentów jest więcej (aggregate, mapper), więc re-eksport został. /analyze powinien liczyć konsumentów eksportu grepem, nie z listy zakresu.
