---
id: DEV-scope-e2e-hybrid-fixture-pattern-e4
status: proposed
trigger: agent_note
category: scope
sources:
  - orchestrate
rule_ref: null
card: e2e-hybrid-fixture-pattern
rule_id: E4
affected_file: apps/api/src/app/api/project/__tests__/project-idempotency-replay.e2e.spec.ts
first_seen: 2026-12-10
last_seen: 2026-12-10
occurrences: 1
projects:
  - grant-flow
---

# DEV-scope-e2e-hybrid-fixture-pattern-e4

## Occurrences

- 2026-12-10 grant-flow (TS-IDEMP-HTTP-001) run `wf_91a1f80a-158` warstwa `testing:replay-l3` — E4 wymaga czyszczenia stanu Redis między testami, a RedisTestHelper nie ma metody dla cache idempotencji (test/shared/redis-test.helper.ts poza zakresem warstwy); izolację dają losowe klucze Idempotency-Key
