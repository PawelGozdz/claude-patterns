---
id: DEV-test-src-app-cli-shared-tests-app-module-cli-jobs-g-36dcf0b4
status: proposed
trigger: agent_note
category: test
sources:
  - orchestrate
rule_ref: null
affected_file: src/app/cli/shared/__tests__/app-module-cli-jobs.guardian.spec.ts
first_seen: 2026-12-12
last_seen: 2026-12-12
occurrences: 1
projects:
  - juz-ide-api-6
---

# DEV-test-src-app-cli-shared-tests-app-module-cli-jobs-g-36dcf0b4

## Occurrences

- 2026-12-12 juz-ide-api-6 (TS-REP-PROFILE-INIT-001) run `wf_ecb920c9-aa0` warstwa `testing:test-wiring-e2e` — Polecenie 'dopisz do SHARED_DEPENDENCY_TOKENS, nie zmieniaj logiki' było niewykonalne: guardian wyprowadza handlery joba z importów `*Handler` bez tej listy, a test żywotności liczy tylko `provide:`. Zmieniłem jedną instrukcję w deriveJobSymbols, żeby wpis działał także dla importowanej klasy.
