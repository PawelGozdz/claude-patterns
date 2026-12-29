---
id: DEV-orc-062-domain-domain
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
  - juz-ide-api-3
---

# DEV-orc-062-domain-domain

## Occurrences

- 2026-12-27 juz-ide-api-3 (TS-QJ-ADDRESS-DISCLOSURE-CONFIRM-001) run `wf_fa7632bb-fe2` warstwa `domain:domain` — typecheck czerwony, bo node_modules miały starszą wersję zależności niż package.json/lockfile po merge; prepare tego nie wykrywa przed startem
