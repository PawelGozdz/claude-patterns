# Triage part2: 168 zgłoszeń (karty reguł, wzorce, zakres analizy)

Werdykty: open-engine 123, open-project 23, noise 10, fixed 8, unverified 4. Przypisanie per id: `part2.tsv`.
Sprawdzone na drzewie `/opt/projects/_claude-patterns-inbox-cleanup` (HEAD 792fd7b plus staged zmiany). Przypisanie rekordu do klastra opiera się na treści zgłoszenia; nie czytałem kodu satelitów poza biblioteką `@vytches/ddd` w juz-ide-api-1.

Skróty ścieżek: `tpl` = `scripts/workflow/orchestrate.template.mjs`, `prep` = `scripts/orchestrate-prepare.mjs`.

## 1. implementer-budget-40 (21, open-engine, priorytet najwyższy)
Implementer nie mieści jednostki w 40 wywołaniach; praca zostaje na kolejne przebiegi.
Przykłady: `DEV-agent_note-limit-40-wywo-an-narzedzi-maxturns-domain-applica` (12-30), `...-jednostka-repo-mappings-kilkadziesiat-miejsc-w-ki`, `...-flutter-implementer-maxturns-40-bez-bash-i-bez-t`.
Dowody:
- ORC-182 (59c03cc, 11-29) skaluje budżet do 80 (`tpl:1773`), ale agenci implementerów mają `maxTurns: 40` we frontmatterze (np. `agents/stacks/nestjs-ddd/implementers/domain-application-implementer.md:14`, flutter, test, infrastructure).
- `prep:489` (ORC-092) stwierdza, że frontmatter wygrywa z budżetem skryptu, czyli skalowanie dla tych agentów prawdopodobnie nie działa. Nie potwierdziłem tego przebiegiem.
- Ostrzeżenie porównuje z 40, nie z wartością przeskalowaną (`prep:513`), więc milczy.
- `scopeFileCount` liczy tylko wpisy z rozszerzeniem; jednostka opisana katalogami dostaje 40.
- W `commands/analyze.md` (ANL-038) nie znalazłem reguły o rozmiarze jednostki.

Poprawka: `maxTurns` w agentach podnieść do 80 (próg ostrzeżenia dalej z promptu) i poprawić warning w prepare (S); w prepare liczyć pliki jednostki i wymuszać podział powyżej N, plus reguła ANL (M).

## 2. analysis-unit-scope-gaps (20, open-engine)
Jednostki z `/analyze` nie obejmują plików, które trzeba zmienić (konsument, ACL dostawcy, katalogi testów, repozytoria, shared).
Przykłady: `DEV-plan-acl-registry-pattern-summary-acl5`, `DEV-agent_note-layers-scope-warstwy-testowej-nie-obejmowa-testow` (ESCALATE_AND_HALT), `...-repozytoria-spoza-units-layers-scope-announcement`.
Dowody: reguły ANL-038/045/046/053 (`commands/analyze.md:214-231`) istnieją, ale ANL-045/046/053 są oznaczone "tylko prompt", a zgłoszenia przychodzą do 12-30.
Poprawka: bramka w prepare: dla plików z `decisions`/`premises` i dla katalogów testów zmienianych plików sprawdzić, czy któraś jednostka je posiada; ostrzeżenie lub exit 2 (M).

## 3. card-rule-gaps (32, open-engine, głównie pojedyncze poprawki treści)
Karta nie rozstrzyga przypadku, więc weryfikator lub implementer zgaduje.
Przykłady: `...-integration-event-pattern-summary-n3`/`ie1` (kaskada Art. 17 bez agregatu), `...-transactional-outbox-pattern-summary-n3` (x3, wiadomość do siebie z handlera integracyjnego), `...-security-invariants-pattern-summary-si2` (x3, globalny APP_GUARD lub guard na klasie), `...-command-handler-pattern-summary-ch8`, `...-n1` (komenda operatora z CLI).
Dowody (próbka): SI2 zna tylko dekoratory na metodzie (`security-invariants-pattern_summary.md:16`); OB N3 bez wyjątku (`transactional-outbox-pattern_summary.md:35`); IE8/N6 bez wariantu po commicie (`integration-event-pattern_summary.md:30,45`). Pozostałych kart z klastra nie sprawdzałem jedna po drugiej.
Poprawka: jedna sesja "wyjątki w kartach" (SI2, N1/CH8, IE/OB, SEP2 kontra "loguj tylko klasę błędu", RP12 dla adaptera Redis) (M).

