---
id: DEV-pattern-card-aggregate-pattern-summary-n4
status: proposed
trigger: agent_note
category: pattern_card
sources:
  - orchestrate
rule_ref: null
card: aggregate-pattern_summary
rule_id: N4
affected_file: src/contexts/neighborhood-economy/domain/quick-jobs/aggregates/job-request.aggregate.ts
first_seen: 2026-12-23
last_seen: 2026-12-23
occurrences: 1
projects:
  - juz-ide-api-2
---

# DEV-pattern-card-aggregate-pattern-summary-n4

## Occurrences

- 2026-12-23 juz-ide-api-2 (TS-QJ-EDIT-BOUNDARIES-001) run `wf_ef59a09e-49e` warstwa `domain:domain-job-request` — N4/A11 odsyłają każdą walidację długości do VO, ale karta nie rozstrzyga produktowych limitów długości (BDR, BR-ID) na polach prymitywnych, które agregat sprawdzał już wcześniej; uznałem je za regułę biznesową.
