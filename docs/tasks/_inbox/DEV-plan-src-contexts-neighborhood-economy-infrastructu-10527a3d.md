---
id: DEV-plan-src-contexts-neighborhood-economy-infrastructu-10527a3d
status: proposed
trigger: agent_note
category: plan
sources:
  - orchestrate
rule_ref: null
affected_file: src/contexts/neighborhood-economy/infrastructure/shares/repositories/local-share-creator-content-erasure-kysely.repository.ts
first_seen: 2026-12-16
last_seen: 2026-12-16
occurrences: 1
projects:
  - juz-ide-api-3
---

# DEV-plan-src-contexts-neighborhood-economy-infrastructu-10527a3d

## Occurrences

- 2026-12-16 juz-ide-api-3 (TS-GDPR-LOCAL-SHARES-ERASURE-FOLLOWUP-001) run `wf_ccb31cb0-04e` warstwa `infrastructure:infrastructure` — D7 mówi o anulowaniu zgłoszeń przez system, ale schemat wymaga cancelled_by (FK do users) dla statusu CANCELLED i nie ma w nim aktora systemowego; zapisano id twórcy ogłoszenia (nigdy odbiorcy), więc przyszły backfill reputacji nie może liczyć tych wierszy jako anulowania przez właściciela.
