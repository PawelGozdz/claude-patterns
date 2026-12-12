---
id: DEV-plan-test-orchestrator-load-gate-mjs
status: proposed
trigger: agent_note
category: plan
sources:
  - orchestrate
rule_ref: null
affected_file: test/_orchestrator/load-gate.mjs
first_seen: 2026-12-06
last_seen: 2026-12-06
occurrences: 2
projects:
  - juz-ide-api-test
---

# DEV-plan-test-orchestrator-load-gate-mjs

## Occurrences

- 2026-12-06 juz-ide-api-test (TS-TEST-LOAD-023) run `wf_1323e0a2-18e` warstwa `testing:gate-noise` — Analiza zakłada odsetek inconclusive w raporcie bramki oraz werdykt inconclusive bez baseline, a load-gate.mjs tego nie robi (brak baseline = kod 3, odsetek liczy się z rejestru).
- 2026-12-06 juz-ide-api-test (TS-TEST-LOAD-023) run `wf_1323e0a2-18e` warstwa `testing:gate-shell` — Rekord rejestru runs.jsonl nie niesie udziałów statusów 2xx ani etykiety D11 (jest w image-run.json); jednostka gate-noise musi budować baseline tymi samymi funkcjami co load-gate.mjs.
