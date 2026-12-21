---
id: DEV-orc-088-domain-job-location
status: proposed
trigger: halt
category: config
sources:
  - orchestrate
rule_ref: ORC-088
first_seen: 2026-12-13
last_seen: 2026-12-13
occurrences: 1
projects:
  - juz-ide-mobile-app-3
---

# DEV-orc-088-domain-job-location

## Occurrences

- 2026-12-13 juz-ide-mobile-app-3 (APP-JOBS-DISTANCE-LABELS-001) run `wf_d0f264d1-77e` warstwa `domain:job-location` — Blok clean-arch: literalny check 'flutter analyze' kończy się kodem 1 przy samych zastanych info/warning (2187 pozycji, 0 error), więc warstwa stanęła z cause=code. Obejście: --overrides z --no-fatal-infos --no-fatal-warnings dla warstw i finalGate.
