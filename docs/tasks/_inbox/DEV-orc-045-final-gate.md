---
id: DEV-orc-045-final-gate
status: proposed
trigger: agent_note
category: infra
sources:
  - orchestrate
rule_ref: ORC-045
first_seen: 2026-11-12
last_seen: 2026-11-22
occurrences: 2
projects:
  - juz-ide-api-4
  - juz-ide-api
---

# DEV-orc-045-final-gate

## Occurrences

- 2026-11-22 juz-ide-api (TS-TOOLING-LINT-ZERO-MICRO-001) run `wf_87a0dae0-a74` warstwa `final-gate` — error-handler-chain-pattern.md (brak karty _summary, do promptu idzie pelny plik 42 KB) opisuje fallback DomainErrorHandler dla niezmapowanego kodu D_ jako 400, a DE3 i error-mapper.md jako 422 z GlobalFallbackErrorMapper; kod: 422 (global-fallback-error.mapper.ts)
- 2026-11-12 juz-ide-api-4 (TS-AUTH-LEGAL-HOLD-DB-TYPES-001) run `wf_ac63a8d9-461` warstwa `final-gate` — Plik kart wstrzykiwany do agenta (cards-__all.md, 1029 linii, ok. 33,9 tys. tokenów) przekracza limit jednego Read (25 tys. tokenów); polecenie 'jedno wywołanie Read w całości' wymagało drugiego odczytu i zjadło 1 z 15 wywołań budżetu bramki końcowej.
