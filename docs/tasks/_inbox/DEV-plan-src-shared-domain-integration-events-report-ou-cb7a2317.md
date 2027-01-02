---
id: DEV-plan-src-shared-domain-integration-events-report-ou-cb7a2317
status: proposed
trigger: agent_note
category: plan
sources:
  - orchestrate
rule_ref: null
affected_file: src/shared/domain/integration-events/report-outcome-notification.integration-event.ts
first_seen: 2026-12-31
last_seen: 2026-12-31
occurrences: 1
projects:
  - juz-ide-api-7
---

# DEV-plan-src-shared-domain-integration-events-report-ou-cb7a2317

## Occurrences

- 2026-12-31 juz-ide-api-7 (TS-MOD-REPORTER-OUTCOME-001) run `wf_c9ef4c36-d09` warstwa `domain:sprawa-domena` — Lista pól w D3 nie zawiera daty zgłoszenia, a D5 wymaga jej w e-mailu (occurredAt to data rozstrzygnięcia, jak w powiadomieniu autora), więc dodałem pole `reportedAt`. Strażnik w src/shared/geo/__tests__ skanuje pola zdarzeń; contentType zapisałem jako jawną unię literałów, ale jeśli strażnik zgłosi nowy plik, żadna jednostka tego przebiegu nie ma src/shared/geo w zakresie.
