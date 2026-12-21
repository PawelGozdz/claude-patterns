---
id: DEV-config-security-invariants-pattern-summary-si5
status: proposed
trigger: agent_note
category: config
sources:
  - orchestrate
rule_ref: null
card: security-invariants-pattern_summary
rule_id: SI5
affected_file: src/contexts/auth/application/commands/refresh-token/handler.ts
first_seen: 2026-12-13
last_seen: 2026-12-13
occurrences: 1
projects:
  - juz-ide-api-3
---

# DEV-config-security-invariants-pattern-summary-si5

## Occurrences

- 2026-12-13 juz-ide-api-3 (TS-SHARED-DB-ERROR-5XX-001) run `wf_08833ca9-df6` — Definicja security-e2e-verifier uznaje userId w logu za PII i powód VETO, a karta SI5 każe identyfikować po ID; bramka zastosowała kartę.
