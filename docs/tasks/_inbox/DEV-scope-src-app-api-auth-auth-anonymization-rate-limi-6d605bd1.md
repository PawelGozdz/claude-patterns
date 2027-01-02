---
id: DEV-scope-src-app-api-auth-auth-anonymization-rate-limi-6d605bd1
status: expired
expired_at: 2027-01-02
trigger: agent_note
category: scope
sources:
  - orchestrate
rule_ref: null
affected_file: src/app/api/auth/auth-anonymization-rate-limits.e2e.spec.ts
first_seen: 2026-12-01
last_seen: 2026-12-01
occurrences: 1
projects:
  - juz-ide-api
---

# DEV-scope-src-app-api-auth-auth-anonymization-rate-limi-6d605bd1

## Occurrences

- 2026-12-01 juz-ide-api (TS-AUTH-ANONYMIZATION-REAUTH-NOTIFY-001) run `wf_22af177a-8d4` warstwa `testing` — [implementer] Nieśledzony plik src/app/api/auth/auth-anonymization-rate-limits.e2e.spec.ts nie wymienia go lista zakresu warstwy (a zasada TP4 wymaga osobnego pliku limitów) — zostawiony bez zmian. Adapter anonymization-reauth.adapter.ts (infrastructure/services) nie ma w zakresie katalogu __tests__, więc jego ewentualny test jednostkowy nie został dopisany.
