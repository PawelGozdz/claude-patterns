---
id: DEV-agent_note-zadna-z-17-kart-nie-pokrywa-mechanizmu-procesora-k
status: expired
expired_at: 2026-12-28
trigger: agent_note
category: pattern_card
sources:
  - orchestrate
rule_ref: null
first_seen: 2026-11-21
last_seen: 2026-11-21
occurrences: 1
projects:
  - juz-ide-api
---

# DEV-agent_note-zadna-z-17-kart-nie-pokrywa-mechanizmu-procesora-k

## Occurrences

- 2026-11-21 juz-ide-api (TS-ARCH-OUTBOX-IDEMPOTENCY-QUEUE-001) run `wf_376fa440-deb` warstwa `final-gate` — Żadna z 17 kart nie pokrywa mechanizmu procesora/kolejki outboxa (messageTimeout, okno dedupu, lockDuration workerów); bullmq-queue-pattern nie trafił na listę kart.
