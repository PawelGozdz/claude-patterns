---
id: DEV-pattern-card-controller-schema-pattern-cs12
status: proposed
trigger: agent_note
category: pattern_card
sources:
  - orchestrate
rule_ref: null
card: controller-schema-pattern
rule_id: CS12
affected_file: apps/api/src/app/api/project/project.controller.ts
first_seen: 2026-12-10
last_seen: 2026-12-10
occurrences: 1
projects:
  - grant-flow
---

# DEV-pattern-card-controller-schema-pattern-cs12

## Occurrences

- 2026-12-10 grant-flow (TS-IDEMP-HTTP-001) run `wf_91a1f80a-158` — karta CS12 twierdzi, że projekt nie ma mechanizmu Idempotency-Key, a grant-flow ma @Idempotent + IdempotencyInterceptor z redactFields; żadna karta z listy go nie opisuje
