---
id: DEV-agent_note-poprawka-pominieta-kolejnosc-testow-lockout-pier
status: expired
expired_at: 2027-01-02
trigger: agent_note
category: other
sources:
  - orchestrate
rule_ref: null
first_seen: 2026-11-28
last_seen: 2026-11-28
occurrences: 1
projects:
  - juz-ide-api-7
---

# DEV-agent_note-poprawka-pominieta-kolejnosc-testow-lockout-pier

## Occurrences

- 2026-11-28 juz-ide-api-7 (TS-TEST-REDIS-OUTAGE-001) run `wf_35599688-c5b` warstwa `testing:auth-sessions-l3` — Poprawka pominięta: kolejność testów (lockout pierwszy, bo klient node-redis rejestratora nie wraca po awarii) wymagałaby decyzji; zależność opisana w nagłówku specu.
