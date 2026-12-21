---
id: DEV-orc-141-application
status: proposed
trigger: halt
category: other
sources:
  - orchestrate
rule_ref: ORC-141
first_seen: 2026-12-13
last_seen: 2026-12-13
occurrences: 1
projects:
  - juz-ide-api-4
---

# DEV-orc-141-application

## Occurrences

- 2026-12-13 juz-ide-api-4 (TS-AUTH-REFRESH-DB-ERROR-001) run `wf_7a79061b-748` warstwa `application` — Trzy kolejne werdykty GO z pustymi violations; BEHAVIOR_NET przeniósł uwagi czysto o komentarzach i treści logu (słowa rollback, Result.fail) do violations i warstwa skończyła ESCALATE cause=code. Obejście: overrides autoFixMinor=false + resume.
