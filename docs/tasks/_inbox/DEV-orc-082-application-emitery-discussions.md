---
id: DEV-orc-082-application-emitery-discussions
status: expired
expired_at: 2027-01-02
trigger: blocked_by_prior
category: infra
sources:
  - orchestrate
rule_ref: ORC-082
first_seen: 2026-12-02
last_seen: 2026-12-02
occurrences: 1
projects:
  - juz-ide-api-1
---

# DEV-orc-082-application-emitery-discussions

## Occurrences

- 2026-12-02 juz-ide-api-1 (TS-NOTIFY-BETA-TYPES-001) run `wf_1fe287bc-3b2` warstwa `application:emitery-discussions` — Sonda warstwy wpisała do tsErrors parafrazę zamiast linii dosłownych; typecheckErrorPaths nie sięgnął do tail, total=1 bez ścieżki, odroczenie ORC-082 nie zadziałało i warstwa skończyła BLOCKED_BY_PRIOR mimo 6 błędów wyłącznie w późniejszych warstwach.
