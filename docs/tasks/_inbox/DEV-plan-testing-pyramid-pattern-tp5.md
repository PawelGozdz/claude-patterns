---
id: DEV-plan-testing-pyramid-pattern-tp5
status: proposed
trigger: agent_note
category: plan
sources:
  - orchestrate
rule_ref: null
card: testing-pyramid-pattern
rule_id: TP5
first_seen: 2026-12-10
last_seen: 2026-12-10
occurrences: 1
projects:
  - grant-flow
---

# DEV-plan-testing-pyramid-pattern-tp5

## Occurrences

- 2026-12-10 grant-flow (TS-TIME-DETAIL-001) run `wf_4f1768e2-492` warstwa `testing:l1-specs` — layers_scope pomija domain/policies/__tests__ i infrastructure/persistence/mappers/__tests__, choć D1/D12 tworzą tam kod wymagający testu L1
