# Triage part4: 168 zgłoszeń (zakres analizy: units / layers_scope)

Sprawdzone w `/opt/projects/_claude-patterns-inbox-cleanup` (gałąź z niezacommitowanymi poprawkami). Repozytoriów satelickich nie sprawdzałem, dlatego uwagi o kodzie projektów mają `unverified`, a żadne zgłoszenie nie dostało `open-project`.

Werdykty: open-engine 89, unverified 56, noise 18, fixed 5.

Przydział do klastrów zrobiłem ręcznie na podstawie najnowszego tekstu każdego rekordu (pełnych plików rekordów nie czytałem).

## Najważniejsze odkrycie

Ostrzeżenie ORC-128 w `scripts/orchestrate-prepare.mjs` (ok. linii 1097-1103), które ma łapać pliki z decyzji bez właściciela, jest ślepe przy zawężonym zakresie. `owned()` sprawdza `[...l.dirs, ...l.scope.dirs]`, a jednostki i `layers_scope` zachowują grube `dirs` warstwy (`application/`, `domain/`). Reprodukcja tej logiki: plik z kontekstu `b` uchodzi za "owned" przez jednostkę zawężoną do kontekstu `a`. Szablon (`effectiveDirs`) używa wtedy tylko `scope.dirs`. Poprawka: w prepare to samo `scope.dirs?.length ? scope.dirs : dirs`. Rozmiar S.

## Klastry wg priorytetu

### 1. scope-orphan-files: 49 rekordów (47 open-engine, 2 unverified)
Problem: jednostki i `layers_scope` pomijają specy, wołających, wiring, porty i rejestry, więc typecheck lub testy są czerwone, a żadna warstwa nie może ich naprawić.
Przykłady: `DEV-plan-src-shared-infrastructure-moderation-tests-mod-57ade2bf`, `DEV-plan-src-contexts-community-communication-infrastru-948d675e`, `DEV-plan-test-ui-hosts-jz-new-event-route-test-dart`.
Dowód: reguły ANL-038/045/046/053 w `commands/analyze.md` są "tylko prompt" (045: 2026-10-24, 053: 2026-10-29), a zgłoszenia wracają do 2027-01-02. Jedyna deterministyczna kontrola (ORC-128) ma błąd opisany wyżej, czyta tylko `decisions[].choice/rationale`, tylko pliki istniejące i tylko rozszerzenia kodu.
Propozycja:
- (S) naprawić `owned()`.
- (S) skanować także `premises`, `minor_fixes`, treść analizy i `zakres_plikow` zadania.
- (M) domknięcie po importach: dla plików i katalogów z `dirs` znaleźć specy i pliki, które je importują, i zgłosić te bez właściciela (testy najpierw). Dla warstwy `tests: true` dodawać je do jej zakresu automatycznie.

### 2. prestart-dirty-vs-exception: 10 rekordów (open-engine)
Problem: pliki samego taska (BDR, TM, plik zadania, zwykle zapisane przez /analyze i niezacommitowane) trafiają do `dirtyAtStart`, więc wyjątek ORC-144 każe je edytować, a ORC-042 zabrania.
Przykłady: `DEV-scope-orc-042`, `DEV-scope-docs-decisions-bdr-455-pentest-21-12-ukrywamy-a27e5342`, `DEV-scope-project-orchestration-tasks-ts-sec-pentest-12-6d01b1a7`.
Dowód: `dirtyBaseline` przy pierwszym prepare bierze cały `git status` poza `.claude/run-state`; `dirtyBlock` jest doklejany do promptu implementera bez wyjątków; `orphanFindingFiles` nie filtruje brudnych. ORC-132 obejmuje tylko wznowienia.
Propozycja (S/M): prepare wyłącza z `dirtyAtStart` artefakt analizy, plik zadania oraz TM/BDR/luki z ID taska i wypisuje je w ostrzeżeniu.

### 3. docs-and-gap-files-unowned: 11 rekordów (open-engine)
Problem: `docs/security` (luki, TM, widok security-gaps.md) nie należy do żadnej warstwy, a usunięcia zamkniętej luki nie da się wykonać.
Przykłady: `DEV-scope-docs-security-gaps-2026-12-23-zgoda-na-pin-wy-3f4419f2`, `DEV-scope-docs-security-security-gaps-md`, `DEV-plan-project-orchestration-analysis-ts-legal-pin-co-dbed72ff`.
Dowód: `deletionPlan` odrzuca ścieżkę "poza zakresem warstwy" (`layerTouches`), a wyjątek ORC-144 dotyczy tylko edycji w bramce końcowej. W `blocks/*.yml` nie ma `gaps`.
Propozycja (M): końcowy krok dokumentacyjny z jawnym zakresem `docs/security/**` i dokumentami z `zakres_plikow`, z prawem usuwania i przegenerowania widoków. Prepare ostrzega, gdy analiza wymienia plik z `docs/`, którego nikt nie ma.

