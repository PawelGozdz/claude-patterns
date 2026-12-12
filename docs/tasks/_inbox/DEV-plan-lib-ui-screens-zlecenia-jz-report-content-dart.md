---
id: DEV-plan-lib-ui-screens-zlecenia-jz-report-content-dart
status: proposed
trigger: agent_note
category: plan
sources:
  - orchestrate
rule_ref: null
affected_file: lib/ui/screens/zlecenia/jz_report_content.dart
first_seen: 2026-12-08
last_seen: 2026-12-08
occurrences: 1
projects:
  - juz-ide-mobile-app-1
---

# DEV-plan-lib-ui-screens-zlecenia-jz-report-content-dart

## Occurrences

- 2026-12-08 juz-ide-mobile-app-1 (CONTENT-REPORT-CATEGORY-001) run `wf_e3f4c26c-0ee` warstwa `presentation:wiring` — D10 każe trzymać teksty w JzPostTexts, ale jz_post_texts.dart leży poza zakresem jednostki wiring, więc nazwy typu treści 'Zlecenie' i 'Wydarzenie' są w JzReportSubjectTypes w jz_report_content.dart.
