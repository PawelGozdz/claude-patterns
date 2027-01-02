---
id: DEV-orc-062-infrastructure-u1-rules
status: expired
expired_at: 2027-01-02
trigger: blocked_by_prior
category: infra
sources:
  - orchestrate
rule_ref: ORC-062
first_seen: 2026-11-29
last_seen: 2026-11-29
occurrences: 1
projects:
  - juz-ide-api-4
---

# DEV-orc-062-infrastructure-u1-rules

## Occurrences

- 2026-11-29 juz-ide-api-4 (TS-TOOLING-CONTROLLER-SECURITY-RULES-001) run `wf_0995ce84-568` warstwa `infrastructure:u1-rules` — typecheck czerwony na czystym HEAD (database.types.ts level_code TS2430, kolizja commitów 57825bb27 i b2fc93195), poza zakresem taska; implementer slusznie zglosil brak zmian w zakresie
