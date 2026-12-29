---
id: DEV-orc-082-infrastructure
status: expired
expired_at: 2026-12-28
trigger: halt
category: infra
sources:
  - orchestrate
rule_ref: ORC-082
first_seen: 2026-11-27
last_seen: 2026-11-27
occurrences: 1
projects:
  - juz-ide-api-test
---

# DEV-orc-082-infrastructure

## Occurrences

- 2026-11-27 juz-ide-api-test (TS-TEST-LOAD-018) run `wf_09925363-1fd` warstwa `infrastructure` — BLOCKED_BY_PRIOR cause=machine: typecheck calego repo czerwony od cudzych, niezacommitowanych plikow spoza zakresu warstwy (test/load/helpers, wspolne drzewo z druga sesja); ORC-082 odracza tylko bledy w dirs pozniejszych warstw, nie w plikach dirtyAtStart. Obejscie: --overrides z literalnym checkiem filtrujacym 4 bledy TS5097.
