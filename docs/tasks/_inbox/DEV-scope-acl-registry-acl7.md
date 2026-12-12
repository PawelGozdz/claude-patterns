---
id: DEV-scope-acl-registry-acl7
status: proposed
trigger: agent_note
category: scope
sources:
  - orchestrate
rule_ref: null
card: acl-registry
rule_id: ACL7
affected_file: src/contexts/auth/infrastructure/mappers/auth-error.mapper.ts
first_seen: 2026-12-12
last_seen: 2026-12-12
occurrences: 1
projects:
  - juz-ide-api-6
---

# DEV-scope-acl-registry-acl7

## Occurrences

- 2026-12-12 juz-ide-api-6 (TS-REP-PROFILE-INIT-001) run `wf_932c2750-66e` warstwa `infrastructure:infra-auth-candidates` — Poprawka wymagała zmian w `auth-error.mapper.ts` i guardianie pokrycia mappera (`infrastructure/mappers/`). Zawężenie layers_scope wymienia tylko `infrastructure/acl/` i `BUSINESS_RULES.yaml`, więc te pliki formalnie leżą poza nim. Zmieniłem je, bo lista naruszeń wprost wymaga rejestracji w mapperze i wpisu w guardianie w tym samym diffie.
