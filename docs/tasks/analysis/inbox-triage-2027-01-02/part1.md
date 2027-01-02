# Triage części 1 (168 rekordów)

Sprawdzone w `/opt/projects/_claude-patterns-inbox-cleanup` (razem ze zmianami zastagowanymi, jeszcze niezacommitowanymi). Testów nie uruchamiałem.

Werdykty: open-engine 99, fixed 62, unverified 4, open-project 3.

## Otwarte, według priorytetu

### 1. Flutter dostaje karty TypeScript/DDD (flutter-gets-ts-ddd-cards) — 24 rekordy, open-engine
- Problem: warstwy Dart dostają `conventions-pattern` (`*.aggregate.ts`) i `testing-pyramid-pattern` (NestJS).
- Przykłady: `DEV-agent_note-karta-conventions-pattern-opisuje-nazwy-plikow-typ`, `DEV-agent_note-weryfikator-fluttera-dostaje-karty-z-obcego-stosu`.
- Dowód: `blocks/flutter.yml:16` (always) i `:33` (trigger testów). Karta konwencji ma tag `any:process`, więc `scripts/lib/card-scope.mjs` zostawia ją wszystkim. Warstwy flutter/clean-arch nie mają `tags:`, więc filtr przestrzeni tagów (`orchestrate-prepare.mjs:305`) nie działa. `juz-ide-mobile-app-1/.claude/config/runtime.yml` nadal ma obie karty.
- Poprawka (S): usunąć obie z `blocks/flutter.yml` albo dodać warianty dartowe, potem materialize w instancjach mobile.

### 2. Karty nie pasują do jednostek CI, dokumentacji, skryptów i bicep (cards-irrelevant-for-ci-docs-scripts) — 21 rekordów, open-engine
- Problem: dobór idzie po tagach warstwy, nie po plikach jednostki, więc `.yml`, `.md`, `.sh`, `.mjs` i `.bicep` dostają 12-17 kart DDD.
- Przykłady: `DEV-agent_note-jednostka-czysto-ci-workflow-package-json-tscon`, `DEV-agent_note-karty-regu-dla-jednostki-deploy-bicep-shell-ci`, `DEV-orc-136-final-gate`.
- Dowód: `card-scope.mjs` mapuje tylko `tags` na warstwy bazowe. Filtra po rozszerzeniach ani po `Applies to` tam nie ma i nie widziałem go w `orchestrate-prepare.mjs:1035-1065`. Bramka dostaje komplet z założenia (komentarz w `card-scope.mjs`).
- Poprawka (M): gdy zakres jednostki (albo całego przebiegu, dla bramki) nie ma plików źródłowych objętych `Applies to` karty, zostawiać tylko karty przekrojowe.

### 3. Sprzeczności między kartami, regułami i kodem (card-contradiction) — 13 rekordów, open-engine
- Przykłady: `DEV-agent_note-karty-dual-identity-di2-di7-userid-jako-parametr`, `DEV-agent_note-mapper-pattern-summary-mp10-minimal-correct-skel`, `DEV-orc-045-final-gate`.
- Dowód:
  - `dual-identity-pattern_summary.md` DI2 każe ustawiać `userId` w konstruktorze z kontrolera, a CH4 (`command-handler-pattern_summary.md:16`) tego zabrania.
  - `mapper-pattern_summary.md:45,72,91`: `cause` jako parameter property i interpolacja `error.message`, wbrew SEP1/SEP4. `:8` nie obejmuje `infrastructure/mappers/`.
  - `rules/nestjs-ddd/value-object.md:11` zna tylko `getEqualityComponents()`, choć karta VO7 została już poprawiona. Która nazwa jest właściwa dla `@vytches/ddd` 0.32.1: niesprawdzone tutaj.
  - `error-handler-chain-pattern.md` nie ma `_summary`, mówi o fallbacku 400 (`:386`) i wstawia `exception.message` (`:401`).
  - SEP1 nie wspomina o niewyliczalnym `cause`.
- Poprawka (M): poprawić DI2/DI7, MP10, ścieżkę mapperów i regułę VO; dopisać kartę dla error-handler-chain.

### 4. Luki w kartach (card-gap-*) — 20 rekordów, open-engine
- Handlery, zdarzenia, outbox (9): konsument outboxa i `Result.fail` w `handle()`, handler bez `BaseCommandHandler`, self-scoped query (QH8), zachowanie statusu przy zamianie throw na Result. Przykłady: `DEV-orc-141`, `DEV-pattern-card-application-handlers-ch5`.
- ACL (5): ACL6 z sufiksami, ACL7 dla metod fail-safe i CLI, `ACLError` i `executeCore`. Przykłady: `DEV-acl-seam`, `DEV-pattern-card-acl-registry-pattern-summary-acl7`. `acl-registry-pattern_summary.md:17-18,28-29` o tym milczy.
- Domena (3): PA4 dla otwartych unii, A10, limity długości (A11/N4).
- Inne (3): `lib/ui` i ARB, kolokacja ACL w warstwie, filtr pól Tier 2 (AH10/AH11).
- Dowód: przejrzałem grepem odpowiednie `_summary.md`; brakujących klauzul nie ma. To wyszukiwanie po słowach, nie pełna lektura.
- Poprawka (M): jeden przebieg po kartach, po 1-2 zdania na lukę.

