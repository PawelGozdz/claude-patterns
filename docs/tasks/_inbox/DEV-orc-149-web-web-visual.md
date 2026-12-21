---
id: DEV-orc-149-web-web-visual
status: proposed
trigger: agent_note
category: infra
sources:
  - orchestrate
rule_ref: ORC-149
affected_file: tools/scoped-tests/run.mjs
first_seen: 2026-12-12
last_seen: 2026-12-12
occurrences: 1
projects:
  - marketing-hub
---

# DEV-orc-149-web-web-visual

## Occurrences

- 2026-12-12 marketing-hub (TS-MH-052) run `wf_d5cfd90e-7db` warstwa `web:web-visual` — scoped-tests uruchamia vitest (pnpm test) na test/e2e/*.spec.ts (Playwright), które apps/web/vitest.config.ts wyklucza; warstwa złożona tylko z plików e2e kończy czerwono 'No test files found'. layers.<id>.tests:false nie wyłącza sondy, bo ją niesie check test:web.
