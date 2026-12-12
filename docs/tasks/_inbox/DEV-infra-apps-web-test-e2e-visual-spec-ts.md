---
id: DEV-infra-apps-web-test-e2e-visual-spec-ts
status: proposed
trigger: agent_note
category: infra
sources:
  - orchestrate
rule_ref: null
affected_file: apps/web/test/e2e/visual.spec.ts
first_seen: 2026-12-04
last_seen: 2026-12-05
occurrences: 2
projects:
  - marketing-hub
---

# DEV-infra-apps-web-test-e2e-visual-spec-ts

## Occurrences

- 2026-12-05 marketing-hub (TS-MH-040) run `wf_2624325e-a50` warstwa `final-gate` — Bramka końcowa ma uruchamiać test:visual, ale hook block-unscoped-tests przepuszcza dla Playwrighta tylko test:e2e (smoke), więc weryfikator nie może uruchomić bramki wizualnej.
- 2026-12-04 marketing-hub (TS-MH-034) run `wf_54ca6277-208` warstwa `web:w4-e2e-visual` — hook block-unscoped-tests nie dopuszcza test:visual (--update-snapshots), a test:e2e ma na sztywno --project=smoke, wiec agent nie moze nagrac bazowych zrzutow wizualnych nowych ekranow
