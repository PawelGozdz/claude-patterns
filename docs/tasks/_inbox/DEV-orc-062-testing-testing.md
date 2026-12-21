---
id: DEV-orc-062-testing-testing
status: proposed
trigger: blocked_by_prior
category: other
sources:
  - orchestrate
rule_ref: ORC-062
first_seen: 2026-12-17
last_seen: 2026-12-17
occurrences: 1
projects:
  - juz-ide-api-1
---

# DEV-orc-062-testing-testing

## Occurrences

- 2026-12-17 juz-ide-api-1 (TS-GDPR-ERASURE-DISCUSSIONS-GROUPS-001) run `wf_eb1dd545-b33` warstwa `testing:testing` — typecheck czerwony w src/shared/application/handlers/__tests__/read-model-thin-handlers-retry-contract.spec.ts po zmianie konstruktora handlera; plik poza dirs jednostki testing, żadna warstwa nie mogła go naprawić
