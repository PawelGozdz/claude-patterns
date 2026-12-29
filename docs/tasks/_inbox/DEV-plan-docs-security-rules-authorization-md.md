---
id: DEV-plan-docs-security-rules-authorization-md
status: proposed
trigger: agent_note
category: plan
sources:
  - orchestrate
rule_ref: null
affected_file: docs/security/rules/authorization.md
first_seen: 2026-12-27
last_seen: 2026-12-27
occurrences: 1
projects:
  - juz-ide-api-1
---

# DEV-plan-docs-security-rules-authorization-md

## Occurrences

- 2026-12-27 juz-ide-api-1 (TS-AUTH-RESIDENCE-GATE-FOLLOWUP-001) run `wf_8240de1b-949` warstwa `infrastructure:guard-and-routes` — Niezacommitowane artefakty fazy /analyze trafiają do dirtyAtStart, więc implementer nie może edytować pliku z własnego zakresu jednostki (docs/security/rules/authorization.md) i warstwa kończy ESCALATE po 3 próbach; obejście: --overrides dirtyAtStart []
