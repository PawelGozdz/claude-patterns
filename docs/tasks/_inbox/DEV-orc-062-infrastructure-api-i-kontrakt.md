---
id: DEV-orc-062-infrastructure-api-i-kontrakt
status: expired
expired_at: 2027-01-02
trigger: blocked_by_prior
category: infra
sources:
  - orchestrate
rule_ref: ORC-062
first_seen: 2026-11-30
last_seen: 2026-11-30
occurrences: 1
projects:
  - juz-ide-api-4
---

# DEV-orc-062-infrastructure-api-i-kontrakt

## Occurrences

- 2026-11-30 juz-ide-api-4 (TS-LS-COMMENTS-REPORT-HIDE-001) run `wf_b78ab150-1cf` warstwa `infrastructure:api-i-kontrakt` — infrastructure:api-i-kontrakt: sonda typecheck=fail, ale tsErrors puste i tail bez linii error TS (wada ekstrakcji sondy); realna czerwień to TS2554 w specu spoza zakresu każdej jednostki (moderation-adapter-errors.http-chain.spec.ts, 3 zamiast 4 argumentów konstruktora po zmianie z discussions-infrastruktura), więc ORC-082 nie mogło przypisać błędu i warstwa dała BLOCKED_BY_PRIOR; analiza nie miała właściciela tego pliku
