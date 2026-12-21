---
id: DEV-scope-domain-errors-pattern-summary-de1
status: proposed
trigger: agent_note
category: scope
sources:
  - orchestrate
rule_ref: null
card: domain-errors-pattern_summary
rule_id: DE1
affected_file: src/contexts/community-communication/application/events/commands/add-rsvp/handler.ts
first_seen: 2026-12-16
last_seen: 2026-12-16
occurrences: 1
projects:
  - juz-ide-api-7
---

# DEV-scope-domain-errors-pattern-summary-de1

## Occurrences

- 2026-12-16 juz-ide-api-7 (TS-SEC-PENTEST-1214-INPUT-ERRORS-001) run `wf_17bb0218-f72` warstwa `final-gate` — Po zamianie kolejności zapisów zignorowany Result z save(event) może dać 2xx bez zapisu, gdy błąd bazy przerwie transakcję; analiza zostawiła to poza zakresem.
