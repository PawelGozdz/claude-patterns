---
id: DEV-scope-test-orchestrator-load-resource-sampler-mjs
status: expired
expired_at: 2027-01-02
trigger: agent_note
category: scope
sources:
  - orchestrate
rule_ref: null
affected_file: test/_orchestrator/load-resource-sampler.mjs
first_seen: 2026-11-29
last_seen: 2026-11-29
occurrences: 1
projects:
  - juz-ide-api-test
---

# DEV-scope-test-orchestrator-load-resource-sampler-mjs

## Occurrences

- 2026-11-29 juz-ide-api-test (TS-TEST-LOAD-020) warstwa `testing:ab-soak` — jednostka ab-soak nie ma w dirs samplera zasobów, więc raport soaku (memory.stat, memory.events, pids, dryf bazy i Redisa) nie ma producenta danych; analiza D13 wymaga zbierania, a zakres go nie zawierał
