---
task: TASK-ORC-LINT-DELEGATION-002
telemetry_run: null
status: approved                # analiza ręczna (claude-patterns nie ma runtime.yml, więc /analyze i /orchestrate tu nie działają); właściciel przyjął rekomendacje Q1–Q3 (2026-11-27)
threat_model: null              # narzędzie lokalne, bez PII i bez nowych danych; zmiana dotyczy tylko treści promptów i pól telemetrii

open_questions:
  - id: Q1
    ask: >-
      Czy weryfikator ma zobaczyć jednolinijkowy skrót reguły, którą sprawdził już lint, czy reguła ma zniknąć z promptu całkiem?
      Skrót pozwala mu zauważyć jawne złamanie, które lint przepuścił. Całkowite wycięcie jest tańsze, ale wtedy każdy przeciek
      zobaczymy tylko w próbie kontrolnej.
    q: "format reguły delegowanej w kartach trybu `on`: skrót (nagłówek ok. 80 znaków) vs całkowite wycięcie"
    class: TASTE
    door_type: two-way
    decision: D2
    options: ["Skrót do ok. 80 znaków, ID zostaje (recommended)", "Całkowite wycięcie, ID tylko na liście"]
    answer: "Skrót do ok. 80 znaków, ID zostaje"
  - id: Q2
    ask: >-
      Jaki odsetek bramek końcowych ma iść z pełnymi kartami jako grupa kontrolna? Im więcej, tym szybciej zmierzymy przecieki,
      ale tym mniej oszczędzamy w czasie pomiaru. Przy ok. 9 bramkach dziennie 30% daje 30 bramek z delegacją w 5–6 dni.
    q: "holdout bramki końcowej (parametr bloku lint-delegation, limit 0,5); dotyczy też weryfikatora warstwy, bo parametr jest jeden"
    class: TASTE
    door_type: two-way
    decision: D4
    options: ["30% (recommended)", "20%, jak dziś w warstwach", "50%, najszybszy pomiar"]
    answer: "30%"
  - id: Q3
    ask: >-
      Ile razy weryfikator może zgłosić złamanie reguły, którą lint miał już sprawdzić, zanim uznamy, że lint jej nie pokrywa
      i reguła wraca do weryfikatora? To próg, po którym zdecydujemy, czy delegowanie jest bezpieczne.
    q: "próg przecieku dla E2b: liczba `lintMisses` w bramkach trybu `on` przy ≥30 bramkach; 0 na 30 daje górną granicę ok. 10%"
    class: TASTE
    door_type: two-way
    decision: D6
    options: ["Najwyżej 1 na 30 bramek (recommended)", "Zero na 30 bramek", "Bez progu, decyzja po obejrzeniu danych"]
    answer: "Najwyżej 1 na 30 bramek"

