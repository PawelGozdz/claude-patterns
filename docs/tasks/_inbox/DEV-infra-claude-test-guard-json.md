---
id: DEV-infra-claude-test-guard-json
status: proposed
trigger: agent_note
category: infra
sources:
  - orchestrate
rule_ref: null
affected_file: .claude/test-guard.json
first_seen: 2026-12-16
last_seen: 2026-12-16
occurrences: 1
projects:
  - juz-ide-api-8
---

# DEV-infra-claude-test-guard-json

## Occurrences

- 2026-12-16 juz-ide-api-8 (TS-SEC-PENTEST-1214-EXPOSURE-001) run `wf_b43bd989-b4a` warstwa `testing:health-tests` — Hook block-unscoped-tests odrzucił timeout + pnpm test <spec> mimo allowUnit: true.