## 4. cards-for-non-ddd-files (13, open-engine)
Warstwa `testing`/`infrastructure` dla `.mjs`, `.sh`, SQL, Bicep i CI dostaje 12-16 kart NestJS i żadnej właściwej.
Przykłady: `...-test-orchestrator-night-load-gate-sh`, `...-infra-scripts-maintenance-sh`, `...-github-workflows-ci-yml`.
Dowody: `scripts/lib/card-scope.mjs:23-46` dobiera karty po tagach warstwy, bez patrzenia na rozszerzenia plików zakresu; w `patterns/infrastructure/` nie ma karty dla skryptów ani CI.
Poprawka: gdy zakres jednostki nie zawiera plików języka stosu, pominąć karty stosu (S/M). Karta dla skryptów operacyjnych to osobna decyzja (M).

## 5. card-contradictions (8, open-engine)
Dwie reguły każą robić rzeczy wzajemnie sprzeczne.
Przykłady: `...-clean-architecture-pattern-fca1` (x3), `...-query-handler-pattern-summary-qh8` (x3), `...-lib-core-widgets-app-error-fallback-dart`.
Dowody:
- FCA1 "zero importów paczek" (`clean-architecture-pattern_summary.md:13`) kontra `freezed-immutability-pattern.md:53` (`freezed_annotation` w encji domeny).
- QH8 szkielet czyta `query.requestingUserId` (`query-handler-pattern_summary.md:63`), co zgłaszający widzi jako odrzucane przez strażnika CH4/N1 (strażnika po stronie projektu nie sprawdzałem).
- `component-creation-pattern.md:193` każe translate(2,2), `rules/dart/design-system.md:118-124` uznaje to za DEPRECATED.
- DS1 wymaga `@Injectable()`, a `templates/ddd-hooks.json:53` zakazuje `@nestjs/` w domenie (patrz klaster 10).
Poprawka: po jednym zdaniu rozstrzygającym w każdej parze (S).

## 6. card-stale-or-project-specific (7, open-engine)
Karty zakładają bazę juz-ide lub starą bibliotekę.
Przykłady: `DEV-vo7-final-gate`, `...-cs12`, `...-notifier-1c1faa07`.
Dowody:
- VO7: `value-object-pattern_summary.md:18,63,109` przypisuje VytchesDDD `getEqualityComponents()`, a `@vytches/ddd-value-objects/dist/base-value-object.d.ts` w juz-ide-api-1 mówi, że ta metoda nigdy nie istniała (jest `getIdentityComponents`). To błąd faktyczny w karcie: `.equals()` po cichu porównuje surową wartość.
- CS12: `controller-schema-pattern_summary.md:28` twierdzi, że grant-flow nie ma Idempotency-Key; zgłoszenie mówi, że ma `@Idempotent`.
- `riverpod-state-pattern.md:57-72` używa `StateNotifier` (Riverpod 2).
- QH8/9, RP9, DE2 zakładają klasy bazowe juz-ide (QH: brak dopisku o zakresie w karcie).
Poprawka: VO7 najpierw (S, realne ryzyko błędów równości); reszta dopiski o zakresie (S).

## 7. analyze-written-files-treated-as-foreign (7, open-engine)
Plik taska, TM i artefakty zapisane przez `/analyze` są brudne przed startem, więc implementer pomija `minor_fixes` i poprawki w nich.
Przykłady: `...-orc-144-i-zakaz-edycji-plikow-dirtyatstart-sprzecz` (12-22), `...-poprawki-1-4-z-analizy-dotycza-pliku-zadania-ts-se`.
Dowody: `prep:532-568` (`dirtyBaseline`/`gitState`) nie wyłącza `taskFile` ani `analysisFile`; `tpl:248-257` zabrania ich edycji.
Poprawka: wyjąć z `dirtyAtStart` pliki taska i analizy/TM bieżącego TASK-ID albo przekazać je jako krok ręczny (S).

