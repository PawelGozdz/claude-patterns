---
id: DEV-agent_note-safe-error-propagation-pattern-summary-sep1-raw
status: expired
expired_at: 2026-12-28
trigger: agent_note
category: pattern_card
sources:
  - orchestrate
rule_ref: null
first_seen: 2026-11-21
last_seen: 2026-11-21
occurrences: 1
projects:
  - juz-ide-api-4
---

# DEV-agent_note-safe-error-propagation-pattern-summary-sep1-raw

## Occurrences

- 2026-11-21 juz-ide-api-4 (TS-TOOLING-LINT-ZERO-AUTH-PRICING-001) run `wf_ed929a59-314` warstwa `final-gate` — safe-error-propagation-pattern_summary SEP1 ('raw error goes only to cause') nie mówi, jak dołączyć cause: wymóg niewyliczalności jest tylko w docstringu src/shared/domain/errors/define-non-enumerable-cause.ts, a 22 klasy błędów auth nadal używają parameter property; karta nie rozstrzyga nowych miejsc D1 (luka: dopisać regułę SEP o enumerowalności cause)
