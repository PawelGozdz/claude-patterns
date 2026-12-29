---
id: DEV-plan-src-contexts-neighborhood-economy-application-39a72302
status: proposed
trigger: agent_note
category: plan
sources:
  - orchestrate
rule_ref: null
affected_file: src/contexts/neighborhood-economy/application/quick-jobs/queries/get-job-requests-moderation-queue/handler.ts
first_seen: 2026-12-23
last_seen: 2026-12-23
occurrences: 1
projects:
  - juz-ide-api-2
---

# DEV-plan-src-contexts-neighborhood-economy-application-39a72302

## Occurrences

- 2026-12-23 juz-ide-api-2 (TS-QJ-EDIT-BOUNDARIES-001) run `wf_ef59a09e-49e` warstwa `infrastructure:infra-api` — Dokończenie D8 (revisionId w kolejce zleceń) wymagało zmian poza zawężonym zakresem jednostki infra-api: w infrastructure/acl/ (adapter), domain/quick-jobs/read-models/job-request.read-model.ts i application/quick-jobs/queries/get-job-requests-moderation-queue/. Zrobiłem je minimalnie, bo lista poprawek nakazywała dokończyć te pozycje; layers_scope z analizy ich nie obejmował.
