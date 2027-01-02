---
id: DEV-pattern-card-src-contexts-token-economy-infrastruct-f85f120e
status: expired
expired_at: 2027-01-02
trigger: agent_note
category: pattern_card
sources:
  - orchestrate
rule_ref: null
card: testing-pyramid-pattern
affected_file: src/contexts/token-economy/infrastructure/repositories/__tests__/token-wallet-stale-save.interleave.integration.spec.ts
first_seen: 2026-11-30
last_seen: 2026-11-30
occurrences: 1
projects:
  - juz-ide-api-2
---

# DEV-pattern-card-src-contexts-token-economy-infrastruct-f85f120e

## Occurrences

- 2026-11-30 juz-ide-api-2 (TS-ARCH-OUTBOX-IDEMPOTENCY-GRANT-FIX-001) run `wf_6cb6b3be-8f9` warstwa `testing` — Karty reguł nie mają wskazówek, jak wymusić przeplot zapisów repozytorium w autocommit (brak helpera transakcji w test/shared); spec L2 asercjuje tylko wiersz wersji i wyniki save, nie wiersze eventów.
