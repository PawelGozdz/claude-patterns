---
id: DEV-pattern-card-test-orchestrator-night-load-gate-sh
status: proposed
trigger: agent_note
category: pattern_card
sources:
  - orchestrate
rule_ref: null
affected_file: test/_orchestrator/night-load-gate.sh
first_seen: 2026-12-06
last_seen: 2026-12-07
occurrences: 2
projects:
  - juz-ide-api-test
card: testing-pyramid-pattern_summary
---

# DEV-pattern-card-test-orchestrator-night-load-gate-sh

## Occurrences

- 2026-12-07 juz-ide-api-test (TS-TEST-LOAD-026) run `wf_1632f69e-78a` warstwa `testing:night-run` — Karty reguł przekazane tej jednostce dotyczą kodu aplikacji NestJS (handlery, ACL, geo), a zakres to skrypty bash i testy node --test w test/_orchestrator; realnie przydatna była tylko piramida testów i ogólne reguły.
- 2026-12-06 juz-ide-api-test (TS-TEST-LOAD-025) run `wf_a5afe37f-9be` warstwa `testing:night-gate` — Warstwa testing dla bash/.mjs dostała 14 kart DDD/NestJS; brak karty dla skryptów operacyjnych.
