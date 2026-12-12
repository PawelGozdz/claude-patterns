---
id: DEV-plan-src-shared-config-config-schema-ts
status: proposed
trigger: agent_note
category: plan
sources:
  - orchestrate
rule_ref: null
affected_file: src/shared/config/config.schema.ts
first_seen: 2026-12-09
last_seen: 2026-12-09
occurrences: 1
projects:
  - juz-ide-api-8
---

# DEV-plan-src-shared-config-config-schema-ts

## Occurrences

- 2026-12-09 juz-ide-api-8 (TS-REP-EXCHANGE-DUAL-CONFIRM-001) run `wf_daa30fba-dea` warstwa `application:complete-claim-handler` — Kolejność units[] w analizie: handler (application) czyta flagę features.localShareDualConfirmEnabled, którą tworzy dopiero jednostka feature-flag (późniejsza); ORC-082 nie odroczył typecheck, bo błąd leży w pliku własnej warstwy. Obejście: --overrides bez typecheck dla application i persistence + wznowienie.
