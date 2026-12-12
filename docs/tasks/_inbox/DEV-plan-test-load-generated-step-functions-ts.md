---
id: DEV-plan-test-load-generated-step-functions-ts
status: proposed
trigger: agent_note
category: plan
sources:
  - orchestrate
rule_ref: null
affected_file: test/load/generated/step-functions.ts
first_seen: 2026-12-06
last_seen: 2026-12-06
occurrences: 1
projects:
  - juz-ide-api-2
---

# DEV-plan-test-load-generated-step-functions-ts

## Occurrences

- 2026-12-06 juz-ide-api-2 (TS-INFRA-CI-GREEN-PR-MAIN-001) run `wf_3639c1d0-d7c` warstwa `infrastructure:formatting` — D6 formatuje też pliki generowane (test/load/generated/flow-graph.ts i step-functions.ts, src/shared/database/types/generated.ts), których wersje sprzed zmiany były niesformatowane; po `load:generate` lub `db:generate-types` format:check najpewniej znów będzie czerwony, dopóki generatory nie będą formatować wyjścia albo pliki nie trafią do .prettierignore (poza zakresem tej jednostki, regeneracji nie sprawdzałem).
