---
id: DEV-pattern-card-transactional-outbox-pattern-summary-n3
status: proposed
trigger: agent_note
category: pattern_card
sources:
  - orchestrate
rule_ref: null
card: transactional-outbox-pattern_summary
rule_id: N3
affected_file: src/contexts/neighborhood-economy/application/shares/event-handlers/user-anonymization-completed-local-share-creator.handler.ts
first_seen: 2026-12-16
last_seen: 2026-12-17
occurrences: 3
projects:
  - juz-ide-api-3
  - juz-ide-api-1
---

# DEV-pattern-card-transactional-outbox-pattern-summary-n3

## Occurrences

- 2026-12-17 juz-ide-api-1 (TS-GDPR-ERASURE-DISCUSSIONS-GROUPS-001) run `wf_d0546431-31a` — Bramka końcowa: karta nie rozstrzyga samoadresowanej wiadomości zapisywanej z handlera integracyjnego bez transakcji
- 2026-12-17 juz-ide-api-1 (TS-GDPR-ERASURE-DISCUSSIONS-GROUPS-001) run `wf_eb1dd545-b33` warstwa `application:groups-application` — Karta zabrania saveMessage() poza transakcją command handlera, a nie rozstrzyga wiadomości do samego siebie z handlera zdarzenia integracyjnego (pojedynczy insert, porażka rzucana do ponowienia)
- 2026-12-16 juz-ide-api-3 (TS-GDPR-LOCAL-SHARES-ERASURE-FOLLOWUP-001) run `wf_ccb31cb0-04e` warstwa `final-gate` — Rule N3 (saveMessage outside a command-handler transaction) does not cover a thin integration handler whose only write is the outbox row, with no domain change it would need to be atomic with. Decision D2 and the SP-owner precedent require exactly that shape, and the card does not decide this case.
