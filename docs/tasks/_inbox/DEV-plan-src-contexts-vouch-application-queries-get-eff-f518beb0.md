---
id: DEV-plan-src-contexts-vouch-application-queries-get-eff-f518beb0
status: expired
expired_at: 2027-01-02
trigger: agent_note
category: plan
sources:
  - orchestrate
rule_ref: null
affected_file: src/contexts/vouch/application/queries/get-effective-vouch-weight/handler.ts
first_seen: 2026-11-28
last_seen: 2026-11-28
occurrences: 1
projects:
  - juz-ide-api-1
---

# DEV-plan-src-contexts-vouch-application-queries-get-eff-f518beb0

## Occurrences

- 2026-11-28 juz-ide-api-1 (TS-SEC-CONTROLLER-ROUTES-TRIAGE-001) run `wf_899c48b9-129` warstwa `application` — D4 mówi o istniejącym błędzie odmowy, ale w vouch jedyny błąd 403 to VouchAbilityLostError z mylącym komunikatem; użyto VouchNotFoundError (404, statyczny komunikat). Jeśli właściciel chce 403: osobna decyzja, nowa klasa błędu i wpis w mapperze.