### 4. business-rules-unowned: 4 rekordy (3 open-engine, 1 unverified)
Problem: `BUSINESS_RULES.yaml` leży w korzeniu kontekstu, poza `domain/`, choć reguły wymagają jego aktualizacji w tej samej zmianie.
Przykłady: `DEV-plan-src-contexts-reputation-business-rules-yaml`, `DEV-plan-src-contexts-token-economy-business-rules-yaml`.
Dowód: `blocks/ddd/layers.yml` ma dla domain `dirs: [domain/]`; w prepare brak obsługi tego pliku. Dodany wyjątek dotyczy tylko znaczników TP5 w warstwie testowej.
Propozycja (S): prepare dopisuje `<kontekst>/BUSINESS_RULES.yaml` do zakresu warstwy lub jednostki domain.

### 5. fix-routed-to-wrong-role: 6 rekordów (open-engine)
Problem: naruszenia weryfikatora wracają zawsze do tej samej warstwy, więc test-implementer edytuje kod produkcyjny albo błąd produkcyjny zostaje.
Przykłady: `DEV-scope-src-app-api-user-profile-user-profile-controller-ts`, `DEV-scope-src-contexts-auth-application-commands-reques-2a01865b`.
Dowód: w `orchestrate.template.mjs` (ok. linii 367) lista `fix` idzie do tej samej warstwy; podział po właścicielu (`groupFindingsByLayer`) działa tylko po bramce końcowej.
Propozycja (M): użyć tego samego podziału w pętli wewnętrznej, gdy naruszenie wskazuje plik produkcyjny, a warstwa ma `tests: true`.

### 6. unit-order-cross-dependency: 6 rekordów (open-engine)
Problem: jednostka potrzebuje typu, flagi, kolumny albo generatora z jednostki późniejszej.
Przykłady: `DEV-plan-src-shared-config-config-schema-ts`, `DEV-plan-src-shared-database-types-database-types-ts`.
Dowód: `expandUnits` zachowuje kolejność z artefaktu, nic nie sprawdza zależności. ORC-082 odracza tylko błędy w plikach późniejszych warstw, nie brakujące symbole we własnych plikach.
Propozycja (M): prepare ostrzega, gdy migracje, typy bazy lub schemat konfiguracji są w jednostce po ich konsumentach; ANL: takie jednostki idą pierwsze.

### 7. generated-or-ignored-file-in-scope: 5 rekordów (open-engine)
Problem: w zakresie jest plik ignorowany przez git, generowany albo zakazany (openapi.json, *.freezed.dart, KANBAN.md).
Przykłady: `DEV-plan-openapi-json`, `DEV-plan-lib-shared-domain-entities-token-transaction-f-da9e2f81`.
Dowód: w prepare brak `check-ignore`; `warnBareMissingDirs` sprawdza tylko `.env*`, konfiguracje lintu i gołe nazwy.
Propozycja (S): `git check-ignore` dla wpisów plikowych oraz lista `generated` w runtime.yml, z ostrzeżeniem.

### 8. stale-branch-base: 1 rekord (open-engine)
`DEV-plan-src-contexts-neighborhood-economy-infrastructu-b6e07bea`. W prepare nie ma porównania z `origin/develop` (grep `merge-base|origin/develop|rev-list` bez trafień). Propozycja (S): ostrzeżenie, gdy develop zmienia pliki z zakresu.

## Załatwione

- minor-fix-orphans-orc101: 4 fixed, 1 unverified. `orphanMinorFixes` i krok docFixes (sekcja 4b szablonu) robią poprawki spoza wszystkich warstw. Nie dotyczy plików brudnych (klaster 2) i nie sprawdzałem, czy w tych konkretnych przebiegach krok zadziałał.
- tp5-test-markers: 1 fixed (`markerNote` w szablonie, zmiana niezacommitowana). Rekord wspomina też spec L3 poza `__tests__/`, czego ta poprawka nie obejmuje.

## Bez działania po stronie silnika (na tym etapie)

- analysis-premise-or-decision-gap: 26, unverified. Fałszywe lub warunkowe przesłanki w analizie. ANL-049 (`premises`) już istnieje; pojedynczych przypadków nie weryfikowałem.
- project-code-finding: 26, unverified. Zastane błędy i luki produktowe w satelitach; warto je przenieść do backlogów projektów po sprawdzeniu.
- informational-choice: 18, noise. Opis wyboru implementera, bez oczekiwanej zmiany.
