---
id: DEV-anz-stage-skipped
status: proposed
expired_at: 2026-12-07
trigger: analyze_gate
category: config
sources:
  - analyze
rule_ref: ANZ-STAGE-SKIPPED
first_seen: 2026-11-05
last_seen: 2026-12-30
occurrences: 3
projects:
  - ai-gateway
  - juz-ide-api-test
  - juz-ide-api-3
reopened_at: 2026-12-27
reopened_from_status: expired
---

# DEV-anz-stage-skipped

## Occurrences

- 2026-12-30 juz-ide-api-3 (TS-CC-EVENT-HIDDEN-EDIT-FREEZE-001) — runtime.yml analyze.panel stage threat-model: regex when nie łapie słów o moderacji (ukryte, moderator, moderation); przy obejściu moderacji slot wszedł tylko ręcznie (ANL-020)
- 2026-12-27 juz-ide-api-test (TS-PERF-LIST-SINGLE-QUERY-001) — runtime.yml analyze.panel threat-model: wyrażenie when nie obejmuje zmian predykatów widoczności ani total na listach (widoczność|widocz) — stage nie pasował mimo widocznego ryzyka wycieku
- 2026-11-05 ai-gateway (TS-AIG-123) — Regex when: slotu threat-model (aig-panel) nie trafia w pat|tls|certyfik|dns|klucz|poświadcz; task o tokenie w pliku i wystawieniu dev uruchomiony ręcznie wg ANL-020
