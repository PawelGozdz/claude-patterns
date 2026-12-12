---
id: DEV-pattern-card-either-error-pattern-fee4
status: proposed
trigger: agent_note
category: pattern_card
sources:
  - orchestrate
rule_ref: null
card: either-error-pattern
rule_id: FEE4
affected_file: lib/features/auth/domain/failures/anonymization_failure.dart
first_seen: 2026-12-08
last_seen: 2026-12-08
occurrences: 1
projects:
  - juz-ide-mobile-app-2
---

# DEV-pattern-card-either-error-pattern-fee4

## Occurrences

- 2026-12-08 juz-ide-mobile-app-2 (ACCOUNT-DELETE-REAUTH-001) run `wf_34b85625-a35` warstwa `domain:kontrakt` — FEE4 wymaga komunikatu dla użytkownika w Failure, a L7/N2 zakazuje gotowego tekstu w domain/; message jest kluczem reason.name.
