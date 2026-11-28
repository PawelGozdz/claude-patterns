---
id: TASK-EVAL-003
title: 'Zestaw do odtwarzania: korpus wstrzykniętych błędów dla weryfikatora i pełne przebiegi zadań ze znanym wynikiem'
type: feature
status: planned
priority: P1
story_points: 8
created_date: 2026-11-28
updated_date: 2026-11-28
assignee: '@unassigned'
labels: [evals, orchestrate, verifier, gate]
depends_on: []
related: [TASK-ENGINE-EFFICIENCY-001, TASK-EVAL-001, TASK-EVAL-002]
source: 'program TASK-ENGINE-EFFICIENCY-001, analiza telemetrii 2026-10..11 i przegląd kodu silnika (2026-11-28)'
---

# TASK-EVAL-003: Zestaw do odtwarzania: korpus wstrzykniętych błędów dla weryfikatora i pełne przebiegi zadań ze znanym wynikiem

**Stan (2026-11-28): plan.** Fala A programu `TASK-ENGINE-EFFICIENCY-001`.

## Cel

Każdą zmianę silnika mierzymy dziś na bieżącej produkcji, bez grupy kontrolnej. To zadanie przejmuje z `TASK-EVAL-001` (faza 2) korpus wstrzykniętych błędów i z `TASK-EVAL-002` (pkt 3) zestaw wzorcowy, w dwóch częściach o różnym koszcie.

## Zakres

- [ ] Część 1, tania: 30–40 plików z juz-ide-api z jednym celowo wstrzykniętym naruszeniem reguły z karty (i 10 czystych). Skrypt podaje je weryfikatorowi warstwy i bramce w ich prawdziwych promptach i liczy wykrycia oraz fałszywe alarmy per reguła i per model.
- [ ] Część 2, droga: 10–15 zamkniętych zadań (SHA startu, artefakt analizy, scalony diff, testy). Skrypt odtwarza `/orchestrate` na czystym worktree i zapisuje koszt, liczbę prób, werdykty i zgodność z diffem wzorcowym na poziomie plików i testów.
- [ ] Wynik obu części w jednym formacie, z identyfikatorem wersji silnika i włączonych flag.
- [ ] Zmierzyć koszt jednego uruchomienia każdej części i zapisać w zadaniu.

## Kryteria akceptacji

- [ ] Część 1 daje tabelę wykryć per reguła dla Sonneta i Opusa — dowód: plik wyniku w repo.
- [ ] Część 2 odtwarza co najmniej 10 zadań bez ręcznej interwencji — dowód: log przebiegu i plik wyniku.
- [ ] Dwa kolejne uruchomienia tej samej wersji dają zbliżony wynik; rozrzut jest zapisany — dowód: porównanie w zadaniu.
