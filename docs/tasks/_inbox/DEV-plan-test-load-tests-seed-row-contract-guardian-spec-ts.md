---
id: DEV-plan-test-load-tests-seed-row-contract-guardian-spec-ts
status: proposed
trigger: agent_note
category: plan
sources:
  - orchestrate
rule_ref: null
affected_file: test/load/__tests__/seed-row-contract.guardian.spec.ts
first_seen: 2027-01-01
last_seen: 2027-01-01
occurrences: 1
projects:
  - juz-ide-api-3
---

# DEV-plan-test-load-tests-seed-row-contract-guardian-spec-ts

## Occurrences

- 2027-01-01 juz-ide-api-3 (TS-TEST-SEED-GUARDS-001) run `wf_f4264e0e-4bd` warstwa `testing:row-contracts` — Zakaz rzutowań (D2) powstaje w row-contracts, a rzutowania usuwa dopiero jednostka enums, której katalogi nie obejmują tego strażnika, więc jest zapadka CAST_DEBT, którą trzeba potem opróżnić. Analiza nie liczy też rzutowania w test/load/helpers/legal-fixture.helper.ts:28.
