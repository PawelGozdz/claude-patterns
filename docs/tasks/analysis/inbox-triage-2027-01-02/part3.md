# Triage, część 3 (168 rekordów)

Werdykty: open-engine 84, noise 37, fixed 28, open-project 13, unverified 6.
Stan sprawdzony w kodzie w `/opt/projects/_claude-patterns-inbox-cleanup` (czytany kod, bez uruchamiania przebiegów i evali). Przypisania pojedynczych rekordów do klastrów powstały z ich treści i pól `resolution`; nie odtwarzałem przebiegów. "fixed" przy rekordach ze statusem promoted oznacza, że poprawka z `resolution` istnieje, a nie że klasa problemu przestała wracać.

Skróty: T = `scripts/workflow/orchestrate.template.mjs`, P = `scripts/orchestrate-prepare.mjs`.

## 1. Wołający, porty, rejestry i moduły poza zakresem jednostek (plan-callers-registries)
- Problem: zmiana sygnatury, nowy kod błędu, flaga albo provider wymaga pliku, którego nie ma żadna jednostka.
- Rekordy: 29 (20 open-engine, 9 fixed). Np. `DEV-orc-062-domain-u-neg-domain`, `DEV-orc-062-application-event-producer`, `DEV-orc-026-infrastructure-objection-store-and-operator-cli`.
- Dowód: ANL-045, ANL-046 i ANL-053 w `commands/analyze.md` mają w tabeli "tylko prompt". Klasa wraca po ich dacie (28-30.10): rekordy z listopada i grudnia. Jedyna kontrola w kodzie to ostrzeżenie ORC-128 w P i ma lukę: `owned()` liczy `l.dirs` razem z `l.scope.dirs`, więc przy `units[]` gruby `dirs` warstwy bazowej (np. `domain/`) uznaje za "posiadany" plik, którego żadna jednostka nie widzi.
- Poprawki:
  - (S) ORC-128 ma liczyć własność po `scope.dirs`, gdy warstwa je ma.
  - (M) prepare: dla plików z `dirs` jednostek i z `decisions[]` wyszukać importerów (`git grep` po śledzonych plikach) i ostrzec o tych bez właściciela. Nie złapie symboli, które dopiero powstaną (nowe kody błędów).
  - (M) T: wyjątek w stylu ORC-144 także w pętli warstw. `orphanFindingFiles` jest dziś wołane tylko w naprawie po bramce końcowej. Gdy czerwony typecheck wskazuje pliki spoza zakresu wszystkich uruchamianych warstw (po `effectiveDirs`) i niebrudne przed startem, implementer dostaje je jako jawny wyjątek. To łapie też klaster 2.

## 2. Specy łamane zmianą, poza jednostkami testowymi (plan-specs-outside-units)
- Problem: zmiana konstruktora lub kontraktu psuje spec, którego jednostka testowa nie ma w zawężeniu, i przebieg staje.
- Rekordy: 15, open-engine. Np. `DEV-blocked_by_prior-specy-niekompilujace-sie-po-zmianie-konstruktora-i` (02.01.2027), `DEV-orc-062-testing-testing`, `DEV-orc-062-testing-tests`.
- Dowód: jednostki `testing:*` dziedziczą `dirs` warstwy (`expandUnits`), więc czerwień w obcym specu jest przez wcześniejsze warstwy odraczana (`testFileOfLaterTestingLayer`), ale implementer testów widzi tylko `scope.dirs` i nie wolno mu go poprawić. W prepare nie znalazłem żadnego wyszukiwania speców importujących zmieniane pliki.
- Poprawka (M): prepare dopisuje do jednostki testowej (albo zgłasza ostrzeżeniem) specy importujące pliki z `dirs` jednostek kodu. Razem z wyjątkiem z klastra 1.

## 3. Budżet i rozmiar jednostki (budget-maxturns-sizing)
- Problem: implementer kończy na 40 wywołaniach i warstwa ląduje w ESCALATE.
- Rekordy: 9, open-engine. Np. `DEV-agent_note-test-implementer-maxturns-40-w-lokalnej-definicji`, `DEV-budget-apps-api-src-contexts-publishing-application`, `DEV-orc-026-application-command`.
- Dowód, dwie niezależne przyczyny:
  - Szablony implementerów mają `maxTurns: 40` (`agents/stacks/*/…implementer.md`, sprawdzone 7 plików), a według komentarza ORC-092 w P frontmatter wygrywa z budżetem skryptu. Skalowanie ORC-182 do 80 wtedy nie działa. `agentTurnCapWarnings` porównuje z 40 albo jawnym budżetem z runtime.yml, więc o budżecie wyliczonym przez skalowanie nie ostrzega.
  - `scopeFileCount` w T liczy tylko wpisy z rozszerzeniem, więc jednostka z samymi katalogami zawsze dostaje 40.
