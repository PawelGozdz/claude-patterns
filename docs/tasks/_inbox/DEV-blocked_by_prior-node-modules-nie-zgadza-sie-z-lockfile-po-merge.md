---
id: DEV-blocked_by_prior-node-modules-nie-zgadza-sie-z-lockfile-po-merge
status: proposed
trigger: blocked_by_prior
category: infra
sources:
  - orchestrate
rule_ref: null
first_seen: 2026-12-27
last_seen: 2026-12-27
occurrences: 1
projects:
  - juz-ide-api-4
---

# DEV-blocked_by_prior-node-modules-nie-zgadza-sie-z-lockfile-po-merge

## Occurrences

- 2026-12-27 juz-ide-api-4 (TS-ORG-BETA-FLAG-001) run `wf_727303b0-f48` warstwa `infrastructure:org-flag` — node_modules nie zgadzał się z lockfile po merge (flags-node 0.1.2 zamiast 0.2.0), typecheck czerwony poza zakresem; naprawione pnpm install --frozen-lockfile; przebieg nie ma kontroli zależności przed startem
