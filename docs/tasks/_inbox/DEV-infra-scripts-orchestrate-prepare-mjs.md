---
id: DEV-infra-scripts-orchestrate-prepare-mjs
status: proposed
trigger: agent_note
category: infra
sources:
  - orchestrate
rule_ref: null
affected_file: scripts/orchestrate-prepare.mjs
first_seen: 2026-12-09
last_seen: 2026-12-09
occurrences: 2
projects:
  - juz-ide-api-8
  - marketing-hub
---

# DEV-infra-scripts-orchestrate-prepare-mjs

## Occurrences

- 2026-12-09 marketing-hub (TS-MH-035) run `wf_a7b5a28e-f8a` warstwa `infrastructure:pub-infra` — sonda typecheck czyta packages/contracts/dist (gitignorowany, build tylko w pretest) — nieaktualny dist dawał 15 fałszywych błędów i BLOCKED_BY_PRIOR
- 2026-12-09 juz-ide-api-8 (TS-REP-EXCHANGE-DUAL-CONFIRM-001) run `wf_daa30fba-dea` warstwa `domain:domain-confirmation` — Sondy tree_hash (ORC-139) zwracały pusty hash: agenci startowali w katalogu scratchpad (nie repo git), a cd do git rev-parse --show-toplevel nie ma dokąd wrócić; brak cd do task.project w sondzie hasha.
