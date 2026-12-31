---
id: TASK-MULTI-AGENT-003
title: 'Generator konfiguracji: reguły, subagenci, MCP'
type: feature
status: backlog
priority: P3
story_points: 5
created_date: 2026-12-29
updated_date: 2026-12-29
assignee: '@unassigned'
labels: [multi-agent, agy]
depends_on: [TASK-MULTI-AGENT-001]
source: 'decyzja właściciela 2026-12-29: infrastruktura pod wielu agentów, pilot w juz-ide-api-test'
---

# TASK-MULTI-AGENT-003

## 🎯 Goal

Jedno polecenie tworzy dla projektu `.agents/rules/`, `.agents/agents/` i `mcp_config.json` z plików źródłowych.

## Zmiany

- `paths:` z `rules/` na dopasowanie po globie w regułach `agy`.
- Treść subagenta wspólna; nagłówek i nazwy narzędzi z tabeli mapowania; `model` pomijany.
- Tryb `--check`, który wykrywa rozjazd wygenerowanych plików ze źródłem.
- Rozstrzygnąć `agy plugin import claude` wobec własnego generatora (nie uruchamiać importu na żywej konfiguracji).

## Ustalenia 2026-12-29

- Instrukcja migracji subagentów z Claude w `agy` mówi „Drop `model`”: model wybiera się przy wywołaniu
  (`--model`, `--effort`), nie w definicji.
