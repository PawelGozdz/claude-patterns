---
id: DEV-pattern-card-audit-handler-pattern-summary-ah10
status: expired
expired_at: 2027-01-02
trigger: agent_note
category: pattern_card
sources:
  - orchestrate
rule_ref: null
card: audit-handler-pattern_summary
rule_id: AH10
affected_file: src/contexts/community-communication/application/audit/handler.ts
first_seen: 2026-11-29
last_seen: 2026-11-29
occurrences: 1
projects:
  - juz-ide-api-2
---

# DEV-pattern-card-audit-handler-pattern-summary-ah10

## Occurrences

- 2026-11-29 juz-ide-api-2 (TS-CC-EVT-EDIT-BOUNDARIES-001) warstwa `application` — Karta definiuje Tier 2 jako audyt za flagą (domyślnie OFF), BDR-235 ma Tier 2 zawsze włączony z filtrem po polach i skalą poziom 1/2; karta nie rozstrzyga, czy filtr pól w handlerze to zgodny Tier 2 (AH10/AH11) ani nie wymaga testu L1 dla nowej metody audytu.
