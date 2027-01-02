---
id: DEV-orc-082-application-ls-app-visibility
status: expired
expired_at: 2027-01-02
trigger: agent_note
category: plan
sources:
  - orchestrate
rule_ref: ORC-082
first_seen: 2026-12-01
last_seen: 2026-12-01
occurrences: 1
projects:
  - juz-ide-api-3
---

# DEV-orc-082-application-ls-app-visibility

## Occurrences

- 2026-12-01 juz-ide-api-3 (TS-LS-EDIT-BOUNDARIES-001) run `wf_dd1c5f7a-72e` warstwa `application:ls-app-visibility` — Plik ACL (infrastructure/acl) wpisany do jednostki application zależał od faktów z repozytorium infrastruktury; warstwa application stanęła BLOCKED_BY_PRIOR. Naprawa: przeniesienie pliku do jednostki infra-data i kontrakt pól w analizie.
