---
id: TASK-PM-TEAMSTATE-DROP-001
title: 'Usunięcie TEAM-STATE.md z systemu PM (koszt kontekstu każdej sesji)'
type: chore
status: in-progress
priority: P2
story_points: 2
created_date: 2026-12-03
updated_date: 2026-12-03
assignee: '@unassigned'
labels: [pm, hooks, context-cost]
source: 'pomiar transkryptów 3.12: pierwszy kontekst sesji głównej ok. 100 tys. tokenów, z czego ok. 25 tys. to TEAM-STATE.md wstrzyknięty hookiem SessionStart'
---

# TASK-PM-TEAMSTATE-DROP-001

## 🎯 Goal

Żaden element claude-patterns nie czyta ani nie wstrzykuje `TEAM-STATE.md`. Właściciel usuwa pliki w instancjach sam, bez skutków ubocznych.

## Dane

- 13 804 transkrypty: odczyty pliku 14 (ostatni 7.11), zapisy 2 (ostatni 14.11), `/pulse` 2×, `/pm-status` 1× (ostatnio 6–7.11).
- `TEAM-STATE.md` w instancjach api: 101 252 B, identyczny we wszystkich 10.

## Zmiany

- Usunięty hook `hooks/session-start-pm.js` i wpis `SessionStart` w `hooks/hooks.json`.
- `statusline-pm.js`, `security-impl-feedback.js`: znacznik projektu PM = `project-orchestration/tasks/`, aktywny task tylko z `tasks/`.
- `setup-project.sh`: test „PM już istnieje” po `KANBAN.md`.
- Usunięty szablon `templates/project-orchestration/TEAM-STATE.md` i notatka `project-orchestration/TEAM-STATE.md` w tym repo.
- `/pm-status` liczy ze `tasks-digest`; `/pulse` składa raport bez zapisu dashboardu; `/sprint`, `/reprioritize`, `/checkpoint`, agenci (tech-lead, product-owner, state-reader, finance/legal-strategist), README i liczniki hooków poprawione.

## Po scaleniu

`node scripts/sync-global-hooks.mjs` (usuwa wpis `session-start-pm.js` z `~/.claude/settings.json`). Do czasu synchronizacji sesje wywołują nieistniejący skrypt.
