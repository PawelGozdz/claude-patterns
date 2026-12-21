---
id: DEV-plan-src-shared-infrastructure-moderation-tests-mod-57ade2bf
status: proposed
trigger: agent_note
category: plan
sources:
  - orchestrate
rule_ref: null
affected_file: src/shared/infrastructure/moderation/__tests__/moderation-queue-item-flat-contract.spec.ts
first_seen: 2026-12-16
last_seen: 2026-12-16
occurrences: 2
projects:
  - juz-ide-api-1
---

# DEV-plan-src-shared-infrastructure-moderation-tests-mod-57ade2bf

## Occurrences

- 2026-12-16 juz-ide-api-1 (TS-API-MOBILE-CONTRACT-AUDIT-001) run `wf_ab5e9c6c-b15` warstwa `testing:tests` — Zawężenie layers_scope nie obejmuje src/shared/infrastructure/moderation/__tests__/, gdzie test kontraktu kolejki nadal używa usuwanego w D7 `trustScore`, przez co typecheck jest czerwony, a warstwa testowa nie może tego naprawić.
- 2026-12-16 juz-ide-api-1 (TS-API-MOBILE-CONTRACT-AUDIT-001) run `wf_ab5e9c6c-b15` warstwa `testing:tests` — Katalogi jednostki testowej w analizie pomijają dwie specyfikacje, które zmiana kontraktu psuje: moderation-queue-item-flat-contract.spec.ts (typecheck, D7; analiza sama wymienia ten plik w ryzykach) i neighborhood-economy/infrastructure/acl/__tests__/neighborhood-economy-moderation-api.impl.spec.ts (4 testy, D21 M10d).
