---
id: DEV-scope-src-contexts-reputation-business-rules-yaml
status: proposed
trigger: agent_note
category: scope
sources:
  - orchestrate
rule_ref: null
affected_file: src/contexts/reputation/BUSINESS_RULES.yaml
first_seen: 2026-12-12
last_seen: 2026-12-12
occurrences: 3
projects:
  - juz-ide-api-6
---

# DEV-scope-src-contexts-reputation-business-rules-yaml

## Occurrences

- 2026-12-12 juz-ide-api-6 (TS-REP-PROFILE-INIT-001) run `wf_dc84d58b-018` warstwa `infrastructure:infra-repo-wiring` — Opis reguły BR-REP-INIT (ok. l. 192) i wiersz PI-001 w TM-TS-REP-PROFILE-INIT-001.md (plik brudny przed startem) mówią o pomijaniu samego `pii`; po poprawce fan-out pomija dla 'reputation' także `displayName` i `isAdult`. Obu plików nie edytowałem (poza zakresem warstwy).
- 2026-12-12 juz-ide-api-6 (TS-REP-PROFILE-INIT-001) run `wf_932c2750-66e` warstwa `testing:test-reputation` — Drobne poprawki z analizy (nagłówek reputation-core.e2e.spec.ts, komentarz w verification-fact-changed-sync-level.handler.ts, BR-MOD-SNAPSHOT-001 w BUSINESS_RULES.yaml) leżą poza katalogami test-reputation; ta jednostka ich nie wykonała i nie sprawdzała, czy zrobiła to inna.
- 2026-12-12 juz-ide-api-6 (TS-REP-PROFILE-INIT-001) run `wf_932c2750-66e` warstwa `infrastructure:infra-backfill-runner` — Zadanie wymienia trzy drobne poprawki (e2e reputation-core, komentarz verification-fact-changed-sync-level.handler.ts, BR-MOD-SNAPSHOT-001), ale wszystkie leżą poza zawężonym layers_scope tej jednostki, więc ich nie ruszyłem.
