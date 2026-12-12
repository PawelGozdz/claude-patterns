---
id: DEV-orc-062-infrastructure-infra-repo-wiring
status: proposed
trigger: blocked_by_prior
category: other
sources:
  - orchestrate
rule_ref: ORC-062
first_seen: 2026-12-12
last_seen: 2026-12-12
occurrences: 1
projects:
  - juz-ide-api-6
---

# DEV-orc-062-infrastructure-infra-repo-wiring

## Occurrences

- 2026-12-12 juz-ide-api-6 (TS-REP-PROFILE-INIT-001) run `wf_dc84d58b-018` warstwa `infrastructure:infra-repo-wiring` — sonda na czerwono, a implementer twierdzi, że w zakresie warstwy nie ma nic do naprawy: POZA ZAKRESEM: skrypt bramki (brak pliku i linii w repo). Czerwień nie pochodzi z kodu: skrypt uruchomiono z /tmp/claude-1000/s/310846033463/scratchpad, który nie jest repozytorium, więc `git rev-parse --show-toplevel` zakończył go przed jakimkolwiek sprawdzeniem. `pnpm run typecheck` uruchomiony z /opt/projects/juz-ide-api-6 kończy się kodem 0. Bramkę trzeba powtórzyć z katalogu repozytorium, bez zmian w kodzie.
deterministyczna bramka na czerwono (typecheck: fail, testy: skipped, lint: skipped, conformanc
