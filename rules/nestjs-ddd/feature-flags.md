# Rule: Feature Flags
**Governs**: flagi funkcji jako element każdej nowej pracy (analiza, zadanie, implementacja)
**Applies to**: nowe funkcje i zmiany zachowania; `*.flags.ts`; miejsca odczytu flag

> Dotyczy projektów, które mają mechanizm flag (dziś: juz-ide-api, `@juz-ide/flags-node`, ADR-0288). Projekt bez
> mechanizmu nie buduje go tylko z powodu tej reguły.

## ALWAYS
- W analizie nowej funkcji odpowiedz: czy wchodzi za flagą, z jaką wartością domyślną i kto ją włącza.
- Za flagą i domyślnie wyłączone: rzeczy prawne (DPIA, zgody), eksperymentalne i niedokończone.
- Zadanie z wyłączoną flagą zapisuje warunek włączenia i ma włączenie flagi w kryteriach domknięcia.
- Deklaruj flagę w kontekście, który jest jej właścicielem (klucz `<kontekst>.<nazwa>`, typ, wartość domyślna,
  klasa zmiany: z serwera albo tylko z wydaniem), i czytaj ją przez port ze `shared`.
- Czytaj flagę przy każdym użyciu; domena dostaje wartość jako parametr.
- Testuj oba stany flagi.

## NEVER
- NEVER importuj SDK flag w kontekście.
- NEVER zapamiętuj wartości flagi w konstruktorze ani w stałej modułu.
- NEVER dodawaj drugiego źródła wartości (zmienna środowiskowa obok pliku lub serwera).
- NEVER dawaj flagi gotowej funkcji, której nikt nie będzie wyłączał.

## Why
Flaga zapamiętana przy starcie nie zareaguje na zmianę na serwerze, a flaga bez zapisanego warunku włączenia
zostaje wyłączona na zawsze.
