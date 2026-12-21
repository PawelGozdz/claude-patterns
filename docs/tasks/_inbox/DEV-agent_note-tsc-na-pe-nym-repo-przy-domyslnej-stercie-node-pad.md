---
id: DEV-agent_note-tsc-na-pe-nym-repo-przy-domyslnej-stercie-node-pad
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
  - juz-ide-api-4
---

# DEV-agent_note-tsc-na-pe-nym-repo-przy-domyslnej-stercie-node-pad

## Occurrences

- 2026-12-16 juz-ide-api-4 (TS-MOD-DECISION-FENCE-GUARDIAN-001) run `wf_ac5ea1bb-a01` warstwa `testing:testing` — tsc na pełnym repo przy domyślnej stercie Node pada z heap out of memory (kod 134); potrzebne NODE_OPTIONS=--max-old-space-size=8192.
