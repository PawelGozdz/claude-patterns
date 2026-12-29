---
id: DEV-orc-042-domain-s3-domain
status: expired
expired_at: 2026-12-28
trigger: agent_note
category: scope
sources:
  - orchestrate
rule_ref: ORC-042
first_seen: 2026-11-22
last_seen: 2026-11-22
occurrences: 1
projects:
  - juz-ide-api-7
---

# DEV-orc-042-domain-s3-domain

## Occurrences

- 2026-11-22 juz-ide-api-7 (TS-TOOLING-LINT-ZERO-AUTHZ-REP-TOKEN-001) run `wf_e44a2f7f-c3b` warstwa `domain:s3-domain` — implementer domain zauważył, że assign-role/handler.ts:370 i revoke-role/handler.ts:167 (reason z error.message) leżą w warstwie application; zostawił je następnej jednostce, ostatecznie domknięte w s3-application
