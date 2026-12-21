---
id: DEV-scope-lib-ui-screens-wydarzenia-jz-event-route-dart
status: proposed
trigger: agent_note
category: scope
sources:
  - orchestrate
rule_ref: null
affected_file: lib/ui/screens/wydarzenia/jz_event_route.dart
first_seen: 2026-12-16
last_seen: 2026-12-16
occurrences: 2
projects:
  - juz-ide-mobile-app-3
---

# DEV-scope-lib-ui-screens-wydarzenia-jz-event-route-dart

## Occurrences

- 2026-12-16 juz-ide-mobile-app-3 (APP-GLOBAL-ERRORS-001) run `wf_3b8d8d91-d26` warstwa `presentation:sections-events-tests` — Szczegół wydarzenia przy NetworkFailure pokazuje teksty wariantu listy, bo jzInlineLoadErrorCopy zawsze bierze listOffline(). Nowy test zapisuje obecne zachowanie; do oceny, czy szczegół ma mieć własny tekst.
- 2026-12-16 juz-ide-mobile-app-3 (APP-GLOBAL-ERRORS-001) run `wf_3b8d8d91-d26` warstwa `presentation:sections-threads` — Trasy zlecenia i wydarzenia nie pokazują ThreadsState.actionError, a pole pytania czyści się od razu po wysłaniu, więc przy nieudanej wysyłce tekst ginie bez komunikatu (zachowanie sprzed zadania, sprzeczne z D6).
