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
last_seen: 2026-12-27
occurrences: 2
projects:
  - juz-ide-api-test
  - juz-ide-api-1
---

# DEV-pattern-card-domain-service-pattern-ds1

## Occurrences

- 2026-12-27 juz-ide-api-1 (TS-SEC-FIRST-ADMIN-001) run `wf_506909d5-a02` warstwa `domain:authz-domain` — Hook czystości domeny zgłasza import @nestjs/common w serwisach domenowych, a karta domain-service (DS1) wymaga @Injectable(); zostawiłem zgodnie z kartą i istniejącymi serwisami.
- 2026-12-08 juz-ide-api-test (TS-AUTHZ-PERMISSIONS-DB-ERROR-001) run `wf_1e04912b-0f1` warstwa `domain` — Hook czystości DDD zgłasza istniejący import '@nestjs/common' w serwisie domenowym, a reguła DS1 karty domain-service wymaga @Injectable().
