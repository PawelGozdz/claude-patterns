---
id: DEV-orc-149-core-core-legal-text
status: proposed
trigger: agent_note
category: infra
sources:
  - orchestrate
rule_ref: ORC-149
affected_file: packages/core/src/legal-text/parse-units.test.ts
first_seen: 2026-12-13
last_seen: 2026-12-13
occurrences: 1
projects:
  - framework-polityczny-fp011
---

# DEV-orc-149-core-core-legal-text

## Occurrences

- 2026-12-13 framework-polityczny-fp011 (FP-011a) warstwa `core:core-legal-text` — Testy L1 rdzenia (packages/core, vitest bez L2) nie mają dozwolonej drogi uruchomienia w orchestrate: hook block-unscoped-tests blokuje bezpośredni vitest, a scoped-tests pomija testy jednostkowe bez .claude/test-guard.json allowUnit; sonda daje tests=skipped, bramka końcowa przyjmuje lukę.
