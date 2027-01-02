---
id: DEV-plan-test-load-helpers-legal-fixture-helper-ts
status: proposed
trigger: agent_note
category: plan
sources:
  - orchestrate
rule_ref: null
affected_file: test/load/helpers/legal-fixture.helper.ts
first_seen: 2027-01-01
last_seen: 2027-01-01
occurrences: 1
projects:
  - juz-ide-api-3
---

# DEV-plan-test-load-helpers-legal-fixture-helper-ts

## Occurrences

- 2027-01-01 juz-ide-api-3 (TS-TEST-SEED-GUARDS-001) run `wf_f4264e0e-4bd` warstwa `testing:row-contracts` — Rzutowanie `as never` w tym pliku nie należy ani do katalogów jednostki `enums`, ani do zakresu warstwy testing:row-contracts, więc żadna jednostka go nie usunie. Wpisy CAST_DEBT można skasować dopiero w tej samej zmianie, która usuwa rzutowania.
