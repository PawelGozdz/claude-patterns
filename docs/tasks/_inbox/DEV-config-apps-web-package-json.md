---
id: DEV-config-apps-web-package-json
status: proposed
trigger: agent_note
category: config
sources:
  - orchestrate
rule_ref: null
affected_file: apps/web/package.json
first_seen: 2026-12-04
last_seen: 2026-12-04
occurrences: 1
projects:
  - marketing-hub
---

# DEV-config-apps-web-package-json

## Occurrences

- 2026-12-04 marketing-hub (TS-MH-034) run `wf_6837cedc-033` warstwa `web:w3-publishing-screens` — block-unscoped-tests blokuje vitest w apps/web (brak .claude/test-guard.json z allowUnit), więc implementer i sonda nie uruchomiły żadnego testu L1/L2 w w2 i w3
