---
id: DEV-infra-apps-web-test-e2e-visual-spec-ts-snapshots
status: proposed
trigger: agent_note
category: infra
sources:
  - orchestrate
rule_ref: null
affected_file: apps/web/test/e2e/visual.spec.ts-snapshots
first_seen: 2026-12-05
last_seen: 2026-12-05
occurrences: 1
projects:
  - marketing-hub
---

# DEV-infra-apps-web-test-e2e-visual-spec-ts-snapshots

## Occurrences

- 2026-12-05 marketing-hub (TS-MH-039) run `wf_1d22d305-8e4` warstwa `web:card` — Hook block-unscoped-tests blokuje pnpm test:visual i playwright --update-snapshots dla każdego agenta; odświeżenie zrzutów D10 niewykonalne w /orchestrate, a weryfikator warstwy web NO_GO za brak baseline (obejście: scope.reason w overrides)
