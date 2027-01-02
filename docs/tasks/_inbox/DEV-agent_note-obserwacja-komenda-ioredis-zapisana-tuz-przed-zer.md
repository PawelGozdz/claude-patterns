---
id: DEV-agent_note-obserwacja-komenda-ioredis-zapisana-tuz-przed-zer
status: expired
expired_at: 2027-01-02
trigger: agent_note
category: other
sources:
  - orchestrate
rule_ref: null
first_seen: 2026-11-28
last_seen: 2026-11-28
occurrences: 1
projects:
  - juz-ide-api-7
---

# DEV-agent_note-obserwacja-komenda-ioredis-zapisana-tuz-przed-zer

## Occurrences

- 2026-11-28 juz-ide-api-7 (TS-TEST-REDIS-OUTAGE-001) run `wf_35599688-c5b` warstwa `testing:rate-limits-l3` — Obserwacja: komenda ioredis zapisana tuż przed zerwaniem gniazda wisi w prevCommandQueue do powrotu Redisa (maxRetriesPerRequest jej nie odrzuca); harness nie czeka na ustalenie awarii.
