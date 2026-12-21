---
id: DEV-plan-src-contexts-auth-application-commands-revoke-2e7ec605
status: proposed
trigger: agent_note
category: plan
sources:
  - orchestrate
rule_ref: null
affected_file: src/contexts/auth/application/commands/revoke-beta-seed-account-system/handler.ts
first_seen: 2026-12-17
last_seen: 2026-12-17
occurrences: 1
projects:
  - juz-ide-api-7
---

# DEV-plan-src-contexts-auth-application-commands-revoke-2e7ec605

## Occurrences

- 2026-12-17 juz-ide-api-7 (TS-AUTH-BETA-SEED-PROVISION-CLI-001) run `wf_7ea5032d-aa0` warstwa `application:command` — D2 mówi o odmowie dla kont admin i moderator, a uzasadnienie obejmuje też wyłączanie; wyłączanie celowo nie sprawdza roli, bo odmowa zostawiłaby działający wyciekły kod
