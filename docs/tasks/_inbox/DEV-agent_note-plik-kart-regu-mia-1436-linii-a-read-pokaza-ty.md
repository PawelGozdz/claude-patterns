---
id: DEV-agent_note-plik-kart-regu-mia-1436-linii-a-read-pokaza-ty
status: proposed
trigger: agent_note
category: budget
sources:
  - orchestrate
rule_ref: null
first_seen: 2026-12-12
last_seen: 2026-12-12
occurrences: 1
projects:
  - juz-ide-api-6
---

# DEV-agent_note-plik-kart-regu-mia-1436-linii-a-read-pokaza-ty

## Occurrences

- 2026-12-12 juz-ide-api-6 (TS-REP-PROFILE-INIT-001) run `wf_932c2750-66e` warstwa `infrastructure:infra-repo-wiring` — Plik kart reguł miał 1436 linii, a Read pokazał tylko pierwsze 654 (karty od conventions-pattern do query-handler-pattern). Karty repository-pattern, command-handler-queue-port, transactional-outbox, integration-event i acl-registry nie zostały przeczytane z powodu limitu 15 wywołań narzędzi. Reguły RP2-EXCEPTION i RP12/N7 sprawdziłem z kontekstu systemowego (rules/nestjs-ddd/repository.md), bez wglądu w ich pełne karty.
