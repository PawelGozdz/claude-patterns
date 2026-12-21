---
id: DEV-plan-src-app-api-announcements-announcements-admin-197b8b06
status: proposed
trigger: agent_note
category: plan
sources:
  - orchestrate
rule_ref: null
affected_file: src/app/api/announcements/announcements-admin.schemas.ts
first_seen: 2026-12-16
last_seen: 2026-12-16
occurrences: 1
projects:
  - juz-ide-api-8
---

# DEV-plan-src-app-api-announcements-announcements-admin-197b8b06

## Occurrences

- 2026-12-16 juz-ide-api-8 (TS-SEC-PENTEST-1216-LEFTOVERS-001) run `wf_8b577201-b63` warstwa `infrastructure:http-edge` — Zakres warstwy http-edge nie obejmuje src/shared/validation/schemas, a D13 wymagał dwóch nowych schematów (query listy ogłoszeń admina i odpowiedź SSE). Trafiły do plików *.schemas.ts w src/app/api/{announcements,activity-feed}/, wbrew lokalizacji z ADR-0020 (precedens: app/api/events/group-events.schemas.ts).
