---
id: DEV-agent_note-implementer-flutter-implementer-nie-ma-basha-a-so
status: proposed
trigger: agent_note
category: infra
sources:
  - orchestrate
rule_ref: null
first_seen: 2026-12-09
last_seen: 2026-12-09
occurrences: 1
projects:
  - juz-ide-mobile-app-3
---

# DEV-agent_note-implementer-flutter-implementer-nie-ma-basha-a-so

## Occurrences

- 2026-12-09 juz-ide-mobile-app-3 (GEO-ADDRESS-429-REQUIRES-RESIDENCE-001) run `wf_80af8e54-7eb` warstwa `presentation:geo-presentation` — Implementer flutter-implementer nie ma Basha, a sonda nie uruchamia build_runner: po zmianie klas Freezed pliki .freezed.dart (gitignorowane) są nieaktualne i analyze/testy są czerwone mimo poprawnego kodu; dodatkowo gołe 'flutter analyze' kończy exit 1 przez ~2270 starych infosów, więc sonda jest zawsze czerwona (obejście: --overrides z --no-fatal-infos --no-fatal-warnings)
