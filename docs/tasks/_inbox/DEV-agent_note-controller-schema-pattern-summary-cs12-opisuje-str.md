---
id: DEV-agent_note-controller-schema-pattern-summary-cs12-opisuje-str
status: expired
expired_at: 2026-12-28
trigger: agent_note
category: pattern_card
sources:
  - orchestrate
rule_ref: null
first_seen: 2026-11-26
last_seen: 2026-11-26
occurrences: 1
projects:
  - juz-ide-api-6
---

# DEV-agent_note-controller-schema-pattern-summary-cs12-opisuje-str

## Occurrences

- 2026-11-26 juz-ide-api-6 (TS-INFRA-IDEMPOTENCY-004) run `wf_3400f28b-697` warstwa `final-gate` — controller-schema-pattern_summary CS12 opisuje strażnika @AuthEndpointSchema({ idempotent }) jako sprawdzającego tylko pola najwyższego poziomu i wskazuje endpoint-schema.decorator.ts; w juz-ide-api filtr schodzi do zagnieżdżeń (walk/walkComposite), a od TS-INFRA-IDEMPOTENCY-004 D8 mieszka w credential-field-filter.ts i credential-field-name.classifier.ts, więc opis i ścieżka karty są nieaktualne.
