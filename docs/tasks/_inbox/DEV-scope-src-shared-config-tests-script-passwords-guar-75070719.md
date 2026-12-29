---
id: DEV-scope-src-shared-config-tests-script-passwords-guar-75070719
status: proposed
trigger: agent_note
category: scope
sources:
  - orchestrate
rule_ref: null
affected_file: src/shared/config/__tests__/script-passwords.guardian.spec.ts
first_seen: 2026-12-27
last_seen: 2026-12-27
occurrences: 1
projects:
  - juz-ide-api-1
---

# DEV-scope-src-shared-config-tests-script-passwords-guar-75070719

## Occurrences

- 2026-12-27 juz-ide-api-1 (TS-SEC-FIRST-ADMIN-001) run `wf_506909d5-a02` warstwa `infrastructure:cli-and-scripts` — Strażnik script-passwords.guardian.spec.ts (linie 359-368, 'reads the role back after assigning it') nadal wymaga `new AssignRoleCommand(` i `await assertRoleGranted(` w create-test-user.ts i create-test-users-all-roles.ts, a skrypty po D7 ich nie mają, więc test z lektury powinien być czerwony (nie uruchamiany). Usuwając assert-role-granted.ts z testem w osobnej zmianie trzeba też usunąć ten przypadek i wpis w src/shared/BUSINESS_RULES.yaml:3029; wszystko leży poza zakresem jednostki.
