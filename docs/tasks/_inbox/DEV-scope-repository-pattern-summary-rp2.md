---
id: DEV-scope-repository-pattern-summary-rp2
status: proposed
trigger: agent_note
category: scope
sources:
  - orchestrate
rule_ref: null
card: repository-pattern_summary
rule_id: RP2
affected_file: src/contexts/community-communication/infrastructure/events/repositories/event-creator-erasure.kysely.repository.ts
first_seen: 2026-12-16
last_seen: 2026-12-24
occurrences: 3
projects:
  - juz-ide-api-2
---

# DEV-scope-repository-pattern-summary-rp2

## Occurrences

- 2026-12-24 juz-ide-api-2 (TS-QJ-VENUE-ADDRESS-ERASURE-001) run `wf_aab868fc-626` warstwa `testing:testy` — RP2 pkt (e) wymaga wpisu adaptera w sekcji „Wyjątki” pełnego wzorca, który leży w claude-patterns, poza repo i zakresem warstwy. Nie sprawdziłem, czy wpis istnieje (zakaz czytania pełnych wzorców), więc nie zgłaszam tego jako naruszenia.
- 2026-12-24 juz-ide-api-2 (TS-QJ-VENUE-ADDRESS-ERASURE-001) run `wf_aab868fc-626` warstwa `infrastructure:adapter-migracja-wiring` — RP2 (e) wymaga też wpisu w sekcji "Wyjątki" pełnego wzorca, który leży w claude-patterns, poza zakresem warstwy. Tego wpisu nie sprawdzałem i nie liczę go jako naruszenia implementera.
- 2026-12-16 juz-ide-api-2 (TS-UB-BLOCK-SUBJECT-ERASURE-001) run `wf_14ec28d0-244` warstwa `infrastructure:events-persistence` — Wyjątek RP2 dla węższego zapisu wymaga też wpisu w sekcji „Wyjątki” repository-pattern.md, a ten plik leży w claude-patterns i wymaga zgody właściciela (analiza, linia 196). Wpisu nie liczę jako naruszenia tej warstwy; trzeba go dodać osobno.
