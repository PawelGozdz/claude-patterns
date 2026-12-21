---
id: DEV-agent_note-checks-tests-skipped-testy-wyjete-z-sond-przez-ov
status: proposed
trigger: agent_note
category: config
sources:
  - orchestrate
rule_ref: null
first_seen: 2026-12-16
last_seen: 2026-12-16
occurrences: 1
projects:
  - juz-ide-api-3
---

# DEV-agent_note-checks-tests-skipped-testy-wyjete-z-sond-przez-ov

## Occurrences

- 2026-12-16 juz-ide-api-3 (TS-AUTH-DB-ERROR-NOT-FOUND-001) run `wf_9343a1f6-e9a` warstwa `testing:testing-auth-reads` — checks.tests=skipped (testy wyjete z sond przez overrides, zasada wlasciciela), a prompt weryfikatora twierdzi, ze testy juz wykonano i zakazuje ich uruchomienia, mimo ze rola warstwy testing kaze je uruchomic.
