---
id: DEV-orc-062-testing-u2-tests
status: expired
expired_at: 2027-01-02
trigger: blocked_by_prior
category: plan
sources:
  - orchestrate
rule_ref: ORC-062
affected_file: tools/lint-ddd/compare/join-shadow-verifier.mjs
first_seen: 2026-11-29
last_seen: 2026-11-29
occurrences: 1
projects:
  - juz-ide-api-4
---

# DEV-orc-062-testing-u2-tests

## Occurrences

- 2026-11-29 juz-ide-api-4 (TS-TOOLING-CONTROLLER-SECURITY-RULES-001) run `wf_d3da406e-e46` warstwa `testing:u2-tests` — D7 analizy blednie zaklada, ze rejestracja w project-rules.mjs wystarczy dla lint-coverage.test.mjs; test wymaga wpisu 3 regul juz/* w LINT_COVERAGE albo LINT_COVERAGE_UNMAPPED w tools/lint-ddd/compare/join-shadow-verifier.mjs, pliku poza zakresem jednostek (wlasnosc TS-TOOLING-006)
