---
id: DEV-scope-controller-schema-pattern-cs1
status: proposed
trigger: agent_note
category: scope
sources:
  - orchestrate
rule_ref: null
card: controller-schema-pattern
rule_id: CS1
affected_file: src/shared/validation/schemas/notifications/push-notifications.schemas.ts
first_seen: 2026-12-03
last_seen: 2026-12-03
occurrences: 1
projects:
  - juz-ide-api-1
---

# DEV-scope-controller-schema-pattern-cs1

## Occurrences

- 2026-12-03 juz-ide-api-1 (TS-NOTIFY-BETA-TYPES-001) run `wf_3c302968-7a3` warstwa `testing:l3-e2e` — updatePushPreferencesSchema bez .strict() (CS1), poza zakresem warstwy testów; test cudzego userId akceptuje 204 lub 400.
