# Changelog

All notable changes to claude-patterns are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions match the
`version:` field in `METADATA.yml`.

These entries moved out of `CLAUDE.md` on 2026-09-07 (K105). They had grown to
a third of that file, which every session in this repo pays for on every turn,
and none of it is instruction — it is history.

## [Unreleased]

### Fixed
- Komplet kart reguł większy niż jeden `Read` (25 tys. tokenów) jest dzielony na części, a prompt wymienia wszystkie (2027-01-02, `DEV-budget-context`). Dotąd bramka końcowa dostawała tylko początek reguł.
- Implementerzy mają `maxTurns: 80`; frontmatter `40` unieważniał skalowanie budżetu ORC-182.
- Ostrzeżenie ORC-128 (pliki z decyzji bez właściciela) liczy własność po zawężonym zakresie jednostki, nie po grubym `dirs` warstwy.
- Sonda i hash drzewa `/orchestrate` kotwiczą się w katalogu projektu, nie w cwd agenta.
- TP5: znaczniki testów w `BUSINESS_RULES` wpisuje warstwa, która dodaje regułę; agent od testów pliku nie edytuje (hook już to blokował).
- `block-unscoped-tests` nie czyta treści heredocu jako poleceń; `block-subagent-commit` przepuszcza `git merge-base`, `tag -l` i `stash list`.

### Added
- `audit-projects.mjs --fix-templates` i `--fix-runtime`: naprawa dryfu szablonów i `runtime.yml` w projektach na żądanie.

### Added
- Delegowanie recenzji (2026-12-30, TASK-MULTI-AGENT-007, część 1). `runtime.yml → delegation.review: {provider: agy, tier}` włącza recenzenta w `/analyze` i `/orchestrate`; poziom `auto` dobiera `agy-review.mjs`, mapowanie w `config/model-tiers.json`. W sesji herdr recenzja biegnie w osobnej zakładce `agy-review` tego samego space. Telemetria: `step.external` (dostawca, model, poziom, tokeny, zarzuty potwierdzone i odrzucone), rola `external-review`. `project.yml → project.delegation` materializuje się do `runtime.yml`. Pominięta recenzja kończy się pytaniem, czy recenzować przez Claude (`docs/agy-review-fallback.md`). Każde uruchomienie `agy` trafia też do `~/.claude/metrics/agy-review.jsonl` (projekt, task, faza, model, poziom, tokeny, liczba zarzutów).

### Added
- `agy` jako recenzent faz, domyślnie wyłączony (2026-12-29, TASK-MULTI-AGENT-002, ORC-183 / ANL-064). Włączenie: `project.agy_review: true` w `project.yml`, `--overrides {"agyReview": true}` dla `/orchestrate`, `--agy-review` dla `/analyze`. `scripts/agy-review.mjs` uruchamia `agy` tylko do odczytu na migawce śledzonych plików bez `.env`; weryfikator Claude potwierdza albo odrzuca każdy zarzut. Brak recenzji nie zatrzymuje fazy, raport o nim mówi. Eval: `tests/flow-evals/agy-review/run.js` (atrapa `agy`).

### Changed
- Mniejszy kontekst startowy i tańsza eksploracja (2026-12-29, TASK-CONTEXT-DIET-001). Reguły `rules/nestjs-ddd` (bez `README.md`) i `rules/common/database-migrations.md` mają `paths:`, więc ładują się przy pracy z pasującym plikiem, a nie na starcie każdej sesji. Hook `explore-model-guard`: `Explore` na haiku, `ecc:code-explorer` bez opusa.

### Removed
- `TEAM-STATE.md` przestaje być częścią systemu PM (2026-12-03, TASK-PM-TEAMSTATE-DROP-001). Hook `session-start-pm.js` wstrzykiwał go w całości (ok. 100 KB, ok. 25 tys. tokenów) do każdej nowej sesji, a w telemetrii plik był ostatnio czytany 7.11 i zapisywany 14.11. Hook usunięty razem z wpisem `SessionStart` w `hooks.json`; szablon `templates/project-orchestration/TEAM-STATE.md` usunięty. Znacznik projektu PM w `statusline-pm.js`, `security-impl-feedback.js` i `setup-project.sh` to teraz `project-orchestration/tasks/` (hooki) i `KANBAN.md` (setup). Aktywny task bierze się wyłącznie z `tasks/`. `/pm-status` liczy ze `tasks-digest`, `/pulse` nie zapisuje już żadnego dashboardu poza KANBAN, agenci tech-lead i product-owner raportują zamiast dopisywać do pliku. Pliki `TEAM-STATE.md` w instancjach nie są już czytane przez nic i można je usunąć.

### Changed
- Wyczerpany budżet implementera nie kończy się już zwykłym GO, a dwa fałszywe halty na odroczeniu typechecku znikają (2026-12-03, TASK-ORC-FALSE-GO-001). (A) `IMPL_SCHEMA.unfinished`: niepusta lista cofa próbę do implementera bez weryfikatora, po ostatniej próbie halt z `cause: budget` (w `run.end` `budget`, nie `other`); sama notatka `deviation_note` z kategorią `budget` każe weryfikatorowi sprawdzić kompletność zakresu przed GO (api-2: 2 z ok. 9 plików domeny, weryfikator 6 wywołań w 30 s, GO dwa razy; 26 z 255 implementerów ma ≥40 wywołań, 19 z nich dostało GO po 5–13). (B) `probeTypecheckErrors`: gdy `tsErrors` to parafraza, ścieżki błędów idą z `tail` (tylko przy zgodności z `typecheckErrors` sondy) — api-1 stanął na `BLOCKED_BY_PRIOR` przy 6 błędach w późniejszych warstwach. (C) Spec pokryty przez późniejszą warstwę `tests: true` jest odroczony także wtedy, gdy zakres warstwy kodu wymienia go z nazwy — implementer application nie pisze testów, więc api-5 zapętlił się na własnym specu (GO 3×, halt, 6 USD). Instancje bez zmian: silnik emituje `orchestrate-prepare`, agenty to symlinki, wszystkie `runtime.yml` mają `tests: true`.
- Natychmiastowa informacja zwrotna i przyczyny w telemetrii (2026-12-01, TASK-ORC-FEEDBACK-FIX-001). (A) `post-edit-typecheck`: tryb adaptacyjny (tsc >15 s liczy się w tle, wynik przy następnej edycji, najwyżej 2 przebiegi naraz na maszynę; w api 42–45 s), timeout 30 s → 90 s i timeout jako „brak wyniku" zamiast „czysto" (w juz-ide-api `tsc` trwa 45–50 s, więc hook nigdy nic nie mówił), plus nowe błędy w INNYCH plikach niż edytowany (różnica względem poprzedniego przebiegu). (B) Sonda warstwy, która nie zdążyła (fail bez linii kompilatora i z tekstem o limicie), jest ponawiana raz, a po drugim razie to awaria maszyny (`probeCrashed`), nie poprawka dla implementera. (C) `appendEventsDedup` pod zamkiem: wyścig dwóch kolektorów dopisał 77 zdarzeń dwa razy i zawyżył `seq`. (D) `run.end.gate` (`cause`, `round1`, `overrides`, `unblamed`, `ruleIds`) w schemacie i konwerterze: 11/11 no_go nie miało przyczyny. (E) `report-deviation`: `--project` z nazwy konfiguracji → katalog instancji (14/47 zdarzeń trafiało do nieistniejących projektów).
- Budżet implementera rośnie z rozmiarem warstwy, a sonda niesie pliki z błędami typecheck (2026-11-29, ORC-182, TASK-ORC-IMPL-BUDGET-001). (A) `implBudget`: `min(80, 40 + 2 × (n − 10))` wywołań, gdzie `n` to pliki wymienione z nazwy w `layers_scope`/`units[].dirs` albo zmienione w poprzedniej próbie (katalog liczy się jako 0); bez nich nadal 40, jawny `budgets.implement` wygrywa, `DEFAULTS.implTurns` bez zmian (p50 udanych 11, p90 41; 23 z 1115 kroków `died`, 68 USD). Prompt dostaje twardy limit (ta sama liczba co `maxTurns`), próg ostrzegawczy przy 80% i ostrzejsze polecenie wyniku częściowego. (B) `step.checks` sondy niesie `typecheckErrors` i `typecheckFiles` (do 20 ścieżek, bez treści błędów) przy czerwonym typechecku, wyliczone z `tsErrors` (prompt sondy bez zmian); schemat i aneks ADR 0012, ścieżki tylko w lokalnych zdarzeniach. (C) `ts` zdarzenia `step.end` to start kroku w kolektorze; poprawka nie jest jednoliniowa, opisana w zadaniu. Testy: `orchestrate-script` 197, `orchestrate-flow` 42 (z mutacjami szablonu), `telemetry-events` 36, `telemetry-rollups` 24. Szablon 245 803 B (limit 524 288).
- Telemetria wznowień Workflow: każdy start to segment z własnym `run.start` i `run.end` (2026-11-29, TASK-ORC-RUN-RESUME-TELEMETRY-001). Wznowienie zachowuje `runId` i nadpisuje `wf_*.json`, a id `run.start` i `run.end` wynikało z samego `runId`, więc kolejne starty ginęły w deduplikacji. Na api-5 (`wf_9503e6de-dd6`) dało to siedem startów, jedno `run.start` i `run.end` `ok` po segmencie zatrzymanym na `BLOCKED_BY_PRIOR`. Teraz: `scripts/lib/telemetry-segments.mjs` (numer segmentu po `taskId`, dziedziczenie `taskRef` i `engine`), `run.start.run.segment` od segmentu 2 (schemat, addytywnie), rosnące `seq`, `reason` z wyniku poprzednich segmentów, `run.end` segmentu: `halted` z przyczyną przy `ESCALATE_AND_HALT` i `BLOCKED_BY_PRIOR`, `killed`, `no_go`, `ok` tylko po GO bramki, koszt ze świeżych kroków segmentu. Segment 1 zachowuje id sprzed zmiany. Czytniki: `readRunHistory` daje jeden wpis na start (po zatrzymanym segmencie prepare wybiera `resume`, nie `rerun`), rollup przypisuje zdarzenie do powodu jego segmentu, `telemetry-tasks` liczy starty i dolicza kroki bez `taskRef` po `runId`. Collector traktuje nowe `taskId` jako nowy snapshot, także gdy agentów jest mniej. Bez backfillu: zdarzenia api-5 już zapisane zostają. Eval `telemetry-run-segments` (9 przypadków, na kodzie sprzed zmiany 0/9).
- Sonda `dep:validate` ma własne pole wyniku `depValidate` (2026-11-29, ORC-180, TASK-ORC-DEPVALIDATE-PROBE-001, kontynuacja TASK-ORC-DEPCRUISE-BLOCK-001). Prompt sondy rozpoznaje skrypt po nazwie, a `CHECKS_SCHEMA` dostaje `depValidate` i `depValidateReport`. Czerwone cofa warstwę do implementera z liniami `error` z logu i w bramce końcowej zamienia GO na NO_GO, `skipped` i brak pola idą do ostrzeżeń raportu, pole jest w telemetrii (`step.checks.depValidate`, schemat, aneks ADR 0012). Wcześniej pole wybierał model sondy (`lint`, `typecheck` albo żadne, wtedy czerwone znikało bez śladu). Projekty bez `dep:validate` w `checks`: te same prompty, wywołania i raport (576 przebiegów porównanych ze stanem `33730a8`, 0 różnic). Blok `dep-cruiser` nadal nieaktywny. Testy: `orchestrate-script` 185, `orchestrate-flow` 33 (z mutacjami szablonu), `telemetry-events` 33.
- `securitySensitive` rozpoznaje marker braku `threat_model` z opisem (2026-11-28, ORC-178, TASK-ORC-GATE-MODEL-001). `hasThreatModel()` w `orchestrate-prepare.mjs` zastępuje regex dopasowany do całego napisu: pusta wartość, `[]`, `{}` i napis zaczynający się od `null|none|n/a|brak|nie dotyczy|not applicable|-` (po `trim`, bez względu na wielkość liter, z dowolnym tekstem po separatorze) oznaczają brak modelu zagrożeń i bramka końcowa idzie na Sonnecie; ścieżka, URL i lista linków do TM zostają wrażliwe, a Opus (model sesji) nadal obsługuje takie zadania. Na 19 przeczytanych analizach produkcyjnych (zadania Opus bez etapu `threat-model` w planie) 18 ma realny link do TM, a 1 formę pustą (`brak (slot pominięty: …)`); zmiana przestawia tylko to jedno zadanie. Eval `orchestrate-prepare`: 23 nowe przypadki (17 form pustych, 5 realnych wartości, pole nieobecne), 129/129.
- Hook `post-edit-typecheck` dociera do modelu (2026-11-28, TASK-ORC-FIRSTPASS-001). (1) Błędy typów idą jako PostToolUse `hookSpecificOutput.additionalContext` (JSON na stdout, exit 0), nie przez `console.error`, które przy exit 0 widzi tylko terminal. Komunikat jest ograniczony: do 5 błędów w postaci `plik:linia:kolumna TSkod komunikat` (komunikat do 200 znaków) i licznik `+N`; parser i limity w `hooks/lib/typecheck-report.js`. Błędy z edytowanego pliku wybiera porównanie rozwiązanych ścieżek, więc `src/utils.ts` i `tests/utils.ts` się nie mieszają. (2) Matcher `Write|Edit|MultiEdit` w `templates/settings/{nestjs-ddd,typescript-library,nextjs-app,sveltekit}.json` (dotąd `Edit`, więc nowe pliki z `Write` omijały typecheck). (3) Bez zmian: cooldown 120 s (w oknie hook milczy), `TYPECHECK_MODE=off`, exit 0 zawsze, tylko błędy z edytowanego pliku. Testy: 10 nowych przypadków w `tests/flow-evals/hooks` (błąd po `Edit`/`Write`/`MultiEdit`, czysty plik, błąd w innym pliku, ta sama nazwa pliku w innym katalogu, cooldown, tryb off, limit 5 błędów, ucięty długi komunikat; runner dostał `setup.typescript`, `expect_no_context`, `expect_context_max_chars`) i nowy eval `hook-matchers` (12 przypadków, w tym sprawdzacz odrzucający stary matcher), wpięty w `scripts/pre-commit-guards.mjs`. Szablony zmieniają tylko nowe projekty i rematerializację; istniejące `settings.json` projektów i instancji trzeba poprawić osobno.

