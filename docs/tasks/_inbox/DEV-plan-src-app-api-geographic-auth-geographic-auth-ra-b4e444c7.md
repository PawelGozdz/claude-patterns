---
id: DEV-plan-src-app-api-geographic-auth-geographic-auth-ra-b4e444c7
status: expired
expired_at: 2027-01-02
trigger: agent_note
category: plan
sources:
  - orchestrate
rule_ref: null
affected_file: src/app/api/geographic-auth/geographic-auth.rate-limits.ts
first_seen: 2026-11-30
last_seen: 2026-11-30
occurrences: 1
projects:
  - juz-ide-api
---

# DEV-plan-src-app-api-geographic-auth-geographic-auth-ra-b4e444c7

## Occurrences

- 2026-11-30 juz-ide-api (TS-GEO-ADDRESS-ATTEMPTS-LIMIT-001) run `wf_db21b2cb-1ef` warstwa `infrastructure:limiter` — D15 każe zostawić confirmResidenceAddress z 10/h w @RateLimit, ale @RateLimit liczy każde żądanie (także błędy użytkownika), co podważa D1/D6; implementer dał 60/min anty-flood, a 10/h egzekwuje nowy limiter. BDR-251 nie rozstrzyga, co liczy limit potwierdzenia (przyjęto sukces + odrzucenie GPS).
