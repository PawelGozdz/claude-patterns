---
id: DEV-plan-src-shared-security-tests-moderation-decision-1fe414ce
status: proposed
trigger: agent_note
category: plan
sources:
  - orchestrate
rule_ref: null
affected_file: src/shared/security/__tests__/moderation-decision-fence.guardian.spec.ts
first_seen: 2026-12-30
last_seen: 2026-12-30
occurrences: 2
projects:
  - juz-ide-api-2
---

# DEV-plan-src-shared-security-tests-moderation-decision-1fe414ce

## Occurrences

- 2026-12-30 juz-ide-api-2 (TS-GP-EDIT-AFTER-HIDE-001) run `wf_08290668-94b` warstwa `infrastructure:infrastructure` — Żadna jednostka z layers_scope nie obejmuje guardiana, a D3 zamyka zapisany w nim gap TS-GP-EDIT-AFTER-HIDE-001, więc martwy wpis trzeba usunąć osobnym krokiem. Analiza wpisuje też openapi.json do zakresu infrastruktury, choć zasady właściciela zabraniają go generować.
- 2026-12-30 juz-ide-api-2 (TS-GP-EDIT-AFTER-HIDE-001) run `wf_08290668-94b` warstwa `infrastructure:infrastructure` — Guardian ogrodzenia decyzji trzyma lukę TS-GP-EDIT-AFTER-HIDE-001 dla GroupPostAggregate.applyModerationDecision, a jego katalog nie należy do żadnej jednostki przebiegu (także testing), więc nikt jej nie usunie po naprawie.
