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
last_seen: 2027-01-01
occurrences: 5
projects:
  - juz-ide-api-1
  - juz-ide-api-8
  - juz-ide-api-7
  - juz-ide-api-3
---

# DEV-infra-src-app-cli-generate-openapi-generate-openapi-cli-ts

## Occurrences

- 2027-01-01 juz-ide-api-3 (TS-TEST-SEED-GUARDS-001) run `wf_f4264e0e-4bd` warstwa `testing:recipe-bodies` — pnpm openapi:generate kończy się 'Class extends value undefined is not a constructor or null', więc openapi.json (27.12) jest nieświeży i strażnik ciał przepisów ma 8 czerwonych pozycji.
- 2026-12-27 juz-ide-api-7 (TS-BETA-SIGNALS-001) run `wf_3a5935a0-d12` warstwa `infrastructure:disclosure-fields` — pnpm openapi:generate bez działającego Redisa dostaje ECONNREFUSED i zawisa zamiast się zakończyć
- 2026-12-23 juz-ide-api-7 (TS-SP-PRICING-OUTAGE-WRITES-5XX-001) run `wf_b09d6fb0-e6c` warstwa `infrastructure:api` — pnpm openapi:generate nie działa na świeżym buildzie: przepisanie aliasów w dist wskazuje nieistniejące ścieżki (MODULE_NOT_FOUND), generator wymaga też Postgresa i Redisa; obejście: shim i tymczasowe kontenery
- 2026-12-16 juz-ide-api-8 (TS-SEC-PENTEST-1216-LEFTOVERS-001) run `wf_8b577201-b63` warstwa `infrastructure:http-edge` — `pnpm openapi:generate` pada z 'Class extends value undefined': zbudowany CLI ładuje dist/src/app.module.js, pozostałość buildu z 2026-11-07. Po obejściu tego w dist zostaje nieprzepisany import '@shared/validation/image-url-allowlist' (przyczyny nie ustalałem, na czystym dist nie sprawdzałem), a generacja wymaga działającego Redisa (instancja 8: port 6398 był wyłączony).
- 2026-12-16 juz-ide-api-1 (TS-API-MOBILE-CONTRACT-AUDIT-001) run `wf_ab5e9c6c-b15` warstwa `infrastructure:groups-infra` — `pnpm openapi:generate` nie działa w tym checkoutcie: stary `dist/src/` (lipiec) zatruwa rozwiązywanie aliasów przez tsc-alias, a generator wymaga działających Postgresa i Redisa; schemat wygenerowano zastępczo w trybie `preview` Nesta ze skryptu w scratchpadzie.
