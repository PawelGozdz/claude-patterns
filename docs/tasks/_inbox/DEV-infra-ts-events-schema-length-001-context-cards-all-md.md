---
id: DEV-infra-ts-events-schema-length-001-context-cards-all-md
status: proposed
trigger: agent_note
category: infra
sources:
  - orchestrate
rule_ref: null
affected_file: TS-EVENTS-SCHEMA-LENGTH-001.context/cards-__all.md
first_seen: 2026-12-09
last_seen: 2026-12-09
occurrences: 1
projects:
  - juz-ide-api-7
---

# DEV-infra-ts-events-schema-length-001-context-cards-all-md

## Occurrences

- 2026-12-09 juz-ide-api-7 (TS-EVENTS-SCHEMA-LENGTH-001) run `wf_0868a35c-f59` warstwa `final-gate` — Bramka końcowa: plik kart (1281 linii, ok. 40k tokenów) przekracza limit 25k tokenów jednego Read; instrukcja 'jeden Read w całości' niewykonalna, potrzebny drugi odczyt z offsetem.
