---
id: DEV-plan-src-shared-database-types-generated-ts
status: proposed
trigger: agent_note
category: plan
sources:
  - orchestrate
rule_ref: null
affected_file: src/shared/database/types/generated.ts
first_seen: 2026-12-13
last_seen: 2026-12-13
occurrences: 2
projects:
  - juz-ide-api-6
---

# DEV-plan-src-shared-database-types-generated-ts

## Occurrences

- 2026-12-13 juz-ide-api-6 (TS-REP-TAGS-002) run `wf_06c3c1ad-84b` warstwa `infrastructure:infra-jobs` — Jednostka infra-jobs używa nowej kolumny job_offers.service_provider_id (D8), ale migracje i typy bazy (src/shared/database/) należą do jednostki infra-tags, która jeszcze ich nie dodała, więc sonda typecheck po infra-jobs nie może być zielona.
- 2026-12-13 juz-ide-api-6 (TS-REP-TAGS-002) run `wf_06c3c1ad-84b` warstwa `infrastructure:infra-jobs` — Jednostka infra-jobs używa kolumny job_offers.service_provider_id, a jej migracja i typ leżą w src/shared/database/, przypisanym do późniejszej jednostki infra-tags, więc typecheck po infra-jobs nie może być zielony przed wykonaniem infra-tags.
