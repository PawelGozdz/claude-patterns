---
id: DEV-plan-src-contexts-engagement-infrastructure-adapter-d83a29a5
status: proposed
trigger: agent_note
category: plan
sources:
  - orchestrate
rule_ref: null
affected_file: src/contexts/engagement/infrastructure/adapters/report-outcome-notifier-outbox.adapter.ts
first_seen: 2026-12-31
last_seen: 2026-12-31
occurrences: 1
projects:
  - juz-ide-api-7
---

# DEV-plan-src-contexts-engagement-infrastructure-adapter-d83a29a5

## Occurrences

- 2026-12-31 juz-ide-api-7 (TS-MOD-REPORTER-OUTCOME-001) run `wf_c9ef4c36-d09` warstwa `application:sprawa-aplikacja` — Analiza przypisuje adapter outboxa jednostce kanaly-infrastruktura (src/shared/infrastructure/notifications), a wiązanie w shared.module.ts tej jednostce. Ponieważ port ma jednego użytkownika, port, adapter i wiązanie umieściłem w engagement, żeby nie importować nieistniejącego pliku.
