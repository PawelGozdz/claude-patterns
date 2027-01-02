---
id: DEV-pattern-card-repository-pattern-summary-rp12
status: expired
expired_at: 2027-01-02
trigger: agent_note
category: pattern_card
sources:
  - orchestrate
rule_ref: null
card: repository-pattern_summary
rule_id: RP12
first_seen: 2026-11-30
last_seen: 2026-11-30
occurrences: 1
projects:
  - juz-ide-api
---

# DEV-pattern-card-repository-pattern-summary-rp12

## Occurrences

- 2026-11-30 juz-ide-api (TS-GEO-ADDRESS-ATTEMPTS-LIMIT-001) run `wf_75b820bb-256` warstwa `infrastructure:limiter` — Karta nie rozstrzyga, czy RP12/N7 obejmuje adapter licznika Redis (rate limiter) wstrzykujący surowy klient poza infrastructure/repositories/; przyjęto adapter za portem IAddressAttemptCounter bez RP12-EXCEPTION.
