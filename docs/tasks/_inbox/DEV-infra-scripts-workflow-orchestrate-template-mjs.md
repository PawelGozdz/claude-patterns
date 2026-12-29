---
id: DEV-infra-scripts-workflow-orchestrate-template-mjs
status: proposed
trigger: agent_note
category: infra
sources:
  - orchestrate
rule_ref: null
affected_file: scripts/workflow/orchestrate.template.mjs
first_seen: 2026-12-03
last_seen: 2026-12-27
occurrences: 2
projects:
  - juz-ide-api-1
  - juz-ide-api-8
---

# DEV-infra-scripts-workflow-orchestrate-template-mjs

## Occurrences

- 2026-12-27 juz-ide-api-8 (TS-EVENT-ADDRESS-DISCLOSURE-CONFIRM-001) run `wf_d5523709-7a7` warstwa `application:application` — Przy czerwonej sondzie lista poprawek dla implementera jest budowana z probe.tail i pomija probe.tsErrors; implementer bez powłoki nie dostaje pliku ani linii błędu TS, więc warstwa kończy ESCALATE_AND_HALT z jednym błędem w jednej linii.
- 2026-12-03 juz-ide-api-1 (TS-NOTIFY-BETA-TYPES-001) run `wf_02645b19-8ef` warstwa `final` — Sonda hasha drzewa (ORC-139) zwróciła pusty tree_hash w testing:l3-e2e-tree-post-1 i final-tree-seal: polecenie owinięte w zewnętrzny podpowłokowy ( ... ) kończy się 'bash: eval: syntax error near unexpected token )'. Skutek: sealed=null, krok 4 nie potwierdził zgodności staged kodu z zweryfikowanym.
