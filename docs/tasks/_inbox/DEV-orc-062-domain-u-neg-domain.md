---
id: DEV-orc-062-domain-u-neg-domain
status: proposed
trigger: agent_note
category: plan
sources:
  - orchestrate
rule_ref: ORC-062
affected_file: src/shared/domain/errors/error-codes.ts
first_seen: 2026-12-10
last_seen: 2026-12-10
occurrences: 1
projects:
  - juz-ide-api-3
---

# DEV-orc-062-domain-u-neg-domain

## Occurrences

- 2026-12-10 juz-ide-api-3 (TS-API-MOBILE-CONTRACT-DECISIONS-001) run `wf_8e475542-c30` warstwa `domain:u-neg-domain` — Analiza: nowy błąd domenowy wymaga członka LocalHeroErrorCode w src/shared/domain/errors/error-codes.ts, a żadna jednostka nie miała tego pliku w dirs; pierwszy przebieg BLOCKED_BY_PRIOR, obejście przez --overrides scope.dirs
