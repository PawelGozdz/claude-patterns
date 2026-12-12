---
id: DEV-plan-src-contexts-reputation-application-commands-b-0e481674
status: proposed
trigger: agent_note
category: plan
sources:
  - orchestrate
rule_ref: null
affected_file: src/contexts/reputation/application/commands/backfill-reputation-profiles/candidates-acl.contract.ts
first_seen: 2026-12-12
last_seen: 2026-12-12
occurrences: 1
projects:
  - juz-ide-api-6
---

# DEV-plan-src-contexts-reputation-application-commands-b-0e481674

## Occurrences

- 2026-12-12 juz-ide-api-6 (TS-REP-PROFILE-INIT-001) run `wf_932c2750-66e` warstwa `application:app-backfill-erasure` — Zadanie nie wskazuje nazwy metody ani klucza ACL dla listy kandydatów backfillu (adapter auth to osobna jednostka infra-auth-candidates). Przyjąłem klucz 'auth-api' (A4/ACL6) i metodę listReputationBackfillCandidates(afterUserId, limit). Kontrakt jest w candidates-acl.contract.ts i trzeba go zsynchronizować z adapterem.
