---
id: EPIC-MULTI-AGENT-001
title: 'Wielu agentów (Claude Code, agy, kolejne) na jednym źródle konfiguracji'
type: epic
status: backlog
priority: P2
story_points: 21
created_date: 2026-12-29
updated_date: 2026-12-29
assignee: '@unassigned'
labels: [multi-agent, agy]
depends_on: []
source: 'decyzja właściciela 2026-12-29: infrastruktura pod wielu agentów, pilot w juz-ide-api-test'
---

# EPIC-MULTI-AGENT-001

## 🎯 Goal

Claude Code, `agy` i kolejne narzędzia pracują w tym samym projekcie na wspólnych instrukcjach, skillach i regułach.
Konfiguracje specyficzne dla narzędzia generuje skrypt. Claude Code zostaje narzędziem głównym; brak innego
narzędzia niczego nie blokuje.

## Zasady

- Jedno źródło prawdy: `AGENTS.md` (instrukcje projektu), `skills/`, `rules/`, `agents/` w claude-patterns.
- Jeden piszący agent na worktree. Pozostali tylko czytają i opiniują.
- Zakazy, które muszą obowiązywać każdego, idą do hooków gita, nie tylko do hooków agenta.
- Generator i `run-agent` bez zależności od claude-patterns, żeby dało się je przenieść do Guild.
- `/orchestrate` zostaje na Workflow Claude Code. Inne narzędzia są jego wykonawcami, nie zamiennikiem.
- Wywołanie zewnętrznego modelu wysyła kod do jego dostawcy.

## Zadania (kolejność)

1. TASK-MULTI-AGENT-001 — pilot w juz-ide-api-test
2. TASK-MULTI-AGENT-002 — `run-agent`, tylko odczyt
3. TASK-MULTI-AGENT-003 — generator reguł, subagentów i MCP
4. TASK-MULTI-AGENT-004 — hooki, zabezpieczenia w gicie, praca z zapisem w worktree
5. TASK-MULTI-AGENT-005 — druga opinia w `/analyze` i pomiar jakości

## Sprawdzone 2026-12-29

- `agy` 1.6.5: `-p`, `--mode plan|accept-edits|auto`, `--sandbox`, `--output-format json`, `--json-schema`.
  Jedno próbne wywołanie: 26 s, ok. 15,5 tys. tokenów wejściowych, `status: SUCCESS`.
- Wg dokumentacji dołączonej do `agy`: czyta `AGENTS.md` / `GEMINI.md`, `.agents/rules/`, `.agents/skills/`,
  `.agents/skills.json` (ścieżki do współdzielonych katalogów), `hooks.json`; ma `agy plugin import claude`.
- Codex nie jest zainstalowany. Jego zachowanie jest niesprawdzone.
