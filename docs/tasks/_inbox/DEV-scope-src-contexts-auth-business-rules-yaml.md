---
id: DEV-scope-src-contexts-auth-business-rules-yaml
status: proposed
trigger: agent_note
category: scope
sources:
  - orchestrate
rule_ref: null
affected_file: src/contexts/auth/BUSINESS_RULES.yaml
first_seen: 2026-12-01
last_seen: 2026-12-31
occurrences: 3
projects:
  - juz-ide-api
  - juz-ide-api-3
  - juz-ide-api-8
---

# DEV-scope-src-contexts-auth-business-rules-yaml

## Occurrences

- 2026-12-31 juz-ide-api-8 (TS-SEC-AUTH-ACCOUNT-GAPS-001) run `wf_9c7da5e9-8c3` warstwa `testing` — Kolumny tests w BUSINESS_RULES poza zakresem warstwy testing; zmieniony też spec L3 poza __tests__/
- 2026-12-16 juz-ide-api-3 (TS-AUTH-DB-ERROR-NOT-FOUND-001) run `wf_9343a1f6-e9a` warstwa `testing:testing-auth-reads` — minor_fixes analizy i znaczniki TP5 leza w BUSINESS_RULES.yaml poza __tests__ warstwy testowej.
- 2026-12-01 juz-ide-api (TS-AUTH-ANONYMIZATION-REAUTH-NOTIFY-001) run `wf_22af177a-8d4` warstwa `infrastructure` — [implementer] Warstwa infrastructure była już w pełni zaimplementowana w drzewie roboczym (wcześniejszy przebieg); wykonałem tylko poprawki kolejności importów wymuszonej przez import/order alphabetize w .eslintrc.json. Dwie drobne poprawki z analizy (komentarze w user-identity.aggregate.ts, sygnatura w BUSINESS_RULES.yaml) leżą poza zakresem warstwy i zostały pominięte.
