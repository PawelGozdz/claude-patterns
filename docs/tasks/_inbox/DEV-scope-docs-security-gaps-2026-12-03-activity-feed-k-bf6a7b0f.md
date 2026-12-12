---
id: DEV-scope-docs-security-gaps-2026-12-03-activity-feed-k-bf6a7b0f
status: proposed
trigger: agent_note
category: scope
sources:
  - orchestrate
rule_ref: null
affected_file: docs/security/gaps/2026-12-03-activity-feed-kopia-tytulu-oferty-po-anonimizacji.md
first_seen: 2026-12-03
last_seen: 2026-12-03
occurrences: 1
projects:
  - juz-ide-api-5
---

# DEV-scope-docs-security-gaps-2026-12-03-activity-feed-k-bf6a7b0f

## Occurrences

- 2026-12-03 juz-ide-api-5 (TS-GDPR-SP-PROFILE-CONTENT-ERASURE-001) run `wf_25deaf89-63f` warstwa `final-gate` — Naprawa D11(d) (kopia tytułu oferty w elemencie feedu aktywności) wymaga src/shared/infrastructure/activity-feed/**, poza zakresem zakres_plikow.wlasne; implementer założył plik luki 'nie zbadano' zamiast eskalować kolizję zakresu do człowieka.
