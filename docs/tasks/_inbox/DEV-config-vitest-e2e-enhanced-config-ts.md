---
id: DEV-config-vitest-e2e-enhanced-config-ts
status: proposed
trigger: agent_note
category: config
sources:
  - orchestrate
rule_ref: null
affected_file: vitest-e2e-enhanced.config.ts
first_seen: 2026-12-03
last_seen: 2026-12-03
occurrences: 1
projects:
  - juz-ide-api-1
---

# DEV-config-vitest-e2e-enhanced-config-ts

## Occurrences

- 2026-12-03 juz-ide-api-1 (TS-NOTIFY-BETA-TYPES-001) run `wf_3c302968-7a3` warstwa `testing:l3-e2e` — Include vitest-e2e-enhanced.config.ts nie obejmuje test/e2e/notifications/**; implementer przeniósł specyfikacje pod glob simple-*.e2e.spec.ts (prefiks umowny). Docelowo dopisać glob w configu i przenieść z powrotem.
