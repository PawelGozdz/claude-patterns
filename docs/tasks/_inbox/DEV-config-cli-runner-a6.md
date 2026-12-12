---
id: DEV-config-cli-runner-a6
status: proposed
trigger: agent_note
category: config
sources:
  - orchestrate
rule_ref: null
card: cli-runner
rule_id: A6
affected_file: src/shared/database/migrations/cli.ts
first_seen: 2026-12-05
last_seen: 2026-12-05
occurrences: 1
projects:
  - juz-ide-api-1
---

# DEV-config-cli-runner-a6

## Occurrences

- 2026-12-05 juz-ide-api-1 (TS-INFRA-RELEASE-002) run `wf_a771ac3d-454` warstwa `infrastructure:db-timeout` — cli.ts jest w Governs karty cli-runner, ale karta nie weszła do 16 kart przebiegu; A6/A9 (statyczny tekst i klasa błędu na stderr) naprowadziłyby implementera na formatter połykający komunikat
