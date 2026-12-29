---
id: DEV-scope-src-shared-security-cors-config-ts
status: proposed
trigger: agent_note
category: scope
sources:
  - orchestrate
rule_ref: null
affected_file: src/shared/security/cors.config.ts
first_seen: 2026-12-22
last_seen: 2026-12-22
occurrences: 1
projects:
  - juz-ide-api-3
---

# DEV-scope-src-shared-security-cors-config-ts

## Occurrences

- 2026-12-22 juz-ide-api-3 (TS-SEC-PENTEST-1221-TRIAGE-001) run `wf_456baf11-9f0` warstwa `infrastructure:brzeg-http` — isValidDomain odrzuca dwuliterową końcówkę domeny (.pl); poza zakresem jednostki.
