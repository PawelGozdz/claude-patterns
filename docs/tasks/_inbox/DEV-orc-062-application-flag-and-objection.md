---
id: DEV-orc-062-application-flag-and-objection
status: proposed
trigger: blocked_by_prior
category: other
sources:
  - orchestrate
rule_ref: ORC-062
first_seen: 2026-12-27
last_seen: 2026-12-27
occurrences: 1
projects:
  - juz-ide-api-7
---

# DEV-orc-062-application-flag-and-objection

## Occurrences

- 2026-12-27 juz-ide-api-7 (TS-BETA-SIGNALS-001) run `wf_7bc04b7e-d55` warstwa `application:flag-and-objection` — Warstwa application deklaruje flagę, a config/flags.*.json i generowane typy kluczy leżą w jednostce infrastructure; typecheck czerwony w zakresie warstwy. Obejście: osobny agent dodał flagę przed wznowieniem.
