---
id: DEV-orc-099-data-events-groups
status: proposed
trigger: blocked_by_prior
category: other
sources:
  - orchestrate
rule_ref: ORC-099
first_seen: 2026-12-14
last_seen: 2026-12-14
occurrences: 1
projects:
  - juz-ide-mobile-app-3
---

# DEV-orc-099-data-events-groups

## Occurrences

- 2026-12-14 juz-ide-mobile-app-3 (APP-GLOBAL-ERRORS-001) run `wf_50e4615b-ead` warstwa `data:events-groups` — Check testów to pełny zestaw z filtrem bazowych czerwonych; bez linii 'Test Files N failed' sonda nie wypełniła testFilesFailed, więc czerwony test z pliku późniejszej jednostki nie został odroczony i zatrzymał przebieg.
