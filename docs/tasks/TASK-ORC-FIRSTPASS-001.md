---
id: TASK-ORC-FIRSTPASS-001
title: 'Jakość pierwszej próby: typecheck w trakcie pisania i reguły strukturalne zamiast prozy'
type: feature
status: planned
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

**Stan (2026-11-28): plan.** Fala C programu `TASK-ENGINE-EFFICIENCY-001`.

## Cel

Na 1366 pierwszych prób implementera przypada 1095 drugich. Lint po zapisie już działa (3 czerwone na 472 sondy), a typecheck jest czerwony w 115 z 505 sond, mimo hooka `post-edit-typecheck.js`.

## Zakres

- [ ] Ustalić, czy `post-edit-typecheck.js` faktycznie działa u implementera w workflow i co zwraca.
- [ ] Wtyczka `typescript-lsp` na jednej instancji przez tydzień: liczba drugich prób i czerwonych typechecków przed i po.
- [ ] ast-grep w juz-ide-api: instalacja i 3 reguły z listy K5 jako dowód, że regułę „wymagającą oceny" da się zapisać strukturalnie; wpięcie w `lint:ddd:ratchet`.
- [ ] `dep:validate` (dependency-cruiser jest już w projekcie) jako kontrola sondy, jeśli nią nie jest.
- [ ] Ocena Strykera na jednym kontekście: czas przebiegu i wynik mutacji jako miara jakości testów; decyzja, czy wchodzi do bramki przyrostu testów.
- [ ] Ocena Semgrepa z gotowym zestawem reguł dla Node: ile trafień i ile fałszywych na obecnym kodzie.

## Kryteria akceptacji

- [ ] Udział warstw z drugą próbą implementera spada na instancji pilotażowej — dowód: `step.attempt` przed i po.
- [ ] Trzy reguły ast-grep łapią wstrzyknięte naruszenia z korpusu — dowód: wynik TASK-EVAL-003, część 1.
- [ ] Dla Strykera i Semgrepa jest decyzja „wchodzi albo nie" z liczbami — dowód: wpis w `docs/DECISIONS-LOG.md`.
