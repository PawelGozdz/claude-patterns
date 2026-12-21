---
id: DEV-infra-src-app-cli-generate-openapi-generate-openapi-cli-ts
status: proposed
trigger: agent_note
category: infra
sources:
  - orchestrate
rule_ref: null
affected_file: src/app/cli/generate-openapi/generate-openapi.cli.ts
first_seen: 2026-12-16
last_seen: 2026-12-16
occurrences: 2
projects:
  - juz-ide-api-1
  - juz-ide-api-8
---

# DEV-infra-src-app-cli-generate-openapi-generate-openapi-cli-ts

## Occurrences

- 2026-12-16 juz-ide-api-8 (TS-SEC-PENTEST-1216-LEFTOVERS-001) run `wf_8b577201-b63` warstwa `infrastructure:http-edge` — `pnpm openapi:generate` pada z 'Class extends value undefined': zbudowany CLI ładuje dist/src/app.module.js, pozostałość buildu z 2026-11-07. Po obejściu tego w dist zostaje nieprzepisany import '@shared/validation/image-url-allowlist' (przyczyny nie ustalałem, na czystym dist nie sprawdzałem), a generacja wymaga działającego Redisa (instancja 8: port 6398 był wyłączony).
- 2026-12-16 juz-ide-api-1 (TS-API-MOBILE-CONTRACT-AUDIT-001) run `wf_ab5e9c6c-b15` warstwa `infrastructure:groups-infra` — `pnpm openapi:generate` nie działa w tym checkoutcie: stary `dist/src/` (lipiec) zatruwa rozwiązywanie aliasów przez tsc-alias, a generator wymaga działających Postgresa i Redisa; schemat wygenerowano zastępczo w trybie `preview` Nesta ze skryptu w scratchpadzie.
