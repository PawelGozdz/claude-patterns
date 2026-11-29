# Decisions Log — claude-patterns

> Chronologiczny, append-only log **dlaczego** robimy zmiany tak a nie inaczej.
> Dopisuj wpis przy KAŻDEJ istotnej poprawce. Lekki — ADR-y (`docs/adr/`) zostają dla
> dużych decyzji architektonicznych; ten log łapie bieżące „czemu" + dowody + odrzucone opcje.
>
> **Format wpisu:**
> ```
> ## YYYY-MM-DD — Tytuł
> **Zmiana:** co zrobiliśmy
> **Dlaczego:** powód + dowód (liczby/obserwacje)
> **Odrzucone:** alternatywy i czemu nie
> **Status:** done | experimental | reverted | pending
> ```

---

## 2026-11-29 — Budżet implementera rośnie z rozmiarem warstwy, a sonda niesie pliki z błędami typecheck (TASK-ORC-IMPL-BUDGET-001, ORC-182)

**Zmiana:** (A) krok implementera dostaje `min(80, 40 + 2 × (n − 10))` wywołań narzędzi, gdzie `n` to liczba plików wymienionych z nazwy w zakresie warstwy albo zmienionych w poprzedniej próbie; bez takich plików nadal 40, jawny `budgets.implement` wygrywa. Prompt mówi o twardym limicie, ma próg ostrzegawczy przy 80% jako liczbę i ostrzejsze polecenie oddania wyniku częściowego. (B) `step.checks` sondy niesie `typecheckErrors` i `typecheckFiles` (do 20 ścieżek, bez treści błędów) przy czerwonym typechecku. (C) `ts` zdarzenia `step.end` to start kroku (kolektor, nie szablon); poprawka nie jest jednoliniowa, tylko opisana.
**Dlaczego:** w listopadzie 23 z 1115 kroków implementera skończyło jako `died` (68 USD), w api-5 dwa na dokładnie 40 wywołaniach. Udane implementery: p50 11, p90 41, max 280, więc limit 40 leży na p90, a prompt „~40 tur" kazał celować w sam limit. Domyślne 40 zostaje, bo p50 = 11 mówi, że większość kroków go nie potrzebuje. W B sondy typecheck padały w 67% (api-5) i 50% (api-2) bez śladu, które pliki są czerwone. Liczby i dowód: ORC-182 w `docs/decisions/orchestrate-rule-history.md`.
**Odrzucone:** (1) Podnieść `DEFAULTS.implTurns` do 60-80 dla wszystkich: sufit rośnie także tam, gdzie rozmiar pracy tego nie uzasadnia, a krok, który i tak padnie, kosztuje wtedy dwa razy tyle. (2) Liczyć pliki z całych katalogów zakresu: zawyżałoby budżet warstwy dotykającej trzech plików, a szablon nie ma filesystemu (liczyłby `prepare`). (3) Dodać do `CHECKS_SCHEMA` pole z listą plików wypełniane przez Haiku: `tsErrors` już niesie dosłowne linie błędów, które silnik parsuje, więc model liczyłby i przepisywał to, co kod wyciągnie sam, bez możliwości sprawdzenia na żywo. (4) Poprawić `ts` kroku w kolektorze: `telemetry-legacy` numeruje po nim próby i wiąże werdykty, więc to zmiana z testem kolejności, w pliku zmienianym w innym worktree.
**Status:** experimental (kod i testy na atrapie agenta, bez przebiegu na żywym modelu). Otwarte: czy A dotyka kroków, które padały (telemetria nie niesie rozmiaru zakresu), koszt netto sufitu 80, czas końca `step.end`.

---

## 2026-11-29 — Weryfikator warstwy sprawdza tylko kompletność zadania: opcja `verifier_scope`, pilot api-5 (TASK-ORC-VERIFIER-COMPLETENESS-001, ORC-181)

**Zmiana:** nowy klucz `project.verifier_scope: full | completeness` w `project.yml`, przenoszony przez `materialize-runtime` do `runtime.yml` i czytany przez `orchestrate-prepare` (`--overrides {"verifierScope": ...}` działa dodatkowo na jeden przebieg). Domyślnie `full`, czyli zachowanie bez zmian. W trybie `completeness` prompt weryfikatora warstwy nie ma kart reguł ani listy reguł do pominięcia, mówi wprost, że kodu nie ocenia (jakość, wzorce DDD i CQRS, styl, bezpieczeństwo implementacji, granice warstw), i każe sprawdzić sześć rzeczy: jednostki z zakresu warstwy, kryteria akceptacji, decyzje z analizy, drobne poprawki, brak zmian poza zakresem i obecność zaplanowanych testów. Schemat werdyktu i pętla warstwy bez zmian. Bramka końcowa, poprawki implementera, `verifySample` i `dep:validate` bez zmian; delegacja reguł i holdout dotyczą w tym trybie tylko bramki. Telemetria: `run.start.run.flags.verifierScope` i `ruleId` ustaleń `completeness-*`.
**Dlaczego:** właściciel zdecydował, że w pilocie nowego flow (juz-ide-api-5) kod sprawdzają sondy i bramka końcowa, a LLM warstwy tylko kompletność. Dane K5 pokazują ryzyko: po GO weryfikatora bramka odrzuciła 121 razy w 1. rundzie, a z 51 par krok i reguła 9 było sprawdzalnych kodem, 3 widoczne w jednej warstwie, 4 tylko między warstwami, 7 bez przypisania i 28 bez znanej reguły. Reguły, które weryfikator łapie dziś w warstwie, w tym trybie wypłyną dopiero w bramce, czyli więcej NO_GO bramki i droższe rundy (według zlecenia 1,99 do 5,06 USD). Dlatego opcja jest wyłączona, mierzona na kohortach z flagi telemetrii i ma kryterium wycofania (plan w zadaniu). Test zero zmian: 576 wariantów szablonu z `615ed64` i nowego, 1728 porównań, 0 różnic; kontrola negatywna 576 z 576 się różni; 13 mutacji na prawdziwych plikach zaczerwieniło testy.
**Odrzucone:** (1) `final_gate.model` jako wzorzec: wartość żyje w bloku stackowym, per projekt wymagałaby lokalnego bloku z `extends`. (2) Parametr bloku jak `lint-delegation`: nowy blok, schemat, wiersz w README, dwa miejsca w `project.yml` dla jednego przełącznika, a to decyzja projektu, nie wkład stacku. (3) Tylko `--overrides` albo `config/orchestrate-experiments.json`: pierwszy nie jest trwały, drugi leży w claude-patterns, a pilot ma działać na każdym przebiegu z `project.yml`. (4) Zmiana definicji agentów weryfikatorów: poza zakresem, zamiast tego prompt przejmuje pierwszeństwo nad ich checklistą. (5) Osobne pole kroku `step.verifierScope`: rollupy rozdzielają kohorty po fladze przebiegu, a krok niesie `ruleId` z prefiksem `completeness-`.
**Status:** experimental (kod i testy na atrapie agenta, bez przebiegu na żywym modelu). Otwarte: poprawka po NO_GO kompletności dostaje mniej kart (`cardsForFix` zostawia tylko karty cytowane przez ustalenie), propozycja zmiany czeka na zgodę właściciela; włączenie w api-5 robi sesja nadzorująca po scaleniu; `METADATA.yml` bez zmian (bump w osobnym `chore(release)`).

## 2026-11-29 — Pole sondy `depValidate`: czerwone dep:validate cofa warstwę pod własną nazwą (TASK-ORC-DEPVALIDATE-PROBE-001, ORC-180)

**Zmiana:** silnik dostaje dedykowane pole wyniku sondy dla `dep:validate` (`depValidate` i `depValidateReport`) według wzorca `projectLint`. Prompt sondy rozpoznaje skrypt po nazwie. Czerwone cofa warstwę do implementera z liniami `error` z logu, w bramce końcowej zamienia GO na NO_GO (`cause=code`), a `skipped` i brak pola trafiają do ostrzeżeń raportu (ORC-017, ORC-116). Pole jest też w telemetrii (`step.checks.depValidate`). Blok `dep-cruiser` zostaje nieaktywny, `METADATA.yml` bez zmian.
**Dlaczego:** wpis o bloku z tego samego dnia zostawił to jako niezmierzone ryzyko. Odtworzenie na atrapie modelu sondy (szablon `33730a8`) pokazało, że czerwone działało tylko wtedy, gdy model wpisał wynik do `lint`. Przy `skipped` albo braku pola wynik znikał bez ostrzeżenia, a w bramce końcowej nic maszynowo nie nadpisywało GO. Liczby i dowód: ORC-180 w `docs/decisions/orchestrate-rule-history.md`.
**Odrzucone:** (1) Zostawić wybór pola modelowi i dopisać do promptu zdanie „`dep:validate` → `lint`": ten sam wybór, ale bez własnej nazwy w raporcie, telemetrii i ślepocie ORC-116, a czerwony lint z innej kontroli zlewałby się z granicami warstw. (2) Wbudowane id jak `conformance` i `lint-ratchet`, z komendą składaną przez silnik: `dep:validate` to zwykły skrypt projektu, a komenda ze spacją jest w prompcie „nigdy skipped" przy niezerowym EXIT (ORC-088), więc brak skryptu byłby `fail`. (3) Wyciszyć `warn` po stronie silnika: to poprawka skryptu w api, osobne zadanie.
**Status:** experimental (kod i testy na atrapie modelu, bez przebiegu na żywym modelu; blok nadal nieaktywny do poprawki skryptu w api).

## 2026-11-29 — Blok dep-cruiser: sonda granic warstw dodana, nieaktywna do poprawki skryptu w api (TASK-ORC-DEPCRUISE-BLOCK-001)

**Zmiana:** nowy blok `blocks/dep-cruiser.yml` (oś `process`, bez parametrów i `requires`). Wkład `*:domain` dopisuje `dep:validate` do `checks:` warstwy i do `final_gate.checks`, wkład `*:app` tylko do `checks:` warstwy. Blok nie jest włączony w żadnym `project.yml` ani w składzie domyślnym. Test: fixture `nestjs-ddd-dep-cruiser` w evalu `materialize-runtime` (złoty plik plus asercje, że sonda jest w domain, application i final_gate, a w infrastructure, testing i składach bez bloku jej nie ma).
**Dlaczego:** pomiar FIRSTPASS-001 na klonie api: `dep:validate` (dependency-cruiser 18.7.1) trwa 11 s, kończy się exit 0, łapie 9 z 9 wstrzykniętych naruszeń granic. Osobny blok zamiast wpisu w `ddd/layers.yml`, bo projekt ma się dać włączyć linią w `stack_blocks:` (ADR 0008), a `lint-delegation` pokazuje tę samą drogę. `requires` puste, bo `ddd/layers` wykluczyłoby `clean-arch` i `library-layers`; schemat nie ma pola `conflicts`.
**Ryzyko do czasu poprawki api:** skrypt `dep:validate` w api wypisuje 23 264 ostrzeżenia (3,9 MB) przy 0 błędów. Przy czerwonym wyniku sonda czyta ostatnie linie logu (ORC-073), więc zalew ostrzeżeń zagłuszy właściwy błąd, a każdy przebieg zapłaci 11 s za wyjście, którego nikt nie czyta. Dlatego włączenie w api następuje dopiero po poprawce (skrypt wypisuje same błędy), którą robi osobny agent po stronie api. Drugie ryzyko: silnik nie ma pola sondy dla tej kontroli, więc wynik trafia do pola wybranego przez model sondy (oczekiwane `lint`). Czy czerwone `dep:validate` faktycznie cofa warstwę przez to pole, nie zostało zmierzone na żywym przebiegu.
**Odrzucone:** wpis w `blocks/ddd/layers.yml` (włączenie dla każdego projektu DDD naraz, bez wyboru); `requires: [ddd/layers]` (zamyka blok przed innymi osiami architektury); włączenie w `project.yml` api w tej zmianie (zalew ostrzeżeń); osobne pole sondy `depCruise` (zmiana `orchestrate.template.mjs`, poza zakresem); podbicie wersji w `METADATA.yml` (wersje podbija commit `chore(release)`, a `[Unreleased]` ma kilkanaście wpisów bez podbicia).
**Status:** pending (blok gotowy, włączenie po poprawce skryptu w api).

---

