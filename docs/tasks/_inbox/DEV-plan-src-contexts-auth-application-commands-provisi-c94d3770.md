---
id: DEV-plan-src-contexts-auth-application-commands-provisi-c94d3770
status: proposed
trigger: agent_note
category: plan
sources:
  - orchestrate
rule_ref: null
affected_file: src/contexts/auth/application/commands/provision-beta-seed-account/handler.ts
first_seen: 2026-12-13
last_seen: 2026-12-13
occurrences: 1
projects:
  - juz-ide-api-4
---

# DEV-plan-src-contexts-auth-application-commands-provisi-c94d3770

## Occurrences

- 2026-12-13 juz-ide-api-4 (TS-INFRA-MAINTENANCE-MODE-001) run `wf_4d62ca46-a64` warstwa `infrastructure:dokumenty-przelacznika` — Test funkcji (D12) zakłada konto testowe ze stałym kodem (BDR-037), a komenda ProvisionBetaSeedAccountCommand nie ma żadnego wyzwalacza (brak kontrolera i runnera), więc nie ma ścieżki założenia tego konta na demo; poza zakresem jednostki dokumentacyjnej.
