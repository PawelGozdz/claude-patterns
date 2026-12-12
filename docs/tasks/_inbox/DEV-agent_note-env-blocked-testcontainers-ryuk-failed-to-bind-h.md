---
id: DEV-agent_note-env-blocked-testcontainers-ryuk-failed-to-bind-h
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

# DEV-agent_note-env-blocked-testcontainers-ryuk-failed-to-bind-h

## Occurrences

- 2026-12-12 juz-ide-api-6 (TS-REP-PROFILE-INIT-001) run `wf_f3cb9888-34a` warstwa `testing:test-wiring-e2e` — ENV_BLOCKED: testcontainers-ryuk 'failed to bind host port 0.0.0.0:45205/tcp: address already in use' (ss -tan: 71032 wierszy), dwie próby; L2 (module.integration, adapter ACL) i L3 (dwa pliki e2e) nie zostały uruchomione.
