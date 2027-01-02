---
id: DEV-pattern-card-repository-pattern-summary-rp2
status: proposed
trigger: agent_note
category: pattern_card
sources:
  - orchestrate
rule_ref: null
card: repository-pattern_summary
rule_id: RP2
first_seen: 2026-11-30
last_seen: 2026-12-31
occurrences: 7
projects:
  - juz-ide-api-5
  - juz-ide-api-6
  - juz-ide-api-3
affected_file: src/contexts/auth/infrastructure/repositories/historical-pii-erasure-kysely.repository.ts
---

# DEV-pattern-card-repository-pattern-summary-rp2

## Occurrences

- 2026-12-31 juz-ide-api-6 (TS-GDPR-ERASURE-ACCOUNT-COMPLETENESS-001) run `wf_f9049e0e-daa` warstwa `infrastructure:erasure-geo-repo` — RP2-EXCEPTION nie rozstrzyga adaptera, który przepisuje zaszyfrowaną historię zdarzeń; wpis w Wyjątkach leży w claude-patterns, poza zakresem warstwy.
- 2026-12-31 juz-ide-api-6 (TS-GDPR-ERASURE-ACCOUNT-COMPLETENESS-001) run `wf_f9049e0e-daa` warstwa `application:erasure-geo` — Karta nie mówi, czy port węższego zapisu może leżeć w application/interfaces, jak inne porty geographic-auth.
- 2026-12-16 juz-ide-api-3 (TS-GDPR-LOCAL-SHARES-ERASURE-FOLLOWUP-001) run `wf_ccb31cb0-04e` warstwa `infrastructure:infrastructure` — RP2 wymaga dla węższego zapisu bez agregatu także wpisu w sekcji „Wyjątki” pełnego wzorca, który leży poza repo projektu i poza zakresem warstwy. Nie sprawdziłem, czy wpis dla LocalShareCreatorContentErasureKyselyRepository tam jest (wpis w BUSINESS_RULES.yaml jest).
- 2026-12-12 juz-ide-api-6 (TS-REP-PROFILE-INIT-001) run `wf_dc84d58b-018` warstwa `infrastructure:infra-repo-wiring` — RP2 wymaga wpisu w sekcji 'Wyjątki' pełnego wzorca, a prompt weryfikatora zabrania czytać pełne wzorce, więc tego warunku nie da się sprawdzić z karty.
- 2026-12-03 juz-ide-api-5 (TS-GDPR-SP-PROFILE-CONTENT-ERASURE-001) run `wf_6532c6c5-af1` — Karta RP2 nie rozstrzyga przypadku wezszego zapisu bez agregatu (port + adapter UPDATE po wlascicielu, decyzje D2/D3); drugi taki adapter z RP2-EXCEPTION w repo, a wpis w sekcji Wyjatki pelnego wzorca jest nie do sprawdzenia z tego repozytorium.
- 2026-12-03 juz-ide-api-6 (TS-SEC-100-B) run `wf_880e6509-ac0` warstwa `infrastructure:erasure-repository` — RP2 nie rozstrzyga, czy adapter portu aplikacji nad tabelami technicznymi (domain_events/outbox, bez agregatu i kolumny version) w infrastructure/repositories/ musi rozszerzać BaseKyselyRepository. Dopisano RP2-EXCEPTION; wpis w sekcji Wyjątki wzorca jest krokiem ręcznym poza repo.
- 2026-11-30 juz-ide-api-5 (TS-EVENTS-VENUE-POINT-MITIGATION-001) run `wf_8f0dee19-550` warstwa `infrastructure:sol-infrastruktura` — Wpis RP2-EXCEPTION dla place-point-salt.kysely.repository.ts w sekcji Wyjątki pełnego wzorca wymaga zmiany w claude-patterns (poza repo).
