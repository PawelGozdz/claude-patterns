---
id: DEV-pattern-card-integration-event-pattern-ie8
status: proposed
trigger: agent_note
category: pattern_card
sources:
  - orchestrate
rule_ref: null
card: integration-event-pattern
rule_id: IE8
first_seen: 2026-12-30
last_seen: 2026-12-30
occurrences: 1
projects:
  - juz-ide-api-4
---

# DEV-pattern-card-integration-event-pattern-ie8

## Occurrences

- 2026-12-30 juz-ide-api-4 (TS-QJ-MOD-TAKEDOWN-001) warstwa `infrastructure:qj-takedown-infrastructure` — IE8 zakazuje unieważniania cache w handlerze zdarzenia domenowego, ale nie wskazuje mechanizmu po commicie; istniejące handlery cache w projekcie działają przed commitem.
