---
id: DEV-agent_note-plik-kart-regu-ok-57-tys-tokenow-przekracza-l
status: proposed
trigger: agent_note
category: infra
sources:
  - orchestrate
rule_ref: null
first_seen: 2026-12-16
last_seen: 2026-12-16
occurrences: 1
projects:
  - juz-ide-api-7
---

# DEV-agent_note-plik-kart-regu-ok-57-tys-tokenow-przekracza-l

## Occurrences

- 2026-12-16 juz-ide-api-7 (TS-SEC-PENTEST-1214-INPUT-ERRORS-001) run `wf_17bb0218-f72` warstwa `infrastructure:edge-uuid-other` — Plik kart reguł (ok. 57 tys. tokenów) przekracza limit jednego Read, więc nakaz przeczytania jednym wywołaniem bez offset/limit jest niewykonalny.
