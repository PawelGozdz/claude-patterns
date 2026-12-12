---
id: DEV-infra-test-orchestrator-night-load-gate-sh
status: proposed
trigger: agent_note
category: infra
sources:
  - orchestrate
rule_ref: null
affected_file: test/_orchestrator/night-load-gate.sh
first_seen: 2026-12-07
last_seen: 2026-12-07
occurrences: 1
projects:
  - juz-ide-api-test
---

# DEV-infra-test-orchestrator-night-load-gate-sh

## Occurrences

- 2026-12-07 juz-ide-api-test (TS-TEST-LOAD-026) run `wf_1632f69e-78a` warstwa `testing:night-run` — Testów .mjs z test/_orchestrator agent nie uruchamia, a ręczna próba wrappera na atrapach w scratchpadzie została odrzucona przez uprawnienia; zachowanie sygnałów (D8) i nowe testy są niezweryfikowane uruchomieniem.
