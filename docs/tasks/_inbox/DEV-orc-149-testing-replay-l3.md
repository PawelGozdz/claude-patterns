---
id: DEV-orc-149-testing-replay-l3
status: proposed
trigger: agent_note
category: infra
sources:
  - orchestrate
rule_ref: ORC-149
first_seen: 2026-12-10
last_seen: 2026-12-10
occurrences: 1
projects:
  - grant-flow
---

# DEV-orc-149-testing-replay-l3

## Occurrences

- 2026-12-10 grant-flow (TS-IDEMP-HTTP-001) run `wf_61bf4037-261` warstwa `testing:replay-l3` — node/npm/pnpm nie ma w PATH powłoki sond i subagentów (EXIT:127 w sondzie, implementerzy nie mogą uruchomić testów); obejście: --overrides z komendami dosłownymi i export PATH=...nvm/v24.14.1/bin; dodatkowo scoped-tests pomija pliki unit (brak allowUnit), więc sonda warstwy guardian była ślepa
