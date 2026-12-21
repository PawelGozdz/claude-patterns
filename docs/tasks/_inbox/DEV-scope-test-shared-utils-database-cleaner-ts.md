---
id: DEV-scope-test-shared-utils-database-cleaner-ts
status: proposed
trigger: agent_note
category: scope
sources:
  - orchestrate
rule_ref: null
affected_file: test/shared/utils/database-cleaner.ts
first_seen: 2026-12-13
last_seen: 2026-12-13
occurrences: 2
projects:
  - juz-ide-api-6
---

# DEV-scope-test-shared-utils-database-cleaner-ts

## Occurrences

- 2026-12-13 juz-ide-api-6 (TS-REP-TAGS-002) run `wf_36728684-d70` warstwa `testing:tests` — test/shared/utils/database-cleaner.ts leży poza katalogami zawężenia warstwy, ale lista poprawek wprost kazała go zmienić i testy L3 potrzebują słownika po cleanAll; dodałem tylko trzy tabele do listy zachowywanych.
- 2026-12-13 juz-ide-api-6 (TS-REP-TAGS-002) run `wf_36728684-d70` warstwa `testing:tests` — Współdzielony cleaner testowy kasuje nowe tabele referencyjne rating_tag_definitions, rating_tag_reasons i rating_tag_window_policy, więc po cleanAll() każdy spec L2/L3 tagów widzi pusty słownik. Plik leży poza zakresem warstwy; spec L2 obchodzi to ponownym seedem z migracji 375.
