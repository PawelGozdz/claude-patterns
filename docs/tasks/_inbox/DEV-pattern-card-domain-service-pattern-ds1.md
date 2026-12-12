---
id: DEV-pattern-card-domain-service-pattern-ds1
status: proposed
trigger: agent_note
category: pattern_card
sources:
  - orchestrate
rule_ref: null
card: domain-service-pattern
rule_id: DS1
affected_file: src/contexts/authorization/domain/services/permission-evaluator.service.ts
first_seen: 2026-12-08
last_seen: 2026-12-08
occurrences: 1
projects:
  - juz-ide-api-test
---

# DEV-pattern-card-domain-service-pattern-ds1

## Occurrences

- 2026-12-08 juz-ide-api-test (TS-AUTHZ-PERMISSIONS-DB-ERROR-001) run `wf_1e04912b-0f1` warstwa `domain` — Hook czystości DDD zgłasza istniejący import '@nestjs/common' w serwisie domenowym, a reguła DS1 karty domain-service wymaga @Injectable().