- Poprawki: (S) `maxTurns: 80` w szablonach, limit miękki zostaje w prompcie. (S) prepare liczy pliki w katalogach z `dirs` i przekazuje liczbę do skryptu, albo ostrzega o jednostce za dużej.

## 4. Pliki brudne przed startem kontra zakres (dirty-files-vs-scope)
- Problem: artefakty z /analyze (analiza, TM, ADR, luki, reguły) są niezacommitowane, więc implementer i runda naprawcza nie mogą ich edytować.
- Rekordy: 7, open-engine. Np. `DEV-plan-docs-security-rules-authorization-md`, `DEV-agent_note-runda-naprawcza-po-bramce-wyjatek-orc-144-pozwala`.
- Dowód: `gitState` w P wyklucza z `dirtyAtStart` tylko `.claude/run-state/`; `dirtyBlock` w T zakazuje edycji; `orphanFindingNote` nie odejmuje listy brudnych, więc prompt zawiera sprzeczne polecenia (ORC-042 i ORC-144).
- Poprawka (S): prepare wyjmuje z `dirtyAtStart` pliki analizy i zadania tego taska oraz pliki wymienione wprost w `units[].dirs`/`minor_fixes` (albo ostrzega i żąda decyzji). Wyjątek ORC-144 odejmuje to, co nadal jest brudne. Uwaga na ORC-124: nie zwalniać całych katalogów.

## 5. Kolejność jednostek (unit-order-cross-unit)
- Problem: wcześniejsza jednostka potrzebuje portu, migracji, flagi lub poprawki z późniejszej, albo test wykrywa błąd we wcześniejszej.
- Rekordy: 9 (8 open-engine, 1 unverified). Np. `DEV-blocked_by_prior-jednostka-infra-jobs-uzywa-kolumny-ktorej-migracj`, `DEV-orc-062-application-erasure-community`, `DEV-orc-062-testing-t-race`.
- Dowód: odroczenia w T działają tylko dla czerwieni w plikach późniejszych warstw i nie obejmują `depValidate`. `testFileOfLaterTestingLayer` (03.12) jest starszy niż rekord erasure-geo (31.12), a nie ustaliłem, czemu nie zadziałał, stąd unverified.
- Poprawka (M/L): prepare sprawdza istniejące importy między jednostkami i ostrzega o odwróconej kolejności. Dla symboli jeszcze nieistniejących zostaje reguła w /analyze (S).

## 6. Dokumenty i pliki konfiguracyjne bez właściciela (noncode-docs-no-owner)
- Problem: docs/security, docs/tech, workflow CI, `.gitleaks.toml` i reguły BR z analizy nie trafiają do żadnej jednostki i przepadają.
- Rekordy: 7, open-engine. Np. `DEV-plan-docs-tech-push-notifications-contract-md`, `DEV-plan-gitleaks-toml`.
- Dowód: `decisionCodeFiles` w P celowo pomija `docs/` oraz pliki .md/.yml/.json; `minor_fixes` implementer robi tylko "z zakresu warstwy".
- Poprawka (M): prepare wypisuje pozycje `minor_fixes` i pliki z decyzji bez właściciela; T daje je jednemu krokowi dokumentacyjnemu przed bramką.

## 7. Warstwy nie pokrywają katalogów (layer-dirs-coverage)
- Rekordy: 8 (5 open-engine, 2 open-project, 1 fixed). Np. `DEV-anz-layer-mismatch-presentation`, `DEV-anz-layer-mismatch-infrastructure`, `DEV-anz-layer-mismatch` (x40).
- Dowód: `lib/ui` jest już w `blocks/clean-arch.yml` (zmiana w indeksie, jeszcze niezacommitowana). Hooki `check-l10n-hardcoded.js`, `check-focus-wrapper.js` i `check-riverpod-patterns.js` nadal mają domyślnie tylko `presentation/`, a w `clean-arch.yml` nie znalazłem `filePatterns`. Testing i CI/narzędzia zależą od konfiguracji projektu.
- Poprawki: (S) dopisać `lib/ui` do domyślnych wzorców trzech hooków. (S) ostrzeżenie w prepare, gdy plik z decyzji nie pasuje do żadnej warstwy (wspólne z klastrem 1).

