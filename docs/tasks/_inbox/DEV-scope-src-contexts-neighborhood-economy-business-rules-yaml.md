---
id: DEV-scope-src-contexts-neighborhood-economy-business-rules-yaml
status: proposed
trigger: agent_note
category: scope
sources:
  - orchestrate
rule_ref: null
affected_file: src/contexts/neighborhood-economy/BUSINESS_RULES.yaml
first_seen: 2026-12-17
last_seen: 2026-12-27
occurrences: 3
projects:
  - juz-ide-api-5
  - juz-ide-api-6
  - juz-ide-api-8
---

# DEV-scope-src-contexts-neighborhood-economy-business-rules-yaml

## Occurrences

- 2026-12-27 juz-ide-api-8 (TS-LEGAL-PIN-CONSENT-MOVE-GAPS-001) run `wf_1853674b-903` warstwa `testing:testing` — Kolumny testów w BUSINESS_RULES.yaml należą do jednostki application, implementer testów ich nie aktualizował.
- 2026-12-25 juz-ide-api-6 (TS-INFRA-FEATURE-FLAGS-SDK-001) run `wf_484546e6-a29` warstwa `application:consumers-application` — Stare nazwy flag zostały w BUSINESS_RULES.yaml, DOMAIN.md i komentarzu VO poza zakresem jednostki.
- 2026-12-17 juz-ide-api-5 (TS-SO-HIDDEN-EDIT-FREEZE-001) run `wf_d4383cb6-5aa` warstwa `testing:so-tests` — Rola test-implementer wymaga oznaczenia kolumn testów w BUSINESS_RULES.yaml, ale zakres jednostki obejmuje tylko pliki testów, więc wpisów nie uzupełniono.
