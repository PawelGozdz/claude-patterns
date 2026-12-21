---
id: DEV-scope-src-contexts-community-communication-infrastr-338b2215
status: proposed
trigger: agent_note
category: scope
sources:
  - orchestrate
rule_ref: null
card: acl-registry-pattern_summary
affected_file: src/contexts/community-communication/infrastructure/mappers/institutional-announcement-error.mapper.ts
first_seen: 2026-12-16
last_seen: 2026-12-16
occurrences: 1
projects:
  - juz-ide-api-8
---

# DEV-scope-src-contexts-community-communication-infrastr-338b2215

## Occurrences

- 2026-12-16 juz-ide-api-8 (TS-SEC-PENTEST-1216-LEFTOVERS-001) run `wf_8b577201-b63` warstwa `application:community` — InstitutionalAnnouncementConcurrentModificationError (kod D_..., status 409 w error-codes.ts) nie jest zarejestrowany w institutional-announcement-error.mapper.ts, więc klient może nie dostać 409; mapper leży w infrastructure/, poza zakresem tej jednostki.
