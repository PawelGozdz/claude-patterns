---
id: DEV-plan-src-contexts-engagement-application-commands-p-fcb77e7d
status: proposed
trigger: agent_note
category: plan
sources:
  - orchestrate
rule_ref: null
affected_file: src/contexts/engagement/application/commands/perform-action/__tests__/handler.report.integration.spec.ts
first_seen: 2026-12-16
last_seen: 2026-12-16
occurrences: 1
projects:
  - juz-ide-api-8
---

# DEV-plan-src-contexts-engagement-application-commands-p-fcb77e7d

## Occurrences

- 2026-12-16 juz-ide-api-8 (TS-SEC-PENTEST-1216-LEFTOVERS-001) run `wf_8b577201-b63` warstwa `testing` — Analiza i pkt 8 zakładają barierę po findOpenByTarget, ale ścieżka 'no case yet' nie czyta przed zapisem (openIdempotently robi INSERT ON CONFLICT), więc bariera stoi przed openIdempotently z jawnym odczytem w środku. Podobnie pkt 6: moderation_status jest NOT NULL, więc 'wiersz bez statusu' pokryty jest jako wywołanie bez expectedStatus.
