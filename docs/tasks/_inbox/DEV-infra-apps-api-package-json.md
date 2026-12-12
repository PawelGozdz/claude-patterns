---
id: DEV-infra-apps-api-package-json
status: proposed
trigger: agent_note
category: infra
sources:
  - orchestrate
rule_ref: null
affected_file: apps/api/package.json
first_seen: 2026-12-05
last_seen: 2026-12-05
occurrences: 1
projects:
  - marketing-hub
---

# DEV-infra-apps-api-package-json

## Occurrences

- 2026-12-05 marketing-hub (TS-MH-040) run `wf_2624325e-a50` warstwa `infrastructure:adv-infra` — Skrypt typecheck w apps/api nie buduje wcześniej packages/contracts (typy z dist/), więc po dodaniu modułu kontraktu sonda jest czerwona do ręcznego buildu; potrzebny pretypecheck albo build kontraktu w sondzie.
