---
id: DEV-anz-hook-false-positive
status: proposed
trigger: analyze_note
category: other
sources:
  - analyze
rule_ref: ANZ-HOOK-FALSE-POSITIVE
first_seen: 2026-12-16
last_seen: 2026-12-16
occurrences: 1
projects:
  - juz-ide-api-6
---

# DEV-anz-hook-false-positive

## Occurrences

- 2026-12-16 juz-ide-api-6 (TS-DISC-EDIT-REMODERATION-001) — Hook block-unscoped-tests zablokowal zapis pliku markdown przez Bash heredoc: polskie slowo 'jest' w tresci dokumentu uznal za wywolanie runnera testow. Powinien pomijac tresc heredoc albo dopasowywac tylko pozycje polecenia.
