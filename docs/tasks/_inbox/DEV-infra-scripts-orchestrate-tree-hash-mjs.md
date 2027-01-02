---
id: DEV-infra-scripts-orchestrate-tree-hash-mjs
status: expired
expired_at: 2027-01-02
trigger: agent_note
category: infra
sources:
  - orchestrate
rule_ref: null
affected_file: scripts/orchestrate-tree-hash.mjs
first_seen: 2026-11-29
last_seen: 2026-11-29
occurrences: 1
projects:
  - juz-ide-api-2
---

# DEV-infra-scripts-orchestrate-tree-hash-mjs

## Occurrences

- 2026-11-29 juz-ide-api-2 (TS-CC-EVT-EDIT-BOUNDARIES-001) — orchestrate-tree-hash.mjs --check z excludes z report.treeHash.excludes daje inny hash niż sonda silnika dla tego samego, niezmienionego drzewa (silnik stabilny c290e9f9 przez dwa przebiegi, skrypt 8e1b259c/79775356); krok 4 daje fałszywe exit 2.
