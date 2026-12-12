---
id: DEV-scope-tp5
status: proposed
trigger: agent_note
category: scope
sources:
  - orchestrate
rule_ref: null
rule_id: TP5
affected_file: apps/api/src/contexts/time-tracking/BUSINESS_RULES.yaml
first_seen: 2026-12-10
last_seen: 2026-12-10
occurrences: 1
projects:
  - grant-flow
---

# DEV-scope-tp5

## Occurrences

- 2026-12-10 grant-flow (TS-TIME-DETAIL-001) run `wf_4f1768e2-492` warstwa `testing:l2-specs` — layers_scope dla testing zawęża do katalogów __tests__, więc markery kolumn testowych w BUSINESS_RULES.yaml i docs/ nie mają właściciela (TP5)
