---
id: DEV-scope-src-contexts-neighborhood-economy-application-4c8f2301
status: proposed
trigger: agent_note
category: scope
sources:
  - orchestrate
rule_ref: null
affected_file: src/contexts/neighborhood-economy/application/quick-jobs/commands/apply-job-request-moderation-decision/handler.ts
first_seen: 2026-12-16
last_seen: 2026-12-16
occurrences: 1
projects:
  - juz-ide-api-1
---

# DEV-scope-src-contexts-neighborhood-economy-application-4c8f2301

## Occurrences

- 2026-12-16 juz-ide-api-1 (TS-API-MOBILE-CONTRACT-AUDIT-001) run `wf_ab5e9c6c-b15` warstwa `application:queue-app` — Handler (poza zawężonym zakresem, linia 91) zwraca JobRequestNotFoundError także przy porażce odczytu z repozytorium (`isFailure`). Awaria bazy nadal uruchamia więc fallback na ofertę i może skończyć się 404 zamiast 5xx, co osłabia D21/M10d i opis BR-MOD-QUICKJOB-DECISION-FALLBACK-001.
