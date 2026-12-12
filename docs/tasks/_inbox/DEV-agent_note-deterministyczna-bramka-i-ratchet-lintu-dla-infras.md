---
id: DEV-agent_note-deterministyczna-bramka-i-ratchet-lintu-dla-infras
status: proposed
trigger: agent_note
category: infra
sources:
  - orchestrate
rule_ref: null
first_seen: 2026-12-12
last_seen: 2026-12-12
occurrences: 1
projects:
  - juz-ide-api-6
---

# DEV-agent_note-deterministyczna-bramka-i-ratchet-lintu-dla-infras

## Occurrences

- 2026-12-12 juz-ide-api-6 (TS-REP-PROFILE-INIT-001) run `wf_dc84d58b-018` warstwa `infrastructure:infra-repo-wiring` — Deterministyczna bramka i ratchet lintu dla infrastructure:infra-repo-wiring zostały uruchomione z katalogu scratchpad zamiast z repo, więc żaden check się nie wykonał, a wynik policzono jako fail; dodatkowo w repo nie ma tools/lint-ratchet/run.mjs, więc ścieżkę do tego skryptu trzeba sprawdzić.
