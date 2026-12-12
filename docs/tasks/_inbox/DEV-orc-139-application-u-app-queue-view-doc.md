---
id: DEV-orc-139-application-u-app-queue-view-doc
status: proposed
trigger: agent_note
category: infra
sources:
  - orchestrate
rule_ref: ORC-139
first_seen: 2026-12-09
last_seen: 2026-12-09
occurrences: 1
projects:
  - juz-ide-api-5
---

# DEV-orc-139-application-u-app-queue-view-doc

## Occurrences

- 2026-12-09 juz-ide-api-5 (TS-MOD-QUEUE-CONTRACT-UNIFY-001) run `wf_c59b4c4c-707` warstwa `application:u-app-queue-view-doc` — Sonda tree_hash biegła z cwd w scratchpadzie sesji (fatal: not a git repository) mimo kotwicy korzenia; werdykt warstwy application bez hasha. Dodatkowo pętla ORC-091 zapętliła się na minor finding zależnym od pliku tworzonego przez późniejszą jednostkę (halt cause=budget, naprawa: autoFixMinor=false).
