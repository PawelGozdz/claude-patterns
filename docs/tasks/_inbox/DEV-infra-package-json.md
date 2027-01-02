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
last_seen: 2027-01-01
occurrences: 4
projects:
  - marketing-hub
  - juz-ide-api-test
  - juz-ide-api-6
  - juz-ide-api-3
---

# DEV-infra-package-json

## Occurrences

- 2027-01-01 juz-ide-api-3 (TS-TEST-SEED-GUARDS-001) run `wf_f4264e0e-4bd` warstwa `testing:recipe-bodies` — `pnpm openapi:generate` psuje się, gdy w dist/ zostaje stary katalog dist/src (tsc-alias kieruje do niego importy; skrypt build nie czyści dist), i wisi bez komunikatu końcowego, gdy Postgres i Redis instancji nie działają. Guardiany L1 czytające ignorowany przez gita openapi.json zależą od obu tych warunków.
- 2026-12-13 juz-ide-api-6 (TS-REP-TAGS-002) run `wf_36728684-d70` warstwa `testing:tests` — Hook block-unscoped-tests podpowiada skrypty `test:l1` i `test:unit`, których w package.json tego repo nie ma; testy jednostkowe z listą plików uruchamia `pnpm test <pliki>`.
- 2026-12-07 juz-ide-api-test (TS-TEST-LOAD-026) run `wf_1632f69e-78a` warstwa `final-gate` — Sonda bramki (typecheck, test, lint) nie obejmuje plików `.mjs` ani `.sh` w `test/_orchestrator/`, a ten przebieg zmienia prawie wyłącznie je, więc `checks.tests: pass` nic o nich nie mówi; analiza zadania też to odnotowuje.
- 2026-12-03 marketing-hub (TS-MH-008) warstwa `testing:pub-tests` — Sonda typecheck:api uruchomiona w PKGROOT=apps/api nie odbudowuje packages/contracts/dist (gitignorowany) i nie ma skryptu typecheck, więc czerwień ze starego dist (halt domain, pub-surface) i ślepy typecheck w warstwie testing (błędy wyszły dopiero w bramce końcowej).
