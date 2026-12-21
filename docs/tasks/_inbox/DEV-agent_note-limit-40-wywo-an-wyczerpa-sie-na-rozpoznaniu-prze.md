---
id: DEV-agent_note-limit-40-wywo-an-wyczerpa-sie-na-rozpoznaniu-prze
status: proposed
trigger: agent_note
category: budget
sources:
  - orchestrate
rule_ref: null
first_seen: 2026-12-13
last_seen: 2026-12-13
occurrences: 1
projects:
  - juz-ide-api-6
---

# DEV-agent_note-limit-40-wywo-an-wyczerpa-sie-na-rozpoznaniu-prze

## Occurrences

- 2026-12-13 juz-ide-api-6 (TS-REP-TAGS-002) run `wf_06c3c1ad-84b` warstwa `application:application-jobs` — Limit 40 wywołań wyczerpał się na rozpoznaniu przed pierwszym zapisem: prompt każe użyć zbiorczego subagenta Explore, a to środowisko nie udostępnia narzędzia Task, więc każde wyszukanie i odczyt szły z limitu warstwy.
