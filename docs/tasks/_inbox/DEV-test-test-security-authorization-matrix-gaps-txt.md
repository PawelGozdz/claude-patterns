---
id: DEV-test-test-security-authorization-matrix-gaps-txt
status: proposed
trigger: agent_note
category: test
sources:
  - orchestrate
rule_ref: null
affected_file: test/security/authorization-matrix-gaps.txt
first_seen: 2027-01-01
last_seen: 2027-01-01
occurrences: 1
projects:
  - juz-ide-api-3
---

# DEV-test-test-security-authorization-matrix-gaps-txt

## Occurrences

- 2027-01-01 juz-ide-api-3 (TS-TEST-SEED-GUARDS-001) run `wf_f4264e0e-4bd` warstwa `testing:state-coverage` — coverage-report.spec.ts jest czerwony niezależnie od tej jednostki: POST /api/geographic-auth/admin/voronoi/activate i generate-preview są w openapi.json, a nie ma ich w macierzy uprawnień ani w authorization-matrix-gaps.txt (test/security/ poza zakresem).
