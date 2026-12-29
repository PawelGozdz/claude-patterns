---
id: DEV-agent_note-plik-kart-ma-36-992-tokeny-i-przekracza-limit-jedn
status: proposed
trigger: agent_note
category: infra
sources:
  - orchestrate
rule_ref: null
first_seen: 2026-12-23
last_seen: 2026-12-23
occurrences: 1
projects:
  - juz-ide-api-3
---

# DEV-agent_note-plik-kart-ma-36-992-tokeny-i-przekracza-limit-jedn

## Occurrences

- 2026-12-23 juz-ide-api-3 (TS-API-ACTOR-PROFILES-DB-ERROR-001) run `wf_850dd5d3-0a9` warstwa `final-gate` — Plik kart ma 36 992 tokeny i przekracza limit jednego Read (25 000), więc polecenie jednego wywołania bez offset/limit jest niewykonalne, a karty kosztują 2 z 15 wywołań bramki.
