---
id: DEV-scope-src-contexts-community-communication-applicat-15337565
status: proposed
trigger: agent_note
category: scope
sources:
  - orchestrate
rule_ref: null
affected_file: src/contexts/community-communication/application/events/dto/event.dto.ts
first_seen: 2026-12-16
last_seen: 2026-12-16
occurrences: 1
projects:
  - juz-ide-api-1
---

# DEV-scope-src-contexts-community-communication-applicat-15337565

## Occurrences

- 2026-12-16 juz-ide-api-1 (TS-API-MOBILE-CONTRACT-AUDIT-001) run `wf_ab5e9c6c-b15` warstwa `application:events-list-app` — Komentarz przy IEventStagedEdit w application/events/dto/event.dto.ts (ok. linii 48-50) odsyła do nieistniejącego już strażnika cache `viewerOwnsVisibleRow` w get-events-list/handler.ts; plik jest poza zakresem warstwy, więc go nie zmieniłem.
