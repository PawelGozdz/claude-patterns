---
id: DEV-orc-026-testing-gate-core
status: proposed
trigger: halt
category: infra
sources:
  - orchestrate
rule_ref: ORC-026
first_seen: 2026-12-05
last_seen: 2026-12-05
occurrences: 1
projects:
  - juz-ide-api
---

# DEV-orc-026-testing-gate-core

## Occurrences

- 2026-12-05 juz-ide-api (TS-TEST-LOAD-023) run `wf_f2e3f212-87e` warstwa `testing:gate-core` — Worktree bez symlinków .claude/agents/* (gitignored): agentType 'test-implementer' not found; po odtworzeniu symlinków wznowienie w tej samej sesji dalej nie widzi agenta (rejestr agentów ładowany przy starcie sesji)
