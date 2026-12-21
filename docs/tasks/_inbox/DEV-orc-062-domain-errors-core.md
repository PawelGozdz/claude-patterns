---
id: DEV-orc-062-domain-errors-core
status: proposed
trigger: blocked_by_prior
category: other
sources:
  - orchestrate
rule_ref: ORC-062
first_seen: 2026-12-14
last_seen: 2026-12-14
occurrences: 1
projects:
  - juz-ide-mobile-app-3
---

# DEV-orc-062-domain-errors-core

## Occurrences

- 2026-12-14 juz-ide-mobile-app-3 (APP-GLOBAL-ERRORS-001) run `wf_69e16150-320` warstwa `domain:errors-core` — Bloki clean-arch wpisują 'flutter analyze' jako check; EXIT:1 z samych info/warning zastanych w repo (2185 zgłoszeń, 0 error) zatrzymał warstwę jako BLOCKED_BY_PRIOR. Obejście: --overrides z --no-fatal-infos --no-fatal-warnings.
