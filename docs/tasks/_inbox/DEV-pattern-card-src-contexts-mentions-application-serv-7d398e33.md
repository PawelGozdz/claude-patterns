---
id: DEV-pattern-card-src-contexts-mentions-application-serv-7d398e33
status: proposed
trigger: agent_note
category: pattern_card
sources:
  - orchestrate
rule_ref: null
card: safe-error-propagation-pattern
affected_file: src/contexts/mentions/application/services/group-projection-reconciliation.service.ts
first_seen: 2026-12-16
last_seen: 2026-12-16
occurrences: 1
projects:
  - juz-ide-api-4
---

# DEV-pattern-card-src-contexts-mentions-application-serv-7d398e33

## Occurrences

- 2026-12-16 juz-ide-api-4 (TS-MENTIONS-PROJECTION-LOSS-AFTER-OUTAGE-001) run `wf_50c943d9-921` warstwa `application:uzgadnianie` — Serwis przenosi błąd repozytorium i ACL do Result.fail, a we wstrzykniętych kartach brak safe-error-propagation i domain-errors, choć analiza wymienia oba wzorce.
