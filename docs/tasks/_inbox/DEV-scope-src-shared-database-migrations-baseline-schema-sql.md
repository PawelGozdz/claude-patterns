---
id: DEV-scope-src-shared-database-migrations-baseline-schema-sql
status: proposed
trigger: agent_note
category: scope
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

# DEV-scope-src-shared-database-migrations-baseline-schema-sql

## Occurrences

- 2026-12-23 juz-ide-api-2 (TS-QJ-EDIT-BOUNDARIES-001) run `wf_ef59a09e-49e` warstwa `testing:tests` — CHECK ck_job_requests_title_length (>= 10) pozostał w bazie, choć D4/BDR-461 obniżają minimum tytułu do 3; tworzenie zlecenia z krótkim tytułem kończy się 503. Poprawka należy do warstwy infrastructure.
