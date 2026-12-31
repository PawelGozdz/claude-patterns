---
id: TASK-MULTI-AGENT-005
title: 'Druga opinia w /analyze i pomiar, czy coś wnosi'
type: feature
status: backlog
priority: P3
story_points: 3
created_date: 2026-12-29
updated_date: 2026-12-29
assignee: '@unassigned'
labels: [multi-agent, agy]
depends_on: [TASK-MULTI-AGENT-002]
source: 'decyzja właściciela 2026-12-29: infrastruktura pod wielu agentów, pilot w juz-ide-api-test'
---

# TASK-MULTI-AGENT-005

## 🎯 Goal

Opcjonalny, niewiążący drugi przegląd planu przez `run-agent`, z decyzją na danych, czy go zostawić.

## Kryteria

- [ ] Korpus bramki (36 wstrzykniętych błędów, 10 czystych) puszczony przez `agy`; policzone wykrycia, których
      nie ma Claude, i fałszywe alarmy. Przebieg płatny lub zużywający limit wymaga zgody.
- [ ] Bez `agy` `/analyze` daje ten sam wynik co dziś.
- [ ] Próg „zostaje” zapisany przed pomiarem.

## Pomiar 1 — 2026-12-30, TS-TEST-SEED-001 (kod, 3 części, 31 plików)

`scripts/agy-review.mjs`, gemini-4-neon-high: 607 s, 612 595 tokenów, 12 zarzutów. Weryfikacja Claude (sonnet,
czytaniem): 12 potwierdzonych, część o węższym skutku; 11 niezgłoszonych przez weryfikatory i bramkę.
Zastrzeżenia: jeden przebieg, weryfikator widział zarzuty (nie ślepo), `agy` działał po zaliczeniu części, nie w pętli.

## Pomiar 2: agy jako implementer i recenzent (2026-12-30, TS-TEST-SEED-001, runda naprawcza 1)

Układ prowadziła sesja Claude `seed-analyze` ręcznie (bez mechanizmu z `claude-patterns`):
agy w worktree `agy/TS-TEST-SEED-001-fix` (zarzuty 2, 3, 4, 5, 9, 10), Claude w głównym drzewie
(1, 6, 7, 8, 11, 12 i błędy typów), potem scalenie bez commita i druga recenzja agy.
Dane z raportu agy i ekranu `seed-analyze`; diffów i wyników sam nie weryfikowałem.

| Co | Wynik |
|---|---|
| Implementacja agy | ok. 23 min (start ok. 12:34, raport 12:57), do 12:50 bez żadnej edycji |
| Tokeny agy | nie zmierzone |
| Testy agy | 82/82, typecheck bez nowych błędów (11 zastanych) |
| Po scaleniu | load 271/271, lab-bundle 148/148, typecheck rc=0 |
| Testy load na żywo | smoke, weekday, spike: 0% `http_req_failed` |
| Przebieg jednorazowy | nieudane logowania 91 → 0, ale 2xx tylko 79 z 278 operacji |
| Zarzuty agy działające na żywo | 2, 4, 9, 10 |
| Nie działają na żywo mimo zielonych testów | 3 (najwyżej 1 z 16 decyzji 2xx), 5 (operacje trafiają na zawieszone konto) |
| Recenzja 2 (agy) | diagnoza obu objawów i 7 ustaleń, jeszcze niezweryfikowane |
| Interwencje nadzorcy | komendy zatwierdzane pojedynczo, jedna (`node -e`) anulowana |

Wnioski do silnika:

- Zielone testy jednostkowe napisane przez implementera nie wystarczają. Bramka rundy musi
  zawierać prawdziwy przebieg, jeśli task go dotyczy.
- Bez hooków i listy dozwolonych komend nadzór nad agy jest ręczny (adapter hooków, reguły `allow`).
- Worktree z `herdr` nie ma dowiązań z `.claude/` ani `.agents/`: przygotowanie worktree musi być krokiem automatycznym.
- Brief z rozłącznym podziałem plików zadziałał: scalenie przeszło testy i typecheck.
- Brief „tylko te zarzuty” nie ograniczył zakresu zmian: agy wydzielił logikę z `k6-single-pass.ts`
  do nowego modułu `single-pass-runner.ts` (549 linii).
- Pomiar kosztu wymaga zbierania tokenów agy w trybie interaktywnym (dziś brak).
