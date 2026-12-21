---
id: DEV-scope-infra-scripts-maintenance-function-test-sh
status: proposed
trigger: agent_note
category: scope
sources:
  - orchestrate
rule_ref: null
affected_file: infra/scripts/maintenance-function-test.sh
first_seen: 2026-12-13
last_seen: 2026-12-13
occurrences: 1
projects:
  - juz-ide-api-4
---

# DEV-scope-infra-scripts-maintenance-function-test-sh

## Occurrences

- 2026-12-13 juz-ide-api-4 (TS-INFRA-MAINTENANCE-MODE-001) run `wf_4d62ca46-a64` warstwa `testing:testy-skryptow` — maintenance-function-test.sh: gdy odczyt po zapisie (drugi GET preferencji) zwróci błąd, `call` kończy skrypt przed przywróceniem, więc konto testowe zostaje ze zmienionym przełącznikiem SOCIAL. Skrypt jest poza tą warstwą i nie był zmieniany; nowy test sprawdza obecne zachowanie (ostatnim żądaniem jest ten GET).
