---
id: DEV-orc-062-testing-version-tests
status: proposed
trigger: blocked_by_prior
category: other
sources:
  - orchestrate
rule_ref: ORC-062
first_seen: 2026-12-27
last_seen: 2026-12-27
occurrences: 2
projects:
  - juz-ide-api-8
affected_file: scripts/ci-lint-ddd-config.helpers.ts
---

# DEV-orc-062-testing-version-tests

## Occurrences

- 2026-12-27 juz-ide-api-8 (TS-INFRA-NODE-26-001) run `wf_eb67564a-412` warstwa `testing:version-tests` — Zakres D6 nie obejmował helpers.ts, a tylko tam można podpiąć wyjątek na env.NPM_TOKEN.
- 2026-12-27 juz-ide-api-8 (TS-INFRA-NODE-26-001) run `wf_78079ca1-d77` warstwa `testing:version-tests` — Dwa błędy typechecku wywołane podbiciem @types/node leżały w plikach testowych spoza dirs jednostki; sonda i implementer uznali je za niezwiązane ze zmianą. Drugi powód: strażnik ci.yml czerwony sprzed zadania (NPM_TOKEN poza listą dozwolonych wyrażeń).
