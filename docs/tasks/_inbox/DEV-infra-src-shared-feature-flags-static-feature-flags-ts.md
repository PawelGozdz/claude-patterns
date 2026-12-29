---
id: DEV-infra-src-shared-feature-flags-static-feature-flags-ts
status: proposed
trigger: agent_note
category: infra
sources:
  - orchestrate
rule_ref: null
affected_file: src/shared/feature-flags/static-feature-flags.ts
first_seen: 2026-12-27
last_seen: 2026-12-27
occurrences: 2
projects:
  - juz-ide-api-3
  - juz-ide-api-7
---

# DEV-infra-src-shared-feature-flags-static-feature-flags-ts

## Occurrences

- 2026-12-27 juz-ide-api-7 (TS-BETA-SIGNALS-001) run `wf_16aa12d8-370` warstwa `domain` — W klonie juz-ide-api-7 nie ma zainstalowanej zależności @juz-ide/flags-node, choć jest w package.json. Sonda powinna sprawdzać zgodność node_modules z lockfile przed przebiegiem.
- 2026-12-27 juz-ide-api-3 (TS-QJ-ADDRESS-DISCLOSURE-CONFIRM-001) run `wf_fa7632bb-fe2` warstwa `domain:domain` — Bramka typecheck czerwona, bo w node_modules jest @juz-ide/flags-node 0.1.2, a package.json i lockfile wymagają 0.2.0; przed bramką trzeba wykonać pnpm install.
