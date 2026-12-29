---
id: DEV-scope-src-contexts-neighborhood-economy-domain-quic-092fc4cf
status: proposed
trigger: agent_note
category: scope
sources:
  - orchestrate
rule_ref: null
affected_file: src/contexts/neighborhood-economy/domain/quick-jobs/aggregates/job-request.aggregate.ts
first_seen: 2026-12-24
last_seen: 2026-12-24
occurrences: 1
projects:
  - juz-ide-api-2
---

# DEV-scope-src-contexts-neighborhood-economy-domain-quic-092fc4cf

## Occurrences

- 2026-12-24 juz-ide-api-2 (TS-QJ-VENUE-ADDRESS-ERASURE-001) run `wf_aab868fc-626` warstwa `final-gate` — Surowy powód anulowania i wycofania trafia do businessData.reason zdarzeń JobCancelled i JobOfferWithdrawn, zapisywanych w domain_events, więc jego kopia może przeżyć anonimizację. Decyzja D5 obejmuje tylko kolumny job_requests i job_offers, dlatego zostawiam to bez poprawki.
