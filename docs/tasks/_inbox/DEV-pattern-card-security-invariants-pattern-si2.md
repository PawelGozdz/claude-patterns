---
id: DEV-pattern-card-security-invariants-pattern-si2
status: proposed
trigger: agent_note
category: pattern_card
sources:
  - orchestrate
rule_ref: null
card: security-invariants-pattern
rule_id: SI2
affected_file: src/app/api/auth/auth.controller.ts
first_seen: 2026-12-25
last_seen: 2026-12-25
occurrences: 1
projects:
  - juz-ide-api-5
---

# DEV-pattern-card-security-invariants-pattern-si2

## Occurrences

- 2026-12-25 juz-ide-api-5 (TS-LEGAL-ACCEPTANCE-ONCE-001) warstwa `infrastructure:http` — SI2 zna tylko @Auth()/@Public(), a repo używa AuthenticatedGuard z SkipPermissionCheck i LINT-EXCEPTION
