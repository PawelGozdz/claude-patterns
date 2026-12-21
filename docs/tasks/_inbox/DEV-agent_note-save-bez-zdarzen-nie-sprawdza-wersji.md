---
id: DEV-agent_note-save-bez-zdarzen-nie-sprawdza-wersji
status: proposed
trigger: agent_note
category: config
sources:
  - manual
rule_ref: rules/nestjs-ddd/repository.md
first_seen: 2026-12-17
last_seen: 2026-12-17
occurrences: 1
projects:
  - juz-ide-api
---

# DEV-agent_note-save-bez-zdarzen-nie-sprawdza-wersji

## Occurrences

- 2026-12-17 juz-ide-api (sprzątanie przed betą, bramka security): `BaseKyselyRepository.save` porównuje wersję
  tylko przy zapisie zdarzeń. Agregat po metodzie bez `apply` idzie zwykłym upsertem i przepisuje kolumny ze
  starego odczytu. Logowanie stałym kodem mogło tak cofnąć równoległe wyłączenie konta. Karta `repository.md`
  („Read and increment the `version` column on `save()`”) nie mówi o tym wyjątku, a handler obsługiwał
  `VersionError`, który nie mógł wystąpić.

## Propozycja

Dopisać do karty i wzorca repozytorium: mutacja bez zdarzenia nie ma optimistic locking; potrzebuje zdarzenia
albo warunkowego UPDATE (`WHERE <stan> IS NULL`) z testem przeplotu.
