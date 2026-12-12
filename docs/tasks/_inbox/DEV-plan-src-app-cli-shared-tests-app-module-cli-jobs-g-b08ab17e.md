---
id: DEV-plan-src-app-cli-shared-tests-app-module-cli-jobs-g-b08ab17e
status: proposed
trigger: agent_note
category: plan
sources:
  - orchestrate
rule_ref: null
affected_file: src/app/cli/shared/__tests__/app-module-cli-jobs.guardian.spec.ts
first_seen: 2026-12-12
last_seen: 2026-12-12
occurrences: 3
projects:
  - juz-ide-api-6
---

# DEV-plan-src-app-cli-shared-tests-app-module-cli-jobs-g-b08ab17e

## Occurrences

- 2026-12-12 juz-ide-api-6 (TS-REP-PROFILE-INIT-001) run `wf_ecb920c9-aa0` warstwa `testing:test-wiring-e2e` — Polecenie naprawy (tylko wpis do SHARED_DEPENDENCY_TOKENS, bez zmiany logiki) było niewykonalne: lista nie filtrowała nazw *Handler zbieranych przez handlerNamesImportedBy, więc potrzebna była jednoliniowa zmiana w deriveJobSymbols.
- 2026-12-12 juz-ide-api-6 (TS-REP-PROFILE-INIT-001) run `wf_ecb920c9-aa0` warstwa `testing:test-wiring-e2e` — Polecenie naprawy (tylko dopisać token do SHARED_DEPENDENCY_TOKENS, bez zmiany logiki) nie wystarczało: lista nie filtrowała nazw *Handler z importów, więc w diffie jest też drobna zmiana logiki deriveJobSymbols i dwa dodatkowe wpisy na liście.
- 2026-12-12 juz-ide-api-6 (TS-REP-PROFILE-INIT-001) run `wf_be95ff18-adf` warstwa `testing:test-wiring-e2e` — Zawężenie warstwy testowej pomija src/app/cli/shared/__tests__/, gdzie leży guardian czerwieniący się przez nowy runner (import `KyselyEventPersistenceHandler` w module CLI), więc poprawka z czerwonej sondy nie ma w tej jednostce właściciela.
