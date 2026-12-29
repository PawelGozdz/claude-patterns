---
id: DEV-orc-082-application-pin-query
status: expired
expired_at: 2026-12-28
trigger: blocked_by_prior
category: other
sources:
  - orchestrate
rule_ref: ORC-082
first_seen: 2026-11-27
last_seen: 2026-11-27
occurrences: 1
projects:
  - juz-ide-api-1
---

# DEV-orc-082-application-pin-query

## Occurrences

- 2026-11-27 juz-ide-api-1 (TS-EVENTS-VENUE-MAP-PIN-001) run `wf_72da17b7-869` warstwa `application:pin-query` — Sonda warstwy przypisała EXIT:2 typechecka (TS2420, brak implementacji portu w późniejszej warstwie infrastructure:pin-repo) do conformance i zapisała typecheck jako pass; BLOCKED_BY_PRIOR cause=machine. Obejście: --overrides layers.application:pin-query.checks bez typechecka.
