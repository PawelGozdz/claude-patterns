---
id: DEV-anz-layer-mismatch-presentation
status: proposed
trigger: analyze_note
category: plan
sources:
  - analyze
rule_ref: ANZ-LAYER-MISMATCH
first_seen: 2026-12-08
last_seen: 2026-12-08
occurrences: 1
projects:
  - juz-ide-mobile-app-1
---

# DEV-anz-layer-mismatch-presentation

## Occurrences

- 2026-12-08 juz-ide-mobile-app-1 (CONTENT-REPORT-CATEGORY-001) warstwa `presentation` — Warstwa presentation ma dirs 'presentation/', a nowe ekrany żyją w lib/ui/: bez ręcznych units brak właściciela, a hooki l10n, focus i riverpod filtrują po **/presentation/** i lib/ui nie sprawdzają
