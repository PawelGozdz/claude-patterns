---
id: DEV-plan-acl-registry-pattern-summary-acl7
status: proposed
trigger: agent_note
category: plan
sources:
  - orchestrate
rule_ref: null
card: acl-registry-pattern_summary
rule_id: ACL7
first_seen: 2026-12-13
last_seen: 2026-12-13
occurrences: 1
projects:
  - juz-ide-api-2
---

# DEV-plan-acl-registry-pattern-summary-acl7

## Occurrences

- 2026-12-13 juz-ide-api-2 (TS-MOD-QUEUE-BLIND-DECISIONS-001) run `wf_43737e55-e96` warstwa `application:moderator-read` — Jednostka tworzy błędy ACL w infrastructure/acl, a mapper wymagany przez ACL7 w tym samym diffie należy do zakresu innej jednostki, więc implementer nie mógł spełnić reguły.
