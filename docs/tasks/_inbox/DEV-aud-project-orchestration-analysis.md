---
id: DEV-aud-project-orchestration-analysis
status: proposed
dismissed_reason: >
  Naprawione 2026-10-30: TEMPLATE.md w auth, feature-flags, juz-ide-blog,
  nest-kit, pcu, personal-blog, platform i vytches-ddd zastąpiony szablonem z
  templates/task-analysis-template.md (w każdym diff zawierał tylko dodatki
  centrali: premises/card_conflict z ANL-049..051 i bundle_ack z ORC-142).
  Przyczyna powtarza się przy każdej zmianie szablonu centrali, bo kopie w
  projektach nie są odświeżane automatycznie. Nieodtwarzalne 2026-10-28:
  project-orchestration/analysis/TEMPLATE.md w juz-ide-blog zastąpiony szablonem
  z templates/task-analysis-template.md, audit-projects bez błędu.
trigger: setup_drift
category: config
sources:
  - audit
rule_ref: AUD-PROJECT-ORCHESTRATION-ANALYSIS
first_seen: 2026-10-14
last_seen: 2026-12-15
occurrences: 40
projects:
  - juz-ide-blog
  - personal-blog
  - aegis-flow
  - ai-gateway
  - ai-os-bot
  - auth
  - feature-flags
  - framework-polityczny
  - grant-flow
  - iam
  - juz-ide-api-1
  - juz-ide-api-2
  - juz-ide-api-3
  - juz-ide-api-4
  - juz-ide-mobile-app
  - marketing-hub
  - my-intelligence
  - nest-kit
  - pcu
  - platform
  - vytches-ddd
  - marketing-hub-ds-0.10
  - juz-ide-api-5
  - juz-ide-api-6
  - juz-ide-api-7
  - juz-ide-api-8
  - juz-ide-api-develop
  - juz-ide-api-test
  - juz-ide-mobile-app-1
  - juz-ide-mobile-app-2
  - juz-ide-mobile-app-3
  - juz-ide-mobile-app-develop
  - marketing-hub-deps
  - framework-polityczny-fp011
  - framework-polityczny-fp013
  - framework-polityczny-next-upgrade
  - ai-gateway-agw
reopened_at: 2026-11-09
reopened_from_status: dismissed
previous_dismissed_reason: >
  Naprawione 2026-10-20: TEMPLATE.md w personal-blog i juz-ide-blog
  zsynchronizowany z templates/task-analysis-template.md (brakowało pola
  telemetry_run); audit-projects czysty. Wystąpienie 2026-10-23 (19 projektów):
  przyczyną było nowe pole final_checks w templates/task-analysis-template.md
  (ORC-121), a TEMPLATE.md w projektach zostały zsynchronizowane z centralą;
  audit-projects czysty. Po każdej zmianie szablonu analizy trzeba
  zsynchronizować TEMPLATE.md w projektach.
---

# DEV-aud-project-orchestration-analysis

## Occurrences

- 2026-12-15 ai-gateway-agw — project-orchestration/analysis/TEMPLATE.md odbiega od centrali
- 2026-12-11 framework-polityczny-next-upgrade — project-orchestration/analysis/TEMPLATE.md odbiega od centrali
- 2026-12-11 framework-polityczny-fp013 — project-orchestration/analysis/TEMPLATE.md odbiega od centrali
- 2026-12-11 framework-polityczny-fp011 — project-orchestration/analysis/TEMPLATE.md odbiega od centrali
- 2026-12-04 marketing-hub-deps — project-orchestration/analysis/TEMPLATE.md odbiega od centrali
- 2026-11-25 juz-ide-mobile-app-develop — project-orchestration/analysis/TEMPLATE.md odbiega od centrali
- 2026-11-25 juz-ide-mobile-app-3 — project-orchestration/analysis/TEMPLATE.md odbiega od centrali
- 2026-11-25 juz-ide-mobile-app-2 — project-orchestration/analysis/TEMPLATE.md odbiega od centrali
- 2026-11-25 juz-ide-mobile-app-1 — project-orchestration/analysis/TEMPLATE.md odbiega od centrali
- 2026-11-25 juz-ide-api-test — project-orchestration/analysis/TEMPLATE.md odbiega od centrali
- 2026-11-25 juz-ide-api-develop — project-orchestration/analysis/TEMPLATE.md odbiega od centrali
- 2026-11-25 juz-ide-api-8 — project-orchestration/analysis/TEMPLATE.md odbiega od centrali
- 2026-11-25 juz-ide-api-7 — project-orchestration/analysis/TEMPLATE.md odbiega od centrali
- 2026-11-25 juz-ide-api-6 — project-orchestration/analysis/TEMPLATE.md odbiega od centrali
- 2026-11-25 juz-ide-api-5 — project-orchestration/analysis/TEMPLATE.md odbiega od centrali
- 2026-11-09 marketing-hub-ds-0.10 — project-orchestration/analysis/TEMPLATE.md odbiega od centrali
- 2026-11-09 auth — project-orchestration/analysis/TEMPLATE.md odbiega od centrali
- 2026-10-30 auth — project-orchestration/analysis/TEMPLATE.md odbiega od centrali
- 2026-10-26 juz-ide-blog — project-orchestration/analysis/TEMPLATE.md odbiega od centrali
- 2026-10-23 vytches-ddd — project-orchestration/analysis/TEMPLATE.md odbiega od centrali
- 2026-10-23 platform — project-orchestration/analysis/TEMPLATE.md odbiega od centrali
- 2026-10-23 pcu — project-orchestration/analysis/TEMPLATE.md odbiega od centrali
- 2026-10-23 nest-kit — project-orchestration/analysis/TEMPLATE.md odbiega od centrali
- 2026-10-23 my-intelligence — project-orchestration/analysis/TEMPLATE.md odbiega od centrali
- 2026-10-23 marketing-hub — project-orchestration/analysis/TEMPLATE.md odbiega od centrali
- 2026-10-23 juz-ide-mobile-app — project-orchestration/analysis/TEMPLATE.md odbiega od centrali
- 2026-10-23 juz-ide-api-4 — project-orchestration/analysis/TEMPLATE.md odbiega od centrali
- 2026-10-23 juz-ide-api-3 — project-orchestration/analysis/TEMPLATE.md odbiega od centrali
- 2026-10-23 juz-ide-api-2 — project-orchestration/analysis/TEMPLATE.md odbiega od centrali
- 2026-10-23 juz-ide-api-1 — project-orchestration/analysis/TEMPLATE.md odbiega od centrali
- 2026-10-23 iam — project-orchestration/analysis/TEMPLATE.md odbiega od centrali
- 2026-10-23 grant-flow — project-orchestration/analysis/TEMPLATE.md odbiega od centrali
- 2026-10-23 framework-polityczny — project-orchestration/analysis/TEMPLATE.md odbiega od centrali
- 2026-10-23 feature-flags — project-orchestration/analysis/TEMPLATE.md odbiega od centrali
- 2026-10-23 auth — project-orchestration/analysis/TEMPLATE.md odbiega od centrali
- 2026-10-23 ai-os-bot — project-orchestration/analysis/TEMPLATE.md odbiega od centrali
- 2026-10-23 ai-gateway — project-orchestration/analysis/TEMPLATE.md odbiega od centrali
- 2026-10-23 aegis-flow — project-orchestration/analysis/TEMPLATE.md odbiega od centrali
- 2026-10-14 personal-blog — project-orchestration/analysis/TEMPLATE.md odbiega od centrali
- 2026-10-14 juz-ide-blog — project-orchestration/analysis/TEMPLATE.md odbiega od centrali
