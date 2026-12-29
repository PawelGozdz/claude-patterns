---
id: DEV-orc-062-testing-tests
status: proposed
trigger: blocked_by_prior
category: other
sources:
  - orchestrate
rule_ref: ORC-062
first_seen: 2026-12-16
last_seen: 2026-12-25
occurrences: 3
projects:
  - juz-ide-api-1
  - juz-ide-api-5
---

# DEV-orc-062-testing-tests

## Occurrences

- 2026-12-25 juz-ide-api-5 (TS-LEGAL-ACCEPTANCE-ONCE-001) run `wf_6c2f1bff-a42` warstwa `testing:tests` — Jednostka testów nie obejmowała mocka portu w src/shared/domain/specifications/__tests__, a nowa metoda portu zapaliła typecheck
- 2026-12-23 juz-ide-api-5 (TS-SO-SEARCH-RADIUS-VALUES-001) run `wf_f81afc91-8af` warstwa `testing:tests` — Jawna lista plików testów (layers_scope) pominęła spec e2e używający stałej usuniętej w tym zadaniu; typecheck czerwony, warstwa testów nie mogła go poprawić
- 2026-12-16 juz-ide-api-1 (TS-API-MOBILE-CONTRACT-AUDIT-001) run `wf_ab5e9c6c-b15` warstwa `testing:tests` — Katalogi jednostki testowej z analizy pomijają spec kontraktu kolejki (trustScore:50), który zmiana D7 psuje w typecheck; warstwa testowa nie mogła go naprawić
