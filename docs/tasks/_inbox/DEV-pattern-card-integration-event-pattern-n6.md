---
id: DEV-pattern-card-integration-event-pattern-n6
status: proposed
trigger: agent_note
category: pattern_card
sources:
  - orchestrate
rule_ref: null
card: integration-event-pattern
rule_id: N6
affected_file: src/shared/domain/integration-events/rating-tags-submitted.integration-event.ts
first_seen: 2026-12-13
last_seen: 2026-12-13
occurrences: 1
projects:
  - juz-ide-api-6
---

# DEV-pattern-card-integration-event-pattern-n6

## Occurrences

- 2026-12-13 juz-ide-api-6 (TS-REP-TAGS-002) run `wf_06c3c1ad-84b` warstwa `domain:domain-tags` — Zatwierdzona D5 każe kontekstowi reputation konsumować własne zdarzenie integracyjne (osobna transakcja dla sygnału), czego zakazuje N6; zrobiłem według D5. Żadna jednostka analizy nie obejmuje src/contexts/reputation/BUSINESS_RULES.yaml.
