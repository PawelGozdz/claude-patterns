---
id: DEV-orc-139-infrastructure-disc-infra
status: expired
expired_at: 2026-12-28
trigger: halt
category: infra
sources:
  - orchestrate
rule_ref: ORC-139
first_seen: 2026-11-26
last_seen: 2026-11-26
occurrences: 1
projects:
  - juz-ide-api-3
---

# DEV-orc-139-infrastructure-disc-infra

## Occurrences

- 2026-11-26 juz-ide-api-3 (TS-LS-COMMENTS-GATE-001) run `wf_f8fd1f23-16b` warstwa `infrastructure:disc-infra` — sonda tree_hash zwracała pusty hash (not a git repository): agenci workflow biegli z cwd w scratchpadzie, bo primary working directory sesji zmieniło się na scratchpad w trakcie przebiegu
