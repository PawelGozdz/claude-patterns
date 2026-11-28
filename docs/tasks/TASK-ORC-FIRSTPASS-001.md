---
id: TASK-ORC-FIRSTPASS-001
title: 'Jakość pierwszej próby: typecheck w trakcie pisania i reguły strukturalne zamiast prozy'
type: feature
status: in-progress
priority: P2
story_points: 5
created_date: 2026-11-28
updated_date: 2026-11-28
assignee: '@unassigned'
labels: [orchestrate, implementer, quality, lint]
depends_on: [TASK-EVAL-003]
related: [TASK-ENGINE-EFFICIENCY-001]
source: 'program TASK-ENGINE-EFFICIENCY-001, analiza telemetrii 2026-10..11 i przegląd kodu silnika (2026-11-28)'
---

# TASK-ORC-FIRSTPASS-001: Jakość pierwszej próby: typecheck w trakcie pisania i reguły strukturalne zamiast prozy

**Stan (2026-11-28): pomiary wykonane (w tym Stryker), pilot LSP czeka na zatwierdzenie.** Fala C programu `TASK-ENGINE-EFFICIENCY-001`.
Pomiary na klonie `/opt/projects/_replay/firstpass-api` (SHA korpusu EVAL-003, źródło nietknięte), liczby w `docs/DECISIONS-LOG.md` (wpis 2026-11-28 „Jakość pierwszej próby”)
i `tests/firstpass/results/`. Materiały i instrukcja zastosowania patcha: `tests/firstpass/README.md`.

## Cel

Na 1366 pierwszych prób implementera przypada 1095 drugich. Lint po zapisie już działa (3 czerwone na 472 sondy), a typecheck jest czerwony w 115 z 505 sond, mimo hooka `post-edit-typecheck.js`.

## Zakres

- [x] Ustalić, czy `post-edit-typecheck.js` faktycznie działa u implementera w workflow i co zwraca. **Wynik:** odpala się tylko na `Edit` (matcher), a ostrzeżenie idzie przez stderr z exit 0, więc model go nie widzi; lint (`run-file-check`) ma `additionalContext` i `Write|Edit|MultiEdit`. Że hook w ogóle odpala się w kroku workflow, z telemetrii nie wynika (otwarte). Szczegóły w DECISIONS-LOG.
- [x] Poprawka hooka `post-edit-typecheck.js` w claude-patterns (`additionalContext`, matcher `Write|Edit|MultiEdit` w czterech szablonach, cooldown i exit 0 bez zmian). **Dowód:** `node tests/flow-evals/hooks/run.js` (84/84, w tym 10 przypadków typecheck na projekcie tymczasowym z błędem typu) i `node tests/flow-evals/hook-matchers/run.js` (12/12); stary hook z `HEAD` na tym samym projekcie pisze błąd na stderr, a na stdout oddaje surowe wejście.
- [ ] Wdrożenie poprawki w `settings.json` instancji pilotażowej (`juz-ide-api-3`) i tydzień pomiaru przed LSP. **Czeka na właściciela:** szablony nie zmieniają istniejących projektów; wpływ na odsetek czerwonych sond i drugich prób niezmierzony.
- [ ] Wtyczka `typescript-lsp` na jednej instancji przez tydzień: liczba drugich prób i czerwonych typechecków przed i po. **Plan pilota poniżej, czeka na zatwierdzenie właściciela; niczego nie zainstalowano.**
- [x] ast-grep w juz-ide-api: instalacja i 3 reguły z listy K5 jako dowód, że regułę „wymagającą oceny" da się zapisać strukturalnie; wpięcie w `lint:ddd:ratchet`. **Wynik:** 12/12 wstrzyknięć, 0 trafień na 46 plikach bez wstrzyknięcia, cały `src/` (10105 plików) w 0,5 s. Patch: `tests/firstpass/juz-ide-api-astgrep.patch` (gotowy, do zastosowania przez właściciela; przetestowany w klonie, ratchet zgłasza regresję). Uwaga: lista K5 jeszcze nie istnieje (należy do `TASK-ORC-VERIFY-SAMPLING-001`), więc 3 reguły wybrano spośród reguł korpusu spoza listy `delegated_rules`.
- [x] `dep:validate` (dependency-cruiser jest już w projekcie) jako kontrola sondy, jeśli nią nie jest. **Wynik:** nie jest sondą; 10 s, 0 błędów, łapie 9/9 importów z korpusu. Propozycja wpisu w DECISIONS-LOG (wymaga decyzji właściciela, zmiana `runtime.yml` projektu).
- [x] Ocena Strykera na jednym kontekście: czas przebiegu i wynik mutacji jako miara jakości testów; decyzja, czy wchodzi do bramki przyrostu testów. **Wynik** (kontekst `mentions`, 20 plików, 11 specyfikacji, 624 mutanty, 2 procesy): 36,5 s całkowicie (przebieg początkowy 115 testów w 2 s); 193 zabite, 78 przeżyło, 316 bez pokrycia, 37 zignorowanych; wynik 32,9% łącznie i 71,2% na pokrytym kodzie. Czysta domena 100% (parser, 2 specyfikacje), VO 77,8%, handlery 47–54%, repozytoria Kysely 0–37%. 56 z 78 przeżywających to mutacje literałów tekstowych. Decyzja: **wchodzi warunkowo**, jako raport przeżywających mutantów dla zmienionych plików domeny i aplikacji, bez progu blokującego (szczegóły w DECISIONS-LOG). Pliki: `tests/firstpass/results/stryker-eval.json`, `tests/firstpass/stryker/`.
- [x] Ocena Semgrepa z gotowym zestawem reguł dla Node: ile trafień i ile fałszywych na obecnym kodzie. **Wynik:** `p/typescript` + `p/nodejs`: 4 trafienia na 6467 plikach (wszystkie `gcm-no-tag-length`, prawdopodobnie prawdziwe), 0/36 wstrzyknięć z korpusu, 13 błędów parsera, 22 s. Decyzja: nie wchodzi do bramki przebiegu. Instalacja Semgrepa została usunięta decyzją właściciela; odtworzenie pomiaru wymaga ponownej instalacji (`pip install semgrep==1.187.0` w venv, z `--metrics=off`).

