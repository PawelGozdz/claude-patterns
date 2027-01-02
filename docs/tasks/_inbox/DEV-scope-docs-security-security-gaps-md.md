---
id: DEV-scope-docs-security-security-gaps-md
status: proposed
trigger: agent_note
category: scope
sources:
  - orchestrate
rule_ref: null
affected_file: docs/security/security-gaps.md
first_seen: 2026-12-25
last_seen: 2026-12-31
occurrences: 2
projects:
  - juz-ide-api-3
  - juz-ide-api-2
---

# DEV-scope-docs-security-security-gaps-md

## Occurrences

- 2026-12-31 juz-ide-api-2 (TS-AUTH-DEACTIVATED-SSE-STREAM-001) run `wf_fe1f5455-9a7` warstwa `infrastructure:feed-stream` — Widok docs/security/security-gaps.md (poza zakresem jednostki) nadal linkuje do usuniętej luki strumienia; wymaga przegenerowania.
- 2026-12-25 juz-ide-api-3 (TS-UB-COMMENT-WRITE-GATE-001) run `wf_81721235-c52` warstwa `testing:tests-providers-and-docs` — Widok security-gaps.md poza layers_scope, po usunięciu pliku luki nadal go linkuje.
