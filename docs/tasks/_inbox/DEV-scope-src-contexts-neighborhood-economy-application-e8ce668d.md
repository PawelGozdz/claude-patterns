---
id: DEV-scope-src-contexts-neighborhood-economy-application-e8ce668d
status: proposed
trigger: agent_note
category: scope
sources:
  - orchestrate
rule_ref: null
affected_file: src/contexts/neighborhood-economy/application/service-provider/commands/deactivate-service-provider-owner/handler.ts
first_seen: 2026-12-27
last_seen: 2026-12-27
occurrences: 2
projects:
  - juz-ide-api-8
---

# DEV-scope-src-contexts-neighborhood-economy-application-e8ce668d

## Occurrences

- 2026-12-27 juz-ide-api-8 (TS-LEGAL-PIN-CONSENT-WITHDRAWAL-001) run `wf_b187094e-b3d` warstwa `application:app` — deactivate-service-provider-owner/handler.ts dezaktywuje profil bez wycofania zgody na pin (BDR-527); analiza zostawia to sesji usuwania konta, ten przebieg tej ścieżki nie obejmuje.
- 2026-12-27 juz-ide-api-8 (TS-LEGAL-PIN-CONSENT-WITHDRAWAL-001) run `wf_b187094e-b3d` warstwa `application:app` — Handler deactivate-service-provider-owner nie wycofuje zgody na pin i nie usuwa pinów; nie należy do zatwierdzonych decyzji tego tasku (sesja usuwania konta), powinien użyć PinConsentSystemWithdrawalService.
