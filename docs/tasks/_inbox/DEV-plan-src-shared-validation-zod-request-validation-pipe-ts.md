---
id: DEV-plan-src-shared-validation-zod-request-validation-pipe-ts
status: proposed
trigger: agent_note
category: plan
sources:
  - orchestrate
rule_ref: null
affected_file: src/shared/validation/zod-request-validation.pipe.ts
first_seen: 2026-12-16
last_seen: 2026-12-16
occurrences: 1
projects:
  - juz-ide-api-7
---

# DEV-plan-src-shared-validation-zod-request-validation-pipe-ts

## Occurrences

- 2026-12-16 juz-ide-api-7 (TS-SEC-PENTEST-1214-INPUT-ERRORS-001) run `wf_17bb0218-f72` warstwa `infrastructure:edge-uuid-other` — Decyzja analizy wskazywała sam UUID, a pipe wymaga schematu dla każdego @Param trasy, więc na DELETE channels doszła walidacja enum entityType; analiza i strażnik nie opisują częściowego request.params.