## 2026-11-28 — Weryfikator warstwy: K5 z telemetrii i opcja `verifySample`, domyślnie wyłączona (TASK-ORC-VERIFY-SAMPLING-001, ORC-179)

**Zmiana:** (1) K5: lista reguł z NO_GO bramki końcowej po GO weryfikatorów, z klasą każdej reguły, w zadaniu; liczby odtwarza `scripts/gate-after-verifier-report.mjs`. (2) Opcja `verifySample` (`--overrides {"verifySample": 0.5}`): przy sondzie w pełni zielonej, w pierwszej próbie po zwykłej implementacji, weryfikator idzie na wylosowanej części warstw, reszta zamyka się na sondzie. Losowanie tym samym hashem co holdout delegacji, z solą. Telemetria: `run.start.run.flags.verifySample` i `run.start.run.verifySkipped`. Bez opcji zachowanie, prompty, raport i zdarzenia bez zmian. Prompt weryfikatora i reguły lintu bez zmian w tej turze.
**Dlaczego:** w telemetrii 2026-10..11 bramka końcowa dała 164 NO_GO w 124 przebiegach, a każdy z nich dotyczy kodu, który weryfikatory warstw wcześniej przepuściły (bramka startuje dopiero po GO wszystkich warstw). Powód NO_GO niesie tylko `step.ruleHits`, od 2026-11-11: 36 NO_GO (31 przebiegów), z czego w 21 same `new` (ustalenie bez znanej reguły). Z 51 par krok i reguła: 9 sprawdzalnych kodem (`de3`, `ch5`, `a5`, `vo3`, `n2`, `sp10`, `tp5`), 3 widoczne w jednej warstwie (`sep1`, `sep2`, `n6`), 4 widoczne dopiero między warstwami, 7 bez możliwości przypisania (`n4`, `d2`, `d3`, `d7`, `d12`: identyfikator wieloznaczny albo spoza kart tego repo) i 28 `new`. Po jednym wystąpieniu na większość reguł, więc to opis, nie podstawa do zmiany promptu. Górna granica zysku z `verifySample`: weryfikator w 1. próbie to 9,9% kosztu kroków (201 z 2038 USD w listopadzie), a sondę w pełni zieloną ma najwyżej 67,5% warstw, więc przy udziale 0,5 oszczędność nie przekroczy ok. 3,3% kosztu przebiegu. Weryfikator w 1. próbie daje GO w 95,1% kroków (445).
**Odrzucone:**
- zmiana promptu weryfikatora albo nowa reguła lintu na podstawie 3 par w jednej warstwie (jedno wystąpienie na regułę, brak pomiaru fałszywych trafień na prawdziwym kodzie bez wejścia do cudzego repo);
- próbkowanie także po czerwonej sondzie i po NO_GO weryfikatora (tam weryfikator ma największą szansę coś znaleźć; opcja obejmuje tylko pierwszą próbę);
- wartość 0 jako „nie weryfikuj niczego" (wartość spoza przedziału (0, 1) wyłącza opcję, bo literówka nie może wyłączyć weryfikatora);
- ta sama sól co holdout delegacji (identyczne ziarno: warstwy z grupy kontrolnej byłyby dokładnie warstwami weryfikowanymi; test niezależności to pilnuje);
- zmiana `delegationHash`, choć grupuje wyniki przy identyfikatorach różniących się ostatnim znakiem (przesunęłaby przydział holdoutu w trwającym pilotażu);
- wpis do `config/orchestrate-experiments.json` (ten mechanizm zna tylko wartości logiczne i wyliczenia);
- podbicie wersji w `METADATA.yml` (wersje zmieniają commity `chore(release)`, a wpis idzie do `[Unreleased]` w `CHANGELOG.md`).
**Status:** experimental (kod i testy gotowe, opcja wyłączona; pomiar kosztu i NO_GO bramki z opcją i bez czeka na część 2 EVAL-003, nie uruchamiano płatnych przebiegów). Otwarte:
1. Pola, które rozstrzygnęłyby K5: `ruleHits[].layer` (lokalnie) i lista kart w prompcie weryfikatora. Bez nich nie odróżnię „reguły nie było w kartach" od „weryfikator ją widział i przepuścił" (0 z 51 reguł bramki pokrywa się z trafieniami weryfikatora w tym samym przebiegu, ale weryfikator prawie nie raportuje trafień: 30 niepustych `ruleHits` na 643 kroki).
2. Normalizacja `ruleId` nie scala `safe-error-propagation:n2` z `safe-error-propagation-pattern:n2` (ta sama reguła, dwie nazwy karty).
3. Numer ORC-179 wzięto, bo claim ORC-178 leżał jeszcze niezacommitowany w worktree `_claude-patterns-gate-model`; ORC-178 jest od tego czasu scalony (`dc8ebaa`), konfliktów w kodzie nie było.

---

## 2026-11-28 — Bramka końcowa: wariant A, Sonnet domyślnie, Opus dla zadań wrażliwych (TASK-ORC-GATE-MODEL-001)

**Zmiana:** w wyborze modelu bramki żadnej zmiany (`modelFor` bez zmian); po zgodzie właściciela na odczyt analiz dopisana poprawka regexu `securitySensitive` (ORC-178, uzupełnienie niżej). Właściciel wybrał wariant A: `modelFor('final')` zostaje, tryb `auto` daje Sonneta, a model sesji (Opus) dostają tylko zadania z `securitySensitive`, czyli z niepustym `threat_model` w analizie. Wariant B (Sonnet wszędzie, wyzwalacz po ścieżkach plików zamiast `securitySensitive`) jest odrzucony i nie ma po nim śladu w kodzie. Poprawiony został tylko opis zadania: słowa `auth`, `session`, `token` wyzwalają etap `threat-model` w `/analyze` (`when:` bloku `nestjs`), a bramka patrzy dopiero na wpis `threat_model` w gotowej analizie.
**Dlaczego:** skąd Opus w bramkach, na telemetrii `step.end` (rola `gate`, bramka końcowa to kroki `final:*:gate#N` i `final-gate-*`, 2026-10 i 2026-11 do 28.11). Zdarzenie nie niesie powodu wyboru modelu, więc powód wnioskuję z konfiguracji projektu, SHA silnika z `run.start` i planu `/analyze`.

| Pytanie | Wynik |
|---|---|
| Ile bramek końcowych | 451: Opus 279 (62%), Sonnet 172. Zadanie podawało 409 i 237; ta sama definicja kroków w oknie do 28.11 daje wyższe liczby |
| Sprzed ORC-097 (przed 2026-10-07 07:08 UTC, `98a14f3`) | 79 bramek, 67 na Opusie: bramka dziedziczyła model sesji. To 24% wszystkich bramek Opus i stan już nieobowiązujący |
| Po ORC-097 | 372 bramki: Opus 212 (57%), Sonnet 160. Dla 327 SHA silnika z `run.start` jest potomkiem `98a14f3`, dla 45 SHA nie ma w repo |
| Override `final_gate.model` | 0 z 9 przeczytanych konfiguracji (api-develop, api-1..8): `final_gate` bez klucza `model`, czyli `auto`, więc Opus po ORC-097 oznacza tam `securitySensitive`. Pozostałych projektów nie czytano (iam 22 z 22 bramek na Opusie, grant-flow 15 z 15, ai-os-bot 14 z 15, ai-gateway 29 z 37): nie wiadomo, czy to override, czy `threat_model` |
| Zadania po ORC-097 | 180 zadań z bramką: 100 (56%) z co najmniej jedną bramką Opus, 80 tylko Sonnet, 2 mieszane. Średnio 2,14 bramki na zadanie Opus i 1,98 na zadanie Sonnet, więc runda 2 nie tłumaczy różnicy |
| Skąd `threat_model` | Z 81 zadań Opus z analizą w telemetrii 62 (77%) miało etap `threat-model` w planie `/analyze` (pasowało `when:`), a 29 go wykonało (reszta: `skip_if_exists`, TM już istniał). U zadań Sonnet plan z tym etapem miało 15 z 69 (22%). Bez etapu w planie jest 19 zadań Opus z analizą (9 w instancjach api) i 19 zadań Opus bez analizy w telemetrii |
| Koszt bramki po ORC-097 | Opus 5,06 USD, 34,8 wywołań narzędzi, 43,9 tys. tokenów wyjścia; Sonnet 1,99 USD, 19,4 wywołania, 51,5 tys. Bramki Opus to 1073 z 1391 USD bramek końcowych (ceny z tabeli repo, zaniżone o ok. 9%) |

Wniosek z pomiaru: kod robi to, co zaprojektowano. Opus idzie tam, gdzie analiza ma `threat_model`, a `when:` etapu łapie 56% zadań, bo `token`, `session`, `login`, `auth*`, `pii` i słowa projektu (`blokad|blokow|stalk`) są w zadaniach API codziennością. W instancjach api nie znalazłem starego override'u. Rutynowego wpisywania `threat_model` pomiar telemetrii nie pokazał; sprawdziłem to odczytem analiz (następny akapit).

Uzupełnienie po zgodzie właściciela (odczyt tylko linii `threat_model:` w konkretnych plikach `project-orchestration/analysis/*.analysis.md`, bez edycji). Z 19 zadań Opus z analizą w telemetrii, ale bez etapu `threat-model` w planie, przeczytałem wszystkie 19 (najpierw 7 z api-develop i api-1..8, potem 12 z ai-gateway 4, ai-os-bot 5, iam 1 i api-test 2). Wynik łącznie: **realny link do TM `docs/security/threat-models/TM-….md` w 18 z 19, forma pusta w 1 z 19**. Podział: 7 z 7 (api) i 11 z 12 (pozostałe). Jedyna forma pusta to `juz-ide-api-test`, `TS-TEST-LOAD-014`: `threat_model: 'brak (slot threat-model pominięty: when nie trafił; zadanie zmienia tylko harness testów)'`. Stary regex dawał tam `securitySensitive = true` (napis nie pasował w całości), więc bramka poszła na Opusie bez powodu; `hasThreatModel()` daje `false`. Zmiana przestawia więc **1 z 19** zadań (5%), a pozostałe 18 zostaje `true`. Te 18 mają realny TM, choć słowa z `when:` nie weszły do planu `/analyze` (TM istniał wcześniej albo został dopisany ręcznie), więc Opus w bramce był dla nich właściwy. Dziura nie jest teoretyczna, ale mała: 1 przypadek na 19 zadań z Opusem bez etapu w planie, ok. 1% ze 100 zadań z Opusem po ORC-097 (nie sprawdzałem 62 zadań z etapem w planie, gdzie TM jest z definicji, ani 19 zadań bez analizy w telemetrii). Poprawka (ORC-178, `hasThreatModel()` w `orchestrate-prepare.mjs`, 11 linii): wartość pusta, `[]`, `{}` albo zaczynająca się od `null|none|n/a|brak|nie dotyczy|not applicable|-` po separatorze oznacza brak modelu, a ścieżka, URL i lista linków zostają wrażliwe. Eval `orchestrate-prepare` 121/129 przed poprawką, 129/129 po. Wpływ na koszt: 1 bramka końcowa tego zadania przesunięta z Opusa na Sonneta w badanym oknie (liczba bramek tego zadania w telemetrii nie była sprawdzana osobno).

