---
id: DEV-agent_note-nieaktualne-gitignorowane-freezed-dart-k-ad-y-s
status: proposed
trigger: agent_note
category: infra
sources:
  - orchestrate
rule_ref: null
first_seen: 2026-12-16
last_seen: 2026-12-16
occurrences: 1
projects:
  - juz-ide-mobile-app-3
---

# DEV-agent_note-nieaktualne-gitignorowane-freezed-dart-k-ad-y-s

## Occurrences

- 2026-12-16 juz-ide-mobile-app-3 (APP-GLOBAL-ERRORS-001) run `wf_bebcaab0-5a5` warstwa `presentation:load-states` — Nieaktualne, gitignorowane *.freezed.dart kładły sondę (error w token_transaction.dart); implementer bez Bash nie regeneruje Freezed po zmianie stanu. Obejście: kontrola warstwy z build_runner.
