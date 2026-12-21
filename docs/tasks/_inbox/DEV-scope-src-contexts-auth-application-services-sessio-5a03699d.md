---
id: DEV-scope-src-contexts-auth-application-services-sessio-5a03699d
status: proposed
trigger: agent_note
category: scope
sources:
  - orchestrate
rule_ref: null
affected_file: src/contexts/auth/application/services/session-management.service.ts
first_seen: 2026-12-16
last_seen: 2026-12-16
occurrences: 1
projects:
  - juz-ide-api-8
---

# DEV-scope-src-contexts-auth-application-services-sessio-5a03699d

## Occurrences

- 2026-12-16 juz-ide-api-8 (TS-SEC-PENTEST-1214-EXPOSURE-001) run `wf_b43bd989-b4a` warstwa `testing:login-tests` — Błąd produkcyjny (wypchnięta sesja zostawała w Redis) wyszedł dopiero w warstwie testów, która nie może go poprawić.
