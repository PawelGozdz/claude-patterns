---
id: DEV-agent_note-warstwa-testing-testy-skryptow-obejmuje-testy-skry
status: proposed
trigger: agent_note
category: pattern_card
sources:
  - orchestrate
rule_ref: null
card: testing-pyramid-pattern_summary
first_seen: 2026-12-13
last_seen: 2026-12-13
occurrences: 1
projects:
  - juz-ide-api-4
---

# DEV-agent_note-warstwa-testing-testy-skryptow-obejmuje-testy-skry

## Occurrences

- 2026-12-13 juz-ide-api-4 (TS-INFRA-MAINTENANCE-MODE-001) run `wf_4d62ca46-a64` warstwa `testing:testy-skryptow` — Warstwa testing:testy-skryptow obejmuje testy skryptów bash i workflow, a z 16 przekazanych kart większość dotyczy kodu DDD (handlery, ACL, outbox, geo) i nie ma tu zastosowania; brak karty dla testów skryptów wdrożeniowych. Katalog warstwy (__tests__/) nie odpowiada też faktycznemu położeniu testów (scripts/).
