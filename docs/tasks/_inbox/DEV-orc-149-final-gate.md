---
id: DEV-orc-149-final-gate
status: proposed
trigger: no_go
category: infra
sources:
  - orchestrate
rule_ref: ORC-149
first_seen: 2026-12-15
last_seen: 2026-12-15
occurrences: 1
projects:
  - framework-polityczny-fp011
---

# DEV-orc-149-final-gate

## Occurrences

- 2026-12-15 framework-polityczny-fp011 (FP-011b) run `wf_73785cc8-5d4` warstwa `final-gate` — scoped-tests pomija pliki testów jednostkowych w packages/core ("bez skryptu w package.json (unit)") mimo .claude/test-guard.json allowUnit:true; sonda tests=skipped w obu warstwach i bramce końcowej, testy L1 uruchomiono ręcznie (pnpm test <pliki>, 108/108)
