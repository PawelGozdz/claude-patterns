---
id: DEV-scope-src-contexts-auth-application-commands-reques-1d54cbae
status: expired
expired_at: 2027-01-02
trigger: agent_note
category: scope
sources:
  - orchestrate
rule_ref: null
affected_file: src/contexts/auth/application/commands/request-anonymization-challenge/handler.ts
first_seen: 2026-12-01
last_seen: 2026-12-01
occurrences: 1
projects:
  - juz-ide-api
---

# DEV-scope-src-contexts-auth-application-commands-reques-1d54cbae

## Occurrences

- 2026-12-01 juz-ide-api (TS-AUTH-ANONYMIZATION-REAUTH-NOTIFY-001) run `wf_22af177a-8d4` warstwa `application` — [implementer] Ustalenie weryfikatora (N2/CH6): warunki isActive i isPending/isConfirmed w request-anonymization-challenge/handler.ts:78-84 powielają regułę z user-identity.aggregate.ts:633-640. Pominięte: wspólna metoda agregatu (np. canRequestAnonymization) albo specyfikacja musi powstać w warstwie domain, poza zakresem. Proponuję osobne zadanie, w którym agregat wystawia sprawdzenie, a handler komendy wydania kodu i requestAnonymization() je współdzielą.
