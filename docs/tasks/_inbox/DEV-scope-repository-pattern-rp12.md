---
id: DEV-scope-repository-pattern-rp12
status: proposed
trigger: agent_note
category: scope
sources:
  - orchestrate
rule_ref: null
card: repository-pattern
rule_id: RP12
affected_file: src/contexts/auth/infrastructure/acl/reputation-backfill-candidates-acl.adapter.ts
first_seen: 2026-12-12
last_seen: 2026-12-12
occurrences: 1
projects:
  - juz-ide-api-6
---

# DEV-scope-repository-pattern-rp12

## Occurrences

- 2026-12-12 juz-ide-api-6 (TS-REP-PROFILE-INIT-001) run `wf_932c2750-66e` warstwa `infrastructure:infra-auth-candidates` — Lista poprawek wymienia pozycje spoza zakresu warstwy infrastructure:infra-auth-candidates (spec adaptera, wiązanie w cli-acl-providers.ts, wpis we wzorcu claude-patterns), więc ich nie ruszałem. Wiązanie w cli-acl-providers.ts nadal nie istnieje, więc jednostka infra-backfill-runner musi je dopisać.
