---
id: DEV-infra-package-json
status: proposed
trigger: agent_note
category: infra
sources:
  - orchestrate
rule_ref: null
affected_file: package.json
first_seen: 2026-12-03
last_seen: 2026-12-07
occurrences: 2
projects:
  - marketing-hub
  - juz-ide-api-test
---

# DEV-infra-package-json

## Occurrences

- 2026-12-07 juz-ide-api-test (TS-TEST-LOAD-026) run `wf_1632f69e-78a` warstwa `final-gate` — Sonda bramki (typecheck, test, lint) nie obejmuje plików `.mjs` ani `.sh` w `test/_orchestrator/`, a ten przebieg zmienia prawie wyłącznie je, więc `checks.tests: pass` nic o nich nie mówi; analiza zadania też to odnotowuje.
- 2026-12-03 marketing-hub (TS-MH-008) warstwa `testing:pub-tests` — Sonda typecheck:api uruchomiona w PKGROOT=apps/api nie odbudowuje packages/contracts/dist (gitignorowany) i nie ma skryptu typecheck, więc czerwień ze starego dist (halt domain, pub-surface) i ślepy typecheck w warstwie testing (błędy wyszły dopiero w bramce końcowej).
