---
id: DEV-scope-src-contexts-neighborhood-economy-application-3e9f283f
status: proposed
trigger: agent_note
category: scope
sources:
  - orchestrate
rule_ref: null
affected_file: src/contexts/neighborhood-economy/application/quick-jobs/commands/complete-job-request/handler.ts
first_seen: 2026-12-16
last_seen: 2026-12-16
occurrences: 1
projects:
  - juz-ide-api-8
---

# DEV-scope-src-contexts-neighborhood-economy-application-3e9f283f

## Occurrences

- 2026-12-16 juz-ide-api-8 (TS-SEC-PENTEST-1216-LEFTOVERS-001) run `wf_8b577201-b63` warstwa `application:economy` — Lista D11 w analizie obejmuje w economy tylko trzy handlery, a complete-job-request nadal sprawdza tylko saveError i pomija nieudany Result z save(); poprawka leży poza decyzją tego taska.
