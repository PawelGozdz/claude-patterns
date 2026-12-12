---
id: DEV-orc-062-web-w4-e2e-visual
status: proposed
trigger: blocked_by_prior
category: infra
sources:
  - orchestrate
rule_ref: ORC-062
affected_file: apps/web/vitest.config.ts
first_seen: 2026-12-04
last_seen: 2026-12-04
occurrences: 1
projects:
  - marketing-hub
---

# DEV-orc-062-web-w4-e2e-visual

## Occurrences

- 2026-12-04 marketing-hub (TS-MH-034) run `wf_4e9bc152-faf` warstwa `web:w4-e2e-visual` — scoped-tests mapuje specy Playwright z apps/web/test/e2e na pnpm test (vitest, exclude test/e2e/**): No test files found, fałszywa czerwień sondy; obejście layers.web:w4-e2e-visual.tests=false
