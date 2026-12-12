---
id: DEV-pattern-card-lib-core-router-app-router-dart
status: proposed
trigger: agent_note
category: pattern_card
sources:
  - orchestrate
rule_ref: null
card: riverpod-state-pattern
affected_file: lib/core/router/app_router.dart
first_seen: 2026-12-12
last_seen: 2026-12-12
occurrences: 1
projects:
  - juz-ide-mobile-app-2
---

# DEV-pattern-card-lib-core-router-app-router-dart

## Occurrences

- 2026-12-12 juz-ide-mobile-app-2 (APP-ERROR-RESILIENCE-001) run `wf_d98eff8c-c49` warstwa `presentation:fallback-exit` — Wzorzec Riverpod opisuje API 2.x, a projekt ma flutter_riverpod 3.1.0, który (wg implementera, niesprawdzone uruchomieniem) opakowuje błąd providera w ProviderException; zgłoszenie z app_router.dart może mieć reason 'ProviderException' zamiast typu pierwotnego błędu.
