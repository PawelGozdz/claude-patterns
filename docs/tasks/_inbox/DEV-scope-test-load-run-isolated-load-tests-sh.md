---
id: DEV-scope-test-load-run-isolated-load-tests-sh
status: proposed
trigger: agent_note
category: scope
sources:
  - orchestrate
rule_ref: null
affected_file: test/load/run-isolated-load-tests.sh
first_seen: 2026-11-29
last_seen: 2026-12-04
occurrences: 2
projects:
  - juz-ide-api-test
  - juz-ide-api
---

# DEV-scope-test-load-run-isolated-load-tests-sh

## Occurrences

- 2026-12-04 juz-ide-api (TS-TEST-LOAD-021) run `wf_0e58e340-21b` warstwa `testing:db-latency` — Skrypty run-isolated-load-tests.sh i load-run-recorded.sh są poza zakresem etapu 2 i nie przekazują flag --db-rtt-ms ani --db-rtt-sensitivity-ms, więc tor rejestrowany nie uruchomi wariantu z opóźnieniem.
- 2026-11-29 juz-ide-api-test (TS-TEST-LOAD-020) warstwa `testing:open-profile` — wejście do toru rejestrowanego dla profilu open-calibration (run-isolated-load-tests.sh, load-run-recorded.sh) było w dirs, a implementer go nie dotknął; bramka końcowa zwróciła NO_GO cause=code
