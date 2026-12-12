---
id: DEV-plan-src-shared-infrastructure-queues-services-inte-ebae7c7d
status: proposed
trigger: agent_note
category: plan
sources:
  - orchestrate
rule_ref: null
affected_file: src/shared/infrastructure/queues/services/integration-event-fan-out.service.ts
first_seen: 2026-12-12
last_seen: 2026-12-12
occurrences: 1
projects:
  - juz-ide-api-6
---

# DEV-plan-src-shared-infrastructure-queues-services-inte-ebae7c7d

## Occurrences

- 2026-12-12 juz-ide-api-6 (TS-REP-PROFILE-INIT-001) run `wf_932c2750-66e` warstwa `testing:test-wiring-e2e` — D4 obiecuje, że reputacja dostaje tylko id konta i czas rejestracji bez danych osobowych, ale mapa pomija wyłącznie `pii`: producent (auth user-registered.handler.ts) wysyła też jawne `displayName` oraz `isAdult`, więc trafiają one do danych joba kolejki reputacji (procesor ich nie czyta). Kod jest zgodny z literą D4(b), test nie utrwala tego zachowania; do decyzji właściciela warstwy.
