---
id: DEV-pattern-card-command-handler-pattern-ch5
status: proposed
trigger: agent_note
category: pattern_card
sources:
  - orchestrate
rule_ref: null
card: command-handler-pattern
rule_id: CH5
affected_file: src/contexts/auth/application/event-handlers/moderation-notice-delivery.ts
first_seen: 2026-12-31
last_seen: 2026-12-31
occurrences: 1
projects:
  - juz-ide-api-7
---

# DEV-pattern-card-command-handler-pattern-ch5

## Occurrences

- 2026-12-31 juz-ide-api-7 (TS-MOD-REPORTER-OUTCOME-001) run `wf_c9ef4c36-d09` warstwa `application:kanaly-aplikacja` — Hook DDD purity zgłasza `throw` w warstwie application (content-removed-notice.handler.ts, a w notification.mapper.ts wcześniejsza linia). W handlerach zdarzeń integracyjnych `throw` to istniejący kontrakt ponowienia BullMQ; zostawiłem go i użyłem tak samo w nowym dostarczaniu. Karty nie rozstrzygają tego dla application/event-handlers (CH5 dotyczy handlerów komend).
