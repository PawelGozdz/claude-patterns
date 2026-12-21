---
id: DEV-plan-src-shared-database-types-database-types-ts
status: proposed
trigger: agent_note
category: plan
sources:
  - orchestrate
rule_ref: null
affected_file: src/shared/database/types/database.types.ts
first_seen: 2026-12-13
last_seen: 2026-12-13
occurrences: 1
projects:
  - juz-ide-api-6
---

# DEV-plan-src-shared-database-types-database-types-ts

## Occurrences

- 2026-12-13 juz-ide-api-6 (TS-REP-TAGS-002) run `wf_06c3c1ad-84b` warstwa `infrastructure:infra-jobs` — Jednostka infra-jobs czyta i zapisuje `job_offers.service_provider_id`, a migracja i typy bazy należą do zakresu infra-tags (`src/shared/database/`). Do czasu ich powstania typecheck tej jednostki będzie czerwony.
