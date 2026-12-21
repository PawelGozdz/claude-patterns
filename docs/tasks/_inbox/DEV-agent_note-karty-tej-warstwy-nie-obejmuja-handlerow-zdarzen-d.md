---
id: DEV-agent_note-karty-tej-warstwy-nie-obejmuja-handlerow-zdarzen-d
status: proposed
trigger: agent_note
category: pattern_card
sources:
  - orchestrate
rule_ref: null
card: command-handler-pattern
first_seen: 2026-12-16
last_seen: 2026-12-16
occurrences: 1
projects:
  - juz-ide-api-1
---

# DEV-agent_note-karty-tej-warstwy-nie-obejmuja-handlerow-zdarzen-d

## Occurrences

- 2026-12-16 juz-ide-api-1 (TS-API-MOBILE-CONTRACT-AUDIT-001) run `wf_ab5e9c6c-b15` warstwa `application:notify-ne` — Karty tej warstwy nie obejmują handlerów zdarzeń domenowych: nie rozstrzygają, co robić z Result.fail z portu w handle(): Promise<void>. Przyjąłem log i throw, jak w istniejących emiterach outboxowych; jednostki notify-cc i notify-discussions powinny zrobić to samo.
