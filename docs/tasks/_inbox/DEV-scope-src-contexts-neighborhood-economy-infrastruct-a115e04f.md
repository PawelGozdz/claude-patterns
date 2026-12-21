---
id: DEV-scope-src-contexts-neighborhood-economy-infrastruct-a115e04f
status: proposed
trigger: agent_note
category: scope
sources:
  - orchestrate
rule_ref: null
card: error-mapper
affected_file: src/contexts/neighborhood-economy/infrastructure/quick-jobs/mappers/quick-jobs-error.mapper.ts
first_seen: 2026-12-16
last_seen: 2026-12-16
occurrences: 1
projects:
  - juz-ide-api-8
---

# DEV-scope-src-contexts-neighborhood-economy-infrastruct-a115e04f

## Occurrences

- 2026-12-16 juz-ide-api-8 (TS-SEC-PENTEST-1216-LEFTOVERS-001) run `wf_8b577201-b63` warstwa `application:economy` — QuickJobConcurrentModificationError i ServiceOfferingConcurrentModificationError nie mają, wg wyszukiwania po nazwie klasy, wpisu w mapperach błędów neighborhood-economy (infrastructure, poza zakresem warstwy application), więc 409 może nie dotrzeć do klienta, dopóki wpis nie powstanie.
