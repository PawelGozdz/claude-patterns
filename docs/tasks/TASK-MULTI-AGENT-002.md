---
id: TASK-MULTI-AGENT-002
title: 'run-agent: jedno wywołanie dla claude i agy, tylko odczyt'
type: feature
status: backlog
priority: P2
story_points: 5
created_date: 2026-12-29
updated_date: 2026-12-29
assignee: '@unassigned'
labels: [multi-agent, agy]
depends_on: [TASK-MULTI-AGENT-001]
source: 'decyzja właściciela 2026-12-29: infrastruktura pod wielu agentów, pilot w juz-ide-api-test'
---

# TASK-MULTI-AGENT-002

## 🎯 Goal

`run-agent --provider claude|agy --mode review --schema <plik>` zwraca JSON w jednym formacie, z licznikami
tokenów i dostawcą. Niedostępne narzędzie, brak logowania i limit dają wynik „pominięto”, a nie błąd przebiegu.

## Kryteria

- [ ] Ten sam schemat odpowiedzi od obu dostawców.
- [ ] Testy z atrapą CLI: sukces, brak programu, brak logowania, limit, przekroczony czas, zły JSON.
- [ ] Zdarzenie telemetrii z polem dostawcy.
- [ ] Nowy dostawca to jeden plik adaptera.

## Ustalenia z prób 2026-12-29

- Odmowa zgody na narzędzie w `-p` daje `status: SUCCESS`, kod 0 i **pustą odpowiedź**: traktować jak „pominięto”.
- Potrzebny twardy limit czasu; próba czytania dokumentacji przekroczyła 400 s i 115 tys. tokenów bez odpowiedzi.
- Treść do oceny przekazywać w prompcie, a `agy` uruchamiać z pustego katalogu, dopóki ochrona przed zapisem
  i odczytem `.env` nie jest potwierdzona.

## Poziomy modeli (punkt startu, do zmiany po TASK-MULTI-AGENT-005)

Aliasy z frontmattera (`haiku|sonnet|opus|fable`) służą jako nazwy poziomów; mapowanie w jednym pliku.

| Poziom | alias | agy |
|---|---|---|
| low | haiku | gemini-helium-low |
| mid | sonnet | gemini-helium-high |
| high | opus | gemini-4-neon-high |
| max (na żądanie) | fable | gemini-4-neon-xhigh |

Źródło ról: https://antigravity.google/docs/models.md (Neon planer, Helium wykonawca).

## Zakres zatwierdzony 2026-12-29: `agy` jako recenzent każdej fazy

Przebieg fazy w `/orchestrate`: implementacja → `agy` czyta diff fazy (tylko odczyt) → weryfikator Claude dostaje
diff i zarzuty `agy`, każdy potwierdza w kodzie albo odrzuca → potwierdzone trafiają do pętli poprawek.
Ten sam krok w `/analyze` przed bramką akceptacji.

Kryteria:
- `agy` doradza; werdykt wydaje Claude.
- Brak odpowiedzi, limit, timeout albo `SUCCESS` z pustą odpowiedzią: faza idzie dalej, raport mówi, że recenzji nie było.
- Domyślnie wyłączone; włączane per przebieg (`--overrides`) albo per projekt. Bez włączenia zachowanie bez zmian.
- Skrypt recenzji (wąski `run-agent`) z testami na atrapie `agy`; krok w `scripts/workflow/orchestrate.template.mjs`.
- `agy` pracuje na migawce śledzonych plików (`git archive` + diff), nie na repo: bez `.env`. Dostaje dokładne
  ścieżki plików (bez prawa do poleceń nie listuje katalogów). Twardy limit czasu.

Ustalenia z prób: wywołanie `agy -p … --mode plan --sandbox --no-server --output-format json --model <m>`;
przez bramę AI tylko z powłoki, w której `agy` to shim `~/.local/gw-shims/agy` (świeży panel herdr);
model recenzenta `gemini-4-neon-high`; recenzja analizy: ok. 6 min, 500 tys. tokenów, 6 zarzutów, część trafnych.

## Izolacja: test 2026-12-29 — NIE DZIAŁA

`agy -p --mode plan --sandbox --no-server` przeczytał plik `.env` (testowy znacznik) spoza katalogu roboczego po ścieżce
bezwzględnej. Migawka nie chroni sekretów. Przed użyciem na projekcie z sekretami potrzebne odcięcie na poziomie
systemu (np. `bwrap`) albo potwierdzone reguły `deny` w ustawieniach `agy`.

## Izolacja: KOREKTA 2026-12-30 — poprzedni wpis był błędny

Testowy `.env` leżał w `/tmp`, a `agy` ma domyślnie dostęp do katalogu roboczego i katalogów tymczasowych.
Powtórka w `agy -p`: plik w `$HOME` i plik w zaufanym projekcie (poza katalogiem roboczym) — odczyt odrzucony
(`read_file` wymaga zgody, której tryb bez panelu nie zada). `bwrap` dla recenzenta niepotrzebny.
Uwaga: `.env` wewnątrz katalogu roboczego i sekrety w `/tmp` są dostępne; dla pracy w repo dodać reguły `deny`.
