---
id: DEV-orc-062-application-u1-save-result
status: proposed
trigger: blocked_by_prior
category: other
sources:
  - orchestrate
rule_ref: ORC-062
first_seen: 2026-12-16
last_seen: 2026-12-16
occurrences: 1
projects:
  - juz-ide-api-6
---

# DEV-orc-062-application-u1-save-result

## Occurrences

- 2026-12-16 juz-ide-api-6 (TS-CC-EVENT-CAPACITY-RACE-001) run `wf_d3bf59a7-5f7` warstwa `application:u1-save-result` — Sonda dep:validate na czerwono w pliku pomocniczym testów z jednostki testowej: jej sondy nie obejmują dep:validate, a naruszenie wraca do jednostki aplikacyjnej, która nie może go poprawić
