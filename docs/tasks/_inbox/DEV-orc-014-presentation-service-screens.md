---
id: DEV-orc-014-presentation-service-screens
status: proposed
trigger: halt
category: other
sources:
  - orchestrate
rule_ref: ORC-014
first_seen: 2026-12-23
last_seen: 2026-12-23
occurrences: 1
projects:
  - juz-ide-mobile-app-2
---

# DEV-orc-014-presentation-service-screens

## Occurrences

- 2026-12-23 juz-ide-mobile-app-2 (SERVICE-HIDDEN-STATE-001) run `wf_1aebe3c7-aca` warstwa `presentation:service-screens` — stack flutter: check 'flutter analyze' kończy EXIT:1 na samych info/warning z całego repo (2009 pozycji, 0 error), więc bramka nie przejdzie żadnym przebiegiem; obejście: --no-fatal-infos --no-fatal-warnings
