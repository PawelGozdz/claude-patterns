---
id: DEV-infra-tools-conformance-check-mjs
status: proposed
trigger: agent_note
category: infra
sources:
  - orchestrate
rule_ref: null
affected_file: tools/conformance/check.mjs
first_seen: 2026-12-13
last_seen: 2026-12-13
occurrences: 1
projects:
  - juz-ide-api-2
---

# DEV-infra-tools-conformance-check-mjs

## Occurrences

- 2026-12-13 juz-ide-api-2 (TS-MOD-QUEUE-BLIND-DECISIONS-001) run `wf_43737e55-e96` warstwa `application:moderator-read` — Sonda zgłosiła conformance EXIT:2 przy pełnym raporcie z 0 naruszeń; check.mjs po wydrukowaniu raportu zwraca tylko 0 albo 1, więc kod wyjścia pochodzi prawdopodobnie ze skryptu sondy.
