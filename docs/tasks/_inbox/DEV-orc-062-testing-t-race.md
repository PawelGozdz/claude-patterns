---
id: DEV-orc-062-testing-t-race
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

# DEV-orc-062-testing-t-race

## Occurrences

- 2026-12-16 juz-ide-api-6 (TS-CC-EVENT-CAPACITY-RACE-001) run `wf_d3bf59a7-5f7` warstwa `testing:t-race` — Jednostka testowa dostała czerwony test L2 wymagający poprawki w pliku wcześniejszej jednostki aplikacyjnej: decyzja analizy (najpierw test, potem mapowanie) przecina kolejność warstw
