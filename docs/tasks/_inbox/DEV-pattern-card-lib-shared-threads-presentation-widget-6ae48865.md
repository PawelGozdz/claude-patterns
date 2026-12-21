---
id: DEV-pattern-card-lib-shared-threads-presentation-widget-6ae48865
status: proposed
trigger: agent_note
category: pattern_card
sources:
  - orchestrate
rule_ref: null
card: localization-pattern
affected_file: lib/shared/threads/presentation/widgets/questions_section.dart
first_seen: 2026-12-16
last_seen: 2026-12-16
occurrences: 1
projects:
  - juz-ide-mobile-app-3
---

# DEV-pattern-card-lib-shared-threads-presentation-widget-6ae48865

## Occurrences

- 2026-12-16 juz-ide-mobile-app-3 (APP-GLOBAL-ERRORS-001) run `wf_3b8d8d91-d26` warstwa `presentation:sections-threads` — Karta lokalizacji obejmuje tylko lib/features/*/presentation, a D9 nie rozstrzyga, gdzie mają żyć teksty widgetów w lib/shared/*/presentation; questions_section.dart dostał polskie teksty z JzSectionErrorTexts obok l10n.
