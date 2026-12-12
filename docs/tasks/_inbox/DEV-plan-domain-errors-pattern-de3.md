---
id: DEV-plan-domain-errors-pattern-de3
status: proposed
trigger: agent_note
category: plan
sources:
  - orchestrate
rule_ref: null
card: domain-errors-pattern
rule_id: DE3
affected_file: apps/api/src/shared/domain/errors/error-codes.ts
first_seen: 2026-12-03
last_seen: 2026-12-03
occurrences: 1
projects:
  - marketing-hub
---

# DEV-plan-domain-errors-pattern-de3

## Occurrences

- 2026-12-03 marketing-hub (TS-MH-008) warstwa `domain:pub-domain` — DE3 wymaga wpisu w mapperze w tym samym diffie co nowy kod błędu, ale podział na jednostki przypisuje mapper do pub-persistence; karta nie mówi, jak liczyć DE3 przy podziale jednego PR na jednostki.
