---
id: DEV-orc-062-application-session-revocation-app
status: expired
expired_at: 2027-01-02
trigger: blocked_by_prior
category: plan
sources:
  - orchestrate
rule_ref: ORC-062
first_seen: 2026-11-28
last_seen: 2026-11-28
occurrences: 1
projects:
  - juz-ide-api-8
---

# DEV-orc-062-application-session-revocation-app

## Occurrences

- 2026-11-28 juz-ide-api-8 (TS-SEC-SESSION-LOGOUT-AUDIT-001) run `wf_f5ffc7bc-670` warstwa `application:session-revocation-app` — Plik typów payloadu przypisany do jednostki infrastructure, a konsument (handler outbox) w application; typecheck czerwony we własnym pliku warstwy, więc ORC-082 nie odracza. Dodatkowo testy w services/__tests__ i commands|queries/*/__tests__ bez właściciela w zakresie testing.
