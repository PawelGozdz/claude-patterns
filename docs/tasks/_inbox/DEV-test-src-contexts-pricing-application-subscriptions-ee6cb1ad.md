---
id: DEV-test-src-contexts-pricing-application-subscriptions-ee6cb1ad
status: proposed
trigger: agent_note
category: test
sources:
  - orchestrate
rule_ref: null
affected_file: src/contexts/pricing/application/subscriptions/commands/process-auto-renewal/__tests__/handler.spec.ts
first_seen: 2026-12-16
last_seen: 2026-12-16
occurrences: 1
projects:
  - juz-ide-api-8
---

# DEV-test-src-contexts-pricing-application-subscriptions-ee6cb1ad

## Occurrences

- 2026-12-16 juz-ide-api-8 (TS-SEC-PENTEST-1216-LEFTOVERS-001) run `wf_8b577201-b63` warstwa `application:ignored-saves` — Poprawka sugerowała requiresTransaction()=false, ale guardian ADR-0233 zabrania nowych wyjątków bez decyzji, więc użyto osobnej transakcji RequiresNew na pozycję. Testy L1 obu handlerów wymagają teraz mocka @nestjs-cls/transactional (warstwa testów).
