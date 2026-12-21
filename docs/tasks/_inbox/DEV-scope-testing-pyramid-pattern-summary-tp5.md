---
id: DEV-scope-testing-pyramid-pattern-summary-tp5
status: proposed
trigger: agent_note
category: scope
sources:
  - orchestrate
rule_ref: null
card: testing-pyramid-pattern_summary
rule_id: TP5
affected_file: src/contexts/neighborhood-economy/domain/shares/BUSINESS_RULES.yaml
first_seen: 2026-12-16
last_seen: 2026-12-16
occurrences: 1
projects:
  - juz-ide-api-3
---

# DEV-scope-testing-pyramid-pattern-summary-tp5

## Occurrences

- 2026-12-16 juz-ide-api-3 (TS-GDPR-LOCAL-SHARES-ERASURE-FOLLOWUP-001) run `wf_ccb31cb0-04e` warstwa `testing` — Wpisy BR-LS-ERASURE-* nadal mają `tests: planned`, choć specy już istnieją; plik leży poza zakresem warstwy testing. Ten sam plik opisuje też osłonę producenta w LocalSharePublishedMapMarkerHandler jako `pending` na to zadanie (do sprawdzenia przez człowieka, czy należy do tego przebiegu).
