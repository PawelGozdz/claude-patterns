---
id: DEV-orc-062-infrastructure-config
status: proposed
trigger: blocked_by_prior
category: plan
sources:
  - orchestrate
rule_ref: ORC-062
affected_file: src/shared/config/environments/test.config.ts
first_seen: 2026-12-27
last_seen: 2026-12-27
occurrences: 1
projects:
  - juz-ide-api-1
---

# DEV-orc-062-infrastructure-config

## Occurrences

- 2026-12-27 juz-ide-api-1 (TS-SEC-ENCRYPTION-KEY-001) run `wf_78b6dd37-036` warstwa `infrastructure:config` — Wymagane pole konfiguracji psuje typecheck environments/*.config.ts (Partial<Config>), których analiza nie przypisała do żadnej jednostki; dodatkowo brak pnpm install po podbiciu zależności
