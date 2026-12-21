---
id: DEV-scope-src-contexts-community-communication-business-88fd3c4a
status: proposed
trigger: agent_note
category: scope
sources:
  - orchestrate
rule_ref: null
affected_file: src/contexts/community-communication/BUSINESS_RULES.yaml
first_seen: 2026-12-16
last_seen: 2026-12-16
occurrences: 2
projects:
  - juz-ide-api-6
  - juz-ide-api-8
---

# DEV-scope-src-contexts-community-communication-business-88fd3c4a

## Occurrences

- 2026-12-16 juz-ide-api-8 (TS-SEC-PENTEST-1216-LEFTOVERS-001) run `wf_8b577201-b63` warstwa `testing` — Kolumny testów w BUSINESS_RULES.yaml nie zostały uzupełnione, choć wymaga tego definicja agenta: pliki leżą poza zakresem warstwy testowej (__tests__/).
- 2026-12-16 juz-ide-api-6 (TS-CC-EVENT-CAPACITY-RACE-001) run `wf_e07ecfe6-135` warstwa `testing:t-race` — Implementer testów zgłosił brak wpisów testów w rejestrze reguł poza swoim zakresem (w praktyce uzupełnione przez jednostkę aplikacyjną)
