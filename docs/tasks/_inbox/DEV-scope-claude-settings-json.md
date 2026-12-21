---
id: DEV-scope-claude-settings-json
status: proposed
trigger: agent_note
category: scope
sources:
  - orchestrate
rule_ref: null
affected_file: .claude/settings.json
first_seen: 2026-12-14
last_seen: 2026-12-14
occurrences: 1
projects:
  - juz-ide-mobile-app-2
---

# DEV-scope-claude-settings-json

## Occurrences

- 2026-12-14 juz-ide-mobile-app-2 (APP-START-BOARD-001) run `wf_21021002-655` warstwa `final-gate` — W drzewie jest niezwiązana z taskiem zmiana .claude/settings.json (usunięty hook SessionStart), brudna już przed przebiegiem; nie powinna trafić do stage'a ani commita tego zadania.
