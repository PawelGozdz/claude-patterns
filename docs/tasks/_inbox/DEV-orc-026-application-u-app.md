---
id: DEV-orc-026-application-u-app
status: expired
expired_at: 2026-12-28
trigger: agent_note
category: plan
sources:
  - orchestrate
rule_ref: ORC-026
first_seen: 2026-11-25
last_seen: 2026-11-25
occurrences: 1
projects:
  - juz-ide-api-1
---

# DEV-orc-026-application-u-app

## Occurrences

- 2026-11-25 juz-ide-api-1 (TS-EVENTS-CREATE-ERRORS-001) run `wf_6c78b4a2-ba7` warstwa `application:u-app` — Analiza i D5 zakładają martwy fallback ?? 20/?? 999 w create-event/handler.ts, ale config.schema.ts ma quota: QuotaConfigSchema.optional() i żaden loader nie ustawia quota, więc fallback jest żywy; D5 wymaga zmiany schematu poza zakresem warstwy
