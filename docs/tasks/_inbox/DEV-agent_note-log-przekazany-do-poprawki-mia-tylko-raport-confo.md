---
id: DEV-agent_note-log-przekazany-do-poprawki-mia-tylko-raport-confo
status: proposed
trigger: agent_note
category: infra
sources:
  - orchestrate
rule_ref: null
first_seen: 2026-12-13
last_seen: 2026-12-13
occurrences: 1
projects:
  - juz-ide-api-2
---

# DEV-agent_note-log-przekazany-do-poprawki-mia-tylko-raport-confo

## Occurrences

- 2026-12-13 juz-ide-api-2 (TS-MOD-QUEUE-BLIND-DECISIONS-001) run `wf_43737e55-e96` warstwa `application:moderator-read` — Log przekazany do poprawki miał tylko raport conformance, bez wyjścia tsc, mimo że sonda zgłaszała typecheck EXIT:2; błąd typów trzeba było czytać z logu poprzedniej próby.