### 5. Brak kart dla narzędzi, testów wdrożeniowych i mechanizmów (no-card-for-tooling-tests-mechanisms) — 6 rekordów, open-engine
- Przykłady: `DEV-agent_note-brak-karty-wzorca-dla-narzedzi-raportujacych-load`, `DEV-agent_note-zadna-z-17-kart-nie-pokrywa-mechanizmu-procesora-k`.
- Dowód: w `patterns/` nie widać karty narzędzi Node/bash; `bullmq` nie wszedł na listę bramki.
- Poprawka (M). Warto robić po punkcie 2.

### 6. Budżet 40 wywołań implementera (impl-turn-budget-40) — 3 rekordy, open-engine
- Przykłady: `DEV-budget-test-ui-hosts-jz-service-route-test-dart`, `DEV-agent_note-limit-40-wywo-an-nie-wystarczy-na-ca-a-jednostke`.
- Dowód: ORC-182 (59c03cc, 2026-11-29) skaluje budżet tylko po plikach wymienionych z nazwy. Komentarz przy `orchestrate.template.mjs:1741`: katalog liczy się jako 0. Rekordy z grudnia są późniejsze.
- Poprawka (S/M): uwzględnić liczbę i rozmiar plików kart oraz szacunek plików dla katalogów.

### 7. Hook blokuje odczytowe komendy git (subagent-commit-hook-blocks-readonly-git) — 2 rekordy, open-engine
- Dowód: regex z `hooks/block-subagent-commit.js:20` uruchomiony lokalnie łapie `git merge-base`, `git commit-tree`, `git tag -l`, `git stash list` (`\b` przed myślnikiem).
- Poprawka (S): `(?![-\w])` zamiast `\b` i wyjątki dla `tag -l`, `stash list`.

### 8. Mniejsze otwarte
- `pattern-file-missing` (1, S): `rules/nestjs-ddd/README.md:47` wskazuje `quote-reservation-pattern.md`, celowo usunięty (`patterns/README.md`, wersja 3.10). 33 wystąpienia `DEV-anz-pattern-mismatch`. Drugi wątek rekordu (brak dowiązań w worktree) niesprawdzony.
- `repo-backlog-k1xx` (5, M/L): K114 (reseed bez bloków), K116 (brak wzorca izolacji bazy), K117 (sync marketingu na 1.9.0), K118 (kopie ECC bez decyzji), K121 (`"agent":"unknown"` nadal 49 z ostatnich 300 wierszy logu).
- `flutter-freezed-build-runner-missing` (1, S/M): checks flutter to tylko `flutter analyze` i `flutter test` (`blocks/clean-arch.yml:62-67`).
- `testing-pyramid-assumes-nestjs-ddd` (1, S): `blocks/node.yml` nadal dołącza tę kartę triggerem; wariantu plain brak.
- `gate-gets-cards-of-untouched-layers` (2, S): bramka dostaje karty warstw bez zmian i ma zakaz czytania spoza listy zmian (`orchestrate.template.mjs`, prompt bramki, "Czytaj WYŁĄCZNIE"). To kompromis projektowy.

## Naprawione

- `cards-bundle-over-read-limit` (29): podział na części po 45 000 znaków, `scripts/lib/script-offload.mjs` i `renderCards`. **Zmiana jest tylko zastagowana na tej gałęzi**; instancje dostaną ją po commicie i merge. Każda część to osobny Read z budżetu wywołań.
- `engine-fixed-earlier` (9): ORC-072, ORC-071, ORC-102, ANL-038, `installed.yml` w szablonie gitignore, `content-reviewer` `maxTurns: 60`, stack-aware `backend-technology-expert`, `halt-diagnostician`.
- `card-fixed-other` (8): CS11, CS12, RP8, WT4, ZOD1, PRV2, WS2, CV5.
- `plain-node-gets-ddd-cards` (7): ORC-136, warianty `-plain` w `blocks/node.yml`. W ai-os-bot `bot-invariants.md` nadal bez `_summary` (to zmiana w tamtym projekcie).
- `card-fixed-logger-token-scope` (3), `web-only-gets-api-cards` (2, ORC-122), `rp2-exception-entry-missing` (2), `conformance-doc-gate-exists` (1), `rag-drift` (1, `rag-freshness.mjs`: aktualny, 257 plików).

## Po stronie projektów (3)
Guardian CLI nie widzi `*.providers.ts`; `CLAUDE-LOCAL.md` w ai-gateway (INV-A5); bezwzględne symlinki w git w pcu (`git ls-files -s`: tryb 120000).

## Niezweryfikowane (4)
Logger N4 po zmianie redakcji w juz-ide (karta nadal mówi o `REDACTION_SERVICE`); weryfikatorzy nieotwierający kart; warstwa testing bez `checks` w my-intelligence; FAIL ewaluacji `library-reference-schema`.
