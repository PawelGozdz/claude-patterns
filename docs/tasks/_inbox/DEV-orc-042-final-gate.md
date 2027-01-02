---
id: DEV-orc-042-final-gate
status: expired
expired_at: 2027-01-02
trigger: agent_note
category: scope
sources:
  - orchestrate
rule_ref: ORC-042
first_seen: 2026-11-28
last_seen: 2026-11-28
occurrences: 1
projects:
  - juz-ide-api-8
---

# DEV-orc-042-final-gate

## Occurrences

- 2026-11-28 juz-ide-api-8 (TS-SEC-SESSION-LOGOUT-AUDIT-001) run `wf_f5ffc7bc-670` warstwa `final-gate` — Bramka końcowa: session-management.service.ts:411 i :756 logują numer sesji (BDR-173), dług sprzed przebiegu poza zakresem D5; nie poprawiany, odnotowany.
