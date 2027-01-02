---
id: DEV-orc-062-application-erasure-geo
status: proposed
trigger: blocked_by_prior
category: plan
sources:
  - orchestrate
rule_ref: ORC-062
affected_file: src/contexts/auth/application/commands/confirm-user-anonymization/__tests__/handler.spec.ts
first_seen: 2026-12-31
last_seen: 2026-12-31
occurrences: 1
projects:
  - juz-ide-api-6
---

# DEV-orc-062-application-erasure-geo

## Occurrences

- 2026-12-31 juz-ide-api-6 (TS-GDPR-ERASURE-ACCOUNT-COMPLETENESS-001) run `wf_20bccdd3-678` warstwa `application:erasure-geo` — Typecheck obejmuje speki przed test-implementerem, a warstwie application nie wolno ich edytować: nowa zależność konstruktora daje czerwień nie do naprawienia.
