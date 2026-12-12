---
id: DEV-pattern-card-query-handler-pattern-summary-qh4
status: proposed
trigger: agent_note
category: pattern_card
sources:
  - orchestrate
rule_ref: null
card: query-handler-pattern_summary
rule_id: QH4
first_seen: 2026-12-05
last_seen: 2026-12-05
occurrences: 1
projects:
  - marketing-hub
---

# DEV-pattern-card-query-handler-pattern-summary-qh4

## Occurrences

- 2026-12-05 marketing-hub (TS-MH-040) run `wf_2624325e-a50` warstwa `application:adv-app` — Karta query-handler (QH4/QH8/QH9) zakłada read model i IQueryRepository, a zapytanie advisor/suggest woła ACL i płatny port generatora; BaseQueryHandler w repo nie ma getUserContext ani logReadModelAccess. Karta nie mówi, jak oceniać takie zapytanie.
