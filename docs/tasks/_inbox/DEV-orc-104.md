---
id: DEV-orc-104
status: proposed
trigger: agent_note
category: infra
sources:
  - orchestrate
rule_ref: ORC-104
first_seen: 2026-12-12
last_seen: 2026-12-12
occurrences: 1
projects:
  - juz-ide-api-6
---

# DEV-orc-104

## Occurrences

- 2026-12-12 juz-ide-api-6 (TS-REP-PROFILE-INIT-001) run `wf_dc84d58b-018` — Sesja główna zostawiła cwd powłoki w scratchpadzie (cd w poleceniu przygotowującym --overrides); agenci Workflow wystartowali poza repo, `git rev-parse --show-toplevel` padł i wszystkie checks liczone jako fail. Kotwica korzenia w sondzie nie pomaga, gdy cwd nie jest repo: silnik powinien mieć ścieżkę projektu w argumentach.
