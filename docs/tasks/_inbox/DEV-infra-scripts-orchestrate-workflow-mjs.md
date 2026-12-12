---
id: DEV-infra-scripts-orchestrate-workflow-mjs
status: proposed
trigger: halt
category: infra
sources:
  - orchestrate
rule_ref: null
affected_file: scripts/orchestrate-workflow.mjs
first_seen: 2026-12-03
last_seen: 2026-12-03
occurrences: 1
projects:
  - juz-ide-api-1
---

# DEV-infra-scripts-orchestrate-workflow-mjs

## Occurrences

- 2026-12-03 juz-ide-api-1 (TS-NOTIFY-BETA-TYPES-001) run `wf_1fe287bc-3b2` warstwa `application:emitery-discussions` — Poprawka silnika: gdy typecheck ma total>0 bez ścieżek w tsErrors (sonda wpisała parafrazę), typecheckErrorPaths(probe.tsErrors || probe.tail) nie sięga do tail, więc odroczenie ORC-082 nie działa i warstwa kończy ORC-062 BLOCKED_BY_PRIOR. Użyć tail także gdy tsErrors nie zawiera linii dosłownych (workflow.mjs ok. 1416/1474).
