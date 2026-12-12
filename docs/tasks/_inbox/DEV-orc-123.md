---
id: DEV-orc-123
status: proposed
trigger: no_go
category: scope
sources:
  - orchestrate
rule_ref: ORC-123
affected_file: apps/api/src/contexts/authorization/infrastructure/repositories/authorization-repositories.integration.spec.ts
first_seen: 2026-12-06
last_seen: 2026-12-06
occurrences: 1
projects:
  - marketing-hub
---

# DEV-orc-123

## Occurrences

- 2026-12-06 marketing-hub (TS-MH-039) run `wf_772c0208-d30` — Bramka końcowa TS-MH-039 NO_GO machine: unverified_scope (Playwright poza sondą) i tests=fail z authorization-repositories.integration.spec.ts (plik spoza taska, brak fixture'a env HMAC, patrz env.schema.ts:721). Hash drzewa nieaktualny przez równoległą pracę TS-MH-040 w tym samym drzewie.
