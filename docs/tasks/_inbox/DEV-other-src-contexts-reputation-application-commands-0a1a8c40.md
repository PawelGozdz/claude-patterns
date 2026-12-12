---
id: DEV-other-src-contexts-reputation-application-commands-0a1a8c40
status: proposed
trigger: agent_note
category: other
sources:
  - orchestrate
rule_ref: null
affected_file: src/contexts/reputation/application/commands/initialize-reputation/handler.ts
first_seen: 2026-12-12
last_seen: 2026-12-12
occurrences: 1
projects:
  - juz-ide-api-6
---

# DEV-other-src-contexts-reputation-application-commands-0a1a8c40

## Occurrences

- 2026-12-12 juz-ide-api-6 (TS-REP-PROFILE-INIT-001) run `wf_932c2750-66e` warstwa `application:app-init` — Decyzja D6 wyklucza nową klasę błędu D_. Dlatego użyłem istniejących: ReputationSignalRejectedError dla złego userId, BehaviorSignalAccountStatusUnavailableError dla awarii ACL i ReputationPersistenceError dla zapisu. Treść tego drugiego błędu ('Behavior signal could not be accepted...') jest nieprecyzyjna dla inicjalizacji profilu. To błąd systemowy i nie trafia do klienta, ale warto rozważyć osobny błąd w kolejnym zadaniu.
