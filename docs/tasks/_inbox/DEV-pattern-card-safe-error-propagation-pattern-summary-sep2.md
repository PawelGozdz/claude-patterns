---
id: DEV-pattern-card-safe-error-propagation-pattern-summary-sep2
status: proposed
trigger: agent_note
category: pattern_card
sources:
  - orchestrate
rule_ref: null
card: safe-error-propagation-pattern_summary
rule_id: SEP2
affected_file: src/contexts/auth/application/commands/refresh-token/handler.ts
first_seen: 2026-12-13
last_seen: 2026-12-16
occurrences: 2
projects:
  - juz-ide-api-3
---

# DEV-pattern-card-safe-error-propagation-pattern-summary-sep2

## Occurrences

- 2026-12-16 juz-ide-api-3 (TS-AUTH-DB-ERROR-NOT-FOUND-001) run `wf_9343a1f6-e9a` warstwa `application:application-queries` — SEP2 kaze logowac surowy blad repozytorium, a BaseQueryHandler (BDR-164) celowo nie loguje error.message; karta nie mowi, jak to pogodzic.
- 2026-12-13 juz-ide-api-3 (TS-SHARED-DB-ERROR-5XX-001) run `wf_cfdb52cb-6d9` warstwa `application:application-refresh` — Weryfikator: SEP2 każe logować surowy błąd repozytorium, a projekt (CWE-209/532) loguje tylko klasę błędu; karta nie rozstrzyga, która zasada wygrywa.
