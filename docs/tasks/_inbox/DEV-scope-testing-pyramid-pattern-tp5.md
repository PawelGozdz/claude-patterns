---
id: DEV-scope-testing-pyramid-pattern-tp5
status: proposed
trigger: agent_note
category: scope
sources:
  - orchestrate
rule_ref: null
card: testing-pyramid-pattern
rule_id: TP5
affected_file: src/contexts/community-communication/BUSINESS_RULES.yaml
first_seen: 2026-12-16
last_seen: 2026-12-16
occurrences: 3
projects:
  - juz-ide-api-7
  - juz-ide-api-4
  - juz-ide-api-8
---

# DEV-scope-testing-pyramid-pattern-tp5

## Occurrences

- 2026-12-16 juz-ide-api-8 (TS-SEC-PENTEST-1214-EXPOSURE-001) run `wf_e3f2beeb-6b4` warstwa `testing:login-tests` — Znaczniki testów pending leżały poza katalogami warstwy testowej.
- 2026-12-16 juz-ide-api-4 (TS-MENTIONS-PROJECTION-LOSS-AFTER-OUTAGE-001) run `wf_50c943d9-921` warstwa `testing:acl-testy` — BR-MENT-008 nie wymienia nowych testów źródła, a plik reguł mentions jest poza zakresem jednostki.
- 2026-12-16 juz-ide-api-7 (TS-SEC-PENTEST-1214-INPUT-ERRORS-001) run `wf_17bb0218-f72` warstwa `testing:t-repro-rsvp` — Kolumn testów w BUSINESS_RULES.yaml nie zaktualizowano: zakres jednostki testowej obejmuje tylko katalogi __tests__.
