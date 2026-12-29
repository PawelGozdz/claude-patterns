---
id: DEV-plan-src-shared-config-tests-script-passwords-guard-11e4ae80
status: proposed
trigger: agent_note
category: plan
sources:
  - orchestrate
rule_ref: null
affected_file: src/shared/config/__tests__/script-passwords.guardian.spec.ts
first_seen: 2026-12-27
last_seen: 2026-12-27
occurrences: 1
projects:
  - juz-ide-api-1
---

# DEV-plan-src-shared-config-tests-script-passwords-guard-11e4ae80

## Occurrences

- 2026-12-27 juz-ide-api-1 (TS-SEC-FIRST-ADMIN-001) run `wf_506909d5-a02` warstwa `infrastructure:cli-and-scripts` — D7 usuwa nadawanie ról ze skryptów testowych, a strażnik wymaga tam AssignRoleCommand i assertRoleGranted (do zmiany w jednostce testów; scripts/lib/assert-role-granted.ts zostaje bez użycia). Drobne poprawki z analizy (BUSINESS_RULES.yaml, docs/security/rules, TECH-DEBT.md) leżą poza katalogami tej jednostki i nie zostały wykonane.
