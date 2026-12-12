---
id: DEV-scope-src-app-cli-shared-tests-app-module-cli-jobs-6fec91fb
status: proposed
trigger: agent_note
category: scope
sources:
  - orchestrate
rule_ref: null
affected_file: src/app/cli/shared/__tests__/app-module-cli-jobs.guardian.spec.ts
first_seen: 2026-12-12
last_seen: 2026-12-12
occurrences: 1
projects:
  - juz-ide-api-6
---

# DEV-scope-src-app-cli-shared-tests-app-module-cli-jobs-6fec91fb

## Occurrences

- 2026-12-12 juz-ide-api-6 (TS-REP-PROFILE-INIT-001) run `wf_932c2750-66e` warstwa `infrastructure:infra-backfill-runner` — Guardian src/app/cli/shared/__tests__/app-module-cli-jobs.guardian.spec.ts leży poza zakresem warstwy (zawężenie z analizy), ale bez wpisu dwóch współdzielonych tokenów (REPUTATION_COMMAND_REPOSITORY, EVENT_PERSISTENCE_HANDLER_TOKEN) w SHARED_DEPENDENCY_TOKENS ratchet zrobiłby się czerwony. Zmiana jest minimalna (dwa wpisy z komentarzem); poprzednia próba wprost wskazała ten plik do sprawdzenia i ewentualnego uzupełnienia.
