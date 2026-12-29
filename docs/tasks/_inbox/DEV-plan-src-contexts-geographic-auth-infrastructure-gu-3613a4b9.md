---
id: DEV-plan-src-contexts-geographic-auth-infrastructure-gu-3613a4b9
status: proposed
trigger: agent_note
category: plan
sources:
  - orchestrate
rule_ref: null
affected_file: src/contexts/geographic-auth/infrastructure/guards/geographic-access.guard.ts
first_seen: 2026-12-27
last_seen: 2026-12-27
occurrences: 1
projects:
  - juz-ide-api-2
---

# DEV-plan-src-contexts-geographic-auth-infrastructure-gu-3613a4b9

## Occurrences

- 2026-12-27 juz-ide-api-2 (TS-GEO-REGION-GATE-REGISTER-RESIDENCE-001) run `wf_ec80e6c1-039` warstwa `domain:domain-error` — Zmiana sygnatury błędu w jednostce domain-error wymaga poprawki wywołania w geographic-access.guard.ts, który należy do jednostki routes-and-data, więc typecheck po samej warstwie domeny będzie czerwony.
