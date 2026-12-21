---
id: DEV-scope-lib-core-ui-components-residence-selector-dart
status: proposed
trigger: agent_note
category: scope
sources:
  - orchestrate
rule_ref: null
affected_file: lib/core/ui/components/residence_selector.dart
first_seen: 2026-12-16
last_seen: 2026-12-16
occurrences: 1
projects:
  - juz-ide-mobile-app-3
---

# DEV-scope-lib-core-ui-components-residence-selector-dart

## Occurrences

- 2026-12-16 juz-ide-mobile-app-3 (APP-GLOBAL-ERRORS-001) run `wf_3b8d8d91-d26` warstwa `presentation:sections-offers-residence` — Nieużywany dziś widget ResidenceSelector ponawia loadResidences przy !hasLoaded && !isLoading; po zmianie (anulowanie zostawia hasLoaded=false) przy powtarzającym się anulowaniu mógłby wejść w pętlę, gdyby został użyty.
