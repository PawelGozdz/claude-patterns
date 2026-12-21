---
id: DEV-pattern-card-integration-event-pattern-summary-n6
status: proposed
trigger: agent_note
category: pattern_card
sources:
  - orchestrate
rule_ref: null
card: integration-event-pattern_summary
rule_id: N6
affected_file: src/contexts/reputation/application/integration-event-handlers/rating-tags-submitted-publisher.handler.ts
first_seen: 2026-12-13
last_seen: 2026-12-13
occurrences: 1
projects:
  - juz-ide-api-6
---

# DEV-pattern-card-integration-event-pattern-summary-n6

## Occurrences

- 2026-12-13 juz-ide-api-6 (TS-REP-TAGS-002) run `wf_06c3c1ad-84b` warstwa `application:application-tags` — N6 zakazuje kontekstowi konsumować własne zdarzenie integracyjne i odsyła do zdarzenia domenowego, które leci przed commitem (IE8). Karta nie rozstrzyga przypadku pracy po commicie w tym samym kontekście (outbox, osobna transakcja); repo robi to już w auth.