### Added
- Tryb weryfikatora warstwy „tylko kompletność zadania”: opcja `verifier_scope` (2026-11-29, ORC-181, TASK-ORC-VERIFIER-COMPLETENESS-001, pilot juz-ide-api-5). Klucz `project.verifier_scope: full | completeness` w `project.yml` (trwały, domyślnie `full`) przechodzi przez `materialize-runtime` (walidacja, wpis do `runtime.yml`, wkład do `inputs_hash`) i `orchestrate-prepare` do szablonu; `--overrides {"verifierScope": ...}` działa dodatkowo na jeden przebieg. Zła wartość to twardy błąd (materializacja exit 1, `prepare` exit 3). W trybie `completeness` prompt weryfikatora warstwy nie ma kart reguł ani listy reguł do pominięcia, zakazuje oceny kodu, przejmuje pierwszeństwo nad checklistą z definicji agenta i każe sprawdzić sześć punktów kompletności (jednostki, kryteria akceptacji, decyzje, drobne poprawki, zakres, obecność testów); ustalenia mają `ruleId` `completeness-*`. Schemat werdyktu i pętla warstwy, bramka końcowa, poprawki implementera, `verifySample` i `dep:validate` bez zmian; delegacja reguł i holdout dotyczą w tym trybie tylko bramki. Telemetria: `run.start.run.flags.verifierScope` (tylko w trybie `completeness`), `report.verifierScope`, schemat, `sanitizeRunMeta`, aneks ADR 0012. Bez opcji prompty, wywołania, raport i zdarzenia bez zmian (576 wariantów szablonu z `615ed64` i nowego, 1728 porównań, 0 różnic; kontrola negatywna 576 z 576 się różni). Testy: `orchestrate-script` 194, `orchestrate-flow` 38, `orchestrate-prepare` 137, `materialize-runtime` 35, `telemetry-events` 34; 13 mutacji na prawdziwych plikach zaczerwieniło wskazane zestawy. Pomiar pilota nie wykonany; otwarte: poprawka po NO_GO kompletności dostaje mniej kart (`cardsForFix`), `METADATA.yml` bez zmian (bump w osobnym `chore(release)`).
- Blok `dep-cruiser`, nieaktywny (2026-11-28, TASK-ORC-DEPCRUISE-BLOCK-001, część (b) TASK-ORC-FIRSTPASS-001). `blocks/dep-cruiser.yml` (oś `process`, bez parametrów i bez `requires`) dopisuje sondę `dep:validate` do `checks:` warstw `*:domain` i `*:app` oraz do `final_gate.checks` (`final_gate: true` we wkładzie domeny). Werdykt z kodu wyjścia, brak skryptu w `package.json` daje `skipped` z raportem. Blok nie jest włączony w żadnym `project.yml` ani w domyślnym składzie: skrypt `dep:validate` w juz-ide-api wypisuje dziś 23 264 ostrzeżenia (3,9 MB, 11 s), więc włączenie czeka na poprawkę po stronie api (skrypt ma wypisywać same błędy). Test: fixture `nestjs-ddd-dep-cruiser` w evalu `materialize-runtime` (złoty plik i 7 asercji: sonda w domain, application i final_gate, bez niej w infrastructure i testing, bez bloku w dwóch innych składach; 13 → 21 przypadków). Silnik nie ma pola wyniku dla tej kontroli, więc czerwone `dep:validate` trafia do sondy przez pole wybrane przez model sondy, oczekiwane `lint`; niezmierzone.
- Weryfikator warstwy na próbce: opcja `verifySample` i K5 (2026-11-28, ORC-179, TASK-ORC-VERIFY-SAMPLING-001, fala C programu TASK-ENGINE-EFFICIENCY-001). Opcja domyślnie wyłączona (`--overrides {"verifySample": 0.5}`, liczba z przedziału (0, 1) = udział warstw, które weryfikujemy; wartość spoza przedziału wyłącza ją z ostrzeżeniem): przy sondzie w pełni zielonej w 1. próbie po zwykłej implementacji weryfikator idzie na wylosowanej części warstw (`delegationHash` z zadania, SHA startu i id warstwy, z solą `verify-sample:`), reszta zamyka się jako `GO` z `verifySkipped: 'sample'`. Warstwa po czerwonej sondzie, po NO_GO weryfikatora albo po cichej śmierci jest zawsze weryfikowana. Telemetria: `run.start.run.flags.verifySample` i `run.start.run.verifySkipped` (schemat, `buildRunFlags`, `sanitizeRunMeta`, `runResultFields`), raport przebiegu `report.verifySample = { rate, skipped, sampledIn }`; walidator schematu zna `exclusiveMinimum`/`exclusiveMaximum`. Nowy `scripts/gate-after-verifier-report.mjs` (tylko odczyt zdarzeń): reguły z NO_GO bramki końcowej (`step.ruleHits`), pokrycie raportowaniem i przypisanie do warstw (`blamed`/`unblamed`). K5 w zadaniu: 36 NO_GO z `ruleHits` (od 11.11), 21 identyfikatorów, z 51 par krok i reguła 9 sprawdzalnych kodem, 3 w jednej warstwie, 4 między warstwami, 35 bez możliwości przypisania. Bez opcji prompty, wywołania, raport i zdarzenia bez zmian (testy porównują całość). Testy: `orchestrate-script` 180, `orchestrate-flow` 27, `orchestrate-prepare` 108, `telemetry-events` 32, `telemetry-report` 25, `workflow-metrics`; sześć mutacji szablonu zaczerwieniło właściwe przypadki. Pomiar kosztu i NO_GO z opcją i bez nie wykonany (czeka na część 2 EVAL-003); górna granica oszczędności z telemetrii ok. 3,3% kosztu przebiegu przy udziale 0,5. Prompt weryfikatora i reguły lintu bez zmian (pojedyncze wystąpienia reguł).
- Zestaw do odtwarzania: pełny korpus części 1 na bramce i decyzja o części 2 (2026-11-28, TASK-EVAL-003, sesja 3). `seeded-bugs-full.json`: bramka Sonnet 35/36 i Opus 34/36 (ścisłe, 14 reguł, 36 plików), fałszywe alarmy na 10 czystych 2/10 (Sonnet) i 1/10 (Opus), koszt 25,19 USD (Sonnet 0,175, Opus 0,351 USD za wywołanie). Rekomendacja dla `TASK-ORC-GATE-MODEL-001`: warunek ≤1 na 20 spełniony, ale przedział ufności go obejmuje, więc Sonnet domyślny z weryfikacją na rollupie po 2 tygodniach. `merge-results.mjs --allow-engine-drift` scala porcje z różnych wersji silnika (wersje w `engine.mergedVersions`). Część 2 (pełny `/orchestrate`) oznaczona jako zablokowana ochroną ścieżek `.claude/` i poza zakresem; uprawnień runnera nie zmieniono.
- Jakość pierwszej próby: pomiary ast-grep, dep:validate i Semgrep na korpusie EVAL-003 (2026-11-28, TASK-ORC-FIRSTPASS-001, fala C programu TASK-ENGINE-EFFICIENCY-001). `scripts/firstpass/eval-{astgrep,depcruise,semgrep}.mjs` (bez modelu, na lokalnym klonie), `scripts/lib/firstpass/astgrep-score.mjs`, 3 reguły ast-grep i gotowy patch dla juz-ide-api w `tests/firstpass/` (adapter w `lint:ddd:ratchet`: 12/12 wstrzyknięć, 0 fałszywych na czystych plikach), eval `tests/flow-evals/firstpass`. Wynik: ast-grep i dep:validate wchodzą, Semgrep nie (instalacja usunięta, wynik w repo); Stryker na kontekście `mentions` (624 mutanty, 36,5 s, wynik 32,9% łącznie i 71,2% na pokrytym kodzie) wchodzi warunkowo jako doradczy raport dla zmienionych plików domeny i aplikacji, bez progu blokującego (`tests/firstpass/results/stryker-eval.json`, `tests/firstpass/stryker/`); plan pilota `typescript-lsp` w zadaniu. Hook `post-edit-typecheck` jest dziś niewidoczny dla modelu (matcher `Edit`, stderr przy exit 0), poprawka osobno.
- Karty u implementera raz, poprawka z kartami z ustaleń, schemat bez martwych pól (2026-11-28, ORC-177, TASK-ORC-ENGINE-FIXES-001, fala B programu TASK-ENGINE-EFFICIENCY-001). Cztery podejrzenia z przeglądu kodu sprawdzone testem, który padał przed zmianą: (1) potwierdzone: implementer silnika dostawał karty z promptu i drugi raz z hooka `inject-implementer-rule-cards` (w prawdziwym przebiegu 25 215 bajtów hooka przy całym prompcie 10 172 znaków); hook milczy teraz, gdy w korzeniu projektu leży świeży `orchestrating.json` tej samej sesji, a ręczny implementer dalej dostaje karty (znacznik cudzej sesji, sprzed 8 h, bez `ts` albo nie-JSON go nie wycisza). (2) Potwierdzone: poprawka niosła komplet kart warstwy; `cardsForFix` zostawia karty, których reguły cytują ustalenia (ID z granicami słowa albo nazwa karty), plus pełne wzorce zamiast brakujących kart, karty bez numerów reguł i tryb pliku z kartami; na 24 prawdziwych kartach prompt próby 2 spada z 115 408 do 9 735 znaków, pierwsza próba bez zmian. (3) Potwierdzone: `notes` i `gap` w `IMPL_SCHEMA` nie miały konsumenta; pola usunięte, a stopka kart odsyła lukę w karcie do `deviation_note` (`pattern_card`). (4) NIE potwierdzone: nadpisywania notatki implementera przez weryfikatora na develop nie ma (naprawione w ORC-176); dodany test z dwiema próbami warstwy, kod bez zmian. Testy: `orchestrate-script` 174, `orchestrate-flow` 21, `manual-spawn-rules` 20. Nie zmierzono `m.firstTurnTokens` na żywym przebiegu (wymaga synchronizacji silnika). Po scaleniu `node scripts/sync-global-hooks.mjs --apply` nie jest potrzebne (hook ten sam, zmiana w pliku).
- Zestaw do odtwarzania: przesiew czystych plików, porcje i scalanie, rescore starej formy ID (2026-11-28, TASK-EVAL-003, sesja 2). `replay-seeded-bugs.mjs --cases <ID,…>` wybiera przypadki po ID; `merge-results.mjs` scala porcje wyniku w jeden `replay-result/v1` (odmawia innej wersji silnika, flag, korpusu i powtórzonego wywołania); `--rescore` stosuje normalizację karty (`-pattern` przed `:`) do zapisanych `findings`, więc ścisłe wykrycie z prób 1–2 rośnie z 10/36 do 34/36. Manifest: 5 czystych plików z NO_GO (SB-C02, C05, C06, C09, C11) przeniesiono do `retired` z powodem, czyste pliki to SB-C01, 03, 04, 07, 08, 10, 12, 13, 14, 16. Wyniki: `seeded-bugs-full-partial-1.json` (6 z 46 przypadków, 4,40 USD, pełny korpus wstrzymany limitem 30 USD), `orchestrate-replay-full-1.json` (0,44 USD, `not-started`: zaufany katalog nie znosi ochrony ścieżek `.claude/`). Koszty sesji: A 2,99 USD, B 4,40 USD, C 0,44 USD. Testy E9.1–E9.7.
- Telemetria: numer i powód przebiegu, koszt `/analyze`, zadanie sesji, tury i prefiks pierwszej tury, flagi eksperymentów (2026-11-28, TASK-OBS-020, fala A programu TASK-ENGINE-EFFICIENCY-001). Zmiana addytywna, `v: 1`, stare zdarzenia przechodzą schemat. (1) `run.start.run` = `{seq, reason, flags}`: `orchestrate-prepare` (`scripts/lib/run-meta.mjs`) liczy z zdarzeń tej maszyny, który to przebieg zadania i dlaczego (`first`, `resume` po zatrzymaniu, `redo` po NO_GO, `rerun` po czystym przebiegu), oraz jakie opcje były włączone (`gateDelta`, `gateDiff`, `gateR2Model`, tryb delegacji z ułamkiem holdout); szablon oddaje to w `result.runMeta` (jedna linia w `report`), kolektor w `run.start`. (2) `/analyze`: `run.end` miał tylko czas, więc rollup liczył 261 przebiegów po 0 USD przy 884 USD w krokach; koszt i tokeny kroku zostają w stanie agenta, a `closeRun` składa z nich `m.costUsd` i tokeny przebiegu (bez zmierzonego kroku pole nie powstaje). (3) `session`: `taskRef` z gałęzi (`hooks/lib/session-task-ref.js`, czyta `.git/HEAD`, także worktree) albo z otwartego przebiegu; nie do ustalenia = brak pola. (4) `step.end.m.turns` i `m.firstTurnTokens` z transkryptu kroku (`readTranscriptUsage`; kolektor `/orchestrate` i hook kroków `/analyze`). (5) Rollup: blok `reasons.<powód>.<proces>`, widok `telemetry-report --by reason` (przebiegi, kroki, koszt, koszt na przebieg, udział); eksport go nie niesie. Granice: `seq` zna tylko zdarzenia tej maszyny, przebieg w toku się nie liczy, natywny resume Workflow pod tym samym `runId` nie tworzy nowego `run.start`. Testy: `telemetry-events` 31, `telemetry-sessions` 17, `session-usage` 10, `telemetry-rollups` 23, `telemetry-report` 23, `orchestrate-prepare` 106, `orchestrate-flow` 16, `workflow-metrics` (E8). Aneks do ADR 0012.
- Migracja sygnatur skrzynki (2026-11-28, TASK-FEEDBACK-LOOP-001, część 4). `scripts/migrate-inbox-signatures.mjs` (`scripts/lib/inbox-migrate.mjs`): ścisłe wydobycie pól z prozy `## Occurrences` (karta `*.md` z jednym identyfikatorem reguły albo jedna pełna ścieżka), sygnatura z pól i scalenie rekordów o tej samej sygnaturze (`previous_ids`, suma `occurrences`, suma `projects`). Zakres wąski: tylko `proposed` bez claimu i bez cytowań id poza skrzynką; zmiana nazwy pojedynczego rekordu tylko z `--rename`. Wynik na skrzynce (526 rekordów): 0 scaleń, udział jednorazowych 91,1% przed i po, więc skrzynki nie zmieniono; liczby i decyzja do właściciela w `TASK-FEEDBACK-LOOP-001` („Pomiar migracji"). Nowy eval `inbox-migration` (6 przypadków).
- Raport tygodniowy: kandydaci na regułę lintu (2026-11-28, TASK-FEEDBACK-LOOP-001, część 3). `telemetry-report --weekly` ma piątą sekcję z 10 najczęstszymi regułami z ustaleń weryfikatora warstwy i bramki końcowej (`lintCandidates` w `telemetry-weekly.mjs`; suma po agentach i procesach, reguła `new` liczona osobno, remis rozstrzyga id, więc raport jest deterministyczny). Każdy wiersz: liczba ustaleń, udział, podział weryfikator/bramka i forma id (`karta:reguła`). Rollup nie rozdziela ustaleń wg werdyktu, ale `findings` to te same pozycje co `violations`, więc to w praktyce reguły z NO_GO; sekcja mówi to wprost. Test `lint-candidates-top-10-…` w `telemetry-report`; test sekcji raportu z 4 na 5.
- Zamykanie i wygaszanie zgłoszeń skrzynki (2026-11-28, TASK-FEEDBACK-LOOP-001, część 2). Nowy `scripts/inbox-housekeeping.mjs [--write]`: trailer `Fixes: DEV-<id>` w commicie (historia bieżącej gałęzi) zamyka rekord `proposed`/`promoted` jako `resolved` (`resolved_at` = data commita, `resolved_by: commit <sha>`, `fixed_by` pilnuje, żeby rekord otwarty ponownie po poprawce nie wrócił do `resolved`), a jednorazowe `proposed` bez ruchu przez 30 dni przechodzą na `expired` (nowe wystąpienie otwiera je ponownie, `report-deviation` traktuje `expired` jak status zamknięty). Rozszerzone `scripts/lib/inbox-claims.mjs` (`parseFixesTrailers`, `planFixes`, `planExpiry`, `applyStatusChange` z `change.fields`); `dismissed` zostaje decyzją człowieka, commit jej nie unieważnia. `scripts/cron/telemetry-weekly.sh` woła przegląd przed raportem tygodniowym. Poprawka z testów: frontmatter rekordu trzyma ścieżkę w `affected_file`, bo klucz `file` nadpisywał nazwę pliku rekordu w `readInboxEntries` (teraz nazwa pliku zawsze wygrywa). Nowy eval `inbox-housekeeping` (8 przypadków, w tym prawdziwe repo git w katalogu tymczasowym).
- Sygnatura zgłoszenia skrzynki z pól, nie z prozy (2026-11-28, ORC-176, TASK-FEEDBACK-LOOP-001, część 1). `deviation_note` w schematach implementera i weryfikatora to obiekt `{category, card, ruleId, file, text}` (kategoria = enum `CAUSES` telemetrii, wymagane tylko `text`); `normalizeDeviationNote` przyjmuje też dawny tekst z prefiksem `[kategoria]`. `report-deviation.mjs` dostaje `--card`, `--rule-id`, `--file`, a sygnaturę liczy nowy `scripts/lib/inbox-signature.mjs`: `ruleId` z kartą → reguła silnika → plik z kategorią → dawny slug powodu; rekordy bez pól zachowują dawne nazwy, długie ścieżki dostają skrót. Poprawka błędu z przeglądu kodu: notatka weryfikatora nie nadpisuje już notatki implementera z tej samej warstwy — `settled.deviation_notes` zbiera obie (z polem `from`), a krok 5 `/orchestrate` zgłasza każdą osobno. Nowy eval `inbox-signature` (8 przypadków) i 2 przypadki w `orchestrate-flow`; `CLAUDE_INBOX_DIR` pozwala testom CLI pisać poza prawdziwą skrzynką. Pola sygnatury trafiają do rekordu jako `card`, `rule_id`, `affected_file`.
- Zestaw do odtwarzania (2026-11-28, TASK-EVAL-003, fala A programu TASK-ENGINE-EFFICIENCY-001). Dwie części w jednym formacie wyniku `replay-result/v1` (wersja silnika i flagi `gateDelta`/`gateDiff`/`gateR2Model`/delegowanie w każdym wyniku). (1) Korpus wstrzykniętych błędów: `tests/replay/seeded-bugs.manifest.json`, 36 plików juz-ide-api z jednym naruszeniem reguły z karty (14 reguł z 8 kart, 11 operatorów w `scripts/lib/replay/mutations.mjs`) i 10 czystych, przypięte do SHA; manifest niesie ścieżki, operatory i skróty, nie treść cudzego kodu (`build-seeded-corpus.mjs --check` odtwarza wszystkie przypadki). `replay-seeded-bugs.mjs` podaje przypadek w prawdziwych promptach weryfikatora warstwy i bramki (`buildVerifierPrompt`/`buildFinalGatePrompt` z CORE) i liczy wykrycia (ścisłe, nazwana reguła, łagodne), fałszywe alarmy i koszt per reguła i model; domyślnie tryb próbny, `--run` wymaga limitów kosztu, `--matrix` wybiera pary rola:model, `--rescore` przelicza zapisany wynik bez modelu. (2) Odtwarzanie zadań: `tests/replay/tasks.manifest.json` (12 zamkniętych zadań: SHA startu, zatwierdzona analiza, pliki i testy z diffu wzorcowego) i `replay-orchestrate.mjs` (worktree klonu bez `origin`, telemetria do katalogu tymczasowego, limit `--max-tasks` domyślnie 1, zapis wersji silnika zainstalowanego w `~/.claude`, bo to ona wykonuje komendę). Pomiar: próba 6+2 × {weryfikator:Sonnet, bramka:Sonnet, bramka:Opus} = 24 wywołania, 4,70 i 2,60 USD w dwóch przebiegach, reguła nazwana 6/6 i 6/6 (weryfikator), ścisły zapis ID tylko 1–3 z 6, bo modele zapisują kartę jak w ścieżce z promptu (`…-pattern`), czego normalizator telemetrii nie scala; czysty plik SB-C02 ma prawdziwe naruszenia QH8/QH9. Część 2 zatrzymuje się na kroku 1 `/orchestrate` (zapis `.claude/run-state/` w trybie nieinteraktywnym wymaga zgody), więc żaden pełny przebieg nie został ukończony; blokada i decyzje właściciela w `docs/tasks/TASK-EVAL-003.md`. Test: `tests/flow-evals/replay-corpus` (80 sprawdzeń, w pre-commit; trzy mutacje kodu i jedna mutacja aliasu zaczerwieniają właściwe przypadki).
- Telemetria kosztu sesji interaktywnych (2026-11-27, TASK-COST-CONTEXT-001, K6). Hook `session-usage-log` (Stop + SessionEnd) zapisuje proces `session` z samymi licznikami `usage` (tokeny, cache, `costUsd`), bez treści, ścieżek i session_id. Stop dopisuje przyrost nie częściej niż co godzinę (`SESSION_USAGE_FLUSH_MS`), SessionEnd dopina resztę; suma zdarzeń o tym samym `runId` = koszt sesji. Raport jakości danych nie liczy już audit/hook/pre-commit jako „kroków bez kosztu". Na flotę: `node scripts/sync-global-hooks.mjs --apply` po scaleniu
- Okrojone karty w trybie `on` i delegowanie w bramce końcowej (2026-11-27, ORC-175, TASK-ORC-LINT-DELEGATION-002). (1) `leanCardText`/`leanCards` (blok CORE szablonu): reguła delegowana do lintu zostaje w karcie jedną linią ok. 80 znaków z `[lint]` (z wciętym ciągiem dalszym i blokami kodu), wiersze tabel z samymi regułami delegowanymi znikają, karta bez reguły do oceny wypada; tryby `holdout`/`fallback`/`off` dają prompt bez zmian bajt w bajt. (2) `gateDelegationFor`: bramka końcowa ma własny tryb `on|holdout|fallback` (lista z `checks.finalGate`, wynik z `finalProbe.projectLint`, ziarno `[zadanie, SHA startu, "final-gate"]`), wpis w `report.delegation` przed każdym wywołaniem i `[lint_miss]`. (3) Tryb pliku kart: obok pełnego pliku powstaje `…:lean`, a `delegation.leanDrop` z prepare niesie karty w całości delegowane. (4) Telemetria: kolektor łączy wpisy z krokami `final-gate*`, schemat i konwerter dopuszczają `delegation`/`delegatedRules`/`lintMisses` w roli `gate` (aneks ADR 0012, rollup w `roles.gate.delegation`). Decyzje właściciela: skrót zamiast wycięcia, holdout 30%, próg przecieku najwyżej 1 `lint_miss` na 30 bramek. Testy: `orchestrate-script` 166, `telemetry-events` 25.
- Pilot „dowód niezależny od autora" (2026-11-24). Szablony tasków (`task-minimal`, `task-standard`, `task-security-first`): każde kryterium akceptacji kończy się `— dowód:` (komenda i oczekiwany wynik, test, metryka, recenzent). `task-analysis-template.md`: opcjonalne, zakomentowane pole `success_evidence` (`criterion`/`proof`/`expected`). Agenci doradczy `tech-lead` (zasada „Independent proof" w Principles) i `backend-technology-expert` (sekcja `### Independent Proof` w raporcie, wiersz w Success Criteria). Nic nie jest egzekwowane maszynowo; to pilot do porównania jakości kryteriów i liczby zwrotów z bramki przed zmianą i po niej. Implementerzy, weryfikatorzy i komendy `/analyze`, `/orchestrate` bez zmian.
- Delegowanie reguł z weryfikatora warstwy do lintu projektu (2026-11-20, ORC-174, TASK-ORC-LINT-DELEGATION-001). Trzy etapy, każdy odwracalny; projekt bez wpisu ma `runtime.yml` i prompty bez zmian. (1) Wbudowana kontrola `lint-ratchet` w `checks:` (`tools/lint-ratchet/run.mjs`): zakres liczy kod (git diff względem SHA startu, bez cudzej pracy), woła skrypt ratchet projektu na plikach zmiany warstwy, wynik trafia do sondy jako `projectLint` (`pass|fail|skipped`) i do raportu dla implementera jak `conformance`; czerwony cofa warstwę, `skipped` (brak skryptu, brak plików, błąd narzędzia) nigdy nie jest zielenią. Liczy też reguły na poziomie `warn`. (2) Blok `lint-delegation` (`block_params.lint-delegation`: `script`, `files_match`, `delegated_rules`, `holdout`) dopisuje kontrolę do warstw kodu i testów oraz do bramki końcowej i niesie do `runtime.yml` sekcję `verification:`. Weryfikator warstwy dostaje listę „te reguły sprawdził kod, nie powtarzaj" tylko w kroku, w którym lint faktycznie się wykonał; 20% kroków (deterministycznie) idzie z pełnym zakresem jako grupa kontrolna; naruszenie reguły z listy, które lint przepuścił, weryfikator zgłasza ze znacznikiem `[lint_miss]` i blokuje jak dotąd. Bramka końcowa zostaje z pełnym zakresem do czasu pomiaru. `prepare` odrzuca regułę, której karty nie ma w przebiegu. (3) ID reguł w wyniku weryfikatora i bramki mają postać `<karta>#<ID>` (telemetria: `karta:id`), bo samo `N1` występuje w kilkudziesięciu kartach. Telemetria: `step.delegation`, `step.delegatedRules`, `step.lintMisses` (rola `verifier`), `step.checks.projectLint`, w rollupie `roles.verifier.delegation` per tryb (n, NO_GO, przecieki, koszt) i `qualified` przy regułach. Zmiana addytywna, `v: 1`. Uwaga: zmienił się generator, więc po scaleniu `source_hash`/`inputs_hash` w `runtime.yml` wszystkich projektów wymagają rematerializacji (sam hash, bez zmian merytorycznych); prompt weryfikatora i bramki prosi o ID z kartą u wszystkich projektów, czytniki `ruleId` muszą znać oba formaty. Testy: `lint-ratchet` 12, `orchestrate-script` 154, `orchestrate-prepare` 99, `materialize-runtime` 13, `telemetry-events` 25, `telemetry-rollups` 22, `telemetry-export` 12, `workflow-metrics`.
- Runda 2 bramki końcowej na Sonnecie w trybie delty (2026-11-14, ORC-168, TASK-ORC-GATE-COST-001). Opcja `gateR2Model` (`auto` domyślnie | `sonnet`; przez `--overrides` albo `config/orchestrate-experiments.json`) zmienia model bramki w rundzie 2 na Sonnet, ale tylko gdy działa `gateDelta` i naprawa coś zmieniła (`report.finalGateDelta`). Runda 1 i runda 2 bez delty zostają na dotychczasowym modelu: bramka ma Sonneta, chyba że task ma `threat_model` (wtedy `modelFor` zwraca `{}` i obowiązuje frontmatter `security-e2e-verifier`, czyli Opus). Wartość spoza `auto|sonnet` w pliku eksperymentów daje ostrzeżenie i jest pomijana. Domyślnie wyłączona; od 2026-11-14 włączona tylko dla `juz-ide-api-8` (config); zgodność werdyktu z pełną bramką niezmierzona. Testy: `orchestrate-flow` 15, `orchestrate-prepare` 95; mutacje kodu i walidacji zaczerwieniają właściwe przypadki.
- Ratunek po cichej śmierci implementera widoczny w telemetrii (2026-11-14, ORC-167, część B). Mechanizm ratunku już był w szablonie (sonda diffu Haiku `*-diff-probe-N` → `verify-existing`; w `wf_d10d6f54` 13 plików warstwy poszło do weryfikatora, warstwa skończyła na GO), ale nie zostawiał śladu. Szablon zapisuje `report.silentRescues`, kolektor dodaje `step.rescue = {files, attempt}` do kroku `<warstwa>-impl` bez wyniku oraz `reason` z `result.askErrors`. Kroki przerwanego przebiegu (`status: killed`/`failed`) dostają `outcome: killed`/`failed` zamiast `silent-death` (dotąd zawyżało to liczbę cichych zgonów — `wf_099c384a` był przebiegiem przerwanym ręcznie). Bez zmiany logiki ratunku: nowy agent odtwarzający raport nie jest potrzebny, bo weryfikator dostaje listę plików z sondy.
- Telemetria niesie powody NO_GO (2026-11-14, ORC-167, część A). Rekord `run` w `workflow-steps.jsonl`: `finalCause`, `finalRuleIds`, `round1Verdict`/`round1Cause`/`round1RuleIds`, `finalOverrides` (gałąź maszynowa, która zmieniła werdykt bramki LLM: `conformance`, `unverified-scope`, `minor-repair-red`, `no-verdict`, `stale-tree`), `gateDelta`, `endedAt`, `haltLayer`, `haltCause`. Rekord `step`: `ruleIds`, `violationCount` i `reason` dla NO_GO bez ustaleń. Szablon zapisuje `report.finalGateOverrides` w czterech miejscach, w których maszyna zmienia werdykt. 8 z 9 przebiegów `completed` z `finalVerdict: null` zatrzymało się na warstwie (`endedAt: layer`), jeden to nieaktualny snapshot po wznowieniu pod tym samym `runId` — kolektor dopisuje teraz nowszy rekord. Kod: `scripts/lib/telemetry-gate-fields.mjs`, test E6 w `tests/flow-evals/workflow-metrics`.
- Eksperymenty silnika per projekt (2026-11-12, ORC-166). `config/orchestrate-experiments.json` (`{"<katalog projektu>": {"gateDelta": true}}`) włącza `gateDelta`/`gateDiff` dla jednego projektu bez wpisywania czegokolwiek w jego sesję czy repo; `orchestrate-prepare` stosuje wpis przed `--overrides` (jawne nadpisanie wygrywa). Wpisy: `juz-ide-api-1..8` → `gateDelta` (początkowo tylko `juz-ide-api-8`, rozszerzone 2026-11-14) (po pierwszych 5 przebiegach dynamicznych bramka to 45% kosztu, a druga bramka po naprawach ok. 22%). Potwierdzone na prawdziwych przebiegach: skrypty po ORC-165 przechodzą okno zatwierdzenia.
- Okno zatwierdzenia a długość linii (2026-11-11, ORC-165). Okno Claude Code obcina każdą linię skryptu dłuższą niż 4096 znaków i wtedy odrzuca cały skrypt („approval is unavailable"), nawet poniżej 200 000 znaków; ORC-162 emitował args w jednej linii (69 838 znaków w api-3). `scripts/lib/script-literal.mjs` zawija długie stringi, `emitScript` minifikuje sam szablon i kończy exit 6 przy linii > 4000, `workflow-lint` WL19 (ERROR) lintuje linie > 4000.
- Weryfikator warstwy bez zawężenia kart (2026-11-11, TASK-ORC-CONTEXT-CURATION-001, ORC-164). Powtórka na archiwum werdyktów (`scripts/card-citation-replay.mjs`) pokazała, że zawężenie z ORC-163 gubiło blokujące cytowania weryfikatora (9 z 25 NO_GO). Weryfikator dostaje komplet kart planu (`cardsForVerifier`), implementer i naprawa zostają zawężeni, bramka bez zmian. Tryb pliku: `cards-verify-<warstwa>.md`.
- Karty reguł per warstwa po tagach (2026-11-11, TASK-ORC-GATE-COST-001, ORC-163). `scripts/lib/card-scope.mjs` przypisuje kartę z `always`/triggera do warstw o pasujących tagach (`forLayers`); karty przekrojowe, `any:*` i bez tagów idą do wszystkich, karty samych pominiętych warstw do nikogo poza bramką. `cardsFor` w szablonie filtruje po `forLayers`. TS-OBS-LOG-LINE-001: karty na warstwę 91 → 49/40/15 tys. znaków. Bramka końcowa bez zmian.
- Skrypt `/orchestrate` mieści się w oknie zatwierdzenia (2026-11-11, TASK-ORC-GATE-COST-001, ORC-162). Claude Code pokazuje skrypt „Run a dynamic workflow?" do 200 000 znaków (2.1.322, nieudokumentowane); skrypty 285–370 tys. znaków dawały „approval is unavailable" i zejście do trybu ręcznego. `orchestrate-prepare --emit-script`: minifikacja (`scripts/lib/script-minify.mjs`, szablon 191 639 → 108 651), karty reguł do `<skrypt>.context/` gdy brakuje miejsca (`scripts/lib/script-offload.mjs`, `renderCards` w trybie pliku), exit 6 gdy nic nie wystarcza. Evale: `orchestrate-flow` (minifikowany skrypt = te same prompty i raport, tryb pliku), `orchestrate-prepare` (3 przypadki).
- Eval `orchestrate-flow` (2026-11-11, TASK-ORC-GATE-COST-001): pierwszy test CAŁEGO silnika bez LLM. Skrypt `orchestrate.template.mjs` jest wykonywany jako funkcja async z atrapą agenta, a atrapa wymusza NO-GO bramki → naprawę → rundę 2. Sprawdza miejsca wywołań, których testy wyciętych funkcji nie dotykały (runda naprawcza, opcje `gateDelta` i `gateDiff`, niezmieniony prompt pierwszej bramki, brak śladu opcji bez rundy 2). 6 przypadków, w pre-commit; trzy mutacje miejsca wywołania delty zaczerwieniają właściwe przypadki.
- Opcja `gateDiff`: tryb diffu bramki końcowej (2026-11-11, TASK-ORC-GATE-COST-001 E3, ORC-161). Po włączeniu (`--overrides {"gateDiff":true}`) bramka zaczyna od jednego wywołania `git diff -U25 <baza>` zamiast czytać pliki po kolei (mediana 43 wywołań, $5,29 za krok); nowe pliki czyta w całości. Domyślnie wyłączona, bez niej prompt bez zmian. `workflow-lint`: nowy jawny wyjątek WL6 `// WL6-EXEMPT: <powód>` (marker bez powodu nie działa), 4 testy dwukierunkowe. Eksperyment na jednej instancji, bez pomiaru.
- Opcja `gateDelta`: runda 2 bramki końcowej na delcie (2026-11-11, TASK-ORC-GATE-COST-001 E2, ORC-160). Po naprawie ustaleń bramka sprawdza poprawione pozycje, pliki zmienione przez naprawę i konsumentów zmienionych kontraktów, zamiast czytać całość od nowa (druga bramka kosztuje dziś $4,31 wobec $5,37 pierwszej). Domyślnie wyłączona (`--overrides {"gateDelta":true}`); bez niej tekst rundy 2 jest bajt w bajt taki jak dotąd, pierwsza bramka bez zmian. Plik zadania opisuje protokół eksperymentu.
- Ścieżka pliku w ustaleniach werdyktu, tylko w lokalnych zdarzeniach (2026-11-11, TASK-OBS-019, ORC-159). `step.ruleHits[].file` (opcjonalne, wyłącznie `verifier` i `gate`): prompt prosi o `{ruleId, line, file}`, `normalizeRuleFile` w `telemetry-rules.mjs` zostawia tylko ścieżki względne z `/` (bez `..`, `\`, znaków sterujących, do 200 znaków), schemat v1 ma pole `file`, aneks do ADR 0012 opisuje wyjątek od §3. Rollup i eksport go nie niosą (testy). Dzięki temu da się zestawić `ruleId × plik:linia` weryfikatora z dziennikiem cienia lintu juz-ide-api. Parser lintu w sondzie odpadł: juz-ide-api ma własny dziennik cienia.
- Cztery reguły ciała pliku w `tools/conformance` z pamięci bramki końcowej (2026-11-10, TASK-ORC-GATE-COST-001 E4, ORC-158): `BQ-ONFAILED-DECORATOR`, `BQ-SAFERUN-COMMANDBUS`, `AUDIT-EVENTDATA-CANONICAL`, `BUILD-NO-IMPORT-OUTSIDE-SRC`. Nowy moduł `body-detectors.mjs` (cztery detektory AST wpięte w `analyzeBody`), marker wyjątku z powodem i ratchet jak przy `CH-NO-THROW`. 36 przypadków w evalu `conformance`. Na kodzie juz-ide-api-1 (odczyt): 13 prawdziwych trafień `AUDIT-EVENTDATA-CANONICAL` (powód znika z wpisu audytu), pozostałe reguły 0.
- Wyłącznik pętli NO-GO bramki końcowej, tryb ostrzegawczy (2026-11-10, TASK-ORC-GATE-COST-001 E1, ORC-157). `orchestrate-prepare.mjs` ostrzega i zapisuje zdarzenie `deviation` (`repeat_no_go`), gdy dwa ostatnie runy tego `taskRef` skończyły się NO-GO bramki z tym samym `ruleSignature`; odcisk `null` nigdy nie zatrzymuje. Blokada (exit 5) tylko z `--block-repeat`, wyjście `--allow-repeat`; domyślnie nic nie blokuje. Nowe: `scripts/lib/orchestrate-loop-guard.mjs`, `scripts/loop-guard-replay.mjs` (pomiar na historii), trigger w `defaultCategory`. Zdarzenia sprzed ORC-156 nie mają `ruleHits`, więc kryterium czeka na dane z nowych przebiegów.
- Telemetria werdyktów (2026-11-10, TASK-OBS-018, ORC-156). Zdarzenie `step.end` niesie `step.ruleHits` i `step.rulesChecked` (identyfikatory reguł z werdyktu weryfikatora warstwy i bramki końcowej; `ruleId` znormalizowany w `scripts/lib/telemetry-rules.mjs`, wolny tekst staje się `new`) oraz `step.checks` (wynik sondy per kontrola). `VERDICT_SCHEMA` ma opcjonalne `findings` i `rules_checked`, o które prosi prompt przebiegu (bez zmiany definicji agentów i bez wpływu na `decideVerdict`). Wpis `shadow:<skrypt>` w `checks:` to kontrola w trybie cienia: wynik w `shadowLint`, poza `probeIsRed`. Rollup ma leniwy blok `rules` per rola i agent, eksport przez białą listę. Etap 2 (ścieżka pliku) i `ruleId` z wyjścia lintu: TASK-OBS-019.
- Wzorzec `patterns/infrastructure/cli-runner-pattern.md` (+ `_summary.md`, reguły CLR1–CLR15) i przepisana `rules/nestjs-ddd/cli-runner.md` (jawne ID A1–A14, N1–N8; punkty `[cel]` = fundament na `nest-commander`). Źródło: ADR-0133 i analiza TS-INFRA-CLI-RUNNER-001 w juz-ide-api (instancja api-8), na prośbę orkiestratora tego projektu. Status `experimental`, `**Scope**: project-specific (juz-ide-api)`: jedyny adopter to rodzina juz-ide-api, a `nest-commander` nie przeszedł jeszcze spike'u zgodności z Nest 12. Poprawka rozbieżności: zdanie o `CONFIRM` „dla skryptu npm" zastąpione wymogiem sprawdzania w procesie (obraz distroless). Nowy wariant tagu `platform:cli-runner` w `blocks/_taxonomy.yml`.
- Blok `file-check` i hook `run-file-check` (feedback po każdym zapisie pliku): projekt podaje w `block_params.file-check` jednoplikową kontrolę (`command` z `{FILE}`, `globs`, `exclude`, `timeout_s`), a hook odpala ją po `Write`/`Edit`/`MultiEdit` pasującego pliku i oddaje błąd agentowi jako `additionalContext` w tej samej turze, zamiast po całej warstwie `/orchestrate`. Sukces jest cichy, hook zawsze kończy się kodem 0, komenda idzie przez `execFile` bez powłoki. Test: `scripts/ci/test-run-file-check.mjs`. Zweryfikowany end-to-end na juz-ide-api-develop z `pnpm lint:ddd:file` (0,4–0,6 s na plik). `verify-project-setup` nie traktuje już wzorców glob w parametrach jako brakujących plików.

### Changed
- Koszt tokenów panelu `/analyze` (2026-11-09, ANL-021). Bez `model:` w slocie obowiązuje model i `effort` z frontmattera agenta, a nie „ocena → opus". `backend-technology-expert`: `sonnet`, `effort: high` (było `opus`/`max`); jego slot w blokach `nestjs`, `node`, `ts-library` ma `model: sonnet` i `when:`. Sloty `ddd-modeling`, `impl-analysis`, `pattern-fit` w `ddd/core` mają `when:`. Projekty biorą zmianę po `materialize-runtime.mjs`. `security-e2e-verifier` bez zmian (VETO). Uzasadnienie i odrzucone opcje: `docs/DECISIONS-LOG.md`.

### Fixed
- Siatka `reclassifyMinor` (ORC-141) nie zamienia GO w NO_GO dla uwag wskazujących wyłącznie ścieżki testowe (2026-11-15, ORC-169, TASK-ORC-GATE-COST-001). `throw`, `rzuć` czy `status 409` w `__fixtures__`, `__tests__`, `*.spec.ts` albo `*.mother.ts` nie zmieniają zachowania produkcyjnego; w juz-ide-api-3 (2026-11-14) takie wpisy zatrzymały dwie warstwy przy GO weryfikatora i pustych `violations`. Wpis bez ścieżki, z choć jedną ścieżką produkcyjną albo z jawnym znacznikiem `[zachowanie]` działa jak dotąd. Nie obejmuje przypadku, w którym siatka trafia w samą prozę weryfikatora bez ścieżek (`infrastructure:i-ctor`). Testy: `orchestrate-script` 139 (było 137).
- Pasek statusu `statusline-pm.js` (2026-11-12): `📊` bierze `context_window.used_percentage` i `context_window_size` z JSON-a paska, a parsowanie ogona transkryptu zostaje tylko jako fallback (po `/compact` i na początku sesji dawało brak wartości lub stare dane). `💰` bez zmian: `cost.total_cost_usd` zgadza się z kosztem głównej sesji policzonym z transkryptu po cenach katalogowych Sonneta (rozjazd ≤ $0,09, czyli jedno wywołanie), ale nie obejmuje subagentów (Explore za $0,0785 nie dodał się do sumy), więc przy mocnej delegacji liczba jest zaniżona względem `/usage`.
- `tasks-digest.mjs` czyta taski projektu z `cwd` albo z `--project <dir>` (`project-orchestration/tasks`, w drugiej kolejności `docs/tasks`), a nie z miejsca, w którym leży sam skrypt. Brak katalogu tasków kończy się błędem z exit 2 zamiast danymi z innego repo. Skille `pulse`, `reprioritize` i `task-health` wołają go z `--project .` (TASK-PULSE-DIGEST-PROJECT-PATH-001; w satelicie juz-ide-api-2 digest opisywał wcześniej 56 tasków claude-patterns zamiast 201 własnych).
- Zakres warstwy obejmuje spec w `__tests__/` obok pliku z zakresu (2026-11-15, ORC-170, TASK-ORC-GATE-COST-001). `isCompanion` uznawał za towarzysza tylko test w tym samym katalogu, więc przy zakresie podanym plikiem źródła (`services/oauth-state.service.ts`) `deletionPlan` (ORC-135) odrzucał usunięcie specu `services/__tests__/oauth-state.service.spec.ts` jako „poza zakresem warstwy"; w juz-ide-api-2 (`TS-TOOLING-AUTH-DOMAIN-PURITY-001`, 2026-11-15) przepadły przez to trzy próby `application:oauth-state-port` (ok. 1 mln tokenów), a ten sam mechanizm dotknął `application:secure-token-port` i `domain:hash-port`. Teraz spec o tym samym rdzeniu nazwy w podkatalogu `__tests__/` tego samego katalogu jest towarzyszem. Spec o innym rdzeniu (`oauth-state-performance.spec.ts`) nadal wymaga wpisu w zakresie. Testy: `orchestrate-script` 139 (było 137).
- Pomiar bramki przyrostu testów z czerwonej próby nie przepada (2026-11-16, ORC-171, TASK-ORC-GATE-COST-001). Pętla warstwy robiła `continue` na czerwonej sondzie przed aktualizacją `blocksSeen` (ORC-131), więc 18 bloków zmierzonych w próbie z czerwonymi testami nie chroniło zielonej próby naprawczej z zerowym przyrostem; w juz-ide-api-3 (`TS-ARCH-RP12-SHARED-JOBS-001`, `tests-moderation-notifications`) skończyło się to ESCALATE_AND_HALT po testach zielonych. Teraz `blocksSeenAfter` aktualizuje licznik przed sprawdzeniem czerwieni. Nie obejmuje innych fałszywych alarmów tej bramki (skrypt z asercjami bez bloków `it`/`test`, przerabianie istniejących specy bez `repair: true`). Testy: `orchestrate-script` 143 po scaleniu ORC-169, ORC-170 i ORC-171 (było 137).

## [3.10.0] — 2026-11-08

### Added
- Poprawki po przeglądzie (2026-11-08, ORC-155). (1) `verify-answer-sources` zwraca `answers: { total, answered, open, auto }`: `answer: null` i pusty string nie są odpowiedziami, więc operator nie liczy ich grepem po „answer:” (juz-ide-api: raport „11/11” zamiast „1/11”). (2) Reguła pytań procesowych zawężona do fraz o przeglądzie i bramce (`doczytać historię zamówień` czy `kontrola decyzji płatności` nie są już odrzucane); `SENSITIVE_RE` ma granicę słowa, więc „poprawnego” nie blokuje `auto_accept`; pytanie z jawnym `basis` (nadmiar ponad `max_questions`) nie jest luką przeglądu. (3) ORC-155: błąd uruchomienia testcontainers przed pierwszym testem (`address already in use`) to `ENV_BLOCKED` w `test-implementer`: jedna powtórka, jeden komunikat, luka zamiast pętli; `docs/orchestrate-manual-mode.md` utrwala zasadę, że orchestrator uruchamia testy sam, wyłącznie z listą plików zmiany, a pełne zestawy odpala człowiek. Zadania z feedbacku: `TASK-ORC-WORKFLOW-FALLBACK-001`, `TASK-ORC-FINAL-GATE-CHUNKS-001`, `TASK-ANL-APPROVED-DIFF-CHECK-001`, `TASK-ORC-ENV-BLOCK-001`.
- `/analyze` i `/orchestrate`, poprawka 2 do ADR 0017 po przebiegach w ośmiu instancjach (2026-11-08, ANL-061..063, ORC-152..154). (1) `verify-answer-sources.mjs <artefakt> --check-frontmatter` (kod w `scripts/lib/frontmatter-check.mjs`) biegnie zawsze po zapisie artefaktu, niezależnie od `analyze.resolve`: exit 2 z numerem linii dla `rag:` z `: ` w wartości, ` #` ucinającego wartość `rag`/`stack_blocks` i braku `rag`/`task`/`status`; szablon artefaktu ma pola `rag:` i `stack_blocks:`. (2) Bramka końcowa `/orchestrate`: pierwszy przebieg ma termin werdyktu po 70% limitu i zakres tylko z listy zmian; `security-e2e-verifier` zna `## 🔒 Security Pre-Analysis` i w `/orchestrate` nie generuje threat-modelu. (3) `docs/orchestrate-manual-mode.md`: tryb ręczny przy niedostępnym Workflow (wynik częściowy = `NO_GO` `machine`) plus zalecenie chunkowania bramki >~40 plików. (4) Budżet `decision-gate` w bloku `decision-registry` 12 → 30, a ANL-017 zawęża wpisy `needs_scope_check` do tagów taska i dzieli bramkę na dwa wywołania przy >15 (wymaga `materialize-runtime.mjs` w projekcie). (5) Pliki konfiguracji lintu chronione hookiem `config-protection`: `/analyze` nie wpisuje ich do zakresu agenta, a `prepare` tylko ostrzega, gdy taki wpis jest; zablokowana edycja to wpis „otwarte" i `report-deviation --category config`, bez obchodzenia hooka. (6) `/analyze` dopisuje do pliku zadania sekcję `## 🔒 Security Pre-Analysis` (nowy punkt listy zapisów). Wstecznie zgodne; `orchestrate-tree-hash`, `report-deviation`, nazwy skryptów i format artefaktu bez zmian.
- `/analyze`, poprawka ADR 0017 po teście na trzech analizach (2026-11-08, ANL-034/040/051). (1) Luka w przeglądzie nigdy nie jest pytaniem: skill doczytuje brakujące pliki sam, a gdy się nie da, wpisuje „Luka przeglądu" do `## Przebieg`; `verify-answer-sources` odrzuca (exit 2) pytanie bez `decision:`/`rec` i pytanie o proces analizy. (2) Linia instrukcji dopasowana do stanu: skrypt zwraca `instruction` (`ok` tylko gdy wszystko `bulkEligible`, inaczej np. `ok 1,2 · 3: odpowiedź`); brak linii „Przyjęte automatycznie: 0"; w `rec` zakaz znaczników podstawy (exit 2); w czacie zakaz akapitu syntezy. (3) Po zatwierdzeniu agent zmienia WYŁĄCZNIE artefakt analizy: bez edycji kodu, `package.json`, lockfile, plików zadań i luk, bez `status: done`, commitów i merge'y; implementacja to `/orchestrate`. Eval `analyze-resolve`: 54 przypadki. Sufit `commands/analyze.md` bez zmian.
- `/analyze`: pytania ze zweryfikowanym źródłem przyjmują się same, a raport w czacie jest krótki ([ADR 0017](docs/adr/0017-auto-przyjecie-pytan-ze-zrodlem-i-krotki-raport.md), ANL-060, zmienione ANL-040/056/057). (A) Pytanie `canon`/`precedent` ze zweryfikowanym cytatem, `two-way`, `domain: tech`, bez `USER_CHALLENGE`, flag decyzji i słów-kluczy RODO/prawo/bezpieczeństwo dostaje `answer` = opcja `(recommended)` i `answered_by: auto`; człowiek widzi jedną linię „Przyjęte automatycznie: N" i cofa „cofnij N"; flaga `analyze.resolve.auto_accept` (parametr bloku `resolve_auto_accept`, domyślnie `true`, `false` = zachowanie sprzed zmiany); `verify-answer-sources` liczy `autoEligible` i `auto.pending`, a `orchestrate-prepare` odrzuca `answered_by: auto` bez uprawnień (exit 2); `resolve_stats` ma `auto_total`/`auto_reverted`. (B) `bulkEligible` obejmuje `new-pattern` w domenie tech; parser `--reply` rozumie „ok", „przyjmuję rekomendacje", „tak, zatwierdzam rekomendacje" i „zatwierdzam" (przyjęcie plus `approve.granted`, a przy pytaniu `one-way`/`USER_CHALLENGE` `hold` z numerami). (C) `batch_size` domyślnie 10; w czacie tylko linia `TASK-ID: <co to zmienia>`, linia automatyczna, pytania `ask`/`rec` i jedna linia instrukcji; meta-proces w `## Przebieg` artefaktu, zakaz pytań spoza ask/rec. Projekty z `analyze.resolve` muszą ponownie zmaterializować `runtime.yml`. Sufit `commands/analyze.md` w `ceilings.json` podniesiony o niewielki margines.
- `/analyze` rozstrzyga otwarte pytania z dokumentów projektu, a decyzję zawsze podejmuje człowiek (ANL-054..059, [ADR 0016](docs/adr/0016-rozstrzyganie-otwartych-pytan-w-analyze.md), Etap 1): krok 1.b szuka źródła i precedensu z cytatem sprawdzanym skryptem `verify-answer-sources.mjs`, pytanie ma dwie linie (`ask` plus `rec` z podstawą), odpowiedź zbiorcza „ok wszystkie" / „ok poza 3 i 5" obejmuje tylko pytania dwudrzwiowe ze zweryfikowanym źródłem, a po odpowiedzi `resolve-finalize.mjs` pilnuje zakresu zapisu i zamyka plik pytania. Parametry bloku `decision-registry`: `questions_format` (domyślnie `none`, dzisiejszy flow), `questions_dir`, `resolution_sink`, `question_task_link` (`true` = `awaits_question` w `project-orchestration/tasks`), `resolve_max_questions`, `resolve_batch_size`; sekcja `analyze.resolve`; parametry bloków mogą mieć `enum`. Hook `check-human-voice` zna pole `rec` i nie dzieli już pytań po zagnieżdżonych listach. Eval `tests/flow-evals/analyze-resolve` (31 przypadków). Nie scalone i bez rollout-u do projektów.
- Sonda `/orchestrate` mapuje z nazwy linter (`ruff`, `eslint`, `flake8`…) na pole `lint` i runner testów na `tests`; wykonana komenda nie dostaje `skipped` (ORC-151, pcu TASK-062: `ruff check` oddawało skipped w czterech warstwach).
- Hash drzewa (ORC-139) pomija pliki brudne przed startem, których nie obejmuje żadna warstwa, więc edycja cudzych plików przez równoległą sesję nie unieważnia GO (ORC-150). Sonda hasha podaje powód, gdy zwraca pusty hash (`error` w odpowiedzi, ślad w `askErrors`). Odmowa odroczenia czerwonego typechecku loguje powód, gdy sonda nie przekazała błędów tsc (ORC-082).
- Testy tylko jako `pnpm test:{e2e|integration} <pliki>` (ORC-149): globalny hook `block-unscoped-tests` odrzuca w każdej sesji i u każdego subagenta wszystkie inne uruchomienia testów Node (`npx vitest`, `npm run test`, `pnpm test -- <plik>`, gołe `pnpm test*`, katalogi, globy, `xargs`), a sonda `/orchestrate` rozwija każdy check `test*` do `tools/scoped-tests/run.mjs` (pliki zmiany od SHA startu). Wspólna reguła w `hooks/lib/test-guard.js`, opcjonalny `.claude/test-guard.json` (`allow`, `allowUnit`), eval `tests/flow-evals/test-guard` (49 przypadków). Testy jednostkowe są domyślnie pomijane z jawnym komunikatem.
- ORC-149, poprawki po pierwszym prawdziwym przebiegu: sufiks `*.int.test.ts` liczy się jako integration; `allowUnit` w platform i framework-polityczny; skille `tdd-workflow` i `verification-loop` oraz allow-listy w `templates/settings/*` bez pełnej suity (`npm run test:coverage`, `pnpm test *`, `npx vitest *`).
- `/analyze` dostał dwie reguły z inboxa: ANL-052 (brak pliku zadania jest jawny w raporcie, nie cichy) i ANL-053 (zmiana sygnatury portu, komendy lub zdarzenia albo usunięcie pola DTO, modelu odczytu lub schematu: `dirs` jednostki obejmuje implementację i wołających z późniejszych warstw, a każdy plik z grepa po nazwie pola ma właściciela). ANL-046 obejmuje też composition root i schemat konfiguracji.
- Blok `nestjs` ma parametr `threat_model_when_extra` (doklejany do `when:` stage'a threat-model, jak `strategy_fit_when_extra`); juz-ide-api-1 wpisał słownictwo blokowania użytkowników i anty-stalkingu. Hash drzewa ORC-139 pomija `.claude/agent-memory`: zapis pamięci weryfikatora w trakcie bramki końcowej unieważniał GO.
- Runda naprawcza po bramce końcowej `/orchestrate` daje implementerowi jawny wyjątek od zakresu dla plików z ustaleń, których nie obejmuje żadna warstwa (ORC-144, eval `final-fix-orphan-files-get-scope-exception`).
- `/orchestrate` rozstrzyga remis o plik testowy na korzyść warstwy `tests: true` także przy tym samym wielosegmentowym `dirs` (ORC-145), kończy warstwę „brak zmian" z lukami weryfikatora jako `GO_WITH_GAPS` zamiast halt cause=machine (ORC-146) i ostrzega w `prepare` o commitach taska w historii, bo baza bramki końcowej to HEAD (ORC-147). Odmowa odroczenia czerwonych testów loguje liczby z listy i z podsumowania runnera (ORC-099).
- `units[].repair: true` dociera do warstwy w wyjściu `prepare` (ORC-148). ORC-111 dodał pole w analizie i w szablonie, ale `expandUnits` go nie kopiował, więc jednostka naprawcza dostawała fałszywy ESCALATE z bramki przyrostu testów, a `--overrides layers.<id>.repair` było odrzucane jako nieznany klucz.
- Ręcznie uruchamiani implementerzy dostają reguły wprost (TASK-AGENT-MANUAL-SPAWN-RULES-001): hook `SubagentStart` `inject-implementer-rule-cards` wstrzykuje karty (`patterns.always` + wzorce warstwy agenta) jako `additionalContext`; hook `PostToolUse` na `Agent` `remind-verifier-after-manual-implementer` przypomina głównej sesji o weryfikatorze
- `hooks/lib/bash-writes.js` i `hooks/lib/engine-project.js`: wspólne rozpoznawanie celów zapisu w Bashu oraz szukanie `runtime.yml`
- `tests/flow-evals/manual-spawn-rules` (15 przypadków) i asercja `expect_context` w evalu hooków
- Silnik `/orchestrate` sprawdza reguły ciała pliku bez udziału modelu (ORC-140, TASK-ENGINE-GUARDRAILS-001): wpis `conformance` w `checks:` warstwy i bramki końcowej uruchamia `tools/conformance/check.mjs --changed --ratchet` względem SHA startu, z zakresem warstwy lub jednostki i bez plików brudnych przed startem. Czerwona kontrola wraca do implementera z dosłownym raportem, w bramce końcowej wygrywa z werdyktem LLM, a krok 4 powtarza ją programem przed `git add`. Reguły `CH-NO-THROW` i `CH-NO-BULLMQ` (handlery komend i zapytań). Wyjątek dopisany w przebiegu (`exception-new`) i zmiana `.claude/conformance.json` czekają na człowieka. Wymaga `materialize-runtime` w projekcie; blok `ddd/layers` i rejestracja hooka czekają na scalenie.
- Hook `check-test-implementer-scope` (ORC-143 w planie, bez wiersza reguły): blokuje agenta od testów, który zapisał kod produkcyjny, także przez skrypt. Plik jest nieaktywny, dopóki projekt go nie zarejestruje.
- `orchestrate-prepare` zatrzymuje start przy pakiecie kilku zadań (ORC-142): dwa z trzech sygnałów (3 różne „PRn", ponad 20 jednostek, ponad 4 konteksty), wyjście `bundle_ack`. Progi przeliczone na 440 istniejących analizach: zatrzymany byłby jeden przypadek.
- `/analyze` oznacza decyzje sprzeczne z kartą albo z fałszywą przesłanką (ANL-049, ANL-050, ANL-051); `orchestrate-prepare` wymaga dla nich sparowanego pytania z odpowiedzią „Zatwierdzam…" będącą jedną z `options`.

### Changed
- `check-subagent-pattern-reads` obejmuje zapisy przez Bash (`sed -i`, `tee`, `>`, python/node) tak samo jak Write/Edit
- `check-domain-purity` zgłasza naruszenia przez `additionalContext` zamiast stderr: ostrzeżenie z exit 0 nie docierało do modelu (`docs/decisions/hook-warning-visibility.md`)
- `sync-runtime-hooks` rozpoznaje zdarzenie `SubagentStart` i matcher podany w nagłówku hooka (`(matcher: Agent)`)
- „Drobne" ustalenia weryfikatora zawężone do komentarzy, logów, formatowania, importów i nazw lokalnych (ORC-141): wpis ze znacznikiem `[zachowanie]` albo pasujący do wąskiej siatki przechodzi do `violations` (GO → NO_GO). W promptach weryfikatora i bramki akapit „karta ma pierwszeństwo nad komentarzem".
- `/conformance-check --dir` zwraca teraz exit 1 także za naruszenia reguł ciała pliku (bez baseline nie ma jak odróżnić długu); szczegóły w `tools/conformance/README.md`.
- Opisy 8 agentów w frontmatterze skrócone (`legal-`, `finance-`, `marketing-strategist`, `backend-technology-expert`, `halt-diagnostician`, `tech-lead`, `product-owner`, `business-rules-auditor`): suma opisów w katalogu agentów spadła o ok. 8,7 KB (ok. 2,2 tys. tokenów w każdej sesji). Tematy routingu zostały w opisach jako słowa kluczowe, przykłady próśb i tryby dostępu przeniesione do sekcji „When to invoke" w ciele. Baseline kontekstu (`ceilings.json`) przechwycony przy każdej zmianie.
- Claimy dopisane do reguł ANL-028, ANL-038, ANL-040, ANL-046 i ORC-138 w `docs/decisions/orchestrate-rule-history.md`; ANL-028 i ANL-040 dostały własne wpisy (miały tylko wiersz w tabeli). Starsze reguły (`engine=1a99827`, pierwszy hash w rollupach) mają adnotację, że okno „przed/po" miesza wiele zmian.

### Fixed
- Szablon analizy i wiersz ANL-028 odsyłały do „ANL-047/047" zamiast „ANL-047/048" (skutek przenumerowania reguł); szablon zsynchronizowany ponownie do projektów.

## [3.9.0] — 2026-10-28

> Wydanie skonsolidowane: obejmuje wszystkie zmiany od [3.5] (2026-05-07). Wersje 3.6.0 (2026-07-31) i 3.8.0 (2026-10-01) były podbijane w `METADATA.yml`
> bez osobnych wpisów w tym pliku, więc ich treści nie da się już uczciwie rozdzielić. Kolejne wydania wracają do zwykłego rytmu.

### Changed
- Domyślny adres embeddera (CT 301) w `knowledge-retriever` (`src/embedder.ts`, `docker-compose.yml`) wrócił z `:8000` na `:8301`. Kontener odpowiada na obu portach identycznymi wektorami; `KR_EMBED_URL` nadal nadpisuje domyślną wartość.

### Added
- `/analyze` wpisuje rejestry kodów błędów, zdarzeń i komunikatów (`error-codes.ts`, `event-names.enum.ts`, eventMap, mapper błędów, słownik `apps/web`) do `dirs` jednostki albo jednostki wiringu (ANL-046, rozszerzenie ANL-045). Karty `repository-pattern` RP3 i `value-object-pattern` VO7 doprecyzowane po zgłoszeniach z juz-ide-api-1 i marketing-hub.
- Karty `controller-schema` (CS11) i `zod-schema-validation` (ZOD6) mają zastrzeżenie zakresu: zagnieżdżony `authorSnapshotSchema` obowiązuje tylko w repo, które go mają (obecnie `juz-ide-api-*`), nie w marketing-hub.
- `orchestrate-prepare` ostrzega o plikach `.env*` w `dirs` jednostki lub `layers_scope` (ORC-138), a ANL-038 nie każe już wpisywać tam `.env.example`: reguła deny `Read(./.env.*)` blokuje agentom ten plik, co kończyło się trzema próbami NO_GO (ai-gateway TS-AIG-104). Eval `units-env-file-in-dirs-warns`.
- Techniki z gstack (TASK-GSTACK-ADOPT-001):
  - `scripts/context-bill.mjs` (A4): rachunek kontekstu stałego (katalog `name`+`description`) i kosztu wywołania (ciało) per agent, skill i komenda, z raportem top N, `--json` i ratchetem `--check` względem `tests/flow-evals/context-budget/ceilings.json` (stan +5% oraz sufit sumaryczny katalogu); legalny wzrost wymaga `--capture` w tym samym commicie.
  - `scripts/sync-fragments.mjs` (B4): wspólne fragmenty z `templates/fragments/` wstrzykiwane między markery `<!-- fragment:NAZWA START/END -->` (`--check`, `--apply`).
  - Kernel dowodowy (A1): pięć reguł dla weryfikatorów i reguła cytatu (finding bez `plik:linia` nie blokuje) we fragmencie `evidence-kernel`, wstrzykniętym do 15 agentów z VETO. Kontrakt wyjścia bez zmian, ok. 1 KB kontekstu stałego na agenta.
  - Werdykt związany z hashem drzewa (A2, ORC-139): silnik liczy hash drzewa roboczego (`git write-tree` z tymczasowego indeksu) przed i po weryfikatorze oraz bramce końcowej; GO z rozjazdem jest odrzucane. Nowy `scripts/orchestrate-tree-hash.mjs` (krok 4 sprawdza przed `git add`, że staged kod to kod zweryfikowany).
  - `/analyze`: klasyfikacja decyzji MECHANICAL / TASTE / USER_CHALLENGE i `door_type` one-way / two-way ze znacznikiem `(recommended)` (B5, ANL-047, ANL-048), pola opcjonalne w szablonie artefaktu.
  - `/review-panel`: adaptacyjny dobór reviewerów (B3). Reviewer bez findingu w 10 ostatnich wywołaniach w projekcie jest pomijany; `NEVER_GATE` (security, compliance, pragmatist), `--full` i `--thorough` wymuszają pełny panel; pominięci są jawnie wymienieni w raporcie. Nowy `scripts/reviewer-stats.mjs`; wyniki per reviewer zapisywane jako zdarzenia telemetrii v1 (patrz niżej), nie w osobnym dzienniku.
  - Polityka powtórzeń evali zależna od rodzaju testu (B2, `tests/flow-evals/lib/eval-policy.mjs`) i kontrola sędziów LLM przed użyciem (B1, `tests/flow-evals/judge-controls/`, `docs/EVAL-JUDGE-CONTROLS.md`).
  - `/checkpoint handoff`: punkty „Remaining Work" mają znacznik pochodzenia `(uruchomiono)` / `(przeczytano)` / `(zgadnięto)`; zgadnięte trafiają po wznowieniu do „Zweryfikuj najpierw" (C2).
  - Higiena repozytorium (C1): `LICENSE` (MIT, Juz-Ide Team), `SECURITY.md`, obraz Qdrant przypięty do `v1.18.2`, skan zależności `scripts/cron/osv-scan.sh` z `.osv-scanner.toml` i walidacją wyjątków (`ignoreUntil` + powód), kontrola zgodności wersji METADATA.yml z `package.json` i `package-lock.json` w `count-assets --check`.
  - `scripts/ci/validate-prompt-structure.mjs` (A3): wymagane kroki i ich kolejność w `/analyze`, `/orchestrate` i `/review-panel`, piny na tokeny czytane maszynowo oraz lint archeologii (numery issue/PR, narracja o incydentach, daty poza `## Changelog`) z ratchetem per plik w `tests/flow-evals/prompt-structure/`; `--capture` odmawia wzrostu baseline'u bez `--allow-growth`.
  - Telemetria v1 (B3, ADR 0012 aneks): nowy `process: review-panel` i pole `step.findings` (addytywnie, `v: 1` bez zmian), walidator z `allOf`, `if/then/else` i `not`; `telemetry-report` pomija panel w sumach bez `--process`, rollupy liczą `findings` per rola, eksport ma je na białej liście. `scripts/reviewer-stats.mjs` zapisuje i czyta zdarzenia telemetrii; stary dziennik migruje się sam do `.migrated`; usunięto `REVIEW_PANEL_STATS_FILE` i `--file`. Jedyne zawężenie dotychczasowego kontraktu: wzorzec `project` w schemacie odrzuca teraz `.` i `..` (zapis rollupu poza katalogiem rollupów).
  - Sprzątanie archeologii w promptach (A3): 78 trafień w 42 plikach → 0. Daty ISO, genezy reguł i opowieści o incydentach wyniesione z agentów, kart wzorców, komend i skilli do `docs/decisions/prompt-history/` (`agents.md`, `cards.md`, `skills-commands.md`); reguły, ich ID i kolejność bez zmian. Baseline ratchetu wynosi teraz 0, a jedyny wyjątek (wiersz ORC-098 w rejestrze) siedzi w allowliście.
  - `LICENSE`: właściciel praw Juz-Ide Team (`author` w `METADATA.yml` ujednolicony).
- Sonda `/orchestrate` cytuje `tail` zamiast go streszczać (ORC-137, TASK-ORCH-PATTERN-GAPS-001): błędy lintu kopiowane razem z linią nagłówkową pliku, żeby runda naprawcza trafiała w właściwy plik. Karta `refine-providers` PRV2 opisuje wariant D7 (`<RedirectToSignIn>` jako fallback `<Authenticated>` z flagą jednokrotności i wyłącznikiem `auth_retry`). Claim: `DEV-orc-026` w dół o 50% (`engine=0acca0b`).
- Karty reguł zgodne ze stosem (ORC-136, TASK-ORCH-CARDS-STACK-MISMATCH-001): blok `node` niesie `security-invariants-pattern-plain` i `safe-error-propagation-pattern-plain` zamiast kart NestJS/DDD, `conventions-pattern` zdjęty z `always`; `orchestrate-prepare` nie ładuje kart warstwy z `layers_skip`; karta loggera ma zakres per token. Claim: `DEV-orc-044-implementation` w dół o 50% (`engine=11de3f4`).
- Silnik `/orchestrate` usuwa pliki za implementera bez Bash (ORC-135, TASK-ORCH-IMPLEMENTER-FILE-DELETE-001): pole `deleted_files` w wyniku implementera i krok mechaniczny `git rm` zamiast tombstone `export {}` lub „brak zmian". Ścieżki spoza zakresu warstwy, bezwzględne, z `..`, z metaznakiem powłoki i brudne przed startem są odrzucane; usunięte pliki nie wchodzą do `git add`, a weryfikator i bramka końcowa dostają ich listę. Claim: `DEV-orc-087-domain` w dół o 50% (`engine=cbe74d7`).
- `npm run telemetry:weekly` i `telemetry:weekly:dry`: raport tygodniowy odpalany ręcznie z logiem na terminalu, bez crona (wrapper `scripts/cron/telemetry-weekly.sh` zostaje, nic go nie instaluje).
- Reguła deklaruje metrykę (TASK-OBS-017, ADR 0015 D6, ADR 0011 aneks): pole `claim` (`metric`, `direction`, `threshold`, `engine`,
  opcjonalnie `process`) w rekordzie skrzynki `promoted` i linia `**Claim:**` we wpisie rule-history; nowy stan skrzynki `resolved`
  (zamknięty, `report-deviation` otwiera go ponownie przy nowym wystąpieniu). `telemetry-report.mjs --claims` daje werdykt
  `confirmed | no_effect | regressed | insufficient_data` (min. 20 przebiegów po obu stronach okna wokół hasha silnika);
  `--weekly` zapisuje `telemetry/reports/<RRRR>-W<ww>.md` (4 sekcje: delta tydzień do tygodnia z silnikami, claimy, jakość danych,
  reguły bez claimu) i zmienia status rekordów (`confirmed` → `resolved`, `regressed` → reopen) wyłącznie przy werdykcie
  zaufanym: w oknie „po" co najmniej połowa przebiegów szła pod hashem claimu (silnik zmienia się niemal z każdym commitem,
  23 hasze w dwa tygodnie). Zmianę statusu zapisuje raport, commituje człowiek. Pre-commit ostrzega (nie blokuje) o nowej regule
  ORC/ANL bez claimu; `telemetry-freshness` pilnuje, że raport tygodniowy powstał; wrapper crona `scripts/cron/telemetry-weekly.sh`
  (wpis w crontabie dodaje człowiek). Pierwszy claim: ORC-117 (`retryCost` ↓ 20%, silnik 57f8f64, proces orchestrate) —
  **na dziś `no_effect` (21,9% → 23,3%), udział silnika w oknie „po" 4,8%, więc status bez zmian**. Claimów dla ORC-098/100 nie ma:
  powstały 04.10, a hasze silnika są w rollupach dopiero od 10.10. Eval `telemetry-report` +10 przypadków (20), `reporting-hygiene` +2 (9).
- Raport nad rollupami (TASK-OBS-014, ADR 0015 D6): `scripts/telemetry-report.mjs` czyta wyłącznie `telemetry/rollups/`
  (liczniki sumowane po hostach). Widoki `--by engine|process|role|project|week`, `--engine <hash>` (okno 7 dni z danymi przed i po
  pierwszym dniu silnika: first-pass, fałszywe GO, NO_GO bramki, udział kosztu powtórek, cichy zgon, gęstość odstępstw per
  sygnatura; szum poniżej 20% albo 2 pp, próba poniżej 10 = `insufficient_data`; podaje też udział przebiegów pod tym silnikiem
  w oknie „po"), `--data-quality`, `--json`, `--md`. Wspólny czytnik `telemetry-rollup-reader.mjs` zastąpił pętlę w
  `flow-live.loadBaseline`. Eval `telemetry-report` (10 przypadków, pre-commit). Na danych z października `--data-quality`
  pokazuje: 78% przebiegów bez `engine`, 43% kroków bez kosztu, 53% odstępstw w `other`.
- Taksonomia przyczyn i wynik PAUSE (TASK-OBS-013, ADR 0012 aneks, ADR 0015 D5): `cause` dostaje `pattern_card` i `plan`;
  `defaultCategory(trigger, ruleRef)` mapuje `ANZ-LAYER-*` → `plan`, `ANZ-PATTERN-*` → `pattern_card`.
  `report-deviation --trigger agent_note` bez `--category` to błąd użycia (exit 1); opis `deviation_note` w szablonie Workflow
  i `commands/orchestrate.md` mówią, jak kategorię wybrać. `/analyze` z `analyze.exit: PAUSE` zamyka przebieg `--outcome ok`
  (było `halted`: 61 z 62 przebiegów). Nowy `scripts/inbox-reclassify-other.mjs` (podgląd; zapis tylko z `--apply`) i dwie
  reguły treści w `validate-commands.js`; eval `telemetry-events` +3 przypadki (14). **Skrzynka: udział `other` 209/244 (85,7%) →
  34/244 (13,9%)** po reklasyfikacji 175 rekordów w dwóch falach zatwierdzonych przez człowieka (86: `karta`/`card` → `pattern_card`,
  `layers_scope`/`dirs` → `plan`; 89: `verifier`, `typecheck`, `test`, `lint`, `infra`, `budget`, `config`, `scope`, w tym 18 z kategorią
  poprawioną ręcznie wbrew propozycji słów kluczowych). Zmienia się wyłącznie linia `category:` (81 rekordów dostało ją, bo dotąd
  jechały na domyślnej z triggera).
- Fałszywe GO i koszt taska w rollupie (TASK-OBS-012, ADR 0012 aneks): pierwszy krok bramki końcowej niesie `step.blamed`
  / `step.unblamed` (warstwy wskazane przez naruszenia; `final-gate-blame.mjs`, kolektor + `telemetry-backfill-gate-blame.mjs`
  uzupełniający 216 przebiegów z `wf_*.json`). Rollup: `verdicts`/`agents` per rola (`goJudged`, `falseGo`, `noGoJudged`,
  `falseNoGo`), `finalGate` per proces i lokalny blok `tasks` (przebiegi, koszt do pierwszego GO, czas); eksport wysyła
  z `tasks` tylko rozkłady, `findLeaks` łapie też `BOT-005a`, `TS-SIM-002A`, `DS009-…`. Eval `telemetry-gate-blame`, rozszerzone
  `telemetry-rollups` i `telemetry-export`. **Październik: 51 fałszywych GO na 406 ocenionych (12,6%, dolna granica)**;
  per agent (≥ 20 ocenionych): `code-quality-verifier` 17,1% (28/164), `refine-quality-verifier` 13,0% (3/23),
  `bot-code-verifier` 8,6% (3/35), `aig-code-verifier` 6,6% (7/106), `scope-invariants-verifier` 3,7% (1/27).
  Dla 124 naruszeń bramki nie da się wskazać warstwy (dokumenty, luki, przyczyna maszynowa), więc to nie jest pełna miara.
- Blokady z hooków w telemetrii (TASK-OBS-011, ADR 0012 aneks): nowy `process: hook`; 9 hooków blokujących
  (`block-root-grep`, `block-subagent-commit`, `pre-workflow-lint`, `check-delegation`, `check-patterns-read`,
  `check-subagent-pattern-reads`, `check-approval-before-impl`, `check-security-considerations`,
  `productivity-watchdog`) zapisuje przez `hooks/lib/hook-telemetry.js` jedno `step.end` z `outcome: halted`
  i `step.role` = `<hook>:<reguła>` WYŁĄCZNIE przy zablokowaniu (bez treści komendy, ścieżek i `session_id`).
  Zapis best-effort, ok. 5 ms tylko przy blokadzie, `HOOK_TELEMETRY=off` go wyłącza. Eval `hook-telemetry` (16 przypadków, wszystkie 9 hooków).
  Trzy hooki dostały stałe id reguł: `root-grep`, `subagent-git`, `task-pre-analysis` / `security-suggest` / `security-section-empty`.

- ADR 0015 i EP-OBSERVABILITY-002 (2026-10-22): przegląd telemetrii pokazał, że metryki kończą się na werdykcie bramki (samoocena), nie widzą skilli, komend ani agentów poza Workflow, nie sprawdzają, czy reguły ORC coś poprawiły, a 97 ze 106 kategorii w skrzynce to `other`. Kierunek: `kind: outcome.human` (decyzja człowieka po przebiegu, przetrwanie diffu, revert), `process: tool` i plan w każdej komendzie, blok `tasks` i fałszywe GO w rollupie, `telemetry-report.mjs` z deltą per wersja silnika, `claim` w regułach i skrzynce z automatycznym `resolved`. Sześć tasków TASK-OBS-012…017; dwa dotykające `hooks/` czekają na odmrożenie.

- Triage skrzynki zgłoszeń 2026-10-22…24, silnik `/orchestrate` ORC-120…132: `build` w `checks.finalGate` liczy się jak `typecheck` (ORC-120);
  `final_checks` z analizy, lint w sondzie po naprawie i uczciwy prompt rundy 2 (ORC-121); karta z tagami spoza uruchamianych warstw nie
  wchodzi do doboru (ORC-122); NO_GO wymuszone lukami podaje stan sondy, a po naprawie luki są oceniane od nowa (ORC-123); pliki brudne
  przed startem są chronione w promptach i sondach, po zniszczeniu pracy właściciela w ai-os-bot BOT-041 (ORC-124); ścieżka względna
  i bezwzględna to jeden plik (ORC-125); `deferred` jest dowodem dla GO_WITH_GAPS (ORC-126); plik wspólny jednostek nie jest luką jednostki
  (ORC-127); `prepare` ostrzega o plikach z decyzji bez właściciela (ORC-128), o tasku bez uruchamianych warstw (ORC-129) i o brudnym
  drzewie z pracą taska, z obejściem `--overrides {"dirtyAtStart": []}` (ORC-130); runda naprawcza obejmuje warstwy z `layers_done`,
  a pomiar przyrostu testów 0 po dodatnim nie daje fałszywego haltu (ORC-131); `prepare` zapisuje baseline brudnych plików w
  `.claude/run-state/` i przy wznowieniu na tym samym HEAD liczy jako cudze tylko pliki sprzed pierwszego uruchomienia (ORC-132); „brak zmian” przy pracy warstwy już w drzewie idzie do `verify-existing` z sondą (ORC-133); awaria sondy z braku pamięci kończy warstwę jako `machine`, nie jako czerwień kodu (ORC-134). Reguły analizy: katalog nowych testów w `include` runnera (ANL-044) i właściciel pliku rejestrującego nowy element w planie (ANL-045). Karta CV5 dopuszcza kolokację testów obok handlera, blok `python` nie ciągnie karty piramidy testów TypeScript.
- Karty wzorców: DS5/CH10 (asynchroniczne `policy.check`), WT4/WT5/WS2/N5 (refine-spa), RP8 (nieznany event zgłaszany przez logger
  repozytorium); kolekcje RAG `code_iam` i `code_marketing_hub`; `**/.claude/run-state/` w szablonie `.gitignore`. Agenci:
  `content-reviewer` maxTurns 60, `security-e2e-verifier` bez `Task(Explore)`, `state-reader` maxTurns 14 (limit z frontmattera wygrywał
  z budżetem 12 wywołań slotu `decision-gate`). `index-decisions.mjs` wyprowadza `needs_scope_check` z odwrotnego `supersedes`
  (juz-ide-api-2: BDR-090 → BDR-083/089 bez `superseded_by` w uchylanych wpisach).

- `governance` (juz-ide-api-2, 2026-10-21): (1) globy kanonu zostają globami — `runtime.yml → params_globs`, `scripts/resolve-params.mjs` rozwija je w chwili startu `/analyze` (ANL-042), `verify-project-setup` ostrzega o rozjeździe wzorzec ↔ lista, wspólny kod w `scripts/lib/path-globs.mjs`; (2) kanon dociera do `/orchestrate` — `orchestrate-prepare` składa `canon` (`canon_inject` + `strategy_ref`/`canon_ref` taska), bramka końcowa dostaje sekcję „Zgodność z kanonem” z VETO za naruszenie inwariantu (ORC-119, `security-e2e-verifier`); (3) `strategy_fit_when_extra` i `strategy_fit_always_for` zamiast lokalnego bloku z drugim stage'em (ANL-043). Eval: `tests/flow-evals/governance/run.js`.
- ORC-118: sonda warstwy z samymi komendami dosłownymi (`make typecheck`) nie dostaje już linii „skryptu nie ma w package.json → skipped"; `skipped` znaczy tylko brak samej komendy, niezerowy EXIT istniejącej to `fail` (aegis-flow TS-004, ślepa sonda w warstwie `api`).
- `orchestrate-prepare`: ostrzeżenie, gdy `dirs` jednostki lub `layers_scope` zawiera samą nazwę pliku, której nie ma w korzeniu repo (ai-gateway TS-AIG-102: `CLAUDE-LOCAL.md` leży w `.claude/config/`); ANL-038 przypomina, że `dirs` to ścieżki od korzenia.
- ANL-008: ostrzeżenie, że podkatalogi `.claude/knowledge/patterns/` bywają symlinkami (`grep -r`/`find` bez `-L` ich nie widzą) — aegis-flow TS-004 uznał istniejący `python/testing-pattern.md` za brakujący.

- `zod-schema-validation-pattern` (+ `_summary`): wyjątek od `.strict()` (ZOD1/N3) dla schematów odpowiedzi cudzych API (adaptery, klienci dostawców); ANL-038: plik wspólny kilku jednostek (barrel, rejestr) do `dirs` każdej z nich (framework-polityczny FP-005).

- ORC-117: `GO` z `unverified_scope` i `minor_findings` robi jedno przejście naprawcze implementera przed `reverify` (wcześniej drobne ustalenia przepadały, a ta sama linia wracała jako HIGH i wyczerpywała próby warstwy; aegis-flow TS-017). Nowa funkcja `minorPassBeforeReverify` + test.

- Domyślny adres embeddera (CT 301) w `knowledge-retriever` (`src/embedder.ts`, `docker-compose.yml`): `:8301` → `:8000`. Port 8301 nie nasłuchuje (API ML Inference działa na 8000), więc reseed i `retrieve_patterns` dostawały ECONNREFUSED.

- `blocks/nextjs.yml`: sloty `tech-analysis` (nextjs-architecture-expert) i `impl-analysis` (nextjs-quality-verifier) dostały `when:` (słownictwo UI/routingu/Next.js) — bez niego szły przy każdym zadaniu, także backendowym (framework-polityczny FP-005, `DEV-anz-layer-mismatch`).
- `reseed-patterns.sh` kończy się błędem i nie zapisuje stanu świeżości, gdy seed się nie powiódł (embedder niedostępny):
  wcześniej `rag-freshness --record` maskował rozjazd RAG po nieudanym reseedzie.
- Ostrzeżenie, gdy sonda bramki końcowej pomija zadeklarowaną kontrolę (ORC-116), np. `typecheck: skipped`.
- Bramka przyrostu testów (ORC-035) pomija `reverify` (ORC-115): pętla po GO z `unverified_scope` nie kończy już warstwy
  ESCALATE przez zerowy przyrost na nietkniętym drzewie.
- Skrypt silnika emitowany do scratchpada sesji, nie do `.claude/run-state/` (ORC-114): `eslint .` w korzeniu projektu nie
  linituje go już jako kodu projektu.
- `create_when` warstw opcjonalnych jest regexem (ORC-113): `astro-content` i `library-layers` przepisane (wcześniej zdania, więc
  warstwy nigdy nie wchodziły), README bloków i schemat opisują kontrakt, `orchestrate-prepare` ostrzega przed opisem prozą.
- Własność pliku między jednostkami jednej warstwy (ORC-112): przy remisie na grubym `dirs` rozstrzyga `scope.dirs`, więc
  odroczenie czerwonego typechecku (ORC-082) działa też dla `units[]` bez ręcznych `--overrides`.
- `units[].repair: true` w analizie (ORC-111): jednostka testowa, która tylko dopasowuje istniejące testy, nie podlega
  bramce przyrostu bloków (ORC-035). Wcześniej jedynym obejściem było `tests:false` w `--overrides`.
- Sonda typecheck rozpoznaje `dart analyze`/`flutter analyze` (ORC-110): czerwień Fluttera dostaje ścieżki i da się ją
  odroczyć do późniejszej warstwy. Blok `astro-content`: warstwa `site` obejmuje `src/i18n/`, `src/content-system/`,
  `src/types/`, `src/scripts/`, `src/screens/`.
- Ślad oceny zalążków wpisów (ADR 0013, D8): `blog-seed-emit.mjs --check --run-id` zapisuje `checked` (projekt
  włączony) albo `skipped:<disabled|embargo|config>`; nowe `--no-topic --run-id` zapisuje `skipped:no_topic` bez
  pliku. `--check` bez `--run-id` (ręczny audyt) nic nie zapisuje. `/analyze` i `/orchestrate` wołają oba warianty,
  więc lejek odróżnia „oceniono, brak tematu" od „krok pominięty". Agregat liczy `skipped:<powód>` pod blogiem
  `unknown`. Eval `blog-seeds` (18 przypadków).
- Bramki pre-commit w telemetrii (TASK-OBS-010, ADR 0012 aneks): nowy `process: pre-commit`; `pre-commit-guards.mjs`
  zapisuje `run.start` + `step.end` per bramka + `run.end` (`step.role` = stała nazwa bramki, `outcome` ok/failed,
  `m.durationMs`), bez nazw plików z etykiet dynamicznych. Zapis best-effort po zebraniu wyników, ok. 2 ms.
  `appendEventsDedup` ma opcję `dedup: false` (bez skanu historii). Logika w `lib/precommit-telemetry.mjs`, eval `pre-commit-telemetry`.
- Audyt floty i setup w telemetrii (TASK-OBS-004, ADR 0012 krok 4): `audit-projects` zapisuje `run.start`/`run.end`
  oraz `step.end` per projekt × kontrola, także OK (`step.role` = nazwa kontroli, `failed` + `cause: config` przy
  BŁĘDZIE lub OSTRZEŻENIU); nie przy `--gate`, wyłączane `--no-telemetry`. `setup-project.sh` zgłasza do skrzynki
  (`setup_drift`, `--once-per-project`) overlay bez katalogu, nieudaną materializację i ręcznie edytowany README
  wzorców. Założone TASK-OBS-010 (bramki pre-commit) i TASK-OBS-011 (blokady z hooków).
- `scripts/telemetry-export.mjs` + `lib/telemetry-export.mjs` (TASK-OBS-008): paczka agregatów dla serwera zespołu. Biała lista pól (bez `taskRef`, `runId`, ścieżek, sygnatur odstępstw), skan wycieków, stabilne `id` per projekt|dzień|host do upsertu po stronie odbiorcy. Wysyłki jeszcze nie ma. Eval `telemetry-export`.
- `scripts/flow-top.mjs` (TASK-OBS-008): przebieg Workflow na żywo w terminalu: pasek planu N/M (plan z `telemetryPlan` w skrypcie, więc działa też bez wyniku końcowego), wiersz per jednostka z NO-GO naprawione/otwarte, bieżący agent, koszt i porównanie udziału napraw ze średnią z rollupów. Logika w `scripts/lib/flow-live.mjs` (te same konwertery co agregaty), eval `flow-top`.
- Hook `workflow-metrics-stop` (zdarzenie Stop): domyka zbiór metryk Workflow po zakończeniu przebiegu w tle. `postrun` odpalał się przy starcie i pomijał przebiegi w toku (ai-gateway 2026-10-15: 45 kroków, ok. $11 poza metrykami). Instrukcja: `docs/TELEMETRY-HOWTO.md`.
- Next.js: 5 nowych wzorców z kartami reguł, zweryfikowane z nextjs.org/docs 16.4 (2026-10-12):
  `auth-boundaries` (DAL jako granica, `proxy.ts` tylko filtr wstępny, autoryzacja w akcji i
  handlerze, DTO), `route-handlers` (Route Handler vs Server Action, webhooki z HMAC,
  `revalidateTag(tag, profile)`), `env-secrets` (`NEXT_PUBLIC_` zamrożone w buildzie, jeden
  zwalidowany moduł `server-only`), `security-headers-csp` (CSP statyczny vs nonce w `proxy.ts`,
  koszt: wszystkie strony dynamiczne, brak PPR), `observability` (`instrumentation.ts`,
  `onRequestError` z redakcją cookie/authorization/query). Karty `_summary.md` dla wszystkich
  12 wzorców `nextjs/` (wcześniej żaden nie miał karty, więc nie wchodził do iniekcji w zwartej formie).
- `blocks/nextjs.yml`: wyzwalacze dla nowych wzorców. Dopasowanie słów to podciąg
  (`orchestrate-prepare.mjs`), więc użyto fraz wielowyrazowych (`environment variable`,
  `security header`) zamiast gołych `env`/`header`.
- Higiena raportowania (TASK-OBS-007, ADR 0011 B1/B4/B5): pre-commit wypisuje zgłoszenia skrzynki
  bez ruchu (`promoted` > 7 dni, `proposed` > 14 dni; ruch = najnowsze z `last_seen`/`reopened_at`/
  `first_seen`; nigdy nie blokuje); `audit-projects` raportuje jako INFO agentów, kategorie wzorców
  i skille obecne w `.claude/`, a niewnoszone przez kompozycję (`surplusIssues`);
  `telemetry-freshness` pilnuje `~/.claude/metrics/audit-daily.log` (ostatni dzień roboczy 07:30 + 2 h
  zapasu); `scripts/cron/audit-daily.sh` sam szuka node (PATH, potem najnowszy z nvm) zamiast zaszytej
  `v24.14.1`. Eval `reporting-hygiene`. Wpis crona do podmiany ręcznie — patrz nagłówek skryptu.
- Plan przebiegu i wersja silnika w `run.start` (TASK-OBS-006, ADR 0012): `orchestrate-prepare`
  emituje `telemetryPlan` (warstwy × implementer/verifier + bramka) i `engine` (hash commitu
  claude-patterns), skrypt zwraca je w wyniku, collector dopina do `run.start`; `telemetry-emit
  run-start` też dopisuje `engine`. Schemat: opcjonalne pole `engine`. Agregat dzienny:
  `engines.<hash>.<proces>` tylko dla przebiegów z `engine`. Cena `claude-haiku-5-5` w
  `~/.claude/metrics/prices.json` (poza repo, stawki do 100k tokenów promptu).
- Agregaty dzienne telemetrii i indeks skrzynki (TASK-OBS-005, ADR 0012 krok 5):
  `scripts/telemetry-aggregate.mjs` zapisuje `telemetry/rollups/<projekt>/<dzień>.<host>.json`
  (liczniki per proces × rola × wynik × przyczyna, p50/p90 czasu, koszt, first-pass yield, udział
  i skuteczność napraw, `run.end` per wynik, gęstość odstępstw; bez `taskRef`, `runId`, ścieżek).
  `scripts/generate-inbox-index.mjs` generuje `docs/tasks/_inbox/index.json` ze znacznikiem
  GENERATED; `--check` w pre-commit odpala się, gdy commit rusza skrzynkę. Czytnik nagłówków
  skrzynki wyniesiony do `scripts/lib/inbox.mjs` (wspólny z `report-deviation`). Eval
  `tests/flow-evals/telemetry-rollups/` (13 przypadków), wpis cron `45 7 * * 1-5` po audycie.
- Metryki `/analyze` (TASK-OBS-003, ADR 0012 krok 3): przebieg analizy zostawia zdarzenia v1
  (`run.start` z planem, `step.end` per agent panelu, `run.end`). Dwa nowe hooki —
  `telemetry-agent-start` (PostToolUse(Agent): agent → slot z markera `[slot:<id>]`) i
  `telemetry-agent-stop` (SubagentStop: wynik z transkryptu, błąd API → `failed`/`infra`, pusta
  odpowiedź → `died`/`silent`). Stan w `telemetry/sessions/` (poza gitem, plik na agenta),
  `telemetry-emit run-start/run-end` otwiera i zamyka przebieg (`skipped` dla pominiętych
  slotów, osierocone przebiegi zamyka kolejny `run-start`), reguła ANL-041 w `commands/analyze.md`.
  Test na żywym Claude wykrył, że SubagentStop bywa szybszy niż PostToolUse — obsłużone.
  Hooki są w `hooks/hooks.json`, do `~/.claude/settings.json` wpina je `sync-global-hooks --apply`.
  `transcript-usage.js` zwraca teraz też `toolCalls`, `apiError`, `firstTs/lastTs`, a model
  `<synthetic>` nie jest już liczony jako model kroku.
- Two global blocks, `refine-spa` (framework axis) and `monorepo-layers` (architecture
  axis, requires `ddd/core`), promoted from a local draft in `marketing-hub`
  (`.claude/blocks/web.yml` + `layers-monorepo.yml`, TS-MH-002, 2026-09-15) — step zero
  before `grant-flow` adopts a Refine admin panel (wdrozenie/POSTEP.md "Faza 4",
  2026-09-27). `refine-spa` overlays the already-global `agents/stacks/refine-spa/`
  (`refine-implementer`, `refine-quality-verifier`) and adds 4 patterns in
  `patterns/refine-spa/` (security invariants, structure, providers, testing —
  `⚠ project-specific: marketing-hub`, the only real consumer so far). `monorepo-layers`
  brings `orchestrate.layers` for a pnpm `apps/api`+`apps/web`+`packages/contracts`
  monorepo (domain→application→infrastructure→web optional→testing), with the `web`
  layer VETO'd by `refine-quality-verifier`. Deliberately kept as a **hard requirement**
  on the apps/api+apps/web shape rather than parameterized — `grant-flow` today is a flat
  single package, and generalizing the block's `checks:` (which assume named pnpm
  workspace packages) for a structure with zero validated real adopters would be
  guesswork; full rationale in `blocks/monorepo-layers.yml`'s header comment. Whether/how
  `grant-flow` restructures into this shape is left to its own session.
- Faza 5B of the juz-ide design system rollout — 4 skills, 2 agents, 3 commands in the
  `design-system` block, plus a documented exception to the "no Flutter here" convention
  for cross-stack audit/governance tooling (`blocks/design-system.yml` comment updated):
  `flutter-theme` (Flutter equivalent of `design-tokens`; documents what
  `juz_ide_tokens`/`generate-dart.ts` generates — `ColorScheme.fromSeed`, `TextTheme`,
  `JuzIdeTokens` `ThemeExtension` — and what it doesn't, deferring to
  `patterns/flutter/design-token-pattern.md` for animation/shadow/icon tokens),
  `token-change` (`/token-bump <patch|minor|major>` — 9-step procedure + the
  patch/minor/major decision table, dist-tag channels, deprecation lifecycle),
  `design-audit` (`/design-audit [repo…]` — dispatches `pattern-auditor` + `token-drift`
  per repo, decides when a mechanical migration PR is safe vs. report-only),
  `canvas-backup` (`/canvas-backup <url>` — backs up a Claude Design canvas's source
  files + rendered PNGs to `design-archive/<date>/`, with a
  `scripts/render-artboards.mjs` Playwright renderer); agents `pattern-auditor`
  (screens outside `ui-patterns`, duplicated components, missing edge states) and
  `token-drift` (token literals, deprecated-token usage, `@juz-ide/tokens`/
  `juz_ide_tokens` version skew across repos) in `agents/stacks/design-system/`.
- Block `design-system` (axis `ui`, ADR 0010) for the juz-ide design system — replaces
  the `claude-plugins` plugin from the rollout plan (ADR 0001 rejects plugins). Adds the
  skill category `skills/design-system/`: `design-tokens` (full token list generated from
  the `design-system` repo by `scripts/generate-reference.mjs`, never hand-copied),
  `ui-patterns` (screen patterns approved by the user on 2026-09-26), `screen-build`,
  `visual-check` (Playwright capture script, light/dark × desktop/mobile) and
  `new-screen` with its `/new-screen` command wrapper; agent
  `agents/stacks/design-system/ui-reviewer.md` (read-only screenshot review); hook
  `hooks/check-ui-tokens.js`, which runs the project's ESLint plus design rules on a
  saved `.ts`/`.tsx` and reports through `additionalContext` JSON on stdout.
- New axis value `ui` in `schemas/block.schema.json`. The schema no longer claims that two
  blocks on one axis conflict — the materializer never enforced that (ADR 0010).

### Changed
- Agent `backend-technology-expert` (TASK-PANEL-NODE-ADVISOR-001): nie niesie już stacku jednego
  projektu (NestJS, BullMQ, Redis, PostGIS, `@vytches/ddd`, „rynek polski", stałe wagi kryteriów).
  Krok 0 ustala kontekst z `runtime.yml`, `CLAUDE.md` i ADR-ów; raport zaczyna się sekcją
  `## Założenia`; wybór technologii zaczyna się od tego, co stack już uruchamia; wagi pochodzą
  z projektu albo ranking jest jakościowy; walidacja biznesowa tylko przy istniejącym kontekście
  biznesowym. Frontmatter poza `description` i format raportu bez zmian; diff `runtime.yml`
  w 21 projektach pusty. Sekcja Memory discipline wyjęta z szablonu ADR, w którym tkwiła przez pomyłkę.
- `scripts/index-decisions.mjs`: parser statusu ADR czyta `**Status:** x`, `- **Status:** x`,
  `> … · **Status:** x` i `- Status: **Accepted**` oraz polskie formy rodzaju nijakiego i męskiego
  (`zaakceptowane`, `proponowane`, `przyjęte`…). Wcześniej 8 projektów miało nieczytelne statusy, a w
  framework-polityczny i grant-flow, które mają `decision-gate`, ADR-y traktowano jako aktywne bez sprawdzenia.
- `scripts/generate-claude-md.sh`: domyślne `/orchestrate`, `/scaffold`, `/progress` w tabeli
  Entry Points, gdy `project.yml` nie ustawia `entry_points.*` (13 projektów miało puste komórki).
- Next.js, wzorce istniejące (sprawdzone z nextjs.org/docs 16.4): `auth-pattern` to teraz WARIANT
  z ręczną sesją i wchodzi tylko na `jwt/jose/bcrypt/…`, nie na każde `auth/login` (dokumentacja
  zaleca bibliotekę, a wzorzec uczył projekty na Better Auth własnego JWT); domyślnie wchodzi
  `auth-boundaries`. Przykłady bez Prismy (`db.x.findMany` → funkcje DAL `server-only`).
  `forms-actions`: `route.ts` nadal właściwy dla webhooków i klientów zewnętrznych, nie tylko
  „Server Actions zamiast API". `testing`: usunięto nieistniejące `next/vitest`/`nextVitest()`;
  Vitest nie obsługuje async Server Components (E2E). `data-fetching`: `force-cache` to jawny
  opt-in cache'ujący także żądania z `cookie`/`authorization`, a nie „no-op". Uzupełniono
  `Layer`/`Status`/✅❌ w 7 plikach (baseline lintu 37 → 30).
- `/orchestrate` ORC-104: luka `unverified_scope` należąca do bardziej specyficznej jednostki (np. specyfikacje w `queues/__tests__/` przy jednostce z `queues/`) nie jest już liczona jako luka warstwy nadrzędnej; polecenie sondy startuje z korzenia repo niezależnie od cwd agenta; `layers_done` zapisujemy także po zatrzymaniu przebiegu. Z juz-ide-api-1 TS-AUTH-CAPABILITIES-INIT-001.
- `/orchestrate` ORC-103: runda naprawcza po bramce końcowej porównuje odcisk drzewa przed i po (naprawa bez zmiany plików = ostrzeżenie, bez ponownej bramki); sonda uruchamia padające pliki testowe raz osobno i łagodzi niestabilne testy z ostrzeżeniem; BLOCKED_BY_PRIOR nazywa wcześniejszą warstwę-właściciela i podpowiada `layers_done`. Z zgłoszeń marketing-hub TS-MH-007, grant-flow TS-PROJ-COMPANY-001, ai-gateway TS-AIG-073.
- `/orchestrate` ORC-102: frontmatter analizy, który nie parsuje się jako YAML, zatrzymuje `prepare` (exit 2) zamiast po cichu gubić `units[]`, `decisions[]`, `layers_scope` i `minor_fixes`; hook `check-human-voice` ostrzega o tym przy zapisie analizy. Wykryte: 101 z 926 analiz we flocie miało taki frontmatter (ai-gateway TS-AIG-084).
- `/orchestrate` ORC-100/ORC-101: warstwa zamykana z tymi samymi lukami po powtórnej weryfikacji kończy jako GO_WITH_GAPS bez pozostałych prób (ORC-100); drobne poprawki z analizy leżące poza zakresem każdej warstwy (dokumentacja, KANBAN, karty) wykonuje jedno przejście ostatniego implementera przed bramką końcową zamiast pytania „ja czy ty?” (`report.docFixes`, ORC-101).
- `/orchestrate` ORC-099: czerwone testy, których wszystkie padające pliki należą do późniejszych warstw, są odraczane (`tests: deferred`) jak typecheck w ORC-082; sonda zwraca `testFailFiles` i `testFilesFailed`, a niepełna lista nie odracza (ai-gateway AIG-082).
- `/orchestrate` ORC-098b: wpis `dirs` będący plikiem ma właściciela (dokładne dopasowanie, najwyższa ranga), a remis samych późniejszych warstw odracza czerwony typecheck (ai-os-bot BOT-025, ai-gateway AIG-068). `scripts/report-deviation.mjs --list` pomija uszkodzony frontmatter z ostrzeżeniem zamiast się wywracać.
- `/orchestrate` ORC-098: bramka końcowa nie kończy się już NO_GO z samego `unverified_scope`. Silnik uruchamia `final_gate.checks` własną sondą i oddaje wynik bramce jako fakty; GO z lukami + zero naruszeń + zielona sonda = przebieg kończy się „staged, not committed” z lukami w raporcie (`report.gaps`, warstwa `final-gate`). Brak, ślepa lub czerwona sonda nadal daje NO_GO. Evale: `final-gate-gaps-acceptable-…`, `final-gate-prompt-passes-probe-facts-…`.
- `skills/design-system/ui-patterns` — wzorzec „Lista” wskazuje klocki `@juz-ide/react-ui` ≥ 0.6.0
  (`PageHeader`, `ListFilters`, `ListState`, `StatusPill`, `listPagination`), z regułą „filtry poza `ListState`”
  i zakazem filtra bez parametru w API przy stronicowaniu po stronie serwera; „Znane odstępstwa”:
  `UsersAndRolesScreen` (`marketing-hub`) naprawiony 2026-10-03 (chipy ról po stronie serwera; bez
  wyszukiwarki celowo — D11). Źródło: pierwsze realne listy w `grant-flow` (wdrozenie/POSTEP.md, faza 4).
- `pattern-auditor` and `token-drift` (block `design-system`) revised after the first `/design-audit` run on live
  repos (`marketing-hub`, `grant-flow`, `juz-ide-mobile-app`, 2026-10-03), which verified the procedure end to end
  and exposed gaps in the agent definitions: severity mapping and "do przeglądu" / "udokumentowane" sections in
  `pattern-auditor`, screen discovery by router routes, components from `@juz-ide/react-ui` judged by contract,
  infrastructure screens exempt from the 4 edge states, read-only `find`/`grep` fallback without Glob/Grep;
  `token-drift`: where the deprecation list lives, a definition of "magic spacing", caller-supplied latest version,
  `react-ui` version check, dark-mode category N/A for web.
- `ui-patterns` "Znane odstępstwa" rewritten to the 2026-10-03 audit state (shell, 404 and bootstrap error are now
  in both web apps via `@juz-ide/react-ui`).
- `ui-patterns` (block `design-system`) gained the pattern "Powłoka aplikacji" (app shell:
  full-height layout, 216 px sidebar, menu states, content padding 28/32, mobile drawer instead
  of antd `zeroTrigger`, shell header ≠ page header, ban on literal colors/navy in `AppLayout`),
  based on tooling Variant A and the tokens 0.3.0 Layout/Menu roles. Dark shell is marked as
  derived, not chosen in the canvas. Approved by the user 2026-10-02 (wdrozenie/POSTEP.md).
- `skills/finance/` and `skills/legal/` re-synced from upstream after four
  months. Legal picked up 11 renamed upstream folders (licenses unchanged,
  still Apache-2.0); finance gained 7 skills and reference material for most
  existing ones.
- The three `sync-*-skills.sh` scripts now protect files carrying the
  `<!-- LOCAL — not synced from upstream -->` marker, work without `rsync`
  installed, and resolve upstream skills by their `name:` field rather than by
  folder name.
- DDD rules moved out of the global `~/.claude/CLAUDE.md` into the per-project
  CLAUDE.md, emitted only when the composition includes the `ddd/core` block.
- `schemas/hooks.schema.json` corrected — it had the event name and the entry
  `type` swapped, so it rejected every real hooks configuration in the repo.
- `patterns/flutter/design-token-pattern.md` (+ its rule card) and
  `skills/flutter/flutter-brand-motion/SKILL.md` — added a status note: `juz-ide-mobile-app`'s
  Flutter design-token rollout (`wdrozenie` Faza 5, część A, 2026-09-26) now provides
  `juz_ide_tokens` (`JuzIdeTheme`/`JuzIdeTokens`) as the canonical source for color/typography/
  spacing in new code; `LocalHeroDesignTokens`/`AppTypography` remain canonical only for motion,
  shadow/border helpers, icons, and un-migrated `v1_*`/`brutalist_*` widgets. Flags
  `.claude/rules/dart/design-system.md` (DS-007) in `juz-ide-mobile-app`, enforced by the
  `flutter-quality-verifier`/`flutter-ui-verifier` agents, as not yet reconciled with the new
  system — content-only, no rule/tag changes, not yet reseeded.

### Added
- `orchestrate-prepare.mjs --overrides <file.json>` and `--emit-script <path>`:
  overrides merge into the output (unknown key = exit 1), and the emitted script
  embeds the args, passes `workflow-lint` (exit 4 otherwise) and becomes the
  `scriptPath` (ORC-065).
- `patterns_exclude[]` in the analysis artifact drops false keyword hits from
  pattern selection (ANL-038).
- Rule cards for `zod-schema-validation` and `rate-limit-guard`.
- `schemas/block.schema.json` — describes `blocks/*.yml`, derived from the real
  blocks and checked against `BLOCK_KEYS` in `materialize-runtime.mjs`.
- `docs/CONTRIBUTING.md` — the "how to add a …" procedures, moved from CLAUDE.md.

### Changed
- `/orchestrate` implementer and verifier prompts now carry a search budget:
  locating goes to one batched `Explore` (Haiku) call, `Read` only touches
  files being edited (offset/limit above 300 lines), own `Grep` only targeted.
  Metrics to 2026-09-15 put ~90% of implementer cost in cache-read — context
  growing with every turn — and the stack agents already said "delegate
  discovery"; `general-purpose` (libraries, `node`) never heard it. Baseline
  for the comparison (since 2026-08-15, per step): `domain-application-implementer`
  2.2 M cache-read / $0.81, `infrastructure-implementer` 2.1 M / $0.74,
  `general-purpose` 2.8 M / $0.87 — check `workflow-metrics-report.mjs --by agentType`.
- `domain-application-implementer.md` still told the agent to call
  `Task(codebase-explorer)`, an agent that has not existed since 2026-06-27;
  the call failed and the implementer fell back to grepping itself.

- `agents/stacks/refine-spa/` — `refine-implementer` and `refine-quality-verifier`
  (VETO) for Vite + React + Refine + Ant Design panels behind an identity
  gateway. First consumer: marketing-hub (TS-MH-002); linked through a block's
  `overlay.agents: [stacks/refine-spa/]`.
- `layers[].verify` — a layer may name its own verifier; `inner_loop.verify`
  stays the default. Needed the moment one repo holds an API and a web panel:
  the DDD `code-quality-verifier` has nothing to say about a React provider.

### Removed
- `commands/scaffold.md` and `commands/progress.md` (unused). Also removed: their rows in
  `commands/README.md` and `templates/core.md`, the `entry_points.scaffold` / `entry_points.progress`
  keys in `templates/project.yml.example` and `templates/examples/*-project.yml`, and the
  `CMD_SCAFF` / `CMD_PROG` placeholders in `scripts/generate-claude-md.sh`. Counters: 37 → 35
  commands. Projects with a generated `CLAUDE.md` keep the two stale rows until regenerated;
  `project.yml` entries for these keys are now ignored. `pcu` keeps its own project-local
  `progress.md` (not affected).

### Fixed
- `validate-commands.js`: katalogi systemowe w backtickach (`/tmp`, `/etc`, …) nie są już brane za martwe referencje do komend (fałszywy alarm na wpisie ORC-106 w `commands/orchestrate.md`).
- `templates/gitignore-claude.template`: added `.claude/config/installed.yml` (installation
  manifest, local state). `setup-project.sh` step 5c appends it to the project `.gitignore`;
  previously the file showed up as untracked after setup (`_inbox` record closed).
- `blocks/nextjs.yml`: comment recording that two `tech-analysis` stages under `[nextjs, node]`
  are intentional (framework vs backend perspective); no behaviour change (TASK-PANEL-NODE-ADVISOR-001).
- `templates/stacks/python{,-modular,-pipeline,-ml}.md`: the "Agent Ecosystem" table named
  agents that exist nowhere (`python-implementer`, `api-designer`, `security-verifier`,
  `code-quality-verifier`, `codebase-explorer`, `endpoint-scaffolder`, `test-generator`,
  `pipeline-designer`), so every generated Python `CLAUDE.md` advertised a fleet it didn't have.
  Now lists what `agents/stacks/python/` ships plus the `ecc:*` agents `runtime.yml` actually
  uses. Found via aegis-flow; already-generated project `CLAUDE.md` files keep the old table
  until regenerated with `scripts/generate-claude-md.sh`.
- `templates/stacks/flutter.md` (and its symlink `flutter-clean-arch.md`): same defect —
  `state-manager`, `code-quality-verifier`, `ui-verifier`, `widget-scaffolder` etc. don't exist.
  Table now lists the seven `agents/stacks/flutter-clean-arch/` agents with their real roles
  (two VETO verifiers, performance advisory, security final gate).
- `lint:check` temporarily removed from `checks` in `ddd/layers`, `flat-service` and
  grant-flow's local block: the checks added a day earlier ran lint on `domain`/`application`
  for the first time, surfacing real pre-existing debt (277-2463 errors, up to ~5 minutes per
  run) unrelated to any task, which halted every run with ESCALATE_AND_HALT. `typecheck` stays.
  Fixed one real, isolated `import/order` violation in marketing-hub instead of weakening its
  check. See TASK-ORCH-LINT-BASELINE-001 for the per-project re-enable criterion.
- `/orchestrate` could report GO for work nobody checked (marketing-hub
  TS-MH-005, 4 of 4 infrastructure layers). After a red probe the implementer
  could answer "nothing to do here", and the no-op verifier judged that claim
  without seeing the probe result. A red probe now closes the no-op path: the
  layer ends as `BLOCKED_BY_PRIOR` and the run stops for a human decision
  (ORC-062, `workflow-lint` WL17).
- The "code exists" gate, the silent-death diff probe and the test-block counter
  did not see new files (untracked or fully staged), so tasks that only add files
  ended in a false ESCALATE (ai-gateway TS-AIG-015, marketing-hub TS-MH-003/005).
  All three now share one command that lists untracked files one by one and
  compares against `HEAD`. The counter also catches `describe.each(` and
  `it.each(` (ORC-063, WL18).
- The final gate got its file list from layer reports (no-op layers report
  none) and no pattern cards. It now lists files from the working tree relative
  to the run's `baseSha`, receives every card of the run and is told which files
  were already dirty before the run started (ORC-063).
- The final gate lost its regression tests whenever analysis skipped the testing
  layer; on `ddd/layers` it ran no checks at all. Blocks can now declare
  `final_gate.checks`, which always run. `ddd/layers` and `flat-service` declare
  `typecheck, lint:check, test`, and the `ddd/layers` layers got their own
  `checks` (ORC-022).
- `units[]` in the analysis artifact was silently ignored: four planned
  infrastructure passes became one. Prepare now expands each unit into a
  sub-layer `<layer>:<unit>` and rejects malformed entries with exit 2 (ORC-064).
- `orchestrate-prepare.mjs --json` piped into another process was cut at 64 KB:
  `process.exit()` right after `stdout.write` dropped the unflushed buffer, and
  real args are ~140-190 KB. It now sets `process.exitCode` instead.
- `library-layers` declares `final_gate.checks: ["test"]`.
- A test file next to a scoped file (same directory, same name stem) now counts
  as in scope, so narrowing to `x.map.ts` no longer strands `x.adapter.spec.ts`.

- Optional layers never ran. `layerPlan()` read `a.createWhenHits`, but
  `orchestrate-prepare.mjs` never computed it, so every `optional: true` layer
  reported "create_when nie trafił" — including `api-surface` in
  `library-layers`, which has therefore never executed. Prepare now matches
  `create_when` against the same haystack the pattern triggers use.
- `env:` declared by blocks never left `runtime.yml`. `materialize-runtime.mjs`
  merged it correctly, but nothing copied it into `.claude/settings.json`, so
  `ECC_GATEGUARD: off` in `ts-library`, `ddd/core` and `clean-arch` was a
  statement, not a setting — every project on those blocks still ran GateGuard.
  `sync-runtime-hooks.mjs` now syncs `env` the same way it syncs hooks: adds
  missing keys, unions list-valued ones (`ECC_DISABLED_HOOKS`), leaves hand-set
  scalars alone and reports the conflict.
- `ts-library` also disables ECC's `pre:config-protection`. It blocks every edit
  to an existing `eslint.config.*`, which is right for a service and wrong for a
  published library whose lint config is part of the product — `platform`
  (2026-09-13) could not fix the `eslint.config.js` it was scaffolding.
- `setup-project.sh` never copied the PM dashboards into a fresh project: step 5
  creates `project-orchestration/analysis/TEMPLATE.md` first, so step 7 saw the
  directory, said "already exists" and skipped `TEAM-STATE.md`, `KANBAN.md`,
  `tasks/`. It now tests for `TEAM-STATE.md` and copies without overwriting.
- `/orchestrate` escalated on layers the task never touched: three "zero
  changes" attempts on `domain` (or `application`, for infrastructure-only
  work) looked identical to an implementer that did nothing. Two fixes — the
  analysis now declares `layers_skip: [{ id, reason }]` (ANL-036; prepare
  rejects unknown ids and missing reasons), and an implementer may return
  `changed_files: [] + no_changes_reason`, which the layer verifier confirms
  (`verify-noop` → GO without files) or rejects with concrete gaps.
- Decisions D1–Dn reached agent prompts empty when the analysis spelled the
  field `decision` instead of `choice`; `orchestrate-prepare.mjs` now fails
  the gate and names the field to rename.
- `layers_skip` silently dropped partial work: an analysis that skipped
  `application` "for 7 of 8 contexts" got `skip: true` for the whole layer,
  and the one context that mattered — a live data leak fix — would never have
  reached an implementer (juz-ide-api-2, 2026-09-18). New `layers_scope:
  [{ id, dirs, reason }]` narrows a layer instead of dropping it (implementer
  prompt, verifier prompt, probe pathspec and file attribution all follow the
  narrowed `dirs`, single files included); prepare now rejects a skip whose
  reason says "partially" ("wyjątek", "N z M", "tylko dla", …) and a layer
  listed in both fields (ANL-037).
- `templates/project.yml.example` still advertised `entry_points.orchestrate: "/o"`,
  a command that no longer exists; every project scaffolded from it (nest-kit,
  platform, auth, grant-flow) inherited the dead value. Now `/analyze` +
  `/orchestrate`, and the four project.yml files are corrected in place.
- `verify-project-setup.mjs` reported "setup kompletny" for a project whose
  `runtime.yml` had no `orchestrate` section at all (ai-gateway: `node + zod +
  approval-gate`, no architecture-axis block). `/orchestrate` would have fallen
  back to `GENERIC_LAYERS` — one `general-purpose` layer with no verifier and
  no final gate. The verifier now fails on missing `orchestrate.layers` or an
  empty `inner_loop.verify`, and warns on an empty `final_gate.agent`.
  ai-gateway itself now composes `flat-service`.

### Deferred
- The marketing skills sync. Upstream renamed 20 of the 42 skills we vendor;
  applying it needs the routing tables updated in the same change. Rename map
  is recorded in `skills/marketing/UPSTREAM_VERSION`.

## [3.5] — 2026-05-07

### Added

#### Legal System (NEW) — license-fragmented vendoring

Vendored **12 legal skills** from two upstream sources, applying per-skill
license verification because the legal skill ecosystem is heavily AGPL-3.0
(copyleft, would contaminate claude-patterns' MIT model).

**Sources**:
- [evolsb/claude-legal-skill](https://github.com/evolsb/claude-legal-skill) — 1 skill, MIT (contract-review CUAD)
- [lawvable/awesome-legal-skills](https://github.com/lawvable/awesome-legal-skills) — 11 skills filtered to Apache 2.0 (Anthropic + OpenAI authors)

**Not vendored**: 30 skills (25 AGPL-3.0 + 5 Anthropic-proprietary + 1
Manus-proprietary) — cataloged in `skills/legal/EXTERNAL.md` with
per-license install warnings and commercial-use guidance. Users install
these in their own project per their own license decisions.

**New skills folder** (`skills/legal/<skill>/` flat):
- 7 legal-domain skills: `contract-review`, `contract-review-anthropic`,
  `nda-triage-anthropic`, `compliance-anthropic` (GDPR/CCPA),
  `legal-risk-assessment-anthropic`, `canned-responses-anthropic`,
  `meeting-briefing-anthropic`
- 4 office tools (Apache 2.0): `docx/pdf/xlsx-processing-openai`,
  `security-review-openai`
- 1 meta-skill: `skill-creator-openai` (for authoring custom legal skills,
  e.g., Polish KSH or Kodeks Pracy specializations)

**New agent** (`agents/universal/`):
- `legal-strategist.md` — Sonnet coordinator with **jurisdiction-aware
  hedged voice** ("Under [GDPR Art. 6(1)(b)] and recent CNIL guidance,
  the most defensible position appears to be X. Confidence: medium.
  Jurisdiction: EU general; PL-specific UODO interpretation may differ.")
  Refuses to silently fabricate jurisdiction-specific content. Surfaces
  external skills from EXTERNAL.md when vendored coverage is missing.

**New command**: `commands/legal.md` — `/legal <task>`.

**New patterns** (`patterns/legal/`):
- `jurisdiction-aware-disclaimer-pattern.md` — 4-category disclaimer
  system (educational, GDPR/privacy, contract drafting, litigation/dispute)
  with jurisdiction layer. Sister to finance's regulatory-disclaimer.
- `external-skills-catalog-pattern.md` — how to manage license-fragmented
  skill ecosystems: vendor what's compatible, catalog the rest, sync
  script with `--verify-licenses` mode to catch upstream drift.
  Generalizable beyond legal.

**New script**: `scripts/sync-legal-skills.sh` — license-verifying sync.
The `--verify-licenses` flag is **load-bearing** — catches the case
where an upstream skill relicensed from MIT to AGPL (would require
removal from `skills/legal/`).

#### Strategic Consultation Update

`@product-owner` now consults `@legal-strategist` (in addition to
`@marketing-strategist` + `@finance-strategist`) during strategic work
that touches: GDPR, privacy, contracts, NDAs, ToS, IP, employment law,
or compliance. Trigger keywords expanded.

`/pulse`, `/sprint`, `/reprioritize` skills include the legal lens in
their multi-perspective synthesis.

---

## [3.4] — 2026-05-07

### Added

#### Finance System

Vendored 84 finance skills from
[JoelLewis/finance_skills](https://github.com/JoelLewis/finance_skills) (MIT)
with plugin-aware structure preserved.

**New skills folder** (`skills/finance/<plugin>/<skill>/`):
- 7 plugins with dependency graph: `core` (3 skills, math/stats foundations,
  required by all) → `wealth-management` (32), `compliance` (16),
  `advisory-practice` (12), `trading-operations` (9), `client-operations` (8),
  `data-integration` (4)
- 29 skills include `scripts/*.py` — runnable numpy/scipy implementations
- Each `SKILL.md` declares `## Layer N` (0-7) for knowledge depth
- `PLUGINS.md` documents the plugin map and dependency graph
- `UPSTREAM_VERSION` records the synced upstream commit + version

**New agent** (`agents/universal/`):
- `finance-strategist.md` — Sonnet coordinator with **data-driven hedged
  voice** ("Based on [evidence], the most viable approach appears to be X.
  Trade-offs: ... Confidence: medium.") rather than paralyzing
  "consult an advisor" deflection. Plugin-aware (enforces dependencies).
  Three access modes: through `@product-owner`, standalone, or via `/finance`.

**New command** (`commands/`):
- `finance.md` — `/finance <task>` entry point.

**New patterns** (`patterns/finance/`):
- `layered-knowledge-pattern.md` — 2-D organization (plugin × layer) for
  large skill collections. Generalizable beyond finance.
- `regulatory-disclaimer-pattern.md` — 6-category contextual disclaimer
  system (educational, general principles, regulatory, investment-specific,
  trading operational, business operations). Replaces boilerplate "this
  is not financial advice" deflections that get tuned out.

**New tests folder** (`tests/finance-evals/`):
- Vendored eval framework: `grade_responses.py` + 2 iterations of
  test responses + `evals.json`

**New script** (`scripts/`):
- `sync-finance-skills.sh` — per-plugin rsync from upstream with
  diff + confirm, preserves local meta files (README.md, PLUGINS.md,
  UPSTREAM_VERSION).

#### Strategic Consultation Integration

`@product-owner` now consults `@marketing-strategist` + `@finance-strategist`
in parallel during **strategic work** (roadmaps, sprint planning, milestones,
pricing analysis, growth questions). Skills `/pulse`, `/sprint`, `/reprioritize`
trigger this consultation automatically.

**Boundary**: code implementation skills (`/orchestrate` impl mode, `/tdd`,
`/scaffold`, `/build-fix`, `/verify`, `/code-review`) explicitly do NOT
consult business strategists. They are summoned only for strategy/analysis,
never for code work.

#### Marketing voice updated to match finance

`@marketing-strategist` voice refreshed to use the same data-driven hedged
format as `@finance-strategist` — replacing "I refuse to invent customer
quotes" framing with **"Based on industry benchmarks and [observed
trend]..." + contextual validation note**.

---

## [3.3] — 2026-05-07

### Added

#### Marketing System

Vendored 41 marketing skills from
[coreyhaines31/marketingskills](https://github.com/coreyhaines31/marketingskills)
(MIT) and wrapped them in claude-patterns conventions.

**New skills folder** (`skills/marketing/`):
- 41 skills across CRO, copy, SEO, paid, email, growth, strategy, RevOps
- `product-marketing-context` is foundational — runs first per project,
  creates `.agents/product-marketing-context.md` (agenci czytają też
  `docs/business/…` — patrz niżej)
- `UPSTREAM_VERSION` records the synced upstream commit + version

**New agent** (`agents/universal/`):
- `marketing-strategist.md` — Sonnet coordinator. Enforces context gate,
  routes to the right skill, never fabricates positioning facts.

**New command** (`commands/`):
- `marketing.md` — `/marketing <task>` entry point.

**New pattern** (`patterns/marketing/`):
- `product-marketing-context-pattern.md` — architectural rationale for the
  shared positioning document (the marketing equivalent of `BUSINESS_RULES.yaml`).

**New template** (`templates/`):
- `product-marketing-context.md` — copyable scaffold for `.agents/` (lub `docs/business/`).

**New tools folder** (`tools/marketing/`):
- 60 reference CLI scripts + 75+ integration guides + REGISTRY.md
- For analytics, email, ads, CRM, SEO, payments, referrals
- Reference materials only — not executed from claude-patterns

**New script** (`scripts/`):
- `sync-marketing-skills.sh` — pull upstream updates with diff + confirm,
  records version in `UPSTREAM_VERSION`.

**Design principle**: vendoring (full copy) over submodules — keeps the
"everything is here" promise of claude-patterns. Updates are explicit and
auditable via the sync script.

---

## [3.1] — 2026-04-03

### Added

#### Project Management System (NEW)

Added a complete project management system as a reusable pattern:

**New agents** (`agents/universal/`):
- `tech-lead.md` — Technical PM: tracks blocked/stale tasks, debt, dependencies
- `product-owner.md` — Business PM: customer value, mobile UX, milestone advisory

**New skills** (`skills/orchestration/`):
- `pulse/` — Full team sync (both agents + TEAM-STATE.md update)
- `pm-status/` — Quick read of TEAM-STATE.md (~$0, no agent)
- `task-health/` — Deep task audit (broken deps, stale, orphaned)
- `tech-debt/` — Debt analysis + TECH-DEBT.md update
- `sprint/` — Interactive sprint planning

**New pattern** (`patterns/orchestration/`):
- `project-management-system.md` — Complete system docs, setup guide, conventions

**New template** (`templates/project-orchestration/`):
- Ready-to-copy folder: TEAM-STATE.md, KANBAN.md, TECH-DEBT.md, README.md

**New hook** (`hooks/`):
- `pm-task-check.js` — PostToolUse hook: PM briefing when task files change

**Design principle**: `TEAM-STATE.md` is the shared brain — all agents read it
first and write to it after analysis. This creates continuity across long
tmux sessions (days/weeks) without relying on session-start hooks.
