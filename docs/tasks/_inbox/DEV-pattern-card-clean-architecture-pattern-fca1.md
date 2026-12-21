---
id: DEV-pattern-card-clean-architecture-pattern-fca1
status: proposed
trigger: agent_note
category: pattern_card
sources:
  - orchestrate
rule_ref: null
card: clean-architecture-pattern
rule_id: FCA1
affected_file: lib/shared/domain/entities/token_transaction.dart
first_seen: 2026-12-13
last_seen: 2026-12-13
occurrences: 1
projects:
  - juz-ide-mobile-app-2
---

# DEV-pattern-card-clean-architecture-pattern-fca1

## Occurrences

- 2026-12-13 juz-ide-mobile-app-2 (APP-HOTFIX-CONTRACT-001) run `wf_179a4a23-80b` warstwa `domain:wpis` — FCA1 dopuszcza w domenie tylko dart:core i dartz, a freezed-immutability-pattern wymaga @freezed na encjach domenowych, czyli importu freezed_annotation (istniał tu przed zmianą). Nie zgłoszone jako naruszenie.
