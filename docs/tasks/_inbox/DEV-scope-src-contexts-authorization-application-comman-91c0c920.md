---
id: DEV-scope-src-contexts-authorization-application-comman-91c0c920
status: proposed
trigger: agent_note
category: scope
sources:
  - orchestrate
rule_ref: null
affected_file: src/contexts/authorization/application/commands/assign-role/__tests__/handler.spec.ts
first_seen: 2026-12-27
last_seen: 2026-12-27
occurrences: 1
projects:
  - juz-ide-api-1
---

# DEV-scope-src-contexts-authorization-application-comman-91c0c920

## Occurrences

- 2026-12-27 juz-ide-api-1 (TS-SEC-FIRST-ADMIN-001) run `wf_506909d5-a02` warstwa `infrastructure:infra-audit-outbox` — Typecheck nadal czerwony poza zakresem jednostki: testy AssignRoleHandler (assign-role.handler.test.ts:106, handler.spec.ts:61) tworzą handler z 8 argumentami, a konstruktor wymaga 9. Musi je zaktualizować jednostka testowa albo aplikacyjna.
