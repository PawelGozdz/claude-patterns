---
id: DEV-other-src-contexts-community-communication-applicat-70c813d9
status: proposed
trigger: agent_note
category: other
sources:
  - orchestrate
rule_ref: null
affected_file: src/contexts/community-communication/application/events/commands/add-rsvp/handler.ts
first_seen: 2026-12-16
last_seen: 2026-12-16
occurrences: 1
projects:
  - juz-ide-api-2
---

# DEV-other-src-contexts-community-communication-applicat-70c813d9

## Occurrences

- 2026-12-16 juz-ide-api-2 (TS-UB-BLOCK-SUBJECT-ERASURE-001) run `wf_14ec28d0-244` warstwa `application:events-application` — D6 mówi, że RSVP i prośba o udział zwracają EventNotFoundError, a istniejąca ścieżka braku wydarzenia (bramka check-event-inside-access) zwraca EventValidationError.notFound, którego treść odpowiedzi w mapperze jest inna (resource zamiast code). Użyłem EventValidationError.notFound, żeby ukryte wydarzenie było nieodróżnialne od brakującego, zgodnie z uzasadnieniem D6; do potwierdzenia przez człowieka.
