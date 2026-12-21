---
id: DEV-budget-lib-features-groups-presentation-providers-g-a964485e
status: proposed
trigger: agent_note
category: budget
sources:
  - orchestrate
rule_ref: null
affected_file: lib/features/groups/presentation/providers/groups_state.dart
first_seen: 2026-12-16
last_seen: 2026-12-16
occurrences: 1
projects:
  - juz-ide-mobile-app-3
---

# DEV-budget-lib-features-groups-presentation-providers-g-a964485e

## Occurrences

- 2026-12-16 juz-ide-mobile-app-3 (APP-GLOBAL-ERRORS-001) run `wf_c960fe77-851` warstwa `presentation:sections-groups` — Jednostka sections-groups nie mieści się w limicie 40 wywołań (ok. 10 plików lib i testy). Zmiana GroupsState.error na Failure? nie daje sama realnego Failure ekranowi błędu, bo jzListenGroupsFeedback czyści pole po komunikacie, więc doszło pole loadFailure.
