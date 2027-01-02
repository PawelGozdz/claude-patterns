---
id: DEV-pattern-card-dual-identity-pattern-summary-di2
status: expired
expired_at: 2027-01-02
trigger: agent_note
category: pattern_card
sources:
  - orchestrate
rule_ref: null
card: dual-identity-pattern_summary
rule_id: DI2
affected_file: src/app/api/auth/anonymization.controller.ts
first_seen: 2026-12-01
last_seen: 2026-12-01
occurrences: 1
projects:
  - juz-ide-api
---

# DEV-pattern-card-dual-identity-pattern-summary-di2

## Occurrences

- 2026-12-01 juz-ide-api (TS-AUTH-ANONYMIZATION-REAUTH-NOTIFY-001) run `wf_22af177a-8d4` warstwa `final-gate` — [gate] Karta dual-identity (DI1/DI2) każe przekazywać userId z kontrolera (@CurrentUserId) jako parametr konstruktora Command. Karta command-handler (CH4/N1) i reguła projektu zabraniają userId w Command: handler czyta go z RequestContextService. Kontroler anonimizacji stosuje CH4, więc DI2 przeczy drugiej karcie z tego samego przebiegu.