decisions:
  - id: D1
    topic: 'Filtrowanie kart na poziomie reguły (F1)'
    choice: 'W trybie `on` prompt weryfikatora warstwy i bramki dostaje karty bez treści reguł z `delegated_rules`; tryby `holdout`, `fallback` i `off` dostają pełne karty, czyli prompt bez zmian.'
    class: MECHANICAL
    door_type: two-way
    rationale: 'Cel zadania (TASK-ORC-LINT-DELEGATION-002) i zgoda właściciela z 2026-11-26; ORC-174 zostawia karty w całości (`delegationBlock`, orchestrate.template.mjs:872).'
  - id: D2
    topic: 'Format wycinania'
    choice: 'Zależy od Q1. Propozycja: bullet reguły (`- **ID** — treść` wraz z liniami ciągu dalszego) zastępowany jedną linią `- **ID** — <nagłówek do ok. 80 znaków> [lint]`; wiersze tabel z samymi ID delegowanymi znikają; karta bez żadnej reguły do oceny wypada w całości.'
    class: TASTE
    door_type: two-way
    rationale: 'Format kart (86 plików `*_summary.md`): 1009 bulletów `- **ID**`, z tego ok. połowa ma linie ciągu dalszego (524), 118 wierszy tabel z ID, 7 kart bez bulletów. Samo usunięcie jednej linii zostawiłoby ogon reguły.'
  - id: D3
    topic: 'E2b: delegowanie w bramce końcowej'
    choice: 'Bramka dostaje tę samą logikę co warstwa (`delegationFor`), ale z wynikiem sondy końcowej (`finalProbe.projectLint`) i ziarnem hasha `[zadanie, baseSha, "final"]`; reguły wycinane tylko z kart tej bramki (`a.patterns`, wszystkie karty przebiegu). Lista reguł = reguły z kart obecnych w przebiegu.'
    class: MECHANICAL
    door_type: two-way
    rationale: 'buildFinalGatePrompt (orchestrate.template.mjs:1019) renderuje `a.patterns` (całość, `cardBundle(a, "__all")`), a `delegationFor` wymaga `layer.checks`, których bramka nie ma. Wzór: E2a.'
  - id: D4
    topic: 'Holdout'
    choice: 'Zależy od Q2. Jeden parametr `holdout` bloku dla warstwy i bramki; wybór deterministyczny osobno dla każdego kroku.'
    class: TASTE
    door_type: two-way
    rationale: 'Parametr już istnieje (domyślnie 0,2, limit 0,5, block lint-delegation.yml); osobny parametr dla bramki dublowałby konfigurację.'
  - id: D5
    topic: 'Tryb pliku kart (offload)'
    choice: 'Gdy prepare wynosi karty do plików (limit okna zatwierdzenia), powstają dwa pliki na klucz: pełny i okrojony (`...:lean`); skrypt wybiera plik według trybu delegacji w chwili wołania.'
    class: MECHANICAL
    door_type: two-way
    rationale: 'Tryb `on` albo `holdout` zapada w czasie przebiegu (zależy od `probe.projectLint`), a pliki kart powstają w prepare, więc jeden plik nie wystarczy.'
  - id: D6
    topic: 'Próg przecieku'
    choice: 'Zależy od Q3.'
    class: TASTE
    door_type: two-way
    rationale: 'Liczbowe progi są parametrem właściciela (ADR-0144), nie ustalamy ich za niego.'
  - id: D7
    topic: 'Telemetria bramki'
    choice: 'Te same pola co w E3: `delegation` (`on|holdout|fallback`), `delegatedRules`, `lintMisses` w zdarzeniu bramki; addytywnie, `v: 1`, aneks do ADR 0012, rollup i eksport przez whitelisty.'
    class: MECHANICAL
    door_type: two-way
    rationale: 'Kolektor łączy wpisy `report.delegation` z krokami po etykiecie (`delegationByLabel`, telemetry-gate-fields.mjs:79); bramka musi dostać własną etykietę i wpis. Do sprawdzenia przy implementacji, jak kolektor nazywa krok bramki.'

patterns: []
stack_blocks: []
rag: "skipped (claude-patterns nie ma kolekcji RAG dla własnego kodu silnika; analiza z odczytu plików)"
---

# Analiza: TASK-ORC-LINT-DELEGATION-002

Źródło: zadanie z 2026-11-26 i telemetria juz-ide-api od 2026-11-14. Sprawdzone na `develop` (24f7a8e). Analiza ręczna: w claude-patterns
nie ma `runtime.yml`, więc nie odpaliłem `/analyze`; nie było panelu advisory ani telemetrii analizy.

## Synteza

### Co dziś robi mechanizm, a czego nie

1. **Karty zostają w całości.** `delegationBlock` (orchestrate.template.mjs:872) dopisuje listę „nie sprawdzaj" i mówi wprost, że karty
   zostają w prompcie. Weryfikator nadal czyta tekst reguł, które sprawdził lint. To jest brakujące ogniwo kosztowe.
2. **Bramka końcowa nie ma delegowania.** `buildFinalGatePrompt` (:1019) renderuje wszystkie karty przebiegu (`a.patterns`) i nie wywołuje
   `delegationFor`, która zresztą wymaga `layer.checks`. Bramka to ok. 59% kosztu weryfikacji (92 kroki, ok. 230 tys. tokenów, ok. 505 s).
3. **Tryb delegacji zapada w czasie przebiegu.** `delegationFor` wybiera `on`, `holdout` albo `fallback` po wyniku sondy i haszu zadania.
   Prepare, który składa karty (także do plików), tego nie wie. Stąd D5: dwa warianty treści kart.

### Jak wycinać

