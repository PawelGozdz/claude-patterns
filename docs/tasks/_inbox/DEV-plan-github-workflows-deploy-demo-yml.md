---
id: DEV-plan-github-workflows-deploy-demo-yml
status: proposed
trigger: agent_note
category: plan
sources:
  - orchestrate
rule_ref: null
affected_file: .github/workflows/deploy-demo.yml
first_seen: 2026-12-13
last_seen: 2026-12-13
occurrences: 1
projects:
  - juz-ide-api-4
---

# DEV-plan-github-workflows-deploy-demo-yml

## Occurrences

- 2026-12-13 juz-ide-api-4 (TS-INFRA-MAINTENANCE-MODE-001) run `wf_4d62ca46-a64` warstwa `infrastructure:test-funkcji` — Analiza zakłada dane konta testowego w środowisku GitHub, ale ci.yml (poza zakresem) przekazuje do deploy-demo.yml tylko AZURE_CREDENTIALS, a strażnik ci-deploy-gate-config tego wymaga. Numer i kod czytane są więc z sekretów Container App `maintenance-test-phone` i `maintenance-test-code`, tak jak sekret obejścia.
