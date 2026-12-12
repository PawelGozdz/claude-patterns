---
id: DEV-agent_note-plik-kart-cards-all-md-31-5-tys-tokenow-prze
status: proposed
trigger: agent_note
category: infra
sources:
  - orchestrate
rule_ref: null
first_seen: 2026-12-08
last_seen: 2026-12-08
occurrences: 1
projects:
  - juz-ide-api-test
---

# DEV-agent_note-plik-kart-cards-all-md-31-5-tys-tokenow-prze

## Occurrences

- 2026-12-08 juz-ide-api-test (TS-AUTHZ-PERMISSIONS-DB-ERROR-001) run `wf_1e04912b-0f1` warstwa `final-gate` — Plik kart cards-__all.md (~31,5 tys. tokenów) przekracza limit 25 tys. narzędzia Read, więc polecenie jednego Read w całości jest niewykonalne i zjada drugie wywołanie z limitu.
