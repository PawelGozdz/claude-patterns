---
id: DEV-scope-src-contexts-geographic-auth-business-rules-yaml
status: proposed
trigger: agent_note
category: scope
sources:
  - orchestrate
rule_ref: null
affected_file: src/contexts/geographic-auth/BUSINESS_RULES.yaml
first_seen: 2026-11-28
last_seen: 2026-12-24
occurrences: 2
projects:
  - juz-ide-api-1
  - juz-ide-api-2
---

# DEV-scope-src-contexts-geographic-auth-business-rules-yaml

## Occurrences

- 2026-12-24 juz-ide-api-2 (TS-SEC-GEO-VORONOI-DISCLOSED-POINT-001) run `wf_d772631a-23d` warstwa `testing:disable-tests` — Kolumny testów w BUSINESS_RULES.yaml nie uzupełnione, bo pliki poza jawną listą jednostki testowej
- 2026-11-28 juz-ide-api-1 (TS-SEC-CONTROLLER-ROUTES-TRIAGE-001) run `wf_899c48b9-129` warstwa `infrastructure:og-image` — Zakres warstwy og-image nie obejmował BUSINESS_RULES.yaml ani di-tokens.ts, choć D8 dotyka obu; wpis BR dopisała runda naprawcza po bramce.
