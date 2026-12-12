---
id: DEV-scope-acl-registry-pattern-summary-n7
status: proposed
trigger: agent_note
category: scope
sources:
  - orchestrate
rule_ref: null
card: acl-registry-pattern_summary
rule_id: N7
affected_file: apps/api/src/contexts/evaluation/infrastructure/acl/evaluation.acl-adapter.ts
first_seen: 2026-12-07
last_seen: 2026-12-07
occurrences: 1
projects:
  - marketing-hub
---

# DEV-scope-acl-registry-pattern-summary-n7

## Occurrences

- 2026-12-07 marketing-hub (TS-MH-041) run `wf_853ce436-c00` warstwa `infrastructure:eval-acl-infra` — Istniejący przed przebiegiem getDecisionForSubject zwraca Result.fail(new Error), łamie N7; poza zakresem jednostki, nie poprawiane
