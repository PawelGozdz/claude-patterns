---
id: DEV-scope-src-contexts-community-communication-domain-e-d9edaf93
status: proposed
trigger: agent_note
category: scope
sources:
  - orchestrate
rule_ref: null
affected_file: src/contexts/community-communication/domain/events/BUSINESS_RULES.yaml
first_seen: 2026-12-13
last_seen: 2026-12-16
occurrences: 2
projects:
  - juz-ide-api-5
  - juz-ide-api-2
---

# DEV-scope-src-contexts-community-communication-domain-e-d9edaf93

## Occurrences

- 2026-12-16 juz-ide-api-2 (TS-UB-BLOCK-SUBJECT-ERASURE-001) run `wf_14ec28d0-244` warstwa `testing:events-tests` — domain/events/BUSINESS_RULES.yaml odsyła kolumnę testów do przebiegu events-tests, ale layers_scope tej jednostki obejmuje tylko katalogi __tests__/, więc YAML-a nie uzupełniłem (L1-Agg, L1, L2 dla nowego zachowania).
- 2026-12-13 juz-ide-api-5 (TS-MOD-QUEUE-EVENT-EDITS-001) run `wf_a1263471-dc2` warstwa `testing:queue-tests` — Rola warstwy testing kaze uzupelnic odwolania testow w BUSINESS_RULES.yaml lezacym poza jej katalogami