Dane EVAL-003, część 1 (`tests/replay/results/seeded-bugs-full.json`: 36 plików ze wstrzykniętym naruszeniem i 10 czystych). Wykrycia: Sonnet 35/36, Opus 34/36 (33 wspólne, tylko Sonnet 2 razy `value-object#VO4`, tylko Opus 1 raz `logger#N1`). Fałszywe alarmy na czystych plikach: Sonnet 2/10, Opus 1/10. Koszt wywołania: 0,13 i 0,28 USD w próbie 17 wywołań na 7 plikach, 0,175 i 0,351 USD na pełnym korpusie (98 wywołań). Przedział różnicy Opus minus Sonnet to od −12 do +6,6 punktu procentowego, test McNemara daje p = 1,0. Reguła z zadania (Sonnet traci najwyżej 1 wykrycie na 20) jest formalnie spełniona (0,56 na 20), ale próg leży wewnątrz przedziału, więc to dowód słaby: 33 z 36 plików wykrywają oba modele, naruszenia są pojedyncze i jawne, a prawdziwych diffów brak (część 2 jest poza zakresem). Przy takim dowodzie Opus zostaje tam, gdzie pomyłka kosztuje najwięcej.
**Odrzucone:**
- wariant B, Sonnet także dla zadań wrażliwych (próg 1 na 20 spełniony, ale przedział go nie wyklucza, a w tych zadaniach błąd bramki jest najdroższy);
- wyzwalacz po ścieżkach plików w miejsce `securitySensitive` (odpada razem z B);
- samo ostrzeżenie w `prepare` o pustym, lecz niepustym `threat_model` zamiast poprawki: po zgodzie właściciela wybrano poprawkę wartości (ORC-178), bo mieści się w kilkunastu liniach i nie zmienia wyniku dla realnych linków.
**Status:** done (decyzja wariantu A; poprawka regexu ORC-178 wdrożona na gałęzi, niescalona). Otwarte:
1. Dziura w regexie `securitySensitive` jest naprawiona (ORC-178). Skala na produkcji zmierzona na wszystkich 19 zadaniach Opus bez etapu `threat-model` w planie: 18 realnych linków do TM, 1 forma pusta (`juz-ide-api-test`, `TS-TEST-LOAD-014`). Nieprzebadane zostają zadania Opus z etapem w planie (TM z definicji) i 19 zadań Opus bez analizy w telemetrii.
2. Telemetria nie zapisuje powodu wyboru modelu bramki (`securitySensitive` albo `final_gate.model`). Pole w `run.start` pasuje do etapu 8 programu (flagi eksperymentów) i zastąpi wnioskowanie.
3. `gateDiff` jest niezmierzony: potrzebuje pełnych przebiegów, czyli części 2 EVAL-003 poza zakresem. Decyzji o nim nie ma.
4. Rollup ok. 2026-12-12. Baza z ostatnich 14 dni do 28.11: 111 bramek końcowych, Opus 28%, średnio 3,17 USD na bramkę. Wariant A nie zmienia wyboru modelu, a ORC-178 przesuwa na Sonneta tylko zadania z markerem braku w `threat_model` (w 19 przeczytanych analizach jedno), więc rollup pokaże głównie stan bieżący, nie efekt zmiany. Udział Opusa zależy od mieszanki zadań (57% w całym oknie po ORC-097, 28% w ostatnich 14 dniach, przy tej samej logice wyboru modelu), więc sam spadek kosztu w dwa tygodnie niczego nie dowiedzie. Dane sprzed ORC-097 mają niepełne koszty i nie nadają się na bazę.

## 2026-11-28 — Jakość pierwszej próby: ast-grep wchodzi, dep:validate jako sonda, Semgrep nie, Stryker warunkowo (TASK-ORC-FIRSTPASS-001)

**Zmiana:** pomiary na lokalnym klonie juz-ide-api (SHA c58c19ea, korpus EVAL-003, źródło nietknięte), bez modelu i bez kosztu. Nic nie wdrożono do juz-ide-api:
patch z ast-grep czeka na właściciela (`tests/firstpass/juz-ide-api-astgrep.patch`, instrukcja w `tests/firstpass/README.md`).
**Dlaczego:** typecheck jest czerwony w 23% sond mimo hooka. Wyniki per narzędzie:

| Narzędzie | Wynik | Decyzja |
|---|---|---|
| Hook `post-edit-typecheck.js` | matcher tylko `Edit` (nowe pliki idą przez `Write`); ostrzeżenie przez `console.error` + exit 0, a to nie dociera do modelu (eksperyment z 2026-10-29); filtruje tylko błędy w edytowanym pliku; cooldown 120 s. Lint (`run-file-check`) ma `additionalContext` i `Write/Edit/MultiEdit`: czerwony w 3/472 sond, typecheck w 115/505. Czy hook odpala się w kroku workflow: nie rozstrzygnięto (znaczniki cooldownu trzymają tylko ostatni przebieg). | **Poprawiony** na gałęzi `feature/typecheck-hook-additional-context` (nie scalonej): błędy idą przez `additionalContext`, matcher `Write\|Edit\|MultiEdit` w czterech szablonach, cooldown bez zmian. Szablony nie zmieniają istniejących `settings.json`, więc instancje poprawia właściciel osobno, przed pilotem LSP |
| ast-grep, 3 reguły (logger N5, controller N1, CH2+QH2) | 12/12 wstrzyknięć (dokładnie w linii albo do 3 linii niżej), 0 trafień na 10 czystych i 36 plikach przed mutacją; cały `src/` (10105 plików) w 0,5 s; na `src/` 35 trafień: 33 `console.*` w 5 plikach CLI i bootstrapu, 2 `userId` w endpointach admina (id celu, nie wywołującego) | **Wchodzi** przez patch do `lint:ddd:ratchet`; ratchet liczy trafienia per plik, więc dług nie blokuje |
| dependency-cruiser (`dep:validate`) | nie jest w `checks:`; 10 s; 0 błędów (23223 ostrzeżeń, 23192 to `not-in-allowed`); 9/9 wstrzykniętych importów (cross-context, domena→infra) | **Wchodzi** jako sonda warstw i bramki; do ustalenia, czy ciszyć ostrzeżenia |
| Semgrep (`p/typescript` + `p/nodejs`) | 6467 plików, 22 s; 4 trafienia, wszystkie `gcm-no-tag-length` (prawdopodobnie prawdziwe, nie fałszywe); 13 błędów parsera (`sql<any[]>` w szablonach); 0/36 wstrzyknięć z korpusu | **Nie wchodzi** do bramki przebiegu: nie łapie reguł DDD z kart. Osobne zadanie o bezpieczeństwie na 4 trafienia |
| Stryker 10.1.1 (kontekst `mentions`: 20 plików, 11 specyfikacji) | pierwszy pomiar odroczony przez bramkę testów; po decyzji właściciela (Stryker nie jest „runnerem wprost", `allowUnit` ustawił projekt) zmierzony 2026-11-28: **36,5 s** całkowicie na 2 procesach (przebieg początkowy 115 testów w 2 s), 624 mutanty: 193 zabite, 78 przeżyło, 316 bez pokrycia, 37 zignorowanych; wynik **32,9%** łącznie, **71,2%** na pokrytym kodzie. Per plik: czysta domena 100% (parser, 2 specyfikacje), VO 77,8%, handlery 47–54%, repozytoria Kysely i moduł 0% (bez pokrycia: testują je testy integracyjne, tu nieuruchamiane). 56 z 78 przeżywających to mutacje literałów tekstowych (typy zdarzeń, komunikaty), więc bezwzględny próg byłby fałszywy | **Wchodzi warunkowo**: raport przeżywających mutantów dla zmienionych plików domeny i aplikacji, doradczy, bez progu blokującego. Koszt ok. 0,06 s na mutanta plus ok. 4 s startu, więc przebieg na zmienionych plikach to sekundy do pojedynczych minut. Blokada dopiero po kalibracji (wyciszenie literałów tekstowych, pomiar na 2–3 kontekstach, powtórzenie dla rozrzutu) |
| `typescript-lsp` | tylko plan, niczego nie zainstalowano: instancja `juz-ide-api-3` (44% czerwonych typecheck, 80 warstw), kontrola `-2` i `-4`, dwa tygodnie po tygodniu z poprawionym hookiem | Czeka na zatwierdzenie właściciela |

Wartości bazowe z `step.end` (listopad): warstwy z drugą próbą implementera 57–89% zależnie od instancji, czerwone sondy typecheck 2–44%.
Lista K5 jeszcze nie istnieje (należy do `TASK-ORC-VERIFY-SAMPLING-001`), więc 3 reguły wybrano z reguł korpusu spoza `delegated_rules`.
**Odrzucone:** `console.warn` i `console.error` w regule logger N5 (ESLint projektu je dopuszcza, konwencja: repozytoria nie mają loggera, dało 157 trafień zamiast 33);
wyłączenie bramki testów w klonie albo uruchomienie Strykera inną ścieżką bez zgody (zgoda przyszła od właściciela, bez zmiany strażnika); instalacja wtyczki LSP na żywej instancji przed zatwierdzeniem;
bezwzględny próg wyniku mutacji w bramce (32,9% na całym kontekście wynika głównie z kodu bez pokrycia jednostkowego i z literałów tekstowych);
Semgrep w bramce przebiegu (instalacja usunięta decyzją właściciela, wynik w `tests/firstpass/results/semgrep-eval.json`, powtórzenie wymaga `pip install semgrep==1.187.0` w venv i `--metrics=off`);
wpisanie 5 plików z fałszywymi trafieniami do `ignores` (strojenie pod próbkę; ratchet i tak ich nie liczy jako długu).
**Ryzyka poprawionego hooka:** cooldown 120 s tłumi powtórki. Błąd w drugim pliku, edytowanym w tym samym oknie, model zobaczy dopiero po jego upływie, a błąd, którego nie naprawi, nie wróci przez 2 minuty.
Hook widzi tylko błędy w edytowanym pliku, więc nie złapie pliku, który importuje zmieniony plik, a po zmianie typu to częsty przypadek.
Wpływu na odsetek czerwonych sond i drugich prób nie zmierzono: baza z `step.end` jest wyżej, a pomiar wymaga wdrożenia w instancji pilotażowej.
Nie rozstrzygnięto, czy `additionalContext` z hooka dociera do modelu w kroku workflow; test sprawdza tylko, że hook go wypisuje.
Dochodzi koszt: `Write` i `MultiEdit` też uruchamiają tsc (do 30 s synchronicznie na przebieg), a komunikat ma najwyżej 800 znaków (pilnuje tego test).
**Status:** experimental (ast-grep i dep:validate gotowe do wdrożenia przez właściciela; hook typecheck poprawiony i scalony do develop, niewdrożony w instancjach; Stryker zmierzony na jednym kontekście, jeden przebieg; pilot LSP otwarty).

## 2026-11-27 — Okrojone karty w trybie `on` i delegowanie w bramce końcowej (TASK-ORC-LINT-DELEGATION-002, ORC-175)

**Zmiana:** w trybie `on` weryfikator warstwy i bramka końcowa dostają karty bez treści reguł sprawdzonych przez lint (skrót ok. 80 znaków
z `[lint]`, karta w całości delegowana wypada); bramka ma własny tryb `on|holdout|fallback`, wpis w `report.delegation` i pola telemetrii w roli `gate`.
**Dlaczego:** sama lista „nie powtarzaj" nie skracała promptu, a bramka to ok. 59% kosztu weryfikacji. Lint zastąpi tylko część reguł (z 47 NO_GO
tylko 2 były wyłącznie mechaniczne), więc zysk to krótszy prompt, nie rezygnacja z agenta.
**Decyzje właściciela:** skrót zamiast całkowitego wycięcia (weryfikator może zgłosić jawne złamanie); holdout 30% jednym parametrem dla warstwy
i bramki; próg przecieku najwyżej 1 `lint_miss` na 30 bramek w trybie `on`; E2b od razu, bez czekania na 30 kroków E2a (zmienia decyzję z ORC-174).
**Odrzucone:** całkowite wycięcie reguły (przeciek widać wtedy tylko w holdoucie); osobny parametr holdoutu bramki (dublowałby konfigurację);
jeden plik kart w trybie pliku (tryb `on` zapada w czasie przebiegu, prepare go nie zna, stąd dwa pliki).
**Status:** zaimplementowane, niezacommitowane; pilot juz-ide-api-5 (13 reguł, holdout 30%), reszta instancji po pomiarze.

## 2026-11-20 — Delegowanie reguł z weryfikatora warstwy do lintu projektu (TASK-ORC-LINT-DELEGATION-001, ORC-174)

**Zmiana:** wbudowana kontrola `lint-ratchet` w `checks:`, blok `lint-delegation` z listą reguł sprawdzonych kodem, ID reguł z kartą
(`<karta>#<ID>`) w wyniku weryfikatora i bramki, telemetria trybu delegacji.
**Dlaczego:** weryfikator warstwy to ok. 74% tokenów obu weryfikatorów w juz-ide-api, a 92% jego kroków kończy się GO. Reguła, którą linter
łapie z ratchetem, nie powinna kosztować kroku LLM. Mechanizm jest generyczny (claude-patterns), listę reguł i próg `error`/`warn` ustala projekt.
**Odrzucone:** sekcja `verification:` w `project.yml` (ustawienia w `block_params` jak `file-check`, jedno miejsce konfiguracji projektu);
delegowanie od razu w bramce końcowej (jedna bramka na przebieg, bez grupy kontrolnej nie da się zmierzyć przecieku; wejdzie po danych);
zakaz zgłaszania naruszeń reguł z listy (lint ma luki, a weryfikator ma je wyłapać jako `[lint_miss]`); ratchet bez reguł `warn` (wzrost
trafień na `warn` też jest regresją); ID z kartą jako `karta/ID` albo `karta.ID` (`#` w promptach, `:` w telemetrii, bo `SAFE_KEY` nie dopuszcza `#`).
**Status:** done (E1, E2a, E3); E2b (bramka końcowa) pending — decyzja po ≥30 bramkach z E2a.

