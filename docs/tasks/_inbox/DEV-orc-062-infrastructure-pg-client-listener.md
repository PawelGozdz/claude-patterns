---
id: DEV-orc-062-infrastructure-pg-client-listener
status: expired
expired_at: 2027-01-02
trigger: blocked_by_prior
category: plan
sources:
  - orchestrate
rule_ref: ORC-062
first_seen: 2026-11-29
last_seen: 2026-11-29
occurrences: 1
projects:
  - juz-ide
---

# DEV-orc-062-infrastructure-pg-client-listener

## Occurrences

- 2026-11-29 juz-ide (TS-INFRA-PG-CLIENT-ERROR-LISTENER-001) run `wf_631a5515-dad` warstwa `infrastructure:pg-client-listener` — Typecheck czerwony na HEAD poza zakresem warstwy: database.types.ts(831) TS2430, level_code Generated<string|null> vs generated.ts po regeneracji (b2fc93195); nie z tego taska, warstwa nie może być zielona bez poprawki poza dirs
