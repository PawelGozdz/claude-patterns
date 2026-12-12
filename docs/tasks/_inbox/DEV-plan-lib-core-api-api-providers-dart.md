---
id: DEV-plan-lib-core-api-api-providers-dart
status: proposed
trigger: agent_note
category: plan
sources:
  - orchestrate
rule_ref: null
affected_file: lib/core/api/api_providers.dart
first_seen: 2026-12-10
last_seen: 2026-12-10
occurrences: 1
projects:
  - juz-ide-mobile-app-2
---

# DEV-plan-lib-core-api-api-providers-dart

## Occurrences

- 2026-12-10 juz-ide-mobile-app-2 (RETRY-INTERCEPTOR-UNSAFE-POST-409-001) run `wf_4be38907-f36` warstwa `data:retry-core` — W authDioProvider i publicDioProvider RetryInterceptor stoi przed ErrorInterceptor przy validateStatus<500, więc 409/408/429 nie dociera do retry; test charakteryzujący 409 na pełnym łańcuchu nie napisany
