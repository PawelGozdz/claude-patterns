---
id: DEV-plan-src-shared-application-services-moderation-mod-9ff58e79
status: proposed
trigger: agent_note
category: plan
sources:
  - orchestrate
rule_ref: null
affected_file: src/shared/application/services/moderation/moderation-orchestration.service.ts
first_seen: 2026-12-16
last_seen: 2026-12-16
occurrences: 1
projects:
  - juz-ide-api-4
---

# DEV-plan-src-shared-application-services-moderation-mod-9ff58e79

## Occurrences

- 2026-12-16 juz-ide-api-4 (TS-MOD-DECISION-FENCE-GUARDIAN-001) run `wf_ac5ea1bb-a01` warstwa `infrastructure:infrastructure` — Plik poza layers_scope wszystkich jednostek, a bez przekazania w nim revisionId ręczne approve/reject dyskusji zawsze dawałoby 409.
