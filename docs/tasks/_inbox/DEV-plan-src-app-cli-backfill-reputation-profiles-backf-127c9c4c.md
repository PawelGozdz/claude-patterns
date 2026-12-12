---
id: DEV-plan-src-app-cli-backfill-reputation-profiles-backf-127c9c4c
status: proposed
trigger: agent_note
category: plan
sources:
  - orchestrate
rule_ref: null
affected_file: src/app/cli/backfill-reputation-profiles/backfill-reputation-profiles.module.ts
first_seen: 2026-12-12
last_seen: 2026-12-12
occurrences: 1
projects:
  - juz-ide-api-6
---

# DEV-plan-src-app-cli-backfill-reputation-profiles-backf-127c9c4c

## Occurrences

- 2026-12-12 juz-ide-api-6 (TS-REP-PROFILE-INIT-001) run `wf_f3cb9888-34a` warstwa `infrastructure:infra-backfill-runner` — D10 każe zakładać profile z backfillu tym samym createIfAbsent, ale nie rozstrzyga audytu REPUTATION_CREATED: lekki moduł CLI nie ładuje ReputationAuditHandler, więc konta z backfillu nie dostaną wpisu audytu.
