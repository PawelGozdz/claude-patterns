---
id: DEV-scope-error-mapper-error-mapper-new-class-same-change
status: proposed
trigger: agent_note
category: scope
sources:
  - orchestrate
rule_ref: null
card: error-mapper
rule_id: error-mapper-new-class-same-change
affected_file: src/contexts/auth/infrastructure/mappers
first_seen: 2026-12-03
last_seen: 2026-12-03
occurrences: 1
projects:
  - juz-ide-api-6
---

# DEV-scope-error-mapper-error-mapper-new-class-same-change

## Occurrences

- 2026-12-03 juz-ide-api-6 (TS-SEC-100-B) run `wf_bfdfe84d-b60` warstwa `infrastructure:erasure-repository` — Nowa klasa błędu wymaga wpisu w mapperze auth i guardianie w tej samej zmianie, ale mapper leży poza zakresem jednostek analizy.
