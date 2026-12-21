---
id: DEV-anz-layer-mismatch-presentation
status: proposed
trigger: analyze_note
category: plan
sources:
  - analyze
rule_ref: ANZ-LAYER-MISMATCH
first_seen: 2026-12-08
last_seen: 2026-12-13
occurrences: 2
projects:
  - juz-ide-mobile-app-1
  - juz-ide-mobile-app-2
---

# DEV-anz-layer-mismatch-presentation

## Occurrences

- 2026-12-13 juz-ide-mobile-app-2 (APP-HOTFIX-CONTRACT-001) warstwa `presentation` — runtime.yml warstwa presentation ma dirs [presentation/], a ekrany kanwy leżą w lib/ui/screens — bez ręcznych units żadna warstwa ich nie obejmuje; dodatkowo sonda warstwy domain nie uruchamia build_runner po zmianie encji freezed (implementer bez Bash)
- 2026-12-08 juz-ide-mobile-app-1 (CONTENT-REPORT-CATEGORY-001) warstwa `presentation` — Warstwa presentation ma dirs 'presentation/', a nowe ekrany żyją w lib/ui/: bez ręcznych units brak właściciela, a hooki l10n, focus i riverpod filtrują po **/presentation/** i lib/ui nie sprawdzają
