---
id: DEV-infra-test-e2e-testcontainers-setup-ts
status: proposed
trigger: agent_note
category: infra
sources:
  - orchestrate
rule_ref: null
affected_file: test/e2e/testcontainers/setup.ts
first_seen: 2026-12-12
last_seen: 2026-12-12
occurrences: 1
projects:
  - juz-ide-api-6
---

# DEV-infra-test-e2e-testcontainers-setup-ts

## Occurrences

- 2026-12-12 juz-ide-api-6 (TS-REP-PROFILE-INIT-001) run `wf_f3cb9888-34a` warstwa `testing:test-wiring-e2e` — Bramka deterministyczna zgłosiła blokadę środowiska (Ryuk: 'address already in use') jako czerwone testy 'No test files found' i odesłała ją implementerowi do poprawki; około 71 tys. połączeń ESTAB, z czego 23781 trzyma proces serwera VS Code. Sonda powinna czytać log strumienia i oznaczać to jako ENV_BLOCKED.
