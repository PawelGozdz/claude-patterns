---
id: DEV-pattern-card-src-shared-application-services-modera-86aa6322
status: expired
expired_at: 2027-01-02
trigger: agent_note
category: pattern_card
sources:
  - orchestrate
rule_ref: null
card: result-pattern
affected_file: src/shared/application/services/moderation/moderation-orchestration.service.ts
first_seen: 2026-12-01
last_seen: 2026-12-01
occurrences: 1
projects:
  - juz-ide-api-4
---

# DEV-pattern-card-src-shared-application-services-modera-86aa6322

## Occurrences

- 2026-12-01 juz-ide-api-4 (TS-LS-COMMENTS-REPORT-HIDE-001) run `wf_e4cb23a8-ef0` — result-pattern zakazuje zamiany Result.fail na throw w logice aplikacji, ale żadna karta przebiegu nie obejmuje współdzielonych fasad; ModerationOrchestrationService robi to już na HEAD (resolveReportCase), nowa metoda kopiuje wzorzec
