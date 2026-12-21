---
id: DEV-scope-src-contexts-reputation-application-queries-g-ad909811
status: proposed
trigger: agent_note
category: scope
sources:
  - orchestrate
rule_ref: null
affected_file: src/contexts/reputation/application/queries/get-rating-tags/query.ts
first_seen: 2026-12-13
last_seen: 2026-12-13
occurrences: 1
projects:
  - juz-ide-api-6
---

# DEV-scope-src-contexts-reputation-application-queries-g-ad909811

## Occurrences

- 2026-12-13 juz-ide-api-6 (TS-REP-TAGS-002) run `wf_36728684-d70` warstwa `infrastructure:infra-api` — Kontrakt zadania wymaga `tags[].facet` w GET rating-tags, ale DTO i handler zapytania (application-tags, poza zakresem infra-api) nie przekazują fasety, więc API jej nie zwraca.