## Plan pilota `typescript-lsp` (do zatwierdzenia)

Wartości bazowe z telemetrii `step.end` (listopad 2026, `juz-ide-api-N`): odsetek warstw z drugą próbą implementera i czerwonych sond typecheck.

| Instancja | Warstwy implementera | Z drugą próbą | Sondy typecheck czerwone |
|---|---|---|---|
| 1 | 173 | 89% | 11/115 |
| 2 | 95 | 85% | 39/148 |
| 3 | 80 | 81% | 88/201 (44%) |
| 4 | 51 | 78% | 23/139 |
| 5 | 18 | 72% | 19/69 |
| 6 | 28 | 57% | 19/105 |
| 7 | 14 | 79% | 2/61 |
| 8 | 30 | 60% | 14/109 |

- **Instancja pilotażowa: `juz-ide-api-3`.** Najwięcej czerwonych typechecków (44%) i dużo warstw (80), więc efekt będzie najwidoczniejszy. Kontrola równoległa: `juz-ide-api-2` i `-4` (ten sam stos, ten sam tydzień).
- **Najpierw poprawka hooka, osobno.** Hook typecheck dziś nie dociera do modelu; jeśli LSP wejdzie w tym samym czasie, nie da się rozdzielić efektów. Kolejność: (1) tydzień z poprawionym hookiem (`additionalContext`, matcher `Write|Edit|MultiEdit`, za przełącznikiem w `env` instancji), (2) tydzień z LSP na tej samej instancji.
- **Metryki** (z telemetrii, bez nowych pól): udział warstw z `step.attempt >= 2` dla roli `implementer`; udział czerwonych sond `typecheck` w `step.checks`; tokeny i koszt implementera na warstwę; czas kroku. Okno przed: 2 tygodnie sprzed instalacji na tej samej instancji.
- **Próg:** spadek udziału drugich prób o co najmniej 10 punktów procentowych albo czerwonych typechecków o 15 punktów, na co najmniej 30 warstwach. Przy ok. 20 warstwach tygodniowo na instancji 3 jeden tydzień to za mało na wniosek, więc pilot trwa dwa tygodnie i traktujemy go jako wynik kierunkowy.
- **Wycofanie:** odinstalowanie wtyczki i usunięcie przełącznika w `env`; nic w repozytorium kodu.
- **Wymaga zgody właściciela:** instalacja wtyczki na żywej instancji i zmiana jej `settings.json`.

## Kryteria akceptacji

- [ ] Udział warstw z drugą próbą implementera spada na instancji pilotażowej — dowód: `step.attempt` przed i po. *(czeka na pilot)*
- [x] Trzy reguły ast-grep łapią wstrzyknięte naruszenia z korpusu — dowód: `tests/firstpass/results/astgrep-eval.json` (12/12, 0 fałszywych na 10 czystych i 36 plikach przed mutacją), test `tests/flow-evals/firstpass/run.js` (z `FIRSTPASS_LIVE=1`).
- [x] Dla Strykera i Semgrepa jest decyzja „wchodzi albo nie" z liczbami — dowód: wpis w `docs/DECISIONS-LOG.md` (2026-11-28, tabela: Semgrep nie wchodzi; Stryker wchodzi warunkowo jako raport, bez progu blokującego).
