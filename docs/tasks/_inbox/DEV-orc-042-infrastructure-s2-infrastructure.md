---
id: DEV-orc-042-infrastructure-s2-infrastructure
status: expired
expired_at: 2026-12-28
trigger: agent_note
category: scope
sources:
  - orchestrate
rule_ref: ORC-042
first_seen: 2026-11-21
last_seen: 2026-11-21
occurrences: 1
projects:
  - juz-ide-api-7
---

# DEV-orc-042-infrastructure-s2-infrastructure

## Occurrences

- 2026-11-21 juz-ide-api-7 (TS-TOOLING-LINT-ZERO-AUTHZ-REP-TOKEN-001) run `wf_f86c073b-774` warstwa `infrastructure:s2-infrastructure` — reputation-command-kysely.repository.ts:255 ma throw new Error('Failed to reconstruct ReputationAggregate from persistence') poza diffem; naprawa zmienia zachowanie (typowany błąd infrastruktury z cause), wymaga zgody właściciela (BDR-201 pkt 2)
