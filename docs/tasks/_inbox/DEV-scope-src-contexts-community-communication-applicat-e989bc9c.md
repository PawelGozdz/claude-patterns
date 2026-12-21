---
id: DEV-scope-src-contexts-community-communication-applicat-e989bc9c
status: proposed
trigger: agent_note
category: scope
sources:
  - orchestrate
rule_ref: null
affected_file: src/contexts/community-communication/application/events/shared/event-viewer-access.service.ts
first_seen: 2026-12-16
last_seen: 2026-12-16
occurrences: 1
projects:
  - juz-ide-api-8
---

# DEV-scope-src-contexts-community-communication-applicat-e989bc9c

## Occurrences

- 2026-12-16 juz-ide-api-8 (TS-SEC-PENTEST-1216-LEFTOVERS-001) run `wf_9532d405-862` warstwa `application:community` — D6 wymaga nazwanej polityki (createXxxPolicy), ale pliki *.policy.ts należą do domain/, poza zakresem jednostki; usługa składa istniejącą EventVisibilitySpecification.
