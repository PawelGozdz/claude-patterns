---
id: DEV-plan-src-contexts-community-communication-infrastru-948d675e
status: proposed
trigger: agent_note
category: plan
sources:
  - orchestrate
rule_ref: null
affected_file: src/contexts/community-communication/infrastructure/events/repositories/event-creator-erasure.kysely.repository.ts
first_seen: 2026-12-16
last_seen: 2026-12-16
occurrences: 2
projects:
  - juz-ide-api-2
---

# DEV-plan-src-contexts-community-communication-infrastru-948d675e

## Occurrences

- 2026-12-16 juz-ide-api-2 (TS-UB-BLOCK-SUBJECT-ERASURE-001) run `wf_14ec28d0-244` warstwa `testing:events-tests` — D4 wymaga nadpisania address_line także dla starych wierszy z residence_id bez center_kind, a adapter obsługuje tylko center_kind = 'HOME' (według nagłówka residence_id nie jest utrwalane), podczas gdy kontrakt portu nadal opisuje oba przypadki.
- 2026-12-16 juz-ide-api-2 (TS-UB-BLOCK-SUBJECT-ERASURE-001) run `wf_14ec28d0-244` warstwa `infrastructure:events-persistence` — D4 i komentarz portu domenowego każą nadpisać adres w starych wierszach z residence_id bez center_kind, ale community_events nie ma kolumny residence_id. Adapter nadpisuje tylko center_kind = 'HOME' i nie rozszerza kasowania (jest nieodwracalne) na wszystkie stare wiersze; właściciel powinien potwierdzić, a komentarz portu (warstwa domeny) wymaga poprawki.
