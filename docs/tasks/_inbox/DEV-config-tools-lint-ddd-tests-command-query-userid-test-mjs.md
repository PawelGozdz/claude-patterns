---
id: DEV-config-tools-lint-ddd-tests-command-query-userid-test-mjs
status: proposed
trigger: agent_note
category: config
sources:
  - orchestrate
rule_ref: null
affected_file: tools/lint-ddd/tests/command-query-userid.test.mjs
first_seen: 2026-12-22
last_seen: 2026-12-22
occurrences: 1
projects:
  - juz-ide-api-6
---

# DEV-config-tools-lint-ddd-tests-command-query-userid-test-mjs

## Occurrences

- 2026-12-22 juz-ide-api-6 (TS-SEC-PENTEST-5XX-SIBLINGS-001) run `wf_eb7809d4-bb0` — Bramka końcowa nie ma w checks pnpm lint:ddd:test, więc usunięcie klasy Command zostawiło nieaktualny wpis w ratchecie, którego nie pokazał żaden check.
