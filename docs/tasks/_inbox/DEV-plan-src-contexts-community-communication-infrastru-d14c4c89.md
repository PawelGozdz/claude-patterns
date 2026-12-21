---
id: DEV-plan-src-contexts-community-communication-infrastru-d14c4c89
status: proposed
trigger: blocked_by_prior
category: plan
sources:
  - orchestrate
rule_ref: null
affected_file: src/contexts/community-communication/infrastructure/events/repositories/mappers/__tests__/event-aggregate.mapper.spec.ts
first_seen: 2026-12-16
last_seen: 2026-12-16
occurrences: 2
projects:
  - juz-ide-api-2
---

# DEV-plan-src-contexts-community-communication-infrastru-d14c4c89

## Occurrences

- 2026-12-16 juz-ide-api-2 (TS-UB-BLOCK-SUBJECT-ERASURE-001) run `wf_14ec28d0-244` warstwa `testing:events-tests` — layers_scope jednostki testing:events-tests pomija repositories/mappers/__tests__/, a dodanie kolumny creator_erased_at łamie typecheck w event-aggregate.mapper.spec.ts, więc ta jednostka nie może go naprawić.
- 2026-12-16 juz-ide-api-2 (TS-UB-BLOCK-SUBJECT-ERASURE-001) run `wf_14ec28d0-244` warstwa `testing:events-tests` — Warstwa testów zablokowana: typecheck czerwony na spec mappera spoza zawężonego scope.dirs jednostki; infrastructure dostała GO, bo błąd odroczono do bazowego __tests__/ warstwy testowej, a nie do zakresu jednostki. Dodatkowo testy L2 nie powstały (budżet implementera). Wznowione z --overrides.
