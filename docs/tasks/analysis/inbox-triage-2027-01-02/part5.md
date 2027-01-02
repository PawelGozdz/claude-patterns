# Triage part5: 168 zgłoszeń

Werdykty: open-engine 108, open-project 42, unverified 9, fixed 5, noise 4.
Sprawdzane drzewo: `/opt/projects/_claude-patterns-inbox-cleanup` (razem ze staged). Skróty: `T` = `scripts/workflow/orchestrate.template.mjs`. Przydział per id: `part5.tsv`.

## P1

### 1. br-test-markers-hook: 10, open-engine, S
Warstwa testowa nie może uzupełnić znaczników testów w BUSINESS_RULES. Poprawka TP5 na gałęzi jest **niepełna**.
Przykłady: `DEV-scope-src-contexts-community-communication-business-88fd3c4a` (x3), `DEV-scope-tp5`.
Dowód: prompt już na to pozwala (T `scopeBlock`/`markerNote`, ok. l. 286-293), ale `hooks/check-test-implementer-scope.js` nie ma BUSINESS_RULES na liście `ALLOW`. Hook kończy SubagentStop z exit 2 i każe cofnąć zmianę. Jest włączony przez `blocks/ddd/core.yml:58`. Zgłoszenie 88fd3c4a opisuje dokładnie tę blokadę.
Poprawka: dopuścić `BUSINESS_RULES.(yaml|md)` w hooku (najlepiej tylko znaczniki testów) i dodać eval.

### 2. implementer-budget: 22, open-engine, M
Implementer wyczerpuje 40 wywołań, także w zgłoszeniach z 12-2026, czyli po ORC-182 (59c03cc, 2026-11-29).
Przykłady: `DEV-agent_note-limit-40-wywo-an-nie-wystarczy-na-11-handlerow-i`, `DEV-budget-src-contexts-auth-business-rules-yaml`.
Dowód: `scopeFileCount` (T:1742) liczy tylko wpisy `dirs` z rozszerzeniem, więc zakres katalogowy zawsze daje 40. Frontmatter implementerów nestjs-ddd ma `maxTurns: 40` (czy nadpisuje `maxTurns` z Workflow: niezweryfikowane).
Poprawka: liczyć pliki z analizy lub jednostki (albo wymusić podział `units[]` w prepare), uwzględnić BUSINESS_RULES i testy towarzyszące.

### 3. implementer-no-explore: 6, open-engine, S
Prompt każe użyć subagenta Explore (Task), którego w kroku Workflow nie ma, więc rozpoznanie zjada budżet.
Przykłady: `DEV-agent_note-limit-40-wywo-an-wyczerpa-sie-na-rozpoznaniu-prze`, `DEV-agent_note-implementer-testing-prompt-kaza-uzyc-narzedzia-t`.
Dowód: `SEARCH_BUDGET` (T, ok. l. 211-222) nadal nakazuje Explore, agenci też. Brak narzędzia znam tylko ze zgłoszeń.
Poprawka: usunąć nakaz z promptu silnika (celowany Grep) albo dać ścieżki plików z analizy. Robić razem z punktem 2.

### 4. probe-cwd-tree-hash: 9, open-engine, S/M
Sondy startują w cwd sesji (scratchpad), więc hash drzewa jest pusty, checki skipped albo fałszywie czerwone. Osobno haiku psuje cytowanie `treeHashCmd` (`syntax error near unexpected token`).
Przykłady: `DEV-agent_note-sondy-dziedzicza-katalog-roboczy-sesji-po-cd-orch`, `DEV-infra-scripts-orchestrate-prepare-mjs` (x2), `DEV-agent_note-sonda-hasha-drzewa-haiku-czterokrotnie-zepsu-a-c`.
Dowód: `treeHashCmd` (T:476-487) i `rootAnchor` (T:761) robią `cd "$(git rev-parse --show-toplevel)"`, a `a.task.project` używa tylko recenzja agy (T:2680). Błędy cytowania zgłaszane do 2026-12-31.
Poprawka: `cd '<a.task.project>'` we wszystkich poleceniach sond, a polecenie hasha przenieść do skryptu (`node tree-hash.mjs`), żeby model nie przepisywał podpowłoki.

