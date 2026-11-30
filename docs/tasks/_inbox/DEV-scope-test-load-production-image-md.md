---
id: DEV-scope-test-load-production-image-md
status: proposed
trigger: agent_note
category: scope
sources:
  - orchestrate
rule_ref: null
affected_file: test/load/PRODUCTION-IMAGE.md
first_seen: 2026-11-29
last_seen: 2026-11-29
occurrences: 2
projects:
  - juz-ide-api-test
---

# DEV-scope-test-load-production-image-md

## Occurrences

- 2026-11-29 juz-ide-api-test (TS-TEST-LOAD-020) run `wf_ab9db244-2f1` warstwa `testing:open-profile` — Zawężone layers_scope jednostki open-profile nie obejmuje load-ab-plan.mjs (druga stała D11_LABEL) ani PRODUCTION-IMAGE.md, choć drobna poprawka z analizy wskazuje ten plik
- 2026-11-29 juz-ide-api-test (TS-TEST-LOAD-020) warstwa `testing:queue` — layers_scope jednostki queue zawęził zakres do 7 plików; poprawka dokumentu PRODUCTION-IMAGE.md (minor_fixes z analizy) i wpięcie queue-depth w load-run-recorded.sh poza zakresem, wykonane dopiero w innej jednostce
