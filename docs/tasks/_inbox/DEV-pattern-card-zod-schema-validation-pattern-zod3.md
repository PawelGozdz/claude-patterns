---
id: DEV-pattern-card-zod-schema-validation-pattern-zod3
status: proposed
trigger: agent_note
category: pattern_card
sources:
  - orchestrate
rule_ref: null
card: zod-schema-validation-pattern
rule_id: ZOD3
affected_file: packages/contracts/src/publishing/content-piece.schema.ts
first_seen: 2026-12-03
last_seen: 2026-12-03
occurrences: 1
projects:
  - marketing-hub
---

# DEV-pattern-card-zod-schema-validation-pattern-zod3

## Occurrences

- 2026-12-03 marketing-hub (TS-MH-008) warstwa `infrastructure:pub-surface` — ZOD3/CS9 wymaga safe-text dla każdego free-text, ale nie rozstrzyga treści publikowanej dosłownie jako plain text (post LinkedIn z < i >); brak opisanego wyjątku.
