---
id: DEV-orc-062-testing-e2e
status: proposed
trigger: blocked_by_prior
category: other
sources:
  - orchestrate
rule_ref: ORC-062
first_seen: 2026-12-13
last_seen: 2026-12-13
occurrences: 1
projects:
  - juz-ide-api-7
---

# DEV-orc-062-testing-e2e

## Occurrences

- 2026-12-13 juz-ide-api-7 (TS-SEC-ADMIN-ROUTES-AUDIT-001) run `wf_5089aa13-677` warstwa `testing:e2e` — Błąd typów w specu L1 napisanym w jednostce audit wyszedł dopiero na sondzie testing:e2e, która nie obejmuje tego katalogu; jednostki infrastructure i testing nie pokrywały plików towarzyszących poza własnymi dirs
