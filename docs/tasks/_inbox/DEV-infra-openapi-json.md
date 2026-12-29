---
id: DEV-infra-openapi-json
status: proposed
trigger: agent_note
category: infra
sources:
  - orchestrate
rule_ref: null
affected_file: openapi.json
first_seen: 2026-12-16
last_seen: 2026-12-23
occurrences: 2
projects:
  - juz-ide-api-1
  - juz-ide-api-7
---

# DEV-infra-openapi-json

## Occurrences

- 2026-12-23 juz-ide-api-7 (TS-AUTH-GOOGLE-LOGIN-DISABLE-001) run `wf_07a4fc32-c94` warstwa `infrastructure` — pnpm openapi:generate pada (Class extends value undefined), bo tsc-alias przepisuje importy CLI na pozostałości starego builda w dist/src/
- 2026-12-16 juz-ide-api-1 (TS-API-MOBILE-CONTRACT-AUDIT-001) run `wf_ab5e9c6c-b15` warstwa `infrastructure:groups-infra` — Regeneracja openapi.json niemożliwa w kroku: generator wymaga działającego PostgreSQL (5431) i Redis (6391), które nie odpowiadały, a `pnpm openapi:generate` dodatkowo pada na starym `dist/src/`, do którego tsc-alias przepisuje ścieżki.
