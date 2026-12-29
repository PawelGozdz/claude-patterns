---
id: DEV-agent_note-plik-kart-912-linii-ok-30-tys-tokenow-nie-mie
status: proposed
trigger: agent_note
category: infra
sources:
  - orchestrate
rule_ref: null
first_seen: 2026-12-25
last_seen: 2026-12-25
occurrences: 1
projects:
  - juz-ide-api-2
---

# DEV-agent_note-plik-kart-912-linii-ok-30-tys-tokenow-nie-mie

## Occurrences

- 2026-12-25 juz-ide-api-2 (TS-PERF-AUTH-SESSION-NOOP-WRITE-001) run `wf_5837f552-701` — Plik kart (912 linii, ok. 30 tys. tokenów) nie mieści się w jednym Read (25 tys.); polecenie 'jednym Readem' ucina kartę repository-pattern. Potrzebne allow_large albo podział pliku.