## 2026-11-11 — Tryb diffu bramki końcowej jako opcja i jawny wyjątek WL6 (TASK-ORC-GATE-COST-001, E3)

**Zmiana:** opcja `gateDiff` (domyślnie wyłączona): bramka pobiera diff jednym wywołaniem `git diff -U25 <baza>` zamiast czytać pliki po
kolei; `workflow-lint` dostał jawny wyjątek `// WL6-EXEMPT: <powód>`.
**Dlaczego:** bramka to 21% kosztu (mediana 43 wywołań, $5,29 za krok); hipoteza, że diff skróci czytanie, wymaga eksperymentu. WL6 chroni
przed incydentem 2026-07-04 (diff wklejony do promptu implementera); tu diff pobiera sama bramka, więc potrzebny jest wyjątek, a nie obejście.
**Odrzucone:** zapis `git diff` w innej formie, żeby przejść WL6 (obejście, nie wyjątek); diff przekazywany przez sondę (parafrazuje, ORC-137,
i rośnie prompt); wyłączenie WL6; włączenie domyślne przed pomiarem (większość zmian to nowe pliki, których diff nie pokazuje, a diff w kontekście
jest przeliczany w każdej turze; oszczędność to hipoteza).
**Status:** experimental (opcja wyłączona, pomiar na jednej instancji nie wykonany).

---

## 2026-11-11 — Runda 2 bramki końcowej na delcie jako opcja do eksperymentu (TASK-ORC-GATE-COST-001, E2)

**Zmiana:** opcja `gateDelta` (domyślnie wyłączona): druga bramka po naprawie dostaje listę plików z naprawy i poprzednie ustalenia
zamiast „zweryfikuj całość".
**Dlaczego:** druga bramka to 45 kroków, $194, średnio $4,31 (pierwsza $5,37), a sprawdza głównie poprawki. Opcja daje eksperyment
A/B bez zmiany domyślnego zachowania; nie włączam jej z góry, bo osłabia bramkę, a oszczędności ani zgodności werdyktów jeszcze nie mierzono.
**Odrzucone:** diff w prompcie rundy 2 (to E3; workflow nie ma dostępu do plików, diff dostarczałaby sonda); zmiana etykiety kroku dla
rozróżnienia trybu w telemetrii (kolektor klasyfikuje kroki regexami po etykiecie); włączenie domyślne przed pomiarem.
**Status:** experimental (opcja wyłączona).

---

## 2026-11-11 — Ścieżka pliku w `ruleHits`, tylko lokalnie; bez parsera lintu w sondzie (TASK-OBS-019)

**Zmiana:** `step.ruleHits[].file` w lokalnych surowych zdarzeniach (prompt, normalizacja, schemat v1, aneks do ADR 0012); zakres B
(parser wyjścia lintu w sondzie) wypadł.
**Dlaczego:** właściciel juz-ide-api (orkiestrator-2, api-develop) potwierdził, że porównanie lintu z weryfikatorem wymaga `plik:linia`,
a ich hook `file-check` już zapisuje dziennik cienia `lint-ddd-shadow.jsonl` z `file`, `ruleId`, `line`. Parser w sondzie
duplikowałby to i byłby zawodny (sonda parafrazuje cytaty, ORC-137). Brakującym ogniwem było tylko miejsce po stronie weryfikatora.
**Odrzucone:** parser lintu w sondzie; `file` w rollupie albo eksporcie (§3 ADR 0012: ścieżki zostają na maszynie); własne
mapowanie reguł lintu na reguły weryfikatora (należy do właściciela lintu, TS-TOOLING-006); zestawianie po stronie claude-patterns
(ich plan łączy dziennik z weryfikatorem po instancji, czasie i `taskRef`).
**Status:** done (zakres A); zestawienie i mapowanie reguł po stronie juz-ide-api, zamrożone do końca okna wstrzymania (BDR-134).

---

## 2026-11-10 — Reguły klasy A z pamięci bramki w `tools/conformance` (TASK-ORC-GATE-COST-001, E4 krok 2)

**Zmiana:** cztery reguły ciała pliku (`BQ-ONFAILED-DECORATOR`, `BQ-SAFERUN-COMMANDBUS`, `AUDIT-EVENTDATA-CANONICAL`,
`BUILD-NO-IMPORT-OUTSIDE-SRC`) i moduł detektorów `body-detectors.mjs`; domyślnie w `rules.json`, ratchet jak `CH-NO-THROW`.
**Dlaczego:** bramka końcowa łapała je ręcznie za ok. $5 za wywołanie, a wystarcza analiza jednego pliku. Na kodzie juz-ide-api-1
trzy reguły dają 0 trafień, a `AUDIT-EVENTDATA-CANONICAL` 13 prawdziwych (powód znika z wpisów audytu USER_SUSPENDED, USER_DELETED i
innych), więc reguła od razu znalazła dług, którego nikt nie widział.
**Odrzucone:** reguły `duplikat describe handlera` i `ślady usuniętej trasy` jako detektory tego modułu (wymagają porównania wielu
plików, silnik analizuje jeden; osobny check międzyplikowy); tryb `warn` dla reguł (ratchet już oszczędza stary dług, a nowe
naruszenia mają blokować); zawężanie klucza `eventData` do przypadków bez pola typowanego (zbyt mocne sprzężenie z `BaseAuditHandler`).
**Status:** experimental (reguły domyślne, wdrożenie w instancjach przez symlink; lista `keys` z rodziny juz-ide-api).

---

## 2026-11-10 — Pamięć bramki: klasyfikacja wpisów do katalogu pułapek (TASK-ORC-GATE-COST-001, E4 krok 1)

**Zmiana:** brak zmian w kodzie; klasyfikacja 57 unikalnych wpisów pamięci `security-e2e-verifier` w pliku zadania: A 6 / B 39 / C 12.
**Dlaczego:** zadanie zakładało 55 wpisów identycznych w 8 instancjach i wstępny podział 12 / 35 / 8. Po przeczytaniu: pamięć rozjechała się
w api-3, 5, 6, 7 (2 wpisy jednoinstancyjne, 6 lokalnie poprawionych), mechanicznych reguł jest o połowę mniej, bo większość wymaga kontekstu spoza
jednego pliku, a „runbook po komunikacie błędu" ma sens dla 3 wpisów, nie dla 8 (reszta dotyczy samej pracy bramki).
**Odrzucone:** kopiowanie z api-1 jako źródła katalogu (pominęłoby nowsze wpisy z innych instancji).
**Status:** done (krok 1); karty i reguły A czekają na decyzję o właścicielu katalogu.

---

## 2026-11-10 — Wyłącznik pętli NO-GO bramki: najpierw ostrzeżenie, blokada za flagą (TASK-ORC-GATE-COST-001, E1)

**Zmiana:** `orchestrate-prepare.mjs` porównuje odciski ustaleń dwóch ostatnich runów taska; ten sam odcisk w obu NO-GO bramki
końcowej daje ostrzeżenie i zdarzenie `deviation` `repeat_no_go`. `--block-repeat` zatrzymuje start (exit 5), `--allow-repeat` to wyjście.
**Dlaczego:** runy `no_go` kosztowały $1276, a `TS-REP-NEIGHBOR-SIGNALS-001` zrobił 7 NO-GO z rzędu. Blokady nie włączamy z
góry: żadne z 196 NO-GO bramki końcowej w dotychczasowych zdarzeniach nie ma odcisku (`ruleHits` zaczęły być zbierane dopiero z
ORC-156), więc nie wiemy, ile zatrzymań byłoby fałszywych. Próg z zadania: 0 fałszywych na próbie ≥ 20.
**Odrzucone:** kryterium „drzewo bez zmian od ostatniego NO-GO" (ORC-139 nie cache'uje bramki, a hasha drzewa nie ma w zdarzeniach);
blokada domyślna od razu; osobny wpis w skrzynce `_inbox` (każde zatrzymanie to jedno zdarzenie, wpis w repo tylko mnożyłby triage).
**Status:** experimental (tryb ostrzegawczy).

---

## 2026-11-10 — Telemetria werdyktów: identyfikatory reguł, wynik sondy, tryb cienia (TASK-OBS-018)

**Zmiana:** zdarzenie kroku niesie `ruleHits` i `rulesChecked` (verifier, gate) oraz `checks` (probe); wpis `shadow:<skrypt>`
w `checks:` to kontrola w trybie cienia; helper `telemetry-rules.mjs`; leniwy blok `rules` w rollupie i w eksporcie.
**Dlaczego:** bramka końcowa kosztuje $892 (21%) i odrzuca 47% pierwszych przebiegów, ale `signature` było puste we wszystkich
89 NO-GO, więc nie dało się odróżnić powtórki tego samego ustalenia od nowego (TASK-ORC-GATE-COST-001). Surowy
`workflow-steps.jsonl` (1607 kroków weryfikatora i 330 NO-GO od lipca) zgadza się ze zdarzeniami od października co do sztuki;
różnica to historia, której zdarzenia nie mają (lipiec, sierpień, część września). NO-GO weryfikatora warstwy: ok. 34%
(lip–sie), 25% (wrz), 5,8% (paź), 1,3% (lis), więc to nie on jest dziś głównym kosztem.
**Odrzucone:** odcisk w top-level `signature` (to id odchylenia `DEV-*`); instrukcja o `findings` w definicjach sześciu
agentów (rosłby stały kontekst i nie objęłaby lokalnych kopii, jest w prompcie przebiegu); parsowanie wyjścia lintu w
trybie cienia (format wyjścia projektu nieznany, byłoby zgadywaniem); ścieżki plików w zdarzeniach (etap 2, TASK-OBS-019).
**Status:** done (etap 1).

## 2026-11-09 — Koszt tokenów panelu `/analyze`: model i `when:` na slotach, bramki bez zmian

**Zmiana:** (1) ANL-021: bez `model:` w slocie obowiązuje frontmatter agenta, nie „ocena → opus".
(2) `backend-technology-expert`: `model: opus`→`sonnet` (wcześniej, w tej samej sesji), `effort: max`→`high`;
slot `tech-analysis-specialist` w `nestjs`, `node`, `ts-library` dostał `model: sonnet` i `when:`
(wydajność, kolejki, cache, sync/async, wybór technologii). (3) `ddd/core`: `when:` na `ddd-modeling`,
`impl-analysis`, `pattern-fit`, `model: sonnet` na `ddd-modeling`. (4) Kolumna modelu w `templates/stacks/*.md`.
**Dlaczego:** pomiar transkryptów juz-ide-api (8 instancji, 7 dni, powtórzony tu z poprawionym filtrem
czasu): Opus 5,19 mln tokenów wyjścia, z tego 4,59 mln to `security-e2e-verifier` (2,45) i
`backend-technology-expert` (2,14). Doradca szedł w każdym zadaniu, na Opusie z `effort: max`, ~7,5 tys. tokenów
wyjścia na wywołanie. Sesje główne to ~60% cache read, czego żaden plik agenta nie dotyka.
**Odrzucone:** `security-e2e-verifier` `max`→`high` i zejście z Opusa — bramka VETO, jedno wywołanie oddaje średnio
1,8 tys. tokenów wyjścia, więc koszt to liczba tur i ponownie czytany kontekst, a nie głębokość myślenia;
zysk z `high` byłby mały, ryzyko przeoczonego błędu bezpieczeństwa nie. `effort: medium` dla implementerów
i `maxTurns` dla `reviewer-*`: brak pomiaru, zmiana na ślepo. `ui-reviewer` opus→sonnet: brak danych o zużyciu.
`model: local` w schemacie bloków: tier `haiku` zostaje abstrakcją, mapowanie na lokalny model należy do
środowiska (zmienna/brama), nie do pliku agenta.
**Status:** experimental — po tygodniu powtórzyć pomiar i porównać Opus oraz liczbę wywołań
`backend-technology-expert`; cofnięcie `when:` to jedna linia w bloku.

