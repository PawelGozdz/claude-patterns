---
id: DEV-orc-152-final-gate
status: proposed
trigger: agent_note
category: pattern_card
sources:
  - orchestrate
rule_ref: ORC-152
first_seen: 2026-11-13
last_seen: 2026-11-25
occurrences: 3
projects:
  - juz-ide-api-2
  - juz-ide-api-4
---

# DEV-orc-152-final-gate

## Occurrences

- 2026-11-25 juz-ide-api-4 (TS-TOOLING-LINT-ZERO-CC-ENG-DISC-001) run `wf_cd287390-8ee` warstwa `final-gate` — Plik kart (1601 linii, ok. 47,5 tys. tokenów) przekracza limit 25 tys. tokenów jednego Read; polecenie bramki końcowej 'jedno wywołanie Read w całości' niewykonalne (potrzebny drugi Read z offset i allow_large).
- 2026-11-21 juz-ide-api-4 (TS-TOOLING-LINT-ZERO-AUTH-PRICING-001) run `wf_549ee025-46a` warstwa `final-gate` — Plik kart cards-__all.md (2716 linii, ~59k tokenów) przekracza limit Read 25k, więc instrukcja 'jeden Read bez offset/limit' jest niewykonalna; ~50% pliku to pełny wzorzec error-handler-chain bez karty reguł.
- 2026-11-13 juz-ide-api-2 (TS-API-CONCURRENCY-REACH-KEEPALIVE-001) run `wf_ead483bb-248` warstwa `final-gate` — karty command-handler-pattern (CH5/CH6) i repository-pattern (RP5) nie opisuja wspolnego helpera ponowien przy VersionError w application/**/support/ ani zapisu agregatu w SAVEPOINT w repozytorium; jedyny punkt styku to ACL11
