---
id: DEV-pattern-card-infra-scripts-maintenance-sh
status: proposed
trigger: agent_note
category: pattern_card
sources:
  - orchestrate
rule_ref: null
affected_file: infra/scripts/maintenance.sh
first_seen: 2026-12-13
last_seen: 2026-12-13
occurrences: 2
projects:
  - juz-ide-api-4
---

# DEV-pattern-card-infra-scripts-maintenance-sh

## Occurrences

- 2026-12-13 juz-ide-api-4 (TS-INFRA-MAINTENANCE-MODE-001) run `wf_4d62ca46-a64` — Żadna z 16 przekazanych kart nie obejmuje skryptów bash, Bicepa ani GitHub Actions (maskowanie sekretów, higiena logów az, publiczne kontenery blob). Ocenę oparłem na SI5, logger N4 i SEP5 z kart oraz na TM T3 z dokumentacji projektu.
- 2026-12-13 juz-ide-api-4 (TS-INFRA-MAINTENANCE-MODE-001) run `wf_4d62ca46-a64` warstwa `infrastructure:przelacznik` — Jednostka obejmuje tylko bash i Bicep, a wstrzyknięte 16 kart reguł dotyczy kodu TypeScript (handlery, ACL, outbox, geo); żadna nie opisuje skryptów operacyjnych ani IaC, więc ocena opiera się na D2/D10 i ogólnych regułach o sekretach i logach.
