---
id: DEV-scope-test-shared-fixtures-neighborhood-economy-pin-affb156f
status: proposed
trigger: agent_note
category: scope
sources:
  - orchestrate
rule_ref: null
affected_file: test/shared/fixtures/neighborhood-economy/pin-consent-pins-seeder.ts
first_seen: 2027-01-01
last_seen: 2027-01-01
occurrences: 1
projects:
  - juz-ide-api-3
---

# DEV-scope-test-shared-fixtures-neighborhood-economy-pin-affb156f

## Occurrences

- 2027-01-01 juz-ide-api-3 (TS-TEST-SEED-GUARDS-001) run `wf_f4264e0e-4bd` warstwa `testing:enums` — Tabela service_provider_pin_consents nie jest widoczna w typie Database, więc pin-consent-seeder.ts i pin-consent-pins-seeder.ts nie przechodzą tsc (katalog test/ nie jest objęty głównym typecheckiem). Nie poprawiałem.
