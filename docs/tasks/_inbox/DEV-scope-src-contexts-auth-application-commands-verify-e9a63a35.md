---
id: DEV-scope-src-contexts-auth-application-commands-verify-e9a63a35
status: proposed
trigger: agent_note
category: scope
sources:
  - orchestrate
rule_ref: null
affected_file: src/contexts/auth/application/commands/verify-email/handler.ts
first_seen: 2026-12-16
last_seen: 2026-12-16
occurrences: 1
projects:
  - juz-ide-api-3
---

# DEV-scope-src-contexts-auth-application-commands-verify-e9a63a35

## Occurrences

- 2026-12-16 juz-ide-api-3 (TS-AUTH-DB-ERROR-NOT-FOUND-001) run `wf_9343a1f6-e9a` warstwa `application:application-commands` — verify-email przy nieudanym zapisie konta zwraca nadal AuthValidationError USER_SAVE_FAILED; analiza nie objela tego miejsca.
