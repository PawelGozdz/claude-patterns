---
id: DEV-agent_note-karta-infrastructure-mapper-pattern-pokazuje-resul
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

# DEV-agent_note-karta-infrastructure-mapper-pattern-pokazuje-resul

## Occurrences

- 2026-11-23 juz-ide-api-2 (TS-TOOLING-LINT-ZERO-REST-001) run `wf_1a5a4ad3-d62` warstwa `final-gate` — Karta infrastructure/mapper-pattern pokazuje Result.fail(XxxMapperError.create(`Failed to reconstruct: ${error.message}`, error)), co przeczy safe-error-propagation SEP1/N5 i D4/Q2; MP10 wymaga klasy błędu mappera, a Q2 zatwierdził zwykły Error z cause. Karta wymaga korekty w claude-patterns (krok właściciela).
