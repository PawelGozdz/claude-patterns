---
id: DEV-pattern-card-acl-registry-pattern-summary-acl7
status: proposed
trigger: agent_note
category: pattern_card
sources:
  - orchestrate
rule_ref: null
card: acl-registry-pattern_summary
rule_id: ACL7
first_seen: 2026-12-07
last_seen: 2026-12-27
occurrences: 3
projects:
  - marketing-hub
  - juz-ide-api-3
  - juz-ide-api-1
affected_file: src/contexts/neighborhood-economy/infrastructure/acl/quick-job-api.acl.ts
---

# DEV-pattern-card-acl-registry-pattern-summary-acl7

## Occurrences

- 2026-12-27 juz-ide-api-1 (TS-SEC-FIRST-ADMIN-001) run `wf_506909d5-a02` warstwa `infrastructure:infra-audit-outbox` — ACL7 nie rozstrzyga, czy błąd adaptera ACL używanego tylko przez runner CLI (bez drogi do HTTP) musi trafić do mappera kontekstu dostawcy; przy zawężeniu auth do infrastructure/acl/ warstwa i tak nie może tego zrobić.
- 2026-12-25 juz-ide-api-3 (TS-UB-COMMENT-WRITE-GATE-001) run `wf_81721235-c52` warstwa `infrastructure:infra-providers` — ACL7 nie rozstrzyga nowej metody dodanej do adaptera z istniejącym kontraktem fail-safe (false/null): karta wymaga Result, port i sąsiednie metody go nie używają.
- 2026-12-07 marketing-hub (TS-MH-041) run `wf_853ce436-c00` warstwa `infrastructure:eval-acl-infra` — ACL7 wymaga kodu z prefiksem D_, a marketing-hub używa MarketingHubErrorCode bez prefiksu; wyjątek jest tylko w rules/nestjs-ddd/error-mapper.md
