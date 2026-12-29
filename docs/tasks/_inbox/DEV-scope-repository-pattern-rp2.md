---
id: DEV-scope-repository-pattern-rp2
status: proposed
trigger: agent_note
category: scope
sources:
  - orchestrate
rule_ref: null
card: repository-pattern
rule_id: RP2
affected_file: src/contexts/discussions/infrastructure/repositories/discussions-creator-erasure-kysely.repository.ts
first_seen: 2026-12-17
last_seen: 2026-12-24
occurrences: 2
projects:
  - juz-ide-api-1
  - juz-ide-api-2
---

# DEV-scope-repository-pattern-rp2

## Occurrences

- 2026-12-24 juz-ide-api-2 (TS-QJ-VENUE-ADDRESS-ERASURE-001) run `wf_aab868fc-626` warstwa `infrastructure:adapter-migracja-wiring` — Karta repozytorium (RP2, wyjątek węższego zapisu) wymaga wpisu w sekcji „Wyjątki” pełnego wzorca, a ten leży w claude-patterns, poza zakresem warstwy. Wpis dla JobContentErasureKyselyRepository nie został dodany.
- 2026-12-17 juz-ide-api-1 (TS-GDPR-ERASURE-DISCUSSIONS-GROUPS-001) run `wf_eb1dd545-b33` warstwa `infrastructure:discussions-infrastructure` — RP2-EXCEPTION wymaga wpisu w sekcji Wyjątki repository-pattern.md w claude-patterns, poza repo i zakresem warstwy
