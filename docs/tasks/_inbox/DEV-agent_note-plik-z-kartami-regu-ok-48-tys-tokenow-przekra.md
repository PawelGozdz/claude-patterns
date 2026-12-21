---
id: DEV-agent_note-plik-z-kartami-regu-ok-48-tys-tokenow-przekra
status: proposed
trigger: agent_note
category: infra
sources:
  - orchestrate
rule_ref: null
first_seen: 2026-12-13
last_seen: 2026-12-13
occurrences: 1
projects:
  - juz-ide-api-6
---

# DEV-agent_note-plik-z-kartami-regu-ok-48-tys-tokenow-przekra

## Occurrences

- 2026-12-13 juz-ide-api-6 (TS-REP-TAGS-002) run `wf_06c3c1ad-84b` warstwa `domain:domain-jobs` — Plik z kartami reguł (ok. 48 tys. tokenów) przekracza limit jednego Read (25 tys.), więc nakaz przeczytania go w całości jednym wywołaniem jest niewykonalny; potrzebne były cztery udane lub nieudane próby.
