---
id: TASK-MULTI-AGENT-004
title: 'Zabezpieczenia i praca równoległa z zapisem'
type: feature
status: backlog
priority: P3
story_points: 5
created_date: 2026-12-29
updated_date: 2026-12-29
assignee: '@unassigned'
labels: [multi-agent, agy]
depends_on: [TASK-MULTI-AGENT-002]
source: 'decyzja właściciela 2026-12-29: infrastruktura pod wielu agentów, pilot w juz-ide-api-test'
---

# TASK-MULTI-AGENT-004

## 🎯 Goal

Drugi agent może pisać kod w osobnym worktree bez ryzyka, którego dziś pilnują tylko hooki Claude.

## Zmiany

- Zakaz pushu do `main`/`develop` i obowiązkowe sprawdzenia w `pre-commit` / `pre-push`.
- Spis hooków, które muszą działać także w `agy`; wspólna logika w skrypcie, cienki adapter na narzędzie.
- Izolacja testów: osobna baza i porty na worktree, pełne zestawy testów nie idą równolegle.

## Kryteria

- [ ] Próba commita i pushu z `agy` wbrew zakazom jest zablokowana.
- [ ] Dwa worktree uruchamiają testy integracyjne bez konfliktu.
