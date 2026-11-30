---
id: DEV-pattern-card-domain-errors-pattern-de3
status: proposed
trigger: agent_note
category: pattern_card
sources:
  - orchestrate
rule_ref: null
card: domain-errors-pattern
rule_id: DE3
affected_file: src/shared/domain/errors/reputation-check-unavailable.error.ts
first_seen: 2026-11-29
last_seen: 2026-11-29
occurrences: 2
projects:
  - juz-ide-api-3
---

# DEV-pattern-card-domain-errors-pattern-de3

## Occurrences

- 2026-11-29 juz-ide-api-3 (TS-SEC-FAIL-CLOSED-INFRA-5XX-001) run `wf_a7770681-67b` warstwa `domain:domain-ports-errors` — Karta DE3 nie rozstrzyga, czy błąd rzucany jako ServiceUnavailableError przez guard przechodzi przez IDomainErrorMapper; wpis w mapperze leży w infrastrukturze, poza zakresem warstwy domain
- 2026-11-29 juz-ide-api-3 (TS-SEC-FAIL-CLOSED-INFRA-5XX-001) run `wf_e9caa728-129` warstwa `domain:domain-ports-errors` — Karta nie rozstrzyga, czy klasa błędu współdzielona (shared/domain/errors) ma publiczny konstruktor (IDomainErrorMapper) czy prywatny jak ModerationOutboxError; implementer użył publicznego + statycznej fabryki jak PersistenceFailureError
