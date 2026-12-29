---
id: DEV-agent_note-pelny-wzorzec-cross-layer-error-handler-chain-patt
status: expired
expired_at: 2026-12-28
trigger: agent_note
category: pattern_card
sources:
  - orchestrate
rule_ref: null
first_seen: 2026-11-23
last_seen: 2026-11-23
occurrences: 1
projects:
  - juz-ide-api-2
---

# DEV-agent_note-pelny-wzorzec-cross-layer-error-handler-chain-patt

## Occurrences

- 2026-11-23 juz-ide-api-2 (TS-TOOLING-LINT-ZERO-REST-001) run `wf_2ab48df9-d69` warstwa `final-gate` — Pelny wzorzec cross-layer/error-handler-chain-pattern.md (brak karty _summary) w przykladach DomainErrorHandler, GenericErrorHandler i MaxRetriesErrorHandler wstawia exception.message do FrameworkException i metadanych odpowiedzi (originalMessage, lastError), co przeczy safe-error-propagation SEP4/N4 i domain-errors DE5; przyklady testow uzywaja jest.fn() w projekcie na Vitest.
