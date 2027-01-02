---
id: DEV-orc-139-testing-session-audit-tests
status: expired
expired_at: 2027-01-02
trigger: agent_note
category: infra
sources:
  - orchestrate
rule_ref: ORC-139
first_seen: 2026-11-28
last_seen: 2026-11-28
occurrences: 1
projects:
  - juz-ide-api-8
---

# DEV-orc-139-testing-session-audit-tests

## Occurrences

- 2026-11-28 juz-ide-api-8 (TS-SEC-SESSION-LOGOUT-AUDIT-001) run `wf_f5ffc7bc-670` warstwa `testing:session-audit-tests` — Sonda tree-post (haiku) zwróciła pusty tree_hash: polecenie przepisane z niezbalansowanym nawiasem (syntax error near unexpected token ')'). tree-pre z tym samym poleceniem przeszła. Przy GO brak hasha po weryfikacji osłabiłby wiązanie ORC-139.
