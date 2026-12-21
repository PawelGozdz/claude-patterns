---
id: DEV-blocked_by_prior-jednostka-infra-jobs-uzywa-kolumny-ktorej-migracj
status: proposed
trigger: blocked_by_prior
category: other
sources:
  - orchestrate
rule_ref: null
first_seen: 2026-12-13
last_seen: 2026-12-13
occurrences: 1
projects:
  - juz-ide-api-6
---

# DEV-blocked_by_prior-jednostka-infra-jobs-uzywa-kolumny-ktorej-migracj

## Occurrences

- 2026-12-13 juz-ide-api-6 (TS-REP-TAGS-002) run `wf_06c3c1ad-84b` warstwa `infrastructure:infra-jobs` — Jednostka infra-jobs używa kolumny, której migrację tworzy dopiero późniejsza jednostka infra-tags; typecheck czerwony we własnych plikach, więc ORC-082 go nie odracza.
