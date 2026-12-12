---
id: DEV-pattern-card-testing-pyramid-pattern-tp5
status: proposed
trigger: agent_note
category: pattern_card
sources:
  - orchestrate
rule_ref: null
card: testing-pyramid-pattern
rule_id: TP5
affected_file: test/_orchestrator/load-gate-verdict.test.mjs
first_seen: 2026-12-06
last_seen: 2026-12-06
occurrences: 1
projects:
  - juz-ide-api-test
---

# DEV-pattern-card-testing-pyramid-pattern-tp5

## Occurrences

- 2026-12-06 juz-ide-api-test (TS-TEST-LOAD-023) run `wf_1323e0a2-18e` warstwa `testing:gate-core` — Karty piramidy (TP1-TP6) i BUSINESS_RULES dotyczą kontekstów aplikacji; harness test/_orchestrator (.mjs, node:test) nie ma Specification/Aggregate/Handler ani BUSINESS_RULES.yaml, więc reguły nie rozstrzygają jego przypadku.
