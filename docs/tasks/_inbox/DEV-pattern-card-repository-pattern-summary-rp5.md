---
id: DEV-pattern-card-repository-pattern-summary-rp5
status: proposed
trigger: agent_note
category: pattern_card
sources:
  - orchestrate
rule_ref: null
card: repository-pattern_summary
rule_id: RP5
affected_file: src/shared/infrastructure/repositories/base-kysely.repository.ts
first_seen: 2026-12-16
last_seen: 2026-12-16
occurrences: 1
projects:
  - juz-ide-api-4
---

# DEV-pattern-card-repository-pattern-summary-rp5

## Occurrences

- 2026-12-16 juz-ide-api-4 (TS-MOD-DECISION-FENCE-GUARDIAN-001) run `wf_1b70e427-448` — RP5 obiecuje optimistic locking przy każdym save(), a BaseKyselyRepository sprawdza wersję tylko gdy agregat ma zdarzenia; karta nie ostrzega przed zapisem bez zdarzeń.
