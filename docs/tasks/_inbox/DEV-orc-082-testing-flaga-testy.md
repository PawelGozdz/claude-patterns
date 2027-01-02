---
id: DEV-orc-082-testing-flaga-testy
status: expired
expired_at: 2027-01-02
trigger: blocked_by_prior
category: infra
sources:
  - orchestrate
rule_ref: ORC-082
first_seen: 2026-11-30
last_seen: 2026-11-30
occurrences: 1
projects:
  - juz-ide-api-5
---

# DEV-orc-082-testing-flaga-testy

## Occurrences

- 2026-11-30 juz-ide-api-5 (TS-EVENTS-VENUE-POINT-MITIGATION-001) run `wf_8f0dee19-550` warstwa `testing:flaga-testy` — Sonda (Haiku) nie zwróciła tsErrors ani linii błędów kompilatora przy czerwonym typecheck, więc odroczenie ORC-082 niemożliwe; obejście --overrides layers.testing:flaga-testy.checks bez typecheck.
