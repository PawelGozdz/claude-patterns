---
id: DEV-pattern-card-query-handler-pattern-summary-qh8
status: proposed
trigger: agent_note
category: pattern_card
sources:
  - orchestrate
rule_ref: null
card: query-handler-pattern_summary
rule_id: QH8
affected_file: apps/api/src/shared/application/base/base-query-handler.ts
first_seen: 2026-12-03
last_seen: 2026-12-30
occurrences: 3
projects:
  - marketing-hub
  - juz-ide-api-1
---

# DEV-pattern-card-query-handler-pattern-summary-qh8

## Occurrences

- 2026-12-30 juz-ide-api-1 (TS-GP-HIDDEN-EDIT-RESTORE-001) run `wf_9600bc99-7a4` warstwa `application:application` — Szkielet QH8 każe czytać query.requestingUserId, a strażnik command-query-userid (CH4/N1, ADR-0021) odrzuca nową klasę *Query z tym polem; checks.projectLint go nie uruchamia.
- 2026-12-09 marketing-hub (TS-MH-035) run `wf_9523cd36-3c4` — QH8/QH9 zakładają BaseQueryHandler juz-ide (getUserContext, logReadModelAccess); baza marketing-hub ich nie ma, karta wymaga notatki zakresu projektu
- 2026-12-03 marketing-hub (TS-MH-008) warstwa `application:pub-app` — QH8/QH9 (getUserContext, logReadModelAccess) wymagane przez kartę, ale BaseQueryHandler w marketing-hub tych metod nie ma; karta nie oznacza ich jako reguł tylko juz-ide.
