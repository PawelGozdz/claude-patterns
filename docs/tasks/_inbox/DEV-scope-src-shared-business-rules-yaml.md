---
id: DEV-scope-src-shared-business-rules-yaml
status: proposed
trigger: agent_note
category: scope
sources:
  - orchestrate
rule_ref: null
affected_file: src/shared/BUSINESS_RULES.yaml
first_seen: 2026-12-13
last_seen: 2026-12-23
occurrences: 3
projects:
  - juz-ide-api-3
  - juz-ide-api-6
---

# DEV-scope-src-shared-business-rules-yaml

## Occurrences

- 2026-12-23 juz-ide-api-6 (TS-GDPR-ERASURE-ROUTES-P2B-001) run `wf_3485cf56-f1a` warstwa `testing` — Drobne poprawki z analizy (BUSINESS_RULES.yaml, gdpr-privacy.md, pliki luk) leżą poza layers_scope warstw; wykonane dopiero krokiem docFixes
- 2026-12-23 juz-ide-api-6 (TS-GDPR-ERASURE-ROUTES-P2B-001) run `wf_3485cf56-f1a` warstwa `infrastructure` — Drobne poprawki z analizy (BUSINESS_RULES.yaml, gdpr-privacy.md, pliki luk) leżą poza layers_scope warstw; wykonane dopiero krokiem docFixes
- 2026-12-13 juz-ide-api-3 (TS-MOD-QUEUE-STATUS-NARROWING-001) run `wf_0fdc23a4-bb5` warstwa `testing:u-tests` — Rola test-implementer każe oznaczać testy w BUSINESS_RULES.yaml, a zakres jednostki to tylko __tests__.