Format kart (86 plików): 1009 bulletów `- **ID** — ...`, z czego 524 linii to ciąg dalszy bulletów, 118 wierszy tabel z ID reguł, 7 kart bez bulletów.
Prosty filtr po jednej linii zostawiłby ogony reguł. Filtr musi: (a) rozpoznać początek bulletu `- **ID**` i zabrać jego linie wcięte
(ciąg dalszy) aż do pustej linii, nagłówka albo następnego bulletu; (b) usunąć wiersz tabeli tylko wtedy, gdy wszystkie ID w nim są delegowane;
(c) zostawić nagłówek i komentarz karty, a kartę bez żadnej reguły do oceny pominąć. Ten filtr ma jedną funkcję z testem na wszystkich
86 kartach (suma reguł przed i po = liczba reguł delegowanych).

### Co to daje i czego nie obiecujemy

Z 47 NO_GO weryfikatorów w oknie od 14.11 tylko 2 miały wyłącznie reguły mechaniczne; lint nie zastąpi agenta, skróci mu prompt.
Zysk kosztowy jest hipotezą: kontekst jest cache'owany (91% rachunku to cache), więc krótszy prompt może dać mniej niż ≥30% z ADR-0144.
Decyduje pomiar `on` vs `holdout`, nie założenie. Dlatego holdout jest obowiązkowy także w bramce.

### Granice bezpieczeństwa

- Reguła wycinana tylko z listy `delegated_rules`, zwalidowanej przez prepare (karta wczytana, ID w karcie).
- Wycinanie tylko w trybie `on`, czyli gdy `checks.projectLint` = `pass` albo `fail` w tym kroku. `skipped` albo brak pola = pełne karty.
- CH1, CH9 i SEP1 nie wchodzą na listę, dopóki nie są poprawione karty (krok ręczny właściciela); to warunek po stronie projektu, nie silnika.
- Karty implementera bez zmian (implementer pisze kod według pełnych reguł).

## Otwarte pytania

Q1–Q3 w frontmatterze (wszystkie TASTE, dwukierunkowe; propozycje w `options`). Po odpowiedziach: `status: approved`.

## Proponowany podział na commity

1. `feat(orchestrate)`: funkcja filtrująca karty + test na 86 kartach (F1, bez zmiany promptów).
2. `feat(orchestrate)`: tryb `on` w prompcie warstwy: karty po filtrze, dwa pliki kart w trybie offload (D1, D5).
3. `feat(orchestrate)`: delegowanie w bramce końcowej: `delegationFor` dla bramki, holdout, `[lint_miss]` (D3).
4. `feat(telemetry)`: pola bramki, kolektor, schemat, rollup, eksport, aneks ADR 0012 (D7).
5. `docs`: CHANGELOG, rule-history (ORC-175), DECISIONS-LOG, README bloków; po scaleniu: `audit-projects` → `materialize-runtime` → `verify-project-setup`.

## Ryzyka / uwagi

- **Rozmiar skryptu.** Szablon ma ok. 213 tys. znaków przed minifikacją, a limit okna zatwierdzenia to 200 tys. (po minifikacji mieści się).
  Dodajemy kod; po zmianie sprawdzić, czy dzienna drabina odciążania nie schodzi do kroku „kanon do pliku" i czy nie pojawia się exit 6.
- **Przeciek niewidoczny bez holdoutu.** Po wycięciu reguły agent jej nie zgłosi; stąd skrót w Q1 i próg w Q3.
- **Zmiana silnika.** Hashe `source_hash`/`inputs_hash` zmienią się u wszystkich projektów; rematerializacja po scaleniu. Projekt bez bloku
  dostaje `runtime.yml` i prompty bez zmian (kryterium zadania).
- **Pilot: juz-ide-api-5.** Wymaga FINAL-001 w juz-ide-api (reguły na `error`, `LINT_COVERAGE` z mapą `karta#ID` i flagą `full|partial`,
  `delegated_rules` tylko z reguł `full`). Dopóki tego nie ma, blok nie ma co delegować.
- **Czego nie wiem.** Nie sprawdziłem, jak kolektor nazywa krok bramki (D7) ani czy `finalProbe` ma zawsze pole `projectLint` po stronie
  bramki; to pierwszy punkt przy implementacji, z testem.
