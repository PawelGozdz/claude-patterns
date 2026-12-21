---
id: DEV-agent_note-sondy-dziedzicza-katalog-roboczy-sesji-po-cd-orch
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
  - juz-ide-api-8
---

# DEV-agent_note-sondy-dziedzicza-katalog-roboczy-sesji-po-cd-orch

## Occurrences

- 2026-12-16 juz-ide-api-8 (TS-SEC-PENTEST-1214-EXPOSURE-001) run `wf_b43bd989-b4a` warstwa `testing:login-tests` — Sondy dziedziczą katalog roboczy sesji: po cd orchestratora do scratchpada poza repo hash drzewa był pusty we wszystkich warstwach, a sonda testów dała fałszywą czerwień z cause=code.
