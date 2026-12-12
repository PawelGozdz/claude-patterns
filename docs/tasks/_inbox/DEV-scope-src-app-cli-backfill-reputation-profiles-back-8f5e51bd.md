---
id: DEV-scope-src-app-cli-backfill-reputation-profiles-back-8f5e51bd
status: proposed
trigger: agent_note
category: scope
sources:
  - orchestrate
rule_ref: null
affected_file: src/app/cli/backfill-reputation-profiles/backfill-reputation-profiles.module.ts
first_seen: 2026-12-12
last_seen: 2026-12-12
occurrences: 1
projects:
  - juz-ide-api-6
---

# DEV-scope-src-app-cli-backfill-reputation-profiles-back-8f5e51bd

## Occurrences

- 2026-12-12 juz-ide-api-6 (TS-REP-PROFILE-INIT-001) run `wf_932c2750-66e` warstwa `testing:test-wiring-e2e` — Czerwony test wynika z błędu w module joba (brak providera SystemCryptoService), a jednostka testing:test-wiring-e2e ma w zakresie tylko __tests__/, więc poprawka musi trafić do warstwy, która jest właścicielem src/app/cli/.
