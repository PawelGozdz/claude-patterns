---
id: DEV-orc-062-testing-test-wiring-e2e
status: proposed
trigger: blocked_by_prior
category: other
sources:
  - orchestrate
rule_ref: ORC-062
first_seen: 2026-12-12
last_seen: 2026-12-12
occurrences: 3
projects:
  - juz-ide-api-6
---

# DEV-orc-062-testing-test-wiring-e2e

## Occurrences

- 2026-12-12 juz-ide-api-6 (TS-REP-PROFILE-INIT-001) run `wf_be95ff18-adf` warstwa `testing:test-wiring-e2e` — sonda na czerwono, a implementer twierdzi, że w zakresie warstwy nie ma nic do naprawy: POZA ZAKRESEM: src/app/cli/shared/__tests__/app-module-cli-jobs.guardian.spec.ts:255 — czerwony jest test „no non-CLI module file mentions a job handler or port except the known-debt (file, symbol) pairs” (1 failed, 17 passed, odtworzone lokalnie). Ten katalog nie należy do zawężenia warstwy, a w moich katalogach nie da się tego naprawić, bo skan modułów pomija __tests__/.
deterministyczna bramka na czerwono (typecheck: pass, testy: fail, lint: skipped)
Pełny zakres testów uruchomiony na całym repo (PKGROOT
- 2026-12-12 juz-ide-api-6 (TS-REP-PROFILE-INIT-001) run `wf_f3cb9888-34a` warstwa `testing:test-wiring-e2e` — sonda na czerwono, a implementer twierdzi, że w zakresie warstwy nie ma nic do naprawy: POZA ZAKRESEM: test/e2e/testcontainers/setup.ts:324 — ENV_BLOCKED: "failed to bind host port 0.0.0.0:45255/tcp: address already in use" (kontener testcontainers-ryuk). L2/L3 niezweryfikowane. Przyczyna leży w maszynie, nie w kodzie, więc nie ma czego poprawiać w plikach warstwy; zasób musi zwolnić człowiek.
deterministyczna bramka na czerwono (typecheck: pass, testy: fail, lint: skipped, conformance: skipped)
Uwaga PKGROOT="." — checks poleciały na PEŁNYM repo (brak package.json na ścieżce zakresu), świadom
- 2026-12-12 juz-ide-api-6 (TS-REP-PROFILE-INIT-001) run `wf_932c2750-66e` warstwa `testing:test-wiring-e2e` — sonda na czerwono, a implementer twierdzi, że w zakresie warstwy nie ma nic do naprawy: POZA ZAKRESEM: src/app/cli/backfill-reputation-profiles/backfill-reputation-profiles.module.ts:50-71 — w module joba brakuje providera SystemCryptoService dla ReputationCommandKyselyRepository. Czerwony jest L2 backfill-reputation-profiles.module.integration.spec.ts (błąd DI w beforeAll oraz exit 1 zamiast 0 w dry runie). To kod produkcyjny spoza katalogów __tests__/; test jest poprawny i nie należy go osłabiać ani obchodzić dodatkowym providerem w teście.
deterministyczna bramka na czerwono (typecheck: pas
