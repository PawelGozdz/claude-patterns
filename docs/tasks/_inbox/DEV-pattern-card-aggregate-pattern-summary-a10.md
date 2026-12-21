---
id: DEV-pattern-card-aggregate-pattern-summary-a10
status: proposed
trigger: agent_note
category: pattern_card
sources:
  - orchestrate
rule_ref: null
card: aggregate-pattern_summary
rule_id: A10
affected_file: src/contexts/reputation/domain/aggregates/rating-tag-submission.aggregate.ts
first_seen: 2026-12-13
last_seen: 2026-12-13
occurrences: 1
projects:
  - juz-ide-api-6
---

# DEV-pattern-card-aggregate-pattern-summary-a10

## Occurrences

- 2026-12-13 juz-ide-api-6 (TS-REP-TAGS-002) run `wf_06c3c1ad-84b` warstwa `domain:domain-tags` — Reguła A10 (getSpecificationContext) nie rozstrzyga przypadku niezmiennego agregatu bez metod mutujących, którego stanu nie czyta żadna polityka; potraktowałem ją jako niemającą zastosowania.
