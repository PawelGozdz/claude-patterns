---
id: DEV-plan-src-shared-feature-flags-cross-context-flags-ts
status: proposed
trigger: agent_note
category: plan
sources:
  - orchestrate
rule_ref: null
affected_file: src/shared/feature-flags/cross-context.flags.ts
first_seen: 2026-12-25
last_seen: 2026-12-25
occurrences: 1
projects:
  - juz-ide-api-6
---

# DEV-plan-src-shared-feature-flags-cross-context-flags-ts

## Occurrences

- 2026-12-25 juz-ide-api-6 (TS-INFRA-FEATURE-FLAGS-SDK-001) run `wf_fc6811bd-c7e` warstwa `application:core` — Flaga czytana przez dwa konteksty zadeklarowana w shared/cross-context.flags.ts zamiast w pliku kontekstu; D5 tego nie przewiduje.