## 8. rp-exception-needs-engine-repo-entry (4, open-engine)
RP2(e) wymaga wpisu w "Wyjątkach" w claude-patterns, czego przebieg w projekcie nie może zrobić.
Przykłady: `DEV-pattern-card-repository-pattern-summary-rp2` (x7), `DEV-scope-repository-pattern-summary-rp2` (x3), `DEV-scope-repository-pattern-rp12` (x2).
Dowody: `repository-pattern_summary.md:16-25`, `repository-pattern.md:1133`.
Poprawka: dla klasy "węższy zapis" wystarczy `BUSINESS_RULES.yaml` projektu; lista w silniku przestaje być warunkiem (S).

## 9. implementer-cards-drop-sep-domain-errors (3, open-engine)
Implementer warstwy application nie dostaje kart SEP i domain-errors, choć analiza je wskazuje.
Przykłady: `...-safe-error-propagation-pattern-sep2`, `...-src-contexts-mentions-application-serv-7d398e33`.
Dowody: tagi `"api:security","api:api-surface:errors"` i `"api:domain:errors"` nie pasują do `api:app` (`blocks/ddd/layers.yml:40`); ORC-164 przywrócił komplet tylko weryfikatorowi.
Poprawka: dodać tag `api:app` do obu kart (S).

## 10. ddd-purity-hook-false-positive (2, plus DS1 w klastrze 5; open-engine)
Hook czystości zgłasza stare linie w całym pliku: `throw` w handlerach zdarzeń i `@nestjs/common` w domenie.
Przykłady: `...-command-handler-pattern-ch5`, `...-domain-service-pattern-ds1`.
Dowody: `hooks/check-domain-purity.js` skanuje cały plik, nie diff, i nie zna komentarza `THROW-EXCEPTION`; `templates/ddd-hooks.json:51-53`.
Poprawka: honorować `THROW-EXCEPTION`, dopuścić `@nestjs/common` (Injectable), raportować tylko dodane linie (S).

## 11. Mechanika przebiegu, mniejsze (open-engine)
- mapper-same-diff-vs-units (2 otwarte, 1 fixed): DE3/ACL7 "w tym samym diffie" kontra mapper w innej jednostce; karta o jednostkach milczy (`domain-errors-pattern_summary.md:15`). ANL-046 tylko w prompcie. S.
- delta-gate-on-unit-without-tests (2): jednostka `tests: true` z samymi dokumentami dostaje NO_GO bez `repair: true` (`tpl:2468-2480`). Zwolnić diff złożony z samych dokumentów. S.
- flutter-test-runs-full-suite (1): `SCOPED_TESTS_RE` łapie tylko `test*`, `flutter test` idzie literalnie na cały zestaw (`tpl:575`). M.
- final-gate-base-head (1): ORC-147 tylko ostrzega (`prep:571-584`). M.

## Naprawione (8)
- TP5 i znaczniki w `BUSINESS_RULES` (3): `tpl:286-291`, test `tests/flow-evals/orchestrate-script/run.js:336`. Zmiana jest staged, niezacommitowana; rekord x10 `DEV-scope-testing-pyramid-pattern-tp5` można zamknąć po commicie.
- Poprawki po bramce do plików bez właściciela lub zamkniętych warstw (2): ORC-144 (`tpl:2245-2273`), ORC-131 (efc54e8, wg tytułu commita).
- `.env*` w zakresie (1): ORC-138 (`prep:830-834`).
- Testy poza `include` runnera (1): ANL-044. Wpis mappera/eventMap poza warstwą (1): ANL-046. Obie to reguły w prompcie, bez bramki.

## Poza silnikiem
- open-project (23): obserwacje o kodzie satelitów (aegis-flow, my-intelligence, juz-ide, vytches), większość `expired`. Warte przejrzenia u właścicieli: `...-ga-az-no-route-fanoutoutboxhandler-zostawia-claim`, `DEV-scope-domain-errors-pattern-summary-de1` (2xx bez zapisu), `...-redeem-invite...` (brak logu). Nie sprawdzałem, czy są już naprawione.
- noise (10): relacje z przebiegu bez działania do zrobienia.
- unverified (4): ProviderException w Riverpod 3, wzorzec `infrastructure/bullmq-queue-pattern.md` wskazany przez analizę (plik jest w `architecture/`), lista plików bramki bez `generated/`, kolejność warstw CI w vytches.
