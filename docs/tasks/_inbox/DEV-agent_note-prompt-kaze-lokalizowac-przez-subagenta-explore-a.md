---
id: DEV-agent_note-prompt-kaze-lokalizowac-przez-subagenta-explore-a
status: proposed
trigger: agent_note
category: infra
sources:
  - orchestrate
rule_ref: null
first_seen: 2026-12-16
last_seen: 2026-12-16
occurrences: 1
projects:
  - juz-ide-api-8
---

# DEV-agent_note-prompt-kaze-lokalizowac-przez-subagenta-explore-a

## Occurrences

- 2026-12-16 juz-ide-api-8 (TS-SEC-PENTEST-1216-LEFTOVERS-001) run `wf_9532d405-862` warstwa `domain:errors` — Prompt każe lokalizować przez subagenta Explore, ale narzędzie Agent/Task nie było dostępne w tym przebiegu; własne Grep/Read zużyły cały limit 40 wywołań przed pierwszym zapisem.
