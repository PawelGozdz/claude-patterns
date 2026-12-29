---
id: DEV-other-cli-runner-pattern-summary-clr6
status: proposed
trigger: agent_note
category: other
sources:
  - orchestrate
rule_ref: null
card: cli-runner-pattern_summary
rule_id: CLR6
affected_file: src/app/cli/shared/__tests__/app-module-cli-jobs.guardian.spec.ts
first_seen: 2026-12-27
last_seen: 2026-12-27
occurrences: 1
projects:
  - juz-ide-api-1
---

# DEV-other-cli-runner-pattern-summary-clr6

## Occurrences

- 2026-12-27 juz-ide-api-1 (TS-SEC-FIRST-ADMIN-001) run `wf_506909d5-a02` warstwa `infrastructure:cli-and-scripts` — Guardian wyprowadza symbole jobów tylko z plików `*.module.ts`, więc wiązania w `*.providers.ts` (provision-beta-seed-account, a teraz create-admin) omijają ratchet i listę SHARED_DEPENDENCY_TOKENS.
