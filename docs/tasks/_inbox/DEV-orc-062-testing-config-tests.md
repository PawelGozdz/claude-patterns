---
id: DEV-orc-062-testing-config-tests
status: proposed
trigger: blocked_by_prior
category: plan
sources:
  - orchestrate
rule_ref: ORC-062
first_seen: 2026-12-04
last_seen: 2026-12-04
occurrences: 1
projects:
  - juz-ide-api-1
---

# DEV-orc-062-testing-config-tests

## Occurrences

- 2026-12-04 juz-ide-api-1 (TS-INFRA-RELEASE-002) run `wf_1a52f2f6-c69` warstwa `testing:config-tests` — testing:config-tests: guardian D5 czerwony, bo env-layer (bicep) nie dostarcza APP_URL, REDIS_ENCRYPTION_SALT, AZURE_CONTENT_SAFETY_*, AZURE_STORAGE_*; zakres jednostki env-layer nie obejmował tych zmiennych w analizie
