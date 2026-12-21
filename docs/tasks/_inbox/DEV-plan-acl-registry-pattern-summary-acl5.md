---
id: DEV-plan-acl-registry-pattern-summary-acl5
status: proposed
trigger: agent_note
category: plan
sources:
  - orchestrate
rule_ref: null
card: acl-registry-pattern_summary
rule_id: ACL5
affected_file: src/contexts/authorization/infrastructure/acl/authorization-role-only-acl.adapter.ts
first_seen: 2026-12-17
last_seen: 2026-12-17
occurrences: 1
projects:
  - juz-ide-api-7
---

# DEV-plan-acl-registry-pattern-summary-acl5

## Occurrences

- 2026-12-17 juz-ide-api-7 (TS-AUTH-BETA-SEED-PROVISION-CLI-001) run `wf_7d9d4f15-e65` — Plan pominął stronę dostawcy ACL: katalog contexts/authorization/infrastructure/acl nie był w dirs żadnej warstwy, więc adapter powstał najpierw w src/app/cli i przeniosła go runda po bramce końcowej
