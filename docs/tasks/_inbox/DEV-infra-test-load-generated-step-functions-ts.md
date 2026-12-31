---
id: DEV-infra-test-load-generated-step-functions-ts
status: proposed
trigger: agent_note
category: infra
sources:
  - orchestrate
rule_ref: null
affected_file: test/load/generated/step-functions.ts
first_seen: 2026-12-30
last_seen: 2026-12-30
occurrences: 1
projects:
  - juz-ide-api-1
---

# DEV-infra-test-load-generated-step-functions-ts

## Occurrences

- 2026-12-30 juz-ide-api-1 (TS-SEC-PENTEST-1227-TELEMETRY-001) run `wf_3c79a0f6-e99` warstwa `final` — final_check load:validate (lub load:generate) przepisuje śledzone test/load/generated/flow-graph.ts i step-functions.ts dryfem niezwiązanym z zadaniem; przywrócone z HEAD ręcznie
