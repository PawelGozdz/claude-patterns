---
id: DEV-orc-062-data-retry-core
status: proposed
trigger: halt
category: infra
sources:
  - orchestrate
rule_ref: ORC-062
first_seen: 2026-12-10
last_seen: 2026-12-10
occurrences: 1
projects:
  - juz-ide-mobile-app-2
---

# DEV-orc-062-data-retry-core

## Occurrences

- 2026-12-10 juz-ide-mobile-app-2 (RETRY-INTERCEPTOR-UNSAFE-POST-409-001) run `wf_bbaf4e48-471` warstwa `data:retry-core` — BLOCKED_BY_PRIOR: nieaktualne pliki generowane (build_runner po merge 92c8e8d5) i pełny flutter analyze z 2197 infos zawsze exit 1; obejście: build_runner + --overrides z zawężonymi checks
