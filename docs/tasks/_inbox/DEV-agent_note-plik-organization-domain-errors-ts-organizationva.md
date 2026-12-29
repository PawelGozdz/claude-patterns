---
id: DEV-agent_note-plik-organization-domain-errors-ts-organizationva
status: expired
expired_at: 2026-12-28
trigger: agent_note
category: plan
sources:
  - orchestrate
rule_ref: null
first_seen: 2026-11-21
last_seen: 2026-11-21
occurrences: 1
projects:
  - juz-ide-api-5
---

# DEV-agent_note-plik-organization-domain-errors-ts-organizationva

## Occurrences

- 2026-11-21 juz-ide-api-5 (TS-TOOLING-LINT-ZERO-ORG-PAY-CATALOG-001) run `wf_1c88846e-e12` warstwa `application:application-organization` — Plik organization-domain-errors.ts (OrganizationValidationError, brak pola cause) oraz invite-member/handler.ts i dwa serwisy z policyResult.error.message nie mają właściciela w jednostkach analizy mimo zakres_plikow.wlasne; 9 trafień no-caught-message wyszło dopiero z bramki końcowej.
