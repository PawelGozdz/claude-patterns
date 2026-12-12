---
id: DEV-scope-src-shared-infrastructure-messaging-outbox-te-a16e7dc0
status: proposed
trigger: agent_note
category: scope
sources:
  - orchestrate
rule_ref: null
affected_file: src/shared/infrastructure/messaging/outbox/__tests__/outbox-status-cleanup-coverage.guardian.spec.ts
first_seen: 2026-12-03
last_seen: 2026-12-03
occurrences: 1
projects:
  - juz-ide-api-6
---

# DEV-scope-src-shared-infrastructure-messaging-outbox-te-a16e7dc0

## Occurrences

- 2026-12-03 juz-ide-api-6 (TS-SEC-100-B) run `wf_7a09ae99-e4e` warstwa `testing:tests-unit` — Guardian poza zakresem jednostek trzymał kotwicę starej sygnatury eraseUserPayloads (zmiana D15); poprawiona dopiero przez test-implementer po przebiegu. Plik powinien należeć do zakresu tests-unit lub tests-integration.
