---
id: DEV-scope-src-contexts-pricing-infrastructure-repositor-49cc5fb3
status: proposed
trigger: agent_note
category: scope
sources:
  - orchestrate
rule_ref: null
affected_file: src/contexts/pricing/infrastructure/repositories/subscription-kysely-command.repository.ts
first_seen: 2026-12-16
last_seen: 2026-12-16
occurrences: 1
projects:
  - juz-ide-api-8
---

# DEV-scope-src-contexts-pricing-infrastructure-repositor-49cc5fb3

## Occurrences

- 2026-12-16 juz-ide-api-8 (TS-SEC-PENTEST-1216-LEFTOVERS-001) run `wf_8b577201-b63` warstwa `application:ignored-saves` — process-grace-period i process-auto-renewal idą w jednej transakcji, więc błąd SQL w jednym save zatruwa ją i cofa także wcześniejsze pozycje policzone jako `processed` (przy auto-odnowieniu po pobraniu pieniędzy). Potrzebny SAVEPOINT na save (Propagation.Nested jak w local-share-command-kysely.repository.ts) w pricing/infrastructure, poza jednostkami z analizy; dekorator w handlerze wysypałby istniejące testy L1 bez mocka @nestjs-cls/transactional.
