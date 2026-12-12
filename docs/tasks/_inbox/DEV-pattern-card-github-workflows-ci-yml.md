---
id: DEV-pattern-card-github-workflows-ci-yml
status: proposed
trigger: agent_note
category: pattern_card
sources:
  - orchestrate
rule_ref: null
affected_file: .github/workflows/ci.yml
first_seen: 2026-12-05
last_seen: 2026-12-06
occurrences: 2
projects:
  - juz-ide-api-1
  - juz-ide-api-2
---

# DEV-pattern-card-github-workflows-ci-yml

## Occurrences

- 2026-12-06 juz-ide-api-2 (TS-INFRA-CI-GREEN-PR-MAIN-001) run `wf_3639c1d0-d7c` warstwa `final-gate` — None of the 16 DDD rule cards covers what this task actually changed: GitHub Actions workflows, .gitleaksignore/.trivyignore, and the L1 guardians in scripts/. The src/ changes are formatting only, so the review relied on decisions D1–D10 and technical-mechanisms.md rather than the cards.
- 2026-12-05 juz-ide-api-1 (TS-INFRA-RELEASE-002) run `wf_eb8e180b-8f7` — 16 kart reguł przebiegu dotyczy kodu DDD, a zmiana to CI/CD i IaC (workflow_call, sekrety środowiska, docker.sock, Key Vault w bicepie); żadna karta tego nie rozstrzyga
