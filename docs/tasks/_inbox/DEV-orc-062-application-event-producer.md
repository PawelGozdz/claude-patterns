---
id: DEV-orc-062-application-event-producer
status: proposed
trigger: blocked_by_prior
category: plan
sources:
  - orchestrate
rule_ref: ORC-062
affected_file: src/contexts/community-communication/domain/user-projections/repositories/user-read-model.repository.ts
first_seen: 2026-12-03
last_seen: 2026-12-03
occurrences: 1
projects:
  - juz-ide-api-6
---

# DEV-orc-062-application-event-producer

## Occurrences

- 2026-12-03 juz-ide-api-6 (TS-MAP-MARKER-OUTBOX-001) run `wf_ec064d5b-7bd` warstwa `application:event-producer` — application:event-producer: handler czyta anonymizedAt z UserReadModelDto, ale pole i mapper (user-read-model.repository.ts, user-read-model.kysely.repository.ts) nie mają właściciela w units[]; przesłanka D7 sprawdziła tylko stronę zapisu