### 5. fix-prompt-missing-errors: 6, open-engine, S
Implementer i bramka dostają czerwoną sondę bez plików i linii błędów.
Przykłady: `DEV-infra-scripts-workflow-orchestrate-template-mjs`, `DEV-agent_note-poprawka-po-czerwonej-sondzie-dwa-b-edy-ts-bez-pl`.
Dowód: `violations` powstaje z `probe.tail` bez `probe.tsErrors` i `testFailFiles` (T, ok. l. 3172). Fakty dla weryfikatora i bramki też ich nie niosą (T ok. l. 1240-1255). `testFailFiles` grepuje tylko `FAIL`, więc format `[E]` Fluttera nie jest łapany (T ok. l. 845).
Poprawka: dołączyć `tsErrors`/`testFailFiles`/`tail` do promptu poprawki i bramki, dodać wzorzec `[E]`.

### 6. analysis-scope-gaps: 25, open-engine, M
Pliki wymagane przez decyzje lub poprawki (BUSINESS_RULES, docs, generated.ts, strażniki, wołający) nie należą do żadnej jednostki i zostają niezrobione.
Przykłady: `DEV-agent_note-pliki-wymagane-przez-decyzje-d13-validate-sessio`, `DEV-scope-src-shared-database-types-generated-ts` (x2).
Dowód: reguły ANL-046/053 w `commands/analyze.md` są "tylko prompt". Deterministycznie łapane są jedynie `minor_fixes` poza wszystkimi warstwami (ORC-101, T ok. l. 3390). Część starszych przypadków domknął właśnie docFixes lub runda naprawcza.
Poprawka: w `orchestrate-prepare.mjs` sprawdzać, że każda ścieżka wymieniona w decyzjach i analizie ma właściciela w `dirs`; automatycznie dodawać BUSINESS_RULES kontekstu do jednostki.

## P2

### 7. test-guard (hook i testy): 5 rekordów w czterech slugach, open-engine, S/M
- `test-guard-heredoc` (2, `DEV-anz-hook-false-positive`): uruchomiłem `findViolation` na heredocu z linią "jest ..." i dostałem `direct-runner`. `splitSegments` nie pomija treści heredoc. S.
- `test-guard-config-cwd` (2, `DEV-config-claude-test-guard-json`): `loadConfig(input.cwd)` szuka `.claude/test-guard.json` tylko w górę od cwd sesji. Z `/tmp` daje `allowUnit=false`, więc `cd repo && pnpm test x` jest odrzucane. Samo `timeout 300 pnpm test a.spec.ts` przy `allowUnit` przechodzi. Przyczyna w tych dwóch zgłoszeniach to wniosek z kodu, nie reprodukcja ich przebiegu. Poprawka: uwzględnić `cd` z polecenia. S.
- `final-checks-test-swallowed` (1, `DEV-config-test-orchestrator-load-app-log-stream-test-mjs`): `final_checks: [test:orchestrator]` pasuje do `SCOPED_TESTS_RE` (T:574), staje się scoped-tests i skrypt nigdy nie biegnie, a raport pokazuje tests=pass. **Cicha luka w bramce.** Poprawka: skrypty spoza L2/L3 zostawiać jako osobny check i dopuścić w hooku albo głośno odrzucić w prepare. M.
- `test-guard-message` (1): komunikat wymienia `test:l1`/`test:unit`, których projekt może nie mieć (`UNIT_SCRIPTS`). S.

### 8. flutter-generated-analyze: 8, open-engine, M
Sonda nie uruchamia `build_runner`/`gen-l10n`, implementer nie ma Basha, a `flutter analyze` pada na samych info/warning z baseline.
Przykłady: `DEV-agent_note-nieaktualne-gitignorowane-freezed-dart-k-ad-y-s`, `DEV-agent_note-sonda-fluttera-flutter-analyze-konczy-exit-1-pr`.
Dowód: brak `build_runner` w `blocks/`, T i `commands/orchestrate.md`. `blocks/clean-arch.yml` ma gołe `flutter analyze`.
Poprawka: krok generacji przed checkami, `--no-fatal-infos --no-fatal-warnings` albo porównanie z bazą.

