---
id: DEV-budget-apps-api-src-contexts-publishing-application
status: proposed
trigger: agent_note
category: budget
sources:
  - orchestrate
rule_ref: null
affected_file: apps/api/src/contexts/publishing/application/
first_seen: 2026-12-03
last_seen: 2026-12-03
occurrences: 1
projects:
  - marketing-hub
---

# DEV-budget-apps-api-src-contexts-publishing-application

## Occurrences

- 2026-12-03 marketing-hub (TS-MH-008) warstwa `application:pub-app` — implBudget skaluje się po plikach wymienionych w dirs; jednostki z samymi katalogami dostają domyślne 40 wywołań (domain: 9 nowych plików; application: 27 plików przy 70 = 15 plików). Wymagało --overrides budgets.implement=140.
