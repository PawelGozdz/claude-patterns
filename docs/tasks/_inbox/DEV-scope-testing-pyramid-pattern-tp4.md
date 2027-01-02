---
id: DEV-scope-testing-pyramid-pattern-tp4
status: expired
expired_at: 2027-01-02
trigger: agent_note
category: scope
sources:
  - orchestrate
rule_ref: null
card: testing-pyramid-pattern
rule_id: TP4
affected_file: src/app/api/geographic-auth/geographic-auth-visitor.e2e.spec.ts
first_seen: 2026-11-30
last_seen: 2026-11-30
occurrences: 1
projects:
  - juz-ide-api-7
---

# DEV-scope-testing-pyramid-pattern-tp4

## Occurrences

- 2026-11-30 juz-ide-api-7 (TS-SEC-RATE-LIMIT-STORAGE-ATOMIC-001) run `wf_35ffce34-8f2` warstwa `testing:tests-headers` — Implementer nie dodał testu 429 w pliku visitor (limiter wyłączony przez skipEndpointRateLimiting, asercje rate-limit łamałyby TP4/N4); nie sprawdził, czy geographic-auth-rate-limits.e2e.spec.ts pokrywa endpoint visitor/set-city.
