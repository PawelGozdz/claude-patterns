---
id: DEV-anz-answer-delegate
status: proposed
trigger: analyze_gate
category: config
sources:
  - analyze
rule_ref: ANZ-ANSWER-DELEGATE
first_seen: 2026-12-27
last_seen: 2026-12-27
occurrences: 1
projects:
  - juz-ide-api-1
---

# DEV-anz-answer-delegate

## Occurrences

- 2026-12-27 juz-ide-api-1 (TS-SEC-SCRIPT-PASSWORDS-001) — orchestrate-prepare.mjs i verify-answer-sources przyjmują answered_by tylko auto|human; brak wartości dla odpowiedzi orkiestratora z delegacji właściciela