## 8. Środowisko sondy (probe-cwd-env)
- Rekordy: 5, open-engine. Np. `DEV-blocked_by_prior-sondy-agenci-dziedzicza-cwd-g-ownej-sesji-scratch`, `DEV-blocked_by_prior-node-modules-nie-zgadza-sie-z-lockfile-po-merge`.
- Dowód: `rootAnchor` i `treeHashCmd` w T biorą korzeń z `git rev-parse` w bieżącym katalogu agenta, nie z `a.task.project`. W P i T nie ma kontroli zgodności `node_modules` z lockfile. `PROBE_CRASH` nie obejmuje zajętego portu ("address already in use").
- Poprawki (każda S): `cd` do `a.task.project` w obu komendach; ostrzeżenie w prepare, gdy lockfile jest nowszy niż `node_modules/.modules.yaml`; ENV_BLOCKED i EADDRINUSE jako awaria maszyny.

## 9. Pozycje `unfinished` spoza zakresu (unfinished-out-of-scope)
- Rekordy: 3, open-engine. `DEV-orc-026-infrastructure-notif-infra`, `DEV-orc-086-infra-jobs`, `DEV-orc-038-testing-lab-build`.
- Dowód: `budgetHitOf` w T bierze `impl.unfinished` bez filtra i bez `filterSelfAdmittedOutOfScope`; niepusta lista blokuje weryfikatora i po 3 próbach daje `cause=budget`.
- Poprawka (S): odfiltrować pozycje spoza `effectiveDirs` i samoopisane jako "poza zakresem", przenieść je do ostrzeżeń.

## 10. Drobne otwarte po silniku
- `optional-layer-units-skipped`, 1 rekord (`DEV-orc-064-storage-vuln-sql`): `layerPlan` pomija warstwę `optional` bez trafienia `create_when` także wtedy, gdy ma jednostki z analizy. Poprawka (S): jednostka z analizy wymusza uruchomienie.
- `testing-unit-scope-conflict`, 1 rekord: prompt jednostki testowej pokazuje `dirs` warstwy bazowej obok zawężenia. (S) przy jednostkach pokazywać tylko `scope.dirs`.
- `preexisting-red-baseline`, 4 rekordy (2 engine, 2 projekt): czerwień istniejąca przed startem zatrzymuje warstwę; w funkcjach odraczania nie ma porównania z bazą. (M)
- `flutter-probe-parsing`, 1 otwarty (`DEV-orc-099-data-events-groups`): `testFailPaths` rozpoznaje tylko formaty `FAIL`/`FAILED`. (S)
- `DEV-infra-package-json` (open-project, mieszany): jeden z wpisów to komunikat `block-unscoped-tests`, który może wymieniać skrypty nieobecne w projekcie (S).

## Poza silnikiem
- `scoped-tests-unit-policy`, 6 (5 open-project, 1 unverified): testy jednostkowe są pomijane bez `allowUnit`/`allow` w `.claude/test-guard.json` albo bez skryptu `test` w pakiecie (`tools/scoped-tests/run.mjs`).
- `gap-file-rule-conflict`, 3, open-project: analiza każe usunąć plik luki, a `docs/security/gaps/README.md` w juz-ide-api każe go zostawić.
- `unverified-scope-verdict`, 8 (6 fixed, 2 unverified) i `typecheck-deferral`, 6 fixed: poprawki ORC-069/070/071/090/098b/112/127 opisane w `resolution`; filtry `unverified_scope` i odroczenia są w T.
- `engine-misc`, 6 (5 fixed, 1 unverified).
- `run-observations` 34 i `analysis-premise` 3, noise: obserwacje o długu w kodzie projektów, świadome pominięcia i jednorazowe błędne przesłanki.
- `empty-layers-without-units`, 1, unverified.

## Proponowana kolejność
1. Pakiet S: `maxTurns` w szablonach, filtr `unfinished`, `owned()` w ORC-128, `cd` do projektu w sondzie, brudne pliki tego taska, `optional` z jednostkami.
2. Wyjątek dla plików bez właściciela w pętli warstw (M).
3. Wyszukiwanie importerów i speców w prepare (M).
