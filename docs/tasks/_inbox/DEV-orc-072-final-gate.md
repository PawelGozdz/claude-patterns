---
id: DEV-orc-072-final-gate
status: expired
expired_at: 2026-12-28
trigger: agent_note
category: plan
sources:
  - orchestrate
rule_ref: ORC-072
first_seen: 2026-11-22
last_seen: 2026-11-22
occurrences: 1
projects:
  - juz-ide-api-7
---

# DEV-orc-072-final-gate

## Occurrences

- 2026-11-22 juz-ide-api-7 (TS-TOOLING-LINT-ZERO-AUTHZ-REP-TOKEN-001) run `wf_e44a2f7f-c3b` warstwa `final-gate` — analiza D4 podawała 422 dla BUSINESS_RULE_VIOLATION i VALIDATION_FAILED, a ValidationError w mapperze authorization zwraca 400; krok 0 to wykrył, analiza skorygowana, kod zachowuje 400 (BDR-201 pkt 2)
