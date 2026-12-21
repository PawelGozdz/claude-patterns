---
id: DEV-agent_note-limit-40-wywo-an-nie-wystarczy-na-ca-a-jednostke
status: proposed
trigger: agent_note
category: budget
sources:
  - orchestrate
rule_ref: null
first_seen: 2026-12-13
last_seen: 2026-12-13
occurrences: 1
projects:
  - juz-ide-api-6
---

# DEV-agent_note-limit-40-wywo-an-nie-wystarczy-na-ca-a-jednostke

## Occurrences

- 2026-12-13 juz-ide-api-6 (TS-REP-TAGS-002) run `wf_06c3c1ad-84b` warstwa `application:application-tags` — Limit 40 wywołań nie wystarczył na całą jednostkę application-tags. Ponadto domena nie ma portu do odczytu własnych pozytywnych kodów (pole selected w GET), a D5 każe kontekstowi reputation konsumować własne zdarzenie integracyjne, co karta integration-event (N6) zakazuje.
