---
id: DEV-agent_note-mapper-pattern-summary-mp10-minimal-correct-skel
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
  - juz-ide-api-6
---

# DEV-agent_note-mapper-pattern-summary-mp10-minimal-correct-skel

## Occurrences

- 2026-11-21 juz-ide-api-6 (TS-TOOLING-LINT-ZERO-CC-ENG-DISC-001) run `wf_7fea72e3-27f` warstwa `final-gate` — mapper-pattern_summary (MP10, Minimal correct skeleton) uczy extends BaseError z public override readonly cause jako parameter property i interpolacji (error as Error).message w catch, co przeczy safe-error-propagation_summary N1/N5, ADR-0142 i shared/domain/errors/define-non-enumerable-cause.ts; karta nie rozstrzyga, co wygrywa w tym stosie.
