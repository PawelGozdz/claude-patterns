---
id: DEV-pattern-card-dto-mapper-pattern-summary-dm1
status: proposed
trigger: agent_note
category: pattern_card
sources:
  - orchestrate
rule_ref: null
card: dto-mapper-pattern_summary
rule_id: DM1
affected_file: src/contexts/reputation/application/commands/initialize-reputation/handler.ts
first_seen: 2026-12-12
last_seen: 2026-12-12
occurrences: 1
projects:
  - juz-ide-api-6
---

# DEV-pattern-card-dto-mapper-pattern-summary-dm1

## Occurrences

- 2026-12-12 juz-ide-api-6 (TS-REP-PROFILE-INIT-001) run `wf_ecb920c9-aa0` warstwa `final-gate` — DM1 wymaga mappera wołanego z „jedynego Result.ok(...)” handlera. Po poprawce, zgodnej z zaleceniem rundy 1, handler z wczesnym, idempotentnym wyjściem sukcesu (SKIPPED_ACCOUNT_ERASED) ma dwa Result.ok, oba przez ten sam mapper. Przypadek awarii DM1 (rozjazd literałów DTO) jest zamknięty, ale karta nie rozstrzyga, czy wczesne wyjście sukcesu trzeba scalić w jedno Result.ok. Przyjąłem, że nie trzeba.
