---
id: TASK-FEATURE-FLAGS-BLOCK-001
title: 'Blok feature-flags: klocek w project.yml i ponowna materializacja runtime.yml'
type: feature
status: backlog
priority: P2
story_points: 3
created_date: 2026-12-25
updated_date: 2026-12-25
assignee: '@unassigned'
labels: [blocks, runtime, feature-flags]
source: 'decyzja właściciela 2026-12-25 (juz-ide-api, BDR-496, ADR-0288): flagi funkcji są pełnoprawnym elementem każdej nowej pracy'
---

# TASK-FEATURE-FLAGS-BLOCK-001

## 🎯 Goal

`/analyze` i `/orchestrate` uwzględniają flagi funkcji przy każdej nowej pracy, gdy projekt ma blok
`feature-flags` w `project.yml`.

## Zmiany

- Nowy blok `blocks/feature-flags.yml`: w analizie pytanie "czy za flagą, z jaką wartością domyślną, kto włącza";
  dla implementera i weryfikatora reguła i kontrola obu stanów flagi.
- Reguła już napisana: `rules/nestjs-ddd/feature-flags.md` (niezacommitowana, razem z wierszem w README).
  Dziś widzą ją wszystkie projekty nestjs-ddd; przy bloku zdecydować, czy zostaje w tym katalogu.
- Wzorzec implementacji (deklaracja w kontekście, port w shared) dopiero po wdrożeniu
  TS-INFRA-FEATURE-FLAGS-SDK-001 w juz-ide-api, żeby powstał z działającego kodu (skill `add-pattern`).
- juz-ide-api: dopisać `feature-flags` do `stack_blocks` w `.claude/config/project.yml`, potem
  materialize-runtime (nowy `runtime.yml`), audit-projects, verify-project-setup. Tak samo w instancjach api.

## Kryteria akceptacji

- [ ] Blok istnieje i przechodzi lint bloków
- [ ] `runtime.yml` w juz-ide-api przebudowany i zawiera wkład bloku
- [ ] Projekty bez bloku nie dostają nowych kroków
