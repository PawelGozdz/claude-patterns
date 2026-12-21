---
id: DEV-plan-src-contexts-community-communication-applicati-81da5322
status: proposed
trigger: agent_note
category: plan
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

# DEV-plan-src-contexts-community-communication-applicati-81da5322

## Occurrences

- 2026-12-16 juz-ide-api-2 (TS-UB-BLOCK-SUBJECT-ERASURE-001) run `wf_14ec28d0-244` warstwa `application:events-application` — D6 mówi, że handlery osób trzecich zwracają EventNotFoundError, a cztery handlery RSVP i prośby o udział zwracają dla ukrytego wydarzenia EventValidationError.notFound, tak samo jak już robią dla brakującego, więc odpowiedzi są nierozróżnialne. Zostawiłem to bez zmian, bo poprawka obejmowała tylko index.ts.
