---
id: DEV-orc-128-testing-tests-geo
status: expired
expired_at: 2026-12-28
trigger: agent_note
category: plan
sources:
  - orchestrate
rule_ref: ORC-128
first_seen: 2026-11-26
last_seen: 2026-11-26
occurrences: 1
projects:
  - juz-ide-api-5
---

# DEV-orc-128-testing-tests-geo

## Occurrences

- 2026-11-26 juz-ide-api-5 (TS-EVENTS-VENUE-ADDRESS-ID-001) run `wf_78f52b3b-458` warstwa `testing:tests-geo` — units[].tests-geo nie obejmowała src/shared/validation/schemas/geographic-auth/__tests__/address-suggestions.schemas.test.ts (fixtury AddressSuggestionDTO); typecheck czerwony, BLOCKED_BY_PRIOR; obejście: --overrides layers.testing:tests-geo.scope.dirs
