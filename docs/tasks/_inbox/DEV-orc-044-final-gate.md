---
id: DEV-orc-044-final-gate
status: proposed
resolution: >
  Karta repository-pattern_summary RP3 (2026-10-28) mówi teraz, że w
  BaseKyselyRepository juz-ide dispatch następuje przed UPDATE wiersza
  (super.save() przed persistAggregateData, base-kysely.repository.ts:228-232),
  więc pole zmienione przez agregat musi jechać w payloadzie zdarzenia.
  Odtworzone na obecnym kodzie juz-ide-api-1.
trigger: agent_note
category: pattern_card
sources:
  - orchestrate
rule_ref: ORC-044
first_seen: 2026-10-25
last_seen: 2026-11-28
occurrences: 3
projects:
  - juz-ide-api-1
  - juz-ide-api-8
reopened_at: 2026-11-21
reopened_from_status: promoted
---

# DEV-orc-044-final-gate

## Occurrences

- 2026-11-28 juz-ide-api-8 (TS-SEC-SESSION-LOGOUT-AUDIT-001) run `wf_85d008f4-982` warstwa `final-gate` — Plik kart reguł cards-__all.md (1385 linii, ok. 42,7 tys. tokenów) przekracza limit jednego Read (25 tys. tokenów): instrukcja 'jedno Read w całości' niewykonalna, potrzebne drugie wywołanie z offset i allow_large; harness powinien dzielić plik kart albo wskazywać allow_large.
- 2026-11-21 juz-ide-api-8 (TS-TOOLING-LINT-ZERO-MICRO-001) run `wf_75067326-cf6` warstwa `final-gate` — Karta infrastructure/mapper-pattern ma Applies to **/infrastructure/repositories/mappers/, a D7 i reguła lint mapper-in-mappers-dir przenoszą mappery agregatów do infrastructure/mappers/; ścieżka w karcie nie obejmuje nowej lokalizacji.
- 2026-10-25 juz-ide-api-1 (TS-SEC-SP-LOCATION-001) run `wf_60c8fe8d-ac3` warstwa `final-gate` — Karty repository-pattern RP3 i transactional-outbox OB1 mowia tylko, ze dispatch jest przed COMMIT. W tym repo BaseKyselyRepository.save wysyla zdarzenia nawet przed UPDATE wiersza (super.save() przed persistAggregateData, base-kysely.repository.ts:228-232): handler zdarzenia czyta stan sprzed zmiany (stad stary expiresAt markera). Zadne z kart nie ostrzega, ze kazde pole zmienione przez agregat w tym samym wywolaniu musi jechac w zdarzeniu.
