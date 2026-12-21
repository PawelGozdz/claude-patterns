---
id: DEV-agent_note-layers-scope-warstwy-testowej-nie-obejmowa-testow
status: proposed
trigger: agent_note
category: plan
sources:
  - orchestrate
rule_ref: null
first_seen: 2026-12-13
last_seen: 2026-12-13
occurrences: 1
projects:
  - juz-ide-api-2
---

# DEV-agent_note-layers-scope-warstwy-testowej-nie-obejmowa-testow

## Occurrences

- 2026-12-13 juz-ide-api-2 (TS-MOD-QUEUE-BLIND-DECISIONS-001) run `wf_206186fc-6d2` warstwa `testing:moderation-tests` — layers_scope warstwy testowej nie obejmował testów konsumenta, zapytań ani kolumn tests w BUSINESS_RULES.yaml, które były wymagane; warstwa skończyła ESCALATE_AND_HALT po 3 próbach.
