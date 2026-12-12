---
id: DEV-pattern-card-domain-service-pattern-summary-ds1
status: proposed
trigger: agent_note
category: pattern_card
sources:
  - orchestrate
rule_ref: null
card: domain-service-pattern_summary
rule_id: DS1
first_seen: 2026-12-05
last_seen: 2026-12-05
occurrences: 1
projects:
  - marketing-hub
---

# DEV-pattern-card-domain-service-pattern-summary-ds1

## Occurrences

- 2026-12-05 marketing-hub (TS-MH-040) run `wf_2624325e-a50` warstwa `domain:adv-domain` — Reguła domain-service.md każe dawać @Injectable() i PolicyBuilder.must(), ale PolicyBuilder.check() jest asynchroniczne, a serwis domenowy ma być synchroniczny. Repo ma serwisy bez @Injectable() i polityki na CompositeSpecification; karta tego nie rozstrzyga.
