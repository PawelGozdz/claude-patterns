---
id: DEV-scope-docs-adr-0287-session-touch-read-before-write-md
status: proposed
trigger: agent_note
category: scope
sources:
  - orchestrate
rule_ref: null
affected_file: docs/adr/0287-session-touch-read-before-write.md
first_seen: 2026-12-25
last_seen: 2026-12-25
occurrences: 1
projects:
  - juz-ide-api-2
---

# DEV-scope-docs-adr-0287-session-touch-read-before-write-md

## Occurrences

- 2026-12-25 juz-ide-api-2 (TS-PERF-AUTH-SESSION-NOOP-WRITE-001) run `wf_5837f552-701` — Wyjątek ORC-144 pozwala edytować plik, ale ten sam plik jest na liście brudnych przed startem (ORC-042), więc runda naprawcza po bramce końcowej nic nie zrobiła.
