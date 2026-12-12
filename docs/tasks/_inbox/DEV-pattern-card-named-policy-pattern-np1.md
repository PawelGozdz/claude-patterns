---
id: DEV-pattern-card-named-policy-pattern-np1
status: proposed
trigger: agent_note
category: pattern_card
sources:
  - orchestrate
rule_ref: null
card: named-policy-pattern
rule_id: NP1
affected_file: apps/api/src/contexts/publishing/domain/policies/publishing.policy.ts
first_seen: 2026-12-03
last_seen: 2026-12-03
occurrences: 1
projects:
  - marketing-hub
---

# DEV-pattern-card-named-policy-pattern-np1

## Occurrences

- 2026-12-03 marketing-hub (TS-MH-008) warstwa `domain:pub-domain` — Karta nie rozstrzyga, czy synchroniczna fasada verify() nad specyfikacjami spełnia NP1/NP4, gdy PolicyBuilder.check() jest asynchroniczny (agregat musi być sync).
