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
last_seen: 2026-12-24
occurrences: 3
projects:
  - juz-ide-mobile-app-2
  - juz-ide-mobile-app-1
---

# DEV-pattern-card-clean-architecture-pattern-fca1

## Occurrences

- 2026-12-24 juz-ide-mobile-app-1 (RATING-TAGS-001) run `wf_7ca9caee-480` warstwa `domain` — FCA1 (domena bez importów paczek) przeczy wzorcowi Freezed, który każe importować freezed_annotation w domenie
- 2026-12-23 juz-ide-mobile-app-1 (ACTOR-PROFILES-FALLBACK-001) — FCA1 przeczy wzorcowi freezed na encjach domeny
- 2026-12-13 juz-ide-mobile-app-2 (APP-HOTFIX-CONTRACT-001) run `wf_179a4a23-80b` warstwa `domain:wpis` — FCA1 dopuszcza w domenie tylko dart:core i dartz, a freezed-immutability-pattern wymaga @freezed na encjach domenowych, czyli importu freezed_annotation (istniał tu przed zmianą). Nie zgłoszone jako naruszenie.
