---
id: DEV-agent_note-zasady-zadania-dopuszczaja-tylko-test-integration
status: proposed
trigger: agent_note
category: config
sources:
  - orchestrate
rule_ref: null
first_seen: 2026-12-27
last_seen: 2026-12-27
occurrences: 1
projects:
  - juz-ide-api-8
---

# DEV-agent_note-zasady-zadania-dopuszczaja-tylko-test-integration

## Occurrences

- 2026-12-27 juz-ide-api-8 (TS-LEGAL-PIN-CONSENT-WITHDRAWAL-001) run `wf_b187094e-b3d` warstwa `testing:test` — Zasady zadania dopuszczają tylko test:integration/e2e/l2/l3, a te pomijają zwykłe *.spec.ts (L1 i guardiany), więc zmienionych speców L1 nie dało się uruchomić, mimo że .claude/test-guard.json ma allowUnit: true.