## 2026-11-07 — Pliki hooków zarządzane przez zewnętrzne narzędzia (Herdr) poza repo

**Zmiana:** `hooks/herdr-agent-state.sh` (integracja Herdr dla Claude'a, v11) trafia do `.gitignore`, a
`scripts/count-assets.mjs` pomija w `hooks.total` pliki z nagłówkiem `managed by <narzędzie>`.
**Dlaczego:** `~/.claude/hooks` jest symlinkiem do `hooks/` tego repo, więc `herdr integration install claude`
zapisał tam plik, a ścieżka jest wpisana w `~/.claude/settings.json`. Plik nadpisuje się przy każdej
reinstalacji, działa tylko z Herdr i `python3`, a repo ma być uniwersalne. Liczenie z dysku dawało 52 na tej
maszynie i 51 na czystym klonie, więc `version-sync` i pre-commit odrzucały commit zależnie od miejsca.
Przegląd skryptu (2026-11-07): bezpieczny, kończy się kodem 0 bez `HERDR_ENV`/gniazda/`python3`, timeout gniazda 0,5 s.
**Odrzucone:** commit pliku (stale brudny diff po każdej aktualizacji Herdr); przeniesienie poza repo (ścieżka
w `settings.json` wskazuje symlink); rejestracja w `hooks.json` (zarejestrowane są tylko bramki repo, a wpis
Herdr jest już w `settings.json`); sama zmiana `.gitignore` bez `count-assets` (licznik zależałby od maszyny).
**Status:** done

---

## 2026-11-07 — `/analyze`: auto-przyjęcie pytań ze zweryfikowanym źródłem, jedno potwierdzenie, krótki raport (ADR 0017)

**Zmiana:** ANL-060 (pytanie `canon`/`precedent` ze zweryfikowanym cytatem, `two-way`, `tech` dostaje `answered_by: auto`, człowiek cofa „cofnij N", flaga `analyze.resolve.auto_accept`), `bulkEligible` także dla `new-pattern` w tech, parser „ok"/„przyjmuję rekomendacje"/„zatwierdzam" (przyjęcie plus zatwierdzenie w jednym kroku), `batch_size` 10, raport w czacie z linią `TASK-ID` i bez meta-procesu (ANL-040; meta-proces w `## Przebieg`).
**Dlaczego:** siedem analiz w juz-ide-api: człowiek przyjął 100% rekomendacji w sesjach, które odpowiedziały w całości (6/6, 3/3, 2/2), 11 z 26 pytań mógł rozstrzygnąć skill, a raport miał 30–50 linii meta-procesu. @founder zatwierdził wariant A+B+C.
**Odrzucone:** auto dla `new-pattern`, produktu i prawa; ponowna weryfikacja cytatu w `prepare` (linie się przesuwają po utrwaleniu decyzji).
**Status:** done w drzewie roboczym `develop` (niezacommitowane); projekty z `analyze.resolve` muszą ponownie zmaterializować `runtime.yml`.
**Ref:** `docs/adr/0017-auto-przyjecie-pytan-ze-zrodlem-i-krotki-raport.md`, `docs/decisions/orchestrate-rule-history.md#anl-060`.
**Poprawka 2026-11-08** (sekcja w tym samym ADR, bez nowego): luka przeglądu nigdy nie jest pytaniem (ANL-051, `verify-answer-sources` odrzuca pytania procesowe), linia instrukcji liczona przez skrypt i zgodna z parserem (ANL-040), po zatwierdzeniu agent zmienia tylko artefakt (ANL-034).
**Poprawka 2026-11-08 (2)** (ta sama sekcja ADR, bez nowego): sześć powtarzających się problemów z ośmiu instancji juz-ide-api. (1) `verify-answer-sources --check-frontmatter` zawsze na końcu `/analyze` (ANL-061; `rag:` w cudzysłowie, ANL-010). (2) Bramka końcowa: werdykt po 70% limitu w pierwszym przebiegu, zakres z listy zmian, agent zna obie nazwy sekcji security (ORC-152). (3) Tryb ręczny `/orchestrate` przy niedostępnym Workflow: `docs/orchestrate-manual-mode.md` (ORC-153). (4) Budżet `decision-gate` 12 → 30 i zawężenie wpisów do tagów taska, przy >15 dwa wywołania (ANL-017/051). (5) Pliki chronione hookiem `config-protection` poza zakresem agenta, zablokowana edycja = wpis „otwarte" (ANL-062, ORC-154). (6) `/analyze` dopisuje sekcję `## 🔒 Security Pre-Analysis` do zadania (ANL-063). Wstecznie zgodne; projekty rematerializują `runtime.yml` po nowy budżet.

---

## 2026-11-07 — `/analyze` rozstrzyga otwarte pytania z dokumentów, decyzja zostaje u człowieka (ADR 0016, Etap 1)

**Zmiana:** krok 1.b i 3.b/3.c w `/analyze` (ANL-054..059): źródło i precedens z cytatem sprawdzanym skryptem, pytanie w dwóch liniach (`ask`, `rec`), partia do 5 pytań z odpowiedzią zbiorczą, utrwalenie decyzji w ścieżkach z configu. Konfiguracja w bloku `decision-registry`, domyślnie wyłączona (`questions_format: none`).
**Dlaczego:** człowiek dostawał listę pytań bez podstawy i sprawdzał dokumenty sam; część pytań miała odpowiedź w BDR/KANON. Wcześniejsza propozycja z tej samej rozmowy (odpowiedź bez człowieka) została odrzucona przez właściciela: decyzja zawsze jego.
**Odrzucone:** `answered_by: auto` i luz w `orchestrate-prepare`; nowa komenda; numer BDR w `ask` (hook i ANL-029 go zabraniają, stąd pole `rec`); klucz `auto_resolve` (nazwa sugeruje odpowiadanie za człowieka).
**Status:** done (Etap 1 scalony do develop lokalnie, rollout szablonów i configu wykonany). Etap 2 (doradcy, batching, szkice ADR, hook zakresu zapisu) zaprojektowany w ADR 0016.
**Ref:** `docs/adr/0016-rozstrzyganie-otwartych-pytan-w-analyze.md`, `docs/decisions/orchestrate-rule-history.md#anl-054`.

---

## 2026-10-23 — Fałszywe GO liczone z przypisania bramki do warstw, nie z heurystyki (TASK-OBS-012)

**Zmiana:** pierwszy krok bramki końcowej dostaje `step.blamed` / `step.unblamed` (warstwy wskazane przez
naruszenia), kolektor dopisuje je od teraz, a skrypt `telemetry-backfill-gate-blame.mjs` uzupełnił 216 przebiegów
z `wf_*.json`. Rollup liczy `verdicts`/`agents`/`finalGate` i lokalny blok `tasks`; eksport wysyła rozkłady.
**Dlaczego:** heurystyka „NO_GO bramki + jednostka z GO" oznaczałaby fałszywe prawie każde z 293 GO warstw,
a kroki `*-final-fix` są w tym samym przebiegu tylko w 26 ze 123 NO_GO. Naruszenia siedzą wyłącznie w wyniku
Workflow. Wynik za październik (dolna granica, bo 124 naruszenia nie mają właściciela w plikach warstw):
51 fałszywych GO na 406 ocenionych (12,6%), najwięcej `code-quality-verifier` 28/164 (17,1%); 37 z 49 NO_GO
bramki wskazało co najmniej jedną warstwę. Fałszywych NO_GO 6 na 30 rozstrzygalnych (próba za mała na wnioski).
Task: 51 ze 131 tasków `/orchestrate` miało więcej niż jeden przebieg, koszt do pierwszego GO bramki p50 10,22 USD,
p90 36,92 USD (101 tasków z GO, 30 bez).
**Odrzucone:** sama heurystyka na zdarzeniach (patrz wyżej); zmiana szablonu Workflow, żeby sam raportował
warstwy (zamrożone do TASK-ENGINE-GUARDRAILS-001, a historii i tak nie uzupełnia); hash zamiast `taskRef` jako
klucz bloku `tasks` (zgubiłby odpowiedź „który task"; rollupy są w gicie wewnętrznego repo).
**Status:** done. Do rozstrzygnięcia przez człowieka: jeśli repo ma kiedyś wyjść poza firmę, `taskRef` w
rollupach trzeba zahaszować (wyjątek od ADR 0012 §3).

## 2026-10-22 — Telemetria mierzy samoocenę, nie wartość (ADR 0015)

**Zmiana:** ADR 0015 i epik EP-OBSERVABILITY-002 z sześcioma taskami (TASK-OBS-012…017): wynik ludzki
po przebiegu jako zdarzenie, narzędzia (Skill/Agent/komendy) w telemetrii, fałszywe GO i blok `tasks`
w rollupie, raport nad rollupami z deltą per hash silnika, `claim` w regułach i skrzynce.
**Dlaczego:** przegląd danych z 2026-10-22: 24 tys. zdarzeń, a odpowiedzi tylko na „ile i za ile".
Bramka końcowa odrzuca 89 z 258 przebiegów października (34%), ale nikt nie liczy, czyje GO było fałszywe;
46 ze 122 tasków potrzebowało więcej niż jednego przebiegu (rekord 13); 97 ze 106 kategorii w skrzynce
to `other`; `/analyze` kończy 61 z 62 przebiegów jako `halted`, bo PAUSE i awaria mają ten sam wynik;
rollupy commitowano pięć razy od lipca, bo poza `flow-top` nic ich nie czyta.
**Odrzucone:** jeden task (hooki zamrożone, cztery z sześciu części ich nie dotykają); LLM-sędzia
werdyktów (ADR 0004); OTEL/serwer przed raportem (jeden host, zero czytelników rollupów); zapis każdego
tool calla (wolumen bez pytania); diff w zdarzeniu (dane projektu).
**Status:** pending

> **Luka 2026-07-05 → 2026-08-12 dopisana wstecznie 2026-09-07** (TASK-KAIZEN-002 K73) —
> log stał 64 dni mimo istotnych zmian w tym oknie. Wpisy niżej są skrótowe, zrekonstruowane
> z commitów i `docs/completed-tasks/`/`project-orchestration/completed-tasks/`, dat nie
> zgadywano — pochodzą z `git log`.

## 2026-09-07 — Broadcast (ADR 0006): RETIRE

**Zmiana:** pilot cross-instance kanału nie przeszedł własnego kryterium go/no-go, bo nie było
czego oceniać: kanał zebrał zero wpisów, a kill-switch `/opt/projects/.claude-swarm/STOP` padł
2026-08-09 na koszcie sesji stand-by, jedenaście dni przed terminem oceny. Przez następny miesiąc
hooki mimo to odpalały się w pięciu satelitach na każdy prompt i każdą edycję, a 47 testów było
utrzymywanych dla zera konsumentów. Usunięto 18 plików (9 modułów `hooks/lib/broadcast/`, 3 hooki,
2 komendy, skill stand-by, eval, szablon manifestu, `docs/BROADCAST.md`) oraz wpięcia
z `settings.local.json` sześciu instancji; kod zostaje w historii gita pod SHA `4d4eac5`.

**Wniosek do zapamiętania:** pilot z hookiem odpalanym globalnie musi mieć wyłącznik sprzężony
z kryterium oceny. Zatrzymanie samego stand-by nie zatrzymało kosztu, tylko zabrało obserwację.

**Status:** retired (K99, `TASK-KAIZEN-002`); ADR 0006 `Status: retired (2026-09-07)`.

## 2026-09-07 — Silnik `/orchestrate` przestaje być prozą (K92–K94)

**Zmiana:** przebieg składa się teraz z deterministycznego kroku przygotowania
(`scripts/orchestrate-prepare.mjs` — bramki wejścia, warstwy, karty reguł, checks, budżety,
zero LLM) i jednego kanonicznego skryptu Workflow (`scripts/workflow/orchestrate.template.mjs`),
zamiast odtwarzania 543 linii prozy w skrypt przy każdym uruchomieniu. `commands/orchestrate.md`
(543→134 l.) i `commands/analyze.md` (290→92 l.) są rejestrami reguł: 60 ORC i 34 ANL, każda
z jawnym mechanizmem albo etykietą „tylko prompt".

**Dlaczego tak:** skrypt ładuje się przez `scriptPath` z K92, a nie jako named workflow —
katalog rejestru named workflows nie istnieje w tym harnessie, a `scriptPath` znosi potrzebę
symlinku w satelitach. Uzasadnienia reguł, z datami, ID przebiegów i kosztami, przeniesione 1:1
do [`docs/decisions/orchestrate-rule-history.md`](decisions/orchestrate-rule-history.md).
Ubocznie: WL6 w `workflow-lint` przestał strzelać w sondę przyrostu wymaganą przez WL15.
Widoczne po drodze: `/analyze` ma 32/34 reguł „tylko prompt" — to teraz jawny dług, nie ukryty.

**Status:** done (K92–K94, `TASK-KAIZEN-002`); OQ8 (`extends` per klucz) → K113.

## 2026-09-07 — `rules/common` zostaje jako JAWNY fork ECC (nie retire, nie `requires_ecc`)

**Zmiana:** `rules/common/` dostaje `UPSTREAM_VERSION` i `scripts/sync-ecc-rules.sh`
(`--diff` / `--check` / `--apply`) z trzema jawnie zadeklarowanymi kategoriami plików:
siedem ŚLEDZONYCH (mają być identyczne z ECC), dwa FORKI z podanym powodem
(`performance.md` — konkretne generacje modeli, po których realnie wybieramy model w
slotach bloków; `development-workflow.md` — Exa MCP zamiast Context7, którego nie ma
w `.mcp.json` żadnego satelity) i jeden LOKALNY (`searching.md`, powstał 2026-09-04
razem z hookiem `block-root-grep`). Pierwszy sync wykonany: `agents.md`,
`coding-style.md`, `testing.md` podciągnięte do wersji ECC. Osobno: `rules/tsx/`
przestał być sierotą — wchodzi przez `overlay.rules` nowego bloku `nextjs`, a
`rules/nestjs-ddd/repository.md` dostał brakujące RP12/N7 (K87, `TASK-KAIZEN-002`).

**Dlaczego tak:** audyt nazwał ten katalog „niejawnym forkiem ECC" i to było
niedoszacowanie — to był fork PRZETERMINOWANY. Cztery pliki są bajt w bajt identyczne,
ale trzy kolejne okazały się ścisłymi PODZBIORAMI nowszego upstreamu (nasze kopie
z 2026-03-29, ECC z 2026-06-29): brakowało KISS/DRY/YAGNI w `coding-style`, sekcji AAA
w `testing`, dwóch wierszy w tabeli agentów. Nikt tego nie zauważył przez pół roku, bo
nic nie porównywało tych plików z niczym.

Wariant „usunąć kopie i wskazać `requires_ecc: rules/common`" odpada z dwóch powodów,
z których każdy wystarcza. Po pierwsze reguły ECC nie ładują się z katalogu wtyczki —
ECC instaluje je własnym `rules/install.sh` do `.claude/rules/`, czyli dokładnie tam,
gdzie 13 satelitów ma symlink `.claude/rules/common` → `claude-patterns/rules/common`;
byłyby dwa instalatory piszące w to samo miejsce. Po drugie usunięcie katalogu zrywa te
symlinki natychmiast we wszystkich projektach naraz (ta sama klasa ryzyka, którą ADR
0009 nazywa warunkiem poprawności cięcia). Fork z wersją i skryptem kosztuje jedno
uruchomienie na kwartał i nie rusza topologii instalacji.

**Odrzucone:** (1) `rules_from_ecc: [common]` jako nowe pole bloku — pole opisujące
zależność, której nic nie egzekwuje, to deklaracja bez egzekwowania, czyli dokładnie
warstwa rozjazdu, którą zamyka `TASK-KAIZEN-002`. (2) Generowanie `rules/nestjs-ddd/*`
z kart reguł (`*_summary.md`) skryptem `generate-rules-from-cards.mjs` — karty i reguły
mają różne adresatów i różny kształt: karta jest tabelą ID↔skutek naruszenia, wklejaną
do prompta implementera i cytowaną rule-by-rule przez verifiera, a plik reguł to
kontrakt ALWAYS/NEVER czytany przez człowieka przed implementacją, z linkami do
wzorca-rodzica i sekcją „Why". Deterministyczna transformacja jednego w drugie
zgubiłaby to, po co ta druga forma istnieje. Zamiast generatora: zamknięta konkretna
luka, którą audyt wskazał palcem (RP12/N7 w `repository.md`). (3) Dopisanie `common/`
do `overlay.rules` siedmiu bloków, żeby „nie było nieprzywołane" — `rules/common`
i tak linkuje `setup-project.sh` bezwarunkowo (`KEEP_RULE_LINKS`), i to jest właściwe
miejsce dla reguł uniwersalnych: nie zależą od składu bloków.

**Status:** done (K87). Do rozważenia osobno: wpięcie `sync-ecc-rules.sh --check`
w pre-commit — dziś nie, bo bramka czytałaby katalog wtyczki spoza repo i padałaby
na maszynie bez ECC.

## 2026-09-07 — ADR 0009: wynik spike'a Fazy 0 i wiążąca lista RETIRE/KEEP

**Zmiana:** werdykt GO ze spike'a ECC (2026-06-28) leżał od czerwca poza repo, w
`/opt/projects/_spike/`, przez co każde podejście do cięcia generyków zaczynało się od
odtwarzania tego samego researchu. [ADR 0009](adr/0009-wynik-spike-fazy-0-i-lista-retire.md)
przenosi go do repo razem z listą wykonawczą: 11 komend, 2 agentów i 8 hooków do retire (każdy
z potwierdzonym odpowiednikiem ECC i listą konsumentów w kodzie), reszta z uzasadnieniem KEEP.

**Dlaczego tak:** trzy pozycje z §8 REFACTOR-ANALYSIS zostały obalone: finance/legal/marketing
to KEEP, `adr`/`blog`/`capture`/`claude-updates` to KEEP, a `rules/nestjs-ddd/` to luka do
napisania, nie retire. Zbieżność nazw nie jest zbieżnością zakresu: `/security-review`,
`/security-check` i `/cost-report` zostają, bo `ecc:security-scan` skanuje konfigurację
harnessu, nie kod aplikacji, a `ecc:cost-report` czyta lokalny plik zamiast Analytics API
organizacji. §8 REFACTOR-ANALYSIS jest od dziś historyczne.

**Status:** accepted (K72, `TASK-KAIZEN-002`); wykonanie cięcia: K96–K98.

## 2026-09-07 — ADR 0007 rozstrzygnięty: manifest instalacji i wykrywanie dryfu

**Zmiana:** `proposed` od 2026-08-02, przez miesiąc D1/D2 były hipotezą, a D4 jedyną wdrożoną
decyzją. Zamknięte jako **accept w zawężeniu** (K66, `TASK-KAIZEN-002`), ze statusem per
decyzja w nagłówku ADR.

**Dlaczego tak:** przez ten miesiąc powstały `materialize-runtime.mjs` (ADR 0008) i
`audit-projects.mjs`, więc pytanie „gdzie to wpiąć" ma tańszą odpowiedź niż „rozbudować
`setup-project.sh`".
- **D1** — manifest `.claude/config/installed.yml` pisze **materializacja**, nie setup.
  Setup odpala się raz; manifest zapisany tylko tam byłby przestarzały od pierwszej
  rematerializacji. Bez `components` (audyt wylicza je na żywo) i bez `setup_script_version`.
- **D2** — raport dryfu mieszka w `audit-projects.mjs`, nie w `setup-project.sh --check`.
  Progi: brak manifestu = OSTRZEŻENIE, rozjazd SHA = INFO, rozjazd MAJOR kontraktu = BŁĄD.
- **D3** — jedna wersja kontraktu (`METADATA.yml`), nie lista per plik; `runtime.yml` ma
  własne `schema_version` tam, gdzie wersjonowanie per plik było potrzebne.

**Odrzucone:** `SETUP-EPOCH` (OQ5) — ręcznie podbijany licznik to ta sama dyscyplina, która
w tym repo zawiodła dwa razy. OQ2 wbrew rekomendacji: nie `/pulse`, tylko dwa pre-commity
(centrala przy zmianie `blocks/**.yml`, satelita przy zmianie `project.yml`/`.claude/blocks/*.yml`).
`/pulse` nie odpalił się ani razu między incydentem „10/10 runtime.yml nieaktualnych"
z 2026-08-12 a jego powtórką z 2026-09-07.

**Ref:** `docs/adr/0007-local-setup-management.md` („Realizacja"), `scripts/materialize-runtime.mjs`,
`scripts/audit-projects.mjs`, `templates/git-hooks/pre-commit-satellite.sh`.

## 2026-09-07 — Audyt repo → TASK-KAIZEN-002 (63 pozycje) + Fala 0 zamknięta (10/10)

**Zmiana:** audyt całego repo (`docs/audits/2026-09-07-repo-audit.md`) połączył siedem
audytów obszarowych z czytaniem silników `/analyze`/`/orchestrate` i ADR-ów; każde
znalezisko P1 zweryfikowane osobną komendą. Wynik: `docs/tasks/TASK-KAIZEN-002.md`, 63
pozycje w 7 falach (K50-K112), numeracja kontynuuje TASK-KAIZEN-001. Fala 0 (K50-K59,
poprawki jednolinijkowe) domknięta tego samego dnia: `agent_type` jako fallback w koszcie
subagentów, wyjątek dla subagentów w `check-approval-before-impl` (`isSubagent()` w
`hooks/lib/utils.js`), błąd składni YAML w `patterns/python/METADATA.yml`, wpięcie
`block-root-grep`/`check-focus-wrapper`, `tech-lead` na Sonnet, placeholdery `<N>` w
`business-rules-auditor`, usunięcie `mcp__zen__*` z 16 agentów, przykład
`nextjs-project.yml`, banner CURRENT DIRECTION w `CLAUDE.md`, rematerializacja
`runtime.yml` w 11 satelitach.

**Dlaczego:** trzy warstwy rozjazdu zastane w repo — deklaracja bez egzekwowania
(`hooks.json` 2/22 realnie wpięte do `settings.json`, `overlay.rules` bez konsumenta,
`sync-runtime-hooks.mjs` zbudowany a nigdzie niewołany), decyzje podjęte a niewykonane
(spike Fazy 0 dał GO 2026-06-28, wynik leży poza repo), ślepa telemetria
(`agent-usage.jsonl` 36460/36461 wierszy `unknown`, metryki workflow martwe od
2026-08-15, eval `library-reference-schema` pada 5/14 bez alarmu).

**Odrzucone:** cięcie generyków (Fala 5) przed naprawą telemetrii (Fala 2) — bez danych
decyzje RETIRE/KEEP byłyby zgadywaniem, nie weryfikacją.

**Status:** in-progress (Fala 0 done, Fala 1 w toku).
**Ref:** `docs/audits/2026-09-07-repo-audit.md` · `docs/tasks/TASK-KAIZEN-002.md`.

---

## 2026-09-04 — Cztery nowe wzorce domenowe + hook `block-root-grep` + reguła `searching.md`

**Zmiana:** nowe wzorce `try-confirm-cancel`, `dto-mapper`, `moderated-edit-buffer`,
`named-policy` (plik + karta + `METADATA.yml` + `README.md`), doszlifowane
`command-handler`/`application-service`/`acl-registry`/`transactional-outbox`. Nowy hook
`hooks/block-root-grep.js` (PreToolUse na `Bash`) + `rules/common/searching.md`: od
Claude Code ≥2.1.259 `grep -r`/`rg`/`git grep` po korzeniu repo wywołuje prompt o zgodę
przez regułę deny `Read(.env)` — nawet w trybie bypassPermissions — więc hook odrzuca taką
komendę z instrukcją (Grep tool albo zawężenie do `src/`). Osobno: `check-focus-wrapper.js`
ostrzega o `GestureDetector` bez `Focus`/`SoftPressable`.

**Dlaczego:** cztery wzorce wyekstrahowane z realnej produkcji, dotąd nieopisane w korpusie;
problem `grep -r` na korzeniu obserwowany bezpośrednio jako blokujący flow (prompt o zgodę
za każdym razem, nawet gdy operator wie, że repo nie ma sekretów w drodze grepa).

**Status:** done.
**Ref:** commity `f9ae7ff`, `1cecef3`.

---

## 2026-08-27 — TASK-KAIZEN-001 zamknięty: 33/33 pozycji

**Zmiana:** kaizen backlog z trzech równoległych audytów (claude-patterns, juz-ide-api-1,
iam) domknięty w całości — fale K01-K49, w tym dokończone K40/K41. Wszystko zestage'owane
w claude-patterns; satelity zostawione bez stage'owania (własna, niezależna praca w gicie).

**Dlaczego:** te same trzy warstwy rozjazdu co w TASK-KAIZEN-002 (deklaracja vs
egzekwowanie, hooki niewpięte, dokumentacja za starą architekturą) — pierwsza runda
sprzątania po niej.

**Status:** done.
**Ref:** `docs/completed-tasks/TASK-KAIZEN-001.md` · commit `219048e`.

---

## 2026-08-18 — TASK-GUARDRAILS-001: pre-commit lokalny + eval retrievalu + dyscyplina promptów agentów

**Zmiana:** cztery strażniki zbudowane 2026-08-17 (`rag-freshness.mjs`,
`generate-pattern-routing.mjs` z obsługą bloków lokalnych, `lint-patterns.mjs --strict` z
baseline, `materialize-runtime.mjs` z hashem obejmującym generator) wpięte w pre-commit
lokalny zamiast wymagać ręcznego uruchamiania. Eval retrievalu rozszerzony o geo + always.
Dyscyplina zmian promptów agentów (changelog wymagany). Spike regresji promptfoo (sekcja 4)
świadomie odłożony — wypalił, nie wpięty do pre-commita.

**Dlaczego:** cztery strażniki istniały, ale każdy wymagał RĘCZNEGO uruchomienia —
dokładnie ten typ dyscypliny, który już raz zawiódł (incydent juz-ide-api-2:
`code-quality-verifier` zawetował brak plików warstwy jeszcze nieuruchomionej).

**Odrzucone:** wpięcie promptfoo do pre-commita w tej sesji — spike nie dał wystarczająco
stabilnego sygnału.

**Status:** done (sekcje 1-3); pending (sekcja 4, promptfoo).
**Ref:** `docs/completed-tasks/TASK-GUARDRAILS-001.md` · commit `fd2353e`.

---

## 2026-08-15 — TASK-OBS-002: metryki workflow per-krok + konformancja z runtime.yml

**Zmiana:** zapis globalny — ile tokenów/$ zużyła każda operacja/krok workflow, ile było
kroków, sukces czy fail i co się stało z danymi przy failu — do
`~/.claude/metrics/workflow-steps.jsonl`; nowy korpus evali regresji w konwencji
TASK-EVAL-001 (bez zmiany sposobu ich uruchamiania).

**Dlaczego:** potrzeba śledzenia regresji/usprawnień (np. czy diff-sonda z `/orchestrate`
§2a′ p.6a faktycznie eliminuje spalone próby) i porównania realnego przebiegu z planem
zapisanym w `runtime.yml`.

**Status:** done w chwili wdrożenia — zapis ustał 2026-08-15T16:30 (ostatni wpis w pliku),
bo hook `workflow-metrics-postrun.js` siedzi w `hooks.json`, którego nikt nie aplikuje do
`settings.json` (ten sam korzeń co A1 w audycie 2026-09-07; naprawa: TASK-KAIZEN-002 K60/K76).
**Ref:** `project-orchestration/completed-tasks/TASK-OBS-002.md` · commit `19eb027`.

---

## 2026-08-12/13 — ADR 0008 wdrożone: kompozycja bloków jedynym torem we wszystkich 10 repo

**Zmiana:** pilot na `juz-ide-api-4` (TASK-BLOCKS-001) przeszedł 2026-08-10; migracja
objęła wszystkie 10 repozytoriów 2026-08-12 (`e72b36e`) — stary tor (`/analyze-ddd`,
`/orchestrate-ddd`, `presets/`, `patterns/_stack-defaults/`, symlinki `preset.yml`)
usunięty tego samego dnia. Materializator przepisany z regexów na prawdziwy parser YAML
(paczka `yaml`, `Document` API zachowuje komentarze `# source:`). Dzień później
(`af4bcd2`, 2026-08-13): tagi taksonomii (`**Tags**`) na 100/100 wzorców + 34 karty reguł,
deduplikacja list wzorców w agentach (184→11 odwołań), nowe bloki `python`/`ml-pipeline`/
`polyglot-store`, `blocks-equivalence-check.mjs` usunięty razem z `presets/`/
`_stack-defaults/`, które porównywał.

**Dlaczego:** `stack_profile` sklejał trzy niezależne mechanizmy (dobór wzorców w
`/orchestrate`, cała maszyneria bramek `/analyze-ddd`+`/orchestrate-ddd`, wybór katalogów
symlinkowanych w `setup-project.sh`) w jedną nierozdzielną etykietę; projekt `../sso`
(NestJS bez DDD, bez Kysely) nie miał poprawnej klasyfikacji w sześciu przewidzianych
profilach.

**Odrzucone:** siódmy monolityczny profil `nestjs` (taktycznie tani, nie odpowiada na
źródłowy problem kombinatoryki framework × architektura × persystencja × walidacja);
pełna kompozycja procesu (skład panelu i kolejność warstw nie mają semantyki unii —
wyznacza je łącznie framework i architektura, nie niezależnie).

**Status:** done.
**Ref:** [ADR 0008](adr/0008-stack-blocks-composition.md) · `docs/completed-tasks/TASK-BLOCKS-001.md` ·
commity `b798443`, `e72b36e`, `af4bcd2`.

---

## 2026-07-05 — Repozytorium zamiast raw DB token (RP12/N7) + kryterium tier audytu eventów (AH11)

**Zmiana:**
- `patterns/infrastructure/repository-pattern_summary.md` — nowa **RP12** (MUST) + **N7** (MUST NOT):
  cron/scheduler/application-service musi wstrzykiwać port repozytorium, NIGDY surowy
  `DATABASE_TOKEN`/`Kysely<Database>` do bezpośrednich zapytań; brakująca metoda na porcie = dodaj
  metodę, nie obejście.
- `hooks/lib/pattern-routing.js` — dodane `FILENAME_RULES` dla `*.cron.ts`/`*.scheduler.ts`/
  `*.job.ts` → `infrastructure/repository-pattern.md` (wcześniej te pliki przechodziły przez
  routing jako `null` — żaden wzorzec nie był auto-wstrzykiwany).
- `patterns/application/audit-handler-pattern_summary.md` — nowa sekcja "Klasyfikacja NOWEGO
  domenowego eventu do audytu" + **AH11**: uogólnione z ADR-0027 (juz-ide-api-1) kryterium
  tier 1/2/3 (PII/security → obowiązkowy; config-dependent → selektywny; techniczny → brak),
  żeby decyzja nie wymagała czytania projektowego ADR, którego inne projekty mogą nie mieć.
  Brak jawnej klasyfikacji = traktuj jak Tier 1 (fail-safe na GDPR).

**Dlaczego:** human review pierwszego live przebiegu `/orchestrate-ddd` (juz-ide-api-1,
TS-SEC-ANTI-SPOOF-003) znalazł `DeviceNoncePurgeCron` z `@Inject(DATABASE_TOKEN)` zamiast portu
repozytorium — sprawdzone: WSZYSTKIE 18 innych cronów/schedulerów w tym repo idą przez
repozytorium/port/command-bus, więc to była luka w regule, nie w implementacji. Przy okazji
review padło pytanie o regułę dla error-mapperów (już istnieje, **DE3**, oznaczona "łamana w ~90%
przypadków") oraz dla audit-logów przy nowych eventach domenowych — okazało się, że
`audit-handler-pattern_summary.md` już referuje ADR-0027 (AH4/N1: "Tier 1 event musi mieć
handler"), ale samo KRYTERIUM tier nigdy nie zostało uogólnione do karty — żyło wyłącznie
w projektowym ADR-0027, niedostępnym dla innych projektów używających tej samej karty.

**Odrzucone:** seedowanie analogicznej reguły dla stacku Python/Neo4j (`rules/python/
patterns-modular.md`, `python-quality-verifier.md`) — już ma równoważny anti-pattern
("Direct DB driver imports outside `core/db/`" — psycopg/neo4j/redis muszą zostać w `db/`),
więc nie ma tu luki do zamknięcia.

**Status:** done.
**Ref:** `patterns/infrastructure/repository-pattern_summary.md` (RP12/N7) ·
`patterns/application/audit-handler-pattern_summary.md` (AH11) · `hooks/lib/pattern-routing.js` ·
`docs/adr/0027-audit-event-selection-strategy.md` (juz-ide-api-1, źródło uogólnienia).

---

## 2026-07-04 — Pierwszy live przebieg /orchestrate-ddd (juz-ide-api-1): full-diff-injection anty-wzorzec → WL6

**Zmiana:** `commands/orchestrate-ddd.md` (Krok 3, pseudokod pętli warstw) + nowa reguła
**WL6** (WARN) w `hooks/workflow-lint.js` + regresyjny test case w
`tests/flow-evals/workflow-lint/run.js`. Do warstwy N wstrzykujemy **listę zmienionych plików**
warstwy N-1 (`git diff --stat`/`--name-only`), NIGDY pełny tekst diffa — implementer sam czyta
świeże pliki przez `Read`.

**Dlaczego:** pierwszy live end-to-end przebieg `/orchestrate-ddd` w juz-ide-api-1
(TS-SEC-ANTI-SPOOF-003, walidacja z watcherem+hookiem zapowiedziana w Filarze 0/2026-07-02) —
Domain layer zaimplementowany i zweryfikowany GO, ale Application layer **2× z rzędu zwrócił
pustkę** (0 plików, różne agentId) mimo poprawnego kodu domeny. Diagnoza z `journal.jsonl`: po
naprawie eksportu diffa (żeby uwzględniał nowe pliki) diff Domain urósł do ~3191 linii i był
wklejany w całości do promptu implementera Application — mimo jawnej instrukcji „to tylko
orientacyjne, przeczytaj pliki sam", zjadał budżet tury na przetwarzanie zamiast pisania kodu.
**Pozytyw:** twarda reguła „po DWÓCH nieudanych próbach wznowienia → STOP" (2026-07-02) zadziałała
dokładnie jak zaprojektowano — zero spinning, czysta eskalacja z konkretną diagnozą, Domain layer
pozostał staged i nienaruszony.

**Odrzucone:** zwiększenie max_attempts/budżetu tury jako obejście — leczyłoby objaw (agent ma
więcej tur na przetworzenie zbędnego tekstu), nie przyczynę (zbędny tekst w ogóle nie powinien
trafiać do promptu).

**Status:** done (fix + test regresyjny 4/4 zielone). Walidacja end-to-end z Filaru 0-2
(2026-07-02) częściowo potwierdzona: watcher/gate/eskalacja działają na żywo; pełne domknięcie
zadania TS-SEC-ANTI-SPOOF-003 (dokończenie warstwy Application) — pending, osobna akcja człowieka.
**Ref:** `commands/orchestrate-ddd.md` Krok 3 · `hooks/workflow-lint.js` WL6 ·
`tests/flow-evals/workflow-lint/run.js` · journal `wf_da74753f-ee1` (juz-ide-api-1).

---

## 2026-07-04 — Częściowy powrót wiringu z Q8: backend-technology-expert do panelu nestjs-ddd

**Zmiana:** `presets/nestjs-ddd.yml::phase_research.panel` + fallback w `commands/analyze-ddd.md` —
dodany nowy etap `tech-analysis-specialist: backend-technology-expert`, OBOK (nie zamiast)
istniejącego `tech-analysis: ecc:architect`.

**Dlaczego:** Q8 (`TASK-RAG-002.analysis.md`, 2026-07-02) cofnęło DWA agenty naraz —
`backend-technology-expert` (zastępujący `ecc:architect`) i `technical-architecture-lead`
(zastępujący `tech-lead` na etapie synthesis) — bo ten drugi ma narzędzie `Task` (ryzyko
zapętlenia, panel wymaga liści bez delegacji). Weryfikacja 2026-07-04: `backend-technology-expert`
NIE ma toola `Task` (Tools: Read, WebFetch, WebSearch, mcp__zen__*) — nie dzieli ryzyka, które
uzasadniało revert. Bezpieczny do wpięcia niezależnie od `technical-architecture-lead`, który
zostaje POZA panelem (wciąż ma Task, wciąż czeka na "naprawę systemu" z Q8).

**Odrzucone:** zastąpienie `ecc:architect` przez `backend-technology-expert` (zamiast dodania
obok) — user wybrał więcej perspektyw (oba równolegle) zamiast zawężenia do jednego głosu.

**Status:** done.
**Ref:** `docs/tasks/TASK-RAG-002.analysis.md` Q8, `presets/nestjs-ddd.yml`, `commands/analyze-ddd.md`.

---

## 2026-07-02 — Restrukturyzacja RAG w 4 filary: observability → regresja → eval+wpięcie → wersjonowanie

**Zmiana:** pełna analiza przez /analyze-ddd (`docs/tasks/TASK-RAG-002.analysis.md`, approved) →
split na 4 taski i wykonanie Filarów 0–2 w jednej sesji:
- **Filar 0 (TASK-OBS-001, commit 8d5c700):** zewnętrzny watcher transkryptów
  (`scripts/workflow-watcher.js` → RUN-STATE.md na żywo) + watchdog produktywności per-kontrakt-etapu
  (`hooks/productivity-watchdog.js`, PreToolUse deny + kill-switch) + reguła no-rerun
  (`resumeFromRunId`). → **ADR 0003**.
- **Filar 1 (TASK-AGENT-CONFORMANCE-001, commit 51ef956):** bramka „kod istnieje" (pusty git diff
  → ESCALATE), verify() sekwencyjnie, werdykty przez `schema` (null → natychmiastowy ESCALATE),
  maxTurns weryfikatora 15→30, usunięte martwe `mcp__zen__*`, reguła całych plików; Rule Card
  spec-policy: **SP3 → SP3a/SP3b** (Business Rule vs Calculation Policy) + **N4** (`@BusinessRule`
  bez realnej delegacji = VETO; dekorator PROJEKTOWY juz-ide-api-1, nie @vytches/ddd).
- **Filar 2 (TASK-RAG-002 zwężony, commit 51ef956):** reseed globalnych kolekcji → **eval OFFLINE
  PRZED wpięciem** na golden-secie 20 zapytań: hit@1=0.55 · **hit@5=0.85** · MRR=0.66 → próg 0.6
  przekroczony → wpięcie `retrieve_patterns`/`retrieve_examples` do `tools:` obu implementerów.
  Harness: `tests/flow-evals/` (hooki 10/10 + retrieval). → **ADR 0004**.
- **Filar 3 (TASK-RAG-003, projekt):** wersjonowanie (pin `.claude/config/knowledge-pins.json`
  W REPO projektu), best_practices przez deterministyczną bramkę AST+git+proweniencja. → **ADR 0005**.

**Dlaczego:** regresja 15min→4h i $120-bez-wartości NIE była problemem RAG (niewpięty) — to
maszyneria egzekwowania + ciche padanie Workflow (TS-SEC-VERIFICATION-LEVELS-002: 4 przebiegi,
~5.2M tokenów, 0 ukończeń). Kolejność wg malejącego bólu. Dowód działania watchdoga: smoke-test
na transkryptach tej awarii pokazał weryfikatory 60k–279k burn bez jednego zdarzenia postępu.

**Odrzucone:** twardy cap tokenów (duży kontekst bywa legalny — metryka relatywna per kontrakt
etapu); Redis (wąskie gardło to pętle, nie latencja); Postgres od startu (pin JSON wystarcza);
LLM-judge jako scorer evalów (deterministyczne fixtures/AST); wpięcie RAG przed pomiarem (§9
rag-design); wiring technical-architecture-lead do panelu (ma tool Task → ryzyko zapętlenia;
COFNIĘTY do czasu naprawy — Q8).

**Status:** Filary 0–2 done; **niezweryfikowane na żywo end-to-end** — pierwszy przebieg
walidacyjny `/orchestrate-ddd` w juz-ide-api-1 (z watcherem + hookiem) jest twardym punktem
kontrolnym przed ogłoszeniem regresji naprawioną. Filar 3 pending.
**Ref:** ADR 0003/0004/0005 · `docs/tasks/TASK-{OBS-001,AGENT-CONFORMANCE-001,RAG-002,RAG-003}.md` · commity 9ef460c → 7a19b23 → 8d5c700 → 51ef956.

---

## 2026-06-30 — RAG: code-only + dedykowany Qdrant + swappable embedder (drop pattern-embedding)

**Zmiana:** knowledge-retriever zawężony do **code retrieval** (find existing impl). Pattern-embedding
USUNIĘTY. Store = **dedykowany** Qdrant (docker-compose, :6401, izolowany od prod). Embedder **pluggable**
(env: ct301 e5-large / openai-compat). `reseed.sh` = lekki (docker up→build→reindex z configu); swap modelu
= zmień env + rerun (recreate z nowym dim). Wpięte w /analyze-ddd (0.6) i /orchestrate-ddd (implement).

**Dlaczego:** embedding ⟺ vector store ⟺ code retrieval — stoją albo padają razem. Embedding *wzorców*
(72 pliki) = koszt bez wartości (decision cards + README wskazują wzorzec bez semantyki). Embedding *kodu*
(6800 plików) = realna wartość (dowód: bug ANTI-SPOOF — zła sygnatura, „to nie istnieje" — kosztował dzień).
Współdzielony prod-Qdrant „do czego innego" → izolacja (kolizja kolekcji, sprzężenie niezawodności).

**Odrzucone:** embedding wzorców do FlatStore (koszt bez zysku); współdzielony prod-Qdrant (kolizja/sprzężenie);
lokalny transformers.js/sqlite-vec (gorszy model + bałagan w node_modules).

**Status:** done + zwalidowane e2e na `mentions` (dedykowany Qdrant :6401, CT 301 embed, retrieve 0.84-0.88).
Patterns/decisions → markdown (decision cards). Faza 3 (hybrid+rerank+evals) = pending.

---

## 2026-06-29 — Right-size default: aparat multi-agentowy za ciężki dla małych tasków

**Zmiana:** domyślny flow dla małych/znanych tasków = **bezpośrednia implementacja + JEDNA
kompletna weryfikacja (find-all-once)**, BEZ pętli/panelu/re-spawnu. Multi-agent (`/orchestrate-ddd`,
panel) tylko dla dużych/nieznanych/równoległych. To czyni „loops-performance-lesson" **defaultem**, nie wyjątkiem.

**Dlaczego:** cały dzień + mnóstwo tokenów na 1 mały task (TS-SEC-ANTI-SPOOF-002). Z logów marnotrawstwo:
(1) **re-weryfikacja tego samego** (te same 2 agenty, te same 3 blokery, 2×), (2) **odkrywanie blokerów
falami** (verify→fix→verify→nowy bloker), (3) **ciężki kontekst per-agent** (ECC 33k always-on + czytanie
6800 plików od zera, brak RAG), (4) **lęk weryfikacyjny → ręczne re-spawny** („na pewno? upewnijcie się").

**Fix (kolejność dźwigni):** right-size default · find-all-once verify (jedna, znajdź WSZYSTKO) ·
RAG (cięcie re-readingu — największy lever na tokeny) · `ECC_HOOK_PROFILE=minimal` dla subagentów ·
ufać jednej weryfikacji (po to jest VETO gate).

**Odrzucone:** „dorzucić więcej agentów/weryfikacji" — to powiększa problem. Kierunek = **upraszczać**.
**Status:** decyzja done; egzekwowanie w komendach (find-all-once verifier, right-size routing) = pending.

---

## 2026-06-29 — Advanced RAG jako knowledge-retriever MCP (embedded, local-first)

**Zmiana:** zaprojektowany Advanced RAG jako **MCP server w TS** (`knowledge-retriever`) z magazynem
**embedded** (sqlite-vec, plik lokalny), lokalnymi embeddingami, hybrid search + rerank. Zastępuje
statyczne wstrzykiwanie wzorców semantycznym retrievalem; killer use-case = retrieval KODU w `/analyze-ddd`.
Pełny projekt: `docs/rag-design.md`.

**Dlaczego:** dziś retrieval regułowy → bloat kontekstu (33k always-on) + brak recall (agent grepuje
6800 plików na ślepo → halucynacje „to nie istnieje", jak w ANTI-SPOOF gdzie 70% już było w kodzie).
RAG na kodzie daje trafne Codebase Facts i wzorcowe istniejące implementacje (mniej błędów typu „stara sygnatura").

**Odrzucone:**
- **Hosted vector DB** (Qdrant/Pinecone/Weaviate) — over-engineering, infra do utrzymania, dane wychodzą. Wybrane: embedded sqlite-vec (zero serwera, GDPR-safe).
- Embeddingi przez API — kod/PII opuszczałby maszynę. Wybrane: lokalne (fastembed/ONNX, multilingual).
- RAG na patternach jako priorytet — mały korpus (72), niekrytyczny. Priorytet: **kod** (duży korpus).

**Status:** pending (design gotowy; MVP = flat cosine na patternach → potem code retrieval na sqlite-vec).
**Bonus:** domyka luki z oferty — MCP provider w TS + Advanced RAG + cost/quality + prywatność.

---

## 2026-06-29 — Loops (/orchestrate-ddd) wolne na małych taskach → rezerwujemy dla dużych

**Zmiana:** `/orchestrate-ddd` (autonomiczna pętla impl) zostaje **eksperymentalny / do dużych
zadań**. Do codziennej pracy: `/analyze-ddd` (research) + **ręczna/single-pass implementacja**
(`/orchestrate` albo bezpośrednio). Pętla NIE jest domyślną drogą dla małych zmian.

**Dlaczego:** pierwszy realny przebieg (juz-ide-api-1, TS-SEC-ANTI-SPOOF-002):
**40 min, 5 plików, eskalacja po 3 próbach** — handler.ts nie zbiegł.
- Pozytyw: **gate zadziałał** — wykrył 7 realnych bugów (privilege-escalation userId ADR-0021,
  zła sygnatura findByAddress ×3 callsite) i NIE wypchnął zepsutego kodu (staged partial + raport z liniami).
- Negatyw: za wolno i brak zbieżności na trudnym pliku. Przyczyny:
  (1) granularność per-warstwa → handler padał, więc cała warstwa re-implementowana 3× (waste na tym co przeszło);
  (2) ciężkie subagenty × 3 rundy (ECC 33k always-on + patterns + analysis per agent) + check-delegation wymusza subagentów;
  (3) fixer nie wchłonął decyzji z analysis.md (dalej stara sygnatura mimo flagi).

**Odrzucone:**
- „Loops do wszystkiego" — narzut pętli > zysk dla małych znanych zmian (zgodne z loop-engineering: pętle świecą przy dużych/równoległych/walk-away).
- Wznawianie pełnego Workflow na eskalacji — ryzyko kolejnych 10+ min bez zbieżności. Lepiej: znane violations+linie → jeden celowany fix.

**Status:** done (decyzja); tuning pętli = pending.
**Tuning do zrobienia (gdy wrócimy do pętli):** per-file (nie per-layer) granularność ·
targeted-fix-on-escalation (verifier violations → jeden pass) · niższe max_attempts (2) · lżejszy kontekst subagentów.
**Ref:** memory `loops-performance-lesson`, `docs/orchestrate-ddd-design.md`.

---

## 2026-06 — Wcześniejsze decyzje (pointery, pełny kontekst w dedykowanych plikach)

- **ECC jako baza + DDD-overlay (nie hard-fork)** — `docs/REFACTOR-ANALYSIS.md` §5. Dlaczego: ECC utrzymywany przez full-timera (222k★), namespaced overlay model pozwala nadążać za upstream; fork = śmierć przez staranie.
- **Dwie komendy /analyze-ddd + /orchestrate-ddd (twarda bramka research→impl)** — `docs/adr/0002`. Dlaczego: granica między komendami fizycznie nieprzekraczalna przez autonomię; Workflow > /goal (deterministyczny stop); artefakt = kontrakt handoff.
- **Artefakt analizy w `project-orchestration/analysis/` (nie tasks/)** — bo tasks/ tylko na taski; threat-model osobno w `docs/security/threat-models/`, połączone linkiem `threat_model:`.
- **threat-model: + Attack Trees + CVSS + MITRE ATT&CK (full tier)** — komplementarne metody (enumeration/scoring/TTP); OCTAVE/Trike/VAST odrzucone (zakres org / redundancja / już-to-robimy); Kill Chain → `/incident`.
- **Template SSoT w claude-patterns, sync (nie symlink w docs/)** — `docs/` to przenośna treść; opt-out `LOCAL-CUSTOMIZED`.
- **Migracja additywna, cięcie generyków (1G) na końcu** — symlinki propagują natychmiast; nie tnij przed live-walidacją.
