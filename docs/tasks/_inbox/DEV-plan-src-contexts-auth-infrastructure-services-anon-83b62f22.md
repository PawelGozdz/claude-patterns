---
id: DEV-plan-src-contexts-auth-infrastructure-services-anon-83b62f22
status: expired
expired_at: 2027-01-02
trigger: agent_note
category: plan
sources:
  - orchestrate
rule_ref: null
affected_file: src/contexts/auth/infrastructure/services/anonymization-reauth.redis-keys.ts
first_seen: 2026-12-01
last_seen: 2026-12-01
occurrences: 1
projects:
  - juz-ide-api
---

# DEV-plan-src-contexts-auth-infrastructure-services-anon-83b62f22

## Occurrences

- 2026-12-01 juz-ide-api (TS-AUTH-ANONYMIZATION-REAUTH-NOTIFY-001) run `wf_22af177a-8d4` warstwa `application` — [implementer] Zakres warstwy wymieniał src/contexts/auth/application/commands/anonymization-reauth.redis-keys.ts, ale plik leży w src/contexts/auth/infrastructure/services/anonymization-reauth.redis-keys.ts, obok adaptera, który jedyny go używa. Port w application go nie importuje, więc application go nie potrzebuje. Plik jest poza zakresem tej warstwy i go nie ruszałem.
