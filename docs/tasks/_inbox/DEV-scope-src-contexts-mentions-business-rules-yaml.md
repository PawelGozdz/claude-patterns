---
id: DEV-scope-src-contexts-mentions-business-rules-yaml
status: proposed
trigger: agent_note
category: scope
sources:
  - orchestrate
rule_ref: null
affected_file: src/contexts/mentions/BUSINESS_RULES.yaml
first_seen: 2026-12-16
last_seen: 2026-12-16
occurrences: 2
projects:
  - juz-ide-api-4
---

# DEV-scope-src-contexts-mentions-business-rules-yaml

## Occurrences

- 2026-12-16 juz-ide-api-4 (TS-MENTIONS-PROJECTION-LOSS-AFTER-OUTAGE-001) run `wf_50c943d9-921` warstwa `testing:mentions-testy` — BR-MENT-008/009 wymagają wpisania plików testów, a BUSINESS_RULES.yaml leży poza katalogami warstwy testów.
- 2026-12-16 juz-ide-api-4 (TS-MENTIONS-PROJECTION-LOSS-AFTER-OUTAGE-001) run `wf_50c943d9-921` warstwa `infrastructure:mentions-infra` — BR-MENT-009 wymaga dopisania enforcement schedulera, a plik jest poza zakresem warstwy infrastructure.
