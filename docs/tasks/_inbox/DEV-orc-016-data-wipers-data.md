---
id: DEV-orc-016-data-wipers-data
status: proposed
trigger: halt
category: other
sources:
  - orchestrate
rule_ref: ORC-016
first_seen: 2026-12-10
last_seen: 2026-12-10
occurrences: 1
projects:
  - juz-ide-mobile-app-3
---

# DEV-orc-016-data-wipers-data

## Occurrences

- 2026-12-10 juz-ide-mobile-app-3 (STATE-SESSION-RESET-RESIDUALS-001) run `wf_9b32444d-82b` warstwa `data:wipers-data` — Sonda checks biegla na pelnym repo (flutter analyze/test bez zakresu); dlug sprzed taska dal BLOCKED_BY_PRIOR. Obejscie: --overrides checks warstw i finalGate zawezone do katalogow zakresu.
