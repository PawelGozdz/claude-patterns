---
id: DEV-pattern-card-command-handler-pattern-summary-ch8
status: proposed
trigger: agent_note
category: pattern_card
sources:
  - orchestrate
rule_ref: null
card: command-handler-pattern_summary
rule_id: CH8
affected_file: src/contexts/auth/application/commands/refresh-token/handler.ts
first_seen: 2026-12-13
last_seen: 2026-12-27
occurrences: 2
projects:
  - juz-ide-api-4
---

# DEV-pattern-card-command-handler-pattern-summary-ch8

## Occurrences

- 2026-12-27 juz-ide-api-4 (TS-AUTH-UNVERIFIED-RESIDENCE-PUBLISH-001) run `wf_77866213-1e1` — Karta nie rozstrzyga, czy handler komendy może unieważnić cache przed zatwierdzeniem transakcji
- 2026-12-13 juz-ide-api-4 (TS-AUTH-REFRESH-DB-ERROR-001) run `wf_7a79061b-748` warstwa `application` — CH8 nie przewiduje handlera komendy bez transakcji; ADR-0233 wprowadza wyjątek requiresTransaction()=false z komentarzem CH8-EXCEPTION i strażnikiem listy. Trzeba dopisać format uzasadnionego wyjątku do karty i wzorca.
