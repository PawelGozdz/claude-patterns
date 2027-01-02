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
last_seen: 2026-12-31
occurrences: 10
projects:
  - juz-ide-api-7
  - juz-ide-api-4
  - juz-ide-api-8
  - juz-ide-api-3
  - juz-ide-api-2
  - juz-ide-api-1
---

# DEV-scope-testing-pyramid-pattern-tp5

## Occurrences

- 2026-12-31 juz-ide-api-7 (TS-MOD-REPORTER-OUTCOME-001) run `wf_c9ef4c36-d09` warstwa `testing:testy` — Zakres warstwy testów to __tests__/, ale rola i TP5 wymagają aktualizacji kolumn testów w BUSINESS_RULES.yaml; zmieniłem tylko te linie w auth, engagement i push-notifications. Poprawki drobne w docs/ pominięte jako spoza zakresu warstwy.
- 2026-12-31 juz-ide-api-2 (TS-AUTH-DEACTIVATED-SSE-STREAM-001) run `wf_fe1f5455-9a7` warstwa `testing:stream-proof` — Zakres warstwy testów nie obejmuje BUSINESS_RULES.yaml, więc kolumny testów nowej reguły zostały bez aktualizacji w tej jednostce.
- 2026-12-30 juz-ide-api-1 (TS-GP-HIDDEN-EDIT-RESTORE-001) run `wf_9600bc99-7a4` warstwa `testing:testing` — Markery test_coverage w BUSINESS_RULES.yaml należą do jednostki domain i są poza zakresem warstwy testing, która pisze testy.
- 2026-12-27 juz-ide-api-4 (TS-AUTH-UNVERIFIED-RESIDENCE-PUBLISH-001) run `wf_77866213-1e1` warstwa `testing:tests` — Markery testów w BUSINESS_RULES.yaml poza layers_scope jednostki tests
- 2026-12-27 juz-ide-api-1 (TS-SEC-ENCRYPTION-KEY-001) run `wf_78b6dd37-036` warstwa `testing:tests` — BUSINESS_RULES.yaml poza zakresem warstwy testów, lista tests reguły pusta w trakcie warstwy
- 2026-12-24 juz-ide-api-2 (TS-QJ-VENUE-ADDRESS-ERASURE-001) run `wf_aab868fc-626` warstwa `testing:testy` — BR-QJ-CONTENT-ERASURE-001 nie ma znaczników testów: BUSINESS_RULES.yaml leży poza zawężonym zakresem warstwy testów. Osobno: save() oferty bez eventów po kasowaniu kończy się sukcesem, wbrew zapisowi w kontrakcie portu o kontroli wersji (wpływ na dane niezweryfikowany).
- 2026-12-23 juz-ide-api-3 (TS-API-ACTOR-PROFILES-DB-ERROR-001) run `wf_850dd5d3-0a9` warstwa `testing:actor-profiles-tests` — Ewentualnych markerów testów L2/L3 przy BR-AUTHZ-ACTORPROFILES-001 nie uzupełniłem, bo BUSINESS_RULES.yaml należy do zakresu innej jednostki.
- 2026-12-16 juz-ide-api-8 (TS-SEC-PENTEST-1214-EXPOSURE-001) run `wf_e3f2beeb-6b4` warstwa `testing:login-tests` — Znaczniki testów pending leżały poza katalogami warstwy testowej.
- 2026-12-16 juz-ide-api-4 (TS-MENTIONS-PROJECTION-LOSS-AFTER-OUTAGE-001) run `wf_50c943d9-921` warstwa `testing:acl-testy` — BR-MENT-008 nie wymienia nowych testów źródła, a plik reguł mentions jest poza zakresem jednostki.
- 2026-12-16 juz-ide-api-7 (TS-SEC-PENTEST-1214-INPUT-ERRORS-001) run `wf_17bb0218-f72` warstwa `testing:t-repro-rsvp` — Kolumn testów w BUSINESS_RULES.yaml nie zaktualizowano: zakres jednostki testowej obejmuje tylko katalogi __tests__.
