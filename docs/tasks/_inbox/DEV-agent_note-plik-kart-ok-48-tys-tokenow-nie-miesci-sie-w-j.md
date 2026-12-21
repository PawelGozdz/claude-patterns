---
id: DEV-agent_note-plik-kart-ok-48-tys-tokenow-nie-miesci-sie-w-j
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

# DEV-agent_note-plik-kart-ok-48-tys-tokenow-nie-miesci-sie-w-j

## Occurrences

- 2026-12-13 juz-ide-api-6 (TS-REP-TAGS-002) run `wf_36728684-d70` warstwa `infrastructure:infra-api` — Plik kart (ok. 48 tys. tokenów) nie mieści się w jednym Read (limit 25 tys.), więc polecenie przeczytania go w całości bez offset/limit wymaga kilku wywołań z allow_large i zjada budżet 16 wywołań.
