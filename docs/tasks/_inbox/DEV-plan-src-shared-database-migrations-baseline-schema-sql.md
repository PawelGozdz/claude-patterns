---
id: DEV-plan-src-shared-database-migrations-baseline-schema-sql
status: proposed
trigger: agent_note
category: plan
sources:
  - orchestrate
rule_ref: null
affected_file: src/shared/database/migrations/baseline-schema.sql
first_seen: 2026-12-23
last_seen: 2026-12-23
occurrences: 1
projects:
  - juz-ide-api-2
---

# DEV-plan-src-shared-database-migrations-baseline-schema-sql

## Occurrences

- 2026-12-23 juz-ide-api-2 (TS-QJ-EDIT-BOUNDARIES-001) run `wf_ef59a09e-49e` warstwa `testing:tests` — D4 obniża minimum tytułu zlecenia do 3, ale analiza nie przewiduje migracji, a CHECK ck_job_requests_title_length w bazie nadal wymaga 10 znaków, więc zapis tytułu 3-9 znaków kończy się 503.
