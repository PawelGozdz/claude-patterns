---
id: DEV-infra-lib-features-auth-application-notifiers-anony-9134fbed
status: proposed
trigger: agent_note
category: infra
sources:
  - orchestrate
rule_ref: null
card: freezed-immutability-pattern
affected_file: lib/features/auth/application/notifiers/anonymization_flow_state.dart
first_seen: 2026-12-08
last_seen: 2026-12-08
occurrences: 1
projects:
  - juz-ide-mobile-app-2
---

# DEV-infra-lib-features-auth-application-notifiers-anony-9134fbed

## Occurrences

- 2026-12-08 juz-ide-mobile-app-2 (ACCOUNT-DELETE-REAUTH-001) run `wf_34b85625-a35` warstwa `application:przeplyw` — Karta wymaga @freezed, a implementer nie ma Bash i sonda nie uruchamia build_runner; *.freezed.dart są w .gitignore, więc nowy stan freezed zawsze daje czerwoną sondę. Warstwa wyczerpała 3 próby; obejście: check z build_runner przez --overrides.
