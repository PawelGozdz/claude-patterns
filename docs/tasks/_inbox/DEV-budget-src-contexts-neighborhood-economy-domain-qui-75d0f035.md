---
id: DEV-budget-src-contexts-neighborhood-economy-domain-qui-75d0f035
status: proposed
trigger: agent_note
category: budget
sources:
  - orchestrate
rule_ref: null
affected_file: src/contexts/neighborhood-economy/domain/quick-jobs/aggregates/job-request.aggregate.ts
first_seen: 2026-12-23
last_seen: 2026-12-23
occurrences: 1
projects:
  - juz-ide-api-2
---

# DEV-budget-src-contexts-neighborhood-economy-domain-qui-75d0f035

## Occurrences

- 2026-12-23 juz-ide-api-2 (TS-QJ-EDIT-BOUNDARIES-001) run `wf_ef59a09e-49e` warstwa `domain:domain-job-request` — Limit 40 wywołań nie wystarczył na D7 i BUSINESS_RULES.yaml (duży agregat, każda zmiana to osobny Edit). Nowe błędy (ukryte zlecenie, rewizja treści) używają istniejącego kodu SVC_VALIDATION_FAILED, bo src/shared/domain/errors jest poza zakresem warstwy.
