---
id: DEV-plan-test-ui-hosts-jz-new-event-route-test-dart
status: proposed
trigger: agent_note
category: plan
sources:
  - orchestrate
rule_ref: null
affected_file: test/ui/hosts/jz_new_event_route_test.dart
first_seen: 2026-12-16
last_seen: 2026-12-16
occurrences: 1
projects:
  - juz-ide-mobile-app-3
---

# DEV-plan-test-ui-hosts-jz-new-event-route-test-dart

## Occurrences

- 2026-12-16 juz-ide-mobile-app-3 (APP-GLOBAL-ERRORS-001) run `wf_c960fe77-851` warstwa `presentation:sections-events` — Po zmianie typu EventsState.error kompilacja padała też w test/ui/hosts/ (jz_draft_route_test.dart, jz_new_event_route_test.dart), którego nie ma w layers_scope. Implementer poprawił te testy zgodnie z poleceniem aktualizacji wszystkich testów budujących ten stan.
