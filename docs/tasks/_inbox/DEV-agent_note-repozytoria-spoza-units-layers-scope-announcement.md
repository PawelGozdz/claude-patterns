---
id: DEV-agent_note-repozytoria-spoza-units-layers-scope-announcement
status: proposed
trigger: agent_note
category: scope
sources:
  - orchestrate
rule_ref: null
first_seen: 2026-12-14
last_seen: 2026-12-14
occurrences: 1
projects:
  - juz-ide-mobile-app-3
---

# DEV-agent_note-repozytoria-spoza-units-layers-scope-announcement

## Occurrences

- 2026-12-14 juz-ide-mobile-app-3 (APP-GLOBAL-ERRORS-001) run `wf_69e16150-320` warstwa `data:repo-mappings` — Repozytoria spoza units/layers_scope (announcements, authorization, feedback, legal, map, notifications, quick_jobs, reputation, core/localization) też wkładają e.toString() do Failure, co przeczy decyzji D3.
