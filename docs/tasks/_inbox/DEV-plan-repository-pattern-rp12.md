---
id: DEV-plan-repository-pattern-rp12
status: proposed
trigger: agent_note
category: plan
sources:
  - orchestrate
rule_ref: null
card: repository-pattern
rule_id: RP12
affected_file: src/contexts/auth/infrastructure/acl/reputation-backfill-candidates-acl.adapter.ts
first_seen: 2026-12-12
last_seen: 2026-12-12
occurrences: 1
projects:
  - juz-ide-api-6
---

# DEV-plan-repository-pattern-rp12

## Occurrences

- 2026-12-12 juz-ide-api-6 (TS-REP-PROFILE-INIT-001) run `wf_932c2750-66e` warstwa `infrastructure:infra-auth-candidates` — Predykat kandydatów (SQL na users i gdpr_anonymization_requests) musi gdzieś leżeć, a zakres warstwy obejmuje tylko acl/ i BUSINESS_RULES.yaml. Port IUserIdentityQueryRepository i jego implementacja Kysely są poza zakresem, więc adapter czyta przez TransactionHost z adnotacją RP12-EXCEPTION (precedens: VenueAddressSourceQuery). Alternatywą byłaby nowa metoda w porcie auth, czyli rozszerzenie zakresu o domain/repositories i infrastructure/repositories. Wpis w sekcji Exceptions wzorca repozytorium w claude-patterns trzeba zrobić ręcznie.
