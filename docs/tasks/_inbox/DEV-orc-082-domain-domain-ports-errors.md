---
id: DEV-orc-082-domain-domain-ports-errors
status: expired
expired_at: 2027-01-02
trigger: blocked_by_prior
category: infra
sources:
  - orchestrate
rule_ref: ORC-082
first_seen: 2026-11-29
last_seen: 2026-11-29
occurrences: 1
projects:
  - juz-ide-api-3
---

# DEV-orc-082-domain-domain-ports-errors

## Occurrences

- 2026-11-29 juz-ide-api-3 (TS-SEC-FAIL-CLOSED-INFRA-5XX-001) run `wf_e9caa728-129` warstwa `domain:domain-ports-errors` — BLOCKED_BY_PRIOR: typecheck czerwony; 1 z 35 błędów (database.types.ts, czerwień z bazy, brak właściciela w warstwach) wyłącza odroczenie ORC-082 dla całej warstwy mimo że pozostałe 34 należą do późniejszych warstw
