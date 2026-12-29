---
id: DEV-scope-src-shared-database-migrations-405-repair-use-b9e5e1ad
status: proposed
trigger: agent_note
category: scope
sources:
  - orchestrate
rule_ref: null
affected_file: src/shared/database/migrations/405_repair_user_residences_terc_from_address_points.ts
first_seen: 2026-12-27
last_seen: 2026-12-27
occurrences: 1
projects:
  - juz-ide-api-2
---

# DEV-scope-src-shared-database-migrations-405-repair-use-b9e5e1ad

## Occurrences

- 2026-12-27 juz-ide-api-2 (TS-GEO-REGION-GATE-REGISTER-RESIDENCE-001) run `wf_ec80e6c1-039` warstwa `infrastructure:routes-and-data` — Migracja 405 (D3) naprawia tylko user_residences.terc. Projekcja economy_users.residences (JSONB) kopiuje terc z tej tabeli (migracja 259) i po naprawie może zostać ze starą wartością; to inny kontekst, poza D3, do decyzji.