### 9. final-probe-skipped: 4, open-engine, S/M
Lint lub typecheck `skipped` przy zadeklarowanych `checks.finalGate`, a bramka i tak daje GO.
Przykłady: `DEV-agent_note-sonda-bramki-koncowej-lint-skipped-mimo-checks` (12-25), `...-typecheck-skipped`.
Dowód: `finalProbeSkippedFields` (T:1660) dodaje tylko ostrzeżenie (ORC-116).
Poprawka: ponowić sondę, potem GO_WITH_GAPS zamiast GO.

### 10. verifier-prompt-tests-skipped (2) i gate-prompt-read-scope (2): open-engine, S
- Prompt mówi "testy zostały już wykonane, nie uruchamiaj" także przy `tests: skipped` (T:1257, bezwarunkowo). Przykład `DEV-agent_note-checks-tests-skipped-testy-wyjete-z-sond-przez-ov`.
- Bramka: "Czytaj WYŁĄCZNIE pliki z listy zmian" (T ok. l. 1425), a zarazem ma sprawdzać twierdzenia w kodzie spoza listy. Przykład `DEV-agent_note-prompt-bramki-kaze-czytac-tylko-pliki-z-listy-zmia`.

### 11. ddd-purity-hook-preexisting: 3, open-engine, S
Hook zgłasza istniejące wcześniej `throw`. Przykład `DEV-config-src-shared-application-base-base-command-handler-ts`.
Dowód: `hooks/check-domain-purity.js` skanuje cały plik. Nie blokuje (additionalContext), ale każe "fix before finishing".
Poprawka: tylko linie z diffu względem HEAD.

### 12. Drobne otwarte w silniku, każde 1-2 rekordy
- `env-red-as-code` (2): Ryuk "address already in use" i timeout pełnego typechecku liczone jako kod. `probeTimedOut` (T ok. l. 2018) obsługuje już timeout (drugi przypadek częściowo naprawiony, niezweryfikowane), Ryuk nie jest w `PROBE_CRASH`. S.
- `shared-tmp-logs` (1): `/tmp/check-<warstwa>-N.log` bez projektu i runId (T:768), więc równoległe repozytoria nadpisują sobie logi. S, warto zrobić.
- `final-gate-budget` (1): sufit 50 w `scaledBudget` (T:1721). M (podział bramki).
- `yaml-not-parsed` (1): warstwa nie parsuje zmienionych YAML. Brak takiego kroku nie był szukany poza sondą warstwy. S.

## P3: nie w tym repo

- `preexisting-finding-product` (30, open-project): błędy i luki produktu zauważone przez agentów poza zakresem (mappery błędów 409, migracja 405, CHECK w bazie, czerwone testy). Warto przekazać do backlogu juz-ide-api, np. `DEV-scope-src-shared-database-migrations-baseline-schema-sql`, `DEV-agent_note-save-bez-zdarzen-nie-sprawdza-wersji`. Treści w kodzie projektów nie weryfikowałem.
- `project-gate-coverage` (5): `lint:ddd:test`, `size:check`, pełny eslint i kroki CI nie są w `finalGate.checks`.
- `test-guard-project-allow` (4): marketing-hub i vytches potrzebują `.claude/test-guard.json` (`allowUnit`, `allow: ["test:visual"]`).
- `env-deps-not-ready` (3): nieaktualne `node_modules`/`dist`, 401 z rejestru. Opcjonalnie kontrola lockfile w prepare (silnik, S).

## Naprawione, niezweryfikowane, szum

- fixed (5): pamięć agenta w hashu drzewa (`TREE_HASH_EXCLUDES`, T:451, f821af9); parafraza `tsErrors` (0325cc5); 3 stare bramki NO_GO (ORC-103 niestabilne testy i odcisk drzewa, wyjątek dla manifestów w `scopeBlock`).
- unverified (9): kontekst handoffu w sondach Haiku; `orchestrate-tree-hash.mjs --check` daje inny hash (skrypt bez zmian od 2026-10-28, nie odtwarzałem); conformance EXIT:2 przy 0 naruszeń; `file-check --files` z pustą listą; bramka "kod istnieje" a pliki z poprzedniej próby; pominięty spec w `report.staged`; zapis pamięci przez agenta bramki; GO z samym grepem; fałszywy przyrost testów 0 (po `git diff HEAD` i ORC-171 prawdopodobnie naprawione).
- noise (4): świadome, opisane przez agenta pominięcia poza zakresem i chroniony `.eslintrc`.
