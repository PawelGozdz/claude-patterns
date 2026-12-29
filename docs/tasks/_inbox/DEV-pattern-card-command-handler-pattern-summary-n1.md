---
id: DEV-pattern-card-command-handler-pattern-summary-n1
status: proposed
trigger: agent_note
category: pattern_card
sources:
  - orchestrate
rule_ref: null
card: command-handler-pattern_summary
rule_id: N1
affected_file: src/contexts/authorization/application/commands/promote-first-admin/command.ts
first_seen: 2026-12-27
last_seen: 2026-12-27
occurrences: 2
projects:
  - juz-ide-api-1
  - juz-ide-api-7
---

# DEV-pattern-card-command-handler-pattern-summary-n1

## Occurrences

- 2026-12-27 juz-ide-api-7 (TS-BETA-SIGNALS-001) run `wf_f326156f-0b0` — Wyjątek dla komend systemowych nie przewiduje komendy operatora z CLI (src/app/cli/): warunki (b) i (c) wykluczają ją, choć nie jest osiągalna z HTTP
- 2026-12-27 juz-ide-api-1 (TS-SEC-FIRST-ADMIN-001) run `wf_506909d5-a02` warstwa `application:authz-application` — Wyjątek N1 dla komendy systemowej wymienia tylko zdarzenia, kaskadę Art. 17 i procesory BullMQ. Nie obejmuje komendy uruchamianej przez operatora z joba CLI z identyfikatorem z env (przyjęte tu wg ADR-0299).
