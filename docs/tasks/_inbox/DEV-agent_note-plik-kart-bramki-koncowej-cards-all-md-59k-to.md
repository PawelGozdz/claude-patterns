---
id: DEV-agent_note-plik-kart-bramki-koncowej-cards-all-md-59k-to
status: expired
expired_at: 2026-12-28
trigger: agent_note
category: infra
sources:
  - orchestrate
rule_ref: null
first_seen: 2026-11-21
last_seen: 2026-11-21
occurrences: 1
projects:
  - juz-ide-api-4
---

# DEV-agent_note-plik-kart-bramki-koncowej-cards-all-md-59k-to

## Occurrences

- 2026-11-21 juz-ide-api-4 (TS-TOOLING-LINT-ZERO-AUTH-PRICING-001) run `wf_e919ab47-db0` warstwa `final-gate` — Plik kart bramki końcowej (cards-__all.md, ~59k tokenów) przekracza limit jednego Read (25k); instrukcja czytania w całości jednym wywołaniem nie do wykonania, weryfikator czytał karty selektywnie i pominął pełny error-handler-chain-pattern
