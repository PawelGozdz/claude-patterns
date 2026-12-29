---
id: DEV-infra-pnpm-lock-yaml
status: proposed
trigger: agent_note
category: infra
sources:
  - orchestrate
rule_ref: null
affected_file: pnpm-lock.yaml
first_seen: 2026-12-26
last_seen: 2026-12-26
occurrences: 1
projects:
  - juz-ide-api-2
---

# DEV-infra-pnpm-lock-yaml

## Occurrences

- 2026-12-26 juz-ide-api-2 (TS-INFRA-FEATURE-FLAGS-SDK-002) run `wf_e76a735d-44d` warstwa `application:core` — Podbicie zależności: implementer warstwy application nie ma Bash, więc nie zainstalował paczki; typecheck czerwony i halt z cause=code zamiast machine.
