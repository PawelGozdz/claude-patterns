---
id: DEV-scope-scripts-disable-test-regions-ts
status: proposed
trigger: agent_note
category: scope
sources:
  - orchestrate
rule_ref: null
affected_file: scripts/disable-test-regions.ts
first_seen: 2026-12-27
last_seen: 2026-12-27
occurrences: 1
projects:
  - juz-ide-api-2
---

# DEV-scope-scripts-disable-test-regions-ts

## Occurrences

- 2026-12-27 juz-ide-api-2 (TS-GEO-REGION-GATE-REGISTER-RESIDENCE-001) run `wf_ec80e6c1-039` warstwa `final-gate` — scripts/disable-test-regions.ts:48 nadal ma domyślne kody 2612011, 261201, 2612 i 26, więc nie wyłączy regionu 2611011, który po tej zmianie domyślnie włącza enable-test-regions.ts. Plik jest poza listą zmian i D1, dlatego go nie ruszałem.
