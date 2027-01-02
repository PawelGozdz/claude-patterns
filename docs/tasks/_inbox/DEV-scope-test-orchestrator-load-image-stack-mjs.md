---
id: DEV-scope-test-orchestrator-load-image-stack-mjs
status: expired
expired_at: 2027-01-02
trigger: agent_note
category: scope
sources:
  - orchestrate
rule_ref: null
affected_file: test/_orchestrator/load-image-stack.mjs
first_seen: 2026-11-29
last_seen: 2026-11-29
occurrences: 1
projects:
  - juz-ide-api-test
---

# DEV-scope-test-orchestrator-load-image-stack-mjs

## Occurrences

- 2026-11-29 juz-ide-api-test (TS-TEST-LOAD-020) run `wf_63cec206-d3f` warstwa `testing:probe` — Wiring fleetProbe i nowe pola samplera są w skryptach wykonywanych na poziomie modułu (docker, systemctl), bez czystej funkcji do testu; test wiringu wymaga refaktora poza zakresem jednostki.
