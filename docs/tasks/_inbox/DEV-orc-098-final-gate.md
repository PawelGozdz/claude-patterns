---
id: DEV-orc-098-final-gate
status: proposed
resolution: >
  Naprawione w części jako ORC-106 (2026-10-17): ta sama przyczyna co
  DEV-orc-103-testing (lista padających plików niezgodna z podsumowaniem runnera
  blokowała finalGapsAcceptable). NIEZWERYFIKOWANE: wątek marketing-hub (sonda
  ślepa na --prefix apps/api/tools, pretest przebudowuje contracts równolegle)
  nie został odtworzony; wróci jako nowe wystąpienie.
trigger: no_go
category: verifier
sources:
  - orchestrate
rule_ref: ORC-098
first_seen: 2026-10-10
last_seen: 2026-12-07
occurrences: 6
projects:
  - marketing-hub
  - grant-flow
  - vytches-ddd
  - juz-ide-api-8
reopened_at: 2026-11-06
reopened_from_status: promoted
---

# DEV-orc-098-final-gate

## Occurrences

- 2026-12-07 marketing-hub (TS-MH-041) run `wf_853ce436-c00` warstwa `final-gate` — Bramka końcowa NO_GO machine: GO z unverified_scope, a sonda lint=fail tylko przez format:check (prettier) w nowym specu; warstwy nie mają format:check w checks
- 2026-12-05 marketing-hub (TS-MH-039) run `wf_f46b9b5f-bd6` warstwa `final-gate` — Bramka końcowa NO_GO machine wymuszona unverified_scope mimo zielonego kodu: ORC-098 nie obniżyło luk, bo sonda miała lint=fail od formatowania cudzego pliku spoza zadania (role-permissions.catalog.spec.ts, brudny przed startem) i jednego pliku zadania
- 2026-11-28 juz-ide-api-8 (TS-SEC-SESSION-LOGOUT-AUDIT-001) run `wf_85d008f4-982` warstwa `final-gate` — Prompt bramki końcowej dostał checks.typecheck: fail bez listy błędów tsc (tsErrors); weryfikator znalazł jedyny błąd w /tmp/check-final-1.log, a /tmp jest wspólny między worktree, więc atrybucja zależy od mtime. Prompt bramki powinien zawierać probe.tsErrors.
- 2026-11-06 vytches-ddd (VF-043-eslint-plugin-ddd-agent-feedback-lane) run `wf_bc1f5799-b1e` warstwa `final-gate` — final gate NO_GO machine: probe blind (tests/lint/typecheck skipped; .claude/test-guard.json missing so scoped-tests skipped 26 files; .eslintrc.json rejected by ESLint 9) so unverified_scope could not be lowered to GO-with-gaps
- 2026-10-12 grant-flow (TS-UI-006) run `wf_f4a4221d-7a0` warstwa `final-gate` — Bramka końcowa NO_GO machine z samego unverified_scope (checks.tests=fail z flaky testu DoS security-vulnerability-tests.spec.ts, zero własnych naruszeń); finalGapsAcceptable nie przepuścił, bo sonda testów czerwona — ten sam brak co testsRerunPassed/testFailPaths
- 2026-10-10 marketing-hub (TS-MH-007) run `wf_95e444a9-329` warstwa `final-gate` — Bramka końcowa NO_GO cause=machine: sonda czerwona, ręczne powtórki zielone; sonda ślepa na --prefix apps/api/tools (pretest przebudowuje contracts równolegle)
