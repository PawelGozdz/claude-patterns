---
id: DEV-orc-062-testing-flaga-testy
status: expired
expired_at: 2027-01-02
trigger: blocked_by_prior
category: plan
sources:
  - orchestrate
rule_ref: ORC-062
first_seen: 2026-11-30
last_seen: 2026-11-30
occurrences: 1
projects:
  - juz-ide-api-5
---

# DEV-orc-062-testing-flaga-testy

## Occurrences

- 2026-11-30 juz-ide-api-5 (TS-EVENTS-VENUE-POINT-MITIGATION-001) run `wf_8f0dee19-550` warstwa `testing:flaga-testy` — Analiza: units[] sol-testy nie obejmuje application/geo-auth/event-handlers/__tests__/user-anonymization-completed-integration.handler.spec.ts (spec dotknięty zmianą konstruktora handlera); oba spece testing mają dirs __tests__/, więc ownerLayersOf zwraca obie warstwy i odroczenie ORC-082 nie zachodzi. Obejście: --overrides layers.testing:sol-testy.scope.dirs.
