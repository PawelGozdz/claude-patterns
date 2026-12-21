---
id: DEV-plan-src-contexts-engagement-infrastructure-reposit-f465d8e9
status: proposed
trigger: agent_note
category: plan
sources:
  - orchestrate
rule_ref: null
affected_file: src/contexts/engagement/infrastructure/repositories/report-case-command-kysely.repository.ts
first_seen: 2026-12-16
last_seen: 2026-12-16
occurrences: 1
projects:
  - juz-ide-api-8
---

# DEV-plan-src-contexts-engagement-infrastructure-reposit-f465d8e9

## Occurrences

- 2026-12-16 juz-ide-api-8 (TS-SEC-PENTEST-1216-LEFTOVERS-001) run `wf_8b577201-b63` warstwa `application:engagement` — D5 (FOR UPDATE w openIdempotently) da się zrobić tylko w repozytorium, a powód jednostki persistence w analizie go nie wymienia (cause, mappery, adaptery moderacji). Do sprawdzenia też kolejność blokad: save() blokuje wersję przed wierszem sprawy, więc FOR UPDATE na sprawie przed wersją może dać 40P01 z rozstrzygnięciem moderatora, które ścieżka zgłoszenia nadal zwraca jako persistenceError (engagement nie ma błędu D_ dla konfliktu).
