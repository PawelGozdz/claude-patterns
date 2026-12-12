---
id: TASK-RULE-GRAPH-001
title: 'Silnik rule-graph (CP1): ekstraktor ID reguł biznesowych z AST, indeks JSON v1, br:show i br:find'
type: feature
status: planned
priority: P2
story_points: 5
created_date: 2026-11-30
updated_date: 2026-11-30
assignee: '@unassigned'
labels: [tools, rule-graph, business-rules, vendoring, juz-ide-api]
depends_on: []
related: [TASK-ORC-LINT-DELEGATION-002]
source: 'zlecenie juz-ide-api z 2026-11-30 (CP1 z TS-TOOLING-RULE-SOURCE-002; zgoda właściciela na zapis w tym repo); ADR-0183 pkt 6 w juz-ide-api'
alias: CP1
---

# TASK-RULE-GRAPH-001: silnik `tools/rule-graph` (CP1)

**Stan (2026-11-30): zgłoszone, nie zaczęte. Analizy w tym repo brak (patrz „Analiza").** Zadanie zleca juz-ide-api. Etap B ich zadania `TS-TOOLING-RULE-SOURCE-002` (vendoring kopii silnika, krok cienia w CI, dziennik `.jsonl`) czeka na dostawę tego zadania i nie ruszy wcześniej.

## 🎯 Goal

juz-ide-api trzyma ID reguł biznesowych jako literały w kodzie TypeScript (reguła lint `juz/business-rule-literal-id`, ADR-0183) i chce czytać je z AST zamiast z ręcznie utrzymywanego YAML. Potrzebuje silnika, który wyciąga zbiór ID z kodu, zapisuje go jako indeks JSON z numerem schematu i pozwala agentowi zapytać o jedną regułę (`br:show`) albo wyszukać reguły (`br:find`). Silnik ma żyć tu, w `tools/rule-graph/`, a juz-ide-api wciąga jego kopię z przypiętą wersją i hashem.

## Zakres (ze zlecenia)

- [ ] **Ekstraktor** na API kompilatora TypeScript: parse + rozwiązanie importów, **bez type-checkera**. `ts-morph` wolno tylko w codemodzie, nie w ekstraktorze.
- [ ] **Indeks JSON v1** z `schemaVersion`. Zawartość pól do ustalenia w analizie (patrz niżej).
- [ ] **Polecenia `br:show` i `br:find`** (nazwy ze zlecenia; kształt wywołania do ustalenia).
- [ ] **Odrzucanie indeksu z nieznanym major** `schemaVersion` (kontrakt z ADR-0183 pkt 6). Test jest po stronie tego zadania.
- [ ] **Testy L1** na fiksturach: oba formaty YAML (lista `- id:` i mapa `BR-…:`) oraz deklaracje nieliteralne (template literal, konkatenacja, identyfikator, wywołanie, `{ id }`, klucz obliczany, spread).
- [ ] Paczka do wciągnięcia: drzewo plików `tools/rule-graph/` samowystarczalne, bo konsument kopiuje je skryptem `sync.mjs` i liczy sha256 manifestu (posortowana lista `ścieżka sha256`).

## Największe ryzyko

**Rozwiązanie importów przez barrel** (`export * from`, re-eksporty z aliasem, łańcuchy barreli, aliasy ścieżek z `tsconfig`). Ekstraktor, który gubi stałą za barrelem, daje zbiór ID mniejszy niż rzeczywisty, a kryterium akceptacji padnie po cichu. Fiksturę barrela (kilka poziomów, cykl, alias) trzeba mieć w testach od początku.

## Kryterium akceptacji

- [ ] Zbiór ID z AST jest równy temu, co rejestr reguł odkrywa po starcie aplikacji (ze zlecenia, dosłownie). Porównanie na prawdziwym kodzie juz-ide-api to ich krok cienia, ale tu potrzebny jest dowód na fiksturze odtwarzającej oba tory (deklaracja literałem i deklaracja przez stałą z barrela).
- [ ] Indeks z `schemaVersion` o nieznanym major kończy się kodem wyjścia różnym od 0 (test L1).
- [ ] Testy L1 z sekcji „Zakres" zielone; ekstraktor działa bez type-checkera (sposób dowodu do ustalenia w analizie).

## Kontrakt vendoringu (punkt odniesienia z ADR-0183 pkt 6)

Konsument zakłada, że to repo dostarczy:

- `tools/rule-graph/` jako drzewo plików do skopiowania z lokalnego checkoutu claude-patterns;
- `schemaMajor` do wpisania w ich `tools/rule-graph/VERSION` (pola `upstream`, `commit` pełny SHA, `schemaMajor`, `sha256` manifestu);
- odrzucanie nieznanego major po stronie silnika (test z zakresu wyżej).

Po ich stronie zostają: `VERSION`, `sync.mjs`, `sync --check` w CI i test `scripts/rule-graph-vendor.test.ts`. Nie robić tego tutaj.

## Analiza

W claude-patterns nie ma `runtime.yml`, więc `/analyze` i `/orchestrate` tu nie startują. Analizę pisze się ręcznie do `docs/tasks/analysis/TASK-RULE-GRAPH-001.analysis.md` (format jak `TASK-ORC-LINT-DELEGATION-001`). Tej analizy jeszcze nie ma i **implementację zaczynamy dopiero po niej**.

Analiza juz-ide-api (`project-orchestration/analysis/TS-TOOLING-RULE-SOURCE-002.analysis.md`, decyzje D4, D6, D7) opisuje stronę konsumenta: vendoring, kontrakt `VERSION`, krok cienia. Nie projektuje ekstraktora ani formatu indeksu, więc nie zastępuje analizy tutaj.

Pytania do rozstrzygnięcia w analizie:

1. **Format indeksu v1:** pola wpisu reguły (ID, plik, linia, szablon deklaracji, `dependsOn`/`composesRules` jako lista literałów albo oznaczenie nierozwiązanych) i zapis deklaracji nieliteralnych (osobna lista „niezrozwiązane", bo konsument mierzy ich liczbę w cieniu).
2. **Skąd `typescript`:** silnik używa kompilatora z projektu konsumenta (peer) czy własnej kopii? Wpływa na to, co znaczy „drzewo samowystarczalne", i na hash manifestu.
3. **Kształt poleceń:** `br:show <ID>` i `br:find <fraza|filtr>` jako skrypty npm konsumenta wołające `tools/rule-graph/cli.mjs`; wyjście tekstowe czy JSON.
4. **YAML:** czy silnik parsuje YAML w produkcji (porównanie AST↔YAML w cieniu), czy tylko fikstury testowe. Zlecenie wymienia fikstury obu formatów, ale nie mówi, czy parser jest częścią silnika.
5. **Granica z codemodem:** gdzie leży `ts-morph` (osobny podkatalog, osobne zależności), żeby nie wpadł do paczki wciąganej przez vendoring.

## Poza zakresem

- Reguła lint, vendoring, krok cienia w CI, dziennik `.jsonl`, raporty metryk: po stronie juz-ide-api.
- Zmiany w plikach juz-ide-api. Ich pliki czytamy, nie edytujemy.

## Zasady repo przy realizacji

- Wzorzec wg `docs/CONTRIBUTING.md`; jeśli z silnika wyniknie wzorzec dla innych projektów, zostaje `Scope: project-specific` do drugiego niezależnego adoptera.
- Wpisy w `CHANGELOG.md` i `METADATA.yml`, README `tools/`.
- Komunikacja z juz-ide-api przez `ask-project` w nowym oknie; nie wstrzykiwać do działających sesji.
