---
id: DEV-pattern-card-safe-error-propagation-pattern-summary-sep1
status: proposed
trigger: agent_note
category: pattern_card
sources:
  - orchestrate
rule_ref: null
card: safe-error-propagation-pattern_summary
rule_id: SEP1
affected_file: src/contexts/geographic-auth/infrastructure/repositories/address-point-kysely.repository.ts
first_seen: 2026-12-27
last_seen: 2026-12-27
occurrences: 1
projects:
  - juz-ide-api-4
---

# DEV-pattern-card-safe-error-propagation-pattern-summary-sep1

## Occurrences

- 2026-12-27 juz-ide-api-4 (TS-GEO-RESIDENCE-CONFIRM-STRICTNESS-001) run `wf_1abb17a6-c3b` warstwa `domain:confirm-rule` — SEP1 wymaga surowego błędu w cause, a PersistenceFailureError przyjmuje tylko message i code; SEP2 niewykonalne bez zmiany klasy bazowej.
