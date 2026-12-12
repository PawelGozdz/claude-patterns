---
id: DEV-agent_note-hook-block-subagent-commit-blokuje-tez-odczytowe
status: proposed
trigger: agent_note
category: infra
sources:
  - orchestrate
rule_ref: null
first_seen: 2026-12-06
last_seen: 2026-12-06
occurrences: 1
projects:
  - juz-ide-api-2
---

# DEV-agent_note-hook-block-subagent-commit-blokuje-tez-odczytowe

## Occurrences

- 2026-12-06 juz-ide-api-2 (TS-INFRA-CI-GREEN-PR-MAIN-001) run `wf_3639c1d0-d7c` warstwa `infrastructure:exceptions` — Hook block-subagent-commit blokuje też odczytowe `git merge-base` (dopasowuje `git merge`). Dodatkowo żadna z 16 przekazanych kart (kod DDD w TypeScript) nie dotyczy tej jednostki, która obejmuje konfigurację CI i dokumenty security.
