---
id: DEV-plan-test-shared-fixtures-discussions-discussions-m-2b47a84d
status: proposed
trigger: agent_note
category: plan
sources:
  - orchestrate
rule_ref: null
affected_file: test/shared/fixtures/discussions/discussions-moderation-seeders.ts
first_seen: 2026-12-16
last_seen: 2026-12-16
occurrences: 1
projects:
  - juz-ide-api-4
---

# DEV-plan-test-shared-fixtures-discussions-discussions-m-2b47a84d

## Occurrences

- 2026-12-16 juz-ide-api-4 (TS-MOD-DECISION-FENCE-GUARDIAN-001) run `wf_ac5ea1bb-a01` warstwa `testing:testing` — Zakres warstwy testing nie obejmował test/shared/fixtures/discussions; seeder tworzył komendy bez wersji, więc specy e2e padały w beforeEach i warstwa dała ESCALATE.
