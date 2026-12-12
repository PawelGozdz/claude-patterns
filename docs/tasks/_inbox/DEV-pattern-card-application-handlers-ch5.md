---
id: DEV-pattern-card-application-handlers-ch5
status: proposed
trigger: agent_note
category: pattern_card
sources:
  - orchestrate
rule_ref: null
card: application-handlers
rule_id: CH5
affected_file: src/contexts/auth/application/event-handlers/anonymize-auth-residual-tables.handler.ts
first_seen: 2026-12-03
last_seen: 2026-12-03
occurrences: 1
projects:
  - juz-ide-api-5
---

# DEV-pattern-card-application-handlers-ch5

## Occurrences

- 2026-12-03 juz-ide-api-5 (TS-GDPR-ERASURE-ROUTES-P2-STATE-001) run `wf_c874a4c4-b2e` warstwa `application` — Żadna karta nie rozstrzyga handlera zdarzenia domenowego, który celowo rzuca (fail-closed w transakcji komendy); CH5/N3 dotyczą tylko application/commands i BaseAuditHandler.
